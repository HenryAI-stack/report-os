import React, { useMemo, useState } from 'react';
import { CATEGORIES, CONNECTORS, connectorById } from '../lib/catalog.js';
import { Monogram, StatusPill, fmtDate } from './ui.jsx';
import ProjectModal from './ProjectModal.jsx';

const PHASES = ['Project', 'APIs', 'KPIs', 'Charts', 'Report'];

export const phaseOf = (p) =>
  (p.charts?.length ? 4 : p.kpis?.length ? 3 : p.apis?.length ? 2 : 1);

export default function Overview({ projects, user, api, loading, notFound }) {
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState('');

  const stats = useMemo(() => ({
    total: projects.length,
    active: projects.filter((p) => p.status === 'active').length,
    apis: projects.reduce((n, p) => n + (p.apis?.length || 0), 0),
  }), [projects]);

  const shown = projects.filter((p) =>
    !filter || `${p.name} ${p.description} ${(p.tags || []).join(' ')}`.toLowerCase().includes(filter.toLowerCase()));

  const first = (user.displayName || '').split(' ')[0];

  return (
    <>
      <section className="page-head">
        <div>
          <p className="eyebrow">Overview</p>
          <h1>{first ? `Hi ${first}` : 'Projects'}</h1>
          <p className="muted">Create a project, connect the environments it should read from, then define KPIs and charts.</p>
        </div>
        <button className="btn primary" onClick={() => setCreating(true)}>+ New project</button>
      </section>

      {notFound && <div className="notice warn">That project doesn't exist (anymore). Showing all projects.</div>}

      <section className="tiles">
        <div className="tile"><span className="tile-label">Projects</span><span className="tile-value">{stats.total}</span></div>
        <div className="tile"><span className="tile-label">Active</span><span className="tile-value">{stats.active}</span></div>
        <div className="tile"><span className="tile-label">API connections</span><span className="tile-value">{stats.apis}</span></div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Projects</h2>
          {projects.length > 3 && (
            <input className="input search" placeholder="Filter projects…" value={filter} onChange={(e) => setFilter(e.target.value)} />
          )}
        </div>

        {loading ? (
          <div className="grid">{[0, 1, 2].map((i) => <div key={i} className="card skeleton" />)}</div>
        ) : !projects.length ? (
          <div className="empty">
            <h3>No projects yet</h3>
            <p className="muted">A project bundles the data sources, KPIs, charts and report recipients for one requirement.</p>
            <ol className="flow">
              {PHASES.map((ph, i) => <li key={ph}><span>{i + 1}</span>{ph}</li>)}
            </ol>
            <button className="btn primary" onClick={() => setCreating(true)}>Create your first project</button>
          </div>
        ) : (
          <div className="grid">
            {shown.map((p) => (
              <a key={p.id} href={`#/p/${p.id}`} className="card project-card">
                <div className="card-top">
                  <h3>{p.name}</h3>
                  <StatusPill status={p.status} />
                </div>
                <p className="muted clamp">{p.description || 'No description'}</p>
                <div className="api-stack">
                  {(p.apis || []).slice(0, 6).map((a) => {
                    const c = connectorById(a.type);
                    return <span key={a.id} title={`${a.name} (${c?.name || a.type})`}><Monogram text={c?.name || a.type} category={c?.category} /></span>;
                  })}
                  {!p.apis?.length && <span className="muted small">No APIs connected</span>}
                </div>
                <div className="progress" aria-label={`Phase ${phaseOf(p)} of ${PHASES.length}`}>
                  {PHASES.map((ph, i) => <span key={ph} className={i < phaseOf(p) ? 'done' : ''} title={ph} />)}
                </div>
                <div className="card-foot muted small">
                  <span>{PHASES[phaseOf(p) - 1]} stage</span>
                  <span>Updated {fmtDate(p.updatedAt)}</span>
                </div>
              </a>
            ))}
          </div>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Available API connectors</h2>
          <span className="muted small">{CONNECTORS.length} connectors · add them inside a project</span>
        </div>
        <div className="catalog">
          {CATEGORIES.map((cat) => (
            <div key={cat.id} className="catalog-col">
              <h4>{cat.label}</h4>
              {CONNECTORS.filter((c) => c.category === cat.id).map((c) => (
                <div key={c.id} className="catalog-item">
                  <Monogram text={c.name} category={c.category} />
                  <div>
                    <strong>{c.name}</strong>
                    <span className="muted small">{c.blurb}</span>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      {creating && (
        <ProjectModal
          user={user}
          existingIds={projects.map((p) => p.id)}
          onClose={() => setCreating(false)}
          onSave={async (proj) => {
            const saved = await api.save(proj, `Created “${proj.name}”`);
            setCreating(false);
            location.hash = `#/p/${saved.id}`;
          }}
        />
      )}
    </>
  );
}
