import React, { useEffect, useState } from 'react';
import { Lock, Shield, X, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import { TeamBadge } from './TeamBadge';

export function LoginModal({ onClose, onLoggedIn }) {
  const [roles, setRoles] = useState([]);
  const [selected, setSelected] = useState('ADMIN');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api('/api/auth/roles').then(setRoles).catch((e) => setError(e.message));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api('/api/auth/login', {
        method: 'POST',
        body: { roleKey: selected, pin },
      });
      onLoggedIn(res.user);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="card-header">
          <div>
            <h2 className="card-title" style={{ fontSize: 21 }}>
              <Lock size={20} color="#f5b942" /> PIN-Protected Sign In
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
              10 isolated franchise accounts + 1 Super Admin. PINs are scrypt-hashed and verified on the backend.
            </p>
          </div>
          <button className="btn btn-sm" onClick={onClose}><X size={15} /></button>
        </div>

        <form onSubmit={submit}>
          <div style={{ marginBottom: 16 }}>
            <span className="field-label">Choose Franchise or Super Admin</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 9 }}>
              {roles.map((r) => {
                const isSel = selected === r.roleKey;
                return (
                  <button
                    type="button"
                    key={r.roleKey}
                    onClick={() => { setSelected(r.roleKey); setError(''); }}
                    className="card-subtle"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      textAlign: 'left',
                      cursor: 'pointer',
                      padding: '10px 11px',
                      borderColor: isSel ? (r.isAdmin ? '#f5b942' : '#22d3ee') : 'var(--border)',
                      background: isSel ? (r.isAdmin ? 'rgba(245,185,66,0.14)' : 'rgba(34,211,238,0.12)') : 'var(--bg-surface-2)',
                    }}
                  >
                    {r.isAdmin ? (
                      <div style={{ width: 32, height: 32, borderRadius: 10, background: 'linear-gradient(135deg,#f5b942,#e06d1f)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                        <Shield size={17} color="#0b1020" />
                      </div>
                    ) : (
                      <TeamBadge code={r.franchiseCode} size={32} />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div className="display" style={{ fontWeight: 800, fontSize: 13 }}>{r.isAdmin ? 'ADMIN' : r.franchiseCode}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {r.locked ? '🔒 Locked' : r.isAdmin ? 'Super Admin' : r.displayName.replace(/^[^\(]+\(/, '').replace(/\)$/, '')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <label className="field-label">Enter Security PIN for {selected}</label>
              <input
                type="password"
                inputMode="numeric"
                className="input mono"
                placeholder="••••••"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                autoFocus
                style={{ width: '100%', fontSize: 18, letterSpacing: '0.28em', padding: '10px 14px' }}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={loading || !pin} style={{ height: 46, padding: '0 24px' }}>
              {loading ? 'Verifying…' : 'Sign In'}
            </button>
          </div>

          {error && (
            <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: 10, background: 'var(--rose-soft)', border: '1px solid rgba(244,63,94,0.35)', color: '#fda4af', display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <AlertCircle size={16} /> {error}
            </div>
          )}

          <p style={{ margin: '14px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
            Initial default PINs are saved locally in <code>CREDENTIALS.txt</code> in the project folder and are never embedded in frontend code. You can change all 11 PINs inside <strong>Admin → Security &amp; PINs</strong>.
          </p>
        </form>
      </div>
    </div>
  );
}
