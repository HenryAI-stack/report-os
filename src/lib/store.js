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

export async function secretNames() {
  if (useMemory()) return [...memory.secrets];
  try {
    return await gh.listSecretNames();
  } catch {
    return null; // token lacks Secrets:read — status unknown
  }
}
