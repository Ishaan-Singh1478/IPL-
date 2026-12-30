import React, { useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { api } from '../lib/api';
import { TeamBadge } from '../components/TeamBadge';

export function Statistics() {
  const [tab, setTab] = useState('batting'); // batting | bowling | mvp | teams
  const [players, setPlayers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    Promise.all([api('/api/stats/players'), api('/api/stats/teams')])
      .then(([p, t]) => { setPlayers(p); setTeams(t); })
      .catch(console.error);
  }, []);

  const filtered = players.filter((p) => !search || p.name.toLowerCase().includes(search.toLowerCase()));
  const batters = filtered.slice().sort((a, b) => b.runs - a.runs || b.strikeRate - a.strikeRate);
  const bowlers = filtered.slice().filter((p) => p.legalBallsBowled > 0).sort((a, b) => b.wickets - a.wickets || a.economy - b.economy);
  const mvps = filtered.slice().sort((a, b) => b.mvpPoints - a.mvpPoints);

  return (
    <div className="card">
      <div className="card-header">
        <h2 className="card-title" style={{ fontSize: 20 }}><BarChart3 size={20} color="#22d3ee" /> Statistics &amp; Analytics</h2>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <input className="input" placeholder="Search player…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="tabs">
            <button className={`tab-btn ${tab === 'batting' ? 'active' : ''}`} onClick={() => setTab('batting')}>Batting</button>
            <button className={`tab-btn ${tab === 'bowling' ? 'active' : ''}`} onClick={() => setTab('bowling')}>Bowling</button>
            <button className={`tab-btn ${tab === 'mvp' ? 'active' : ''}`} onClick={() => setTab('mvp')}>MVP / All-Round</button>
            <button className={`tab-btn ${tab === 'teams' ? 'active' : ''}`} onClick={() => setTab('teams')}>Teams</button>
          </div>
        </div>
      </div>

      {players.length === 0 && (
        <div style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
          Simulate matches in the Match Centre or Tournament Manager to populate career leaderboards!
        </div>
      )}

      {tab === 'batting' && batters.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>#</th><th>Player</th><th>Team</th><th>M</th><th>Runs</th><th>HS</th><th>Avg</th><th>SR</th><th>100s</th><th>50s</th><th>4s</th><th>6s</th></tr></thead>
            <tbody>
              {batters.slice(0, 60).map((p, i) => (
                <tr key={p.playerId}>
                  <td className="mono">{i + 1}</td>
                  <td style={{ fontWeight: 700 }}>{p.name}</td>
                  <td>{p.teamCode && <span className="badge badge-slate">{p.teamCode}</span>}</td>
                  <td className="mono">{p.matches}</td>
                  <td className="mono" style={{ color: 'var(--gold)', fontWeight: 800 }}>{p.runs}</td>
                  <td className="mono">{p.highestStr}</td>
                  <td className="mono">{p.batAvg}</td>
                  <td className="mono">{p.strikeRate}</td>
                  <td className="mono">{p.hundreds}</td>
                  <td className="mono">{p.fifties}</td>
                  <td className="mono">{p.fours}</td>
                  <td className="mono">{p.sixes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'bowling' && bowlers.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>#</th><th>Bowler</th><th>Team</th><th>O</th><th>Runs</th><th>Wkts</th><th>Best</th><th>Avg</th><th>Econ</th><th>SR</th></tr></thead>
            <tbody>
              {bowlers.slice(0, 60).map((p, i) => (
                <tr key={p.playerId}>
                  <td className="mono">{i + 1}</td>
                  <td style={{ fontWeight: 700 }}>{p.name}</td>
                  <td>{p.teamCode && <span className="badge badge-slate">{p.teamCode}</span>}</td>
                  <td className="mono">{p.oversBowled}</td>
                  <td className="mono">{p.runsConceded}</td>
                  <td className="mono" style={{ color: 'var(--emerald)', fontWeight: 800 }}>{p.wickets}</td>
                  <td className="mono">{p.bestBowling}</td>
                  <td className="mono">{p.bowlAvg}</td>
                  <td className="mono">{p.economy}</td>
                  <td className="mono">{p.bowlSr}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'mvp' && mvps.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>#</th><th>Player</th><th>Team</th><th>MVP Pts</th><th>Runs</th><th>Wkts</th><th>Catches</th><th>PoTM</th></tr></thead>
            <tbody>
              {mvps.slice(0, 60).map((p, i) => (
                <tr key={p.playerId}>
                  <td className="mono">{i + 1}</td>
                  <td style={{ fontWeight: 700 }}>{p.name}</td>
                  <td>{p.teamCode && <span className="badge badge-slate">{p.teamCode}</span>}</td>
                  <td className="mono" style={{ color: 'var(--cyan)', fontWeight: 800 }}>{p.mvpPoints}</td>
                  <td className="mono">{p.runs}</td>
                  <td className="mono">{p.wickets}</td>
                  <td className="mono">{p.catches}</td>
                  <td className="mono">{p.potm}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'teams' && (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Team</th><th>Played</th><th>Won</th><th>Lost</th><th>Tied</th><th>Runs For</th><th>Runs Against</th><th>NRR</th></tr></thead>
            <tbody>
              {teams.map((t) => (
                <tr key={t.code}>
                  <td><div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><TeamBadge code={t.code} size={24} /><span className="display" style={{ fontWeight: 700 }}>{t.name}</span></div></td>
                  <td className="mono">{t.played}</td>
                  <td className="mono" style={{ color: 'var(--emerald)' }}>{t.won}</td>
                  <td className="mono" style={{ color: 'var(--rose)' }}>{t.lost}</td>
                  <td className="mono">{t.tied}</td>
                  <td className="mono">{t.runsFor}</td>
                  <td className="mono">{t.runsAgainst}</td>
                  <td className="mono">{t.nrr >= 0 ? `+${t.nrr.toFixed(3)}` : t.nrr.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
