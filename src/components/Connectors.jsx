import React, { useState } from 'react';
import { AUTH_TYPES, CATEGORIES, CONNECTORS } from '../lib/catalog.js';
import { Monogram } from './ui.jsx';

export default function Connectors({ projects }) {
  const [q, setQ] = useState('');
  const usage = {};
  projects.forEach((p) => (p.apis || []).forEach((a) => { usage[a.type] = (usage[a.type] || 0) + 1; }));
  const match = (c) => `${c.name} ${c.blurb}`.toLowerCase().includes(q.toLowerCase());

  return (
    <>
      <section className="page-head">
        <div>
          <p className="eyebrow">Catalog</p>
          <h1>Connectors</h1>
          <p className="muted">Environments report-os can read KPIs from. Add them to a project from the project page; every connection can be tested before it is used.</p>
        </div>
        <input className="input search" placeholder="Search connectors…" value={q} onChange={(e) => setQ(e.target.value)} />
      </section>

      {CATEGORIES.map((cat) => {
        const list = CONNECTORS.filter((c) => c.category === cat.id && match(c));
        if (!list.length) return null;
        return (
          <section key={cat.id} className="section">
            <div className="section-head"><h2>{cat.label}</h2></div>
            <div className="connector-grid">
              {list.map((c) => (
                <div key={c.id} className="card connector-card">
                  <div className="connector-top">
                    <Monogram text={c.name} category={c.category} />
                    <strong>{c.name}</strong>
                    {usage[c.id] ? <span className="pill good">{usage[c.id]} in use</span> : null}
                  </div>
                  <p className="muted small">{c.blurb}</p>
                  <div className="connector-auth">
                    {c.auth.map((a) => <span key={a} className="tag">{AUTH_TYPES[a].label}</span>)}
                  </div>
                  {c.docs && <a className="small" href={c.docs} target="_blank" rel="noreferrer">API reference ↗</a>}
                </div>
              ))}
            </div>
          </section>
        );
      })}
      {!CONNECTORS.some(match) && <p className="muted">No connector matches — use “Generic REST / JSON”.</p>}
    </>
  );
}
