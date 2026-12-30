import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { hashPin } from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const DB_PATH = path.join(DATA_DIR, 'ipl_universe.sqlite');
export const SEED_PATH = path.join(DATA_DIR, 'seed_data.json');
export const CREDS_FILE = path.join(ROOT_DIR, 'CREDENTIALS.txt');

// Initial default PINs (seeded as scrypt hashes into SQLite; NEVER exposed to frontend!)
const INITIAL_PINS = {
  ADMIN: '202700',
  CSK: '1001',
  MI: '1002',
  RCB: '1003',
  KKR: '1004',
  SRH: '1005',
  RR: '1006',
  DC: '1007',
  PBKS: '1008',
  GT: '1009',
  LSG: '1010',
};

// Hosted deploys override the defaults with PIN_ADMIN, PIN_CSK, ... environment variables.
for (const key of Object.keys(INITIAL_PINS)) {
  if (process.env[`PIN_${key}`]) INITIAL_PINS[key] = process.env[`PIN_${key}`];
}

export function initDatabase() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS franchises (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      owner TEXT NOT NULL,
      primary_color TEXT NOT NULL,
      secondary_color TEXT NOT NULL,
      accent_color TEXT NOT NULL,
      home_venue TEXT NOT NULL,
      default_pitch TEXT NOT NULL CHECK (default_pitch IN ('Flat','Green','Dry','Hard Wicket')),
      purse_left_cr REAL,
      spent_cr REAL,
      purse_display TEXT,
      spent_display TEXT,
      default_temp REAL DEFAULT 31,
      default_humidity REAL DEFAULT 55,
      default_wind REAL DEFAULT 13,
      default_cloud REAL DEFAULT 25,
      default_dew REAL DEFAULT 0.45
    );

    CREATE TABLE IF NOT EXISTS auth_credentials (
      role_key TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      is_admin INTEGER NOT NULL DEFAULT 0,
      franchise_code TEXT,
      pin_hash TEXT NOT NULL,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      role_key TEXT NOT NULL REFERENCES auth_credentials(role_key),
      is_admin INTEGER NOT NULL,
      franchise_code TEXT,
      created_at INTEGER NOT NULL,
      last_active_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0,
      ip_address TEXT
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp TEXT NOT NULL,
      actor TEXT NOT NULL,
      role_key TEXT,
      action TEXT NOT NULL,
      target TEXT,
      details TEXT,
      ip_address TEXT
    );

    CREATE TABLE IF NOT EXISTS players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pdf1_no INTEGER,
      name TEXT NOT NULL,
      pdf1_name TEXT,
      role TEXT NOT NULL CHECK (role IN ('WK','BAT','AR','BOWL')),
      overseas INTEGER NOT NULL DEFAULT 0,
      nationality TEXT NOT NULL,
      bowling_style TEXT NOT NULL DEFAULT 'PACE' CHECK (bowling_style IN ('PACE','SPIN')),
      bat INTEGER NOT NULL CHECK (bat BETWEEN 0 AND 100),
      bowl INTEGER NOT NULL CHECK (bowl BETWEEN 0 AND 100),
      field INTEGER NOT NULL CHECK (field BETWEEN 0 AND 100),
      orig_bat INTEGER NOT NULL,
      orig_bowl INTEGER NOT NULL,
      orig_field INTEGER NOT NULL,
      provisional INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'MANUAL',
      team_code TEXT REFERENCES franchises(code) ON DELETE SET NULL,
      squad_status TEXT,
      price_cr REAL,
      base_price_cr REAL NOT NULL DEFAULT 0.5,
      auction_set INTEGER,
      photo_url TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auction_pool (
      pdf1_no INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      section TEXT NOT NULL,
      team_or_set TEXT NOT NULL,
      category_or_role TEXT NOT NULL,
      role TEXT NOT NULL,
      overseas INTEGER NOT NULL DEFAULT 0,
      pdf1_bat INTEGER NOT NULL,
      pdf1_bowl INTEGER NOT NULL,
      pdf1_field INTEGER NOT NULL,
      provisional INTEGER NOT NULL DEFAULT 0,
      matched_pdf2 INTEGER NOT NULL DEFAULT 0,
      pdf2_team TEXT,
      pdf2_name TEXT,
      base_price_cr REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meta_store (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS team_lineups (
      team_code TEXT PRIMARY KEY REFERENCES franchises(code) ON DELETE CASCADE,
      playing_xi_json TEXT NOT NULL,
      captain_id INTEGER,
      wicketkeeper_id INTEGER,
      impact_player_id INTEGER,
      batting_order_json TEXT NOT NULL,
      batting_tactics_json TEXT NOT NULL,
      bowling_tactics_json TEXT NOT NULL,
      bowling_plan_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auction_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','PAUSED','COMPLETED','ARCHIVED')),
      default_purse_cr REAL NOT NULL DEFAULT 120.0,
      purses_json TEXT NOT NULL,
      current_lot_player_id INTEGER,
      current_bid_cr REAL DEFAULT 0,
      current_bid_team TEXT,
      bid_history_json TEXT DEFAULT '[]',
      created_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS auction_lots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES auction_sessions(id) ON DELETE CASCADE,
      player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      player_name TEXT NOT NULL,
      role TEXT NOT NULL,
      overseas INTEGER NOT NULL,
      base_price_cr REAL NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('PENDING','ACTIVE','SOLD','UNSOLD')),
      sold_team TEXT,
      sold_price_cr REAL,
      updated_at TEXT NOT NULL,
      UNIQUE(session_id, player_id)
    );

    CREATE TABLE IF NOT EXISTS auction_bids (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES auction_sessions(id) ON DELETE CASCADE,
      player_id INTEGER NOT NULL,
      team_code TEXT NOT NULL,
      amount_cr REAL NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS seasons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      year INTEGER NOT NULL,
      format TEXT NOT NULL DEFAULT 'SINGLE_RR',
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','PLAYOFFS','COMPLETED')),
      champion_code TEXT,
      runner_up_code TEXT,
      orange_cap_json TEXT,
      purple_cap_json TEXT,
      mvp_json TEXT,
      created_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      season_id INTEGER REFERENCES seasons(id) ON DELETE CASCADE,
      match_no INTEGER,
      stage TEXT NOT NULL DEFAULT 'LEAGUE',
      home_code TEXT NOT NULL REFERENCES franchises(code),
      away_code TEXT NOT NULL REFERENCES franchises(code),
      venue TEXT NOT NULL,
      pitch_type TEXT NOT NULL CHECK (pitch_type IN ('Flat','Green','Dry','Hard Wicket')),
      weather_json TEXT NOT NULL,
      scheduled_overs INTEGER NOT NULL DEFAULT 20,
      status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED','TOSS','LIVE','INNINGS_BREAK','PAUSED','COMPLETED')),
      toss_json TEXT,
      lineups_json TEXT,
      state_json TEXT,
      result_summary TEXT,
      winner_code TEXT,
      margin_text TEXT,
      potm_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS match_deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      innings_no INTEGER NOT NULL,
      over_no INTEGER NOT NULL,
      ball_in_over INTEGER NOT NULL,
      legal_ball_no INTEGER NOT NULL,
      striker_id INTEGER,
      striker_name TEXT,
      non_striker_id INTEGER,
      bowler_id INTEGER,
      bowler_name TEXT,
      batting_approach TEXT,
      bowling_approach TEXT,
      outcome TEXT NOT NULL,
      runs_batter INTEGER NOT NULL DEFAULT 0,
      extras INTEGER NOT NULL DEFAULT 0,
      extra_type TEXT,
      total_runs INTEGER NOT NULL DEFAULT 0,
      is_wicket INTEGER NOT NULL DEFAULT 0,
      dismissal_type TEXT,
      fielder_name TEXT,
      score_after TEXT NOT NULL,
      commentary TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_deliveries_match ON match_deliveries(match_id, innings_no, id);
    CREATE INDEX IF NOT EXISTS idx_players_team ON players(team_code);
    CREATE INDEX IF NOT EXISTS idx_matches_season ON matches(season_id, stage);
  `);

  seedIfNeeded(db);

  // One-time, idempotent cleanup: franchise owner names are no longer shown anywhere
  // on the site. This clears any owner value left over in an already-seeded database
  // from before this change, without touching squads, purses, players, or history.
  db.exec(`UPDATE franchises SET owner = '' WHERE owner IS NOT NULL AND owner != '';`);

  // One-time bowling style correction for already-seeded databases (runs once, so later admin edits are kept)
  if (db.prepare('PRAGMA user_version').get().user_version < 1) {
    db.exec(`UPDATE players SET bowling_style = 'SPIN' WHERE name IN ('Tripurana Vijay', 'Shivam Shukla', 'Deepak Hooda');`);
    db.exec('PRAGMA user_version = 1');
  }

  return db;
}

function buildDefaultLineup(db, teamCode) {
  const squad = db.prepare(`
    SELECT * FROM players WHERE team_code = ? ORDER BY id
  `).all(teamCode);

  if (squad.length < 11) {
    return {
      playingXi: squad.map((p) => p.id),
      captainId: squad[0]?.id || null,
      wicketkeeperId: squad.find((p) => p.role === 'WK')?.id || squad[0]?.id || null,
      impactPlayerId: null,
      battingOrder: squad.map((p) => p.id),
      battingTactics: {},
      bowlingTactics: {},
      bowlingPlan: {},
    };
  }

  // Pick a balanced best XI respecting max 4 OS, >= 1 WK, and strong bowling options
  const score = (p) => {
    if (p.role === 'BOWL') return p.bowl * 1.15 + p.field * 0.1 + p.bat * 0.15;
    if (p.role === 'AR') return (p.bat + p.bowl) * 0.62 + p.field * 0.1;
    if (p.role === 'WK') return p.bat * 1.08 + p.field * 0.15;
    return p.bat * 1.1 + p.field * 0.1;
  };

  const selected = [];
  let osCount = 0;
  const add = (p) => {
    if (!p || selected.some((x) => x.id === p.id)) return false;
    if (p.overseas && osCount >= 4) return false;
    selected.push(p);
    if (p.overseas) osCount++;
    return true;
  };

  // 1 WK
  const wks = squad.filter((p) => p.role === 'WK').sort((a, b) => b.bat - a.bat);
  if (wks.length) add(wks[0]);

  // 3 specialist bowlers
  const bowls = squad.filter((p) => p.role === 'BOWL').sort((a, b) => b.bowl - a.bowl);
  for (const b of bowls) {
    if (selected.filter((x) => x.role === 'BOWL').length >= 3) break;
    add(b);
  }

  // 2 ARs
  const ars = squad.filter((p) => p.role === 'AR').sort((a, b) => score(b) - score(a));
  for (const a of ars) {
    if (selected.filter((x) => x.role === 'AR').length >= 2) break;
    add(a);
  }

  // Fill remaining up to 11 by highest role value
  const rest = squad.slice().sort((a, b) => score(b) - score(a));
  for (const p of rest) {
    if (selected.length >= 11) break;
    add(p);
  }
  // If somehow fewer than 11 (e.g. too few Indian players), relax OS check just in case
  if (selected.length < 11) {
    for (const p of rest) {
      if (selected.length >= 11) break;
      if (!selected.some((x) => x.id === p.id)) selected.push(p);
    }
  }

  // Sort batting order by batting rating desc (with slight boost to WK/BAT/AR)
  const batOrder = selected.slice().sort((a, b) => {
    const ba = a.bat + (a.role === 'BAT' || a.role === 'WK' ? 4 : a.role === 'AR' ? 1 : -8);
    const bb = b.bat + (b.role === 'BAT' || b.role === 'WK' ? 4 : b.role === 'AR' ? 1 : -8);
    return bb - ba;
  });

  const nonSelected = squad.filter((p) => !selected.some((x) => x.id === p.id)).sort((a, b) => score(b) - score(a));
  const impact = nonSelected.find((p) => !p.overseas) || nonSelected[0] || null;
  const wk = selected.find((p) => p.role === 'WK') || batOrder[0];
  const captain = batOrder[0];

  const battingTactics = {};
  batOrder.forEach((p, idx) => {
    battingTactics[p.id] = idx === 0 ? 'Aggressive' : idx >= 5 && idx <= 7 ? 'Aggressive' : idx === 2 ? 'Balanced' : 'Balanced';
  });

  const bowlingTactics = {};
  const bowlingPlan = {};
  const bowlers = selected.filter((p) => p.bowl >= 50).sort((a, b) => b.bowl - a.bowl);
  bowlers.forEach((p, idx) => {
    bowlingTactics[p.id] = idx < 2 ? 'Attacking' : idx < 4 ? 'Balanced' : 'Defensive';
    bowlingPlan[p.id] = idx < 2 ? 'POWERPLAY' : idx < 4 ? 'MIDDLE' : 'DEATH';
  });

  return {
    playingXi: batOrder.map((p) => p.id),
    captainId: captain?.id || null,
    wicketkeeperId: wk?.id || null,
    impactPlayerId: impact?.id || null,
    battingOrder: batOrder.map((p) => p.id),
    battingTactics,
    bowlingTactics,
    bowlingPlan,
  };
}

function seedIfNeeded(db) {
  const existingCount = db.prepare('SELECT COUNT(*) AS c FROM franchises').get().c;
  if (existingCount > 0) return;

  const seed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf-8'));
  const now = new Date().toISOString();

  db.exec('BEGIN TRANSACTION;');
  try {
    const insertFranchise = db.prepare(`
      INSERT INTO franchises (
        code, name, owner, primary_color, secondary_color, accent_color,
        home_venue, default_pitch, purse_left_cr, spent_cr, purse_display, spent_display,
        default_temp, default_humidity, default_wind, default_cloud, default_dew
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const f of seed.franchises) {
      insertFranchise.run(
        f.code, f.name, f.owner, f.primaryColor, f.secondaryColor, f.accentColor,
        f.homeVenue, f.defaultPitch, f.purseLeftCr, f.spentCr, f.purseDisplay, f.spentDisplay,
        f.defaultTemp, f.defaultHumidity, f.defaultWind, f.defaultCloud, f.defaultDew
      );
    }

    const insertPool = db.prepare(`
      INSERT INTO auction_pool (
        pdf1_no, name, section, team_or_set, category_or_role, role, overseas,
        pdf1_bat, pdf1_bowl, pdf1_field, provisional, matched_pdf2, pdf2_team, pdf2_name, base_price_cr
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of seed.auctionPool) {
      insertPool.run(
        p.pdf1No, p.name, p.section, p.teamOrSet, p.categoryOrRole, p.role, p.overseas ? 1 : 0,
        p.pdf1Bat, p.pdf1Bowl, p.pdf1Field, p.provisional ? 1 : 0, p.matchedPdf2 ? 1 : 0,
        p.pdf2Team, p.pdf2Name, p.basePriceCr
      );
    }

    const insertPlayer = db.prepare(`
      INSERT INTO players (
        id, pdf1_no, name, pdf1_name, role, overseas, nationality, bowling_style,
        bat, bowl, field, orig_bat, orig_bowl, orig_field, provisional, source,
        team_code, squad_status, price_cr, base_price_cr, auction_set, photo_url, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of seed.players) {
      insertPlayer.run(
        p.id, p.pdf1No, p.name, p.pdf1Name, p.role, p.overseas ? 1 : 0, p.nationality, p.bowlingStyle,
        p.bat, p.bowl, p.field, p.origBat, p.origBowl, p.origField, p.provisional ? 1 : 0, p.source,
        p.teamCode, p.squadStatus, p.priceCr, p.basePriceCr, p.auctionSet, p.photoUrl, now
      );
    }

    db.prepare('INSERT INTO meta_store (key, value) VALUES (?, ?)').run(
      'reconciliation_report',
      JSON.stringify(seed.reconciliationReport)
    );

    // Seed 11 PIN credentials (scrypt-hashed)
    const insertCred = db.prepare(`
      INSERT INTO auth_credentials (role_key, display_name, is_admin, franchise_code, pin_hash, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertCred.run('ADMIN', 'Super Admin', 1, null, hashPin(INITIAL_PINS.ADMIN), now);
    for (const f of seed.franchises) {
      insertCred.run(f.code, `${f.code} (${f.name})`, 0, f.code, hashPin(INITIAL_PINS[f.code]), now);
    }

    // Seed balanced default lineups for all 10 teams
    const insertLineup = db.prepare(`
      INSERT INTO team_lineups (
        team_code, playing_xi_json, captain_id, wicketkeeper_id, impact_player_id,
        batting_order_json, batting_tactics_json, bowling_tactics_json, bowling_plan_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const f of seed.franchises) {
      const l = buildDefaultLineup(db, f.code);
      insertLineup.run(
        f.code, JSON.stringify(l.playingXi), l.captainId, l.wicketkeeperId, l.impactPlayerId,
        JSON.stringify(l.battingOrder), JSON.stringify(l.battingTactics),
        JSON.stringify(l.bowlingTactics), JSON.stringify(l.bowlingPlan), now
      );
    }

    // Seed initial active Season
    db.prepare(`
      INSERT INTO seasons (name, year, format, status, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run('SIM IPL 2027', 2027, 'SINGLE_RR', 'ACTIVE', now);

    db.exec('COMMIT;');

    // Write local CREDENTIALS.txt (NEVER sent to frontend)
    const credsLines = [
      '=== IPL UNIVERSE — INITIAL ACCESS PINs ===',
      'Change these inside the Admin Dashboard > Security & PINs tab.',
      'PINs are stored securely using scrypt + random salt in SQLite.',
      '',
      `Super Admin : ${INITIAL_PINS.ADMIN}`,
      ...seed.franchises.map((f) => `${f.code.padEnd(11)} : ${INITIAL_PINS[f.code]}  (${f.name})`),
      '',
    ];
    fs.writeFileSync(CREDS_FILE, credsLines.join('\n'), 'utf-8');
    console.log('Seeded database with 10 franchises, 466 pool rows, 476 master players, 11 scrypt-hashed PINs.');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function getTeamLineup(db, teamCode) {
  const row = db.prepare('SELECT * FROM team_lineups WHERE team_code = ?').get(teamCode);
  if (!row) return buildDefaultLineup(db, teamCode);
  return {
    teamCode: row.team_code,
    playingXi: JSON.parse(row.playing_xi_json),
    captainId: row.captain_id,
    wicketkeeperId: row.wicketkeeper_id,
    impactPlayerId: row.impact_player_id,
    battingOrder: JSON.parse(row.batting_order_json),
    battingTactics: JSON.parse(row.batting_tactics_json),
    bowlingTactics: JSON.parse(row.bowling_tactics_json),
    bowlingPlan: JSON.parse(row.bowling_plan_json),
    updatedAt: row.updated_at,
  };
}

export function formatPlayerRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    pdf1No: r.pdf1_no,
    name: r.name,
    pdf1Name: r.pdf1_name,
    role: r.role,
    overseas: Boolean(r.overseas),
    nationality: r.nationality,
    bowlingStyle: r.bowling_style,
    bat: r.bat,
    bowl: r.bowl,
    field: r.field,
    origBat: r.orig_bat,
    origBowl: r.orig_bowl,
    origField: r.orig_field,
    provisional: Boolean(r.provisional),
    source: r.source,
    teamCode: r.team_code,
    squadStatus: r.squad_status,
    priceCr: r.price_cr,
    basePriceCr: r.base_price_cr,
    auctionSet: r.auction_set,
    photoUrl: r.photo_url,
    updatedAt: r.updated_at,
  };
}

export function formatFranchiseRow(r) {
  if (!r) return null;
  return {
    code: r.code,
    name: r.name,
    owner: r.owner,
    primaryColor: r.primary_color,
    secondaryColor: r.secondary_color,
    accentColor: r.accent_color,
    homeVenue: r.home_venue,
    defaultPitch: r.default_pitch,
    purseLeftCr: r.purse_left_cr,
    spentCr: r.spent_cr,
    purseDisplay: r.purse_display,
    spentDisplay: r.spent_display,
    defaultTemp: r.default_temp,
    defaultHumidity: r.default_humidity,
    defaultWind: r.default_wind,
    defaultCloud: r.default_cloud,
    defaultDew: r.default_dew,
  };
}
