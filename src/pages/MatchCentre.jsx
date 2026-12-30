import React, { useEffect, useState, useRef } from 'react';
import {
  Play, Pause, Zap, FastForward, StepForward, RotateCcw, Plus,
  CloudRain, Wind, Thermometer, Droplets, Sliders, Trophy,
} from 'lucide-react';
import {
  api, oversFromBalls, ballClass,
  BATTING_APPROACHES, BOWLING_APPROACHES, PITCH_TYPES,
} from '../lib/api';
import { TeamBadge } from '../components/TeamBadge';

export function MatchCentre({ user, initialMatchId, liveMatch }) {
  const isAdmin = Boolean(user?.isAdmin);
  const [matches, setMatches] = useState([]);
  const [franchises, setFranchises] = useState([]);
  const [activeMatch, setActiveMatch] = useState(null);
  const [tab, setTab] = useState('live'); // live | commentary | scorecard | stats
  const [speed, setSpeed] = useState('NORMAL'); // NORMAL (~1.4s) | FAST (~180ms) | INSTANT
  const [autoRunning, setAutoRunning] = useState(false);
  const [pauseEveryOver, setPauseEveryOver] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState('');
  const [tossCall, setTossCall] = useState('Heads');
  const [spinning, setSpinning] = useState(false);
  const [tossFlipResult, setTossFlipResult] = useState(null); // { winnerCode, result }
  const timerRef = useRef(null);

  const loadMatches = async () => {
    const [m, f] = await Promise.all([api('/api/matches'), api('/api/franchises')]);
    setMatches(m);
    setFranchises(f);
    return m;
  };

  const openMatch = async (id) => {
    setError('');
    setAutoRunning(false);
    setTossFlipResult(null);
    const full = await api(`/api/matches/${id}`);
    setActiveMatch(full);
  };

  useEffect(() => {
    loadMatches().then((m) => {
      if (initialMatchId) openMatch(initialMatchId);
      else if (m.length) openMatch(m.find((x) => x.status === 'LIVE' || x.status === 'INNINGS_BREAK')?.id || m[0].id);
    }).catch(console.error);
  }, [initialMatchId]);

  useEffect(() => {
    if (liveMatch && activeMatch && liveMatch.id === activeMatch.id) {
      setActiveMatch(liveMatch);
    }
  }, [liveMatch]);

  // Auto-simulation loop respecting exact Normal / Fast speeds & Over Tactical Pause
  useEffect(() => {
    clearTimeout(timerRef.current);
    if (!autoRunning || !isAdmin || !activeMatch) return;
    if (activeMatch.status === 'COMPLETED' || activeMatch.status === 'INNINGS_BREAK') {
      setAutoRunning(false);
      return;
    }
    const inn = activeMatch.state?.currentInningsNo === 2 ? activeMatch.state?.innings2 : activeMatch.state?.innings1;
    if (inn?.awaitingOverTactics && pauseEveryOver) {
      setAutoRunning(false);
      return;
    }

    const delay = speed === 'FAST' ? 170 : 1350; // Normal ~1.35s/ball -> ~5.5–6.5 min for a full 20-over T20!
    timerRef.current = setTimeout(async () => {
      try {
        const res = await api(`/api/matches/${activeMatch.id}/ball`, {
          method: 'POST',
          body: { autoContinueOver: !pauseEveryOver },
        });
        setActiveMatch(res.match);
        if (res.inningsCompleted || (pauseEveryOver && res.awaitingOverTactics)) {
          setAutoRunning(false);
        }
      } catch (err) {
        setError(err.message);
        setAutoRunning(false);
      }
    }, delay);

    return () => clearTimeout(timerRef.current);
  }, [autoRunning, activeMatch, speed, pauseEveryOver, isAdmin]);

  const act = async (fn) => {
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(err.message);
      setAutoRunning(false);
    }
  };

  const flipCoin = () => {
    setSpinning(true);
    setTimeout(() => {
      const result = Math.random() < 0.5 ? 'Heads' : 'Tails';
      const winnerCode = result === tossCall ? activeMatch.homeCode : activeMatch.awayCode;
      setTossFlipResult({ result, winnerCode });
      setSpinning(false);
    }, 1150);
  };

  const confirmToss = (decision) => act(async () => {
    const updated = await api(`/api/matches/${activeMatch.id}/toss`, {
      method: 'POST',
      body: {
        winnerCode: tossFlipResult.winnerCode,
        decision,
        call: tossCall,
        result: tossFlipResult.result,
      },
    });
    setActiveMatch(updated);
    setTossFlipResult(null);
    loadMatches();
  });

  const stepBall = () => act(async () => {
    const res = await api(`/api/matches/${activeMatch.id}/ball`, {
      method: 'POST',
      body: { autoContinueOver: !pauseEveryOver },
    });
    setActiveMatch(res.match);
  });

  const stepOver = () => act(async () => {
    setAutoRunning(false);
    const updated = await api(`/api/matches/${activeMatch.id}/over`, { method: 'POST' });
    setActiveMatch(updated);
  });

  const runInstant = () => act(async () => {
    setAutoRunning(false);
    const updated = await api(`/api/matches/${activeMatch.id}/instant`, { method: 'POST' });
    setActiveMatch(updated);
    loadMatches();
  });

  const beginSecondInnings = () => act(async () => {
    const updated = await api(`/api/matches/${activeMatch.id}/second-innings`, { method: 'POST' });
    setActiveMatch(updated);
  });

  const resetMatch = () => act(async () => {
    if (!confirm('Reset this match back to the toss? All recorded deliveries for this match will be cleared.')) return;
    setAutoRunning(false);
    const updated = await api(`/api/matches/${activeMatch.id}/reset`, { method: 'POST' });
    setActiveMatch(updated);
    loadMatches();
  });

  const st = activeMatch?.state;
  const inn = st ? (st.currentInningsNo === 2 && st.innings2 ? st.innings2 : st.innings1) : null;
  const striker = inn?.battingCard?.[inn.strikerIdx];
  const nonStriker = inn?.battingCard?.[inn.nonStrikerIdx];
  const bowler = inn?.bowlingCard?.find((b) => b.playerId === inn.currentBowlerId);
  const crr = inn && inn.legalBalls > 0 ? ((inn.runs * 6) / inn.legalBalls).toFixed(2) : '0.00';
  const ballsLeft = inn ? inn.totalOvers * 6 - inn.legalBalls : 120;
  const rrr = inn?.target ? (((inn.target - inn.runs) * 6) / Math.max(1, ballsLeft)).toFixed(2) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Match Selector Bar */}
      <div className="card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: 1 }}>
          <select className="select" style={{ minWidth: 260 }} value={activeMatch?.id || ''} onChange={(e) => openMatch(Number(e.target.value))}>
            {matches.length === 0 && <option value="">No matches yet — create one!</option>}
            {matches.map((m) => (
              <option key={m.id} value={m.id}>
                #{m.matchNo || m.id} [{m.stage}] {m.homeCode} vs {m.awayCode} — {m.status}
              </option>
            ))}
          </select>
          {activeMatch && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span className="badge badge-gold">{activeMatch.pitchType}</span>
              <span className="badge badge-cyan"><Thermometer size={11} /> {activeMatch.weather.temperature}°C</span>
              <span className="badge badge-slate"><Droplets size={11} /> Hum {activeMatch.weather.humidity}%</span>
              <span className="badge badge-slate"><Wind size={11} /> {activeMatch.weather.wind} km/h</span>
              {activeMatch.weather.rain && <span className="badge badge-indigo"><CloudRain size={11} /> Rain {activeMatch.weather.rainReducedOvers} ov</span>}
            </div>
          )}
        </div>
        {isAdmin && (
          <button className="btn btn-sm btn-primary" onClick={() => setShowCreate(true)}><Plus size={14} /> New Match</button>
        )}
      </div>

      {error && (
        <div style={{ padding: '9px 14px', borderRadius: 10, background: 'var(--rose-soft)', color: '#fda4af', fontSize: 13 }}>{error}</div>
      )}

      {!activeMatch && (
        <div className="card" style={{ textAlign: 'center', padding: 48 }}>
          <Trophy size={40} color="#f5b942" style={{ marginBottom: 12 }} />
          <h3 className="display" style={{ margin: 0, fontSize: 22 }}>Ready for Match Day</h3>
          <p style={{ color: 'var(--text-secondary)', margin: '8px 0 18px' }}>
            Create an exhibition match or generate full season fixtures in the Tournament Manager.
          </p>
          {isAdmin && <button className="btn btn-primary" onClick={() => setShowCreate(true)}><Plus size={15} /> Create Match</button>}
        </div>
      )}

      {/* Pre-Match Toss Screen */}
      {activeMatch && (activeMatch.status === 'SCHEDULED' || activeMatch.status === 'TOSS') && (
        <div className="scoreboard-hero" style={{ textAlign: 'center', padding: 36 }}>
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 28, marginBottom: 20 }}>
            <div><TeamBadge code={activeMatch.homeCode} size={64} /><div className="display" style={{ fontWeight: 800, marginTop: 6 }}>{activeMatch.homeCode}</div></div>
            <span className="display" style={{ fontSize: 22, color: 'var(--text-muted)', fontWeight: 900 }}>VS</span>
            <div><TeamBadge code={activeMatch.awayCode} size={64} /><div className="display" style={{ fontWeight: 800, marginTop: 6 }}>{activeMatch.awayCode}</div></div>
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 20 }}>
            {activeMatch.venue} • <strong>{activeMatch.pitchType}</strong> Pitch • Dew {Math.round((activeMatch.weather.dew || 0) * 100)}% • Cloud {activeMatch.weather.cloudCover}%
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
            <div className={`coin ${spinning ? 'spinning' : ''}`}>
              {tossFlipResult ? tossFlipResult.result.toUpperCase() : 'IPL'}
            </div>

            {isAdmin ? (
              !tossFlipResult ? (
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{activeMatch.homeCode} calls:</span>
                  <button className={`btn btn-sm ${tossCall === 'Heads' ? 'btn-primary' : ''}`} onClick={() => setTossCall('Heads')}>Heads</button>
                  <button className={`btn btn-sm ${tossCall === 'Tails' ? 'btn-primary' : ''}`} onClick={() => setTossCall('Tails')}>Tails</button>
                  <button className="btn btn-emerald" onClick={flipCoin} disabled={spinning}>
                    {spinning ? 'Flipping…' : 'Flip Coin'}
                  </button>
                  <button className="btn btn-cyan" onClick={runInstant}><Zap size={14} /> Instant Simulate</button>
                </div>
              ) : (
                <div className="animate-pop">
                  <div className="display" style={{ fontSize: 20, fontWeight: 800, color: 'var(--gold)', marginBottom: 12 }}>
                    It&apos;s {tossFlipResult.result}! {tossFlipResult.winnerCode} won the toss — choose to:
                  </div>
                  <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
                    <button className="btn btn-primary" onClick={() => confirmToss('bat')}>Bat First</button>
                    <button className="btn btn-cyan" onClick={() => confirmToss('bowl')}>Bowl First</button>
                  </div>
                </div>
              )
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Waiting for Admin to conduct the toss…</div>
            )}
          </div>
        </div>
      )}

      {/* LIVE / INNINGS BREAK / COMPLETED Broadcast Interface */}
      {activeMatch && st && inn && (
        <>
          <div className="scoreboard-hero">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <TeamBadge code={inn.battingCode} size={60} />
                <div>
                  <div style={{ display: 'flex', gap: 7, alignItems: 'center', marginBottom: 4 }}>
                    <span className={`badge ${st.status === 'COMPLETED' ? 'badge-emerald' : 'badge-rose'}`}>
                      {st.status === 'LIVE' && <span className="live-dot" style={{ width: 6, height: 6 }} />}
                      {st.status}
                    </span>
                    <span className="badge badge-slate">INN {st.currentInningsNo} • {activeMatch.stage}</span>
                    {inn.freeHit && <span className="badge badge-gold">FREE HIT</span>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
                    <span className="display mono" style={{ fontSize: 42, fontWeight: 900, lineHeight: 1 }}>
                      {inn.runs}/{inn.wickets}
                    </span>
                    <span className="mono" style={{ fontSize: 18, color: 'var(--text-secondary)' }}>
                      ({oversFromBalls(inn.legalBalls)} / {inn.totalOvers} ov)
                    </span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                    CRR <strong className="mono" style={{ color: '#fff' }}>{crr}</strong>
                    {inn.target && (
                      <>
                        {' • '}Target <strong className="mono" style={{ color: 'var(--gold)' }}>{inn.target}</strong>
                        {' • '}Need <strong className="mono" style={{ color: 'var(--cyan)' }}>{Math.max(0, inn.target - inn.runs)}</strong> off <strong className="mono">{ballsLeft}</strong>
                        {' • '}RRR <strong className="mono" style={{ color: 'var(--amber)' }}>{rrr}</strong>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div style={{ textAlign: 'right', minWidth: 220 }}>
                {st.status === 'COMPLETED' ? (
                  <>
                    <div className="display" style={{ fontSize: 20, fontWeight: 900, color: 'var(--emerald)' }}>{st.resultSummary}</div>
                    {st.potm && <div style={{ fontSize: 12.5, color: 'var(--gold)', marginTop: 4 }}>PoTM: <strong>{st.potm.name}</strong> ({st.potm.summary})</div>}
                  </>
                ) : (
                  <>
                    <div className="kpi-label">Win Probability</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, justifyContent: 'flex-end' }}>
                      <span className="mono" style={{ fontSize: 12, fontWeight: 700 }}>{st.homeCode} {inn.winProbHome}%</span>
                      <div style={{ width: 130, height: 8, borderRadius: 99, background: '#1e293b', overflow: 'hidden' }}>
                        <div style={{ width: `${inn.winProbHome}%`, height: '100%', background: 'linear-gradient(90deg, #22d3ee, #f5b942)', transition: 'width 0.4s' }} />
                      </div>
                      <span className="mono" style={{ fontSize: 12, fontWeight: 700 }}>{100 - inn.winProbHome}% {st.awayCode}</span>
                    </div>
                  </>
                )}
                {st.innings2 && (
                  <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 8 }}>
                    1st Inn: {st.innings1.battingCode} {st.innings1.runs}/{st.innings1.wickets} ({oversFromBalls(st.innings1.legalBalls)})
                  </div>
                )}
              </div>
            </div>

            {/* Simulation Controls Toolbar */}
            {isAdmin && (
              <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  {st.status === 'INNINGS_BREAK' ? (
                    <button className="btn btn-primary" onClick={beginSecondInnings}><Play size={14} /> Start 2nd Innings</button>
                  ) : st.status !== 'COMPLETED' && (
                    <>
                      <button className={`btn btn-sm ${autoRunning ? 'btn-danger' : 'btn-primary'}`} onClick={() => setAutoRunning((v) => !v)}>
                        {autoRunning ? <><Pause size={14} /> Pause</> : <><Play size={14} /> {speed === 'FAST' ? 'Auto Fast' : 'Auto Normal'}</>}
                      </button>
                      <button className="btn btn-sm" onClick={stepBall}><StepForward size={14} /> Next Ball</button>
                      <button className="btn btn-sm" onClick={stepOver}><FastForward size={14} /> Next Over</button>
                      <button className="btn btn-sm btn-emerald" onClick={runInstant}><Zap size={14} /> Instant Complete</button>
                    </>
                  )}
                  <button className="btn btn-sm" onClick={resetMatch}><RotateCcw size={13} /> Reset</button>
                </div>

                {st.status !== 'COMPLETED' && (
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div className="tabs">
                      <button className={`tab-btn ${speed === 'NORMAL' ? 'active' : ''}`} onClick={() => setSpeed('NORMAL')}>Normal</button>
                      <button className={`tab-btn ${speed === 'FAST' ? 'active' : ''}`} onClick={() => setSpeed('FAST')}>Fast</button>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                      <input type="checkbox" checked={pauseEveryOver} onChange={(e) => setPauseEveryOver(e.target.checked)} />
                      Pause every over for tactics
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* OVER-BY-OVER TACTICAL DECISION PANEL (Auto-appears after every completed over!) */}
          {inn.awaitingOverTactics && st.status === 'LIVE' && (
            <OverTacticsPanel
              match={activeMatch}
              inn={inn}
              user={user}
              onApply={async (payload) => {
                await act(async () => {
                  const res = await api(`/api/matches/${activeMatch.id}/tactics`, {
                    method: 'POST',
                    body: payload,
                  });
                  setActiveMatch(res.match);
                  if (payload.continueSimulation) setAutoRunning(true);
                });
              }}
            />
          )}

          {/* 4 Broadcast Tabs */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div className="tabs">
              <button className={`tab-btn ${tab === 'live' ? 'active' : ''}`} onClick={() => setTab('live')}>Live Match</button>
              <button className={`tab-btn ${tab === 'commentary' ? 'active' : ''}`} onClick={() => setTab('commentary')}>Commentary</button>
              <button className={`tab-btn ${tab === 'scorecard' ? 'active' : ''}`} onClick={() => setTab('scorecard')}>Full Scorecard</button>
              <button className={`tab-btn ${tab === 'stats' ? 'active' : ''}`} onClick={() => setTab('stats')}>Match Statistics</button>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginRight: 4 }}>This Over</span>
              {inn.currentOverBalls?.map((b, i) => <span key={i} className={`ball-pill ${ballClass(b)}`}>{b}</span>)}
            </div>
          </div>

          {tab === 'live' && (
            <div className="grid-2">
              <div className="card">
                <h3 className="card-title" style={{ marginBottom: 12 }}>At the Crease</h3>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th><th>Approach</th></tr></thead>
                    <tbody>
                      {[striker, nonStriker].filter(Boolean).map((b, idx) => (
                        <tr key={b.playerId}>
                          <td style={{ fontWeight: 700 }}>{b.name}{idx === 0 ? ' *' : ''}</td>
                          <td className="mono" style={{ fontWeight: 800, color: 'var(--gold)' }}>{b.runs}</td>
                          <td className="mono">{b.balls}</td>
                          <td className="mono">{b.fours}</td>
                          <td className="mono">{b.sixes}</td>
                          <td className="mono">{b.balls ? ((b.runs * 100) / b.balls).toFixed(1) : '0.0'}</td>
                          <td><span className="badge badge-cyan">{inn.batTactics[b.playerId] || 'Balanced'}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {bowler && (
                  <>
                    <h3 className="card-title" style={{ margin: '18px 0 10px' }}>Current Bowler</h3>
                    <div className="card-subtle" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 15 }}>{bowler.name} <span className="badge badge-slate" style={{ fontSize: 10 }}>{bowler.bowlingStyle}</span></div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>Mentality: <strong style={{ color: 'var(--amber)' }}>{inn.currentBowlingApproach}</strong></div>
                      </div>
                      <div className="mono" style={{ fontSize: 15, fontWeight: 700 }}>
                        {oversFromBalls(bowler.legalBalls)}-{bowler.maidens}-{bowler.runs}-{bowler.wickets}
                        <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 8 }}>
                          Econ {bowler.legalBalls ? (bowler.runs / (bowler.legalBalls / 6)).toFixed(2) : '0.00'}
                        </span>
                      </div>
                    </div>
                  </>
                )}

                <h3 className="card-title" style={{ margin: '18px 0 8px' }}>Partnership</h3>
                <div className="card-subtle mono" style={{ fontSize: 13.5 }}>
                  {(() => {
                    const p = inn.partnerships[inn.partnerships.length - 1];
                    return p ? `${p.runs} runs (${p.balls} balls) — ${p.batter1} & ${p.batter2}` : '—';
                  })()}
                </div>
              </div>

              <div className="card">
                <h3 className="card-title" style={{ marginBottom: 12 }}>Ball-by-Ball Feed</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 380, overflowY: 'auto' }}>
                  {(inn.recentDeliveries || []).map((d, idx) => (
                    <div key={idx} className="card-subtle" style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '10px 12px' }}>
                      <span className={`ball-pill ${ballClass(d.outcome)}`} style={{ flexShrink: 0 }}>{d.outcome}</span>
                      <div style={{ flex: 1 }}>
                        <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {d.overLabel} • {d.bowlerName} to {d.strikerName} • Score {d.scoreAfter}
                        </div>
                        <div style={{ fontSize: 13, marginTop: 2, lineHeight: 1.45 }}>{d.commentary}</div>
                      </div>
                    </div>
                  ))}
                  {!inn.recentDeliveries?.length && <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Start simulating to see live deliveries!</div>}
                </div>
              </div>
            </div>
          )}

          {tab === 'commentary' && (
            <div className="card">
              <h3 className="card-title" style={{ marginBottom: 12 }}>Full Match Commentary ({activeMatch.deliveries?.length || 0} recent balls)</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 600, overflowY: 'auto' }}>
                {(activeMatch.deliveries || []).map((d) => (
                  <div key={d.id} className="card-subtle" style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '10px 14px' }}>
                    <span className={`ball-pill ${ballClass(d.outcome)}`}>{d.outcome}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-muted)' }}>
                        <span className="mono">INN {d.inningsNo} • {Math.floor(Math.max(0, d.legalBallNo - 1) / 6)}.{d.ballInOver} • {d.bowlerName} → {d.strikerName}</span>
                        <span className="mono">{d.battingApproach} vs {d.bowlingApproach} • {d.scoreAfter}</span>
                      </div>
                      <div style={{ fontSize: 13.5, marginTop: 3 }}>{d.commentary}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'scorecard' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {[st.innings1, st.innings2].filter(Boolean).map((inObj) => (
                <div key={inObj.inningsNo} className="card">
                  <div className="card-header">
                    <h3 className="card-title">
                      <TeamBadge code={inObj.battingCode} size={28} />
                      {inObj.battingCode} Innings — {inObj.runs}/{inObj.wickets} ({oversFromBalls(inObj.legalBalls)} ov)
                    </h3>
                    <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      Extras: {inObj.extras.total} (wd {inObj.extras.wides}, nb {inObj.extras.noBalls}, b {inObj.extras.byes}, lb {inObj.extras.legByes})
                    </span>
                  </div>
                  <div className="table-wrap" style={{ marginBottom: 14 }}>
                    <table className="data-table">
                      <thead><tr><th>Batter</th><th>Dismissal</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead>
                      <tbody>
                        {inObj.battingCard.filter((b) => b.didBat).map((b) => (
                          <tr key={b.playerId}>
                            <td style={{ fontWeight: 700 }}>{b.name}</td>
                            <td style={{ color: b.out ? 'var(--text-secondary)' : 'var(--emerald)', fontSize: 12.5 }}>{b.dismissal || 'not out'}</td>
                            <td className="mono" style={{ fontWeight: 800 }}>{b.runs}</td>
                            <td className="mono">{b.balls}</td>
                            <td className="mono">{b.fours}</td>
                            <td className="mono">{b.sixes}</td>
                            <td className="mono">{b.balls ? ((b.runs * 100) / b.balls).toFixed(1) : '0.0'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {inObj.fallOfWickets?.length > 0 && (
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 14 }}>
                      <strong>Fall of Wickets:</strong>{' '}
                      {inObj.fallOfWickets.map((f) => `${f.runs}-${f.wicketNo} (${f.batterName}, ${f.overs})`).join(' • ')}
                    </div>
                  )}
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead><tr><th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th><th>Wd</th><th>Nb</th></tr></thead>
                      <tbody>
                        {inObj.bowlingCard.filter((bo) => bo.legalBalls > 0 || bo.wides > 0 || bo.noBalls > 0).map((bo) => (
                          <tr key={bo.playerId}>
                            <td style={{ fontWeight: 700 }}>{bo.name} <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{bo.bowlingStyle}</span></td>
                            <td className="mono">{oversFromBalls(bo.legalBalls)}</td>
                            <td className="mono">{bo.maidens}</td>
                            <td className="mono">{bo.runs}</td>
                            <td className="mono" style={{ fontWeight: 800, color: bo.wickets ? 'var(--emerald)' : undefined }}>{bo.wickets}</td>
                            <td className="mono">{bo.legalBalls ? (bo.runs / (bo.legalBalls / 6)).toFixed(2) : '0.00'}</td>
                            <td className="mono">{bo.wides}</td>
                            <td className="mono">{bo.noBalls}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'stats' && <MatchCharts state={st} />}
        </>
      )}

      {showCreate && (
        <CreateMatchModal
          franchises={franchises}
          onClose={() => setShowCreate(false)}
          onCreated={(m) => {
            setShowCreate(false);
            loadMatches();
            openMatch(m.id);
          }}
        />
      )}
    </div>
  );
}

function OverTacticsPanel({ match, inn, user, onApply }) {
  const canBat = user?.isAdmin || user?.franchiseCode === inn.battingCode;
  const canBowl = user?.isAdmin || user?.franchiseCode === inn.bowlingCode;
  const maxOv = Math.max(1, Math.ceil(inn.totalOvers / 5));
  const maxBalls = maxOv * 6;
  const eligibleBowlers = inn.bowlingCard.filter((b) => b.legalBalls < maxBalls && b.playerId !== inn.lastBowlerId);

  const [batTactics, setBatTactics] = useState({ ...inn.batTactics });
  const [nextBowlerId, setNextBowlerId] = useState(eligibleBowlers.find((b) => b.playerId === inn.currentBowlerId)?.playerId || eligibleBowlers[0]?.playerId || '');
  const [bowlingApproach, setBowlingApproach] = useState(inn.currentBowlingApproach || 'Balanced');

  const striker = inn.battingCard[inn.strikerIdx];
  const nonStriker = inn.battingCard[inn.nonStrikerIdx];

  return (
    <div className="card animate-pop" style={{ borderColor: 'var(--gold)', background: 'linear-gradient(135deg, rgba(245,185,66,0.12), rgba(13,20,36,0.98))' }}>
      <div className="card-header">
        <div>
          <h3 className="card-title" style={{ color: 'var(--gold)' }}>
            <Sliders size={18} /> End of Over {Math.floor(inn.legalBalls / 6)} — Tactical Checkpoint
          </h3>
          <p style={{ margin: '3px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Score {inn.runs}/{inn.wickets} ({oversFromBalls(inn.legalBalls)} / {inn.totalOvers} ov) • Adjust batting approaches, bowling mentality &amp; select next bowler.
          </p>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => onApply({
            teamCode: canBowl ? inn.bowlingCode : inn.battingCode,
            battingTactics: canBat ? batTactics : undefined,
            bowlingApproach: canBowl ? bowlingApproach : undefined,
            nextBowlerId: canBowl ? Number(nextBowlerId) : undefined,
            continueSimulation: true,
          })}
        >
          <Play size={14} /> Apply &amp; Continue Next Over
        </button>
      </div>

      <div className="grid-2">
        <div className="card-subtle">
          <div className="field-label">Batting Approaches ({inn.battingCode})</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[striker, nonStriker].filter(Boolean).map((b) => (
              <div key={b.playerId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ fontWeight: 600, fontSize: 13 }}>{b.name} ({b.runs} off {b.balls})</span>
                <div className="tabs">
                  {BATTING_APPROACHES.map((a) => (
                    <button
                      key={a}
                      disabled={!canBat}
                      className={`tab-btn ${(batTactics[b.playerId] || 'Balanced') === a ? 'active' : ''}`}
                      style={{ padding: '4px 9px', fontSize: 11.5 }}
                      onClick={() => setBatTactics({ ...batTactics, [b.playerId]: a })}
                    >
                      {a}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card-subtle">
          <div className="field-label">Bowling Selection &amp; Mentality ({inn.bowlingCode})</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              className="select"
              style={{ flex: 1, minWidth: 180 }}
              disabled={!canBowl}
              value={nextBowlerId}
              onChange={(e) => setNextBowlerId(Number(e.target.value))}
            >
              {eligibleBowlers.map((b) => (
                <option key={b.playerId} value={b.playerId}>
                  {b.name} ({oversFromBalls(b.legalBalls)}/{maxOv} ov • {b.bowlingStyle} • Rtg {b.bowlRating})
                </option>
              ))}
            </select>
            <div className="tabs">
              {BOWLING_APPROACHES.map((a) => (
                <button
                  key={a}
                  disabled={!canBowl}
                  className={`tab-btn ${bowlingApproach === a ? 'active' : ''}`}
                  style={{ padding: '5px 10px', fontSize: 11.5 }}
                  onClick={() => setBowlingApproach(a)}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MatchCharts({ state }) {
  const inn1 = state.innings1;
  const inn2 = state.innings2;
  const maxOv = state.effectiveOvers || 20;
  const maxRuns = Math.max(
    120,
    ...(inn1?.overHistory || []).map((o) => o.cumulativeRuns),
    ...(inn2?.overHistory || []).map((o) => o.cumulativeRuns)
  );
  const w = 640, h = 230, pad = 34;
  const x = (ov) => pad + (ov / maxOv) * (w - pad * 2);
  const y = (r) => h - pad - (r / maxRuns) * (h - pad * 2);

  const linePath = (hist) => {
    if (!hist?.length) return '';
    return [`M ${x(0)} ${y(0)}`, ...hist.map((o) => `L ${x(o.overNo)} ${y(o.cumulativeRuns)}`)].join(' ');
  };

  return (
    <div className="grid-2">
      <div className="card">
        <h3 className="card-title" style={{ marginBottom: 10 }}>Worm Chart (Run Progression)</h3>
        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', background: '#090f1d', borderRadius: 12 }}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <line key={t} x1={pad} x2={w - pad} y1={y(maxRuns * t)} y2={y(maxRuns * t)} stroke="rgba(255,255,255,0.08)" />
          ))}
          <path d={linePath(inn1?.overHistory)} fill="none" stroke="#22d3ee" strokeWidth="3" />
          {inn2 && <path d={linePath(inn2.overHistory)} fill="none" stroke="#f5b942" strokeWidth="3" />}
          <text x={pad} y={18} fill="#22d3ee" fontSize="11" fontWeight="700">{inn1?.battingCode} ({inn1?.runs})</text>
          {inn2 && <text x={pad + 120} y={18} fill="#f5b942" fontSize="11" fontWeight="700">{inn2.battingCode} ({inn2.runs})</text>}
        </svg>
      </div>

      <div className="card">
        <h3 className="card-title" style={{ marginBottom: 10 }}>Phase Breakdown</h3>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Innings</th><th>Powerplay</th><th>Middle</th><th>Death</th></tr></thead>
            <tbody>
              {[inn1, inn2].filter(Boolean).map((io) => (
                <tr key={io.inningsNo}>
                  <td className="display" style={{ fontWeight: 700 }}>{io.battingCode}</td>
                  <td className="mono">{io.phaseStats.POWERPLAY.runs}/{io.phaseStats.POWERPLAY.wickets}</td>
                  <td className="mono">{io.phaseStats.MIDDLE.runs}/{io.phaseStats.MIDDLE.wickets}</td>
                  <td className="mono">{io.phaseStats.DEATH.runs}/{io.phaseStats.DEATH.wickets}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function CreateMatchModal({ franchises, onClose, onCreated }) {
  const [homeCode, setHomeCode] = useState('CSK');
  const [awayCode, setAwayCode] = useState('MI');
  const [pitchType, setPitchType] = useState('Dry');
  const [temp, setTemp] = useState(31);
  const [humidity, setHumidity] = useState(65);
  const [wind, setWind] = useState(14);
  const [cloudCover, setCloudCover] = useState(30);
  const [dew, setDew] = useState(0.5);
  const [rain, setRain] = useState(false);
  const [rainReducedOvers, setRainReducedOvers] = useState(15);

  const submit = async () => {
    try {
      const m = await api('/api/matches', {
        method: 'POST',
        body: {
          homeCode,
          awayCode,
          pitchType,
          weather: { temperature: temp, humidity, wind, cloudCover, dew, rain, rainReducedOvers: rain ? rainReducedOvers : null },
        },
      });
      onCreated(m);
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h3 className="card-title" style={{ marginBottom: 14 }}>Create New Match</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="grid-2">
            <div>
              <label className="field-label">Home Franchise</label>
              <select className="select" style={{ width: '100%' }} value={homeCode} onChange={(e) => setHomeCode(e.target.value)}>
                {franchises.map((f) => <option key={f.code} value={f.code}>{f.code} — {f.name}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label">Away Franchise</label>
              <select className="select" style={{ width: '100%' }} value={awayCode} onChange={(e) => setAwayCode(e.target.value)}>
                {franchises.map((f) => <option key={f.code} value={f.code}>{f.code} — {f.name}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="field-label">Pitch Type (Exact 4 Categories)</label>
            <div className="tabs" style={{ width: '100%' }}>
              {PITCH_TYPES.map((pt) => (
                <button key={pt} type="button" className={`tab-btn ${pitchType === pt ? 'active' : ''}`} onClick={() => setPitchType(pt)}>{pt}</button>
              ))}
            </div>
          </div>
          <div className="grid-3">
            <div><label className="field-label">Temp (°C)</label><input type="number" className="input mono" style={{ width: '100%' }} value={temp} onChange={(e) => setTemp(Number(e.target.value))} /></div>
            <div><label className="field-label">Humidity (%)</label><input type="number" className="input mono" style={{ width: '100%' }} value={humidity} onChange={(e) => setHumidity(Number(e.target.value))} /></div>
            <div><label className="field-label">Wind (km/h)</label><input type="number" className="input mono" style={{ width: '100%' }} value={wind} onChange={(e) => setWind(Number(e.target.value))} /></div>
          </div>
          <div className="grid-2">
            <div><label className="field-label">Cloud Cover (%)</label><input type="number" className="input mono" style={{ width: '100%' }} value={cloudCover} onChange={(e) => setCloudCover(Number(e.target.value))} /></div>
            <div><label className="field-label">Dew Factor (0–1)</label><input type="number" step="0.05" min="0" max="1" className="input mono" style={{ width: '100%' }} value={dew} onChange={(e) => setDew(Number(e.target.value))} /></div>
          </div>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            <label style={{ display: 'flex', gap: 7, fontSize: 13 }}><input type="checkbox" checked={rain} onChange={(e) => setRain(e.target.checked)} /> Rain-reduced match</label>
            {rain && <input type="number" min="5" max="19" className="input mono" style={{ width: 90 }} value={rainReducedOvers} onChange={(e) => setRainReducedOvers(Number(e.target.value))} />}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
            <button className="btn" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" onClick={submit}>Create &amp; Go to Toss</button>
          </div>
        </div>
      </div>
    </div>
  );
}
