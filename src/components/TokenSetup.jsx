import React, { useState } from 'react';
import { setToken, verifyToken } from '../lib/github.js';
import { saveVaultToken } from '../lib/vault.js';
import { signOut } from '../lib/auth.js';
import { DATA_REPO } from '../config.js';
import { Logo } from './Header.jsx';

const PAT_URL = 'https://github.com/settings/personal-access-tokens/new';

export default function TokenSetup({ user, replacing, vaultError, onCancel, onDone }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const t = value.trim();
      await verifyToken(t);
      await saveVaultToken(t, user.email);
      setToken(t);
      onDone();
    } catch (ex) {
      setErr(ex.status === 404
        ? `Token cannot see ${DATA_REPO.owner}/${DATA_REPO.repo}. Check the repository selection.`
        : ex.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="center-screen">
      <form className="auth-card wide" onSubmit={submit}>
        <Logo size={36} />
        <h1>{replacing ? 'Replace the GitHub token' : 'Connect the data repository'}</h1>
        <p className="muted">
          Signed in as <strong>{user.email}</strong>. All report-os data lives in the private repo{' '}
          <code>{DATA_REPO.owner}/{DATA_REPO.repo}</code>. Add a GitHub token <strong>once</strong> — it is kept in
          your Firebase vault and every device you sign in on uses it automatically.
        </p>
        {vaultError && <p className="notice warn">{vaultError}</p>}
        <ol className="steps">
          <li>Open <a href={PAT_URL} target="_blank" rel="noreferrer">GitHub → Fine-grained token</a>, resource owner <code>{DATA_REPO.owner}</code>, expiration as long as you like.</li>
          <li>Repository access: <em>Only select repositories</em> → <code>{DATA_REPO.repo}</code>.</li>
          <li>Permissions: <code>Contents</code>, <code>Secrets</code> and <code>Actions</code> → Read and write.</li>
          <li>Generate, copy and paste below.</li>
        </ol>
        <input
          className="input mono"
          type="password"
          autoComplete="off"
          placeholder="github_pat_…"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          required
        />
        {err && <p className="error-text">{err}</p>}
        <div className="row-end">
          {onCancel
            ? <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
            : <button type="button" className="btn ghost" onClick={signOut}>Sign out</button>}
          <button className="btn primary" disabled={busy || !value.trim()}>{busy ? 'Verifying…' : 'Save for all devices'}</button>
        </div>
        <p className="fine">Readable only by {user.email} (Firestore security rules). Never stored in the browser or in either repo.</p>
      </form>
    </div>
  );
}
