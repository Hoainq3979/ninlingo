/* ==========================================================================
   Mẫu câu mỗi ngày — 10 câu / ngày × 30 ngày (300 mẫu câu giao tiếp thực chiến)
   4 chế độ: Học 10 câu (Auto-Loop nghe lặp) | Flashcard | Nghe chép | Kiểm tra
   ========================================================================== */
import { S, addXp, now, save } from '../state.js';
import { playSequence, say, sfx, stopSpeaking } from '../speech.js';
import { $, $$, celebrateXp, esc, sayBtn, showWordPopover, shuffle, stripHanzi, stripPinyin, toast } from '../ui.js';

const PUNCT = /^[，。！？、：；“”"'（）()《》—…\s]+$/;

function getFirstUnfinishedDay(days) {
  for (const d of days) {
    const doneInDay = d.items.filter((it) => S.daily.phrasesDone[it.id]).length;
    if (doneInDay < d.items.length) return d.day;
  }
  return 1;
}

export function renderPhrases(app, params = {}) {
  const days = S.phrases.days || [];
  if (!days.length) {
    app.innerHTML = '<div class="card"><p class="mut">Chưa tải được dữ liệu mẫu câu.</p></div>';
    return;
  }

  let activeDay = params.day ? Number(params.day) : getFirstUnfinishedDay(days);
  if (!days.find((d) => d.day === activeDay)) activeDay = 1;
  let mode = 'learn'; // 'learn' | 'flash' | 'dictation' | 'quiz'
  let hidePy = false;
  let hideVi = false;
  let looping = false;
  let showDayGrid = false;

  function curDayObj() {
    return days.find((d) => d.day === activeDay) || days[0];
  }

  function stopLoop() {
    looping = false;
    stopSpeaking();
  }

  function draw() {
    const dObj = curDayObj();
    const totalDone = days.reduce((acc, d) => acc + d.items.filter((it) => S.daily.phrasesDone[it.id]).length, 0);
    const totalAll = days.reduce((acc, d) => acc + d.items.length, 0);
    const dayDoneCount = dObj.items.filter((it) => S.daily.phrasesDone[it.id]).length;
    const dayPct = Math.round((100 * dayDoneCount) / dObj.items.length);

    app.innerHTML = `
      <div class="page-head">
        <div>
          <div class="row" style="gap:8px;margin-bottom:4px">
            <span class="tag pri">Lộ trình 30 ngày × 10 câu</span>
            <span class="tag hsk${dObj.level}">HSK ${dObj.level}</span>
            <span class="tag hsk1">Tổng đã thuộc: ${totalDone}/${totalAll} câu</span>
          </div>
          <h1>💬 Mẫu câu mỗi ngày — Ngày ${dObj.day}: ${esc(dObj.topic)}</h1>
          <p class="mut">${esc(dObj.desc)}</p>
        </div>
        <div class="row" style="gap:6px">
          <a class="btn sm pri" href="#luyen-noi?l=day-${dObj.day}">🎙️ Shadowing 10 câu này</a>
          <button class="btn sm" id="phPrevDay" ${activeDay <= 1 ? 'disabled' : ''}>← Ngày ${Math.max(1, activeDay - 1)}</button>
          <button class="btn sm" id="phToggleGrid">${showDayGrid ? 'Ẩn lịch 30 ngày' : '📅 Chọn Ngày (1–30)'}</button>
          <button class="btn sm" id="phNextDay" ${activeDay >= days.length ? 'disabled' : ''}>Ngày ${Math.min(days.length, activeDay + 1)} →</button>
        </div>
      </div>

      ${
        showDayGrid
          ? `<div class="card" style="margin-bottom:16px">
              <div class="row-between" style="margin-bottom:10px">
                <h3 style="margin:0">Chọn chủ đề theo ngày (30 ngày = 300 mẫu câu)</h3>
                <span class="mut" style="font-size:12.5px">Màu xanh = đã thuộc đủ 10/10 câu</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px;max-height:300px;overflow-y:auto">
                ${days
                  .map((d) => {
                    const cnt = d.items.filter((it) => S.daily.phrasesDone[it.id]).length;
                    const full = cnt === d.items.length;
                    return `<button class="lcard ${full ? 'done' : ''} ${d.day === activeDay ? 'cur' : ''}" data-pday="${d.day}" style="padding:9px 11px;text-align:left;cursor:pointer">
                      <span class="lnum" style="width:34px;height:34px;font-size:13px">${full ? '✓' : d.day}</span>
                      <span style="flex:1;min-width:0">
                        <strong style="display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(d.topic)}</strong>
                        <small>${cnt}/10 câu · HSK ${d.level}</small>
                      </span>
                    </button>`;
                  })
                  .join('')}
              </div>
            </div>`
          : ''
      }

      <div class="card" style="margin-bottom:16px;padding:14px 18px">
        <div class="row-between" style="margin-bottom:6px;font-size:13.5px;font-weight:700">
          <span>Tiến độ Ngày ${dObj.day}: <b>${dayDoneCount} / 10 mẫu câu</b></span>
          <span style="color:${dayDoneCount === 10 ? 'var(--success)' : 'var(--primary)'}">${dayPct}% ${dayDoneCount === 10 ? '🎉 Hoàn thành ngày!' : ''}</span>
        </div>
        <div class="pbar ok"><i style="width:${dayPct}%"></i></div>
      </div>

      <div class="seg-tabs" role="tablist">
        <button class="${mode === 'learn' ? 'on' : ''}" data-pm="learn">📖 Học 10 câu hôm nay</button>
        <button class="${mode === 'flash' ? 'on' : ''}" data-pm="flash">🃏 Flashcard 10 câu</button>
        <button class="${mode === 'dictation' ? 'on' : ''}" data-pm="dictation">🎧 Nghe chép 10 câu</button>
        <button class="${mode === 'quiz' ? 'on' : ''}" data-pm="quiz">⚡ Kiểm tra 10 câu</button>
      </div>

      <div id="phraseBody"></div>
    `;

    $('#phPrevDay', app).onclick = () => { stopLoop(); activeDay = Math.max(1, activeDay - 1); draw(); };
    $('#phNextDay', app).onclick = () => { stopLoop(); activeDay = Math.min(days.length, activeDay + 1); draw(); };
    $('#phToggleGrid', app).onclick = () => { showDayGrid = !showDayGrid; draw(); };
    $$('[data-pday]', app).forEach((b) => {
      b.onclick = () => { stopLoop(); activeDay = Number(b.dataset.pday); showDayGrid = false; draw(); };
    });
    $$('[data-pm]', app).forEach((b) => {
      b.onclick = () => { stopLoop(); mode = b.dataset.pm; draw(); };
    });

    const body = $('#phraseBody', app);
    if (mode === 'learn') mountLearnList(body, dObj);
    else if (mode === 'flash') mountPhraseFlash(body, dObj);
    else if (mode === 'dictation') mountPhraseDictation(body, dObj);
    else mountPhraseQuiz(body, dObj);
  }

  /* ---------- Mode 1: Học 10 câu + Auto-Loop Playlist ---------- */
  function mountLearnList(box, dObj) {
    box.innerHTML = `
      <div class="row-between" style="margin-bottom:14px">
        <div class="row" style="gap:8px">
          <button class="btn sm ${looping ? 'sec' : 'pri'}" id="phPlayAll">${looping ? '⏹ Dừng nghe lặp' : '▶ Nghe cả 10 câu'}</button>
          <button class="btn sm" id="phLoopBtn">🔁 Nghe lặp liên tục</button>
          <button class="chip sm ${hidePy ? 'on' : ''}" id="phHidePy">${hidePy ? 'Hiện Pinyin' : 'Ẩn Pinyin'}</button>
          <button class="chip sm ${hideVi ? 'on' : ''}" id="phHideVi">${hideVi ? 'Hiện nghĩa' : 'Ẩn nghĩa'}</button>
        </div>
        <button class="btn sm ok" id="phMarkAll">✓ Đánh dấu thuộc cả 10 câu</button>
      </div>

      <div class="stack-v">
        ${dObj.items
          .map((it, idx) => {
            const done = Boolean(S.daily.phrasesDone[it.id]);
            return `
              <article class="card" data-pidx="${idx}" style="${done ? 'border-color:rgba(34,197,94,0.5);background:var(--success-soft)' : ''}">
                <div class="row-between" style="align-items:flex-start;gap:12px">
                  <div style="display:flex;gap:12px;align-items:flex-start;flex:1;min-width:0">
                    <span class="step-num" style="${done ? 'background:var(--success);color:#fff' : ''}">${done ? '✓' : idx + 1}</span>
                    <div style="flex:1;min-width:0">
                      <div class="story-tokens" style="font-size:23px">
                        ${(it.tokens || [...it.zh])
                          .map((tk) =>
                            PUNCT.test(tk)
                              ? `<span class="stoken punct">${esc(tk)}</span>`
                              : `<span class="stoken" data-tok="${esc(tk)}">${esc(tk)}</span>`
                          )
                          .join('')}
                      </div>
                      ${!hidePy ? `<div class="py" style="font-size:15px;margin-top:3px">${esc(it.py)}</div>` : ''}
                      ${!hideVi ? `<div style="font-weight:700;font-size:15.5px;margin-top:3px">${esc(it.vi)}</div>` : ''}
                      <div class="row" style="gap:8px;margin-top:8px">
                        <span class="tag pri">Mẫu: ${esc(it.pat)}</span>
                        <span class="mut" style="font-size:13px">💡 ${esc(it.note)}</span>
                      </div>
                    </div>
                  </div>
                  <div class="row" style="gap:6px;flex:none">
                    ${sayBtn(it.zh, '', false)}
                    <button class="icon-btn sm" data-say="${esc(it.zh)}" data-rate="0.6" title="Nghe chậm 0.6x">🐢</button>
                    <button class="btn sm ${done ? 'ok' : ''}" data-ptog="${it.id}">${done ? '✓ Đã thuộc' : 'Thuộc'}</button>
                  </div>
                </div>
              </article>`;
          })
          .join('')}
      </div>
    `;

    const highlight = (idx) => {
      $$('[data-pidx]', box).forEach((el, i) => {
        el.style.boxShadow = i === idx ? '0 0 0 3px var(--primary)' : '';
        if (i === idx) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    };

    const runPlay = async (repeat) => {
      if (looping) {
        stopLoop();
        draw();
        return;
      }
      looping = true;
      const btn = $('#phPlayAll', box);
      if (btn) { btn.textContent = '⏹ Dừng nghe'; btn.className = 'btn sm sec'; }
      do {
        await playSequence(
          dObj.items.map((x) => x.zh),
          (idx) => { if (looping) highlight(idx); }
        );
      } while (looping && repeat);
      looping = false;
      highlight(-1);
      if (document.body.contains(box)) {
        const b2 = $('#phPlayAll', box);
        if (b2) { b2.textContent = '▶ Nghe cả 10 câu'; b2.className = 'btn sm pri'; }
      }
    };

    $('#phPlayAll', box).onclick = () => runPlay(false);
    $('#phLoopBtn', box).onclick = () => runPlay(true);
    $('#phHidePy', box).onclick = () => { hidePy = !hidePy; draw(); };
    $('#phHideVi', box).onclick = () => { hideVi = !hideVi; draw(); };

    $('#phMarkAll', box).onclick = () => {
      let added = 0;
      for (const it of dObj.items) {
        if (!S.daily.phrasesDone[it.id]) {
          S.daily.phrasesDone[it.id] = now();
          added++;
        }
      }
      if (added) {
        const res = addXp(added * 3, 'phrases');
        sfx.win();
        celebrateXp(res, added * 3);
      } else {
        toast('Anh đã thuộc đủ cả 10 câu hôm nay rồi!');
      }
      save();
      draw();
    };

    $$('[data-ptog]', box).forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.ptog;
        if (S.daily.phrasesDone[id]) {
          delete S.daily.phrasesDone[id];
        } else {
          S.daily.phrasesDone[id] = now();
          const res = addXp(4, 'phrases');
          sfx.ok();
          if (res.hitGoal) celebrateXp(res, 0);
        }
        save();
        draw();
      };
    });

    $$('.stoken:not(.punct)', box).forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        showWordPopover(el, el.dataset.tok);
      };
    });
  }

  /* ---------- Mode 2: Flashcard 10 câu (Việt → nhớ nói Trung) ---------- */
  function mountPhraseFlash(box, dObj) {
    const list = [...dObj.items];
    let i = 0;
    let flipped = false;

    function render() {
      if (i >= list.length) {
        sfx.win();
        box.innerHTML = `<div class="practice-stage"><div class="stage-card" style="text-align:center">
          <div style="font-size:54px">🎉</div>
          <h2>Xong lượt Flashcard 10 câu Ngày ${dObj.day}!</h2>
          <p class="mut">Chuyển sang Nghe chép hoặc Kiểm tra để khắc sâu 10 câu này nhé.</p>
          <div class="row" style="justify-content:center;margin-top:14px">
            <button class="btn pri" id="pfAgain">Ôn lại 10 câu</button>
            <button class="btn ok" id="pfGoQuiz">⚡ Kiểm tra 10 câu →</button>
          </div>
        </div></div>`;
        $('#pfAgain', box).onclick = () => { i = 0; flipped = false; render(); };
        $('#pfGoQuiz', box).onclick = () => { mode = 'quiz'; draw(); };
        return;
      }
      const it = list[i];
      box.innerHTML = `
        <div class="practice-stage">
          <div class="row-between" style="margin-bottom:6px;font-size:13px;font-weight:700">
            <span class="mut">Câu ${i + 1} / ${list.length} · Ngày ${dObj.day}</span>
            <span class="tag pri">Mẫu: ${esc(it.pat)}</span>
          </div>
          <div class="pbar"><i style="width:${Math.round((100 * i) / list.length)}%"></i></div>

          <div class="flashcard-scene">
            <div class="flashcard" id="pfCard" tabindex="0">
              ${
                !flipped
                  ? `<div class="tag">Hãy tự nói câu này bằng tiếng Trung:</div>
                     <h2 style="font-size:26px;margin:10px 0">${esc(it.vi)}</h2>
                     <div class="mut" style="font-size:13.5px">💡 Gợi ý mẫu: <b>${esc(it.pat)}</b></div>
                     <p class="mut" style="margin-top:12px">Chạm thẻ để xem đáp án & nghe giọng chuẩn</p>`
                  : `<div class="row" style="justify-content:center;gap:10px">
                       <div class="han" style="font-size:32px">${esc(it.zh)}</div>
                       ${sayBtn(it.zh)}
                     </div>
                     <div class="py" style="font-size:19px">${esc(it.py)}</div>
                     <div style="font-weight:700;font-size:17px">${esc(it.vi)}</div>
                     <div class="mut" style="font-size:13px">💡 ${esc(it.note)}</div>`
              }
            </div>
          </div>

          ${
            flipped
              ? `<div class="row" style="justify-content:center;gap:12px">
                  <button class="btn" id="pfHard">Chưa thuộc (lặp lại cuối lượt)</button>
                  <button class="btn ok" id="pfOk">✓ Nói trôi chảy (+4 XP)</button>
                </div>`
              : `<div class="row" style="justify-content:center"><button class="btn pri" id="pfFlip">Lật xem tiếng Trung</button></div>`
          }
        </div>`;

      const doFlip = () => {
        if (flipped) return;
        flipped = true;
        say(it.zh);
        render();
      };
      $('#pfCard', box).onclick = (e) => { if (!e.target.closest('[data-say]')) doFlip(); };
      const fb = $('#pfFlip', box);
      if (fb) fb.onclick = doFlip;
      if (flipped) {
        $('#pfHard', box).onclick = () => { list.push(it); flipped = false; i++; render(); };
        $('#pfOk', box).onclick = () => {
          S.daily.phrasesDone[it.id] = now();
          addXp(4, 'phrases');
          sfx.ok();
          save();
          flipped = false;
          i++;
          render();
        };
      }
    }

    render();
  }

  /* ---------- Mode 3: Nghe chép 10 câu ---------- */
  function mountPhraseDictation(box, dObj) {
    let i = 0;
    let checked = null;
    let inputVal = '';

    function render() {
      if (i >= dObj.items.length) {
        sfx.win();
        box.innerHTML = `<div class="practice-stage"><div class="stage-card" style="text-align:center">
          <div style="font-size:52px">🎧</div>
          <h2>Hoàn thành Nghe chép 10 câu Ngày ${dObj.day}!</h2>
          <button class="btn pri" id="pdAgain">Luyện lại</button>
        </div></div>`;
        $('#pdAgain', box).onclick = () => { i = 0; checked = null; inputVal = ''; render(); };
        return;
      }
      const it = dObj.items[i];
      box.innerHTML = `
        <div class="practice-stage">
          <div class="row-between" style="margin-bottom:6px;font-size:13px;font-weight:700">
            <span class="mut">Nghe chép câu ${i + 1} / 10</span>
            <span class="tag">${esc(it.vi)}</span>
          </div>
          <div class="pbar" style="margin-bottom:14px"><i style="width:${i * 10}%"></i></div>
          <div class="stage-card">
            <div class="row" style="justify-content:center;gap:10px;margin-bottom:14px">
              <button class="btn pri" id="pdPlay">🔊 Nghe câu</button>
              <button class="btn" id="pdSlow">🐢 Chậm (0.6x)</button>
            </div>
            <form id="pdForm">
              <input type="text" id="pdIn" value="${esc(inputVal)}" placeholder="Gõ Pinyin không dấu hoặc chữ Hán bạn nghe được…" ${checked ? 'readonly' : ''} autocomplete="off" style="font-size:17px">
              <div class="row-between" style="margin-top:12px">
                <button type="button" class="btn sm" id="pdSkip">Bỏ qua</button>
                ${!checked ? '<button type="submit" class="btn pri">Kiểm tra</button>' : '<button type="button" class="btn ok" id="pdNext">Câu tiếp →</button>'}
              </div>
            </form>
            ${
              checked
                ? `<div class="card" style="margin-top:14px;background:${checked.ok ? 'var(--success-soft)' : 'var(--primary-soft)'}">
                    <b>${checked.ok ? '✓ Chuẩn xác! (+6 XP)' : '📌 Đáp án đúng:'}</b>
                    <div class="han" style="font-size:24px;margin-top:4px">${esc(it.zh)}</div>
                    <div class="py">${esc(it.py)}</div>
                    <div class="mut" style="font-size:13.5px">${esc(it.vi)}</div>
                  </div>`
                : ''
            }
          </div>
        </div>`;

      $('#pdPlay', box).onclick = () => say(it.zh, 0.85);
      $('#pdSlow', box).onclick = () => say(it.zh, 0.6);
      $('#pdSkip', box).onclick = () => { i++; checked = null; inputVal = ''; render(); };
      const inp = $('#pdIn', box);
      if (!checked) setTimeout(() => { inp.focus(); say(it.zh, 0.85); }, 180);

      $('#pdForm', box).onsubmit = (e) => {
        e.preventDefault();
        if (checked) { i++; checked = null; inputVal = ''; render(); return; }
        inputVal = inp.value.trim();
        if (!inputVal) return;
        const okHz = stripHanzi(inputVal) && stripHanzi(inputVal) === stripHanzi(it.zh);
        const okPy = stripPinyin(inputVal) === stripPinyin(it.py);
        const ok = Boolean(okHz || okPy);
        checked = { ok };
        if (ok) {
          S.daily.phrasesDone[it.id] = now();
          addXp(6, 'phrases');
          sfx.ok();
        } else {
          addXp(2, 'phrases');
          sfx.bad();
        }
        save();
        render();
      };
      const nx = $('#pdNext', box);
      if (nx) nx.onclick = () => { i++; checked = null; inputVal = ''; render(); };
    }

    render();
  }

  /* ---------- Mode 4: Kiểm tra 10 câu (Nghe + Ghép câu) ---------- */
  function mountPhraseQuiz(box, dObj) {
    const qs = shuffle(dObj.items).map((it, idx) => ({
      it,
      type: idx % 2 === 0 ? 'listen' : 'order',
      opts: shuffle([it, ...shuffle(dObj.items.filter((x) => x.id !== it.id)).slice(0, 3)]),
    }));
    let i = 0;
    let score = 0;

    function render() {
      if (i >= qs.length) {
        const pct = Math.round((100 * score) / qs.length);
        if (pct >= 80) {
          for (const it of dObj.items) S.daily.phrasesDone[it.id] = now();
        }
        const xp = score * 3 + (pct >= 80 ? 15 : 0);
        const res = addXp(xp, 'phrases');
        save();
        if (pct >= 80) sfx.win();
        celebrateXp(res, xp);

        box.innerHTML = `<div class="practice-stage"><div class="stage-card" style="text-align:center">
          <div style="font-size:56px;font-weight:800;color:${pct >= 80 ? 'var(--success)' : 'var(--primary)'}">${pct}%</div>
          <h2>Đúng ${score}/10 câu (+${xp} XP)</h2>
          <p class="mut">${pct >= 80 ? `Tuyệt vời! Anh đã làm chủ trọn bộ 10 câu Ngày ${dObj.day}.` : 'Đạt từ 80% để hoàn thành Ngày học nhé!'}</p>
          <div class="row" style="justify-content:center;margin-top:16px">
            <button class="btn pri" id="pqRetry">Làm lại</button>
            ${activeDay < days.length ? `<button class="btn ok" id="pqNextDay">Sang Ngày ${activeDay + 1} →</button>` : ''}
          </div>
        </div></div>`;
        $('#pqRetry', box).onclick = () => mountPhraseQuiz(box, dObj);
        const nd = $('#pqNextDay', box);
        if (nd) nd.onclick = () => { activeDay++; mode = 'learn'; draw(); };
        return;
      }

      const q = qs[i];
      const it = q.it;
      const head = `<div class="row-between" style="margin-bottom:6px;font-size:13px;font-weight:700"><span class="mut">Câu ${i + 1}/10</span><span style="color:var(--success)">Đúng: ${score}</span></div><div class="pbar" style="margin-bottom:14px"><i style="width:${i * 10}%"></i></div>`;

      if (q.type === 'listen') {
        box.innerHTML = `<div class="practice-stage">${head}<div class="stage-card" style="text-align:center">
          <span class="tag pri">Nghe câu và chọn nghĩa tiếng Việt đúng</span>
          <div style="margin:14px 0"><button class="btn pri lg" id="pqPlay">🔊 Nghe câu</button></div>
          <div class="opts-grid">${q.opts.map((o, k) => `<button class="opt-btn" data-po="${k}">${esc(o.vi)}</button>`).join('')}</div>
          <div id="pqFb" style="margin-top:14px"></div>
        </div></div>`;
        $('#pqPlay', box).onclick = () => say(it.zh, 0.85);
        setTimeout(() => say(it.zh, 0.85), 180);
        $$('[data-po]', box).forEach((b) => {
          b.onclick = () => {
            const pick = q.opts[Number(b.dataset.po)];
            const ok = pick.id === it.id;
            if (ok) { score++; sfx.ok(); } else { sfx.bad(); }
            $$('[data-po]', box).forEach((x, k) => { x.disabled = true; if (q.opts[k].id === it.id) x.classList.add('ok'); });
            if (!ok) b.classList.add('bad');
            $('#pqFb', box).innerHTML = `<div class="row-between card" style="padding:10px 14px"><div style="text-align:left"><div class="han" style="font-size:20px">${esc(it.zh)}</div><div class="py">${esc(it.py)}</div></div><button class="btn sm pri" id="pqNx">Tiếp →</button></div>`;
            $('#pqNx', box).onclick = () => { i++; render(); };
          };
        });
      } else {
        const cleanToks = (it.tokens || []).filter((t) => !PUNCT.test(t));
        const toks = shuffle(cleanToks.map((t, k) => ({ t, k })));
        let picked = [];
        const drawOrd = () => {
          box.innerHTML = `<div class="practice-stage">${head}<div class="stage-card" style="text-align:center">
            <span class="tag info">Ghép thành câu tiếng Trung hoàn chỉnh</span>
            <h2 style="margin:10px 0">${esc(it.vi)}</h2>
            <div class="token-tray">${picked.map((p, k) => `<button class="tok-btn" data-rm="${k}">${esc(p.t)}</button>`).join('') || '<span class="mut" style="align-self:center;font-size:13.5px">Chạm các từ bên dưới theo đúng trật tự</span>'}</div>
            <div class="token-tray" style="border-style:solid;background:transparent">${toks.filter((t) => !picked.includes(t)).map((t) => `<button class="tok-btn" data-pk="${t.k}">${esc(t.t)}</button>`).join('')}</div>
            <div id="pqFb" style="margin-top:12px"></div>
            <div class="row" style="justify-content:center;margin-top:14px"><button class="btn pri" id="pqChk" ${picked.length < toks.length ? 'disabled' : ''}>Kiểm tra</button></div>
          </div></div>`;
          $$('[data-pk]', box).forEach((b) => { b.onclick = () => { picked.push(toks.find((t) => t.k === Number(b.dataset.pk))); drawOrd(); }; });
          $$('[data-rm]', box).forEach((b) => { b.onclick = () => { picked.splice(Number(b.dataset.rm), 1); drawOrd(); }; });
          $('#pqChk', box).onclick = () => {
            const ok = picked.map((p) => p.t).join('') === cleanToks.join('');
            if (ok) { score++; sfx.ok(); } else { sfx.bad(); }
            say(it.zh);
            $('#pqFb', box).innerHTML = `<div class="card" style="background:${ok ? 'var(--success-soft)' : 'var(--primary-soft)'}"><b>${ok ? '✓ Chính xác!' : '✗ Đáp án:'}</b> <span class="han" style="font-size:20px">${esc(it.zh)}</span><div class="py">${esc(it.py)}</div></div>`;
            $('#pqChk', box).outerHTML = '<button class="btn pri" id="pqNx">Câu tiếp →</button>';
            $('#pqNx', box).onclick = () => { i++; render(); };
          };
        };
        drawOrd();
      }
    }

    render();
  }

  draw();
}
