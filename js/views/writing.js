/* ==========================================================================
   Viết & Dịch:
   1) Dịch câu Việt → Trung (gõ tự do HOẶC ghép thẻ từ + giải thích ngữ pháp)
   2) Tập viết chữ Hán trên ô chữ điền (田字格) Canvas tương tác
   ========================================================================== */
import {
  S,
  addXp,
  clearMistake,
  getSentences,
  lessonWords,
  now,
  recordMistake,
  save,
} from '../state.js';
import { say, sfx } from '../speech.js';
import { $, $$, celebrateXp, esc, sayBtn, shuffle, stripHanzi, stripPinyin, toast } from '../ui.js';

export function renderWriting(app, params = {}) {
  let tab = params.tab === 'hanzi' ? 'hanzi' : 'translate';
  let scope = params.l ? String(params.l) : 'hsk1';

  function draw() {
    app.innerHTML = `
      <div class="page-head">
        <div>
          <h1>✍️ Viết & Dịch tiếng Trung</h1>
          <p class="mut">Rèn phản xạ đặt câu đúng trật tự ngữ pháp (Dịch Việt → Trung) và tập viết chữ Hán đẹp trên ô chữ điền (田字格).</p>
        </div>
      </div>

      <div class="seg-tabs">
        <button class="${tab === 'translate' ? 'on' : ''}" data-wt="translate">🔄 Dịch câu Việt → Trung</button>
        <button class="${tab === 'hanzi' ? 'on' : ''}" data-wt="hanzi">🖌️ Tập viết chữ Hán (田字格)</button>
      </div>

      <div id="writeBody"></div>
    `;

    $$('[data-wt]', app).forEach((b) => {
      b.onclick = () => {
        tab = b.dataset.wt;
        draw();
      };
    });

    const body = $('#writeBody', app);
    if (tab === 'translate') mountTranslator(body, scope, (s) => { scope = s; });
    else mountHanziPad(body, Number(params.l) || 1);
  }

  draw();
}

/* ---------- Tab 1: Dịch câu Việt → Trung ---------- */
function mountTranslator(box, initScope, onScopeChange) {
  let scope = initScope;
  let pool = shuffle(getSentences(scope).filter((s) => s.vi && s.zh));
  let idx = 0;
  let showHint = false;
  let checked = null;
  let pickedTokens = [];
  let bankTokens = [];

  function prepSentence() {
    const s = pool[idx];
    pickedTokens = [];
    checked = null;
    showHint = false;
    if (s) {
      const base = s.tokens && s.tokens.length >= 2 ? s.tokens : [...stripHanzi(s.zh)];
      bankTokens = shuffle(base.map((t, k) => ({ t, k })));
    }
  }

  function evaluate(userRaw, s) {
    const targetHz = stripHanzi(s.zh);
    const targetPy = stripPinyin(s.py);
    const uHz = stripHanzi(userRaw);
    const uPy = stripPinyin(userRaw);

    let ok = false;
    let score = 0;
    if (uHz.length > 0) {
      ok = uHz === targetHz;
      let hit = 0;
      const rem = [...uHz];
      for (const ch of targetHz) {
        const p = rem.indexOf(ch);
        if (p >= 0) { hit++; rem.splice(p, 1); }
      }
      score = ok ? 100 : Math.min(95, Math.round((100 * hit) / Math.max(targetHz.length, uHz.length)));
    } else if (uPy.length > 0) {
      ok = uPy === targetPy;
      score = ok ? 100 : uPy.length && targetPy.includes(uPy) ? 65 : 30;
    }
    return { ok, score, userRaw };
  }

  function draw() {
    const s = pool[idx];
    box.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="row-between">
          <div class="row" style="gap:8px">
            <label style="font-size:13px;font-weight:700">Chủ đề / Cấp độ:</label>
            <select id="trScope" style="width:auto;min-width:220px">
              <option value="phrases" ${scope === 'phrases' ? 'selected' : ''}>300 Mẫu câu giao tiếp hằng ngày</option>
              <option value="hsk1" ${scope === 'hsk1' ? 'selected' : ''}>HSK 1 (Bài 1–13)</option>
              <option value="hsk2" ${scope === 'hsk2' ? 'selected' : ''}>HSK 2 (Bài 14–23)</option>
              <option value="all" ${scope === 'all' ? 'selected' : ''}>Tổng hợp HSK 1 + HSK 2</option>
              ${S.lessons.map((l) => `<option value="${l.n}" ${scope === String(l.n) ? 'selected' : ''}>Bài ${l.n} · ${esc(l.zh)}</option>`).join('')}
            </select>
          </div>
          <span class="tag info">Câu ${idx + 1} / ${pool.length}</span>
        </div>
      </div>

      ${
        !s
          ? '<div class="card"><p class="mut">Chưa có câu dịch cho mục này.</p></div>'
          : `<div class="practice-stage">
              <div class="stage-card">
                <div class="row-between" style="margin-bottom:10px">
                  <span class="tag hsk${s.lv}">HSK ${s.lv} · Bài ${s.lesson}</span>
                  <button class="chip sm" id="trHintBtn">💡 Gợi ý ngữ pháp</button>
                </div>

                <div style="font-size:13px;font-weight:700;color:var(--muted-fg)">Dịch câu sau sang tiếng Trung:</div>
                <h2 style="font-size:24px;margin:6px 0 12px">${esc(s.vi)}</h2>

                ${
                  showHint
                    ? `<div class="card" style="background:var(--secondary-soft);padding:10px 14px;margin-bottom:12px">
                        <b>Gợi ý cấu trúc:</b> ${esc(s.gramTip || 'Chú ý thứ tự Thời gian → Địa điểm → Động từ')}
                        <div class="py" style="margin-top:4px">Pinyin gợi ý: ${esc(s.py)}</div>
                      </div>`
                    : ''
                }

                <label style="display:block;font-size:13px;font-weight:700;margin-bottom:6px">
                  Cách 1 — Gõ trực tiếp chữ Hán hoặc Pinyin (hoặc bấm khối từ bên dưới):
                </label>
                <input type="text" id="trInput" value="${esc(checked ? checked.userRaw : pickedTokens.map((p) => p.t).join(''))}"
                  placeholder="Gõ tiếng Trung hoặc chạm các khối từ bên dưới…" ${checked ? 'readonly' : ''}
                  style="font-size:20px;font-family:var(--font-han),var(--font-sans);padding:12px 14px">

                ${
                  !checked
                    ? `<div class="token-tray" style="margin-top:12px">
                        ${bankTokens
                          .map((b) => {
                            const used = pickedTokens.includes(b);
                            return `<button type="button" class="tok-btn" data-bk="${b.k}" ${used ? 'disabled style="opacity:0.35"' : ''}>${esc(b.t)}</button>`;
                          })
                          .join('')}
                      </div>`
                    : ''
                }

                <div class="row-between" style="margin-top:14px">
                  <div class="row" style="gap:6px">
                    ${!checked ? '<button type="button" class="btn sm" id="trClear">Xóa nhập</button>' : ''}
                    <button type="button" class="btn sm" id="trSkip">Câu khác</button>
                  </div>
                  ${
                    !checked
                      ? '<button type="button" class="btn pri lg" id="trCheck">Kiểm tra bài dịch</button>'
                      : '<button type="button" class="btn ok lg" id="trNext">Câu tiếp theo →</button>'
                  }
                </div>

                ${
                  checked
                    ? `<div class="card" style="margin-top:16px;background:${checked.ok ? 'var(--success-soft)' : 'var(--primary-soft)'};border-color:${checked.ok ? 'var(--success)' : 'var(--primary)'}">
                        <div class="row-between">
                          <h3 style="margin:0">${checked.ok ? '🎉 Dịch chuẩn xác 100%! (+12 XP)' : `📝 Độ khớp: ${checked.score}% — Xem đáp án chuẩn:`}</h3>
                          ${sayBtn(s.zh, '', true)}
                        </div>
                        <div class="han" style="font-size:26px;margin-top:8px">${esc(s.zh)}</div>
                        <div class="py" style="font-size:15px">${esc(s.py)}</div>
                        ${s.gramTip ? `<div class="mut" style="font-size:13px;margin-top:6px">📌 Điểm ngữ pháp: ${esc(s.gramTip)}</div>` : ''}
                      </div>`
                    : ''
                }
              </div>
            </div>`
      }
    `;

    $('#trScope', box).onchange = (e) => {
      scope = e.target.value;
      onScopeChange(scope);
      pool = shuffle(getSentences(scope).filter((x) => x.vi && x.zh));
      idx = 0;
      prepSentence();
      draw();
    };
    if (!s) return;

    const inp = $('#trInput', box);
    $('#trHintBtn', box).onclick = () => { showHint = !showHint; draw(); };
    $('#trSkip', box).onclick = () => { idx = (idx + 1) % pool.length; prepSentence(); draw(); };

    const clr = $('#trClear', box);
    if (clr) clr.onclick = () => { pickedTokens = []; draw(); };

    $$('[data-bk]', box).forEach((b) => {
      b.onclick = () => {
        const tok = bankTokens.find((x) => x.k === Number(b.dataset.bk));
        if (tok && !pickedTokens.includes(tok)) {
          pickedTokens.push(tok);
          draw();
        }
      };
    });

    const chk = $('#trCheck', box);
    if (chk) {
      chk.onclick = () => {
        const val = inp.value.trim();
        if (!val) { toast('Hãy nhập hoặc ghép câu trả lời trước nhé!'); return; }
        checked = evaluate(val, s);
        const xpGain = checked.ok ? 12 : 5;
        const res = addXp(xpGain, 'write');
        if (checked.ok) {
          sfx.ok();
          clearMistake(s.zh);
        } else {
          sfx.bad();
          recordMistake({ zh: s.zh, py: s.py, vi: s.vi, src: 'writing' });
        }
        celebrateXp(res, 0);
        say(s.zh);
        draw();
      };
    }

    const nxt = $('#trNext', box);
    if (nxt) nxt.onclick = () => { idx = (idx + 1) % pool.length; prepSentence(); draw(); };

    if (inp && !checked) {
      inp.onkeydown = (e) => {
        if (e.key === 'Enter') { e.preventDefault(); $('#trCheck', box)?.click(); }
      };
    }
  }

  prepSentence();
  draw();
}

/* ---------- Tab 2: Tập viết chữ Hán trên ô chữ điền (田字格) ---------- */
function mountHanziPad(box, initLesson = 1) {
  let lessonN = initLesson;
  let words = lessonWords(lessonN);
  let selectedWord = words[0] || S.vocab[0];
  let chars = [...stripHanzi(selectedWord?.hz || '好')];
  let activeChar = chars[0] || '好';
  let showGhost = true;
  let brushSize = 10;
  let inkColor = '#292524';
  let strokes = [];

  function selectLesson(n) {
    lessonN = n;
    words = lessonWords(n);
    selectedWord = words[0] || S.vocab[0];
    chars = [...stripHanzi(selectedWord?.hz || '好')];
    activeChar = chars[0] || '好';
    strokes = [];
  }

  function draw() {
    const writtenCount = Object.keys(S.daily.writtenChars).length;
    const isWritten = Boolean(S.daily.writtenChars[activeChar]);

    box.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="row-between">
          <div class="row" style="gap:8px">
            <label style="font-size:13px;font-weight:700">Chọn bài học:</label>
            <select id="hzLesson" style="width:auto;min-width:220px">
              <option value="0" ${lessonN === 0 ? 'selected' : ''}>Nhập môn · Số đếm</option>
              ${S.lessons.map((l) => `<option value="${l.n}" ${lessonN === l.n ? 'selected' : ''}>Bài ${l.n} · ${esc(l.zh)} (${esc(l.vi)})</option>`).join('')}
            </select>
          </div>
          <span class="tag hsk1">Đã tập viết: ${writtenCount} chữ Hán</span>
        </div>
      </div>

      <div class="hanzi-pad-wrap">
        <div class="card" style="text-align:center">
          <div class="row-between" style="margin-bottom:10px">
            <span class="tag pri">Ô chữ điền 田字格</span>
            <span class="mut" style="font-size:12.5px">Số nét vẽ: <b id="strokeCount">${strokes.length}</b></span>
          </div>

          <div class="tianzige-box">
            <svg class="tianzige-grid" viewBox="0 0 300 300" aria-hidden="true">
              <line x1="150" y1="0" x2="150" y2="300" stroke="#e7a5a5" stroke-width="1.5" stroke-dasharray="6,6"/>
              <line x1="0" y1="150" x2="300" y2="150" stroke="#e7a5a5" stroke-width="1.5" stroke-dasharray="6,6"/>
              <line x1="0" y1="0" x2="300" y2="300" stroke="#f0cccc" stroke-width="1" stroke-dasharray="5,7"/>
              <line x1="300" y1="0" x2="0" y2="300" stroke="#f0cccc" stroke-width="1" stroke-dasharray="5,7"/>
            </svg>
            ${showGhost ? `<div class="tianzige-ghost">${esc(activeChar)}</div>` : ''}
            <canvas id="hanziCanvas" width="300" height="300"></canvas>
          </div>

          <div class="row" style="justify-content:center;margin-top:14px;gap:6px">
            <button class="btn sm" id="hzUndo">↩ Hoàn tác</button>
            <button class="btn sm" id="hzClear">🗑️ Xóa</button>
            <button class="chip sm ${showGhost ? 'on' : ''}" id="hzGhost">${showGhost ? 'Ẩn chữ mẫu' : 'Hiện chữ mẫu'}</button>
          </div>

          <div class="row" style="justify-content:center;margin-top:10px;gap:8px">
            <button class="chip sm ${brushSize === 6 ? 'on' : ''}" data-bs="6">Nét mảnh</button>
            <button class="chip sm ${brushSize === 10 ? 'on' : ''}" data-bs="10">Nét vừa</button>
            <button class="chip sm ${brushSize === 15 ? 'on' : ''}" data-bs="15">Bút lông</button>
            <button class="chip sm ${inkColor === '#c83c3c' ? 'on' : ''}" id="hzInk">🔴 Đỏ son</button>
          </div>

          <div class="row" style="justify-content:center;margin-top:14px">
            <button class="btn ${isWritten ? 'ok' : 'pri'}" id="hzMarkDone">
              ${isWritten ? '✓ Đã tập viết chữ này' : '✓ Xong chữ này (+5 XP)'}
            </button>
          </div>
        </div>

        <div class="stack-v">
          ${
            selectedWord
              ? `<div class="card">
                  <div class="row-between">
                    <div>
                      <div class="han" style="font-size:34px">${esc(selectedWord.hz)}</div>
                      <div class="py" style="font-size:17px">${esc(selectedWord.py)}</div>
                      <div style="font-weight:700;margin-top:2px">${esc(selectedWord.vi)}</div>
                      ${selectedWord.hv ? `<div class="hv">Hán Việt: ${esc(selectedWord.hv)}</div>` : ''}
                    </div>
                    ${sayBtn(selectedWord.hz)}
                  </div>
                  ${
                    selectedWord.rad && selectedWord.rad.length
                      ? `<div class="rad-chips" style="margin-top:10px">${selectedWord.rad.map((r) => `<span>${esc(r)}</span>`).join('')}</div>`
                      : ''
                  }
                  <div style="margin-top:12px">
                    <div style="font-size:12.5px;font-weight:700;margin-bottom:6px;color:var(--muted-fg)">Chạm từng chữ để tập viết:</div>
                    <div class="char-picker">
                      ${chars
                        .map(
                          (c) => `<button class="char-btn ${c === activeChar ? 'on' : ''} ${S.daily.writtenChars[c] ? 'done' : ''}" data-ch="${esc(c)}">${esc(c)}</button>`
                        )
                        .join('')}
                    </div>
                  </div>
                </div>`
              : ''
          }

          <div class="card">
            <h3 style="margin-bottom:10px">Từ vựng Bài ${lessonN} (${words.length} từ)</h3>
            <div class="row" style="gap:6px;max-height:260px;overflow-y:auto">
              ${words
                .map(
                  (w) => `<button class="chip ${selectedWord && selectedWord.id === w.id ? 'on' : ''}" data-wid="${esc(w.id)}">
                    <span class="han" style="font-size:17px">${esc(w.hz)}</span>
                    <span style="font-size:12px;opacity:0.8">${esc(w.vi.slice(0, 18))}</span>
                  </button>`
                )
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    $('#hzLesson', box).onchange = (e) => { selectLesson(Number(e.target.value)); draw(); };
    $('#hzGhost', box).onclick = () => { showGhost = !showGhost; draw(); };
    $('#hzInk', box).onclick = () => {
      inkColor = inkColor === '#c83c3c' ? (document.documentElement.classList.contains('dark') ? '#f5f5f4' : '#292524') : '#c83c3c';
      redrawCanvas();
      draw();
    };
    $$('[data-bs]', box).forEach((b) => {
      b.onclick = () => { brushSize = Number(b.dataset.bs); draw(); };
    });
    $$('[data-ch]', box).forEach((b) => {
      b.onclick = () => {
        activeChar = b.dataset.ch;
        strokes = [];
        say(activeChar);
        draw();
      };
    });
    $$('[data-wid]', box).forEach((b) => {
      b.onclick = () => {
        selectedWord = words.find((w) => w.id === b.dataset.wid) || selectedWord;
        chars = [...stripHanzi(selectedWord.hz)];
        activeChar = chars[0] || '好';
        strokes = [];
        say(selectedWord.hz);
        draw();
      };
    });

    $('#hzMarkDone', box).onclick = () => {
      S.daily.writtenChars[activeChar] = now();
      const res = addXp(5, 'write');
      sfx.ok();
      save();
      celebrateXp(res, 5);
      // Advance to next char automatically if available
      const ci = chars.indexOf(activeChar);
      if (ci >= 0 && ci + 1 < chars.length) {
        activeChar = chars[ci + 1];
        strokes = [];
      }
      draw();
    };

    // Canvas drawing logic (Mouse + Touch Pointer Events)
    const canvas = $('#hanziCanvas', box);
    const ctx = canvas.getContext('2d');
    let drawing = false;
    let curStroke = null;

    function getInk() {
      if (inkColor === '#c83c3c') return '#c83c3c';
      return document.documentElement.classList.contains('dark') ? '#f5f5f4' : '#292524';
    }

    function redrawCanvas() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const st of strokes) {
        if (!st.pts.length) continue;
        ctx.strokeStyle = st.color;
        ctx.lineWidth = st.size;
        ctx.beginPath();
        ctx.moveTo(st.pts[0].x, st.pts[0].y);
        for (let i = 1; i < st.pts.length; i++) {
          ctx.lineTo(st.pts[i].x, st.pts[i].y);
        }
        ctx.stroke();
      }
      const sc = $('#strokeCount', box);
      if (sc) sc.textContent = strokes.length;
    }

    function pt(e) {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) * canvas.width) / r.width,
        y: ((e.clientY - r.top) * canvas.height) / r.height,
      };
    }

    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      drawing = true;
      curStroke = { color: getInk(), size: brushSize, pts: [pt(e)] };
      strokes.push(curStroke);
      redrawCanvas();
    };
    canvas.onpointermove = (e) => {
      if (!drawing || !curStroke) return;
      curStroke.pts.push(pt(e));
      redrawCanvas();
    };
    const endDraw = () => { drawing = false; curStroke = null; };
    canvas.onpointerup = endDraw;
    canvas.onpointercancel = endDraw;

    $('#hzUndo', box).onclick = () => { strokes.pop(); redrawCanvas(); };
    $('#hzClear', box).onclick = () => { strokes = []; redrawCanvas(); };

    redrawCanvas();
  }

  draw();
}
