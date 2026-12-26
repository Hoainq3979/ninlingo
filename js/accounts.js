/* ==========================================================================
   Google Account & Multi-Learner Profile Manager
   - 1 Google account -> N Learner profiles
   - Each learner has an independent Roadmap template + isolated progress state
   - Uses run_app.py REST API when available, with full localStorage fallback!
   ========================================================================== */
import { LS, S, applyLearnerState, exportCurrentState, getDefaultLearnerState, notifyState } from './state.js';
import { isGithubDbReady, mergeStores, pullGithubStore, pushGithubStore } from './github_db.js';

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

/* ---------- Local Fallback Store (when run_app.py API isn't available) ---------- */
function getLocalStore() {
  return LS.get('accountsStore', { accounts: {}, states: {} });
}
function setLocalStore(st) {
  LS.set('accountsStore', st);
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
    const store = await readFullStore();
    await pushGithubStore(store, commitMsg);
  }, 900);
}

async function readFullStore() {
  if (useServerApi()) {
    const accs = (await apiReq('/api/accounts')).accounts || [];
    const accounts = {};
    const states = {};
    for (const a of accs) {
      const full = await apiReq(`/api/account/${a.id}`);
      accounts[a.id] = {
        ...full,
        learners: (full.learners || []).map(({ stats, ...rest }) => rest),
      };
      for (const lr of full.learners || []) {
        const st = await apiReq(`/api/learner/${a.id}/${lr.id}/state`);
        states[`${a.id}:${lr.id}`] = st.state || {};
      }
    }
    return { accounts, states };
  }
  return getLocalStore();
}

async function writeFullStoreLocally(store) {
  setLocalStore(store);
  if (useServerApi()) {
    // Also mirror merged accounts/states into local run_app.py when running on PC
    for (const acc of Object.values(store.accounts || {})) {
      await apiReq('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({ email: acc.email, name: acc.name, picture: acc.picture || '' }),
      }).catch(() => {});
      const cur = await apiReq(`/api/account/${acc.id}`).catch(() => ({ learners: [] }));
      const curIds = new Set((cur.learners || []).map((x) => x.id));
      for (const lr of acc.learners || []) {
        const st = (store.states || {})[`${acc.id}:${lr.id}`];
        if (!curIds.has(lr.id)) {
          await apiReq(`/api/account/${acc.id}/learners`, {
            method: 'POST',
            body: JSON.stringify({ ...lr, initialState: st || {} }),
          }).catch(() => {});
        } else if (st) {
          await apiReq(`/api/learner/${acc.id}/${lr.id}/state`, {
            method: 'PUT',
            body: JSON.stringify({ state: st }),
          }).catch(() => {});
        }
      }
    }
  }
}

export async function syncWithGithubNow(direction = 'both') {
  if (!isGithubDbReady()) throw new Error('Chưa kết nối GitHub Database.');
  const localStore = await readFullStore();
  const remoteStore = (await pullGithubStore()) || { accounts: {}, states: {} };
  const merged = direction === 'pull' ? mergeStores(localStore, remoteStore) : mergeStores(remoteStore, localStore);
  await writeFullStoreLocally(merged);

  // Refresh active account & learner state in memory
  if (S.auth.account && merged.accounts[S.auth.account.id]) {
    S.auth.account = await fetchAccount(S.auth.account.id);
    if (S.auth.learner) {
      const updatedLr = (S.auth.account.learners || []).find((x) => x.id === S.auth.learner.id);
      if (updatedLr) {
        S.auth.learner = updatedLr;
        const st = merged.states[`${S.auth.account.id}:${updatedLr.id}`];
        if (st) applyLearnerState(st, updatedLr);
      }
    }
  }

  if (direction !== 'pull') {
    const who = S.auth.learner?.name || S.auth.account?.name || 'user';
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

/* ---------- Auth & Account Operations ---------- */
export async function listAccounts() {
  if (useServerApi()) {
    const res = await apiReq('/api/accounts');
    return res.accounts || [];
  }
  const st = getLocalStore();
  return Object.values(st.accounts).map((a) => ({
    id: a.id,
    email: a.email,
    name: a.name,
    picture: a.picture || '',
    authMode: a.authMode || 'google_local',
    learnerCount: (a.learners || []).length,
  }));
}

export async function signInWithGoogle({ credential = '', email = '', name = '', picture = '' }) {
  let acc;
  if (useServerApi()) {
    const res = await apiReq('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential, email, name, picture }),
    });
    acc = res.account;
  } else {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Email Google không hợp lệ');
    const st = getLocalStore();
    const id = 'g_' + btoa(unescape(encodeURIComponent(cleanEmail))).replace(/[^a-zA-Z0-9]/g, '').slice(0, 14);
    acc = st.accounts[id] || {
      id,
      email: cleanEmail,
      name: name.trim() || cleanEmail.split('@')[0],
      picture,
      authMode: 'google_local',
      createdAt: Date.now(),
      learners: [],
    };
    acc.name = name.trim() || acc.name;
    st.accounts[id] = acc;
    setLocalStore(st);
  }

  S.auth.account = await fetchAccount(acc.id);
  S.auth.learner = null;

  // Auto-select first learner if exists
  if (S.auth.account.learners.length > 0) {
    await selectLearner(S.auth.account.learners[0].id);
  } else {
    setSavedSession(S.auth.account.id, null);
    notifyState();
  }
  scheduleGithubPush(`auth: ${S.auth.account.email}`);
  return S.auth.account;
}

export async function fetchAccount(accountId) {
  if (useServerApi()) {
    return await apiReq(`/api/account/${accountId}`);
  }
  const st = getLocalStore();
  const acc = st.accounts[accountId];
  if (!acc) throw new Error('Không tìm thấy tài khoản');
  return {
    ...acc,
    learners: (acc.learners || []).map((lr) => {
      const lst = st.states[`${accountId}:${lr.id}`] || {};
      return {
        ...lr,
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

export async function createLearner(payload, inheritCurrentGuest = false) {
  const acc = S.auth.account;
  if (!acc) throw new Error('Vui lòng đăng nhập tài khoản Google trước');

  const initialState = inheritCurrentGuest ? exportCurrentState() : getDefaultLearnerState(payload.dailyGoal || 100);
  initialState.settings = {
    ...(initialState.settings || {}),
    dailyGoal: Number(payload.dailyGoal || 100),
  };

  let created;
  if (useServerApi()) {
    const res = await apiReq(`/api/account/${acc.id}/learners`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, initialState }),
    });
    created = res.learner;
  } else {
    const st = getLocalStore();
    const lrId = 'lr_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    created = {
      id: lrId,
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
    };
    st.accounts[acc.id].learners.push(created);
    st.states[`${acc.id}:${lrId}`] = initialState;
    setLocalStore(st);
  }

  S.auth.account = await fetchAccount(acc.id);
  await selectLearner(created.id);
  scheduleGithubPush(`learner: add ${created.name}`);
  return created;
}

export async function updateLearner(learnerId, patch) {
  const acc = S.auth.account;
  if (!acc) return;
  if (useServerApi()) {
    await apiReq(`/api/account/${acc.id}/learners/${learnerId}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  } else {
    const st = getLocalStore();
    const target = (st.accounts[acc.id]?.learners || []).find((x) => x.id === learnerId);
    if (target) Object.assign(target, patch);
    setLocalStore(st);
  }
  S.auth.account = await fetchAccount(acc.id);
  if (S.auth.learner && S.auth.learner.id === learnerId) {
    S.auth.learner = S.auth.account.learners.find((x) => x.id === learnerId) || S.auth.learner;
    if (patch.dailyGoal) {
      S.settings.dailyGoal = Number(patch.dailyGoal);
      await pushActiveLearnerState();
    }
  }
  scheduleGithubPush(`learner: update ${patch.name || learnerId}`);
  notifyState();
}

export async function deleteLearner(learnerId) {
  const acc = S.auth.account;
  if (!acc) return;
  if (useServerApi()) {
    await apiReq(`/api/account/${acc.id}/learners/${learnerId}`, { method: 'DELETE' });
  } else {
    const st = getLocalStore();
    st.accounts[acc.id].learners = (st.accounts[acc.id].learners || []).filter((x) => x.id !== learnerId);
    delete st.states[`${acc.id}:${learnerId}`];
    setLocalStore(st);
  }
  S.auth.account = await fetchAccount(acc.id);
  if (S.auth.learner?.id === learnerId) {
    if (S.auth.account.learners.length > 0) {
      await selectLearner(S.auth.account.learners[0].id);
    } else {
      S.auth.learner = null;
      applyLearnerState(getDefaultLearnerState());
      setSavedSession(acc.id, null);
    }
  }
  scheduleGithubPush(`learner: delete ${learnerId}`);
  notifyState();
}

export async function selectLearner(learnerId) {
  const acc = S.auth.account;
  if (!acc) return;
  const lr = (acc.learners || []).find((x) => x.id === learnerId);
  if (!lr) return;

  let loadedState = null;
  if (useServerApi()) {
    const res = await apiReq(`/api/learner/${acc.id}/${lr.id}/state`);
    loadedState = res.state || {};
  } else {
    const st = getLocalStore();
    loadedState = st.states[`${acc.id}:${lr.id}`] || {};
  }

  S.auth.learner = lr;
  applyLearnerState(loadedState, lr);
  setSavedSession(acc.id, lr.id);
  notifyState();
}

export async function pushActiveLearnerState() {
  const acc = S.auth.account;
  const lr = S.auth.learner;
  if (!acc || !lr) return;
  const stateObj = exportCurrentState();
  if (useServerApi()) {
    await apiReq(`/api/learner/${acc.id}/${lr.id}/state`, {
      method: 'PUT',
      body: JSON.stringify({ state: stateObj }),
    }).catch((e) => console.warn('pushActiveLearnerState', e));
  } else {
    const st = getLocalStore();
    st.states[`${acc.id}:${lr.id}`] = stateObj;
    setLocalStore(st);
  }
  scheduleGithubPush(`progress: ${lr.name}`);
}

export async function signOutGoogle() {
  S.auth.account = null;
  S.auth.learner = null;
  setSavedSession(null, null);
  // Restore guest local state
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
  // If GitHub DB is configured, pull & merge latest cloud state first!
  if (isGithubDbReady()) {
    try {
      await syncWithGithubNow('pull');
    } catch (e) {
      console.warn('GitHub DB initial pull skipped:', e);
    }
  }
  const sess = getSavedSession();
  if (!sess.accountId) return false;
  try {
    S.auth.account = await fetchAccount(sess.accountId);
    const targetLr =
      (S.auth.account.learners || []).find((x) => x.id === sess.learnerId) ||
      (S.auth.account.learners || [])[0] ||
      null;
    if (targetLr) {
      await selectLearner(targetLr.id);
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
