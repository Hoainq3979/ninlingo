/* ==========================================================================
   Nhập môn: Pinyin & Thanh điệu (with Tone Drill) + Bộ thủ chữ Hán (Radicals)
   ========================================================================== */
import { S, addXp, lessonWords, now, save, srsAdd } from '../state.js';
import { say, sfx } from '../speech.js';
import { $, $$, celebrateXp, esc, sayBtn, shuffle, toast } from '../ui.js';

const PIN = {
  tones: [
    ['1', 'mā', '妈', 'mẹ', 'Cao, phẳng, kéo dài (5-5)', 'M8 10 L92 10'],
    ['2', 'má', '麻', 'cây gai', 'Đi lên nhanh (3-5) ≈ dấu sắc', 'M8 36 L92 8'],
    ['3', 'mǎ', '马', 'con ngựa', 'Xuống sâu rồi lên (2-1-4) ≈ dấu hỏi', 'M8 24 Q42 52 92 14'],
    ['4', 'mà', '骂', 'mắng', 'Rơi mạnh dứt khoát (5-1)', 'M8 8 L92 40'],
    ['0', 'ma', '吗', 'trợ từ hỏi', 'Thanh nhẹ: ngắn, thả lỏng', 'M36 28 L64 28'],
  ],
  ini: [
    ['Âm hai môi & môi răng', 'Môi chạm bật hơi (b p m), răng trên chạm môi dưới (f).', [['b', '玻'], ['p', '坡'], ['m', '摸'], ['f', '佛']]],
    ['Âm đầu lưỡi giữa', 'Đầu lưỡi chạm lợi trên: d ≈ “t”, t bật hơi mạnh.', [['d', '得'], ['t', '特'], ['n', '讷'], ['l', '勒']]],
    ['Âm cuống lưỡi', 'Cuống lưỡi nâng: g ≈ “c”, k bật hơi, h ≈ “kh” nhẹ.', [['g', '哥'], ['k', '科'], ['h', '喝']]],
    ['Âm mặt lưỡi', 'Miệng hơi cười: j ≈ “ch”, q bật hơi, x ≈ “x”.', [['j', '基'], ['q', '欺'], ['x', '希']]],
    ['Âm cuộn lưỡi', 'Cuộn lưỡi chạm vòm cứng: zh ≈ “tr”, ch bật hơi, sh, r.', [['zh', '知'], ['ch', '吃'], ['sh', '诗'], ['r', '日']]],
    ['Âm đầu lưỡi trước', 'Đầu lưỡi chạm sau răng dưới: z, c bật hơi, s.', [['z', '资'], ['c', '雌'], ['s', '思']]],
  ],
  fin: [
    ['Vận mẫu đơn', [['a', '啊'], ['o', '喔'], ['e', '鹅'], ['i', '衣'], ['u', '乌'], ['ü', '迂'], ['er', '儿']]],
    ['Vận mẫu kép', [['ai', '爱'], ['ei', '黑'], ['ao', '奥'], ['ou', '欧'], ['ia', '鸭'], ['ie', '耶'], ['iao', '腰'], ['iu', '优'], ['ua', '蛙'], ['uo', '窝'], ['uai', '歪'], ['ui', '威'], ['üe', '约']]],
    ['Vận mẫu mũi', [['an', '安'], ['en', '恩'], ['ang', '昂'], ['eng', '灯'], ['ong', '红'], ['ian', '烟'], ['in', '因'], ['iang', '央'], ['ing', '英'], ['iong', '拥'], ['uan', '弯'], ['un', '温'], ['uang', '汪'], ['üan', '冤'], ['ün', '晕']]],
  ],
  rules: [
    ['Biến điệu 3 + 3 → 2 + 3', 'Hai thanh 3 liền nhau thì âm đầu đọc như thanh 2.', [['你好', 'nǐ hǎo → ní hǎo'], ['可以', 'kě yǐ → ké yǐ'], ['我很好', 'wǒ hěn hǎo → wó hén hǎo']]],
    ['Biến điệu của 不 (bù)', 'Trước thanh 4, 不 đổi thành thanh 2 (bú).', [['不是', 'bù shì → bú shì'], ['不要', 'bù yào → bú yào'], ['不去', 'bù qù → bú qù']]],
    ['Biến điệu của 一 (yī)', 'Đứng một mình/đếm: yī. Trước thanh 4: yí. Trước thanh 1, 2, 3: yì.', [['一个', 'yí ge'], ['一天', 'yì tiān'], ['一本', 'yì běn']]],
    ['Quy tắc viết Pinyin', 'i/u/ü đầu âm tiết viết thành y/w/yu; ü sau j/q/x bỏ hai chấm; i sau z/c/s/zh/ch/sh/r đọc gần “ư”.', [['一', 'i → yi'], ['五', 'u → wu'], ['去', 'qü → qu'], ['四', 'sì (đọc gần sư)']]],
  ],
  pairs: [
    ['爸', '怕', 'bà — pà'], ['您', '宁', 'nín — níng'], ['机', '知', 'jī — zhī'], ['字', '四', 'zì — sì'],
    ['去', '七', 'qù — qī'], ['谁', '水', 'shuí — shuǐ'], ['六', '柳', 'liù — liǔ'], ['喝', '河', 'hē — hé'],
  ],
  drillSet: [
    { base: 'ma', opts: [['mā', '妈 (mẹ)', 1], ['má', '麻 (gai)', 2], ['mǎ', '马 (ngựa)', 3], ['mà', '骂 (mắng)', 4]] },
    { base: 'ba', opts: [['bā', '八 (số 8)', 1], ['bá', '拔 (nhổ)', 2], ['bǎ', '把 (cầm)', 3], ['bà', '爸 (bố)', 4]] },
    { base: 'shi', opts: [['shī', '师 (thầy)', 1], ['shí', '十 (số 10)', 2], ['shǐ', '史 (lịch sử)', 3], ['shì', '是 (là)', 4]] },
    { base: 'yi', opts: [['yī', '一 (số 1)', 1], ['yí', '姨 (dì)', 2], ['yǐ', '椅 (ghế)', 3], ['yì', '亿 (trăm triệu)', 4]] },
    { base: 'mai', opts: [['māi', '埋', 1], ['mái', '埋 (chôn)', 2], ['mǎi', '买 (mua)', 3], ['mài', '卖 (bán)', 4]] },
    { base: 'wen', opts: [['wēn', '温 (ấm)', 1], ['wén', '文 (văn)', 2], ['wěn', '吻 (hôn)', 3], ['wèn', '问 (hỏi)', 4]] },
    { base: 'shui', opts: [['shuī', '虽', 1], ['shuí', '谁 (ai)', 2], ['shuǐ', '水 (nước)', 3], ['shuì', '睡 (ngủ)', 4]] },
    { base: 'da', opts: [['dā', '搭', 1], ['dá', '答 (trả lời)', 2], ['dǎ', '打 (đánh)', 3], ['dà', '大 (to)', 4]] },
  ],
};

export function renderPinyin(app) {
  let subTab = 'chart';
  const ws = lessonWords(0);

  function draw() {
    app.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Bảng Pinyin & Luyện Thanh Điệu</h1>
          <p class="mut">Chạm vào bất kỳ ô nào để nghe phát âm chuẩn. Hoàn thành 4 thanh điệu + 21 thanh mẫu + 36 vận mẫu ngay tuần đầu.</p>
        </div>
        <div class="row">
          <button class="btn sm ${ws.every((w) => S.srs[w.id]) ? '' : 'pri'}" id="addNumsBtn">+ Thêm số đếm vào SRS</button>
          <button class="btn sm ${S.prog.done[0] ? 'ok' : ''}" id="donePinBtn">${S.prog.done[0] ? '✓ Đã xong Phát âm' : 'Đánh dấu đã xong'}</button>
        </div>
      </div>

      <div class="seg-tabs">
        <button class="${subTab === 'chart' ? 'on' : ''}" data-st="chart">📊 Bảng âm thanh Pinyin</button>
        <button class="${subTab === 'drill' ? 'on' : ''}" data-st="drill">🎧 Luyện nghe phân biệt thanh điệu</button>
        <button class="${subTab === 'rules' ? 'on' : ''}" data-st="rules">📏 Biến điệu & Âm dễ nhầm</button>
      </div>

      <div id="pinBody"></div>
    `;

    $('#addNumsBtn').onclick = () => {
      const k = srsAdd(ws.map((w) => w.id));
      toast(k ? `Đã thêm ${k} số đếm vào kho SRS` : 'Các số đếm đã có sẵn trong SRS');
    };
    $('#donePinBtn').onclick = () => {
      if (S.prog.done[0]) delete S.prog.done[0];
      else {
        S.prog.done[0] = now();
        addXp(20, 'lesson');
        sfx.win();
      }
      save();
      draw();
    };
    $$('[data-st]', app).forEach((b) => {
      b.onclick = () => {
        subTab = b.dataset.st;
        draw();
      };
    });

    const body = $('#pinBody', app);
    if (subTab === 'chart') {
      body.innerHTML = `
        <h2>1. Bốn thanh điệu & Thanh nhẹ</h2>
        <div class="tone-grid">
          ${PIN.tones
            .map(
              (t) => `<button class="tone-card" data-say="${t[2]}">
                <svg viewBox="0 0 100 50"><path d="${t[5]}"/></svg>
                <b>${t[1]} <span class="han">${t[2]}</span></b>
                <div style="font-weight:700;font-size:13.5px">${t[0] === '0' ? 'Thanh nhẹ' : 'Thanh ' + t[0]} · ${esc(t[3])}</div>
                <small class="mut">${esc(t[4])}</small>
              </button>`
            )
            .join('')}
        </div>

        <h2>2. 21 Thanh mẫu (Phụ âm đầu)</h2>
        ${PIN.ini
          .map(
            (g) => `<div class="card" style="margin-bottom:12px">
              <h3 style="margin-bottom:2px">${esc(g[0])}</h3>
              <p class="mut" style="font-size:13.5px;margin-bottom:10px">${esc(g[1])}</p>
              <div class="pinyin-grid" style="margin:0">
                ${g[2].map((c) => `<button class="pcell" data-say="${c[1]}"><b>${c[0]}</b><span>${c[1]}</span></button>`).join('')}
              </div>
            </div>`
          )
          .join('')}

        <h2>3. 36 Vận mẫu (Vần)</h2>
        ${PIN.fin
          .map(
            (g) => `<div class="card" style="margin-bottom:12px">
              <h3 style="margin-bottom:10px">${esc(g[0])}</h3>
              <div class="pinyin-grid" style="margin:0">
                ${g[1].map((c) => `<button class="pcell" data-say="${c[1]}"><b>${c[0]}</b><span>${c[1]}</span></button>`).join('')}
              </div>
            </div>`
          )
          .join('')}
      `;
    } else if (subTab === 'rules') {
      body.innerHTML = `
        <h2>Quy tắc biến điệu & viết Pinyin</h2>
        <div class="stack-v" style="margin-bottom:22px">
          ${PIN.rules
            .map(
              (r) => `<section class="card">
                <h3 style="color:var(--primary)">${esc(r[0])}</h3>
                <p>${esc(r[1])}</p>
                ${r[2].map((e) => `<div class="ex-line">${sayBtn(e[0], '', true)}<div><div class="zh">${esc(e[0])}</div><div class="p">${esc(e[1])}</div></div></div>`).join('')}
              </section>`
            )
            .join('')}
        </div>
        <h2>Phân biệt cặp âm dễ nhầm</h2>
        <div class="pinyin-grid" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr))">
          ${PIN.pairs
            .map(
              (p) => `<div class="card" style="text-align:center;padding:12px">
                <div class="py" style="margin-bottom:8px">${esc(p[2])}</div>
                <div class="row" style="justify-content:center">
                  <button class="btn sm" data-say="${p[0]}"><span class="han" style="font-size:18px">${p[0]}</span></button>
                  <button class="btn sm" data-say="${p[1]}"><span class="han" style="font-size:18px">${p[1]}</span></button>
                </div>
              </div>`
            )
            .join('')}
        </div>`;
    } else {
      renderToneDrill(body);
    }
  }

  draw();
}

function renderToneDrill(box) {
  let streak = 0;
  let total = 0;
  let okCount = 0;
  let current = null;

  function pick() {
    const grp = PIN.drillSet[Math.floor(Math.random() * PIN.drillSet.length)];
    const ansIdx = Math.floor(Math.random() * grp.opts.length);
    current = { grp, ansIdx, answered: false };
    drawQ();
    setTimeout(() => say(grp.opts[ansIdx][1].charAt(0), 0.78), 180);
  }

  function drawQ() {
    const { grp, ansIdx } = current;
    const ansChar = grp.opts[ansIdx][1].charAt(0);
    box.innerHTML = `
      <div class="practice-stage">
        <div class="stage-card" style="text-align:center">
          <div class="row-between" style="margin-bottom:14px">
            <span class="tag pri">Độ chính xác: ${total ? Math.round((100 * okCount) / total) : 100}% (${okCount}/${total})</span>
            <span class="tag hsk2">🔥 Chuỗi đúng: ${streak}</span>
          </div>
          <h2 style="margin-bottom:6px">Nghe âm tiết và chọn đúng thanh điệu</h2>
          <p class="mut">Tập trung vào cao độ lên/xuống của thanh 1, 2, 3, 4</p>
          <div class="row" style="justify-content:center;margin:16px 0">
            <button class="btn pri lg" id="tdPlay">🔊 Nghe lại</button>
            <button class="btn" id="tdSlow">🐢 Nghe chậm (0.6x)</button>
          </div>
          <div class="opts-grid">
            ${grp.opts
              .map(
                (o, i) => `<button class="opt-btn" data-topt="${i}">
                  <div style="font-size:24px;color:var(--primary)">${o[0]}</div>
                  <div class="mut" style="font-size:13px">Thanh ${o[2]} · ${esc(o[1])}</div>
                </button>`
              )
              .join('')}
          </div>
          <div id="tdFb" style="margin-top:14px"></div>
        </div>
      </div>`;

    $('#tdPlay', box).onclick = () => say(ansChar, 0.8);
    $('#tdSlow', box).onclick = () => say(ansChar, 0.58);

    $$('[data-topt]', box).forEach((b) => {
      b.onclick = () => {
        if (current.answered) return;
        current.answered = true;
        const picked = Number(b.dataset.topt);
        const ok = picked === ansIdx;
        total++;
        if (ok) {
          okCount++;
          streak++;
          sfx.ok();
          const res = addXp(4, 'listen');
          if (res.hitGoal) celebrateXp(res, 0);
        } else {
          streak = 0;
          sfx.bad();
        }
        $$('[data-topt]', box).forEach((x, i) => {
          x.disabled = true;
          if (i === ansIdx) x.classList.add('ok');
        });
        if (!ok) b.classList.add('bad');

        $('#tdFb', box).innerHTML = `
          <div class="row-between card" style="padding:12px 14px;background:${ok ? 'var(--success-soft)' : 'var(--primary-soft)'}">
            <b>${ok ? '✓ Chuẩn xác! (+4 XP)' : `✗ Đáp án là ${grp.opts[ansIdx][0]} (Thanh ${grp.opts[ansIdx][2]})`}</b>
            <button class="btn sm pri" id="tdNext">Câu tiếp →</button>
          </div>`;
        $('#tdNext', box).onclick = pick;
        $('#tdNext', box).focus();
      };
    });
  }

  pick();
}

/* ==========================================================================
   214 Radicals (Core 94 HSK Radicals with Flashcard Mode & Vocab Linking)
   ========================================================================== */
export function renderRadicals(app) {
  const groups = S.radicals.groups || [];
  const allItems = groups.flatMap((g) => g.items.map((it) => ({ ...it, group: g.id, groupLabel: g.label })));
  let filter = 'all';
  let mode = 'grid'; // 'grid' | 'flash'
  let selected = null;

  function draw() {
    const masteredN = allItems.filter((r) => S.daily.radicalsDone[r.id]).length;
    const pct = allItems.length ? Math.round((100 * masteredN) / allItems.length) : 0;
    const visibleGroups = filter === 'all' ? groups : groups.filter((g) => g.id === filter);

    app.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Bộ thủ chữ Hán cốt lõi</h1>
          <p class="mut">Hiểu bộ thủ giúp đoán nghĩa và nhớ mặt chữ Hán nhanh gấp 3 lần. Chạm vào từng bộ để xem mẹo nhớ và các từ HSK1–2 chứa bộ đó.</p>
        </div>
        <div class="row">
          <button class="btn ${mode === 'flash' ? 'pri' : ''}" id="radModeBtn">
            ${mode === 'flash' ? '📋 Xem danh sách' : '🃏 Luyện Flashcard Bộ thủ'}
          </button>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px">
        <div class="row-between" style="margin-bottom:6px;font-size:13.5px;font-weight:700">
          <span>Đã học ${masteredN} / ${allItems.length} bộ thủ thông dụng nhất</span>
          <span style="color:var(--success)">${pct}%</span>
        </div>
        <div class="pbar ok"><i style="width:${pct}%"></i></div>
      </div>

      ${mode === 'flash' ? '<div id="radFlashBox" class="practice-stage"></div>' : `
        <div class="row" style="margin-bottom:16px">
          <button class="chip ${filter === 'all' ? 'on' : ''}" data-rf="all">Tất cả (${allItems.length})</button>
          ${groups.map((g) => `<button class="chip ${filter === g.id ? 'on' : ''}" data-rf="${g.id}">${esc(g.label)} (${g.items.length})</button>`).join('')}
        </div>

        ${selected ? renderRadicalDetail(selected) : ''}

        ${visibleGroups
          .map(
            (g) => `
          <section style="margin-bottom:22px">
            <div class="row-between" style="margin-bottom:8px">
              <h2 style="margin:0">${esc(g.label)}</h2>
              <span class="mut" style="font-size:13px">${esc(g.desc)}</span>
            </div>
            <div class="radical-grid">
              ${g.items
                .map((r) => {
                  const done = Boolean(S.daily.radicalsDone[r.id]);
                  return `<button class="rad-card ${done ? 'mastered' : ''}" data-rid="${r.id}">
                    <div class="ch">${esc(r.ch)}</div>
                    <div class="py">${esc(r.py)}</div>
                    <div class="hv">${esc(r.hv)}</div>
                    <div class="vi">${esc(r.vi)}</div>
                  </button>`;
                })
                .join('')}
            </div>
          </section>`
          )
          .join('')}
      `}
    `;

    $('#radModeBtn', app).onclick = () => {
      mode = mode === 'grid' ? 'flash' : 'grid';
      draw();
    };

    if (mode === 'flash') {
      runRadicalFlash($('#radFlashBox', app), allItems);
      return;
    }

    $$('[data-rf]', app).forEach((b) => {
      b.onclick = () => {
        filter = b.dataset.rf;
        draw();
      };
    });

    $$('[data-rid]', app).forEach((b) => {
      b.onclick = () => {
        selected = allItems.find((r) => r.id === b.dataset.rid);
        say(selected.ch);
        draw();
        window.scrollTo({ top: 180, behavior: 'smooth' });
      };
    });

    const markBtn = $('#radToggleDone', app);
    if (markBtn && selected) {
      markBtn.onclick = () => {
        if (S.daily.radicalsDone[selected.id]) delete S.daily.radicalsDone[selected.id];
        else {
          S.daily.radicalsDone[selected.id] = now();
          addXp(5, 'lesson');
          sfx.ok();
        }
        save();
        draw();
      };
    }
    const closeDet = $('#radCloseDet', app);
    if (closeDet) closeDet.onclick = () => { selected = null; draw(); };
  }

  function renderRadicalDetail(r) {
    const done = Boolean(S.daily.radicalsDone[r.id]);
    const linked = S.vocab
      .filter((w) => {
        const radStr = (w.rad || []).join(' ');
        return (
          w.hz.includes(r.ch) ||
          (r.var && w.hz.includes(r.var)) ||
          radStr.includes(r.ch) ||
          (r.var && radStr.includes(r.var))
        );
      })
      .slice(0, 10);

    return `
      <section class="card" style="margin-bottom:20px;border-color:var(--primary);background:var(--primary-soft)">
        <div class="row-between" style="align-items:flex-start">
          <div class="row" style="gap:16px">
            <div class="han" style="font-size:64px;line-height:1;background:var(--card);width:88px;height:88px;border-radius:16px;display:grid;place-items:center;border:1.5px solid var(--border)">
              ${esc(r.ch)}
            </div>
            <div>
              <div class="row" style="gap:8px">
                <h2 style="margin:0">${esc(r.hv)} (${esc(r.py)})</h2>
                ${r.var ? `<span class="tag">Biến thể: ${esc(r.var)}</span>` : ''}
                ${sayBtn(r.ch, '', true)}
              </div>
              <div style="font-weight:700;font-size:16px;margin-top:4px">${esc(r.vi)}</div>
              <p class="mut" style="margin:4px 0 0">${esc(r.tip)}</p>
            </div>
          </div>
          <div class="row">
            <button class="btn sm ${done ? 'ok' : 'pri'}" id="radToggleDone">${done ? '✓ Đã thuộc' : 'Đánh dấu đã thuộc'}</button>
            <button class="icon-btn sm" id="radCloseDet" aria-label="Đóng">✕</button>
          </div>
        </div>
        ${
          linked.length
            ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
                <div style="font-size:12.5px;font-weight:700;margin-bottom:8px">Từ vựng HSK 1–2 liên quan:</div>
                <div class="row">
                  ${linked
                    .map(
                      (w) => `<button class="chip" data-say="${esc(w.hz)}"><span class="han" style="font-size:17px">${esc(w.hz)}</span> <span class="py">${esc(w.py)}</span> · ${esc(w.vi)}</button>`
                    )
                    .join('')}
                </div>
              </div>`
            : ''
        }
      </section>`;
  }

  draw();
}

function runRadicalFlash(box, allItems) {
  const unlearned = allItems.filter((r) => !S.daily.radicalsDone[r.id]);
  const deck = shuffle(unlearned.length >= 5 ? unlearned : allItems).slice(0, 15);
  let i = 0;
  let flipped = false;

  function drawCard() {
    if (i >= deck.length) {
      box.innerHTML = `<div class="stage-card" style="text-align:center">
        <div style="font-size:52px">🎉</div>
        <h2>Hoàn thành lượt ôn ${deck.length} bộ thủ!</h2>
        <button class="btn pri" id="rfAgain">Ôn lượt mới</button>
      </div>`;
      $('#rfAgain', box).onclick = () => runRadicalFlash(box, allItems);
      return;
    }
    const r = deck[i];
    box.innerHTML = `
      <div class="row-between" style="margin-bottom:8px;font-size:13px;font-weight:700">
        <span class="mut">Thẻ ${i + 1} / ${deck.length}</span>
        <span class="tag">${esc(r.groupLabel)}</span>
      </div>
      <div class="pbar"><i style="width:${Math.round((100 * i) / deck.length)}%"></i></div>
      <div class="flashcard-scene">
        <div class="flashcard" id="rfCard" tabindex="0">
          ${
            !flipped
              ? `<div class="han">${esc(r.ch)}</div>
                 ${r.var ? `<div class="mut">Biến thể: ${esc(r.var)}</div>` : ''}
                 <p class="mut">Chạm để lật xem Hán Việt & nghĩa</p>`
              : `<div class="han">${esc(r.ch)}</div>
                 <div class="py" style="font-size:20px">${esc(r.py)}</div>
                 <div style="font-size:22px;font-weight:800">${esc(r.hv)} — ${esc(r.vi)}</div>
                 <p class="mut" style="max-width:46ch">${esc(r.tip)}</p>`
          }
        </div>
      </div>
      ${
        flipped
          ? `<div class="row" style="justify-content:center;gap:12px">
              <button class="btn" id="rfSkip">Chưa nhớ (xem lại sau)</button>
              <button class="btn ok" id="rfKnow">✓ Đã thuộc (+5 XP)</button>
            </div>`
          : ''
      }`;
    $('#rfCard', box).onclick = () => {
      flipped = !flipped;
      if (flipped) say(r.ch);
      drawCard();
    };
    if (flipped) {
      $('#rfSkip', box).onclick = () => { flipped = false; i++; drawCard(); };
      $('#rfKnow', box).onclick = () => {
        S.daily.radicalsDone[r.id] = now();
        addXp(5, 'lesson');
        sfx.ok();
        save();
        flipped = false;
        i++;
        drawCard();
      };
    }
  }

  drawCard();
}
