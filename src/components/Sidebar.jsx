import React, { useEffect, useRef, useState } from 'react';
import { Logo, STATUS, fmtTime } from './ui.jsx';
import { backendLabel } from '../lib/store.js';

const Icon = ({ d }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d.map((p, i) => <path key={i} d={p} />)}
  </svg>
);
const ICONS = {
  overview: ['M3 13h8V3H3z', 'M13 21h8V11h-8z', 'M13 3v6h8V3z', 'M3 21h8v-6H3z'],
  connectors: ['M9 7V3', 'M15 7V3', 'M6 7h12v4a6 6 0 0 1-12 0z', 'M12 17v4'],
  plus: ['M12 5v14', 'M5 12h14'],
  sun: ['M12 3v2', 'M12 19v2', 'M5 5l1.5 1.5', 'M17.5 17.5 19 19', 'M3 12h2', 'M19 12h2', 'M5 19l1.5-1.5', 'M17.5 6.5 19 5', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'],
  moon: ['M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z'],
  refresh: ['M21 12a9 9 0 1 1-2.6-6.4', 'M21 3v6h-6'],
};

export default function Sidebar({ user, projects, route, sync, onNew, onRefresh, onSignOut, onResetToken, open, onClose }) {
  const [menu, setMenu] = useState(false);
  const [theme, setTheme] = useState(document.documentElement.dataset.theme || 'dark');
  const menuRef = useRef(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('report-os:theme', theme);
  }, [theme]);

  useEffect(() => {
    const close = (e) => menuRef.current && !menuRef.current.contains(e.target) && setMenu(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const syncText = { loading: 'Syncing…', saving: 'Saving…', ok: `Synced ${fmtTime(sync.at)}`, error: 'Sync error' }[sync.state];
  const nav = (active) => `nav-item ${active ? 'active' : ''}`;

  return (
    <>
      <div className={`scrim ${open ? 'show' : ''}`} onClick={onClose} />
      <aside className={`sidebar ${open ? 'open' : ''}`} onClick={(e) => e.target.closest('a') && onClose()}>
        <a href="#/" className="brand"><Logo /> <span>report-os</span></a>

        <button className="btn primary block" onClick={() => { onClose(); onNew(); }}>
          <Icon d={ICONS.plus} /> New project
        </button>

        <nav className="nav">
          <a href="#/" className={nav(route.view === 'overview')}><Icon d={ICONS.overview} /> Overview</a>
          <a href="#/connectors" className={nav(route.view === 'connectors')}><Icon d={ICONS.connectors} /> Connectors</a>
        </nav>

        <div className="nav-section">
          <span className="nav-label">Projects <span className="nav-count">{projects.length}</span></span>
          <div className="nav-projects">
            {projects.map((p) => (
              <a key={p.id} href={`#/p/${p.id}`} className={nav(route.view === 'project' && route.id === p.id)} title={p.name}>
                <span className={`status-dot ${STATUS[p.status]?.cls || 'neutral'}`} />
                <span className="nav-text">{p.name}</span>
                {!!p.apis?.length && <span className="nav-badge">{p.apis.length}</span>}
              </a>
            ))}
            {!projects.length && sync.state !== 'loading' && <span className="nav-empty">No projects yet</span>}
          </div>
        </div>

        <div className="sidebar-foot">
          <div className="foot-row">
            <button className={`sync-chip ${sync.state}`} onClick={onRefresh} title={sync.error || `Data source: ${backendLabel()} — click to refresh`}>
              <span className="dot" /> {syncText}
            </button>
            <button className="icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle colour theme" title="Toggle light / dark">
              <Icon d={theme === 'dark' ? ICONS.sun : ICONS.moon} />
            </button>
          </div>
          <div className="menu" ref={menuRef}>
            <button className="user-btn" onClick={() => setMenu(!menu)} aria-haspopup="menu" aria-expanded={menu}>
              <span className="avatar">
                {user.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" /> : (user.displayName || user.email)[0].toUpperCase()}
              </span>
              <span className="user-id">
                <strong>{user.displayName || 'Signed in'}</strong>
                <span>{user.email}</span>
              </span>
              <span className="chev">⋯</span>
            </button>
            {menu && (
              <div className="menu-pop up" role="menu">
                <button role="menuitem" onClick={() => { setMenu(false); onResetToken(); }}>Replace GitHub token</button>
                <button role="menuitem" onClick={onSignOut}>Sign out</button>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
