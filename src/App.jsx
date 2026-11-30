import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { watchAuth, signOut } from './lib/auth.js';
import { getToken, clearToken } from './lib/github.js';
import { DEV_BYPASS } from './config.js';
import * as store from './lib/store.js';
import Login from './components/Login.jsx';
import TokenSetup from './components/TokenSetup.jsx';
import Header from './components/Header.jsx';
import Overview from './components/Overview.jsx';
import ProjectDetail from './components/ProjectDetail.jsx';
import { Toasts, useToasts } from './components/ui.jsx';

const parseRoute = () => {
  const m = location.hash.match(/^#\/p\/([a-z0-9-]+)/);
  return m ? { view: 'project', id: m[1] } : { view: 'overview' };
};

export default function App() {
  const [auth, setAuth] = useState({ loading: true });
  const [hasToken, setHasToken] = useState(!!getToken() || DEV_BYPASS);

  useEffect(() => watchAuth(({ user, error }) => setAuth({ user, error, loading: false })), []);

  if (auth.loading) return <div className="splash"><span className="spinner" /></div>;
  if (!auth.user) return <Login error={auth.error} />;
  if (!hasToken) return <TokenSetup user={auth.user} onDone={() => setHasToken(true)} />;
  return (
    <Workspace
      user={auth.user}
      onResetToken={() => { clearToken(); setHasToken(false); }}
    />
  );
}

function Workspace({ user, onResetToken }) {
  const [route, setRoute] = useState(parseRoute);
  const [projects, setProjects] = useState([]); // [{data, sha}]
  const [secrets, setSecrets] = useState(null);
  const [sync, setSync] = useState({ state: 'loading', at: null });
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
      const current = projects.find((p) => p.data.id === project.id);
      const saved = await run(msg, () => store.saveProject(project, current?.sha));
      setProjects((list) => [saved, ...list.filter((p) => p.data.id !== project.id)]);
      return saved.data;
    },
    async remove(project) {
      const current = projects.find((p) => p.data.id === project.id);
      await run(`Deleted “${project.name}”`, () => store.deleteProject(project, current.sha));
      setProjects((list) => list.filter((p) => p.data.id !== project.id));
      setSecrets((s) => s && s.filter((n) => !(project.apis || []).some((a) => a.secretName === n)));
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
  }), [projects, run, toast]);

  const current = route.view === 'project'
    ? projects.find((p) => p.data.id === route.id)?.data
    : null;

  return (
    <div className="app">
      <Header user={user} sync={sync} onRefresh={refresh} onSignOut={signOut} onResetToken={onResetToken} />
      <main className="main">
        {route.view === 'project' && current ? (
          <ProjectDetail project={current} secrets={secrets} api={api} />
        ) : route.view === 'project' && sync.state === 'loading' ? (
          <div className="splash inline"><span className="spinner" /></div>
        ) : (
          <Overview projects={projects.map((p) => p.data)} user={user} api={api} loading={sync.state === 'loading' && !projects.length} notFound={route.view === 'project'} />
        )}
      </main>
      <Toasts toasts={toasts} />
    </div>
  );
}
