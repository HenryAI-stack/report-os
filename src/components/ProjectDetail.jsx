import React, { useRef, useState } from 'react';
import { AUTH_TYPES, connectorById, secretNamesOf } from '../lib/catalog.js';
import { CollapsibleSection, Confirm, Monogram, StatusPill, fmtDate } from './ui.jsx';
import ProjectModal from './ProjectModal.jsx';
import ApiModal from './ApiModal.jsx';
import { LastTest, TestModal } from './ConnectionTest.jsx';
import { uploadServiceNowCsv } from '../lib/store.js';
import KpiSection from './KpiSection.jsx';
import ReportSection from './ReportSection.jsx';
import { phaseOf } from './Overview.jsx';

const SCHEDULE = { manual: 'Manual only', daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };
const STEPS = [
  { n: 1, label: 'Project', text: 'Name, owner, recipients' },
  { n: 2, label: 'APIs', text: 'Environments to read from' },
  { n: 3, label: 'KPIs', text: 'Metrics & thresholds' },
  { n: 4, label: 'Charts', text: 'Visualisations' },
  { n: 5, label: 'Report', text: 'Email delivery' },
];

export default function ProjectDetail({ project, secrets, api, user }) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [apiModal, setApiModal] = useState(null); // null | 'new' | apiEntry
  const [removing, setRemoving] = useState(null);
  const [testing, setTesting] = useState(null);
  const latest = useRef(project);
  latest.current = project;
  const phase = phaseOf(project);

  const secretState = (a) => {
    if (!AUTH_TYPES[a.authType]?.secret) return { cls: 'neutral', label: 'No credential' };
    const stored = secrets ? secretNamesOf(a).every((n) => secrets.includes(n)) : !!a.secretSetAt;
    return stored ? { cls: 'good', label: 'Credential stored' } : { cls: 'warn', label: 'Credential missing' };
  };

  return (
    <>
      <a href="#/" className="back">← All projects</a>
      <section className="page-head">
        <div>
          <div className="title-row">
            <h1>{project.name}</h1>
            <StatusPill status={project.status} />
          </div>
          {project.description && <p className="muted lead">{project.description}</p>}
          {!!project.tags?.length && (
            <div className="tags">{project.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>
          )}
        </div>
        <div className="actions">
          <button className="btn ghost" onClick={() => setEditing(true)}>Edit</button>
          <button className="btn ghost danger-text" onClick={() => setDeleting(true)}>Delete</button>
        </div>
      </section>

      <CollapsibleSection projectId={project.id} id="general" title="General">
        <dl className="meta">
          <div><dt>Owner</dt><dd>{project.owner || '—'}</dd></div>
          <div><dt>Schedule</dt><dd>{SCHEDULE[project.schedule] || '—'}</dd></div>
          <div><dt>Recipients</dt><dd>{project.recipients?.join(', ') || '—'}</dd></div>
          <div><dt>Created</dt><dd>{fmtDate(project.createdAt)}</dd></div>
          <div><dt>File</dt><dd className="mono small">projects/{project.id}.json</dd></div>
        </dl>

        <ol className="stepper">
          {STEPS.map((s) => (
            <li key={s.n} className={s.n < phase + 1 ? 'done' : s.n === phase + 1 ? 'current' : ''}>
              <span className="step-n">{s.n < phase + 1 ? '✓' : s.n}</span>
              <span><strong>{s.label}</strong><span className="muted small">{s.text}</span></span>
            </li>
          ))}
        </ol>
      </CollapsibleSection>

      <CollapsibleSection
        projectId={project.id}
        id="apis"
        title="API connections"
        count={project.apis.length}
        actions={<button className="btn primary" onClick={() => setApiModal('new')}>+ Add API</button>}
      >
        {!project.apis.length ? (
          <div className="empty small-empty">
            <p className="muted">No environments connected yet. Add the systems this project should pull KPIs from.</p>
            <button className="btn" onClick={() => setApiModal('new')}>Browse connectors</button>
          </div>
        ) : (
          <div className="api-list">
            {project.apis.map((a) => {
              const c = connectorById(a.type);
              const st = secretState(a);
              return (
                <div key={a.id} className="api-row">
                  <Monogram text={c?.name || a.type} category={c?.category} />
                  <div className="api-main">
                    <strong>{a.name}</strong>
                    <span className="muted small">{c?.name || a.type} · {AUTH_TYPES[a.authType]?.label}</span>
                    {a.baseUrl && <span className="mono small url">{a.baseUrl}</span>}
                  </div>
                  <div className="api-settings small muted">
                    {Object.entries(a.settings || {}).slice(0, 3).map(([k, v]) => (
                      <span key={k}><span className="k">{k}</span> {String(v).split('\n')[0]}</span>
                    ))}
                  </div>
                  <div className="api-status">
                    <span className={`pill ${st.cls}`}>{st.label}</span>
                    {a.type !== 'manual' && <LastTest lastTest={a.lastTest} />}
                  </div>
                  <div className="row-actions">
                    {a.type === 'servicenow-report' && (
                      <label className="btn ghost sm" title="Upload an export of the Major Incident list (Export → CSV or Excel in ServiceNow)">
                        Upload export
                        <input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={async (e) => {
                          const file = e.target.files?.[0]; e.target.value = '';
                          if (!file) return;
                          try { await uploadServiceNowCsv(project.id, a.id, file); api.toast(`Uploaded ${file.name} — checking it now`); setTesting(a); }
                          catch (err) { api.toast(`Upload failed: ${err.message}`, 'error'); }
                        }} />
                      </label>
                    )}
                    {a.type !== 'manual' && <button className="btn sm" onClick={() => setTesting(a)}>Test</button>}
                    <button className="btn ghost sm" onClick={() => setApiModal(a)}>Edit</button>
                    <button className="btn ghost sm danger-text" onClick={() => setRemoving(a)}>Remove</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CollapsibleSection>

      <KpiSection project={project} api={api} />

      <ReportSection project={project} secrets={secrets} api={api} user={user} onEditProject={() => setEditing(true)} />

      {editing && (
        <ProjectModal
          project={project}
          user={{ email: project.owner }}
          onClose={() => setEditing(false)}
          onSave={async (p) => { await api.save(p, 'Project saved'); setEditing(false); }}
        />
      )}
      {deleting && (
        <Confirm
          title={`Delete “${project.name}”?`}
          text={`This removes projects/${project.id}.json from report-os-data and deletes the ${project.apis.reduce((n, a) => n + secretNamesOf(a).length, 0)} stored credential(s). Git history keeps old versions of the file.`}
          onConfirm={() => api.remove(project)}
          onClose={() => setDeleting(false)}
        />
      )}
      {apiModal && (
        <ApiModal
          project={project}
          existing={apiModal === 'new' ? null : apiModal}
          secrets={secrets}
          api={api}
          onClose={() => setApiModal(null)}
        />
      )}
      {testing && (
        <TestModal
          project={project}
          entry={testing}
          onClose={() => setTesting(null)}
          onResult={(r) => {
            const p = latest.current;
            if (!p.apis.some((x) => x.id === testing.id)) return;
            const lastTest = { ok: r.ok, at: r.testedAt, summary: r.summary };
            api.save({ ...p, apis: p.apis.map((x) => (x.id === testing.id ? { ...x, lastTest } : x)) }, null).catch(() => {});
          }}
        />
      )}
      {removing && (
        <Confirm
          title={`Remove ${removing.name}?`}
          text={removing.secretName ? `The connection and its stored credential${secretNamesOf(removing).length > 1 ? 's' : ''} ${secretNamesOf(removing).join(', ')} will be deleted.` : 'The connection will be removed from this project.'}
          confirmLabel="Remove"
          onConfirm={async () => {
            for (const n of secretNamesOf(removing)) await api.removeSecret(n);
            await api.save({ ...project, apis: project.apis.filter((x) => x.id !== removing.id) }, `Removed ${removing.name}`);
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}
