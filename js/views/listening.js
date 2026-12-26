/* ==========================================================================
   Luyện nghe — Nghe chép chính tả (Baolingo Signature Dictation Studio)
   ========================================================================== */
import {
  S,
  addXp,
  clearMistake,
  getSentences,
  recordMistake,
} from '../state.js';
import { say, sfx } from '../speech.js';
import { $, $$, celebrateXp, esc, shuffle, stripHanzi, stripPinyin, toast } from '../ui.js';

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

function gradeDictation(userInput, sent, mode) {
  if (mode === 'hanzi') {
    const target = stripHanzi(sent.zh);
    const actual = stripHanzi(userInput);
    const dist = levenshtein(actual, target);
    const score = target.length ? Math.max(0, Math.round(100 * (1 - dist / Math.max(target.length, actual.length, 1)))) : 0;
    const chars = [...target];
    const diff = chars.map((ch) => ({
      text: ch,
      status: actual.includes(ch) ? 'ok' : 'miss',
    }));
    return { score, diff };
  } else {
    // Pinyin mode (tone-insensitive syllable comparison)
    const targetClean = stripPinyin(sent.py);
    const actualClean = stripPinyin(userInput);
    const dist = levenshtein(actualClean, targetClean);
    const score = targetClean.length
      ? Math.max(0, Math.round(100 * (1 - dist / Math.max(targetClean.length, actualClean.length, 1))))
      : 0;
    const words = sent.py
      .replace(/[.,!?;:，。！？：“”"'—()（）]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    let cursor = actualClean;
    const diff = words.map((w) => {
      const k = stripPinyin(w);
      if (!k) return { text: w, status: 'ok' };
      const pos = cursor.indexOf(k);
      if (pos >= 0) {
        cursor = cursor.slice(0, pos) + cursor.slice(pos + k.length);
        return { text: w, status: 'ok' };
      }
      // Partial syllable match
      if (k.length >= 2 && actualClean.includes(k.slice(0, Math.max(2, k.length - 1)))) {
        return { text: w, status: 'warn' };
      }
      return { text: w, status: 'miss' };
    });
    return { score, diff };
  }
}

export function renderListening(app, params = {}) {
  let scope = params.l ? String(params.l) : 'hsk1';
  let inputMode = 'pinyin'; // 'pinyin' | 'hanzi'
  let pool = [];
  let idx = 0;
  let hintLevel = 0;
  let result = null;
  let sessionDone = 0;
  let sessionScoreSum = 0;

  function loadPool() {
    if (scope === 'mistakes') {
      pool = S.daily.mistakes.map((m) => ({
        zh: m.zh,
        py: m.py,
        vi: m.vi,
        lesson: 0,
        lv: 1,
        kind: 'Kho lỗi sai',
        gramTip: '',
      }));
    } else {
      pool = shuffle(getSentences(scope));
    }
    idx = 0;
    hintLevel = 0;
    result = null;
  }

  function currentSent() {
    return pool[idx] || null;
  }

  function draw() {
    const s = currentSent();
    const avg = sessionDone ? Math.round(sessionScoreSum / sessionDone) : 0;

    app.innerHTML = `
      <div class="page-head">
        <div>
          <h1>🎧 Luyện nghe — Nghe chép chính tả (Dictation)</h1>
          <p class="mut">Phương pháp nghe chủ động tại NinLingo: nghe câu bản xứ → gõ lại bằng Pinyin (không cần dấu) hoặc chữ Hán → hệ thống chấm từng âm tiết và tự lưu câu sai để ôn lại.</p>
        </div>
        <div class="row">
          <span class="tag pri">Phiên này: ${sessionDone} câu${sessionDone ? ` · TB ${avg}%` : ''}</span>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px">
        <div class="row-between">
          <div class="row" style="gap:8px">
            <label style="font-size:13px;font-weight:700">Nguồn bài nghe:</label>
            <select id="dicScope" style="width:auto;min-width:220px">
              <option value="phrases" ${scope === 'phrases' ? 'selected' : ''}>300 Mẫu câu giao tiếp hằng ngày</option>
              <option value="hsk1" ${scope === 'hsk1' ? 'selected' : ''}>Toàn bộ HSK 1 (Bài 1–13)</option>
              <option value="hsk2" ${scope === 'hsk2' ? 'selected' : ''}>Toàn bộ HSK 2 (Bài 14–23)</option>
              <option value="all" ${scope === 'all' ? 'selected' : ''}>Tổng hợp HSK 1 + HSK 2</option>
              <option value="mistakes" ${scope === 'mistakes' ? 'selected' : ''}>Kho lỗi sai (${S.daily.mistakes.length} câu)</option>
              ${S.lessons.map((l) => `<option value="${l.n}" ${scope === String(l.n) ? 'selected' : ''}>Bài ${l.n} · ${esc(l.zh)} (${esc(l.vi)})</option>`).join('')}
            </select>
          </div>
          <div class="seg-tabs" style="margin:0">
            <button class="${inputMode === 'pinyin' ? 'on' : ''}" data-dm="pinyin">Gõ Pinyin (không dấu)</button>
            <button class="${inputMode === 'hanzi' ? 'on' : ''}" data-dm="hanzi">Gõ Chữ Hán</button>
          </div>
        </div>
      </div>

      ${
        !s
          ? `<div class="card" style="text-align:center;padding:36px">
              <h3>${scope === 'mistakes' ? '🎉 Kho lỗi sai đang trống!' : 'Không có câu nghe nào trong mục này.'}</h3>
              <p class="mut">Hãy chọn phạm vi HSK 1 hoặc một bài học để bắt đầu luyện nghe chép chính tả.</p>
              <button class="btn pri" id="dicResetHsk1">Luyện HSK 1 ngay</button>
            </div>`
          : `<div class="practice-stage">
              <div class="row-between" style="margin-bottom:8px;font-size:13px;font-weight:700">
                <span class="mut">Câu ${idx + 1} / ${pool.length} ${s.lesson ? `· Bài ${s.lesson}` : ''} · ${esc(s.kind)}</span>
                <span class="mut">Phím tắt: <b>Ctrl+Space</b> nghe lại · <b>Enter</b> kiểm tra</span>
              </div>
              <div class="pbar" style="margin-bottom:16px"><i style="width:${Math.round((100 * idx) / Math.max(1, pool.length))}%"></i></div>

              <div class="stage-card">
                <div class="row" style="justify-content:center;gap:10px;margin-bottom:18px">
                  <button class="btn pri lg" id="dicPlay">🔊 Nghe câu</button>
                  <button class="btn" id="dicSlow">🐢 Chậm (0.6x)</button>
                  <button class="btn" id="dicFast">⚡ Tự nhiên (1.0x)</button>
                  <button class="btn sec" id="dicHint">💡 Gợi ý (${hintLevel}/2)</button>
                </div>

                ${
                  hintLevel >= 1 && !result
                    ? `<div class="card" style="background:var(--secondary-soft);border-color:rgba(217,119,6,0.35);margin-bottom:14px;padding:12px 14px">
                        <div style="font-size:13px;font-weight:700;color:var(--secondary-dark)">💡 Gợi ý nghĩa tiếng Việt:</div>
                        <div style="font-weight:700;margin-top:2px">${esc(s.vi)}</div>
                        ${
                          hintLevel >= 2
                            ? `<div class="py" style="margin-top:6px">Mở đầu: ${esc(inputMode === 'hanzi' ? s.zh.slice(0, Math.ceil(s.zh.length / 2)) + '…' : s.py.split(' ').slice(0, Math.ceil(s.py.split(' ').length / 2)).join(' ') + ' …')}</div>`
                            : ''
                        }
                      </div>`
                    : ''
                }

                <form id="dicForm">
                  <label for="dicInput" style="display:block;font-size:13.5px;font-weight:700;margin-bottom:6px">
                    ${inputMode === 'pinyin' ? 'Gõ lại câu bạn nghe bằng Pinyin (vd: wo shi zhongguoren):' : 'Gõ lại câu bạn nghe bằng Chữ Hán (vd: 我是中国人):'}
                  </label>
                  <input type="text" id="dicInput" autocomplete="off" spellcheck="false"
                    placeholder="${inputMode === 'pinyin' ? 'Nhập pinyin không cần dấu…' : 'Nhập chữ Hán…'}"
                    value="${result ? esc(result.input) : ''}" ${result ? 'readonly' : ''}
                    style="font-size:18px;padding:13px 15px;font-family:${inputMode === 'hanzi' ? 'var(--font-han)' : 'var(--font-sans)'}">
                  <div class="row-between" style="margin-top:14px">
                    <button type="button" class="btn sm" id="dicSkip">Bỏ qua câu này</button>
                    ${
                      !result
                        ? '<button type="submit" class="btn pri lg">Kiểm tra đáp án</button>'
                        : '<button type="button" class="btn ok lg" id="dicNext">Câu tiếp theo →</button>'
                    }
                  </div>
                </form>

                ${
                  result
                    ? `<div style="margin-top:18px;padding-top:18px;border-top:1.5px solid var(--border)">
                        <div class="row-between">
                          <h3 style="margin:0;color:${result.score >= 85 ? 'var(--success-dark)' : result.score >= 60 ? 'var(--secondary-dark)' : 'var(--primary)'}">
                            ${result.score >= 85 ? '🎉 Tuyệt vời!' : result.score >= 60 ? '👍 Khá tốt, xem lại chỗ thiếu nhé!' : '📌 Cần nghe kỹ lại câu này'}
                            (${result.score}%)
                          </h3>
                          <span class="tag ${result.score >= 85 ? 'hsk1' : 'pri'}">${result.score >= 85 ? '+10 XP' : '+5 XP'}</span>
                        </div>

                        <div class="diff-box" aria-label="Phân tích từng phần">
                          ${result.diff.map((d) => `<span class="diff-tok ${d.status}">${esc(d.text)}</span>`).join('')}
                        </div>

                        <div class="card" style="background:var(--bg-subtle)">
                          <div class="row-between">
                            <div>
                              <div class="han" style="font-size:24px">${esc(s.zh)}</div>
                              <div class="py" style="font-size:15px;margin-top:2px">${esc(s.py)}</div>
                              <div style="font-weight:600;margin-top:4px">${esc(s.vi)}</div>
                              ${s.gramTip ? `<div class="mut" style="font-size:12.5px;margin-top:4px">Ngữ pháp: ${esc(s.gramTip)}</div>` : ''}
                            </div>
                            <button class="btn sm" data-say="${esc(s.zh)}">🔊 Nghe lại</button>
                          </div>
                        </div>
                      </div>`
                    : ''
                }
              </div>
            </div>`
      }
    `;

    $('#dicScope', app).onchange = (e) => {
      scope = e.target.value;
      loadPool();
      draw();
      if (currentSent()) setTimeout(() => say(currentSent().zh), 200);
    };

    $$('[data-dm]', app).forEach((b) => {
      b.onclick = () => {
        inputMode = b.dataset.dm;
        result = null;
        draw();
      };
    });

    const resetBtn = $('#dicResetHsk1', app);
    if (resetBtn) {
      resetBtn.onclick = () => {
        scope = 'hsk1';
        loadPool();
        draw();
      };
    }

    if (!s) return;

    const inp = $('#dicInput', app);
    if (!result && inp) setTimeout(() => inp.focus(), 30);

    $('#dicPlay', app).onclick = () => say(s.zh, 0.85);
    $('#dicSlow', app).onclick = () => say(s.zh, 0.6);
    $('#dicFast', app).onclick = () => say(s.zh, 1.0);
    $('#dicHint', app).onclick = () => {
      hintLevel = Math.min(2, hintLevel + 1);
      draw();
    };
    $('#dicSkip', app).onclick = () => {
      idx = (idx + 1) % pool.length;
      hintLevel = 0;
      result = null;
      draw();
      setTimeout(() => say(currentSent().zh, 0.85), 220);
    };

    const form = $('#dicForm', app);
    form.onsubmit = (e) => {
      e.preventDefault();
      if (result) {
        idx = (idx + 1) % pool.length;
        hintLevel = 0;
        result = null;
        draw();
        setTimeout(() => say(currentSent().zh, 0.85), 220);
        return;
      }
      const val = inp.value.trim();
      if (!val) {
        toast('Hãy nghe và gõ câu trả lời trước nhé!');
        inp.focus();
        return;
      }
      const g = gradeDictation(val, s, inputMode);
      result = { ...g, input: val };
      sessionDone++;
      sessionScoreSum += g.score;
      const xpGain = g.score >= 85 ? 10 : 5;
      const res = addXp(xpGain, 'listen');
      if (g.score >= 85) {
        sfx.ok();
        clearMistake(s.zh);
      } else {
        sfx.bad();
        recordMistake({ zh: s.zh, py: s.py, vi: s.vi, src: 'dictation' });
      }
      celebrateXp(res, 0);
      say(s.zh, 0.85);
      draw();
      setTimeout(() => $('#dicNext', app)?.focus(), 40);
    };

    const nextBtn = $('#dicNext', app);
    if (nextBtn) {
      nextBtn.onclick = () => {
        idx = (idx + 1) % pool.length;
        hintLevel = 0;
        result = null;
        draw();
        setTimeout(() => say(currentSent().zh, 0.85), 220);
      };
    }

    if (inp) {
      inp.onkeydown = (e) => {
        if (e.ctrlKey && e.code === 'Space') {
          e.preventDefault();
          say(s.zh, 0.85);
        }
      };
    }
  }

  loadPool();
  draw();
  if (currentSent()) setTimeout(() => say(currentSent().zh, 0.85), 280);
}
