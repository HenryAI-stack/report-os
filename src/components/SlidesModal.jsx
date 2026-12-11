import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from './ui.jsx';
import { STATUS_META } from '../lib/kpis.js';
import { loadSavedSnapshots } from '../lib/store.js';
import { downloadKpiDeck, overviewPerSlide, trendOf } from '../lib/slides.js';

const fmtWhen = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const pickView = (r, view) => (r?.views ? (r.views[view] ? { ...r, ...r.views[view] } : null) : r);
const unit = (u) => (!u ? '' : u === '%' ? '%' : ` ${u}`);
const fmtDay = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const TREND_CLS = { good: 'trend-good', bad: 'trend-bad' };

/**
 * PowerPoint slides for the starred KPIs: overview slide first, then one slide per KPI (lib/slides.js).
 * items = [{ kpi, result, conn }] in tile order.
 */
export default function SlidesModal({ project, items, latest, view: initialView, api, onClose }) {
  const [view, setView] = useState(initialView);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ageH = latest?.generatedAt ? (Date.now() - new Date(latest.generatedAt).getTime()) / 3600000 : null;

  // trend barometer: against a saved snapshot — default the newest one taken from an earlier calculation (as in Snapshots)
  const [snaps, setSnaps] = useState(null);
  const [snapErr, setSnapErr] = useState('');
  const [baseId, setBaseId] = useState(null); // null = not chosen yet, '' = no barometer
  useEffect(() => {
    let cancel = false;
    loadSavedSnapshots(project)
      .then((l) => !cancel && setSnaps(l))
      .catch((e) => { if (!cancel) { setSnaps([]); setSnapErr(e.message); } });
    return () => { cancel = true; };
  }, [project]);
  useEffect(() => {
    if (!snaps || baseId !== null) return;
    const older = [...snaps].reverse().find((x) => x.computedAt !== latest?.generatedAt);
    setBaseId((older || snaps[snaps.length - 1])?.id || '');
  }, [snaps, baseId, latest]);
  const base = (baseId && snaps?.find((x) => x.id === baseId)) || null;
  const trends = useMemo(() => new Map(items.map((it) => [it.kpi.id, trendOf(it.kpi.id, view, it.result, base)])), [items, view, base]);
  const ovSlides = Math.ceil(items.length / overviewPerSlide(!!base));

  const build = async () => {
    setErr('');
    setBusy(true);
    try {
      const fileName = await downloadKpiDeck({ project, items, view, generatedAt: latest?.generatedAt || null, trendBase: base });
      api.toast(`Slides downloaded — ${fileName}`);
      onClose();
    } catch (e) {
      setErr(`The slides couldn’t be built: ${e.message}`);
      setBusy(false);
    }
  };

  if (!items.length) {
    return (
      <Modal title="PowerPoint slides" onClose={onClose} footer={<button className="btn primary" onClick={onClose}>OK</button>}>
        <p>No KPI is starred yet.</p>
        <p className="muted small">
          Tap the <span className="star-inline" aria-hidden="true">☆</span> on a KPI tile to star it. The slides then show an overview of all starred KPIs
          first and one slide with the details of each of them — in the order of the tiles.
        </p>
      </Modal>
    );
  }

  return (
    <Modal
      title="PowerPoint slides"
      subtitle={`Overview first, then one slide per starred KPI — ${items.length + ovSlides} slides, charts editable in PowerPoint.`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" onClick={build} disabled={busy || snaps === null}>{busy ? 'Building…' : 'Download .pptx'}</button>
        </>
      }
    >
      <div className="slides-opts">
        <div className="segmented" role="group" aria-label="Values per">
          {[['week', 'Weekly'], ['month', 'Monthly']].map(([v, label]) => (
            <button key={v} className={view === v ? 'on' : ''} aria-pressed={view === v} onClick={() => setView(v)}>{label}</button>
          ))}
        </div>
        <span className="muted small">
          {latest?.generatedAt ? `Values calculated ${fmtWhen(latest.generatedAt)}` : 'No values calculated yet'}
        </span>
      </div>
      <label className="slides-trend">
        <span className="field-label">Trend barometer vs</span>
        <select className="input" value={baseId || ''} onChange={(e) => setBaseId(e.target.value)} disabled={!snaps?.length}>
          {snaps === null && <option value="">Loading snapshots…</option>}
          {[...(snaps || [])].reverse().map((x) => <option key={x.id} value={x.id}>{x.label} · {fmtDay(x.takenAt)}</option>)}
          {snaps !== null && <option value="">{snaps.length ? 'No barometer' : 'No snapshot saved yet — no barometer'}</option>}
        </select>
      </label>
      {snapErr && <p className="error-text small">Snapshots couldn’t be loaded: {snapErr}</p>}
      {ageH != null && ageH > 20 && (
        <p className="notice warn small">These values are {Math.round(ageH)} hours old — use ↻ Refresh data first if the slides should show today’s numbers.</p>
      )}

      <ol className="slides-list">
        <li className="slides-row is-overview">
          <span className="slides-no">1</span>
          <span className="slides-name">KPI overview<span className="muted small"> · {items.length} KPI{items.length > 1 ? 's' : ''}{ovSlides > 1 ? ` on ${ovSlides} slides` : ''}</span></span>
        </li>
        {items.map(({ kpi, result }, i) => {
          const r = pickView(result, view);
          const st = r ? STATUS_META[r.status] || STATUS_META.none : null;
          const h = r?.headline;
          const t = trends.get(kpi.id);
          return (
            <li key={kpi.id} className="slides-row">
              <span className="slides-no">{i + 1 + ovSlides}</span>
              <span className="slides-name">{kpi.name}</span>
              <span className="slides-val">
                {!r ? <span className="muted small">not calculated yet</span>
                  : r.status === 'error' ? <span className="error-text small">error</span>
                  : <>
                    <strong>{h?.value ?? '—'}{unit(h?.unit)}</strong>
                    <span className={`pill ${st.cls}`}><span aria-hidden="true">{st.icon}</span>&nbsp;{st.label}</span>
                    {t && (t.missing
                      ? <span className="muted small" title={`Not in ${base.label}`}>no trend</span>
                      : <span className={`slides-trend-val small ${TREND_CLS[t.tone] || ''}`} title={`${t.full} vs ${base.label}`}>{t.short} · {t.word}</span>)}
                  </>}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="muted small">
        Order = order of the tiles. {base ? 'The barometer on every KPI shows the value now against the chosen snapshot: left worse, middle steady, right better (blue dial: KPI without a target direction, left falling, right rising). ' : ''}
        Facts that don’t fit on a slide, lists and notes go into the speaker notes.
      </p>
      {err && <p className="error-text">{err}</p>}
    </Modal>
  );
}
