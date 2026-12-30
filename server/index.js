import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { WebSocketServer } from 'ws';
import {
  initDatabase,
  ROOT_DIR,
  getTeamLineup,
  formatPlayerRow,
  formatFranchiseRow,
} from './db.js';
import {
  verifyPin,
  hashPin,
  generateSessionToken,
  hashToken,
  setSessionCookie,
  clearSessionCookie,
  logAudit,
  createAuthMiddleware,
  MAX_FAILED_ATTEMPTS,
  LOCKOUT_MS,
  MAX_SESSION_MS,
} from './auth.js';
import {
  BATTING_APPROACHES,
  BOWLING_APPROACHES,
  PITCH_TYPES,
  computeInitialMatchState,
  simulateSingleBall,
  simulateFullOver,
  simulateRestOfMatch,
  startSecondInnings,
  applyTeamTactics,
  getActiveInnings,
} from './engine/simulator.js';
import {
  generateLeagueFixtures,
  computeStandings,
  computePlayerStats,
  computeSeasonAwards,
} from './engine/tournament.js';

const PORT = Number(process.env.PORT || 4000);
const db = initDatabase();
const app = express();
app.use(express.json({ limit: '10mb' }));

const { attachSession, requireAuth, requireAdmin, requireTeamOrAdmin } = createAuthMiddleware(db);
app.use(attachSession);

// ---------------------------------------------------------------------------
// HTTP + WebSocket Server for Live Auction & Live Match Broadcasts
// ---------------------------------------------------------------------------
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const wsClients = new Set();

wss.on('connection', (ws) => {
  wsClients.add(ws);
  ws.send(JSON.stringify({ type: 'CONNECTED', ts: Date.now() }));
  ws.on('close', () => wsClients.delete(ws));
  ws.on('error', () => wsClients.delete(ws));
});

function broadcast(type, payload) {
  const msg = JSON.stringify({ type, payload, ts: Date.now() });
  for (const ws of wsClients) {
    if (ws.readyState === 1) {
      try {
        ws.send(msg);
      } catch {
        wsClients.delete(ws);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Helper Functions
// ---------------------------------------------------------------------------
function getNextBidIncrement(amountCr) {
  if (amountCr < 1) return 0.10;
  if (amountCr < 2) return 0.20;
  if (amountCr < 5) return 0.25;
  if (amountCr < 10) return 0.50;
  return 1.00;
}

function hydrateMatch(row, includeDeliveries = false) {
  if (!row) return null;
  const match = {
    id: row.id,
    seasonId: row.season_id,
    matchNo: row.match_no,
    stage: row.stage,
    homeCode: row.home_code,
    awayCode: row.away_code,
    venue: row.venue,
    pitchType: row.pitch_type,
    weather: JSON.parse(row.weather_json),
    scheduledOvers: row.scheduled_overs,
    status: row.status,
    toss: row.toss_json ? JSON.parse(row.toss_json) : null,
    lineups: row.lineups_json ? JSON.parse(row.lineups_json) : null,
    state: row.state_json ? JSON.parse(row.state_json) : null,
    resultSummary: row.result_summary,
    winnerCode: row.winner_code,
    marginText: row.margin_text,
    potm: row.potm_json ? JSON.parse(row.potm_json) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (includeDeliveries) {
    match.deliveries = db.prepare(`
      SELECT * FROM match_deliveries WHERE match_id = ? ORDER BY innings_no DESC, id DESC LIMIT 300
    `).all(row.id).map((d) => ({
      id: d.id,
      inningsNo: d.innings_no,
      overNo: d.over_no,
      ballInOver: d.ball_in_over,
      legalBallNo: d.legal_ball_no,
      strikerName: d.striker_name,
      bowlerName: d.bowler_name,
      battingApproach: d.batting_approach,
      bowlingApproach: d.bowling_approach,
      outcome: d.outcome,
      runsBatter: d.runs_batter,
      extras: d.extras,
      extraType: d.extra_type,
      totalRuns: d.total_runs,
      isWicket: Boolean(d.is_wicket),
      dismissalType: d.dismissal_type,
      fielderName: d.fielder_name,
      scoreAfter: d.score_after,
      commentary: d.commentary,
    }));
  }
  return match;
}

function saveMatchStateAndDeliveries(matchId, state, deliveries = []) {
  const now = new Date().toISOString();
  const insertDel = db.prepare(`
    INSERT INTO match_deliveries (
      match_id, innings_no, over_no, ball_in_over, legal_ball_no,
      striker_id, striker_name, non_striker_id, bowler_id, bowler_name,
      batting_approach, bowling_approach, outcome, runs_batter, extras, extra_type,
      total_runs, is_wicket, dismissal_type, fielder_name, score_after, commentary
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN TRANSACTION;');
  try {
    for (const d of deliveries) {
      insertDel.run(
        matchId, d.inningsNo, d.overNo, d.ballInOver, d.legalBallNo,
        d.strikerId, d.strikerName, d.nonStrikerId, d.bowlerId, d.bowlerName,
        d.battingApproach, d.bowlingApproach, d.outcome, d.runsBatter, d.extras, d.extraType,
        d.totalRuns, d.isWicket ? 1 : 0, d.dismissalType, d.fielderName, d.scoreAfter, d.commentary
      );
    }

    db.prepare(`
      UPDATE matches
      SET status = ?, state_json = ?, result_summary = ?, winner_code = ?, margin_text = ?, potm_json = ?, updated_at = ?
      WHERE id = ?
    `).run(
      state.status,
      JSON.stringify(state),
      state.resultSummary || null,
      state.winnerCode || null,
      state.marginText || null,
      state.potm ? JSON.stringify(state.potm) : null,
      now,
      matchId
    );
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

function maybeAdvanceSeasonPlayoffs(seasonId) {
  if (!seasonId) return;
  const season = db.prepare('SELECT * FROM seasons WHERE id = ?').get(seasonId);
  if (!season) return;
  const allMatches = db.prepare('SELECT * FROM matches WHERE season_id = ?').all(seasonId).map((r) => hydrateMatch(r));
  const q1 = allMatches.find((m) => m.stage === 'QUALIFIER_1');
  const elim = allMatches.find((m) => m.stage === 'ELIMINATOR');
  const q2 = allMatches.find((m) => m.stage === 'QUALIFIER_2');
  const fin = allMatches.find((m) => m.stage === 'FINAL');
  const now = new Date().toISOString();

  // Auto-create Q2 when Q1 and Eliminator finish
  if (q1?.status === 'COMPLETED' && elim?.status === 'COMPLETED' && !q2 && q1.winnerCode !== 'TIE' && elim.winnerCode !== 'TIE') {
    const q1Loser = q1.winnerCode === q1.homeCode ? q1.awayCode : q1.homeCode;
    const elimWinner = elim.winnerCode;
    const home = db.prepare('SELECT * FROM franchises WHERE code = ?').get(q1Loser);
    db.prepare(`
      INSERT INTO matches (season_id, match_no, stage, home_code, away_code, venue, pitch_type, weather_json, scheduled_overs, status, created_at, updated_at)
      VALUES (?, ?, 'QUALIFIER_2', ?, ?, ?, ?, ?, 20, 'SCHEDULED', ?, ?)
    `).run(
      seasonId, allMatches.length + 1, q1Loser, elimWinner,
      home.home_venue, home.default_pitch,
      JSON.stringify({ temperature: home.default_temp, humidity: home.default_humidity, wind: home.default_wind, cloudCover: home.default_cloud, dew: home.default_dew, rain: false }),
      now, now
    );
  }

  // Auto-create Final when Q1 and Q2 finish
  if (q1?.status === 'COMPLETED' && q2?.status === 'COMPLETED' && !fin && q1.winnerCode !== 'TIE' && q2.winnerCode !== 'TIE') {
    const q1Winner = q1.winnerCode;
    const q2Winner = q2.winnerCode;
    db.prepare(`
      INSERT INTO matches (season_id, match_no, stage, home_code, away_code, venue, pitch_type, weather_json, scheduled_overs, status, created_at, updated_at)
      VALUES (?, ?, 'FINAL', ?, ?, 'Narendra Modi Stadium, Ahmedabad', 'Flat', ?, 20, 'SCHEDULED', ?, ?)
    `).run(
      seasonId, allMatches.length + 1, q1Winner, q2Winner,
      JSON.stringify({ temperature: 31, humidity: 48, wind: 14, cloudCover: 20, dew: 0.45, rain: false }),
      now, now
    );
  }

  // Mark season COMPLETED when Final finishes
  if (fin?.status === 'COMPLETED' && season.status !== 'COMPLETED') {
    const runnerUp = fin.winnerCode === fin.homeCode ? fin.awayCode : fin.homeCode;
    const playersMap = new Map(db.prepare('SELECT * FROM players').all().map((r) => [r.id, formatPlayerRow(r)]));
    const pStats = computePlayerStats(allMatches, playersMap);
    const awards = computeSeasonAwards(pStats);
    db.prepare(`
      UPDATE seasons
      SET status = 'COMPLETED', champion_code = ?, runner_up_code = ?,
          orange_cap_json = ?, purple_cap_json = ?, mvp_json = ?, completed_at = ?
      WHERE id = ?
    `).run(
      fin.winnerCode, runnerUp,
      JSON.stringify(awards.orangeCap), JSON.stringify(awards.purpleCap), JSON.stringify(awards.mvp),
      now, seasonId
    );
  }
}

// ---------------------------------------------------------------------------
// 1. META & CONSTANTS
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/constants', (_req, res) => {
  res.json({
    battingApproaches: BATTING_APPROACHES,
    bowlingApproaches: BOWLING_APPROACHES,
    pitchTypes: PITCH_TYPES,
  });
});

// ---------------------------------------------------------------------------
// 2. PIN-BASED AUTHENTICATION & SESSION MANAGEMENT
// ---------------------------------------------------------------------------
app.get('/api/auth/roles', (_req, res) => {
  // Public role directory (NEVER exposes PINs or hashes!)
  const rows = db.prepare(`
    SELECT role_key, display_name, is_admin, franchise_code, locked_until
    FROM auth_credentials
    ORDER BY is_admin DESC, role_key ASC
  `).all();
  const now = Date.now();
  res.json(rows.map((r) => ({
    roleKey: r.role_key,
    displayName: r.display_name,
    isAdmin: Boolean(r.is_admin),
    franchiseCode: r.franchise_code,
    locked: Boolean(r.locked_until && r.locked_until > now),
  })));
});

app.get('/api/auth/me', (req, res) => {
  if (!req.session) return res.json({ authenticated: false, user: null });
  res.json({
    authenticated: true,
    user: {
      roleKey: req.session.roleKey,
      displayName: req.session.displayName,
      isAdmin: req.session.isAdmin,
      franchiseCode: req.session.franchiseCode,
      lastActiveAt: req.session.lastActiveAt,
      expiresAt: req.session.expiresAt,
    },
  });
});

app.post('/api/auth/login', (req, res) => {
  const { roleKey, pin } = req.body || {};
  if (!roleKey || !pin) {
    return res.status(400).json({ error: 'Please select an account and enter its PIN.' });
  }
  const key = String(roleKey).toUpperCase();
  const cred = db.prepare('SELECT * FROM auth_credentials WHERE role_key = ?').get(key);
  if (!cred) {
    return res.status(401).json({ error: 'Invalid credentials.' });
  }

  const now = Date.now();
  if (cred.locked_until && cred.locked_until > now) {
    const secs = Math.ceil((cred.locked_until - now) / 1000);
    return res.status(429).json({
      error: `Account temporarily locked due to repeated failed attempts. Try again in ${secs}s.`,
    });
  }

  const valid = verifyPin(pin, cred.pin_hash);
  if (!valid) {
    const fails = (cred.failed_attempts || 0) + 1;
    const lockedUntil = fails >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : null;
    db.prepare('UPDATE auth_credentials SET failed_attempts = ?, locked_until = ? WHERE role_key = ?')
      .run(lockedUntil ? 0 : fails, lockedUntil, key);

    logAudit(db, {
      actor: cred.display_name,
      roleKey: key,
      action: lockedUntil ? 'LOGIN_LOCKED_OUT' : 'LOGIN_FAILED',
      target: key,
      details: { attempts: fails },
      ip: req.clientIp,
    });

    if (lockedUntil) {
      return res.status(429).json({
        error: 'Too many failed PIN attempts. Account locked for 5 minutes.',
      });
    }
    return res.status(401).json({
      error: `Incorrect PIN. ${MAX_FAILED_ATTEMPTS - fails} attempt(s) remaining before lockout.`,
    });
  }

  // Successful login
  db.prepare('UPDATE auth_credentials SET failed_attempts = 0, locked_until = NULL WHERE role_key = ?').run(key);
  const rawToken = generateSessionToken();
  const tokenHash = hashToken(rawToken);
  db.prepare(`
    INSERT INTO sessions (token_hash, role_key, is_admin, franchise_code, created_at, last_active_at, expires_at, revoked, ip_address)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(tokenHash, key, cred.is_admin, cred.franchise_code, now, now, now + MAX_SESSION_MS, req.clientIp);

  setSessionCookie(res, rawToken);
  logAudit(db, {
    actor: cred.display_name,
    roleKey: key,
    action: 'LOGIN_SUCCESS',
    target: key,
    ip: req.clientIp,
  });

  res.json({
    authenticated: true,
    user: {
      roleKey: key,
      displayName: cred.display_name,
      isAdmin: Boolean(cred.is_admin),
      franchiseCode: cred.franchise_code,
    },
  });
});

app.post('/api/auth/logout', (req, res) => {
  if (req.session) {
    db.prepare('UPDATE sessions SET revoked = 1 WHERE token_hash = ?').run(req.session.tokenHash);
    logAudit(db, {
      actor: req.session.displayName,
      roleKey: req.session.roleKey,
      action: 'LOGOUT',
      target: req.session.roleKey,
      ip: req.clientIp,
    });
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// 3. SUPER ADMIN CONTROLS (PINs, Sessions, Audit Logs, Purses, Venues)
// ---------------------------------------------------------------------------
app.get('/api/admin/credentials', requireAdmin, (_req, res) => {
  const rows = db.prepare(`
    SELECT role_key, display_name, is_admin, franchise_code, failed_attempts, locked_until, updated_at
    FROM auth_credentials
    ORDER BY is_admin DESC, role_key ASC
  `).all();
  res.json(rows.map((r) => ({
    roleKey: r.role_key,
    displayName: r.display_name,
    isAdmin: Boolean(r.is_admin),
    franchiseCode: r.franchise_code,
    failedAttempts: r.failed_attempts,
    lockedUntil: r.locked_until,
    updatedAt: r.updated_at,
  })));
});

app.post('/api/admin/pins/reset', requireAdmin, (req, res) => {
  const { roleKey, newPin } = req.body || {};
  const key = String(roleKey || '').toUpperCase();
  const cleanPin = String(newPin || '').trim();
  if (!/^\d{4,10}$/.test(cleanPin)) {
    return res.status(400).json({ error: 'PIN must be 4 to 10 digits.' });
  }
  const existing = db.prepare('SELECT * FROM auth_credentials WHERE role_key = ?').get(key);
  if (!existing) return res.status(404).json({ error: 'Account not found.' });

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE auth_credentials
    SET pin_hash = ?, failed_attempts = 0, locked_until = NULL, updated_at = ?
    WHERE role_key = ?
  `).run(hashPin(cleanPin), now, key);

  // Revoke existing sessions for that account for security (unless admin changing own? Keep current session)
  if (key !== req.session.roleKey) {
    db.prepare('UPDATE sessions SET revoked = 1 WHERE role_key = ?').run(key);
  } else {
    db.prepare('UPDATE sessions SET revoked = 1 WHERE role_key = ? AND token_hash != ?').run(key, req.session.tokenHash);
  }

  logAudit(db, {
    actor: req.session.displayName,
    roleKey: req.session.roleKey,
    action: 'PIN_CHANGED',
    target: key,
    details: { revokedSessions: true },
    ip: req.clientIp,
  });

  res.json({ ok: true, roleKey: key, updatedAt: now });
});

app.post('/api/admin/pins/unlock', requireAdmin, (req, res) => {
  const key = String(req.body?.roleKey || '').toUpperCase();
  db.prepare('UPDATE auth_credentials SET failed_attempts = 0, locked_until = NULL WHERE role_key = ?').run(key);
  logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'ACCOUNT_UNLOCKED', target: key, ip: req.clientIp });
  res.json({ ok: true });
});

app.get('/api/admin/sessions', requireAdmin, (_req, res) => {
  const rows = db.prepare(`
    SELECT s.token_hash, s.role_key, c.display_name, s.is_admin, s.franchise_code,
           s.created_at, s.last_active_at, s.expires_at, s.revoked, s.ip_address
    FROM sessions s
    JOIN auth_credentials c ON c.role_key = s.role_key
    ORDER BY s.last_active_at DESC
    LIMIT 100
  `).all();
  res.json(rows.map((r) => ({
    sessionId: r.token_hash.slice(0, 12),
    tokenHash: r.token_hash,
    roleKey: r.role_key,
    displayName: r.display_name,
    isAdmin: Boolean(r.is_admin),
    franchiseCode: r.franchise_code,
    createdAt: r.created_at,
    lastActiveAt: r.last_active_at,
    expiresAt: r.expires_at,
    revoked: Boolean(r.revoked),
    ipAddress: r.ip_address,
  })));
});

app.post('/api/admin/sessions/revoke', requireAdmin, (req, res) => {
  const { tokenHash, revokeAllForRole } = req.body || {};
  if (revokeAllForRole) {
    db.prepare('UPDATE sessions SET revoked = 1 WHERE role_key = ? AND token_hash != ?')
      .run(String(revokeAllForRole).toUpperCase(), req.session.tokenHash);
    logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'SESSIONS_REVOKED_ROLE', target: revokeAllForRole, ip: req.clientIp });
  } else if (tokenHash) {
    db.prepare('UPDATE sessions SET revoked = 1 WHERE token_hash = ?').run(tokenHash);
    logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'SESSION_REVOKED', target: tokenHash.slice(0, 12), ip: req.clientIp });
  }
  res.json({ ok: true });
});

app.get('/api/admin/audit-logs', requireAdmin, (req, res) => {
  const limit = Math.min(300, Number(req.query.limit || 120));
  const rows = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?').all(limit);
  res.json(rows);
});

app.put('/api/admin/franchises/:code', requireAdmin, (req, res) => {
  const code = req.params.code.toUpperCase();
  const { purseLeftCr, spentCr, homeVenue, defaultPitch } = req.body || {};
  const existing = db.prepare('SELECT * FROM franchises WHERE code = ?').get(code);
  if (!existing) return res.status(404).json({ error: 'Franchise not found.' });

  const pitch = defaultPitch && PITCH_TYPES.includes(defaultPitch) ? defaultPitch : existing.default_pitch;
  const newPurse = purseLeftCr !== undefined ? (purseLeftCr === null || purseLeftCr === '' ? null : Number(purseLeftCr)) : existing.purse_left_cr;
  const newSpent = spentCr !== undefined ? (spentCr === null || spentCr === '' ? null : Number(spentCr)) : existing.spent_cr;
  db.prepare(`
    UPDATE franchises
    SET purse_left_cr = ?, spent_cr = ?, purse_display = ?, spent_display = ?,
        home_venue = ?, default_pitch = ?
    WHERE code = ?
  `).run(
    newPurse,
    newSpent,
    newPurse === null ? '—' : `Rs ${newPurse.toFixed(2)} Cr`,
    newSpent === null ? '—' : `Rs ${newSpent.toFixed(2)} Cr`,
    homeVenue ?? existing.home_venue,
    pitch,
    code
  );
  logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'FRANCHISE_UPDATED', target: code, details: req.body, ip: req.clientIp });
  res.json(formatFranchiseRow(db.prepare('SELECT * FROM franchises WHERE code = ?').get(code)));
});

// ---------------------------------------------------------------------------
// 4. FRANCHISES & TEAM MANAGEMENT (Lineups, Playing XI, Tactics)
// ---------------------------------------------------------------------------
app.get('/api/franchises', (_req, res) => {
  const franchises = db.prepare('SELECT * FROM franchises').all().map(formatFranchiseRow);
  const allPlayers = db.prepare('SELECT * FROM players WHERE team_code IS NOT NULL').all();
  const enriched = franchises.map((f) => {
    const sq = allPlayers.filter((p) => p.team_code === f.code);
    const osCount = sq.filter((p) => p.overseas).length;
    const avgBat = sq.length ? Math.round(sq.reduce((s, p) => s + p.bat, 0) / sq.length) : 0;
    const avgBowl = sq.length ? Math.round(sq.reduce((s, p) => s + p.bowl, 0) / sq.length) : 0;
    const avgField = sq.length ? Math.round(sq.reduce((s, p) => s + p.field, 0) / sq.length) : 0;
    return {
      ...f,
      squadCount: sq.length,
      overseasCount: osCount,
      wkCount: sq.filter((p) => p.role === 'WK').length,
      batCount: sq.filter((p) => p.role === 'BAT').length,
      arCount: sq.filter((p) => p.role === 'AR').length,
      bowlCount: sq.filter((p) => p.role === 'BOWL').length,
      avgBat,
      avgBowl,
      avgField,
    };
  });
  res.json(enriched);
});

app.get('/api/franchises/:code', (req, res) => {
  const code = req.params.code.toUpperCase();
  const f = db.prepare('SELECT * FROM franchises WHERE code = ?').get(code);
  if (!f) return res.status(404).json({ error: 'Franchise not found.' });
  const squad = db.prepare('SELECT * FROM players WHERE team_code = ? ORDER BY role, bat DESC, bowl DESC').all(code).map(formatPlayerRow);
  const lineup = getTeamLineup(db, code);
  const matchHistory = db.prepare(`
    SELECT * FROM matches WHERE (home_code = ? OR away_code = ?) AND status = 'COMPLETED' ORDER BY id DESC LIMIT 30
  `).all(code, code).map((r) => hydrateMatch(r));
  res.json({ franchise: formatFranchiseRow(f), squad, lineup, matchHistory });
});

app.put('/api/franchises/:code/lineup', requireTeamOrAdmin((req) => req.params.code), (req, res) => {
  const code = req.params.code.toUpperCase();
  const { playingXi, captainId, wicketkeeperId, impactPlayerId, battingOrder, battingTactics, bowlingTactics, bowlingPlan } = req.body || {};

  if (!Array.isArray(playingXi) || playingXi.length !== 11) {
    return res.status(400).json({ error: 'Playing XI must contain exactly 11 players.' });
  }
  const squadRows = db.prepare('SELECT * FROM players WHERE team_code = ?').all(code);
  const squadMap = new Map(squadRows.map((p) => [p.id, p]));
  const selected = [];
  for (const id of playingXi) {
    const p = squadMap.get(Number(id));
    if (!p) return res.status(400).json({ error: `Player ID ${id} does not belong to ${code}.` });
    if (selected.some((x) => x.id === p.id)) return res.status(400).json({ error: 'Duplicate player in Playing XI.' });
    selected.push(p);
  }
  const osCount = selected.filter((p) => p.overseas).length;
  if (osCount > 4) {
    return res.status(400).json({ error: `Playing XI can include at most 4 overseas players (selected ${osCount}).` });
  }

  // Validate batting & bowling tactics strictly
  const cleanBatTactics = {};
  if (battingTactics && typeof battingTactics === 'object') {
    for (const [k, v] of Object.entries(battingTactics)) {
      if (BATTING_APPROACHES.includes(v)) cleanBatTactics[k] = v;
    }
  }
  const cleanBowlTactics = {};
  if (bowlingTactics && typeof bowlingTactics === 'object') {
    for (const [k, v] of Object.entries(bowlingTactics)) {
      if (BOWLING_APPROACHES.includes(v)) cleanBowlTactics[k] = v;
    }
  }

  const order = Array.isArray(battingOrder) && battingOrder.length === 11 ? battingOrder.map(Number) : playingXi.map(Number);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO team_lineups (
      team_code, playing_xi_json, captain_id, wicketkeeper_id, impact_player_id,
      batting_order_json, batting_tactics_json, bowling_tactics_json, bowling_plan_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(team_code) DO UPDATE SET
      playing_xi_json = excluded.playing_xi_json,
      captain_id = excluded.captain_id,
      wicketkeeper_id = excluded.wicketkeeper_id,
      impact_player_id = excluded.impact_player_id,
      batting_order_json = excluded.batting_order_json,
      batting_tactics_json = excluded.batting_tactics_json,
      bowling_tactics_json = excluded.bowling_tactics_json,
      bowling_plan_json = excluded.bowling_plan_json,
      updated_at = excluded.updated_at
  `).run(
    code,
    JSON.stringify(playingXi.map(Number)),
    captainId ? Number(captainId) : null,
    wicketkeeperId ? Number(wicketkeeperId) : null,
    impactPlayerId ? Number(impactPlayerId) : null,
    JSON.stringify(order),
    JSON.stringify(cleanBatTactics),
    JSON.stringify(cleanBowlTactics),
    JSON.stringify(bowlingPlan || {}),
    now
  );

  logAudit(db, { actor: req.session.displayName, roleKey: req.session.roleKey, action: 'LINEUP_SAVED', target: code, ip: req.clientIp });
  res.json(getTeamLineup(db, code));
});

// ---------------------------------------------------------------------------
// 5. PLAYER DATABASE, AUCTION POOL & RECONCILIATION
// ---------------------------------------------------------------------------
app.get('/api/players', (req, res) => {
  const { search = '', role = '', team = '', overseas = '', source = '' } = req.query;
  const clauses = [];
  const params = [];
  if (search) {
    clauses.push('name LIKE ?');
    params.push(`%${search}%`);
  }
  if (role && ['WK', 'BAT', 'AR', 'BOWL'].includes(role)) {
    clauses.push('role = ?');
    params.push(role);
  }
  if (team === 'UNASSIGNED') {
    clauses.push('team_code IS NULL');
  } else if (team) {
    clauses.push('team_code = ?');
    params.push(team.toUpperCase());
  }
  if (overseas === 'true') clauses.push('overseas = 1');
  if (overseas === 'false') clauses.push('overseas = 0');
  if (source) {
    clauses.push('source = ?');
    params.push(source);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM players ${where} ORDER BY COALESCE(pdf1_no, 9999), id`).all(...params);
  res.json(rows.map(formatPlayerRow));
});

app.get('/api/auction-pool', (req, res) => {
  const { section = '', role = '', search = '' } = req.query;
  const clauses = [];
  const params = [];
  if (section) {
    clauses.push('section = ?');
    params.push(section);
  }
  if (role) {
    clauses.push('role = ?');
    params.push(role);
  }
  if (search) {
    clauses.push('name LIKE ?');
    params.push(`%${search}%`);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM auction_pool ${where} ORDER BY pdf1_no`).all(...params);
  res.json(rows.map((r) => ({
    pdf1No: r.pdf1_no,
    name: r.name,
    section: r.section,
    teamOrSet: r.team_or_set,
    categoryOrRole: r.category_or_role,
    role: r.role,
    overseas: Boolean(r.overseas),
    pdf1Bat: r.pdf1_bat,
    pdf1Bowl: r.pdf1_bowl,
    pdf1Field: r.pdf1_field,
    provisional: Boolean(r.provisional),
    matchedPdf2: Boolean(r.matched_pdf2),
    pdf2Team: r.pdf2_team,
    pdf2Name: r.pdf2_name,
    basePriceCr: r.base_price_cr,
  })));
});

app.get('/api/reconciliation', (_req, res) => {
  const row = db.prepare("SELECT value FROM meta_store WHERE key = 'reconciliation_report'").get();
  res.json(row ? JSON.parse(row.value) : {});
});

app.post('/api/players', requireAdmin, (req, res) => {
  const { name, role, overseas, bowlingStyle = 'PACE', bat, bowl, field, teamCode, priceCr, basePriceCr = 0.5, photoUrl = null } = req.body || {};
  if (!name || !['WK', 'BAT', 'AR', 'BOWL'].includes(role)) {
    return res.status(400).json({ error: 'Valid name and role (WK, BAT, AR, BOWL) are required.' });
  }
  const b = Number(bat), bo = Number(bowl), fi = Number(field);
  if ([b, bo, fi].some((v) => Number.isNaN(v) || v < 0 || v > 100)) {
    return res.status(400).json({ error: 'Ratings (bat, bowl, field) must be between 0 and 100.' });
  }
  const now = new Date().toISOString();
  const result = db.prepare(`
    INSERT INTO players (
      name, role, overseas, nationality, bowling_style, bat, bowl, field,
      orig_bat, orig_bowl, orig_field, provisional, source, team_code, squad_status,
      price_cr, base_price_cr, photo_url, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'MANUAL', ?, ?, ?, ?, ?, ?)
  `).run(
    name.trim(), role, overseas ? 1 : 0, overseas ? 'Overseas' : 'India',
    bowlingStyle === 'SPIN' ? 'SPIN' : 'PACE',
    b, bo, fi, b, bo, fi,
    teamCode ? teamCode.toUpperCase() : null,
    teamCode ? 'NEW' : 'POOL_MANUAL',
    priceCr !== undefined && priceCr !== '' && priceCr !== null ? Number(priceCr) : null,
    Number(basePriceCr || 0.5),
    photoUrl || null,
    now
  );
  const created = formatPlayerRow(db.prepare('SELECT * FROM players WHERE id = ?').get(result.lastInsertRowid));
  logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'PLAYER_ADDED', target: created.name, details: created, ip: req.clientIp });
  res.status(201).json(created);
});

app.put('/api/players/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM players WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Player not found.' });

  const { name, role, overseas, bowlingStyle, bat, bowl, field, teamCode, squadStatus, priceCr, basePriceCr, photoUrl } = req.body || {};
  const b = bat !== undefined ? Number(bat) : existing.bat;
  const bo = bowl !== undefined ? Number(bowl) : existing.bowl;
  const fi = field !== undefined ? Number(field) : existing.field;
  if ([b, bo, fi].some((v) => Number.isNaN(v) || v < 0 || v > 100)) {
    return res.status(400).json({ error: 'Ratings must be 0–100.' });
  }
  const newRole = role && ['WK', 'BAT', 'AR', 'BOWL'].includes(role) ? role : existing.role;
  const newOs = overseas !== undefined ? (overseas ? 1 : 0) : existing.overseas;
  const newTeam = teamCode === '' || teamCode === null ? null : teamCode !== undefined ? teamCode.toUpperCase() : existing.team_code;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE players
    SET name = ?, role = ?, overseas = ?, nationality = ?, bowling_style = ?,
        bat = ?, bowl = ?, field = ?, team_code = ?, squad_status = ?,
        price_cr = ?, base_price_cr = ?, photo_url = ?, updated_at = ?
    WHERE id = ?
  `).run(
    name ?? existing.name,
    newRole,
    newOs,
    newOs ? 'Overseas' : 'India',
    bowlingStyle === 'SPIN' || bowlingStyle === 'PACE' ? bowlingStyle : existing.bowling_style,
    b, bo, fi,
    newTeam,
    squadStatus ?? existing.squad_status,
    priceCr === '' || priceCr === null ? null : priceCr !== undefined ? Number(priceCr) : existing.price_cr,
    basePriceCr !== undefined ? Number(basePriceCr) : existing.base_price_cr,
    photoUrl !== undefined ? photoUrl || null : existing.photo_url,
    now,
    id
  );
  const updated = formatPlayerRow(db.prepare('SELECT * FROM players WHERE id = ?').get(id));
  logAudit(db, {
    actor: req.session.displayName,
    roleKey: 'ADMIN',
    action: 'PLAYER_UPDATED',
    target: updated.name,
    details: { before: { bat: existing.bat, bowl: existing.bowl, field: existing.field, team: existing.team_code }, after: { bat: b, bowl: bo, field: fi, team: newTeam } },
    ip: req.clientIp,
  });
  res.json(updated);
});

app.delete('/api/players/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM players WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Player not found.' });
  db.prepare('DELETE FROM players WHERE id = ?').run(id);
  logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'PLAYER_DELETED', target: existing.name, ip: req.clientIp });
  res.json({ ok: true });
});

app.get('/api/players/export', requireAuth, (req, res) => {
  const fmt = String(req.query.format || 'json').toLowerCase();
  const rows = db.prepare('SELECT * FROM players ORDER BY COALESCE(pdf1_no, 9999), id').all().map(formatPlayerRow);
  if (fmt === 'csv') {
    const headers = ['id', 'pdf1No', 'name', 'role', 'overseas', 'bowlingStyle', 'bat', 'bowl', 'field', 'teamCode', 'squadStatus', 'priceCr', 'basePriceCr', 'source'];
    const csv = [
      headers.join(','),
      ...rows.map((r) => headers.map((h) => JSON.stringify(r[h] ?? '')).join(',')),
    ].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="ipl_universe_players.csv"');
    return res.send(csv);
  }
  res.setHeader('Content-Disposition', 'attachment; filename="ipl_universe_players.json"');
  res.json(rows);
});

app.post('/api/players/import', requireAdmin, (req, res) => {
  const { players: list } = req.body || {};
  if (!Array.isArray(list) || !list.length) {
    return res.status(400).json({ error: 'Provide a non-empty players array.' });
  }
  const now = new Date().toISOString();
  let updatedCount = 0;
  let insertedCount = 0;
  db.exec('BEGIN TRANSACTION;');
  try {
    for (const p of list) {
      if (!p.name || !['WK', 'BAT', 'AR', 'BOWL'].includes(p.role)) continue;
      const bat = Math.max(0, Math.min(100, Number(p.bat ?? 50)));
      const bowl = Math.max(0, Math.min(100, Number(p.bowl ?? 50)));
      const field = Math.max(0, Math.min(100, Number(p.field ?? 70)));
      const existing = p.id ? db.prepare('SELECT id FROM players WHERE id = ?').get(Number(p.id)) : db.prepare('SELECT id FROM players WHERE LOWER(name) = LOWER(?)').get(p.name.trim());
      if (existing) {
        db.prepare(`
          UPDATE players SET role = ?, overseas = ?, bat = ?, bowl = ?, field = ?, team_code = ?, price_cr = ?, updated_at = ?
          WHERE id = ?
        `).run(p.role, p.overseas ? 1 : 0, bat, bowl, field, p.teamCode || null, p.priceCr ?? null, now, existing.id);
        updatedCount++;
      } else {
        db.prepare(`
          INSERT INTO players (name, role, overseas, nationality, bowling_style, bat, bowl, field, orig_bat, orig_bowl, orig_field, source, team_code, price_cr, base_price_cr, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'IMPORT', ?, ?, ?, ?)
        `).run(
          p.name.trim(), p.role, p.overseas ? 1 : 0, p.overseas ? 'Overseas' : 'India',
          p.bowlingStyle === 'SPIN' ? 'SPIN' : 'PACE', bat, bowl, field, bat, bowl, field,
          p.teamCode || null, p.priceCr ?? null, Number(p.basePriceCr || 0.5), now
        );
        insertedCount++;
      }
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ error: err.message });
  }
  logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'PLAYERS_BULK_IMPORT', target: `${insertedCount + updatedCount} players`, details: { insertedCount, updatedCount }, ip: req.clientIp });
  res.json({ ok: true, insertedCount, updatedCount });
});

// ---------------------------------------------------------------------------
// 6. MANUAL IPL MEGA AUCTION ROOM
// ---------------------------------------------------------------------------
function hydrateAuctionSession(sessionRow) {
  if (!sessionRow) return null;
  const lots = db.prepare('SELECT * FROM auction_lots WHERE session_id = ? ORDER BY id').all(sessionRow.id);
  const bids = db.prepare('SELECT * FROM auction_bids WHERE session_id = ? ORDER BY id DESC LIMIT 40').all(sessionRow.id);
  const purses = JSON.parse(sessionRow.purses_json);
  const franchises = db.prepare('SELECT * FROM franchises').all().map(formatFranchiseRow);

  const teamStats = franchises.map((f) => {
    const sold = lots.filter((l) => l.status === 'SOLD' && l.sold_team === f.code);
    return {
      code: f.code,
      name: f.name,
      primaryColor: f.primaryColor,
      accentColor: f.accentColor,
      purseLeftCr: Number((purses[f.code] ?? sessionRow.default_purse_cr).toFixed(2)),
      spentCr: Number(sold.reduce((s, l) => s + (l.sold_price_cr || 0), 0).toFixed(2)),
      squadCount: sold.length,
      overseasCount: sold.filter((l) => l.overseas).length,
      roles: {
        WK: sold.filter((l) => l.role === 'WK').length,
        BAT: sold.filter((l) => l.role === 'BAT').length,
        AR: sold.filter((l) => l.role === 'AR').length,
        BOWL: sold.filter((l) => l.role === 'BOWL').length,
      },
      players: sold.map((l) => ({ playerId: l.player_id, name: l.player_name, role: l.role, overseas: Boolean(l.overseas), priceCr: l.sold_price_cr })),
    };
  });

  const activeLot = sessionRow.current_lot_player_id
    ? lots.find((l) => l.player_id === sessionRow.current_lot_player_id)
    : null;
  const activePlayer = activeLot
    ? formatPlayerRow(db.prepare('SELECT * FROM players WHERE id = ?').get(activeLot.player_id))
    : null;

  return {
    id: sessionRow.id,
    name: sessionRow.name,
    status: sessionRow.status,
    defaultPurseCr: sessionRow.default_purse_cr,
    currentBidCr: sessionRow.current_bid_cr,
    currentBidTeam: sessionRow.current_bid_team,
    nextIncrementCr: getNextBidIncrement(sessionRow.current_bid_cr || (activeLot?.base_price_cr ?? 0.5)),
    activePlayer,
    activeLot: activeLot
      ? {
          id: activeLot.id,
          playerId: activeLot.player_id,
          name: activeLot.player_name,
          role: activeLot.role,
          overseas: Boolean(activeLot.overseas),
          basePriceCr: activeLot.base_price_cr,
          status: activeLot.status,
        }
      : null,
    bidHistory: JSON.parse(sessionRow.bid_history_json || '[]'),
    recentBids: bids,
    teamStats,
    lotsSummary: {
      total: lots.length,
      pending: lots.filter((l) => l.status === 'PENDING').length,
      sold: lots.filter((l) => l.status === 'SOLD').length,
      unsold: lots.filter((l) => l.status === 'UNSOLD').length,
    },
    lots: lots.map((l) => ({
      id: l.id,
      playerId: l.player_id,
      name: l.player_name,
      role: l.role,
      overseas: Boolean(l.overseas),
      basePriceCr: l.base_price_cr,
      status: l.status,
      soldTeam: l.sold_team,
      soldPriceCr: l.sold_price_cr,
    })),
    createdAt: sessionRow.created_at,
    completedAt: sessionRow.completed_at,
  };
}

app.get('/api/auction/sessions', (_req, res) => {
  const rows = db.prepare('SELECT * FROM auction_sessions ORDER BY id DESC').all();
  res.json(rows.map((r) => ({
    id: r.id,
    name: r.name,
    status: r.status,
    defaultPurseCr: r.default_purse_cr,
    createdAt: r.created_at,
    completedAt: r.completed_at,
  })));
});

app.get('/api/auction/active', (_req, res) => {
  const row = db.prepare("SELECT * FROM auction_sessions WHERE status IN ('ACTIVE','PAUSED') ORDER BY id DESC LIMIT 1").get()
    || db.prepare('SELECT * FROM auction_sessions ORDER BY id DESC LIMIT 1').get();
  res.json(hydrateAuctionSession(row));
});

app.get('/api/auction/sessions/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM auction_sessions WHERE id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Auction session not found.' });
  res.json(hydrateAuctionSession(row));
});

app.post('/api/auction/sessions', requireAdmin, (req, res) => {
  const { name = 'IPL 2027 Mega Auction', defaultPurseCr = 120.0, poolScope = 'ALL' } = req.body || {};
  const franchises = db.prepare('SELECT code FROM franchises').all();
  const purses = Object.fromEntries(franchises.map((f) => [f.code, Number(defaultPurseCr)]));
  const now = new Date().toISOString();

  // Archive any currently active sessions
  db.prepare("UPDATE auction_sessions SET status = 'ARCHIVED' WHERE status = 'ACTIVE'").run();

  const resIns = db.prepare(`
    INSERT INTO auction_sessions (name, status, default_purse_cr, purses_json, bid_history_json, created_at)
    VALUES (?, 'ACTIVE', ?, ?, '[]', ?)
  `).run(name, Number(defaultPurseCr), JSON.stringify(purses), now);
  const sessionId = Number(resIns.lastInsertRowid);

  // Populate lots (ALL = 476 master players, UNASSIGNED = players not in PDF 2 squads)
  const players = poolScope === 'UNASSIGNED'
    ? db.prepare('SELECT * FROM players WHERE team_code IS NULL ORDER BY MAX(bat, bowl) DESC, name').all()
    : db.prepare('SELECT * FROM players ORDER BY MAX(bat, bowl) DESC, name').all();

  const insertLot = db.prepare(`
    INSERT INTO auction_lots (session_id, player_id, player_name, role, overseas, base_price_cr, status, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?)
  `);
  db.exec('BEGIN TRANSACTION;');
  try {
    for (const p of players) {
      insertLot.run(sessionId, p.id, p.name, p.role, p.overseas, p.base_price_cr || 0.5, now);
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const hydrated = hydrateAuctionSession(db.prepare('SELECT * FROM auction_sessions WHERE id = ?').get(sessionId));
  logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'AUCTION_CREATED', target: name, details: { poolScope, count: players.length }, ip: req.clientIp });
  broadcast('AUCTION_UPDATE', hydrated);
  res.status(201).json(hydrated);
});

app.post('/api/auction/sessions/:id/start-lot', requireAdmin, (req, res) => {
  const sessionId = Number(req.params.id);
  const { playerId } = req.body || {};
  const session = db.prepare('SELECT * FROM auction_sessions WHERE id = ?').get(sessionId);
  if (!session) return res.status(404).json({ error: 'Auction session not found.' });

  const lot = playerId
    ? db.prepare('SELECT * FROM auction_lots WHERE session_id = ? AND player_id = ?').get(sessionId, Number(playerId))
    : db.prepare("SELECT * FROM auction_lots WHERE session_id = ? AND status = 'PENDING' ORDER BY id LIMIT 1").get(sessionId);

  if (!lot) return res.status(404).json({ error: 'No pending player lot found.' });

  const now = new Date().toISOString();
  db.prepare("UPDATE auction_lots SET status = 'PENDING' WHERE session_id = ? AND status = 'ACTIVE'").run(sessionId);
  db.prepare("UPDATE auction_lots SET status = 'ACTIVE', updated_at = ? WHERE id = ?").run(now, lot.id);
  db.prepare(`
    UPDATE auction_sessions
    SET current_lot_player_id = ?, current_bid_cr = 0, current_bid_team = NULL, bid_history_json = '[]'
    WHERE id = ?
  `).run(lot.player_id, sessionId);

  const hydrated = hydrateAuctionSession(db.prepare('SELECT * FROM auction_sessions WHERE id = ?').get(sessionId));
  broadcast('AUCTION_UPDATE', hydrated);
  res.json(hydrated);
});

app.post('/api/auction/sessions/:id/bid', requireAdmin, (req, res) => {
  const sessionId = Number(req.params.id);
  const { teamCode, amountCr } = req.body || {};
  const code = String(teamCode || '').toUpperCase();
  const session = db.prepare('SELECT * FROM auction_sessions WHERE id = ?').get(sessionId);
  if (!session || !session.current_lot_player_id) {
    return res.status(400).json({ error: 'No active player on the auction block.' });
  }
  const lot = db.prepare('SELECT * FROM auction_lots WHERE session_id = ? AND player_id = ?').get(sessionId, session.current_lot_player_id);
  const purses = JSON.parse(session.purses_json);
  if (purses[code] === undefined) return res.status(400).json({ error: 'Invalid franchise code.' });

  const soldForTeam = db.prepare("SELECT * FROM auction_lots WHERE session_id = ? AND status = 'SOLD' AND sold_team = ?").all(sessionId, code);
  if (soldForTeam.length >= 25) {
    return res.status(400).json({ error: `${code} has reached the maximum squad size of 25 players.` });
  }
  const osForTeam = soldForTeam.filter((l) => l.overseas).length;
  if (lot.overseas && osForTeam >= 8) {
    return res.status(400).json({ error: `${code} has reached the maximum limit of 8 overseas players.` });
  }

  const nextMin = session.current_bid_team
    ? Number((session.current_bid_cr + getNextBidIncrement(session.current_bid_cr)).toFixed(2))
    : Number(lot.base_price_cr.toFixed(2));
  const bidAmount = amountCr !== undefined ? Number(Number(amountCr).toFixed(2)) : nextMin;

  if (bidAmount < nextMin) {
    return res.status(400).json({ error: `Bid must be at least Rs ${nextMin.toFixed(2)} Cr.` });
  }
  if (bidAmount > purses[code]) {
    return res.status(400).json({ error: `${code} only has Rs ${purses[code].toFixed(2)} Cr remaining.` });
  }

  const history = JSON.parse(session.bid_history_json || '[]');
  const now = new Date().toISOString();
  history.unshift({ teamCode: code, amountCr: bidAmount, ts: now });

  db.prepare(`
    UPDATE auction_sessions
    SET current_bid_cr = ?, current_bid_team = ?, bid_history_json = ?
    WHERE id = ?
  `).run(bidAmount, code, JSON.stringify(history), sessionId);

  db.prepare(`
    INSERT INTO auction_bids (session_id, player_id, team_code, amount_cr, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(sessionId, lot.player_id, code, bidAmount, now);

  const hydrated = hydrateAuctionSession(db.prepare('SELECT * FROM auction_sessions WHERE id = ?').get(sessionId));
  broadcast('AUCTION_UPDATE', hydrated);
  res.json(hydrated);
});

app.post('/api/auction/sessions/:id/undo', requireAdmin, (req, res) => {
  const sessionId = Number(req.params.id);
  const session = db.prepare('SELECT * FROM auction_sessions WHERE id = ?').get(sessionId);
  if (!session) return res.status(404).json({ error: 'Auction not found.' });
  const history = JSON.parse(session.bid_history_json || '[]');
  history.shift();
  const prev = history[0] || null;
  db.prepare(`
    UPDATE auction_sessions
    SET current_bid_cr = ?, current_bid_team = ?, bid_history_json = ?
    WHERE id = ?
  `).run(prev ? prev.amountCr : 0, prev ? prev.teamCode : null, JSON.stringify(history), sessionId);
  const hydrated = hydrateAuctionSession(db.prepare('SELECT * FROM auction_sessions WHERE id = ?').get(sessionId));
  broadcast('AUCTION_UPDATE', hydrated);
  res.json(hydrated);
});

app.post('/api/auction/sessions/:id/sell', requireAdmin, (req, res) => {
  const sessionId = Number(req.params.id);
  const session = db.prepare('SELECT * FROM auction_sessions WHERE id = ?').get(sessionId);
  if (!session || !session.current_lot_player_id || !session.current_bid_team) {
    return res.status(400).json({ error: 'No winning bid placed yet.' });
  }
  const lot = db.prepare('SELECT * FROM auction_lots WHERE session_id = ? AND player_id = ?').get(sessionId, session.current_lot_player_id);
  const purses = JSON.parse(session.purses_json);
  const team = session.current_bid_team;
  const price = Number(session.current_bid_cr.toFixed(2));
  purses[team] = Number((purses[team] - price).toFixed(2));
  const now = new Date().toISOString();

  db.prepare("UPDATE auction_lots SET status = 'SOLD', sold_team = ?, sold_price_cr = ?, updated_at = ? WHERE id = ?")
    .run(team, price, now, lot.id);
  db.prepare(`
    UPDATE auction_sessions
    SET purses_json = ?, current_lot_player_id = NULL, current_bid_cr = 0, current_bid_team = NULL, bid_history_json = '[]'
    WHERE id = ?
  `).run(JSON.stringify(purses), sessionId);

  logAudit(db, {
    actor: req.session.displayName,
    roleKey: 'ADMIN',
    action: 'AUCTION_SOLD',
    target: `${lot.player_name} -> ${team}`,
    details: { priceCr: price },
    ip: req.clientIp,
  });

  const hydrated = hydrateAuctionSession(db.prepare('SELECT * FROM auction_sessions WHERE id = ?').get(sessionId));
  const announcement = { type: 'SOLD', playerName: lot.player_name, teamCode: team, priceCr: price };
  broadcast('AUCTION_EVENT', announcement);
  broadcast('AUCTION_UPDATE', hydrated);
  res.json({ session: hydrated, announcement });
});

app.post('/api/auction/sessions/:id/unsold', requireAdmin, (req, res) => {
  const sessionId = Number(req.params.id);
  const session = db.prepare('SELECT * FROM auction_sessions WHERE id = ?').get(sessionId);
  if (!session || !session.current_lot_player_id) {
    return res.status(400).json({ error: 'No active lot.' });
  }
  const lot = db.prepare('SELECT * FROM auction_lots WHERE session_id = ? AND player_id = ?').get(sessionId, session.current_lot_player_id);
  const now = new Date().toISOString();
  db.prepare("UPDATE auction_lots SET status = 'UNSOLD', updated_at = ? WHERE id = ?").run(now, lot.id);
  db.prepare(`
    UPDATE auction_sessions
    SET current_lot_player_id = NULL, current_bid_cr = 0, current_bid_team = NULL, bid_history_json = '[]'
    WHERE id = ?
  `).run(sessionId);

  const hydrated = hydrateAuctionSession(db.prepare('SELECT * FROM auction_sessions WHERE id = ?').get(sessionId));
  const announcement = { type: 'UNSOLD', playerName: lot.player_name };
  broadcast('AUCTION_EVENT', announcement);
  broadcast('AUCTION_UPDATE', hydrated);
  res.json({ session: hydrated, announcement });
});

app.post('/api/auction/sessions/:id/apply-squads', requireAdmin, (req, res) => {
  const sessionId = Number(req.params.id);
  const session = db.prepare('SELECT * FROM auction_sessions WHERE id = ?').get(sessionId);
  if (!session) return res.status(404).json({ error: 'Auction session not found.' });
  const lots = db.prepare("SELECT * FROM auction_lots WHERE session_id = ? AND status = 'SOLD'").all(sessionId);
  const purses = JSON.parse(session.purses_json);
  const now = new Date().toISOString();

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('UPDATE players SET team_code = NULL, squad_status = \'AUCTION_POOL\', price_cr = NULL').run();
    for (const l of lots) {
      db.prepare('UPDATE players SET team_code = ?, squad_status = \'AUCTION_SOLD\', price_cr = ?, updated_at = ? WHERE id = ?')
        .run(l.sold_team, l.sold_price_cr, now, l.player_id);
    }
    for (const [code, purse] of Object.entries(purses)) {
      const spent = Number((session.default_purse_cr - purse).toFixed(2));
      db.prepare('UPDATE franchises SET purse_left_cr = ?, spent_cr = ?, purse_display = ?, spent_display = ? WHERE code = ?')
        .run(purse, spent, `Rs ${purse.toFixed(2)} Cr`, `Rs ${spent.toFixed(2)} Cr`, code);
    }
    db.prepare("UPDATE auction_sessions SET status = 'COMPLETED', completed_at = ? WHERE id = ?").run(now, sessionId);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ error: err.message });
  }
  logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'AUCTION_SQUADS_APPLIED', target: session.name, details: { soldCount: lots.length }, ip: req.clientIp });
  res.json({ ok: true, soldCount: lots.length });
});

// ---------------------------------------------------------------------------
// 7. MATCHES, TOSS, PITCH/WEATHER & LIVE CRICKET SIMULATION ENGINE
// ---------------------------------------------------------------------------
app.get('/api/matches', (req, res) => {
  const { seasonId, status } = req.query;
  const clauses = [];
  const params = [];
  if (seasonId) {
    clauses.push('season_id = ?');
    params.push(Number(seasonId));
  }
  if (status) {
    clauses.push('status = ?');
    params.push(status);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM matches ${where} ORDER BY COALESCE(match_no, 999), id DESC`).all(...params);
  res.json(rows.map((r) => hydrateMatch(r, false)));
});

app.get('/api/matches/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM matches WHERE id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Match not found.' });
  res.json(hydrateMatch(row, true));
});

app.post('/api/matches', requireAdmin, (req, res) => {
  const { seasonId, homeCode, awayCode, venue, pitchType, weather, scheduledOvers = 20, stage = 'EXHIBITION' } = req.body || {};
  const home = db.prepare('SELECT * FROM franchises WHERE code = ?').get(String(homeCode || '').toUpperCase());
  const away = db.prepare('SELECT * FROM franchises WHERE code = ?').get(String(awayCode || '').toUpperCase());
  if (!home || !away || home.code === away.code) {
    return res.status(400).json({ error: 'Choose two distinct valid IPL franchises.' });
  }
  const pitch = PITCH_TYPES.includes(pitchType) ? pitchType : home.default_pitch;
  const weatherObj = {
    temperature: weather?.temperature ?? home.default_temp,
    humidity: weather?.humidity ?? home.default_humidity,
    wind: weather?.wind ?? home.default_wind,
    cloudCover: weather?.cloudCover ?? home.default_cloud,
    dew: weather?.dew ?? home.default_dew,
    rain: Boolean(weather?.rain),
    rainReducedOvers: weather?.rain && weather?.rainReducedOvers ? Number(weather.rainReducedOvers) : null,
  };
  const now = new Date().toISOString();
  const sId = seasonId ? Number(seasonId) : db.prepare('SELECT id FROM seasons ORDER BY id DESC LIMIT 1').get()?.id || null;
  const result = db.prepare(`
    INSERT INTO matches (season_id, stage, home_code, away_code, venue, pitch_type, weather_json, scheduled_overs, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'TOSS', ?, ?)
  `).run(
    sId, stage, home.code, away.code,
    venue || home.home_venue, pitch, JSON.stringify(weatherObj),
    Number(scheduledOvers || 20), now, now
  );
  const created = hydrateMatch(db.prepare('SELECT * FROM matches WHERE id = ?').get(result.lastInsertRowid), false);
  logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'MATCH_CREATED', target: `${home.code} vs ${away.code}`, details: { pitch, venue: created.venue }, ip: req.clientIp });
  broadcast('MATCH_UPDATE', created);
  res.status(201).json(created);
});

app.put('/api/matches/:id/config', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM matches WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'Match not found.' });
  const { venue, pitchType, weather, scheduledOvers } = req.body || {};
  const pitch = pitchType && PITCH_TYPES.includes(pitchType) ? pitchType : row.pitch_type;
  const w = weather ? { ...JSON.parse(row.weather_json), ...weather } : JSON.parse(row.weather_json);
  db.prepare(`
    UPDATE matches SET venue = ?, pitch_type = ?, weather_json = ?, scheduled_overs = ?, updated_at = ?
    WHERE id = ?
  `).run(venue ?? row.venue, pitch, JSON.stringify(w), Number(scheduledOvers || row.scheduled_overs), new Date().toISOString(), id);
  const updated = hydrateMatch(db.prepare('SELECT * FROM matches WHERE id = ?').get(id), true);
  broadcast('MATCH_UPDATE', updated);
  res.json(updated);
});

app.post('/api/matches/:id/toss', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM matches WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'Match not found.' });

  const { winnerCode, decision, call = 'Heads', result = 'Heads' } = req.body || {};
  const validWinner = [row.home_code, row.away_code].includes(winnerCode) ? winnerCode : (Math.random() < 0.5 ? row.home_code : row.away_code);
  const validDecision = decision === 'bowl' ? 'bowl' : 'bat';
  const toss = { winnerCode: validWinner, decision: validDecision, call, result };

  const homeTeam = formatFranchiseRow(db.prepare('SELECT * FROM franchises WHERE code = ?').get(row.home_code));
  const awayTeam = formatFranchiseRow(db.prepare('SELECT * FROM franchises WHERE code = ?').get(row.away_code));
  const homePlayers = db.prepare('SELECT * FROM players WHERE team_code = ?').all(row.home_code).map(formatPlayerRow);
  const awayPlayers = db.prepare('SELECT * FROM players WHERE team_code = ?').all(row.away_code).map(formatPlayerRow);
  const homeLineup = getTeamLineup(db, row.home_code);
  const awayLineup = getTeamLineup(db, row.away_code);

  const state = computeInitialMatchState({
    matchId: id,
    homeTeam,
    awayTeam,
    homePlayers,
    awayPlayers,
    homeLineup,
    awayLineup,
    pitchType: row.pitch_type,
    weather: JSON.parse(row.weather_json),
    scheduledOvers: row.scheduled_overs,
    toss,
  });

  const now = new Date().toISOString();
  db.prepare('DELETE FROM match_deliveries WHERE match_id = ?').run(id);
  db.prepare(`
    UPDATE matches
    SET status = 'LIVE', toss_json = ?, lineups_json = ?, state_json = ?, result_summary = NULL, winner_code = NULL, margin_text = NULL, potm_json = NULL, updated_at = ?
    WHERE id = ?
  `).run(JSON.stringify(toss), JSON.stringify({ homeLineup, awayLineup }), JSON.stringify(state), now, id);

  const updated = hydrateMatch(db.prepare('SELECT * FROM matches WHERE id = ?').get(id), true);
  logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'MATCH_TOSS_COMPLETED', target: `Match #${id}`, details: toss, ip: req.clientIp });
  broadcast('MATCH_UPDATE', updated);
  res.json(updated);
});

app.post('/api/matches/:id/ball', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const autoContinueOver = req.body?.autoContinueOver !== false;
  const row = db.prepare('SELECT * FROM matches WHERE id = ?').get(id);
  if (!row || !row.state_json) return res.status(400).json({ error: 'Complete toss first before simulating.' });
  const state = JSON.parse(row.state_json);
  const result = simulateSingleBall(state, { autoContinueOver });
  saveMatchStateAndDeliveries(id, state, result.delivery ? [result.delivery] : []);
  if (state.status === 'COMPLETED') maybeAdvanceSeasonPlayoffs(row.season_id);
  const updated = hydrateMatch(db.prepare('SELECT * FROM matches WHERE id = ?').get(id), true);
  broadcast('MATCH_UPDATE', updated);
  res.json({ match: updated, ...result, state: undefined });
});

app.post('/api/matches/:id/over', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM matches WHERE id = ?').get(id);
  if (!row || !row.state_json) return res.status(400).json({ error: 'Complete toss first.' });
  const state = JSON.parse(row.state_json);
  const result = simulateFullOver(state);
  saveMatchStateAndDeliveries(id, state, result.deliveries);
  if (state.status === 'COMPLETED') maybeAdvanceSeasonPlayoffs(row.season_id);
  const updated = hydrateMatch(db.prepare('SELECT * FROM matches WHERE id = ?').get(id), true);
  broadcast('MATCH_UPDATE', updated);
  res.json(updated);
});

app.post('/api/matches/:id/second-innings', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM matches WHERE id = ?').get(id);
  if (!row || !row.state_json) return res.status(400).json({ error: 'Match not started.' });
  const state = JSON.parse(row.state_json);
  startSecondInnings(state);
  saveMatchStateAndDeliveries(id, state, []);
  const updated = hydrateMatch(db.prepare('SELECT * FROM matches WHERE id = ?').get(id), true);
  broadcast('MATCH_UPDATE', updated);
  res.json(updated);
});

app.post('/api/matches/:id/instant', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM matches WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'Match not found.' });

  let state = row.state_json ? JSON.parse(row.state_json) : null;
  if (!state) {
    // Auto-toss if match hadn't tossed yet
    const tossWinner = Math.random() < 0.5 ? row.home_code : row.away_code;
    const toss = { winnerCode: tossWinner, decision: Math.random() < 0.5 ? 'bat' : 'bowl', call: 'Heads', result: 'Heads' };
    const homeTeam = formatFranchiseRow(db.prepare('SELECT * FROM franchises WHERE code = ?').get(row.home_code));
    const awayTeam = formatFranchiseRow(db.prepare('SELECT * FROM franchises WHERE code = ?').get(row.away_code));
    const homePlayers = db.prepare('SELECT * FROM players WHERE team_code = ?').all(row.home_code).map(formatPlayerRow);
    const awayPlayers = db.prepare('SELECT * FROM players WHERE team_code = ?').all(row.away_code).map(formatPlayerRow);
    const homeLineup = getTeamLineup(db, row.home_code);
    const awayLineup = getTeamLineup(db, row.away_code);
    state = computeInitialMatchState({
      matchId: id, homeTeam, awayTeam, homePlayers, awayPlayers, homeLineup, awayLineup,
      pitchType: row.pitch_type, weather: JSON.parse(row.weather_json), scheduledOvers: row.scheduled_overs, toss,
    });
    db.prepare('UPDATE matches SET toss_json = ?, lineups_json = ? WHERE id = ?')
      .run(JSON.stringify(toss), JSON.stringify({ homeLineup, awayLineup }), id);
  }

  const result = simulateRestOfMatch(state);
  saveMatchStateAndDeliveries(id, state, result.deliveries);
  maybeAdvanceSeasonPlayoffs(row.season_id);
  const updated = hydrateMatch(db.prepare('SELECT * FROM matches WHERE id = ?').get(id), true);
  logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'MATCH_SIMULATED_INSTANT', target: `Match #${id}`, details: { result: updated.resultSummary }, ip: req.clientIp });
  broadcast('MATCH_UPDATE', updated);
  res.json(updated);
});

app.post('/api/matches/:id/tactics', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM matches WHERE id = ?').get(id);
  if (!row || !row.state_json) return res.status(400).json({ error: 'Match not live yet.' });
  const state = JSON.parse(row.state_json);
  const targetTeam = String(req.body?.teamCode || req.session.franchiseCode || '').toUpperCase();

  // Strict RBAC enforcement on backend!
  if (!req.session.isAdmin && req.session.franchiseCode !== targetTeam) {
    return res.status(403).json({ error: `Permission denied. You can only manage tactics for ${req.session.franchiseCode}.` });
  }

  try {
    const info = applyTeamTactics(state, targetTeam, req.body || {}, { immediate: Boolean(req.body?.continueSimulation) });
    if (req.body?.continueSimulation) {
      const inn = getActiveInnings(state);
      inn.awaitingOverTactics = false;
    }
    saveMatchStateAndDeliveries(id, state, []);
    const updated = hydrateMatch(db.prepare('SELECT * FROM matches WHERE id = ?').get(id), true);
    broadcast('MATCH_UPDATE', updated);
    res.json({ match: updated, ...info });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/matches/:id/reset', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM match_deliveries WHERE match_id = ?').run(id);
  db.prepare(`
    UPDATE matches
    SET status = 'TOSS', toss_json = NULL, state_json = NULL, result_summary = NULL, winner_code = NULL, margin_text = NULL, potm_json = NULL, updated_at = ?
    WHERE id = ?
  `).run(new Date().toISOString(), id);
  const updated = hydrateMatch(db.prepare('SELECT * FROM matches WHERE id = ?').get(id), true);
  logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'MATCH_RESET', target: `Match #${id}`, ip: req.clientIp });
  broadcast('MATCH_UPDATE', updated);
  res.json(updated);
});

// ---------------------------------------------------------------------------
// 8. TOURNAMENTS, SEASONS, STANDINGS, PLAYOFFS & STATISTICS
// ---------------------------------------------------------------------------
app.get('/api/seasons', (_req, res) => {
  const rows = db.prepare('SELECT * FROM seasons ORDER BY id DESC').all();
  res.json(rows.map((r) => ({
    id: r.id,
    name: r.name,
    year: r.year,
    format: r.format,
    status: r.status,
    championCode: r.champion_code,
    runnerUpCode: r.runner_up_code,
    orangeCap: r.orange_cap_json ? JSON.parse(r.orange_cap_json) : null,
    purpleCap: r.purple_cap_json ? JSON.parse(r.purple_cap_json) : null,
    mvp: r.mvp_json ? JSON.parse(r.mvp_json) : null,
    createdAt: r.created_at,
    completedAt: r.completed_at,
  })));
});

app.post('/api/seasons', requireAdmin, (req, res) => {
  const { name = 'IPL 2028', year = 2028, format = 'SINGLE_RR' } = req.body || {};
  const now = new Date().toISOString();
  const r = db.prepare('INSERT INTO seasons (name, year, format, status, created_at) VALUES (?, ?, ?, \'ACTIVE\', ?)')
    .run(name, Number(year), format, now);
  logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'SEASON_CREATED', target: name, ip: req.clientIp });
  res.status(201).json({ id: Number(r.lastInsertRowid), name, year: Number(year), format, status: 'ACTIVE' });
});

app.post('/api/seasons/:id/generate-fixtures', requireAdmin, (req, res) => {
  const seasonId = Number(req.params.id);
  const season = db.prepare('SELECT * FROM seasons WHERE id = ?').get(seasonId);
  if (!season) return res.status(404).json({ error: 'Season not found.' });

  const format = req.body?.format || season.format || 'SINGLE_RR';
  const franchises = db.prepare('SELECT * FROM franchises').all().map(formatFranchiseRow);
  const fMap = new Map(franchises.map((f) => [f.code, f]));
  const fixtures = generateLeagueFixtures(franchises.map((f) => f.code), format);
  const now = new Date().toISOString();

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare("DELETE FROM matches WHERE season_id = ? AND stage = 'LEAGUE' AND status IN ('SCHEDULED','TOSS')").run(seasonId);
    const ins = db.prepare(`
      INSERT INTO matches (season_id, match_no, stage, home_code, away_code, venue, pitch_type, weather_json, scheduled_overs, status, created_at, updated_at)
      VALUES (?, ?, 'LEAGUE', ?, ?, ?, ?, ?, 20, 'SCHEDULED', ?, ?)
    `);
    for (const fx of fixtures) {
      const home = fMap.get(fx.homeCode);
      ins.run(
        seasonId, fx.matchNo, fx.homeCode, fx.awayCode,
        home.homeVenue, home.defaultPitch,
        JSON.stringify({ temperature: home.defaultTemp, humidity: home.defaultHumidity, wind: home.defaultWind, cloudCover: home.defaultCloud, dew: home.defaultDew, rain: false }),
        now, now
      );
    }
    db.prepare('UPDATE seasons SET format = ? WHERE id = ?').run(format, seasonId);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ error: err.message });
  }
  logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'FIXTURES_GENERATED', target: season.name, details: { format, count: fixtures.length }, ip: req.clientIp });
  res.json({ ok: true, count: fixtures.length });
});

app.post('/api/seasons/:id/playoffs', requireAdmin, (req, res) => {
  const seasonId = Number(req.params.id);
  const franchises = db.prepare('SELECT * FROM franchises').all().map(formatFranchiseRow);
  const matches = db.prepare('SELECT * FROM matches WHERE season_id = ?').all(seasonId).map((r) => hydrateMatch(r));
  const standings = computeStandings(franchises, matches);
  if (standings.length < 4) return res.status(400).json({ error: 'Need at least 4 teams.' });

  const exists = matches.some((m) => m.stage === 'QUALIFIER_1');
  if (exists) return res.status(400).json({ error: 'Playoffs have already been generated for this season.' });

  const [t1, t2, t3, t4] = standings;
  const fMap = new Map(franchises.map((f) => [f.code, f]));
  const now = new Date().toISOString();
  const q1Venue = fMap.get(t1.code);
  const eVenue = fMap.get(t3.code);

  db.prepare(`
    INSERT INTO matches (season_id, match_no, stage, home_code, away_code, venue, pitch_type, weather_json, scheduled_overs, status, created_at, updated_at)
    VALUES (?, ?, 'QUALIFIER_1', ?, ?, ?, ?, ?, 20, 'SCHEDULED', ?, ?)
  `).run(
    seasonId, matches.length + 1, t1.code, t2.code,
    q1Venue.homeVenue, q1Venue.defaultPitch,
    JSON.stringify({ temperature: q1Venue.defaultTemp, humidity: q1Venue.defaultHumidity, wind: q1Venue.defaultWind, cloudCover: q1Venue.defaultCloud, dew: q1Venue.defaultDew, rain: false }),
    now, now
  );
  db.prepare(`
    INSERT INTO matches (season_id, match_no, stage, home_code, away_code, venue, pitch_type, weather_json, scheduled_overs, status, created_at, updated_at)
    VALUES (?, ?, 'ELIMINATOR', ?, ?, ?, ?, ?, 20, 'SCHEDULED', ?, ?)
  `).run(
    seasonId, matches.length + 2, t3.code, t4.code,
    eVenue.homeVenue, eVenue.defaultPitch,
    JSON.stringify({ temperature: eVenue.defaultTemp, humidity: eVenue.defaultHumidity, wind: eVenue.defaultWind, cloudCover: eVenue.defaultCloud, dew: eVenue.defaultDew, rain: false }),
    now, now
  );
  db.prepare("UPDATE seasons SET status = 'PLAYOFFS' WHERE id = ?").run(seasonId);
  logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'PLAYOFFS_GENERATED', target: `Season #${seasonId}`, details: { top4: [t1.code, t2.code, t3.code, t4.code] }, ip: req.clientIp });
  res.json({ ok: true, top4: [t1.code, t2.code, t3.code, t4.code] });
});

app.post('/api/seasons/:id/simulate-league', requireAdmin, (req, res) => {
  const seasonId = Number(req.params.id);
  const pending = db.prepare(`
    SELECT * FROM matches WHERE season_id = ? AND stage = 'LEAGUE' AND status IN ('SCHEDULED','TOSS') ORDER BY match_no, id
  `).all(seasonId);

  const franchisesMap = new Map(db.prepare('SELECT * FROM franchises').all().map((r) => [r.code, formatFranchiseRow(r)]));
  const playersByTeam = new Map();
  const lineupsByTeam = new Map();
  for (const code of franchisesMap.keys()) {
    playersByTeam.set(code, db.prepare('SELECT * FROM players WHERE team_code = ?').all(code).map(formatPlayerRow));
    lineupsByTeam.set(code, getTeamLineup(db, code));
  }

  let simulated = 0;
  for (const row of pending) {
    const tossWinner = Math.random() < 0.5 ? row.home_code : row.away_code;
    const toss = { winnerCode: tossWinner, decision: Math.random() < 0.5 ? 'bat' : 'bowl', call: 'Heads', result: 'Heads' };
    const state = computeInitialMatchState({
      matchId: row.id,
      homeTeam: franchisesMap.get(row.home_code),
      awayTeam: franchisesMap.get(row.away_code),
      homePlayers: playersByTeam.get(row.home_code),
      awayPlayers: playersByTeam.get(row.away_code),
      homeLineup: lineupsByTeam.get(row.home_code),
      awayLineup: lineupsByTeam.get(row.away_code),
      pitchType: row.pitch_type,
      weather: JSON.parse(row.weather_json),
      scheduledOvers: row.scheduled_overs,
      toss,
    });
    const resMatch = simulateRestOfMatch(state);
    db.prepare('UPDATE matches SET toss_json = ? WHERE id = ?').run(JSON.stringify(toss), row.id);
    saveMatchStateAndDeliveries(row.id, state, resMatch.deliveries);
    simulated++;
  }
  logAudit(db, { actor: req.session.displayName, roleKey: 'ADMIN', action: 'SEASON_LEAGUE_SIMULATED', target: `Season #${seasonId}`, details: { matchesSimulated: simulated }, ip: req.clientIp });
  res.json({ ok: true, simulated });
});

app.get('/api/seasons/:id/standings', (req, res) => {
  const seasonId = Number(req.params.id);
  const franchises = db.prepare('SELECT * FROM franchises').all().map(formatFranchiseRow);
  const matches = db.prepare('SELECT * FROM matches WHERE season_id = ?').all(seasonId).map((r) => hydrateMatch(r));
  const playersMap = new Map(db.prepare('SELECT * FROM players').all().map((r) => [r.id, formatPlayerRow(r)]));
  const standings = computeStandings(franchises, matches);
  const playerStats = computePlayerStats(matches, playersMap);
  const awards = computeSeasonAwards(playerStats);
  res.json({
    standings,
    awards,
    matches: matches.map((m) => ({
      id: m.id, matchNo: m.matchNo, stage: m.stage, homeCode: m.homeCode, awayCode: m.awayCode,
      venue: m.venue, pitchType: m.pitchType, status: m.status, resultSummary: m.resultSummary,
      winnerCode: m.winnerCode, potm: m.potm,
      inn1: m.state?.innings1 ? `${m.state.innings1.battingCode} ${m.state.innings1.runs}/${m.state.innings1.wickets}` : null,
      inn2: m.state?.innings2 ? `${m.state.innings2.battingCode} ${m.state.innings2.runs}/${m.state.innings2.wickets}` : null,
    })),
  });
});

app.get('/api/stats/players', (req, res) => {
  const { seasonId } = req.query;
  const rows = seasonId
    ? db.prepare("SELECT * FROM matches WHERE season_id = ? AND status = 'COMPLETED'").all(Number(seasonId))
    : db.prepare("SELECT * FROM matches WHERE status = 'COMPLETED'").all();
  const matches = rows.map((r) => hydrateMatch(r));
  const playersMap = new Map(db.prepare('SELECT * FROM players').all().map((r) => [r.id, formatPlayerRow(r)]));
  res.json(computePlayerStats(matches, playersMap));
});

app.get('/api/stats/teams', (_req, res) => {
  const franchises = db.prepare('SELECT * FROM franchises').all().map(formatFranchiseRow);
  const matches = db.prepare("SELECT * FROM matches WHERE status = 'COMPLETED'").all().map((r) => hydrateMatch(r));
  res.json(computeStandings(franchises, matches));
});

// ---------------------------------------------------------------------------
// Serve Built Frontend (Production Mode)
// ---------------------------------------------------------------------------
const distDir = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

server.listen(PORT, () => {
  console.log(`\n🏏 IPL Universe server running at http://localhost:${PORT}`);
  console.log(`   WebSocket live feed at ws://localhost:${PORT}/ws`);
  console.log(`   Initial PINs stored locally in CREDENTIALS.txt (hashed with scrypt in SQLite)\n`);
});
