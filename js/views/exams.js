/* ==========================================================================
   Luyện thi thử HSK 1 & HSK 2 (Đề bấm giờ 3 phần Nghe – Đọc – Sắp xếp câu)
   ========================================================================== */
import { S, addXp, getSentences, lessonWords, now, save } from '../state.js';
import { say, sfx } from '../speech.js';
import { $, $$, celebrateXp, esc, sayBtn, shuffle } from '../ui.js';
import { runQuickQuiz } from './lesson.js';

function buildMockExam(level) {
  let words = [];
  let sents = [];
  if (level === 3) {
    words = shuffle(lessonWords('hsk30-3').filter((w) => w.hz && w.vi && w.py));
    const g3Sents = (S.grammarHsk3 || []).flatMap((g) =>
      (g.ex || []).map((e) => ({ zh: e[0], py: e[1], vi: e[2], tokens: [...e[0]], gramTip: `${g.t} (${g.s})` }))
    );
    const pSents = getSentences('phrases').filter((s) => s.lv >= 2);
    sents = shuffle([...g3Sents, ...pSents]);
  } else {
    const lessons = level === 1 ? [1,2,3,4,5,6,7,8,9,10,11,12,13] : [14,15,16,17,18,19,20,21,22,23];
    words = shuffle(lessons.flatMap((n) => lessonWords(n)).filter((w) => w.hz && w.vi));
    sents = shuffle(getSentences(level === 1 ? 'hsk1' : 'hsk2').filter((s) => s.vi && s.zh));
  }

  const qs = [];
  // Part 1: Listening (10–12 questions — listen to word or sentence, pick meaning/hanzi)
  const listenCount = level === 1 ? 10 : 12;
  for (let i = 0; i < listenCount && i < words.length; i++) {
    const w = words[i];
    const distractors = shuffle(words.filter((x) => x.hz !== w.hz && x.vi !== w.vi)).slice(0, 3);
    if (distractors.length < 3) continue;
    const isMeaning = i % 2 === 0;
    qs.push({
      part: 'Nghe hiểu',
      type: 'mc',
      listenText: w.hz,
      prompt: isMeaning ? 'Nghe âm thanh và chọn nghĩa đúng:' : 'Nghe âm thanh và chọn chữ Hán đúng:',
      opts: shuffle([w, ...distractors]).map((o) => ({
        label: isMeaning ? o.vi : o.hz,
        isHz: !isMeaning,
        correct: o === w,
      })),
      explain: `${w.hz} (${w.py}) — ${w.vi}`,
    });
  }

  // Part 2: Reading (10–12 questions — match Hanzi -> Meaning, Meaning -> Hanzi, Sentence -> Meaning)
  const readCount = level === 1 ? 10 : 12;
  for (let i = 0; i < readCount; i++) {
    if (i % 3 === 0 && sents[i]) {
      const s = sents[i];
      const others = shuffle(sents.filter((x) => x.vi !== s.vi)).slice(0, 3);
      if (others.length === 3) {
        qs.push({
          part: 'Đọc hiểu',
          type: 'mc',
          stemHz: s.zh,
          prompt: 'Chọn nghĩa tiếng Việt đúng của câu trên:',
          opts: shuffle([s, ...others]).map((o) => ({ label: o.vi, isHz: false, correct: o === s })),
          explain: `${s.zh} (${s.py}) — ${s.vi}`,
        });
        continue;
      }
    }
    const w = words[(listenCount + i) % words.length];
    const distractors = shuffle(words.filter((x) => x.hz !== w.hz && x.vi !== w.vi)).slice(0, 3);
    if (distractors.length < 3) continue;
    const askPy = i % 3 === 1;
    qs.push({
      part: 'Đọc hiểu',
      type: 'mc',
      stemHz: w.hz,
      prompt: askPy ? 'Chọn phiên âm Pinyin đúng:' : 'Chọn nghĩa tiếng Việt đúng:',
      opts: shuffle([w, ...distractors]).map((o) => ({
        label: askPy ? o.py : o.vi,
        isHz: false,
        correct: o === w,
      })),
      explain: `${w.hz} (${w.py}) — ${w.vi}`,
    });
  }

  // Part 3: Grammar / Sentence Usage (5–6 questions)
  const sentPool = sents.filter((s) => s.tokens && s.tokens.length >= 3 && s.tokens.length <= 8);
  const writeCount = level === 1 ? 5 : 6;
  for (let i = 0; i < writeCount && i < sentPool.length; i++) {
    const s = sentPool[i];
    const others = shuffle(sentPool.filter((x) => x.zh !== s.zh)).slice(0, 3);
    if (others.length < 3) continue;
    qs.push({
      part: 'Viết & Ngữ pháp',
      type: 'mc',
      stemVi: s.vi,
      prompt: 'Chọn câu tiếng Trung diễn đạt đúng nhất:',
      opts: shuffle([s, ...others]).map((o) => ({ label: o.zh, isHz: true, correct: o === s })),
      explain: `${s.zh} (${s.py}) — ${s.gramTip || s.vi}`,
    });
  }

  return {
    level,
    durationSec: level === 1 ? 20 * 60 : level === 2 ? 25 * 60 : 30 * 60,
    qs,
  };
}

export function renderExams(app) {
  let activeExam = null;
  let timerId = null;

  function stopTimer() {
    if (timerId) { clearInterval(timerId); timerId = null; }
  }

  function renderLobby() {
    stopTimer();
    const hist = S.daily.examHistory || [];
    app.innerHTML = `
      <div class="page-head">
        <div>
          <h1>📝 Luyện thi thử HSK 1–3</h1>
          <p class="mut">Đề thi thử bấm giờ chuẩn định dạng gồm đầy đủ 3 phần: Nghe hiểu – Đọc hiểu – Viết & Ngữ pháp, chấm điểm tức thì và giải thích chi tiết.</p>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;margin-bottom:22px">
        <div class="card card-hover" style="border-top:4px solid var(--success)">
          <div class="row-between">
            <span class="tag hsk1">Sơ cấp · HSK 1</span>
            <span class="mut" style="font-size:13px">⏱ 20 phút · 25 câu</span>
          </div>
          <h2 style="margin-top:10px">Đề thi thử HSK 1 chuẩn</h2>
          <p class="mut">Bao phủ toàn bộ 13 bài HSK 1: Nghe nhận diện từ, đọc hiểu câu ngắn và chọn cấu trúc ngữ pháp.</p>
          <button class="btn pri" id="startHsk1">Bắt đầu thi HSK 1</button>
        </div>

        <div class="card card-hover" style="border-top:4px solid var(--secondary)">
          <div class="row-between">
            <span class="tag hsk2">Sơ trung · HSK 2</span>
            <span class="mut" style="font-size:13px">⏱ 25 phút · 30 câu</span>
          </div>
          <h2 style="margin-top:10px">Đề thi thử HSK 2 chuẩn</h2>
          <p class="mut">Bao phủ Bài 14–23: 了, 是…的, 把, 比, bổ ngữ kết quả/trạng thái và giao tiếp nâng cao.</p>
          <button class="btn sec" id="startHsk2">Bắt đầu thi HSK 2</button>
        </div>

        <div class="card card-hover" style="border-top:4px solid var(--info)">
          <div class="row-between">
            <span class="tag info">Trung cấp · HSK 3</span>
            <span class="mut" style="font-size:13px">⏱ 30 phút · 30 câu</span>
          </div>
          <h2 style="margin-top:10px">Đề thi thử HSK 3 (3.0)</h2>
          <p class="mut">Từ vựng HSK 3.0 Cấp 3 (953 từ) + 20 cấu trúc ngữ pháp HSK 3: 被, 越…越…, 只要…就…, 除了…以外.</p>
          <button class="btn pri" id="startHsk3">Bắt đầu thi HSK 3</button>
        </div>
      </div>

      <div class="card" style="margin-bottom:22px">
        <h3>Kiểm tra nhanh tùy chọn (không bấm giờ)</h3>
        <div class="row" style="margin-top:10px">
          <select id="quickScope" style="max-width:280px">
            <option value="hsk1">Toàn bộ HSK 1 (Bài 1–13)</option>
            <option value="hsk2">Toàn bộ HSK 2 (Bài 14–23)</option>
            <option value="all">Tổng hợp HSK 1 + HSK 2</option>
            ${S.lessons.map((l) => `<option value="${l.n}">Bài ${l.n} · ${esc(l.zh)}</option>`).join('')}
          </select>
          <select id="quickCount" style="width:130px">
            <option value="10">10 câu</option>
            <option value="20" selected>20 câu</option>
          </select>
          <button class="btn pri" id="startQuick">Làm bài nhanh</button>
        </div>
        <div id="quickBox" style="margin-top:16px"></div>
      </div>

      <div class="card">
        <h3>Lịch sử thi thử (${hist.length})</h3>
        ${
          hist.length
            ? `<table class="data-table">
                <thead><tr><th>Ngày</th><th>Đề thi</th><th>Điểm</th><th>Kết quả</th></tr></thead>
                <tbody>
                  ${hist
                    .slice(0, 10)
                    .map(
                      (h) => `<tr>
                        <td>${new Date(h.at).toLocaleDateString('vi-VN')}</td>
                        <td><b>HSK ${h.lv}</b></td>
                        <td><b>${h.score}/${h.total} (${h.pct}%)</b></td>
                        <td><span class="tag ${h.pct >= 60 ? 'hsk1' : 'pri'}">${h.pct >= 80 ? 'Xuất sắc' : h.pct >= 60 ? 'Đạt chuẩn' : 'Cần ôn thêm'}</span></td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>`
            : '<p class="mut">Chưa có bài thi thử nào. Hãy thử làm 1 đề HSK 1 để kiểm tra năng lực hiện tại nhé!</p>'
        }
      </div>
    `;

    $('#startHsk1', app).onclick = () => startExam(1);
    $('#startHsk2', app).onclick = () => startExam(2);
    $('#startHsk3', app).onclick = () => startExam(3);
    $('#startQuick', app).onclick = () => {
      const sc = $('#quickScope', app).value;
      const cnt = Number($('#quickCount', app).value);
      const ls =
        sc === 'hsk1'
          ? [1,2,3,4,5,6,7,8,9,10,11,12,13]
          : sc === 'hsk2'
          ? [14,15,16,17,18,19,20,21,22,23]
          : sc === 'all'
          ? S.lessons.map((l) => l.n)
          : [Number(sc)];
      runQuickQuiz($('#quickBox', app), ls, cnt, sc === 'hsk1' || sc === 'hsk2' || sc === 'all' ? sc : Number(sc));
    };
  }

  function startExam(lv) {
    activeExam = buildMockExam(lv);
    const answers = new Array(activeExam.qs.length).fill(null);
    let cur = 0;
    let remaining = activeExam.durationSec;

    const fmtTime = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

    timerId = setInterval(() => {
      remaining--;
      const tEl = $('#examTimer', app);
      if (tEl) tEl.textContent = fmtTime(Math.max(0, remaining));
      if (remaining <= 0) submitExam();
    }, 1000);

    function drawQ() {
      const q = activeExam.qs[cur];
      const answeredCount = answers.filter((a) => a !== null).length;

      app.innerHTML = `
        <div class="row-between" style="margin-bottom:14px">
          <div class="row" style="gap:10px">
            <button class="btn sm" id="exitExam">← Thoát đề</button>
            <span class="tag hsk${lv}">Đề thi thử HSK ${lv}</span>
            <span class="tag info">${esc(q.part)}</span>
          </div>
          <div class="row" style="gap:10px">
            <span class="tag pri" style="font-size:14px">⏱ <b id="examTimer">${fmtTime(remaining)}</b></span>
            <button class="btn sm ok" id="submitExamBtn">Nộp bài (${answeredCount}/${activeExam.qs.length})</button>
          </div>
        </div>

        <div class="card" style="margin-bottom:14px;padding:12px">
          <div class="exam-palette">
            ${activeExam.qs
              .map(
                (_, i) => `<button class="ep-dot ${i === cur ? 'cur' : ''} ${answers[i] !== null ? 'ans' : ''}" data-jmp="${i}">${i + 1}</button>`
              )
              .join('')}
          </div>
        </div>

        <div class="practice-stage">
          <div class="stage-card" style="text-align:center">
            <div class="mut" style="font-size:13px;font-weight:700;margin-bottom:6px">Câu ${cur + 1} / ${activeExam.qs.length} · ${esc(q.part)}</div>
            <p style="font-weight:700">${esc(q.prompt)}</p>
            ${q.listenText ? `<button class="btn pri lg" id="exListen" style="margin:10px 0">🔊 Nghe phát âm câu ${cur + 1}</button>` : ''}
            ${q.stemHz ? `<div class="big-han" style="margin:10px 0">${esc(q.stemHz)}</div>` : ''}
            ${q.stemVi ? `<h2 style="margin:12px 0">${esc(q.stemVi)}</h2>` : ''}

            <div class="opts-grid">
              ${q.opts
                .map(
                  (o, k) => `<button class="opt-btn ${o.isHz ? 'hz' : ''}" data-eopt="${k}" style="${answers[cur] === k ? 'border-color:var(--primary);background:var(--primary-soft)' : ''}">
                    ${String.fromCharCode(65 + k)}. ${esc(o.label)}
                  </button>`
                )
                .join('')}
            </div>

            <div class="row-between" style="margin-top:20px">
              <button class="btn" id="exPrev" ${cur === 0 ? 'disabled' : ''}>← Câu trước</button>
              ${
                cur < activeExam.qs.length - 1
                  ? '<button class="btn pri" id="exNext">Câu tiếp theo →</button>'
                  : '<button class="btn ok" id="exFinish">Nộp bài & Chấm điểm</button>'
              }
            </div>
          </div>
        </div>
      `;

      if (q.listenText) {
        $('#exListen', app).onclick = () => say(q.listenText, 0.85);
        setTimeout(() => say(q.listenText, 0.85), 220);
      }
      $('#exitExam', app).onclick = () => { stopTimer(); renderLobby(); };
      $('#submitExamBtn', app).onclick = submitExam;
      const fin = $('#exFinish', app);
      if (fin) fin.onclick = submitExam;
      $('#exPrev', app).onclick = () => { if (cur > 0) { cur--; drawQ(); } };
      const nxt = $('#exNext', app);
      if (nxt) nxt.onclick = () => { cur++; drawQ(); };

      $$('[data-jmp]', app).forEach((b) => {
        b.onclick = () => { cur = Number(b.dataset.jmp); drawQ(); };
      });
      $$('[data-eopt]', app).forEach((b) => {
        b.onclick = () => {
          answers[cur] = Number(b.dataset.eopt);
          drawQ();
        };
      });
    }

    function submitExam() {
      stopTimer();
      let score = 0;
      const byPart = {};
      activeExam.qs.forEach((q, i) => {
        if (!byPart[q.part]) byPart[q.part] = { ok: 0, total: 0 };
        byPart[q.part].total++;
        const chosen = answers[i];
        if (chosen !== null && q.opts[chosen]?.correct) {
          score++;
          byPart[q.part].ok++;
        }
      });
      const pct = Math.round((100 * score) / activeExam.qs.length);
      S.daily.examHistory.unshift({ lv, score, total: activeExam.qs.length, pct, at: now() });
      if (S.daily.examHistory.length > 20) S.daily.examHistory.length = 20;
      const xpGain = Math.max(15, score * 3);
      const res = addXp(xpGain, 'lesson');
      save();
      if (pct >= 60) sfx.win();
      celebrateXp(res, xpGain);

      app.innerHTML = `
        <div class="practice-stage">
          <div class="stage-card" style="text-align:center;margin-bottom:18px">
            <span class="tag ${pct >= 60 ? 'hsk1' : 'pri'}">${pct >= 80 ? '🏆 XUẤT SẮC' : pct >= 60 ? '✓ ĐẠT CHUẨN HSK ' + lv : '📌 CẦN ÔN THÊM'}</span>
            <div style="font-size:60px;font-weight:800;color:${pct >= 60 ? 'var(--success)' : 'var(--primary)'};margin:8px 0">${pct}%</div>
            <h2>Đúng ${score} / ${activeExam.qs.length} câu (+${xpGain} XP)</h2>
            <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-top:16px">
              ${Object.entries(byPart)
                .map(([part, v]) => `<div class="kpi-card" style="justify-content:center;text-align:center"><div><div class="kpi-val">${v.ok}/${v.total}</div><div class="kpi-lbl">${esc(part)}</div></div></div>`)
                .join('')}
            </div>
            <div class="row" style="justify-content:center;margin-top:16px">
              <button class="btn pri" id="retakeBtn">Thi đề mới</button>
              <button class="btn" id="backLobbyBtn">Về trang Luyện thi</button>
            </div>
          </div>

          <h3>Xem lại đáp án chi tiết</h3>
          <div class="stack-v">
            ${activeExam.qs
              .map((q, i) => {
                const ch = answers[i];
                const ok = ch !== null && q.opts[ch]?.correct;
                const correctOpt = q.opts.find((o) => o.correct);
                return `<div class="card" style="border-left:4px solid ${ok ? 'var(--success)' : 'var(--primary)'}">
                  <div class="row-between">
                    <b>Câu ${i + 1} · ${esc(q.part)} — ${ok ? '✓ Đúng' : '✗ Sai'}</b>
                    ${q.listenText || q.stemHz ? sayBtn(q.listenText || q.stemHz, '', true) : ''}
                  </div>
                  <div style="margin:4px 0;font-weight:600">${esc(q.explain)}</div>
                  ${!ok ? `<small class="mut">Bạn chọn: ${ch !== null ? esc(q.opts[ch].label) : '(bỏ trống)'} · Đáp án đúng: <b>${esc(correctOpt.label)}</b></small>` : ''}
                </div>`;
              })
              .join('')}
          </div>
        </div>
      `;

      $('#retakeBtn', app).onclick = () => startExam(lv);
      $('#backLobbyBtn', app).onclick = renderLobby;
    }

    drawQ();
  }

  renderLobby();
}
