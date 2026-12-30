export async function api(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
    body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

export function createLiveSocket(onMessage, onStatusChange) {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const url = `${proto}//${window.location.host}/ws`;
  let ws;
  let closed = false;
  let retryTimer;

  const connect = () => {
    try {
      ws = new WebSocket(url);
      ws.onopen = () => onStatusChange?.(true);
      ws.onclose = () => {
        onStatusChange?.(false);
        if (!closed) retryTimer = setTimeout(connect, 2500);
      };
      ws.onerror = () => ws.close();
      ws.onmessage = (evt) => {
        try {
          onMessage?.(JSON.parse(evt.data));
        } catch {
          // ignore malformed packet
        }
      };
    } catch {
      onStatusChange?.(false);
    }
  };
  connect();

  return () => {
    closed = true;
    clearTimeout(retryTimer);
    ws?.close();
  };
}

export function ratingClass(val) {
  if (val >= 90) return 'rate-elite';
  if (val >= 86) return 'rate-strong';
  if (val >= 80) return 'rate-solid';
  return 'rate-std';
}

export function formatCr(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
  return `Rs ${Number(val).toFixed(2)} Cr`;
}

export function oversFromBalls(balls = 0) {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

export function ballClass(token) {
  if (token === 'W') return 'ball-W';
  if (token === '6') return 'ball-6';
  if (token === '4') return 'ball-4';
  if (token === '0') return 'ball-0';
  if (['Wd', 'Nb'].includes(token) || String(token).includes('B') || String(token).includes('Lb')) return 'ball-E';
  return 'ball-1';
}

export const BATTING_APPROACHES = ['Defensive', 'Balanced', 'Aggressive'];
export const BOWLING_APPROACHES = ['Defensive', 'Balanced', 'Attacking'];
export const PITCH_TYPES = ['Flat', 'Green', 'Dry', 'Hard Wicket'];

// Player description based on role; bowling style only applies to bowlers and all-rounders
export function playerType(p) {
  const style = p.bowlingStyle === 'SPIN' ? 'Spin' : 'Pace';
  if (p.role === 'WK') return 'Wicketkeeper-Batter';
  if (p.role === 'BAT') return 'Batter';
  if (p.role === 'AR') return `${style} All-Rounder`;
  return `${style} Bowler`;
}
