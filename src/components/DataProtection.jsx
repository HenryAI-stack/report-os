import React, { useEffect, useState } from 'react';
import { encryptionOn, enableEncryption, runEncryption, loadEncryptionStatus, dataKeyForRecovery } from '../lib/store.js';
import { saveVaultDataKey } from '../lib/vault.js';
import { Modal } from './ui.jsx';

const RUN_TEXT = { dispatching: 'Starting…', key: 'Creating and storing the key…', queued: 'Waiting for GitHub Actions…', in_progress: 'Encrypting the stored files…', reading: 'Reading the result…' };

export default function DataProtection({ user }) {
  const [on, setOn] = useState(encryptionOn());
  const [status, setStatus] = useState(null);
  const [run, setRun] = useState(null);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => { loadEncryptionStatus().then(setStatus).catch(() => {}); }, []);

  const go = async (fn) => {
    setError(''); setRun('dispatching');
    try { const s = await fn((x) => setRun(x)); setStatus(s); setOn(encryptionOn()); }
    catch (e) { setError(e.message); setOn(encryptionOn()); }
    finally { setRun(null); }
  };

  const plain = status?.plain || 0;
  return (
    <section className="section">
      <div className="card data-protection">
        <div className="dp-head">
          <span className={`pill ${on ? 'good' : 'warn'}`}>{on ? '✓ Encrypted' : '▲ Not encrypted'}</span>
          <h2>Data protection</h2>
        </div>
        {on ? (
          <>
            <p className="muted">
              Everything reportOS stores in report-os-data — projects, KPI results, alert and incident data, reports — is encrypted with AES-256-GCM.
              The key is kept in your Firebase vault (so every device you sign in on can read the data) and as a GitHub secret for the daily jobs.
            </p>
            {status && (
              <p className="small">
                Last check {new Date(status.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}: {status.files} files, {status.files - plain} encrypted{plain ? <span className="warn-text">, {plain} still plain</span> : ''}.
              </p>
            )}
            <div className="dp-actions">
              <button className="btn ghost sm" onClick={() => setShowKey((x) => !x)}>{showKey ? 'Hide recovery key' : 'Show recovery key'}</button>
              <button className="btn ghost sm" disabled={!!run} onClick={() => go((s) => runEncryption(plain ? 'encrypt' : 'check', s))}>{plain ? 'Encrypt remaining files' : 'Check all files'}</button>
            </div>
            {showKey && (
              <div className="note small">
                <strong>Recovery key</strong> — store it in your password manager. Without it (and without your Firebase vault) the data cannot be read.
                <div className="dp-key"><code className="mono">{dataKeyForRecovery()}</code>
                  <button className="btn ghost sm" onClick={async () => { await navigator.clipboard.writeText(dataKeyForRecovery()); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied' : 'Copy'}</button>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <p className="muted">
              The data in report-os-data (projects, KPI results with names, absences and working hours, alert and incident data, reports) is stored as plain JSON.
              The repository is private, but anyone with access to it can read everything.
            </p>
            <div className="dp-actions">
              <button className="btn primary" disabled={!!run} onClick={() => setConfirm(true)}>Encrypt data</button>
            </div>
          </>
        )}
        {run && <p className="small report-run"><span className="spinner-sm" aria-hidden="true" /> {RUN_TEXT[run] || run}</p>}
        {error && <p className="error-text small">{error}</p>}
      </div>

      {confirm && (
        <Modal
          title="Encrypt all reportOS data?"
          onClose={() => setConfirm(false)}
          footer={<><button className="btn ghost" onClick={() => setConfirm(false)}>Cancel</button><button className="btn primary" onClick={() => { setConfirm(false); go((s) => enableEncryption(user?.email, saveVaultDataKey, s)); }}>Encrypt</button></>}
        >
          <p>reportOS creates a random key, stores it in your Firebase vault and as a GitHub secret, and then encrypts every file in report-os-data. From then on everything is written encrypted.</p>
          <p className="muted small">Afterwards you can copy a recovery key for your password manager. Earlier plain-text versions remain in the git history until it is cleaned up.</p>
        </Modal>
      )}
    </section>
  );
}
