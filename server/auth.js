import crypto from 'node:crypto';

export const SESSION_COOKIE = 'ipl_universe_session';
export const IDLE_TIMEOUT_MS = 30 * 60 * 1000;      // 30 minutes inactivity logout
export const MAX_SESSION_MS = 24 * 60 * 60 * 1000;  // 24 hours max lifetime
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MS = 5 * 60 * 1000;            // 5 minute lockout

export function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(pin), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPin(pin, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  try {
    const derived = crypto.scryptSync(String(pin), salt, 64);
    const expected = Buffer.from(hex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function generateSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

export function getTokenFromRequest(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE] || null;
}

export function setSessionCookie(res, token) {
  const maxAge = Math.floor(MAX_SESSION_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}`
  );
}

export function clearSessionCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`
  );
}

export function logAudit(db, { actor, roleKey = null, action, target = null, details = null, ip = null }) {
  try {
    db.prepare(`
      INSERT INTO audit_logs (timestamp, actor, role_key, action, target, details, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      new Date().toISOString(),
      actor || 'SYSTEM',
      roleKey,
      action,
      target,
      typeof details === 'string' ? details : details ? JSON.stringify(details) : null,
      ip
    );
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

export function getSessionFromToken(db, rawToken) {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const now = Date.now();
  const row = db.prepare(`
    SELECT s.*, c.display_name
    FROM sessions s
    JOIN auth_credentials c ON c.role_key = s.role_key
    WHERE s.token_hash = ?
  `).get(tokenHash);

  if (!row || row.revoked) return null;
  if (now > row.expires_at) return null;
  if (now - row.last_active_at > IDLE_TIMEOUT_MS) {
    db.prepare('UPDATE sessions SET revoked = 1 WHERE token_hash = ?').run(tokenHash);
    return null;
  }

  // Update sliding activity window
  db.prepare('UPDATE sessions SET last_active_at = ? WHERE token_hash = ?').run(now, tokenHash);

  return {
    tokenHash,
    roleKey: row.role_key,
    displayName: row.display_name,
    isAdmin: Boolean(row.is_admin),
    franchiseCode: row.franchise_code || null,
    createdAt: row.created_at,
    lastActiveAt: now,
    expiresAt: row.expires_at,
  };
}

export function createAuthMiddleware(db) {
  const attachSession = (req, _res, next) => {
    const token = getTokenFromRequest(req);
    req.session = getSessionFromToken(db, token);
    req.clientIp = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'local';
    next();
  };

  const requireAuth = (req, res, next) => {
    if (!req.session) {
      return res.status(401).json({ error: 'Authentication required. Please sign in with your PIN.' });
    }
    next();
  };

  const requireAdmin = (req, res, next) => {
    if (!req.session) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!req.session.isAdmin) {
      logAudit(db, {
        actor: req.session.displayName,
        roleKey: req.session.roleKey,
        action: 'FORBIDDEN_ADMIN_ACCESS',
        target: req.originalUrl,
        details: { method: req.method },
        ip: req.clientIp,
      });
      return res.status(403).json({ error: 'Super Admin privileges required.' });
    }
    next();
  };

  const requireTeamOrAdmin = (getTeamCode) => (req, res, next) => {
    if (!req.session) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const targetTeam = String(getTeamCode(req) || '').toUpperCase();
    if (req.session.isAdmin || req.session.franchiseCode === targetTeam) {
      return next();
    }
    logAudit(db, {
      actor: req.session.displayName,
      roleKey: req.session.roleKey,
      action: 'FORBIDDEN_TEAM_MUTATION',
      target: targetTeam || req.originalUrl,
      details: { attemptedTeam: targetTeam, ownTeam: req.session.franchiseCode, path: req.originalUrl },
      ip: req.clientIp,
    });
    return res.status(403).json({
      error: `Access denied. You are signed in as ${req.session.franchiseCode || req.session.roleKey} and cannot modify ${targetTeam}.`,
    });
  };

  return { attachSession, requireAuth, requireAdmin, requireTeamOrAdmin };
}
