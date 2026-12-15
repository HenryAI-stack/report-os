// Data layer: every project is one JSON file in report-os-data/projects/<id>.json.
// A local in-memory backend is used only in dev mode without a token (UI testing).
import * as gh from './github.js';
import { DEV_BYPASS } from '../config.js';

const memory = { files: new Map(), secrets: new Set() };
const useMemory = () => DEV_BYPASS && !gh.getToken();

export const backendLabel = () => (useMemory() ? 'local demo store' : 'report-os-data');

export async function loadProjects() {
  if (useMemory()) {
    return [...memory.files.values()].map((p) => ({ data: structuredClone(p), sha: 'mem' }));
  }
  const entries = await gh.listDir('projects');
  const files = entries.filter((e) => e.type === 'file' && e.name.endsWith('.json'));
  return Promise.all(files.map((f) => gh.readJson(f.path)));
}

export async function saveProject(project, sha) {
  const data = { ...project, updatedAt: new Date().toISOString() };
  if (useMemory()) {
    memory.files.set(data.id, structuredClone(data));
    return { data, sha: 'mem' };
  }
  const msg = `${sha ? 'Update' : 'Create'} project ${data.id}`;
  const newSha = await gh.writeJson(`projects/${data.id}.json`, data, sha, msg);
  return { data, sha: newSha };
}

export async function deleteProject(project, sha) {
  for (const api of project.apis || []) {
    for (const name of [api.secretName, api.secretName2].filter(Boolean)) await removeSecret(name);
  }
  if (useMemory()) {
    memory.files.delete(project.id);
    return;
  }
  await gh.deleteFile(`projects/${project.id}.json`, sha, `Delete project ${project.id}`);
}

export async function storeSecret(name, value) {
  if (useMemory()) return void memory.secrets.add(name);
  await gh.putSecret(name, value);
}

export async function removeSecret(name) {
  if (useMemory()) return void memory.secrets.delete(name);
  await gh.deleteSecret(name);
}

// ---- connection tests ----

const TEST_WORKFLOW = 'test-connection.yml';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Non-secret part of an API entry, as sent to the test workflow. */
export const testConfigOf = (a) => ({
  type: a.type, baseUrl: a.baseUrl || '', authType: a.authType || 'none',
  username: a.username || '', headerName: a.headerName || '', settings: a.settings || {},
});

/**
 * Runs a connection test on GitHub Actions and resolves with the result object.
 * onStatus receives 'dispatching' | 'queued' | 'in_progress' | 'reading'.
 */
export async function runConnectionTest({ projectId, apiId, label, config, secretName }, onStatus = () => {}) {
  const requestId = Math.random().toString(36).slice(2, 10);
  onStatus('dispatching');

  if (useMemory()) {
    await sleep(700); onStatus('queued'); await sleep(900); onStatus('in_progress'); await sleep(1200);
    if (config.type === 'peopleos') return demoPeopleOS(requestId);
    const ok = !!config.baseUrl && !config.baseUrl.includes('fail');
    return {
      requestId, ok, testedAt: new Date().toISOString(), durationMs: 412, runUrl: '#',
      summary: ok ? '5 records returned (demo)' : 'Authentication failed — check the credential and username. (demo)',
      steps: [{ label: 'Demo request', method: 'GET', url: `${config.baseUrl}/demo`, status: ok ? 200 : 401, ms: 312, ok,
        summary: ok ? '5 records returned (demo)' : 'Authentication failed (demo)',
        preview: ok ? JSON.stringify([{ id: 1, status: 'open', created: '2026-11-28' }, { id: 2, status: 'closed', created: '2026-11-27' }, '… 3 more'], null, 2) : '{ "error": "unauthorized" }' }],
    };
  }

  try {
    await gh.dispatchWorkflow(TEST_WORKFLOW, {
      request_id: requestId,
      project_id: projectId,
      api_id: apiId,
      label: String(label || apiId).replace(/[^\w .()-]/g, '').slice(0, 60),
      config: JSON.stringify(config),
      secret_name: secretName || '',
    });
  } catch (e) {
    if (e.status === 404) throw new Error('Test workflow not found in report-os-data (or the token lacks Actions: write).');
    throw e;
  }

  return waitForResult({ workflow: TEST_WORKFLOW, path: `tests/${projectId}/${apiId}.json`, requestId, onStatus, label: 'test' });
}

/** Polls the result file until it carries requestId; watches the run to fail fast. */
async function waitForResult({ workflow, path, requestId, onStatus, label, timeoutMs = 4 * 60 * 1000 }) {
  const marker = `[${requestId}]`;
  const deadline = Date.now() + timeoutMs;
  let run = null;
  onStatus('queued');
  while (Date.now() < deadline) {
    await sleep(run?.status === 'completed' ? 2500 : 4000);
    try {
      const { data } = await gh.readJson(path);
      if (data.requestId === requestId) return data;
    } catch (e) {
      if (e.status !== 404) throw e;
    }
    run = await gh.findRun(workflow, marker).catch(() => run);
    if (run) {
      onStatus(run.status === 'completed' ? 'reading' : run.status);
      if (run.status === 'completed' && run.conclusion !== 'success' && Date.now() - new Date(run.updated_at).getTime() > 8000) {
        const err = new Error(`The ${label} run ended with “${run.conclusion}”.`);
        err.runUrl = run.html_url;
        throw err;
      }
    }
  }
  const err = new Error(`No result after ${Math.round(timeoutMs / 60000)} minutes — GitHub Actions may be busy.`);
  err.runUrl = run?.html_url;
  throw err;
}

// ---- KPI snapshots (computed by collect.yml in report-os-data) ----

const COLLECT_WORKFLOW = 'collect.yml';
const memorySnapshots = new Map();

/** Latest computed KPI results of a project, or null if never collected. */
export async function loadSnapshot(projectId) {
  if (useMemory()) return memorySnapshots.get(projectId) || null;
  try {
    return (await gh.readJson(`snapshots/${projectId}/latest.json`)).data;
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

/** Recomputes a project's KPIs on GitHub Actions; resolves with the new snapshot. */
export async function runCollect(project, onStatus = () => {}) {
  const requestId = Math.random().toString(36).slice(2, 10);
  onStatus('dispatching');
  if (useMemory()) {
    await sleep(600); onStatus('queued'); await sleep(800); onStatus('in_progress'); await sleep(1000);
    const { demoSnapshot } = await import('./demoKpis.js');
    const snap = demoSnapshot(project, requestId);
    memorySnapshots.set(project.id, snap);
    return snap;
  }
  try {
    await gh.dispatchWorkflow(COLLECT_WORKFLOW, { project_id: project.id, request_id: requestId });
  } catch (e) {
    if (e.status === 404) throw new Error('Collect workflow not found in report-os-data (or the token lacks Actions: write).');
    throw e;
  }
  return waitForResult({ workflow: COLLECT_WORKFLOW, path: `snapshots/${project.id}/latest.json`, requestId, onStatus, label: 'collection', timeoutMs: 15 * 60 * 1000 });
}

// ---- saved snapshots (taken by hand, compared later) ----
// snapshots/<project>/saved/index-<year>-q<n>.json — that quarter's snapshots without facts (for comparisons and trends);
//   one file per quarter keeps every file far below the 1 MB the GitHub contents API returns (≈ 4 KB per snapshot), so there is no limit
// snapshots/<project>/saved/<id>.json         — one full snapshot (facts included), read when its details are opened
// snapshots/<project>/saved/<id>.results.json — week snapshots only (snapshot run): the week's full KPI results, for the slides

const SAVED_DIR = (projectId) => `snapshots/${projectId}/saved`;
const SHARD = /^index(-\d{4}-q[1-4])?\.json$/; // index.json = first version (single file), still read
const shardOf = (takenAt) => `index-${takenAt.slice(0, 4)}-q${Math.floor((Number(takenAt.slice(5, 7)) - 1) / 3) + 1}.json`;
const sortByTime = (list) => [...list].sort((a, b) => a.takenAt.localeCompare(b.takenAt));
const memorySaved = new Map(); // projectId → { index: [], full: Map }

function memSaved(projectId) {
  if (!memorySaved.has(projectId)) memorySaved.set(projectId, { index: null, full: new Map() });
  return memorySaved.get(projectId);
}

async function savedShards(projectId) {
  return (await gh.listDir(SAVED_DIR(projectId))).filter((e) => e.type === 'file' && SHARD.test(e.name)).map((e) => e.name);
}

/** Saved snapshots of a project, oldest first (without facts). */
export async function loadSavedSnapshots(project) {
  if (useMemory()) {
    const m = memSaved(project.id);
    if (!m.index) {
      const { demoSnapshots, indexEntry } = await import('./snapshots.js');
      const demo = demoSnapshots(project, memorySnapshots.get(project.id));
      demo.forEach((s) => m.full.set(s.id, s));
      if (demo.length) m.index = demo.map(indexEntry);
    }
    return structuredClone(m.index || []);
  }
  const files = await savedShards(project.id);
  const parts = await Promise.all(files.map(async (f) => {
    try { return (await gh.readJson(`${SAVED_DIR(project.id)}/${f}`)).data?.snapshots || []; } catch (e) { if (e.status === 404) return []; throw e; }
  }));
  const byId = new Map();
  for (const s of parts.flat()) byId.set(s.id, s);
  return sortByTime([...byId.values()]);
}

/** Full snapshot (facts included). */
export async function loadSavedSnapshot(projectId, id) {
  if (useMemory()) return structuredClone(memSaved(projectId).full.get(id) || null);
  try {
    return (await gh.readJson(`${SAVED_DIR(projectId)}/${id}.json`)).data;
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

/** Full KPI results (charts, tables) of a week snapshot (saved/<id>.results.json), or null when the snapshot has none. */
export async function loadSnapshotResults(projectId, id) {
  if (useMemory()) {
    const m = memSaved(projectId);
    if (m.results?.has(id)) return structuredClone(m.results.get(id));
    const snap = m.full.get(id);
    if (!snap?.asOf) return null;
    const { demoWeekResults } = await import('./snapshots.js');
    return demoWeekResults(memorySnapshots.get(projectId), snap);
  }
  try {
    return (await gh.readJson(`${SAVED_DIR(projectId)}/${id}.results.json`)).data;
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

/**
 * Saves the snapshot of the last finished week now (collect.yml MODE=snapshot for this project: KPIs computed as of
 * that week's Sunday, values + charts). Resolves with the run result { ok, snapshotId, label, week, … }.
 */
export async function runWeekSnapshot(project, onStatus = () => {}) {
  const requestId = Math.random().toString(36).slice(2, 10);
  onStatus('dispatching');
  if (useMemory()) {
    await sleep(600); onStatus('queued'); await sleep(800); onStatus('in_progress'); await sleep(1000);
    const { buildSnapshot, finishedWeek, demoWeekResults } = await import('./snapshots.js');
    const latest = memorySnapshots.get(project.id);
    const wk = finishedWeek();
    const snap = {
      ...buildSnapshot(project, latest, { label: `Week ${wk.week}` }),
      asOf: wk.asOf, period: { from: wk.from, to: wk.to, week: wk.week, label: wk.label },
    };
    await loadSavedSnapshots(project); // demo history first, so it isn't replaced
    await addSavedSnapshot(project, snap);
    const m = memSaved(project.id);
    m.results = m.results || new Map();
    m.results.set(snap.id, demoWeekResults(latest, snap));
    return { requestId, ok: true, snapshotId: snap.id, label: snap.label, asOf: wk.asOf, week: wk.label };
  }
  try {
    await gh.dispatchWorkflow(COLLECT_WORKFLOW, { project_id: project.id, request_id: requestId, mode: 'snapshot' });
  } catch (e) {
    if (e.status === 404) throw new Error('Collect workflow not found in report-os-data (or the token lacks Actions: write).');
    throw e;
  }
  const res = await waitForResult({ workflow: COLLECT_WORKFLOW, path: `snapshots/${project.id}/snapshot-run.json`, requestId, onStatus, label: 'snapshot', timeoutMs: 15 * 60 * 1000 });
  if (!res.ok) throw new Error(res.error || 'The snapshot run failed.');
  return res;
}

/** Read–change–write of one index file (change returns null = nothing to write); retried when another device wrote it in between. */
async function updateShard(projectId, file, change, message) {
  const path = `${SAVED_DIR(projectId)}/${file}`;
  for (let attempt = 0; ; attempt++) {
    let list = [], sha;
    try {
      const r = await gh.readJson(path);
      list = r.data?.snapshots || [];
      sha = r.sha;
    } catch (e) {
      if (e.status !== 404) throw e;
    }
    const next = change(list);
    if (!next) return;
    try {
      if (!next.length && sha) await gh.deleteFile(path, sha, message);
      else await gh.writeJson(path, { version: 1, snapshots: next }, sha, message, { compact: true });
      return;
    } catch (e) {
      if ((e.status === 409 || e.status === 422) && attempt < 2) { await sleep(600); continue; }
      throw e;
    }
  }
}

/** Stores a snapshot (full file + entry in that quarter's index); resolves with all saved snapshots. */
export async function addSavedSnapshot(project, snap) {
  const { indexEntry } = await import('./snapshots.js');
  if (useMemory()) {
    const m = memSaved(project.id);
    m.full.set(snap.id, structuredClone(snap));
    m.index = sortByTime([...(m.index || []), indexEntry(snap)]);
    return structuredClone(m.index);
  }
  await gh.writeJson(`${SAVED_DIR(project.id)}/${snap.id}.json`, snap, undefined, `Save KPI snapshot ${project.id}`, { compact: true });
  await updateShard(project.id, shardOf(snap.takenAt), (list) => sortByTime([...list.filter((s) => s.id !== snap.id), indexEntry(snap)]), `Save KPI snapshot ${project.id}`);
  return loadSavedSnapshots(project);
}

/** Deletes a snapshot (from whichever index file holds it, and its full file); resolves with all saved snapshots. */
export async function removeSavedSnapshot(project, id) {
  if (useMemory()) {
    const m = memSaved(project.id);
    m.full.delete(id);
    m.results?.delete(id);
    m.index = (m.index || []).filter((s) => s.id !== id);
    return structuredClone(m.index);
  }
  for (const f of await savedShards(project.id)) {
    await updateShard(project.id, f, (list) => (list.some((s) => s.id === id) ? list.filter((s) => s.id !== id) : null), `Delete KPI snapshot ${project.id}`);
  }
  // full file, and the week's results if it is a week snapshot
  for (const file of [`${id}.json`, `${id}.results.json`]) {
    try {
      const { sha } = await gh.readJson(`${SAVED_DIR(project.id)}/${file}`);
      await gh.deleteFile(`${SAVED_DIR(project.id)}/${file}`, sha, `Delete KPI snapshot ${project.id}`);
    } catch (e) {
      if (e.status !== 404) throw e;
    }
  }
  return loadSavedSnapshots(project);
}

// ---- slide design (config/slides-design.json: background graphics drawn on every slide, e.g. the UL Solutions template) ----
// Private and encrypted like all data — the code repo is public and the template is internal. lib/slides.js layout().
const DESIGN_FILE = 'config/slides-design.json';
let memoryDesign = null;

/** The slide design, or null when none is set. */
export async function loadSlidesDesign() {
  if (useMemory()) return memoryDesign && structuredClone(memoryDesign);
  try {
    return (await gh.readJson(DESIGN_FILE)).data;
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

/** Stores (or with null removes) the slide design. */
export async function saveSlidesDesign(design) {
  if (useMemory()) { memoryDesign = design && structuredClone(design); return; }
  let sha;
  try { sha = (await gh.readJson(DESIGN_FILE)).sha; } catch (e) { if (e.status !== 404) throw e; }
  if (!design) { if (sha) await gh.deleteFile(DESIGN_FILE, sha, 'Remove slide design'); return; }
  await gh.writeJson(DESIGN_FILE, design, sha, `Slide design: ${design.name || 'custom'}`, { compact: true });
}

// ---- report times (GitHub schedule in collect.yml) ----
const COLLECT_FILE = '.github/workflows/collect.yml';
let memoryTimes = ['07:03'];

/** Report times the GitHub schedule has now. */
export async function loadScheduledTimes() {
  const { scheduledTimes } = await import('./schedule.js');
  if (useMemory()) return [...memoryTimes];
  return scheduledTimes((await gh.readText(COLLECT_FILE)).text);
}

/** Writes the report times these projects need into collect.yml (needs the token permission "Workflows: Read and write"). */
export async function syncReportTimes(projects) {
  const { neededTimes, withTimes, scheduledTimes } = await import('./schedule.js');
  const times = neededTimes(projects);
  if (useMemory()) { memoryTimes = times; return times; }
  const { text, sha } = await gh.readText(COLLECT_FILE);
  if (scheduledTimes(text).join() === times.join()) return times;
  try {
    await gh.writeText(COLLECT_FILE, withTimes(text, times), sha, `Report times: ${times.join(', ')}`);
  } catch (e) {
    if (e.status === 403 || e.status === 404 || /workflow/i.test(e.message)) {
      const err = new Error('the reportOS GitHub token needs the permission “Workflows: Read and write”');
      err.code = 'workflows-permission';
      throw err;
    }
    throw e;
  }
  return times;
}

export async function secretNames() {
  if (useMemory()) return [...memory.secrets];
  try {
    return await gh.listSecretNames();
  } catch {
    return null; // token lacks Secrets:read — status unknown
  }
}

function demoPeopleOS(requestId) {
  const step = (label, summary, extra = {}) => ({ label, method: 'GET', url: 'https://api.github.com/repos/HenryAI-stack/people-os-data/contents/schedules.json', status: 200, ms: 240, ok: true, summary, preview: '', ...extra });
  return {
    requestId, ok: true, testedAt: new Date().toISOString(), durationMs: 1830, runUrl: '#',
    summary: '161 shifts (1288 h) by 9 people · coverage 98.9% · 25 weekend + 6 holiday shifts (demo)',
    steps: [
      step('Access HenryAI-stack/people-os-data', 'HenryAI-stack/people-os-data reachable (private) (demo)'),
      step('Decrypt work schedules', '2 monthly schedules decrypted (2026-10 … 2026-11) (demo)'),
      step('Work schedule 2026-11', '161 shifts (1288 h) by 9 people · coverage 98.9% (demo)', {
        primary: true,
        tables: [
          { title: 'Per center — 2026-11', columns: ['Center', 'People', 'Shifts', 'Hours', 'Weekend', 'Holiday', 'Coverage', 'Gap days', 'Weekdays < 2'],
            rows: [['Bangalore', 3, 54, 432, 8, 2, '96.7%', 1, 1], ['Warsaw', 3, 53, 424, 8, 2, '100%', 0, 2], ['Mexico City', 3, 54, 432, 9, 2, '100%', 0, 0]] },
          { title: 'Per person — 2026-11', columns: ['Name', 'Center', 'Shifts', 'Hours', 'Weekend', 'Holiday', 'Max h/week', 'Vacation', 'Sick'],
            rows: [['Demo Person A', 'Bangalore', 19, 152, 3, 0, 40, 0, 0], ['Demo Person B', 'Warsaw', 15, 120, 3, 0, 40, 5, 0], ['Demo Person C', 'Mexico City', 17, 136, 2, 1, 40, 0, 1]] },
        ],
      }),
      step('Team roster', '10 active of 10 people · 0 on leave today (demo)'),
    ],
  };
}

// ---- email reports (sent by collect.yml in report-os-data, mode report / test) ----

export const MAIL_SECRET = 'RPT_MAIL_GMAIL';
const MAIL_CONFIG = 'config/mail.json';
const memoryMail = { config: null, results: new Map() };

/** The email sender ({ provider, from, name }) or null if not set up. */
export async function loadMailConfig() {
  if (useMemory()) return memoryMail.config;
  try {
    return (await gh.readJson(MAIL_CONFIG)).data;
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

/** Saves the sender address (repo file) and, if given, the Gmail app password (Actions secret). */
export async function saveMailConfig(config, password) {
  if (password) await storeSecret(MAIL_SECRET, password.replace(/\s+/g, ''));
  if (useMemory()) { memoryMail.config = config; return config; }
  let sha;
  try { sha = (await gh.readJson(MAIL_CONFIG)).sha; } catch (e) { if (e.status !== 404) throw e; }
  await gh.writeJson(MAIL_CONFIG, config, sha, 'Set report email sender');
  return config;
}

/** Last real send and last test send of a project ({ last, lastTest }; entries may be null). */
export async function loadReportStatus(projectId) {
  if (useMemory()) return { last: memoryMail.results.get(`${projectId}:report`) || null, lastTest: memoryMail.results.get(`${projectId}:test`) || null };
  const read = async (name) => {
    try { return (await gh.readJson(`reports/${projectId}/${name}.json`)).data; } catch (e) { if (e.status === 404) return null; throw e; }
  };
  const [last, lastTest] = await Promise.all([read('last'), read('last-test')]);
  return { last, lastTest };
}

/** Sends the project's report now: mode 'test' (only to the sender) or 'report' (to all recipients). */
export async function runReport(project, mode, onStatus = () => {}) {
  const requestId = Math.random().toString(36).slice(2, 10);
  onStatus('dispatching');
  if (useMemory()) {
    await sleep(600); onStatus('queued'); await sleep(900); onStatus('in_progress'); await sleep(1200);
    const result = { requestId, projectId: project.id, test: mode === 'test', at: new Date().toISOString(), period: 'Week 48 · 23 Nov–29 Nov 2026', ok: true, to: mode === 'test' ? [memoryMail.config?.testTo || memoryMail.config?.from] : project.recipients, charts: (project.kpis || []).length };
    memoryMail.results.set(`${project.id}:${mode}`, result);
    return result;
  }
  await gh.dispatchWorkflow(COLLECT_WORKFLOW, { project_id: project.id, request_id: requestId, mode });
  return waitForResult({ workflow: COLLECT_WORKFLOW, path: `reports/${project.id}/${mode === 'test' ? 'last-test' : 'last'}.json`, requestId, onStatus, label: 'report', timeoutMs: 15 * 60 * 1000 });
}

// ---- ServiceNow Major Incident list uploaded by hand (CSV export) ----

/** Stores a CSV or Excel (.xlsx) export for a "ServiceNow Major Incidents" connection; the KPI job uses the newer of email and upload. */
export async function uploadServiceNowCsv(projectId, apiId, file) {
  const isXlsx = /\.xlsx$/i.test(file.name);
  if (!isXlsx && !/\.csv$/i.test(file.name)) throw new Error('Choose a CSV or Excel (.xlsx) export from ServiceNow.');
  if (file.size > (isXlsx ? 650 : 900) * 1024) throw new Error('The file is too large — filter the list to Major Incidents of the last 13 months.');
  let data;
  if (isXlsx) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    data = { at: new Date().toISOString(), filename: file.name, xlsx: btoa(bin) };
  } else {
    const csv = await file.text();
    if (!csv.includes(',') && !csv.includes(';')) throw new Error('This does not look like a CSV file. In ServiceNow use Export → CSV or Excel.');
    data = { at: new Date().toISOString(), filename: file.name, csv };
  }
  if (useMemory()) return data;
  const path = `inbox/servicenow/${projectId}-${apiId}/upload.json`;
  let sha;
  try { sha = (await gh.readJson(path)).sha; } catch (e) { if (e.status !== 404) throw e; }
  await gh.writeJson(path, data, sha, `Upload ServiceNow list for ${projectId}`);
  return data;
}

// ---- data encryption (encrypt-data.yml in report-os-data) ----

const ENCRYPT_WORKFLOW = 'encrypt-data.yml';
export const DATA_KEY_SECRET = 'RPT_DATA_KEY';
export const encryptionOn = () => (useMemory() ? memoryEncryption.on : gh.hasDataKey());
export const dataKeyForRecovery = () => (useMemory() ? 'demo-key-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=' : gh.getDataKey());
const memoryEncryption = { on: false, status: null };

/** Last result of encrypt-data.yml (files encrypted / still plain), or null. */
export async function loadEncryptionStatus() {
  if (useMemory()) return memoryEncryption.status;
  try { return (await gh.readJson('status/encryption.json')).data; } catch (e) { if (e.status === 404) return null; throw e; }
}

/** Runs encrypt-data.yml: mode 'encrypt' (encrypt every plain file) or 'check'. Resolves with status/encryption.json. */
export async function runEncryption(mode, onStatus = () => {}) {
  const requestId = Math.random().toString(36).slice(2, 10);
  onStatus('dispatching');
  if (useMemory()) {
    await sleep(800); onStatus('in_progress'); await sleep(1000);
    memoryEncryption.status = { requestId, mode, at: new Date().toISOString(), files: 42, encryptedNow: mode === 'encrypt' ? 42 : 0, alreadyEncrypted: mode === 'encrypt' ? 0 : 42, plain: 0, unreadable: [] };
    return memoryEncryption.status;
  }
  await gh.dispatchWorkflow(ENCRYPT_WORKFLOW, { request_id: requestId, mode });
  return waitForResult({ workflow: ENCRYPT_WORKFLOW, path: 'status/encryption.json', requestId, onStatus, label: 'encryption', timeoutMs: 15 * 60 * 1000 });
}

/**
 * Switches encryption on: new random key → Actions secret RPT_DATA_KEY (for the jobs) → Firestore vault (for every
 * device) → this browser; then encrypts every existing file. Rolls the secret back if the vault cannot be written.
 */
export async function enableEncryption(email, saveVaultDataKey, onStatus = () => {}) {
  if (useMemory()) { memoryEncryption.on = true; return runEncryption('encrypt', onStatus); }
  if (gh.hasDataKey()) throw new Error('Encryption is already on.');
  const key = gh.newDataKey();
  onStatus('key');
  await gh.putSecret(DATA_KEY_SECRET, key);
  try {
    await saveVaultDataKey(key, email);
  } catch (e) {
    await gh.deleteSecret(DATA_KEY_SECRET).catch(() => {});
    throw e;
  }
  await gh.setDataKey(key);
  return runEncryption('encrypt', onStatus);
}
