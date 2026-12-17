import { currentRange } from './periods.js';
// Demo KPI results for `npm run dev` with VITE_DEV_BYPASS=1 (no GitHub access).
// Same shape as report-os-data/.github/scripts/collect.mjs output.

const NAMES = {
  Bangalore: ['Demo Ravi', 'Demo Priya', 'Demo Arjun'],
  Warsaw: ['Demo Łukasz', 'Demo Anna', 'Demo Marek'],
  'Mexico City': ['Demo Sofía', 'Demo Diego', 'Demo Ana'],
};
const MONTHS6 = ['Jul 26', 'Aug 26', 'Sep 26', 'Oct 26', 'Nov 26', 'Dec 26'];
const WEEKS = ['Wk 42 · 12 Oct', 'Wk 43 · 19 Oct', 'Wk 44 · 26 Oct', 'Wk 45 · 2 Nov', 'Wk 46 · 9 Nov', 'Wk 47 · 16 Nov', 'Wk 48 · 23 Nov', 'Wk 49 · 30 Nov'];

function coverage(o) {
  const centers = (o.centers?.length ? o.centers : Object.keys(NAMES));
  const base = { Bangalore: [100, 100, 100, 100, 100, 100, 100, 100], Warsaw: [100, 100, 100, 100, 100, 85.7, 100, 100], 'Mexico City': [100, 100, 100, 100, 100, 100, 100, 100] };
  const all = WEEKS.map((_, i) => Math.round((centers.reduce((n, c) => n + base[c][i], 0) / centers.length) * 10) / 10);
  const lowest = Math.min(...centers.flatMap((c) => base[c]));
  const target = Number(o.target ?? 100), warn = Number(o.warn ?? 95);
  return {
    status: lowest >= target ? 'good' : lowest >= warn ? 'warn' : 'bad',
    headline: { value: 98.2, unit: '%', label: 'of days with every center covered, over 8 weeks', delta: { value: -1.8, previous: 100, unit: 'pts', better: 'up', label: 'vs previous 8 weeks' } },
    trend: {
      title: 'Monthly coverage — last 6 months',
      chart: {
        kind: 'line', unit: '%', categories: MONTHS6,
        series: [
          ...centers.map((c) => ({ name: c, values: { Bangalore: [null, null, 100, 100, 100, 100], Warsaw: [null, null, 100, 100, 96.7, 100], 'Mexico City': [null, null, 100, 100, 100, 100] }[c] })),
          ...(centers.length > 1 ? [{ name: 'All centers covered', values: [null, null, 100, 100, 96.7, 100], emphasis: true }] : []),
        ],
        reference: [{ value: target, label: `Target ${target}%`, kind: 'target' }], yMin: 90, yMax: 100,
      },
      table: { columns: ['Month', 'All'], rows: MONTHS6.map((mo, i) => [mo, [null, null, 100, 100, 98.9, 100][i] ?? 'no schedule']) },
      note: 'Months without a saved schedule are empty. (Demo data.)',
    },
    facts: [{ label: 'This week', value: '100%' }, { label: 'Lowest week', value: '85.7% (Wk 47 · 16 Nov)' }, { label: 'Days with a center uncovered', value: '1 of 56' }],
    chart: {
      kind: 'line', unit: '%', categories: WEEKS,
      series: [...centers.map((c) => ({ name: c, values: base[c] })), ...(centers.length > 1 ? [{ name: 'All centers covered', values: WEEKS.map((_, i) => Math.min(...centers.map((c) => base[c][i]))), emphasis: true }] : [])],
      reference: [{ value: target, label: `Target ${target}%`, kind: 'target' }], yMin: 80, yMax: 100,
    },
    table: {
      columns: ['Week', ...centers, ...(centers.length > 1 ? ['All centers covered'] : [])],
      rows: WEEKS.map((w, i) => [w, ...centers.map((c) => `${base[c][i]}%`), ...(centers.length > 1 ? [`${Math.min(...centers.map((c) => base[c][i]))}%`] : [])]),
    },
    notes: ['A day counts as covered only when every center in the chain (Bangalore → Warsaw → Mexico City) has at least one person on duty.', 'Demo data.'],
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
    headline: { value: Math.max(...items.map((i) => i.max)), unit: 'h', label: 'highest week (Demo Łukasz, Wk 46 · 9 Nov)', delta: { value: 8, previous: 40, unit: 'h', better: 'down', label: 'vs previous month' } },
    trend: {
      title: 'Team weekly hours per month — last 6 months',
      chart: {
        kind: 'line', unit: 'h', categories: MONTHS6,
        series: [{ name: 'Highest week', values: [null, null, 40, 40, 56, 40], color: 'viz-ink' }, { name: 'Average week', values: [null, null, 36.2, 35.8, 37.1, 34.6], color: 'viz-4' }],
        reference: [{ value: cap, label: `${cap} h cap`, kind: 'limit' }], yMin: 0, yMax: 56,
      },
      table: { columns: ['Month', 'Highest week h', 'Average week h'], rows: MONTHS6.map((mo, i) => [mo, [null, null, 40, 40, 56, 40][i] ?? '—', [null, null, 36.2, 35.8, 37.1, 34.6][i] ?? '—']) },
      note: 'Each week counts in the month of its Monday. (Demo data.)',
    },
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
    headline: { value: total, unit: 'days', label: `absence days · ${Math.round((total / (items.length * 230)) * 1000) / 10}% of working days`, delta: { value: null, previous: null, unit: 'days', better: null, label: 'vs same period last year', note: 'no leave recorded in PeopleOS for the comparison period' } },
    trend: {
      title: 'Absence days per month — last 6 months',
      chart: {
        kind: 'columns', unit: 'days', keys: [{ key: 'vacation', label: 'Vacation' }, { key: 'sick', label: 'Sick' }, { key: 'other', label: 'Other' }],
        items: [[4, 1, 0], [12, 0, 1], [6, 3, 0], [9, 2, 1], [8, 4, 1], [5, 1, 0]].map(([vacation, sick, other], i) => ({ label: MONTHS6[i], values: { vacation, sick, other }, total: vacation + sick + other })),
      },
      table: { columns: ['Month', 'Total'], rows: MONTHS6.map((mo, i) => [mo, [5, 13, 9, 12, 13, 6][i]]) },
      note: 'The current month counts up to today. (Demo data.)',
    },
    facts: [{ label: 'Vacation', value: `${sum('vacation')} days` }, { label: 'Sick', value: `${sum('sick')} days` }, { label: 'Other', value: `${sum('other')} days` }, { label: 'Absent today', value: 'Demo Diego (Sick)' }],
    chart: { kind: 'stacked', unit: 'days', keys: [{ key: 'vacation', label: 'Vacation' }, { key: 'sick', label: 'Sick' }, { key: 'other', label: 'Other' }], items },
    table: { columns: ['Name', 'Center', 'Vacation', 'Sick', 'Other', 'Total', 'Working days', 'Absence rate'], rows: items.map((i) => [i.label, i.group, i.values.vacation, i.values.sick, i.values.other, i.total, 230, `${Math.round((i.total / 230) * 1000) / 10}%`]) },
    extra: { title: 'Upcoming absences — next 30 days', columns: ['Name', 'Center', 'Type', 'From', 'To', 'Working days'], rows: [['Demo Ravi', 'Bangalore', 'Vacation', '7 Dec', '11 Dec', 5], ['Demo Anna', 'Warsaw', 'Vacation', '21 Dec', '31 Dec', 6]], empty: 'No absences planned in this window.' },
    notes: ['Days = Mon–Fri working days at the person’s center (public holidays excluded).', 'Demo data.'],
    period: 'Year to date: 1 Jan – 30 Nov 2026',
  };
}

function utilizationDemo(o) {
  const rows = [['Demo Ravi', 'Bangalore', 100], ['Demo Priya', 'Bangalore', 94.7], ['Demo Arjun', 'Bangalore', 105.3],
    ['Demo Łukasz', 'Warsaw', 120], ['Demo Anna', 'Warsaw', 95], ['Demo Marek', 'Warsaw', 80],
    ['Demo Sofía', 'Mexico City', 100], ['Demo Diego', 'Mexico City', 94.7], ['Demo Ana', 'Mexico City', 89.5]]
    .filter(([, c]) => !o.centers?.length || o.centers.includes(c));
  const g = [Number(o.greenMin ?? 85), Number(o.greenMax ?? 105)], a = [Number(o.amberMin ?? 70), Number(o.amberMax ?? 115)];
  const band = (u) => (u >= g[0] && u <= g[1] ? 'good' : u >= a[0] && u <= a[1] ? 'warn' : 'bad');
  return {
    status: rows.some(([, , u]) => band(u) === 'bad') ? 'bad' : rows.some(([, , u]) => band(u) === 'warn') ? 'warn' : 'good',
    headline: { value: 97.6, unit: '%', label: 'team utilization, Nov 26', delta: { value: 1.6, previous: 96, unit: 'pts', better: null, label: 'vs previous month' } },
    facts: [{ label: 'Highest', value: '120% (Demo Łukasz)' }, { label: 'Lowest', value: '80% (Demo Marek)' }, { label: `Outside ${g[0]}–${g[1]}%`, value: '2 of 9 people' }],
    chart: {
      kind: 'bars', unit: '%', reference: [{ value: 100, label: '100%', kind: 'target' }], band: { from: g[0], to: g[1], label: `target ${g[0]}–${g[1]}%` },
      items: rows.map(([label, group, value]) => ({ label, group, value, flag: band(value), detail: '152 h scheduled of 152 h available · 2 holidays · 0 leave days (demo)' })),
    },
    trend: {
      title: 'Utilization per month — last 6 months',
      chart: { kind: 'line', unit: '%', categories: MONTHS6, series: [{ name: 'Bangalore', values: [null, null, null, 96.7, 100, 92] }, { name: 'Warsaw', values: [null, null, null, 93.9, 98.3, 90] }, { name: 'Mexico City', values: [null, null, null, 93.9, 94.7, 91] }, { name: 'All centers (team)', values: [null, null, null, 94.8, 97.6, 91] , emphasis: true }], reference: [{ value: 100, label: '100%', kind: 'target' }], yMin: 60, yMax: 120 },
      table: { columns: ['Month', 'Team'], rows: MONTHS6.map((mo, i) => [mo, [null, null, null, '94.8%', '97.6%', '91%'][i] ?? 'no schedule']) },
      note: 'Demo data.',
    },
    table: { columns: ['Name', 'Center', 'Utilization'], rows: rows.map(([n, c, u]) => [n, c, `${u}%`]) },
    notes: ['Utilization = scheduled hours ÷ available hours (Mon–Fri minus national holidays minus leave). Demo data.'],
    period: 'Current month: 1 Nov – 30 Nov 2026',
  };
}

const SEVK = [{ key: 'critical', label: 'Critical', color: 'sev-critical' }, { key: 'error', label: 'Error', color: 'sev-error' }, { key: 'warning', label: 'Warning', color: 'sev-warning' }];
const cols = (rows) => rows.map(([label, c, e, w]) => ({ label, values: { critical: c, error: e, warning: w }, total: c + e + w }));
const lmDemo = {
  'lm-open-alerts': () => ({
    status: 'bad', headline: { value: 105, unit: 'open', label: 'open alerts now', delta: { value: 14, previous: 91, unit: 'alerts', better: 'down', label: 'vs end of previous month' } },
    facts: [{ label: 'Critical open', value: 6 }, { label: 'Error open', value: 19 }, { label: 'Warning open', value: 80 }, { label: 'Open longer than 30 days', value: 88 }, { label: 'Oldest open alert', value: '400 days (APSGPCYDC001P · WMI is not accessible)' }],
    chart: { kind: 'columns', unit: 'alerts', keys: SEVK, title: 'Open at the end of each month (current month = now)', items: cols([['Jun 26', 2, 8, 40], ['Jul 26', 3, 9, 44], ['Aug 26', 3, 11, 50], ['Sep 26', 4, 13, 56], ['Oct 26', 5, 15, 71], ['Nov 26', 6, 19, 80]]) },
    table: { columns: ['Month', 'Total open'], rows: [['Nov 26', 105]] },
    extra: { title: 'Longest-open alerts', columns: ['Device', 'Datasource', 'Severity', 'Days open'], rows: [['APSGPCYDC001P', 'WMI is not accessible', 'Warning', 400], ['USNBKAPCH201Q', 'Tomcat Threads-', 'Warning', 194]] },
    notes: ['Demo data.'], period: 'Last 6 months (incl. this month)',
  }),
  'lm-alert-volume': () => ({
    status: 'info', headline: { value: 380, unit: 'alerts', label: 'raised this month', delta: { value: -14, previous: 394, unit: 'alerts', better: 'down', label: 'vs previous month' } },
    facts: [{ label: 'Critical this month', value: 24 }, { label: 'Error this month', value: 78 }, { label: 'Warning this month', value: 278 }, { label: 'Noisiest device', value: 'SRV008 — 161 alerts' }],
    chart: { kind: 'columns', unit: 'alerts', keys: SEVK, title: 'New alerts per month', items: cols([['Jun 26', 20, 70, 300], ['Jul 26', 26, 81, 290], ['Aug 26', 22, 75, 280], ['Sep 26', 25, 80, 288], ['Oct 26', 28, 84, 282], ['Nov 26', 24, 78, 278]]) },
    table: { columns: ['Datasource', 'Alerts'], rows: [['Disk Usage', 384], ['WinService-', 379]] },
    extra: { title: 'Top 10 devices by alerts — last 6 months', columns: ['Device', 'Alerts', 'Critical', 'Error', 'Warning'], rows: [['SRV008', 161, 8, 36, 117], ['SRV003', 152, 12, 34, 106]] },
    notes: ['Demo data.'], period: 'Last 6 months (incl. this month)',
  }),
  'lm-resolve-time': () => ({
    status: 'good', headline: { value: 2.6, unit: 'h', label: 'median time to resolve this month', delta: { value: -0.3, previous: 2.9, unit: 'h', better: 'down', label: 'vs previous month' } },
    facts: [{ label: '90% resolved within', value: '13.4 h' }, { label: 'Critical median', value: '48 min (23 cleared)' }, { label: 'Error median', value: '5.3 h (74 cleared)' }],
    chart: { kind: 'line', unit: 'h', categories: MONTHS6, series: [{ name: 'Critical median', values: [1.1, 0.9, 1, 0.8, 1.2, 0.8], color: 'sev-critical' }, { name: 'Error median', values: [3.4, 3.9, 3.2, 3.1, 3.7, 5.3], color: 'sev-error' }], reference: [{ value: 4, label: 'Target 4 h', kind: 'target' }], yMin: 0, yMax: 7 },
    table: { columns: ['Month', 'Median'], rows: [['Nov 26', '2.6 h']] }, notes: ['Demo data.'], period: 'Last 6 months (incl. this month)',
  }),
  'lm-acknowledgement': () => ({
    status: 'warn', headline: { value: 75, unit: '%', label: 'acknowledged this month', delta: { value: -12.3, previous: 87.3, unit: 'pts', better: 'up', label: 'vs previous month' } },
    facts: [{ label: 'Acknowledged this month', value: '69 of 92' }, { label: 'Median time to acknowledge', value: '16 min' }, { label: 'Open and not acknowledged now', value: 10 }],
    chart: { kind: 'line', unit: '%', categories: MONTHS6, series: [{ name: 'Critical', values: [82, 90, 85, 80, 88, 58], color: 'sev-critical' }, { name: 'Error', values: [79, 84, 80, 78.5, 87, 79.5], color: 'sev-error' }, { name: 'All severities', values: [80, 85, 81, 78.7, 87.3, 75], emphasis: true, color: 'viz-ink' }], reference: [{ value: 90, label: 'Target 90%', kind: 'target' }], yMin: 0, yMax: 100 },
    trend: { title: 'Median time to acknowledge per month (minutes)', chart: { kind: 'line', unit: 'min', categories: MONTHS6, series: [{ name: 'Median minutes', values: [14, 18, 12, 15, 13, 16], color: 'viz-4' }], yMin: 0, yMax: 30 }, table: { columns: ['Month', 'Median'], rows: [['Nov 26', '16 min']] } },
    table: { columns: ['Month', 'Rate'], rows: [['Nov 26', '75%']] }, notes: ['Demo data.'], period: 'Last 6 months (incl. this month)',
  }),
};

const PK = [{ key: 'P1', label: 'P1', color: 'sev-critical' }, { key: 'P2', label: 'P2', color: 'sev-error' }, { key: 'P3', label: 'P3', color: 'sev-warning' }];
const pcols = (rows) => rows.map(([label, a, b, c]) => ({ label, values: { P1: a, P2: b, P3: c }, total: a + b + c }));
const snDemo = {
  'sn-mi-count': () => ({ status: 'info', headline: { value: 10, unit: 'incidents', label: 'major incidents this month', secondary: { value: 10, label: 'proposed incidents' }, delta: { value: 4, previous: 6, unit: '', better: 'down', label: 'vs previous month' } },
    facts: [{ label: 'P1 this month', value: 3 }, { label: 'P2 this month', value: 5 }, { label: 'Proposed as candidates this month', value: 10 }, { label: 'Candidates rejected this month', value: 1 }],
    chart: { kind: 'columns', unit: 'incidents', keys: PK, beside: { label: 'Proposed as candidates', color: 'viz-1' }, title: 'Major Incidents per month, by priority, with candidates proposed', items: pcols([['Jun 26', 4, 7, 1], ['Jul 26', 5, 8, 0], ['Aug 26', 3, 9, 2], ['Sep 26', 4, 8, 0], ['Oct 26', 4, 2, 0], ['Nov 26', 3, 5, 2]]).map((it, i) => ({ ...it, beside: [15, 17, 16, 14, 9, 10][i] })) },
    table: { columns: ['Month', 'Total'], rows: [['Nov 26', 10]] }, notes: ['Demo data.'], period: 'Last 6 months (incl. this month)' }),
  'sn-mi-open': () => ({ status: 'warn', headline: { value: 2, unit: 'open', label: 'open Major Incidents now', delta: { value: 1, previous: 1, unit: '', better: 'down', label: 'vs end of previous month' } },
    facts: [{ label: 'P1 open', value: 1 }, { label: 'Open longer than 24 h', value: 0 }, { label: 'Longest open', value: 'INC0000100 — 5.2 h' }],
    chart: { kind: 'columns', unit: 'incidents', keys: PK, title: 'Open at the end of each month', items: pcols([['Jun 26', 0, 1, 0], ['Jul 26', 0, 0, 0], ['Aug 26', 1, 0, 0], ['Sep 26', 0, 1, 0], ['Oct 26', 0, 1, 0], ['Nov 26', 1, 1, 0]]) },
    table: { columns: ['Month', 'Open'], rows: [['Nov 26', 2]] }, extra: { title: 'Open Major Incidents', columns: ['Number', 'Short description', 'Priority', 'Open for'], rows: [['INC0000100', 'VPN Gateway down', 'P1', '5.2 h'], ['INC0000102', 'SAP ERP slow', 'P2', '1.1 h']] }, notes: ['Demo data.'], period: 'Last 6 months (incl. this month)' }),
  'sn-mi-resolve': () => ({ status: 'warn', headline: { value: 6.6, unit: 'h', label: 'median time to resolve this month', delta: { value: 0.7, previous: 5.9, unit: 'h', better: 'down', label: 'vs previous month' } },
    facts: [{ label: 'Resolved this month', value: 9 }, { label: 'P1 median', value: '6.6 h' }, { label: 'Longest', value: '10.1 h (INC0000101 · SAP ERP)' }],
    chart: { kind: 'line', unit: 'h', categories: MONTHS6, series: [{ name: 'P1 median', values: [5, 7, 6, 12.3, 5.9, 6.6], color: 'sev-critical' }, { name: 'P2 median', values: [6, 5, 7, 5.4, 7.8, 4.5], color: 'sev-error' }, { name: 'All Major Incidents (median)', values: [5.5, 6, 6.5, 6.9, 5.9, 6.6], emphasis: true, color: 'viz-ink' }], reference: [{ value: 4, label: 'Target 4 h', kind: 'target' }], yMin: 0, yMax: 14 },
    table: { columns: ['Month', 'Median'], rows: [['Nov 26', '6.6 h']] }, notes: ['Demo data.'], period: 'Last 6 months (incl. this month)' }),
  'sn-mi-top': () => ({ status: 'info', headline: { value: 7, unit: 'services', label: 'affected in the last 6 months' },
    facts: [{ label: 'Most Major Incidents (6 months)', value: 'Exchange Online — 13' }, { label: 'Second', value: 'VPN Gateway — 11' }],
    chart: { kind: 'stacked', unit: 'incidents', keys: PK, title: 'Top 8 by service, last 6 months', items: [['Exchange Online', 4, 8, 1], ['VPN Gateway', 3, 7, 1], ['SAP ERP', 3, 7, 0], ['Customer Portal', 3, 6, 0], ['Network Core', 2, 5, 1], ['Data Warehouse', 2, 2, 0]].map(([label, a, b, c]) => ({ label, group: '', values: { P1: a, P2: b, P3: c }, total: a + b + c })) },
    table: { columns: ['Service', 'Major Incidents'], rows: [['Exchange Online', 13]] }, notes: ['Demo data.'], period: 'Last 6 months (incl. this month)' }),
  'sn-mi-triage': () => ({ status: 'bad', headline: { value: 44, unit: 'min', label: 'median time to decide this month', delta: { value: 19, previous: 25, unit: 'min', better: 'down', label: 'vs previous month' } },
    facts: [{ label: 'Median ticket opened → declared Major', value: '101 min' }, { label: 'Candidates proposed this month', value: 10 }, { label: 'Accepted / rejected / still open', value: '8 / 1 / 1' }],
    chart: { kind: 'line', unit: 'min', categories: MONTHS6, series: [{ name: 'Proposal → decision (median)', values: [38, 41, 30, 45, 25, 44], emphasis: true, color: 'viz-ink' }, { name: 'Ticket opened → declared (median)', values: [80, 95, 70, 90, 72, 101], color: 'viz-1' }], reference: [{ value: 15, label: 'Target 15 min', kind: 'target' }], yMin: 0, yMax: 120 },
    table: { columns: ['Month', 'Median'], rows: [['Nov 26', '44 min']] }, notes: ['Demo data.'], period: 'Last 6 months (incl. this month)' }),
};

snDemo['sn-mi-decision'] = () => ({ status: 'bad', headline: { value: 32, unit: 'min', label: 'median time in Proposed this month', delta: { value: 7, previous: 25, unit: 'min', better: 'down', label: 'vs previous month' } },
  facts: [{ label: 'Candidates proposed this month', value: '30 (16 promoted, 12 rejected, 2 waiting)' }, { label: 'Promoted: median decision', value: '32 min' }, { label: 'Rejected: median decision', value: 'not timed — no rejection time in the export' }, { label: 'Still in Proposed now', value: '4 (longest 77.3 days, INC0000103)' }],
  chart: { kind: 'line', unit: 'min', categories: MONTHS6, series: [{ name: 'All decisions (median)', values: [null, null, 32, 25, 32, 68], emphasis: true, color: 'viz-ink' }, { name: 'Promoted (median)', values: [null, null, 32, 25, 32, 68], color: 'sev-error' }], reference: [{ value: 15, label: 'Target 15 min', kind: 'target' }], yMin: 0, yMax: 80 },
  table: { columns: ['Month', 'Median'], rows: [['Nov 26', '32 min']] }, notes: ['Demo data.'], period: 'Last 6 months (incl. this month)' });

snDemo['sn-mi-propose'] = () => ({ status: 'warn', headline: { value: 41, unit: 'min', label: 'median Created → Proposed this month', delta: { value: 6, previous: 47, unit: 'min', better: 'down', label: 'vs previous month' } },
  facts: [{ label: 'Candidates proposed this month', value: '30 (16 promoted, 12 rejected, 2 still proposed)' }, { label: 'Promoted: median Created → Proposed', value: '28 min' }, { label: 'Rejected: median Created → Proposed', value: '63 min' }, { label: 'Proposed within 30 min', value: '13 of 30 (43%)' }, { label: 'Longest', value: '19.4 h (INC0000106)' }],
  chart: { kind: 'line', unit: 'min', categories: MONTHS6, series: [{ name: 'All candidates (median)', values: [null, null, 52, 38, 47, 41], emphasis: true, color: 'viz-ink' }, { name: 'Promoted (median)', values: [null, null, 35, 22, 31, 28], color: 'sev-error' }, { name: 'Rejected (median)', values: [null, null, 70, 55, 66, 63], color: 'viz-1' }], reference: [{ value: 30, label: 'Target 30 min', kind: 'target' }], yMin: 0, yMax: 90 },
  table: { columns: ['Month', 'Proposed', 'Median', 'Promoted median', 'Rejected median'], rows: [['Nov 26', 30, '41 min', '28 min', '63 min']] }, notes: ['Demo data.'], period: 'Last 6 months (incl. this month)' });

const MI_PHASES = [
  { key: 'toProposed', label: 'Opened → proposed', color: 'viz-1' },
  { key: 'direct', label: 'Opened → promoted (no proposal)', color: 'viz-3' },
  { key: 'inProposed', label: 'Proposed → promoted', color: 'sev-warning' },
  { key: 'toResolved', label: 'Promoted → resolved', color: 'viz-4' },
];
const miDur = (h) => (h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${Math.round(h * 10) / 10} h` : `${Math.round(h / 2.4) / 10} days`);
/** A demo bar in the shape of the real sn-mi-overview items (phases, valueText, tip). Still open = 40 h so far. */
function miDemoBar(label, prio, service, day, [o, pp, pm, res]) {
  const hrs = (t) => (t ? Number(t.slice(0, 2)) + Number(t.slice(3)) / 60 : null);
  const ho = hrs(o), hpp = hrs(pp), hpm = hrs(pm), hres = res ? hrs(res) : ho + 40;
  const ph = { toProposed: pp ? hpp - ho : 0, direct: pp ? 0 : hpm - ho, inProposed: pp ? hpm - hpp : 0, toResolved: hres - hpm };
  const total = hres - ho;
  const when = (t) => `${day} Nov ${t}`;
  return {
    label, group: '', title: `${label} — demo incident (${service})`,
    values: Object.fromEntries(Object.entries(ph).map(([k, v]) => [k, Math.round(v * 100) / 100])),
    valueText: Object.fromEntries(Object.entries(ph).map(([k, v]) => [k, miDur(v)])),
    tip: [{ label: 'Opened', value: when(o) }, { label: 'Proposed', value: pp ? when(pp) : 'not proposed' }, { label: 'Promoted', value: when(pm) }, { label: 'Resolved', value: res ? when(res) : 'still open' }, { label: res ? 'Total' : 'Open for', value: miDur(total) }],
    total: Math.round(total * 100) / 100,
    valueLabel: `${miDur(total)}${res ? '' : ' · open'} · ${prio} · ${service}`,
  };
}
// demo Major Incidents of November: number, priority, service, day, opened, proposed, promoted, resolved (HH:MM; null = not proposed / still open)
const MI_DEMO = [
  ['INC0000104', 'P2', 'Networking', 3, '09:00', '09:25', '09:55', '12:12'],
  ['INC0000105', 'P2', 'SAP', 6, '13:10', '13:15', '14:40', '19:34'],
  ['INC0000106', 'P1', 'Networking', 12, '07:00', null, '07:00', null],
  ['INC0000107', 'P2', 'Email', 19, '10:30', '10:41', '11:02', '12:24'],
  ['INC0000108', 'P2', 'Networking', 26, '16:00', null, '17:05', '17:42'],
];
snDemo['sn-mi-overview'] =() => ({ status: 'info', headline: { value: 14, unit: 'incidents', label: 'Major Incidents in November 2026', delta: { value: 7, previous: 7, unit: '', better: 'down', label: 'vs October 2026' } },
  facts: [{ label: 'P2', value: 12 }, { label: 'P3', value: 2 }, { label: 'Median time to resolve', value: '6.4 h' }, { label: 'Longest', value: '2.1 days (INC0000106 · Networking)' }, { label: 'Most affected service', value: 'Networking (5)' }, { label: 'Candidates proposed in November 2026', value: '30: 13 promoted, 12 rejected, 1 promoted in a later month, 2 closed without decision, 1 canceled after promotion, 1 still proposed' }],
  chart: { kind: 'stacked', unit: 'h', hideZero: true, keys: MI_PHASES, title: 'Every Major Incident in November 2026 — opened → proposed → promoted → resolved (hours)', items: MI_DEMO.map(([label, prio, service, day, ...times]) => miDemoBar(label, prio, service, day, times)) },
  table: { columns: ['Number', 'Priority', 'Service', 'Time to resolve'], rows: [['INC0000104', 'P2', 'Networking', '3.2 h']] }, notes: ['Demo data.'], period: 'November 2026' });
// the last full month, the same in both views: every incident of the month as the open table under the chart
snDemo['sn-mi-month'] = () => {
  const r = snDemo['sn-mi-overview']();
  const hrs = (t) => Number(t.slice(0, 2)) + Number(t.slice(3)) / 60;
  const rows = MI_DEMO.map(([num, prio, service, day, o, pp, pm, res]) => [
    num, `Demo incident (${service})`, prio, service, 'Demo Ops', `${day} Nov ${o}`, pp ? `${day} Nov ${pp}` : '—', `${day} Nov ${pm}`,
    res ? `${day} Nov ${res}` : 'still open', res ? miDur(hrs(res) - hrs(o)) : 'open for 40 h', pp ? `${Math.round((hrs(pm) - hrs(pp)) * 60)} min` : '—',
  ]);
  const { table, ...rest } = r;
  return {
    ...rest,
    headline: { ...r.headline, label: 'Major Incidents created in November 2026' },
    chart: { ...r.chart, title: 'Every Major Incident created in November 2026 — opened → proposed → promoted → resolved (hours)' },
    extra: { title: 'Major Incidents created in November 2026', columns: ['Number', 'Short description', 'Priority', 'Service', 'Assignment group', 'Created', 'Proposed', 'Promoted', 'Resolved', 'Time to resolve', 'Time in Proposed'], rows, empty: 'No Major Incidents created in November 2026.' },
    facts: r.facts.map((f) => (f.label.startsWith('Candidates proposed') ? { label: 'Candidates created in November 2026', value: '30: 14 promoted, 12 rejected, 2 closed without decision, 1 canceled after promotion, 1 still proposed' } : f)),
    extras: [{ title: 'Other candidates created in November 2026 — not promoted, not rejected', columns: ['Number', 'Short description', 'Priority', 'Service', 'Proposed', 'What happened'], rows: [
      ['INC0000111', 'Demo incident (SAP)', 'P2', 'SAP', '8 Nov 10:05', 'closed without decision — incident resolved 8 Nov 11:40 while still Proposed'],
      ['INC0000112', 'Demo incident (Email)', 'P3', 'Email', '27 Nov 14:20', 'still Proposed — no decision yet'],
    ] }],
    notes: ['Demo data. Counted by the incident\'s Created time. Always the last full month — the same in the Weekly and the Monthly view.'],
    fixedPeriod: true,
  };
};

// year counter by OPS center (counting from 1 Sep of the current year, like the 24/7 project's first year)
// demo "OPS center links": invented names only; links of the demo project move them out of "Not matched"
const DEMO_UNMATCHED = [{ name: 'Jordan Demo', count: 1 }, { name: 'Sam Sample', count: 1 }];
const demoLinking = (project) => {
  const centers = [{ id: 'Bangalore', label: 'India', flag: 'in' }, { id: 'Warsaw', label: 'Poland', flag: 'pl' }, { id: 'Mexico City', label: 'Mexico', flag: 'mx' }];
  const links = (project?.opsLinks || []).map((l) => ({ name: l.name, center: centers.find((c) => [c.id, c.label, c.flag].some((x) => x.toLowerCase() === String(l.center).toLowerCase()))?.id })).filter((l) => l.center);
  const linked = new Set(links.map((l) => l.name.toLowerCase()));
  return { centers, links, linkedCount: DEMO_UNMATCHED.filter((u) => linked.has(u.name.toLowerCase())).length, unmatched: DEMO_UNMATCHED.filter((u) => !linked.has(u.name.toLowerCase())) };
};
snDemo['sn-mi-year'] = (o, project) => {
  const y = new Date().getFullYear();
  const split = [{ key: 'IN', label: 'India', center: 'Bangalore', value: 11, flag: 'in' }, { key: 'PL', label: 'Poland', center: 'Warsaw', value: 6, flag: 'pl' }, { key: 'MX', label: 'Mexico', center: 'Mexico City', value: 4, flag: 'mx' }, { key: 'none', label: 'Not matched', value: 2, flag: null }];
  const months = ['Sep', 'Oct', 'Nov', 'Dec'].map((m, i) => ({ label: `${m} ${y}`, values: { Bangalore: [3, 4, 2, 2][i], Warsaw: [1, 2, 2, 1][i], 'Mexico City': [1, 1, 1, 1][i], none: [0, 1, 1, 0][i] }, total: [5, 8, 6, 4][i] }));
  const keys = [{ key: 'Bangalore', label: 'India', color: 'viz-1' }, { key: 'Warsaw', label: 'Poland', color: 'viz-2' }, { key: 'Mexico City', label: 'Mexico', color: 'viz-3' }, { key: 'none', label: 'Not matched', color: 'viz-4' }];
  const today = new Date().toISOString().slice(0, 10);
  return {
    status: 'info', headline: { value: 23, unit: 'MIMs', label: `since 1 Sep ${y}`, delta: null, split },
    range: { kind: 'year', from: `${y}-09-01`, to: `${y}-12-31`, through: today < `${y}-09-01` ? `${y}-09-01` : today, basis: 'events' },
    facts: [{ label: 'India (Bangalore)', value: '11 (48%)' }, { label: 'Poland (Warsaw)', value: '6 (26%)' }, { label: 'Mexico (Mexico City)', value: '4 (17%)' }, { label: 'Not matched to an OPS center', value: '2 (9%)' }, { label: 'Counting', value: `1 Sep ${y} – 31 Dec ${y}, from 0 again on 1 Jan ${y + 1}` }],
    chart: { kind: 'columns', unit: 'Major Incidents', keys, items: months },
    table: { columns: ['Month', ...keys.map((k) => k.label), 'Total'], rows: months.map((m) => [m.label, ...keys.map((k) => m.values[k.key]), m.total]) },
    pie: { kind: 'pie', title: `Share by OPS center since 1 Sep ${y}`, unit: 'Major Incidents', items: keys.map((k, i) => ({ key: k.key, label: k.label, color: k.color, value: split[i].value })) },
    notes: ['Demo data.'], period: `1 Sep ${y} – 31 Dec ${y}`, linking: demoLinking(project),
  };
};

// rejected candidates per OPS center: the year counter with other demo numbers
snDemo['sn-mi-rejected-year'] = (o, project) => {
  const r = snDemo['sn-mi-year'](o, project);
  const vals = { IN: 9, PL: 12, MX: 7, none: 3 };
  const split = r.headline.split.map((x) => ({ ...x, value: vals[x.key] }));
  return { ...r, headline: { ...r.headline, value: 31, unit: 'rejected', split }, pie: { ...r.pie, unit: 'rejected candidates', items: r.pie.items.map((x, i) => ({ ...x, value: split[i].value })) }, facts: [{ label: 'India (Bangalore)', value: '9 (29%)' }, { label: 'Poland (Warsaw)', value: '12 (39%)' }, { label: 'Mexico (Mexico City)', value: '7 (23%)' }, { label: 'Not matched to an OPS center', value: '3 (10%)' }, ...r.facts.slice(-1)] };
};

const FNS = { ...snDemo, ...lmDemo, 'weekly-coverage': coverage, 'workload-hours': workload, 'absence-overview': absence, utilization: utilizationDemo };

export function demoSnapshot(project, requestId) {
  return {
    requestId, projectId: project.id, generatedAt: new Date().toISOString(), today: new Date().toISOString().slice(0, 10), durationMs: 1200, trigger: 'manual', runUrl: '#',
    kpis: (project.kpis || []).map((k) => {
      const fn = FNS[k.template];
      const base = { id: k.id, name: k.name, template: k.template, apiId: k.apiId, chart: k.chart, options: k.options };
      if (!fn) return { ...base, status: 'error', error: 'Unknown template (demo)' };
      const r = fn(k.options || {}, project);
      // KPIs with their own period (year counter, last full month): the same in both views, as the job writes them
      if (r.range || r.fixedPeriod) return { ...base, views: { week: r, month: structuredClone(r) }, source: `${(project.apis || []).find((a) => a.id === k.apiId)?.name || 'Demo'} (demo)` };
      const week = { ...r, headline: { ...r.headline, label: `this week (demo)`, delta: r.headline.delta && { ...r.headline.delta, label: 'vs previous week' } } };
      const lm = k.template.startsWith('lm-') || k.template.startsWith('sn-');
      const month = lm ? week && { ...r, headline: { ...r.headline, label: 'this month (demo)', delta: r.headline.delta && { ...r.headline.delta, label: 'vs previous month' } } }
        : k.template === 'weekly-coverage'
        ? { ...r, chart: r.trend.chart, table: r.trend.table, trend: null, headline: { ...r.headline, value: 98.9, label: 'this month (demo)', delta: { value: -1.1, previous: 100, unit: 'pts', better: 'up', label: 'vs previous month' } } }
        : { ...r, headline: { ...r.headline, value: typeof r.headline.value === 'number' ? Math.round(r.headline.value * (k.template === 'workload-hours' ? 4.2 : 1.1) * 10) / 10 : r.headline.value, label: 'this month (demo)', delta: r.headline.delta && { ...r.headline.delta, label: 'vs previous month' } } };
      const today = new Date().toISOString().slice(0, 10);
      const basis = lm ? 'events' : 'schedule';
      const withRange = (v, kind) => v && { ...v, range: currentRange(kind, today, basis) };
      return { ...base, views: { week: withRange(week, 'week'), month: withRange(month, 'month') }, source: `${(project.apis || []).find((a) => a.id === k.apiId)?.name || 'Demo'} (demo)` };
    }),
  };
}
