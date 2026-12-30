import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard, Database, Gavel, Users, Flame,
  Trophy, BarChart3, Shield, LogIn, LogOut, Menu, X, Wifi, WifiOff,
} from 'lucide-react';
import { api, createLiveSocket } from './lib/api';
import { TeamBadge } from './components/TeamBadge';
import { LoginModal } from './components/LoginModal';
import { Dashboard } from './pages/Dashboard';
import { PlayerDatabase } from './pages/PlayerDatabase';
import { AuctionRoom } from './pages/AuctionRoom';
import { TeamManagement } from './pages/TeamManagement';
import { MatchCentre } from './pages/MatchCentre';
import { Tournament } from './pages/Tournament';
import { Statistics } from './pages/Statistics';
import { AdminPanel } from './pages/AdminPanel';

const NAV = [
  { id: 'dashboard', label: 'Command Centre', icon: LayoutDashboard },
  { id: 'auction', label: 'Mega Auction', icon: Gavel },
  { id: 'teams', label: 'Franchises & XI', icon: Users },
  { id: 'match', label: 'Live Match Centre', icon: Flame },
  { id: 'tournament', label: 'Tournament Manager', icon: Trophy },
  { id: 'players', label: 'Player Database', icon: Database },
  { id: 'stats', label: 'Stats & Records', icon: BarChart3 },
  { id: 'admin', label: 'Admin & Security', icon: Shield },
];

export default function App() {
  const [page, setPage] = useState('dashboard');
  const [selectedTeam, setSelectedTeam] = useState('CSK');
  const [selectedMatchId, setSelectedMatchId] = useState(null);
  const [user, setUser] = useState(null);
  const [showLogin, setShowLogin] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [liveAuction, setLiveAuction] = useState(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState(null);
  const [liveMatch, setLiveMatch] = useState(null);

  useEffect(() => {
    api('/api/auth/me')
      .then((res) => {
        if (res.authenticated) {
          setUser(res.user);
          if (res.user.franchiseCode) setSelectedTeam(res.user.franchiseCode);
        }
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    return createLiveSocket((msg) => {
      if (msg.type === 'AUCTION_UPDATE') setLiveAuction(msg.payload);
      if (msg.type === 'AUCTION_EVENT') setLiveAnnouncement(msg.payload);
      if (msg.type === 'MATCH_UPDATE') setLiveMatch(msg.payload);
    }, setWsConnected);
  }, []);

  const navigate = (target, opts = {}) => {
    setPage(target);
    setMenuOpen(false);
    if (opts.matchId) setSelectedMatchId(opts.matchId);
    if (opts.teamCode) setSelectedTeam(opts.teamCode);
  };

  const openTeam = (code) => {
    setSelectedTeam(code);
    setPage('teams');
    setMenuOpen(false);
  };

  const logout = async () => {
    await api('/api/auth/logout', { method: 'POST' });
    setUser(null);
  };

  const activeNav = NAV.find((n) => n.id === page) || NAV[0];

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">IPL</div>
          <div style={{ flex: 1 }}>
            <div className="brand-title">IPL UNIVERSE</div>
            <div className="brand-sub">SIM 2027 Platform</div>
          </div>
          <button className="btn btn-xs mobile-menu-btn" onClick={() => setMenuOpen(false)}><X size={14} /></button>
        </div>

        <div className="nav-group">
          <div className="nav-label">Modules</div>
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`nav-btn ${page === item.id ? 'active' : ''}`}
                onClick={() => navigate(item.id)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div style={{ marginTop: 'auto', paddingTop: 14, borderTop: '1px solid var(--border)' }}>
          {user ? (
            <div className="card-subtle" style={{ padding: '10px 12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 8 }}>
                {user.isAdmin ? (
                  <Shield size={22} color="#f5b942" />
                ) : (
                  <TeamBadge code={user.franchiseCode} size={26} />
                )}
                <div style={{ minWidth: 0 }}>
                  <div className="display" style={{ fontWeight: 800, fontSize: 13 }}>{user.isAdmin ? 'SUPER ADMIN' : user.franchiseCode}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    PIN Authenticated
                  </div>
                </div>
              </div>
              <button className="btn btn-xs btn-danger" style={{ width: '100%' }} onClick={logout}>
                <LogOut size={12} /> Sign Out
              </button>
            </div>
          ) : (
            <button className="btn btn-primary" style={{ width: '100%' }} onClick={() => setShowLogin(true)}>
              <LogIn size={15} /> PIN Sign In
            </button>
          )}
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-title">
            <button className="btn btn-sm mobile-menu-btn" onClick={() => setMenuOpen(true)}><Menu size={16} /></button>
            <span>{activeNav.label}</span>
          </div>
          <div className="topbar-right">
            <span className={`badge ${wsConnected ? 'badge-emerald' : 'badge-slate'}`} title="WebSocket live feed">
              {wsConnected ? <Wifi size={12} /> : <WifiOff size={12} />}
              {wsConnected ? 'LIVE' : 'SYNCING'}
            </span>
            {user ? (
              <span className={`badge ${user.isAdmin ? 'badge-gold' : 'badge-cyan'}`}>
                {user.isAdmin ? 'ADMIN' : user.franchiseCode}
              </span>
            ) : (
              <button className="btn btn-sm btn-primary" onClick={() => setShowLogin(true)}>
                <LogIn size={13} /> Sign In
              </button>
            )}
          </div>
        </header>

        <main className="page-content">
          {page === 'dashboard' && <Dashboard navigate={navigate} user={user} openTeam={openTeam} />}
          {page === 'players' && <PlayerDatabase user={user} />}
          {page === 'auction' && <AuctionRoom user={user} liveAuction={liveAuction} liveAnnouncement={liveAnnouncement} />}
          {page === 'teams' && <TeamManagement user={user} teamCode={selectedTeam} onChangeTeam={setSelectedTeam} />}
          {page === 'match' && <MatchCentre user={user} initialMatchId={selectedMatchId} liveMatch={liveMatch} />}
          {page === 'tournament' && <Tournament user={user} navigate={navigate} />}
          {page === 'stats' && <Statistics />}
          {page === 'admin' && <AdminPanel user={user} />}
        </main>
      </div>

      {showLogin && (
        <LoginModal
          onClose={() => setShowLogin(false)}
          onLoggedIn={(u) => {
            setUser(u);
            if (u.franchiseCode) setSelectedTeam(u.franchiseCode);
          }}
        />
      )}
    </div>
  );
}
