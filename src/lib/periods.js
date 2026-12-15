// The period a KPI value is about, as dates. The job (report-os-data .github/scripts/lib/periods.mjs) adds
// view.range = { kind: 'week' | 'month', from, to, through, basis: 'schedule' | 'events', week?, count? } to every KPI
// view whose value is about the current week / month (and to multi-week KPIs). Older results have none — then the
// tile falls back to the old "this week" / "this month".

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const d = (x) => Number(x.slice(8, 10));
const m = (x) => MON[Number(x.slice(5, 7)) - 1];
const y = (x) => x.slice(0, 4);

/** "14–20 Dec 2026", "30 Nov – 6 Dec 2026", "28 Dec 2026 – 3 Jan 2027", "15 Dec 2026". */
export function dateSpan(from, to) {
  if (from === to) return `${d(from)} ${m(from)} ${y(from)}`;
  if (y(from) !== y(to)) return `${d(from)} ${m(from)} ${y(from)} – ${d(to)} ${m(to)} ${y(to)}`;
  if (from.slice(0, 7) === to.slice(0, 7)) return `${d(from)}–${d(to)} ${m(to)} ${y(to)}`;
  return `${d(from)} ${m(from)} – ${d(to)} ${m(to)} ${y(to)}`;
}

const lastDay = (r) => (r.through && r.through < r.to ? r.through : r.to);
export const isRunning = (r) => !!r?.through && r.through < r.to;

/**
 * "Week 51 · 14–20 Dec 2026", "Week 51 · 14–15 Dec 2026 (so far)", "December 2026 · 1–31 Dec",
 * "December 2026 · 1–15 Dec (so far)", "Last 8 weeks · 26 Oct – 15 Dec 2026 (so far)".
 * short = for tight spaces: "Week 51 · 14–20 Dec", "Week 51 · 14–15 Dec, so far", "Dec 2026 · 1–31", "Dec 2026 · 1–15, so far".
 */
export function periodText(r, { short = false, tiny = false } = {}) {
  if (!r?.from || !r?.to) return '';
  const end = lastDay(r);
  // tiny = the dates alone: "14–20 Dec", "1–15 Dec, so far" (the slide's subtitle names the week / month)
  if (tiny) return `${dateSpan(r.from, end).replace(/ \d{4}(?= –|$)/g, '')}${isRunning(r) ? ', so far' : ''}`;
  if (short) {
    const sf = isRunning(r) ? ', so far' : '';
    const noYear = (t) => t.replace(/ \d{4}(?= –|$)/g, '');
    if (r.count) return `Last ${r.count} ${r.kind}s · ${noYear(dateSpan(r.from, end))}${sf}`;
    if (r.kind === 'year') return `${y(r.from)} · ${noYear(dateSpan(r.from, end))}${sf}`;
    if (r.kind === 'week') return `Week ${r.week} · ${noYear(dateSpan(r.from, end))}${sf}`;
    return `${m(r.from)} ${y(r.from)} · ${d(r.from)}–${d(end)}${sf}`;
  }
  const sofar = isRunning(r) ? ' (so far)' : '';
  if (r.count) return `Last ${r.count} ${r.kind}s · ${dateSpan(r.from, end)}${sofar}`;
  if (r.kind === 'year') return `${y(r.from)} · ${dateSpan(r.from, end).replace(/ \d{4}$/, '')}${sofar}`;
  if (r.kind === 'week') return `Week ${r.week} · ${dateSpan(r.from, end)}${sofar}`;
  const span = dateSpan(r.from, end).replace(/ \d{4}$/, '');
  return `${MONTHS[Number(r.from.slice(5, 7)) - 1]} ${y(r.from)} · ${span}${sofar}`;
}

/** What the dates mean: the whole period from the work schedule, or data up to the last calculation. */
export function periodHint(r) {
  if (!r?.from) return '';
  const unit = r.count ? `${r.count} ${r.kind}s` : r.kind;
  if (r.kind === 'year') return isRunning(r) ? `the year so far — counted up to ${dateSpan(r.through, r.through)}, from 0 again on 1 January` : 'the whole year';
  if (r.basis === 'schedule') return `whole ${unit} from the PeopleOS work schedule, planned days included`;
  if (isRunning(r)) return `data up to ${dateSpan(r.through, r.through)} (last calculation) — the ${r.count ? 'current ' : ''}${r.kind} isn’t over yet`;
  if (r.count) return '';
  return r.kind === 'week' ? 'the whole week, Monday to Sunday' : 'the whole month';
}

/** Demo / tests: the range of the current week or month of a day (same as the job's). */
export function currentRange(kind, day, basis) {
  const t = new Date(`${day}T00:00:00Z`);
  const dow = t.getUTCDay() || 7;
  const shift = (n) => { const x = new Date(t); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  let from, to, week;
  if (kind === 'week') {
    from = shift(1 - dow); to = shift(7 - dow);
    const th = new Date(`${from}T00:00:00Z`); th.setUTCDate(th.getUTCDate() + 3);
    week = Math.ceil(((th - Date.UTC(th.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  } else {
    from = `${day.slice(0, 7)}-01`;
    to = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).toISOString().slice(0, 10);
  }
  return { basis, kind, from, to, ...(week ? { week } : {}), through: basis === 'schedule' || day >= to ? to : day };
}
