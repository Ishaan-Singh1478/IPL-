import React from 'react';

const TEAM_COLORS = {
  CSK: ['#F9CD05', '#004BA0', '#111827'],
  MI: ['#004BA0', '#D1AB3E', '#FFFFFF'],
  RCB: ['#EC1C24', '#111827', '#F9FAFB'],
  KKR: ['#3A225D', '#D4AF37', '#F8FAFC'],
  SRH: ['#F76B1C', '#111827', '#FFFFFF'],
  RR: ['#EA1A85', '#074EA2', '#FFFFFF'],
  DC: ['#17479E', '#D71920', '#FFFFFF'],
  PBKS: ['#DD1F2D', '#E2E8F0', '#FFFFFF'],
  GT: ['#1B2133', '#B89D5F', '#F8FAFC'],
  LSG: ['#0057E2', '#F36F21', '#FFFFFF'],
};

export function TeamBadge({ code, size = 34 }) {
  const [bg, ring, text] = TEAM_COLORS[code] || ['#334155', '#94a3b8', '#ffffff'];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      style={{ flexShrink: 0, filter: 'drop-shadow(0 3px 8px rgba(0,0,0,0.4))' }}
      aria-label={code}
    >
      <path
        d="M24 3L42 10V23C42 33.5 34.2 41.2 24 45C13.8 41.2 6 33.5 6 23V10L24 3Z"
        fill={bg}
        stroke={ring}
        strokeWidth="3"
      />
      <text
        x="24"
        y="28"
        textAnchor="middle"
        fill={text}
        fontFamily="Outfit, sans-serif"
        fontWeight="900"
        fontSize={code?.length >= 4 ? '11.5' : '13.5'}
        letterSpacing="0.5"
      >
        {code || '?'}
      </text>
    </svg>
  );
}

export function PlayerAvatar({ name, teamCode, photoUrl, size = 40 }) {
  const [bg, ring] = TEAM_COLORS[teamCode] || ['#1e293b', '#64748b'];
  const initials = (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();

  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={name}
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          objectFit: 'cover',
          border: `2px solid ${ring}`,
          flexShrink: 0,
        }}
      />
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: `linear-gradient(135deg, ${bg}, #0b1120)`,
        border: `2px solid ${ring}`,
        color: '#f8fafc',
        display: 'grid',
        placeItems: 'center',
        fontFamily: 'Outfit, sans-serif',
        fontWeight: 800,
        fontSize: Math.max(11, Math.round(size * 0.36)),
        flexShrink: 0,
      }}
    >
      {initials}
    </div>
  );
}

export function RoleBadge({ role }) {
  const map = {
    WK: 'badge-gold',
    BAT: 'badge-cyan',
    AR: 'badge-emerald',
    BOWL: 'badge-rose',
  };
  return <span className={`badge ${map[role] || 'badge-slate'}`}>{role}</span>;
}
