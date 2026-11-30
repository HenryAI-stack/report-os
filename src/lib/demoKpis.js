// Demo KPI results for `npm run dev` with VITE_DEV_BYPASS=1 (no GitHub access).
// Same shape as report-os-data/.github/scripts/collect.mjs output.

const NAMES = {
  Bangalore: ['Demo Ravi', 'Demo Priya', 'Demo Arjun'],
  Warsaw: ['Demo Łukasz', 'Demo Anna', 'Demo Marek'],
  'Mexico City': ['Demo Sofía', 'Demo Diego', 'Demo Ana'],
};
const WEEKS = ['Wk 42 · 12 Oct', 'Wk 43 · 19 Oct', 'Wk 44 · 26 Oct', 'Wk 45 · 2 Nov', 'Wk 46 · 9 Nov', 'Wk 47 · 16 Nov', 'Wk 48 · 23 Nov', 'Wk 49 · 30 Nov'];

function coverage(o) {
  const centers = (o.centers?.length ? o.centers : Object.keys(NAMES));
  const base = { Bangalore: [100, 100, 100, 100, 90, 100, 100, 100], Warsaw: [100, 100, 100, 100, 100, 83.3, 100, 100], 'Mexico City': [100, 100, 100, 100, 100, 100, 100, 100] };
  const all = WEEKS.map((_, i) => Math.round((centers.reduce((n, c) => n + base[c][i], 0) / centers.length) * 10) / 10);
  const lowest = Math.min(...centers.flatMap((c) => base[c]));
  const target = Number(o.target ?? 100), warn = Number(o.warn ?? 95);
  return {
    status: lowest >= target ? 'good' : lowest >= warn ? 'warn' : 'bad',
    headline: { value: Math.round((all.reduce((a, b) => a + b, 0) / all.length) * 10) / 10, unit: '%', label: 'average over 8 weeks' },
    facts: [{ label: 'This week', value: '100%' }, { label: 'Lowest center-week', value: '83.3% (Warsaw, Wk 47 · 16 Nov)' }, { label: 'Gap days (nobody on duty)', value: 0 }, { label: 'Days below staffing', value: 3 }],
    chart: {
      kind: 'line', unit: '%', categories: WEEKS,
      series: [...centers.map((c) => ({ name: c, values: base[c] })), ...(centers.length > 1 ? [{ name: 'All centers', values: all, emphasis: true }] : [])],
      reference: [{ value: target, label: `Target ${target}%`, kind: 'target' }], yMin: 80, yMax: 100,
    },
    table: {
      columns: ['Week', ...centers, ...(centers.length > 1 ? ['All'] : []), 'Gap days', 'Days below staffing'],
      rows: WEEKS.map((w, i) => [w, ...centers.map((c) => `${base[c][i]}%`), ...(centers.length > 1 ? [`${all[i]}%`] : []), 0, base.Warsaw[i] < 100 ? 2 : base.Bangalore[i] < 100 ? 1 : 0]),
    },
    notes: ['Coverage = staffed slots ÷ required slots (2 people on weekdays, 1 on weekends and public holidays).', 'Demo data.'],
    period: 'Last 8 weeks (incl. current): 12 Oct – 6 Dec 2026',
  };
}

function workload(o) {
  const cap = Number(o.maxHours || 40);
  const rows = [
    ['Bangalore', 24, 34.7, 40], ['Bangalore', 24, 36, 40], ['Bangalore', 24, 34.7, 40],
    ['Warsaw', 32, 37.3, 48], ['Warsaw', 32, 36, 40], ['Warsaw', 32, 33.6, 40],
    ['Mexico City', 32, 36, 40], ['Mexico City', 32, 35.2, 40], ['Mexico City', 32, 36, 40],
  ].filter(([c]) => !o.centers?.length || o.centers.includes(c));
  const count = {};
  const items = rows.map(([c, min, avg, max]) => {
    count[c] = (count[c] || 0);
    const label = NAMES[c][count[c]++];
    return { label, group: c, min, avg, max, maxWeek: 'Wk 46 · 9 Nov', total: Math.round(avg * 6), weeks: 6, leaveWeeks: 0, overCap: max > cap ? 1 : 0, flag: max > cap ? 'bad' : null };
  });
  const over = items.filter((i) => i.max > cap);
  return {
    status: over.length ? 'bad' : 'good',
    headline: { value: Math.max(...items.map((i) => i.max)), unit: 'h', label: 'highest week (Demo Łukasz, Wk 46 · 9 Nov)' },
    facts: [{ label: `People above ${cap} h in a week`, value: over.length }, { label: 'Weeks evaluated', value: 6 }, { label: 'Lowest weekly hours (excl. leave weeks)', value: '24 h' }],
    chart: { kind: 'range', unit: 'h', items, reference: [{ value: cap, label: `${cap} h cap`, kind: 'limit' }] },
    table: { columns: ['Name', 'Center', 'Weeks', 'Min h', 'Avg h', 'Max h', 'Total h', `Weeks > ${cap} h`, 'Weeks with leave'], rows: items.map((i) => [i.label, i.group, i.weeks, i.min, i.avg, i.max, i.total, i.overCap, i.leaveWeeks]) },
    notes: ['Hours = shifts × 8 h per Mon–Sun week; weeks crossing the period edge count in full.', 'Demo data.'],
    period: 'Current month: 1 Nov – 30 Nov 2026',
  };
}

function absence(o) {
  const data = { Bangalore: [[5, 0, 0], [0, 2, 0], [0, 0, 0]], Warsaw: [[12, 3, 0], [8, 0, 1], [3, 1, 0]], 'Mexico City': [[10, 1, 0], [0, 4, 0], [6, 0, 2]] };
  const items = Object.entries(data).filter(([c]) => !o.centers?.length || o.centers.includes(c))
    .flatMap(([c, rows]) => rows.map(([vacation, sick, other], i) => ({ label: NAMES[c][i], group: c, values: { vacation, sick, other }, total: vacation + sick + other })))
    .sort((a, b) => a.group === b.group ? b.total - a.total : 0);
  const sum = (k) => items.reduce((n, i) => n + i.values[k], 0);
  const total = items.reduce((n, i) => n + i.total, 0);
  return {
    status: 'info',
    headline: { value: total, unit: 'days', label: `absence days · ${Math.round((total / (items.length * 230)) * 1000) / 10}% of working days` },
    facts: [{ label: 'Vacation', value: `${sum('vacation')} days` }, { label: 'Sick', value: `${sum('sick')} days` }, { label: 'Other', value: `${sum('other')} days` }, { label: 'Absent today', value: 'Demo Diego (Sick)' }],
    chart: { kind: 'stacked', unit: 'days', keys: [{ key: 'vacation', label: 'Vacation' }, { key: 'sick', label: 'Sick' }, { key: 'other', label: 'Other' }], items },
    table: { columns: ['Name', 'Center', 'Vacation', 'Sick', 'Other', 'Total', 'Working days', 'Absence rate'], rows: items.map((i) => [i.label, i.group, i.values.vacation, i.values.sick, i.values.other, i.total, 230, `${Math.round((i.total / 230) * 1000) / 10}%`]) },
    extra: { title: 'Upcoming absences — next 30 days', columns: ['Name', 'Center', 'Type', 'From', 'To', 'Working days'], rows: [['Demo Ravi', 'Bangalore', 'Vacation', '7 Dec', '11 Dec', 5], ['Demo Anna', 'Warsaw', 'Vacation', '21 Dec', '31 Dec', 6]], empty: 'No absences planned in this window.' },
    notes: ['Days = Mon–Fri working days at the person’s center (public holidays excluded).', 'Demo data.'],
    period: 'Year to date: 1 Jan – 30 Nov 2026',
  };
}

const FNS = { 'weekly-coverage': coverage, 'workload-hours': workload, 'absence-overview': absence };

export function demoSnapshot(project, requestId) {
  return {
    requestId, projectId: project.id, generatedAt: new Date().toISOString(), today: new Date().toISOString().slice(0, 10), durationMs: 1200, trigger: 'manual', runUrl: '#',
    kpis: (project.kpis || []).map((k) => {
      const fn = FNS[k.template];
      const base = { id: k.id, name: k.name, template: k.template, apiId: k.apiId, chart: k.chart, options: k.options };
      return fn ? { ...base, ...fn(k.options || {}), source: 'PeopleOS (demo)' } : { ...base, status: 'error', error: 'Unknown template (demo)' };
    }),
  };
}
