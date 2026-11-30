import React, { useMemo, useState } from 'react';
import { AUTH_TYPES, CATEGORIES, CONNECTORS, connectorById, secretNameFor, slug } from '../lib/catalog.js';
import { Field, Modal, Monogram } from './ui.jsx';

export default function ApiModal({ project, existing, secrets, api, onClose }) {
  const [connector, setConnector] = useState(existing ? connectorById(existing.type) || CONNECTORS.find((c) => c.id === 'rest') : null);
  const [q, setQ] = useState('');

  if (!connector) {
    const matches = CONNECTORS.filter((c) => `${c.name} ${c.blurb}`.toLowerCase().includes(q.toLowerCase()));
    return (
      <Modal title="Add API connection" subtitle={`Choose the environment “${project.name}” should read from.`} onClose={onClose} wide>
        <input className="input search block" placeholder="Search connectors…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        {CATEGORIES.map((cat) => {
          const list = matches.filter((c) => c.category === cat.id);
          if (!list.length) return null;
          return (
            <div key={cat.id} className="picker-group">
              <h4>{cat.label}</h4>
              <div className="picker">
                {list.map((c) => (
                  <button key={c.id} className="picker-item" onClick={() => setConnector(c)}>
                    <Monogram text={c.name} category={c.category} />
                    <span><strong>{c.name}</strong><span className="muted small">{c.blurb}</span></span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        {!matches.length && <p className="muted">No connector matches — use “Generic REST / JSON”.</p>}
      </Modal>
    );
  }

  return (
    <ApiForm
      project={project}
      existing={existing}
      connector={connector}
      secrets={secrets}
      api={api}
      onBack={existing ? null : () => setConnector(null)}
      onClose={onClose}
    />
  );
}

function ApiForm({ project, existing, connector, secrets, api, onBack, onClose }) {
  const [f, setF] = useState(() => ({
    name: existing?.name || connector.name,
    baseUrl: existing?.baseUrl ?? connector.baseUrl,
    authType: existing?.authType || connector.auth[0],
    username: existing?.username || '',
    headerName: existing?.headerName || connector.defaultHeader || 'X-API-Key',
    paramName: existing?.settings?.paramName || 'key',
    secret: '',
    settings: { ...(existing?.settings || {}) },
    notes: existing?.notes || '',
  }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setSetting = (k) => (e) => setF({ ...f, settings: { ...f.settings, [k]: e.target.value } });

  const auth = AUTH_TYPES[f.authType];
  const apiId = useMemo(() => {
    if (existing) return existing.id;
    const base = slug(f.name);
    let id = base;
    for (let n = 2; project.apis.some((a) => a.id === id); n++) id = `${base}-${n}`;
    return id;
  }, [existing, f.name, project.apis]);
  const secretName = auth.secret ? (existing?.secretName || secretNameFor(project.id, apiId)) : '';
  const secretStored = !!secretName && (secrets ? secrets.includes(secretName) : !!existing?.secretSetAt);

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (f.baseUrl && !/^https?:\/\//.test(f.baseUrl)) return setErr('Base URL must start with http:// or https://');
    if (auth.multiline && f.secret.trim()) {
      try { JSON.parse(f.secret); } catch { return setErr('The service-account key must be the full JSON file content.'); }
    }
    setBusy(true);
    try {
      let secretSetAt = existing?.secretSetAt;
      if (auth.secret && f.secret.trim()) {
        await api.setSecret(secretName, f.secret.trim());
        secretSetAt = new Date().toISOString();
      }
      if (!auth.secret && existing?.secretName) {
        await api.removeSecret(existing.secretName);
        secretSetAt = undefined;
      }
      const settings = Object.fromEntries(
        Object.entries({ ...f.settings, ...(f.authType === 'apikey-query' ? { paramName: f.paramName } : {}) })
          .filter(([, v]) => String(v ?? '').trim() !== ''),
      );
      const entry = {
        id: apiId,
        type: connector.id,
        name: f.name.trim(),
        baseUrl: f.baseUrl.trim(),
        authType: f.authType,
        ...(auth.username ? { username: f.username.trim() } : {}),
        ...(auth.headerName ? { headerName: f.headerName.trim() } : {}),
        ...(auth.secret ? { secretName } : {}),
        ...(auth.secret && secretSetAt ? { secretSetAt } : {}),
        settings,
        notes: f.notes.trim(),
        addedAt: existing?.addedAt || new Date().toISOString(),
      };
      const apis = existing
        ? project.apis.map((a) => (a.id === existing.id ? entry : a))
        : [...project.apis, entry];
      await api.save({ ...project, apis }, existing ? `Updated ${entry.name}` : `Connected ${entry.name}`);
      onClose();
    } catch (ex) {
      setErr(ex.message);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={existing ? `Edit ${existing.name}` : `Connect ${connector.name}`}
      subtitle={connector.blurb}
      onClose={onClose}
      wide
      footer={
        <>
          {onBack && <button type="button" className="btn ghost left" onClick={onBack}>← Other connector</button>}
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" form="api-form" disabled={busy || !f.name.trim()}>
            {busy ? 'Saving…' : existing ? 'Save changes' : 'Add connection'}
          </button>
        </>
      }
    >
      <form id="api-form" className="form-grid" onSubmit={submit}>
        <Field label="Display name">
          <input className="input" value={f.name} onChange={set('name')} required maxLength={60} />
        </Field>
        <Field label="Authentication">
          <select className="input" value={f.authType} onChange={set('authType')} disabled={connector.auth.length < 2}>
            {connector.auth.map((a) => <option key={a} value={a}>{AUTH_TYPES[a].label}</option>)}
          </select>
        </Field>
        {connector.id !== 'manual' && (
          <Field label="Base URL" full hint="Collection runs on GitHub-hosted runners, so this must be reachable from the internet. Internal-only systems need a self-hosted runner.">
            <input className="input mono" value={f.baseUrl} onChange={set('baseUrl')} placeholder={connector.baseUrl} />
          </Field>
        )}
        {auth.username && (
          <Field label={connector.usernameLabel || 'Username'}>
            <input className="input" value={f.username} onChange={set('username')} autoComplete="off" />
          </Field>
        )}
        {auth.headerName && (
          <Field label="Header name">
            <input className="input mono" value={f.headerName} onChange={set('headerName')} />
          </Field>
        )}
        {f.authType === 'apikey-query' && (
          <Field label="Query parameter">
            <input className="input mono" value={f.paramName} onChange={set('paramName')} />
          </Field>
        )}
        {auth.secret && (
          <Field
            label={auth.secret}
            full
            hint={<>Encrypted in your browser and stored as GitHub Actions secret <code>{secretName}</code> in report-os-data — never in a file.</>}
          >
            <div className="secret-row">
              {auth.multiline ? (
                <textarea className="input mono" rows={4} value={f.secret} onChange={set('secret')} placeholder={secretStored ? '•••••• stored — paste a new key to replace' : '{ "type": "service_account", … }'} />
              ) : (
                <input className="input mono" type="password" autoComplete="new-password" value={f.secret} onChange={set('secret')} placeholder={secretStored ? '•••••• stored — leave empty to keep' : 'Paste credential'} />
              )}
              <span className={`pill ${secretStored ? 'good' : 'warn'}`}>{secretStored ? 'Stored' : 'Not set'}</span>
            </div>
          </Field>
        )}
        {connector.settings.map((s) => (
          <Field key={s.key} label={s.label} full={s.multiline}>
            {s.multiline ? (
              <textarea className="input mono" rows={3} value={f.settings[s.key] || ''} onChange={setSetting(s.key)} placeholder={s.placeholder} />
            ) : (
              <input className="input" value={f.settings[s.key] || ''} onChange={setSetting(s.key)} placeholder={s.placeholder} />
            )}
          </Field>
        ))}
        <Field label="Notes" full>
          <textarea className="input" rows={2} value={f.notes} onChange={set('notes')} placeholder="What should be pulled from here? Owner, rate limits, …" />
        </Field>
        {connector.docs && (
          <p className="small muted full">API reference: <a href={connector.docs} target="_blank" rel="noreferrer">{new URL(connector.docs).hostname}</a></p>
        )}
        {err && <p className="error-text full">{err}</p>}
      </form>
    </Modal>
  );
}
