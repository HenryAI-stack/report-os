// PowerPoint slides for the starred KPIs: an overview slide (one tile per KPI) first, then one slide per KPI
// with headline, status, change, facts and the KPI's chart as a native — editable — PowerPoint chart.
// Built in the browser, normally from a week snapshot (the KPI results of a finished week, saved/<id>.results.json —
// see SlidesModal), or from the latest calculation (snapshots/<project>/latest.json); pptxgenjs is loaded on demand.
// Also importable in Node (tests): buildKpiDeck(...) → pres, then pres.write({ outputType: 'nodebuffer' }).

import { STATUS_META, templateById } from './kpis.js';
import { compareKpi, fmtChange, isoWeek } from './snapshots.js';
import { periodText } from './periods.js';

const W = 10; // LAYOUT_16x9: 10 × 5.625 in
const M = 0.5;
const FONT = 'Arial'; // Max, 2026-12-15 (was Calibri)
// average character width in em, for the text-fit estimates (Arial is wider than Calibri)
const EM = 0.55;
const EM_BOLD = 0.6;
// content area: below title + subtitle, above the footer — set per deck in buildKpiDeck (a slide design moves them)
let TOP = 1.35;
let BOTTOM = 5.0;
const PLAIN_AREA = { top: 1.35, bottom: 5.0 };
const PANEL_TRANSPARENCY = 0; // white panel behind the chart when a slide design is used
const LAYOUT = 'REPORTOS_KPI';

const C = {
  text: '111827', text2: '4B5563', text3: '6B7280', card: 'F3F5F8', grid: 'E5E7EB', white: 'FFFFFF', band: 'BDBDBD',
};
const TONE = { good: '047857', bad: 'DC2626', neutral: '4B5563' };
const STATUS_COLORS = {
  good: { fg: '047857', bg: 'DDF2E8' },
  warn: { fg: '9A4A07', bg: 'FBEBD0' },
  bad: { fg: 'C81E1E', bg: 'FBE1E1' },
  error: { fg: 'C81E1E', bg: 'FBE1E1' },
  info: { fg: '4B5563', bg: 'E8EBF0' },
  none: { fg: '4B5563', bg: 'E8EBF0' },
};
// chart colors = the app's light theme (styles.css), so slides and screen match
const VAR = {
  'viz-1': '257DE0', 'viz-2': 'F47230', 'viz-3': '00B894', 'viz-4': '6A4CE2', 'viz-5': 'EE7FAC', 'viz-ink': '191919',
  'viz-abs-1': '6A4CE2', 'viz-abs-2': 'EE7FAC', 'viz-abs-3': 'F2A600',
  'sev-critical': 'DC3C3D', 'sev-error': 'F18A59', 'sev-warning': 'FBB315', 'status-critical': 'DC3C3D',
};
const CENTER = { Bangalore: VAR['viz-1'], Warsaw: VAR['viz-2'], 'Mexico City': VAR['viz-3'] };
const EXTRA = [VAR['viz-4'], VAR['viz-5']];
const ABSENCE = { vacation: VAR['viz-abs-1'], sick: VAR['viz-abs-2'], other: VAR['viz-abs-3'] };

const hex = (name) => VAR[String(name || '').replace(/^var\(--|\)$/g, '')] || null;
const seriesHex = (s, i) => hex(s.color) || (s.name.startsWith('All centers') ? VAR['viz-ink'] : CENTER[s.name] || EXTRA[i % EXTRA.length]);
const keyHex = (k, i) => hex(k.color) || ABSENCE[k.key] || [VAR['viz-4'], VAR['viz-1'], VAR['viz-2'], VAR['viz-3']][i % 4];
const groupHex = (g, i) => CENTER[g] || [VAR['viz-1'], VAR['viz-2'], VAR['viz-3'], VAR['viz-4'], VAR['viz-5']][i % 5];

const pickView = (r, view) => (r?.views ? (r.views[view] ? { ...r, ...r.views[view] } : null) : r);
const unitText = (u) => (!u ? '' : u === '%' ? '%' : ` ${u}`);
const cut = (s, n) => { const t = String(s ?? ''); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Rough number of lines a text needs in a box (EM / EM_BOLD per character, a little slack). */
const lines = (text, pt, widthIn, bold = false) => Math.max(1, Math.ceil((String(text).length * pt * (bold ? EM_BOLD : EM)) / 72 / widthIn));

/** A label that fits into maxLines: as it is, else without a trailing "(…)" (e.g. the dates of "… week 49 (30 Nov–6 Dec 2026)"), else cut with …. */
function fitLabel(text, pt, widthIn, maxLines = 1) {
  const t = String(text || '');
  if (lines(t, pt, widthIn) <= maxLines) return t;
  const short = t.replace(/\s*\([^)]*\)\s*$/, '');
  if (short !== t && lines(short, pt, widthIn) <= maxLines) return short;
  return cut(short, Math.max(8, Math.floor((widthIn * maxLines * 72) / (pt * EM)) - 1));
}

const fmtWhen = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

// ---------- per-center split with flags (Major Incidents this year) ----------
// Flags from the same source as PeopleOS (flagcdn, by country code), loaded once per deck in buildKpiDeck; a flag that
// can't be loaded is written as its label instead.
let FLAGS = new Map();
async function loadFlags(codes) {
  const out = new Map();
  await Promise.all([...new Set(codes)].map(async (c) => {
    try {
      const res = await fetch(`https://flagcdn.com/40x30/${c}.png`);
      if (!res.ok) return;
      const blob = await res.blob();
      const data = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(blob); });
      out.set(c, data);
    } catch { /* no flag: label instead */ }
  }));
  return out;
}
/** Flags + counts in one row from x; returns the height used. */
function splitRow(slide, split, x, y, w, pt = 11) {
  const fh = 0.15, fw = 0.2;
  let cx = x;
  for (const it of split) {
    const flag = it.flag && FLAGS.get(it.flag);
    const label = flag ? '' : `${it.label} `;
    const num = String(it.value ?? '—');
    const tw = ((label.length * EM + num.length * EM_BOLD) * pt) / 72 + 0.04;
    if (cx + (flag ? fw + 0.05 : 0) + tw > x + w + 0.01) break;
    if (flag) { slide.addImage({ data: flag, x: cx, y: y + 0.03, w: fw, h: fh, altText: it.label }); cx += fw + 0.05; }
    slide.addText([
      ...(label ? [{ text: label, options: { color: C.text3 } }] : []),
      { text: num, options: { bold: true, color: C.text } },
    ], { x: cx, y, w: tw + 0.05, h: 0.21, fontFace: FONT, fontSize: pt, margin: 0, valign: 'middle', isTextBox: true, objectName: `${it.label}: ${num}` });
    cx += tw + 0.18;
  }
  return 0.24;
}

/**
 * Same wording as the tile: the period as dates when the result has a range ("Week 51 · 14–20 Dec 2026"), else (older
 * results) "this week" / "this month" ("week 50" for a finished week) unless the KPI names its own period.
 */
function subLabel(raw, h, view, wk = null, range = null) {
  if (range) return periodText(range);
  if (raw?.views && (!h?.label || /this (week|month)/.test(h.label) || (wk && h.label.includes(`week ${wk}`)))) return wk ? `week ${wk}` : view === 'week' ? 'this week' : 'this month';
  return h?.label || '';
}

// ---------- a finished week (week snapshot) ----------
// The KPIs compute "this week" = the week of their as-of day; for a finished week that is e.g. week 50, so the texts say so.
const inWeek = (t, n) => (typeof t === 'string' ? t.replace(/\b(incl\.|uses) this week\b/g, `$1 week ${n}`).replace(/\bthis week\b/g, `in week ${n}`).replace(/\bThis week\b/g, `Week ${n}`) : t);

/** A KPI result of a finished week with "this week" in its labels, facts, period, notes and titles turned into "in week n". */
export function forWeek(raw, n) {
  if (!raw || !n) return raw;
  const fix = (r) => r && {
    ...r,
    ...(r.headline ? { headline: { ...r.headline, label: inWeek(r.headline.label, n) } } : {}),
    ...(r.facts ? { facts: r.facts.map((f) => ({ ...f, label: inWeek(f.label, n) })) } : {}),
    ...(r.period ? { period: inWeek(r.period, n) } : {}),
    ...(r.notes ? { notes: r.notes.map((x) => inWeek(x, n)) } : {}),
    ...(r.chart ? { chart: { ...r.chart, title: inWeek(r.chart.title, n) } } : {}),
    ...(r.extra ? { extra: { ...r.extra, title: inWeek(r.extra.title, n), empty: inWeek(r.extra.empty, n) } } : {}),
    ...(r.trend ? { trend: { ...r.trend, title: inWeek(r.trend.title, n) } } : {}),
  };
  return raw.views ? { ...raw, views: Object.fromEntries(Object.entries(raw.views).map(([k, v]) => [k, k === 'week' ? fix(v) : v])) } : fix(raw);
}

/** "▼ −0.3 h vs previous week (better)" — the same reading as the app's DeltaBadge. */
export function deltaText(d) {
  if (!d) return null;
  if (d.value == null) return { text: `No comparison ${String(d.label || '').replace(/^vs /, 'with ')}`, tone: 'neutral' };
  const dir = d.value > 0 ? 'up' : d.value < 0 ? 'down' : 'flat';
  const tone = dir === 'flat' || !d.better ? 'neutral' : dir === d.better ? 'good' : 'bad';
  const arrow = { up: '▲', down: '▼', flat: '=' }[dir];
  const unit = d.unit === 'pts' ? ' pts' : d.unit ? ` ${d.unit}` : '';
  const word = { good: ' (better)', bad: ' (worse)', neutral: '' }[tone];
  const value = dir === 'flat' ? '±0' : `${d.value > 0 ? '+' : '−'}${Math.abs(d.value)}`;
  return { text: `${arrow} ${value}${unit} ${d.label || ''}${word}`.replace(/\s+/g, ' ').trim(), tone };
}

/** The period the slides show, for the overview subtitle and the file name. week = a finished week's period (week snapshot). */
export function deckPeriod(view, generatedAt, week = null) {
  if (week) return { label: week.label, file: `week-${week.week}` };
  const d = generatedAt ? new Date(generatedAt) : new Date();
  return view === 'week'
    ? { label: `Week ${isoWeek(d)}`, file: `week-${isoWeek(d)}` }
    : { label: d.toLocaleString('en-GB', { month: 'long', year: 'numeric' }), file: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` };
}

export function deckFileName(project, view, generatedAt, week = null) {
  const day = new Date().toISOString().slice(0, 10);
  const safe = String(project.id || 'project').replace(/[^a-z0-9-]+/gi, '-');
  return `report-os_${safe}_${deckPeriod(view, generatedAt, week).file}_${day}.pptx`;
}

// ---------- charts ----------

const axisFont = () => ({
  catAxisLabelFontFace: FONT, valAxisLabelFontFace: FONT, legendFontFace: FONT, dataLabelFontFace: FONT,
  catAxisLabelFontSize: 10, valAxisLabelFontSize: 10, legendFontSize: 10, dataLabelFontSize: 9,
  catAxisLabelColor: C.text3, valAxisLabelColor: C.text3, legendColor: C.text2,
  valGridLine: { color: C.grid, size: 0.75 }, catGridLine: { style: 'none' },
  valAxisLineShow: false, catAxisLineShow: true,
});

// only short units go on the axis ("4 h", "30 min", "90%"); counts ("incidents", "alerts", "days") stay plain numbers
const valFormat = (unit) => (unit === '%' ? '0"%"' : unit === 'h' || unit === 'min' ? `General" ${unit}"` : 'General');
const shortCat = (c) => String(c).split(' · ')[0];
/** Whole-number steps for small counts (no 0.5 incidents on the axis). */
const countAxis = (max) => (max <= 6 ? { valAxisMajorUnit: 1 } : max <= 12 ? { valAxisMajorUnit: 2 } : {});
/** Row label of a horizontal bar. With a value label (e.g. "3.2 h · P2 · Networking") its first parts are added as long as
 *  the label stays short — a slide has no hover, and PowerPoint can't write a free text at the bar end. */
const rowLabel = (it, groups) => {
  let label = groups > 1 && it.group ? `${it.label} (${it.group})` : String(it.label);
  for (const part of String(it.valueLabel || '').split(' · ').filter(Boolean)) {
    if (label.length + 3 + part.length > 30) break;
    label += ` · ${part}`;
  }
  return cut(label, 34);
};
const MAX_ROWS = 15;

/** One chart of a KPI result → arguments for slide.addChart, or null when it can't be drawn. */
export function chartSpec(pptx, chart, box) {
  if (!chart) return null;
  const T = pptx.charts;
  const base = { ...box, ...axisFont() };

  if (chart.kind === 'line') {
    const labels = (chart.categories || []).map(shortCat);
    if (!labels.length || !(chart.series || []).length) return null;
    const vals = (v) => labels.map((_, i) => num(v?.[i]));
    const emph = chart.series.filter((s) => s.emphasis);
    const norm = chart.series.filter((s) => !s.emphasis);
    const refs = chart.reference || [];
    const groups = [];
    // the overall series is a wide grey band underneath (as in the app), the center lines on top, targets dashed
    if (emph.length) groups.push({ type: T.LINE, data: emph.map((s) => ({ name: s.name, labels, values: vals(s.values) })), options: { chartColors: emph.map(() => C.band), lineSize: 6, lineDataSymbol: 'none' } });
    if (norm.length) groups.push({ type: T.LINE, data: norm.map((s) => ({ name: s.name, labels, values: vals(s.values) })), options: { chartColors: norm.map((s, i) => seriesHex(s, i)), lineSize: 2, lineDataSymbol: 'circle', lineDataSymbolSize: 6 } });
    if (refs.length) groups.push({ type: T.LINE, data: refs.map((r) => ({ name: r.label, labels, values: labels.map(() => r.value) })), options: { chartColors: refs.map((r) => (r.kind === 'limit' ? VAR['status-critical'] : C.text3)), lineSize: 1.25, lineDash: 'dash', lineDataSymbol: 'none' } });
    const all = [...emph, ...norm, ...refs.map((r) => ({ values: [r.value] }))].flatMap((s) => s.values || []).map(num).filter((v) => v != null);
    const opts = {
      ...base,
      displayBlanksAs: 'gap',
      valAxisMinVal: chart.yMin ?? 0,
      ...(chart.yMax != null ? { valAxisMaxVal: chart.yMax } : chart.unit === '%' && Math.max(0, ...all) <= 100 ? { valAxisMaxVal: 100 } : {}),
      valAxisLabelFormatCode: valFormat(chart.unit),
      showLegend: emph.length + norm.length + refs.length > 1, legendPos: 'b',
    };
    return groups.length === 1 ? [groups[0].type, groups[0].data, { ...opts, ...groups[0].options }] : [groups, opts];
  }

  if (chart.kind === 'columns') {
    const items = chart.items || [];
    const keys = chart.keys || [];
    if (!items.length || !keys.length) return null;
    const labels = items.map((it) => shortCat(it.label));
    const bars = { type: T.BAR, data: keys.map((k) => ({ name: k.label, labels, values: items.map((it) => it.values?.[k.key] || 0) })), options: { barDir: 'col', barGrouping: 'stacked', chartColors: keys.map(keyHex), barGapWidthPct: 70 } };
    const max = Math.max(0, ...items.map((it) => Math.max(keys.reduce((n, k) => n + (it.values?.[k.key] || 0), 0), chart.beside ? it.beside || 0 : 0)));
    const opts = { ...base, valAxisMinVal: 0, valAxisLabelFormatCode: 'General', ...countAxis(max), showLegend: keys.length > 1 || !!chart.beside, legendPos: 'b' };
    if (!chart.beside) return [bars.type, bars.data, { ...opts, ...bars.options }];
    // a second figure per column (e.g. candidates proposed next to Major Incidents declared) as a line on the same axis
    const beside = { type: T.LINE, data: [{ name: chart.beside.label, labels, values: items.map((it) => it.beside || 0) }], options: { chartColors: [hex(chart.beside.color) || VAR['viz-1']], lineSize: 2, lineDataSymbol: 'circle', lineDataSymbolSize: 6 } };
    return [[bars, beside], opts];
  }

  if (chart.kind === 'stacked') {
    const all = chart.items || [];
    const keys = chart.keys || [];
    if (!all.length || !keys.length) return null;
    const items = all.slice(0, MAX_ROWS).reverse(); // a bar chart draws the first category at the bottom
    const groups = new Set(items.map((it) => it.group).filter(Boolean)).size;
    const labels = items.map((it) => rowLabel(it, groups));
    const shown = chart.hideZero ? keys.filter((k) => items.some((it) => it.values?.[k.key])) : keys;
    const max = Math.max(0, ...items.map((it) => shown.reduce((n, k) => n + (it.values?.[k.key] || 0), 0)));
    return [T.BAR, shown.map((k) => ({ name: k.label, labels, values: items.map((it) => it.values?.[k.key] || 0) })), {
      ...base, barDir: 'bar', barGrouping: 'stacked', chartColors: shown.map((k) => keyHex(k, keys.indexOf(k))), barGapWidthPct: 45,
      valAxisMinVal: 0, valAxisLabelFormatCode: valFormat(chart.unit), ...(chart.unit === 'h' || chart.unit === 'min' ? {} : countAxis(max)),
      showLegend: shown.length > 1, legendPos: 'b',
      _more: all.length > MAX_ROWS ? `First ${MAX_ROWS} of ${all.length} rows` : null,
    }];
  }

  if (chart.kind === 'bars') {
    const all = chart.items || [];
    if (!all.length) return null;
    const items = all.slice(0, MAX_ROWS).reverse();
    const groupNames = [...new Set(items.map((it) => it.group || ''))];
    const labels = items.map((it) => cut(it.label, 34));
    const top = Math.max(100, ...items.map((i) => i.value || 0), chart.band?.to || 0);
    // one series per center (zeros elsewhere, stacked) so every bar keeps its center color and the legend names the centers
    return [T.BAR, groupNames.map((g) => ({ name: g || 'Value', labels, values: items.map((it) => ((it.group || '') === g ? it.value || 0 : 0)) })), {
      ...base, barDir: 'bar', barGrouping: 'stacked', chartColors: groupNames.map(groupHex), barGapWidthPct: 45,
      valAxisMinVal: 0, valAxisMaxVal: Math.ceil((top + 5) / 20) * 20, valAxisLabelFormatCode: valFormat(chart.unit),
      showValue: true, dataLabelPosition: 'inEnd', dataLabelColor: C.white, dataLabelFormatCode: chart.unit === '%' ? '0"%";;;' : 'General;;;',
      showLegend: groupNames.length > 1, legendPos: 'b',
      _more: all.length > MAX_ROWS ? `First ${MAX_ROWS} of ${all.length} people` : null,
    }];
  }

  if (chart.kind === 'range') {
    const all = chart.items || [];
    if (!all.length) return null;
    const items = all.slice(0, MAX_ROWS).reverse();
    const groups = new Set(items.map((it) => it.group).filter(Boolean)).size;
    const labels = items.map((it) => rowLabel(it, groups));
    return [T.BAR, [
      { name: 'Lowest', labels, values: items.map((it) => it.min ?? 0) },
      { name: 'Average', labels, values: items.map((it) => it.avg ?? 0) },
      { name: 'Highest', labels, values: items.map((it) => it.max ?? 0) },
    ], {
      ...base, barDir: 'bar', barGrouping: 'clustered', chartColors: ['A9CBF4', '5E9FE8', '1F63B8'], barGapWidthPct: 40,
      valAxisMinVal: 0, valAxisLabelFormatCode: valFormat(chart.unit), showLegend: true, legendPos: 'b',
      _more: all.length > MAX_ROWS ? `First ${MAX_ROWS} of ${all.length} people` : null,
    }];
  }
  return null;
}

// ---------- slide parts ----------

function pill(slide, status, x, y) {
  const meta = STATUS_META[status] || STATUS_META.none;
  const col = STATUS_COLORS[status] || STATUS_COLORS.none;
  const text = `${meta.icon}  ${meta.label}`;
  const w = Math.max(0.95, 0.3 + text.length * 0.085);
  slide.addText(text, {
    shape: 'roundRect', rectRadius: 0.13, x, y, w, h: 0.27, fill: { color: col.bg }, color: col.fg,
    fontFace: FONT, fontSize: 10, bold: true, align: 'center', valign: 'middle', margin: 0, isTextBox: true,
    objectName: `Status ${meta.label}`,
  });
  return w;
}

function valueRuns(h, valuePt, unitPt) {
  const v = h?.value == null ? '—' : String(h.value);
  const u = unitText(h?.unit);
  return [
    { text: v, options: { fontSize: valuePt, bold: true, color: C.text } },
    ...(u ? [{ text: u, options: { fontSize: unitPt, bold: false, color: C.text2 } }] : []),
  ];
}

/** Largest font (≤ maxPt) at which value + unit fit into widthIn. */
function fitValuePt(h, maxPt, widthIn, minPt = 16) {
  const em = String(h?.value ?? '—').length * 0.58 + unitText(h?.unit).length * EM * 0.45;
  return Math.max(minPt, Math.min(maxPt, Math.floor((widthIn * 72) / Math.max(1, em))));
}

// ---------- trend barometer: the KPI now against the same KPI in a saved snapshot ----------

const ZONES_DIRECTED = ['D93B3B', 'F2A7A7', 'D5D9E0', '8FD5B4', '0E9F6E']; // much worse · worse · steady · better · improvement
const ZONES_NEUTRAL = ['8FB3E3', 'C5D7F0', 'D5D9E0', 'C5D7F0', '8FB3E3']; // falling · steady · rising (KPI without a target direction)
const NEEDLE = '374151';
const TREND_TONE = { good: TONE.good, bad: TONE.bad, flat: C.text2, neutral: C.text2 };

/** "Week 49 report (2 Dec)"; a week snapshot by its week: "Week 49 · 30 Nov–6 Dec 2026". */
export const snapshotName = (snap) => (snap.previous ? snap.label : snap.period?.label || `${snap.label}${snap.takenAt ? ` (${new Date(snap.takenAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })})` : ''}`);

/** Trend base "previous week": every KPI against its own previous week / month (headline.delta.previous of the same calculation). */
export const PREVIOUS = Object.freeze({ id: 'previous', previous: true, label: 'previous week' });

/**
 * The KPI's value against the same KPI in a saved snapshot (an index entry: kpis[].week/month.value — same reading as the
 * Snapshots window, lib/snapshots.js compareKpi), or with base = PREVIOUS against the previous week of the same
 * calculation (the KPI's own comparison, headline.delta). null = no base or no value;
 * { missing: true, vs } = nothing to compare with; else
 * { s: −1…1 (needle: left = worse / falling, middle = steady, right = better / rising), directed, tone, word, short, full, vs }.
 * Full swing = 10 pts for %-KPIs, else 25 %; under 0.5 pts / 2 % counts as steady.
 */
export function trendOf(kpiId, view, raw, base) {
  if (!base) return null;
  const r = pickView(raw, view);
  const h = r?.headline;
  if (!r || r.status === 'error' || !h) return null;
  let vs = snapshotName(base);
  if (base.previous) {
    const d = h.delta;
    if (!d) return null; // the KPI doesn't compare periods (e.g. the year counter) — no barometer
    vs = String(d?.label || `vs previous ${view}`).replace(/^vs /, '');
    if (!d || num(d.previous) == null || num(h.value) == null) return { missing: true, vs };
    base = { kpis: [{ id: kpiId, [view]: { value: d.previous, unit: h.unit || '', status: null, better: d.better || null } }] };
  }
  const target = { kpis: [{ id: kpiId, [view]: { value: h.value, unit: h.unit || '', status: r.status, better: h.delta?.better || null } }] };
  const c = compareKpi(kpiId, base, target, [], view);
  if (c.diff == null) return { missing: true, vs };
  const unit = c.after.unit || '';
  const directed = !!(c.after.better || c.before?.better);
  const mag = unit === '%' ? Math.abs(c.diff) / 10 : c.pct != null ? Math.abs(c.pct) / 25 : 0.5;
  const steady = c.diff === 0 || (unit === '%' ? Math.abs(c.diff) < 0.5 : c.pct != null && Math.abs(c.pct) < 2);
  const sign = c.tone === 'good' ? 1 : c.tone === 'bad' ? -1 : c.diff > 0 ? 1 : -1;
  const s = c.diff === 0 ? 0 : sign * (steady ? Math.min(0.15, mag) : Math.min(1, Math.max(0.3, mag)));
  // directed: worse · much worse on the left, better · improvement (a big step the right way — Max, 2026-12-15) on the right
  const word = c.diff === 0 ? 'unchanged' : steady ? 'steady' : directed ? (s >= 0.6 ? 'improvement' : s > 0 ? 'better' : s <= -0.6 ? 'much worse' : 'worse') : c.diff > 0 ? 'rising' : 'falling';
  const sg = c.diff > 0 ? '+' : '−';
  const short = c.diff === 0 ? '±0' : unit === '%' ? `${sg}${Math.abs(c.diff)} pts` : c.pct != null ? `${sg}${Math.abs(c.pct)}%` : fmtChange({ ...c, pct: null });
  return { s, directed, tone: steady ? 'flat' : c.tone, word, short, full: fmtChange(c), vs };
}

/** Half dial with five zones and a needle; (cx, cy) = hub, r = outer radius. Native shapes, so it stays editable. */
function barometer(slide, cx, cy, r, t, name) {
  (t.directed ? ZONES_DIRECTED : ZONES_NEUTRAL).forEach((color, i) => {
    slide.addShape('blockArc', {
      x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, angleRange: [180 + i * 36, (216 + i * 36) % 360], arcThicknessRatio: 0.42,
      fill: { color }, line: { color: C.card, width: 1 }, objectName: `${name} · trend zone ${i + 1}`,
    });
  });
  const a = (Math.PI / 2) * (1 - t.s); // s −1 → 180° (left) · 0 → straight up · +1 → 0° (right)
  const len = r * 0.88;
  const ex = cx + len * Math.cos(a);
  const ey = cy - len * Math.sin(a);
  // a line runs from its box's top-left to bottom-right; flipped vertically it runs bottom-left → top-right
  slide.addShape('line', {
    x: Math.min(cx, ex), y: ey, w: Math.max(0.001, Math.abs(ex - cx)), h: Math.max(0.001, cy - ey), flipV: ex > cx,
    line: { color: NEEDLE, width: 2.25 }, objectName: `${name} · trend needle`,
  });
  const hub = r * 0.22;
  slide.addShape('ellipse', { x: cx - hub / 2, y: cy - hub / 2, w: hub, h: hub, fill: { color: NEEDLE }, line: { color: NEEDLE, width: 0 }, objectName: `${name} · trend hub` });
}

const trendNote = (t, base) => (!t || !base ? '' : t.missing ? (base.previous ? `no value for the ${t.vs} to compare` : `no value in ${t.vs} to compare`) : `${t.full} vs ${t.vs} — ${t.word}`);

/**
 * The slide layout every slide uses. Plain: white, title + subtitle. With a slide design (report-os-data
 * config/slides-design.json, e.g. the UL Solutions template): its shapes (line, logo, swoosh) drawn on the layout
 * behind the content — so every slide carries them and they can't be moved by accident — and the title under the line
 * as in the template. No footer, date line or slide number (Max, 2026-12-15) — the design's slideNumber / dateLine are
 * not used. The design's positions are in inches of its own slide (13.333 in wide), scaled to this 10 in one (same 16:9).
 */
function layout(pptx, project, design = null) {
  if (!design) {
    TOP = PLAIN_AREA.top;
    BOTTOM = PLAIN_AREA.bottom;
    pptx.defineSlideMaster({
      title: LAYOUT,
      background: { color: C.white },
      objects: [
        { placeholder: { options: { name: 'title', type: 'title', x: M, y: 0.3, w: W - 2 * M, h: 0.55, fontFace: FONT, fontSize: 26, bold: true, color: C.text, align: 'left', valign: 'bottom', margin: 0 }, text: '' } },
        { placeholder: { options: { name: 'subtitle', type: 'body', x: M, y: 0.88, w: W - 2 * M, h: 0.3, fontFace: FONT, fontSize: 12, color: C.text3, align: 'left', valign: 'top', margin: 0 }, text: '' } },
      ],
    });
    return;
  }
  const k = W / (design.slide?.w || 13.3333);
  const at = (o) => ({ x: o.x * k, y: o.y * k, w: o.w * k, h: (o.h || 0) * k });
  const objects = (design.shapes || []).map((sh) => {
    if (sh.kind === 'line') return { line: { ...at(sh), h: 0, line: { color: sh.color || C.text, width: sh.pt || 1 } } };
    if (sh.kind === 'image' && sh.svg) return { image: { ...at(sh), data: `data:image/svg+xml;base64,${sh.svg}` /* data: prefix: pptxgenjs draws the PNG fallback from it in the browser */, altText: sh.name || '' } };
    if (sh.kind === 'image' && sh.png) return { image: { ...at(sh), data: `image/png;base64,${sh.png}`, altText: sh.name || '' } };
    return null;
  }).filter(Boolean);
  const t = design.title || { x: 0.6, y: 0.8, w: 6 };
  const tx = t.x * k;
  const ty = t.y * k;
  const tPt = Math.round((t.pt || 32) * k);
  const tH = (tPt / 72) * 1.25;
  const tw = W - tx - M;
  // content: below the subtitle, above the logo at the bottom left
  TOP = ty + tH + 0.04 + 0.28 + 0.14;
  const footTop = Math.min(W, ...(design.shapes || []).filter((sh) => sh.kind === 'image' && sh.y * k > PLAIN_AREA.bottom - 0.2 && sh.x * k < 2).map((sh) => sh.y * k));
  BOTTOM = Math.min(PLAIN_AREA.bottom + 0.05, footTop - 0.12);
  pptx.defineSlideMaster({
    title: LAYOUT,
    background: { color: C.white },
    objects: [
      ...objects,
      { placeholder: { options: { name: 'title', type: 'title', x: tx, y: ty, w: tw, h: tH, fontFace: FONT, fontSize: tPt, bold: true, color: t.color || '000000', align: 'left', valign: 'top', margin: 0 }, text: '' } },
      { placeholder: { options: { name: 'subtitle', type: 'body', x: tx, y: ty + tH + 0.04, w: tw, h: 0.28, fontFace: FONT, fontSize: 11, color: C.text3, align: 'left', valign: 'top', margin: 0 }, text: '' } },
    ],
  });
}

// ---------- overview ----------

/** Tiles per overview slide: 8 (4 × 2), or 6 (3 × 2) when the tiles carry a barometer. */
export const overviewPerSlide = (withTrend) => (withTrend ? 6 : 8);

function gridFor(n) {
  const cols = n <= 3 ? n : n === 4 ? 2 : n <= 6 ? 3 : 4;
  return { cols, rows: Math.ceil(n / cols) };
}

// Tile: name, value + unit, "this week" (+ secondary figure), and at the bottom status + change — like the app's tiles.
// nameRows = name lines reserved on every tile of the slide, so the values line up across the grid.
// Tall tiles (1–3 KPIs on the slide) also list the first facts.
const TILE_GAUGE = 0.8; // width of the barometer block on a tile (dial + change below)

function overviewCard(slide, { kpi, result: raw, trend }, deck, x, y, w, h, nameRows) {
  const { view, week, base } = deck;
  const r = pickView(raw, view);
  const hd = r?.headline;
  slide.addShape('roundRect', { x, y, w, h, rectRadius: 0.1, fill: { color: C.card }, line: { color: C.card, width: 0 }, objectName: `Tile ${kpi.name}` });
  const ix = x + 0.18;
  const iw = w - 0.36;
  const pillY = y + h - 0.15 - 0.27;
  const gauge = trend && !trend.missing;
  const tw = gauge ? iw - TILE_GAUGE - 0.08 : iw; // name and value make room for the barometer at the top right
  if (gauge) {
    const r = 0.27;
    const gcx = ix + iw - TILE_GAUGE / 2;
    const gcy = y + 0.16 + r;
    barometer(slide, gcx, gcy, r, trend, kpi.name);
    // against the previous week the change is already in the bottom row, so the dial is captioned with the verdict
    const cap = cut(base?.previous ? trend.word : trend.short, 12);
    // a little wider than the dial (up to the name's right edge), so "improvement" / "much worse" stay on one line
    // smaller for the long words and never wrapped, so "improvement" / "much worse" stay one word on one line
    slide.addText(cap, { x: gcx - TILE_GAUGE / 2 - 0.08, y: gcy + 0.06, w: TILE_GAUGE + 0.16, h: 0.2, fontFace: FONT, fontSize: cap.length > 8 ? 8 : 9, bold: true, color: TREND_TONE[trend.tone] || C.text2, align: 'center', margin: 0, valign: 'top', wrap: false, isTextBox: true, objectName: `${kpi.name} · trend change` });
  }
  let cy = y + 0.14;
  slide.addText(cut(kpi.name, 60), { x: ix, y: cy, w: tw, h: 0.2 * nameRows + 0.04, fontFace: FONT, fontSize: 12, bold: true, color: C.text2, margin: 0, valign: 'top', isTextBox: true });
  cy += 0.2 * nameRows + 0.06;
  if (!r || r.status === 'error') {
    slide.addText(!r ? (week ? 'Not in this week’s snapshot' : 'Not calculated yet') : 'Calculation error — see the KPI slide', { x: ix, y: cy + 0.04, w: iw, h: 0.42, fontFace: FONT, fontSize: 12, color: r ? TONE.bad : C.text3, margin: 0, valign: 'top', isTextBox: true });
    if (r) pill(slide, 'error', ix, pillY);
    return;
  }
  const tall = h >= 2.2;
  // the value gets what is left between the name and the bottom row (sub line 0.2 + gaps), at most 30 pt (40 pt on tall tiles)
  // the split (flags + counts) goes next to the status pill when the KPI has no change to show there (year counter),
  // else on its own line under the sub line
  const splitInPillRow = hd?.split?.length > 0 && !(hd.delta && hd.delta.value != null);
  const splitH = hd?.split?.length && !splitInPillRow ? 0.26 : 0;
  const room = pillY - 0.06 - 0.2 - splitH - cy;
  const valuePt = tall ? 40 : Math.max(22, Math.min(30, Math.floor((room / 1.2) * 72)));
  const valueH = (valuePt / 72) * 1.2;
  const fitPt = fitValuePt(hd, valuePt, tw);
  slide.addText(valueRuns(hd, fitPt, Math.round(fitPt * 0.45)), { x: ix, y: cy, w: tw, h: valueH, fontFace: FONT, margin: 0, valign: 'bottom', isTextBox: true, fit: 'shrink' });
  cy += valueH + 0.02;
  // one line: "this week" (or the KPI's own label) · secondary figure — shortened until it fits, never wrapped
  const perLine = Math.floor((iw * 72) / (10 * EM)) - 1;
  const secV = hd?.secondary ? String(hd.secondary.value ?? '—') : '';
  let secL = hd?.secondary ? String(hd.secondary.label || '') : '';
  const secLen = () => (hd?.secondary ? secV.length + 1 + secL.length + 3 : 0);
  let sub = subLabel(raw, hd, view, week?.week, r.range);
  if (r.range && sub.length + secLen() > perLine) sub = periodText(r.range, { short: true });
  if (r.range && sub.length + secLen() > perLine) sub = periodText(r.range, { tiny: true });
  if (sub.length + secLen() > perLine) sub = sub.replace(/\s*\([^)]*\)\s*$/, '');
  if (hd?.secondary && sub.length + secLen() > perLine) secL = cut(secL, Math.max(6, perLine - sub.length - secV.length - 4));
  if (sub.length + secLen() > perLine) sub = cut(sub, Math.max(8, perLine - secLen()));
  const runs = [];
  if (sub) runs.push({ text: sub, options: { color: C.text3 } });
  if (hd?.secondary) {
    if (runs.length) runs.push({ text: ' · ', options: { color: C.text3 } });
    runs.push({ text: secV, options: { bold: true, color: C.text } });
    runs.push({ text: ` ${secL}`, options: { color: C.text2 } });
  }
  if (runs.length) slide.addText(runs, { x: ix, y: cy, w: iw, h: 0.2, fontFace: FONT, fontSize: 10, margin: 0, valign: 'top', isTextBox: true });
  cy += 0.2;
  if (splitH) cy += splitRow(slide, hd.split, ix, cy + 0.02, iw, 10) + 0.02;
  if (tall) {
    cy += 0.14;
    for (const f of (r.facts || []).slice(0, 4)) {
      const value = cut(String(f.value ?? ''), 60);
      const blockH = 0.17 + 0.19 * Math.min(2, lines(value, 11, iw, true));
      if (cy + blockH > pillY - 0.1) break;
      slide.addText([
        { text: cut(String(f.label), 44), options: { fontSize: 10, color: C.text3, breakLine: true } },
        { text: value, options: { fontSize: 11, bold: true, color: C.text } },
      ], { x: ix, y: cy, w: iw, h: blockH, fontFace: FONT, margin: 0, valign: 'top', isTextBox: true });
      cy += blockH + 0.06;
    }
  }
  const pw = pill(slide, r.status || 'none', ix, pillY);
  if (splitInPillRow) splitRow(slide, hd.split, ix + pw + 0.14, pillY + 0.03, iw - pw - 0.14, 10);
  const d = deltaText(hd?.delta);
  if (d && hd.delta.value != null) {
    let short = d.text.replace(/ \((better|worse)\)$/, '').replace(/ vs .*$/, '');
    const dw = iw - pw - 0.1;
    if (lines(short, 10, dw, true) > 1) short = short.replace(/^(\S+ \S+) .*$/, '$1'); // "▼ −14 alerts" → "▼ −14" on narrow tiles
    if (dw > 0.5) {
      slide.addText(short, { x: ix + pw + 0.1, y: pillY, w: dw, h: 0.27, fontFace: FONT, fontSize: 10, bold: true, color: TONE[d.tone], margin: 0, valign: 'middle', isTextBox: true });
    }
  }
}

function addOverview(pptx, project, items, deck, page, pages) {
  const { view, generatedAt, base, week } = deck;
  const slide = pptx.addSlide({ masterName: LAYOUT, sectionTitle: 'Overview' });
  const period = deckPeriod(view, generatedAt, week);
  const vs = base ? (base.previous ? ` · progress vs ${view === 'week' ? 'previous week' : 'previous month'}` : ` · trend vs ${cut(snapshotName(base), 34)}`) : '';
  slide.addText(`KPI overview${pages > 1 ? ` (${page}/${pages})` : ''}`, { placeholder: 'title' });
  slide.addText(week
    ? `${cut(project.name, 50)} · ${period.label}${vs}`
    : `${cut(project.name, 50)} · ${view === 'week' ? 'Weekly' : 'Monthly'} · ${period.label} · calculated ${fmtWhen(generatedAt)}${vs}`, { placeholder: 'subtitle' });
  const { cols, rows } = gridFor(items.length);
  const gap = 0.25;
  const areaH = BOTTOM - TOP;
  const cw = Math.min(3.6, (W - 2 * M - gap * (cols - 1)) / cols);
  const ch = Math.min(rows === 1 ? 3.0 : 2.6, (areaH - gap * (rows - 1)) / rows);
  const x0 = M + (W - 2 * M - (cw * cols + gap * (cols - 1))) / 2;
  const nameW = cw - 0.36 - (items.some((it) => it.trend && !it.trend.missing) ? TILE_GAUGE + 0.08 : 0);
  const nameRows = Math.max(1, ...items.map(({ kpi }) => Math.min(2, lines(cut(kpi.name, 60), 12, nameW, true))));
  items.forEach((it, i) => {
    const c = i % cols;
    const rr = Math.floor(i / cols);
    overviewCard(slide, it, deck, x0 + c * (cw + gap), TOP + rr * (ch + gap), cw, ch, nameRows);
  });
  slide.addNotes([
    ...items.map(({ kpi, result, trend }) => {
      const r = pickView(result, view);
      if (!r) return `${kpi.name}: ${week ? `not in the snapshot of ${week.label}` : 'not calculated yet'}.`;
      if (r.status === 'error') return `${kpi.name}: error — ${r.error || ''}`;
      const hd = r.headline || {};
      const d = deltaText(hd.delta);
      const t = trendNote(trend, base);
      return `${kpi.name}: ${hd.value ?? '—'}${unitText(hd.unit)} ${subLabel(result, hd, view, week?.week, r.range)} — ${(STATUS_META[r.status] || STATUS_META.none).label}${d ? `; ${d.text}` : ''}${t ? `; trend ${t}` : ''}.`;
    }),
    ...(base ? ['', `Barometer = the value ${week ? `of ${week.label}` : 'now'} against ${base.previous ? `the previous ${view}` : snapshotName(base)}: left (red) worse, middle steady, right (green) better; blue dials are KPIs without a target direction (left falling, right rising).`] : []),
  ].join('\n'));
}

// ---------- one slide per KPI ----------

function addTable(slide, table, x, y, w, maxH) {
  const cols = (table.columns || []).slice(0, 7);
  const rowH = 0.27;
  const fit = Math.max(1, Math.floor(maxH / rowH) - 1);
  const rows = (table.rows || []).slice(0, fit);
  const head = cols.map((c) => ({ text: cut(c, 22), options: { bold: true, color: C.text2, fill: { color: C.card } } }));
  const body = rows.map((r) => cols.map((_, i) => ({ text: cut(r[i] ?? '', 30), options: { color: C.text } })));
  slide.addTable([head, ...body], {
    x, y, w, colW: cols.map(() => w / cols.length), rowH, fontFace: FONT, fontSize: 10, margin: [2, 5, 2, 5], valign: 'middle',
    border: { type: 'solid', pt: 0.75, color: C.grid }, autoPage: false,
  });
  return (table.rows || []).length > rows.length ? `First ${rows.length} of ${table.rows.length} rows` : null;
}

function addKpiSlide(pptx, { kpi, result: raw, conn, trend }, deck) {
  const { view, base, week } = deck;
  const slide = pptx.addSlide({ masterName: LAYOUT, sectionTitle: 'KPI details' });
  const r = pickView(raw, view);
  const tpl = templateById(null, kpi.template);
  slide.addText(cut(kpi.name, 46), { placeholder: 'title' });
  const sub = [r?.period, r?.source || conn?.name].filter(Boolean).join(' · ') || tpl?.description || '';
  slide.addText(cut(sub, 120), { placeholder: 'subtitle' });

  const notes = [tpl?.description, r?.period && `Period: ${r.period}`].filter(Boolean);

  if (!r || r.status === 'error') {
    slide.addShape('roundRect', { x: M, y: TOP, w: W - 2 * M, h: 1.3, rectRadius: 0.1, fill: { color: C.card }, line: { color: C.card, width: 0 } });
    if (r) pill(slide, 'error', M + 0.25, TOP + 0.25);
    const none = week ? `Not in the snapshot of ${week.label} — the KPI may have been added after it was taken.` : 'Not calculated yet — use ↻ Refresh data in reportOS, then build the slides again.';
    slide.addText(!r ? none : cut(r.error || 'The calculation failed.', 300), {
      x: M + 0.25, y: TOP + (r ? 0.62 : 0.3), w: W - 2 * M - 0.5, h: 0.55, fontFace: FONT, fontSize: 14, color: r ? TONE.bad : C.text2, margin: 0, valign: 'top', isTextBox: true,
    });
    slide.addNotes(notes.join('\n'));
    return;
  }

  const hd = r.headline || {};
  // ----- left: headline card, then facts -----
  const LX = M;
  const LW = 3.3;
  const IX = LX + 0.22;
  const IW = LW - 0.44;
  const d = deltaText(hd.delta);
  const dLines = d ? Math.min(2, lines(d.text, 11, IW, true)) : 0;
  const subText = fitLabel(subLabel(raw, hd, view, week?.week, r.range), 11, IW, 2);
  const sLines = subText ? Math.min(2, lines(subText, 11, IW)) : 0;
  const second = hd.secondary ? `${hd.secondary.value ?? '—'} ${hd.secondary.label || ''}` : '';
  const secLines = second ? Math.min(2, lines(second, 11, IW)) : 0;
  const gauge = trend && !trend.missing;
  const tNote = trendNote(trend, base);
  // against the previous week the change line above already says it; the card only keeps the dial
  const tCard = base?.previous && !trend?.missing ? '' : tNote;
  const tLines = tCard ? Math.min(2, lines(`Trend: ${tCard}`, 10, IW)) : 0;
  const hasSplit = hd.split?.length > 0;
  const cardH = 0.16 + 0.27 + 0.08 + 0.62 + (sLines ? 0.19 * sLines + 0.04 : 0) + (d ? 0.19 * dLines + 0.04 : 0) + (secLines ? 0.19 * secLines + 0.04 : 0) + (hasSplit ? 0.28 : 0) + (tLines ? 0.17 * tLines + 0.06 : 0) + 0.14;
  slide.addShape('roundRect', { x: LX, y: TOP, w: LW, h: cardH, rectRadius: 0.1, fill: { color: C.card }, line: { color: C.card, width: 0 }, objectName: 'Headline' });
  // barometer at the top right of the card (dial, change, verdict); the value makes room for it
  const GW = 1.0;
  if (gauge) {
    const r = 0.4;
    const gcx = IX + IW - GW / 2;
    const gcy = TOP + 0.16 + r;
    barometer(slide, gcx, gcy, r, trend, kpi.name);
    slide.addText([
      { text: cut(trend.short, 14), options: { fontSize: 10, bold: true, color: TREND_TONE[trend.tone] || C.text2, breakLine: true } },
      { text: trend.word, options: { fontSize: 9, color: TREND_TONE[trend.tone] || C.text2 } },
    ], { x: gcx - GW / 2 - 0.05, y: gcy + 0.05, w: GW + 0.1, h: 0.4, fontFace: FONT, align: 'center', margin: 0, valign: 'top', wrap: false, isTextBox: true, objectName: `${kpi.name} · trend change` });
  }
  const VW = gauge ? IW - GW - 0.06 : IW;
  let cy = TOP + 0.16;
  pill(slide, r.status || 'none', IX, cy);
  cy += 0.27 + 0.08;
  const vPt = fitValuePt(hd, 40, VW, 22);
  slide.addText(valueRuns(hd, vPt, Math.round(Math.min(16, vPt * 0.42))), { x: IX, y: cy, w: VW, h: 0.62, fontFace: FONT, margin: 0, valign: 'bottom', isTextBox: true, fit: 'shrink' });
  cy += 0.62;
  if (sLines) {
    slide.addText(subText, { x: IX, y: cy, w: IW, h: 0.19 * sLines + 0.03, fontFace: FONT, fontSize: 11, color: C.text2, margin: 0, valign: 'top', isTextBox: true });
    cy += 0.19 * sLines + 0.04;
  }
  if (d) {
    slide.addText(d.text, { x: IX, y: cy, w: IW, h: 0.19 * dLines + 0.03, fontFace: FONT, fontSize: 11, bold: true, color: TONE[d.tone], margin: 0, valign: 'top', isTextBox: true });
    cy += 0.19 * dLines + 0.04;
  }
  if (second) {
    slide.addText([
      { text: String(hd.secondary.value ?? '—'), options: { bold: true, color: C.text } },
      { text: ` ${cut(hd.secondary.label, 40)}`, options: { color: C.text2 } },
    ], { x: IX, y: cy, w: IW, h: 0.19 * secLines + 0.03, fontFace: FONT, fontSize: 11, margin: 0, valign: 'top', isTextBox: true });
    cy += 0.19 * secLines + 0.04;
  }
  if (hasSplit) cy += splitRow(slide, hd.split, IX, cy + 0.02, IW, 11) + 0.04;
  if (tCard) {
    slide.addText([
      { text: 'Trend: ', options: { color: C.text3 } },
      { text: tCard, options: { color: trend.missing ? C.text3 : C.text2 } },
    ], { x: IX, y: cy + 0.02, w: IW, h: 0.17 * tLines + 0.04, fontFace: FONT, fontSize: 10, margin: 0, valign: 'top', isTextBox: true });
  }

  // facts under the card: small grey label, bold value (1–2 lines); what doesn't fit goes into the speaker notes
  const facts = (r.facts || []).map((f) => ({ label: String(f.label), value: String(f.value ?? '') }));
  let fy = TOP + cardH + 0.2;
  let shown = 0;
  for (const f of facts) {
    const vl = Math.min(2, lines(f.value, 12, LW, true));
    const blockH = 0.17 + 0.2 * vl;
    if (fy + blockH > BOTTOM + 0.05) break;
    slide.addText([
      { text: cut(f.label, 48), options: { fontSize: 10, color: C.text3, breakLine: true } },
      { text: cut(f.value, 70), options: { fontSize: 12, bold: true, color: C.text } },
    ], { x: LX, y: fy, w: LW, h: blockH, fontFace: FONT, margin: 0, valign: 'top', isTextBox: true });
    fy += blockH + 0.08;
    shown += 1;
  }
  if (shown < facts.length) {
    notes.push(`More facts: ${facts.slice(shown).map((f) => `${f.label}: ${f.value}`).join(' · ')}`);
  }

  // ----- right: chart (or table) -----
  const RX = LX + LW + 0.35;
  const RW = W - M - RX;
  const chart = kpi.chart === 'table' ? null : r.chart || r.trend?.chart;
  const chartTitle = kpi.chart === 'table' ? '' : r.chart ? r.chart.title || '' : r.trend?.title || '';
  const head = (text) => {
    if (!text) return TOP;
    const t = cut(text, 110);
    const n = Math.min(2, lines(t, 12, RW, true));
    slide.addText(t, { x: RX, y: TOP, w: RW, h: 0.2 * n + 0.06, fontFace: FONT, fontSize: 12, bold: true, color: C.text2, margin: 0, valign: 'top', isTextBox: true });
    return TOP + 0.2 * n + 0.14;
  };
  // with a slide design the chart sits on a white panel, so the design's graphics (e.g. the swoosh) don't run through it
  if (deck.design) {
    slide.addShape('roundRect', { x: RX - 0.15, y: TOP - 0.08, w: RW + 0.3, h: BOTTOM - TOP + 0.16, rectRadius: 0.1, fill: { color: C.white, transparency: PANEL_TRANSPARENCY }, line: { color: C.grid, width: 0.75 }, objectName: 'Chart panel' });
  }
  const spec = chart ? chartSpec(pptx, chart, { x: RX, y: TOP, w: RW, h: BOTTOM - TOP }) : null;
  let more = null;
  if (spec) {
    const opts = spec[spec.length - 1];
    more = opts._more || null;
    delete opts._more;
    opts.y = head(chartTitle);
    opts.h = BOTTOM - opts.y;
    slide.addChart(...spec);
  } else if (r.table?.columns?.length || r.extra?.rows?.length) {
    // "Table only": the KPI's table, else its list (sn-mi-month keeps its incident table there)
    const ty = head(chartTitle);
    more = addTable(slide, r.table?.columns?.length ? r.table : r.extra, RX, ty, RW, BOTTOM - ty);
  } else {
    slide.addText('No chart for this KPI.', { x: RX, y: TOP, w: RW, h: 0.3, fontFace: FONT, fontSize: 12, color: C.text3, margin: 0, isTextBox: true });
  }
  if (more) notes.push(`${more} shown on the slide.`);

  // per-row details that the app shows on hover (e.g. the four times of every Major Incident)
  const tipRows = (chart?.items || []).filter((it) => it.tip?.length);
  if (tipRows.length) {
    notes.push(tipRows.map((it) => `${it.label}${it.valueLabel ? ` (${it.valueLabel})` : ''}: ${it.tip.map((t) => `${t.label} ${t.value}`).join(' · ')}`).join('\n'));
  }
  if (r.trend?.title && chart !== r.trend.chart) notes.push(`Trend (in reportOS): ${r.trend.title}${r.trend.note ? ` — ${r.trend.note}` : ''}`);
  for (const ex of [r.extra, ...(r.extras || [])].filter((x) => x?.rows?.length)) {
    notes.push(`${ex.title}:\n${ex.rows.slice(0, 15).map((row) => row.map((c, i) => `${ex.columns[i]}: ${c}`).join(' · ')).join('\n')}${ex.rows.length > 15 ? `\n… ${ex.rows.length - 15} more` : ''}`);
  }
  (r.notes || []).forEach((n) => notes.push(n));
  if (tNote) notes.push(`Trend: ${tNote}.`);
  slide.addNotes(notes.join('\n\n'));
}

// ---------- deck ----------

/**
 * @param items [{ kpi, result, conn }] in slide order (result = the KPI's entry of the week snapshot's results or of
 *   latest.json, conn = { type, name } or null)
 * @param week the finished week the results are of (week snapshot's period { from, to, week, label }) → texts and file
 *   name name that week ("in week 50"); null = live values (latest.json)
 * @param trendBase a saved snapshot (index entry), or PREVIOUS (each KPI against its own previous week) → a trend
 *   barometer on every tile and KPI slide; null = none
 * @param design slide design (report-os-data config/slides-design.json) drawn on every slide; null = plain white
 * @returns a pptxgenjs presentation — call writeFile({ fileName }) in the browser.
 */
export async function buildKpiDeck({ project, items: plain, view = 'week', generatedAt = null, trendBase = null, week = null, design = null }) {
  if (week) view = 'week';
  const items = plain.map((it) => {
    const result = forWeek(it.result, week?.week);
    return { ...it, result, trend: trendOf(it.kpi.id, view, result, trendBase) };
  });
  const deck = { view, generatedAt, base: trendBase, week, design };
  const flagCodes = items.flatMap((it) => (pickView(it.result, view)?.headline?.split || []).map((x) => x.flag).filter(Boolean));
  FLAGS = flagCodes.length && typeof fetch === 'function' && typeof FileReader !== 'undefined' ? await loadFlags(flagCodes) : new Map();
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
  pptx.author = 'reportOS';
  pptx.title = `${project.name || project.id} — KPI slides`;
  pptx.subject = `${view === 'week' ? 'Weekly' : 'Monthly'} KPIs, ${deckPeriod(view, generatedAt, week).label}`;
  layout(pptx, project, design);

  pptx.addSection({ title: 'Overview' });
  const pages = Math.max(1, Math.ceil(items.length / overviewPerSlide(!!trendBase)));
  const per = Math.ceil(items.length / pages) || 1;
  for (let p = 0; p < pages; p++) addOverview(pptx, project, items.slice(p * per, (p + 1) * per), deck, p + 1, pages);

  pptx.addSection({ title: 'KPI details' });
  items.forEach((it) => addKpiSlide(pptx, it, deck));
  return pptx;
}

const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

/**
 * The .pptx bytes without the folder entries pptxgenjs puts into the ZIP — OneDrive / SharePoint / Teams
 * have failed to open or co-edit files that contain them. type: 'blob' (browser) | 'nodebuffer' (tests).
 */
export async function packDeck(pptx, type = 'blob') {
  const { default: JSZip } = await import('jszip');
  const src = await JSZip.loadAsync(await pptx.write({ outputType: 'uint8array', compression: false }));
  const out = new JSZip();
  for (const [name, entry] of Object.entries(src.files)) {
    if (!entry.dir) out.file(name, await entry.async('uint8array'), { createFolders: false });
  }
  return out.generateAsync({ type, mimeType: PPTX_MIME, compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

/** Builds the deck and starts the download in the browser; resolves with the file name. */
export async function downloadKpiDeck(args) {
  const pptx = await buildKpiDeck(args);
  const fileName = deckFileName(args.project, args.week ? 'week' : args.view, args.generatedAt, args.week || null);
  const blob = await packDeck(pptx, 'blob');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
  return fileName;
}
