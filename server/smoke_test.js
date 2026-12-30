import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4199;
const BASE = `http://localhost:${PORT}`;

async function req(p, opts = {}, cookie = '') {
  const res = await fetch(`${BASE}${p}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
      ...(opts.headers || {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie');
  const data = await res.json();
  return { status: res.status, data, cookie: setCookie ? setCookie.split(';')[0] : cookie };
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
  console.log(`  PASS: ${msg}`);
}

const proc = spawn(process.execPath, [path.join(__dirname, 'index.js')], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
});

proc.stderr.on('data', (d) => process.stderr.write(d));

await new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error('Server failed to start within 15s')), 15000);
  proc.stdout.on('data', (d) => {
    const s = d.toString();
    process.stdout.write(s);
    if (s.includes('running at')) {
      clearTimeout(timeout);
      resolve();
    }
  });
});

try {
  console.log('\n=== IPL Universe Full-Stack Smoke Test ===');

  const h = await req('/api/health');
  assert(h.status === 200 && h.data.ok, 'Server health check OK');

  const fr = await req('/api/franchises');
  assert(fr.data.length === 10, `10 franchises loaded (${fr.data.length})`);
  const totalSquad = fr.data.reduce((s, f) => s + f.squadCount, 0);
  assert(totalSquad === 224, `Exact 224 PDF 2 squad players (${totalSquad})`);

  const players = await req('/api/players');
  assert(players.data.length === 476, `Exact 476 master players (${players.data.length})`);

  const pool = await req('/api/auction-pool');
  assert(pool.data.length === 466, `Exact 466 PDF 1 auction pool (${pool.data.length})`);

  const cskAuth = await req('/api/auth/login', { method: 'POST', body: { roleKey: 'CSK', pin: '1001' } });
  assert(cskAuth.status === 200 && cskAuth.data.user.franchiseCode === 'CSK', 'CSK PIN login succeeded');

  const rbacDeny = await req('/api/franchises/MI/lineup', {
    method: 'PUT',
    body: { playingXi: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
  }, cskAuth.cookie);
  assert(rbacDeny.status === 403, 'RBAC blocked CSK from modifying MI lineup (403)');

  const adminAuth = await req('/api/auth/login', { method: 'POST', body: { roleKey: 'ADMIN', pin: '202700' } });
  assert(adminAuth.status === 200 && adminAuth.data.user.isAdmin, 'Super Admin PIN login succeeded');

  const badAdmin = await req('/api/auth/login', { method: 'POST', body: { roleKey: 'CSK', pin: '9999' } });
  assert(badAdmin.status === 401, 'Invalid PIN rejected with 401');

  // Auction roundtrip test
  const auc = await req('/api/auction/sessions', {
    method: 'POST',
    body: { name: 'Smoke Test Auction', defaultPurseCr: 120, poolScope: 'ALL' },
  }, adminAuth.cookie);
  assert(auc.status === 201 && auc.data.lotsSummary.total === 476, 'Created auction with all 476 lots');

  const started = await req(`/api/auction/sessions/${auc.data.id}/start-lot`, { method: 'POST', body: {} }, adminAuth.cookie);
  assert(started.data.activePlayer !== null, `Loaded lot: ${started.data.activePlayer.name}`);

  const bid1 = await req(`/api/auction/sessions/${auc.data.id}/bid`, { method: 'POST', body: { teamCode: 'CSK' } }, adminAuth.cookie);
  assert(bid1.data.currentBidTeam === 'CSK', `CSK placed opening bid Rs ${bid1.data.currentBidCr} Cr`);

  const sold = await req(`/api/auction/sessions/${auc.data.id}/sell`, { method: 'POST' }, adminAuth.cookie);
  assert(sold.data.announcement.type === 'SOLD', `Sold ${sold.data.announcement.playerName} to CSK`);

  // Match creation -> Instant simulate -> Scorecard check
  const match = await req('/api/matches', {
    method: 'POST',
    body: { homeCode: 'CSK', awayCode: 'MI', pitchType: 'Flat', stage: 'EXHIBITION' },
  }, adminAuth.cookie);
  assert(match.status === 201, `Created match #${match.data.id} (CSK vs MI)`);

  const sim = await req(`/api/matches/${match.data.id}/instant`, { method: 'POST' }, adminAuth.cookie);
  assert(sim.data.status === 'COMPLETED' && sim.data.deliveries.length > 100, `Simulated match ball-by-ball: ${sim.data.resultSummary}`);
  assert(sim.data.potm && sim.data.potm.name, `PoTM calculated: ${sim.data.potm.name}`);

  // Clean up test match and auction so fresh DB stays spotless
  const { DatabaseSync } = await import('node:sqlite');
  const dbPath = path.resolve(__dirname, '..', 'data', 'ipl_universe.sqlite');
  const db = new DatabaseSync(dbPath);
  db.prepare('DELETE FROM match_deliveries WHERE match_id = ?').run(match.data.id);
  db.prepare('DELETE FROM matches WHERE id = ?').run(match.data.id);
  db.prepare('DELETE FROM auction_sessions WHERE id = ?').run(auc.data.id);
  db.prepare("UPDATE auth_credentials SET failed_attempts = 0, locked_until = NULL").run();
  db.close();

  console.log('\nALL SMOKE TESTS PASSED (100% real API + DB + Auth + Auction + Sim Engine)!\n');
} finally {
  proc.kill();
}
