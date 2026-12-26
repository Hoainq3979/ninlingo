/* ==========================================================================
   Lesson Detail View (Bài 1–23: Từ vựng, Ngữ pháp, Hội thoại, MP3, Kiểm tra)
   ========================================================================== */
import {
  S,
  addXp,
  getLesson,
  lessonWords,
  markDay,
  now,
  save,
  srsAdd,
  srsGrade,
} from '../state.js';
import { getCurrentTrack, playSequence, playTrack, say, sfx, stopSpeaking } from '../speech.js';
import { $, $$, celebrateXp, esc, sayBtn, showWordPopover, shuffle, toast, wordCardHtml } from '../ui.js';

export function renderLesson(app, n, initialTab = 'tu') {
  const l = getLesson(n);
  if (!l) {
    app.innerHTML = `<div class="card"><p>Không tìm thấy Bài ${n}.</p><a class="btn pri" href="#lo-trinh">Về lộ trình</a></div>`;
    return;
  }

  const ws = lessonWords(n);
  const inSrs = ws.filter((w) => S.srs[w.id]).length;
  const tracks = (S.audio.tracks || []).filter((t) => t.l === n);
  let activeTab = initialTab;

  app.innerHTML = `
    <div class="row-between" style="margin-bottom:12px">
      <a class="btn sm" href="#lo-trinh">← Lộ trình 23 bài</a>
      <div class="row" style="gap:6px">
        ${n > 1 ? `<a class="btn sm" href="#bai-${n - 1}">← Bài ${n - 1}</a>` : ''}
        ${n < 23 ? `<a class="btn sm" href="#bai-${n + 1}">Bài ${n + 1} →</a>` : ''}
      </div>
    </div>

    <section class="lesson-hero">
      <div class="lesson-badge">
        <span>BÀI</span>
        <b>${n}</b>
        <span>HSK ${l.lv}</span>
      </div>
      <div style="flex:1;min-width:220px">
        <div class="row" style="gap:10px">
          <h1 class="han" style="margin:0">${esc(l.zh)}</h1>
          ${sayBtn(l.zh)}
          ${S.prog.done[n] ? '<span class="tag hsk1">✓ Đã hoàn thành</span>' : ''}
        </div>
        <div class="py" style="font-size:16px">${esc(l.py)}</div>
        <div style="font-weight:700;font-size:16px;margin-top:2px">${esc(l.vi)}</div>
        <p class="mut" style="margin:4px 0 0;font-size:13.5px">${esc(l.goal)} · Sách khẩu ngữ I trang ${l.gt}</p>
      </div>
      <div class="row">
        <button class="btn ${inSrs < ws.length ? 'pri' : ''}" id="btnAddAllSrs">
          ${inSrs < ws.length ? `+ Thêm ${ws.length - inSrs} từ vào SRS` : '✓ Đã có trong SRS'}
        </button>
        <button class="btn ${S.prog.done[n] ? 'ok' : ''}" id="btnDoneLesson">
          ${S.prog.done[n] ? '✓ Đã xong bài' : 'Đánh dấu hoàn thành'}
        </button>
      </div>
    </section>

    <div class="row-between" style="margin-bottom:12px">
      <div class="seg-tabs" role="tablist">
        <button role="tab" data-tab="tu" class="${activeTab === 'tu' ? 'on' : ''}">Từ vựng (${ws.length})</button>
        <button role="tab" data-tab="ngu-phap" class="${activeTab === 'ngu-phap' ? 'on' : ''}">Ngữ pháp (${l.gram.length})</button>
        <button role="tab" data-tab="giao-tiep" class="${activeTab === 'giao-tiep' ? 'on' : ''}">Hội thoại (${l.dlg.length})</button>
        <button role="tab" data-tab="mp3" class="${activeTab === 'mp3' ? 'on' : ''}">Nghe MP3 (${tracks.length})</button>
        <button role="tab" data-tab="luyen" class="${activeTab === 'luyen' ? 'on' : ''}">Kiểm tra bài</button>
      </div>
      <div class="row" style="gap:6px">
        <a class="btn sm" href="#luyen-nghe?l=${n}">🎧 Nghe chép bài ${n}</a>
        <a class="btn sm" href="#luyen-noi?l=${n}">🎙️ Shadowing bài ${n}</a>
        <a class="btn sm" href="#viet-dich?l=${n}">✍️ Viết bài ${n}</a>
      </div>
    </div>

    <div id="lessonTabBody"></div>
  `;

  $('#btnAddAllSrs').onclick = () => {
    const k = srsAdd(ws.map((w) => w.id));
    if (!S.prog.started[n]) S.prog.started[n] = now();
    const res = addXp(10, 'lesson');
    sfx.ok();
    toast(k ? `Đã thêm ${k} từ vào kho ôn SRS (+10 XP)` : 'Các từ của bài đã có sẵn trong SRS');
    if (res.hitGoal) celebrateXp(res, 0);
    renderLesson(app, n, activeTab);
  };

  $('#btnDoneLesson').onclick = () => {
    if (S.prog.done[n]) {
      delete S.prog.done[n];
      save();
      toast(`Đã bỏ đánh dấu hoàn thành Bài ${n}`);
    } else {
      S.prog.done[n] = now();
      srsAdd(ws.map((w) => w.id));
      const res = addXp(25, 'lesson');
      sfx.win();
      celebrateXp(res, 25);
    }
    renderLesson(app, n, activeTab);
  };

  $$('.seg-tabs button', app).forEach((b) => {
    b.onclick = () => {
      stopSpeaking();
      activeTab = b.dataset.tab;
      $$('.seg-tabs button', app).forEach((x) => x.classList.toggle('on', x === b));
      drawTab();
    };
  });

  function drawTab() {
    const body = $('#lessonTabBody', app);
    if (activeTab === 'tu') {
      body.innerHTML = `<div class="vgrid">${ws.map(wordCardHtml).join('')}</div>`;
      return;
    }

    if (activeTab === 'ngu-phap') {
      body.innerHTML = l.gram
        .map((g, idx) => {
          const gk = `${n}-${idx}`;
          const mastered = Boolean(S.daily.grammarDone[gk]);
          return `
            <section class="card" style="margin-bottom:14px">
              <div class="row-between" style="margin-bottom:8px">
                <h3 style="margin:0;color:var(--primary)">${idx + 1}. ${esc(g.t)}</h3>
                <button class="chip sm ${mastered ? 'on' : ''}" data-gdone="${gk}">
                  ${mastered ? '✓ Đã nắm vững' : 'Đánh dấu đã hiểu'}
                </button>
              </div>
              <div style="background:var(--primary-soft);border-left:4px solid var(--primary);padding:10px 14px;border-radius:0 10px 10px 0;font-weight:700;font-family:var(--font-han),var(--font-sans);margin-bottom:10px">
                ${esc(g.s)}
              </div>
              <p>${esc(g.d)}</p>
              <div class="stack-v" style="gap:6px">
                ${g.ex
                  .map(
                    (e) => `<div class="ex-line">${sayBtn(e[0], '', true)}<div><div class="zh">${esc(e[0])}</div><div class="p">${esc(e[1])}</div><div class="v">${esc(e[2])}</div></div></div>`
                  )
                  .join('')}
              </div>
            </section>`;
        })
        .join('');
      $$('[data-gdone]', body).forEach((b) => {
        b.onclick = () => {
          const k = b.dataset.gdone;
          if (S.daily.grammarDone[k]) delete S.daily.grammarDone[k];
          else {
            S.daily.grammarDone[k] = now();
            addXp(8, 'lesson');
            sfx.ok();
          }
          save();
          drawTab();
        };
      });
      return;
    }

    if (activeTab === 'giao-tiep') {
      body.innerHTML = `
        <div class="row" style="margin-bottom:14px">
          <button class="btn sm pri" id="playDlgAll">▶ Nghe cả hội thoại</button>
          <button class="btn sm" id="stopDlg">⏹ Dừng</button>
          <button class="chip sm" id="togPy">Ẩn Pinyin</button>
          <button class="chip sm" id="togVi">Ẩn nghĩa Việt</button>
          <span class="mut" style="font-size:12.5px">Chạm vào từng từ chữ Hán để tra nhanh</span>
        </div>
        <div class="dlg-list" id="dlgWrap">
          ${l.dlg
            .map((d, idx) => {
              const toks = d[4] && d[4].length ? d[4] : [...d[1]];
              return `
                <div class="dlg-row ${d[0] === 'B' ? 'B' : ''}" data-didx="${idx}">
                  <span class="dlg-who">${esc(d[0])}</span>
                  <div class="dlg-bubble">
                    ${sayBtn(d[1], '', true)}
                    <div style="flex:1">
                      <div class="zh">${toks.map((t) => `<span class="stoken" data-tok="${esc(t)}">${esc(t)}</span>`).join('')}</div>
                      <div class="p" style="color:var(--primary);font-size:13.5px;margin-top:2px">${esc(d[2])}</div>
                      <div class="v" style="color:var(--muted-fg);font-size:13.5px">${esc(d[3])}</div>
                    </div>
                  </div>
                </div>`;
            })
            .join('')}
        </div>`;

      $('#togPy', body).onclick = (e) => {
        $('#dlgWrap', body).classList.toggle('hide-py');
        e.target.classList.toggle('on');
      };
      $('#togVi', body).onclick = (e) => {
        $('#dlgWrap', body).classList.toggle('hide-vi');
        e.target.classList.toggle('on');
      };
      $('#playDlgAll', body).onclick = () => {
        playSequence(
          l.dlg.map((d) => d[1]),
          (idx) => {
            $$('[data-didx]', body).forEach((el, i) => {
              el.querySelector('.dlg-bubble').style.borderColor =
                i === idx ? 'var(--primary)' : '';
            });
          }
        );
      };
      $('#stopDlg', body).onclick = () => stopSpeaking();
      $$('.stoken', body).forEach((el) => {
        el.onclick = (e) => {
          e.stopPropagation();
          showWordPopover(el, el.dataset.tok);
        };
      });
      return;
    }

    if (activeTab === 'mp3') {
      const heard = S.prog.heard || {};
      const curT = getCurrentTrack();
      body.innerHTML = tracks.length
        ? `<p class="mut">Track MP3 gốc của giáo trình <b>Phát triển Hán ngữ – Sơ cấp khẩu ngữ I</b> cho Bài ${n}. ${
            S.caps.localMp3
              ? 'Đang phát trực tiếp từ máy của anh!'
              : 'Mở qua Google Drive (chạy <code>Mo_App.bat</code> để phát MP3 trực tiếp ngay trong app).'
          }</p>
          <div class="tracks-grid">
            ${tracks
              .map(
                (t) => `
              <div class="track-card ${heard[t.n] ? 'heard' : ''} ${curT && curT.n === t.n ? 'playing' : ''}">
                <button class="track-play" data-play-track="${t.n}">
                  <strong>▶ ${esc(t.t)}</strong>
                  <small class="mut">${t.p ? `Trang ${t.p}` : 'Sách khẩu ngữ I'}</small>
                </button>
                <button class="chip sm" data-mark-heard="${t.n}" title="Đánh dấu đã nghe">${heard[t.n] ? '✓' : '○'}</button>
              </div>`
              )
              .join('')}
          </div>`
        : `<p class="mut">Bài này chưa gắn track MP3.</p>`;

      $$('[data-play-track]', body).forEach((b) => {
        b.onclick = () => {
          const t = tracks.find((x) => x.n === Number(b.dataset.playTrack));
          if (t) playTrack(t, () => drawTab());
        };
      });
      $$('[data-mark-heard]', body).forEach((b) => {
        b.onclick = () => {
          const tn = b.dataset.markHeard;
          S.prog.heard = S.prog.heard || {};
          if (S.prog.heard[tn]) delete S.prog.heard[tn];
          else S.prog.heard[tn] = now();
          markDay();
          save();
          drawTab();
        };
      });
      return;
    }

    if (activeTab === 'luyen') {
      body.innerHTML = '<div class="practice-stage" id="lessonQuizBox"></div>';
      runQuickQuiz($('#lessonQuizBox', body), [n], 10, n);
    }
  }

  drawTab();
}

/* ---------- Reusable Quick Quiz Engine ---------- */
export function runQuickQuiz(box, lessonNums, count = 10, lessonKey = null) {
  const pool = lessonNums.flatMap((ln) => lessonWords(ln)).filter((w) => w.hz && w.vi);
  const all = S.vocab.filter((w) => w.hz && w.vi);
  const sents = lessonNums
    .flatMap((ln) => {
      const l = getLesson(ln);
      if (!l) return [];
      return [...l.gram.flatMap((g) => g.ex), ...l.dlg.map((d) => d.slice(1))];
    })
    .filter((e) => e[3] && e[3].length >= 3 && e[3].length <= 9);

  const types = ['mean', 'hz', 'listen', 'py', 'mean', 'hz', 'order'];
  const words = shuffle(pool);
  const qs = [];
  for (let i = 0; qs.length < count && i < count * 3; i++) {
    let t = types[i % types.length];
    if (t === 'order') {
      if (!sents.length) t = 'mean';
      else {
        const s = sents[Math.floor(Math.random() * sents.length)];
        qs.push({ t: 'order', s });
        continue;
      }
    }
    const w = words[i % words.length];
    if (!w) break;
    const others = shuffle((pool.length >= 8 ? pool : all).filter((x) => x.hz !== w.hz && x.vi !== w.vi)).slice(0, 3);
    if (others.length < 3) continue;
    qs.push({ t, w, opts: shuffle([w, ...others]) });
  }
  const finalQs = shuffle(qs).slice(0, count);
  if (!finalQs.length) {
    box.innerHTML = '<div class="card"><p class="mut">Chưa đủ từ vựng để tạo bài kiểm tra.</p></div>';
    return;
  }

  let idx = 0;
  let score = 0;
  const wrong = [];

  function draw() {
    if (idx >= finalQs.length) {
      const pct = Math.round((100 * score) / finalQs.length);
      if (lessonKey != null) {
        S.prog.quiz[lessonKey] = Math.max(S.prog.quiz[lessonKey] || 0, pct);
        if (pct >= 80 && typeof lessonKey === 'number' && !S.prog.done[lessonKey]) {
          S.prog.done[lessonKey] = now();
        }
      }
      const gained = score * 4 + (pct >= 80 ? 15 : 0);
      const res = addXp(gained, 'lesson');
      if (pct >= 80) sfx.win();
      celebrateXp(res, gained);

      box.innerHTML = `
        <div class="stage-card" style="text-align:center">
          <div style="font-size:56px;font-weight:800;color:${pct >= 80 ? 'var(--success)' : 'var(--primary)'}">${pct}%</div>
          <h2>Đúng ${score}/${finalQs.length} câu (+${gained} XP)</h2>
          <p class="mut">${pct >= 80 ? 'Xuất sắc! Đạt mốc hoàn thành bài học.' : 'Đạt từ 80% để hoàn thành bài học — thử lại nhé!'}</p>
          ${
            wrong.length
              ? `<h3 style="text-align:left;margin-top:18px">Các từ cần ôn lại</h3><div class="vgrid" style="text-align:left">${wrong.map(wordCardHtml).join('')}</div>`
              : ''
          }
          <div class="row" style="justify-content:center;margin-top:18px">
            <button class="btn pri" id="qAgain">Làm lại</button>
          </div>
        </div>`;
      $('#qAgain', box).onclick = () => runQuickQuiz(box, lessonNums, count, lessonKey);
      return;
    }

    const q = finalQs[idx];
    const header = `
      <div class="row-between" style="margin-bottom:8px;font-size:13px;font-weight:700">
        <span class="mut">Câu ${idx + 1} / ${finalQs.length}</span>
        <span style="color:var(--success)">Đúng: ${score}</span>
      </div>
      <div class="pbar" style="margin-bottom:16px"><i style="width:${Math.round((100 * idx) / finalQs.length)}%"></i></div>`;

    if (q.t === 'order') {
      const s = q.s;
      let picked = [];
      const toks = shuffle(s[3].map((t, k) => ({ t, k })));
      const drawOrder = () => {
        box.innerHTML =
          header +
          `<div class="stage-card" style="text-align:center">
            <span class="tag info" style="margin-bottom:8px">Sắp xếp thành câu hoàn chỉnh</span>
            <h2 style="margin:6px 0">${esc(s[2])}</h2>
            <div class="token-tray" id="ordAns">
              ${picked.map((p, k) => `<button class="tok-btn" data-rm="${k}">${esc(p.t)}</button>`).join('') || '<span class="mut" style="align-self:center;font-size:14px">Chạm các khối từ bên dưới theo đúng trật tự</span>'}
            </div>
            <div class="token-tray" style="border-style:solid;background:transparent">
              ${toks.filter((t) => !picked.includes(t)).map((t) => `<button class="tok-btn" data-pk="${t.k}">${esc(t.t)}</button>`).join('')}
            </div>
            <div id="ordFb" style="margin-top:12px"></div>
            <div class="row" style="justify-content:center;margin-top:14px">
              <button class="btn pri" id="ordChk" ${picked.length < toks.length ? 'disabled' : ''}>Kiểm tra</button>
            </div>
          </div>`;
        $$('[data-pk]', box).forEach((b) => {
          b.onclick = () => {
            picked.push(toks.find((t) => t.k === Number(b.dataset.pk)));
            drawOrder();
          };
        });
        $$('[data-rm]', box).forEach((b) => {
          b.onclick = () => {
            picked.splice(Number(b.dataset.rm), 1);
            drawOrder();
          };
        });
        $('#ordChk', box).onclick = () => {
          const ok = picked.map((p) => p.t).join('') === s[3].join('');
          if (ok) { score++; sfx.ok(); } else { sfx.bad(); }
          say(s[0]);
          $('#ordFb', box).innerHTML = `<div class="card" style="background:${ok ? 'var(--success-soft)' : 'var(--primary-soft)'};border-color:${ok ? 'var(--success)' : 'var(--primary)'}">
            <b>${ok ? '✓ Chính xác!' : '✗ Đáp án đúng:'}</b>
            <div class="han" style="font-size:22px;margin-top:4px">${esc(s[0])}</div>
            <div class="py">${esc(s[1])}</div>
          </div>`;
          $('#ordChk', box).outerHTML = '<button class="btn pri" id="ordNx">Câu tiếp theo →</button>';
          $('#ordNx', box).onclick = () => { idx++; draw(); };
        };
      };
      drawOrder();
      return;
    }

    const w = q.w;
    let prompt = '';
    let main = '';
    let optText = (o) => o.vi;
    let hzOpt = false;
    if (q.t === 'mean') {
      prompt = 'Chọn nghĩa tiếng Việt đúng';
      main = `<div class="big-han">${esc(w.hz)}</div><div style="margin-top:8px">${sayBtn(w.hz)}</div>`;
    } else if (q.t === 'hz') {
      prompt = 'Chọn chữ Hán tương ứng';
      main = `<h2 style="font-size:26px;margin:8px 0">${esc(w.vi)}</h2>${w.hv ? `<div class="hv">Hán Việt: ${esc(w.hv)}</div>` : ''}`;
      optText = (o) => o.hz;
      hzOpt = true;
    } else if (q.t === 'listen') {
      prompt = 'Nghe và chọn chữ Hán đúng';
      main = `<button class="btn pri lg" data-say="${esc(w.hz)}">🔊 Nghe lại</button>`;
      optText = (o) => o.hz;
      hzOpt = true;
    } else {
      prompt = 'Chọn Pinyin đúng của từ';
      main = `<div class="big-han">${esc(w.hz)}</div>`;
      optText = (o) => o.py;
    }

    box.innerHTML =
      header +
      `<div class="stage-card" style="text-align:center">
        <span class="tag pri" style="margin-bottom:10px">${prompt}</span>
        <div>${main}</div>
        <div class="opts-grid">
          ${q.opts.map((o, k) => `<button class="opt-btn ${hzOpt ? 'hz' : ''}" data-opt="${k}">${esc(optText(o))}</button>`).join('')}
        </div>
        <div id="qFb" style="margin-top:14px"></div>
      </div>`;

    if (q.t === 'listen') setTimeout(() => say(w.hz), 220);

    $$('[data-opt]', box).forEach((b) => {
      b.onclick = () => {
        const picked = q.opts[Number(b.dataset.opt)];
        const ok = picked === w;
        if (ok) { score++; sfx.ok(); } else { wrong.push(w); sfx.bad(); }
        $$('[data-opt]', box).forEach((x, k) => {
          x.disabled = true;
          if (q.opts[k] === w) x.classList.add('ok');
        });
        if (!ok) b.classList.add('bad');
        if (S.srs[w.id]) srsGrade(w.id, ok ? 2 : 0);
        if (q.t !== 'listen') say(w.hz);
        $('#qFb', box).innerHTML = `
          <div class="row-between card" style="padding:12px 14px;background:${ok ? 'var(--success-soft)' : 'var(--primary-soft)'};border-color:${ok ? 'var(--success)' : 'var(--primary)'}">
            <div style="text-align:left">
              <span class="han" style="font-size:22px">${esc(w.hz)}</span>
              <span class="py" style="margin-left:6px">${esc(w.py)}</span>
              <span style="margin-left:6px">— ${esc(w.vi)}</span>
            </div>
            <button class="btn sm pri" id="qNx">Tiếp →</button>
          </div>`;
        $('#qNx', box).onclick = () => { idx++; draw(); };
        $('#qNx', box).focus();
      };
    });
  }

  draw();
}
