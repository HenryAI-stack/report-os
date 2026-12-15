import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from './ui.jsx';
import { STATUS_META } from '../lib/kpis.js';
import { loadSavedSnapshots, loadSlidesDesign, loadSnapshotResults, runWeekSnapshot } from '../lib/store.js';
import { finishedWeek, isWeekSnapshot } from '../lib/snapshots.js';
import { downloadKpiDeck, forWeek, overviewPerSlide, PREVIOUS, trendOf } from '../lib/slides.js';

const fmtWhen = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const pickView = (r, view) => (r?.views ? (r.views[view] ? { ...r, ...r.views[view] } : null) : r);
const unit = (u) => (!u ? '' : u === '%' ? '%' : ` ${u}`);
const fmtDay = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const TREND_CLS = { good: 'trend-good', bad: 'trend-bad' };
const LIVE = 'live';
const RUN_TEXT = {
  dispatching: 'Starting on GitHub Actions…',
  queued: 'Waiting for a GitHub runner…',
  in_progress: 'Reading the sources and calculating the week…',
  reading: 'Reading the result…',
};
const weekName = (s) => `${s.period.label}${s.auto ? ' · automatic' : ''}`;
// newest week first; several snapshots of the same week → the newest one first
const byWeek = (a, b) => b.asOf.localeCompare(a.asOf) || b.takenAt.localeCompare(a.takenAt);

/**
 * PowerPoint slides for the starred KPIs: overview slide first, then one slide per KPI (lib/slides.js).
 * Values: a finished week from a week snapshot (default: the newest one — the Monday snapshot of last week), or the
 * live values (latest calculation). Progress: every KPI against its previous week (default), a saved snapshot, or none.
 * items = [{ kpi, result, conn }] in tile order, result = live value.
 */
export default function SlidesModal({ project, items: liveItems, latest, view: initialView, api, onClose }) {
  const [liveView, setLiveView] = useState(initialView);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const [snaps, setSnaps] = useState(null);
  const [snapErr, setSnapErr] = useState('');
  const [sourceId, setSourceId] = useState(null); // null = not chosen yet, LIVE = latest calculation, else a week snapshot id
  const [baseId, setBaseId] = useState(PREVIOUS.id); // PREVIOUS.id | snapshot id | '' = no barometer
  const [results, setResults] = useState({}); // snapshot id → { status: 'loading' | 'ok' | 'none' | 'error', data, error }
  const [run, setRun] = useState(null); // saving last week's snapshot: { state, error }
  // slide design drawn on every slide (report-os-data config/slides-design.json); undefined = loading, null = none
  const [design, setDesign] = useState(undefined);
  const [designErr, setDesignErr] = useState('');
  useEffect(() => {
    let cancel = false;
    loadSlidesDesign()
      .then((d) => !cancel && setDesign(d))
      .catch((e) => { if (!cancel) { setDesign(null); setDesignErr(e.message); } });
    return () => { cancel = true; };
  }, []);

  const loadSnaps = () => loadSavedSnapshots(project).then((l) => { setSnaps(l); return l; });
  useEffect(() => {
    let cancel = false;
    loadSavedSnapshots(project)
      .then((l) => !cancel && setSnaps(l))
      .catch((e) => { if (!cancel) { setSnaps([]); setSnapErr(e.message); } });
    return () => { cancel = true; };
  }, [project]);

  const weeks = useMemo(() => (snaps || []).filter(isWeekSnapshot).sort(byWeek), [snaps]);
  const lastWeek = useMemo(() => finishedWeek(), []);
  const haveLastWeek = weeks.some((s) => s.asOf === lastWeek.asOf);
  useEffect(() => {
    if (snaps && sourceId === null) setSourceId(weeks[0]?.id || LIVE);
  }, [snaps, weeks, sourceId]);

  const source = sourceId && sourceId !== LIVE ? weeks.find((s) => s.id === sourceId) || null : null;
  useEffect(() => { if (baseId && baseId === sourceId) setBaseId(PREVIOUS.id); }, [baseId, sourceId]); // never the week against itself
  const res = source ? results[source.id] : null;
  useEffect(() => {
    if (!source || results[source.id]) return;
    setResults((m) => ({ ...m, [source.id]: { status: 'loading' } }));
    loadSnapshotResults(project.id, source.id)
      .then((data) => setResults((m) => ({ ...m, [source.id]: data?.kpis ? { status: 'ok', data } : { status: 'none' } })))
      .catch((e) => setResults((m) => ({ ...m, [source.id]: { status: 'error', error: e.message } })));
  }, [source, results, project.id]);

  const view = source ? 'week' : liveView;
  const week = source ? source.period : null;
  const items = useMemo(() => {
    if (!source) return liveItems;
    const byId = new Map((res?.data?.kpis || []).map((r) => [r.id, r]));
    return liveItems.map((it) => ({ ...it, result: byId.get(it.kpi.id) || null }));
  }, [source, res, liveItems]);
  const generatedAt = source ? res?.data?.generatedAt || source.computedAt : latest?.generatedAt || null;
  const ageH = !source && latest?.generatedAt ? (Date.now() - new Date(latest.generatedAt).getTime()) / 3600000 : null;

  const base = baseId === PREVIOUS.id ? PREVIOUS : (baseId && snaps?.find((x) => x.id === baseId)) || null;
  const shown = useMemo(() => items.map((it) => ({ ...it, result: forWeek(it.result, week?.week) })), [items, week]);
  const trends = useMemo(() => new Map(shown.map((it) => [it.kpi.id, trendOf(it.kpi.id, view, it.result, base)])), [shown, view, base]);
  const ovSlides = Math.ceil(items.length / overviewPerSlide(!!base));
  const ready = snaps !== null && sourceId !== null && design !== undefined && (!source || res?.status === 'ok');

  const saveLastWeek = async () => {
    setRun({ state: 'dispatching' });
    try {
      const out = await runWeekSnapshot(project, (state) => setRun({ state }));
      const list = await loadSnaps();
      const made = list.find((s) => s.id === out.snapshotId);
      if (made && isWeekSnapshot(made)) setSourceId(made.id);
      setRun(null);
      api.toast(out.skipped ? `${out.week} was already saved` : `${out.week} saved`);
    } catch (e) {
      setRun({ state: 'error', error: e.message, runUrl: e.runUrl });
    }
  };

  const build = async () => {
    setErr('');
    setBusy(true);
    try {
      const fileName = await downloadKpiDeck({ project, items, view, generatedAt, trendBase: base, week, design });
      api.toast(`Slides downloaded — ${fileName}`);
      onClose();
    } catch (e) {
      setErr(`The slides couldn’t be built: ${e.message}`);
      setBusy(false);
    }
  };

  if (!liveItems.length) {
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

  const others = (snaps || []).filter((s) => s.id !== sourceId);
  const otherWeeks = others.filter(isWeekSnapshot).sort(byWeek);
  const otherHand = others.filter((s) => !isWeekSnapshot(s)).reverse();

  return (
    <Modal
      title="PowerPoint slides"
      subtitle={`Overview first, then one slide per starred KPI — ${items.length + ovSlides} slides, charts editable in PowerPoint.`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" onClick={build} disabled={busy || !ready}>{busy ? 'Building…' : 'Download .pptx'}</button>
        </>
      }
    >
      <label className="slides-trend">
        <span className="field-label">Week</span>
        <select className="input" value={sourceId || ''} onChange={(e) => setSourceId(e.target.value)} disabled={snaps === null}>
          {snaps === null && <option value="">Loading snapshots…</option>}
          {weeks.map((s) => <option key={s.id} value={s.id}>{weekName(s)}</option>)}
          {snaps !== null && <option value={LIVE}>Live values — {latest?.generatedAt ? `calculated ${fmtWhen(latest.generatedAt)}` : 'not calculated yet'}</option>}
        </select>
      </label>

      {snaps !== null && !haveLastWeek && (
        <div className="notice warn small slides-save">
          <span>
            {lastWeek.label} isn’t saved yet{weeks.length ? '' : ' — no finished week is saved so far'}. The automatic snapshot runs on Mondays at 08:00,
            but GitHub often starts it hours late.
          </span>
          {run && run.state !== 'error'
            ? <span className="small report-run slides-run"><span className="spinner-sm" aria-hidden="true" /> {RUN_TEXT[run.state] || run.state}</span>
            : <button type="button" className="btn sm" onClick={saveLastWeek}>Save week {lastWeek.week} now</button>}
          {run?.state === 'error' && (
            <span className="error-text small">
              Couldn’t save it: {run.error}{run.runUrl && <> — <a href={run.runUrl} target="_blank" rel="noreferrer">open the run</a></>}
            </span>
          )}
        </div>
      )}

      {source ? (
        <p className="muted small slides-src">
          Values and charts of {source.period.label} (Monday to Sunday), calculated {fmtWhen(generatedAt)}.
        </p>
      ) : (
        <div className="slides-opts">
          <div className="segmented" role="group" aria-label="Values per">
            {[['week', 'Weekly'], ['month', 'Monthly']].map(([v, label]) => (
              <button key={v} className={liveView === v ? 'on' : ''} aria-pressed={liveView === v} onClick={() => setLiveView(v)}>{label}</button>
            ))}
          </div>
          <span className="muted small">{liveView === 'week' ? 'This week so far' : 'This month so far'}</span>
        </div>
      )}
      {!source && ageH != null && ageH > 20 && (
        <p className="notice warn small">These values are {Math.round(ageH)} hours old — use ↻ Refresh data first if the slides should show today’s numbers.</p>
      )}
      {res?.status === 'error' && <p className="error-text small">The week’s values couldn’t be loaded: {res.error}</p>}
      {res?.status === 'none' && <p className="error-text small">This snapshot has no saved charts — choose another week.</p>}

      <label className="slides-trend">
        <span className="field-label">Progress vs</span>
        <select className="input" value={baseId} onChange={(e) => setBaseId(e.target.value)}>
          <option value={PREVIOUS.id}>Previous {view === 'week' ? 'week' : 'month'}</option>
          {otherWeeks.length > 0 && (
            <optgroup label="Saved weeks">
              {otherWeeks.map((s) => <option key={s.id} value={s.id}>{weekName(s)}</option>)}
            </optgroup>
          )}
          {otherHand.length > 0 && (
            <optgroup label="Snapshots saved by hand (values at that moment)">
              {otherHand.map((s) => <option key={s.id} value={s.id}>{s.label} · {fmtDay(s.takenAt)}</option>)}
            </optgroup>
          )}
          <option value="">No barometer</option>
        </select>
      </label>
      {snapErr && <p className="error-text small">Snapshots couldn’t be loaded: {snapErr}</p>}
      <p className="muted small slides-design">
        {design === undefined ? 'Loading the slide design…'
          : design ? <>Design: <strong>{design.name}</strong> template on every slide</>
          : designErr ? <span className="error-text">The slide design couldn’t be loaded ({designErr}) — the slides would be plain.</span>
          : 'Design: plain (no slide design set)'}
      </p>

      <ol className="slides-list">
        <li className="slides-row is-overview">
          <span className="slides-no">1</span>
          <span className="slides-name">KPI overview<span className="muted small"> · {items.length} KPI{items.length > 1 ? 's' : ''}{ovSlides > 1 ? ` on ${ovSlides} slides` : ''}</span></span>
        </li>
        {shown.map(({ kpi, result }, i) => {
          const r = pickView(result, view);
          const st = r ? STATUS_META[r.status] || STATUS_META.none : null;
          const h = r?.headline;
          const t = trends.get(kpi.id);
          return (
            <li key={kpi.id} className="slides-row">
              <span className="slides-no">{i + 1 + ovSlides}</span>
              <span className="slides-name">{kpi.name}</span>
              <span className="slides-val">
                {source && res?.status !== 'ok' ? <span className="muted small">{res?.status === 'loading' ? 'loading…' : '—'}</span>
                  : !r ? <span className="muted small">{source ? 'not in this week’s snapshot' : 'not calculated yet'}</span>
                  : r.status === 'error' ? <span className="error-text small">error</span>
                  : <>
                    <strong>{h?.value ?? '—'}{unit(h?.unit)}</strong>
                    <span className={`pill ${st.cls}`}><span aria-hidden="true">{st.icon}</span>&nbsp;{st.label}</span>
                    {t && (t.missing
                      ? <span className="muted small" title={`Nothing to compare in ${t.vs}`}>no trend</span>
                      : <span className={`slides-trend-val small ${TREND_CLS[t.tone] || ''}`} title={`${t.full} vs ${t.vs}`}>{t.short} · {t.word}</span>)}
                  </>}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="muted small">
        Order = order of the tiles.{' '}
        {base ? `The barometer on every KPI shows the value ${source ? 'of the week' : 'now'} against ${base.previous ? `the previous ${view === 'week' ? 'week' : 'month'}` : 'the chosen snapshot'}: left worse, middle steady, right better (blue dial: KPI without a target direction, left falling, right rising). ` : ''}
        Facts that don’t fit on a slide, lists and notes go into the speaker notes.
      </p>
      {err && <p className="error-text">{err}</p>}
    </Modal>
  );
}
