/* ==========================================================================
   6 Trò chơi tiếng Trung theo phong cách Baolingo (Chơi 5 phút, nhớ từ cả tuần):
   1) Luyện Gõ (Word Shooter — nhìn chữ Hán rơi, gõ Pinyin)
   2) Mưa Từ Vựng (Active Recall — nhìn nghĩa Việt rơi, nhớ chữ & gõ Pinyin)
   3) Ong Chính Tả (Spelling Bee — nghe phát âm & gõ Pinyin chuẩn)
   4) Đoán Từ (Pinyin Wordle — đoán Pinyin trong 6 lượt với gợi ý xanh/vàng)
   5) Đấu Trường Từ Vựng 60s (Speed Battle)
   6) Nối Từ Thần Tốc (Memory Match)
   ========================================================================== */
import { S, addXp, lessonWords, save } from '../state.js';
import { say, sfx } from '../speech.js';
import { $, $$, celebrateXp, esc, shuffle, stripPinyin, toast } from '../ui.js';

let activeCleanup = null;

export function cleanupGames() {
  if (activeCleanup) {
    try { activeCleanup(); } catch { /* ignore */ }
    activeCleanup = null;
  }
}

function getPool(scope) {
  let ws;
  if (scope === 'hsk1') ws = S.vocab.filter((w) => typeof w.l === 'number' && w.l >= 1 && w.l <= 13);
  else if (scope === 'hsk2') ws = S.vocab.filter((w) => typeof w.l === 'number' && w.l >= 14 && w.l <= 23);
  else if (scope.startsWith('hsk30-')) ws = lessonWords(scope);
  else if (scope === 'all') ws = S.vocab.filter((w) => w.hz && w.py && w.vi);
  else ws = lessonWords(Number(scope));
  return ws.filter((w) => {
    const k = stripPinyin((w.py || '').split('/')[0]);
    return w.hz && w.py && w.vi && k.length >= 2 && k.length <= 14 && !w.hz.includes('…');
  });
}

export function renderGames(app) {
  cleanupGames();
  let mode = 'lobby';
  let scope = 'hsk1';

  function draw() {
    cleanupGames();
    if (mode === 'lobby') {
      const best = S.daily.gameBest || {};
      app.innerHTML = `
        <div class="page-head">
          <div>
            <h1>🎮 Trò chơi tiếng Trung (6 chế độ NinLingo)</h1>
            <p class="mut">Chơi 5 phút = ôn bài 5 phút bằng ghi nhớ chủ động (Active Recall). Chọn bộ từ HSK 1–4 hoặc bài đang học!</p>
          </div>
          <div class="row">
            <label style="font-size:13px;font-weight:700">Bộ từ chơi:</label>
            <select id="gmScope" style="width:auto;min-width:220px">
              <option value="hsk1" ${scope === 'hsk1' ? 'selected' : ''}>Giáo trình lớp · HSK 1 (Bài 1–13)</option>
              <option value="hsk2" ${scope === 'hsk2' ? 'selected' : ''}>Giáo trình lớp · HSK 2 (Bài 14–23)</option>
              <option value="hsk30-1" ${scope === 'hsk30-1' ? 'selected' : ''}>HSK 3.0 · Cấp 1 (506 từ)</option>
              <option value="hsk30-2" ${scope === 'hsk30-2' ? 'selected' : ''}>HSK 3.0 · Cấp 2 (750 từ)</option>
              <option value="hsk30-3" ${scope === 'hsk30-3' ? 'selected' : ''}>HSK 3.0 · Cấp 3 (953 từ)</option>
              <option value="hsk30-4" ${scope === 'hsk30-4' ? 'selected' : ''}>HSK 3.0 · Cấp 4 (972 từ)</option>
              ${S.lessons.map((l) => `<option value="${l.n}" ${scope === String(l.n) ? 'selected' : ''}>Bài ${l.n} · ${esc(l.zh)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(275px,1fr));gap:15px">
          <div class="card card-hover" style="display:flex;flex-direction:column;gap:8px;border-top:4px solid var(--primary)">
            <div class="row-between"><span class="tag pri">Gõ Pinyin</span><span class="mut" style="font-size:12px">Kỷ lục: <b>${best.shooter || 0}</b></span></div>
            <h3 style="margin:0;font-size:17px">☄️ Luyện Gõ (Word Shooter)</h3>
            <p class="mut" style="flex:1;font-size:13.5px">Chữ Hán rơi từ trên xuống — gõ Pinyin không dấu để bắn hạ trước khi chạm đất.</p>
            <button class="btn pri" data-play="shooter">Chơi ngay</button>
          </div>

          <div class="card card-hover" style="display:flex;flex-direction:column;gap:8px;border-top:4px solid var(--secondary)">
            <div class="row-between"><span class="tag hsk2">Active Recall</span><span class="mut" style="font-size:12px">Kỷ lục: <b>${best.rain || 0}</b></span></div>
            <h3 style="margin:0;font-size:17px">🌧️ Mưa Từ Vựng (Nhìn nghĩa nhớ từ)</h3>
            <p class="mut" style="flex:1;font-size:13.5px">Chỉ hiện nghĩa tiếng Việt đang rơi — tự nhớ ra từ tiếng Trung và gõ Pinyin để bắn hạ!</p>
            <button class="btn sec" data-play="rain">Chơi ngay</button>
          </div>

          <div class="card card-hover" style="display:flex;flex-direction:column;gap:8px;border-top:4px solid var(--info)">
            <div class="row-between"><span class="tag info">Nghe & Gõ</span><span class="mut" style="font-size:12px">Kỷ lục: <b>${best.bee || 0}</b></span></div>
            <h3 style="margin:0;font-size:17px">🐝 Ong Chính Tả (Spelling Bee)</h3>
            <p class="mut" style="flex:1;font-size:13.5px">Nghe phát âm bản xứ và gõ Pinyin thật chuẩn xác để nuôi chuỗi Combo liên hoàn.</p>
            <button class="btn pri" data-play="bee">Chơi ngay</button>
          </div>

          <div class="card card-hover" style="display:flex;flex-direction:column;gap:8px;border-top:4px solid var(--purple)">
            <div class="row-between"><span class="tag purple">6 Lượt Đoán</span><span class="mut" style="font-size:12px">Đã giải: <b>${best.wordle || 0}</b></span></div>
            <h3 style="margin:0;font-size:17px">🟩 Đoán Từ (Pinyin Wordle)</h3>
            <p class="mut" style="flex:1;font-size:13.5px">Nhìn chữ Hán & nghĩa, đánh vần Pinyin trong 6 lượt với gợi ý màu xanh/vàng từng chữ cái.</p>
            <button class="btn" data-play="wordle">Chơi ngay</button>
          </div>

          <div class="card card-hover" style="display:flex;flex-direction:column;gap:8px;border-top:4px solid var(--secondary)">
            <div class="row-between"><span class="tag hsk2">⚡ 60 giây</span><span class="mut" style="font-size:12px">Kỷ lục: <b>${best.battle || 0}</b></span></div>
            <h3 style="margin:0;font-size:17px">⚔️ Đấu Trường Từ Vựng</h3>
            <p class="mut" style="flex:1;font-size:13.5px">Đua tốc độ 60 giây trả lời trắc nghiệm liên hoàn với đối thủ AI, nhân đôi điểm theo Combo.</p>
            <button class="btn sec" data-play="battle">Vào đấu trường</button>
          </div>

          <div class="card card-hover" style="display:flex;flex-direction:column;gap:8px;border-top:4px solid var(--success)">
            <div class="row-between"><span class="tag hsk1">🧩 Trí nhớ</span><span class="mut" style="font-size:12px">Tốt nhất: <b>${best.match ? best.match + 's' : '—'}</b></span></div>
            <h3 style="margin:0;font-size:17px">🃏 Nối Từ Thần Tốc</h3>
            <p class="mut" style="flex:1;font-size:13.5px">Ghép nhanh 6 cặp Chữ Hán ↔ Nghĩa tiếng Việt sạch bảng trong thời gian ngắn nhất.</p>
            <button class="btn ok" data-play="match">Chơi ghép cặp</button>
          </div>
        </div>
      `;

      $('#gmScope', app).onchange = (e) => { scope = e.target.value; };
      $$('[data-play]', app).forEach((b) => {
        b.onclick = () => { mode = b.dataset.play; draw(); };
      });
      return;
    }

    const back = () => { mode = 'lobby'; draw(); };
    if (mode === 'shooter') mountFallingGame(app, scope, 'shooter', back);
    else if (mode === 'rain') mountFallingGame(app, scope, 'rain', back);
    else if (mode === 'bee') mountSpellingBee(app, scope, back);
    else if (mode === 'wordle') mountWordle(app, scope, back);
    else if (mode === 'battle') mountBattle(app, scope, back);
    else if (mode === 'match') mountMatch(app, scope, back);
  }

  draw();
}

/* ---------- Game 1 & 2: Falling Shooter / Vocab Rain ---------- */
function mountFallingGame(app, scope, variant, onExit) {
  const pool = getPool(scope);
  if (pool.length < 4) { toast('Bộ từ quá ít, hãy chọn HSK 1 hoặc HSK 2!'); onExit(); return; }

  const isRain = variant === 'rain';
  let running = true;
  let score = 0;
  let combo = 0;
  let lives = 5;
  let cleared = 0;
  let activeWords = [];
  let nextId = 1;
  let lastSpawn = 0;
  let lastFrame = performance.now();
  let rafId = null;

  app.innerHTML = `
    <div class="practice-stage">
      <div class="row-between" style="margin-bottom:10px">
        <button class="btn sm" id="shBack">← Chọn game khác</button>
        <div class="row" style="gap:10px">
          <span class="tag pri">${isRain ? '🌧️ Mưa Từ Vựng' : '☄️ Luyện Gõ'} · Điểm: <b id="shScore">0</b></span>
          <span class="tag hsk2">Combo: <b id="shCombo">x1</b></span>
          <span class="tag" id="shLives">❤️❤️❤️❤️❤️</span>
        </div>
      </div>

      <div class="shooter-arena" id="shArena"><div class="danger-line"></div></div>

      <div class="card" style="padding:12px 16px">
        <div class="row" style="gap:10px;flex-wrap:nowrap">
          <input type="text" id="shInput" placeholder="${isRain ? 'Nhìn nghĩa tiếng Việt rơi xuống, nhớ từ và gõ Pinyin không dấu…' : 'Gõ Pinyin không dấu để bắn chữ đang rơi (vd: nihao, xuexi)…'}" autocomplete="off" spellcheck="false" style="font-size:17px;font-weight:700">
          <button class="btn sm" id="shPause" style="flex:none;white-space:nowrap">Tạm dừng</button>
        </div>
      </div>
    </div>`;

  const arena = $('#shArena', app);
  const inp = $('#shInput', app);
  inp.focus();

  function spawn() {
    const w = pool[Math.floor(Math.random() * pool.length)];
    const key = stripPinyin(w.py.split('/')[0]);
    const el = document.createElement('div');
    el.className = 'fall-word';
    el.innerHTML = isRain
      ? `<span style="font-weight:800;font-size:15px;display:block;max-width:160px">${esc(w.vi.slice(0, 26))}</span><span class="hint">${w.hv ? `Hán Việt: ${esc(w.hv)}` : `${w.hz.length} chữ Hán`}</span>`
      : `<span class="hz">${esc(w.hz)}</span><span class="hint">${esc(w.vi.slice(0, 20))}</span>`;
    const maxX = Math.max(40, arena.clientWidth - 170);
    const x = 14 + Math.random() * (maxX - 14);
    el.style.left = x + 'px';
    el.style.top = '8px';
    arena.append(el);
    activeWords.push({
      id: nextId++,
      w,
      key,
      y: 8,
      speed: (isRain ? 26 : 32) + Math.min(50, cleared * 2.0) + Math.random() * 12,
      el,
    });
  }

  function updateHud() {
    $('#shScore', app).textContent = score;
    $('#shCombo', app).textContent = 'x' + Math.max(1, 1 + Math.floor(combo / 3));
    $('#shLives', app).textContent = '❤️'.repeat(Math.max(0, lives)) + '🖤'.repeat(Math.max(0, 5 - lives));
  }

  function gameOver() {
    running = false;
    cancelAnimationFrame(rafId);
    const prevBest = S.daily.gameBest[variant] || 0;
    const isBest = score > prevBest;
    if (isBest) S.daily.gameBest[variant] = score;
    const xp = Math.min(40, Math.max(5, Math.round(score / 12)));
    const res = addXp(xp, 'game');
    save();
    sfx.win();
    celebrateXp(res, xp);

    arena.innerHTML = `
      <div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;gap:10px">
        <div style="font-size:48px">${isBest ? '🏆' : '☄️'}</div>
        <h2 style="color:#fff;margin:0">Kết thúc! Điểm của anh: ${score}</h2>
        <p style="color:#d6d3d1;margin:0">Đã bắn hạ ${cleared} từ · +${xp} XP ${isBest ? '· Kỷ lục mới!' : ''}</p>
        <div class="row" style="margin-top:8px">
          <button class="btn pri" id="shRetry">Chơi lại</button>
          <button class="btn" id="shExit2" style="color:#292524">Về kho game</button>
        </div>
      </div>`;
    $('#shRetry', arena).onclick = () => mountFallingGame(app, scope, variant, onExit);
    $('#shExit2', arena).onclick = onExit;
  }

  function loop(ts) {
    if (!running) return;
    const dt = Math.min(0.06, (ts - lastFrame) / 1000);
    lastFrame = ts;
    const spawnEvery = Math.max(1250, 2700 - cleared * 42);
    if (ts - lastSpawn > spawnEvery && activeWords.length < 5) { spawn(); lastSpawn = ts; }

    const typed = stripPinyin(inp.value);
    const limitY = arena.clientHeight - 58;
    for (let i = activeWords.length - 1; i >= 0; i--) {
      const item = activeWords[i];
      item.y += item.speed * dt;
      item.el.style.top = item.y + 'px';
      item.el.classList.toggle('locked', typed.length >= 1 && item.key.startsWith(typed));
      if (item.y >= limitY) {
        const missed = item.w;
        item.el.remove();
        activeWords.splice(i, 1);
        lives--;
        combo = 0;
        sfx.bad();
        toast(`Trượt: ${missed.hz} (${missed.py}) — ${missed.vi}`);
        updateHud();
        if (lives <= 0) { gameOver(); return; }
      }
    }
    rafId = requestAnimationFrame(loop);
  }

  inp.oninput = () => {
    const typed = stripPinyin(inp.value);
    if (!typed) return;
    const hitIdx = activeWords.findIndex((it) => it.key === typed);
    if (hitIdx >= 0) {
      const hit = activeWords[hitIdx];
      hit.el.remove();
      activeWords.splice(hitIdx, 1);
      combo++;
      cleared++;
      score += 10 * (1 + Math.floor(combo / 3));
      sfx.zap();
      say(hit.w.hz, 1.0);
      inp.value = '';
      updateHud();
    }
  };

  $('#shPause', app).onclick = (e) => {
    running = !running;
    e.target.textContent = running ? 'Tạm dừng' : 'Tiếp tục';
    if (running) { lastFrame = performance.now(); rafId = requestAnimationFrame(loop); inp.focus(); }
  };
  $('#shBack', app).onclick = () => { running = false; cancelAnimationFrame(rafId); onExit(); };
  activeCleanup = () => { running = false; cancelAnimationFrame(rafId); };

  spawn();
  lastSpawn = performance.now();
  rafId = requestAnimationFrame(loop);
}

/* ---------- Game 3: Ong Chính Tả (Spelling Bee) ---------- */
function mountSpellingBee(app, scope, onExit) {
  const pool = shuffle(getPool(scope));
  let idx = 0;
  let score = 0;
  let streak = 0;
  let hintShown = false;
  let feedback = null;

  function draw() {
    const w = pool[idx % pool.length];
    const target = stripPinyin(w.py.split('/')[0]);

    app.innerHTML = `
      <div class="practice-stage">
        <div class="row-between" style="margin-bottom:12px">
          <button class="btn sm" id="beeBack">← Chọn game khác</button>
          <div class="row" style="gap:10px">
            <span class="tag pri">🐝 Điểm: <b>${score}</b></span>
            <span class="tag hsk2">🔥 Chuỗi: <b>${streak}</b></span>
          </div>
        </div>

        <div class="stage-card" style="text-align:center">
          <span class="tag info" style="margin-bottom:8px">Nghe phát âm và gõ Pinyin không dấu</span>
          <div class="row" style="justify-content:center;gap:10px;margin:14px 0">
            <button class="btn pri lg" id="beePlay">🔊 Nghe từ</button>
            <button class="btn" id="beeSlow">🐢 Nghe chậm</button>
            <button class="btn sec" id="beeHint">💡 Gợi ý nghĩa</button>
          </div>

          ${hintShown && !feedback ? `<div class="card" style="background:var(--secondary-soft);padding:10px;margin-bottom:12px"><b>Nghĩa:</b> ${esc(w.vi)} · (${target.length} chữ cái, bắt đầu bằng <b>${target[0]}</b>…)</div>` : ''}

          <form id="beeForm" style="max-width:440px;margin:0 auto">
            <input type="text" id="beeIn" autocomplete="off" spellcheck="false" placeholder="Gõ Pinyin (vd: pengyou)…" ${feedback ? 'readonly' : ''} style="font-size:20px;text-align:center;font-weight:700">
            <div class="row" style="justify-content:center;margin-top:12px">
              ${!feedback ? '<button type="submit" class="btn pri lg">Kiểm tra</button>' : '<button type="button" class="btn ok lg" id="beeNext">Từ tiếp theo →</button>'}
            </div>
          </form>

          ${
            feedback
              ? `<div class="card" style="margin-top:16px;background:${feedback.ok ? 'var(--success-soft)' : 'var(--primary-soft)'}">
                  <h3 style="margin:0">${feedback.ok ? '🎉 Chuẩn xác! (+10 điểm)' : '📌 Đáp án chuẩn:'}</h3>
                  <div class="han" style="font-size:34px;margin-top:6px">${esc(w.hz)}</div>
                  <div class="py" style="font-size:19px">${esc(w.py)}</div>
                  <div style="font-weight:700">${esc(w.vi)}</div>
                </div>`
              : ''
          }
        </div>
      </div>`;

    $('#beeBack', app).onclick = onExit;
    $('#beePlay', app).onclick = () => say(w.hz, 0.85);
    $('#beeSlow', app).onclick = () => say(w.hz, 0.6);
    $('#beeHint', app).onclick = () => { hintShown = true; draw(); };

    const inp = $('#beeIn', app);
    if (!feedback) {
      setTimeout(() => { inp.focus(); say(w.hz, 0.85); }, 180);
    }
    $('#beeForm', app).onsubmit = (e) => {
      e.preventDefault();
      if (feedback) { idx++; hintShown = false; feedback = null; draw(); return; }
      const val = stripPinyin(inp.value);
      if (!val) return;
      const ok = val === target;
      feedback = { ok };
      if (ok) {
        streak++;
        score += 10 + Math.min(20, streak * 2);
        if (score > (S.daily.gameBest.bee || 0)) S.daily.gameBest.bee = score;
        const res = addXp(5, 'game');
        sfx.ok();
        if (res.hitGoal) celebrateXp(res, 0);
      } else {
        streak = 0;
        sfx.bad();
      }
      save();
      draw();
      setTimeout(() => $('#beeNext', app)?.focus(), 40);
    };
    const nx = $('#beeNext', app);
    if (nx) nx.onclick = () => { idx++; hintShown = false; feedback = null; draw(); };
  }

  draw();
}

/* ---------- Game 4: Đoán Từ (Pinyin Wordle — 6 lượt) ---------- */
function mountWordle(app, scope, onExit) {
  const pool = shuffle(getPool(scope).filter((w) => {
    const k = stripPinyin(w.py.split('/')[0]);
    return k.length >= 3 && k.length <= 8;
  }));
  let wordIdx = 0;
  let guesses = [];
  let status = 'play'; // 'play' | 'win' | 'lose'

  function draw() {
    const w = pool[wordIdx % pool.length];
    const target = stripPinyin(w.py.split('/')[0]);
    const len = target.length;

    const evalRow = (g) => {
      const res = new Array(len).fill('miss');
      const rem = [...target];
      for (let i = 0; i < len; i++) {
        if (g[i] === target[i]) { res[i] = 'ok'; rem[i] = null; }
      }
      for (let i = 0; i < len; i++) {
        if (res[i] === 'ok') continue;
        const p = rem.indexOf(g[i]);
        if (p >= 0) { res[i] = 'warn'; rem[p] = null; }
      }
      return res;
    };

    app.innerHTML = `
      <div class="practice-stage">
        <div class="row-between" style="margin-bottom:12px">
          <button class="btn sm" id="wdBack">← Chọn game khác</button>
          <span class="tag purple">🟩 Đã giải: <b>${S.daily.gameBest.wordle || 0}</b> từ</span>
        </div>

        <div class="stage-card" style="text-align:center">
          <span class="tag pri">Đoán Pinyin (${len} chữ cái, không dấu) trong 6 lượt</span>
          <div class="big-han" style="margin:10px 0 4px">${esc(w.hz)}</div>
          <div style="font-weight:700;margin-bottom:14px">${esc(w.vi)} ${w.hv ? `<span class="hv">(${esc(w.hv)})</span>` : ''}</div>

          <div style="display:flex;flex-direction:column;gap:6px;align-items:center;margin-bottom:16px">
            ${Array.from({ length: 6 })
              .map((_, r) => {
                const g = guesses[r] || '';
                const ev = g ? evalRow(g) : null;
                return `<div style="display:flex;gap:6px">
                  ${Array.from({ length: len })
                    .map((__, c) => {
                      const ch = g[c] || '';
                      const st = ev ? ev[c] : '';
                      const bg =
                        st === 'ok' ? 'var(--success);color:#fff;border-color:var(--success)'
                        : st === 'warn' ? 'var(--secondary);color:#fff;border-color:var(--secondary)'
                        : st === 'miss' ? 'var(--muted);color:var(--muted-fg)'
                        : 'var(--card)';
                      return `<span style="width:42px;height:44px;border-radius:10px;border:2px solid var(--border);display:grid;place-items:center;font-weight:800;font-size:18px;text-transform:uppercase;background:${bg}">${esc(ch)}</span>`;
                    })
                    .join('')}
                </div>`;
              })
              .join('')}
          </div>

          ${
            status === 'play'
              ? `<form id="wdForm" style="max-width:360px;margin:0 auto">
                  <div class="row" style="flex-wrap:nowrap">
                    <input type="text" id="wdIn" maxlength="${len}" placeholder="Nhập đúng ${len} chữ cái…" autocomplete="off" style="text-align:center;font-size:18px;font-weight:700;text-transform:lowercase">
                    <button type="submit" class="btn pri" style="flex:none">Đoán</button>
                  </div>
                </form>`
              : `<div class="card" style="background:${status === 'win' ? 'var(--success-soft)' : 'var(--primary-soft)'}">
                  <h3 style="margin:0">${status === 'win' ? '🎉 Giải chuẩn xác! (+15 XP)' : 'Hết 6 lượt rồi!'}</h3>
                  <div class="py" style="font-size:20px;margin:6px 0">${esc(w.py)} (${target})</div>
                  <button class="btn pri" id="wdNext">Từ tiếp theo →</button>
                </div>`
          }
        </div>
      </div>`;

    $('#wdBack', app).onclick = onExit;
    if (status === 'play') {
      const inp = $('#wdIn', app);
      setTimeout(() => inp.focus(), 30);
      $('#wdForm', app).onsubmit = (e) => {
        e.preventDefault();
        const g = stripPinyin(inp.value);
        if (g.length !== len) { toast(`Hãy nhập đủ ${len} chữ cái Pinyin!`); return; }
        guesses.push(g);
        if (g === target) {
          status = 'win';
          S.daily.gameBest.wordle = (S.daily.gameBest.wordle || 0) + 1;
          const res = addXp(15, 'game');
          sfx.win();
          say(w.hz);
          save();
          celebrateXp(res, 15);
        } else if (guesses.length >= 6) {
          status = 'lose';
          sfx.bad();
          say(w.hz);
        } else {
          sfx.ok();
        }
        draw();
      };
    } else {
      $('#wdNext', app).onclick = () => { wordIdx++; guesses = []; status = 'play'; draw(); };
    }
  }

  draw();
}

/* ---------- Game 5: Đấu Trường Từ Vựng 60s ---------- */
function mountBattle(app, scope, onExit) {
  const pool = getPool(scope);
  let timeLeft = 60;
  let score = 0;
  let rivalScore = 0;
  let combo = 0;
  let answered = 0;
  let q = null;

  const timer = setInterval(() => {
    timeLeft--;
    if (Math.random() < 0.45) rivalScore += 10;
    const tEl = $('#btTime', app);
    const rEl = $('#btRival', app);
    if (tEl) tEl.textContent = timeLeft + 's';
    if (rEl) rEl.textContent = rivalScore;
    if (timeLeft <= 0) finish();
  }, 1000);
  activeCleanup = () => clearInterval(timer);

  function nextQ() {
    const w = pool[Math.floor(Math.random() * pool.length)];
    const others = shuffle(pool.filter((x) => x.hz !== w.hz && x.vi !== w.vi)).slice(0, 3);
    const askHz = Math.random() < 0.5;
    q = { w, askHz, opts: shuffle([w, ...others]) };
    drawQ();
  }

  function finish() {
    clearInterval(timer);
    const win = score >= rivalScore;
    if (score > (S.daily.gameBest.battle || 0)) S.daily.gameBest.battle = score;
    const xp = Math.min(40, Math.max(8, Math.round(score / 10)));
    const res = addXp(xp, 'game');
    save();
    sfx.win();
    celebrateXp(res, xp);

    app.innerHTML = `
      <div class="practice-stage"><div class="stage-card" style="text-align:center">
        <div style="font-size:56px">${win ? '🏆' : '⚔️'}</div>
        <h2>${win ? 'Chiến thắng Đấu trường!' : 'Hết giờ! Rất sát nút!'}</h2>
        <p class="mut">Bạn: <b>${score} điểm</b> (${answered} câu đúng) · Đối thủ AI: <b>${rivalScore} điểm</b> · +${xp} XP</p>
        <div class="row" style="justify-content:center;margin-top:16px">
          <button class="btn pri" id="btRetry">Đấu lại</button>
          <button class="btn" id="btBack2">Về kho game</button>
        </div>
      </div></div>`;
    $('#btRetry', app).onclick = () => mountBattle(app, scope, onExit);
    $('#btBack2', app).onclick = onExit;
  }

  function drawQ() {
    app.innerHTML = `
      <div class="practice-stage">
        <div class="row-between" style="margin-bottom:12px">
          <button class="btn sm" id="btExit">← Thoát</button>
          <div class="row" style="gap:10px">
            <span class="tag hsk1">Bạn: <b>${score}</b></span>
            <span class="tag">Đối thủ: <b id="btRival">${rivalScore}</b></span>
            <span class="tag hsk2">🔥 x${Math.max(1, 1 + Math.floor(combo / 3))}</span>
            <span class="tag pri">⏱ <b id="btTime">${timeLeft}s</b></span>
          </div>
        </div>
        <div class="stage-card" style="text-align:center">
          <span class="tag info">${q.askHz ? 'Chọn chữ Hán đúng' : 'Chọn nghĩa tiếng Việt đúng'}</span>
          ${q.askHz ? `<h2 style="font-size:26px;margin:14px 0">${esc(q.w.vi)}</h2>` : `<div class="big-han" style="margin:10px 0">${esc(q.w.hz)}</div><div class="py">${esc(q.w.py)}</div>`}
          <div class="opts-grid">
            ${q.opts.map((o, i) => `<button class="opt-btn ${q.askHz ? 'hz' : ''}" data-bopt="${i}">${esc(q.askHz ? o.hz : o.vi)}</button>`).join('')}
          </div>
        </div>
      </div>`;

    $('#btExit', app).onclick = () => { clearInterval(timer); onExit(); };
    $$('[data-bopt]', app).forEach((b) => {
      b.onclick = () => {
        const picked = q.opts[Number(b.dataset.bopt)];
        if (picked === q.w) {
          combo++;
          answered++;
          score += 10 * (1 + Math.floor(combo / 3));
          sfx.ok();
          say(q.w.hz, 1.0);
          nextQ();
        } else {
          combo = 0;
          sfx.bad();
          b.classList.add('bad');
          b.disabled = true;
        }
      };
    });
  }

  nextQ();
}

/* ---------- Game 6: Nối Từ Thần Tốc (Memory Match) ---------- */
function mountMatch(app, scope, onExit) {
  const pool = shuffle(getPool(scope)).slice(0, 6);
  const tiles = shuffle([
    ...pool.map((w) => ({ id: w.id, side: 'hz', label: w.hz, sub: w.py, w })),
    ...pool.map((w) => ({ id: w.id, side: 'vi', label: w.vi, sub: w.hv || '', w })),
  ]);

  let selected = null;
  const matched = new Set();
  const startAt = Date.now();
  let sec = 0;
  const timer = setInterval(() => {
    sec = Math.round((Date.now() - startAt) / 1000);
    const el = $('#mtSec', app);
    if (el) el.textContent = sec + 's';
  }, 250);
  activeCleanup = () => clearInterval(timer);

  function draw() {
    if (matched.size >= pool.length) {
      clearInterval(timer);
      const best = S.daily.gameBest.match;
      const isBest = !best || sec < best;
      if (isBest) S.daily.gameBest.match = sec;
      const res = addXp(15, 'game');
      save();
      sfx.win();
      celebrateXp(res, 15);

      app.innerHTML = `<div class="practice-stage"><div class="stage-card" style="text-align:center">
        <div style="font-size:56px">🎉</div>
        <h2>Hoàn thành trong ${sec} giây! (+15 XP)</h2>
        <p class="mut">${isBest ? '🏆 Kỷ lục mới của anh!' : `Kỷ lục hiện tại: ${best} giây`}</p>
        <div class="row" style="justify-content:center;margin-top:16px">
          <button class="btn pri" id="mtAgain">Chơi ván mới</button>
          <button class="btn" id="mtBack2">Về kho game</button>
        </div>
      </div></div>`;
      $('#mtAgain', app).onclick = () => mountMatch(app, scope, onExit);
      $('#mtBack2', app).onclick = onExit;
      return;
    }

    app.innerHTML = `
      <div class="practice-stage">
        <div class="row-between" style="margin-bottom:10px">
          <button class="btn sm" id="mtExit">← Chọn game khác</button>
          <div class="row" style="gap:10px">
            <span class="tag hsk1">Đã ghép: ${matched.size}/${pool.length}</span>
            <span class="tag pri">⏱ <b id="mtSec">${sec}s</b></span>
          </div>
        </div>
        <div class="stage-card">
          <h3 style="text-align:center;margin-bottom:4px">Chạm 1 ô Chữ Hán và 1 ô Nghĩa tiếng Việt tương ứng</h3>
          <div class="match-grid">
            ${tiles
              .map((t, idx) => {
                const isDone = matched.has(t.id);
                const isSel = selected === idx;
                return `<button class="match-tile ${t.side === 'hz' ? 'hz' : ''} ${isDone ? 'done' : ''} ${isSel ? 'sel' : ''}" data-mt="${idx}">
                  <span>${esc(t.label)}</span>
                  ${t.sub && t.side === 'hz' ? `<small class="py" style="font-size:12px">${esc(t.sub)}</small>` : ''}
                </button>`;
              })
              .join('')}
          </div>
        </div>
      </div>`;

    $('#mtExit', app).onclick = () => { clearInterval(timer); onExit(); };
    $$('[data-mt]', app).forEach((b) => {
      b.onclick = () => {
        const idx = Number(b.dataset.mt);
        if (selected === null) {
          selected = idx;
          if (tiles[idx].side === 'hz') say(tiles[idx].w.hz, 1.0);
          draw();
          return;
        }
        if (selected === idx) { selected = null; draw(); return; }
        const a = tiles[selected];
        const c = tiles[idx];
        if (a.id === c.id && a.side !== c.side) {
          matched.add(a.id);
          sfx.ok();
          say(a.w.hz, 1.0);
          selected = null;
          draw();
        } else {
          sfx.bad();
          b.classList.add('err');
          selected = null;
          setTimeout(draw, 260);
        }
      };
    });
  }

  draw();
}
