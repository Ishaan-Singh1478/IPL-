import React, { useEffect, useState } from 'react';
import { Gavel, Undo2, CheckCircle2, XCircle, Plus, Play, Search, Sparkles } from 'lucide-react';
import { api, formatCr, ratingClass, playerType } from '../lib/api';
import { PlayerAvatar, RoleBadge, TeamBadge } from '../components/TeamBadge';

export function AuctionRoom({ user, liveAuction, liveAnnouncement }) {
  const isAdmin = Boolean(user?.isAdmin);
  const [session, setSession] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [newName, setNewName] = useState('IPL 2027 Mega Auction');
  const [newPurse, setNewPurse] = useState(120);
  const [poolScope, setPoolScope] = useState('ALL');
  const [banner, setBanner] = useState(null);
  const [error, setError] = useState('');

  const load = async () => {
    const [active, all] = await Promise.all([
      api('/api/auction/active'),
      api('/api/auction/sessions'),
    ]);
    setSession(active);
    setSessions(all);
  };

  useEffect(() => { load().catch(console.error); }, []);
  useEffect(() => {
    if (liveAuction) setSession(liveAuction);
  }, [liveAuction]);
  useEffect(() => {
    if (liveAnnouncement) {
      setBanner(liveAnnouncement);
      setTimeout(() => setBanner(null), 4000);
    }
  }, [liveAnnouncement]);

  const act = async (fn) => {
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(err.message);
    }
  };

  const createAuction = () => act(async () => {
    const s = await api('/api/auction/sessions', {
      method: 'POST',
      body: { name: newName, defaultPurseCr: Number(newPurse), poolScope },
    });
    setSession(s);
    load();
  });

  const startLot = (playerId) => act(async () => {
    const s = await api(`/api/auction/sessions/${session.id}/start-lot`, {
      method: 'POST',
      body: playerId ? { playerId } : {},
    });
    setSession(s);
  });

  const bid = (teamCode) => act(async () => {
    const s = await api(`/api/auction/sessions/${session.id}/bid`, {
      method: 'POST',
      body: { teamCode },
    });
    setSession(s);
  });

  const undo = () => act(async () => {
    const s = await api(`/api/auction/sessions/${session.id}/undo`, { method: 'POST' });
    setSession(s);
  });

  const sell = () => act(async () => {
    const res = await api(`/api/auction/sessions/${session.id}/sell`, { method: 'POST' });
    setSession(res.session);
    setBanner(res.announcement);
    setTimeout(() => setBanner(null), 4200);
  });

  const markUnsold = () => act(async () => {
    const res = await api(`/api/auction/sessions/${session.id}/unsold`, { method: 'POST' });
    setSession(res.session);
    setBanner(res.announcement);
    setTimeout(() => setBanner(null), 3500);
  });

  const applySquads = () => act(async () => {
    if (!confirm('Replace current franchise squads with the SOLD players from this auction? Historical records are preserved.')) return;
    await api(`/api/auction/sessions/${session.id}/apply-squads`, { method: 'POST' });
    load();
    alert('Final squads applied to all 10 franchises!');
  });

  const filteredLots = (session?.lots || []).filter((l) => {
    if (statusFilter !== 'ALL' && l.status !== statusFilter) return false;
    if (search && !l.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const nextBidAmount = session?.activeLot
    ? session.currentBidTeam
      ? (session.currentBidCr + session.nextIncrementCr).toFixed(2)
      : session.activeLot.basePriceCr.toFixed(2)
    : '0.00';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Dramatic SOLD / UNSOLD Announcement Banner */}
      {banner && (
        <div className="animate-pop card" style={{
          textAlign: 'center',
          padding: 20,
          background: banner.type === 'SOLD'
            ? 'linear-gradient(135deg, rgba(16,185,129,0.28), rgba(245,185,66,0.22))'
            : 'linear-gradient(135deg, rgba(244,63,94,0.28), rgba(15,23,42,0.9))',
          borderColor: banner.type === 'SOLD' ? 'var(--emerald)' : 'var(--rose)',
        }}>
          <div className="display" style={{ fontSize: 30, fontWeight: 900, letterSpacing: '0.06em', color: banner.type === 'SOLD' ? '#6ee7b7' : '#fda4af' }}>
            {banner.type === 'SOLD' ? `🔨 SOLD! ${banner.playerName} → ${banner.teamCode} for ${formatCr(banner.priceCr)}` : `UNSOLD — ${banner.playerName}`}
          </div>
        </div>
      )}

      {/* Auction Header / Launcher */}
      <div className="card">
        <div className="card-header" style={{ marginBottom: session ? 0 : 12 }}>
          <div>
            <h2 className="card-title" style={{ fontSize: 20 }}>
              <Gavel size={20} color="#f5b942" /> {session ? session.name : 'Manual IPL Mega Auction Room'}
            </h2>
            {session && (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                {session.lotsSummary.total} lots • <strong style={{ color: 'var(--emerald)' }}>{session.lotsSummary.sold} Sold</strong> • {session.lotsSummary.pending} Pending • {session.lotsSummary.unsold} Unsold • Base Purse {formatCr(session.defaultPurseCr)}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {isAdmin && session && session.lotsSummary.sold > 0 && (
              <button className="btn btn-sm btn-emerald" onClick={applySquads}>
                <Sparkles size={13} /> Finalize &amp; Apply Squads
              </button>
            )}
            {sessions.length > 1 && (
              <select className="select" value={session?.id || ''} onChange={(e) => api(`/api/auction/sessions/${e.target.value}`).then(setSession)}>
                {sessions.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.status})</option>)}
              </select>
            )}
          </div>
        </div>

        {isAdmin && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
            <div>
              <label className="field-label">New Auction Name</label>
              <input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Starting Purse (Cr)</label>
              <input type="number" className="input mono" style={{ width: 110 }} value={newPurse} onChange={(e) => setNewPurse(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Pool Scope</label>
              <select className="select" value={poolScope} onChange={(e) => setPoolScope(e.target.value)}>
                <option value="ALL">All 476 Players (Full Mega Auction)</option>
                <option value="UNASSIGNED">Unassigned Pool Only (252)</option>
              </select>
            </div>
            <button className="btn btn-primary" onClick={createAuction}><Plus size={14} /> Start New Auction</button>
          </div>
        )}
      </div>

      {error && (
        <div style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--rose-soft)', color: '#fda4af', border: '1px solid rgba(244,63,94,0.35)', fontSize: 13 }}>
          {error}
        </div>
      )}

      {session && (
        <>
          {/* Live Bidding Stage */}
          <div className="scoreboard-hero">
            {session.activePlayer ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 1.2fr) minmax(240px, 1fr)', gap: 22, alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
                  <PlayerAvatar name={session.activePlayer.name} teamCode={session.currentBidTeam || session.activePlayer.teamCode} photoUrl={session.activePlayer.photoUrl} size={82} />
                  <div>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                      <RoleBadge role={session.activePlayer.role} />
                      {session.activePlayer.overseas && <span className="badge badge-indigo">OVERSEAS</span>}
                      <span className="badge badge-slate">{playerType(session.activePlayer)}</span>
                    </div>
                    <h2 className="display" style={{ margin: 0, fontSize: 28, fontWeight: 900 }}>{session.activePlayer.name}</h2>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                      Base Price: <strong className="mono" style={{ color: 'var(--gold)' }}>{formatCr(session.activeLot.basePriceCr)}</strong>
                    </div>
                    <div style={{ display: 'flex', gap: 16, marginTop: 10 }}>
                      <div><span className="field-label" style={{ margin: 0 }}>BAT</span><span className={`mono ${ratingClass(session.activePlayer.bat)}`} style={{ fontSize: 20 }}>{session.activePlayer.bat}</span></div>
                      <div><span className="field-label" style={{ margin: 0 }}>BOWL</span><span className={`mono ${ratingClass(session.activePlayer.bowl)}`} style={{ fontSize: 20 }}>{session.activePlayer.bowl}</span></div>
                      <div><span className="field-label" style={{ margin: 0 }}>FIELD</span><span className={`mono ${ratingClass(session.activePlayer.field)}`} style={{ fontSize: 20 }}>{session.activePlayer.field}</span></div>
                    </div>
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div className="kpi-label">Highest Bid</div>
                  <div className="display mono" style={{ fontSize: 40, fontWeight: 900, color: 'var(--gold)', lineHeight: 1.05 }}>
                    {session.currentBidTeam ? formatCr(session.currentBidCr) : formatCr(session.activeLot.basePriceCr)}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                    {session.currentBidTeam ? (
                      <>
                        <TeamBadge code={session.currentBidTeam} size={28} />
                        <span className="display" style={{ fontSize: 18, fontWeight: 800, color: '#fff' }}>{session.currentBidTeam}</span>
                      </>
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>Opening Bid Ready — Next: Rs {nextBidAmount} Cr</span>
                    )}
                  </div>
                  {isAdmin && (
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14, flexWrap: 'wrap' }}>
                      <button className="btn btn-sm" onClick={undo} disabled={!session.bidHistory?.length}><Undo2 size={13} /> Undo</button>
                      <button className="btn btn-sm btn-danger" onClick={markUnsold}><XCircle size={13} /> Unsold</button>
                      <button className="btn btn-sm btn-emerald" onClick={sell} disabled={!session.currentBidTeam}><CheckCircle2 size={13} /> SOLD!</button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
                <div>
                  <h3 className="display" style={{ margin: 0, fontSize: 22 }}>Auction Block is Ready</h3>
                  <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: 13 }}>
                    {isAdmin ? 'Click "Bring Next Player" or select any pending player from the lot queue below.' : 'Waiting for the Super Admin to bring the next player onto the block.'}
                  </p>
                </div>
                {isAdmin && (
                  <button className="btn btn-primary" onClick={() => startLot()}><Play size={15} /> Bring Next Player</button>
                )}
              </div>
            )}

            {/* 10 Team Bidding Paddles */}
            {isAdmin && session.activePlayer && (
              <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
                <div className="field-label" style={{ marginBottom: 8 }}>Place Next Bid (Rs {nextBidAmount} Cr)</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))', gap: 8 }}>
                  {session.teamStats.map((t) => {
                    const cantAfford = t.purseLeftCr < Number(nextBidAmount);
                    const full = t.squadCount >= 25;
                    const osFull = session.activeLot.overseas && t.overseasCount >= 8;
                    const isLeading = session.currentBidTeam === t.code;
                    const disabled = cantAfford || full || osFull || isLeading;
                    return (
                      <button
                        key={t.code}
                        disabled={disabled}
                        onClick={() => bid(t.code)}
                        className="btn"
                        style={{
                          flexDirection: 'column',
                          gap: 3,
                          padding: '10px 6px',
                          borderColor: isLeading ? 'var(--gold)' : `${t.primaryColor}88`,
                          background: isLeading ? 'var(--gold-soft)' : `${t.primaryColor}1a`,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <TeamBadge code={t.code} size={22} />
                          <span className="display" style={{ fontWeight: 800, fontSize: 13 }}>{t.code}</span>
                        </div>
                        <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                          {full ? 'FULL' : osFull ? '8 OS MAX' : `${t.purseLeftCr.toFixed(1)} Cr`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Purse Board + Queue */}
          <div className="grid-2">
            <div className="card">
              <div className="card-header"><h3 className="card-title">Franchise Purses &amp; Squad Limits</h3></div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Team</th><th>Purse Left</th><th>Spent</th><th>Squad</th><th>OS</th><th>WK/B/AR/BW</th></tr></thead>
                  <tbody>
                    {session.teamStats.map((t) => (
                      <tr key={t.code}>
                        <td><div style={{ display: 'flex', alignItems: 'center', gap: 7 }}><TeamBadge code={t.code} size={24} /><span className="display" style={{ fontWeight: 700 }}>{t.code}</span></div></td>
                        <td className="mono" style={{ color: 'var(--gold)', fontWeight: 700 }}>{t.purseLeftCr.toFixed(2)}</td>
                        <td className="mono" style={{ color: 'var(--text-secondary)' }}>{t.spentCr.toFixed(2)}</td>
                        <td className="mono">{t.squadCount}/25</td>
                        <td className="mono">{t.overseasCount}/8</td>
                        <td className="mono" style={{ fontSize: 11 }}>{t.roles.WK}/{t.roles.BAT}/{t.roles.AR}/{t.roles.BOWL}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Auction Pool Queue</h3>
                <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="PENDING">Pending ({session.lotsSummary.pending})</option>
                  <option value="SOLD">Sold ({session.lotsSummary.sold})</option>
                  <option value="UNSOLD">Unsold ({session.lotsSummary.unsold})</option>
                  <option value="ALL">All ({session.lotsSummary.total})</option>
                </select>
              </div>
              <div style={{ position: 'relative', marginBottom: 10 }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-muted)' }} />
                <input className="input" style={{ width: '100%', paddingLeft: 30 }} placeholder="Search lot…" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <div className="table-wrap" style={{ maxHeight: 380, overflowY: 'auto' }}>
                <table className="data-table">
                  <thead><tr><th>Player</th><th>Role</th><th>Base</th><th>Status</th>{isAdmin && <th></th>}</tr></thead>
                  <tbody>
                    {filteredLots.slice(0, 100).map((l) => (
                      <tr key={l.id}>
                        <td><span style={{ fontWeight: 600 }}>{l.name}</span> {l.overseas && <span className="badge badge-indigo" style={{ fontSize: 9 }}>OS</span>}</td>
                        <td><RoleBadge role={l.role} /></td>
                        <td className="mono">{l.basePriceCr.toFixed(2)}</td>
                        <td>
                          {l.status === 'SOLD' ? <span className="badge badge-emerald">{l.soldTeam} {l.soldPriceCr} Cr</span>
                            : l.status === 'UNSOLD' ? <span className="badge badge-rose">UNSOLD</span>
                            : <span className="badge badge-slate">{l.status}</span>}
                        </td>
                        {isAdmin && (
                          <td>
                            <button className="btn btn-xs btn-primary" onClick={() => startLot(l.playerId)}>
                              {l.status === 'SOLD' ? 'Re-bid' : 'Load'}
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
