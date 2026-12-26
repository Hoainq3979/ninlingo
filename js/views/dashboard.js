/* ==========================================================================
   Dashboard (Hôm nay) & 12-Week Roadmap (Lộ trình 23 bài)
   ========================================================================== */
import {
  S,
  dateKey,
  dueIds,
  getLesson,
  getStreak,
  getTodayTasks,
  getTodayXp,
  lessonPct,
  nextLesson,
} from '../state.js';
import { getRoadmapForLearner } from '../accounts.js';
import { esc, sayBtn } from '../ui.js';

function greetingVi() {
  const h = new Date().getHours();
  if (h < 11) return 'Chào buổi sáng';
  if (h < 14) return 'Chào buổi trưa';
  if (h < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

export function renderDashboard(app) {
  const activeLr = S.auth.learner;
  const activeRm = getRoadmapForLearner(activeLr);
  const nx = nextLesson();
  const nl =
    nx === null
      ? null
      : nx === 0
      ? { n: 0, zh: '发音', vi: 'Phát âm, thanh điệu & số đếm', href: '#pinyin' }
      : { ...getLesson(nx), href: `#bai-${nx}` };

  const due = dueIds().length;
  const learned = Object.values(S.srs).filter((c) => c.b >= 2).length;
  const rmLessons = activeRm.phases.flatMap((p) => p.lessons || []);
  const doneN = rmLessons.length
    ? rmLessons.filter((n) => S.prog.done[n]).length
    : Object.keys(S.prog.done).length;
  const totalL = rmLessons.length || S.lessons.length + 1;
  const phrasesDays = S.phrases.days || [];
  const phrasesDoneN = Object.keys(S.daily.phrasesDone || {}).length;
  const phrasesTotal = S.phrases.total || 300;
  const dailyPhrasesGoal = activeLr?.dailyPhrases || 10;
  const todayPhraseDay = phrasesDays.find((d) => d.items.some((it) => !S.daily.phrasesDone[it.id])) || phrasesDays[0];
  const todayPhraseCnt = todayPhraseDay ? todayPhraseDay.items.filter((it) => S.daily.phrasesDone[it.id]).length : 0;
  const streak = getStreak();
  const xp = getTodayXp();
  const goal = S.settings.dailyGoal || 100;
  const xpPct = Math.min(100, Math.round((100 * xp) / goal));
  const circ = 2 * Math.PI * 28;
  const dashOffset = circ * (1 - xpPct / 100);
  const tasks = getTodayTasks();

  // Last 7 days calendar & XP chart
  const dayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const weekDays = [];
  let maxXp = Math.max(goal, 50);
  for (let i = -6; i <= 0; i++) {
    const k = dateKey(i);
    const d = new Date(Date.now() + i * 864e5);
    const v = S.daily.xpByDay[k] || 0;
    const studied = Boolean(S.prog.days[k] || v > 0);
    if (v > maxXp) maxXp = v;
    weekDays.push({ k, lbl: dayNames[d.getDay()], xp: v, studied, today: i === 0 });
  }

  const dailySteps = [
    {
      num: 1,
      done: Boolean(tasks.srs),
      title: 'Ôn thẻ từ vựng (SRS)',
      desc: due > 0 ? `Có ${due} thẻ đang đến hạn hôm nay.` : 'Ôn nhanh 10 thẻ HSK 1–4 để giữ trí nhớ dài hạn.',
      cta: due > 0 ? `Ôn ${due} thẻ` : 'Mở thẻ ôn',
      href: '#tu-vung',
    },
    {
      num: 2,
      done: Boolean(tasks.phrases || todayPhraseCnt === 10),
      title: todayPhraseDay ? `10 Mẫu câu Ngày ${todayPhraseDay.day}` : '10 Mẫu câu mỗi ngày',
      desc: todayPhraseDay ? `${todayPhraseDay.topic} (${todayPhraseCnt}/10 câu đã thuộc).` : 'Học 10 câu giao tiếp thực chiến mỗi ngày.',
      cta: 'Học 10 câu ngay',
      href: '#mau-cau',
    },
    {
      num: 3,
      done: Boolean(tasks.listen || tasks.speak),
      title: 'Nghe chép & Nhại phát âm',
      desc: 'Rèn phản xạ nghe bản xứ (Dictation) và chuẩn hóa 4 thanh điệu (Shadowing).',
      cta: 'Luyện nghe nói',
      href: '#luyen-nghe',
    },
    {
      num: 4,
      done: Boolean(tasks.lesson || tasks.write || tasks.game || tasks.story),
      title: nl ? (nl.n === 0 ? 'Học Pinyin & Game 5p' : `Bài ${nl.n}: ${nl.zh} / Game`) : 'Viết dịch & Game 5 phút',
      desc: 'Học tiếp giáo trình HSK, tập viết chữ Hán hoặc chơi 6 trò chơi nhớ từ.',
      cta: nl ? 'Học tiếp bài' : 'Vào luyện ngay',
      href: nl ? nl.href : '#tro-choi',
    },
  ];

  const skills = [
    { ico: '💬', bg: 'var(--primary-soft)', title: 'Mẫu câu 10 câu/ngày (300 câu)', desc: '30 chủ đề thực chiến x 10 câu/ngày: nghe lặp, flashcard, nghe chép và kiểm tra.', href: '#mau-cau' },
    { ico: '🎧', bg: 'var(--info-soft)', title: 'Luyện nghe (Dictation)', desc: 'Nghe câu bản xứ và gõ lại bằng Pinyin hoặc chữ Hán, chấm từng ký tự.', href: '#luyen-nghe' },
    { ico: '🎙️', bg: 'var(--primary-soft)', title: 'Shadowing Studio (Nhại giọng)', desc: 'Pinyin tô màu 4 thanh, tự động nhại rảnh tay, ghi âm sóng âm & so sánh A/B với mẫu.', href: '#luyen-noi' },
    { ico: '🔤', bg: 'var(--info-soft)', title: 'Từ điển Pinyin (3.200+ từ A–Z)', desc: 'Tra theo Pinyin không dấu/số thanh (ma3, shi4), duyệt A–Z và so sánh từ đồng âm 4 thanh.', href: '#tu-dien' },
    { ico: '🃏', bg: 'var(--secondary-soft)', title: 'Từ vựng HSK 3.0 (3.600+ từ)', desc: 'Trọn bộ HSK 1–4 chuẩn 3.0 + 518 từ lớp học kèm Hán Việt, bộ thủ và SRS.', href: '#tu-vung' },
    { ico: '📘', bg: 'var(--success-soft)', title: 'Ngữ pháp HSK 1–3 (105 điểm)', desc: 'Tổng hợp toàn bộ mẫu câu HSK 1–3 có công thức, ví dụ đọc to và đánh dấu.', href: '#ngu-phap' },
    { ico: '✍️', bg: 'var(--purple-soft)', title: 'Viết & Dịch + Tập viết Hán', desc: 'Dịch câu Việt → Trung chấm tức thì + bảng ô chữ điền (田字格) tập viết nét.', href: '#viet-dich' },
    { ico: '📝', bg: 'var(--primary-soft)', title: 'Luyện thi thử HSK 1–3', desc: 'Đề thi bấm giờ đầy đủ 3 phần Nghe – Đọc – Viết, chấm điểm & giải thích ngay.', href: '#luyen-thi' },
    { ico: '📖', bg: 'var(--secondary-soft)', title: 'Truyện đọc phân cấp', desc: '10 câu chuyện HSK1–2 có âm thanh, ẩn/hiện Pinyin và chạm từ tra ngay.', href: '#truyen' },
    { ico: '🎮', bg: 'var(--success-soft)', title: '6 Trò chơi tiếng Trung', desc: 'Luyện Gõ, Mưa Từ Vựng, Ong Chính Tả, Đoán Từ Wordle, Đấu trường & Nối từ.', href: '#tro-choi' },
  ];

  const mistakes = S.daily.mistakes.slice(0, 5);

  app.innerHTML = `
    <section class="hero-banner">
      <div>
        <div class="row" style="gap:8px;margin-bottom:8px">
          <span class="tag" style="background:rgba(255,255,255,0.2);color:#fff">${esc(activeRm.shortName)}</span>
          <span class="tag" style="background:rgba(255,255,255,0.2);color:#fff">${doneN}/${totalL} bài</span>
          ${activeLr ? `<a class="tag" href="#tai-khoan" style="background:rgba(255,255,255,0.28);color:#fff;text-decoration:none">${esc(activeLr.avatar)} ${esc(activeLr.name)} · Đổi hồ sơ</a>` : `<a class="tag" href="#tai-khoan" style="background:rgba(255,255,255,0.28);color:#fff;text-decoration:none">🔐 Đăng nhập Google / Tạo người học</a>`}
        </div>
        <h1>${greetingVi()}${activeLr ? `, ${esc(activeLr.name)}` : ''}! Hôm nay học tiếng Trung nhé</h1>
        <p>${
          nl
            ? `Bài tiếp theo của anh: <b>${nl.n === 0 ? 'Tuần 1 · Phát âm' : `Bài ${nl.n} · ${esc(nl.zh)}`}</b> — ${esc(nl.vi)}. Kiên trì 30–60 phút mỗi ngày để nghe nói tự tin!`
            : 'Anh đã hoàn thành toàn bộ 23 bài HSK1–HSK2! Hãy duy trì ôn thẻ SRS, nghe chép và luyện thi thử mỗi ngày.'
        }</p>
        <div class="row">
          <a class="btn white lg" href="#mau-cau">💬 10 Mẫu câu hôm nay (${todayPhraseCnt}/10)</a>
          <a class="btn outline-w lg" href="#tu-vung">🃏 Ôn ${due} thẻ SRS</a>
          ${nl ? `<a class="btn outline-w" href="${nl.href}">▶ ${nl.n === 0 ? 'Phát âm' : 'Bài ' + nl.n}</a>` : ''}
        </div>
      </div>

      <div class="goal-card">
        <div class="goal-ring-row">
          <svg class="ring-svg" viewBox="0 0 68 68" aria-hidden="true">
            <circle class="ring-bg" cx="34" cy="34" r="28"></circle>
            <circle class="ring-fg" cx="34" cy="34" r="28" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}"></circle>
          </svg>
          <div style="flex:1">
            <div style="font-size:12px;font-weight:700;color:#57534e;text-transform:uppercase">Mục tiêu hôm nay</div>
            <div style="font-size:24px;font-weight:800;line-height:1.15;color:#c83c3c">${xp} / ${goal} XP</div>
            <div style="font-size:12.5px;color:#57534e">${xp >= goal ? '🎉 Đã hoàn thành mục tiêu ngày!' : `Còn ${goal - xp} XP để hoàn thành`}</div>
          </div>
        </div>
        <div class="week-dots" aria-label="Chuỗi 7 ngày gần đây">
          ${weekDays
            .map(
              (d) => `<div class="wdot ${d.studied ? 'done' : ''} ${d.today ? 'today' : ''}">
                <i>${d.studied ? '✓' : d.today ? '•' : ''}</i>
                <span>${d.lbl}</span>
              </div>`
            )
            .join('')}
        </div>
      </div>
    </section>

    <section class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-ico" style="background:var(--primary-soft)">🃏</div>
        <div><div class="kpi-val">${due}</div><div class="kpi-lbl">Thẻ cần ôn hôm nay</div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-ico" style="background:var(--success-soft)">✅</div>
        <div><div class="kpi-val">${learned}<small style="font-size:14px;color:var(--muted-fg)">/${S.vocab.length}</small></div><div class="kpi-lbl">Từ vựng đã thuộc</div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-ico" style="background:var(--secondary-soft)">🔥</div>
        <div><div class="kpi-val">${streak}</div><div class="kpi-lbl">Ngày học liên tiếp</div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-ico" style="background:var(--info-soft)">💬</div>
        <div><div class="kpi-val">${phrasesDoneN}<small style="font-size:14px;color:var(--muted-fg)">/${phrasesTotal}</small></div><div class="kpi-lbl">Mẫu câu đã thuộc</div></div>
      </div>
    </section>

    <div class="row-between" style="margin-bottom:10px">
      <h2 style="margin:0">Lộ trình 4 bước mỗi ngày</h2>
      <span class="mut" style="font-size:13px">Hoàn thành từng bước sẽ tự động tích xanh</span>
    </div>
    <section class="routine-grid">
      ${dailySteps
        .map(
          (st) => `
        <a class="step-card ${st.done ? 'done' : ''}" href="${st.href}">
          <div class="row-between">
            <span class="step-num">${st.done ? '✓' : st.num}</span>
            <span class="tag ${st.done ? 'hsk1' : ''}">${st.done ? 'Đã làm hôm nay' : 'Bước ' + st.num}</span>
          </div>
          <h3>${st.title}</h3>
          <p>${st.desc}</p>
          <span style="font-size:13px;font-weight:700;color:var(--primary)">${st.cta} →</span>
        </a>`
        )
        .join('')}
    </section>

    <div class="row-between" style="margin-bottom:10px">
      <h2 style="margin:0">Luyện toàn diện mọi kỹ năng</h2>
      <a href="#lo-trinh" class="btn sm">Xem trọn bộ 23 bài →</a>
    </div>
    <section class="skill-grid">
      ${skills
        .map(
          (sk) => `
        <a class="skill-tile" href="${sk.href}">
          <div class="skill-ico" style="background:${sk.bg}">${sk.ico}</div>
          <div>
            <h3>${sk.title}</h3>
            <p>${sk.desc}</p>
          </div>
        </a>`
        )
        .join('')}
    </section>

    <section style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px">
      <div class="card">
        <div class="row-between">
          <h3 style="margin:0">Hoạt động 7 ngày qua (XP)</h3>
          <span class="tag pri">Tổng tuần: ${weekDays.reduce((a, b) => a + b.xp, 0)} XP</span>
        </div>
        <div class="chart-bars">
          ${weekDays
            .map((d) => {
              const h = Math.max(4, Math.round((100 * d.xp) / maxXp));
              return `<div class="cbar-col ${d.today ? 'today' : ''}">
                <span class="cbar-val">${d.xp || ''}</span>
                <div class="cbar-track"><div class="cbar-fill" style="height:${d.xp ? h : 0}%"></div></div>
                <span class="cbar-lbl">${d.lbl}</span>
              </div>`;
            })
            .join('')}
        </div>
      </div>

      <div class="card">
        <div class="row-between" style="margin-bottom:10px">
          <h3 style="margin:0">Kho lỗi sai gần đây (${S.daily.mistakes.length})</h3>
          ${S.daily.mistakes.length ? '<a class="btn sm pri" href="#luyen-nghe">Ôn lỗi sai</a>' : ''}
        </div>
        ${
          mistakes.length
            ? `<div class="stack-v" style="gap:8px">
                ${mistakes
                  .map(
                    (m) => `<div class="row-between" style="padding:8px 10px;border-radius:10px;background:var(--muted)">
                      <div style="min-width:0;flex:1">
                        <div class="han" style="font-size:17px">${esc(m.zh)}</div>
                        <div class="mut" style="font-size:12.5px">${esc(m.py)} · ${esc(m.vi)}</div>
                      </div>
                      ${sayBtn(m.zh, '', true)}
                    </div>`
                  )
                  .join('')}
              </div>`
            : `<p class="mut" style="padding:20px 0;text-align:center">Chưa có câu sai nào. Khi luyện nghe chép hoặc dịch câu, những câu cần chú ý sẽ tự động lưu tại đây để anh ôn lại!</p>`
        }
      </div>
    </section>
  `;
}

export function renderRoadmap(app) {
  const activeLr = S.auth.learner;
  const activeRm = getRoadmapForLearner(activeLr);
  const nx = nextLesson();
  const rmLessons = activeRm.phases.flatMap((p) => p.lessons || []);
  const doneN = rmLessons.length
    ? rmLessons.filter((n) => S.prog.done[n]).length
    : Object.keys(S.prog.done).length;
  const total = rmLessons.length || S.lessons.length + 1;
  const overallPct = Math.round((100 * doneN) / Math.max(1, total));

  app.innerHTML = `
    <div class="page-head">
      <div>
        <div class="row" style="gap:8px;margin-bottom:4px">
          ${activeLr ? `<span class="tag pri">${esc(activeLr.avatar)} Hồ sơ: ${esc(activeLr.name)}</span>` : ''}
          <span class="tag hsk1">${esc(activeRm.badge)} · ${esc(activeRm.weeks)}</span>
        </div>
        <h1>${esc(activeRm.title)}</h1>
        <p class="mut">${esc(activeRm.desc)}</p>
      </div>
      <div class="row" style="gap:12px">
        <div style="min-width:200px">
          <div class="row-between" style="font-size:13px;font-weight:700;margin-bottom:5px">
            <span>Tiến độ lộ trình</span>
            <span style="color:var(--primary)">${doneN}/${total} bài (${overallPct}%)</span>
          </div>
          <div class="pbar ok"><i style="width:${overallPct}%"></i></div>
        </div>
        <a class="btn sm" href="#tai-khoan">✏️ Đổi lộ trình / Hồ sơ</a>
      </div>
    </div>

    ${(activeRm.phases || [])
      .map(
        (ph) => `
      <section class="phase-block">
        <div class="phase-head">
          <h2 style="margin:0">${esc(ph.name)}</h2>
          <span class="tag pri">${esc(ph.weeks)}</span>
        </div>
        <p class="mut">${esc(ph.note)}</p>
        ${
          ph.lessons.length
            ? `<div class="lgrid">
                ${ph.lessons
                  .map((n) => {
                    const l = n === 0 ? { zh: '发音', vi: 'Phát âm, thanh điệu & số đếm', lv: 0 } : getLesson(n);
                    const pct = lessonPct(n);
                    const isDone = Boolean(S.prog.done[n]);
                    const isCur = n === nx;
                    const qBest = S.prog.quiz[n];
                    return `
                      <a class="lcard ${isDone ? 'done' : ''} ${isCur ? 'cur' : ''}" href="${n === 0 ? '#pinyin' : '#bai-' + n}">
                        <span class="lnum">${isDone ? '✓' : n}</span>
                        <div style="flex:1;min-width:0">
                          <div class="row-between" style="gap:4px">
                            <span class="han">${esc(l.zh)}</span>
                            ${qBest ? `<span class="tag hsk1" style="font-size:10.5px">${qBest}%</span>` : ''}
                          </div>
                          <small>${esc(l.vi)}</small>
                          <div class="pbar ok" style="height:5px;margin-top:6px"><i style="width:${pct}%"></i></div>
                        </div>
                      </a>`;
                  })
                  .join('')}
              </div>`
            : `<div class="row">
                <a class="btn pri" href="#luyen-thi">📝 Làm đề thi thử HSK 1–2</a>
                <a class="btn" href="#nghe-mp3">📻 Luyện nghe 129 MP3</a>
                <a class="btn" href="#tu-vung">🃏 Ôn toàn bộ thẻ SRS</a>
              </div>`
        }
      </section>`
      )
      .join('')}
  `;
}
