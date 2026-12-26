/* ==========================================================================
   BaoLingo Studio — App Entry, Router, Theme, Sidebar & Live HUD Controller
   ========================================================================== */
import {
  S,
  applyCustom,
  dueIds,
  getStreak,
  getTodayXp,
  loadLocalState,
  onStateChange,
  registerLearnerSaveHook,
  save,
  startSync,
} from './state.js';
import {
  ROADMAP_TEMPLATES,
  pushActiveLearnerState,
  restoreSessionOnBoot,
  selectLearner,
} from './accounts.js';
import { getGithubDbConfig, isGithubDbReady, onGithubSyncStatus } from './github_db.js';
import { initMiniPlayer, sfx, stopSpeaking } from './speech.js';
import { $, $$, esc, hydrateIcons, initGlobalModals, toast } from './ui.js';

import { renderDashboard, renderRoadmap } from './views/dashboard.js';
import { renderPhrases } from './views/phrases.js';
import { renderLesson } from './views/lesson.js';
import { renderPinyin, renderRadicals } from './views/pinyin.js';
import { renderListening } from './views/listening.js';
import { renderSpeaking } from './views/speaking.js';
import { renderWriting } from './views/writing.js';
import { renderVocabulary } from './views/vocabulary.js';
import { renderGrammar } from './views/grammar.js';
import { renderExams } from './views/exams.js';
import { renderStories } from './views/stories.js';
import { renderDictionary } from './views/dictionary.js';
import { renderAccounts } from './views/accounts.js';
import { cleanupGames, renderGames } from './views/games.js';
import { renderPassive } from './views/passive.js';

const SPEEDS = [0.65, 0.85, 1.0, 1.15];

function applyTheme() {
  const dark = S.settings.theme === 'dark';
  document.documentElement.classList.toggle('dark', dark);
  $('#themeBtn').textContent = dark ? '☀️' : '🌙';
}

function updateHud() {
  const due = dueIds().length;
  const badge = $('#dueBadge');
  if (badge) {
    badge.hidden = !due;
    badge.textContent = due;
  }
  $('#streakVal').textContent = getStreak();
  $('#xpVal').textContent = getTodayXp();
  $('#xpGoalLbl').textContent = `/ ${S.settings.dailyGoal || 100} XP`;
  $('#speedBtn').textContent = (S.settings.rate || 0.85) + 'x';
  $('#sfxBtn').textContent = S.settings.sfx ? '🔊' : '🔇';

  const acc = S.auth.account;
  const lr = S.auth.learner;
  const avEl = $('#profileAv');
  const nmEl = $('#profileName');
  const btnEl = $('#profileBtn');
  if (avEl && nmEl && btnEl) {
    if (lr) {
      avEl.textContent = lr.avatar || '🐼';
      nmEl.textContent = lr.name;
      btnEl.style.borderColor = lr.color || 'var(--primary)';
    } else if (acc) {
      avEl.textContent = '👤';
      nmEl.textContent = acc.name;
      btnEl.style.borderColor = 'var(--primary)';
    } else {
      avEl.textContent = '🔐';
      nmEl.textContent = 'Đăng nhập';
      btnEl.style.borderColor = '';
    }
  }
}

function renderProfileDropdown() {
  const menu = $('#profileMenu');
  const acc = S.auth.account;
  const activeLr = S.auth.learner;
  if (!acc) {
    menu.hidden = true;
    location.hash = '#tai-khoan';
    return;
  }
  const learners = acc.learners || [];
  menu.innerHTML = `
    <div style="padding:6px 8px;border-bottom:1px solid var(--border)">
      <div style="font-size:12px;font-weight:700;color:var(--muted-fg)">Tài khoản Google</div>
      <div style="font-weight:700;font-size:13.5px;overflow:hidden;text-overflow:ellipsis">${esc(acc.email)}</div>
    </div>
    ${
      learners.length
        ? learners
            .map((lr) => {
              const tpl = ROADMAP_TEMPLATES[lr.roadmapId] || ROADMAP_TEMPLATES['fast-hsk12'];
              const isAct = activeLr && activeLr.id === lr.id;
              return `<button class="pl-item ${isAct ? 'cur' : ''}" data-sw-lr="${esc(lr.id)}" style="padding:7px 9px">
                <span style="font-size:20px">${esc(lr.avatar || '🐼')}</span>
                <span style="flex:1;min-width:0;text-align:left">
                  <strong style="display:block;font-size:13.5px">${esc(lr.name)}</strong>
                  <small class="mut" style="font-size:11.5px">${esc(tpl.shortName)}</small>
                </span>
                ${isAct ? '<span class="tag hsk1" style="font-size:10px">Đang học</span>' : ''}
              </button>`;
            })
            .join('')
        : '<div class="mut" style="padding:8px;font-size:13px">Chưa có hồ sơ người học.</div>'
    }
    <a class="btn sm pri" href="#tai-khoan" id="goManageAcc" style="margin-top:4px">⚙️ Quản lý người học / Thêm hồ sơ</a>
  `;
  menu.hidden = false;

  $$('[data-sw-lr]', menu).forEach((b) => {
    b.onclick = async () => {
      menu.hidden = true;
      await selectLearner(b.dataset.swLr);
      sfx.ok();
      toast(`Đã chuyển sang hồ sơ: ${S.auth.learner?.name}`);
      route();
    };
  });
  $('#goManageAcc', menu).onclick = () => { menu.hidden = true; };
}

function parseHash() {
  const raw = location.hash.slice(1) || 'home';
  const [path, qs] = raw.split('?');
  const params = {};
  if (qs) {
    for (const pair of qs.split('&')) {
      const [k, v] = pair.split('=');
      if (k) params[decodeURIComponent(k)] = decodeURIComponent(v || '');
    }
  }
  return { path, params };
}

function closeMobileSidebar() {
  $('#sidebar').classList.remove('open');
  $('#sidebarBackdrop').classList.remove('show');
}

function route() {
  if (!S.lessons.length) return;
  stopSpeaking();
  cleanupGames();
  closeMobileSidebar();

  const { path, params } = parseHash();
  const app = $('#app');

  let navKey = 'home';

  if (/^bai-\d+$/.test(path)) {
    renderLesson(app, Number(path.slice(4)), params.tab || 'tu');
    navKey = 'lo-trinh';
  } else if (path === 'mau-cau') {
    renderPhrases(app, params);
    navKey = 'mau-cau';
  } else if (path === 'lo-trinh') {
    renderRoadmap(app);
    navKey = 'lo-trinh';
  } else if (path === 'pinyin' || path === 'phat-am') {
    renderPinyin(app);
    navKey = 'pinyin';
  } else if (path === 'bo-thu') {
    renderRadicals(app);
    navKey = 'bo-thu';
  } else if (path === 'luyen-nghe') {
    renderListening(app, params);
    navKey = 'luyen-nghe';
  } else if (path === 'luyen-noi') {
    renderSpeaking(app, params);
    navKey = 'luyen-noi';
  } else if (path === 'tu-vung' || path === 'on-tap') {
    renderVocabulary(app, params);
    navKey = 'tu-vung';
  } else if (path === 'cua-toi') {
    renderVocabulary(app, { tab: 'mine' });
    navKey = 'tu-vung';
  } else if (path === 'ngu-phap') {
    renderGrammar(app);
    navKey = 'ngu-phap';
  } else if (path === 'viet-dich') {
    renderWriting(app, params);
    navKey = 'viet-dich';
  } else if (path === 'luyen-thi' || path === 'kiem-tra') {
    renderExams(app);
    navKey = 'luyen-thi';
  } else if (path === 'truyen') {
    renderStories(app);
    navKey = 'truyen';
  } else if (path === 'tro-choi') {
    renderGames(app);
    navKey = 'tro-choi';
  } else if (path === 'tu-dien' || path === 'tra-tu') {
    renderDictionary(app, params);
    navKey = 'tu-dien';
  } else if (path === 'tai-khoan') {
    renderAccounts(app, params);
    navKey = 'tai-khoan';
  } else if (path === 'nghe-mp3' || path === 'nghe') {
    renderPassive(app);
    navKey = 'nghe-mp3';
  } else {
    renderDashboard(app);
    navKey = 'home';
  }

  $$('.nav-item, .mobile-bottom-nav a').forEach((a) => {
    a.classList.toggle('active', a.dataset.route === navKey);
  });

  updateHud();
  window.scrollTo(0, 0);
}

function initChrome() {
  hydrateIcons();
  applyTheme();
  initGlobalModals();
  initMiniPlayer();

  if (S.settings.collapsed) $('#shell').classList.add('collapsed');

  $('#collapseSidebarBtn').onclick = () => {
    S.settings.collapsed = !S.settings.collapsed;
    $('#shell').classList.toggle('collapsed', S.settings.collapsed);
    save();
  };

  $('#openSidebarBtn').onclick = () => {
    $('#sidebar').classList.add('open');
    $('#sidebarBackdrop').classList.add('show');
  };
  $('#closeSidebarBtn').onclick = closeMobileSidebar;
  $('#sidebarBackdrop').onclick = closeMobileSidebar;

  $('#themeBtn').onclick = () => {
    S.settings.theme = S.settings.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    save();
  };

  $('#speedBtn').onclick = () => {
    const cur = S.settings.rate || 0.85;
    const nextIdx = (SPEEDS.indexOf(cur) + 1) % SPEEDS.length;
    S.settings.rate = SPEEDS[nextIdx];
    save();
    toast(`Tốc độ giọng đọc: ${S.settings.rate}x`);
  };

  $('#sfxBtn').onclick = () => {
    S.settings.sfx = !S.settings.sfx;
    save();
    toast(S.settings.sfx ? 'Đã bật âm thanh phản hồi' : 'Đã tắt âm thanh phản hồi');
  };

  $('#profileBtn').onclick = (e) => {
    e.stopPropagation();
    const menu = $('#profileMenu');
    if (!menu.hidden) { menu.hidden = true; return; }
    renderProfileDropdown();
  };
  document.addEventListener('click', (e) => {
    const menu = $('#profileMenu');
    if (menu && !menu.hidden && !e.target.closest('#profileWrap')) {
      menu.hidden = true;
    }
  });

  registerLearnerSaveHook(pushActiveLearnerState);
  onStateChange(updateHud);
  onGithubSyncStatus(({ state, lastSyncAt, error }) => {
    const note = $('#syncNote');
    if (!note) return;
    const c = getGithubDbConfig();
    if (state === 'syncing') note.textContent = `⏳ Đang đồng bộ GitHub DB (${c.owner}/${c.repo})…`;
    else if (state === 'synced') {
      const t = lastSyncAt ? new Date(lastSyncAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
      note.textContent = `☁️ Đã đồng bộ GitHub DB (${c.owner}/${c.repo})${t ? ' lúc ' + t : ''}.`;
    } else if (state === 'error') {
      note.textContent = `⚠️ Lỗi đồng bộ GitHub DB: ${error}`;
    }
  });
  window.addEventListener('hashchange', route);

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

async function boot() {
  loadLocalState();
  initChrome();

  const getJson = async (url, fallback = null) => {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(url);
      return await r.json();
    } catch (e) {
      if (fallback !== null) return fallback;
      throw e;
    }
  };

  try {
    const isLocalAppServer =
      (location.hostname === '127.0.0.1' || location.hostname === 'localhost') &&
      (location.pathname === '/' || location.pathname === '/index.html');

    const [les, voc, aud, rad, sto, phr, h30, g3, caps] = await Promise.all([
      getJson('./data/lessons.json'),
      getJson('./data/vocab.json'),
      getJson('./data/audio.json', { folder: '', tracks: [] }),
      getJson('./data/radicals.json', { groups: [] }),
      getJson('./data/stories.json', { stories: [] }),
      getJson('./data/phrases.json', { days: [], total: 0 }),
      getJson('./data/hsk30.json', { counts: {}, total: 0, words: [] }),
      getJson('./data/grammar_hsk3.json', { points: [] }),
      isLocalAppServer
        ? getJson('/api/capabilities', { localMp3: false, accountsApi: false, googleClientId: '' })
        : Promise.resolve({ localMp3: false, accountsApi: false, googleClientId: '' }),
    ]);

    S.lessons = les.lessons || [];
    S.roadmap = les.roadmap || { title: '', daily: [], phases: [] };
    S.vocab = voc || [];
    S.audio = aud || { folder: '', tracks: [] };
    S.radicals = rad || { groups: [] };
    S.stories = sto.stories || [];
    S.phrases = phr || { days: [], total: 0 };
    S.hsk30 = h30 || { counts: {}, total: 0, words: [] };
    S.grammarHsk3 = g3.points || [];
    S.caps = caps || { localMp3: false, accountsApi: false, googleClientId: '' };

    applyCustom();
    await restoreSessionOnBoot();
    if (isGithubDbReady()) {
      const c = getGithubDbConfig();
      const note = $('#syncNote');
      if (note) note.textContent = `☁️ Đã kết nối GitHub DB (${c.owner}/${c.repo}).`;
    }
    route();
    startSync(route);
  } catch (e) {
    $('#app').innerHTML = `
      <div class="card" style="max-width:560px;margin:40px auto;text-align:center">
        <h2>Không tải được dữ liệu bài học</h2>
        <p class="mut">Lỗi: ${String(e.message || e)}. Nếu anh mở trực tiếp tệp <code>index.html</code> từ Explorer, hãy bấm đúp tệp <b>Mo_App.bat</b> để mở ứng dụng qua máy chủ cục bộ.</p>
      </div>`;
  }
}

boot();
