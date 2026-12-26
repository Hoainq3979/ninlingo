/* ==========================================================================
   NinLingo — Full-Screen Mandatory Auth Gate & Learner Profile Picker
   Stage 1 (!account): Login / Register / Google Account Sign-In
   Stage 2 (account && !learner): Choose or Create Learner Profile
   Only after picking a learner does the main learning workspace unlock!
   ========================================================================== */
import { S, save } from '../state.js';
import {
  AVATARS,
  COLORS,
  ROADMAP_TEMPLATES,
  createLearner,
  deleteLearner,
  linkGoogleToActiveAccount,
  listAccounts,
  registerWithEmail,
  saveGoogleClientId,
  selectLearner,
  signInWithEmail,
  signInWithGoogle,
  signOutGoogle,
  syncWithGithubNow,
  updateLearner,
} from '../accounts.js';
import {
  buildDeviceSetupLink,
  getGithubDbConfig,
  isGithubDbReady,
  saveGithubDbConfig,
  testGithubDb,
} from '../github_db.js';
import { sfx } from '../speech.js';
import { $, $$, esc, toast } from '../ui.js';

const GOOGLE_G_SVG = `<svg width="18" height="18" viewBox="0 0 48 48" style="flex:none" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;

function loadGoogleGis(clientId, container, onCredential) {
  if (!clientId || !container) return;
  const init = () => {
    if (!window.google?.accounts?.id) return;
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: (resp) => {
        if (resp?.credential) onCredential(resp.credential);
      },
    });
    container.innerHTML = '';
    window.google.accounts.id.renderButton(container, {
      theme: S.settings.theme === 'dark' ? 'filled_black' : 'outline',
      size: 'large',
      width: Math.min(340, container.clientWidth || 320),
      text: 'continue_with',
      locale: 'vi',
    });
  };
  if (window.google?.accounts?.id) {
    init();
    return;
  }
  const existing = document.getElementById('google-gis-script');
  if (existing) {
    existing.addEventListener('load', init, { once: true });
    return;
  }
  const sc = document.createElement('script');
  sc.id = 'google-gis-script';
  sc.src = 'https://accounts.google.com/gsi/client';
  sc.async = true;
  sc.defer = true;
  sc.onload = init;
  document.head.appendChild(sc);
}

let authTab = 'login'; // 'login' | 'register'
let showGoogleForm = false;
let showGhDrawer = false;
let pickerFormMode = null; // null | 'create' | 'edit'
let pickerEditLearner = null;
let showLinkGoogleBox = false;

export async function renderAuthGate(root, { onComplete, onThemeToggle }) {
  // Reset transient UI state each time the gate opens fresh
  authTab = 'login';
  showGoogleForm = false;
  pickerFormMode = null;
  pickerEditLearner = null;
  showLinkGoogleBox = false;
  let savedAccounts = await listAccounts().catch(() => []);

  function renderTopBar(isPicker) {
    const acc = S.auth.account;
    const ghReady = isGithubDbReady();
    const ghCfg = getGithubDbConfig();
    const isDark = S.settings.theme === 'dark';

    return `
      <header class="gate-topbar">
        <div class="gate-brand">
          <img src="./icons/icon.svg" alt="NinLingo" width="38" height="38" style="border-radius:10px;display:block">
          <div>
            <strong>NinLingo</strong>
            <small>Học Tiếng Trung Hằng Ngày · HSK 1–4</small>
          </div>
        </div>
        <div class="row" style="gap:8px">
          ${
            !isPicker
              ? `<button type="button" class="chip sm ${ghReady ? 'on' : ''}" id="gateGhToggle">
                   ${ghReady ? `☁️ ${esc(ghCfg.owner)}/${esc(ghCfg.repo)}` : '☁️ Kết nối GitHub DB'}
                 </button>`
              : `${
                  ghReady
                    ? `<button type="button" class="btn sm" id="pickerSyncBtn" title="Đồng bộ danh sách người học từ GitHub DB">🔄 Đồng bộ</button>
                       <button type="button" class="btn sm" id="pickerMobLinkBtn" title="Sao chép link 1 chạm để đồng bộ sang điện thoại">📱 Link điện thoại</button>`
                    : `<button type="button" class="chip sm" id="gateGhToggle">☁️ Kết nối GitHub DB</button>`
                }
                 <button type="button" class="btn sm" id="pickerSignOutBtn">Đăng xuất</button>`
          }
          <button type="button" class="icon-btn" id="gateThemeBtn" title="Đổi giao diện Sáng / Tối" aria-label="Đổi giao diện">${isDark ? '☀️' : '🌙'}</button>
        </div>
      </header>
      ${
        isPicker && acc
          ? `<div class="gate-account-strip">
              <div class="row" style="gap:10px;min-width:0">
                ${
                  acc.picture
                    ? `<img src="${esc(acc.picture)}" alt="" style="width:32px;height:32px;border-radius:50%;object-fit:cover">`
                    : `<span class="gate-acc-av">${esc((acc.email || 'U').slice(0, 1).toUpperCase())}</span>`
                }
                <div style="min-width:0">
                  <div class="row" style="gap:6px;flex-wrap:wrap">
                    <strong style="font-size:14.5px;word-break:break-all">${esc(acc.email)}</strong>
                    ${
                      acc.googleLinked || String(acc.authMode || '').startsWith('google')
                        ? `<span class="tag hsk1" style="font-size:11px">${GOOGLE_G_SVG} Đã liên kết Google</span>`
                        : `<button type="button" class="chip sm" id="openLinkGoogleBtn" style="font-size:11.5px;padding:3px 9px">${GOOGLE_G_SVG} Liên kết Google</button>`
                    }
                  </div>
                  <div class="mut" style="font-size:12px">Tất cả người học bên dưới gắn liền với email này · ${ghReady ? `☁️ Đồng bộ ${esc(ghCfg.owner)}/${esc(ghCfg.repo)}` : 'Lưu trên trình duyệt máy này'}</div>
                </div>
              </div>
              <span class="tag pri" style="font-size:11.5px">Bước 2 / 2 · Chọn người học</span>
            </div>`
          : ''
      }
    `;
  }

  function renderGithubDrawerHtml() {
    const clientId = S.caps.googleClientId || '';
    const ghCfg = getGithubDbConfig();
    const ghReady = isGithubDbReady();
    return `
      <section class="card gate-gh-drawer" id="gateGhDrawer" ${showGhDrawer ? '' : 'hidden'}>
        <div class="row-between" style="margin-bottom:10px">
          <div class="row" style="gap:8px">
            <h3 style="margin:0">☁️ Kết nối Cơ sở dữ liệu GitHub</h3>
            <span class="tag ${ghReady ? 'hsk1' : 'info'}">${ghReady ? `● Đã kết nối ${esc(ghCfg.owner)}/${esc(ghCfg.repo)}` : 'Chưa kết nối'}</span>
          </div>
          <button type="button" class="icon-btn sm" id="closeGhDrawerBtn" aria-label="Đóng">✕</button>
        </div>
        <p class="mut" style="font-size:13px;margin:0 0 12px">
          Kết nối kho riêng tư <code>ninlingo-db</code> để tự động đồng bộ toàn bộ email, danh sách người học và tiến độ giữa <b>máy tính và điện thoại</b>. (Mẹo: trên máy tính đã kết nối, bấm <b>📱 Link điện thoại</b> gửi sang điện thoại để kết nối 1 chạm!)
        </p>
        <form id="gateGhForm" class="stack-v" style="gap:10px">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px">
            <label class="auth-lbl">GitHub Username
              <input type="text" id="gateGhOwner" required value="${esc(ghCfg.owner)}" placeholder="Hoainq3979">
            </label>
            <label class="auth-lbl">Repo Database (Private)
              <input type="text" id="gateGhRepo" required value="${esc(ghCfg.repo)}" placeholder="ninlingo-db">
            </label>
            <label class="auth-lbl">Branch
              <input type="text" id="gateGhBranch" value="${esc(ghCfg.branch)}" placeholder="main">
            </label>
          </div>
          <label class="auth-lbl">Fine-grained Personal Access Token (chỉ lưu trong trình duyệt này)
            <input type="password" id="gateGhToken" value="${esc(ghCfg.token)}" placeholder="github_pat_…" autocomplete="off">
          </label>
          <div class="row-between">
            <details style="font-size:12.5px">
              <summary style="cursor:pointer;font-weight:700;color:var(--primary)">⚙️ Gắn Google OAuth Client ID (tùy chọn)</summary>
              <div class="row" style="gap:8px;margin-top:8px">
                <input type="text" id="gateClientIdIn" value="${esc(clientId)}" placeholder="xxxx.apps.googleusercontent.com" style="flex:1;min-width:220px">
                <button type="button" class="btn sm" id="gateSaveCidBtn">Lưu Client ID</button>
              </div>
            </details>
            <button type="submit" class="btn pri sm" id="gateGhSaveBtn">🔗 Kết nối & Tải dữ liệu</button>
          </div>
        </form>
      </section>
    `;
  }

  function bindGithubDrawer() {
    const toggleBtn = $('#gateGhToggle', root);
    if (toggleBtn) toggleBtn.onclick = () => { showGhDrawer = !showGhDrawer; draw(); };
    const closeBtn = $('#closeGhDrawerBtn', root);
    if (closeBtn) closeBtn.onclick = () => { showGhDrawer = false; draw(); };
    const form = $('#gateGhForm', root);
    if (form) {
      form.onsubmit = async (e) => {
        e.preventDefault();
        const btn = $('#gateGhSaveBtn', root);
        const old = btn.textContent;
        btn.disabled = true;
        btn.textContent = '⏳ Đang kiểm tra…';
        try {
          const cfg = saveGithubDbConfig({
            owner: $('#gateGhOwner', root).value,
            repo: $('#gateGhRepo', root).value,
            branch: $('#gateGhBranch', root).value || 'main',
            path: 'db/accounts_store.json',
            token: $('#gateGhToken', root).value,
          });
          const info = await testGithubDb(cfg);
          await syncWithGithubNow('both');
          savedAccounts = await listAccounts().catch(() => []);
          sfx.win();
          toast(`✅ Đã kết nối & đồng bộ ${info.fullName}!`);
          showGhDrawer = false;
          draw();
        } catch (err) {
          toast('❌ ' + (err.message || err));
          btn.disabled = false;
          btn.textContent = old;
        }
      };
    }
    const cidBtn = $('#gateSaveCidBtn', root);
    if (cidBtn) {
      cidBtn.onclick = async () => {
        const val = $('#gateClientIdIn', root).value.trim();
        await saveGoogleClientId(val);
        toast(val ? 'Đã lưu Google Client ID!' : 'Đã xóa Google Client ID');
        draw();
      };
    }
  }

  function renderStage1Auth() {
    const clientId = S.caps.googleClientId || '';
    const ghCfg = getGithubDbConfig();
    const ghReady = isGithubDbReady();

    root.innerHTML = `
      <div class="gate-wrap">
        ${renderTopBar(false)}

        <main class="gate-main">
          <div class="auth-layout">
            <!-- Left Value Proposition -->
            <section class="auth-hero">
              <span class="tag pri" style="margin-bottom:10px">✨ Học tiếng Trung mỗi ngày</span>
              <h1>Chào mừng đến với <span>NinLingo</span></h1>
              <p class="mut" style="font-size:15px;line-height:1.65;margin:10px 0 18px">
                Đăng nhập tài khoản để mở không gian học tập cá nhân hóa. Một tài khoản có thể tạo <b>nhiều hồ sơ người học</b> với lộ trình HSK, 10 mẫu câu/ngày, Shadowing và tiến độ hoàn toàn tách biệt.
              </p>

              <div class="auth-steps-preview">
                <div class="auth-step-pill on">
                  <span class="step-n">1</span>
                  <div>
                    <strong>Đăng nhập / Đăng ký</strong>
                    <small>Tài khoản riêng hoặc liên kết Google</small>
                  </div>
                </div>
                <div class="auth-step-pill">
                  <span class="step-n">2</span>
                  <div>
                    <strong>Chọn tài khoản người học</strong>
                    <small>Mỗi người 1 lộ trình & tiến trình riêng</small>
                  </div>
                </div>
                <div class="auth-step-pill">
                  <span class="step-n">3</span>
                  <div>
                    <strong>Vào giao diện học tập</strong>
                    <small>3.181 từ HSK 3.0 · 300 mẫu câu · Shadowing</small>
                  </div>
                </div>
              </div>
            </section>

            <!-- Right Auth Card -->
            <section class="card auth-card">
              <div class="seg-tabs auth-tabs" role="tablist" style="width:100%;margin-bottom:16px">
                <button type="button" role="tab" aria-selected="${authTab === 'login'}" class="${authTab === 'login' ? 'on' : ''}" data-auth-tab="login" style="flex:1">Đăng nhập</button>
                <button type="button" role="tab" aria-selected="${authTab === 'register'}" class="${authTab === 'register' ? 'on' : ''}" data-auth-tab="register" style="flex:1">Đăng ký tài khoản</button>
              </div>

              <div id="authErrBox" class="auth-err" hidden></div>

              <!-- Google Sign-In / Link Primary Block -->
              <div class="stack-v" style="gap:10px;margin-bottom:14px">
                ${clientId ? `<div id="gateGisSlot" style="min-height:42px;display:flex;justify-content:center"></div>` : ''}
                <button type="button" class="btn google-btn" id="toggleGoogleBtn">
                  ${GOOGLE_G_SVG}
                  <span>${authTab === 'register' ? 'Đăng ký nhanh bằng tài khoản Google' : 'Đăng nhập bằng tài khoản Google'}</span>
                </button>

                <form id="googleQuickForm" class="google-inline-box stack-v" ${showGoogleForm ? '' : 'hidden'}>
                  <div style="font-size:12.5px;font-weight:700;color:var(--muted-fg)">Nhập địa chỉ Gmail để đăng nhập / liên kết tài khoản Google:</div>
                  <input type="email" id="gateGEmail" required placeholder="vd: quanghoai1211@gmail.com" autocomplete="email">
                  <button type="submit" class="btn pri" id="gateGSubmit">${GOOGLE_G_SVG} Tiếp tục với Google →</button>
                </form>
              </div>

              <div class="auth-divider"><span>hoặc dùng Email & Mật khẩu</span></div>

              ${
                authTab === 'login'
                  ? `<form id="emailLoginForm" class="stack-v" style="gap:11px">
                      <label class="auth-lbl">Email tài khoản
                        <input type="email" id="loginEmail" required placeholder="vd: ten@gmail.com" autocomplete="email">
                      </label>
                      <label class="auth-lbl">Mật khẩu
                        <input type="password" id="loginPass" required placeholder="Nhập mật khẩu" autocomplete="current-password">
                      </label>
                      <button type="submit" class="btn pri lg" id="loginSubmitBtn" style="width:100%;margin-top:4px">Đăng nhập →</button>
                    </form>`
                  : `<form id="emailRegisterForm" class="stack-v" style="gap:11px">
                      <label class="auth-lbl">Email đăng ký *
                        <input type="email" id="regEmail" required placeholder="vd: ten@gmail.com" autocomplete="email">
                      </label>
                      <label class="auth-lbl">Mật khẩu (tối thiểu 6 ký tự) *
                        <input type="password" id="regPass" required minlength="6" placeholder="Tạo mật khẩu" autocomplete="new-password">
                      </label>
                      <label class="auth-lbl">Nhập lại mật khẩu *
                        <input type="password" id="regPass2" required minlength="6" placeholder="Xác nhận mật khẩu" autocomplete="new-password">
                      </label>
                      <button type="submit" class="btn pri lg" id="regSubmitBtn" style="width:100%;margin-top:4px">Tạo tài khoản bằng Email →</button>
                    </form>`
              }

              ${
                savedAccounts.length
                  ? `<div class="auth-saved-box">
                      <div style="font-size:12.5px;font-weight:700;color:var(--muted-fg);margin-bottom:8px">
                        Email đã đồng bộ trên thiết bị này:
                      </div>
                      <div class="stack-v" style="gap:7px">
                        ${savedAccounts
                          .map((a) => {
                            const isG = a.googleLinked || String(a.authMode || '').startsWith('google');
                            return `<button type="button" class="pl-item" data-saved-acc="${esc(a.email)}" data-saved-google="${isG ? '1' : '0'}" data-saved-pw="${a.hasPassword ? '1' : '0'}">
                              <span class="pl-num" style="background:var(--primary);color:#fff;border:0">${esc((a.email || 'U').slice(0, 1).toUpperCase())}</span>
                              <span style="flex:1;min-width:0;text-align:left">
                                <strong style="display:block;font-size:13.5px;overflow:hidden;text-overflow:ellipsis">${esc(a.email)}</strong>
                                <small class="mut" style="font-size:12px">${a.learnerCount} người học</small>
                              </span>
                              <span class="tag ${isG ? 'hsk1' : 'pri'}" style="font-size:11px">${isG ? 'Google →' : 'Điền email'}</span>
                            </button>`;
                          })
                          .join('')}
                      </div>
                    </div>`
                  : ''
              }
            </section>
          </div>

          ${renderGithubDrawerHtml()}
        </main>
      </div>
    `;

    const showErr = (msg) => {
      const box = $('#authErrBox', root);
      if (!box) return;
      box.textContent = msg;
      box.hidden = !msg;
    };

    $('#gateThemeBtn', root).onclick = () => {
      onThemeToggle();
      draw();
    };
    bindGithubDrawer();

    $$('[data-auth-tab]', root).forEach((btn) => {
      btn.onclick = () => {
        authTab = btn.dataset.authTab;
        showGoogleForm = false;
        draw();
      };
    });

    if (clientId) {
      loadGoogleGis(clientId, $('#gateGisSlot', root), async (credential) => {
        try {
          await signInWithGoogle({ credential });
          sfx.win();
          toast(`Đã đăng nhập Google: ${S.auth.account.email}`);
          pickerFormMode = null;
          draw();
        } catch (err) {
          showErr(err.message || String(err));
        }
      });
    }

    $('#toggleGoogleBtn', root).onclick = () => {
      showGoogleForm = !showGoogleForm;
      const box = $('#googleQuickForm', root);
      if (box) {
        box.hidden = !showGoogleForm;
        if (showGoogleForm) $('#gateGEmail', root)?.focus();
      }
    };

    $('#googleQuickForm', root).onsubmit = async (e) => {
      e.preventDefault();
      showErr('');
      const email = $('#gateGEmail', root).value.trim();
      const btn = $('#gateGSubmit', root);
      btn.disabled = true;
      try {
        await signInWithGoogle({ email });
        sfx.win();
        toast(`Đăng nhập thành công (${S.auth.account.email})!`);
        pickerFormMode = null;
        draw();
      } catch (err) {
        showErr(err.message || String(err));
        btn.disabled = false;
      }
    };

    const loginForm = $('#emailLoginForm', root);
    if (loginForm) {
      loginForm.onsubmit = async (e) => {
        e.preventDefault();
        showErr('');
        const email = $('#loginEmail', root).value.trim();
        const password = $('#loginPass', root).value;
        try {
          await signInWithEmail({ email, password });
          sfx.win();
          toast(`Đăng nhập thành công (${S.auth.account.email})!`);
          pickerFormMode = null;
          draw();
        } catch (err) {
          showErr(err.message || String(err));
        }
      };
    }

    const regForm = $('#emailRegisterForm', root);
    if (regForm) {
      regForm.onsubmit = async (e) => {
        e.preventDefault();
        showErr('');
        const email = $('#regEmail', root).value.trim();
        const pass = $('#regPass', root).value;
        const pass2 = $('#regPass2', root).value;
        if (pass !== pass2) {
          showErr('Mật khẩu xác nhận không khớp.');
          return;
        }
        try {
          await registerWithEmail({ email, password: pass });
          sfx.win();
          toast(`🎉 Đăng ký thành công (${S.auth.account.email})!`);
          pickerFormMode = null;
          draw();
        } catch (err) {
          showErr(err.message || String(err));
        }
      };
    }

    $$('[data-saved-acc]', root).forEach((btn) => {
      btn.onclick = async () => {
        showErr('');
        const email = btn.dataset.savedAcc;
        const isGoogle = btn.dataset.savedGoogle === '1';
        if (isGoogle) {
          try {
            await signInWithGoogle({ email });
            sfx.ok();
            toast(`Chào mừng trở lại (${S.auth.account.email})!`);
            pickerFormMode = null;
            draw();
          } catch (err) {
            showErr(err.message || String(err));
          }
        } else {
          authTab = 'login';
          draw();
          const emailIn = $('#loginEmail', root);
          if (emailIn) emailIn.value = email;
          $('#loginPass', root)?.focus();
        }
      };
    });
  }

  function renderLearnerForm(lr, isFirstLearner) {
    const isEdit = Boolean(lr);
    const selAvatar = lr?.avatar || '🐼';
    const selColor = lr?.color || '#c83c3c';
    const selRoadmap = lr?.roadmapId || 'fast-hsk12';
    const selGoal = lr?.dailyGoal || 100;
    const selPhrases = lr?.dailyPhrases || 10;
    const selStart = lr?.startLesson ?? 0;

    return `
      <section class="card" style="max-width:960px;width:100%;margin:0 auto 22px;border-color:var(--primary);text-align:left" id="pickerLrFormCard">
        <div class="row-between" style="margin-bottom:14px">
          <h2 style="margin:0">${isEdit ? `✏️ Chỉnh sửa hồ sơ — ${esc(lr.name)}` : '✨ Tạo thêm người học mới'}</h2>
          <button type="button" class="icon-btn sm" id="cancelPickerForm" aria-label="Đóng">✕</button>
        </div>

        <form id="pickerLrForm" class="stack-v">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px">
            <label class="auth-lbl">Tên người học *
              <input type="text" id="pLrName" required value="${esc(lr?.name || '')}" placeholder="Ví dụ: Anh Hoài, Bé Minh, Thảo…">
            </label>
            <label class="auth-lbl">Ghi chú mục tiêu (tùy chọn)
              <input type="text" id="pLrNote" value="${esc(lr?.note || '')}" placeholder="Ví dụ: Giao tiếp công việc / Thi HSK 2…">
            </label>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px">
            <div>
              <div style="font-size:13px;font-weight:700;margin-bottom:6px">Biểu tượng đại diện:</div>
              <div class="row" style="gap:6px">
                ${AVATARS.map((av) => `<button type="button" class="chip sm ${av === selAvatar ? 'on' : ''}" data-p-av="${av}" style="font-size:18px;padding:4px 10px">${av}</button>`).join('')}
              </div>
              <input type="hidden" id="pLrAvatar" value="${esc(selAvatar)}">
            </div>
            <div>
              <div style="font-size:13px;font-weight:700;margin-bottom:6px">Màu nhận diện:</div>
              <div class="row" style="gap:8px">
                ${COLORS.map((c) => `<button type="button" class="color-dot ${c === selColor ? 'on' : ''}" data-p-col="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}
              </div>
              <input type="hidden" id="pLrColor" value="${esc(selColor)}">
            </div>
          </div>

          <div>
            <div style="font-size:13.5px;font-weight:700;margin-bottom:8px">Chọn lộ trình học riêng:</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px">
              ${Object.values(ROADMAP_TEMPLATES)
                .map(
                  (t) => `<button type="button" class="card roadmap-opt ${t.id === selRoadmap ? 'on' : ''}" data-p-rm="${t.id}" style="text-align:left;cursor:pointer;padding:12px">
                    <div class="row-between">
                      <span class="tag pri">${esc(t.badge)}</span>
                      <span class="mut" style="font-size:12px">${esc(t.weeks)}</span>
                    </div>
                    <strong style="display:block;margin:6px 0 3px;font-size:14px">${esc(t.name)}</strong>
                    <small class="mut" style="line-height:1.4;display:block">${esc(t.desc)}</small>
                  </button>`
                )
                .join('')}
            </div>
            <input type="hidden" id="pLrRoadmap" value="${esc(selRoadmap)}">
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:12px">
            <label class="auth-lbl">Mục tiêu XP / ngày
              <select id="pLrGoal">
                ${[50, 60, 100, 150, 250].map((v) => `<option value="${v}" ${Number(selGoal) === v ? 'selected' : ''}>${v} XP / ngày</option>`).join('')}
              </select>
            </label>
            <label class="auth-lbl">Mẫu câu mỗi ngày
              <select id="pLrPhrases">
                ${[5, 10, 15].map((v) => `<option value="${v}" ${Number(selPhrases) === v ? 'selected' : ''}>${v} câu / ngày</option>`).join('')}
              </select>
            </label>
            <label class="auth-lbl">Điểm xuất phát
              <select id="pLrStart">
                <option value="0" ${Number(selStart) === 0 ? 'selected' : ''}>Từ đầu · Pinyin</option>
                <option value="1" ${Number(selStart) === 1 ? 'selected' : ''}>Bài 1 · HSK 1</option>
                <option value="7" ${Number(selStart) === 7 ? 'selected' : ''}>Bài 7 · Giữa HSK 1</option>
                <option value="14" ${Number(selStart) === 14 ? 'selected' : ''}>Bài 14 · HSK 2</option>
              </select>
            </label>
          </div>

          <div class="row" style="justify-content:flex-end;gap:8px;margin-top:6px;flex-wrap:wrap">
            <button type="button" class="btn" id="cancelPickerFormBtn">Hủy</button>
            ${!isEdit ? '<button type="button" class="btn" id="saveToListOnlyBtn">+ Lưu vào danh sách</button>' : ''}
            <button type="submit" class="btn pri">${isEdit ? 'Lưu thay đổi' : '✓ Tạo & Vào học ngay'}</button>
          </div>
        </form>
      </section>
    `;
  }

  function renderStage2Picker() {
    const acc = S.auth.account;
    const learners = acc?.learners || [];
    const ghReady = isGithubDbReady();

    root.innerHTML = `
      <div class="gate-wrap">
        ${renderTopBar(true)}

        <main class="gate-main picker-main">
          ${
            showLinkGoogleBox
              ? `<section class="card" style="max-width:520px;margin:0 auto 20px;border-color:var(--primary)">
                  <div class="row-between" style="margin-bottom:10px">
                    <div class="row" style="gap:8px">${GOOGLE_G_SVG}<h3 style="margin:0">Liên kết tài khoản Google</h3></div>
                    <button type="button" class="icon-btn sm" id="closeLinkG">✕</button>
                  </div>
                  <p class="mut" style="font-size:13px;margin:0 0 10px">Sau khi liên kết, bạn có thể đăng nhập trực tiếp bằng tài khoản Google này ở lần sau.</p>
                  <form id="linkGoogleForm" class="row" style="gap:8px">
                    <input type="email" id="linkGEmail" required value="${esc(acc.email)}" placeholder="vd: ten@gmail.com" style="flex:1">
                    <button type="submit" class="btn pri sm">Liên kết ngay</button>
                  </form>
                </section>`
              : ''
          }

          <div class="picker-head">
            <h1>Chọn tài khoản người học</h1>
            <p class="mut">Tất cả người học bên dưới gắn liền với tài khoản <b>${esc(acc.email)}</b>. Chọn người học để vào học hoặc tạo thêm mới nếu cần.</p>
          </div>

          ${
            !ghReady
              ? `<section class="card" style="max-width:960px;width:100%;margin:0 auto 18px;border-left:4px solid var(--secondary);background:var(--secondary-soft)">
                  <div class="row-between" style="gap:10px;flex-wrap:wrap">
                    <div style="font-size:13.5px;line-height:1.5">
                      <b>⚠️ Thiết bị này chưa kết nối GitHub Database:</b> Người học tạo trên máy tính/điện thoại khác sẽ chỉ đồng bộ sang đây sau khi kết nối <code>ninlingo-db</code> (hoặc mở <b>📱 Link điện thoại</b> gửi từ máy tính).
                    </div>
                    <button type="button" class="btn sm pri" id="pickerConnectGhBtn">☁️ Kết nối GitHub DB</button>
                  </div>
                </section>`
              : ''
          }

          ${renderGithubDrawerHtml()}

          <!-- Section Header: Learner List + Prominent Create New Learner Button -->
          <div class="picker-list-bar">
            <div class="row" style="gap:8px">
              <h2 style="margin:0;font-size:19px">Danh sách người học</h2>
              <span class="tag pri">${learners.length} người học</span>
            </div>
            <button type="button" class="btn pri" id="pickerCreateBtn">+ Tạo thêm người học mới</button>
          </div>

          ${pickerFormMode ? renderLearnerForm(pickerEditLearner, learners.length === 0) : ''}

          ${
            learners.length
              ? `<div class="picker-grid">
                  ${learners
                    .map((lr) => {
                      const tpl = ROADMAP_TEMPLATES[lr.roadmapId] || ROADMAP_TEMPLATES['fast-hsk12'];
                      const st = lr.stats || { doneLessons: 0, srsCount: 0, phrasesDone: 0, daysCount: 0 };
                      return `
                        <article class="card card-hover picker-card" data-enter-lr="${esc(lr.id)}" tabindex="0" role="button" style="--lr-color:${esc(lr.color || '#c83c3c')}">
                          <div class="picker-card-actions">
                            <button type="button" class="icon-btn sm" data-p-edit="${esc(lr.id)}" title="Chỉnh sửa lộ trình" aria-label="Chỉnh sửa">✏️</button>
                            <button type="button" class="icon-btn sm" data-p-del="${esc(lr.id)}" title="Xóa người học" aria-label="Xóa">🗑️</button>
                          </div>
                          <div class="picker-av" style="background:${esc(lr.color || '#c83c3c')}18;border-color:${esc(lr.color || '#c83c3c')}">${esc(lr.avatar || '🐼')}</div>
                          <strong class="picker-name">${esc(lr.name)}</strong>
                          <div class="row" style="justify-content:center;gap:5px;margin-top:4px">
                            <span class="tag pri">${esc(tpl.shortName)}</span>
                            <span class="tag">${lr.dailyGoal || 100} XP/ngày</span>
                          </div>
                          ${lr.note ? `<div class="mut picker-note">${esc(lr.note)}</div>` : '<div class="picker-note"></div>'}
                          <div class="lr-stats" style="width:100%">
                            <div><b>${st.doneLessons}</b><span>Bài xong</span></div>
                            <div><b>${st.srsCount}</b><span>Thẻ SRS</span></div>
                            <div><b>${st.phrasesDone}</b><span>Mẫu câu</span></div>
                            <div><b>${st.daysCount}</b><span>Ngày</span></div>
                          </div>
                          <div class="btn pri" style="width:100%;margin-top:14px">▶ Vào học ngay</div>
                        </article>`;
                    })
                    .join('')}

                  <button type="button" class="card card-hover picker-add-card" id="pickerAddTile">
                    <div class="picker-add-ico">➕</div>
                    <strong>Tạo thêm người học mới</strong>
                    <span class="mut" style="font-size:13px">Mỗi người 1 lộ trình & tiến trình riêng</span>
                  </button>
                </div>`
              : `<section class="card picker-empty-card">
                  <div style="font-size:48px;line-height:1">🐼</div>
                  <h3 style="margin:10px 0 6px">Chưa có người học nào trong tài khoản này</h3>
                  <p class="mut" style="max-width:460px;margin:0 auto 16px;font-size:14px">
                    Bấm <b>Tạo thêm người học mới</b> để tạo hồ sơ đầu tiên và chọn lộ trình học phù hợp.
                  </p>
                  <div class="row" style="justify-content:center;gap:10px;flex-wrap:wrap">
                    <button type="button" class="btn pri lg" id="pickerEmptyCreateBtn">+ Tạo người học mới</button>
                    ${ghReady ? '<button type="button" class="btn" id="pickerEmptySyncBtn">🔄 Tải lại từ GitHub DB</button>' : ''}
                  </div>
                </section>`
          }
        </main>
      </div>
    `;

    $('#gateThemeBtn', root).onclick = () => {
      onThemeToggle();
      draw();
    };
    bindGithubDrawer();
    const pickerConnectGh = $('#pickerConnectGhBtn', root);
    if (pickerConnectGh) {
      pickerConnectGh.onclick = () => {
        showGhDrawer = true;
        draw();
      };
    }
    const mobLinkBtn = $('#pickerMobLinkBtn', root);
    if (mobLinkBtn) {
      mobLinkBtn.onclick = async () => {
        const link = buildDeviceSetupLink();
        if (!link) return;
        try {
          await navigator.clipboard.writeText(link);
          toast('📱 Đã sao chép link đồng bộ! Gửi sang điện thoại và mở link đó để tự động tải tất cả người học.');
        } catch {
          prompt('Sao chép link đồng bộ này gửi sang điện thoại:', link);
        }
      };
    }

    const syncBtn = $('#pickerSyncBtn', root);
    if (syncBtn) {
      syncBtn.onclick = async () => {
        syncBtn.disabled = true;
        syncBtn.textContent = '⏳ Đang đồng bộ…';
        try {
          await syncWithGithubNow('both');
          sfx.ok();
          toast('☁️ Đã đồng bộ hồ sơ từ GitHub DB!');
          draw();
        } catch (err) {
          toast('❌ Lỗi đồng bộ: ' + err.message);
          syncBtn.disabled = false;
          syncBtn.textContent = '🔄 Đồng bộ';
        }
      };
    }

    $('#pickerSignOutBtn', root).onclick = async () => {
      await signOutGoogle();
      savedAccounts = await listAccounts().catch(() => []);
      pickerFormMode = null;
      pickerEditLearner = null;
      showLinkGoogleBox = false;
      toast('Đã đăng xuất tài khoản.');
      draw();
    };

    const openLinkBtn = $('#openLinkGoogleBtn', root);
    if (openLinkBtn) {
      openLinkBtn.onclick = () => {
        showLinkGoogleBox = !showLinkGoogleBox;
        draw();
      };
    }
    const closeLinkBtn = $('#closeLinkG', root);
    if (closeLinkBtn) closeLinkBtn.onclick = () => { showLinkGoogleBox = false; draw(); };
    const linkForm = $('#linkGoogleForm', root);
    if (linkForm) {
      linkForm.onsubmit = async (e) => {
        e.preventDefault();
        try {
          await linkGoogleToActiveAccount({ googleEmail: $('#linkGEmail', root).value.trim() });
          showLinkGoogleBox = false;
          sfx.win();
          toast('✅ Đã liên kết tài khoản Google thành công!');
          draw();
        } catch (err) {
          toast('Lỗi: ' + err.message);
        }
      };
    }

    const openCreateForm = () => {
      pickerFormMode = 'create';
      pickerEditLearner = null;
      draw();
      $('#pickerLrFormCard', root)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      $('#pLrName', root)?.focus();
    };
    const topCreateBtn = $('#pickerCreateBtn', root);
    if (topCreateBtn) topCreateBtn.onclick = openCreateForm;
    const addTile = $('#pickerAddTile', root);
    if (addTile) addTile.onclick = openCreateForm;
    const emptyCreateBtn = $('#pickerEmptyCreateBtn', root);
    if (emptyCreateBtn) emptyCreateBtn.onclick = openCreateForm;
    const emptySyncBtn = $('#pickerEmptySyncBtn', root);
    if (emptySyncBtn && syncBtn) emptySyncBtn.onclick = () => syncBtn.click();

    $$('[data-enter-lr]', root).forEach((card) => {
      const enter = async () => {
        await selectLearner(card.dataset.enterLr);
        sfx.ok();
        toast(`Chào mừng ${S.auth.learner?.name}! Bắt đầu học thôi nào 🚀`);
        onComplete();
      };
      card.onclick = (e) => {
        if (e.target.closest('[data-p-edit]') || e.target.closest('[data-p-del]')) return;
        enter();
      };
      card.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          enter();
        }
      };
    });

    $$('[data-p-edit]', root).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        pickerEditLearner = learners.find((x) => x.id === b.dataset.pEdit) || null;
        pickerFormMode = 'edit';
        draw();
        $('#pickerLrFormCard', root)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
    });

    $$('[data-p-del]', root).forEach((b) => {
      b.onclick = async (e) => {
        e.stopPropagation();
        const target = learners.find((x) => x.id === b.dataset.pDel);
        if (!target) return;
        if (!confirm(`Xóa hồ sơ người học "${target.name}" cùng toàn bộ tiến trình của hồ sơ này?`)) return;
        await deleteLearner(target.id);
        toast(`Đã xóa hồ sơ "${target.name}"`);
        draw();
      };
    });

    if (pickerFormMode) bindPickerForm();
  }

  function bindPickerForm() {
    const close = () => {
      pickerFormMode = null;
      pickerEditLearner = null;
      draw();
    };
    const c1 = $('#cancelPickerForm', root);
    const c2 = $('#cancelPickerFormBtn', root);
    if (c1) c1.onclick = close;
    if (c2) c2.onclick = close;

    $$('[data-p-av]', root).forEach((b) => {
      b.onclick = () => {
        $('#pLrAvatar', root).value = b.dataset.pAv;
        $$('[data-p-av]', root).forEach((x) => x.classList.toggle('on', x === b));
      };
    });
    $$('[data-p-col]', root).forEach((b) => {
      b.onclick = () => {
        $('#pLrColor', root).value = b.dataset.pCol;
        $$('[data-p-col]', root).forEach((x) => x.classList.toggle('on', x === b));
      };
    });
    $$('[data-p-rm]', root).forEach((b) => {
      b.onclick = () => {
        const tpl = ROADMAP_TEMPLATES[b.dataset.pRm];
        $('#pLrRoadmap', root).value = tpl.id;
        $('#pLrGoal', root).value = String(tpl.defaultGoal);
        $('#pLrPhrases', root).value = String(tpl.defaultPhrases);
        $('#pLrStart', root).value = String(tpl.defaultStart);
        $$('[data-p-rm]', root).forEach((x) => x.classList.toggle('on', x === b));
      };
    });

    const readPayload = () => {
      const rmId = $('#pLrRoadmap', root).value;
      const tpl = ROADMAP_TEMPLATES[rmId] || ROADMAP_TEMPLATES['fast-hsk12'];
      return {
        name: $('#pLrName', root).value.trim(),
        note: $('#pLrNote', root).value.trim(),
        avatar: $('#pLrAvatar', root).value,
        color: $('#pLrColor', root).value,
        roadmapId: rmId,
        targetHsk: tpl.targetHsk,
        dailyGoal: Number($('#pLrGoal', root).value),
        dailyPhrases: Number($('#pLrPhrases', root).value),
        startLesson: Number($('#pLrStart', root).value),
      };
    };

    const saveListBtn = $('#saveToListOnlyBtn', root);
    if (saveListBtn) {
      saveListBtn.onclick = async () => {
        const payload = readPayload();
        if (!payload.name) {
          $('#pLrName', root)?.reportValidity();
          return;
        }
        try {
          saveListBtn.disabled = true;
          saveListBtn.textContent = '⏳ Đang lưu…';
          const res = await createLearner(payload, false, false);
          pickerFormMode = null;
          pickerEditLearner = null;
          sfx.ok();
          toast(
            res.synced
              ? `☁️ Đã lưu "${payload.name}" lên GitHub DB!`
              : `✅ Đã thêm "${payload.name}" (lưu trên máy này)`
          );
          draw();
        } catch (err) {
          toast('Lỗi: ' + err.message);
          saveListBtn.disabled = false;
          saveListBtn.textContent = '+ Lưu vào danh sách';
        }
      };
    }

    $('#pickerLrForm', root).onsubmit = async (e) => {
      e.preventDefault();
      const payload = readPayload();
      if (!payload.name) return;

      const submitBtn = $('#pickerLrForm button[type="submit"]', root);
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = '⏳ Đang lưu…';
      }
      try {
        if (pickerFormMode === 'edit' && pickerEditLearner) {
          await updateLearner(pickerEditLearner.id, payload);
          sfx.ok();
          toast(`Đã cập nhật hồ sơ "${payload.name}"`);
          pickerFormMode = null;
          pickerEditLearner = null;
          draw();
        } else {
          const res = await createLearner(payload, false, true);
          pickerFormMode = null;
          pickerEditLearner = null;
          sfx.win();
          toast(
            res.synced
              ? `☁️ Đã lưu "${payload.name}" lên GitHub DB! Bắt đầu học thôi.`
              : `🎉 Chào mừng ${payload.name}! Bắt đầu học ngay.`
          );
          onComplete();
        }
      } catch (err) {
        toast('Lỗi: ' + err.message);
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = pickerFormMode === 'edit' ? 'Lưu thay đổi' : '✓ Tạo & Vào học ngay';
        }
      }
    };
  }

  function draw() {
    if (!S.auth.account) {
      renderStage1Auth();
    } else if (!S.auth.learner) {
      renderStage2Picker();
    } else {
      onComplete();
    }
  }

  draw();
}
