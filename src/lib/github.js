import { DATA_REPO } from '../config.js';

const API = 'https://api.github.com';
// The token is fetched from the Firestore vault after login and kept in memory only.
const LEGACY_KEY = 'report-os:gh-token';
let token = '';

export const getToken = () => token;
export const setToken = (t) => { token = t.trim(); };
export const clearToken = () => { token = ''; };

/** Token saved by the first app version (per-device localStorage), if any. Removes it. */
export function takeLegacyToken() {
  const t = localStorage.getItem(LEGACY_KEY) || '';
  localStorage.removeItem(LEGACY_KEY);
  return t;
}

const repoPath = `/repos/${DATA_REPO.owner}/${DATA_REPO.repo}`;

async function gh(path, { method = 'GET', body, token = getToken() } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.message || `GitHub API ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// UTF-8 safe base64
const b64encode = (str) => {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
};
const b64decode = (b64) => {
  const bin = atob(b64.replace(/\n/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

/** Checks the token can read the private data repo. Returns repo info. */
export async function verifyToken(token) {
  const repo = await gh(repoPath, { token });
  if (!repo.private) throw new Error(`${DATA_REPO.repo} is public — make it private first.`);
  if (!repo.permissions?.push) throw new Error('Token has no write access to the data repo.');
  return repo;
}

export async function listDir(dir) {
  try {
    return await gh(`${repoPath}/contents/${dir}?ref=${DATA_REPO.branch}`);
  } catch (e) {
    if (e.status === 404) return [];
    throw e;
  }
}

export async function readJson(path) {
  const f = await gh(`${repoPath}/contents/${path}?ref=${DATA_REPO.branch}&_=${Date.now()}`);
  return { data: JSON.parse(b64decode(f.content)), sha: f.sha };
}

export async function writeJson(path, data, sha, message) {
  const res = await gh(`${repoPath}/contents/${path}`, {
    method: 'PUT',
    body: {
      message,
      content: b64encode(JSON.stringify(data, null, 2) + '\n'),
      branch: DATA_REPO.branch,
      ...(sha ? { sha } : {}),
    },
  });
  return res.content.sha;
}

export async function deleteFile(path, sha, message) {
  await gh(`${repoPath}/contents/${path}`, {
    method: 'DELETE',
    body: { message, sha, branch: DATA_REPO.branch },
  });
}

// ---- Actions workflows (connection tests run in report-os-data) ----

export async function dispatchWorkflow(file, inputs) {
  await gh(`${repoPath}/actions/workflows/${file}/dispatches`, {
    method: 'POST',
    body: { ref: DATA_REPO.branch, inputs },
  });
}

/** Finds the run whose title contains the given marker (set via run-name). */
export async function findRun(file, marker) {
  const out = await gh(`${repoPath}/actions/workflows/${file}/runs?event=workflow_dispatch&per_page=10&_=${Date.now()}`);
  return (out?.workflow_runs || []).find((r) => (r.display_title || r.name || '').includes(marker)) || null;
}

// ---- Actions secrets (credentials never touch the JSON files) ----

export async function putSecret(name, value) {
  const { key, key_id } = await gh(`${repoPath}/actions/secrets/public-key`);
  const { default: sodium } = await import('libsodium-wrappers');
  await sodium.ready;
  const sealed = sodium.crypto_box_seal(
    sodium.from_string(value),
    sodium.from_base64(key, sodium.base64_variants.ORIGINAL),
  );
  await gh(`${repoPath}/actions/secrets/${name}`, {
    method: 'PUT',
    body: {
      encrypted_value: sodium.to_base64(sealed, sodium.base64_variants.ORIGINAL),
      key_id,
    },
  });
}

export async function deleteSecret(name) {
  try {
    await gh(`${repoPath}/actions/secrets/${name}`, { method: 'DELETE' });
  } catch (e) {
    if (e.status !== 404) throw e;
  }
}

export async function listSecretNames() {
  const out = await gh(`${repoPath}/actions/secrets?per_page=100`);
  return (out?.secrets || []).map((s) => s.name);
}
