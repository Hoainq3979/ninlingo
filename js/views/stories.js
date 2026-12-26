/* ==========================================================================
   Truyện đọc phân cấp (Graded Stories — Audio + Pinyin Toggle + Tap Lookup)
   ========================================================================== */
import { S, addXp, now, save } from '../state.js';
import { playSequence, sfx, stopSpeaking } from '../speech.js';
import { $, $$, celebrateXp, esc, sayBtn, showWordPopover, toast } from '../ui.js';

const PUNCT = /^[，。！？、：；“”"'（）()《》—…\s]+$/;

export function renderStories(app) {
  let filter = 'all'; // 'all' | '1' | '2' | 'saved'
  let activeId = null;
  let showPy = true;
  let showVi = true;

  function drawLibrary() {
    stopSpeaking();
    const list = (S.stories || []).filter((s) => {
      if (filter === '1') return s.level === 1;
      if (filter === '2') return s.level === 2;
      if (filter === 'saved') return Boolean(S.daily.storiesSaved[s.id]);
      return true;
    });

    app.innerHTML = `
      <div class="page-head">
        <div>
          <h1>📖 Truyện đọc phân cấp (HSK 1–2)</h1>
          <p class="mut">Đọc truyện ngắn theo đúng cấp độ từ vựng. Bấm nghe từng câu hoặc cả bài, ẩn/hiện Pinyin và <b>chạm vào bất kỳ từ chữ Hán nào để tra nghĩa + lưu SRS ngay</b>.</p>
        </div>
        <span class="tag hsk1">Đã đọc: ${Object.keys(S.daily.storiesRead).length}/${(S.stories || []).length} truyện</span>
      </div>

      <div class="row" style="margin-bottom:16px">
        <button class="chip sm ${filter === 'all' ? 'on' : ''}" data-sf="all">Tất cả (${(S.stories || []).length})</button>
        <button class="chip sm ${filter === '1' ? 'on' : ''}" data-sf="1">HSK 1</button>
        <button class="chip sm ${filter === '2' ? 'on' : ''}" data-sf="2">HSK 2</button>
        <button class="chip sm ${filter === 'saved' ? 'on' : ''}" data-sf="saved">🔖 Đã lưu (${Object.keys(S.daily.storiesSaved).length})</button>
      </div>

      <div class="story-grid">
        ${
          list.length
            ? list
                .map((s) => {
                  const isRead = Boolean(S.daily.storiesRead[s.id]);
                  const isSaved = Boolean(S.daily.storiesSaved[s.id]);
                  return `
                    <article class="story-card" data-open-story="${s.id}" tabindex="0">
                      <div class="row-between">
                        <div class="row" style="gap:6px">
                          <span class="tag hsk${s.level}">HSK ${s.level}</span>
                          <span class="tag">${esc(s.category)}</span>
                        </div>
                        <span class="mut" style="font-size:12px">${isRead ? '✓ Đã đọc' : `~${s.minutes} phút`} ${isSaved ? '🔖' : ''}</span>
                      </div>
                      <div class="han" style="font-size:24px;margin-top:4px">${esc(s.title)}</div>
                      <div class="py" style="font-size:13.5px">${esc(s.pyTitle)}</div>
                      <div style="font-weight:700">${esc(s.viTitle)}</div>
                      <p class="mut" style="font-size:13.5px;margin:2px 0 0;flex:1">${esc(s.summary)}</p>
                    </article>`;
                })
                .join('')
            : '<div class="card"><p class="mut">Chưa có truyện nào trong mục này.</p></div>'
        }
      </div>
    `;

    $$('[data-sf]', app).forEach((b) => { b.onclick = () => { filter = b.dataset.sf; drawLibrary(); }; });
    $$('[data-open-story]', app).forEach((el) => {
      el.onclick = () => { activeId = el.dataset.openStory; drawReader(); window.scrollTo(0, 0); };
    });
  }

  function drawReader() {
    const s = (S.stories || []).find((x) => x.id === activeId);
    if (!s) { drawLibrary(); return; }
    const isSaved = Boolean(S.daily.storiesSaved[s.id]);
    const isRead = Boolean(S.daily.storiesRead[s.id]);

    app.innerHTML = `
      <div class="row-between" style="margin-bottom:14px">
        <button class="btn sm" id="stBack">← Thư viện truyện</button>
        <div class="row" style="gap:6px">
          <button class="chip sm ${isSaved ? 'on' : ''}" id="stSave">${isSaved ? '🔖 Đã lưu' : '🔖 Lưu truyện'}</button>
          <button class="btn sm ${isRead ? 'ok' : 'pri'}" id="stDone">${isRead ? '✓ Đã đọc xong' : '✓ Hoàn thành đọc (+15 XP)'}</button>
        </div>
      </div>

      <div class="practice-stage">
        <div class="card" style="margin-bottom:16px">
          <div class="row" style="gap:8px;margin-bottom:6px">
            <span class="tag hsk${s.level}">HSK ${s.level}</span>
            <span class="tag">${esc(s.category)}</span>
          </div>
          <h1 class="han" style="margin:0">${esc(s.title)}</h1>
          <div class="py" style="font-size:16px">${esc(s.pyTitle)}</div>
          <div style="font-weight:700;font-size:17px;margin-top:2px">${esc(s.viTitle)}</div>
          <p class="mut" style="font-size:13.5px;margin:8px 0 0">💡 Trọng tâm: ${esc(s.grammarNote)}</p>

          <div class="row" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
            <button class="btn sm pri" id="stPlayAll">▶ Nghe toàn bộ truyện</button>
            <button class="btn sm" id="stStop">⏹ Dừng</button>
            <button class="chip sm ${showPy ? 'on' : ''}" id="stPy">Pinyin</button>
            <button class="chip sm ${showVi ? 'on' : ''}" id="stVi">Dịch Việt</button>
          </div>
        </div>

        <p class="mut" style="font-size:13px;margin-bottom:10px">👆 Chạm vào bất kỳ từ chữ Hán nào bên dưới để nghe phát âm, tra nghĩa và lưu vào Flashcard SRS:</p>

        <div id="storyLines">
          ${s.lines
            .map(
              (ln, i) => `
            <div class="story-line" data-sline="${i}">
              <div class="row" style="align-items:flex-start;gap:12px;flex-wrap:nowrap">
                ${sayBtn(ln.zh, '', true)}
                <div style="flex:1">
                  <div class="story-tokens">
                    ${(ln.tokens || [...ln.zh])
                      .map((tk) =>
                        PUNCT.test(tk)
                          ? `<span class="stoken punct">${esc(tk)}</span>`
                          : `<span class="stoken" data-tok="${esc(tk)}">${esc(tk)}</span>`
                      )
                      .join('')}
                  </div>
                  ${showPy ? `<div class="py" style="font-size:14px;margin-top:4px">${esc(ln.py)}</div>` : ''}
                  ${showVi ? `<div class="mut" style="font-size:14px;margin-top:2px">${esc(ln.vi)}</div>` : ''}
                </div>
              </div>
            </div>`
            )
            .join('')}
        </div>
      </div>
    `;

    $('#stBack', app).onclick = () => { activeId = null; drawLibrary(); };
    $('#stPy', app).onclick = () => { showPy = !showPy; drawReader(); };
    $('#stVi', app).onclick = () => { showVi = !showVi; drawReader(); };
    $('#stSave', app).onclick = () => {
      if (S.daily.storiesSaved[s.id]) delete S.daily.storiesSaved[s.id];
      else S.daily.storiesSaved[s.id] = now();
      save();
      drawReader();
    };
    $('#stDone', app).onclick = () => {
      if (!S.daily.storiesRead[s.id]) {
        S.daily.storiesRead[s.id] = now();
        const res = addXp(15, 'story');
        sfx.win();
        celebrateXp(res, 15);
      } else {
        toast('Anh đã hoàn thành truyện này rồi!');
      }
      save();
      drawReader();
    };

    $('#stPlayAll', app).onclick = () => {
      playSequence(
        s.lines.map((l) => l.zh),
        (idx) => {
          $$('[data-sline]', app).forEach((el, i) => el.classList.toggle('playing', i === idx));
        }
      );
    };
    $('#stStop', app).onclick = () => {
      stopSpeaking();
      $$('[data-sline]', app).forEach((el) => el.classList.remove('playing'));
    };

    $$('.stoken:not(.punct)', app).forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        showWordPopover(el, el.dataset.tok);
      };
    });
  }

  drawLibrary();
}
