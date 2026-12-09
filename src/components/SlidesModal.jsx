import React, { useState } from 'react';
import { Modal } from './ui.jsx';
import { STATUS_META } from '../lib/kpis.js';

const fmtWhen = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const pickView = (r, view) => (r?.views ? (r.views[view] ? { ...r, ...r.views[view] } : null) : r);
const unit = (u) => (!u ? '' : u === '%' ? '%' : ` ${u}`);

/**
 * PowerPoint slides for the starred KPIs: overview slide first, then one slide per KPI (lib/slides.js).
 * items = [{ kpi, result, conn }] in tile order.
 */
export default function SlidesModal({ project, items, latest, view: initialView, api, onClose }) {
  const [view, setView] = useState(initialView);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ageH = latest?.generatedAt ? (Date.now() - new Date(latest.generatedAt).getTime()) / 3600000 : null;

  const build = async () => {
    setErr('');
    setBusy(true);
    try {
      const { downloadKpiDeck } = await import('../lib/slides.js');
      const fileName = await downloadKpiDeck({ project, items, view, generatedAt: latest?.generatedAt || null });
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
      subtitle={`Overview first, then one slide per starred KPI — ${items.length + Math.ceil(items.length / 8)} slides, charts editable in PowerPoint.`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" onClick={build} disabled={busy}>{busy ? 'Building…' : 'Download .pptx'}</button>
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
      {ageH != null && ageH > 20 && (
        <p className="notice warn small">These values are {Math.round(ageH)} hours old — use ↻ Refresh data first if the slides should show today’s numbers.</p>
      )}

      <ol className="slides-list">
        <li className="slides-row is-overview">
          <span className="slides-no">1</span>
          <span className="slides-name">KPI overview<span className="muted small"> · {items.length} KPI{items.length > 1 ? 's' : ''}{items.length > 8 ? ` on ${Math.ceil(items.length / 8)} slides` : ''}</span></span>
        </li>
        {items.map(({ kpi, result }, i) => {
          const r = pickView(result, view);
          const st = r ? STATUS_META[r.status] || STATUS_META.none : null;
          const h = r?.headline;
          return (
            <li key={kpi.id} className="slides-row">
              <span className="slides-no">{i + 1 + Math.ceil(items.length / 8)}</span>
              <span className="slides-name">{kpi.name}</span>
              <span className="slides-val">
                {!r ? <span className="muted small">not calculated yet</span>
                  : r.status === 'error' ? <span className="error-text small">error</span>
                  : <>
                    <strong>{h?.value ?? '—'}{unit(h?.unit)}</strong>
                    <span className={`pill ${st.cls}`}><span aria-hidden="true">{st.icon}</span>&nbsp;{st.label}</span>
                  </>}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="muted small">Order = order of the tiles. Facts that don’t fit on a slide, lists and notes go into the speaker notes.</p>
      {err && <p className="error-text">{err}</p>}
    </Modal>
  );
}
