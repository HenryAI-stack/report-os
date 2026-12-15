// Saved KPI snapshots: taken by hand (e.g. when the weekly report is prepared) or by the weekly automatic run
// (report-os-data collect.yml MODE=snapshot, .github/scripts/lib/snapshots.mjs — keep both formats identical) and compared later
// with the current values or with each other. Pure helpers — storage lives in store.js.

export const VIEWS = ['week', 'month'];
const STATUS_RANK = { good: 3, warn: 2, bad: 1 };

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** One KPI result in one view → the values a snapshot keeps. */
function viewValues(result, view) {
  if (!result) return null;
  const r = result.views ? (result.views[view] ? { ...result, ...result.views[view] } : null) : result;
  if (!r) return null;
  if (r.status === 'error') return { value: null, unit: '', status: 'error', better: null, label: r.error || 'Error', secondary: null, facts: [], period: '' };
  const h = r.headline || {};
  return {
    value: num(h.value) ?? (h.value == null ? null : String(h.value)),
    unit: h.unit || '',
    status: r.status || 'none',
    better: h.delta?.better ?? null,
    label: h.label || '',
    secondary: h.secondary ? { value: h.secondary.value ?? null, label: h.secondary.label || '' } : null,
    facts: (r.facts || []).map((f) => ({ label: String(f.label), value: String(f.value ?? '') })),
    period: r.period || '',
  };
}

/** ISO week number of a date. */
export function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
}
export const defaultLabel = (d = new Date()) => `Week ${isoWeek(d)} report`;

// ---------- week snapshots ----------
// The snapshot run (report-os-data collect.yml MODE=snapshot: Mondays 08:00 automatically, or "Save last week's snapshot" in
// the slides dialog) computes the KPIs of the last finished week as of its Sunday and stores asOf + period, and the full
// results (charts, tables) in saved/<id>.results.json. Snapshots saved by hand hold the values of their moment instead.

/** A snapshot of a whole finished week (has the week's full results for the slides). */
export const isWeekSnapshot = (s) => !!(s?.asOf && s.period?.label);

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shiftDay = (day, n) => { const t = new Date(`${day}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
/** Today (YYYY-MM-DD) in Warsaw — the jobs' calendar. */
export const warsawToday = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(d);

/**
 * The last finished week (Mon–Sun) before a YYYY-MM-DD day (on a Sunday: the week before) — identical to the job's
 * finishedWeek in report-os-data .github/scripts/lib/snapshots.mjs. → { asOf, from, to, week, label: "Week 50 · 7–13 Dec 2026" }
 */
export function finishedWeek(day = warsawToday()) {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay() || 7;
  const to = shiftDay(day, -dow);
  const from = shiftDay(to, -6);
  const d = (x) => Number(x.slice(8));
  const m = (x) => MON[Number(x.slice(5, 7)) - 1];
  const span = from.slice(0, 7) === to.slice(0, 7) ? `${d(from)}–${d(to)} ${m(to)}` : `${d(from)} ${m(from)}–${d(to)} ${m(to)}`;
  const week = isoWeek(new Date(`${to}T12:00:00`));
  return { asOf: to, from, to, week, label: `Week ${week} · ${span} ${to.slice(0, 4)}` };
}

/** All KPI values of a project as they are now (latest calculation) → a snapshot. */
export function buildSnapshot(project, latest, { id, label, takenAt } = {}) {
  const results = new Map((latest?.kpis || []).map((r) => [r.id, r]));
  return {
    id: id || `s${Date.now().toString(36)}`,
    takenAt: takenAt || new Date().toISOString(),
    label: (label || '').trim() || defaultLabel(),
    computedAt: latest?.generatedAt || null,
    kpis: (project.kpis || []).map((k) => {
      const r = results.get(k.id);
      return { id: k.id, name: k.name, template: k.template, ...Object.fromEntries(VIEWS.map((v) => [v, viewValues(r, v)])) };
    }),
  };
}

/** The yearly index keeps only what comparisons and trends need (value, unit, status, direction); the rest is in the full file. */
export const indexEntry = (s) => ({
  ...s,
  kpis: s.kpis.map((k) => ({ id: k.id, name: k.name, ...Object.fromEntries(VIEWS.map((v) => [v, k[v] && { value: k[v].value, unit: k[v].unit, status: k[v].status, better: k[v].better }])) })),
});

const round = (x) => (Math.abs(x) >= 10 ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100);

export const unitText = (v, unit) => (unit === '%' ? '%' : unit ? ` ${unit}` : '');
export const fmtValue = (v, unit) => {
  if (v == null) return '—';
  if (typeof v !== 'number') return `${v}${unitText(v, unit)}`;
  return `${Number.isInteger(v) ? v.toLocaleString() : round(v).toLocaleString()}${unitText(v, unit)}`;
};

/**
 * One KPI compared between two snapshots (base = older, target = newer, either may be the "now" snapshot).
 * history = every snapshot in time order (the trend), already including "now" if wanted.
 */
export function compareKpi(kpiId, base, target, history, view) {
  const pick = (s) => s?.kpis.find((k) => k.id === kpiId)?.[view] || null;
  const before = pick(base), after = pick(target);
  const b = num(before?.value), a = num(after?.value);
  const series = history.map((s) => ({ id: s.id, label: s.label, at: s.computedAt || s.takenAt, value: num(pick(s)?.value), unit: pick(s)?.unit || '' }));
  const out = { before, after, series, tone: 'none', diff: null, pct: null, statusMove: null };
  if (before && after && before.status !== after.status && STATUS_RANK[before.status] && STATUS_RANK[after.status]) {
    out.statusMove = STATUS_RANK[after.status] > STATUS_RANK[before.status] ? 'better' : 'worse';
  }
  if (a == null || b == null) return out;
  const diff = round(a - b);
  out.diff = diff;
  out.pct = after.unit !== '%' && b !== 0 ? Math.round(((a - b) / Math.abs(b)) * 100) : null;
  const better = after.better || before.better || null;
  if (diff === 0) out.tone = 'flat';
  else if (!better) out.tone = 'neutral';
  else out.tone = (diff > 0) === (better === 'up') ? 'good' : 'bad';
  return out;
}

/** Text of a change: "+3 min (+12%)", "−1.8 pts". */
export function fmtChange(c) {
  if (c.diff == null) return '';
  if (c.diff === 0) return '±0';
  const u = Math.abs(c.diff) === 1 && /^([a-z]+ )*[a-z]{3,}s$/.test(c.after.unit || '') ? c.after.unit.slice(0, -1) : c.after.unit; // +1 incident, +1 assignment group
  const unit = c.after.unit === '%' ? ' pts' : u ? ` ${u}` : '';
  const sign = c.diff > 0 ? '+' : '−';
  const pct = c.pct != null && Math.abs(c.pct) > 0 ? ` (${c.pct > 0 ? '+' : '−'}${Math.abs(c.pct)}%)` : '';
  return `${sign}${Math.abs(c.diff).toLocaleString()}${unit}${pct}`;
}

/** Demo: the full results of a demo week snapshot — the current results with the snapshot's headline values and status. */
export function demoWeekResults(latest, snap) {
  const vals = new Map((snap.kpis || []).map((k) => [k.id, k]));
  return {
    version: 1, id: snap.id, asOf: snap.asOf, period: snap.period, generatedAt: snap.computedAt,
    kpis: (latest?.kpis || []).map((r) => {
      const c = structuredClone(r);
      for (const v of VIEWS) {
        const x = c.views?.[v];
        const s = vals.get(r.id)?.[v];
        if (x?.headline && s && typeof s.value === 'number') { x.headline.value = s.value; x.status = s.status; }
        // the snapshot's week, as the job writes it for a week computed as of its Sunday
        if (v === 'week' && x?.range && snap.period) x.range = { ...x.range, from: snap.period.from, to: snap.period.to, week: snap.period.week, through: snap.period.to };
      }
      return c;
    }),
  };
}

/**
 * Demo history for the local demo store: four earlier weekly snapshots around the current values — the first one saved
 * by hand, the others week snapshots (asOf + period) like the Monday run. The last finished week is left out, so the
 * slides dialog offers "Save last week's snapshot".
 */
export function demoSnapshots(project, latest) {
  if (!latest) return [];
  const now = buildSnapshot(project, latest, { label: 'now' });
  const factors = [[1.18, 1.1], [1.07, 1.05], [0.94, 0.98], [1.06, 1.03]];
  return factors.map(([fw, fm], i) => {
    const d = new Date(Date.now() - (factors.length - i) * 7 * 86400000);
    const wk = i > 0 ? finishedWeek(warsawToday(d)) : null;
    const scale = (vals, f, k) => {
      if (!vals || typeof vals.value !== 'number') return vals;
      const odd = k % 3 === 0 ? 2 - f : f; // not every KPI moves the same way
      let value = round(vals.value * odd);
      if (vals.unit === '%') value = Math.min(100, value);
      if (Number.isInteger(vals.value)) value = Math.round(value);
      return { ...vals, value, facts: vals.facts.map((x) => ({ ...x, value: `${x.value}${i === 0 ? ' (demo, earlier)' : ''}` })) };
    };
    return {
      ...now,
      id: `demo${i}`,
      takenAt: d.toISOString(),
      computedAt: d.toISOString(),
      label: wk ? `Week ${wk.week} · automatic` : defaultLabel(d),
      ...(wk ? { auto: true, asOf: wk.asOf, period: { from: wk.from, to: wk.to, week: wk.week, label: wk.label } } : {}),
      kpis: now.kpis.map((k, ki) => ({ ...k, week: scale(k.week, fw, ki), month: scale(k.month, fm, ki) })),
    };
  });
}
