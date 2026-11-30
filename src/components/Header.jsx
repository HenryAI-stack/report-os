import React, { useEffect, useRef, useState } from 'react';
import { fmtTime } from './ui.jsx';
import { backendLabel } from '../lib/store.js';

export const Logo = ({ size = 28 }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="logo">
    <rect width="32" height="32" rx="7" fill="var(--accent)" />
    <path d="M8 22V14M14 22V9M20 22v-6M26 22V12" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

export default function Header({ user, sync, onRefresh, onSignOut, onResetToken }) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState(document.documentElement.dataset.theme || 'dark');
  const menuRef = useRef(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('report-os:theme', theme);
  }, [theme]);

  useEffect(() => {
    const close = (e) => menuRef.current && !menuRef.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const syncText = {
    loading: 'Syncing…',
    saving: 'Saving…',
    ok: `Synced ${fmtTime(sync.at)}`,
    error: 'Sync error',
  }[sync.state];

  return (
    <header className="topbar">
      <a href="#/" className="brand"><Logo /> <span>report-os</span></a>
      <div className="topbar-right">
        <button
          className={`sync-chip ${sync.state}`}
          onClick={onRefresh}
          title={sync.error || `Data source: ${backendLabel()} — click to refresh`}
        >
          <span className="dot" /> {syncText}
        </button>
        <button
          className="icon-btn"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          aria-label="Toggle colour theme"
          title="Toggle light / dark"
        >
          {theme === 'dark' ? '☀' : '☾'}
        </button>
        <div className="menu" ref={menuRef}>
          <button className="avatar-btn" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open}>
            {user.photoURL
              ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" />
              : <span>{(user.displayName || user.email)[0].toUpperCase()}</span>}
          </button>
          {open && (
            <div className="menu-pop" role="menu">
              <div className="menu-id">
                <strong>{user.displayName}</strong>
                <span className="muted">{user.email}</span>
              </div>
              <button role="menuitem" onClick={() => { setOpen(false); onResetToken(); }}>Replace GitHub token</button>
              <button role="menuitem" onClick={onSignOut}>Sign out</button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
