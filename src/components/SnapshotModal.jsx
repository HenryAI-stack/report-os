import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from './ui.jsx';
import { STATUS_META } from '../lib/kpis.js';
import { logoFor } from '../lib/logos.js';
import { addSavedSnapshot, loadSavedSnapshot, loadSavedSnapshots, removeSavedSnapshot } from '../lib/store.js';
import { buildSnapshot, compareKpi, defaultLabel, fmtChange, fmtValue } from '../lib/snapshots.js';

const fmtWhen = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const fmtDay = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '—');
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

const TONE = {
  good: { icon: '✓', word: 'better' },
  bad: { icon: '✕', word: 'worse' },
  flat: { icon: '=', word: 'unchanged' },
  neutral: { icon: '•', word: 'changed' },
  none: { icon: '–', word: 'no comparison' },
};

/** Value range of a KPI over all snapshots (incl. now), padded so dots never sit on the edge. */
function domainOf(values) {
  const vs = values.filter((v) => v != null);
  if (!vs.length) return null;
  const lo = Math.min(...vs), hi = Math.max(...vs);
  if (hi === lo) { const s = Math.abs(lo) * 0.2 || 1; return { lo, hi, dLo: lo - s, dHi: hi + s }; }
  const p = (hi - lo) * 0.08;
  return { lo, hi, dLo: lo - p, dHi: hi + p };
}

export default function SnapshotModal({ project, latest, view: initialView, conns, api, onClose }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [view, setView] = useState(initialView || 'week');
  const [baseId, setBaseId] = useState(null);
  const [targetId, setTargetId] = useState('now');
  const [fromId, setFromId] = useState(null); // trend starts here (null = first snapshot)
  const [label, setLabel] = useState(defaultLabel());
  const [saving, setSaving] = useState(false);
  const [details, setDetails] = useState(() => new Map());
  const [openRows, setOpenRows] = useState([]);
  const [showTable, setShowTable] = useState(false);
  const [confirmDel, setConfirmDel] = useState(null);
  const [autoSaving, setAutoSaving] = useState(false);
  const autoOn = !!project.autoSnapshot?.enabled;

  const toggleAuto = async () => {
    setAutoSaving(true);
    try {
      await api.save(
        { ...project, autoSnapshot: { enabled: !autoOn, weekday: 1, time: '08:00', timezone: 'Europe/Warsaw', changedAt: new Date().toISOString() } },
        autoOn ? 'Automatic snapshot switched off' : 'Automatic snapshot on — every Monday at 08:00',
      );
    } catch { /* the app shows the error */ }
    setAutoSaving(false);
  };

  const now = useMemo(() => (latest ? buildSnapshot(project, latest, { id: 'now', label: 'Now', takenAt: latest.generatedAt }) : null), [project, latest]);

  useEffect(() => {
    let cancel = false;
    loadSavedSnapshots(project)
      .then((l) => !cancel && setList(l))
      .catch((e) => !cancel && setError(e.message));
    return () => { cancel = true; };
  }, [project]);

  // Default: compare the newest snapshot taken from an earlier calculation with now.
  useEffect(() => {
    if (!list) return;
    if (baseId && list.some((s) => s.id === baseId)) return;
    const older = [...list].reverse().find((s) => s.computedAt !== latest?.generatedAt);
    setBaseId((older || list[list.length - 1])?.id || null);
  }, [list, baseId, latest]);

  const byId = (id) => (id === 'now' ? now : list?.find((s) => s.id === id) || null);
  const base = byId(baseId), target = byId(targetId);
  // Trend window: from the chosen start snapshot up to the "with" side (now or a snapshot).
  const from = (fromId && list?.find((s) => s.id === fromId)) || list?.[0] || null;
  const history = useMemo(() => {
    const saved = (list || []).filter((s) => (!from || s.takenAt >= from.takenAt) && (targetId === 'now' || !target || s.takenAt <= target.takenAt));
    return [...saved, ...(targetId === 'now' && now ? [now] : [])];
  }, [list, now, from, target, targetId]);
  const chooseBase = (id) => {
    setBaseId(id);
    const s = list?.find((x) => x.id === id);
    if (s && from && s.takenAt < from.takenAt) setFromId(s.id); // keep the compared snapshot inside the trend
  };

  // Facts are only in the full snapshot files — load the two compared ones when a row is opened.
  useEffect(() => {
    if (!openRows.length) return;
    for (const id of [baseId, targetId]) {
      if (!id || id === 'now' || details.has(id)) continue;
      setDetails((m) => new Map(m).set(id, 'loading'));
      loadSavedSnapshot(project.id, id)
        .then((s) => setDetails((m) => new Map(m).set(id, s || 'missing')))
        .catch(() => setDetails((m) => new Map(m).set(id, 'missing')));
    }
  }, [openRows, baseId, targetId, details, project.id]);
  const full = (id) => (id === 'now' ? now : details.get(id));

  const kpis = project.kpis || [];
  const rows = base && target ? kpis.map((k) => ({ k, c: compareKpi(k.id, base, target, history, view) })) : [];
  const counts = rows.reduce((acc, { c }) => ({ ...acc, [c.tone]: (acc[c.tone] || 0) + 1, [`st-${c.statusMove}`]: (acc[`st-${c.statusMove}`] || 0) + 1 }), {});

  const ageH = latest ? (Date.now() - new Date(latest.generatedAt).getTime()) / 3600000 : null;

  const save = async () => {
    setSaving(true);
    try {
      const snap = buildSnapshot(project, latest, { label });
      const next = await addSavedSnapshot(project, snap);
      setList(next);
      setDetails((m) => new Map(m).set(snap.id, snap));
      api.toast(`Snapshot “${snap.label}” saved`);
    } catch (e) {
      api.toast(`Could not save the snapshot: ${e.message}`, 'error');
    }
    setSaving(false);
  };

  const remove = async (id) => {
    try {
      const next = await removeSavedSnapshot(project, id);
      setList(next);
      if (baseId === id) setBaseId(null);
      if (targetId === id) setTargetId('now');
      api.toast('Snapshot deleted');
    } catch (e) {
      api.toast(`Could not delete the snapshot: ${e.message}`, 'error');
    }
    setConfirmDel(null);
  };

  const toggleRow = (id) => setOpenRows((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const newestFirst = [...(list || [])].reverse();
  const optLabel = (s) => `${s.label} · ${fmtDay(s.takenAt)}`;

  return (
    <Modal title="KPI snapshots" subtitle={project.name} onClose={onClose} wide="x">
      <div className="snap-take">
        <div className="snap-take-text">
          <strong>Save a snapshot now</strong>
          <span className="muted small">
            {latest
              ? <>Keeps every KPI’s weekly and monthly value, status and facts as calculated {fmtWhen(latest.generatedAt)}.</>
              : 'No values calculated yet — use ↻ Refresh data first.'}
          </span>
          {ageH != null && ageH > 20 && (
            <span className="small snap-stale">These values are {Math.round(ageH)} h old — use ↻ Refresh data first if you want today’s values.</span>
          )}
        </div>
        <div className="snap-take-form">
          <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Snapshot name" maxLength={60} />
          <button className="btn primary" onClick={save} disabled={!latest || saving || !kpis.length}>{saving ? 'Saving…' : 'Save snapshot'}</button>
        </div>
      </div>

      <label className={`switch snap-auto ${autoSaving ? 'is-disabled' : ''}`}>
        <input type="checkbox" checked={autoOn} disabled={autoSaving} onChange={toggleAuto} />
        <span className="switch-track" aria-hidden="true" />
        <span>
          <strong>Automatic weekly snapshot</strong>
          <span className="muted small block">
            {autoOn
              ? 'On — every Monday at 08:00 (Warsaw), for the week that just ended (Monday to Sunday, values and charts as of that Sunday). GitHub often starts it a few hours late.'
              : 'Off — snapshots are only saved when you press “Save snapshot”.'}
          </span>
        </span>
      </label>

      {error && <p className="error-text small">Could not load the saved snapshots: {error}</p>}
      {!list && !error && <p className="muted small"><span className="spinner sm" /> Loading snapshots…</p>}

      {list && !list.length && (
        <div className="empty small-empty snap-empty">
          <p className="muted">No snapshot saved yet. Save one when you prepare this week’s report — next time you can compare it with the values then and see the trend.</p>
        </div>
      )}

      {list && list.length > 0 && (
        <>
          <div className="snap-controls">
            <label className="snap-select">
              <span className="field-label">Compare</span>
              <select className="input" value={baseId || ''} onChange={(e) => chooseBase(e.target.value)}>
                {newestFirst.map((s) => <option key={s.id} value={s.id}>{optLabel(s)}</option>)}
              </select>
            </label>
            <label className="snap-select">
              <span className="field-label">with</span>
              <select className="input" value={targetId} onChange={(e) => setTargetId(e.target.value)}>
                {now && <option value="now">Now · calculated {fmtWhen(latest.generatedAt)}</option>}
                {newestFirst.map((s) => <option key={s.id} value={s.id}>{optLabel(s)}</option>)}
              </select>
            </label>
            <label className="snap-select">
              <span className="field-label">Trend from</span>
              <select className="input" value={from?.id || ''} onChange={(e) => setFromId(e.target.value)}>
                {(list || []).map((s, i) => <option key={s.id} value={s.id}>{i === 0 ? `All · ${optLabel(s)}` : optLabel(s)}</option>)}
              </select>
            </label>
            <div className="segmented" role="group" aria-label="Compare values per">
              {[['week', 'Weekly'], ['month', 'Monthly']].map(([v, l]) => (
                <button key={v} className={view === v ? 'on' : ''} aria-pressed={view === v} onClick={() => setView(v)}>{l}</button>
              ))}
            </div>
          </div>

          {base && target && (
            <>
              <p className="snap-summary" aria-live="polite">
                {['good', 'bad', 'flat', 'neutral', 'none'].filter((t) => counts[t]).map((t) => (
                  <span key={t} className={`snap-chip ${t}`}><span aria-hidden="true">{TONE[t].icon}</span> {counts[t]} {TONE[t].word}</span>
                ))}
                {(counts['st-better'] || counts['st-worse']) ? (
                  <span className="muted small">
                    Status: {[counts['st-better'] && `${counts['st-better']} improved`, counts['st-worse'] && `${counts['st-worse']} got worse`].filter(Boolean).join(', ')}
                  </span>
                ) : null}
              </p>

              <div className="snap-grid" role="table" aria-label={`KPIs: ${base.label} compared with ${target.label}`}>
                <div className="snap-row snap-headrow" role="row">
                  <span role="columnheader">KPI</span>
                  <span role="columnheader">{base.id === 'now' ? 'Now' : fmtDay(base.takenAt)} → {target.id === 'now' ? 'now' : fmtDay(target.takenAt)}</span>
                  <span role="columnheader" className="snap-key">
                    <span className="snap-key-line">
                      <span className="db-dot before key" aria-hidden="true" /> {fmtDay(base.takenAt)}
                      <span className="db-dot after key" aria-hidden="true" /> {target.id === 'now' ? 'now' : fmtDay(target.takenAt)}
                    </span>
                    <span className="snap-key-sub">on the range of the trend</span>
                  </span>
                  <span role="columnheader">Trend since {from ? fmtDay(from.takenAt) : '—'} ({history.length})</span>
                </div>
                {rows.map(({ k, c }) => (
                  <SnapRow
                    key={k.id}
                    kpi={k}
                    conn={conns[k.id]}
                    c={c}
                    baseId={base.id}
                    targetId={target.id}
                    onPick={chooseBase}
                    open={openRows.includes(k.id)}
                    onToggle={() => toggleRow(k.id)}
                    before={full(base.id)}
                    after={full(target.id)}
                    baseName={base.id === 'now' ? 'Now' : base.label}
                    targetName={target.id === 'now' ? 'Now' : target.label}
                    view={view}
                  />
                ))}
              </div>

              <div className="snap-foot">
                <button className="btn ghost sm" onClick={() => setShowTable((v) => !v)} aria-expanded={showTable}>{showTable ? 'Hide table' : 'Show all snapshots as a table'}</button>
                <span className="muted small">Better / worse follows each KPI’s target direction (e.g. fewer incidents, higher coverage). Click a KPI to compare its facts, or a point in a trend to compare that snapshot.</span>
              </div>
              {showTable && <HistoryTable kpis={kpis} history={history} view={view} />}
            </>
          )}

          <details className="snap-saved">
            <summary>Saved snapshots <span className="count">{list.length}</span></summary>
            <ul>
              {newestFirst.map((s) => (
                <li key={s.id}>
                  <div>
                    <strong>{s.label}{s.auto && <span className="snap-auto-badge">automatic</span>}</strong>
                    <span className="muted small">saved {fmtWhen(s.takenAt)} · values from {fmtWhen(s.computedAt)} · {s.kpis.length} KPIs</span>
                  </div>
                  <div className="snap-saved-actions">
                    <button className="btn ghost sm" onClick={() => { chooseBase(s.id); setTargetId('now'); }}>Compare with now</button>
                    {confirmDel === s.id ? (
                      <>
                        <button className="btn danger sm" onClick={() => remove(s.id)}>Delete for good</button>
                        <button className="btn ghost sm" onClick={() => setConfirmDel(null)}>Keep</button>
                      </>
                    ) : (
                      <button className="btn ghost sm danger-text" onClick={() => setConfirmDel(s.id)}>Delete</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </Modal>
  );
}

function StatusPill({ status }) {
  const st = STATUS_META[status] || STATUS_META.none;
  return <span className={`pill ${st.cls}`}><span aria-hidden="true">{st.icon}</span>&nbsp;{st.label}</span>;
}

function SnapRow({ kpi, conn, c, baseId, targetId, onPick, open, onToggle, before, after, baseName, targetName, view }) {
  const tone = TONE[c.tone];
  const logo = conn && logoFor(conn.type);
  const why = c.tone === 'none'
    ? (!c.before ? 'not in this snapshot' : !c.after ? 'no value' : c.before.status === 'error' || c.after?.status === 'error' ? 'error in one of them' : 'no number to compare')
    : '';
  return (
    <div className={`snap-rowwrap ${open ? 'is-open' : ''}`} role="rowgroup">
      <div className="snap-row" role="row">
        <span role="cell" className="snap-name">
          <button className="snap-name-btn" onClick={onToggle} aria-expanded={open}>
            <span className={`kpi-chevron ${open ? 'open' : ''}`} aria-hidden="true">▾</span>
            {logo && <img className="kpi-logo" src={logo} alt="" width="16" height="16" />}
            <span>{kpi.name}</span>
          </button>
          <span className="snap-status">
            {c.before && <StatusPill status={c.before.status} />}
            {c.before && c.after && c.before.status !== c.after.status && <><span className="muted" aria-label="changed to">→</span><StatusPill status={c.after.status} /></>}
            {!c.before && c.after && <StatusPill status={c.after.status} />}
          </span>
        </span>
        <span role="cell" className="snap-values">
          <span className="snap-fig" title={`${c.before ? fmtValue(c.before.value, c.before.unit) : '—'} → ${c.after ? fmtValue(c.after.value, c.after.unit) : '—'}`}>
            <span className="muted">{c.before ? fmtValue(c.before.value, c.before.unit) : '—'}</span>
            <span className="muted" aria-label="to"> → </span>
            <strong>{c.after ? fmtValue(c.after.value, c.after.unit) : '—'}</strong>
          </span>
          <span className={`snap-change ${c.tone}`} title={`${c.diff != null && c.diff !== 0 ? `${fmtChange(c)} · ` : ''}${c.tone === 'neutral' ? 'no target direction' : tone.word}${why ? ` — ${why}` : ''}`}>
            <span aria-hidden="true">{tone.icon}</span> {c.diff != null && c.diff !== 0 ? `${fmtChange(c)} · ` : ''}{c.tone === 'neutral' ? 'no target direction' : tone.word}{why ? ` — ${why}` : ''}
          </span>
        </span>
        <span role="cell"><Dumbbell c={c} /></span>
        <span role="cell"><Spark c={c} baseId={baseId} targetId={targetId} onPick={onPick} /></span>
      </div>
      {open && <FactsDiff kpiId={kpi.id} view={view} before={before} after={after} baseName={baseName} targetName={targetName} />}
    </div>
  );
}

/** Before → after on the KPI's own scale: the range of all its snapshot values (units differ between KPIs). */
function Dumbbell({ c }) {
  const b = num(c.before?.value), a = num(c.after?.value);
  const d = domainOf([...c.series.map((p) => p.value), a, b]);
  if (!d || (a == null && b == null)) return <span className="muted small">—</span>;
  const unit = c.after?.unit ?? c.before?.unit ?? '';
  const x = (v) => ((v - d.dLo) / (d.dHi - d.dLo)) * 100;
  const label = `${b != null ? `Snapshot ${fmtValue(b, unit)}` : 'No snapshot value'}, ${a != null ? `now ${fmtValue(a, unit)}` : 'no value now'}; all snapshots range from ${fmtValue(d.lo, unit)} to ${fmtValue(d.hi, unit)}`;
  return (
    <div className="db" role="img" aria-label={label}>
      <div className="db-plot">
        <div className="db-track" />
        {a != null && b != null && a !== b && <div className="db-link" style={{ left: `${Math.min(x(a), x(b))}%`, width: `${Math.abs(x(a) - x(b))}%` }} />}
        {b != null && <span className="db-dot before" style={{ left: `${x(b)}%` }} title={`Snapshot: ${fmtValue(b, unit)}`} />}
        {a != null && <span className="db-dot after" style={{ left: `${x(a)}%` }} title={`${fmtValue(a, unit)}`} />}
      </div>
      <div className="db-scale"><span title={fmtValue(d.lo, unit)}>{fmtValue(d.lo, unit)}</span><span title={fmtValue(d.hi, unit)}>{fmtValue(d.hi, unit)}</span></div>
    </div>
  );
}

/** Every saved value of the KPI in time order; compared snapshot ringed, the later one filled. */
function Spark({ c, baseId, targetId, onPick }) {
  const [hover, setHover] = useState(null);
  const pts = c.series.filter((p) => p.value != null);
  if (pts.length < 2) return <span className="muted small">{pts.length ? 'one value so far' : '—'}</span>;
  const W = 136, H = 38, px = 6, py = 7;
  const d = domainOf(pts.map((p) => p.value));
  const x = (i) => px + (i * (W - 2 * px)) / (pts.length - 1);
  const y = (v) => H - py - ((v - d.dLo) / (d.dHi - d.dLo)) * (H - 2 * py);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const bi = pts.findIndex((p) => p.id === baseId), ti = pts.findIndex((p) => p.id === targetId);
  const first = pts[0], last = pts[pts.length - 1];
  const aria = `Trend over ${pts.length} values from ${fmtValue(first.value, first.unit)} (${first.label}) to ${fmtValue(last.value, last.unit)} (${last.label})`;
  const step = (W - 2 * px) / (pts.length - 1);
  return (
    <div className="spark" onPointerLeave={() => setHover(null)}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={aria}>
        <path d={path} className="spark-line" />
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={2} y2={H - 2} className="spark-cross" />}
        {bi >= 0 && <circle cx={x(bi)} cy={y(pts[bi].value)} r="4" className="spark-dot before" />}
        {ti >= 0 && <circle cx={x(ti)} cy={y(pts[ti].value)} r="4" className="spark-dot after" />}
        {hover != null && hover !== bi && hover !== ti && <circle cx={x(hover)} cy={y(pts[hover].value)} r="3.5" className="spark-dot hover" />}
        {pts.map((p, i) => (
          <rect
            key={p.id}
            x={x(i) - step / 2} y={0} width={step} height={H} fill="transparent"
            className={p.id !== 'now' ? 'spark-hit' : ''}
            onPointerEnter={() => setHover(i)}
            onClick={() => p.id !== 'now' && onPick?.(p.id)}
          />
        ))}
      </svg>
      {hover != null && (
        <div className="viz-tip spark-tip" role="status" style={{ left: Math.min(Math.max(0, x(hover) - 80), W - 100) }}>
          <div className="viz-tip-row"><strong>{fmtValue(pts[hover].value, pts[hover].unit)}</strong></div>
          <div className="viz-tip-title">{pts[hover].id === 'now' ? 'Now' : pts[hover].label} · {fmtDay(pts[hover].at)}</div>
          {pts[hover].id !== 'now' && pts[hover].id !== baseId && <div className="viz-tip-title">Click to compare this snapshot</div>}
        </div>
      )}
    </div>
  );
}

function FactsDiff({ kpiId, view, before, after, baseName, targetName }) {
  if (before === 'loading' || after === 'loading' || before === undefined || after === undefined) return <p className="muted small snap-facts">Loading details…</p>;
  const pick = (s) => (s && typeof s === 'object' ? s.kpis.find((k) => k.id === kpiId)?.[view] : null);
  const b = pick(before), a = pick(after);
  if (before === 'missing' || after === 'missing') return <p className="muted small snap-facts">The details of this snapshot could not be read.</p>;
  const rows = [];
  if (b?.label || a?.label) rows.push(['Figure', b ? `${fmtValue(b.value, b.unit)} — ${b.label}` : '—', a ? `${fmtValue(a.value, a.unit)} — ${a.label}` : '—']);
  if (b?.secondary || a?.secondary) rows.push(['Second figure', b?.secondary ? `${b.secondary.value ?? '—'} ${b.secondary.label}` : '—', a?.secondary ? `${a.secondary.value ?? '—'} ${a.secondary.label}` : '—']);
  const labels = [...new Set([...(b?.facts || []), ...(a?.facts || [])].map((f) => f.label))];
  for (const l of labels) rows.push([l, b?.facts?.find((f) => f.label === l)?.value ?? '—', a?.facts?.find((f) => f.label === l)?.value ?? '—']);
  if (b?.period || a?.period) rows.push(['Period', b?.period || '—', a?.period || '—']);
  if (!rows.length) return <p className="muted small snap-facts">No details stored for this KPI.</p>;
  return (
    <div className="result-table-wrap snap-facts">
      <table className="result-table">
        <thead><tr><th /><th>{baseName}</th><th>{targetName}</th></tr></thead>
        <tbody>
          {rows.map(([l, x, y]) => (
            <tr key={l} className={x !== y ? 'is-changed' : ''}><td className="muted">{l}</td><td>{x}</td><td>{y}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HistoryTable({ kpis, history, view }) {
  return (
    <div className="result-table-wrap snap-table">
      <table className="result-table">
        <thead>
          <tr>
            <th>KPI</th>
            {history.map((s) => <th key={s.id} className="num" title={s.label}>{s.id === 'now' ? 'Now' : fmtDay(s.takenAt)}</th>)}
          </tr>
        </thead>
        <tbody>
          {kpis.map((k) => (
            <tr key={k.id}>
              <td>{k.name}</td>
              {history.map((s) => {
                const v = s.kpis.find((x) => x.id === k.id)?.[view];
                return <td key={s.id} className="num">{v ? (v.status === 'error' ? 'error' : fmtValue(v.value, v.unit)) : '—'}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
