/* ==========================================================================
   Quản lý Tài khoản & Hồ sơ Người học (#tai-khoan)
   - Tài khoản gắn chặt bằng Email (hỗ trợ liên kết Google)
   - Đồng bộ tự động 100% giữa máy tính & điện thoại qua Cloudflare -> GitHub DB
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
  selectLearner,
  signOutGoogle,
  syncNow,
  updateLearner,
} from '../accounts.js';
import { getCloudSyncStatus } from '../cloud_api.js';
import { sfx } from '../speech.js';
import { $, $$, esc, toast } from '../ui.js';

const GOOGLE_G_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.01c-1.08.72-2.45 1.15-4.05 1.15-3.12 0-5.77-2.11-6.72-4.95H1.29v3.11A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.61H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l3.99-3.11z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l3.99 3.11c.95-2.84 3.6-4.97 6.72-4.97z"/></svg>`;

export async function renderAccounts(app) {
  let formMode = null; // null | 'create' | 'edit'
  let editingLearner = null;

  function renderCloudStatusCard(acc) {
    const st = getCloudSyncStatus();
    const timeStr = st.lastSyncAt
      ? new Date(st.lastSyncAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      : '';

    return `
      <section class="card" style="margin-top:22px;border-top:4px solid var(--success)" id="cloudSyncCard">
        <div class="row-between" style="gap:12px;flex-wrap:wrap">
          <div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              <h2 style="margin:0">☁️ Đồng bộ dữ liệu tự động</h2>
              <span class="tag hsk1">● Đang hoạt động</span>
            </div>
            <p class="mut" style="font-size:13.5px;margin:6px 0 0;line-height:1.55">
              Toàn bộ danh sách người học và tiến trình (XP, Streak, thẻ SRS, 300 mẫu câu, điểm thi HSK) gắn với tài khoản <b>${esc(acc.email)}</b> được tự động lưu và đồng bộ giữa <b>máy tính và điện thoại</b>. Chỉ cần đăng nhập đúng email này trên thiết bị khác — không cần cấu hình thêm.
            </p>
            ${
              timeStr
                ? `<div class="mut" style="font-size:12.5px;margin-top:6px">Lần đồng bộ gần nhất: <b>${timeStr}</b>${st.error ? ` · <span style="color:var(--primary)">${esc(st.error)}</span>` : ''}</div>`
                : ''
            }
          </div>
          <button class="btn sm ok" id="cloudSyncNowBtn">🔄 Đồng bộ ngay</button>
        </div>
      </section>
    `;
  }

  function renderLearnerForm(lr) {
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
          <h2 style="margin:0">${isEdit ? `✏️ Chỉnh sửa lộ trình — ${esc(lr.name)}` : '✨ Tạo thêm người học mới'}</h2>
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

          <div class="row" style="justify-content:flex-end;margin-top:4px">
            <button type="button" class="btn" id="cancelLrBtn">Hủy</button>
            <button type="submit" class="btn pri">${isEdit ? 'Lưu thay đổi' : '✓ Tạo người học & Bắt đầu học'}</button>
          </div>
        </form>
      </section>
    `;
  }

  function bindLearnerForm() {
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

      const btn = $('#lrForm button[type="submit"]', app);
      btn.disabled = true;
      btn.textContent = '⏳ Đang lưu…';
      try {
        if (formMode === 'edit' && editingLearner) {
          await updateLearner(editingLearner.id, payload);
          sfx.ok();
          toast(`☁️ Đã cập nhật lộ trình cho ${payload.name}`);
        } else {
          await createLearner(payload, false, true);
          sfx.win();
          toast(`☁️ Đã tạo & đồng bộ người học "${payload.name}"!`);
        }
        formMode = null;
        editingLearner = null;
        draw();
      } catch (err) {
        toast('Lỗi: ' + err.message);
        btn.disabled = false;
        btn.textContent = formMode === 'edit' ? 'Lưu thay đổi' : '✓ Tạo người học & Bắt đầu học';
      }
    };
  }

  function draw() {
    const acc = S.auth.account;
    const activeLr = S.auth.learner;
    if (!acc) {
      location.hash = '#login';
      return;
    }

    const learners = acc.learners || [];
    const initials = (acc.email || 'U').slice(0, 1).toUpperCase();
    const isGoogleLinked = Boolean(acc.googleLinked || String(acc.authMode || '').startsWith('google'));

    app.innerHTML = `
      <div class="page-head">
        <div>
          <h1>👤 Tài khoản & Hồ sơ Người học</h1>
          <p class="mut">Tài khoản là địa chỉ email; tất cả hồ sơ người học đều gắn liền với email này và tự động đồng bộ trên mọi thiết bị.</p>
        </div>
      </div>

      <!-- Account Header -->
      <section class="card" style="margin-bottom:20px">
        <div class="row-between" style="gap:14px;flex-wrap:wrap">
          <div class="row" style="gap:14px">
            ${
              acc.picture
                ? `<img src="${esc(acc.picture)}" alt="" style="width:52px;height:52px;border-radius:50%;object-fit:cover;border:2px solid var(--border)">`
                : `<div style="width:52px;height:52px;border-radius:50%;background:var(--primary);color:#fff;display:grid;place-items:center;font-weight:800;font-size:20px">${esc(initials)}</div>`
            }
            <div>
              <div class="row" style="gap:8px;flex-wrap:wrap">
                <strong style="font-size:17px;word-break:break-all">${esc(acc.email)}</strong>
                ${
                  isGoogleLinked
                    ? `<span class="tag hsk1">${GOOGLE_G_SVG} Đã liên kết Google</span>`
                    : `<button type="button" class="chip sm" id="accLinkGoogleBtn">${GOOGLE_G_SVG} Liên kết tài khoản Google</button>`
                }
              </div>
              <div class="mut" style="font-size:13.5px">${learners.length} hồ sơ người học gắn với email này${acc.googleEmail && acc.googleEmail !== acc.email ? ` · Google: ${esc(acc.googleEmail)}` : ''}</div>
            </div>
          </div>
          <div class="row" style="gap:8px;flex-wrap:wrap">
            <button class="btn sm" id="backToPickerBtn">🔄 Màn hình chọn người học</button>
            <button class="btn sm pri" id="openCreateLr">+ Tạo người học mới</button>
            <button class="btn sm" id="signOutBtn">🚪 Đăng xuất</button>
          </div>
        </div>
      </section>

      ${formMode ? renderLearnerForm(editingLearner) : ''}

      <!-- Learner Profiles Grid -->
      <div class="row-between" style="margin-bottom:12px">
        <h2 style="margin:0">Danh sách người học (${learners.length})</h2>
        <span class="mut" style="font-size:13px">Chạm “Học với hồ sơ này” để chuyển lộ trình & tiến trình ngay lập tức</span>
      </div>

      <div class="learner-grid">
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
      </div>

      ${renderCloudStatusCard(acc)}
    `;

    $('#openCreateLr', app).onclick = () => { formMode = 'create'; editingLearner = null; draw(); };
    $('#addLrTile', app).onclick = () => { formMode = 'create'; editingLearner = null; draw(); };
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

    $('#signOutBtn', app).onclick = async () => {
      await signOutGoogle();
      toast('Đã đăng xuất tài khoản.');
      location.hash = '#login';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    };

    $('#cloudSyncNowBtn', app).onclick = async () => {
      const btn = $('#cloudSyncNowBtn', app);
      btn.disabled = true;
      btn.textContent = '⏳ Đang đồng bộ…';
      try {
        await syncNow();
        sfx.ok();
        toast('☁️ Đã đồng bộ dữ liệu mới nhất!');
        draw();
      } catch (err) {
        toast('❌ Lỗi đồng bộ: ' + err.message);
        btn.disabled = false;
        btn.textContent = '🔄 Đồng bộ ngay';
      }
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
        try {
          await deleteLearner(target.id);
          toast(`Đã xóa hồ sơ "${target.name}"`);
          if (!S.auth.learner) {
            window.dispatchEvent(new HashChangeEvent('hashchange'));
          } else {
            draw();
          }
        } catch (err) {
          toast('Lỗi: ' + err.message);
        }
      };
    });

    if (formMode) bindLearnerForm();
  }

  draw();
}
