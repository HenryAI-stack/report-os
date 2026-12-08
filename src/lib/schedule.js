// Report schedule texts and dates. The job that sends the reports (report-os-data .github/scripts/report.mjs,
// reportDueDay) uses the same fields: weeklyDay = ISO weekday 1 (Mon) … 7 (Sun), monthlyDay = 1…28; default Monday / 1st.

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const dayNum = (v, lo, hi, fallback) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : fallback; };
export const weeklyDay = (p) => dayNum(p?.weeklyDay, 1, 7, 1);
export const monthlyDay = (p) => dayNum(p?.monthlyDay, 1, 28, 1);
export const ordinal = (n) => `${n}${[11, 12, 13].includes(n % 100) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th')}`;

/** Short: "Weekly · Thursday", "Monthly · 15th". */
export function scheduleLabel(p) {
  if (p?.schedule === 'weekly') return `Weekly · ${WEEKDAYS[weeklyDay(p) - 1]}`;
  if (p?.schedule === 'monthly') return `Monthly · ${ordinal(monthlyDay(p))}`;
  return { daily: 'Daily', manual: 'Manual only' }[p?.schedule] || '—';
}

/** Long: when the report goes out and what it covers. */
export function scheduleText(p) {
  if (p?.schedule === 'weekly') return `Every ${WEEKDAYS[weeklyDay(p) - 1]} around 07:00 (Warsaw), covering the last finished week (Mon–Sun).`;
  if (p?.schedule === 'monthly') return `On the ${ordinal(monthlyDay(p))} of each month around 07:00 (Warsaw), covering the last finished month.`;
  if (p?.schedule === 'daily') return 'Every day around 07:00 (Warsaw), covering the current week up to yesterday.';
  return 'Manual only — reports go out when you press “Send now”.';
}

/** Date of the next scheduled report (from today on; today only while it is still before about 07:00 in Warsaw). */
export function nextReportDate(p, now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, x.value]));
  const d = new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day, 12));
  if (+parts.hour >= 7) d.setUTCDate(d.getUTCDate() + 1);
  for (let i = 0; i < 62; i++, d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.getUTCDay() || 7;
    if (p?.schedule === 'daily' || (p?.schedule === 'weekly' && iso === weeklyDay(p)) || (p?.schedule === 'monthly' && d.getUTCDate() === monthlyDay(p))) return d;
  }
  return null;
}
export const fmtNext = (d) => (d ? d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' }) : '');
