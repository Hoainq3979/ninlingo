/* ==========================================================================
   Ngữ pháp HSK (85 điểm ngữ pháp HSK1–HSK2 + trạng thái ôn tập)
   ========================================================================== */
import { S, addXp, now, save } from '../state.js';
import { sfx } from '../speech.js';
import { $, $$, esc, sayBtn, stripVi } from '../ui.js';

export function renderGrammar(app) {
  const allPoints = [
    ...S.lessons.flatMap((l) =>
      (l.gram || []).map((g, idx) => ({
        id: `${l.n}-${idx}`,
        lesson: l.n,
        lessonZh: l.zh,
        lv: l.lv,
        ...g,
      }))
    ),
    ...(S.grammarHsk3 || []).map((g) => ({ ...g, lessonZh: 'HSK 3 Chuẩn' })),
  ];

  let lv = 'all'; // 'all' | '1' | '2'
  let st = 'all'; // 'all' | 'todo' | 'done'
  let q = '';

  function draw() {
    const doneN = allPoints.filter((p) => S.daily.grammarDone[p.id]).length;
    const pct = allPoints.length ? Math.round((100 * doneN) / allPoints.length) : 0;

    const list = allPoints.filter((p) => {
      if (lv !== 'all' && String(p.lv) !== lv) return false;
      const isDone = Boolean(S.daily.grammarDone[p.id]);
      if (st === 'todo' && isDone) return false;
      if (st === 'done' && !isDone) return false;
      if (q) {
        const nq = stripVi(q);
        return (
          stripVi(p.t).includes(nq) ||
          stripVi(p.s).includes(nq) ||
          stripVi(p.d).includes(nq) ||
          p.s.includes(q)
        );
      }
      return true;
    });

    app.innerHTML = `
      <div class="page-head">
        <div>
          <h1>📘 Ngữ pháp tiếng Trung HSK 1–3</h1>
          <p class="mut">Hệ thống toàn bộ ${allPoints.length} cấu trúc ngữ pháp trọng tâm có công thức, giải thích ngắn gọn và câu ví dụ đọc to.</p>
        </div>
        <div style="min-width:210px">
          <div class="row-between" style="font-size:13px;font-weight:700;margin-bottom:5px">
            <span>Đã nắm vững</span>
            <span style="color:var(--success)">${doneN}/${allPoints.length} (${pct}%)</span>
          </div>
          <div class="pbar ok"><i style="width:${pct}%"></i></div>
        </div>
      </div>

      <div class="card" style="margin-bottom:18px">
        <div class="row-between" style="gap:10px">
          <div class="row" style="gap:6px">
            <button class="chip sm ${lv === 'all' ? 'on' : ''}" data-glv="all">Tất cả (${allPoints.length})</button>
            <button class="chip sm ${lv === '1' ? 'on' : ''}" data-glv="1">HSK 1</button>
            <button class="chip sm ${lv === '2' ? 'on' : ''}" data-glv="2">HSK 2</button>
            <button class="chip sm ${lv === '3' ? 'on' : ''}" data-glv="3">HSK 3</button>
            <span style="width:1px;height:20px;background:var(--border);margin:0 4px"></span>
            <button class="chip sm ${st === 'all' ? 'on' : ''}" data-gst="all">Mọi trạng thái</button>
            <button class="chip sm ${st === 'todo' ? 'on' : ''}" data-gst="todo">Chưa học</button>
            <button class="chip sm ${st === 'done' ? 'on' : ''}" data-gst="done">Đã thuộc</button>
          </div>
          <input type="search" id="gramQ" value="${esc(q)}" placeholder="Tìm cấu trúc (vd: 把, 比, 了, 吗)…" style="max-width:260px">
        </div>
      </div>

      <div class="stack-v">
        ${
          list.length
            ? list
                .map((p) => {
                  const isDone = Boolean(S.daily.grammarDone[p.id]);
                  return `
                    <article class="card" style="${isDone ? 'border-color:rgba(34,197,94,0.45)' : ''}">
                      <div class="row-between" style="margin-bottom:8px">
                        <div class="row" style="gap:8px">
                          <span class="tag ${p.lv === 3 ? 'info' : 'hsk' + p.lv}">HSK ${p.lv}</span>
                          ${typeof p.lesson === 'number' ? `<a class="tag" href="#bai-${p.lesson}" style="text-decoration:none">Bài ${p.lesson} · ${esc(p.lessonZh)}</a>` : '<span class="tag">HSK 3 Chuẩn</span>'}
                          <h3 style="margin:0;color:var(--primary)">${esc(p.t)}</h3>
                        </div>
                        <button class="chip sm ${isDone ? 'on' : ''}" data-gtog="${p.id}">
                          ${isDone ? '✓ Đã thuộc' : 'Đánh dấu đã hiểu'}
                        </button>
                      </div>
                      <div style="background:var(--primary-soft);border-left:4px solid var(--primary);padding:9px 13px;border-radius:0 10px 10px 0;font-weight:700;font-family:var(--font-han),var(--font-sans);margin-bottom:8px">
                        ${esc(p.s)}
                      </div>
                      <p style="margin-bottom:10px">${esc(p.d)}</p>
                      <div class="stack-v" style="gap:6px">
                        ${(p.ex || [])
                          .map(
                            (e) => `<div class="ex-line">${sayBtn(e[0], '', true)}<div><div class="zh">${esc(e[0])}</div><div class="p">${esc(e[1])}</div><div class="v">${esc(e[2])}</div></div></div>`
                          )
                          .join('')}
                      </div>
                    </article>`;
                })
                .join('')
            : '<div class="card"><p class="mut" style="text-align:center">Không tìm thấy điểm ngữ pháp phù hợp.</p></div>'
        }
      </div>
    `;

    $$('[data-glv]', app).forEach((b) => { b.onclick = () => { lv = b.dataset.glv; draw(); }; });
    $$('[data-gst]', app).forEach((b) => { b.onclick = () => { st = b.dataset.gst; draw(); }; });
    $('#gramQ', app).oninput = (e) => { q = e.target.value.trim(); draw(); };
    $$('[data-gtog]', app).forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.gtog;
        if (S.daily.grammarDone[id]) delete S.daily.grammarDone[id];
        else {
          S.daily.grammarDone[id] = now();
          addXp(8, 'lesson');
          sfx.ok();
        }
        save();
        draw();
      };
    });
  }

  draw();
}
