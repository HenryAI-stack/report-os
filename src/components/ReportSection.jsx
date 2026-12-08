import React, { useCallback, useEffect, useState } from 'react';
import { loadMailConfig, saveMailConfig, loadReportStatus, runReport, loadScheduledTimes, MAIL_SECRET } from '../lib/store.js';
import { CollapsibleSection, Modal, Field } from './ui.jsx';
import { scheduleText, nextReportDate, fmtNext, reportTime, DEFAULT_REPORT_TIME } from '../lib/schedule.js';

const RUN_TEXT = { dispatching: 'Starting…', queued: 'Waiting for GitHub Actions…', in_progress: 'Calculating and drawing the charts…', reading: 'Reading the result…' };
const emailOk = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const fmtWhen = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function SenderModal({ config, hasPassword, userEmail, onClose, onSave }) {
  const [from, setFrom] = useState(config?.from || '');
  const [name, setName] = useState(config?.name || 'reportOS');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const pw = password.replace(/\s+/g, '');
    if (!emailOk(from.trim()) || !/@(gmail|googlemail)\.com$/i.test(from.trim())) return setErr('Enter the Gmail address the reports are sent from.');
    if (!pw && !hasPassword) return setErr('Enter the app password.');
    if (!pw && config?.from && from.trim().toLowerCase() !== config.from.toLowerCase()) return setErr(`A new address needs its own app password — create one in the ${from.trim()} Google account.`);
    if (pw && !/^[a-z]{16}$/i.test(pw)) return setErr('A Google app password has 16 letters (spaces don’t matter).');
    setBusy(true); setErr('');
    try { await onSave({ provider: 'gmail', from: from.trim(), name: name.trim() || 'reportOS', testTo: config?.testTo || userEmail || from.trim() }, pw); } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Modal
      title="Email sender"
      subtitle="Reports are sent from this Gmail account, and emailed ServiceNow reports are read from it — free, up to 500 emails a day."
      onClose={onClose}
      footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save sender'}</button></>}
    >
      <div className="form-grid">
        <Field label="Gmail address" full><input className="input" type="email" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="you@gmail.com" /></Field>
        <Field label="Sender name" hint="Shown as the sender in the inbox." full><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field
          label="App password"
          full
          hint={hasPassword ? 'Stored. Leave empty to keep it (same address only), or paste a new one.' : 'Stored encrypted as a GitHub Actions secret — never in the project files.'}
        >
          <input className="input mono" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={hasPassword ? '•••• •••• •••• ••••' : 'abcd efgh ijkl mnop'} />
        </Field>
      </div>
      <div className="note small">
        <strong>How to get an app password</strong>
        <ol>
          <li>Your Google account needs 2-Step Verification (Google account → Security).</li>
          <li>Signed in to <em>that</em> Gmail account, open <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">myaccount.google.com/apppasswords</a>, enter a name such as “reportOS” and press Create.</li>
          <li>Copy the 16-letter password shown and paste it here. Google shows it only once.</li>
        </ol>
      </div>
      {err && <p className="error-text small">{err}</p>}
    </Modal>
  );
}

function Result({ r, test }) {
  if (!r) return <span className="muted">{test ? 'No test sent yet' : 'Not sent yet'}</span>;
  if (!r.ok) return <span className="error-text">{fmtWhen(r.at)} — failed: {r.error}</span>;
  return (
    <span>
      {fmtWhen(r.at)} — {r.period}, to {test ? r.to?.[0] : `${r.to?.length} recipient${r.to?.length === 1 ? '' : 's'}`}
      {r.renderError && <span className="warn-text"> (sent without charts)</span>}
      {!test && r.trigger === 'schedule' && <span className="muted"> · automatic</span>}
    </span>
  );
}

export default function ReportSection({ project, secrets, api, user, onEditProject }) {
  const [config, setConfig] = useState(undefined);
  const [status, setStatus] = useState({ last: null, lastTest: null });
  const [modal, setModal] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [running, setRunning] = useState(null); // { mode, state } | null
  const [times, setTimes] = useState(null); // report times in the GitHub schedule
  const [timesState, setTimesState] = useState(''); // '' | 'saving' | 'permission' | error text

  const reload = useCallback(async () => {
    const [c, s] = await Promise.all([loadMailConfig().catch(() => null), loadReportStatus(project.id).catch(() => ({ last: null, lastTest: null }))]);
    setConfig(c); setStatus(s);
  }, [project.id]);
  useEffect(() => { reload(); }, [reload]);
  useEffect(() => { loadScheduledTimes().then(setTimes, () => setTimes(null)); }, [project.reportTime, project.schedule]);

  const ownTime = project.schedule !== 'manual' ? reportTime(project) : null;
  const timeMissing = !!(ownTime && times && !times.includes(ownTime));
  const updateTimes = async () => {
    setTimesState('saving');
    try {
      setTimes(await api.syncReportTimes());
      setTimesState('');
      api.toast('GitHub schedule updated');
    } catch (e) {
      setTimesState(e.code === 'workflows-permission' ? 'permission' : e.message);
    }
  };

  const hasPassword = secrets ? secrets.includes(MAIL_SECRET) : !!config;
  const ready = !!config?.from && hasPassword;
  const recipients = project.recipients || [];
  const enabled = !!project.report?.enabled;
  const canEnable = ready && recipients.length && project.schedule !== 'manual';

  const send = async (mode) => {
    setRunning({ mode, state: 'dispatching' });
    try {
      const r = await runReport(project, mode, (state) => setRunning({ mode, state }));
      setStatus((s) => ({ ...s, [mode === 'test' ? 'lastTest' : 'last']: r }));
      if (r.ok) api.toast(mode === 'test' ? `Test report sent to ${r.to?.[0]}` : `Report sent to ${r.to?.length} recipient(s)`);
      else api.toast(`Report failed: ${r.error}`, 'error');
    } catch (e) {
      api.toast(`Report failed: ${e.message}`, 'error');
    } finally {
      setRunning(null);
    }
  };

  const toggle = async () => {
    await api.save({ ...project, report: { ...(project.report || {}), enabled: !enabled, ...(enabled ? {} : { enabledAt: new Date().toISOString() }) } }, enabled ? 'Automatic reports switched off' : 'Automatic reports switched on');
  };

  return (
    <>
      <CollapsibleSection
        projectId={project.id}
        id="report"
        title="Email report"
        actions={
          <>
            <button className="btn ghost" disabled={!ready || !!running || !project.kpis?.length} onClick={() => send('test')} title={`Sends the report only to ${config?.testTo || user?.email || config?.from || 'you'}`}>Send test to me</button>
            <button className="btn" disabled={!ready || !!running || !recipients.length || !project.kpis?.length} onClick={() => setConfirm(true)}>Send now</button>
          </>
        }
      >
        <div className="card report-card">
          <dl className="report-rows">
            <div>
              <dt>Sender</dt>
              <dd>
                {config === undefined ? <span className="muted">Loading…</span> : ready
                  ? <>{config.name ? `${config.name} <${config.from}>` : config.from} <span className="muted small">via Gmail</span></>
                  : <span className="warn-text">Not set up yet</span>}
                <button className={`btn sm ${ready ? 'ghost' : 'primary'}`} onClick={() => setModal(true)}>{ready ? 'Change' : 'Set up sender'}</button>
              </dd>
            </div>
            <div>
              <dt>Recipients</dt>
              <dd>
                {recipients.length ? recipients.join(', ') : <span className="warn-text">None</span>}
                <button className="btn sm ghost" onClick={onEditProject}>Edit</button>
              </dd>
            </div>
            <div>
              <dt>Schedule</dt>
              <dd>
                {scheduleText(project)} {onEditProject && <button className="btn sm ghost" onClick={onEditProject}>Change</button>}
                {timeMissing && (
                  <div className="schedule-warn">
                    <p className="warn-text small">
                      The GitHub schedule doesn’t have {ownTime} yet, so this report goes out at {DEFAULT_REPORT_TIME} for now.
                    </p>
                    {timesState === 'permission' && (
                      <p className="small">
                        The reportOS GitHub token needs one more permission: on GitHub open <strong>Settings → Developer settings → Fine-grained tokens</strong>,
                        edit the token reportOS uses, set <strong>Repository permissions → Workflows</strong> to <strong>Read and write</strong> and save. Then press the button again.
                      </p>
                    )}
                    {timesState && !['saving', 'permission'].includes(timesState) && <p className="error-text small">{timesState}</p>}
                    <button className="btn sm" onClick={updateTimes} disabled={timesState === 'saving'}>{timesState === 'saving' ? 'Updating…' : 'Update GitHub schedule'}</button>
                  </div>
                )}
              </dd>
            </div>
            <div><dt>Contents</dt><dd>A summary of all KPIs (value, status, change), then each KPI with its key facts and chart, in your tile order, with a link back to reportOS.</dd></div>
            <div><dt>Last report</dt><dd><Result r={status.last} /></dd></div>
            <div><dt>Last test</dt><dd><Result r={status.lastTest} test /></dd></div>
          </dl>

          <div className="report-toggle">
            <label className={`switch ${!canEnable && !enabled ? 'is-disabled' : ''}`}>
              <input type="checkbox" checked={enabled} disabled={!canEnable && !enabled} onChange={toggle} />
              <span className="switch-track" aria-hidden="true" />
              <span><strong>Send automatically</strong>
                <span className="muted small block">
                  {enabled ? `On — next report on ${fmtNext(nextReportDate(project))}.`
                    : !ready ? 'Set up the sender first.'
                      : !recipients.length ? 'Add recipients first.'
                        : project.schedule === 'manual' ? 'Choose a daily, weekly or monthly schedule in the project settings first.'
                          : !status.lastTest?.ok ? 'Tip: send a test to yourself first.' : 'Off — reports are only sent when you press “Send now”.'}
                </span>
              </span>
            </label>
          </div>

          {running && <p className="small report-run"><span className="spinner-sm" aria-hidden="true" /> {running.mode === 'test' ? 'Test report: ' : 'Report: '}{RUN_TEXT[running.state] || running.state}</p>}
        </div>
      </CollapsibleSection>

      {modal && (
        <SenderModal
          config={config}
          hasPassword={hasPassword}
          userEmail={user?.email}
          onClose={() => setModal(false)}
          onSave={async (c, pw) => {
            if (pw) await api.setSecret(MAIL_SECRET, pw);
            await saveMailConfig(c, null);
            setConfig(c); setModal(false); api.toast('Email sender saved');
          }}
        />
      )}
      {confirm && (
        <Modal
          title="Send the report now?"
          onClose={() => setConfirm(false)}
          footer={<><button className="btn ghost" onClick={() => setConfirm(false)}>Cancel</button><button className="btn primary" onClick={() => { setConfirm(false); send('report'); }}>Send to {recipients.length} recipient{recipients.length === 1 ? '' : 's'}</button></>}
        >
          <p>The report for the last finished {project.schedule === 'monthly' ? 'month' : 'week'} goes to:</p>
          <p className="mono small">{recipients.join(', ')}</p>
        </Modal>
      )}
    </>
  );
}
