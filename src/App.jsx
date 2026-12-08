import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { watchAuth, signOut } from './lib/auth.js';
import { setToken, clearToken, takeLegacyToken, verifyToken, setDataKey } from './lib/github.js';
import { loadVault, saveVaultToken } from './lib/vault.js';
import { DEV_BYPASS } from './config.js';
import * as store from './lib/store.js';
import Login from './components/Login.jsx';
import TokenSetup from './components/TokenSetup.jsx';
import Sidebar from './components/Sidebar.jsx';
import Connectors from './components/Connectors.jsx';
import ProjectModal from './components/ProjectModal.jsx';
import { Logo } from './components/ui.jsx';
import Overview from './components/Overview.jsx';
import ProjectDetail from './components/ProjectDetail.jsx';
import { Toasts, useToasts } from './components/ui.jsx';

const parseRoute = () => {
  const m = location.hash.match(/^#\/p\/([a-z0-9-]+)/);
  if (m) return { view: 'project', id: m[1] };
  if (location.hash.startsWith('#/connectors')) return { view: 'connectors' };
  return { view: 'overview' };
};

export default function App() {
  const [auth, setAuth] = useState({ loading: true });
  // token: 'loading' | 'missing' | 'ok' | 'replace'
  const [token, setTokenState] = useState({ state: DEV_BYPASS ? 'ok' : 'loading' });

  useEffect(() => watchAuth(({ user, error }) => setAuth({ user, error, loading: false })), []);

  // After login, fetch the GitHub token from the Firestore vault (works on every device).
  useEffect(() => {
    if (!auth.user || DEV_BYPASS) return;
    let cancelled = false;
    (async () => {
      setTokenState({ state: 'loading' });
      try {
        const vault = await loadVault();
        await setDataKey(vault.dataKey);
        let t = vault.token;
        const legacy = takeLegacyToken();
        if (!t && legacy) {
          await verifyToken(legacy);
          await saveVaultToken(legacy, auth.user.email);
          t = legacy;
        }
        if (cancelled) return;
        if (t) { setToken(t); setTokenState({ state: 'ok' }); }
        else setTokenState({ state: 'missing' });
      } catch (e) {
        if (!cancelled) setTokenState({ state: 'missing', error: e.message });
      }
    })();
    return () => { cancelled = true; };
  }, [auth.user]);

  if (!auth.user) {
    if (auth.loading) return <div className="splash"><span className="spinner" /></div>;
    clearToken();
    return <Login error={auth.error} />;
  }
  if (token.state === 'loading') return <div className="splash"><span className="spinner" /></div>;
  if (token.state !== 'ok') {
    return (
      <TokenSetup
        user={auth.user}
        replacing={token.state === 'replace'}
        vaultError={token.error}
        onCancel={token.state === 'replace' ? () => setTokenState({ state: 'ok' }) : null}
        onDone={() => setTokenState({ state: 'ok' })}
      />
    );
  }
  return <Workspace user={auth.user} onResetToken={() => setTokenState({ state: 'replace' })} />;
}

function Workspace({ user, onResetToken }) {
  const [route, setRoute] = useState(parseRoute);
  const [projects, setProjects] = useState([]); // [{data, sha}]
  const projectsRef = useRef(projects);
  projectsRef.current = projects;
  const [secrets, setSecrets] = useState(null);
  const [sync, setSync] = useState({ state: 'loading', at: null });
  const [creating, setCreating] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const { toasts, toast } = useToasts();

  useEffect(() => {
    const onHash = () => setRoute(parseRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const refresh = useCallback(async () => {
    setSync((s) => ({ ...s, state: 'loading' }));
    try {
      const [list, names] = await Promise.all([store.loadProjects(), store.secretNames()]);
      list.sort((a, b) => (b.data.updatedAt || '').localeCompare(a.data.updatedAt || ''));
      setProjects(list);
      setSecrets(names);
      setSync({ state: 'ok', at: new Date() });
    } catch (e) {
      setSync({ state: 'error', at: new Date(), error: e.message });
      if (e.status === 401 || e.status === 403) toast('GitHub token rejected — set it up again.', 'error');
      else toast(`Sync failed: ${e.message}`, 'error');
    }
  }, [toast]);

  useEffect(() => { refresh(); }, [refresh]);

  // Re-sync when the tab regains focus (picks up changes made on another device).
  useEffect(() => {
    const onFocus = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onFocus);
    return () => document.removeEventListener('visibilitychange', onFocus);
  }, [refresh]);

  const run = useCallback(async (label, fn) => {
    setSync((s) => ({ ...s, state: 'saving' }));
    try {
      const out = await fn();
      setSync({ state: 'ok', at: new Date() });
      if (label) toast(label);
      return out;
    } catch (e) {
      setSync({ state: 'error', at: new Date(), error: e.message });
      toast(
        e.status === 409 || e.status === 422
          ? 'This project changed elsewhere — refreshed, please retry.'
          : `Save failed: ${e.message}`,
        'error',
      );
      if (e.status === 409 || e.status === 422) refresh();
      throw e;
    }
  }, [toast, refresh]);

  const api = useMemo(() => ({
    async save(project, msg) {
      const current = projectsRef.current.find((p) => p.data.id === project.id);
      const saved = await run(msg, () => store.saveProject(project, current?.sha));
      setProjects((list) => [saved, ...list.filter((p) => p.data.id !== project.id)]);
      // a changed report time / schedule goes into the GitHub schedule (collect.yml)
      const prev = current?.data;
      if (!prev || prev.schedule !== project.schedule || (prev.reportTime || '') !== (project.reportTime || '')) {
        const all = [saved.data, ...projectsRef.current.filter((p) => p.data.id !== project.id).map((p) => p.data)];
        store.syncReportTimes(all).catch((e) => toast(
          e.code === 'workflows-permission'
            ? 'Saved — but the GitHub schedule couldn’t take the new report time yet: see “Schedule” in the Email report block.'
            : `Saved — but the GitHub schedule couldn’t be updated: ${e.message}`,
          'error',
        ));
      }
      return saved.data;
    },
    /** Writes the report times of all projects into the GitHub schedule; resolves with the scheduled times. */
    syncReportTimes() {
      return store.syncReportTimes(projectsRef.current.map((p) => p.data));
    },
    async remove(project) {
      const current = projectsRef.current.find((p) => p.data.id === project.id);
      await run(`Deleted “${project.name}”`, () => store.deleteProject(project, current.sha));
      setProjects((list) => list.filter((p) => p.data.id !== project.id));
      setSecrets((s) => s && s.filter((n) => !(project.apis || []).some((a) => a.secretName === n || a.secretName2 === n)));
      location.hash = '#/';
    },
    async setSecret(name, value) {
      await run(null, () => store.storeSecret(name, value));
      setSecrets((s) => (s ? [...new Set([...s, name])] : s));
    },
    async removeSecret(name) {
      await run(null, () => store.removeSecret(name));
      setSecrets((s) => s && s.filter((n) => n !== name));
    },
    toast,
  }), [run, toast]);

  const current = route.view === 'project'
    ? projects.find((p) => p.data.id === route.id)?.data
    : null;

  const list = projects.map((p) => p.data);

  return (
    <div className="shell">
      <Sidebar
        user={user}
        projects={list}
        route={route}
        sync={sync}
        onNew={() => setCreating(true)}
        onRefresh={refresh}
        onSignOut={signOut}
        onResetToken={onResetToken}
        open={navOpen}
        onClose={() => setNavOpen(false)}
      />
      <div className="content">
        <div className="mobile-bar">
          <button className="icon-btn" onClick={() => setNavOpen(true)} aria-label="Open navigation">☰</button>
          <a href="#/" className="brand"><Logo size={24} /> <span>report-os</span></a>
        </div>
        <main className="main">
          {route.view === 'project' && current ? (
            <ProjectDetail project={current} secrets={secrets} api={api} user={user} />
          ) : route.view === 'project' && sync.state === 'loading' ? (
            <div className="splash inline"><span className="spinner" /></div>
          ) : route.view === 'connectors' ? (
            <Connectors projects={list} />
          ) : (
            <Overview projects={list} user={user} onNew={() => setCreating(true)} loading={sync.state === 'loading' && !projects.length} notFound={route.view === 'project'} />
          )}
        </main>
      </div>
      {creating && (
        <ProjectModal
          user={user}
          existingIds={list.map((p) => p.id)}
          onClose={() => setCreating(false)}
          onSave={async (proj) => {
            const saved = await api.save(proj, `Created “${proj.name}”`);
            setCreating(false);
            location.hash = `#/p/${saved.id}`;
          }}
        />
      )}
      <Toasts toasts={toasts} />
    </div>
  );
}
