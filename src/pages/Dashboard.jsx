import React, { useEffect, useState } from 'react';
import { Trophy, Users, Gavel, Flame, ArrowRight, ShieldCheck, Database } from 'lucide-react';
import { api, formatCr, ratingClass } from '../lib/api';
import { TeamBadge } from '../components/TeamBadge';

export function Dashboard({ navigate, user, openTeam }) {
  const [franchises, setFranchises] = useState([]);
  const [recon, setRecon] = useState(null);
  const [matches, setMatches] = useState([]);
  const [seasons, setSeasons] = useState([]);

  useEffect(() => {
    Promise.all([
      api('/api/franchises'),
      api('/api/reconciliation'),
      api('/api/matches'),
      api('/api/seasons'),
    ]).then(([f, r, m, s]) => {
      setFranchises(f);
      setRecon(r);
      setMatches(m);
      setSeasons(s);
    }).catch(console.error);
  }, []);

  const liveMatches = matches.filter((m) => m.status === 'LIVE' || m.status === 'INNINGS_BREAK');
  const completedCount = matches.filter((m) => m.status === 'COMPLETED').length;
  const activeSeason = seasons[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Broadcast Hero */}
      <div className="scoreboard-hero" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap' }}>
        <div style={{ maxWidth: 680 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>
            <span className="badge badge-gold"><Trophy size={12} /> {activeSeason?.name || 'SIM IPL 2027'}</span>
            <span className="badge badge-emerald"><ShieldCheck size={12} /> PDF 1 + PDF 2 Reconciled</span>
          </div>
          <h1 className="display" style={{ margin: 0, fontSize: 32, fontWeight: 900, letterSpacing: '-0.02em', lineHeight: 1.08 }}>
            IPL Universe Command Centre
          </h1>
          <p style={{ margin: '10px 0 18px', color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.55 }}>
            One integrated franchise platform: conduct a live manual mega auction, lock in playing XIs &amp; batting/bowling tactics,
            simulate every single delivery with dynamic pitch &amp; weather physics, and archive multi-season IPL history.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={() => navigate('match')}>
              <Flame size={15} /> Open Live Match Centre
            </button>
            <button className="btn btn-cyan" onClick={() => navigate('auction')}>
              <Gavel size={15} /> Auction Room
            </button>
            <button className="btn" onClick={() => navigate('tournament')}>
              <Trophy size={15} /> Tournament Manager
            </button>
          </div>
        </div>

        <div className="grid-2" style={{ minWidth: 270, flex: '0 0 auto' }}>
          <div className="card-subtle" style={{ textAlign: 'center' }}>
            <div className="kpi-label">Master Pool</div>
            <div className="display mono" style={{ fontSize: 28, fontWeight: 900, color: 'var(--gold)' }}>{recon?.masterTotal ?? 476}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>466 PDF1 + 10 PDF2</div>
          </div>
          <div className="card-subtle" style={{ textAlign: 'center' }}>
            <div className="kpi-label">Squad Players</div>
            <div className="display mono" style={{ fontSize: 28, fontWeight: 900, color: 'var(--emerald)' }}>{recon?.pdf2Total ?? 224}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>10 Franchises</div>
          </div>
          <div className="card-subtle" style={{ textAlign: 'center' }}>
            <div className="kpi-label">Ratings Synced</div>
            <div className="display mono" style={{ fontSize: 28, fontWeight: 900, color: 'var(--cyan)' }}>{recon?.ratingsUpdatedCount ?? 185}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>PDF2 Authority</div>
          </div>
          <div className="card-subtle" style={{ textAlign: 'center' }}>
            <div className="kpi-label">Matches Done</div>
            <div className="display mono" style={{ fontSize: 28, fontWeight: 900 }}>{completedCount}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{liveMatches.length} Live Now</div>
          </div>
        </div>
      </div>

      {/* Live Matches Banner if any */}
      {liveMatches.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><span className="live-dot" /> Live Matches in Progress</h3>
          </div>
          <div className="grid-2">
            {liveMatches.map((m) => {
              const inn = m.state?.currentInningsNo === 2 ? m.state?.innings2 : m.state?.innings1;
              return (
                <div key={m.id} className="card-subtle" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, cursor: 'pointer' }} onClick={() => navigate('match', { matchId: m.id })}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <TeamBadge code={m.homeCode} size={34} />
                    <div>
                      <div className="display" style={{ fontWeight: 800, fontSize: 15 }}>{m.homeCode} vs {m.awayCode}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {inn ? `${inn.battingCode} ${inn.runs}/${inn.wickets} (${Math.floor(inn.legalBalls / 6)}.${inn.legalBalls % 6})` : m.status} • {m.pitchType}
                      </div>
                    </div>
                  </div>
                  <button className="btn btn-sm btn-primary">Watch <ArrowRight size={13} /></button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 10 Franchises Grid */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title"><Users size={17} color="#f5b942" /> All 10 IPL Franchises (Post-Trade Window)</h3>
          <button className="btn btn-sm" onClick={() => navigate('players')}><Database size={13} /> Inspect Full Player Database</button>
        </div>
        <div className="grid-5">
          {franchises.map((f) => {
            const isOwn = user?.franchiseCode === f.code;
            return (
              <div
                key={f.code}
                onClick={() => openTeam(f.code)}
                className="card-subtle"
                style={{
                  cursor: 'pointer',
                  position: 'relative',
                  borderColor: isOwn ? 'var(--gold)' : 'var(--border)',
                  background: `linear-gradient(155deg, ${f.primaryColor}22 0%, var(--bg-surface-2) 60%)`,
                  transition: 'transform 0.16s, border-color 0.16s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-3px)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <TeamBadge code={f.code} size={38} />
                  <div style={{ textAlign: 'right' }}>
                    {isOwn && <span className="badge badge-gold">YOUR TEAM</span>}
                    <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>{f.squadCount} • {f.overseasCount} OS</div>
                  </div>
                </div>
                <div className="display" style={{ fontWeight: 800, fontSize: 14.5, lineHeight: 1.2 }}>{f.name}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {f.homeVenue}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border)', fontSize: 11.5 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Purse</span>
                  <span className="mono" style={{ fontWeight: 700, color: 'var(--gold)' }}>{f.purseDisplay || formatCr(f.purseLeftCr)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 5, fontSize: 11.5 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Pitch</span>
                  <span className="badge badge-slate" style={{ padding: '1px 6px', fontSize: 10 }}>{f.defaultPitch}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontSize: 11 }}>
                  <span className={ratingClass(f.avgBat)}>BAT {f.avgBat}</span>
                  <span className={ratingClass(f.avgBowl)}>BWL {f.avgBowl}</span>
                  <span className={ratingClass(f.avgField)}>FLD {f.avgField}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Results */}
      {completedCount > 0 && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><Trophy size={17} color="#22d3ee" /> Recent Completed Matches</h3>
            <button className="btn btn-sm" onClick={() => navigate('stats')}>View All Stats</button>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Match</th>
                  <th>Stage</th>
                  <th>Pitch</th>
                  <th>Result</th>
                  <th>Player of the Match</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {matches.filter((m) => m.status === 'COMPLETED').slice(0, 6).map((m) => (
                  <tr key={m.id}>
                    <td className="display" style={{ fontWeight: 700 }}>{m.homeCode} vs {m.awayCode}</td>
                    <td><span className="badge badge-slate">{m.stage}</span></td>
                    <td>{m.pitchType}</td>
                    <td style={{ color: 'var(--emerald)', fontWeight: 600 }}>{m.resultSummary}</td>
                    <td>{m.potm ? `${m.potm.name} (${m.potm.teamCode})` : '—'}</td>
                    <td><button className="btn btn-xs" onClick={() => navigate('match', { matchId: m.id })}>Scorecard</button></td>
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
