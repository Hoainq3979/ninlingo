/* ==========================================================================
   Email-Keyed Account & Multi-Learner Profile Manager (Automatic Cloud Sync)
   - Account identity = lowercase email (no display name required)
   - 1 email -> N learner profiles, each with its own roadmap & isolated progress
   - Syncs AUTOMATICALLY via Cloudflare Worker -> private GitHub DB (ninlingo-db)
     across all devices (PC, iPhone, Android, iPad) with zero manual DB setup!
   ========================================================================== */
import { LS, S, applyLearnerState, exportCurrentState, getDefaultLearnerState, notifyState } from './state.js';
import {
  clearCloudSession,
  cloudReq,
  getCloudSession,
  normalizeEmail,
  setCloudSession,
} from './cloud_api.js';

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
    phases: null,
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
  const phases = basePhases
    .map((ph) => {
      if (!ph.lessons || !ph.lessons.length) return ph;
      const filtered = ph.lessons.filter((n) => n >= startL);
      return { ...ph, lessons: filtered };
    })
    .filter((ph) => !ph.lessons || ph.lessons.length > 0 || basePhases[basePhases.length - 1] === ph);

  return {
    ...tpl,
    title: tpl.name,
    phases: phases.length ? phases : basePhases,
  };
}

/* ---------- Lightweight Local Cache (recent emails + offline read cache) ---------- */
export function getSavedSession() {
  return LS.get('authSession', { accountId: null, learnerId: null });
}
export function setSavedSession(accountId, learnerId) {
  LS.set('authSession', { accountId: accountId ? normalizeEmail(accountId) : null, learnerId: learnerId || null });
}

function rememberRecentEmail(acc) {
  if (!acc || !acc.email) return;
  const email = normalizeEmail(acc.email);
  const list = LS.get('recentEmails', []).filter((x) => normalizeEmail(x.email) !== email);
  list.unshift({
    email,
    googleLinked: Boolean(acc.googleLinked),
    hasPassword: Boolean(acc.hasPassword),
    learnerCount: (acc.learners || []).length,
  });
  LS.set('recentEmails', list.slice(0, 5));
}

function cacheAccountSnapshot(acc) {
  if (!acc || !acc.email) return;
  LS.set('cachedAccount', acc);
  rememberRecentEmail(acc);
}

function cacheLearnerState(email, lrId, stateObj) {
  const map = LS.get('cachedStates', {});
  map[`${normalizeEmail(email)}:${lrId}`] = stateObj;
  LS.set('cachedStates', map);
}

function getCachedLearnerState(email, lrId) {
  const map = LS.get('cachedStates', {});
  return map[`${normalizeEmail(email)}:${lrId}`] || null;
}

export async function listAccounts() {
  return LS.get('recentEmails', []);
}

/* ---------- Auth Operations (Automatic Cloud DB via Cloudflare Worker) ---------- */
export async function registerWithEmail({ email = '', password = '' }) {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Vui lòng nhập địa chỉ email hợp lệ.');
  if (!password || password.length < 6) throw new Error('Mật khẩu cần tối thiểu 6 ký tự.');

  const res = await cloudReq('/api/auth/register', {
    method: 'POST',
    auth: false,
    body: { email: cleanEmail, password },
  });

  setCloudSession(res.token, res.account.email);
  S.auth.account = res.account;
  S.auth.learner = null;
  setSavedSession(res.account.email, null);
  cacheAccountSnapshot(res.account);
  notifyState();
  return S.auth.account;
}

export async function signInWithEmail({ email = '', password = '' }) {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Vui lòng nhập địa chỉ email hợp lệ.');
  if (!password) throw new Error('Vui lòng nhập mật khẩu.');

  const res = await cloudReq('/api/auth/login', {
    method: 'POST',
    auth: false,
    body: { email: cleanEmail, password },
  });

  setCloudSession(res.token, res.account.email);
  S.auth.account = res.account;
  S.auth.learner = null;
  setSavedSession(res.account.email, null);
  cacheAccountSnapshot(res.account);
  notifyState();
  return S.auth.account;
}

export async function signInWithGoogle({ credential = '', email = '', picture = '' }) {
  const cleanEmail = normalizeEmail(email);
  if (!credential && (!cleanEmail || !cleanEmail.includes('@'))) {
    throw new Error('Vui lòng nhập địa chỉ Gmail hợp lệ.');
  }

  const res = await cloudReq('/api/auth/google', {
    method: 'POST',
    auth: false,
    body: { credential, email: cleanEmail, picture },
  });

  setCloudSession(res.token, res.account.email);
  S.auth.account = res.account;
  S.auth.learner = null;
  setSavedSession(res.account.email, null);
  cacheAccountSnapshot(res.account);
  notifyState();
  return S.auth.account;
}

export async function linkGoogleToActiveAccount({ credential = '', googleEmail = '', picture = '' }) {
  const acc = S.auth.account;
  if (!acc) throw new Error('Vui lòng đăng nhập trước.');

  const res = await cloudReq('/api/me/link-google', {
    method: 'POST',
    body: { credential, googleEmail: normalizeEmail(googleEmail), picture },
  });
  S.auth.account = res.account;
  cacheAccountSnapshot(res.account);
  notifyState();
  return S.auth.account;
}

export function clearActiveLearner() {
  if (!S.auth.account) return;
  S.auth.learner = null;
  setSavedSession(S.auth.account.email, null);
  notifyState();
}

export async function refreshActiveAccount() {
  const sess = getCloudSession();
  if (!sess.token) return null;
  const res = await cloudReq('/api/me');
  S.auth.account = res.account;
  cacheAccountSnapshot(res.account);
  if (S.auth.learner) {
    const found = (res.account.learners || []).find((x) => x.id === S.auth.learner.id);
    if (found) {
      S.auth.learner = found;
    } else {
      S.auth.learner = null;
      setSavedSession(res.account.email, null);
    }
  }
  notifyState();
  return res.account;
}

/* ---------- Learner CRUD & Progress Sync ---------- */
export async function createLearner(payload, inheritCurrentGuest = false, autoSelect = true) {
  const acc = S.auth.account;
  if (!acc) throw new Error('Vui lòng đăng nhập tài khoản trước.');

  const initialState = inheritCurrentGuest ? exportCurrentState() : getDefaultLearnerState(payload.dailyGoal || 100);
  initialState.settings = {
    ...(initialState.settings || {}),
    dailyGoal: Number(payload.dailyGoal || 100),
  };

  const res = await cloudReq('/api/me/learners', {
    method: 'POST',
    body: { ...payload, initialState },
  });

  S.auth.account = res.account;
  cacheAccountSnapshot(res.account);
  cacheLearnerState(res.account.email, res.learner.id, initialState);

  if (autoSelect) {
    S.auth.learner = (res.account.learners || []).find((x) => x.id === res.learner.id) || res.learner;
    applyLearnerState(initialState, S.auth.learner);
    setSavedSession(res.account.email, S.auth.learner.id);
  }
  notifyState();
  return { learner: res.learner, synced: true };
}

export async function updateLearner(learnerId, patch) {
  const acc = S.auth.account;
  if (!acc) return;

  const res = await cloudReq(`/api/me/learners/${encodeURIComponent(learnerId)}`, {
    method: 'PUT',
    body: patch,
  });
  S.auth.account = res.account;
  cacheAccountSnapshot(res.account);
  if (S.auth.learner && S.auth.learner.id === learnerId) {
    S.auth.learner = (res.account.learners || []).find((x) => x.id === learnerId) || S.auth.learner;
    if (patch.dailyGoal) {
      S.settings.dailyGoal = Number(patch.dailyGoal);
      await pushActiveLearnerStateNow();
    }
  }
  notifyState();
}

export async function deleteLearner(learnerId) {
  const acc = S.auth.account;
  if (!acc) return;

  const res = await cloudReq(`/api/me/learners/${encodeURIComponent(learnerId)}`, {
    method: 'DELETE',
  });
  S.auth.account = res.account;
  cacheAccountSnapshot(res.account);
  if (S.auth.learner?.id === learnerId) {
    S.auth.learner = null;
    applyLearnerState(getDefaultLearnerState());
    setSavedSession(res.account.email, null);
  }
  notifyState();
}

export async function selectLearner(learnerId) {
  const acc = S.auth.account;
  if (!acc) return;
  const lr = (acc.learners || []).find((x) => x.id === learnerId);
  if (!lr) return;

  let loadedState = getCachedLearnerState(acc.email, lr.id) || {};
  try {
    const res = await cloudReq(`/api/me/learners/${encodeURIComponent(lr.id)}/state`);
    if (res && res.state) {
      loadedState = res.state;
      cacheLearnerState(acc.email, lr.id, loadedState);
    }
  } catch (e) {
    console.warn('Cloud state fetch fallback to cache:', e);
  }

  S.auth.learner = lr;
  applyLearnerState(loadedState, lr);
  setSavedSession(acc.email, lr.id);
  notifyState();
}

let pushTimer = null;
export async function pushActiveLearnerStateNow() {
  const acc = S.auth.account;
  const lr = S.auth.learner;
  if (!acc || !lr) return false;
  clearTimeout(pushTimer);
  const stateObj = exportCurrentState();
  cacheLearnerState(acc.email, lr.id, stateObj);
  try {
    await cloudReq(`/api/me/learners/${encodeURIComponent(lr.id)}/state`, {
      method: 'PUT',
      body: { state: stateObj },
    });
    return true;
  } catch (e) {
    console.warn('Cloud progress push failed:', e);
    return false;
  }
}

export function pushActiveLearnerState() {
  const acc = S.auth.account;
  const lr = S.auth.learner;
  if (!acc || !lr) return;
  const stateObj = exportCurrentState();
  cacheLearnerState(acc.email, lr.id, stateObj);
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushActiveLearnerStateNow();
  }, 1100);
}

export async function syncNow() {
  if (S.auth.learner) {
    await pushActiveLearnerStateNow();
  }
  const acc = await refreshActiveAccount();
  if (S.auth.learner && acc) {
    const res = await cloudReq(`/api/me/learners/${encodeURIComponent(S.auth.learner.id)}/state`);
    if (res && res.state) {
      cacheLearnerState(acc.email, S.auth.learner.id, res.state);
      applyLearnerState(res.state, S.auth.learner);
    }
  }
  notifyState();
  return acc;
}

export async function signOutGoogle() {
  clearTimeout(pushTimer);
  clearCloudSession();
  S.auth.account = null;
  S.auth.learner = null;
  setSavedSession(null, null);
  applyLearnerState(getDefaultLearnerState());
  notifyState();
}

export async function restoreSessionOnBoot() {
  // Security hygiene: remove any legacy browser-stored GitHub PAT now that backend handles DB automatically
  try { localStorage.removeItem('zh.ghDb'); } catch { /* ignore */ }

  if (!S.caps.googleClientId) {
    const savedCid = LS.get('googleClientId', '');
    if (savedCid) S.caps.googleClientId = savedCid;
  }

  const cloudSess = getCloudSession();
  if (!cloudSess.token) {
    setSavedSession(null, null);
    return false;
  }

  try {
    const res = await cloudReq('/api/me');
    S.auth.account = res.account;
    cacheAccountSnapshot(res.account);
  } catch (e) {
    // Offline fallback if token exists and we have a cached account
    const cached = LS.get('cachedAccount', null);
    if (cached && normalizeEmail(cached.email) === normalizeEmail(cloudSess.email)) {
      S.auth.account = cached;
    } else {
      clearCloudSession();
      setSavedSession(null, null);
      return false;
    }
  }

  const sess = getSavedSession();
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
}

export async function saveGoogleClientId(clientId) {
  S.caps.googleClientId = String(clientId || '').trim();
  LS.set('googleClientId', S.caps.googleClientId);
  notifyState();
}
