/* ==========================================================================
   GitHub Database Sync Engine (NinLingo)
   Stores Google accounts, multi-learner profiles, custom roadmaps, and full
   per-learner progress directly in a PRIVATE repository on the user's GitHub
   via GitHub Contents REST API (https://api.github.com).
   - Safe UTF-8 Base64 encoding/decoding (Vietnamese + Hanzi)
   - Automatic deep-merge conflict resolution on HTTP 409
   - Token lives ONLY in local browser localStorage (never committed to repo)
   ========================================================================== */
import { LS } from './state.js';

const GH_API = 'https://api.github.com';

let cachedSha = null;
let syncState = 'idle'; // 'idle' | 'syncing' | 'synced' | 'error'
let lastSyncAt = 0;
let lastSyncError = '';
let statusListeners = new Set();

export function onGithubSyncStatus(fn) {
  statusListeners.add(fn);
  return () => statusListeners.delete(fn);
}

function setStatus(state, err = '') {
  syncState = state;
  lastSyncError = err;
  if (state === 'synced') lastSyncAt = Date.now();
  for (const fn of statusListeners) {
    try { fn({ state: syncState, lastSyncAt, error: lastSyncError }); } catch { /* ignore */ }
  }
}

export function getGithubSyncStatus() {
  return { state: syncState, lastSyncAt, error: lastSyncError };
}

export function inferGithubOwnerFromHost() {
  const host = (window.location.hostname || '').toLowerCase();
  if (host.endsWith('.github.io')) {
    return host.replace(/\.github\.io$/, '');
  }
  return '';
}

export function getGithubDbConfig() {
  const saved = LS.get('ghDb', {});
  return {
    owner: saved.owner || inferGithubOwnerFromHost() || '',
    repo: saved.repo || 'ninlingo-db',
    branch: saved.branch || 'main',
    path: saved.path || 'db/accounts_store.json',
    token: saved.token || '',
    apiBase: saved.apiBase || GH_API, // overridable for automated tests
  };
}

export function saveGithubDbConfig(cfg) {
  const clean = {
    owner: (cfg.owner || '').trim(),
    repo: (cfg.repo || 'ninlingo-db').trim(),
    branch: (cfg.branch || 'main').trim(),
    path: (cfg.path || 'db/accounts_store.json').trim().replace(/^\/+/, ''),
    token: (cfg.token || '').trim(),
    ...(cfg.apiBase && cfg.apiBase !== GH_API ? { apiBase: cfg.apiBase } : {}),
  };
  cachedSha = null;
  LS.set('ghDb', clean);
  return clean;
}

export function clearGithubDbConfig() {
  const cur = getGithubDbConfig();
  cachedSha = null;
  LS.set('ghDb', { owner: cur.owner, repo: cur.repo, branch: cur.branch, path: cur.path, token: '' });
  setStatus('idle');
}

export function isGithubDbReady() {
  const c = getGithubDbConfig();
  return Boolean(c.owner && c.repo && c.token);
}

/* ---------- UTF-8 Safe Base64 ---------- */
export function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToUtf8(b64) {
  const clean = String(b64 || '').replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8').decode(bytes);
}

function ghHeaders(token) {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };
}

export async function testGithubDb(cfgOverride = null) {
  const c = cfgOverride || getGithubDbConfig();
  if (!c.owner || !c.repo || !c.token) {
    throw new Error('Vui lòng nhập đầy đủ GitHub Username, tên Repo và Personal Access Token.');
  }
  const base = c.apiBase || GH_API;
  const r = await fetch(`${base}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}`, {
    headers: ghHeaders(c.token),
  });
  if (r.status === 401) throw new Error('Token không hợp lệ hoặc đã hết hạn (401).');
  if (r.status === 404) throw new Error(`Không tìm thấy repo "${c.owner}/${c.repo}" hoặc token chưa được cấp quyền truy cập repo này.`);
  if (!r.ok) throw new Error(`Lỗi GitHub API (${r.status}).`);
  const info = await r.json();
  return {
    fullName: info.full_name,
    isPrivate: Boolean(info.private),
    defaultBranch: info.default_branch || 'main',
  };
}

export async function pullGithubStore(cfgOverride = null) {
  const c = cfgOverride || getGithubDbConfig();
  if (!c.owner || !c.repo || !c.token) return null;
  setStatus('syncing');
  try {
    const base = c.apiBase || GH_API;
    const url = `${base}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${c.path}?ref=${encodeURIComponent(c.branch)}&_t=${Date.now()}`;
    const r = await fetch(url, { headers: ghHeaders(c.token), cache: 'no-store' });
    if (r.status === 404) {
      cachedSha = null;
      setStatus('synced');
      return { accounts: {}, states: {} };
    }
    if (!r.ok) {
      const msg = `GitHub pull failed (${r.status})`;
      setStatus('error', msg);
      throw new Error(msg);
    }
    const data = await r.json();
    cachedSha = data.sha || null;
    const decoded = base64ToUtf8(data.content || '');
    const parsed = JSON.parse(decoded || '{"accounts":{},"states":{}}');
    const normalized = normalizeStore(parsed);
    setStatus('synced');
    return normalized;
  } catch (e) {
    setStatus('error', e.message || String(e));
    throw e;
  }
}

/* ---------- Canonical Email-Keyed Store Normalization & Deep Merge ---------- */
export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function mergeLearnerState(a = {}, b = {}) {
  const pa = a.prog || {}, pb = b.prog || {};
  const prog = {
    done: { ...(pa.done || {}), ...(pb.done || {}) },
    started: { ...(pa.started || {}), ...(pb.started || {}) },
    days: { ...(pa.days || {}), ...(pb.days || {}) },
    heard: { ...(pa.heard || {}), ...(pb.heard || {}) },
    quiz: { ...(pa.quiz || {}) },
  };
  for (const [k, v] of Object.entries(pb.quiz || {})) prog.quiz[k] = Math.max(prog.quiz[k] || 0, v);

  const srs = { ...(a.srs || {}) };
  for (const [k, v] of Object.entries(b.srs || {})) {
    if (!srs[k] || (v.u || 0) >= (srs[k].u || 0)) srs[k] = v;
  }

  const custMap = new Map((a.custom || []).map((x) => [x.id, x]));
  for (const x of b.custom || []) {
    if (!custMap.has(x.id) || (x.u || 0) >= (custMap.get(x.id).u || 0)) custMap.set(x.id, x);
  }

  const da = a.daily || {}, db = b.daily || {};
  const xpByDay = { ...(da.xpByDay || {}) };
  for (const [k, v] of Object.entries(db.xpByDay || {})) xpByDay[k] = Math.max(xpByDay[k] || 0, v);

  const tasksByDay = { ...(da.tasksByDay || {}) };
  for (const [k, v] of Object.entries(db.tasksByDay || {})) {
    tasksByDay[k] = { ...(tasksByDay[k] || {}), ...(v || {}) };
  }

  const gbA = da.gameBest || {}, gbB = db.gameBest || {};
  const gameBest = {
    shooter: Math.max(gbA.shooter || 0, gbB.shooter || 0),
    rain: Math.max(gbA.rain || 0, gbB.rain || 0),
    bee: Math.max(gbA.bee || 0, gbB.bee || 0),
    wordle: Math.max(gbA.wordle || 0, gbB.wordle || 0),
    battle: Math.max(gbA.battle || 0, gbB.battle || 0),
    match: gbA.match && gbB.match ? Math.min(gbA.match, gbB.match) : (gbA.match || gbB.match || 0),
  };

  const daily = {
    xpByDay,
    tasksByDay,
    mistakes: (db.mistakes && db.mistakes.length ? db.mistakes : da.mistakes) || [],
    grammarDone: { ...(da.grammarDone || {}), ...(db.grammarDone || {}) },
    radicalsDone: { ...(da.radicalsDone || {}), ...(db.radicalsDone || {}) },
    storiesSaved: { ...(da.storiesSaved || {}), ...(db.storiesSaved || {}) },
    storiesRead: { ...(da.storiesRead || {}), ...(db.storiesRead || {}) },
    writtenChars: { ...(da.writtenChars || {}), ...(db.writtenChars || {}) },
    phrasesDone: { ...(da.phrasesDone || {}), ...(db.phrasesDone || {}) },
    gameBest,
    examHistory: (db.examHistory || da.examHistory || []).slice(0, 20),
  };

  return {
    prog,
    srs,
    custom: [...custMap.values()],
    daily,
    settings: { ...(a.settings || {}), ...(b.settings || {}) },
  };
}

function pickAuthMode(a, b) {
  const rank = { google_oauth: 3, google_jwt: 3, google_local: 2, email_password: 1, local: 0 };
  return (rank[b] || 0) >= (rank[a] || 0) ? (b || a || 'email_password') : (a || b || 'email_password');
}

/**
 * Normalizes any store so EVERY account is canonically keyed by lowercase email
 * and ALL learners + progress states are attached to that email key.
 * Automatically migrates legacy random/hashed IDs (g_..., u_...) without data loss.
 */
export function normalizeStore(raw = { accounts: {}, states: {} }) {
  const accounts = {};
  const states = {};
  const oldIdToEmail = {};

  for (const [rawKey, acc] of Object.entries((raw && raw.accounts) || {})) {
    if (!acc || typeof acc !== 'object') continue;
    const email = normalizeEmail(acc.email || (rawKey.includes('@') ? rawKey : ''));
    if (!email || !email.includes('@')) continue;

    oldIdToEmail[rawKey] = email;
    if (acc.id) oldIdToEmail[acc.id] = email;
    oldIdToEmail[email] = email;

    const existing = accounts[email];
    const deleted = {
      ...((existing && existing.deletedLearners) || {}),
      ...(acc.deletedLearners || {}),
    };

    const lrMap = new Map();
    for (const l of (existing && existing.learners) || []) {
      if (l && l.id) lrMap.set(l.id, { ...l, ownerEmail: email });
    }
    for (const l of acc.learners || []) {
      if (!l || !l.id) continue;
      const prev = lrMap.get(l.id);
      if (!prev || (l.updatedAt || l.createdAt || 0) >= (prev.updatedAt || prev.createdAt || 0)) {
        lrMap.set(l.id, { ...(prev || {}), ...l, ownerEmail: email });
      }
    }

    const googleLinked = Boolean(
      (existing && existing.googleLinked) ||
      acc.googleLinked ||
      String(acc.authMode || '').startsWith('google')
    );

    accounts[email] = {
      id: email,
      email,
      picture: acc.picture || (existing && existing.picture) || '',
      authMode: pickAuthMode(existing && existing.authMode, acc.authMode),
      googleLinked,
      googleEmail: normalizeEmail(acc.googleEmail || (existing && existing.googleEmail) || (googleLinked ? email : '')),
      ...(acc.passwordHash || (existing && existing.passwordHash)
        ? {
            passwordSalt: acc.passwordSalt || (existing && existing.passwordSalt) || '',
            passwordHash: acc.passwordHash || (existing && existing.passwordHash) || '',
          }
        : {}),
      createdAt: Math.min(
        acc.createdAt || Date.now(),
        (existing && existing.createdAt) || acc.createdAt || Date.now()
      ),
      lastLoginAt: Math.max(acc.lastLoginAt || 0, (existing && existing.lastLoginAt) || 0),
      ...(Object.keys(deleted).length ? { deletedLearners: deleted } : {}),
      learners: [...lrMap.values()].filter((l) => !deleted[l.id]),
    };
  }

  for (const [stateKey, st] of Object.entries((raw && raw.states) || {})) {
    const sep = stateKey.lastIndexOf(':');
    if (sep <= 0) continue;
    const oldAccId = stateKey.slice(0, sep);
    const lrId = stateKey.slice(sep + 1);
    const email = oldIdToEmail[oldAccId] || (oldAccId.includes('@') ? normalizeEmail(oldAccId) : '');
    if (!email || !lrId) continue;
    const acc = accounts[email];
    if (acc && acc.deletedLearners && acc.deletedLearners[lrId]) continue;
    const newKey = `${email}:${lrId}`;
    states[newKey] = states[newKey] ? mergeLearnerState(states[newKey], st) : st;
  }

  return { accounts, states };
}

export function mergeStores(remote = { accounts: {}, states: {} }, local = { accounts: {}, states: {} }) {
  const normR = normalizeStore(remote);
  const normL = normalizeStore(local);

  const accounts = { ...normR.accounts };
  for (const [email, locAcc] of Object.entries(normL.accounts)) {
    if (!accounts[email]) {
      accounts[email] = locAcc;
    } else {
      const remAcc = accounts[email];
      const deleted = {
        ...(remAcc.deletedLearners || {}),
        ...(locAcc.deletedLearners || {}),
      };
      const lrMap = new Map();
      for (const l of remAcc.learners || []) {
        if (l && l.id && !deleted[l.id]) lrMap.set(l.id, { ...l, ownerEmail: email });
      }
      for (const l of locAcc.learners || []) {
        if (!l || !l.id || deleted[l.id]) continue;
        const prev = lrMap.get(l.id);
        if (!prev || (l.updatedAt || l.createdAt || 0) >= (prev.updatedAt || prev.createdAt || 0)) {
          lrMap.set(l.id, { ...(prev || {}), ...l, ownerEmail: email });
        }
      }
      const googleLinked = Boolean(remAcc.googleLinked || locAcc.googleLinked);
      accounts[email] = {
        ...remAcc,
        ...locAcc,
        id: email,
        email,
        authMode: pickAuthMode(remAcc.authMode, locAcc.authMode),
        googleLinked,
        googleEmail: normalizeEmail(locAcc.googleEmail || remAcc.googleEmail || (googleLinked ? email : '')),
        passwordSalt: locAcc.passwordSalt || remAcc.passwordSalt || '',
        passwordHash: locAcc.passwordHash || remAcc.passwordHash || '',
        createdAt: Math.min(remAcc.createdAt || Date.now(), locAcc.createdAt || Date.now()),
        lastLoginAt: Math.max(remAcc.lastLoginAt || 0, locAcc.lastLoginAt || 0),
        ...(Object.keys(deleted).length ? { deletedLearners: deleted } : {}),
        learners: [...lrMap.values()],
      };
      if (!accounts[email].passwordHash) {
        delete accounts[email].passwordHash;
        delete accounts[email].passwordSalt;
      }
    }
  }

  const states = { ...normR.states };
  for (const [key, locSt] of Object.entries(normL.states)) {
    const sep = key.lastIndexOf(':');
    const email = sep > 0 ? key.slice(0, sep) : '';
    const lrId = sep > 0 ? key.slice(sep + 1) : '';
    if (accounts[email]?.deletedLearners?.[lrId]) {
      delete states[key];
      continue;
    }
    states[key] = states[key] ? mergeLearnerState(states[key], locSt) : locSt;
  }
  return { accounts, states };
}

export async function pushGithubStore(storeObj, message = 'sync: update NinLingo progress', attempt = 0) {
  const c = getGithubDbConfig();
  if (!c.owner || !c.repo || !c.token) return false;
  setStatus('syncing');

  try {
    const base = c.apiBase || GH_API;
    const url = `${base}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${c.path}`;

    // Ensure we know current SHA before first write
    if (!cachedSha && attempt === 0) {
      const check = await fetch(`${url}?ref=${encodeURIComponent(c.branch)}&_t=${Date.now()}`, {
        headers: ghHeaders(c.token),
        cache: 'no-store',
      });
      if (check.ok) {
        const j = await check.json();
        cachedSha = j.sha || null;
      }
    }

    const body = {
      message,
      content: utf8ToBase64(JSON.stringify(storeObj)),
      branch: c.branch,
    };
    if (cachedSha) body.sha = cachedSha;

    const res = await fetch(url, {
      method: 'PUT',
      headers: ghHeaders(c.token),
      body: JSON.stringify(body),
    });

    if (res.status === 409 && attempt === 0) {
      // Conflict: pull latest, deep-merge, retry once
      const remote = await pullGithubStore(c);
      const merged = mergeStores(remote, storeObj);
      return await pushGithubStore(merged, message, 1);
    }

    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      throw new Error(`GitHub push failed (${res.status}): ${errTxt.slice(0, 120)}`);
    }

    const saved = await res.json();
    cachedSha = saved?.content?.sha || cachedSha;
    setStatus('synced');
    return true;
  } catch (e) {
    setStatus('error', e.message || String(e));
    console.warn('GitHub DB push error:', e);
    return false;
  }
}

/* ---------- Portable Device Setup Code (for connecting phone in 5s) ---------- */
export function buildDeviceSetupLink() {
  const c = getGithubDbConfig();
  if (!c.owner || !c.repo || !c.token) return '';
  const payload = utf8ToBase64(
    JSON.stringify({ o: c.owner, r: c.repo, b: c.branch, p: c.path, t: c.token })
  ).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const baseUrl = window.location.origin + window.location.pathname;
  return `${baseUrl}#tai-khoan?ghsetup=${payload}`;
}

export function parseDeviceSetupParam(encoded) {
  try {
    const pad = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const obj = JSON.parse(base64ToUtf8(pad));
    if (obj.o && obj.r && obj.t) {
      return saveGithubDbConfig({
        owner: obj.o,
        repo: obj.r,
        branch: obj.b || 'main',
        path: obj.p || 'db/accounts_store.json',
        token: obj.t,
      });
    }
  } catch {
    /* ignore */
  }
  return null;
}
