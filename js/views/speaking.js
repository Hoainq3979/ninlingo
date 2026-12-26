/* ==========================================================================
   Shadowing Studio (Luyện nói nhại giọng bản xứ kiểu Baolingo)
   - Ruby-style Tone-Colored Pinyin + Hanzi
   - Nguồn đa dạng: 30 Ngày Mẫu câu, 23 Bài HSK1-2, 10 Truyện đọc, Kho lỗi sai
   - Auto-Shadowing (Nghe mẫu -> Đếm ngược đọc theo -> Lặp / Chuyển câu)
   - Ghi âm + Sóng âm + Chấm điểm SpeechRecognition (zh-CN) + Nghe so sánh A/B
   ========================================================================== */
import { S, addXp, clearMistake, getSentences, recordMistake } from '../state.js';
import { getSpeechRecognition, say, sfx, stopSpeaking } from '../speech.js';
import { $, $$, celebrateXp, esc, shuffle, stripHanzi, toast } from '../ui.js';

const TONE_MAP = [
  ['āēīōūǖĀĒĪŌŪǕ', 1],
  ['áéíóúǘÁÉÍÓÚǗ', 2],
  ['ǎěǐǒǔǚǍĚǏǑǓǙ', 3],
  ['àèìòùǜÀÈÌÒÙǛ', 4],
];

export function detectTone(syllable) {
  for (const [chars, num] of TONE_MAP) {
    for (const ch of syllable) {
      if (chars.includes(ch)) return num;
    }
  }
  return 0;
}

export function renderTonePinyin(pyStr) {
  const parts = String(pyStr || '').split(/(\s+)/);
  return parts
    .map((tok) => {
      if (!tok.trim()) return tok;
      const t = detectTone(tok);
      return `<span class="tone-t${t}">${esc(tok)}</span>`;
    })
    .join('');
}

function scoreSpeech(spoken, targetZh) {
  const t = stripHanzi(targetZh);
  const a = stripHanzi(spoken);
  if (!t) return { score: 0, chars: [] };
  let hit = 0;
  const remaining = [...a];
  const chars = [...t].map((ch) => {
    const pos = remaining.indexOf(ch);
    if (pos >= 0) {
      hit++;
      remaining.splice(pos, 1);
      return { ch, ok: true };
    }
    return { ch, ok: false };
  });
  return { score: Math.round((100 * hit) / t.length), chars };
}

function getShadowPool(scope) {
  if (scope.startsWith('day-')) {
    const dayNum = Number(scope.slice(4));
    const d = (S.phrases.days || []).find((x) => x.day === dayNum);
    return (d?.items || []).map((it) => ({
      zh: it.zh,
      py: it.py,
      vi: it.vi,
      kind: `Ngày ${dayNum} · ${d.topic}`,
      note: `${it.pat} — ${it.note}`,
    }));
  }
  if (scope.startsWith('story-')) {
    const sid = scope.slice(6);
    const st = (S.stories || []).find((x) => x.id === sid);
    return (st?.lines || []).map((ln) => ({
      zh: ln.zh,
      py: ln.py,
      vi: ln.vi,
      kind: `Truyện · ${st.title}`,
      note: st.grammarNote || '',
    }));
  }
  if (scope === 'mistakes') {
    return (S.daily.mistakes || []).map((m) => ({
      zh: m.zh,
      py: m.py,
      vi: m.vi,
      kind: 'Kho lỗi sai',
      note: '',
    }));
  }
  const sents = getSentences(scope);
  return scope === 'all' || scope === 'hsk1' || scope === 'hsk2' || scope === 'phrases'
    ? shuffle(sents)
    : sents;
}

export function renderSpeaking(app, params = {}) {
  let scope = params.l ? String(params.l) : (S.phrases.days?.length ? 'day-1' : '1');
  let pool = [];
  let idx = 0;
  let speed = S.settings.rate || 0.85;
  let hidePy = false;
  let hideVi = false;
  let recording = false;
  let autoMode = false;
  let autoToken = 0;
  let autoStatus = '';
  let transcript = '';
  let evalResult = null;
  let userAudioUrl = null;
  const scoresByIdx = {};

  let mediaRecorder = null;
  let audioChunks = [];
  let recognition = null;
  let streamRef = null;
  let rafId = null;

  const SR = getSpeechRecognition();

  function loadPool() {
    stopAuto();
    pool = getShadowPool(scope);
    idx = 0;
    resetAttempt();
  }

  function stopAuto() {
    autoMode = false;
    autoToken++;
    autoStatus = '';
    stopSpeaking();
  }

  function resetAttempt() {
    stopRec();
    transcript = '';
    evalResult = null;
    if (userAudioUrl) {
      URL.revokeObjectURL(userAudioUrl);
      userAudioUrl = null;
    }
  }

  function stopRec() {
    recording = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    try { recognition?.stop(); } catch { /* ignore */ }
    recognition = null;
    try {
      if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
    } catch { /* ignore */ }
    if (streamRef) {
      streamRef.getTracks().forEach((t) => t.stop());
      streamRef = null;
    }
  }

  async function runAutoShadow() {
    if (autoMode) {
      stopAuto();
      draw();
      return;
    }
    stopRec();
    autoMode = true;
    const myTok = ++autoToken;

    while (autoMode && myTok === autoToken && idx < pool.length) {
      const s = pool[idx];
      if (!s || !document.body.contains(app)) break;

      autoStatus = '🔊 Đang phát giọng mẫu (lần 1)…';
      draw();
      await say(s.zh, speed);
      if (myTok !== autoToken || !autoMode) break;

      const waitSec = Math.max(2, Math.min(5, Math.ceil(stripHanzi(s.zh).length / 4)));
      for (let t = waitSec; t > 0; t--) {
        if (myTok !== autoToken || !autoMode) break;
        autoStatus = `🗣️ Đến lượt anh đọc to nhại theo… (${t}s)`;
        const stEl = $('#autoBanner', app);
        if (stEl) stEl.textContent = autoStatus;
        await new Promise((r) => setTimeout(r, 1000));
      }
      if (myTok !== autoToken || !autoMode) break;

      autoStatus = '🔊 Nghe lại đối chiếu (lần 2)…';
      const stEl2 = $('#autoBanner', app);
      if (stEl2) stEl2.textContent = autoStatus;
      await say(s.zh, speed);
      if (myTok !== autoToken || !autoMode) break;

      await new Promise((r) => setTimeout(r, 700));
      if (myTok !== autoToken || !autoMode) break;

      addXp(3, 'speak');
      if (idx + 1 < pool.length) {
        idx++;
      } else {
        stopAuto();
        sfx.win();
        toast('🎉 Hoàn thành toàn bộ bài Shadowing tự động!');
        break;
      }
    }
    if (document.body.contains(app)) draw();
  }

  async function startShadowRecord(sent) {
    stopAuto();
    resetAttempt();
    recording = true;
    draw();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef = stream;
      audioChunks = [];
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunks.push(ev.data);
      };
      mediaRecorder.onstop = () => {
        if (audioChunks.length) {
          const blob = new Blob(audioChunks, { type: 'audio/webm' });
          userAudioUrl = URL.createObjectURL(blob);
          draw();
        }
      };
      mediaRecorder.start();

      const canvas = $('#waveCanvas', app);
      if (canvas) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const ctxA = new AudioCtx();
        const src = ctxA.createMediaStreamSource(stream);
        const analyser = ctxA.createAnalyser();
        analyser.fftSize = 128;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const c2d = canvas.getContext('2d');
        const renderWave = () => {
          if (!recording) {
            ctxA.close().catch(() => {});
            return;
          }
          analyser.getByteFrequencyData(data);
          c2d.clearRect(0, 0, canvas.width, canvas.height);
          const barW = canvas.width / data.length;
          for (let i = 0; i < data.length; i++) {
            const h = Math.max(4, (data[i] / 255) * (canvas.height - 10));
            c2d.fillStyle = '#c83c3c';
            c2d.fillRect(i * barW, (canvas.height - h) / 2, Math.max(2, barW - 2), h);
          }
          rafId = requestAnimationFrame(renderWave);
        };
        renderWave();
      }
    } catch {
      toast('Không truy cập được micro — anh hãy dùng chế độ Auto-Shadowing hoặc tự chấm bên dưới.');
      recording = false;
      draw();
      return;
    }

    if (SR) {
      try {
        recognition = new SR();
        recognition.lang = 'zh-CN';
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.onresult = (ev) => {
          let txt = '';
          for (let i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript;
          transcript = txt;
          const liveEl = $('#liveTranscript', app);
          if (liveEl) liveEl.textContent = txt || 'Đang lắng nghe…';
        };
        recognition.onend = () => {
          if (recording) finishRecord(sent);
        };
        recognition.onerror = () => {};
        recognition.start();
      } catch { /* fallback */ }
    }
  }

  function finishRecord(sent) {
    stopRec();
    if (transcript) {
      evalResult = scoreSpeech(transcript, sent.zh);
      scoresByIdx[idx] = Math.max(scoresByIdx[idx] || 0, evalResult.score);
      const xpGain = evalResult.score >= 80 ? 12 : 6;
      const res = addXp(xpGain, 'speak');
      if (evalResult.score >= 80) {
        sfx.ok();
        clearMistake(sent.zh);
      } else {
        sfx.bad();
        recordMistake({ zh: sent.zh, py: sent.py, vi: sent.vi, src: 'shadowing' });
      }
      celebrateXp(res, 0);
    } else {
      evalResult = { score: null, chars: [] };
    }
    draw();
  }

  function draw() {
    const s = pool[idx];
    const doneCnt = Object.keys(scoresByIdx).length;

    app.innerHTML = `
      <div class="page-head">
        <div>
          <h1>🎙️ Shadowing Studio — Nhại giọng bản xứ</h1>
          <p class="mut">Luyện nói nhại giọng tại NinLingo: nghe thanh điệu chuẩn màu → đọc nhại theo rảnh tay (Auto-Shadowing) hoặc ghi âm chấm điểm & so sánh A/B trực tiếp với giọng mẫu.</p>
        </div>
        <div class="row" style="gap:8px">
          <select id="spkScope" style="width:auto;min-width:250px">
            <optgroup label="Mẫu câu 10 câu/ngày (30 ngày)">
              ${(S.phrases.days || []).map((d) => `<option value="day-${d.day}" ${scope === `day-${d.day}` ? 'selected' : ''}>Ngày ${d.day} · ${esc(d.topic)} (10 câu)</option>`).join('')}
              <option value="phrases" ${scope === 'phrases' ? 'selected' : ''}>Ngẫu nhiên 300 Mẫu câu</option>
            </optgroup>
            <optgroup label="Truyện đọc phân cấp">
              ${(S.stories || []).map((st) => `<option value="story-${st.id}" ${scope === `story-${st.id}` ? 'selected' : ''}>Truyện HSK ${st.level} · ${esc(st.title)} (${esc(st.viTitle)})</option>`).join('')}
            </optgroup>
            <optgroup label="Giáo trình 23 bài HSK 1–2">
              ${S.lessons.map((l) => `<option value="${l.n}" ${scope === String(l.n) ? 'selected' : ''}>Bài ${l.n} · ${esc(l.zh)} (${esc(l.vi)})</option>`).join('')}
              <option value="hsk1" ${scope === 'hsk1' ? 'selected' : ''}>Ngẫu nhiên HSK 1</option>
              <option value="hsk2" ${scope === 'hsk2' ? 'selected' : ''}>Ngẫu nhiên HSK 2</option>
              <option value="mistakes" ${scope === 'mistakes' ? 'selected' : ''}>Kho lỗi sai (${(S.daily.mistakes || []).length} câu)</option>
            </optgroup>
          </select>
        </div>
      </div>

      ${
        !s
          ? `<div class="card" style="text-align:center;padding:32px">
              <h3>Chưa có câu luyện nói trong mục này.</h3>
              <button class="btn pri" id="spkDef">Mở Shadowing Ngày 1</button>
            </div>`
          : `<div class="shadow-layout">
              <div class="stack-v">
                <div class="row-between" style="font-size:13px;font-weight:700">
                  <span class="mut">Câu ${idx + 1} / ${pool.length} · ${esc(s.kind || '')}</span>
                  <div class="row" style="gap:6px">
                    <span class="tone-legend">
                      <i class="tone-t1">1̄</i>
                      <i class="tone-t2">2́</i>
                      <i class="tone-t3">3̌</i>
                      <i class="tone-t4">4̀</i>
                    </span>
                    <button class="chip sm ${hidePy ? 'on' : ''}" id="spkHidePy">${hidePy ? 'Hiện Pinyin' : 'Ẩn Pinyin'}</button>
                    <button class="chip sm ${hideVi ? 'on' : ''}" id="spkHideVi">${hideVi ? 'Hiện nghĩa' : 'Ẩn nghĩa'}</button>
                  </div>
                </div>
                <div class="pbar"><i style="width:${Math.round((100 * (idx + 1)) / Math.max(1, pool.length))}%"></i></div>

                ${
                  autoMode
                    ? `<div class="card" style="background:var(--secondary-soft);border-color:var(--secondary);padding:12px 16px">
                        <div class="row-between">
                          <strong id="autoBanner">${esc(autoStatus)}</strong>
                          <button class="btn sm pri" id="stopAutoBtn">⏹ Dừng Auto</button>
                        </div>
                      </div>`
                    : ''
                }

                <div class="stage-card" style="text-align:center">
                  <div class="big-han" style="line-height:1.35">${esc(s.zh)}</div>
                  ${!hidePy ? `<div class="tone-py" style="font-size:21px;margin-top:8px">${renderTonePinyin(s.py)}</div>` : ''}
                  ${!hideVi ? `<div style="font-weight:700;font-size:16px;margin-top:8px;color:var(--muted-fg)">${esc(s.vi)}</div>` : ''}
                  ${s.note ? `<div class="mut" style="font-size:13px;margin-top:6px">💡 ${esc(s.note)}</div>` : ''}

                  <div class="row" style="justify-content:center;gap:8px;margin:18px 0">
                    <button class="btn pri" id="spkListen">🔊 Nghe mẫu (${speed}x)</button>
                    <button class="btn ${autoMode ? 'sec' : ''}" id="spkAutoBtn">${autoMode ? '⏹ Dừng Auto-Shadowing' : '🔁 Tự động nhại (Auto)'}</button>
                    ${[0.6, 0.75, 0.85, 1.0].map((sp) => `<button class="chip sm ${speed === sp ? 'on' : ''}" data-sp="${sp}">${sp}x</button>`).join('')}
                  </div>

                  <div style="padding:18px;border-radius:16px;background:var(--bg-subtle);border:1.5px solid var(--border)">
                    <button class="rec-btn ${recording ? 'recording' : ''}" id="recBtn" aria-label="${recording ? 'Dừng ghi âm' : 'Bắt đầu nói'}">
                      ${recording ? '⏹' : '🎙️'}
                    </button>
                    <div style="font-weight:700;margin-top:10px">
                      ${recording ? 'Đang thu âm & nhận diện zh-CN… Bấm ⏹ khi đọc xong' : 'Bấm micro để ghi âm giọng anh & chấm điểm phát âm'}
                    </div>
                    <div id="liveTranscript" class="han" style="font-size:20px;color:var(--primary);min-height:26px;margin-top:6px">
                      ${esc(transcript)}
                    </div>
                    <canvas id="waveCanvas" class="wave-canvas" width="600" height="68" ${recording ? '' : 'hidden'}></canvas>
                    ${!SR ? '<small class="mut">Trình duyệt chưa hỗ trợ nhận diện giọng tự động — anh vẫn ghi âm và dùng nút So sánh A/B bên dưới!</small>' : ''}
                  </div>

                  ${
                    userAudioUrl
                      ? `<div class="card" style="margin-top:14px;padding:12px 14px;background:var(--bg-subtle)">
                          <div class="row-between" style="gap:10px">
                            <span style="font-weight:700;font-size:13.5px">🎧 Giọng vừa thu:</span>
                            <audio id="userRecAudio" src="${userAudioUrl}" controls style="height:36px;flex:1;max-width:300px"></audio>
                            <button class="btn sm sec" id="compareAB">🔁 So sánh A/B (Mẫu → Anh)</button>
                          </div>
                        </div>`
                      : ''
                  }

                  ${
                    evalResult && evalResult.score !== null
                      ? `<div class="card" style="margin-top:14px;background:${evalResult.score >= 80 ? 'var(--success-soft)' : 'var(--secondary-soft)'};border-color:${evalResult.score >= 80 ? 'var(--success)' : 'var(--secondary)'}">
                          <div class="row-between">
                            <h3 style="margin:0">Điểm Shadowing: ${evalResult.score}% ${evalResult.score >= 90 ? '⭐⭐⭐' : evalResult.score >= 70 ? '⭐⭐' : '⭐'}</h3>
                            <span class="tag hsk1">${evalResult.score >= 80 ? '+12 XP' : '+6 XP'}</span>
                          </div>
                          <div class="diff-box" style="background:var(--card)">
                            ${evalResult.chars.map((c) => `<span class="diff-tok ${c.ok ? 'ok' : 'miss'}">${esc(c.ch)}</span>`).join('')}
                          </div>
                          <small class="mut">Xanh = phát âm khớp rõ · Đỏ = chú ý lại thanh điệu (xem màu Pinyin) và phụ âm bật hơi.</small>
                        </div>`
                      : ''
                  }

                  <div class="row-between" style="margin-top:18px;padding-top:14px;border-top:1px solid var(--border)">
                    <button class="btn sm" id="spkPrev" ${idx === 0 ? 'disabled' : ''}>← Câu trước</button>
                    <button class="btn sm ok" id="spkSelfOk">✓ Đọc trôi chảy (+8 XP)</button>
                    <button class="btn pri" id="spkNext">Câu tiếp theo →</button>
                  </div>
                </div>
              </div>

              <aside class="card shadow-playlist">
                <div class="row-between" style="margin-bottom:10px">
                  <h3 style="margin:0">Danh sách câu (${doneCnt}/${pool.length})</h3>
                </div>
                <div class="stack-v" style="gap:6px;max-height:540px;overflow-y:auto">
                  ${pool
                    .slice(0, 40)
                    .map(
                      (item, i) => `
                    <button class="pl-item ${i === idx ? 'cur' : ''} ${scoresByIdx[i] >= 80 ? 'ok' : ''}" data-jump="${i}">
                      <span class="pl-num">${scoresByIdx[i] >= 80 ? '✓' : i + 1}</span>
                      <span style="flex:1;min-width:0;text-align:left">
                        <strong class="han" style="display:block;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(item.zh)}</strong>
                        <small class="mut" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(item.vi)}</small>
                      </span>
                      ${scoresByIdx[i] != null ? `<span class="tag hsk1" style="font-size:11px">${scoresByIdx[i]}%</span>` : ''}
                    </button>`
                    )
                    .join('')}
                </div>
              </aside>
            </div>`
      }
    `;

    $('#spkScope', app).onchange = (e) => { scope = e.target.value; loadPool(); draw(); };
    const defBtn = $('#spkDef', app);
    if (defBtn) defBtn.onclick = () => { scope = 'day-1'; loadPool(); draw(); };
    if (!s) return;

    $('#spkHidePy', app).onclick = () => { hidePy = !hidePy; draw(); };
    $('#spkHideVi', app).onclick = () => { hideVi = !hideVi; draw(); };
    $('#spkListen', app).onclick = () => say(s.zh, speed);
    $('#spkAutoBtn', app).onclick = runAutoShadow;
    const stopAB = $('#stopAutoBtn', app);
    if (stopAB) stopAB.onclick = () => { stopAuto(); draw(); };

    $$('[data-sp]', app).forEach((b) => {
      b.onclick = () => { speed = Number(b.dataset.sp); draw(); say(s.zh, speed); };
    });

    $('#recBtn', app).onclick = () => {
      if (recording) finishRecord(s);
      else startShadowRecord(s);
    };

    const cmpBtn = $('#compareAB', app);
    if (cmpBtn) {
      cmpBtn.onclick = async () => {
        await say(s.zh, speed);
        await new Promise((r) => setTimeout(r, 350));
        const au = $('#userRecAudio', app);
        if (au) { au.currentTime = 0; au.play().catch(() => {}); }
      };
    }

    $('#spkSelfOk', app).onclick = () => {
      stopAuto();
      scoresByIdx[idx] = Math.max(scoresByIdx[idx] || 0, 100);
      sfx.ok();
      const res = addXp(8, 'speak');
      celebrateXp(res, 8);
      resetAttempt();
      if (idx + 1 < pool.length) idx++;
      draw();
    };
    $('#spkPrev', app).onclick = () => { stopAuto(); if (idx > 0) { resetAttempt(); idx--; draw(); } };
    $('#spkNext', app).onclick = () => { stopAuto(); resetAttempt(); idx = (idx + 1) % pool.length; draw(); };
    $$('[data-jump]', app).forEach((b) => {
      b.onclick = () => { stopAuto(); resetAttempt(); idx = Number(b.dataset.jump); draw(); say(pool[idx].zh, speed); };
    });
  }

  loadPool();
  draw();
}
