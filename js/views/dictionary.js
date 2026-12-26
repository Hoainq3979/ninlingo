/* ==========================================================================
   Từ điển Pinyin (Pinyin-First Chinese Dictionary — 3,200+ từ HSK 1–4)
   - Tra theo Pinyin không dấu (xuexi), Pinyin số thanh (ma3, shi4), có dấu,
     chữ Hán, Hán Việt hoặc nghĩa tiếng Việt
   - Duyệt theo bảng chữ cái Pinyin A–Z & lọc theo 4 thanh điệu
   - Nhóm từ đồng âm khác thanh + Pinyin tô màu theo thanh điệu
   ========================================================================== */
import { S, srsAdd } from '../state.js';
import { say, sfx } from '../speech.js';
import { $, $$, esc, sayBtn, stripPinyin, stripVi, toast } from '../ui.js';
import { detectTone, renderTonePinyin } from './speaking.js';

const PY_LETTERS = 'ABCDEFGHJKLMNPQRSTWXYZ'.split('');

const TONE_TO_NUM = {
  ā:'a1',á:'a2',ǎ:'a3',à:'a4', ē:'e1',é:'e2',ě:'e3',è:'e4',
  ī:'i1',í:'i2',ǐ:'i3',ì:'i4', ō:'o1',ó:'o2',ǒ:'o3',ò:'o4',
  ū:'u1',ú:'u2',ǔ:'u3',ù:'u4', ǖ:'v1',ǘ:'v2',ǚ:'v3',ǜ:'v4', ü:'v',
  Ā:'a1',Á:'a2',Ǎ:'a3',À:'a4', Ē:'e1',É:'e2',Ě:'e3',È:'e4',
  Ī:'i1',Í:'i2',Ǐ:'i3',Ì:'i4', Ō:'o1',Ó:'o2',Ǒ:'o3',Ò:'o4',
  Ū:'u1',Ú:'u2',Ǔ:'u3',Ù:'u4', Ǖ:'v1',Ǘ:'v2',Ǚ:'v3',Ǜ:'v4',
};

export function pinyinToNumeric(py) {
  const syllables = String(py || '')
    .split(/[\s'’/]+/)
    .filter(Boolean);
  return syllables
    .map((syl) => {
      let tone = 5;
      let out = '';
      for (const ch of syl) {
        if (TONE_TO_NUM[ch]) {
          const m = TONE_TO_NUM[ch];
          out += m[0];
          if (m[1]) tone = Number(m[1]);
        } else if (/[a-zA-Z]/.test(ch)) {
          out += ch.toLowerCase();
        }
      }
      return out ? out + tone : '';
    })
    .filter(Boolean)
    .join(' ');
}

function firstToneOfWord(py) {
  const firstSyl = String(py || '').trim().split(/[\s'’/]+/)[0] || '';
  return detectTone(firstSyl);
}

export function renderDictionary(app, params = {}) {
  const pool = (S.allDict && S.allDict.length ? S.allDict : S.vocab).map((w) => {
    const cleanPy = (w.py || '').split('/')[0].trim();
    const flat = stripPinyin(cleanPy);
    const numPy = pinyinToNumeric(cleanPy);
    const numCompact = numPy.replace(/\s+/g, '');
    return {
      ...w,
      _cleanPy: cleanPy,
      _flat: flat,
      _numPy: numPy,
      _numCompact: numCompact,
      _letter: (flat[0] || '').toUpperCase(),
      _tone: firstToneOfWord(cleanPy),
    };
  });
  pool.sort((a, b) => a._flat.localeCompare(b._flat) || a._tone - b._tone);

  let query = params.q || '';
  let letter = params.letter || ''; // '' = all or 'A'..'Z'
  let toneFilter = 'all'; // 'all' | '1' | '2' | '3' | '4' | '0'
  let lvFilter = 'all'; // 'all' | '1' | '2' | '3' | '4' | 'class'
  let limit = 60;

  function filterWords() {
    const raw = query.trim();
    const hasToneNum = /[a-z]+[1-5]/i.test(raw);
    const qFlat = stripPinyin(raw);
    const qNumCompact = raw.toLowerCase().replace(/[^a-z1-5]/g, '');
    const qVi = stripVi(raw);

    let list = pool.filter((w) => {
      if (letter && w._letter !== letter) return false;
      if (toneFilter !== 'all' && String(w._tone) !== toneFilter) return false;
      if (lvFilter === 'class' && !(typeof w.l === 'number')) return false;
      if (['1', '2', '3', '4'].includes(lvFilter)) {
        const wLv = w.lv || (typeof w.l === 'number' ? (w.l <= 13 ? 1 : 2) : 0);
        if (String(wLv) !== lvFilter) return false;
      }
      if (!raw) return true;
      if (hasToneNum) {
        return w._numCompact.includes(qNumCompact) || w._numPy.includes(raw.toLowerCase());
      }
      return (
        (qFlat && w._flat.includes(qFlat)) ||
        w.hz.includes(raw) ||
        (w.tr && w.tr.includes(raw)) ||
        stripVi(w.vi).includes(qVi) ||
        stripVi(w.hv || '').includes(qVi)
      );
    });

    // Rank exact Pinyin matches first!
    if (raw) {
      list.sort((a, b) => {
        const aExact = (hasToneNum ? a._numCompact === qNumCompact : a._flat === qFlat) ? 0 : 1;
        const bExact = (hasToneNum ? b._numCompact === qNumCompact : b._flat === qFlat) ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
        const aStart = (hasToneNum ? a._numCompact.startsWith(qNumCompact) : a._flat.startsWith(qFlat)) ? 0 : 1;
        const bStart = (hasToneNum ? b._numCompact.startsWith(qNumCompact) : b._flat.startsWith(qFlat)) ? 0 : 1;
        if (aStart !== bStart) return aStart - bStart;
        return a._flat.length - b._flat.length || a._tone - b._tone;
      });
    }
    return list;
  }

  function renderResultsOnly() {
    const list = filterWords();
    const box = $('#pyDictResults', app);
    const countEl = $('#pyDictCount', app);
    const homoBox = $('#pyHomoBar', app);
    if (!box) return;

    if (countEl) {
      countEl.textContent = `Tìm thấy ${list.length.toLocaleString('vi-VN')} từ${list.length > limit ? ` (đang hiện ${limit} từ đầu)` : ''}`;
    }

    // Show tone-grouped homophone bar when searching a clean Pinyin syllable (e.g. "ma", "shi", "yi", "hao")
    const qFlat = stripPinyin(query.trim());
    if (qFlat && /^[a-z]{1,6}$/.test(query.trim().toLowerCase())) {
      const exactSame = pool.filter((w) => w._flat === qFlat);
      if (exactSame.length >= 2) {
        const byTone = { 1: [], 2: [], 3: [], 4: [], 0: [] };
        exactSame.forEach((w) => (byTone[w._tone] = byTone[w._tone] || []).push(w));
        homoBox.hidden = false;
        homoBox.innerHTML = `
          <div style="font-size:12.5px;font-weight:700;margin-bottom:8px;color:var(--muted-fg)">
            🎯 Nhóm đồng âm Pinyin “<b>${esc(qFlat)}</b>” theo 4 thanh điệu (bấm để nghe so sánh):
          </div>
          <div class="row" style="gap:8px">
            ${[1, 2, 3, 4, 0]
              .filter((t) => byTone[t].length)
              .map((t) => {
                const sample = byTone[t].slice(0, 4);
                return `<div class="card" style="padding:8px 12px;display:flex;align-items:center;gap:8px">
                  <span class="tone-badge tone-t${t}">${t === 0 ? 'Nhẹ' : 'Thanh ' + t}</span>
                  <div class="row" style="gap:6px">
                    ${sample
                      .map(
                        (w) => `<button class="chip sm" data-say="${esc(w.hz)}" title="${esc(w.vi)}"><span class="han" style="font-size:17px">${esc(w.hz)}</span> <span class="tone-t${t}">${esc(w._cleanPy)}</span></button>`
                      )
                      .join('')}
                  </div>
                </div>`;
              })
              .join('')}
          </div>`;
      } else {
        homoBox.hidden = true;
      }
    } else {
      homoBox.hidden = true;
    }

    if (!list.length) {
      box.innerHTML = `<div class="card" style="text-align:center;padding:32px">
        <h3>Không tìm thấy từ khớp với “${esc(query)}”</h3>
        <p class="mut">Thử gõ Pinyin không dấu (vd: <b>xuexi</b>, <b>pengyou</b>), Pinyin số thanh (vd: <b>shi4</b>, <b>ma3</b>) hoặc nghĩa tiếng Việt.</p>
      </div>`;
      return;
    }

    const slice = list.slice(0, limit);
    box.innerHTML = `
      <div class="py-dict-grid">
        ${slice
          .map((w) => {
            const inSrs = Boolean(S.srs[w.id]);
            const lvLabel =
              w.l === 'mine'
                ? '<span class="tag purple">Của tôi</span>'
                : String(w.l).startsWith('hsk30-')
                ? `<span class="tag ${w.lv <= 2 ? 'hsk' + w.lv : 'info'}">HSK ${w.lv}</span>`
                : w.l === 0
                ? '<span class="tag">Nhập môn</span>'
                : `<span class="tag hsk${w.l <= 13 ? 1 : 2}">Bài ${w.l}</span>`;
            return `
              <article class="card py-dict-card">
                <div class="row-between" style="align-items:flex-start;gap:10px">
                  <div style="min-width:0;flex:1">
                    <div class="row" style="gap:6px;margin-bottom:4px">
                      <span class="tone-py" style="font-size:21px;font-weight:800">${renderTonePinyin(w._cleanPy)}</span>
                      <span class="py-num-pill">${esc(w._numPy)}</span>
                      ${lvLabel}
                    </div>
                    <div class="row" style="gap:8px;align-items:baseline">
                      <span class="han" style="font-size:30px;line-height:1.15">${esc(w.hz)}</span>
                      ${w.tr ? `<span class="mut" style="font-size:15px">(${esc(w.tr)})</span>` : ''}
                      ${w.hv ? `<span class="hv">Hán Việt: ${esc(w.hv)}</span>` : ''}
                    </div>
                  </div>
                  <div class="row" style="gap:5px;flex:none">
                    ${sayBtn(w.hz, '', false)}
                    <button class="icon-btn sm" data-say="${esc(w.hz)}" data-rate="0.6" title="Nghe chậm 0.6x">🐢</button>
                  </div>
                </div>

                <div style="font-weight:700;font-size:15px;margin-top:6px">${esc(w.vi)}</div>

                <div class="row-between" style="margin-top:10px;padding-top:8px;border-top:1px dashed var(--border)">
                  <div class="row" style="gap:5px">
                    ${(w.rad || []).slice(0, 3).map((r) => `<span class="tag" style="font-size:11.5px">Bộ ${esc(r)}</span>`).join('')}
                  </div>
                  <div class="row" style="gap:6px">
                    <button class="btn sm ${inSrs ? '' : 'pri'}" data-padd="${esc(w.id)}" ${inSrs ? 'disabled' : ''}>
                      ${inSrs ? '✓ SRS' : '+ Lưu SRS'}
                    </button>
                  </div>
                </div>
              </article>`;
          })
          .join('')}
      </div>
      ${
        list.length > limit
          ? `<div style="text-align:center;margin-top:16px"><button class="btn" id="pyLoadMore">Xem thêm ${Math.min(60, list.length - limit)} từ nữa</button></div>`
          : ''
      }
    `;

    $$('[data-padd]', box).forEach((b) => {
      b.onclick = () => {
        const added = srsAdd([b.dataset.padd]);
        if (added) {
          sfx.ok();
          toast('Đã thêm vào kho Flashcard SRS!');
          b.disabled = true;
          b.textContent = '✓ SRS';
        }
      };
    });

    const more = $('#pyLoadMore', box);
    if (more) {
      more.onclick = () => {
        limit += 60;
        renderResultsOnly();
      };
    }
  }

  function drawShell() {
    app.innerHTML = `
      <div class="page-head">
        <div>
          <h1>🔤 Từ điển Pinyin (${pool.length.toLocaleString('vi-VN')} từ HSK 1–4)</h1>
          <p class="mut">Tra cứu chuẩn theo <b>Pinyin không dấu</b> (<code>xuexi</code>), <b>Pinyin kèm số thanh</b> (<code>ma1</code>, <code>ma3</code>, <code>shi4</code>), bảng chữ cái <b>A–Z</b> hoặc lọc theo <b>4 thanh điệu</b> (tô màu từng thanh).</p>
        </div>
        <div class="tone-legend" style="font-size:13px">
          <i class="tone-t1">Thanh 1 (ā)</i>
          <i class="tone-t2">Thanh 2 (á)</i>
          <i class="tone-t3">Thanh 3 (ǎ)</i>
          <i class="tone-t4">Thanh 4 (à)</i>
          <i class="tone-t0">Nhẹ</i>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px">
        <div class="row" style="gap:10px;margin-bottom:12px">
          <input type="search" id="pySearchIn" value="${esc(query)}"
            placeholder="Nhập Pinyin không dấu (nihao, shi), số thanh (ma3, shi4), chữ Hán hoặc nghĩa Việt…"
            autocomplete="off" style="flex:1;min-width:240px;font-size:16.5px;padding:12px 14px">
          <div class="row" style="gap:6px">
            <button class="chip sm" data-qex="ma">vd: ma</button>
            <button class="chip sm" data-qex="shi4">vd: shi4</button>
            <button class="chip sm" data-qex="xuexi">vd: xuexi</button>
          </div>
        </div>

        <div class="alpha-bar" aria-label="Duyệt theo chữ cái đầu Pinyin">
          <button class="alpha-btn ${letter === '' ? 'on' : ''}" data-let="">Tất cả</button>
          ${PY_LETTERS.map((L) => `<button class="alpha-btn ${letter === L ? 'on' : ''}" data-let="${L}">${L}</button>`).join('')}
        </div>

        <div class="row-between" style="margin-top:12px;gap:8px">
          <div class="row" style="gap:6px">
            <button class="chip sm ${toneFilter === 'all' ? 'on' : ''}" data-tf="all">Mọi thanh</button>
            <button class="chip sm ${toneFilter === '1' ? 'on' : ''}" data-tf="1"><span class="tone-t1">●</span> Thanh 1 (ā)</button>
            <button class="chip sm ${toneFilter === '2' ? 'on' : ''}" data-tf="2"><span class="tone-t2">●</span> Thanh 2 (á)</button>
            <button class="chip sm ${toneFilter === '3' ? 'on' : ''}" data-tf="3"><span class="tone-t3">●</span> Thanh 3 (ǎ)</button>
            <button class="chip sm ${toneFilter === '4' ? 'on' : ''}" data-tf="4"><span class="tone-t4">●</span> Thanh 4 (à)</button>
            <button class="chip sm ${toneFilter === '0' ? 'on' : ''}" data-tf="0"><span class="tone-t0">●</span> Nhẹ</button>
          </div>

          <div class="row" style="gap:6px">
            <button class="chip sm ${lvFilter === 'all' ? 'on' : ''}" data-dlv="all">Tất cả cấp</button>
            <button class="chip sm ${lvFilter === '1' ? 'on' : ''}" data-dlv="1">HSK 1</button>
            <button class="chip sm ${lvFilter === '2' ? 'on' : ''}" data-dlv="2">HSK 2</button>
            <button class="chip sm ${lvFilter === '3' ? 'on' : ''}" data-dlv="3">HSK 3</button>
            <button class="chip sm ${lvFilter === '4' ? 'on' : ''}" data-dlv="4">HSK 4</button>
          </div>
        </div>
      </div>

      <div id="pyHomoBar" class="card" style="margin-bottom:14px;background:var(--bg-subtle)" hidden></div>

      <div class="row-between" style="margin-bottom:10px">
        <span id="pyDictCount" class="mut" style="font-size:13.5px;font-weight:600"></span>
      </div>

      <div id="pyDictResults"></div>
    `;

    const inp = $('#pySearchIn', app);
    inp.oninput = () => {
      query = inp.value;
      limit = 60;
      renderResultsOnly();
    };
    setTimeout(() => inp.focus(), 30);

    $$('[data-qex]', app).forEach((b) => {
      b.onclick = () => {
        query = b.dataset.qex;
        letter = '';
        toneFilter = 'all';
        inp.value = query;
        limit = 60;
        drawShell();
      };
    });

    $$('[data-let]', app).forEach((b) => {
      b.onclick = () => {
        letter = b.dataset.let;
        limit = 60;
        drawShell();
      };
    });

    $$('[data-tf]', app).forEach((b) => {
      b.onclick = () => {
        toneFilter = b.dataset.tf;
        limit = 60;
        drawShell();
      };
    });

    $$('[data-dlv]', app).forEach((b) => {
      b.onclick = () => {
        lvFilter = b.dataset.dlv;
        limit = 60;
        drawShell();
      };
    });

    renderResultsOnly();
  }

  drawShell();
}
