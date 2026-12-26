/* ==========================================================================
   Nghe thụ động — 129 MP3 Giáo trình Phát triển Hán ngữ Sơ cấp khẩu ngữ I
   ========================================================================== */
import { S, getLesson, markDay, now, save } from '../state.js';
import { getCurrentTrack, playTrack } from '../speech.js';
import { $, $$, esc, toast } from '../ui.js';

let sleepTimerId = null;
let sleepMinutes = 0;

export function renderPassive(app) {
  let lessonFilter = 'all';

  function draw() {
    const tracks = S.audio.tracks || [];
    const heard = S.prog.heard || {};
    const nHeard = tracks.filter((t) => heard[t.n]).length;
    const curT = getCurrentTrack();
    const folderUrl = /^[\w-]+$/.test(S.audio.folder || '')
      ? `https://drive.google.com/drive/folders/${S.audio.folder}`
      : null;

    const groups = [
      { n: null, t: tracks.filter((t) => t.l == null) },
      ...S.lessons.map((l) => ({ n: l.n, t: tracks.filter((t) => t.l === l.n) })),
    ].filter((g) => g.t.length && (lessonFilter === 'all' || String(g.n) === lessonFilter));

    app.innerHTML = `
      <div class="page-head">
        <div>
          <h1>📻 Nghe thụ động — 129 Track MP3</h1>
          <p class="mut">Trọn bộ đĩa nghe giáo trình <b>Phát triển Hán ngữ – Sơ cấp khẩu ngữ I</b> khớp theo 23 bài. Phát tự động liên tiếp, chỉnh tốc độ 0.75x–1.25x và hẹn giờ tắt.</p>
        </div>
        <span class="tag hsk1">Đã nghe: ${nHeard} / ${tracks.length} track</span>
      </div>

      <div class="card" style="margin-bottom:18px">
        <div class="row-between">
          <div class="row" style="gap:8px">
            <span class="tag ${S.caps.localMp3 ? 'hsk1' : 'hsk2'}">
              ${S.caps.localMp3 ? '✓ Đang kết nối kho MP3 trực tiếp trên máy' : '☁ Chế độ Google Drive (chạy Mo_App.bat để phát trực tiếp)'}
            </span>
            <select id="mp3Filter" style="width:auto;min-width:190px">
              <option value="all" ${lessonFilter === 'all' ? 'selected' : ''}>Tất cả 23 bài (${tracks.length} track)</option>
              ${S.lessons.map((l) => `<option value="${l.n}" ${lessonFilter === String(l.n) ? 'selected' : ''}>Bài ${l.n} · ${esc(l.zh)}</option>`).join('')}
            </select>
          </div>

          <div class="row" style="gap:6px">
            <span class="mut" style="font-size:12.5px">Hẹn giờ tắt:</span>
            ${[0, 10, 20, 30]
              .map(
                (m) => `<button class="chip sm ${sleepMinutes === m ? 'on' : ''}" data-sleep="${m}">${m === 0 ? 'Tắt' : m + 'p'}</button>`
              )
              .join('')}
            ${folderUrl ? `<a class="btn sm" href="${folderUrl}" target="_blank" rel="noopener">Mở Drive</a>` : ''}
          </div>
        </div>
      </div>

      ${groups
        .map((g) => {
          const l = g.n ? getLesson(g.n) : null;
          return `
            <section style="margin-bottom:22px">
              <div class="row-between" style="margin-bottom:8px">
                <h3 style="margin:0">
                  ${l ? `<a href="#bai-${g.n}" style="text-decoration:none">Bài ${g.n} · <span class="han">${esc(l.zh)}</span> <span class="mut" style="font-weight:500">— ${esc(l.vi)}</span></a>` : 'Mở đầu (片头)'}
                </h3>
                ${S.caps.localMp3 ? `<button class="btn sm" data-play-first="${g.t[0].n}">▶ Phát từ đầu bài</button>` : ''}
              </div>
              <div class="tracks-grid">
                ${g.t
                  .map(
                    (t) => `
                  <div class="track-card ${heard[t.n] ? 'heard' : ''} ${curT && curT.n === t.n ? 'playing' : ''}">
                    <button class="track-play" data-pt="${t.n}">
                      <strong>${curT && curT.n === t.n ? '🔊' : '▶'} ${esc(t.t)}</strong>
                      <small class="mut">${t.p ? `Trang ${t.p}` : 'Giới thiệu'}</small>
                    </button>
                    <button class="chip sm" data-mh="${t.n}" title="Đánh dấu đã nghe">${heard[t.n] ? '✓' : '○'}</button>
                  </div>`
                  )
                  .join('')}
              </div>
            </section>`;
        })
        .join('')}
    `;

    $('#mp3Filter', app).onchange = (e) => { lessonFilter = e.target.value; draw(); };
    $$('[data-sleep]', app).forEach((b) => {
      b.onclick = () => {
        sleepMinutes = Number(b.dataset.sleep);
        clearTimeout(sleepTimerId);
        if (sleepMinutes > 0) {
          sleepTimerId = setTimeout(() => {
            const audio = document.getElementById('globalAudio');
            if (audio) audio.pause();
            sleepMinutes = 0;
            toast('⏰ Hết giờ hẹn — đã tạm dừng phát MP3.');
          }, sleepMinutes * 60e3);
          toast(`⏰ Sẽ tự dừng phát sau ${sleepMinutes} phút`);
        }
        draw();
      };
    });

    const playByN = (n) => {
      const tr = tracks.find((x) => x.n === n);
      if (tr) playTrack(tr, draw);
    };
    $$('[data-pt]', app).forEach((b) => { b.onclick = () => playByN(Number(b.dataset.pt)); });
    $$('[data-play-first]', app).forEach((b) => { b.onclick = () => playByN(Number(b.dataset.playFirst)); });
    $$('[data-mh]', app).forEach((b) => {
      b.onclick = () => {
        const tn = b.dataset.mh;
        S.prog.heard = S.prog.heard || {};
        if (S.prog.heard[tn]) delete S.prog.heard[tn];
        else S.prog.heard[tn] = now();
        markDay();
        save();
        draw();
      };
    });
  }

  draw();
}
