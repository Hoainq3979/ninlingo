/* ==========================================================================
   Từ vựng SRS (Spaced Repetition Flashcards + HSK Decks + Bộ thẻ của tôi)
   ========================================================================== */
import {
  BOX,
  S,
  applyCustom,
  dueIds,
  lessonName,
  lessonWords,
  nextLesson,
  now,
  save,
  srsAdd,
  srsGrade,
} from '../state.js';
import { say, sfx } from '../speech.js';
import { $, $$, esc, sayBtn, shuffle, stripPinyin, stripVi, toast, wordCardHtml } from '../ui.js';

export function renderVocabulary(app, params = {}) {
  let tab = params.tab || 'srs'; // 'srs' | 'decks' | 'mine'
  let deckFilter = params.deck || 'due'; // 'due' | 'all' | 'hsk1' | 'hsk2' | 'mine' | lesson number

  function draw() {
    const due = dueIds().length;
    const inSrs = Object.keys(S.srs).length;
    const learned = Object.values(S.srs).filter((c) => c.b >= 2).length;
    const mineCount = S.custom.filter((c) => !c.del).length;

    app.innerHTML = `
      <div class="page-head">
        <div>
          <h1>🃏 Từ vựng & Thẻ ôn tập ngắt quãng (SRS)</h1>
          <p class="mut">Trọn bộ <b>${(S.hsk30.total || 0).toLocaleString('vi-VN')} từ HSK 3.0 (Cấp 1–4)</b> + <b>${S.vocab.length} từ lớp học</b> đều có nghĩa tiếng Việt, Hán Việt, bộ thủ và thẻ ôn lặp lại ngắt quãng.</p>
        </div>
        <div class="row">
          <span class="tag pri">Đến hạn: ${due}</span>
          <span class="tag hsk1">Đã thuộc: ${learned}/${inSrs}</span>
        </div>
      </div>

      <div class="seg-tabs">
        <button class="${tab === 'srs' ? 'on' : ''}" data-vt="srs">🃏 Ôn thẻ Flashcard ${due ? `(${due})` : ''}</button>
        <button class="${tab === 'decks' ? 'on' : ''}" data-vt="decks">📚 Kho từ HSK 1–4 (${(S.allDict.length || S.vocab.length).toLocaleString('vi-VN')})</button>
        <button class="${tab === 'mine' ? 'on' : ''}" data-vt="mine">⭐ Bộ thẻ của tôi (${mineCount})</button>
      </div>

      <div id="vocabBody"></div>
    `;

    $$('[data-vt]', app).forEach((b) => {
      b.onclick = () => {
        tab = b.dataset.vt;
        draw();
      };
    });

    const body = $('#vocabBody', app);
    if (tab === 'srs') mountSrsRunner(body, deckFilter, (d) => { deckFilter = d; });
    else if (tab === 'decks') mountDeckBrowser(body, (d) => { deckFilter = d; tab = 'srs'; draw(); });
    else mountMineManager(body, draw);
  }

  draw();
}

/* ---------- Flashcard SRS Runner ---------- */
function mountSrsRunner(box, initDeck, onDeckChange) {
  let deck = initDeck;
  let queue = [];
  let idx = 0;
  let flipped = false;
  let sessionCount = 0;

  const dirs = { hz: 'Hán → Việt', vi: 'Việt → Hán', nghe: 'Nghe → Nghĩa' };

  function buildQueue() {
    if (deck === 'due') {
      queue = shuffle(dueIds()).slice(0, 40);
    } else if (deck === 'all') {
      queue = shuffle(Object.keys(S.srs).filter((id) => S.byId[id])).slice(0, 30);
    } else if (deck === 'hsk1') {
      const ids = S.vocab.filter((w) => typeof w.l === 'number' && w.l >= 1 && w.l <= 13).map((w) => w.id);
      srsAdd(ids.slice(0, 20));
      queue = shuffle(ids).slice(0, 25);
    } else if (deck === 'hsk2') {
      const ids = S.vocab.filter((w) => typeof w.l === 'number' && w.l >= 14 && w.l <= 23).map((w) => w.id);
      queue = shuffle(ids).slice(0, 25);
    } else if (String(deck).startsWith('hsk30-')) {
      const ws = lessonWords(deck);
      const fresh = ws.filter((w) => !S.srs[w.id]).slice(0, 20);
      const pick = fresh.length ? fresh : shuffle(ws).slice(0, 20);
      srsAdd(pick.map((w) => w.id));
      queue = shuffle(pick.map((w) => w.id));
    } else if (deck === 'mine') {
      queue = shuffle(lessonWords('mine').map((w) => w.id));
    } else {
      const ids = lessonWords(Number(deck)).map((w) => w.id);
      srsAdd(ids);
      queue = shuffle(ids);
    }
    idx = 0;
    flipped = false;
  }

  function render() {
    const dir = S.settings.dir || 'hz';
    const topControls = `
      <div class="card" style="margin-bottom:16px">
        <div class="row-between">
          <div class="row" style="gap:8px">
            <label style="font-size:13px;font-weight:700">Bộ thẻ:</label>
            <select id="srsDeckSel" style="width:auto;min-width:210px">
              <option value="due" ${deck === 'due' ? 'selected' : ''}>Thẻ đến hạn hôm nay (${dueIds().length})</option>
              <option value="all" ${deck === 'all' ? 'selected' : ''}>Ôn ngẫu nhiên trong kho SRS (${Object.keys(S.srs).length})</option>
              <option value="hsk1" ${deck === 'hsk1' ? 'selected' : ''}>Giáo trình lớp · HSK 1 (25 thẻ)</option>
              <option value="hsk2" ${deck === 'hsk2' ? 'selected' : ''}>Giáo trình lớp · HSK 2 (25 thẻ)</option>
              <option value="hsk30-1" ${deck === 'hsk30-1' ? 'selected' : ''}>HSK 3.0 · Cấp 1 (${S.hsk30.counts?.['1'] || 500} từ)</option>
              <option value="hsk30-2" ${deck === 'hsk30-2' ? 'selected' : ''}>HSK 3.0 · Cấp 2 (${S.hsk30.counts?.['2'] || 750} từ)</option>
              <option value="hsk30-3" ${deck === 'hsk30-3' ? 'selected' : ''}>HSK 3.0 · Cấp 3 (${S.hsk30.counts?.['3'] || 950} từ)</option>
              <option value="hsk30-4" ${deck === 'hsk30-4' ? 'selected' : ''}>HSK 3.0 · Cấp 4 (${S.hsk30.counts?.['4'] || 970} từ)</option>
              <option value="mine" ${deck === 'mine' ? 'selected' : ''}>Bộ thẻ của tôi (${lessonWords('mine').length})</option>
              ${S.lessons.map((l) => `<option value="${l.n}" ${String(deck) === String(l.n) ? 'selected' : ''}>Bài ${l.n} · ${esc(l.zh)} (${lessonWords(l.n).length} từ)</option>`).join('')}
            </select>
          </div>
          <div class="row" style="gap:6px">
            ${Object.entries(dirs)
              .map(([k, lbl]) => `<button class="chip sm ${dir === k ? 'on' : ''}" data-sdir="${k}">${lbl}</button>`)
              .join('')}
          </div>
        </div>
      </div>`;

    if (!queue.length) {
      const totalSrs = Object.keys(S.srs).length;
      box.innerHTML =
        topControls +
        `<div class="practice-stage">
          <div class="stage-card" style="text-align:center;padding:34px 20px">
            <div style="font-size:52px">${totalSrs ? '🎉' : '📚'}</div>
            <h2>${totalSrs ? 'Tuyệt vời! Hết thẻ đến hạn hôm nay' : 'Kho SRS chưa có thẻ nào'}</h2>
            <p class="mut">${
              totalSrs
                ? `Anh đang quản lý ${totalSrs} thẻ trong kho ôn. Có thể ôn thêm 20 thẻ ngẫu nhiên hoặc chọn một bài mới.`
                : 'Bấm nút bên dưới để thêm ngay 30 từ HSK 1 đầu tiên (Bài 1–4) vào kho ôn tập hằng ngày!'
            }</p>
            <div class="row" style="justify-content:center;margin-top:16px">
              ${
                totalSrs
                  ? '<button class="btn pri" id="srsExtra20">Ôn thêm 20 thẻ ngẫu nhiên</button>'
                  : '<button class="btn pri" id="srsQuickSeed">+ Thêm từ Bài 1–4 vào SRS ngay</button>'
              }
              <a class="btn" href="#bai-${nextLesson() || 1}">Vào bài học tiếp theo</a>
            </div>
          </div>
        </div>`;
      bindTop();
      const extra = $('#srsExtra20', box);
      if (extra) extra.onclick = () => { deck = 'all'; onDeckChange(deck); buildQueue(); render(); };
      const seed = $('#srsQuickSeed', box);
      if (seed) {
        seed.onclick = () => {
          const ids = [1, 2, 3, 4].flatMap((n) => lessonWords(n).map((w) => w.id));
          const k = srsAdd(ids);
          sfx.ok();
          toast(`Đã thêm ${k} từ vào kho SRS!`);
          buildQueue();
          render();
        };
      }
      return;
    }

    if (idx >= queue.length) {
      sfx.win();
      box.innerHTML =
        topControls +
        `<div class="practice-stage">
          <div class="stage-card" style="text-align:center;padding:36px 20px">
            <div style="font-size:56px">🏆</div>
            <h2>Hoàn thành lượt ôn ${sessionCount} thẻ!</h2>
            <p class="mut">Trí nhớ dài hạn của anh vừa được củng cố. Hãy tiếp tục bài nghe hoặc bài mới nhé.</p>
            <div class="row" style="justify-content:center;margin-top:16px">
              <button class="btn pri" id="srsMore">Ôn lượt tiếp theo</button>
              <a class="btn" href="#luyen-nghe">🎧 Chuyển sang Nghe chép</a>
            </div>
          </div>
        </div>`;
      bindTop();
      $('#srsMore', box).onclick = () => { sessionCount = 0; buildQueue(); render(); };
      return;
    }

    const w = S.byId[queue[idx]];
    if (!w) { idx++; render(); return; }
    const boxLevel = S.srs[w.id]?.b || 0;
    const nextGood = BOX[Math.min(BOX.length - 1, boxLevel + 1)];
    const nextEasy = BOX[Math.min(BOX.length - 1, boxLevel + 2)];

    const frontHtml =
      dir === 'vi'
        ? `<div class="tag">Nhớ lại chữ Hán & Pinyin</div><h2 style="font-size:32px;margin:8px 0">${esc(w.vi)}</h2>${w.hv ? `<div class="hv">Hán Việt: ${esc(w.hv)}</div>` : ''}`
        : dir === 'nghe'
        ? `<div class="tag">Nghe và đoán chữ + nghĩa</div><button class="btn pri lg" data-say="${esc(w.hz)}" style="margin:14px 0">🔊 Nghe phát âm</button>`
        : `<div class="tag">${w.l === 'mine' ? 'Từ của tôi' : w.l === 0 ? 'Nhập môn' : `Bài ${w.l} · ${esc(lessonName(w.l).zh)}`}</div><div class="han">${esc(w.hz)}</div>`;

    const backHtml = `
      <div class="row" style="justify-content:center;gap:10px">
        <div class="han">${esc(w.hz)}</div>
        ${sayBtn(w.hz)}
      </div>
      <div class="py" style="font-size:22px">${esc(w.py)}</div>
      <div style="font-size:21px;font-weight:800">${esc(w.vi)}</div>
      ${w.hv ? `<div class="hv">Hán Việt: ${esc(w.hv)}</div>` : ''}
      ${
        w.ex && w.ex[0]
          ? `<div class="ex-line" style="justify-content:center;text-align:left;margin-top:8px;padding:10px 14px;background:var(--bg-subtle);border-radius:12px">
              ${sayBtn(w.ex[0][0], '', true)}
              <div>
                <div class="zh">${esc(w.ex[0][0])}</div>
                <div class="p">${esc(w.ex[0][1])}</div>
                <div class="v">${esc(w.ex[0][2])}</div>
              </div>
            </div>`
          : ''
      }
      ${
        w.rad && w.rad.length
          ? `<div class="rad-chips" style="justify-content:center">${w.rad.map((r) => `<span>${esc(r)}</span>`).join('')}</div>`
          : ''
      }`;

    box.innerHTML =
      topControls +
      `<div class="practice-stage">
        <div class="row-between" style="margin-bottom:6px;font-size:13px;font-weight:700">
          <span class="mut">Thẻ ${idx + 1} / ${queue.length}</span>
          <span class="mut">Phím tắt: <b>Space</b> lật · <b>1–4</b> chấm · <b>R</b> nghe lại</span>
        </div>
        <div class="pbar"><i style="width:${Math.round((100 * idx) / queue.length)}%"></i></div>

        <div class="flashcard-scene">
          <div class="flashcard" id="fcCard" tabindex="0">
            ${flipped ? backHtml : frontHtml + '<p class="mut" style="margin-top:10px">Chạm thẻ hoặc bấm Space để lật đáp án</p>'}
          </div>
        </div>

        ${
          flipped
            ? `<div class="srs-grades">
                <button class="btn" data-g="0" style="border-color:var(--primary);color:var(--primary)">1 · Quên<small>10 phút nữa</small></button>
                <button class="btn" data-g="1" style="border-color:var(--secondary);color:var(--secondary-dark)">2 · Khó<small>1 ngày</small></button>
                <button class="btn pri" data-g="2">3 · Nhớ<small>${nextGood} ngày</small></button>
                <button class="btn ok" data-g="3">4 · Quá dễ<small>${nextEasy} ngày</small></button>
              </div>`
            : `<div class="row" style="justify-content:center"><button class="btn pri lg" id="fcFlipBtn">Lật xem đáp án (Space)</button></div>`
        }
      </div>`;

    bindTop();
    if (!flipped && dir === 'nghe') setTimeout(() => say(w.hz), 180);

    const doFlip = () => {
      if (flipped) return;
      flipped = true;
      say(w.hz);
      render();
    };
    const doGrade = (g) => {
      srsGrade(w.id, g);
      sessionCount++;
      if (g === 0) {
        sfx.bad();
        queue.push(w.id);
      } else {
        sfx.ok();
      }
      flipped = false;
      idx++;
      render();
    };

    const cardEl = $('#fcCard', box);
    cardEl.onclick = (e) => {
      if (!e.target.closest('[data-say]')) doFlip();
    };
    const fb = $('#fcFlipBtn', box);
    if (fb) fb.onclick = doFlip;
    $$('[data-g]', box).forEach((b) => {
      b.onclick = () => doGrade(Number(b.dataset.g));
    });

    // Scoped keyboard listener cleaned up on next render
    const onKey = (e) => {
      if (!document.body.contains(cardEl)) {
        window.removeEventListener('keydown', onKey);
        return;
      }
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!flipped) doFlip();
      } else if (e.key.toLowerCase() === 'r') {
        say(w.hz);
      } else if (flipped && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        doGrade(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKey);
  }

  function bindTop() {
    $('#srsDeckSel', box).onchange = (e) => {
      deck = e.target.value;
      onDeckChange(deck);
      buildQueue();
      render();
    };
    $$('[data-sdir]', box).forEach((b) => {
      b.onclick = () => {
        S.settings.dir = b.dataset.sdir;
        save();
        render();
      };
    });
  }

  buildQueue();
  render();
}

/* ---------- HSK 1–4 Deck Browser ---------- */
function mountDeckBrowser(box, onPracticeDeck) {
  let lvFilter = 'all';
  let q = '';

  function render() {
    const basePool = lvFilter.startsWith('hsk30-')
      ? lessonWords(lvFilter)
      : lvFilter === 'inSrs'
      ? Object.keys(S.srs).map((id) => S.byId[id]).filter(Boolean)
      : S.allDict.length
      ? S.allDict
      : S.vocab;

    const filtered = basePool.filter((w) => {
      if (lvFilter === 'hsk1' && !(typeof w.l === 'number' && w.l >= 1 && w.l <= 13)) return false;
      if (lvFilter === 'hsk2' && !(typeof w.l === 'number' && w.l >= 14 && w.l <= 23)) return false;
      if (q) {
        const py = stripPinyin(q);
        const vi = stripVi(q);
        return w.hz.includes(q) || (py && stripPinyin(w.py).includes(py)) || stripVi(w.vi).includes(vi) || stripVi(w.hv || '').includes(vi);
      }
      return true;
    });

    const hsk30Meta = [
      { k: 'hsk30-1', lv: 1, name: 'Từ vựng HSK 1 (Chuẩn 3.0)', desc: 'Nền tảng giao tiếp sơ cấp nhất', cls: 'hsk1' },
      { k: 'hsk30-2', lv: 2, name: 'Từ vựng HSK 2 (Chuẩn 3.0)', desc: 'Giao tiếp sinh hoạt & công việc cơ bản', cls: 'hsk2' },
      { k: 'hsk30-3', lv: 3, name: 'Từ vựng HSK 3 (Chuẩn 3.0)', desc: 'Trung cấp: đọc hiểu & diễn đạt mạch lạc', cls: 'info' },
      { k: 'hsk30-4', lv: 4, name: 'Từ vựng HSK 4 (Chuẩn 3.0)', desc: 'Tự tin trao đổi công việc, tin tức & văn hóa', cls: 'purple' },
    ];

    box.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="row-between" style="gap:10px">
          <div class="row" style="gap:6px">
            <button class="chip sm ${lvFilter === 'all' ? 'on' : ''}" data-lf="all">Tổng quan bộ thẻ</button>
            <button class="chip sm ${lvFilter === 'hsk30-1' ? 'on' : ''}" data-lf="hsk30-1">HSK 1 (3.0)</button>
            <button class="chip sm ${lvFilter === 'hsk30-2' ? 'on' : ''}" data-lf="hsk30-2">HSK 2 (3.0)</button>
            <button class="chip sm ${lvFilter === 'hsk30-3' ? 'on' : ''}" data-lf="hsk30-3">HSK 3 (3.0)</button>
            <button class="chip sm ${lvFilter === 'hsk30-4' ? 'on' : ''}" data-lf="hsk30-4">HSK 4 (3.0)</button>
            <button class="chip sm ${lvFilter === 'inSrs' ? 'on' : ''}" data-lf="inSrs">Đang ôn SRS (${Object.keys(S.srs).length})</button>
          </div>
          <input type="search" id="deckSearch" value="${esc(q)}" placeholder="Tìm trong 3.600+ từ…" style="max-width:260px">
        </div>
      </div>

      ${
        !q && lvFilter === 'all'
          ? `<h3 style="margin-bottom:10px">Bộ Từ Vựng HSK 3.0 Chuẩn Quốc Tế (${(S.hsk30.total || 0).toLocaleString('vi-VN')} từ)</h3>
             <div class="lgrid" style="margin-bottom:24px">
               ${hsk30Meta
                 .map((m) => {
                   const ws = lessonWords(m.k);
                   const inS = ws.filter((w) => S.srs[w.id]).length;
                   return `<div class="card card-hover" style="padding:15px">
                     <div class="row-between">
                       <span class="tag ${m.cls}">HSK ${m.lv} · 3.0</span>
                       <span class="mut" style="font-size:12px">${ws.length} từ · ${inS} SRS</span>
                     </div>
                     <h3 style="margin:8px 0 4px">${m.name}</h3>
                     <p class="mut" style="font-size:13px;margin-bottom:12px">${m.desc}</p>
                     <div class="row" style="gap:6px">
                       <button class="btn sm pri" data-study-l="${m.k}">Học 20 thẻ mới</button>
                       <button class="btn sm" data-lf="${m.k}">Xem danh sách</button>
                     </div>
                   </div>`;
                 })
                 .join('')}
             </div>
             <h3 style="margin-bottom:10px">Bộ Từ Vựng Giáo Trình Lớp (23 Bài New HSK 1–2)</h3>
             <div class="lgrid" style="margin-bottom:22px">
               ${S.lessons
                 .map((l) => {
                   const ws = lessonWords(l.n);
                   const inS = ws.filter((w) => S.srs[w.id]).length;
                   return `<div class="card" style="padding:14px">
                     <div class="row-between">
                       <span class="tag hsk${l.lv}">Bài ${l.n} · HSK ${l.lv}</span>
                       <span class="mut" style="font-size:12px">${inS}/${ws.length} SRS</span>
                     </div>
                     <div class="han" style="font-size:21px;margin-top:6px">${esc(l.zh)}</div>
                     <div class="mut" style="font-size:13px;margin-bottom:10px">${esc(l.vi)}</div>
                     <div class="row" style="gap:6px">
                       <button class="btn sm pri" data-study-l="${l.n}">Ôn bài ${l.n}</button>
                       <a class="btn sm" href="#bai-${l.n}">Xem bài</a>
                     </div>
                   </div>`;
                 })
                 .join('')}
             </div>`
          : `<div class="row-between" style="margin-bottom:10px">
               <p class="mut" style="margin:0">Hiển thị ${Math.min(filtered.length, 90)} / ${filtered.length} từ:</p>
               ${lvFilter.startsWith('hsk30-') ? `<button class="btn sm pri" data-study-l="${lvFilter}">🃏 Học Flashcard 20 từ bộ này</button>` : ''}
             </div>
             <div class="vgrid">${filtered.slice(0, 90).map(wordCardHtml).join('')}</div>`
      }
    `;

    $$('[data-lf]', box).forEach((b) => {
      b.onclick = () => { lvFilter = b.dataset.lf; render(); };
    });
    $('#deckSearch', box).oninput = (e) => { q = e.target.value.trim(); render(); };
    $$('[data-study-l]', box).forEach((b) => {
      b.onclick = () => onPracticeDeck(b.dataset.studyL);
    });
  }

  render();
}

/* ---------- Custom Deck ("Bộ thẻ của tôi") ---------- */
function mountMineManager(box, onRefresh) {
  const list = S.custom.filter((c) => !c.del);
  box.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;margin-bottom:18px">
      <form id="mineSingle" class="card stack-v">
        <h3 style="margin:0">Thêm một từ mới</h3>
        <input type="text" id="mHz" placeholder="Chữ Hán (vd: 咖啡)" required>
        <input type="text" id="mPy" placeholder="Pinyin (vd: kāfēi)">
        <input type="text" id="mVi" placeholder="Nghĩa tiếng Việt (vd: Cà phê)" required>
        <input type="text" id="mHv" placeholder="Âm Hán Việt (vd: ca phê)">
        <button class="btn pri" type="submit">+ Lưu vào sổ tay & SRS</button>
      </form>

      <div class="card stack-v">
        <h3 style="margin:0">Dán nhanh nhiều từ một lúc</h3>
        <p class="mut" style="font-size:13px;margin:0">Mỗi dòng 1 từ theo dạng <code>Chữ Hán | Pinyin | Nghĩa | Hán Việt</code> (hỗ trợ dán thẳng từ Excel/Tab).</p>
        <textarea id="mBulk" placeholder="电话 | diànhuà | điện thoại | điện thoại&#10;咖啡 | kāfēi | cà phê | ca phê"></textarea>
        <div class="row-between">
          <button class="btn pri" id="mBulkBtn">+ Thêm tất cả</button>
          <button class="btn sm" id="mExportBtn">⬇ Xuất JSON sao lưu</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="row-between" style="margin-bottom:10px">
        <h3 style="margin:0">Danh sách từ của tôi (${list.length})</h3>
        ${list.length ? '<a class="btn sm pri" href="#tu-vung">Ôn bộ thẻ này</a>' : ''}
      </div>
      ${
        list.length
          ? `<table class="data-table">
              <thead><tr><th>Chữ Hán</th><th>Pinyin</th><th>Nghĩa</th><th>Hán Việt</th><th></th></tr></thead>
              <tbody>
                ${list
                  .map(
                    (w) => `<tr>
                      <td class="han" style="font-size:22px">${esc(w.hz)}</td>
                      <td class="py">${esc(w.py)}</td>
                      <td><b>${esc(w.vi)}</b></td>
                      <td class="hv">${esc(w.hv || '')}</td>
                      <td><div class="row" style="gap:6px">${sayBtn(w.hz, '', true)}<button class="btn sm" data-del-m="${esc(w.id)}">Xoá</button></div></td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>`
          : '<p class="mut">Chưa có từ cá nhân nào. Anh thêm từ mới học trên lớp vào đây để ôn chung với lộ trình HSK nhé!</p>'
      }
    </div>
  `;

  const addOne = (hz, py, vi, hv) => {
    hz = (hz || '').trim();
    vi = (vi || '').trim();
    if (!hz || !vi) return 0;
    const id = 'M-' + now().toString(36) + Math.random().toString(36).slice(2, 6);
    S.custom.push({ id, hz, py: (py || '').trim(), vi, hv: (hv || '').trim(), u: now() });
    S.srs[id] = { b: 0, d: now(), u: now() };
    return 1;
  };

  $('#mineSingle', box).onsubmit = (e) => {
    e.preventDefault();
    if (addOne($('#mHz', box).value, $('#mPy', box).value, $('#mVi', box).value, $('#mHv', box).value)) {
      applyCustom();
      save();
      sfx.ok();
      toast('Đã thêm từ mới vào sổ tay & SRS');
      onRefresh();
    }
  };

  $('#mBulkBtn', box).onclick = () => {
    let k = 0;
    for (const line of $('#mBulk', box).value.split(/\n/)) {
      const c = line.split(/\s*[|\t]\s*/);
      if (c.length >= 2) k += addOne(c[0], c.length >= 3 ? c[1] : '', c.length >= 3 ? c[2] : c[1], c[3] || '');
    }
    applyCustom();
    save();
    if (k) sfx.ok();
    toast(`Đã thêm ${k} từ mới`);
    onRefresh();
  };

  $('#mExportBtn', box).onclick = () => {
    const blob = new Blob([JSON.stringify({ prog: S.prog, srs: S.srs, custom: S.custom, daily: S.daily }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ninlingo-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    toast('Đã tải tệp sao lưu tiến độ học!');
  };

  $$('[data-del-m]', box).forEach((b) => {
    b.onclick = () => {
      const c = S.custom.find((x) => x.id === b.dataset.delM);
      if (c) {
        c.del = 1;
        c.u = now();
        delete S.srs[c.id];
      }
      applyCustom();
      save();
      onRefresh();
    };
  });
}
