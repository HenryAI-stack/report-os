import React, { useCallback, useEffect, useRef, useState } from 'react';
import { loadSnapshot, runCollect } from '../lib/store.js';
import { periodHint, periodText } from '../lib/periods.js';
import { STATUS_META, templateById } from '../lib/kpis.js';
import { logoFor } from '../lib/logos.js';
import { connectorById } from '../lib/catalog.js';
import { CollapsibleSection, Confirm } from './ui.jsx';
import { KpiChart } from './Charts.jsx';
import {
  DndContext, closestCenter, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, DragOverlay,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import KpiModal from './KpiModal.jsx';
import SnapshotModal from './SnapshotModal.jsx';
import SlidesModal from './SlidesModal.jsx';

const RUN_TEXT = {
  dispatching: 'Starting calculation on GitHub Actions…',
  queued: 'Waiting for a GitHub runner…',
  in_progress: 'Reading the sources and calculating…',
  reading: 'Loading the results…',
};

const OPEN_KEY = (id) => `report-os:kpi-open:${id}`;
function readOpen(projectId) {
  try { return JSON.parse(localStorage.getItem(OPEN_KEY(projectId)) || '[]'); } catch { return []; }
}
function writeOpen(projectId, ids) {
  try { localStorage.setItem(OPEN_KEY(projectId), JSON.stringify(ids)); } catch { /* storage unavailable */ }
}

const VIEW_KEY = (id) => `report-os:kpi-view:${id}`;
function readView(projectId) {
  try { return localStorage.getItem(VIEW_KEY(projectId)) === 'month' ? 'month' : 'week'; } catch { return 'week'; }
}
function writeView(projectId, v) {
  try { localStorage.setItem(VIEW_KEY(projectId), v); } catch { /* storage unavailable */ }
}

// Lock: tiles can't be dragged (handy on a phone, where a long press would start a drag).
// Saved with the project (kpiOrderLocked), so every browser and device shows the same setting.

const LockIcon = ({ locked }) => (
  <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <rect x="3" y="7" width="10" height="7" rx="1.6" />
    <path d={locked ? 'M5.5 7V5a2.5 2.5 0 0 1 5 0v2' : 'M5.5 7V5a2.5 2.5 0 0 1 4.9-.7'} />
  </svg>
);

// Star: marks a KPI for the PowerPoint slides. Saved with the KPI definition (starred: true), so it shows on every device.
const StarIcon = ({ on }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
    <path d="M8 1.6l1.95 3.95 4.36.63-3.15 3.08.74 4.34L8 11.55 4.1 13.6l.74-4.34L1.69 6.18l4.36-.63L8 1.6z" />
  </svg>
);

/** Per-center split of a KPI value (sn-mi-year): the center's flag — same source as PeopleOS (flagcdn by country code) — and its count. */
const flagSrc = (code) => `https://flagcdn.com/40x30/${String(code).toLowerCase()}.png`;
function SplitRow({ split, full = false }) {
  return (
    <span className={`kpi-split${full ? ' full' : ''}`} aria-label={split.map((x) => `${x.label} ${x.value}`).join(', ')}>
      {split.map((x) => (
        <span key={x.key} className="kpi-split-item" title={`${x.label}: ${x.value}`}>
          {x.flag ? <img className="kpi-flag" src={flagSrc(x.flag)} alt={x.label} width="20" height="15" loading="lazy" /> : <span className="kpi-split-none">{x.label}</span>}
          {full && x.flag && <span className="kpi-split-label">{x.label}</span>}
          <strong>{x.value}</strong>
        </span>
      ))}
    </span>
  );
}

// ---------- OPS center links (year counters): place people by name in an OPS center ----------
const nameKey = (n) => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ,]/g, ' ').replace(/\s+/g, ' ').trim()
  .replace(/^([^,]+),\s*(.+)$/, '$2 $1');
function OpsLinks({ linking, links, onSave }) {
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [center, setCenter] = useState('');
  const centers = linking.centers || [];
  const centerOf = (v) => centers.find((c) => [c.id, c.label, c.flag].some((x) => x && String(x).toLowerCase() === String(v || '').toLowerCase()));
  const linked = new Set(links.map((l) => nameKey(l.name)));
  const applied = new Set((linking.links || []).map((l) => `${nameKey(l.name)}|${l.center}`));
  const pending = links.some((l) => !applied.has(`${nameKey(l.name)}|${centerOf(l.center)?.id}`)) || (linking.links || []).length !== links.length;
  const unmatched = (linking.unmatched || []).filter((u) => !u.name || !linked.has(nameKey(u.name)));
  const save = async (next, msg) => {
    setBusy(true);
    try { await onSave(next, msg); } finally { setBusy(false); }
  };
  const add = (n, c) => {
    const nm = String(n || '').trim();
    if (!nm || !c) return;
    const label = centerOf(c)?.label || c;
    save([...links.filter((l) => nameKey(l.name) !== nameKey(nm)), { name: nm, center: c }], `${nm} → ${label} — recounting`);
  };
  const Flag = ({ c }) => (c?.flag ? <img className="kpi-flag" src={flagSrc(c.flag)} alt="" width="20" height="15" loading="lazy" /> : null);
  return (
    <div className="kpi-links">
      <h4>OPS center links</h4>
      <p className="muted small">People who aren’t in PeopleOS can be placed in an OPS center by the name ServiceNow shows. A link wins over PeopleOS and counts for both year counters{linking.linkedCount ? ` — ${linking.linkedCount} counted through a link here` : ''}.</p>
      {unmatched.length > 0 && (
        <div className="links-block">
          <div className="small links-sub">Not matched — who decided</div>
          <ul className="links-rows">
            {unmatched.map((u) => (
              <li key={u.name || '—'}>
                <span className="links-name">{u.name || <span className="muted">no name in ServiceNow</span>}</span>
                <span className="muted small links-count">{u.count}×</span>
                {u.name && (
                  <select className="input sm" value="" disabled={busy} aria-label={`Link ${u.name} to an OPS center`} onChange={(e) => add(u.name, e.target.value)}>
                    <option value="">Link to…</option>
                    {centers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {links.length > 0 && (
        <div className="links-block">
          <div className="small links-sub">Links</div>
          <ul className="links-rows">
            {links.map((l) => {
              const c = centerOf(l.center);
              return (
                <li key={l.name}>
                  <span className="links-name">{l.name}</span>
                  <span className="links-center"><Flag c={c} />{c?.label || `${l.center} (unknown center)`}</span>
                  <button className="btn ghost sm danger-text" disabled={busy} aria-label={`Remove the link for ${l.name}`}
                    onClick={() => save(links.filter((x) => x !== l), `Link for ${l.name} removed — recounting`)}>Remove</button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <form className="links-add" onSubmit={(e) => { e.preventDefault(); add(name, center); setName(''); setCenter(''); }}>
        <input className="input sm" placeholder="Name as in ServiceNow" value={name} onChange={(e) => setName(e.target.value)} disabled={busy} aria-label="Name" />
        <select className="input sm" value={center} onChange={(e) => setCenter(e.target.value)} disabled={busy} aria-label="OPS center">
          <option value="">OPS center…</option>
          {centers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <button className="btn sm" type="submit" disabled={busy || !name.trim() || !center}>Add link</button>
      </form>
      {busy ? <p className="small muted"><span className="spinner sm" /> Saving…</p>
        : pending && <p className="small notice warn">Links changed since the last calculation — the counts update with the next one (↻ Refresh data).</p>}
    </div>
  );
}

function StarButton({ kpi, on, onToggle, className = '' }) {
  return (
    <button
      type="button"
      className={`kpi-star ${on ? 'is-on' : ''} ${className}`}
      aria-pressed={on}
      aria-label={on ? `${kpi.name}: starred for the slides — remove the star` : `Star ${kpi.name} for the slides`}
      title={on ? 'Starred — on the PowerPoint slides (click to remove)' : 'Star this KPI to put it on the PowerPoint slides'}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => { e.stopPropagation(); onToggle(); }}
    >
      <StarIcon on={on} />
    </button>
  );
}

const withStar = (k, on) => {
  const { starred, ...rest } = k;
  return on ? { ...rest, starred: true } : rest;
};

const fmtWhen = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const sameDefinition = (k, r) => r && r.template === k.template && r.apiId === k.apiId && JSON.stringify(r.options || {}) === JSON.stringify(k.options || {});

export default function KpiSection({ project, api }) {
  const [snap, setSnap] = useState({ loading: true, data: null });
  const connOf = (k) => {
    const a = (project.apis || []).find((x) => x.id === k.apiId);
    return a ? { type: a.type, name: a.name || connectorById(a.type)?.name || a.type } : null;
  };
  const [run, setRun] = useState(null); // { state, started } | { error, runUrl }
  const [modal, setModal] = useState(null); // 'new' | kpi
  const [removing, setRemoving] = useState(null);
  const [snapshots, setSnapshots] = useState(false);
  const [slides, setSlides] = useState(false);
  const [open, setOpen] = useState(() => readOpen(project.id));
  const [view, setView] = useState(() => readView(project.id));
  const [lockPending, setLockPending] = useState(null); // shown right away while the project is being saved
  const locked = lockPending ?? !!project.kpiOrderLocked;
  const toggleLock = async () => {
    const next = !locked;
    setLockPending(next);
    try {
      await api.save({ ...latest.current, kpiOrderLocked: next }, next ? 'KPI order locked on all devices' : 'KPI order unlocked on all devices');
    } catch { /* the app shows the error; the button falls back to the saved state */ }
    setLockPending(null);
  };
  const alive = useRef(true);
  const latest = useRef(project);
  latest.current = project;
  useEffect(() => () => { alive.current = false; }, []);

  useEffect(() => { setOpen(readOpen(project.id)); setView(readView(project.id)); }, [project.id]);

  // Stars: shown at once, saved together a moment after the last click (quick taps on several tiles = one save).
  const [starOverride, setStarOverride] = useState({}); // kpi id → starred, until the saved project says the same
  const overrideRef = useRef(starOverride);
  overrideRef.current = starOverride;
  const starTimer = useRef(null);
  const starSaving = useRef(false);
  const isStarred = (k) => (k.id in starOverride ? starOverride[k.id] : !!k.starred);
  const flushStars = useCallback(async () => {
    starTimer.current = null;
    if (starSaving.current) { starTimer.current = setTimeout(flushStars, 400); return; }
    const p = latest.current;
    const pending = Object.entries(overrideRef.current).filter(([id, on]) => {
      const k = (p.kpis || []).find((x) => x.id === id);
      return k && !!k.starred !== on;
    });
    if (!pending.length) { setStarOverride({}); return; }
    const want = Object.fromEntries(pending);
    starSaving.current = true;
    try {
      await api.save({ ...p, kpis: p.kpis.map((k) => (k.id in want ? withStar(k, want[k.id]) : k)) }, null);
    } catch {
      // the app shows the error; the stars fall back to the saved state
      setStarOverride((cur) => Object.fromEntries(Object.entries(cur).filter(([id, on]) => want[id] !== on)));
    }
    starSaving.current = false;
  }, [api]);
  const toggleStar = (k) => {
    const next = !isStarred(k);
    setStarOverride((cur) => ({ ...cur, [k.id]: next }));
    clearTimeout(starTimer.current);
    starTimer.current = setTimeout(flushStars, 600);
  };
  // saved → drop the overrides the project now matches
  useEffect(() => {
    setStarOverride((cur) => {
      const ids = Object.keys(cur);
      const keep = ids.filter((id) => { const k = (project.kpis || []).find((x) => x.id === id); return k && !!k.starred !== cur[id]; });
      return keep.length === ids.length ? cur : Object.fromEntries(keep.map((id) => [id, cur[id]]));
    });
  }, [project.kpis]);
  useEffect(() => { setStarOverride({}); }, [project.id]);
  // leaving the page right after a click still saves it
  useEffect(() => () => { if (starTimer.current) { clearTimeout(starTimer.current); flushStars(); } }, [flushStars]);
  const chooseView = (v) => { setView(v); writeView(project.id, v); };
  const toggle = (id) => setOpen((cur) => {
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    writeOpen(project.id, next);
    return next;
  });
  const setAll = (ids) => { writeOpen(project.id, ids); setOpen(ids); };

  useEffect(() => {
    let cancel = false;
    setSnap({ loading: true, data: null });
    loadSnapshot(project.id)
      .then((data) => !cancel && setSnap({ loading: false, data }))
      .catch((e) => !cancel && setSnap({ loading: false, data: null, error: e.message }));
    return () => { cancel = true; };
  }, [project.id]);

  const refresh = useCallback(async (p = latest.current) => {
    if (!p.kpis?.length) return;
    setRun({ state: 'dispatching', started: Date.now() });
    try {
      const data = await runCollect(p, (state) => alive.current && setRun((r) => ({ ...r, state })));
      if (!alive.current) return;
      setSnap({ loading: false, data });
      setRun(null);
      const errors = data.kpis.filter((k) => k.status === 'error').length;
      api.toast(errors ? `KPIs updated — ${errors} with errors` : 'KPIs updated', errors ? 'error' : 'ok');
    } catch (e) {
      if (alive.current) setRun({ error: e.message, runUrl: e.runUrl });
    }
  }, [api]);

  // OPS center links (project field, used by the year counters): save, then recount
  const saveLinks = useCallback(async (links, msg) => {
    const p = await api.save({ ...latest.current, opsLinks: links }, msg);
    if (p) refresh(p);
  }, [api, refresh]);

  // Manual order: shown immediately, saved to the project file (same order on every device).
  const [localOrder, setLocalOrder] = useState(null);
  const [dragId, setDragId] = useState(null);
  const savedOrder = (project.kpis || []).map((k) => k.id).join('|');
  useEffect(() => { setLocalOrder(null); }, [savedOrder]);
  const kpis = localOrder
    ? localOrder.map((id) => (project.kpis || []).find((k) => k.id === id)).filter(Boolean)
    : project.kpis || [];
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = async ({ active, over }) => {
    setDragId(null);
    if (!over || active.id === over.id) return;
    const ids = kpis.map((k) => k.id);
    const next = arrayMove(ids, ids.indexOf(active.id), ids.indexOf(over.id));
    setLocalOrder(next);
    const p = latest.current;
    try {
      await api.save({ ...p, kpis: next.map((id) => p.kpis.find((k) => k.id === id)).filter(Boolean) }, null);
    } catch {
      setLocalOrder(null); // save failed — back to the stored order (the error toast explains)
    }
  };
  const results = new Map((snap.data?.kpis || []).map((r) => [r.id, r]));
  const running = run && !run.error;
  const starredKpis = kpis.filter(isStarred);

  return (
    <>
      <CollapsibleSection
        projectId={project.id}
        id="kpis"
        title="KPIs & charts"
        count={kpis.length}
        actions={
          <>
            {!!kpis.length && (
              <div className="segmented" role="group" aria-label="Show values per">
                {[['week', 'Weekly'], ['month', 'Monthly']].map(([v, label]) => (
                  <button key={v} className={view === v ? 'on' : ''} aria-pressed={view === v} onClick={() => chooseView(v)}>{label}</button>
                ))}
              </div>
            )}
            {kpis.length > 1 && (
              <button
                className={`btn icon-only lock-btn ${locked ? 'is-on' : ''}`}
                onClick={toggleLock}
                disabled={lockPending !== null}
                aria-pressed={locked}
                aria-label={locked ? 'KPI order locked — unlock to drag tiles' : 'Lock the KPI order (no dragging)'}
                title={locked ? 'Order locked — click to allow dragging tiles again' : 'Lock the order so tiles can’t be moved'}
              >
                <LockIcon locked={locked} />
              </button>
            )}
            {kpis.length > 1 && (
              open.length < kpis.length
                ? <button className="btn ghost" onClick={() => setAll(kpis.map((k) => k.id))}>Expand all</button>
                : <button className="btn ghost" onClick={() => setAll([])}>Collapse all</button>
            )}
            {!!kpis.length && (
              <button className="btn" onClick={() => setSnapshots(true)} disabled={running} title="Save all KPI values now, or compare them with an earlier snapshot">
                Snapshots
              </button>
            )}
            {!!kpis.length && (
              <button className="btn" onClick={() => setSlides(true)} disabled={running || snap.loading} title="PowerPoint slides of the starred KPIs: overview + one slide per KPI">
                Slides{starredKpis.length > 0 && <span className="star-count" aria-label={`, ${starredKpis.length} starred`}><StarIcon on /> {starredKpis.length}</span>}
              </button>
            )}
            {!!kpis.length && (
              <button className="btn" onClick={() => refresh()} disabled={running} title="Recalculate all KPIs from the live data">
                {running ? 'Refreshing…' : '↻ Refresh data'}
              </button>
            )}
            <button className="btn primary" onClick={() => setModal('new')}>+ Add KPI</button>
          </>
        }
      >
        {snap.data && !running && (
          <p className="small muted kpi-updated">
            Calculated {fmtWhen(snap.data.generatedAt)} {snap.data.trigger === 'schedule' ? '(daily run)' : ''} · recalculated daily at 06:17 (Warsaw) for active projects
          </p>
        )}
        {running && (
          <div className="test-box running kpi-run">
            <span className="spinner sm" /> <span>{RUN_TEXT[run.state] || 'Working…'}</span>
            <span className="muted small push">usually under a minute</span>
          </div>
        )}
        {run?.error && (
          <div className="test-box bad kpi-run">
            <div className="test-head"><span className="test-icon">✕</span><strong>Refresh failed</strong></div>
            <p className="small">{run.error}</p>
            {run.runUrl && <a className="small" href={run.runUrl} target="_blank" rel="noreferrer">Open the run on GitHub ↗</a>}
          </div>
        )}

        {!kpis.length ? (
          <div className="empty small-empty">
            <p className="muted">No KPIs yet. Add one to measure something from this project’s connections.</p>
            <button className="btn" onClick={() => setModal('new')}>Add the first KPI</button>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={({ active }) => setDragId(active.id)}
            onDragCancel={() => setDragId(null)}
            onDragEnd={onDragEnd}
            accessibility={{
              screenReaderInstructions: { draggable: 'To move a KPI, press Space, use the arrow keys, then press Space again to drop it or Escape to cancel.' },
            }}
          >
            <SortableContext items={kpis.map((k) => k.id)} strategy={rectSortingStrategy}>
              <div className="kpi-list">
                {kpis.map((k) => (
                  <SortableKpi
                    key={k.id}
                    kpi={k}
                    conn={connOf(k)}
                    result={results.get(k.id)}
                    stale={results.has(k.id) && !sameDefinition(k, results.get(k.id))}
                    loading={snap.loading}
                    dim={running}
                    locked={locked}
                    starred={isStarred(k)}
                    onStar={() => toggleStar(k)}
                    open={open.includes(k.id)}
                    view={view}
                    onToggle={() => toggle(k.id)}
                    onEdit={() => setModal(k)}
                    onRemove={() => setRemoving(k)}
                    opsLinks={project.opsLinks || []}
                    onSaveLinks={saveLinks}
                  />
                ))}
              </div>
            </SortableContext>
            <DragOverlay dropAnimation={{ duration: 160, easing: 'ease-out' }}>
              {dragId ? (() => {
                const k = kpis.find((x) => x.id === dragId);
                return k ? <div className="kpi-drag-ghost"><KpiTile kpi={k} conn={connOf(k)} result={results.get(k.id)} view={view} starred={isStarred(k)} /></div> : null;
              })() : null}
            </DragOverlay>
          </DndContext>
        )}
      </CollapsibleSection>

      {modal && (
        <KpiModal
          project={project}
          existing={modal === 'new' ? null : modal}
          api={api}
          onClose={() => setModal(null)}
          onSaved={(p) => refresh(p)}
        />
      )}
      {snapshots && (
        <SnapshotModal
          project={project}
          latest={snap.data}
          view={view}
          conns={Object.fromEntries(kpis.map((k) => [k.id, connOf(k)]))}
          api={api}
          onClose={() => setSnapshots(false)}
        />
      )}
      {slides && (
        <SlidesModal
          project={project}
          items={starredKpis.map((k) => ({ kpi: k, result: results.get(k.id) || null, conn: connOf(k) }))}
          latest={snap.data}
          view={view}
          api={api}
          onClose={() => setSlides(false)}
        />
      )}
      {removing && (
        <Confirm
          title={`Remove “${removing.name}”?`}
          text="The KPI definition is removed from this project. Earlier snapshots stay in report-os-data."
          confirmLabel="Remove"
          onConfirm={() => api.save({ ...latest.current, kpis: kpis.filter((x) => x.id !== removing.id) }, `Removed “${removing.name}”`)}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}

const fmtValue = (h) => (h?.value == null ? '—' : `${h.value}`);
const fmtUnit = (h) => (!h?.unit ? '' : h.unit === '%' ? '%' : ` ${h.unit}`);

const pickView = (result, view) => (result?.views ? { ...result, ...result.views[view] } : result);

function ConnLogo({ conn }) {
  const src = conn && logoFor(conn.type);
  if (!src) return null;
  return <img className="kpi-logo" src={src} alt="" title={conn.name} width="18" height="18" />;
}

function KpiTile({ kpi, conn, result: raw, view, stale, loading, dim, onToggle, grip, starred, onStar }) {
  const result = pickView(raw, view);
  const st = result ? STATUS_META[result.status] || STATUS_META.none : null;
  const h = result?.headline;
  return (
    <article className={`card kpi-card kpi-tile status-${result?.status || 'none'} ${dim ? 'is-dim' : ''} ${starred ? 'is-starred' : ''}`}>
      {grip}
      {onStar ? <StarButton kpi={kpi} on={!!starred} onToggle={onStar} /> : starred && <span className="kpi-star is-on" aria-hidden="true"><StarIcon on /></span>}
      <button className="kpi-tile-btn" onClick={onToggle} aria-expanded="false" aria-label={`${kpi.name}${conn ? ` (${conn.name})` : ''}${starred ? ', starred' : ''}: ${h ? `${fmtValue(h)}${fmtUnit(h)}` : 'not calculated'}${h?.secondary ? `, ${fmtValue(h.secondary)} ${h.secondary.label}` : ''}${st ? `, ${st.label}` : ''}. Show details`}>
        <span className="kpi-tile-top">
          <span className="kpi-tile-name"><ConnLogo conn={conn} />{kpi.name}</span>
        </span>
        {!result ? (
          <span className="muted small">{loading ? 'Loading…' : 'Not calculated yet'}</span>
        ) : result.status === 'error' ? (
          <span className="error-text small">Error — open for details</span>
        ) : (
          <>
            <span className="kpi-tile-figure">
              <span className="kpi-tile-value">{fmtValue(h)}</span>
              <span className="kpi-unit">{fmtUnit(h).trim()}</span>
            </span>
            <span className="kpi-tile-sub" title={result.range ? `${periodText(result.range)} — ${periodHint(result.range)}` : undefined}>
              {result.range ? periodText(result.range) : raw?.views && (!h?.label || /this (week|month)/.test(h.label)) ? (view === 'week' ? 'this week' : 'this month') : h?.label}
            </span>
            {h?.secondary && <span className="kpi-tile-second"><strong>{fmtValue(h.secondary)}</strong> {h.secondary.label}</span>}
            {h?.split?.length > 0 && <SplitRow split={h.split} />}
            <span className="kpi-tile-meta">
              <span className={`pill ${st.cls}`}><span aria-hidden="true">{st.icon}</span>&nbsp;{st.label}</span>
              <DeltaBadge d={h?.delta} compact />
            </span>
          </>
        )}
        {stale && <span className="small kpi-tile-stale">Settings changed — refresh</span>}
      </button>
    </article>
  );
}

function SortableKpi(props) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: props.kpi.id, disabled: props.locked });
  const style = { transform: CSS.Translate.toString(transform), transition };
  const grip = props.locked ? null : (
    <span
      ref={setActivatorNodeRef}
      className="kpi-grip"
      {...attributes}
      {...listeners}
      aria-label={`Move ${props.kpi.name}`}
      title="Drag to reorder"
      onClick={(e) => e.stopPropagation()}
    >⠿</span>
  );
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`kpi-sortable ${props.open ? 'is-open' : ''} ${isDragging ? 'is-dragging' : ''}`}
      // a collapsed tile can be dragged anywhere (a short click still opens it); an open card only by its grip; locked: neither
      {...(props.open || props.locked ? {} : listeners)}
    >
      <KpiCard {...props} grip={grip} />
    </div>
  );
}

function KpiCard(props) {
  if (!props.open) return <KpiTile {...props} />;
  return <KpiFull {...props} />;
}

function KpiFull({ kpi, conn, result: raw, view, stale, loading, dim, onToggle, onEdit, onRemove, grip, starred, onStar, opsLinks, onSaveLinks }) {
  const result = pickView(raw, view);
  const [showTable, setShowTable] = useState(kpi.chart === 'table');
  const tpl = templateById(null, kpi.template);
  const st = STATUS_META[result?.status] || STATUS_META.none;
  const h = result?.headline;

  return (
    <article className={`card kpi-card is-open ${dim ? 'is-dim' : ''}`}>
      <header className="kpi-head">
        <div className="kpi-head-left">
          {grip}
          <button className="kpi-title kpi-title-btn" onClick={onToggle} aria-expanded="true" title="Collapse">
            <h3><ConnLogo conn={conn} />{kpi.name}</h3>
            <span className="muted small">{result?.period || tpl?.description}{result?.source ? ` · ${result.source}` : ''}</span>
          </button>
        </div>
        <div className="kpi-head-right">
          {result && <span className={`pill ${st.cls}`}><span aria-hidden="true">{st.icon}</span>&nbsp;{st.label}</span>}
          {onStar && <StarButton kpi={kpi} on={!!starred} onToggle={onStar} className="in-head" />}
          <button className="btn ghost sm" onClick={onEdit}>Edit</button>
          <button className="btn ghost sm danger-text" onClick={onRemove}>Remove</button>
        </div>
      </header>

      {stale && <p className="notice warn small">Settings changed since the last calculation — use ↻ Refresh data.</p>}

      {!result ? (
        <p className="muted small kpi-empty">{loading ? 'Loading…' : 'Not calculated yet — use ↻ Refresh data.'}</p>
      ) : result.status === 'error' ? (
        <p className="error-text small">{result.error}</p>
      ) : (
        <>
          <div className="kpi-body">
            <div className="kpi-summary">
              {h && (
                <div className="kpi-figure">
                  <span className="kpi-value">{h.value ?? '—'}</span>
                  <span className="kpi-unit">{h.unit === '%' ? '%' : h.unit}</span>
                  <div className="muted small">{h.label}</div>
                  {result.range && (
                    <div className="kpi-range small">
                      <strong>{periodText(result.range)}</strong>
                      {periodHint(result.range) && <span className="muted"> — {periodHint(result.range)}</span>}
                    </div>
                  )}
                  {h.split?.length > 0 && <SplitRow split={h.split} full />}
                  <DeltaBadge d={h.delta} />
                </div>
              )}
              <dl className="kpi-facts">
                {(result.facts || []).map((f) => (
                  <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>
                ))}
              </dl>
            </div>
            {kpi.chart !== 'table' && (
              <div className="kpi-chart">
                {result.chart?.title && <h4 className="kpi-chart-title">{result.chart.title}</h4>}
                <KpiChart chart={result.chart} />
                {/* a second chart under the first (the year counters: share by OPS center as a pie) */}
                {result.pie && <div className="kpi-chart-below"><KpiChart chart={result.pie} /></div>}
              </div>
            )}
          </div>

          {result.linking && onSaveLinks && <OpsLinks linking={result.linking} links={opsLinks || []} onSave={onSaveLinks} />}

          {result.trend && (
            <div className="kpi-trend">
              <h4>{result.trend.title}</h4>
              <KpiChart chart={result.trend.chart} />
              {result.trend.note && <p className="muted small">{result.trend.note}</p>}
            </div>
          )}

          {result.extra && (
            <div className="kpi-extra">
              <h4>{result.extra.title}</h4>
              {result.extra.summary && <p className="small muted kpi-extra-summary">Reasons: {result.extra.summary}</p>}
              {result.extra.rows.length ? <DataTable columns={result.extra.columns} rows={result.extra.rows} /> : <p className="muted small">{result.extra.empty}</p>}
            </div>
          )}
          {/* further lists under the first (sn-mi-month: the candidates neither in the table nor rejected) */}
          {(result.extras || []).filter((x) => x?.rows?.length).map((x) => (
            <div className="kpi-extra" key={x.title}>
              <h4>{x.title}</h4>
              <DataTable columns={x.columns} rows={x.rows} />
            </div>
          ))}

          <div className="kpi-foot">
            {/* only when there is a table behind it (sn-mi-month shows its incident table open, above) */}
            {(result.table || result.trend?.table) && (
              <button className="btn ghost sm" onClick={() => setShowTable((v) => !v)} aria-expanded={showTable}>
                {showTable ? 'Hide table' : 'Show table'}
              </button>
            )}
            {(result.notes || []).length > 0 && <span className="muted small">{result.notes.join(' ')}</span>}
          </div>
          {showTable && result.table && <DataTable columns={result.table.columns} rows={result.table.rows} />}
          {showTable && result.trend?.table && (
            <>
              <h4 className="kpi-table-title">{result.trend.title}</h4>
              <DataTable columns={result.trend.table.columns} rows={result.trend.table.rows} />
            </>
          )}
        </>
      )}
    </article>
  );
}

function DeltaBadge({ d, compact }) {
  if (!d) return null;
  if (d.value == null) return compact ? null : <div className="kpi-delta neutral">No comparison {d.label.replace(/^vs /, 'with ')}{d.note ? ` — ${d.note}` : ''}</div>;
  const dir = d.value > 0 ? 'up' : d.value < 0 ? 'down' : 'flat';
  const tone = dir === 'flat' || !d.better ? 'neutral' : dir === d.better ? 'good' : 'bad';
  const arrow = { up: '▲', down: '▼', flat: '=' }[dir];
  const word = { good: 'better', bad: 'worse', neutral: dir === 'flat' ? 'unchanged' : 'change' }[tone];
  const unit = d.unit === 'pts' ? ' pts' : d.unit === 'h' ? ' h' : ` ${d.unit}`;
  return (
    <div className={`kpi-delta ${tone} ${compact ? 'compact' : ''}`} title={`${d.label}: previous ${d.previous}${d.unit === 'pts' ? '%' : unit}`}>
      <span aria-hidden="true">{arrow}</span> {dir === 'flat' ? '±0' : `${d.value > 0 ? '+' : ''}${d.value}`}{unit}{compact ? '' : ` ${d.label}`}
      <span className="sr-only"> ({word})</span>
    </div>
  );
}

function DataTable({ columns, rows }) {
  const numeric = columns.map((_, i) => rows.length > 0 && rows.every((r) => typeof r[i] === 'number' || /^[\d.]+%?$/.test(String(r[i]))));
  return (
    <div className="result-table-wrap">
      <table className="result-table">
        <thead><tr>{columns.map((c, i) => <th key={c} className={numeric[i] ? 'num' : ''}>{c}</th>)}</tr></thead>
        <tbody>{rows.map((r, ri) => <tr key={ri}>{r.map((c, ci) => <td key={ci} className={numeric[ci] ? 'num' : ''}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
