/* ==========================================================================
   NinLingo Automatic Cloud Sync Client
   - Talks to the deployed Cloudflare Worker API (ninlingo-api), which
     securely persists all email-keyed accounts, learners & progress into
     the private GitHub repository Hoainq3979/ninlingo-db.
   - ZERO manual token/database setup required on any PC or phone!
   ========================================================================== */
import { LS } from './state.js';

export const DEFAULT_CLOUD_API_URL = 'https://ninlingo-api.hoainq3979.workers.dev';

let syncState = 'idle'; // 'idle' | 'syncing' | 'synced' | 'error'
let lastSyncAt = 0;
let lastSyncError = '';
const listeners = new Set();

export function getCloudApiUrl() {
  if (typeof window !== 'undefined' && window.__NINLINGO_API_URL__) {
    return String(window.__NINLINGO_API_URL__).replace(/\/+$/, '');
  }
  const override = LS.get('cloudApiOverride', '');
  if (override) return String(override).replace(/\/+$/, '');
  return DEFAULT_CLOUD_API_URL;
}

export function onCloudSyncStatus(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getCloudSyncStatus() {
  return { state: syncState, lastSyncAt, error: lastSyncError };
}

function setStatus(state, err = '') {
  syncState = state;
  lastSyncError = err;
  if (state === 'synced') lastSyncAt = Date.now();
  for (const fn of listeners) {
    try { fn({ state: syncState, lastSyncAt, error: lastSyncError }); } catch { /* ignore */ }
  }
}

export function getCloudSession() {
  return LS.get('cloudSession', { token: '', email: '' });
}

export function setCloudSession(token, email) {
  LS.set('cloudSession', { token: token || '', email: String(email || '').trim().toLowerCase() });
}

export function clearCloudSession() {
  LS.set('cloudSession', { token: '', email: '' });
  setStatus('idle');
}

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export async function cloudReq(path, { method = 'GET', body = null, auth = true } = {}) {
  const base = getCloudApiUrl();
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const sess = getCloudSession();
    if (!sess.token) throw new Error('Chưa đăng nhập tài khoản.');
    headers.Authorization = `Bearer ${sess.token}`;
  }

  setStatus('syncing');
  let res;
  try {
    res = await fetch(`${base}${path}`, {
      method,
      headers,
      cache: 'no-store',
      ...(body !== null ? { body: JSON.stringify(body) } : {}),
    });
  } catch (e) {
    const msg = 'Không kết nối được máy chủ đồng bộ. Kiểm tra mạng Internet.';
    setStatus('error', msg);
    throw new Error(msg);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data.error || `Lỗi máy chủ (${res.status})`;
    if (res.status === 401 && auth) {
      clearCloudSession();
    }
    setStatus('error', msg);
    throw new Error(msg);
  }

  setStatus('synced');
  return data;
}
