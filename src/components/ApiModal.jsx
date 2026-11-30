import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AUTH_TYPES, CATEGORIES, CONNECTORS, connectorById, defaultSettings, secretNameFor, slug } from '../lib/catalog.js';
import { Field, Modal, Monogram } from './ui.jsx';
import { testConfigOf } from '../lib/store.js';
import { TestOutput, useConnectionTest } from './ConnectionTest.jsx';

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
    secret2: '',
    settings: existing ? { ...(existing.settings || {}) } : defaultSettings(connector),
    notes: existing?.notes || '',
  }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [secretSavedHere, setSecretSavedHere] = useState(null); // ISO time if stored while testing
  const [secret2SavedHere, setSecret2SavedHere] = useState(false);
  const anySavedHere = !!secretSavedHere || secret2SavedHere; // name is fixed once a secret exists under it
  const test = useConnectionTest();
  const testRef = useRef(null);
  useEffect(() => {
    if (test.state !== 'idle') testRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [test.state]);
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
  const secretStored = !!secretName && (!!secretSavedHere || (secrets ? secrets.includes(secretName) : !!existing?.secretSetAt));
  const secretName2 = auth.secret2 ? `${secretName}_2` : '';
  const secret2Stored = !!secretName2 && (secret2SavedHere || (secrets ? secrets.includes(secretName2) : !!existing?.secretSetAt));
  const toggleOption = (key, value, single) => {
    if (single) return setF({ ...f, settings: { ...f.settings, [key]: value } });
    const cur = String(f.settings[key] || '').split(',').map((x) => x.trim()).filter(Boolean);
    const next = cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value];
    setF({ ...f, settings: { ...f.settings, [key]: next.join(', ') } });
  };

  const settingsOut = () => Object.fromEntries(
    Object.entries({ ...f.settings, ...(f.authType === 'apikey-query' ? { paramName: f.paramName } : {}) })
      .filter(([, v]) => String(v ?? '').trim() !== ''),
  );
  const buildEntry = () => ({
    id: apiId,
    type: connector.id,
    name: f.name.trim(),
    baseUrl: f.baseUrl.trim(),
    authType: f.authType,
    ...(auth.username ? { username: f.username.trim() } : {}),
    ...(auth.headerName ? { headerName: f.headerName.trim() } : {}),
    ...(auth.secret ? { secretName } : {}),
    ...(auth.secret2 ? { secretName2 } : {}),
    settings: settingsOut(),
    notes: f.notes.trim(),
  });

  const validate = () => {
    if (connector.id !== 'manual' && !connector.fixedBaseUrl && !/^https?:\/\//.test(f.baseUrl.trim())) return 'Base URL must start with http:// or https://';
    if (/yourcompany|your-domain|your-instance|your-subdomain|your-org|your-stack/.test(f.baseUrl)) return 'Replace the placeholder in the URL with your own portal / instance name.';
    if (auth.multiline && f.secret.trim()) {
      try { JSON.parse(f.secret); } catch { return 'The service-account key must be the full JSON file content.'; }
    }
    return '';
  };

  // Store a newly typed credential (needed before a test can use it).
  const storeTypedSecret = async () => {
    if (auth.secret && f.secret.trim()) {
      await api.setSecret(secretName, f.secret.trim());
      setSecretSavedHere(new Date().toISOString());
      setF((x) => ({ ...x, secret: '' }));
    }
    if (auth.secret2 && f.secret2.trim()) {
      await api.setSecret(secretName2, f.secret2.trim());
      setSecret2SavedHere(true);
      setF((x) => ({ ...x, secret2: '' }));
    }
  };

  const testNow = async () => {
    setErr('');
    const v = validate();
    if (v) return setErr(v);
    if (auth.secret && !f.secret.trim() && !secretStored) return setErr(`Enter the ${auth.secret} first — the test needs it.`);
    if (auth.secret2 && !f.secret2.trim() && !secret2Stored) return setErr(`Enter the ${auth.secret2} first — the test needs it.`);
    try { await storeTypedSecret(); } catch (ex) { return setErr(ex.message); }
    const entry = buildEntry();
    test.run({ projectId: project.id, apiId, label: entry.name, config: testConfigOf(entry), secretName: entry.secretName });
  };

  const close = async () => {
    // A credential stored only for testing a connection that is never added is removed again.
    if (!existing && secretSavedHere) { try { await api.removeSecret(secretName); } catch { /* ignore */ } }
    if (!existing && secret2SavedHere) { try { await api.removeSecret(secretName2); } catch { /* ignore */ } }
    onClose();
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    const v = validate();
    if (v) return setErr(v);
    setBusy(true);
    try {
      let secretSetAt = secretSavedHere || existing?.secretSetAt;
      if (auth.secret && f.secret.trim()) {
        await api.setSecret(secretName, f.secret.trim());
        secretSetAt = new Date().toISOString();
      }
      if (auth.secret2 && f.secret2.trim()) {
        await api.setSecret(secretName2, f.secret2.trim());
        secretSetAt = new Date().toISOString();
      }
      if (!auth.secret && existing?.secretName) {
        await api.removeSecret(existing.secretName);
        secretSetAt = undefined;
      }
      if (!auth.secret2 && existing?.secretName2) await api.removeSecret(existing.secretName2);
      const entry = buildEntry();
      const cfgKey = JSON.stringify(testConfigOf(entry));
      let lastTest;
      if (test.state === 'done' && test.configKey === cfgKey) {
        lastTest = { ok: test.result.ok, at: test.result.testedAt, summary: test.result.summary };
      } else if (existing?.lastTest && JSON.stringify(testConfigOf(existing)) === cfgKey && !f.secret.trim() && !f.secret2.trim()) {
        lastTest = existing.lastTest;
      }
      const full = {
        ...entry,
        ...(auth.secret && secretSetAt ? { secretSetAt } : {}),
        ...(lastTest ? { lastTest } : {}),
        addedAt: existing?.addedAt || new Date().toISOString(),
      };
      const apis = existing ? project.apis.map((a) => (a.id === existing.id ? full : a)) : [...project.apis, full];
      await api.save({ ...project, apis }, existing ? `Updated ${full.name}` : `Connected ${full.name}`);
      onClose();
    } catch (ex) {
      setErr(ex.message);
      setBusy(false);
    }
  };

  const canTest = connector.id !== 'manual';

  return (
    <Modal
      title={existing ? `Edit ${existing.name}` : `Connect ${connector.name}`}
      subtitle={connector.blurb}
      onClose={close}
      wide
      footer={
        <>
          {onBack && !anySavedHere && <button type="button" className="btn ghost left" onClick={onBack}>← Other connector</button>}
          {canTest && (
            <button type="button" className={`btn ${onBack && !anySavedHere ? '' : 'left'}`} onClick={testNow} disabled={test.running || busy}>
              {test.running ? 'Testing…' : test.state === 'idle' ? 'Test connection' : 'Test again'}
            </button>
          )}
          <button type="button" className="btn ghost" onClick={close}>Cancel</button>
          <button className="btn primary" form="api-form" disabled={busy || !f.name.trim() || test.running}>
            {busy ? 'Saving…' : existing ? 'Save changes' : 'Add connection'}
          </button>
        </>
      }
    >
      <form id="api-form" className="form-grid" onSubmit={submit}>
        <Field label="Display name">
          <input className="input" value={f.name} onChange={set('name')} required maxLength={60} disabled={anySavedHere && !existing} />
        </Field>
        <Field label="Authentication">
          <select className="input" value={f.authType} onChange={set('authType')} disabled={connector.auth.length < 2}>
            {connector.auth.map((a) => <option key={a} value={a}>{AUTH_TYPES[a].label}</option>)}
          </select>
        </Field>
        {connector.id !== 'manual' && !connector.fixedBaseUrl && (
          connector.baseUrlOptions ? (
            <Field label={connector.baseUrlLabel || 'Base URL'} full hint="The region your account lives in — see the address you use to log in.">
              <select className="input" value={f.baseUrl} onChange={set('baseUrl')}>
                {!connector.baseUrlOptions.some((o) => o.value === f.baseUrl) && <option value={f.baseUrl}>{f.baseUrl}</option>}
                {connector.baseUrlOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </Field>
          ) : (
            <Field label={connector.baseUrlLabel || 'Base URL'} full hint="Collection runs on GitHub-hosted runners, so this must be reachable from the internet. Internal-only systems need a self-hosted runner.">
              <input className="input mono" value={f.baseUrl} onChange={set('baseUrl')} placeholder={connector.baseUrl} />
            </Field>
          )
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
            hint={<>{auth.secretHint && <>{auth.secretHint} </>}Encrypted in your browser and stored as GitHub Actions secret <code>{secretName}</code> in report-os-data — never in a file.</>}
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
        {auth.secret2 && (
          <Field
            label={auth.secret2}
            full
            hint={<>{auth.secret2Hint} Stored as GitHub Actions secret <code>{secretName2}</code>.</>}
          >
            <div className="secret-row">
              <input className="input mono" type="password" autoComplete="new-password" value={f.secret2} onChange={set('secret2')} placeholder={secret2Stored ? '•••••• stored — leave empty to keep' : 'Paste secret'} />
              <span className={`pill ${secret2Stored ? 'good' : 'warn'}`}>{secret2Stored ? 'Stored' : 'Not set'}</span>
            </div>
          </Field>
        )}
        {connector.settings.map((s) => (
          <Field key={s.key} label={s.label} full={s.multiline || s.full} hint={s.help}>
            {s.options ? (
              <div className="option-chips">
                {s.options.map((o) => {
                  const on = String(f.settings[s.key] || '').split(',').map((x) => x.trim()).includes(o.value);
                  return (
                    <button type="button" key={o.value} className={`option-chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => toggleOption(s.key, o.value, s.single)}>
                      {on ? '✓ ' : ''}{o.label}
                    </button>
                  );
                })}
              </div>
            ) : s.multiline ? (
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
        {canTest && (
          <div className="full" ref={testRef}>
            {test.state === 'idle'
              ? <p className="small muted test-hint">Use <strong>Test connection</strong> to check the credential and see a sample of the data this source returns. The test runs on GitHub Actions and takes about 20–60 seconds.</p>
              : <TestOutput test={test} />}
          </div>
        )}
      </form>
    </Modal>
  );
}
