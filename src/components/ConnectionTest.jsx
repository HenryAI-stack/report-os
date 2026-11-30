import React, { useCallback, useEffect, useRef, useState } from 'react';
import { runConnectionTest, testConfigOf } from '../lib/store.js';
import { Modal, fmtTime } from './ui.jsx';

const STATUS_TEXT = {
  dispatching: 'Starting test on GitHub Actions…',
  queued: 'Waiting for a GitHub runner…',
  in_progress: 'Calling the API…',
  reading: 'Reading the result…',
};

export function useConnectionTest() {
  const [s, setS] = useState({ state: 'idle' });
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const run = useCallback(async (params) => {
    const started = Date.now();
    setS({ state: 'dispatching', started });
    try {
      const result = await runConnectionTest(params, (st) => alive.current && setS((x) => ({ ...x, state: st })));
      if (alive.current) setS({ state: 'done', result, configKey: JSON.stringify(params.config) });
      return result;
    } catch (e) {
      if (alive.current) setS({ state: 'error', error: e.message, runUrl: e.runUrl });
      return null;
    }
  }, []);

  return { ...s, running: !!STATUS_TEXT[s.state], run, reset: () => setS({ state: 'idle' }) };
}

function Elapsed({ since }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  return <span className="mono">{Math.round((Date.now() - since) / 1000)}s</span>;
}

export function TestOutput({ test }) {
  if (test.state === 'idle') return null;
  if (test.running) {
    return (
      <div className="test-box running">
        <span className="spinner sm" /> <span>{STATUS_TEXT[test.state]}</span>
        {test.started && <span className="muted small push">{<Elapsed since={test.started} />}</span>}
      </div>
    );
  }
  if (test.state === 'error') {
    return (
      <div className="test-box bad">
        <div className="test-head"><span className="test-icon">✕</span><strong>Test could not complete</strong></div>
        <p className="small">{test.error}</p>
        {test.runUrl && <a className="small" href={test.runUrl} target="_blank" rel="noreferrer">Open the run on GitHub ↗</a>}
      </div>
    );
  }
  const r = test.result;
  return (
    <div className={`test-box ${r.ok ? 'good' : 'bad'}`}>
      <div className="test-head">
        <span className="test-icon">{r.ok ? '✓' : '✕'}</span>
        <strong>{r.ok ? 'Connection works' : 'Connection failed'}</strong>
        <span className="muted small push">{fmtTime(new Date(r.testedAt))} · {r.durationMs} ms</span>
      </div>
      <p className="small">{r.summary}</p>
      {!!r.steps?.length && (
        <ol className="test-steps">
          {r.steps.map((st, i) => (
            <li key={i}>
              <div className="step-line">
                <span className={`pill ${st.ok ? 'good' : 'bad'}`}>{st.status}</span>
                <strong className="small">{st.label}</strong>
                <span className="muted small">{st.ms} ms</span>
              </div>
              <div className="mono small muted url">{st.method} {st.url}</div>
              <div className="small">{st.summary}</div>
              {st.tables?.map((t) => (
                <div key={t.title} className="result-table-wrap">
                  <div className="small muted table-title">{t.title}</div>
                  <table className="result-table">
                    <thead><tr>{t.columns.map((c, ci) => <th key={c} className={typeof t.rows[0]?.[ci] === 'number' ? 'num' : ''}>{c}</th>)}</tr></thead>
                    <tbody>{t.rows.map((r, ri) => <tr key={ri}>{r.map((c, ci) => <td key={ci} className={typeof c === 'number' ? 'num' : ''}>{c}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              ))}
              {st.preview && (
                <details open={i === r.steps.length - 1 && st.ok && !r.steps.some((x) => x.tables)}>
                  <summary className="small">Data preview</summary>
                  <pre className="preview">{st.preview}</pre>
                </details>
              )}
            </li>
          ))}
        </ol>
      )}
      {r.runUrl && r.runUrl !== '#' && <a className="small" href={r.runUrl} target="_blank" rel="noreferrer">Open the run on GitHub ↗</a>}
    </div>
  );
}

/** Modal used from the project page: tests a saved connection right away. */
export function TestModal({ project, entry, onClose, onResult }) {
  const test = useConnectionTest();
  const started = useRef(false);
  const runIt = useCallback(async () => {
    const result = await test.run({
      projectId: project.id, apiId: entry.id, label: entry.name,
      config: testConfigOf(entry), secretName: entry.secretName,
    });
    if (result) onResult(result);
  }, [project.id, entry, test, onResult]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    runIt();
  }, [runIt]);

  return (
    <Modal
      title={`Test ${entry.name}`}
      subtitle="Runs on GitHub Actions with the stored credential — usually 20–60 seconds."
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>{test.running ? 'Close (keeps running)' : 'Close'}</button>
          <button className="btn primary" disabled={test.running} onClick={runIt}>Run again</button>
        </>
      }
    >
      <TestOutput test={test} />
    </Modal>
  );
}

export const LastTest = ({ lastTest }) => {
  if (!lastTest) return <span className="pill neutral">Not tested</span>;
  const ago = timeAgo(lastTest.at);
  return (
    <span className={`pill ${lastTest.ok ? 'good' : 'bad'}`} title={lastTest.summary}>
      {lastTest.ok ? '✓ Test passed' : '✕ Test failed'} · {ago}
    </span>
  );
};

function timeAgo(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}
