/* ==========================================================================
   Tài khoản Google & Quản lý nhiều Người học (#tai-khoan)
   - Đăng nhập bằng Google (hỗ trợ cả Google Identity Services thật + đăng nhập Gmail nhanh cục bộ)
   - 1 tài khoản Google tạo nhiều hồ sơ Người học độc lập
   - Mỗi người học có Lộ trình học, mục tiêu XP/ngày, số mẫu câu/ngày & tiến trình hoàn toàn riêng
   ========================================================================== */
import { S } from '../state.js';
import {
  AVATARS,
  COLORS,
  ROADMAP_TEMPLATES,
  clearActiveLearner,
  createLearner,
  deleteLearner,
  linkGoogleToActiveAccount,
  listAccounts,
  saveGoogleClientId,
  selectLearner,
  signInWithGoogle,
  signOutGoogle,
  syncWithGithubNow,
  updateLearner,
} from '../accounts.js';
import {
  buildDeviceSetupLink,
  clearGithubDbConfig,
  getGithubDbConfig,
  getGithubSyncStatus,
  isGithubDbReady,
  parseDeviceSetupParam,
  saveGithubDbConfig,
  testGithubDb,
} from '../github_db.js';
import { sfx } from '../speech.js';
import { $, $$, esc, toast } from '../ui.js';

const GOOGLE_G_SVG = `<svg viewBox="0 0 24 24" width="18" height="18"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.01c-1.08.72-2.45 1.15-4.05 1.15-3.12 0-5.77-2.11-6.72-4.95H1.29v3.11A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.61H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l3.99-3.11z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l3.99 3.11c.95-2.84 3.6-4.97 6.72-4.97z"/></svg>`;

let gisScriptLoaded = false;

function loadGoogleGis(clientId, containerEl, onCredential) {
  if (!clientId || !containerEl) return;
  const renderBtn = () => {
    if (!window.google?.accounts?.id) return;
    try {
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (resp) => {
          if (resp?.credential) onCredential(resp.credential);
        },
      });
      containerEl.innerHTML = '';
      window.google.accounts.id.renderButton(containerEl, {
        theme: document.documentElement.classList.contains('dark') ? 'filled_black' : 'outline',
        size: 'large',
        width: 300,
        text: 'signin_with',
        locale: 'vi',
      });
    } catch (e) {
      console.warn('GIS init', e);
    }
  };
  if (window.google?.accounts?.id) {
    renderBtn();
    return;
  }
  if (!gisScriptLoaded) {
    gisScriptLoaded = true;
    const sc = document.createElement('script');
    sc.src = 'https://accounts.google.com/gsi/client';
    sc.async = true;
    sc.defer = true;
    sc.onload = renderBtn;
    document.head.appendChild(sc);
  }
}

export async function renderAccounts(app, params = {}) {
  // Handle instant mobile setup link (#tai-khoan?ghsetup=...)
  if (params.ghsetup) {
    const imported = parseDeviceSetupParam(params.ghsetup);
    try { history.replaceState(null, '', '#tai-khoan'); } catch { /* ignore */ }
    if (imported) {
      toast('☁️ Đang kéo dữ liệu từ GitHub Database…');
      try {
        await syncWithGithubNow('pull');
        sfx.win();
        toast(`✅ Đã kết nối GitHub DB (${imported.owner}/${imported.repo})!`);
      } catch (e) {
        toast('⚠️ Đã lưu cấu hình GitHub DB nhưng chưa kéo được dữ liệu: ' + e.message);
      }
    }
  }

  let savedAccounts = [];
  try {
    savedAccounts = await listAccounts();
  } catch {
    savedAccounts = [];
  }

  let formMode = null; // null | 'create' | 'edit'
  let editingLearner = null;

  function renderGithubDbSection() {
    const cfg = getGithubDbConfig();
    const connected = isGithubDbReady();
    const st = getGithubSyncStatus();
    const timeStr = st.lastSyncAt
      ? new Date(st.lastSyncAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      : '';

    return `
      <section class="card" style="margin-top:22px;border-top:4px solid ${connected ? 'var(--success)' : 'var(--info)'}" id="ghDbCard">
        <div class="row-between" style="margin-bottom:10px">
          <div>
            <div class="row" style="gap:8px">
              <h2 style="margin:0">☁️ Cơ sở dữ liệu GitHub (Database của anh)</h2>
              <span class="tag ${connected ? 'hsk1' : 'info'}">
                ${connected ? `● Đã kết nối ${esc(cfg.owner)}/${esc(cfg.repo)}` : 'Chưa kết nối'}
              </span>
            </div>
            <p class="mut" style="font-size:13.5px;margin:4px 0 0">
              Lưu toàn bộ tài khoản Google, hồ sơ nhiều người học và tiến trình (SRS, Streak, Mẫu câu, điểm HSK) trên <b>repo riêng tư GitHub của anh</b> để đồng bộ mọi thiết bị (máy tính, điện thoại, iPad) miễn phí 100%.
            </p>
          </div>
          ${
            connected
              ? `<div class="row" style="gap:6px">
                  <button class="btn sm ok" id="ghSyncNowBtn">🔄 Đồng bộ ngay</button>
                  <button class="btn sm" id="ghCopyMobileLink">📱 Link thiết lập điện thoại</button>
                </div>`
              : ''
          }
        </div>

        ${timeStr ? `<div class="mut" style="font-size:12.5px;margin-bottom:10px">Lần đồng bộ gần nhất: <b>${timeStr}</b>${st.error ? ` · <span style="color:var(--primary)">${esc(st.error)}</span>` : ''}</div>` : ''}

        <form id="ghDbForm" class="stack-v" style="gap:10px">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px">
            <label style="font-size:13px;font-weight:700">GitHub Username *
              <input type="text" id="ghOwner" required value="${esc(cfg.owner)}" placeholder="vd: quanghoai">
            </label>
            <label style="font-size:13px;font-weight:700">Tên Repo Database (Private) *
              <input type="text" id="ghRepo" required value="${esc(cfg.repo)}" placeholder="ninlingo-db">
            </label>
            <label style="font-size:13px;font-weight:700">Branch
              <input type="text" id="ghBranch" value="${esc(cfg.branch)}" placeholder="main">
            </label>
          </div>

          <label style="font-size:13px;font-weight:700">GitHub Fine-grained Personal Access Token (chỉ lưu trong trình duyệt máy này) *
            <input type="password" id="ghToken" value="${esc(cfg.token)}" placeholder="github_pat_… hoặc ghp_…" autocomplete="off">
          </label>

          <div class="row-between">
            <details style="font-size:13px">
              <summary style="cursor:pointer;font-weight:700;color:var(--primary)">❓ Cách tạo GitHub Token trong 30 giây (an toàn, chỉ quyền 1 repo)</summary>
              <ol class="mut" style="margin:8px 0 0;padding-left:20px;line-height:1.6">
                <li>Mở <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener" style="color:var(--primary);font-weight:700">GitHub Fine-grained Tokens →</a></li>
                <li>Đặt tên <code>NinLingo DB</code>, chọn <b>Only select repositories</b> → chọn duy nhất repo riêng tư <code>ninlingo-db</code>.</li>
                <li>Ở mục <b>Repository permissions → Contents</b>, chọn <b>Read and write</b> → bấm <b>Generate token</b> rồi dán vào ô trên.</li>
              </ol>
            </details>

            <div class="row" style="gap:8px">
              ${connected ? '<button type="button" class="btn sm" id="ghDisconnectBtn">Ngắt kết nối</button>' : ''}
              <button type="submit" class="btn pri" id="ghConnectBtn">${connected ? '💾 Cập nhật & Đồng bộ' : '🔗 Kết nối GitHub Database'}</button>
            </div>
          </div>
        </form>
      </section>`;
  }

  function bindGithubDbSection() {
    const form = $('#ghDbForm', app);
    if (!form) return;

    form.onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#ghConnectBtn', app);
      const oldTxt = btn.textContent;
      btn.disabled = true;
      btn.textContent = '⏳ Đang kiểm tra…';
      try {
        const cfg = saveGithubDbConfig({
          owner: $('#ghOwner', app).value,
          repo: $('#ghRepo', app).value,
          branch: $('#ghBranch', app).value || 'main',
          path: 'db/accounts_store.json',
          token: $('#ghToken', app).value,
        });
        const info = await testGithubDb(cfg);
        await syncWithGithubNow('both');
        savedAccounts = await listAccounts().catch(() => []);
        sfx.win();
        toast(`✅ Đã kết nối & đồng bộ GitHub DB (${info.fullName}${info.isPrivate ? ' · Private' : ''})!`);
        draw();
      } catch (err) {
        toast('❌ ' + (err.message || err));
        btn.disabled = false;
        btn.textContent = oldTxt;
      }
    };

    const syncBtn = $('#ghSyncNowBtn', app);
    if (syncBtn) {
      syncBtn.onclick = async () => {
        syncBtn.disabled = true;
        syncBtn.textContent = '⏳ Đang đồng bộ…';
        try {
          await syncWithGithubNow('both');
          savedAccounts = await listAccounts().catch(() => []);
          sfx.ok();
          toast('☁️ Đồng bộ 2 chiều với GitHub Database thành công!');
          draw();
        } catch (err) {
          toast('❌ Lỗi đồng bộ: ' + err.message);
          syncBtn.disabled = false;
          syncBtn.textContent = '🔄 Đồng bộ ngay';
        }
      };
    }

    const mobBtn = $('#ghCopyMobileLink', app);
    if (mobBtn) {
      mobBtn.onclick = async () => {
        const link = buildDeviceSetupLink();
        if (!link) return;
        try {
          await navigator.clipboard.writeText(link);
          toast('📱 Đã sao chép link thiết lập! Gửi riêng cho điện thoại của anh (không chia sẻ công khai).');
        } catch {
          prompt('Sao chép link thiết lập riêng tư này mở trên điện thoại:', link);
        }
      };
    }

    const discBtn = $('#ghDisconnectBtn', app);
    if (discBtn) {
      discBtn.onclick = () => {
        clearGithubDbConfig();
        toast('Đã ngắt kết nối GitHub Database trên trình duyệt này.');
        draw();
      };
    }
  }

  function draw() {
    const acc = S.auth.account;
    const activeLr = S.auth.learner;

    if (!acc) {
      drawSignInView();
      return;
    }

    const learners = acc.learners || [];
    const initials = (acc.name || acc.email || 'G').slice(0, 2).toUpperCase();
    const isGoogleLinked = Boolean(acc.googleLinked || String(acc.authMode || '').startsWith('google'));

    app.innerHTML = `
      <div class="page-head">
        <div>
          <h1>👤 Tài khoản & Hồ sơ Người học</h1>
          <p class="mut">Một tài khoản có thể liên kết Google và tạo nhiều hồ sơ người học khác nhau (ví dụ: Anh Hoài, người thân, con nhỏ…). Mỗi người học có <b>lộ trình học, mục tiêu ngày và tiến trình riêng biệt hoàn toàn</b>.</p>
        </div>
      </div>

      <!-- Account Header -->
      <section class="card" style="margin-bottom:20px">
        <div class="row-between" style="gap:14px">
          <div class="row" style="gap:14px">
            ${
              acc.picture
                ? `<img src="${esc(acc.picture)}" alt="" style="width:52px;height:52px;border-radius:50%;object-fit:cover;border:2px solid var(--border)">`
                : `<div style="width:52px;height:52px;border-radius:50%;background:var(--primary);color:#fff;display:grid;place-items:center;font-weight:800;font-size:20px">${esc(initials)}</div>`
            }
            <div>
              <div class="row" style="gap:8px">
                <strong style="font-size:18px">${esc(acc.name)}</strong>
                ${
                  isGoogleLinked
                    ? `<span class="tag hsk1">${GOOGLE_G_SVG} Đã liên kết Google</span>`
                    : `<button type="button" class="chip sm" id="accLinkGoogleBtn">${GOOGLE_G_SVG} Liên kết tài khoản Google</button>`
                }
              </div>
              <div class="mut" style="font-size:13.5px">${esc(acc.email)}${acc.googleEmail && acc.googleEmail !== acc.email ? ` · Google: ${esc(acc.googleEmail)}` : ''} · ${learners.length} hồ sơ người học</div>
            </div>
          </div>
          <div class="row" style="gap:8px">
            <button class="btn sm" id="backToPickerBtn">🔄 Màn hình chọn người học</button>
            <button class="btn sm pri" id="openCreateLr">+ Tạo người học mới</button>
            <button class="btn sm" id="signOutBtn">🚪 Đăng xuất</button>
          </div>
        </div>
      </section>

      ${formMode ? renderLearnerForm(editingLearner, learners.length === 0) : ''}

      <!-- Learner Profiles Grid -->
      <div class="row-between" style="margin-bottom:12px">
        <h2 style="margin:0">Danh sách người học (${learners.length})</h2>
        <span class="mut" style="font-size:13px">Chạm “Học với hồ sơ này” để chuyển lộ trình & tiến trình ngay lập tức</span>
      </div>

      ${
        learners.length
          ? `<div class="learner-grid">
              ${learners
                .map((lr) => {
                  const isActive = activeLr && activeLr.id === lr.id;
                  const tpl = ROADMAP_TEMPLATES[lr.roadmapId] || ROADMAP_TEMPLATES['fast-hsk12'];
                  const st = lr.stats || { doneLessons: 0, srsCount: 0, phrasesDone: 0, daysCount: 0 };
                  return `
                    <article class="card learner-card ${isActive ? 'active' : ''}" style="--lr-color:${esc(lr.color || '#c83c3c')}">
                      <div class="row-between" style="align-items:flex-start">
                        <div class="row" style="gap:12px">
                          <div class="lr-avatar" style="background:${esc(lr.color || '#c83c3c')}20;border-color:${esc(lr.color || '#c83c3c')}">${esc(lr.avatar || '🐼')}</div>
                          <div>
                            <div class="row" style="gap:6px">
                              <strong style="font-size:18px">${esc(lr.name)}</strong>
                              ${isActive ? '<span class="tag hsk1">✓ Đang học</span>' : ''}
                            </div>
                            <div class="row" style="gap:5px;margin-top:4px">
                              <span class="tag pri">${esc(tpl.shortName)}</span>
                              <span class="tag">${lr.dailyGoal || 100} XP/ngày · ${lr.dailyPhrases || 10} câu/ngày</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      ${lr.note ? `<p class="mut" style="font-size:13px;margin:10px 0 0">${esc(lr.note)}</p>` : ''}

                      <div class="lr-stats">
                        <div><b>${st.doneLessons}</b><span>Bài xong</span></div>
                        <div><b>${st.srsCount}</b><span>Thẻ SRS</span></div>
                        <div><b>${st.phrasesDone}</b><span>Mẫu câu</span></div>
                        <div><b>${st.daysCount}</b><span>Ngày học</span></div>
                      </div>

                      <div class="row-between" style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border)">
                        ${
                          isActive
                            ? '<a class="btn sm ok" href="#home">▶ Tiếp tục học ngay</a>'
                            : `<button class="btn sm pri" data-pick-lr="${esc(lr.id)}">▶ Học với hồ sơ này</button>`
                        }
                        <div class="row" style="gap:6px">
                          <button class="btn sm" data-edit-lr="${esc(lr.id)}">✏️ Lộ trình</button>
                          <button class="btn sm" data-del-lr="${esc(lr.id)}" title="Xóa người học">🗑️</button>
                        </div>
                      </div>
                    </article>`;
                })
                .join('')}

              <button class="card card-hover add-learner-tile" id="addLrTile">
                <div style="font-size:36px">➕</div>
                <strong>Thêm người học mới</strong>
                <span class="mut" style="font-size:13px">Tạo thêm hồ sơ với lộ trình & tiến trình riêng</span>
              </button>
            </div>`
          : `<div class="card" style="text-align:center;padding:34px">
              <div style="font-size:48px">🐼</div>
              <h2>Tạo hồ sơ người học đầu tiên</h2>
              <p class="mut">Tài khoản Google <b>${esc(acc.email)}</b> đã đăng nhập! Hãy tạo người học đầu tiên và chọn lộ trình phù hợp.</p>
              <button class="btn pri lg" id="createFirstLr">+ Tạo người học ngay</button>
            </div>`
      }

      ${renderGithubDbSection()}
    `;

    bindGithubDbSection();

    $('#openCreateLr', app).onclick = () => { formMode = 'create'; editingLearner = null; draw(); };
    $('#backToPickerBtn', app).onclick = () => {
      clearActiveLearner();
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    };
    const linkGBtn = $('#accLinkGoogleBtn', app);
    if (linkGBtn) {
      linkGBtn.onclick = async () => {
        const gMail = prompt('Nhập địa chỉ Gmail muốn liên kết với tài khoản này:', acc.email || '');
        if (!gMail) return;
        try {
          await linkGoogleToActiveAccount({ googleEmail: gMail });
          sfx.win();
          toast('✅ Đã liên kết tài khoản Google thành công!');
          draw();
        } catch (err) {
          toast('Lỗi: ' + err.message);
        }
      };
    }
    const tile = $('#addLrTile', app);
    if (tile) tile.onclick = () => { formMode = 'create'; editingLearner = null; draw(); };
    const firstBtn = $('#createFirstLr', app);
    if (firstBtn) firstBtn.onclick = () => { formMode = 'create'; editingLearner = null; draw(); };

    $('#signOutBtn', app).onclick = async () => {
      await signOutGoogle();
      toast('Đã đăng xuất tài khoản.');
      location.hash = '#login';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    };

    $$('[data-pick-lr]', app).forEach((b) => {
      b.onclick = async () => {
        await selectLearner(b.dataset.pickLr);
        sfx.ok();
        toast(`Đã chuyển sang người học: ${S.auth.learner?.name}`);
        location.hash = '#home';
      };
    });

    $$('[data-edit-lr]', app).forEach((b) => {
      b.onclick = () => {
        editingLearner = learners.find((x) => x.id === b.dataset.editLr) || null;
        formMode = 'edit';
        draw();
        window.scrollTo({ top: 140, behavior: 'smooth' });
      };
    });

    $$('[data-del-lr]', app).forEach((b) => {
      b.onclick = async () => {
        const target = learners.find((x) => x.id === b.dataset.delLr);
        if (!target) return;
        if (!confirm(`Xóa hồ sơ người học "${target.name}" cùng toàn bộ tiến trình học của hồ sơ này?`)) return;
        await deleteLearner(target.id);
        toast(`Đã xóa hồ sơ "${target.name}"`);
        draw();
      };
    });

    if (formMode) bindLearnerForm(learners.length === 0);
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
      <section class="card" style="margin-bottom:22px;border-color:var(--primary);background:var(--bg-subtle)" id="lrFormCard">
        <div class="row-between" style="margin-bottom:14px">
          <h2 style="margin:0">${isEdit ? `✏️ Chỉnh sửa lộ trình — ${esc(lr.name)}` : '✨ Tạo hồ sơ người học mới'}</h2>
          <button class="icon-btn sm" id="cancelLrForm" aria-label="Đóng">✕</button>
        </div>

        <form id="lrForm" class="stack-v">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px">
            <label style="font-size:13.5px;font-weight:700">Tên người học *
              <input type="text" id="lrName" required value="${esc(lr?.name || '')}" placeholder="Ví dụ: Anh Hoài, Bé Minh, Thảo…">
            </label>
            <label style="font-size:13.5px;font-weight:700">Ghi chú mục tiêu (tùy chọn)
              <input type="text" id="lrNote" value="${esc(lr?.note || '')}" placeholder="Ví dụ: Giao tiếp công việc / Thi HSK 2…">
            </label>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px">
            <div>
              <div style="font-size:13px;font-weight:700;margin-bottom:6px">Chọn biểu tượng đại diện:</div>
              <div class="row" style="gap:6px" id="avatarPicker">
                ${AVATARS.map((av) => `<button type="button" class="chip sm ${av === selAvatar ? 'on' : ''}" data-av="${av}" style="font-size:18px;padding:4px 10px">${av}</button>`).join('')}
              </div>
              <input type="hidden" id="lrAvatar" value="${esc(selAvatar)}">
            </div>
            <div>
              <div style="font-size:13px;font-weight:700;margin-bottom:6px">Màu nhận diện:</div>
              <div class="row" style="gap:8px" id="colorPicker">
                ${COLORS.map((c) => `<button type="button" class="color-dot ${c === selColor ? 'on' : ''}" data-col="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}
              </div>
              <input type="hidden" id="lrColor" value="${esc(selColor)}">
            </div>
          </div>

          <div>
            <div style="font-size:13.5px;font-weight:700;margin-bottom:8px">Chọn lộ trình học riêng cho người học này:</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px" id="roadmapPicker">
              ${Object.values(ROADMAP_TEMPLATES)
                .map(
                  (t) => `<button type="button" class="card roadmap-opt ${t.id === selRoadmap ? 'on' : ''}" data-rm="${t.id}" style="text-align:left;cursor:pointer;padding:13px">
                    <div class="row-between">
                      <span class="tag pri">${esc(t.badge)}</span>
                      <span class="mut" style="font-size:12px">${esc(t.weeks)}</span>
                    </div>
                    <strong style="display:block;margin:6px 0 3px;font-size:14.5px">${esc(t.name)}</strong>
                    <small class="mut" style="line-height:1.4;display:block">${esc(t.desc)}</small>
                  </button>`
                )
                .join('')}
            </div>
            <input type="hidden" id="lrRoadmap" value="${esc(selRoadmap)}">
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
            <label style="font-size:13px;font-weight:700">Mục tiêu XP / ngày
              <select id="lrGoal">
                ${[50, 60, 100, 150, 250].map((v) => `<option value="${v}" ${Number(selGoal) === v ? 'selected' : ''}>${v} XP / ngày</option>`).join('')}
              </select>
            </label>
            <label style="font-size:13px;font-weight:700">Mẫu câu mỗi ngày
              <select id="lrPhrases">
                ${[5, 10, 15].map((v) => `<option value="${v}" ${Number(selPhrases) === v ? 'selected' : ''}>${v} câu / ngày</option>`).join('')}
              </select>
            </label>
            <label style="font-size:13px;font-weight:700">Điểm xuất phát bài học
              <select id="lrStart">
                <option value="0" ${Number(selStart) === 0 ? 'selected' : ''}>Từ đầu · Phát âm Pinyin</option>
                <option value="1" ${Number(selStart) === 1 ? 'selected' : ''}>Bài 1 · HSK 1 (你好)</option>
                <option value="7" ${Number(selStart) === 7 ? 'selected' : ''}>Bài 7 · Giữa HSK 1</option>
                <option value="14" ${Number(selStart) === 14 ? 'selected' : ''}>Bài 14 · Bắt đầu HSK 2</option>
              </select>
            </label>
          </div>

          ${
            !isEdit && isFirstLearner
              ? `<label class="row" style="gap:8px;cursor:pointer;font-size:13.5px;font-weight:600">
                  <input type="checkbox" id="lrInherit" checked style="width:18px;height:18px">
                  <span>Kế thừa toàn bộ tiến độ học hiện đang có trên máy này vào hồ sơ đầu tiên</span>
                </label>`
              : ''
          }

          <div class="row" style="justify-content:flex-end;margin-top:4px">
            <button type="button" class="btn" id="cancelLrBtn">Hủy</button>
            <button type="submit" class="btn pri">${isEdit ? 'Lưu thay đổi' : '✓ Tạo người học & Bắt đầu học'}</button>
          </div>
        </form>
      </section>`;
  }

  function bindLearnerForm(isFirstLearner) {
    $('#cancelLrForm', app).onclick = () => { formMode = null; draw(); };
    $('#cancelLrBtn', app).onclick = () => { formMode = null; draw(); };

    $$('[data-av]', app).forEach((b) => {
      b.onclick = () => {
        $('#lrAvatar', app).value = b.dataset.av;
        $$('[data-av]', app).forEach((x) => x.classList.toggle('on', x === b));
      };
    });
    $$('[data-col]', app).forEach((b) => {
      b.onclick = () => {
        $('#lrColor', app).value = b.dataset.col;
        $$('[data-col]', app).forEach((x) => x.classList.toggle('on', x === b));
      };
    });
    $$('[data-rm]', app).forEach((b) => {
      b.onclick = () => {
        const tpl = ROADMAP_TEMPLATES[b.dataset.rm];
        $('#lrRoadmap', app).value = tpl.id;
        $('#lrGoal', app).value = String(tpl.defaultGoal);
        $('#lrPhrases', app).value = String(tpl.defaultPhrases);
        $('#lrStart', app).value = String(tpl.defaultStart);
        $$('[data-rm]', app).forEach((x) => x.classList.toggle('on', x === b));
      };
    });

    $('#lrForm', app).onsubmit = async (e) => {
      e.preventDefault();
      const rmId = $('#lrRoadmap', app).value;
      const tpl = ROADMAP_TEMPLATES[rmId] || ROADMAP_TEMPLATES['fast-hsk12'];
      const payload = {
        name: $('#lrName', app).value.trim(),
        note: $('#lrNote', app).value.trim(),
        avatar: $('#lrAvatar', app).value,
        color: $('#lrColor', app).value,
        roadmapId: rmId,
        targetHsk: tpl.targetHsk,
        dailyGoal: Number($('#lrGoal', app).value),
        dailyPhrases: Number($('#lrPhrases', app).value),
        startLesson: Number($('#lrStart', app).value),
      };
      if (!payload.name) return;

      try {
        if (formMode === 'edit' && editingLearner) {
          await updateLearner(editingLearner.id, payload);
          sfx.ok();
          toast(`Đã cập nhật lộ trình cho ${payload.name}`);
        } else {
          const inherit = Boolean(isFirstLearner && $('#lrInherit', app)?.checked);
          await createLearner(payload, inherit);
          sfx.win();
          toast(`🎉 Đã tạo người học "${payload.name}"!`);
        }
        formMode = null;
        editingLearner = null;
        draw();
      } catch (err) {
        toast('Lỗi: ' + err.message);
      }
    };
  }

  function drawSignInView() {
    const clientId = S.caps.googleClientId || '';
    app.innerHTML = `
      <div class="page-head">
        <div>
          <h1>🔐 Đăng nhập Tài khoản Google</h1>
          <p class="mut">Đăng nhập bằng tài khoản Google để tạo và quản lý <b>nhiều hồ sơ người học</b> trên cùng một tài khoản — mỗi người có lộ trình và tiến trình học riêng biệt.</p>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:18px;align-items:start">
        <section class="card stack-v">
          <div class="row" style="gap:10px">
            ${GOOGLE_G_SVG}
            <h2 style="margin:0">Đăng nhập bằng Google</h2>
          </div>

          ${
            clientId
              ? `<div>
                   <p class="mut" style="font-size:13.5px">Bấm nút Google chính thức bên dưới để đăng nhập:</p>
                   <div id="gisBtnSlot" style="min-height:44px"></div>
                 </div>
                 <div style="text-align:center;color:var(--muted-fg);font-size:12.5px">— hoặc đăng nhập nhanh bằng email Google cục bộ —</div>`
              : `<p class="mut" style="font-size:13.5px;margin:0">Nhập địa chỉ Gmail của anh để tạo kho hồ sơ người học ngay lập tức (lưu thẳng trong thư mục Google Drive của máy). Anh cũng có thể gắn Google OAuth Client ID thật ở mục bên phải.</p>`
          }

          <form id="googleLocalForm" class="stack-v">
            <label style="font-size:13.5px;font-weight:700">Email Google (Gmail) *
              <input type="email" id="gEmail" required placeholder="vd: quanghoai@gmail.com" autocomplete="email">
            </label>
            <label style="font-size:13.5px;font-weight:700">Tên chủ tài khoản
              <input type="text" id="gName" placeholder="vd: Nguyễn Quang Hoài">
            </label>
            <button type="submit" class="btn pri lg">${GOOGLE_G_SVG} Tiếp tục với tài khoản Google</button>
          </form>

          ${
            savedAccounts.length
              ? `<div style="padding-top:12px;border-top:1px solid var(--border)">
                  <div style="font-size:13px;font-weight:700;margin-bottom:8px;color:var(--muted-fg)">Tài khoản Google đã dùng trên máy này:</div>
                  <div class="stack-v" style="gap:8px">
                    ${savedAccounts
                      .map(
                        (a) => `<button class="pl-item" data-quick-acc="${esc(a.email)}" data-quick-name="${esc(a.name)}">
                          <span class="pl-num" style="background:var(--primary);color:#fff;border:0">${esc((a.name || a.email).slice(0, 1).toUpperCase())}</span>
                          <span style="flex:1;text-align:left;min-width:0">
                            <strong style="display:block">${esc(a.name)}</strong>
                            <small class="mut">${esc(a.email)} · ${a.learnerCount} người học</small>
                          </span>
                          <span class="tag pri">Vào ngay →</span>
                        </button>`
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
        </section>

        <section class="card stack-v">
          <h3 style="margin:0">✨ 1 Tài khoản Google — Nhiều người học</h3>
          <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:8px;font-size:14px">
            <li><b>Tách biệt hoàn toàn:</b> Mỗi người học có Streak, XP ngày, bộ thẻ SRS, mẫu câu đã thuộc, điểm thi HSK và kỷ lục game riêng.</li>
            <li><b>Lộ trình riêng cho từng người:</b> Người mới bắt đầu chọn <i>Nhập môn HSK 1 (5 câu/ngày)</i>, người học nhanh chọn <i>Cấp tốc HSK 1–2</i> hoặc <i>Trung cấp HSK 2–4</i>.</li>
            <li><b>Lưu bền vững:</b> Toàn bộ hồ sơ lưu trong tệp <code>data/accounts_store.json</code> nằm ngay trong thư mục Google Drive của anh.</li>
          </ul>

          <details style="border-top:1px solid var(--border);padding-top:12px">
            <summary style="cursor:pointer;font-weight:700;font-size:13.5px">⚙️ Cấu hình Google OAuth Client ID thật (tùy chọn)</summary>
            <p class="mut" style="font-size:12.5px;margin-top:8px">Nếu anh muốn dùng nút <b>Sign in with Google</b> xác thực trực tiếp với Google Cloud: tạo OAuth 2.0 Web Client ID (thêm Authorized Origin <code>https://&lt;github-user&gt;.github.io</code> và <code>http://127.0.0.1:8765</code>) rồi dán vào đây:</p>
            <div class="row" style="gap:8px;margin-top:8px">
              <input type="text" id="gClientIdIn" value="${esc(clientId)}" placeholder="xxxx.apps.googleusercontent.com" style="flex:1;font-size:13.5px">
              <button type="button" class="btn sm pri" id="saveGClientBtn">Lưu</button>
            </div>
          </details>
        </section>
      </div>

      ${renderGithubDbSection()}
    `;

    bindGithubDbSection();

    if (clientId) {
      loadGoogleGis(clientId, $('#gisBtnSlot', app), async (credential) => {
        try {
          await signInWithGoogle({ credential });
          sfx.win();
          toast(`Đã đăng nhập Google: ${S.auth.account.email}`);
          draw();
        } catch (err) {
          toast('Lỗi Google Sign-In: ' + err.message);
        }
      });
    }

    $('#googleLocalForm', app).onsubmit = async (e) => {
      e.preventDefault();
      const email = $('#gEmail', app).value.trim();
      const name = $('#gName', app).value.trim();
      try {
        await signInWithGoogle({ email, name });
        sfx.win();
        toast(`Đã đăng nhập Google: ${S.auth.account.email}`);
        if ((S.auth.account.learners || []).length === 0) {
          formMode = 'create';
        }
        draw();
      } catch (err) {
        toast('Lỗi: ' + err.message);
      }
    };

    $$('[data-quick-acc]', app).forEach((b) => {
      b.onclick = async () => {
        await signInWithGoogle({ email: b.dataset.quickAcc, name: b.dataset.quickName });
        sfx.ok();
        toast(`Chào mừng trở lại, ${S.auth.account.name}!`);
        draw();
      };
    });

    $('#saveGClientBtn', app).onclick = async () => {
      const val = $('#gClientIdIn', app).value.trim();
      await saveGoogleClientId(val);
      toast(val ? 'Đã lưu Google OAuth Client ID!' : 'Đã xóa Client ID (dùng đăng nhập nhanh)');
      draw();
    };
  }

  draw();
}
