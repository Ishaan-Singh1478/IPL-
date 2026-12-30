import React, { useEffect, useState } from 'react';
import { Trophy, Calendar, Zap, Plus, Award, Flame } from 'lucide-react';
import { api } from '../lib/api';
import { TeamBadge } from '../components/TeamBadge';

export function Tournament({ user, navigate }) {
  const isAdmin = Boolean(user?.isAdmin);
  const [seasons, setSeasons] = useState([]);
  const [seasonId, setSeasonId] = useState(null);
  const [data, setData] = useState(null);
  const [format, setFormat] = useState('SINGLE_RR');
  const [newSeasonName, setNewSeasonName] = useState('SIM IPL 2028');
  const [busy, setBusy] = useState(false);

  const loadSeasons = async () => {
    const s = await api('/api/seasons');
    setSeasons(s);
    const id = seasonId || s[0]?.id;
    setSeasonId(id);
    if (id) setData(await api(`/api/seasons/${id}/standings`));
  };

  useEffect(() => { loadSeasons().catch(console.error); }, []);

  const switchSeason = async (id) => {
    setSeasonId(id);
    setData(await api(`/api/seasons/${id}/standings`));
  };

  const runAction = async (fn) => {
    setBusy(true);
    try {
      await fn();
      await loadSeasons();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  };

  const activeSeason = seasons.find((s) => s.id === seasonId);
  const playoffs = (data?.matches || []).filter((m) => m.stage !== 'LEAGUE');
  const league = (data?.matches || []).filter((m) => m.stage === 'LEAGUE');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card">
        <div className="card-header">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <Trophy size={20} color="#f5b942" />
            <select className="select" value={seasonId || ''} onChange={(e) => switchSeason(Number(e.target.value))}>
              {seasons.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.status})</option>)}
            </select>
            {activeSeason?.championCode && (
              <span className="badge badge-gold">🏆 Champion: {activeSeason.championCode}</span>
            )}
          </div>
          {isAdmin && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <select className="select" value={format} onChange={(e) => setFormat(e.target.value)}>
                <option value="SINGLE_RR">45 Matches (Single RR)</option>
                <option value="IPL_70">70 Matches (IPL Format)</option>
                <option value="DOUBLE_RR">90 Matches (Double RR)</option>
              </select>
              <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => runAction(() => api(`/api/seasons/${seasonId}/generate-fixtures`, { method: 'POST', body: { format } }))}>
                <Calendar size={13} /> Generate Fixtures
              </button>
              <button className="btn btn-sm btn-emerald" disabled={busy || !league.length} onClick={() => runAction(() => api(`/api/seasons/${seasonId}/simulate-league`, { method: 'POST' }))}>
                <Zap size={13} /> Sim Remaining League
              </button>
              <button className="btn btn-sm btn-cyan" disabled={busy || playoffs.length > 0} onClick={() => runAction(() => api(`/api/seasons/${seasonId}/playoffs`, { method: 'POST' }))}>
                <Award size={13} /> Launch Playoffs
              </button>
            </div>
          )}
        </div>

        {isAdmin && (
          <div style={{ display: 'flex', gap: 8, marginTop: 10, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
            <input className="input" placeholder="New season name…" value={newSeasonName} onChange={(e) => setNewSeasonName(e.target.value)} />
            <button className="btn btn-sm" onClick={() => runAction(async () => {
              const created = await api('/api/seasons', { method: 'POST', body: { name: newSeasonName, year: 2028 } });
              setSeasonId(created.id);
            })}><Plus size={13} /> New Season</button>
          </div>
        )}
      </div>

      {/* Season Leaders */}
      {data?.awards && (
        <div className="grid-4">
          <div className="kpi">
            <div className="kpi-label" style={{ color: '#fb923c' }}>Orange Cap</div>
            <div className="display" style={{ fontSize: 19, fontWeight: 800, marginTop: 4 }}>{data.awards.orangeCap?.name || '—'}</div>
            <div className="kpi-sub mono">{data.awards.orangeCap ? `${data.awards.orangeCap.runs} runs • SR ${data.awards.orangeCap.strikeRate}` : 'No matches yet'}</div>
          </div>
          <div className="kpi">
            <div className="kpi-label" style={{ color: '#c084fc' }}>Purple Cap</div>
            <div className="display" style={{ fontSize: 19, fontWeight: 800, marginTop: 4 }}>{data.awards.purpleCap?.name || '—'}</div>
            <div className="kpi-sub mono">{data.awards.purpleCap ? `${data.awards.purpleCap.wickets} wkts • Econ ${data.awards.purpleCap.economy}` : 'No matches yet'}</div>
          </div>
          <div className="kpi">
            <div className="kpi-label" style={{ color: '#22d3ee' }}>Most Sixes</div>
            <div className="display" style={{ fontSize: 19, fontWeight: 800, marginTop: 4 }}>{data.awards.mostSixes?.name || '—'}</div>
            <div className="kpi-sub mono">{data.awards.mostSixes ? `${data.awards.mostSixes.sixes} sixes` : '—'}</div>
          </div>
          <div className="kpi">
            <div className="kpi-label" style={{ color: '#f5b942' }}>Player of Tournament</div>
            <div className="display" style={{ fontSize: 19, fontWeight: 800, marginTop: 4 }}>{data.awards.mvp?.name || '—'}</div>
            <div className="kpi-sub mono">{data.awards.mvp ? `${data.awards.mvp.mvpPoints} MVP pts` : '—'}</div>
          </div>
        </div>
      )}

      {/* Points Table */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">IPL Points Table (Exact NRR)</h3>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Top 4 qualify for Playoffs</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Pos</th><th>Franchise</th><th>P</th><th>W</th><th>L</th><th>T</th><th>NRR</th><th>PTS</th><th>Form</th></tr>
            </thead>
            <tbody>
              {(data?.standings || []).map((row) => (
                <tr key={row.code} style={{ background: row.position <= 4 ? 'rgba(16,185,129,0.05)' : undefined }}>
                  <td className="mono" style={{ fontWeight: 800, color: row.position <= 4 ? 'var(--emerald)' : 'var(--text-muted)' }}>{row.position}</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <TeamBadge code={row.code} size={26} />
                      <span className="display" style={{ fontWeight: 700 }}>{row.name}</span>
                      {row.position <= 4 && <span className="badge badge-emerald" style={{ fontSize: 9 }}>Q</span>}
                    </div>
                  </td>
                  <td className="mono">{row.played}</td>
                  <td className="mono" style={{ color: 'var(--emerald)' }}>{row.won}</td>
                  <td className="mono" style={{ color: 'var(--rose)' }}>{row.lost}</td>
                  <td className="mono">{row.tied}</td>
                  <td className="mono" style={{ color: row.nrr >= 0 ? '#6ee7b7' : '#fda4af' }}>{row.nrr >= 0 ? `+${row.nrr.toFixed(3)}` : row.nrr.toFixed(3)}</td>
                  <td className="mono" style={{ fontWeight: 900, fontSize: 15, color: 'var(--gold)' }}>{row.points}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {row.form.map((f, i) => (
                        <span key={i} className={`badge ${f === 'W' ? 'badge-emerald' : f === 'L' ? 'badge-rose' : 'badge-slate'}`} style={{ padding: '2px 6px', fontSize: 10 }}>{f}</span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Playoff Bracket */}
      {playoffs.length > 0 && (
        <div className="card">
          <h3 className="card-title" style={{ marginBottom: 12 }}><Flame size={16} color="#f5b942" /> Playoffs &amp; Final</h3>
          <div className="grid-4">
            {playoffs.map((m) => (
              <div key={m.id} className="card-subtle" style={{ borderColor: m.stage === 'FINAL' ? 'var(--gold)' : 'var(--border)' }}>
                <span className={`badge ${m.stage === 'FINAL' ? 'badge-gold' : 'badge-cyan'}`} style={{ marginBottom: 8 }}>{m.stage.replace('_', ' ')}</span>
                <div className="display" style={{ fontSize: 17, fontWeight: 800 }}>{m.homeCode} vs {m.awayCode}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>{m.resultSummary || m.status}</div>
                <button className="btn btn-xs btn-primary" style={{ marginTop: 10 }} onClick={() => navigate('match', { matchId: m.id })}>
                  {m.status === 'COMPLETED' ? 'View Scorecard' : 'Open Match'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Fixtures List */}
      <div className="card">
        <div className="card-header"><h3 className="card-title">League Fixtures ({league.length})</h3></div>
        <div className="table-wrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
          <table className="data-table">
            <thead><tr><th>#</th><th>Match</th><th>Pitch</th><th>Scores</th><th>Status / Result</th><th></th></tr></thead>
            <tbody>
              {league.map((m) => (
                <tr key={m.id}>
                  <td className="mono">{m.matchNo}</td>
                  <td className="display" style={{ fontWeight: 700 }}>{m.homeCode} vs {m.awayCode}</td>
                  <td>{m.pitchType}</td>
                  <td className="mono" style={{ fontSize: 11.5 }}>{[m.inn1, m.inn2].filter(Boolean).join(' | ') || '—'}</td>
                  <td style={{ color: m.status === 'COMPLETED' ? 'var(--emerald)' : 'var(--text-secondary)', fontSize: 12.5 }}>
                    {m.resultSummary || m.status}
                  </td>
                  <td><button className="btn btn-xs" onClick={() => navigate('match', { matchId: m.id })}>Open</button></td>
                </tr>
              ))}
              {!league.length && <tr><td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>Click &ldquo;Generate Fixtures&rdquo; above to create the full IPL schedule.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
