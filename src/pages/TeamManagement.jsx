import React, { useEffect, useState } from 'react';
import { Users, Shield, Lock, Save, ArrowUp, ArrowDown, CheckCircle2, Trophy } from 'lucide-react';
import { api, formatCr, ratingClass, BATTING_APPROACHES, BOWLING_APPROACHES, playerType } from '../lib/api';
import { PlayerAvatar, RoleBadge, TeamBadge } from '../components/TeamBadge';

export function TeamManagement({ user, teamCode, onChangeTeam }) {
  const [franchises, setFranchises] = useState([]);
  const [data, setData] = useState(null);
  const [lineup, setLineup] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const canEdit = Boolean(user?.isAdmin || (user?.franchiseCode && user.franchiseCode === teamCode));

  useEffect(() => {
    api('/api/franchises').then(setFranchises).catch(console.error);
  }, []);

  useEffect(() => {
    if (!teamCode) return;
    setMsg('');
    setError('');
    api(`/api/franchises/${teamCode}`).then((res) => {
      setData(res);
      setLineup(res.lineup);
    }).catch((e) => setError(e.message));
  }, [teamCode]);

  if (!data || !lineup) {
    return <div className="card">Loading franchise dashboard…</div>;
  }

  const { franchise, squad, matchHistory } = data;
  const squadMap = new Map(squad.map((p) => [p.id, p]));
  const xiPlayers = lineup.battingOrder.map((id) => squadMap.get(id)).filter(Boolean);
  const osInXi = xiPlayers.filter((p) => p.overseas).length;
  const wkInXi = xiPlayers.filter((p) => p.role === 'WK').length;

  const toggleXi = (playerId) => {
    if (!canEdit) return;
    setError('');
    const inXi = lineup.playingXi.includes(playerId);
    if (inXi) {
      setLineup({
        ...lineup,
        playingXi: lineup.playingXi.filter((id) => id !== playerId),
        battingOrder: lineup.battingOrder.filter((id) => id !== playerId),
      });
    } else {
      if (lineup.playingXi.length >= 11) {
        setError('Remove a player first — Playing XI is capped at 11.');
        return;
      }
      const p = squadMap.get(playerId);
      if (p?.overseas && osInXi >= 4) {
        setError('Maximum 4 overseas players allowed in the Playing XI.');
        return;
      }
      setLineup({
        ...lineup,
        playingXi: [...lineup.playingXi, playerId],
        battingOrder: [...lineup.battingOrder, playerId],
        battingTactics: { ...lineup.battingTactics, [playerId]: lineup.battingTactics[playerId] || 'Balanced' },
        bowlingTactics: { ...lineup.bowlingTactics, [playerId]: lineup.bowlingTactics[playerId] || 'Balanced' },
      });
    }
  };

  const moveOrder = (idx, dir) => {
    if (!canEdit) return;
    const arr = lineup.battingOrder.slice();
    const target = idx + dir;
    if (target < 0 || target >= arr.length) return;
    [arr[idx], arr[target]] = [arr[target], arr[idx]];
    setLineup({ ...lineup, battingOrder: arr, playingXi: arr });
  };

  const saveLineup = async () => {
    setError('');
    setMsg('');
    setSaving(true);
    try {
      const saved = await api(`/api/franchises/${teamCode}/lineup`, { method: 'PUT', body: lineup });
      setLineup(saved);
      setMsg(`Saved ${teamCode} Playing XI & tactical plan.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Franchise Selector Strip */}
      <div className="card" style={{ padding: '12px 14px' }}>
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
          {franchises.map((f) => (
            <button
              key={f.code}
              className={`btn btn-sm ${f.code === teamCode ? 'btn-primary' : ''}`}
              onClick={() => onChangeTeam(f.code)}
              style={{ flexShrink: 0 }}
            >
              <TeamBadge code={f.code} size={20} /> {f.code}
            </button>
          ))}
        </div>
      </div>

      {/* Franchise Hero Header */}
      <div className="scoreboard-hero" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, background: `linear-gradient(135deg, ${franchise.primaryColor}30 0%, #091022 60%)` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <TeamBadge code={franchise.code} size={64} />
          <div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
              {canEdit ? <span className="badge badge-emerald"><Shield size={11} /> EDITABLE ({user.isAdmin ? 'ADMIN' : user.franchiseCode})</span> : <span className="badge badge-slate"><Lock size={11} /> READ ONLY</span>}
              <span className="badge badge-gold">{franchise.defaultPitch} Pitch</span>
            </div>
            <h2 className="display" style={{ margin: 0, fontSize: 26, fontWeight: 900 }}>{franchise.name}</h2>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>{franchise.homeVenue}</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
          <div><div className="kpi-label">Squad</div><div className="display mono" style={{ fontSize: 22, fontWeight: 800 }}>{squad.length} ({squad.filter((p) => p.overseas).length} OS)</div></div>
          <div><div className="kpi-label">Purse Left</div><div className="display mono" style={{ fontSize: 22, fontWeight: 800, color: 'var(--gold)' }}>{franchise.purseDisplay || formatCr(franchise.purseLeftCr)}</div></div>
          <div><div className="kpi-label">XI Status</div><div className="display mono" style={{ fontSize: 22, fontWeight: 800, color: xiPlayers.length === 11 && osInXi <= 4 ? 'var(--emerald)' : 'var(--rose)' }}>{xiPlayers.length}/11 • {osInXi}/4 OS</div></div>
        </div>
      </div>

      {msg && <div style={{ padding: '9px 12px', borderRadius: 9, background: 'var(--emerald-soft)', color: '#6ee7b7', fontSize: 13 }}><CheckCircle2 size={14} style={{ display: 'inline', marginRight: 6 }} />{msg}</div>}
      {error && <div style={{ padding: '9px 12px', borderRadius: 9, background: 'var(--rose-soft)', color: '#fda4af', fontSize: 13 }}>{error}</div>}

      <div className="grid-2" style={{ alignItems: 'start' }}>
        {/* Playing XI & Batting/Bowling Tactics */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><Users size={16} color="#f5b942" /> Playing XI &amp; Match Tactics</h3>
            {canEdit && (
              <button className="btn btn-sm btn-primary" onClick={saveLineup} disabled={saving || xiPlayers.length !== 11}>
                <Save size={13} /> {saving ? 'Saving…' : 'Save XI & Tactics'}
              </button>
            )}
          </div>

          <div className="grid-3" style={{ marginBottom: 14 }}>
            <div>
              <label className="field-label">Captain (C)</label>
              <select className="select" style={{ width: '100%' }} disabled={!canEdit} value={lineup.captainId || ''} onChange={(e) => setLineup({ ...lineup, captainId: Number(e.target.value) })}>
                {xiPlayers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label">Wicketkeeper (WK)</label>
              <select className="select" style={{ width: '100%' }} disabled={!canEdit} value={lineup.wicketkeeperId || ''} onChange={(e) => setLineup({ ...lineup, wicketkeeperId: Number(e.target.value) })}>
                {xiPlayers.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.role})</option>)}
              </select>
            </div>
            <div>
              <label className="field-label">Impact Player</label>
              <select className="select" style={{ width: '100%' }} disabled={!canEdit} value={lineup.impactPlayerId || ''} onChange={(e) => setLineup({ ...lineup, impactPlayerId: e.target.value ? Number(e.target.value) : null })}>
                <option value="">None</option>
                {squad.filter((p) => !lineup.playingXi.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.role})</option>)}
              </select>
            </div>
          </div>

          {wkInXi === 0 && <div style={{ marginBottom: 10, fontSize: 12, color: 'var(--amber)' }}>Tip: Include at least 1 specialist WK in your Playing XI.</div>}

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>#</th><th>Batter / Player</th><th>Bat Approach</th><th>Bowl Approach</th><th>Phase</th>{canEdit && <th></th>}</tr>
              </thead>
              <tbody>
                {xiPlayers.map((p, idx) => (
                  <tr key={p.id}>
                    <td className="mono" style={{ color: 'var(--text-muted)' }}>{idx + 1}</td>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: 12.5 }}>
                        {p.name}
                        {lineup.captainId === p.id && <span className="badge badge-gold" style={{ marginLeft: 5, fontSize: 9 }}>C</span>}
                        {lineup.wicketkeeperId === p.id && <span className="badge badge-cyan" style={{ marginLeft: 4, fontSize: 9 }}>WK</span>}
                        {p.overseas && <span className="badge badge-indigo" style={{ marginLeft: 4, fontSize: 9 }}>OS</span>}
                      </div>
                      <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>B:{p.bat} BW:{p.bowl} {playerType(p)}</div>
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ padding: '4px 7px', fontSize: 11.5 }}
                        disabled={!canEdit}
                        value={lineup.battingTactics?.[p.id] || 'Balanced'}
                        onChange={(e) => setLineup({ ...lineup, battingTactics: { ...lineup.battingTactics, [p.id]: e.target.value } })}
                      >
                        {BATTING_APPROACHES.map((a) => <option key={a} value={a}>{a}</option>)}
                      </select>
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ padding: '4px 7px', fontSize: 11.5 }}
                        disabled={!canEdit}
                        value={lineup.bowlingTactics?.[p.id] || 'Balanced'}
                        onChange={(e) => setLineup({ ...lineup, bowlingTactics: { ...lineup.bowlingTactics, [p.id]: e.target.value } })}
                      >
                        {BOWLING_APPROACHES.map((a) => <option key={a} value={a}>{a}</option>)}
                      </select>
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ padding: '4px 6px', fontSize: 11 }}
                        disabled={!canEdit}
                        value={lineup.bowlingPlan?.[p.id] || ''}
                        onChange={(e) => setLineup({ ...lineup, bowlingPlan: { ...lineup.bowlingPlan, [p.id]: e.target.value } })}
                      >
                        <option value="">Any</option>
                        <option value="POWERPLAY">PP</option>
                        <option value="MIDDLE">Mid</option>
                        <option value="DEATH">Death</option>
                      </select>
                    </td>
                    {canEdit && (
                      <td>
                        <div style={{ display: 'flex', gap: 3 }}>
                          <button className="btn btn-xs" onClick={() => moveOrder(idx, -1)} disabled={idx === 0}><ArrowUp size={11} /></button>
                          <button className="btn btn-xs" onClick={() => moveOrder(idx, 1)} disabled={idx === xiPlayers.length - 1}><ArrowDown size={11} /></button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Full Squad Pool */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Complete Squad ({squad.length})</h3>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{canEdit ? 'Click checkbox to toggle XI' : 'Sign in with team PIN to edit'}</span>
          </div>
          <div className="table-wrap" style={{ maxHeight: 560, overflowY: 'auto' }}>
            <table className="data-table">
              <thead><tr><th>XI</th><th>Player</th><th>Role</th><th>BAT</th><th>BOWL</th><th>FLD</th><th>Price</th></tr></thead>
              <tbody>
                {squad.map((p) => {
                  const inXi = lineup.playingXi.includes(p.id);
                  return (
                    <tr key={p.id} style={{ background: inXi ? 'rgba(16,185,129,0.06)' : undefined }}>
                      <td>
                        <input type="checkbox" checked={inXi} disabled={!canEdit} onChange={() => toggleXi(p.id)} style={{ cursor: canEdit ? 'pointer' : 'not-allowed', width: 16, height: 16 }} />
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <PlayerAvatar name={p.name} teamCode={teamCode} photoUrl={p.photoUrl} size={28} />
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 12.5 }}>{p.name} {p.overseas && <span className="badge badge-indigo" style={{ fontSize: 9 }}>OS</span>}</div>
                            <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{p.squadStatus} • {playerType(p)}</div>
                          </div>
                        </div>
                      </td>
                      <td><RoleBadge role={p.role} /></td>
                      <td className={`mono ${ratingClass(p.bat)}`}>{p.bat}</td>
                      <td className={`mono ${ratingClass(p.bowl)}`}>{p.bowl}</td>
                      <td className={`mono ${ratingClass(p.field)}`}>{p.field}</td>
                      <td className="mono" style={{ fontSize: 11.5 }}>{formatCr(p.priceCr)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Match History */}
      {matchHistory.length > 0 && (
        <div className="card">
          <div className="card-header"><h3 className="card-title"><Trophy size={16} color="#22d3ee" /> {teamCode} Match History</h3></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Fixture</th><th>Venue</th><th>Pitch</th><th>Result</th><th>PoTM</th></tr></thead>
              <tbody>
                {matchHistory.map((m) => (
                  <tr key={m.id}>
                    <td className="display" style={{ fontWeight: 700 }}>{m.homeCode} vs {m.awayCode}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{m.venue}</td>
                    <td>{m.pitchType}</td>
                    <td style={{ color: m.winnerCode === teamCode ? 'var(--emerald)' : 'var(--rose)', fontWeight: 600 }}>{m.resultSummary}</td>
                    <td>{m.potm?.name || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
