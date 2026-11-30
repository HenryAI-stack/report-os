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
    if (api.secretName) await removeSecret(api.secretName);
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

  const path = `tests/${projectId}/${apiId}.json`;
  const marker = `[${requestId}]`;
  const deadline = Date.now() + 4 * 60 * 1000;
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
    run = await gh.findRun(TEST_WORKFLOW, marker).catch(() => run);
    if (run) {
      onStatus(run.status === 'completed' ? 'reading' : run.status);
      if (run.status === 'completed' && run.conclusion !== 'success' && Date.now() - new Date(run.updated_at).getTime() > 8000) {
        const err = new Error(`The test run ended with “${run.conclusion}”.`);
        err.runUrl = run.html_url;
        throw err;
      }
    }
  }
  const err = new Error('No result after 4 minutes — GitHub Actions may be busy.');
  err.runUrl = run?.html_url;
  throw err;
}

export async function secretNames() {
  if (useMemory()) return [...memory.secrets];
  try {
    return await gh.listSecretNames();
  } catch {
    return null; // token lacks Secrets:read — status unknown
  }
}
