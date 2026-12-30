import React, { useEffect, useState, useRef } from 'react';
import { Database, Search, Plus, Download, Upload, Edit3, Trash2, Check, X, GitCompare } from 'lucide-react';
import { api, formatCr, ratingClass, playerType } from '../lib/api';
import { PlayerAvatar, RoleBadge, TeamBadge } from '../components/TeamBadge';

export function PlayerDatabase({ user }) {
  const isAdmin = Boolean(user?.isAdmin);
  const [tab, setTab] = useState('master'); // master | pool | recon
  const [players, setPlayers] = useState([]);
  const [pool, setPool] = useState([]);
  const [recon, setRecon] = useState(null);
  const [franchises, setFranchises] = useState([]);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [team, setTeam] = useState('');
  const [overseas, setOverseas] = useState('');
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState('');
  const fileRef = useRef(null);

  const load = async () => {
    const qs = new URLSearchParams();
    if (search) qs.set('search', search);
    if (role) qs.set('role', role);
    if (team) qs.set('team', team);
    if (overseas) qs.set('overseas', overseas);
    const [p, po, r, f] = await Promise.all([
      api(`/api/players?${qs.toString()}`),
      api('/api/auction-pool'),
      api('/api/reconciliation'),
      api('/api/franchises'),
    ]);
    setPlayers(p);
    setPool(po);
    setRecon(r);
    setFranchises(f);
  };

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [search, role, team, overseas]);

  const handleSave = async (payload) => {
    try {
      if (payload.id) {
        await api(`/api/players/${payload.id}`, { method: 'PUT', body: payload });
        setMsg(`Updated ${payload.name}`);
      } else {
        await api('/api/players', { method: 'POST', body: payload });
        setMsg(`Added ${payload.name}`);
      }
      setEditing(null);
      setCreating(false);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDelete = async (p) => {
    if (!confirm(`Remove ${p.name} from the master database?`)) return;
    try {
      await api(`/api/players/${p.id}`, { method: 'DELETE' });
      setMsg(`Removed ${p.name}`);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      let list = [];
      if (file.name.endsWith('.json')) {
        list = JSON.parse(text);
      } else {
        const lines = text.trim().split(/\r?\n/);
        const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
        list = lines.slice(1).map((line) => {
          const vals = line.split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
          const obj = {};
          headers.forEach((h, i) => { obj[h] = vals[i]; });
          obj.overseas = obj.overseas === 'true' || obj.overseas === '1';
          obj.bat = Number(obj.bat);
          obj.bowl = Number(obj.bowl);
          obj.field = Number(obj.field);
          if (obj.priceCr) obj.priceCr = Number(obj.priceCr);
          return obj;
        });
      }
      const res = await api('/api/players/import', { method: 'POST', body: { players: list } });
      setMsg(`Imported: ${res.insertedCount} added, ${res.updatedCount} updated.`);
      load();
    } catch (err) {
      alert(`Import failed: ${err.message}`);
    } finally {
      e.target.value = '';
    }
  };

  const filteredPool = pool.filter((p) => {
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (role && p.role !== role) return false;
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card">
        <div className="card-header">
          <div className="tabs">
            <button className={`tab-btn ${tab === 'master' ? 'active' : ''}`} onClick={() => setTab('master')}>
              Master Database ({players.length})
            </button>
            <button className={`tab-btn ${tab === 'pool' ? 'active' : ''}`} onClick={() => setTab('pool')}>
              PDF 1 Auction Pool ({pool.length})
            </button>
            <button className={`tab-btn ${tab === 'recon' ? 'active' : ''}`} onClick={() => setTab('recon')}>
              <GitCompare size={13} style={{ display: 'inline', marginRight: 4 }} /> PDF Reconciliation
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {user && (
              <>
                <a className="btn btn-sm" href="/api/players/export?format=csv" download><Download size={13} /> Export CSV</a>
                <a className="btn btn-sm" href="/api/players/export?format=json" download><Download size={13} /> Export JSON</a>
              </>
            )}
            {isAdmin && (
              <>
                <input type="file" accept=".json,.csv" ref={fileRef} onChange={handleImport} style={{ display: 'none' }} />
                <button className="btn btn-sm btn-cyan" onClick={() => fileRef.current?.click()}><Upload size={13} /> Bulk Import</button>
                <button className="btn btn-sm btn-primary" onClick={() => setCreating(true)}><Plus size={13} /> Add Player</button>
              </>
            )}
          </div>
        </div>

        {msg && (
          <div style={{ marginBottom: 12, padding: '8px 12px', borderRadius: 9, background: 'var(--emerald-soft)', color: '#6ee7b7', fontSize: 13, display: 'flex', justifyContent: 'space-between' }}>
            <span><Check size={14} style={{ display: 'inline', marginRight: 6 }} />{msg}</span>
            <button style={{ background: 'none', border: 'none', color: '#6ee7b7', cursor: 'pointer' }} onClick={() => setMsg('')}><X size={14} /></button>
          </div>
        )}

        {tab !== 'recon' && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
            <div style={{ position: 'relative', flex: '1 1 220px' }}>
              <Search size={15} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-muted)' }} />
              <input className="input" style={{ width: '100%', paddingLeft: 32 }} placeholder="Search player name…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select className="select" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">All Roles</option>
              <option value="WK">WK</option>
              <option value="BAT">BAT</option>
              <option value="AR">AR</option>
              <option value="BOWL">BOWL</option>
            </select>
            {tab === 'master' && (
              <>
                <select className="select" value={team} onChange={(e) => setTeam(e.target.value)}>
                  <option value="">All Franchises</option>
                  <option value="UNASSIGNED">Unassigned / Pool Only</option>
                  {franchises.map((f) => <option key={f.code} value={f.code}>{f.code}</option>)}
                </select>
                <select className="select" value={overseas} onChange={(e) => setOverseas(e.target.value)}>
                  <option value="">India + Overseas</option>
                  <option value="false">India Only</option>
                  <option value="true">Overseas Only</option>
                </select>
              </>
            )}
          </div>
        )}

        {tab === 'master' && (
          <div className="table-wrap" style={{ maxHeight: 620, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Player</th>
                  <th>Role</th>
                  <th>Origin</th>
                  <th>Team</th>
                  <th>Status</th>
                  <th>BAT</th>
                  <th>BOWL</th>
                  <th>FIELD</th>
                  <th>Price</th>
                  <th>Source</th>
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {players.map((p) => (
                  <tr key={p.id}>
                    <td className="mono" style={{ color: 'var(--text-muted)' }}>{p.pdf1No ?? '—'}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                        <PlayerAvatar name={p.name} teamCode={p.teamCode} photoUrl={p.photoUrl} size={30} />
                        <div>
                          <div style={{ fontWeight: 600 }}>{p.name}</div>
                          <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                            {playerType(p)} {p.provisional ? '• Provisional' : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td><RoleBadge role={p.role} /></td>
                    <td>{p.overseas ? <span className="badge badge-indigo">OS</span> : <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>IND</span>}</td>
                    <td>
                      {p.teamCode ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <TeamBadge code={p.teamCode} size={22} />
                          <span className="display" style={{ fontWeight: 700, fontSize: 12 }}>{p.teamCode}</span>
                        </div>
                      ) : <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>Pool</span>}
                    </td>
                    <td><span className="badge badge-slate" style={{ fontSize: 10 }}>{p.squadStatus}</span></td>
                    <td className={`mono ${ratingClass(p.bat)}`}>{p.bat}</td>
                    <td className={`mono ${ratingClass(p.bowl)}`}>{p.bowl}</td>
                    <td className={`mono ${ratingClass(p.field)}`}>{p.field}</td>
                    <td className="mono" style={{ fontSize: 12 }}>{formatCr(p.priceCr)}</td>
                    <td><span className="badge badge-slate" style={{ fontSize: 9.5 }}>{p.source}</span></td>
                    {isAdmin && (
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn btn-xs" onClick={() => setEditing(p)} title="Edit Player"><Edit3 size={12} /></button>
                          <button className="btn btn-xs btn-danger" onClick={() => handleDelete(p)} title="Remove Player"><Trash2 size={12} /></button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'pool' && (
          <div className="table-wrap" style={{ maxHeight: 620, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>PDF1 #</th>
                  <th>Player</th>
                  <th>Section</th>
                  <th>Team / Set</th>
                  <th>Role</th>
                  <th>PDF1 BAT</th>
                  <th>PDF1 BOWL</th>
                  <th>PDF1 FIELD</th>
                  <th>Base Price</th>
                  <th>PDF2 Match</th>
                </tr>
              </thead>
              <tbody>
                {filteredPool.map((p) => (
                  <tr key={p.pdf1No}>
                    <td className="mono">{p.pdf1No}</td>
                    <td style={{ fontWeight: 600 }}>{p.name} {p.provisional && <span className="badge badge-slate" style={{ fontSize: 9 }}>P</span>}</td>
                    <td><span className={`badge ${p.section === 'A' ? 'badge-gold' : 'badge-cyan'}`}>{p.section === 'A' ? 'Retained' : 'Shortlist'}</span></td>
                    <td className="mono">{p.section === 'A' ? p.teamOrSet : `Set ${p.teamOrSet}`}</td>
                    <td><RoleBadge role={p.role} /></td>
                    <td className={`mono ${ratingClass(p.pdf1Bat)}`}>{p.pdf1Bat}</td>
                    <td className={`mono ${ratingClass(p.pdf1Bowl)}`}>{p.pdf1Bowl}</td>
                    <td className={`mono ${ratingClass(p.pdf1Field)}`}>{p.pdf1Field}</td>
                    <td className="mono">{formatCr(p.basePriceCr)}</td>
                    <td>{p.matchedPdf2 ? <span className="badge badge-emerald">{p.pdf2Team}</span> : <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>Pool Only</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'recon' && recon && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="grid-4">
              <div className="kpi"><div className="kpi-label">PDF 1 Pool</div><div className="kpi-val">{recon.pdf1Total}</div><div className="kpi-sub">184 Ret + 282 Shortlist</div></div>
              <div className="kpi"><div className="kpi-label">PDF 2 Squads</div><div className="kpi-val" style={{ color: 'var(--emerald)' }}>{recon.pdf2Total}</div><div className="kpi-sub">10 Teams (Exact match)</div></div>
              <div className="kpi"><div className="kpi-label">Ratings Updated</div><div className="kpi-val" style={{ color: 'var(--cyan)' }}>{recon.ratingsUpdatedCount}</div><div className="kpi-sub">PDF 2 Authority</div></div>
              <div className="kpi"><div className="kpi-label">PDF 2 Only Added</div><div className="kpi-val" style={{ color: 'var(--gold)' }}>{recon.pdf2OnlyCount}</div><div className="kpi-sub">Exact PDF 2 ratings</div></div>
            </div>

            <div className="grid-2">
              <div className="card-subtle">
                <h4 className="card-title" style={{ marginBottom: 10 }}>12 Name Aliases Reconciled</h4>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>PDF 2 Name</th><th>PDF 1 Name</th><th>Team</th></tr></thead>
                    <tbody>
                      {recon.aliasesMapped?.map((a) => (
                        <tr key={a.pdf2Name}><td style={{ fontWeight: 600 }}>{a.pdf2Name}</td><td style={{ color: 'var(--text-secondary)' }}>{a.pdf1Name}</td><td><span className="badge badge-gold">{a.team}</span></td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="card-subtle">
                <h4 className="card-title" style={{ marginBottom: 10 }}>10 Players Exclusive to PDF 2</h4>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Player</th><th>Team</th><th>Role</th><th>Ratings (B/BW/F)</th></tr></thead>
                    <tbody>
                      {recon.pdf2OnlyPlayers?.map((p) => (
                        <tr key={p.name}>
                          <td style={{ fontWeight: 600 }}>{p.name}</td>
                          <td><span className="badge badge-emerald">{p.team}</span></td>
                          <td><RoleBadge role={p.role} /></td>
                          <td className="mono">{p.bat} / {p.bowl} / {p.field}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="card-subtle">
              <h4 className="card-title" style={{ marginBottom: 10 }}>Sample Rating Updates (PDF 1 → PDF 2 Authority)</h4>
              <div className="table-wrap" style={{ maxHeight: 360, overflowY: 'auto' }}>
                <table className="data-table">
                  <thead><tr><th>Player</th><th>Team</th><th>Old (BAT/BOWL/FLD)</th><th>New PDF 2 (BAT/BOWL/FLD)</th></tr></thead>
                  <tbody>
                    {recon.ratingUpdates?.slice(0, 60).map((u) => (
                      <tr key={u.pdf1No}>
                        <td style={{ fontWeight: 600 }}>{u.name}</td>
                        <td><span className="badge badge-slate">{u.team}</span></td>
                        <td className="mono" style={{ color: 'var(--text-muted)' }}>{u.old.bat} / {u.old.bowl} / {u.old.field}</td>
                        <td className="mono" style={{ color: 'var(--emerald)', fontWeight: 700 }}>{u.new.bat} / {u.new.bowl} / {u.new.field}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {(editing || creating) && (
        <PlayerEditorModal
          initial={editing || { name: '', role: 'BAT', overseas: false, bowlingStyle: 'PACE', bat: 75, bowl: 15, field: 75, teamCode: '', priceCr: '', basePriceCr: 0.5, photoUrl: '' }}
          franchises={franchises}
          onClose={() => { setEditing(null); setCreating(false); }}
          onSave={handleSave}
        />
      )}
    </div>
  );
}

function PlayerEditorModal({ initial, franchises, onClose, onSave }) {
  const [form, setForm] = useState({ ...initial, teamCode: initial.teamCode || '', priceCr: initial.priceCr ?? '', photoUrl: initial.photoUrl || '' });
  const set = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="card-header">
          <h3 className="card-title"><Database size={17} color="#f5b942" /> {initial.id ? `Edit ${initial.name}` : 'Add New Player'}</h3>
          <button className="btn btn-sm" onClick={onClose}><X size={14} /></button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="grid-2">
            <div>
              <label className="field-label">Player Name</label>
              <input className="input" style={{ width: '100%' }} value={form.name} onChange={(e) => set('name', e.target.value)} />
            </div>
            <div>
              <label className="field-label">Role</label>
              <select className="select" style={{ width: '100%' }} value={form.role} onChange={(e) => set('role', e.target.value)}>
                <option value="WK">WK</option><option value="BAT">BAT</option><option value="AR">AR</option><option value="BOWL">BOWL</option>
              </select>
            </div>
          </div>
          <div className="grid-3">
            <div>
              <label className="field-label">Batting (0–100)</label>
              <input type="number" min="0" max="100" className="input mono" style={{ width: '100%' }} value={form.bat} onChange={(e) => set('bat', Number(e.target.value))} />
            </div>
            <div>
              <label className="field-label">Bowling (0–100)</label>
              <input type="number" min="0" max="100" className="input mono" style={{ width: '100%' }} value={form.bowl} onChange={(e) => set('bowl', Number(e.target.value))} />
            </div>
            <div>
              <label className="field-label">Fielding (0–100)</label>
              <input type="number" min="0" max="100" className="input mono" style={{ width: '100%' }} value={form.field} onChange={(e) => set('field', Number(e.target.value))} />
            </div>
          </div>
          <div className="grid-3">
            <div>
              <label className="field-label">Franchise</label>
              <select className="select" style={{ width: '100%' }} value={form.teamCode} onChange={(e) => set('teamCode', e.target.value)}>
                <option value="">Unassigned Pool</option>
                {franchises.map((f) => <option key={f.code} value={f.code}>{f.code}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label">Bowling Style</label>
              <select className="select" style={{ width: '100%' }} value={form.bowlingStyle} onChange={(e) => set('bowlingStyle', e.target.value)}>
                <option value="PACE">PACE</option><option value="SPIN">SPIN</option>
              </select>
            </div>
            <div>
              <label className="field-label">Price (Cr)</label>
              <input type="number" step="0.05" className="input mono" style={{ width: '100%' }} value={form.priceCr} onChange={(e) => set('priceCr', e.target.value)} />
            </div>
          </div>
          <div className="grid-2">
            <div>
              <label className="field-label">Photo URL (optional)</label>
              <input className="input" style={{ width: '100%' }} placeholder="https://..." value={form.photoUrl} onChange={(e) => set('photoUrl', e.target.value)} />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 6 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                <input type="checkbox" checked={Boolean(form.overseas)} onChange={(e) => set('overseas', e.target.checked)} />
                Overseas Player
              </label>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
            <button className="btn" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" onClick={() => onSave(form)}>Save Player</button>
          </div>
        </div>
      </div>
    </div>
  );
}
