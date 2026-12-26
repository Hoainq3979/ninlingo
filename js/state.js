/* ==========================================================================
   Central State, LocalStorage Persistence (v1-compatible), SRS, Daily XP
   ========================================================================== */

export const DAY = 864e5;
export const BOX = [0, 1, 2, 4, 7, 15, 30, 60];

export const now = () => Date.now();

export function dateKey(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * DAY);
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
}

export const todayKey = () => dateKey(0);

export const LS = {
  get(k, d) {
    try {
      const v = localStorage.getItem('zh.' + k);
      return v ? JSON.parse(v) : d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('zh.' + k, JSON.stringify(v));
    } catch {
      /* ignore quota errors */
    }
  },
};

export const S = {
  lessons: [],
  vocab: [],
  audio: { folder: '', tracks: [] },
  roadmap: { title: '', daily: [], phases: [] },
  radicals: { groups: [] },
  stories: [],
  phrases: { days: [], total: 0 },
  hsk30: { counts: {}, total: 0, words: [] },
  grammarHsk3: [],
  caps: { localMp3: false, accountsApi: false, googleClientId: '' },
  auth: { account: null, learner: null },

  // Indexes
  byL: {},
  byId: {},
  byHz: {},
  allDict: [],

  // Persisted progress (v1 keys preserved)
  prog: { done: {}, quiz: {}, started: {}, days: {}, heard: {} },
  srs: {},
  custom: [],
  settings: {
    rate: 0.85,
    dir: 'hz',
    theme: 'light',
    sfx: true,
    dailyGoal: 100,
    collapsed: false,
  },
  daily: {
    xpByDay: {},       // { '2026-12-25': 85 }
    tasksByDay: {},    // { '2026-12-25': { srs: 1, lesson: 1, listen: 1, speak: 1, write: 1, game: 1 } }
    mistakes: [],      // [{ id, zh, py, vi, src, at }]
    grammarDone: {},   // { '1-0': 1 }
    radicalsDone: {},  // { 'r1': 1 }
    storiesSaved: {},  // { 's1': 1 }
    storiesRead: {},   // { 's1': 1 }
    writtenChars: {},  // { '你': 1 }
    phrasesDone: {},   // { 'P1-1': timestamp }
    gameBest: { shooter: 0, rain: 0, bee: 0, wordle: 0, battle: 0, match: 0 },
    examHistory: [],   // [{ lv, score, total, pct, at }]
  },
};

const listeners = new Set();
export function onStateChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function notifyState() {
  for (const fn of listeners) {
    try { fn(); } catch (e) { console.error(e); }
  }
}

export function getDefaultLearnerState(dailyGoal = 100) {
  return {
    prog: { done: {}, quiz: {}, started: {}, days: {}, heard: {} },
    srs: {},
    custom: [],
    daily: {
      xpByDay: {},
      tasksByDay: {},
      mistakes: [],
      grammarDone: {},
      radicalsDone: {},
      storiesSaved: {},
      storiesRead: {},
      writtenChars: {},
      phrasesDone: {},
      gameBest: { shooter: 0, rain: 0, bee: 0, wordle: 0, battle: 0, match: 0 },
      examHistory: [],
    },
    settings: {
      rate: S.settings.rate || 0.85,
      dir: S.settings.dir || 'hz',
      theme: S.settings.theme || 'light',
      sfx: S.settings.sfx !== false,
      dailyGoal,
      collapsed: Boolean(S.settings.collapsed),
    },
  };
}

export function exportCurrentState() {
  return {
    prog: S.prog,
    srs: S.srs,
    custom: S.custom,
    daily: S.daily,
    settings: S.settings,
  };
}

export function applyLearnerState(raw, learnerMeta = null) {
  const def = getDefaultLearnerState(learnerMeta?.dailyGoal || 100);
  const st = raw || {};
  S.prog = mergeProg(def.prog, st.prog || {});
  S.srs = { ...(st.srs || {}) };
  S.custom = Array.isArray(st.custom) ? [...st.custom] : [];
  S.daily = {
    ...def.daily,
    ...(st.daily || {}),
    gameBest: { ...def.daily.gameBest, ...((st.daily || {}).gameBest || {}) },
  };
  // Preserve current device UI prefs (theme, collapsed) while loading learner dailyGoal & rate
  const keepTheme = S.settings.theme;
  const keepCollapsed = S.settings.collapsed;
  S.settings = {
    ...def.settings,
    ...(st.settings || {}),
    theme: keepTheme || (st.settings || {}).theme || 'light',
    collapsed: keepCollapsed,
    dailyGoal: learnerMeta?.dailyGoal || (st.settings || {}).dailyGoal || 100,
  };
  applyCustom();
}

let learnerSaveHook = null;
export function registerLearnerSaveHook(fn) {
  learnerSaveHook = fn;
}

export function loadLocalState() {
  const savedSet = LS.get('settings', {});
  S.settings = {
    rate: 0.85,
    dir: 'hz',
    theme: window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    sfx: true,
    dailyGoal: 100,
    collapsed: false,
    ...savedSet,
  };
  S.prog = mergeProg({ done: {}, quiz: {}, started: {}, days: {}, heard: {} }, LS.get('prog', {}));
  S.srs = LS.get('srs', {});
  S.custom = LS.get('custom', []);
  const savedDaily = LS.get('daily', {});
  S.daily = {
    xpByDay: {},
    tasksByDay: {},
    mistakes: [],
    grammarDone: {},
    radicalsDone: {},
    storiesSaved: {},
    storiesRead: {},
    writtenChars: {},
    phrasesDone: {},
    gameBest: { shooter: 0, rain: 0, bee: 0, wordle: 0, battle: 0, match: 0 },
    examHistory: [],
    ...savedDaily,
    gameBest: { shooter: 0, rain: 0, bee: 0, wordle: 0, battle: 0, match: 0, ...(savedDaily.gameBest || {}) },
  };
}

export function indexData() {
  S.byL = {};
  S.byId = {};
  S.byHz = {};
  const dictMap = new Map();
  for (const v of S.vocab) {
    (S.byL[v.l] = S.byL[v.l] || []).push(v);
    S.byId[v.id] = v;
    if (v.hz) {
      const clean = v.hz.replace(/[（(].*?[)）]/g, '').trim();
      if (!S.byHz[v.hz]) S.byHz[v.hz] = v;
      if (clean && !S.byHz[clean]) S.byHz[clean] = v;
      if (!dictMap.has(clean || v.hz)) dictMap.set(clean || v.hz, v);
    }
  }
  for (const w of S.hsk30.words || []) {
    (S.byL[w.l] = S.byL[w.l] || []).push(w);
    S.byId[w.id] = w;
    if (w.hz) {
      if (!S.byHz[w.hz]) S.byHz[w.hz] = w;
      if (!dictMap.has(w.hz)) dictMap.set(w.hz, w);
    }
  }
  S.allDict = [...dictMap.values()];
}

export function applyCustom() {
  S.vocab = S.vocab.filter((v) => !v.mine);
  for (const c of S.custom) {
    if (!c.del) {
      S.vocab.push({ ...c, l: 'mine', mine: 1, ex: c.ex || [], rad: c.rad || [] });
    }
  }
  indexData();
}

export const getLesson = (n) => S.lessons.find((x) => x.n === n);
export const lessonWords = (n) => S.byL[n] || [];

export function lessonName(n) {
  if (n === 0) return { zh: '发音', vi: 'Phát âm & số đếm' };
  if (n === 'mine') return { zh: '我的', vi: 'Từ của tôi' };
  return getLesson(n) || { zh: '', vi: '' };
}

export function nextLesson() {
  const startL = S.auth.learner?.startLesson ?? 0;
  for (const ph of S.roadmap.phases || []) {
    for (const n of ph.lessons || []) {
      if (n < startL) continue;
      if (!S.prog.done[n]) return n;
    }
  }
  return null;
}

export function lessonPct(n) {
  const ws = lessonWords(n);
  if (!ws.length) return S.prog.done[n] ? 100 : 0;
  const known = ws.filter((w) => S.srs[w.id] && S.srs[w.id].b >= 2).length;
  return Math.round((100 * known) / ws.length);
}

/* ---------- Daily XP, Tasks & Streak ---------- */
export function markDay() {
  S.prog.days[todayKey()] = 1;
}

export function getTodayXp() {
  return S.daily.xpByDay[todayKey()] || 0;
}

export function getTodayTasks() {
  return S.daily.tasksByDay[todayKey()] || {};
}

export function addXp(amount, taskKey = null) {
  const k = todayKey();
  const prev = S.daily.xpByDay[k] || 0;
  S.daily.xpByDay[k] = prev + amount;
  if (taskKey) {
    if (!S.daily.tasksByDay[k]) S.daily.tasksByDay[k] = {};
    S.daily.tasksByDay[k][taskKey] = (S.daily.tasksByDay[k][taskKey] || 0) + 1;
  }
  markDay();
  save();
  const goal = S.settings.dailyGoal || 100;
  return { prev, now: S.daily.xpByDay[k], hitGoal: prev < goal && S.daily.xpByDay[k] >= goal };
}

export function getStreak() {
  let n = 0;
  const d = new Date();
  for (;;) {
    const k =
      d.getFullYear() +
      '-' +
      String(d.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(d.getDate()).padStart(2, '0');
    if (S.prog.days[k] || (S.daily.xpByDay[k] || 0) > 0) {
      n++;
      d.setDate(d.getDate() - 1);
    } else {
      if (n === 0 && d.toDateString() === new Date().toDateString()) {
        d.setDate(d.getDate() - 1);
        continue;
      }
      break;
    }
  }
  return n;
}

/* ---------- SRS ---------- */
export function srsAdd(ids) {
  let n = 0;
  for (const id of ids) {
    if (!S.srs[id]) {
      S.srs[id] = { b: 0, d: now(), u: now() };
      n++;
    }
  }
  if (n) save();
  return n;
}

// g: 0=Quen, 1=Kho, 2=Nho, 3=Qua de
export function srsGrade(id, g) {
  const c = S.srs[id] || { b: 0 };
  let b = c.b || 0;
  if (g === 0) {
    b = 0;
    c.d = now() + 10 * 60e3;
  } else if (g === 1) {
    b = Math.max(1, b);
    c.d = now() + DAY;
  } else if (g === 2) {
    b = Math.min(BOX.length - 1, b + 1);
    c.d = now() + BOX[b] * DAY;
  } else {
    b = Math.min(BOX.length - 1, b + 2);
    c.d = now() + BOX[b] * DAY;
  }
  c.b = b;
  c.u = now();
  S.srs[id] = c;
  addXp(g === 0 ? 2 : 5, 'srs');
}

export const dueIds = () =>
  Object.keys(S.srs).filter((id) => S.srs[id].d <= now() && S.byId[id]);

/* ---------- Mistake Bank ---------- */
export function recordMistake({ zh, py = '', vi = '', src = 'dictation' }) {
  if (!zh) return;
  const clean = zh.trim();
  const idx = S.daily.mistakes.findIndex((m) => m.zh === clean);
  if (idx >= 0) S.daily.mistakes.splice(idx, 1);
  S.daily.mistakes.unshift({
    id: 'm-' + now().toString(36) + Math.random().toString(36).slice(2, 5),
    zh: clean,
    py,
    vi,
    src,
    at: now(),
  });
  if (S.daily.mistakes.length > 60) S.daily.mistakes.length = 60;
  save();
}

export function clearMistake(zh) {
  S.daily.mistakes = S.daily.mistakes.filter((m) => m.zh !== zh);
  save();
}

/* ---------- Sentence Pool (Dialogues + Grammar Examples) ---------- */
export function getSentences(lessonFilter = 'all') {
  const out = [];
  const seen = new Set();

  if (lessonFilter === 'phrases' || lessonFilter === 'all') {
    for (const d of S.phrases.days || []) {
      for (const it of d.items || []) {
        if (it.zh && !seen.has(it.zh)) {
          seen.add(it.zh);
          out.push({
            zh: it.zh,
            py: it.py,
            vi: it.vi,
            tokens: it.tokens || [],
            lesson: d.day,
            lv: d.level,
            kind: `Mẫu câu Ngày ${d.day}`,
            gramTip: `${it.pat} — ${it.note}`,
          });
        }
      }
    }
    if (lessonFilter === 'phrases') return out;
  }

  const lessons =
    lessonFilter === 'all'
      ? S.lessons
      : lessonFilter === 'hsk1'
      ? S.lessons.filter((l) => l.lv === 1)
      : lessonFilter === 'hsk2'
      ? S.lessons.filter((l) => l.lv === 2)
      : S.lessons.filter((l) => l.n === Number(lessonFilter));

  for (const l of lessons) {
    for (const d of l.dlg || []) {
      const zh = d[1];
      if (zh && !seen.has(zh)) {
        seen.add(zh);
        out.push({
          zh,
          py: d[2] || '',
          vi: d[3] || '',
          tokens: d[4] || [],
          lesson: l.n,
          lv: l.lv,
          kind: 'Hội thoại',
          gramTip: l.vi,
        });
      }
    }
    for (const g of l.gram || []) {
      for (const e of g.ex || []) {
        const zh = e[0];
        if (zh && !seen.has(zh)) {
          seen.add(zh);
          out.push({
            zh,
            py: e[1] || '',
            vi: e[2] || '',
            tokens: e[3] || [],
            lesson: l.n,
            lv: l.lv,
            kind: 'Ngữ pháp',
            gramTip: `${g.t} (${g.s})`,
          });
        }
      }
    }
  }
  return out;
}

/* ---------- Save & Optional Claude Remote Sync ---------- */
let saveTimer = null;
let DB = null;
let UID = null;
let remoteReady = false;
let pushing = false;
let again = false;

export function save() {
  if (!S.auth.learner) {
    // Guest mode writes to default localStorage keys (v1 backwards compatible)
    LS.set('prog', S.prog);
    LS.set('srs', S.srs);
    LS.set('custom', S.custom);
    LS.set('daily', S.daily);
  }
  LS.set('settings', S.settings);
  notifyState();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (S.auth.learner && learnerSaveHook) learnerSaveHook();
    else pushRemote();
  }, 400);
}

function mergeProg(a, b) {
  const r = {
    done: { ...(a.done || {}) },
    quiz: { ...(a.quiz || {}) },
    started: { ...(a.started || {}) },
    days: { ...(a.days || {}), ...(b.days || {}) },
    heard: { ...(a.heard || {}), ...(b.heard || {}) },
  };
  for (const [k, v] of Object.entries(b.done || {})) r.done[k] = r.done[k] ? Math.min(r.done[k], v) : v;
  for (const [k, v] of Object.entries(b.started || {})) r.started[k] = r.started[k] ? Math.min(r.started[k], v) : v;
  for (const [k, v] of Object.entries(b.quiz || {})) r.quiz[k] = Math.max(r.quiz[k] || 0, v);
  return r;
}

function mergeSrs(a, b) {
  const r = { ...a };
  for (const [k, v] of Object.entries(b || {})) {
    if (!r[k] || (v.u || 0) > (r[k].u || 0)) r[k] = v;
  }
  return r;
}

function mergeCustom(a, b) {
  const m = new Map(a.map((x) => [x.id, x]));
  for (const x of b || []) {
    if (!m.has(x.id) || (x.u || 0) > (m.get(x.id).u || 0)) m.set(x.id, x);
  }
  return [...m.values()];
}

export async function startSync(onRemoteLoaded) {
  try {
    if (!window.claude || !window.claude.use) return;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return;
    UID = await user.id();
    if (!UID) return;
    DB = db;
    const snap = await DB.doc(`data/users/${UID}/state`).get();
    if (snap.exists) {
      const r = snap.data() || {};
      S.prog = mergeProg(S.prog, r.prog || {});
      S.srs = mergeSrs(S.srs, r.srs || {});
      S.custom = mergeCustom(S.custom, r.custom || {});
      applyCustom();
      LS.set('prog', S.prog);
      LS.set('srs', S.srs);
      LS.set('custom', S.custom);
    }
    remoteReady = true;
    const note = document.getElementById('syncNote');
    if (note) note.textContent = 'Tiến độ đồng bộ theo tài khoản Claude trên mọi thiết bị.';
    pushRemote();
    onRemoteLoaded?.();
  } catch (e) {
    console.warn('sync skipped', e);
  }
}

async function pushRemote() {
  if (!DB || !remoteReady) return;
  if (pushing) {
    again = true;
    return;
  }
  pushing = true;
  try {
    await DB.doc(`data/users/${UID}/state`).set({
      prog: S.prog,
      srs: S.srs,
      custom: S.custom,
      at: now(),
    });
  } catch (e) {
    console.warn('pushRemote', e);
  }
  pushing = false;
  if (again) {
    again = false;
    pushRemote();
  }
}
