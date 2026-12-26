/* ==========================================================================
   Shared UI Utilities, Icons, Text Normalization, Modals & Word Popover
   ========================================================================== */
import { S, save, srsAdd, getTodayXp, lessonName } from './state.js';
import { say, sfx } from './speech.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function stripPinyin(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ü/gi, 'v')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function stripHanzi(s) {
  return String(s || '').replace(/[^\u4e00-\u9fff0-9]/g, '');
}

export function stripVi(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

export const SPK_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>';

export function sayBtn(text, label = '', small = false) {
  return `<button class="say ${small ? 'sm' : ''}" data-say="${esc(text)}" aria-label="Nghe ${esc(label || text)}" title="Nghe phát âm">${SPK_SVG}</button>`;
}

export const ICONS = {
  home: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 10v10h14V10"/></svg>',
  phrase: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/></svg>',
  map: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/></svg>',
  pinyin: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18h16M7 14c2-6 8-6 10 0"/><path d="M9 6h6"/></svg>',
  radical: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  headphones: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>',
  mic: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/></svg>',
  cards: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="14" height="14" rx="2.5"/><path d="M7 3h11a3 3 0 0 1 3 3v11"/></svg>',
  book: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  pen: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  exam: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  story: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
  game: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4M15 11h.01M18 13h.01"/></svg>',
  audio: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
  search: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  user: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  collapse: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/></svg>',
};

export function hydrateIcons(root = document) {
  $$('[data-ico]', root).forEach((el) => {
    const svg = ICONS[el.dataset.ico];
    if (svg) el.innerHTML = svg;
  });
}

export function toast(msg) {
  const stack = $('#toastStack');
  if (!stack) return;
  while (stack.children.length >= 2) stack.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  stack.append(el);
  setTimeout(() => el.remove(), 2500);
}

export function celebrateXp(res, xpAdded) {
  if (res?.hitGoal) {
    sfx.win();
    toast(`🎉 Đạt mục tiêu hôm nay (${S.settings.dailyGoal} XP)! Tuyệt vời!`);
  } else if (xpAdded) {
    toast(`+${xpAdded} XP`);
  }
}

export function wordCardHtml(w) {
  const inSrs = Boolean(S.srs[w.id]);
  const lvTag =
    w.l === 'mine'
      ? '<span class="tag purple">Của tôi</span>'
      : String(w.l).startsWith('hsk30-')
      ? `<span class="tag ${w.lv <= 2 ? 'hsk' + w.lv : 'info'}">HSK 3.0 · Cấp ${w.lv}</span>`
      : w.l === 0
      ? '<span class="tag">Nhập môn</span>'
      : w.l <= 13
      ? `<span class="tag hsk1">HSK 1 · B${w.l}</span>`
      : `<span class="tag hsk2">HSK 2 · B${w.l}</span>`;

  return `
    <article class="word-card">
      <div class="top">
        <div>
          <div class="row" style="gap:6px;margin-bottom:4px">${lvTag}${inSrs ? '<span class="tag pri">SRS</span>' : ''}</div>
          <div class="han">${esc(w.hz)}</div>
          <div class="py">${esc(w.py)}</div>
        </div>
        <div class="row" style="gap:6px">
          ${sayBtn(w.hz)}
          ${!inSrs ? `<button class="icon-btn sm" data-add-srs="${esc(w.id)}" title="Thêm vào thẻ ôn SRS">+</button>` : ''}
        </div>
      </div>
      <div class="vi">${esc(w.vi)}</div>
      ${w.hv ? `<div class="hv">Hán Việt: ${esc(w.hv)}</div>` : ''}
      ${
        (w.ex && w.ex.length) || (w.rad && w.rad.length)
          ? `<details>
              <summary>Ví dụ${w.rad && w.rad.length ? ' · bộ thủ' : ''}</summary>
              ${(w.ex || [])
                .map(
                  (e) => `<div class="ex-line">${sayBtn(e[0], '', true)}<div><div class="zh">${esc(e[0])}</div><div class="p">${esc(e[1])}</div>${e[2] ? `<div class="v">${esc(e[2])}</div>` : ''}</div></div>`
                )
                .join('')}
              ${
                w.rad && w.rad.length
                  ? `<div class="rad-chips">${w.rad.map((r) => `<span>${esc(r)}</span>`).join('')}</div>`
                  : ''
              }
            </details>`
          : ''
      }
    </article>`;
}

/* ---------- Quick Dictionary Modal ---------- */
export function openDictModal(initialQuery = '') {
  const modal = $('#dictModal');
  const input = $('#dictInput');
  modal.hidden = false;
  input.value = initialQuery;
  renderDictResults(initialQuery);
  setTimeout(() => input.focus(), 30);
}

export function closeDictModal() {
  $('#dictModal').hidden = true;
}

const TONE_NUM_MAP = {
  ā:'a1',á:'a2',ǎ:'a3',à:'a4', ē:'e1',é:'e2',ě:'e3',è:'e4',
  ī:'i1',í:'i2',ǐ:'i3',ì:'i4', ō:'o1',ó:'o2',ǒ:'o3',ò:'o4',
  ū:'u1',ú:'u2',ǔ:'u3',ù:'u4', ǖ:'v1',ǘ:'v2',ǚ:'v3',ǜ:'v4', ü:'v',
};
function pyNumericCompact(py) {
  return String(py || '').split(/[\s'’/]+/).filter(Boolean).map((syl) => {
    let t = 5, o = '';
    for (const c of syl.toLowerCase()) {
      if (TONE_NUM_MAP[c]) { o += TONE_NUM_MAP[c][0]; if (TONE_NUM_MAP[c][1]) t = Number(TONE_NUM_MAP[c][1]); }
      else if (/[a-z]/.test(c)) o += c;
    }
    return o ? o + t : '';
  }).join('');
}

function renderDictResults(raw) {
  const res = $('#dictResults');
  const pool = S.allDict.length ? S.allDict : S.vocab;
  const q = raw.trim();
  if (!q) {
    const sample = pool.slice(0, 12);
    res.innerHTML = `<p class="mut" style="font-size:13px">Tra ưu tiên theo <b>Pinyin không dấu</b> (<code>xuexi</code>) hoặc <b>số thanh</b> (<code>ma3</code>, <code>shi4</code>) trong <b>${pool.length.toLocaleString('vi-VN')} từ HSK 1–4</b>.</p>` +
      sample.map(dictRowHtml).join('');
    return;
  }
  const hasToneNum = /[a-z]+[1-5]/i.test(q);
  const qNum = q.toLowerCase().replace(/[^a-z1-5]/g, '');
  const py = stripPinyin(q);
  const vi = stripVi(q);
  const hits = pool
    .filter((w) => {
      if (hasToneNum) return pyNumericCompact(w.py).includes(qNum);
      return (
        (py && stripPinyin(w.py).includes(py)) ||
        w.hz.includes(q) ||
        (w.tr && w.tr.includes(q)) ||
        stripVi(w.vi).includes(vi) ||
        stripVi(w.hv || '').includes(vi)
      );
    })
    .sort((a, b) => {
      const aEx = (hasToneNum ? pyNumericCompact(a.py) === qNum : stripPinyin(a.py) === py) ? 0 : 1;
      const bEx = (hasToneNum ? pyNumericCompact(b.py) === qNum : stripPinyin(b.py) === py) ? 0 : 1;
      return aEx - bEx || stripPinyin(a.py).length - stripPinyin(b.py).length;
    })
    .slice(0, 60);

  res.innerHTML = hits.length
    ? hits.map(dictRowHtml).join('')
    : `<p class="mut" style="padding:18px;text-align:center">Không tìm thấy “${esc(q)}” trong kho từ.</p>`;
}

function dictRowHtml(w) {
  const inSrs = Boolean(S.srs[w.id]);
  const src =
    w.l === 'mine'
      ? 'Của tôi'
      : String(w.l).startsWith('hsk30-')
      ? `HSK 3.0 · Cấp ${w.lv}`
      : w.l === 0
      ? 'Phát âm'
      : `Bài ${w.l}`;
  return `
    <div class="dict-row">
      <div style="flex:1;min-width:0">
        <div class="row" style="gap:8px">
          <span class="py" style="font-size:17px">${esc(w.py)}</span>
          <span class="han" style="font-size:23px">${esc(w.hz)}</span>
          ${w.tr ? `<span class="mut" style="font-size:13.5px">(${esc(w.tr)})</span>` : ''}
          <span class="tag">${src}</span>
        </div>
        <div style="font-weight:600;margin-top:2px">${esc(w.vi)} ${w.hv ? `<span class="hv">(${esc(w.hv)})</span>` : ''}</div>
      </div>
      <div class="row" style="gap:6px;flex:none">
        ${sayBtn(w.hz, '', true)}
        <button class="btn sm ${inSrs ? '' : 'pri'}" data-add-srs="${esc(w.id)}" ${inSrs ? 'disabled' : ''}>
          ${inSrs ? '✓ SRS' : '+ SRS'}
        </button>
      </div>
    </div>`;
}

/* ---------- Daily Goal Modal ---------- */
export function openGoalModal() {
  const modal = $('#goalModal');
  const body = $('#goalBody');
  const cur = S.settings.dailyGoal || 100;
  const presets = [
    [50, 'Nhẹ nhàng', '15 phút / ngày · Duy trì thói quen'],
    [100, 'Tiêu chuẩn (Khuyên dùng)', '30–45 phút / ngày · Tiến độ 12 tuần'],
    [150, 'Tăng tốc', '60 phút / ngày · Bứt tốc HSK1 → HSK2'],
    [250, 'Chuyên sâu', '90 phút / ngày · Luyện thi cấp tốc'],
  ];
  body.innerHTML = `
    <p class="mut">Hôm nay anh đã đạt <b>${getTodayXp()} XP</b>. Chọn mục tiêu mỗi ngày:</p>
    <div class="stack-v" style="margin-top:12px">
      ${presets
        .map(
          ([xp, name, desc]) => `
        <button class="card card-hover" data-set-goal="${xp}" style="text-align:left;cursor:pointer;${cur === xp ? 'border-color:var(--primary);background:var(--primary-soft)' : ''}">
          <div class="row-between">
            <strong>${name}</strong>
            <span class="tag pri">${xp} XP / ngày</span>
          </div>
          <small class="mut">${desc}</small>
        </button>`
        )
        .join('')}
    </div>`;
  $$('[data-set-goal]', body).forEach((b) => {
    b.onclick = () => {
      S.settings.dailyGoal = Number(b.dataset.setGoal);
      save();
      modal.hidden = true;
      toast(`Đã đặt mục tiêu ${S.settings.dailyGoal} XP / ngày`);
    };
  });
  modal.hidden = false;
}

/* ---------- Tap-to-lookup Word Popover ---------- */
export function lookupWord(token) {
  const clean = token.trim();
  if (!clean) return null;
  if (S.byHz[clean]) return S.byHz[clean];
  const pool = S.allDict.length ? S.allDict : S.vocab;
  const found = pool.find((w) => w.hz === clean || w.hz.split(/[ /（(]/)[0] === clean);
  if (found) return found;
  if (clean.length > 1) {
    return pool.find((w) => w.hz.includes(clean)) || pool.find((w) => clean.includes(w.hz) && w.hz.length >= 1);
  }
  return pool.find((w) => w.hz.includes(clean)) || null;
}

export function showWordPopover(anchorEl, token) {
  const pop = $('#wordPopover');
  const w = lookupWord(token);
  const rect = anchorEl.getBoundingClientRect();

  say(token);

  if (w) {
    const inSrs = Boolean(S.srs[w.id]);
    pop.innerHTML = `
      <div class="row-between" style="margin-bottom:6px">
        <div class="row" style="gap:8px">
          <span class="han" style="font-size:28px">${esc(w.hz)}</span>
          <div>
            <div class="py">${esc(w.py)}</div>
            ${w.hv ? `<div class="hv">${esc(w.hv)}</div>` : ''}
          </div>
        </div>
        <button class="icon-btn sm" id="closePopBtn" aria-label="Đóng">✕</button>
      </div>
      <div style="font-weight:700;margin-bottom:8px">${esc(w.vi)}</div>
      <div class="row-between">
        <span class="tag">${w.l === 'mine' ? 'Từ của tôi' : String(w.l).startsWith('hsk30-') ? `HSK 3.0 · Cấp ${w.lv}` : w.l === 0 ? 'Phát âm' : `Bài ${w.l} · ${lessonName(w.l).zh}`}</span>
        <div class="row" style="gap:6px">
          ${sayBtn(w.hz, '', true)}
          <button class="btn sm ${inSrs ? '' : 'pri'}" id="popAddSrs" ${inSrs ? 'disabled' : ''}>${inSrs ? '✓ Đã lưu' : '+ Lưu SRS'}</button>
        </div>
      </div>`;
    const addBtn = $('#popAddSrs', pop);
    if (addBtn && !inSrs) {
      addBtn.onclick = () => {
        srsAdd([w.id]);
        addBtn.disabled = true;
        addBtn.textContent = '✓ Đã lưu';
        toast(`Đã thêm "${w.hz}" vào thẻ ôn SRS`);
      };
    }
  } else {
    pop.innerHTML = `
      <div class="row-between">
        <span class="han" style="font-size:28px">${esc(token)}</span>
        <button class="icon-btn sm" id="closePopBtn" aria-label="Đóng">✕</button>
      </div>
      <p class="mut" style="font-size:13px;margin:6px 0 10px">Từ này chưa nằm trong 518 từ HSK1–2. Anh có thể nghe phát âm hoặc lưu vào từ của tôi.</p>
      <div class="row">
        ${sayBtn(token, '', true)}
        <button class="btn sm pri" id="popOpenDict">Tìm trong từ điển</button>
      </div>`;
    $('#popOpenDict', pop).onclick = () => {
      pop.hidden = true;
      openDictModal(token);
    };
  }

  pop.hidden = false;
  const pw = pop.offsetWidth || 300;
  const ph = pop.offsetHeight || 160;
  let left = rect.left + rect.width / 2 - pw / 2;
  left = Math.max(12, Math.min(window.innerWidth - pw - 12, left));
  let top = rect.bottom + 8;
  if (top + ph > window.innerHeight - 16) top = Math.max(12, rect.top - ph - 8);
  pop.style.left = left + 'px';
  pop.style.top = top + 'px';

  $('#closePopBtn', pop).onclick = () => { pop.hidden = true; };
}

export function initGlobalModals() {
  const dictModal = $('#dictModal');
  const dictInput = $('#dictInput');
  $('#openDictBtn').onclick = () => openDictModal('');
  $('#closeDictBtn').onclick = closeDictModal;
  const fullLink = $('#openFullDictLink');
  if (fullLink) fullLink.onclick = () => closeDictModal();
  dictModal.onclick = (e) => { if (e.target === dictModal) closeDictModal(); };
  dictInput.oninput = () => renderDictResults(dictInput.value);

  const goalModal = $('#goalModal');
  $('#hudXp').onclick = openGoalModal;
  $('#closeGoalBtn').onclick = () => { goalModal.hidden = true; };
  goalModal.onclick = (e) => { if (e.target === goalModal) goalModal.hidden = true; };

  // Global click handlers (say, add-srs, close popover)
  document.addEventListener('click', (e) => {
    const sayEl = e.target.closest('[data-say]');
    if (sayEl) {
      e.preventDefault();
      e.stopPropagation();
      say(sayEl.dataset.say, sayEl.dataset.rate ? Number(sayEl.dataset.rate) : null);
      return;
    }
    const addEl = e.target.closest('[data-add-srs]');
    if (addEl) {
      e.preventDefault();
      e.stopPropagation();
      const id = addEl.dataset.addSrs;
      const added = srsAdd([id]);
      if (added) {
        sfx.ok();
        toast('Đã thêm vào kho ôn tập SRS');
        addEl.disabled = true;
        addEl.textContent = '✓ SRS';
      }
      return;
    }
    const pop = $('#wordPopover');
    if (!pop.hidden && !e.target.closest('#wordPopover') && !e.target.closest('.stoken')) {
      pop.hidden = true;
    }
  });

  // Global shortcuts
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      if (document.body.classList.contains('gate-mode')) return;
      e.preventDefault();
      if (dictModal.hidden) openDictModal('');
      else closeDictModal();
    } else if (e.key === 'Escape') {
      dictModal.hidden = true;
      goalModal.hidden = true;
      $('#wordPopover').hidden = true;
    }
  });
}
