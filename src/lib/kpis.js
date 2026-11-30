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
        { key: 'warn', label: 'Amber at or above (%)', type: 'number', default: 95, min: 0, max: 100, help: 'Below this is red. Status uses the lowest week.' },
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

export const templatesFor = (type) => KPI_TEMPLATES[type] || [];
export const templateById = (type, id) => templatesFor(type).find((t) => t.id === id);
export const defaultOptions = (t) => Object.fromEntries(t.options.map((o) => [o.key, o.default ?? (o.type === 'chips' ? [] : '')]));

export const STATUS_META = {
  good: { label: 'On target', icon: '✓', cls: 'good' },
  warn: { label: 'Watch', icon: '▲', cls: 'warn' },
  bad: { label: 'Off target', icon: '✕', cls: 'bad' },
  info: { label: 'Info', icon: 'i', cls: 'neutral' },
  none: { label: 'No data', icon: '–', cls: 'neutral' },
  error: { label: 'Error', icon: '!', cls: 'bad' },
};
