// KPI templates the app offers per connector type. The calculations live in report-os-data
// (.github/scripts/sources/*-kpis.mjs, run by collect.yml) under the same template ids.

export const PERIODS = [
  { value: 'last-4w', label: 'Last 4 weeks (incl. current)' },
  { value: 'last-8w', label: 'Last 8 weeks (incl. current)' },
  { value: 'last-13w', label: 'Last 13 weeks (incl. current)' },
  { value: 'next-4w', label: 'Current + next 3 weeks' },
  { value: 'current-month', label: 'Current month' },
  { value: 'previous-month', label: 'Previous month' },
  { value: 'next-month', label: 'Next month' },
  { value: 'ytd', label: 'Year to date' },
];

export const PEOPLEOS_CENTERS = ['Bangalore', 'Warsaw', 'Mexico City'];

const viewFields = [
  { key: 'weeksBack', label: 'Weekly view shows', type: 'select', default: 8, options: [{ value: 4, label: 'Last 4 weeks' }, { value: 8, label: 'Last 8 weeks' }, { value: 13, label: 'Last 13 weeks' }] },
  { key: 'monthsBack', label: 'Monthly view shows', type: 'select', default: 6, options: [{ value: 3, label: 'Last 3 months' }, { value: 6, label: 'Last 6 months' }, { value: 12, label: 'Last 12 months' }] },
];

const centersField = { key: 'centers', label: 'Centers', type: 'chips', options: PEOPLEOS_CENTERS.map((c) => ({ value: c, label: c })), help: 'None selected = all centers.' };

export const KPI_TEMPLATES = {
  peopleos: [
    {
      id: 'weekly-coverage',
      name: 'Coverage',
      description: 'Per week or month: share of days on which every center of the chain — Bangalore (India) → Warsaw → Mexico City — has at least one person on duty.',
      charts: [{ id: 'line', label: 'Line chart' }, { id: 'table', label: 'Table only' }],
      options: [
        centersField,
        { key: 'target', label: 'Green at or above (%)', type: 'number', default: 100, min: 0, max: 100 },
        { key: 'warn', label: 'Amber at or above (%)', type: 'number', default: 95, min: 0, max: 100, help: 'Below this is red. Status uses the current week (or month).' },
        ...viewFields,
      ],
    },
    {
      id: 'workload-hours',
      name: 'Workload hours per person (min/max)',
      description: 'Lowest, average and highest hours per week (or per month) for every person on the schedule.',
      charts: [{ id: 'range', label: 'Min–max range' }, { id: 'table', label: 'Table only' }],
      options: [
        centersField,
        { key: 'maxHours', label: 'Red above (hours per week)', type: 'number', default: 40, min: 0, max: 80 },
        { key: 'minHours', label: 'Amber below (hours per week, optional)', type: 'number', default: '', min: 0, max: 80 },
        { key: 'includeLeaveWeeks', label: 'Include weeks with vacation or sick days in min/average', type: 'toggle', default: false },
        ...viewFields,
      ],
    },
    {
      id: 'absence-overview',
      name: 'Absence overview',
      description: 'Vacation, sick and other leave days per week or month, per person and center, plus upcoming absences.',
      charts: [{ id: 'stacked', label: 'Stacked bars' }, { id: 'table', label: 'Table only' }],
      options: [
        centersField,
        {
          key: 'scope', label: 'People', type: 'select', default: 'schedule-team',
          options: [{ value: 'schedule-team', label: '24/7 team (on the work schedule)' }, { value: 'all', label: 'All active direct reports' }],
        },
        { key: 'upcomingDays', label: 'Show upcoming absences for the next … days', type: 'number', default: 30, min: 0, max: 365 },
        { key: 'maxRate', label: 'Red above absence rate (%, optional)', type: 'number', default: '', min: 0, max: 100 },
        ...viewFields,
      ],
    },
    {
      id: 'utilization',
      name: 'Utilization per person',
      description: 'Scheduled hours ÷ available hours per person, per week or month. Available = Mon–Fri minus the center’s national holidays (from PeopleOS) minus leave days.',
      charts: [{ id: 'bars', label: 'Bar chart' }, { id: 'table', label: 'Table only' }],
      options: [
        centersField,
        { key: 'greenMin', label: 'Green from (%)', type: 'number', default: 85, min: 0, max: 300 },
        { key: 'greenMax', label: 'Green up to (%)', type: 'number', default: 105, min: 0, max: 300 },
        { key: 'amberMin', label: 'Amber from (%)', type: 'number', default: 70, min: 0, max: 300, help: 'Below this is red.' },
        { key: 'amberMax', label: 'Amber up to (%)', type: 'number', default: 115, min: 0, max: 300, help: 'Above this is red.' },
        ...viewFields,
      ],
    },
  ],
};

const sevField = (dflt) => ({
  key: 'severities', label: 'Severities', type: 'chips', default: dflt,
  options: [{ value: 'critical', label: 'Critical' }, { value: 'error', label: 'Error' }, { value: 'warning', label: 'Warning' }],
});
const sdtField = { key: 'excludeSdt', label: 'Leave out alerts raised during scheduled downtime (SDT)', type: 'toggle', default: true };

KPI_TEMPLATES.logicmonitor = [
  {
    id: 'lm-open-alerts',
    name: 'Open alerts',
    description: 'Alerts open right now by severity, alerts open for a long time, and how many were open at the end of each week or month.',
    charts: [{ id: 'columns', label: 'Columns per week / month' }, { id: 'table', label: 'Table only' }],
    options: [
      sevField(['critical', 'error', 'warning']),
      { key: 'maxCritical', label: 'Red when more critical alerts are open than', type: 'number', default: 0, min: 0, max: 100000 },
      { key: 'maxError', label: 'Amber when more error alerts are open than (optional)', type: 'number', default: '', min: 0, max: 100000 },
      { key: 'staleDays', label: 'Count alerts open longer than … days', type: 'number', default: 30, min: 1, max: 3650 },
      { key: 'maxStale', label: 'Amber when more long-open alerts than (optional)', type: 'number', default: '', min: 0, max: 100000 },
      sdtField,
      ...viewFields,
    ],
  },
  {
    id: 'lm-alert-volume',
    name: 'Alert volume',
    description: 'New alerts per week or month by severity, with the noisiest devices and datasources.',
    charts: [{ id: 'columns', label: 'Columns per week / month' }, { id: 'table', label: 'Table only' }],
    options: [
      sevField(['critical', 'error', 'warning']),
      { key: 'maxPerPeriod', label: 'Red above … new alerts per week / month (optional)', type: 'number', default: '', min: 0, max: 1000000 },
      { key: 'topN', label: 'Show the top … devices and datasources', type: 'number', default: 10, min: 3, max: 50 },
      sdtField,
      ...viewFields,
    ],
  },
  {
    id: 'lm-resolve-time',
    name: 'Time to resolve',
    description: 'Median and 90th-percentile time from alert start to clear, per severity, for alerts cleared in each week or month (self-clearing alerts left out).',
    charts: [{ id: 'line', label: 'Line chart' }, { id: 'table', label: 'Table only' }],
    options: [
      sevField(['critical', 'error']),
      { key: 'targetHours', label: 'Green when the median is at most (hours)', type: 'number', default: 4, min: 0, max: 1000 },
      { key: 'warnHours', label: 'Amber up to (hours)', type: 'number', default: 24, min: 0, max: 10000, help: 'Above this is red.' },
      { key: 'minOpenMinutes', label: 'Ignore alerts that cleared by themselves within … minutes', type: 'number', default: 15, min: 0, max: 1440, help: 'Short, self-clearing (flapping) alerts would otherwise pull the median to 0.' },
      sdtField,
      ...viewFields,
    ],
  },
  {
    id: 'lm-acknowledgement',
    name: 'Acknowledgement',
    description: 'Share of alerts acknowledged and median time to acknowledge, per week or month.',
    charts: [{ id: 'line', label: 'Line chart' }, { id: 'table', label: 'Table only' }],
    options: [
      sevField(['critical', 'error']),
      { key: 'minOpenMinutes', label: 'Ignore alerts that cleared by themselves within … minutes', type: 'number', default: 15, min: 0, max: 1440 },
      { key: 'targetRate', label: 'Green at or above (%)', type: 'number', default: 90, min: 0, max: 100 },
      { key: 'warnRate', label: 'Amber at or above (%)', type: 'number', default: 70, min: 0, max: 100, help: 'Below this is red.' },
      sdtField,
      ...viewFields,
    ],
  },
];

KPI_TEMPLATES['servicenow-report'] = [
  {
    id: 'sn-mi-count', name: 'Major Incidents',
    description: 'Major Incidents per week or month by priority, plus how many candidates were proposed and rejected — counted in the week or month the incident was opened, also when it was promoted later.',
    charts: [{ id: 'columns', label: 'Columns per week / month' }, { id: 'table', label: 'Table only' }],
    options: [{ key: 'maxPerPeriod', label: 'Red above … Major Incidents per week / month (optional)', type: 'number', default: '', min: 0, max: 1000 }, ...viewFields],
  },
  {
    id: 'sn-mi-year', name: 'Major Incidents this year',
    description: 'A year counter of Major Incidents (1 January – 31 December, from 0 again every year), each counted on the day the incident was opened (also when it was promoted later), split by the OPS center that handled them — India, Poland, Mexico — with their flags. The center comes from PeopleOS: the person who promoted the incident, else the first PeopleOS person who wrote a work note after the promotion. Needs a PeopleOS connection in the project.',
    charts: [{ id: 'columns', label: 'Columns per month' }, { id: 'table', label: 'Table only' }],
    options: [{ key: 'startDate', label: 'Count from (optional)', type: 'date', default: '', help: 'Only for the first year: before this day nothing is counted. Every 1 January the count starts from 0 again.' }],
  },
  {
    id: 'sn-mi-rejected-year', name: 'Rejected MIM candidates this year',
    description: 'A year counter of incidents proposed as Major Incident candidates and rejected (1 January – 31 December, from 0 again every year), each counted on the day the incident was opened, split by the OPS center that handled them — India, Poland, Mexico — with their flags: shows the workload behind the candidates. The center comes from PeopleOS: the person who rejected the candidate, else the first PeopleOS person who wrote a work note after the proposal. Needs a PeopleOS connection and work notes in the ServiceNow report.',
    charts: [{ id: 'columns', label: 'Columns per month' }, { id: 'table', label: 'Table only' }],
    options: [{ key: 'startDate', label: 'Count from (optional)', type: 'date', default: '', help: 'Only for the first year: before this day nothing is counted. Every 1 January the count starts from 0 again.' }],
  },
  {
    id: 'sn-mi-open', name: 'Open Major Incidents',
    description: 'Major Incidents open right now, how long they have been open, and how many were open at the end of each week or month.',
    charts: [{ id: 'columns', label: 'Columns per week / month' }, { id: 'table', label: 'Table only' }],
    options: [{ key: 'maxAgeHours', label: 'Red when one is open longer than (hours)', type: 'number', default: 24, min: 1, max: 10000 }, ...viewFields],
  },
  {
    id: 'sn-mi-resolve', name: 'Major Incident time to resolve',
    description: 'Median and longest time to resolve Major Incidents per week or month, per priority.',
    charts: [{ id: 'line', label: 'Line chart' }, { id: 'table', label: 'Table only' }],
    options: [
      { key: 'measureFrom', label: 'Measure from', type: 'select', default: 'opened', options: [{ value: 'opened', label: 'Ticket opened' }, { value: 'promoted', label: 'Declared Major Incident' }] },
      { key: 'targetHours', label: 'Green when the median is at most (hours)', type: 'number', default: 4, min: 0, max: 1000 },
      { key: 'warnHours', label: 'Amber up to (hours)', type: 'number', default: 8, min: 0, max: 10000, help: 'Above this is red.' },
      ...viewFields,
    ],
  },
  {
    id: 'sn-mi-top', name: 'Top services',
    description: 'Which services, configuration items or assignment groups have the most Major Incidents.',
    charts: [{ id: 'stacked', label: 'Bars per service' }, { id: 'table', label: 'Table only' }],
    options: [
      { key: 'groupBy', label: 'Group by', type: 'select', default: 'service', options: [{ value: 'service', label: 'Service' }, { value: 'ci', label: 'Configuration item' }, { value: 'group', label: 'Assignment group' }] },
      { key: 'topN', label: 'Show the top …', type: 'number', default: 8, min: 3, max: 30 },
      ...viewFields,
    ],
  },
  {
    id: 'sn-mi-overview', name: 'Major Incident overview',
    description: 'Every Major Incident opened in the last finished month (Monthly) or week (Weekly), also when it was promoted later, with the month or week named on the tile: count, priorities, durations, services and rejected candidates. One bar per incident, split into opened → proposed → promoted → resolved, with the total and the four times.',
    charts: [{ id: 'stacked', label: 'Bar per incident' }, { id: 'table', label: 'Table only' }],
    options: [],
  },
  {
    id: 'sn-mi-month', name: 'Major Incident overview — last month',
    description: 'Every Major Incident opened in the last full month (by the incident’s Opened time, so one proposed or promoted after the month ended still counts), whatever the Weekly/Monthly toggle shows: count, priorities, durations and services, one bar per incident (opened → proposed → promoted → resolved), and a table of all the month’s Major Incidents with their opened, proposed, promoted and resolved times. Moves on to the month just finished on the 1st.',
    charts: [{ id: 'stacked', label: 'Bar per incident' }, { id: 'table', label: 'Table only' }],
    options: [],
  },
  {
    id: 'sn-mi-decision', name: 'Time in Proposed status',
    description: 'How long incidents stay in the Major Incident state “Proposed” (from proposal until promoted or rejected), plus candidates still in Proposed.',
    charts: [{ id: 'line', label: 'Line chart' }, { id: 'table', label: 'Table only' }],
    options: [
      { key: 'targetMinutes', label: 'Green when the median time in Proposed is at most (minutes)', type: 'number', default: 15, min: 0, max: 10000 },
      { key: 'warnMinutes', label: 'Amber up to (minutes)', type: 'number', default: 30, min: 0, max: 10000, help: 'Above this is red.' },
      ...viewFields,
    ],
  },
  {
    id: 'sn-mi-propose', name: 'Time to propose',
    description: 'How long it takes from ticket creation (“Created”) until the incident is proposed as a Major Incident candidate (“Proposed”) — promoted and rejected candidates alike.',
    charts: [{ id: 'line', label: 'Line chart' }, { id: 'table', label: 'Table only' }],
    options: [
      { key: 'targetMinutes', label: 'Green when the median time to propose is at most (minutes)', type: 'number', default: 30, min: 0, max: 10000 },
      { key: 'warnMinutes', label: 'Amber up to (minutes)', type: 'number', default: 60, min: 0, max: 10000, help: 'Above this is red.' },
      ...viewFields,
    ],
  },
  {
    id: 'sn-mi-triage', name: 'Time to declare',
    description: 'How quickly it is decided whether an incident is a Major Incident: proposal → promotion, and ticket opened → declared.',
    charts: [{ id: 'line', label: 'Line chart' }, { id: 'table', label: 'Table only' }],
    options: [
      { key: 'targetMinutes', label: 'Green when the median decision takes at most (minutes)', type: 'number', default: 15, min: 0, max: 10000 },
      { key: 'warnMinutes', label: 'Amber up to (minutes)', type: 'number', default: 30, min: 0, max: 10000, help: 'Above this is red.' },
      ...viewFields,
    ],
  },
];

export const templatesFor = (type) => KPI_TEMPLATES[type] || [];
export const templateById = (type, id) => (type ? templatesFor(type) : Object.values(KPI_TEMPLATES).flat()).find((t) => t.id === id);
export const defaultOptions = (t) => Object.fromEntries(t.options.map((o) => [o.key, o.default ?? (o.type === 'chips' ? [] : '')]));

export const STATUS_META = {
  good: { label: 'On target', icon: '✓', cls: 'good' },
  warn: { label: 'Watch', icon: '▲', cls: 'warn' },
  bad: { label: 'Off target', icon: '✕', cls: 'bad' },
  info: { label: 'Info', icon: 'i', cls: 'neutral' },
  none: { label: 'No data', icon: '–', cls: 'neutral' },
  error: { label: 'Error', icon: '!', cls: 'bad' },
};
