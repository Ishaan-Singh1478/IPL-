import React, { useEffect, useState } from 'react';
import { Shield, KeyRound, Activity, Unlock, LogOut, Settings } from 'lucide-react';
import { api, PITCH_TYPES } from '../lib/api';
import { TeamBadge } from '../components/TeamBadge';

export function AdminPanel({ user }) {
  const [tab, setTab] = useState('pins'); // pins | sessions | franchises | audit
  const [creds, setCreds] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [logs, setLogs] = useState([]);
  const [franchises, setFranchises] = useState([]);
  const [newPins, setNewPins] = useState({});
  const [msg, setMsg] = useState('');

  const load = async () => {
    const [c, s, l, f] = await Promise.all([
      api('/api/admin/credentials'),
      api('/api/admin/sessions'),
      api('/api/admin/audit-logs'),
      api('/api/franchises'),
    ]);
    setCreds(c);
    setSessions(s);
    setLogs(l);
    setFranchises(f);
  };

  useEffect(() => {
    if (user?.isAdmin) load().catch(console.error);
  }, [user]);

  if (!user?.isAdmin) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: 48 }}>
        <Shield size={42} color="#f43f5e" style={{ marginBottom: 12 }} />
        <h3 className="display" style={{ margin: 0, fontSize: 22 }}>Super Admin Access Required</h3>
        <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>Sign in with the Super Admin PIN to manage credentials, active sessions, purses, venues, and audit logs.</p>
      </div>
    );
  }

  const resetPin = async (roleKey) => {
    const pin = newPins[roleKey];
    if (!pin) return alert('Enter a new 4–10 digit PIN first.');
    try {
      await api('/api/admin/pins/reset', { method: 'POST', body: { roleKey, newPin: pin } });
      setNewPins({ ...newPins, [roleKey]: '' });
      setMsg(`PIN updated securely for ${roleKey}. Old sessions revoked.`);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const unlock = async (roleKey) => {
    await api('/api/admin/pins/unlock', { method: 'POST', body: { roleKey } });
    setMsg(`Unlocked ${roleKey}.`);
    load();
  };

  const revokeSession = async (tokenHash) => {
    await api('/api/admin/sessions/revoke', { method: 'POST', body: { tokenHash } });
    setMsg('Session revoked.');
    load();
  };

  const updateFranchise = async (f) => {
    await api(`/api/admin/franchises/${f.code}`, {
      method: 'PUT',
      body: { purseLeftCr: f.purseLeftCr, spentCr: f.spentCr, homeVenue: f.homeVenue, defaultPitch: f.defaultPitch },
    });
    setMsg(`Saved ${f.code} settings.`);
    load();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card">
        <div className="card-header">
          <h2 className="card-title" style={{ fontSize: 20 }}><Shield size={20} color="#f5b942" /> Super Admin Control Centre</h2>
          <div className="tabs">
            <button className={`tab-btn ${tab === 'pins' ? 'active' : ''}`} onClick={() => setTab('pins')}><KeyRound size={12} style={{ display: 'inline', marginRight: 5 }} />Security &amp; PINs</button>
            <button className={`tab-btn ${tab === 'sessions' ? 'active' : ''}`} onClick={() => setTab('sessions')}>Sessions ({sessions.filter((s) => !s.revoked).length})</button>
            <button className={`tab-btn ${tab === 'franchises' ? 'active' : ''}`} onClick={() => setTab('franchises')}><Settings size={12} style={{ display: 'inline', marginRight: 5 }} />Purses &amp; Venues</button>
            <button className={`tab-btn ${tab === 'audit' ? 'active' : ''}`} onClick={() => setTab('audit')}><Activity size={12} style={{ display: 'inline', marginRight: 5 }} />Audit Logs</button>
          </div>
        </div>

        {msg && <div style={{ marginBottom: 12, padding: '8px 12px', borderRadius: 9, background: 'var(--emerald-soft)', color: '#6ee7b7', fontSize: 13 }}>{msg}</div>}

        {tab === 'pins' && (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Account</th><th>Role</th><th>Status</th><th>Updated</th><th>Set New PIN (4–10 digits)</th></tr></thead>
              <tbody>
                {creds.map((c) => {
                  const locked = c.lockedUntil && c.lockedUntil > Date.now();
                  return (
                    <tr key={c.roleKey}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {c.isAdmin ? <Shield size={18} color="#f5b942" /> : <TeamBadge code={c.franchiseCode} size={26} />}
                          <span className="display" style={{ fontWeight: 700 }}>{c.roleKey}</span>
                        </div>
                      </td>
                      <td style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{c.displayName}</td>
                      <td>
                        {locked ? <span className="badge badge-rose">LOCKED</span> : <span className="badge badge-emerald">Active</span>}
                      </td>
                      <td className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.updatedAt?.slice(0, 16).replace('T', ' ')}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <input
                            type="password"
                            inputMode="numeric"
                            placeholder="New PIN"
                            className="input mono"
                            style={{ width: 120, padding: '5px 9px' }}
                            value={newPins[c.roleKey] || ''}
                            onChange={(e) => setNewPins({ ...newPins, [c.roleKey]: e.target.value })}
                          />
                          <button className="btn btn-xs btn-primary" onClick={() => resetPin(c.roleKey)}>Update</button>
                          {locked && <button className="btn btn-xs btn-cyan" onClick={() => unlock(c.roleKey)}><Unlock size={11} /> Unlock</button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'sessions' && (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Session ID</th><th>Account</th><th>IP</th><th>Last Active</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.tokenHash}>
                    <td className="mono">{s.sessionId}</td>
                    <td className="display" style={{ fontWeight: 700 }}>{s.roleKey}</td>
                    <td className="mono" style={{ fontSize: 12 }}>{s.ipAddress}</td>
                    <td className="mono" style={{ fontSize: 11.5 }}>{new Date(s.lastActiveAt).toLocaleString()}</td>
                    <td>{s.revoked ? <span className="badge badge-rose">Revoked</span> : <span className="badge badge-emerald">Live</span>}</td>
                    <td>
                      {!s.revoked && (
                        <button className="btn btn-xs btn-danger" onClick={() => revokeSession(s.tokenHash)}><LogOut size={11} /> Revoke</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'franchises' && (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Team</th><th>Purse Left (Cr)</th><th>Home Venue</th><th>Default Pitch</th><th></th></tr></thead>
              <tbody>
                {franchises.map((f, idx) => (
                  <tr key={f.code}>
                    <td><div style={{ display: 'flex', alignItems: 'center', gap: 7 }}><TeamBadge code={f.code} size={24} /><strong>{f.code}</strong></div></td>
                    <td>
                      <input type="number" step="0.05" className="input mono" style={{ width: 100 }} value={f.purseLeftCr ?? ''} onChange={(e) => {
                        const copy = franchises.slice();
                        copy[idx] = { ...f, purseLeftCr: e.target.value === '' ? null : Number(e.target.value) };
                        setFranchises(copy);
                      }} />
                    </td>
                    <td>
                      <input className="input" style={{ width: 230 }} value={f.homeVenue} onChange={(e) => {
                        const copy = franchises.slice();
                        copy[idx] = { ...f, homeVenue: e.target.value };
                        setFranchises(copy);
                      }} />
                    </td>
                    <td>
                      <select className="select" value={f.defaultPitch} onChange={(e) => {
                        const copy = franchises.slice();
                        copy[idx] = { ...f, defaultPitch: e.target.value };
                        setFranchises(copy);
                      }}>
                        {PITCH_TYPES.map((pt) => <option key={pt} value={pt}>{pt}</option>)}
                      </select>
                    </td>
                    <td><button className="btn btn-xs btn-primary" onClick={() => updateFranchise(f)}>Save</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'audit' && (
          <div className="table-wrap" style={{ maxHeight: 540, overflowY: 'auto' }}>
            <table className="data-table">
              <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Target</th><th>Details</th><th>IP</th></tr></thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{l.timestamp.slice(0, 19).replace('T', ' ')}</td>
                    <td style={{ fontWeight: 600, fontSize: 12 }}>{l.actor}</td>
                    <td><span className="badge badge-slate" style={{ fontSize: 10 }}>{l.action}</span></td>
                    <td style={{ fontSize: 12 }}>{l.target}</td>
                    <td className="mono" style={{ fontSize: 10.5, color: 'var(--text-secondary)', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.details || '—'}</td>
                    <td className="mono" style={{ fontSize: 11 }}>{l.ip_address}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
