// Connector catalog: which environments a project can pull KPIs from.
// Only non-secret settings are defined here; credentials go to GitHub Actions secrets.

export const AUTH_TYPES = {
  none: { label: 'No authentication', secret: false },
  bearer: { label: 'Bearer token', secret: 'Token' },
  basic: { label: 'Basic (user + token/password)', secret: 'Token / password', username: true },
  'apikey-header': { label: 'API key in header', secret: 'API key', headerName: true },
  'apikey-query': { label: 'API key in query string', secret: 'API key', paramName: true },
  'service-account': { label: 'Google service account (JSON key)', secret: 'Service-account JSON', multiline: true },
  datadog: {
    label: 'API key + application key',
    secret: 'API key',
    secretHint: 'Organization settings → API Keys.',
    secret2: 'Application key',
    secret2Hint: 'Organization settings → Application Keys (needed for reading monitors and metrics; a read-only scoped key is enough).',
  },
  lmv1: {
    label: 'LMv1 API token (Access ID + Access key)', secret: 'Access key', username: true,
    secretHint: 'Settings → Users & Roles → API Tokens. A user with a read-only role is enough.',
  },
  peopleos: {
    label: 'GitHub token + PeopleOS encryption secret',
    secret: 'GitHub token for people-os-data',
    secretHint: 'Fine-grained token, resource owner HenryAI-stack, only repository people-os-data, permission Contents: Read-only.',
    secret2: 'PeopleOS encryption secret',
    secret2Hint: 'The value of VITE_ENCRYPTION_SECRET from PeopleOS (its .env / repository secrets). Needed to decrypt the data.',
  },
};

export const CATEGORIES = [
  { id: 'internal', label: 'Own apps' },
  { id: 'delivery', label: 'Delivery & engineering' },
  { id: 'ops', label: 'Operations & monitoring' },
  { id: 'business', label: 'Business & service' },
  { id: 'generic', label: 'Generic sources' },
];

export const CONNECTORS = [
  // Own apps
  {
    id: 'peopleos', name: 'PeopleOS', category: 'internal',
    blurb: 'Work schedule (shifts, coverage, weekend & holiday load, leave), team roster, 1:1s, follow-ups.',
    baseUrl: 'https://api.github.com', fixedBaseUrl: true, auth: ['peopleos'],
    settings: [
      { key: 'dataRepo', label: 'PeopleOS data repository', placeholder: 'HenryAI-stack/people-os-data', default: 'HenryAI-stack/people-os-data' },
      { key: 'branch', label: 'Branch', placeholder: 'main', default: 'main' },
      {
        key: 'datasets', label: 'Data to read', full: true, default: 'schedules, direct-reports',
        options: [
          { value: 'schedules', label: 'Work schedule' },
          { value: 'direct-reports', label: 'Team roster' },
          { value: 'interviews', label: 'Interviews / 1:1s' },
          { value: 'follow-ups', label: 'Follow-ups' },
          { value: 'accomplishments', label: 'Accomplishments' },
        ],
        help: 'The work schedule needs the team roster too (names, centers, leave).',
      },
      { key: 'month', label: 'Month shown in the test', placeholder: 'YYYY-MM — empty = current month' },
    ],
    docs: 'https://github.com/HenryAI-stack/people-os',
  },

  // Delivery & engineering
  {
    id: 'jira', name: 'Jira Cloud', category: 'delivery',
    blurb: 'Issues, sprints, velocity, cycle time, SLA breaches.',
    baseUrl: 'https://your-domain.atlassian.net', auth: ['basic', 'bearer'],
    usernameLabel: 'Atlassian account email',
    settings: [
      { key: 'projectKeys', label: 'Project keys', placeholder: 'OPS, PEOPLE' },
      { key: 'jql', label: 'Base JQL filter', placeholder: 'project = OPS AND created >= -90d' },
      { key: 'boardId', label: 'Board ID (for sprints)', placeholder: '42' },
    ],
    docs: 'https://developer.atlassian.com/cloud/jira/platform/rest/v3/',
  },
  {
    id: 'confluence', name: 'Confluence Cloud', category: 'delivery',
    blurb: 'Page counts, updates, documentation freshness.',
    baseUrl: 'https://your-domain.atlassian.net/wiki', auth: ['basic', 'bearer'],
    usernameLabel: 'Atlassian account email',
    settings: [{ key: 'spaceKeys', label: 'Space keys', placeholder: 'OPS, SOP' }],
    docs: 'https://developer.atlassian.com/cloud/confluence/rest/v2/',
  },
  {
    id: 'github', name: 'GitHub', category: 'delivery',
    blurb: 'PRs, lead time, deployments, Actions runs, issues.',
    baseUrl: 'https://api.github.com', auth: ['bearer'],
    settings: [
      { key: 'owner', label: 'Owner / organisation', placeholder: 'HenryAI-stack' },
      { key: 'repos', label: 'Repositories', placeholder: 'people-os, recruit-os' },
    ],
    docs: 'https://docs.github.com/en/rest',
  },
  {
    id: 'gitlab', name: 'GitLab', category: 'delivery',
    blurb: 'Merge requests, pipelines, deployment frequency.',
    baseUrl: 'https://gitlab.com/api/v4', auth: ['bearer'],
    settings: [{ key: 'projectIds', label: 'Project IDs / paths', placeholder: 'group/project' }],
    docs: 'https://docs.gitlab.com/ee/api/rest/',
  },
  {
    id: 'azure-devops', name: 'Azure DevOps', category: 'delivery',
    blurb: 'Work items, boards, pipelines, releases.',
    baseUrl: 'https://dev.azure.com/your-org', auth: ['basic'],
    usernameLabel: 'Username (any value for PAT)',
    settings: [{ key: 'project', label: 'Project', placeholder: 'Operations' }],
    docs: 'https://learn.microsoft.com/rest/api/azure/devops/',
  },
  {
    id: 'jenkins', name: 'Jenkins', category: 'delivery',
    blurb: 'Build success rate, duration, queue time.',
    baseUrl: 'https://jenkins.example.com', auth: ['basic'],
    usernameLabel: 'Jenkins user',
    settings: [{ key: 'jobs', label: 'Jobs', placeholder: 'app-build, app-deploy' }],
    docs: 'https://www.jenkins.io/doc/book/using/remote-access-api/',
  },
  {
    id: 'sonar', name: 'SonarQube / SonarCloud', category: 'delivery',
    blurb: 'Coverage, bugs, vulnerabilities, code smells.',
    baseUrl: 'https://sonarcloud.io', auth: ['bearer'],
    settings: [{ key: 'projectKeys', label: 'Project keys', placeholder: 'org_app' }],
    docs: 'https://docs.sonarsource.com/sonarqube-cloud/advanced-setup/web-api/',
  },

  // Operations & monitoring
  {
    id: 'servicenow', name: 'ServiceNow', category: 'ops',
    blurb: 'Incidents, MTTR, SLA compliance, change success.',
    baseUrl: 'https://your-instance.service-now.com', auth: ['basic', 'bearer'],
    usernameLabel: 'ServiceNow user',
    settings: [
      { key: 'table', label: 'Table', placeholder: 'incident' },
      { key: 'query', label: 'Encoded query', placeholder: 'assignment_group=OPS^active=true' },
    ],
    docs: 'https://developer.servicenow.com/dev.do#!/reference/api/latest/rest/c_TableAPI',
  },
  {
    id: 'servicenow-report', name: 'ServiceNow Major Incidents (emailed report)', category: 'ops',
    blurb: 'No API needed: a scheduled ServiceNow report emails the Major Incident list (CSV or Excel) to the reportOS Gmail mailbox — or upload an export.',
    baseUrl: 'imaps://imap.gmail.com', fixedBaseUrl: true, auth: ['none'],
    settings: [
      { key: 'subject', label: 'Email subject of the scheduled report', placeholder: 'reportOS Major Incidents', help: 'The subject you give the scheduled report in ServiceNow. Leave empty to work with uploaded exports only.' },
      { key: 'fromFilter', label: 'Sender address (optional)', placeholder: 'yourcompany@service-now.com', help: 'Only accept report emails from this address.' },
      { key: 'maxAgeDays', label: 'Ignore emails older than (days)', placeholder: '14', default: '14' },
      { key: 'timeZone', label: 'Time zone of the dates in the export', placeholder: 'Europe/Vienna', default: 'Europe/Vienna', help: 'Your time zone in your ServiceNow profile (dates are exported in it).' },
      { key: 'dateFormat', label: 'Date format in the export', default: 'auto', single: true, options: [{ value: 'auto', label: 'Detect' }, { value: 'dmy', label: 'Day before month (31.12.2026)' }, { value: 'mdy', label: 'Month before day (12/31/2026)' }] },
    ],
    docs: 'https://www.servicenow.com/docs/r/now-intelligence/reporting/t_ScheduleAReport.html',
  },
  {
    id: 'prometheus', name: 'Prometheus', category: 'ops',
    blurb: 'Availability, latency, error rates via PromQL.',
    baseUrl: 'https://prometheus.example.com', auth: ['none', 'bearer', 'basic'],
    settings: [{ key: 'queries', label: 'PromQL queries (one per line)', placeholder: 'avg_over_time(up[7d])', multiline: true }],
    docs: 'https://prometheus.io/docs/prometheus/latest/querying/api/',
  },
  {
    id: 'grafana', name: 'Grafana', category: 'ops',
    blurb: 'Dashboard panels and datasource queries.',
    baseUrl: 'https://your-stack.grafana.net', auth: ['bearer'],
    settings: [{ key: 'dashboardUids', label: 'Dashboard UIDs', placeholder: 'abc123' }],
    docs: 'https://grafana.com/docs/grafana/latest/developers/http_api/',
  },
  {
    id: 'datadog', name: 'Datadog', category: 'ops',
    blurb: 'Monitors (OK / Alert / Warn / No Data), metric queries, SLOs.',
    baseUrl: 'https://api.datadoghq.eu', auth: ['datadog'],
    baseUrlLabel: 'Datadog site',
    baseUrlOptions: [
      { value: 'https://api.datadoghq.com', label: 'US1 — app.datadoghq.com' },
      { value: 'https://api.us3.datadoghq.com', label: 'US3 — us3.datadoghq.com' },
      { value: 'https://api.us5.datadoghq.com', label: 'US5 — us5.datadoghq.com' },
      { value: 'https://api.datadoghq.eu', label: 'EU1 — app.datadoghq.eu' },
      { value: 'https://api.ap1.datadoghq.com', label: 'AP1 — ap1.datadoghq.com' },
      { value: 'https://api.ap2.datadoghq.com', label: 'AP2 — ap2.datadoghq.com' },
      { value: 'https://api.uk1.datadoghq.com', label: 'UK1 — uk1.datadoghq.com' },
      { value: 'https://api.ddog-gov.com', label: 'US1-FED — app.ddog-gov.com' },
    ],
    settings: [
      { key: 'monitorQuery', label: 'Monitor filter (optional)', placeholder: 'tag:team:ops status:alert' },
      { key: 'query', label: 'Metric query to test (optional)', placeholder: 'avg:system.cpu.user{env:prod}' },
    ],
    docs: 'https://docs.datadoghq.com/api/latest/',
  },
  {
    id: 'logicmonitor', name: 'LogicMonitor', category: 'ops',
    blurb: 'Devices, open alerts by severity, availability.',
    baseUrl: 'https://yourcompany.logicmonitor.com/santaba/rest', auth: ['lmv1', 'bearer'],
    baseUrlLabel: 'Portal API URL',
    usernameLabel: 'Access ID',
    settings: [
      { key: 'deviceFilter', label: 'Device filter (optional)', placeholder: 'displayName~"prod"' },
      { key: 'alertFilter', label: 'Alert filter (optional)', placeholder: 'severity>:3' },
    ],
    docs: 'https://www.logicmonitor.com/support/rest-api-developers-guide',
  },
  {
    id: 'pagerduty', name: 'PagerDuty', category: 'ops',
    blurb: 'Incidents, on-call load, acknowledge / resolve times.',
    baseUrl: 'https://api.pagerduty.com', auth: ['apikey-header'],
    defaultHeader: 'Authorization',
    settings: [{ key: 'serviceIds', label: 'Service IDs', placeholder: 'PABC123' }],
    docs: 'https://developer.pagerduty.com/api-reference/',
  },
  {
    id: 'uptime', name: 'Uptime / health endpoint', category: 'ops',
    blurb: 'Simple HTTP checks: status code and response time.',
    baseUrl: 'https://app.example.com/health', auth: ['none', 'bearer', 'apikey-header'],
    settings: [{ key: 'expectStatus', label: 'Expected status', placeholder: '200' }],
  },

  // Business & service
  {
    id: 'google-sheets', name: 'Google Sheets', category: 'business',
    blurb: 'Read any range — manual trackers, exports, targets.',
    baseUrl: 'https://sheets.googleapis.com/v4', auth: ['service-account', 'apikey-query'],
    settings: [
      { key: 'spreadsheetId', label: 'Spreadsheet ID', placeholder: '1AbC…' },
      { key: 'range', label: 'Range', placeholder: 'KPIs!A1:F200' },
    ],
    docs: 'https://developers.google.com/sheets/api/reference/rest',
  },
  {
    id: 'ga4', name: 'Google Analytics 4', category: 'business',
    blurb: 'Users, sessions, conversions, engagement.',
    baseUrl: 'https://analyticsdata.googleapis.com/v1beta', auth: ['service-account'],
    settings: [{ key: 'propertyId', label: 'GA4 property ID', placeholder: '123456789' }],
    docs: 'https://developers.google.com/analytics/devguides/reporting/data/v1',
  },
  {
    id: 'zendesk', name: 'Zendesk', category: 'business',
    blurb: 'Tickets, first response time, CSAT.',
    baseUrl: 'https://your-subdomain.zendesk.com/api/v2', auth: ['basic'],
    usernameLabel: 'Agent email + "/token"',
    settings: [{ key: 'viewId', label: 'View ID (optional)', placeholder: '360001' }],
    docs: 'https://developer.zendesk.com/api-reference/',
  },
  {
    id: 'hubspot', name: 'HubSpot', category: 'business',
    blurb: 'Deals, pipeline value, contacts, tickets.',
    baseUrl: 'https://api.hubapi.com', auth: ['bearer'],
    settings: [{ key: 'objects', label: 'Objects', placeholder: 'deals, tickets' }],
    docs: 'https://developers.hubspot.com/docs/api/overview',
  },
  {
    id: 'salesforce', name: 'Salesforce', category: 'business',
    blurb: 'Opportunities, cases, SOQL reports.',
    baseUrl: 'https://your-domain.my.salesforce.com', auth: ['bearer'],
    settings: [{ key: 'soql', label: 'SOQL query', placeholder: 'SELECT COUNT() FROM Case WHERE IsClosed = false', multiline: true }],
    docs: 'https://developer.salesforce.com/docs/atlas.en-us.api_rest.meta/api_rest/',
  },

  // Generic
  {
    id: 'rest', name: 'Generic REST / JSON', category: 'generic',
    blurb: 'Any HTTP JSON endpoint — pick values with JSONPath.',
    baseUrl: 'https://api.example.com', auth: ['none', 'bearer', 'basic', 'apikey-header', 'apikey-query'],
    settings: [
      { key: 'endpoints', label: 'Endpoints (one per line)', placeholder: '/v1/stats\n/v1/tickets?status=open', multiline: true },
    ],
  },
  {
    id: 'graphql', name: 'Generic GraphQL', category: 'generic',
    blurb: 'Any GraphQL endpoint with stored queries.',
    baseUrl: 'https://api.example.com/graphql', auth: ['none', 'bearer', 'apikey-header'],
    settings: [{ key: 'query', label: 'Query', placeholder: '{ stats { open closed } }', multiline: true }],
  },
  {
    id: 'file', name: 'CSV / JSON file URL', category: 'generic',
    blurb: 'Fetch a published CSV or JSON file on a schedule.',
    baseUrl: 'https://example.com/export.csv', auth: ['none', 'bearer', 'basic'],
    settings: [{ key: 'format', label: 'Format', placeholder: 'csv' }],
  },
  {
    id: 'manual', name: 'Manual input', category: 'generic',
    blurb: 'Values you type in yourself, e.g. monthly targets.',
    baseUrl: '', auth: ['none'],
    settings: [],
  },
];

export const connectorById = (id) => CONNECTORS.find((c) => c.id === id);

/** Default settings for a new connection of this connector. */
export const defaultSettings = (c) => Object.fromEntries((c.settings || []).filter((x) => x.default !== undefined).map((x) => [x.key, x.default]));

/** Names of all secrets an API entry uses (main credential and, for some connectors, a second one). */
export const secretNamesOf = (a) => [a.secretName, a.secretName2].filter(Boolean);

export const slug = (s) =>
  String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'item';

export const secretNameFor = (projectId, apiId) =>
  `RPT_${projectId}_${apiId}`.toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 100);
