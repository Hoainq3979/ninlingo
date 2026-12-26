/* ==========================================================================
   Google Account & Multi-Learner Profile Manager
   - 1 Google account -> N Learner profiles
   - Each learner has an independent Roadmap template + isolated progress state
   - Uses run_app.py REST API when available, with full localStorage fallback!
   ========================================================================== */
import { LS, S, applyLearnerState, exportCurrentState, getDefaultLearnerState, notifyState } from './state.js';
import {
  isGithubDbReady,
  mergeStores,
  normalizeEmail,
  normalizeStore,
  pullGithubStore,
  pushGithubStore,
} from './github_db.js';

export const AVATARS = ['🐼', '🦊', '🐯', '🐉', '🐰', '🦁', '🦉', '🐸', '🎓', '🌸', '🚀', '⭐'];
export const COLORS = ['#c83c3c', '#d97706', '#16a34a', '#2563eb', '#7c3aed', '#db2777', '#0891b2'];

export const ROADMAP_TEMPLATES = {
  starter: {
    id: 'starter',
    name: 'Nhập môn từ số 0 (HSK 1 nhẹ nhàng)',
    shortName: 'Nhập môn HSK 1',
    weeks: '8 tuần',
    badge: 'HSK 1',
    desc: 'Phù hợp người mới bắt đầu hoặc học nhẹ nhàng: làm chắc Pinyin, 94 bộ thủ và 13 bài HSK 1.',
    defaultGoal: 60,
    defaultPhrases: 5,
    defaultStart: 0,
    targetHsk: 1,
    phases: [
      { name: 'Giai đoạn 1 · Làm quen Pinyin & Bộ thủ', weeks: 'Tuần 1–2', lessons: [0, 1, 2, 3], note: 'Thuộc 4 thanh điệu, bảng Pinyin, biến điệu và các mẫu chào hỏi đầu tiên.' },
      { name: 'Giai đoạn 2 · Nền tảng HSK 1 (Bài 4–13)', weeks: 'Tuần 3–7', lessons: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13], note: 'Mỗi tuần 2 bài nhẹ nhàng, luyện Flashcard SRS và 5 mẫu câu mỗi ngày.' },
      { name: 'Giai đoạn 3 · Tổng ôn & Thi thử HSK 1', weeks: 'Tuần 8', lessons: [], note: 'Hoàn thành đề thi thử HSK 1 đạt ≥ 80% trước khi lên HSK 2.' },
    ],
  },
  'fast-hsk12': {
    id: 'fast-hsk12',
    name: 'Cấp tốc HSK 1 → HSK 2 (12 tuần chuẩn)',
    shortName: 'Cấp tốc HSK 1–2',
    weeks: '12 tuần',
    badge: 'HSK 1–2',
    desc: 'Lộ trình 23 bài đầy đủ từ mất gốc lên HSK 2: 10 mẫu câu/ngày + Nghe chép + Shadowing.',
    defaultGoal: 100,
    defaultPhrases: 10,
    defaultStart: 0,
    targetHsk: 2,
    phases: null, // Uses S.roadmap.phases from data/lessons.json
  },
  hsk23: {
    id: 'hsk23',
    name: 'Bứt tốc Trung cấp HSK 2 → HSK 3–4',
    shortName: 'Trung cấp HSK 2–4',
    weeks: '10 tuần',
    badge: 'HSK 2–4',
    desc: 'Dành cho người đã biết HSK 1: bắt đầu thẳng từ Bài 14 (HSK 2), học ngữ pháp HSK 3 và kho 3.181 từ HSK 3.0.',
    defaultGoal: 150,
    defaultPhrases: 10,
    defaultStart: 14,
    targetHsk: 3,
    phases: [
      { name: 'Giai đoạn 1 · Nâng cao HSK 2 (Bài 14–23)', weeks: 'Tuần 1–5', lessons: [14, 15, 16, 17, 18, 19, 20, 21, 22, 23], note: 'Nắm chắc 了, 是…的, 把, 比, bổ ngữ kết quả/trạng thái và hội thoại dài.' },
      { name: 'Giai đoạn 2 · Chinh phục HSK 3–4 (3.0)', weeks: 'Tuần 6–10', lessons: [], note: 'Học bộ thẻ HSK 3.0 Cấp 3–4, 20 điểm ngữ pháp HSK 3, 300 mẫu câu và thi thử HSK 3.' },
    ],
  },
  'comm-30': {
    id: 'comm-30',
    name: 'Giao tiếp thực chiến 30 ngày (300 mẫu câu)',
    shortName: 'Giao tiếp 30 ngày',
    weeks: '30 ngày',
    badge: 'Giao tiếp',
    desc: 'Ưu tiên nghe nói phản xạ thực tế: 10 mẫu câu/ngày, Shadowing, Dictation và 129 MP3 Khẩu ngữ I.',
    defaultGoal: 100,
    defaultPhrases: 10,
    defaultStart: 1,
    targetHsk: 2,
    phases: [
      { name: 'Chặng 1 · Sinh tồn & Đời sống hằng ngày', weeks: 'Ngày 1–10', lessons: [0, 1, 2, 4, 5, 7, 8], note: 'Chào hỏi, mua sắm, ăn uống, hỏi đường và kết bạn WeChat.' },
      { name: 'Chặng 2 · Công sở, Du lịch & Diễn đạt tự nhiên', weeks: 'Ngày 11–20', lessons: [9, 10, 11, 12, 13, 15, 16, 19, 21, 22], note: 'Lịch hẹn, công việc dự án, thời tiết, kể chuyện và thảo luận.' },
      { name: 'Chặng 3 · Phản xạ nghe nói 300 mẫu câu & 129 MP3', weeks: 'Ngày 21–30', lessons: [], note: 'Hoàn tất Ngày 21–30 Mẫu câu + Shadowing tự động + Nghe thụ động MP3.' },
    ],
  },
};

export function getRoadmapForLearner(learner) {
  const tpl = ROADMAP_TEMPLATES[learner?.roadmapId] || ROADMAP_TEMPLATES['fast-hsk12'];
  const basePhases = tpl.phases || (S.roadmap.phases || []);
  const startL = learner?.startLesson ?? 0;
  // Filter lessons before startLesson only for custom start when > 0 and template is fast-hsk12
  const phases = basePhases.map((ph) => {
    if (!ph.lessons || !ph.lessons.length) return ph;
    const filtered = ph.lessons.filter((n) => n >= startL);
    return { ...ph, lessons: filtered };
  }).filter((ph) => !ph.lessons || ph.lessons.length > 0 || basePhases[basePhases.length - 1] === ph);

  return {
    ...tpl,
    title: tpl.name,
    phases: phases.length ? phases : basePhases,
  };
}

/* ---------- Local Fallback Store (always canonical email-keyed) ---------- */
function getLocalStore() {
  return normalizeStore(LS.get('accountsStore', { accounts: {}, states: {} }));
}
function setLocalStore(st) {
  LS.set('accountsStore', normalizeStore(st));
}

async function apiReq(url, opts = {}) {
  const r = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
  return data;
}

function useServerApi() {
  return Boolean(S.caps && S.caps.accountsApi);
}

let ghPushTimer = null;
function scheduleGithubPush(commitMsg = 'sync: NinLingo progress') {
  if (!isGithubDbReady()) return;
  clearTimeout(ghPushTimer);
  ghPushTimer = setTimeout(async () => {
    try {
      await syncPushImmediate(commitMsg);
    } catch { /* status already emitted */ }
  }, 900);
}

export async function syncPushImmediate(commitMsg = 'sync: NinLingo data') {
  if (!isGithubDbReady()) return { pushed: false, reason: 'not_connected' };
  clearTimeout(ghPushTimer);
  const localStore = await readFullStore();
  let remoteStore = { accounts: {}, states: {} };
  try {
    remoteStore = (await pullGithubStore()) || { accounts: {}, states: {} };
  } catch { /* push local if remote pull failed */ }
  const merged = mergeStores(remoteStore, localStore);
  await writeFullStoreLocally(merged);
  const ok = await pushGithubStore(merged, commitMsg);
  return { pushed: ok };
}

async function readFullStore() {
  if (useServerApi()) {
    const accs = (await apiReq('/api/accounts')).accounts || [];
    const accounts = {};
    const states = {};
    for (const a of accs) {
      const full = await apiReq(`/api/account/${encodeURIComponent(a.id)}`);
      const email = normalizeEmail(full.email || a.id);
      accounts[email] = {
        ...full,
        id: email,
        email,
        learners: (full.learners || []).map(({ stats, ...rest }) => ({ ...rest, ownerEmail: email })),
      };
      for (const lr of full.learners || []) {
        const st = await apiReq(`/api/learner/${encodeURIComponent(a.id)}/${encodeURIComponent(lr.id)}/state`);
        states[`${email}:${lr.id}`] = st.state || {};
      }
    }
    return normalizeStore({ accounts, states });
  }
  return getLocalStore();
}

async function writeFullStoreLocally(store) {
  const norm = normalizeStore(store);
  setLocalStore(norm);
  if (useServerApi()) {
    await apiReq('/api/store/sync', {
      method: 'PUT',
      body: JSON.stringify({ store: norm }),
    }).catch(() => {});
  }
}

export async function syncWithGithubNow(direction = 'both') {
  if (!isGithubDbReady()) throw new Error('Chưa kết nối GitHub Database.');
  const localStore = await readFullStore();
  const remoteStore = (await pullGithubStore()) || { accounts: {}, states: {} };
  const merged = direction === 'pull' ? mergeStores(localStore, remoteStore) : mergeStores(remoteStore, localStore);
  await writeFullStoreLocally(merged);

  // Refresh active account & learner state in memory (using canonical email key)
  if (S.auth.account) {
    const email = normalizeEmail(S.auth.account.email || S.auth.account.id);
    if (merged.accounts[email]) {
      S.auth.account = await fetchAccount(email);
      if (S.auth.learner) {
        const updatedLr = (S.auth.account.learners || []).find((x) => x.id === S.auth.learner.id);
        if (updatedLr) {
          S.auth.learner = updatedLr;
          const st = merged.states[`${email}:${updatedLr.id}`];
          if (st) applyLearnerState(st, updatedLr);
        } else {
          S.auth.learner = null;
          setSavedSession(email, null);
        }
      }
    }
  }

  if (direction !== 'pull') {
    const who = S.auth.learner?.name || S.auth.account?.email || 'user';
    await pushGithubStore(merged, `sync: ${who}`);
  }
  notifyState();
  return merged;
}

/* ---------- Session Persistence ---------- */
export function getSavedSession() {
  return LS.get('authSession', { accountId: null, learnerId: null });
}
export function setSavedSession(accountId, learnerId) {
  LS.set('authSession', { accountId, learnerId });
}

/* ---------- Password Hashing (SHA-256 salted, never stores plaintext) ---------- */
function fallbackHash(str) {
  let h1 = 0xdeadbeef ^ str.length;
  let h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(16, '0');
}

async function hashPassword(password, salt) {
  const input = `${salt}:${password}`;
  try {
    if (window.crypto && window.crypto.subtle) {
      const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
      return 'sha256:' + [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch { /* fallback below */ }
  return 'fnv:' + fallbackHash(input);
}

function makeSalt() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function findAccountByEmail(accountsMap, email) {
  const clean = normalizeEmail(email);
  if (!clean) return null;
  if (accountsMap && accountsMap[clean]) return accountsMap[clean];
  return (
    Object.values(accountsMap || {}).find(
      (a) =>
        normalizeEmail(a.email) === clean ||
        normalizeEmail(a.googleEmail) === clean
    ) || null
  );
}

/* ---------- Auth & Account Operations (Email IS the canonical Account ID) ---------- */
export async function listAccounts() {
  if (useServerApi()) {
    const res = await apiReq('/api/accounts');
    return res.accounts || [];
  }
  const st = getLocalStore();
  return Object.values(st.accounts).map((a) => ({
    id: a.email,
    email: a.email,
    picture: a.picture || '',
    authMode: a.authMode || 'google_local',
    googleLinked: Boolean(a.googleLinked || String(a.authMode || '').startsWith('google')),
    hasPassword: Boolean(a.passwordHash),
    learnerCount: (a.learners || []).length,
  }));
}

export async function registerWithEmail({ email = '', password = '' }) {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Vui lòng nhập địa chỉ email hợp lệ.');
  if (!password || password.length < 6) throw new Error('Mật khẩu cần tối thiểu 6 ký tự.');

  if (isGithubDbReady()) {
    await syncWithGithubNow('pull').catch(() => {});
  }

  const salt = makeSalt();
  const passwordHash = await hashPassword(password, salt);

  let acc;
  if (useServerApi()) {
    const res = await apiReq('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: cleanEmail, passwordSalt: salt, passwordHash }),
    });
    acc = res.account;
  } else {
    const st = getLocalStore();
    const existing = findAccountByEmail(st.accounts, cleanEmail);
    if (existing) {
      if (existing.passwordHash) {
        throw new Error('Email này đã được đăng ký. Vui lòng chuyển sang tab Đăng nhập.');
      }
      existing.passwordSalt = salt;
      existing.passwordHash = passwordHash;
      acc = existing;
    } else {
      acc = {
        id: cleanEmail,
        email: cleanEmail,
        picture: '',
        authMode: 'email_password',
        googleLinked: false,
        passwordSalt: salt,
        passwordHash,
        createdAt: Date.now(),
        lastLoginAt: Date.now(),
        learners: [],
      };
      st.accounts[cleanEmail] = acc;
    }
    setLocalStore(st);
  }

  S.auth.account = await fetchAccount(acc.email || acc.id);
  S.auth.learner = null;
  setSavedSession(S.auth.account.email, null);
  notifyState();
  await syncPushImmediate(`auth: register ${S.auth.account.email}`).catch(() => {});
  return S.auth.account;
}

export async function signInWithEmail({ email = '', password = '' }) {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Vui lòng nhập địa chỉ email hợp lệ.');
  if (!password) throw new Error('Vui lòng nhập mật khẩu.');

  if (isGithubDbReady()) {
    await syncWithGithubNow('pull').catch(() => {});
  }

  let acc;
  if (useServerApi()) {
    const res = await apiReq('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: cleanEmail, password }),
    });
    acc = res.account;
  } else {
    const st = getLocalStore();
    const found = findAccountByEmail(st.accounts, cleanEmail);
    if (!found) throw new Error('Không tìm thấy tài khoản với email này. Hãy đăng ký tài khoản mới hoặc đăng nhập bằng Google.');
    if (!found.passwordHash) {
      throw new Error('Email này đang liên kết Google (chưa đặt mật khẩu). Hãy bấm "Đăng nhập bằng tài khoản Google" hoặc đặt mật khẩu ở tab Đăng ký.');
    }
    const candidate = await hashPassword(password, found.passwordSalt || '');
    if (candidate !== found.passwordHash) {
      throw new Error('Mật khẩu không chính xác. Vui lòng kiểm tra lại.');
    }
    found.lastLoginAt = Date.now();
    setLocalStore(st);
    acc = found;
  }

  S.auth.account = await fetchAccount(acc.email || acc.id);
  S.auth.learner = null;
  setSavedSession(S.auth.account.email, null);
  notifyState();
  return S.auth.account;
}

export async function signInWithGoogle({ credential = '', email = '', picture = '' }) {
  if (isGithubDbReady()) {
    await syncWithGithubNow('pull').catch(() => {});
  }

  let acc;
  if (useServerApi()) {
    const res = await apiReq('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential, email, picture }),
    });
    acc = res.account;
  } else {
    let cleanEmail = normalizeEmail(email);
    let cleanPic = picture;
    let authMode = 'google_local';

    if (credential) {
      try {
        const parts = credential.split('.');
        const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const payload = JSON.parse(decodeURIComponent(escape(atob(b64))));
        cleanEmail = normalizeEmail(payload.email || '');
        cleanPic = String(payload.picture || '');
        authMode = 'google_oauth';
      } catch {
        throw new Error('Không đọc được mã xác thực từ Google.');
      }
    }

    if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Email Google không hợp lệ.');
    const st = getLocalStore();
    const existing = findAccountByEmail(st.accounts, cleanEmail);
    if (existing) {
      if (cleanPic) existing.picture = cleanPic;
      existing.googleLinked = true;
      existing.googleEmail = cleanEmail;
      if (authMode === 'google_oauth' || !existing.passwordHash) existing.authMode = authMode;
      existing.lastLoginAt = Date.now();
      acc = existing;
    } else {
      acc = {
        id: cleanEmail,
        email: cleanEmail,
        picture: cleanPic,
        authMode,
        googleLinked: true,
        googleEmail: cleanEmail,
        createdAt: Date.now(),
        lastLoginAt: Date.now(),
        learners: [],
      };
      st.accounts[cleanEmail] = acc;
    }
    setLocalStore(st);
  }

  S.auth.account = await fetchAccount(acc.email || acc.id);
  S.auth.learner = null;
  setSavedSession(S.auth.account.email, null);
  notifyState();
  await syncPushImmediate(`auth: google ${S.auth.account.email}`).catch(() => {});
  return S.auth.account;
}

export async function linkGoogleToActiveAccount({ credential = '', googleEmail = '', picture = '' }) {
  const acc = S.auth.account;
  if (!acc) throw new Error('Vui lòng đăng nhập trước.');

  let gEmail = normalizeEmail(googleEmail);
  let gPic = picture;
  if (credential) {
    try {
      const parts = credential.split('.');
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(decodeURIComponent(escape(atob(b64))));
      gEmail = normalizeEmail(payload.email || '');
      gPic = String(payload.picture || gPic);
    } catch {
      throw new Error('Không đọc được mã xác thực từ Google.');
    }
  }
  if (!gEmail || !gEmail.includes('@')) throw new Error('Email Google không hợp lệ.');

  const key = normalizeEmail(acc.email || acc.id);
  if (useServerApi()) {
    await apiReq(`/api/account/${encodeURIComponent(key)}/link-google`, {
      method: 'POST',
      body: JSON.stringify({ credential, googleEmail: gEmail, picture: gPic }),
    });
  } else {
    const st = getLocalStore();
    const target = st.accounts[key];
    if (!target) throw new Error('Không tìm thấy tài khoản.');
    target.googleLinked = true;
    target.googleEmail = gEmail;
    if (gPic) target.picture = gPic;
    setLocalStore(st);
  }
  S.auth.account = await fetchAccount(key);
  notifyState();
  await syncPushImmediate(`auth: link-google ${key}`).catch(() => {});
  return S.auth.account;
}

export function clearActiveLearner() {
  if (!S.auth.account) return;
  S.auth.learner = null;
  setSavedSession(normalizeEmail(S.auth.account.email || S.auth.account.id), null);
  notifyState();
}

export async function fetchAccount(accountIdOrEmail) {
  const cleanKey = normalizeEmail(accountIdOrEmail);
  if (useServerApi()) {
    return await apiReq(`/api/account/${encodeURIComponent(cleanKey)}`);
  }
  const st = getLocalStore();
  const acc = st.accounts[cleanKey] || findAccountByEmail(st.accounts, cleanKey);
  if (!acc) throw new Error('Không tìm thấy tài khoản');
  const email = acc.email;
  return {
    ...acc,
    id: email,
    email,
    learners: (acc.learners || []).map((lr) => {
      const lst = st.states[`${email}:${lr.id}`] || {};
      return {
        ...lr,
        ownerEmail: email,
        stats: {
          doneLessons: Object.keys((lst.prog || {}).done || {}).length,
          srsCount: Object.keys(lst.srs || {}).length,
          phrasesDone: Object.keys((lst.daily || {}).phrasesDone || {}).length,
          daysCount: Object.keys((lst.prog || {}).days || {}).length,
        },
      };
    }),
  };
}

export async function createLearner(payload, inheritCurrentGuest = false, autoSelect = true) {
  const acc = S.auth.account;
  if (!acc) throw new Error('Vui lòng đăng nhập tài khoản trước');
  const email = normalizeEmail(acc.email || acc.id);

  const initialState = inheritCurrentGuest ? exportCurrentState() : getDefaultLearnerState(payload.dailyGoal || 100);
  initialState.settings = {
    ...(initialState.settings || {}),
    dailyGoal: Number(payload.dailyGoal || 100),
  };

  let created;
  if (useServerApi()) {
    const res = await apiReq(`/api/account/${encodeURIComponent(email)}/learners`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, ownerEmail: email, initialState }),
    });
    created = res.learner;
  } else {
    const st = getLocalStore();
    const lrId = 'lr_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    created = {
      id: lrId,
      ownerEmail: email,
      name: payload.name.trim(),
      avatar: payload.avatar || '🐼',
      color: payload.color || '#c83c3c',
      roadmapId: payload.roadmapId || 'fast-hsk12',
      targetHsk: Number(payload.targetHsk || 2),
      startLesson: Number(payload.startLesson ?? 0),
      dailyGoal: Number(payload.dailyGoal || 100),
      dailyPhrases: Number(payload.dailyPhrases || 10),
      note: (payload.note || '').trim(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    st.accounts[email].learners.push(created);
    st.states[`${email}:${lrId}`] = initialState;
    setLocalStore(st);
  }

  S.auth.account = await fetchAccount(email);
  if (autoSelect) {
    await selectLearner(created.id);
  } else {
    notifyState();
  }
  const syncRes = await syncPushImmediate(`learner: add ${created.name} (${email})`).catch(() => ({ pushed: false }));
  return { learner: created, synced: Boolean(syncRes && syncRes.pushed) };
}

export async function updateLearner(learnerId, patch) {
  const acc = S.auth.account;
  if (!acc) return;
  const email = normalizeEmail(acc.email || acc.id);
  const fullPatch = { ...patch, updatedAt: Date.now() };
  if (useServerApi()) {
    await apiReq(`/api/account/${encodeURIComponent(email)}/learners/${encodeURIComponent(learnerId)}`, {
      method: 'PUT',
      body: JSON.stringify(fullPatch),
    });
  } else {
    const st = getLocalStore();
    const target = (st.accounts[email]?.learners || []).find((x) => x.id === learnerId);
    if (target) Object.assign(target, fullPatch);
    setLocalStore(st);
  }
  S.auth.account = await fetchAccount(email);
  if (S.auth.learner && S.auth.learner.id === learnerId) {
    S.auth.learner = S.auth.account.learners.find((x) => x.id === learnerId) || S.auth.learner;
    if (patch.dailyGoal) {
      S.settings.dailyGoal = Number(patch.dailyGoal);
      await pushActiveLearnerState();
    }
  }
  await syncPushImmediate(`learner: update ${patch.name || learnerId} (${email})`).catch(() => {});
  notifyState();
}

export async function deleteLearner(learnerId) {
  const acc = S.auth.account;
  if (!acc) return;
  const email = normalizeEmail(acc.email || acc.id);
  if (useServerApi()) {
    await apiReq(`/api/account/${encodeURIComponent(email)}/learners/${encodeURIComponent(learnerId)}`, { method: 'DELETE' });
  } else {
    const st = getLocalStore();
    const targetAcc = st.accounts[email];
    if (targetAcc) {
      targetAcc.learners = (targetAcc.learners || []).filter((x) => x.id !== learnerId);
      targetAcc.deletedLearners = { ...(targetAcc.deletedLearners || {}), [learnerId]: Date.now() };
    }
    delete st.states[`${email}:${learnerId}`];
    setLocalStore(st);
  }
  S.auth.account = await fetchAccount(email);
  if (S.auth.learner?.id === learnerId) {
    S.auth.learner = null;
    applyLearnerState(getDefaultLearnerState());
    setSavedSession(email, null);
  }
  await syncPushImmediate(`learner: delete ${learnerId} (${email})`).catch(() => {});
  notifyState();
}

export async function selectLearner(learnerId) {
  const acc = S.auth.account;
  if (!acc) return;
  const email = normalizeEmail(acc.email || acc.id);
  const lr = (acc.learners || []).find((x) => x.id === learnerId);
  if (!lr) return;

  let loadedState = null;
  if (useServerApi()) {
    const res = await apiReq(`/api/learner/${encodeURIComponent(email)}/${encodeURIComponent(lr.id)}/state`);
    loadedState = res.state || {};
  } else {
    const st = getLocalStore();
    loadedState = st.states[`${email}:${lr.id}`] || {};
  }

  S.auth.learner = lr;
  applyLearnerState(loadedState, lr);
  setSavedSession(email, lr.id);
  notifyState();
}

export async function pushActiveLearnerState() {
  const acc = S.auth.account;
  const lr = S.auth.learner;
  if (!acc || !lr) return;
  const email = normalizeEmail(acc.email || acc.id);
  const stateObj = exportCurrentState();
  if (useServerApi()) {
    await apiReq(`/api/learner/${encodeURIComponent(email)}/${encodeURIComponent(lr.id)}/state`, {
      method: 'PUT',
      body: JSON.stringify({ state: stateObj }),
    }).catch((e) => console.warn('pushActiveLearnerState', e));
  } else {
    const st = getLocalStore();
    st.states[`${email}:${lr.id}`] = stateObj;
    setLocalStore(st);
  }
  scheduleGithubPush(`progress: ${lr.name} (${email})`);
}

export async function signOutGoogle() {
  S.auth.account = null;
  S.auth.learner = null;
  setSavedSession(null, null);
  const guest = {
    prog: LS.get('prog', {}),
    srs: LS.get('srs', {}),
    custom: LS.get('custom', []),
    daily: LS.get('daily', {}),
    settings: LS.get('settings', {}),
  };
  applyLearnerState(guest);
  notifyState();
}

export async function restoreSessionOnBoot() {
  if (!S.caps.googleClientId) {
    const savedCid = LS.get('googleClientId', '');
    if (savedCid) S.caps.googleClientId = savedCid;
  }

  // Migrate local store to email-keyed format immediately
  const rawBefore = LS.get('accountsStore', null);
  let legacyEmailMap = {};
  if (rawBefore && rawBefore.accounts) {
    for (const [k, a] of Object.entries(rawBefore.accounts)) {
      if (a && a.email) legacyEmailMap[k] = normalizeEmail(a.email);
    }
    setLocalStore(rawBefore);
  }

  // Pull & merge latest cloud state from GitHub DB first!
  if (isGithubDbReady()) {
    try {
      await syncWithGithubNow('pull');
    } catch (e) {
      console.warn('GitHub DB initial pull skipped:', e);
    }
  }
  const sess = getSavedSession();
  if (!sess.accountId) return false;
  const canonicalAccId = legacyEmailMap[sess.accountId] || normalizeEmail(sess.accountId);
  try {
    S.auth.account = await fetchAccount(canonicalAccId);
    if (sess.learnerId) {
      const targetLr = (S.auth.account.learners || []).find((x) => x.id === sess.learnerId) || null;
      if (targetLr) {
        await selectLearner(targetLr.id);
      } else {
        S.auth.learner = null;
        setSavedSession(S.auth.account.email, null);
      }
    } else {
      S.auth.learner = null;
      setSavedSession(S.auth.account.email, null);
    }
    return true;
  } catch {
    setSavedSession(null, null);
    return false;
  }
}

export async function saveGoogleClientId(clientId) {
  if (useServerApi()) {
    const res = await apiReq('/api/config', {
      method: 'POST',
      body: JSON.stringify({ googleClientId: clientId }),
    });
    S.caps.googleClientId = res.googleClientId || '';
  } else {
    S.caps.googleClientId = clientId.trim();
    LS.set('googleClientId', S.caps.googleClientId);
  }
  notifyState();
}
