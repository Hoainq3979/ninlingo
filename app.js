{
/* ===== Học tiếng Trung cấp tốc — app chính =====
   Dữ liệu: data/lessons.json, data/vocab.json, data/audio.json (tạo bằng tools/build_all.py)
   Tiến độ: localStorage + đồng bộ tài khoản (db riêng tư của người dùng) khi có. */
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const app=$('#app');
const SPK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>';
const DAY=864e5, now=()=>Date.now();
const todayKey=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const strip=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/ü/g,'v').toLowerCase().replace(/[^a-z0-9一-鿿]/g,'');
const vstrip=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/Đ/g,'d').toLowerCase();
function toast(t){const d=document.createElement('div');d.className='toast';d.textContent=t;document.body.append(d);setTimeout(()=>d.remove(),2200)}

/* ---------- Data ---------- */
const S={lessons:[],vocab:[],audio:[],roadmap:{},byL:{},byId:{},
  prog:{done:{},quiz:{},started:{},days:{}},srs:{},custom:[]};
const LS={get(k,d){try{const v=localStorage.getItem('zh.'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem('zh.'+k,JSON.stringify(v))}catch(e){}}};
const LOCAL_SET=LS.get('settings',{rate:.85,dir:'hz'});

/* ---------- Speech ---------- */
let zhVoice=null, tts=null;
function pickVoice(){try{const vs=speechSynthesis.getVoices();zhVoice=vs.find(v=>/zh[-_]CN/i.test(v.lang))||vs.find(v=>/^zh/i.test(v.lang))||null}catch(e){}}
try{pickVoice();speechSynthesis.onvoiceschanged=pickVoice}catch(e){}
async function say(text,rate){
  text=String(text).replace(/[（(].*?[)）]/g,'').replace(/[…/]/g,' ');
  rate=rate||LOCAL_SET.rate;
  if(zhVoice){try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.voice=zhVoice;u.lang=zhVoice.lang;u.rate=rate;speechSynthesis.speak(u);return}catch(e){}}
  if(tts){try{await tts.speak(text,{language:'zh-CN',rate:Math.max(.7,rate)});return}catch(e){if(e&&e.code==='not_granted')tts=null}}
  toast('Thiết bị chưa có giọng đọc tiếng Trung')
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-say]');if(b){e.preventDefault();e.stopPropagation();say(b.dataset.say)}});
const sayBtn=(t,label)=>`<button class="say" data-say="${esc(t)}" aria-label="Nghe ${esc(label||t)}" title="Nghe">${SPK}</button>`;

/* ---------- Progress & SRS ---------- */
const BOX=[0,1,2,4,7,15,30,60];
function srsAdd(ids){let n=0;for(const id of ids){if(!S.srs[id]){S.srs[id]={b:0,d:now(),u:now()};n++}}if(n)save();return n}
function srsGrade(id,g){const c=S.srs[id]||{b:0};let b=c.b;
  if(g===0){b=0;c.d=now()+10*60e3}else if(g===1){b=Math.max(1,b);c.d=now()+DAY}else{b=Math.min(BOX.length-1,b+1);c.d=now()+BOX[b]*DAY}
  c.b=b;c.u=now();S.srs[id]=c;markDay();save()}
const dueIds=()=>Object.keys(S.srs).filter(id=>S.srs[id].d<=now()&&S.byId[id]);
function markDay(){S.prog.days[todayKey()]=1}
function streak(){let n=0;const d=new Date();for(;;){const k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');if(S.prog.days[k]){n++;d.setDate(d.getDate()-1)}else{if(n===0&&d.toDateString()===new Date().toDateString()){d.setDate(d.getDate()-1);continue}break}}return n}
let saveT=null;
function save(){LS.set('prog',S.prog);LS.set('srs',S.srs);LS.set('custom',S.custom);updateBadge();clearTimeout(saveT);saveT=setTimeout(pushRemote,1500)}
function updateBadge(){const n=dueIds().length,b=$('#dueBadge');b.hidden=!n;b.textContent=n}

/* ---------- Sync (tài khoản) ---------- */
let DB=null, UID=null, remoteReady=false;
function mergeProg(a,b){const r={done:{...a.done},quiz:{...a.quiz},started:{...a.started},days:{...a.days,...(b.days||{})},heard:{...(a.heard||{}),...(b.heard||{})}};
  for(const[k,v]of Object.entries(b.done||{}))r.done[k]=r.done[k]?Math.min(r.done[k],v):v;
  for(const[k,v]of Object.entries(b.started||{}))r.started[k]=r.started[k]?Math.min(r.started[k],v):v;
  for(const[k,v]of Object.entries(b.quiz||{}))r.quiz[k]=Math.max(r.quiz[k]||0,v);return r}
function mergeSrs(a,b){const r={...a};for(const[k,v]of Object.entries(b||{}))if(!r[k]||(v.u||0)>(r[k].u||0))r[k]=v;return r}
function mergeCustom(a,b){const m=new Map(a.map(x=>[x.id,x]));for(const x of b||[])if(!m.has(x.id)||(x.u||0)>(m.get(x.id).u||0))m.set(x.id,x);return [...m.values()]}
async function startSync(){
  try{
    if(!window.claude||!claude.use)return;
    claude.use('tts').then(t=>{tts=t}).catch(()=>{});
    const [db,user]=await Promise.all([claude.use('db'),claude.use('user')]);
    if(!db||!user)return;
    UID=await user.id(); if(!UID)return; DB=db;
    const timer=setTimeout(()=>{},10000);
    const snap=await DB.doc(`data/users/${UID}/state`).get();
    clearTimeout(timer);
    if(snap.exists){const r=snap.data()||{};
      S.prog=mergeProg(S.prog,r.prog||{});S.srs=mergeSrs(S.srs,r.srs||{});S.custom=mergeCustom(S.custom,r.custom||[]);
      applyCustom();LS.set('prog',S.prog);LS.set('srs',S.srs);LS.set('custom',S.custom)}
    remoteReady=true;$('#syncNote').textContent='Tiến độ được đồng bộ theo tài khoản Claude của anh trên mọi thiết bị.';
    pushRemote();route();
  }catch(e){console.warn('sync',e)}
}
let pushing=false,again=false;
async function pushRemote(){if(!DB||!remoteReady)return;if(pushing){again=true;return}pushing=true;
  try{await DB.doc(`data/users/${UID}/state`).set({prog:S.prog,srs:S.srs,custom:S.custom,at:now()})}catch(e){console.warn('push',e)}
  pushing=false;if(again){again=false;pushRemote()}}

/* ---------- Custom vocab ---------- */
function applyCustom(){S.vocab=S.vocab.filter(v=>!v.mine);for(const c of S.custom){if(!c.del)S.vocab.push({...c,l:'mine',mine:1,ex:c.ex||[],rad:[]})}index()}
function index(){S.byL={};S.byId={};for(const v of S.vocab){(S.byL[v.l]=S.byL[v.l]||[]).push(v);S.byId[v.id]=v}}

/* ---------- Helpers ---------- */
const L=n=>S.lessons.find(x=>x.n===n);
const lessonWords=n=>S.byL[n]||[];
function nextLesson(){for(const ph of S.roadmap.phases)for(const n of ph.lessons)if(!S.prog.done[n])return n;return null}
function lessonPct(n){const ws=lessonWords(n);if(!ws.length)return S.prog.done[n]?100:0;const k=ws.filter(w=>S.srs[w.id]&&S.srs[w.id].b>=2).length;return Math.round(100*k/ws.length)}
function lname(n){if(n===0)return{zh:'发音',vi:'Phát âm & số đếm'};if(n==='mine')return{zh:'我的',vi:'Từ của tôi'};const l=L(n);return l||{zh:'',vi:''}}

/* ---------- Views ---------- */
function vHome(){
  const nx=nextLesson(), due=dueIds().length, learned=Object.values(S.srs).filter(c=>c.b>=2).length;
  const doneN=Object.keys(S.prog.done).length, total=S.lessons.length+1;
  const nl=nx===null?null:(nx===0?{n:0,zh:'发音',vi:'Phát âm, thanh điệu, số đếm'}:L(nx));
  const phases=S.roadmap.phases.map(ph=>`<section class="phase"><header><h2>${esc(ph.name)}</h2><span>${esc(ph.weeks)}</span></header><p class="mut">${esc(ph.note)}</p>
   ${ph.lessons.length?`<div class="lgrid">${ph.lessons.map(n=>{const l=n===0?{zh:'发音',vi:'Phát âm & số đếm'}:L(n);const pct=lessonPct(n);
     return `<a class="lcard ${S.prog.done[n]?'done':''} ${n===nx?'cur':''}" href="${n===0?'#phat-am':'#bai-'+n}"><span class="lnum">${S.prog.done[n]?'✓':n}</span><span style="flex:1;min-width:0"><span class="han">${esc(l.zh)}</span><small>${esc(l.vi)}</small><span class="meter"><i style="width:${pct}%"></i></span></span></a>`}).join('')}</div>`:
   `<div class="row"><a class="btn" href="#kiem-tra">Làm kiểm tra tổng</a><a class="btn" href="#nghe">Luyện nghe MP3</a><a class="btn" href="#on-tap">Ôn toàn bộ thẻ</a></div>`}</section>`).join('');
  app.innerHTML=`<section class="hero"><div><div class="big">汉语</div><h1>Học tiếng Trung cấp tốc</h1>
   <p>Lộ trình 12 tuần cho người mới bắt đầu: phát âm → HSK1 (bài 1–13) → HSK2 (bài 14–23). Mỗi bài có từ vựng, ngữ pháp, hội thoại, luyện tập và được đưa vào thẻ ôn ngắt quãng.</p>
   <div class="row">${nl?`<a class="btn pri" href="${nl.n===0?'#phat-am':'#bai-'+nl.n}">Học tiếp</a>`:''}<a class="btn" style="background:transparent;color:#fff" href="#on-tap">Ôn ${due} thẻ</a></div></div>
   <div class="today"><h3>Hôm nay</h3>
    <div class="stats"><div class="stat"><b>${due}</b><span>thẻ cần ôn</span></div><div class="stat"><b>${learned}</b><span>từ đã thuộc</span></div><div class="stat"><b>${doneN}/${total}</b><span>bài xong</span></div><div class="stat"><b>${streak()}</b><span>ngày liên tiếp</span></div></div>
    ${nl?`<a class="next" href="${nl.n===0?'#phat-am':'#bai-'+nl.n}" style="text-decoration:none"><span class="han">${esc(nl.zh)}</span><span><small style="color:#6b5f62">Bài tiếp theo · ${nl.n===0?'Tuần 1':'Bài '+nl.n}</small><br><b>${esc(nl.vi)}</b></span></a>`:'<p><b>Đã hoàn thành lộ trình!</b> Hãy ôn tập đều đặn mỗi ngày.</p>'}
    <div><b style="font-size:14px">Mỗi ngày 60 phút</b><div class="routine" style="grid-template-columns:minmax(0,1fr)">${S.roadmap.daily.map(([t,d])=>`<div style="padding:4px 10px;font-size:14px"><b style="display:inline">${esc(t)}</b> · ${esc(d)}</div>`).join('')}</div></div>
   </div></section>
   <h2>${esc(S.roadmap.title)}</h2>${phases}`;
}

function vLesson(n,tab){
  const l=L(n); if(!l){app.innerHTML='<p>Không tìm thấy bài.</p>';return}
  tab=tab||'tu';
  const ws=lessonWords(n), inSrs=ws.filter(w=>S.srs[w.id]).length;
  app.innerHTML=`<div class="lhead"><div class="badge"><span>BÀI<b>${n}</b>${l.lv===1?'HSK1':'HSK2'}</span></div>
    <div><h1>${esc(l.zh)} ${sayBtn(l.zh)}</h1><div class="py">${esc(l.py)}</div><div><b>${esc(l.vi)}</b></div><p class="mut" style="margin:4px 0 0">${esc(l.goal)} · Sách giao tiếp (khẩu ngữ I) trang ${l.gt}</p></div></div>
    <div class="row" style="margin-top:12px">
      <button class="btn ${inSrs<ws.length?'pri':''}" id="addSrs">${inSrs<ws.length?`Bắt đầu học: thêm ${ws.length-inSrs} từ vào ôn tập`:'✓ Đã có trong ôn tập'}</button>
      <button class="btn" id="markDone">${S.prog.done[n]?'✓ Đã học xong':'Đánh dấu học xong'}</button>
      ${n>1?`<a class="btn sm" href="#bai-${n-1}">← Bài ${n-1}</a>`:''}${n<23?`<a class="btn sm" href="#bai-${n+1}">Bài ${n+1} →</a>`:''}
    </div>
    <div class="tabs scroll" role="tablist">${[['tu','Từ vựng ('+ws.length+')'],['ngu-phap','Ngữ pháp'],['giao-tiep','Giao tiếp'],['luyen','Luyện tập']].map(([k,t])=>`<button role="tab" data-tab="${k}" class="${k===tab?'on':''}">${t}</button>`).join('')}</div>
    <div id="tabBody"></div>`;
  $('#addSrs').onclick=()=>{const k=srsAdd(ws.map(w=>w.id));if(!S.prog.started[n])S.prog.started[n]=now();save();toast(k?`Đã thêm ${k} từ vào ôn tập`:'Các từ đã có sẵn');vLesson(n,tab)};
  $('#markDone').onclick=()=>{if(S.prog.done[n])delete S.prog.done[n];else{S.prog.done[n]=now();srsAdd(ws.map(w=>w.id))}markDay();save();vLesson(n,tab)};
  $$('.tabs button').forEach(b=>b.onclick=()=>{$$('.tabs button').forEach(x=>x.classList.toggle('on',x===b));renderTab(n,b.dataset.tab)});
  renderTab(n,tab);
}
function wordCard(w){
  return `<article class="word"><div class="top"><div><div class="han">${esc(w.hz)}</div><div class="py">${esc(w.py)}</div></div>${sayBtn(w.hz)}</div>
   <div class="vi">${esc(w.vi)}</div>${w.hv?`<div class="hv">Hán Việt: ${esc(w.hv)}</div>`:''}
   ${(w.ex&&w.ex.length)||(w.rad&&w.rad.length)?`<details><summary>Ví dụ${w.rad&&w.rad.length?' · bộ thủ':''}</summary>
   ${(w.ex||[]).map(e=>`<div class="ex">${sayBtn(e[0])}<div><div class="zh">${esc(e[0])}</div><div class="p">${esc(e[1])}</div>${e[2]?`<div class="v">${esc(e[2])}</div>`:''}</div></div>`).join('')}
   ${w.rad&&w.rad.length?`<div class="rad">${w.rad.map(r=>`<span>${esc(r)}</span>`).join('')}</div>`:''}</details>`:''}</article>`;
}
function exLine(e){return `<div class="ex">${sayBtn(e[0])}<div><div class="zh">${esc(e[0])}</div><div class="p">${esc(e[1])}</div><div class="v">${esc(e[2])}</div></div></div>`}
function renderTab(n,tab){
  const l=L(n),body=$('#tabBody');
  if(tab==='tu'){body.innerHTML=`<div class="vgrid">${lessonWords(n).map(wordCard).join('')}</div>`}
  else if(tab==='ngu-phap'){body.innerHTML=l.gram.map((g,i)=>`<section class="gram"><h3>${i+1}. ${esc(g.t)}</h3><div class="pat">${esc(g.s)}</div><p>${esc(g.d)}</p>${g.ex.map(exLine).join('')}</section>`).join('')}
  else if(tab==='giao-tiep'){
    body.innerHTML=`<div class="toggles"><button class="chip" id="tPy">Ẩn pinyin</button><button class="chip" id="tVi">Ẩn nghĩa</button><button class="btn sm pri" id="playAll">▶ Nghe cả hội thoại</button></div>
    <div class="dlg" id="dlg">${l.dlg.map(d=>`<div class="line ${d[0]==='B'?'B':''}"><span class="who">${esc(d[0])}</span><div class="bubble ex" style="padding:10px 14px">${sayBtn(d[1])}<div><div class="zh">${esc(d[1])}</div><div class="p">${esc(d[2])}</div><div class="v">${esc(d[3])}</div></div></div></div>`).join('')}</div>
    <p class="note">Cách luyện: nghe từng câu → đọc to theo (nhại) 3 lần → ẩn pinyin rồi đọc lại → ẩn nghĩa và tự dịch.</p>${tracksBlock(n)}`;
    bindHeard(()=>renderTab(n,'giao-tiep'));
    $('#tPy').onclick=e=>{$('#dlg').classList.toggle('hide-py');e.target.classList.toggle('on')};
    $('#tVi').onclick=e=>{$('#dlg').classList.toggle('hide-vi');e.target.classList.toggle('on')};
    $('#playAll').onclick=()=>playSeq(l.dlg.map(d=>d[1]));
  }
  else if(tab==='luyen'){body.innerHTML='<div id="quizBox" class="panel"></div>';startQuiz($('#quizBox'),[n],10,n)}
}
let seqStop=0;
async function playSeq(lines){const my=++seqStop;for(const t of lines){if(my!==seqStop)return;await new Promise(res=>{
  if(zhVoice){try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.voice=zhVoice;u.lang=zhVoice.lang;u.rate=LOCAL_SET.rate;u.onend=()=>setTimeout(res,500);u.onerror=res;speechSynthesis.speak(u);return}catch(e){}}
  if(tts){tts.speak(t,{language:'zh-CN'}).then(()=>setTimeout(res,400),res);return}res()})}}

/* ---------- Quiz ---------- */
function buildQuestions(ls,count){
  const pool=ls.flatMap(n=>lessonWords(n)).filter(w=>w.vi&&w.hz);
  const all=S.vocab.filter(w=>w.vi&&w.hz);
  const sents=ls.flatMap(n=>{const l=L(n);if(!l)return[];return [...l.gram.flatMap(g=>g.ex),...l.dlg.map(d=>d.slice(1))]}).filter(e=>e[3]&&e[3].length>=3&&e[3].length<=9);
  const qs=[];const types=['mean','hz','listen','py','mean','hz','order'];
  const words=shuffle(pool);
  for(let i=0;qs.length<count&&i<count*3;i++){
    let t=types[i%types.length];
    if(t==='order'){if(!sents.length)t='mean';else{const s=sents[Math.floor(Math.random()*sents.length)];qs.push({t:'order',s});continue}}
    const w=words[i%words.length];if(!w)break;
    const others=shuffle((pool.length>=8?pool:all).filter(x=>x.hz!==w.hz&&x.vi!==w.vi)).slice(0,3);
    if(others.length<3)continue;
    qs.push({t,w,opts:shuffle([w,...others])});
  }
  return shuffle(qs).slice(0,count);
}
function startQuiz(box,ls,count,lessonKey){
  const qs=buildQuestions(ls,count);let i=0,score=0,wrong=[];
  if(!qs.length){box.innerHTML='<p class="mut">Chưa đủ dữ liệu để tạo bài kiểm tra.</p>';return}
  const next=()=>{
    if(i>=qs.length){const pct=Math.round(100*score/qs.length);
      if(lessonKey!=null){S.prog.quiz[lessonKey]=Math.max(S.prog.quiz[lessonKey]||0,pct);if(pct>=80&&typeof lessonKey==='number'&&!S.prog.done[lessonKey])S.prog.done[lessonKey]=now()}
      markDay();save();
      box.innerHTML=`<div class="qcard"><div class="result">${pct}%</div><p>Đúng ${score}/${qs.length} câu${pct>=80?' — đạt! Bài đã được đánh dấu hoàn thành.':' — cần đạt 80% để hoàn thành bài.'}</p>
       ${wrong.length?`<h3 style="text-align:left">Ôn lại các từ sai</h3><div class="vgrid" style="text-align:left">${wrong.map(wordCard).join('')}</div>`:''}
       <div class="row" style="justify-content:center;margin-top:14px"><button class="btn pri" id="again">Làm lại</button></div></div>`;
      $('#again',box).onclick=()=>startQuiz(box,ls,count,lessonKey);return}
    const q=qs[i];const head=`<div class="prog"><i style="width:${100*i/qs.length}%"></i></div><div class="mut" style="text-align:right;font-size:14px">Câu ${i+1}/${qs.length}</div>`;
    if(q.t==='order'){const s=q.s;let picked=[];const toks=shuffle(s[3].map((t,k)=>({t,k})));
      const draw=()=>{box.innerHTML=head+`<div class="qcard"><div class="qprompt">Sắp xếp thành câu đúng</div><p><b>${esc(s[2])}</b></p>
        <div class="tokens" id="ans">${picked.map((p,k)=>`<button class="tok" data-k="${k}">${esc(p.t)}</button>`).join('')||'<span class="mut" style="align-self:center">Chạm các từ bên dưới theo thứ tự</span>'}</div>
        <div class="tokens" style="border:0">${toks.filter(t=>!picked.includes(t)).map(t=>`<button class="tok" data-p="${t.k}">${esc(t.t)}</button>`).join('')}</div>
        <div class="row" style="justify-content:center;margin-top:12px"><button class="btn pri" id="chk" ${picked.length<toks.length?'disabled':''}>Kiểm tra</button></div></div>`;
        $$('[data-p]',box).forEach(b=>b.onclick=()=>{picked.push(toks.find(t=>t.k==b.dataset.p));draw()});
        $$('[data-k]',box).forEach(b=>b.onclick=()=>{picked.splice(+b.dataset.k,1);draw()});
        $('#chk',box).onclick=()=>{const ok=picked.map(p=>p.t).join('')===s[3].join('');if(ok)score++;say(s[0]);
          $('#ans',box).insertAdjacentHTML('afterend',`<p style="margin-top:10px" class="${ok?'':'bad'}"><b>${ok?'✓ Chính xác!':'✗ Đáp án:'}</b> <span class="han" style="font-size:20px">${esc(s[0])}</span><br><span class="py">${esc(s[1])}</span></p>`);
          $('#chk',box).outerHTML='<button class="btn pri" id="nx">Tiếp →</button>';$('#nx',box).onclick=()=>{i++;next()}}};
      draw();return}
    const w=q.w;let prompt='',main='',optTxt=o=>'',hzOpt=false;
    if(q.t==='mean'){prompt='Từ này nghĩa là gì?';main=`<div class="han">${esc(w.hz)}</div>${sayBtn(w.hz)}`;optTxt=o=>o.vi}
    if(q.t==='hz'){prompt='Chọn chữ Hán đúng';main=`<h2 style="margin:.2em 0">${esc(w.vi)}</h2>`;optTxt=o=>o.hz;hzOpt=true}
    if(q.t==='listen'){prompt='Nghe và chọn chữ đúng';main=`<button class="btn pri" data-say="${esc(w.hz)}" style="font-size:18px">${SPK} Nghe lại</button>`;optTxt=o=>o.hz;hzOpt=true}
    if(q.t==='py'){prompt='Chọn phiên âm đúng';main=`<div class="han">${esc(w.hz)}</div>`;optTxt=o=>o.py}
    box.innerHTML=head+`<div class="qcard"><div class="qprompt">${prompt}</div>${main}<div class="opts">${q.opts.map((o,k)=>`<button class="opt ${hzOpt?'hz':''}" data-k="${k}">${esc(optTxt(o))}</button>`).join('')}</div><div id="fb"></div></div>`;
    if(q.t==='listen')setTimeout(()=>say(w.hz),250);
    $$('.opt',box).forEach(b=>b.onclick=()=>{const o=q.opts[+b.dataset.k],ok=o===w;if(ok)score++;else wrong.push(w);
      $$('.opt',box).forEach((x,k)=>{x.disabled=true;if(q.opts[k]===w)x.classList.add('ok')});if(!ok)b.classList.add('bad');
      if(S.srs[w.id])srsGrade(w.id,ok?2:0);
      $('#fb',box).innerHTML=`<p style="margin-top:14px"><span class="han" style="font-size:26px">${esc(w.hz)}</span> <span class="py">${esc(w.py)}</span> — ${esc(w.vi)}</p><button class="btn pri" id="nx">Tiếp →</button>`;
      if(q.t!=='listen')say(w.hz);$('#nx',box).onclick=()=>{i++;next()};$('#nx',box).focus()});
  };
  next();
}
function vQuizHome(){
  const opts=[['hsk1','Toàn bộ HSK1 (bài 1–13)',[1,2,3,4,5,6,7,8,9,10,11,12,13]],['hsk2','Toàn bộ HSK2 (bài 14–23)',[14,15,16,17,18,19,20,21,22,23]],['all','Tổng hợp HSK1 + HSK2',S.lessons.map(l=>l.n)],
    ...S.lessons.map(l=>['b'+l.n,`Bài ${l.n} · ${l.zh} — ${l.vi}`,[l.n]])];
  if(S.custom.some(c=>!c.del))opts.push(['mine','Từ của tôi',['mine']]);
  app.innerHTML=`<h1>Kiểm tra</h1><p class="mut">Trắc nghiệm nghĩa, chữ Hán, nghe, pinyin và sắp xếp câu. Đạt từ 80% ở bài kiểm tra của từng bài sẽ tự đánh dấu hoàn thành.</p>
   <div class="form" style="max-width:680px"><label>Phạm vi<select id="qr">${opts.map(o=>`<option value="${o[0]}">${esc(o[1])}</option>`).join('')}</select></label>
   <label>Số câu<select id="qn"><option>10</option><option selected>20</option><option>30</option></select></label><button class="btn pri" id="qs">Bắt đầu</button></div><div id="quizBox" class="panel" style="margin-top:20px"></div>`;
  $('#qs').onclick=()=>{const o=opts.find(x=>x[0]===$('#qr').value);const key=o[2].length===1&&typeof o[2][0]==='number'?o[2][0]:o[0];startQuiz($('#quizBox'),o[2],+$('#qn').value,key)};
}

/* ---------- Review (SRS) ---------- */
function vReview(){
  let ids=shuffle(dueIds()).slice(0,40);
  const total=Object.keys(S.srs).length;
  const dirs={hz:'Hán → Việt',vi:'Việt → Hán',nghe:'Nghe → nghĩa'};
  const head=()=>`<h1>Ôn tập</h1><p class="mut">Thẻ ôn ngắt quãng: nhớ → lần sau ôn cách xa hơn (1, 2, 4, 7, 15, 30, 60 ngày); quên → ôn lại ngay. Có ${total} từ trong kho ôn, ${dueIds().length} thẻ đến hạn.</p>
    <div class="toggles">${Object.entries(dirs).map(([k,t])=>`<button class="chip ${LOCAL_SET.dir===k?'on':''}" data-dir="${k}">${t}</button>`).join('')}</div>`;
  if(!total){app.innerHTML=head()+`<div class="qcard panel"><p>Chưa có từ nào trong kho ôn.</p><p class="mut">Vào một bài học và bấm “Bắt đầu học” để thêm từ.</p><a class="btn pri" href="#bai-${nextLesson()||1}">Đến bài học</a></div>`;bindDir();return}
  if(!ids.length){app.innerHTML=head()+`<div class="qcard panel"><div class="result">✓</div><p>Hết thẻ đến hạn hôm nay. Giỏi lắm!</p><button class="btn" id="extra">Ôn thêm 20 thẻ ngẫu nhiên</button></div>`;bindDir();
    $('#extra').onclick=()=>{ids=shuffle(Object.keys(S.srs).filter(id=>S.byId[id])).slice(0,20);run()};return}
  run();
  function bindDir(){$$('[data-dir]').forEach(b=>b.onclick=()=>{LOCAL_SET.dir=b.dataset.dir;LS.set('settings',LOCAL_SET);vReview()})}
  function run(){let i=0;const step=()=>{
    if(i>=ids.length){app.innerHTML=head()+`<div class="qcard panel"><div class="result">✓</div><p>Xong lượt ôn ${ids.length} thẻ.</p><button class="btn pri" id="more">Tiếp tục</button></div>`;bindDir();$('#more').onclick=vReview;return}
    const w=S.byId[ids[i]];const d=LOCAL_SET.dir;let shown=false;
    const front=d==='vi'?`<h2 style="margin:0">${esc(w.vi)}</h2>`:d==='nghe'?`<button class="btn pri" data-say="${esc(w.hz)}">${SPK} Nghe</button>`:`<div class="han">${esc(w.hz)}</div>`;
    const back=`<div class="han">${esc(w.hz)}</div><div class="py" style="font-size:20px">${esc(w.py)}</div><div style="font-size:20px;font-weight:600">${esc(w.vi)}</div>${w.hv?`<div class="hv">${esc(w.hv)}</div>`:''}
      ${w.ex&&w.ex[0]?`<div class="ex" style="justify-content:center;text-align:left">${sayBtn(w.ex[0][0])}<div><div class="zh">${esc(w.ex[0][0])}</div><div class="p">${esc(w.ex[0][1])}</div><div class="v">${esc(w.ex[0][2])}</div></div></div>`:''}`;
    app.innerHTML=head()+`<div class="panel"><div class="prog"><i style="width:${100*i/ids.length}%"></i></div>
      <div class="qcard flip" id="card" tabindex="0">${front}<p class="mut">Chạm để lật thẻ</p></div><div id="gr"></div><p class="mut" style="text-align:center;font-size:13px">${lname(w.l).vi?('Bài '+(w.l==='mine'?'của tôi':w.l)+' · '):''}${i+1}/${ids.length}</p></div>`;bindDir();
    if(d==='nghe')setTimeout(()=>say(w.hz),200);
    const flip=()=>{if(shown)return;shown=true;$('#card').innerHTML=back;say(w.hz);
      $('#gr').innerHTML=`<div class="grade"><button class="btn" data-g="0">Quên<small>ôn lại ngay</small></button><button class="btn" data-g="1">Khó<small>ngày mai</small></button><button class="btn pri" data-g="2">Nhớ<small>${BOX[Math.min(BOX.length-1,(S.srs[w.id].b||0)+1)]} ngày</small></button></div>`;
      $$('[data-g]').forEach(b=>b.onclick=()=>{srsGrade(w.id,+b.dataset.g);if(+b.dataset.g===0)ids.push(w.id);i++;step()})};
    $('#card').onclick=e=>{if(!e.target.closest('[data-say]'))flip()};$('#card').onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();flip()}};
  };step()}
}

/* ---------- Pinyin ---------- */
const PIN={
 ini:[['Âm hai môi / môi răng','Hai môi chạm nhau rồi bật ra (b p m), môi dưới chạm răng trên (f).',[['b','玻'],['p','坡'],['m','摸'],['f','佛']]],
  ['Âm đầu lưỡi','Đầu lưỡi chạm lợi trên. d≈“t”, t bật hơi mạnh.',[['d','得'],['t','特'],['n','讷'],['l','勒']]],
  ['Âm cuống lưỡi','Cuống lưỡi nâng lên. g≈“c”, k bật hơi, h≈“h” nặng.',[['g','哥'],['k','科'],['h','喝']]],
  ['Âm mặt lưỡi','Miệng mở như cười, mặt lưỡi áp vòm trên. j≈“ch”, q bật hơi, x≈“x”.',[['j','基'],['q','欺'],['x','希']]],
  ['Âm cuộn lưỡi','Lưỡi cuộn lên chạm vòm cứng: zh≈“tr”, ch bật hơi, sh≈“s” nặng, r≈“r” nhẹ.',[['zh','知'],['ch','吃'],['sh','诗'],['r','日']]],
  ['Âm đầu lưỡi trước','Đầu lưỡi chạm mặt sau răng dưới: z≈“ch” nhẹ, c bật hơi “x”, s≈“x”.',[['z','资'],['c','雌'],['s','思']]]],
 fin:[['Vận mẫu đơn',[['a','啊'],['o','喔'],['e','鹅'],['i','衣'],['u','乌'],['ü','迂'],['er','儿']]],
  ['Vận mẫu kép',[['ai','爱'],['ei','黑'],['ao','奥'],['ou','欧'],['ia','鸭'],['ie','耶'],['iao','腰'],['iu','优'],['ua','蛙'],['uo','窝'],['uai','歪'],['ui','威'],['üe','约']]],
  ['Vận mẫu mũi',[['an','安'],['en','恩'],['ang','昂'],['eng','灯'],['ong','红'],['ian','烟'],['in','因'],['iang','央'],['ing','英'],['iong','拥'],['uan','弯'],['un','温'],['uang','汪'],['üan','冤'],['ün','晕']]]],
 tones:[['1','mā','妈','mẹ','Cao, đều, kéo dài (5-5)','M8 10 L92 10'],['2','má','麻','cây gai','Đi lên như hỏi lại (3-5) ≈ dấu sắc','M8 36 L92 8'],['3','mǎ','马','con ngựa','Xuống thấp rồi lên (2-1-4) ≈ dấu hỏi','M8 24 Q40 52 92 14'],['4','mà','骂','mắng','Rơi mạnh từ cao xuống (5-1) ≈ dấu huyền dứt khoát','M8 8 L92 40'],['0','ma','吗','(trợ từ hỏi)','Thanh nhẹ: đọc ngắn, nhẹ','M40 30 L60 30']],
 rules:[['3 + 3 → 2 + 3','Hai thanh 3 liền nhau: âm đầu đọc thành thanh 2.',[['你好','nǐ hǎo → ní hǎo'],['可以','kě yǐ → ké yǐ'],['我很好','wǒ hěn hǎo → wó hén hǎo']]],
  ['不 + thanh 4 → bú','不 đứng trước thanh 4 đọc thành thanh 2.',[['不是','bù shì → bú shì'],['不要','bù yào → bú yào'],['不去','bù qù → bú qù']]],
  ['Biến điệu của 一','Đứng một mình/đếm số: yī. Trước thanh 4: yí. Trước thanh 1, 2, 3: yì.',[['一个','yí ge'],['一天','yì tiān'],['一本','yì běn']]],
  ['Quy tắc viết pinyin','i/u/ü đứng đầu âm tiết viết thành y/w/yu; ü sau j q x bỏ hai chấm; i sau z c s zh ch sh r đọc gần “ư”.',[['一','i → yi'],['五','u → wu'],['去','qü → qu'],['四','sì đọc gần “sư”']]]],
 nums:[['一','yī',1],['二','èr',2],['三','sān',3],['四','sì',4],['五','wǔ',5],['六','liù',6],['七','qī',7],['八','bā',8],['九','jiǔ',9],['十','shí',10],['十一','shíyī',11],['二十','èrshí',20],['九十九','jiǔshíjiǔ',99],['一百','yìbǎi',100],['一千','yìqiān',1000],['一万','yíwàn',10000]],
 pairs:[['爸','怕','bà — pà'],['您','宁','nín — níng'],['机','知','jī — zhī'],['字','四','zì — sì'],['去','七','qù — qī'],['谁','水','shuí — shuǐ'],['六','柳','liù — liǔ'],['喝','河','hē — hé']]
};
function vPinyin(){
  const ws=lessonWords(0);
  app.innerHTML=`<div class="lhead"><div class="badge"><span>TUẦN<b>1</b>Nền móng</span></div><div><h1>发音 Phát âm</h1><p class="mut" style="margin:0">Pinyin = thanh mẫu (phụ âm đầu) + vận mẫu (vần) + thanh điệu. Chạm vào ô bất kỳ để nghe. Bài nghe phát âm gốc của sách: track 01–05 (bài 1) ở mục <a href="#nghe">Nghe</a>.</p></div></div>
   <div class="row" style="margin-top:12px"><button class="btn ${ws.every(w=>S.srs[w.id])?'':'pri'}" id="addNum">Thêm số đếm vào ôn tập</button><button class="btn" id="doneP">${S.prog.done[0]?'✓ Đã xong phần phát âm':'Đánh dấu xong phần phát âm'}</button></div>
   <h2>1. Bốn thanh điệu</h2><div class="tones">${PIN.tones.map(t=>`<button class="tone" data-say="${t[2]}"><svg viewBox="0 0 100 50"><path d="${t[5]}"/></svg><b>${t[1]} <span class="han">${t[2]}</span></b><span>${t[0]==='0'?'Thanh nhẹ':'Thanh '+t[0]} · ${esc(t[3])}</span><br><small class="mut">${esc(t[4])}</small></button>`).join('')}</div>
   <h2>2. Thanh mẫu (21 phụ âm đầu)</h2>${PIN.ini.map(g=>`<h3 style="margin-top:14px">${esc(g[0])}</h3><p class="mut" style="margin-top:0">${esc(g[1])}</p><div class="ptable">${g[2].map(c=>`<button class="pcell" data-say="${c[1]}"><b>${c[0]}</b><span>${c[1]}</span></button>`).join('')}</div>`).join('')}
   <h2>3. Vận mẫu (vần)</h2>${PIN.fin.map(g=>`<h3 style="margin-top:14px">${esc(g[0])}</h3><div class="ptable">${g[1].map(c=>`<button class="pcell" data-say="${c[1]}"><b>${c[0]}</b><span>${c[1]}</span></button>`).join('')}</div>`).join('')}
   <h2>4. Biến điệu & quy tắc viết</h2>${PIN.rules.map(r=>`<section class="gram"><h3>${esc(r[0])}</h3><p>${esc(r[1])}</p>${r[2].map(e=>`<div class="ex">${sayBtn(e[0])}<div><div class="zh">${esc(e[0])}</div><div class="p">${esc(e[1])}</div></div></div>`).join('')}</section>`).join('')}
   <h2>5. Phân biệt âm dễ nhầm</h2><div class="ptable" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${PIN.pairs.map(p=>`<div class="pcell" style="cursor:default"><b style="font-size:16px">${esc(p[2])}</b><div class="row" style="justify-content:center;margin-top:6px"><button class="chip" data-say="${p[0]}">${p[0]}</button><button class="chip" data-say="${p[1]}">${p[1]}</button></div></div>`).join('')}</div>
   <h2>6. Số đếm</h2><div class="ptable">${PIN.nums.map(n=>`<button class="pcell" data-say="${n[0]}"><b class="han" style="color:var(--ink)">${n[0]}</b><span style="font-family:var(--sans)">${n[1]} · ${n[2].toLocaleString('vi-VN')}</span></button>`).join('')}</div>
   <p class="note">Mẹo: luyện mỗi ngày 10 phút bảng thanh điệu trong tuần đầu. Đọc to, phóng đại thanh điệu; thu âm giọng mình và so với bản nghe.</p>`;
  $('#addNum').onclick=()=>{const k=srsAdd(ws.map(w=>w.id));toast(k?`Đã thêm ${k} số vào ôn tập`:'Đã có sẵn')};
  $('#doneP').onclick=()=>{if(S.prog.done[0])delete S.prog.done[0];else S.prog.done[0]=now();markDay();save();vPinyin()};
}

/* ---------- Listen ---------- */
const did=id=>/^[\w-]+$/.test(id||'')?id:null;
const folderUrl=()=>did(S.audio.folder)?`https://drive.google.com/drive/folders/${S.audio.folder}`:null;
function trackItem(t){const heard=S.prog.heard||(S.prog.heard={});const id=did(t.drive);const href=id?`https://drive.google.com/file/d/${id}/view`:folderUrl();
  return `<div class="track ${heard[t.n]?'on':''}" style="cursor:default"><a href="${href||'#nghe'}" target="_blank" rel="noopener" style="flex:1;text-decoration:none;line-height:1.2"><b>▶ ${esc(t.t)}</b>${t.p?`<br><small class="mut">trang ${t.p}</small>`:''}</a><button class="chip" data-h="${t.n}" aria-label="Đánh dấu đã nghe ${esc(t.t)}" style="min-height:34px;padding:2px 10px">${heard[t.n]?'✓':'○'}</button></div>`}
function bindHeard(redraw){$$('[data-h]').forEach(b=>b.onclick=()=>{const heard=S.prog.heard||(S.prog.heard={});const n=b.dataset.h;if(heard[n])delete heard[n];else heard[n]=now();markDay();save();redraw()})}
const lessonTracks=n=>S.audio.tracks.filter(t=>t.l===n);
function tracksBlock(n){const ts=lessonTracks(n);if(!ts.length)return '';
  return `<h3 style="margin-top:24px">Bài nghe trong sách · track ${String(ts[0].n).padStart(2,'0')}–${String(ts[ts.length-1].n).padStart(2,'0')}</h3>
  <p class="mut" style="margin-top:0">Sách Phát triển Hán ngữ – Khẩu ngữ sơ cấp I, bài ${n}. Mở file trên Google Drive, nghe theo trang sách ghi dưới mỗi track.</p><div class="tracks">${ts.map(trackItem).join('')}</div>`}
function vListen(){
  const A=S.audio, heard=S.prog.heard||(S.prog.heard={});
  const folder=folderUrl();
  const nHeard=A.tracks.filter(t=>heard[t.n]).length;
  const groups=[{n:null,t:A.tracks.filter(t=>t.l==null)},...S.lessons.map(l=>({n:l.n,t:lessonTracks(l.n)}))].filter(g=>g.t.length);
  app.innerHTML=`<h1>Nghe</h1><p class="mut">${A.tracks.length} bài nghe MP3 của giáo trình <b>Phát triển Hán ngữ – Sơ cấp khẩu ngữ I</b>, chia theo 23 bài của lộ trình, mở trên Google Drive của anh. Dưới mỗi track là trang sách in số track đó.</p>
   <div class="row">${folder?`<a class="btn pri" href="${folder}" target="_blank" rel="noopener">Mở thư mục MP3 trên Drive</a>`:''}<span class="mut">Đã nghe ${nHeard}/${A.tracks.length} track · chạm ○ để đánh dấu</span></div>
   ${groups.map(g=>{const l=g.n&&L(g.n);return `<h3 style="margin-top:22px">${l?`<a href="#bai-${g.n}">Bài ${g.n} · <span class="han">${esc(l.zh)}</span></a> <span class="mut" style="font-weight:500">${esc(l.vi)}</span>`:'Mở đầu'}</h3><div class="tracks">${g.t.map(trackItem).join('')}</div>`}).join('')}
   <p class="note">Mẹo luyện nghe: nghe 1 lần không nhìn sách → nghe lần 2 nhìn sách → nghe lần 3 vừa nghe vừa nhại theo (shadowing).</p>`;
  bindHeard(vListen);
}

/* ---------- Dictionary ---------- */
function vDict(q){
  app.innerHTML=`<h1>Tra từ</h1><p class="mut">Tìm trong ${S.vocab.length} từ của lộ trình theo chữ Hán, pinyin (gõ không dấu cũng được, vd “xuexi”), nghĩa tiếng Việt hoặc âm Hán Việt.</p>
   <input type="search" id="q" placeholder="Ví dụ: 学习, xuexi, học, học tập" value="${esc(q||'')}" autocomplete="off"><div id="res" style="margin-top:14px"></div>`;
  const run=()=>{const raw=$('#q').value.trim();const s=strip(raw),v=vstrip(raw);
    if(!raw){$('#res').innerHTML='<p class="mut">Gõ để tìm…</p>';return}
    const hits=S.vocab.filter(w=>w.hz.includes(raw)||(s&&strip(w.py).includes(s))||vstrip(w.vi).includes(v)||vstrip(w.hv||'').includes(v)).slice(0,80);
    $('#res').innerHTML=hits.length?`<table class="stack"><thead><tr><th>Chữ Hán</th><th>Pinyin</th><th>Nghĩa</th><th>Hán Việt</th><th>Bài</th><th></th></tr></thead><tbody>${hits.map(w=>`<tr><td class="h">${esc(w.hz)}</td><td class="py">${esc(w.py)}</td><td>${esc(w.vi)}</td><td class="hv">${esc(w.hv||'')}</td><td>${w.l==='mine'?'Của tôi':w.l===0?'<a href="#phat-am">Phát âm</a>':`<a href="#bai-${w.l}">Bài ${w.l}</a>`}</td><td>${sayBtn(w.hz)}</td></tr>`).join('')}</tbody></table>`:'<p class="mut">Không tìm thấy.</p>'};
  $('#q').oninput=run;run();$('#q').focus();
}

/* ---------- Mine ---------- */
function vMine(){
  const list=S.custom.filter(c=>!c.del);
  app.innerHTML=`<h1>Từ của tôi</h1><p class="mut">Thêm từ mới từ lớp học hoặc tài liệu khác. Từ của anh được đưa vào ôn tập, tra từ, kiểm tra và đồng bộ giữa các thiết bị.</p>
   <h2>Thêm một từ</h2><form id="f1" class="form"><label>Chữ Hán<input type="text" id="fHz" required></label><label>Pinyin<input type="text" id="fPy" placeholder="xuéxí"></label><label>Nghĩa<input type="text" id="fVi" required></label><label>Hán Việt<input type="text" id="fHv"></label><button class="btn pri">Thêm</button></form>
   <h2>Thêm nhiều từ một lúc</h2><p class="mut">Mỗi dòng một từ, các cột cách nhau bằng dấu | hoặc Tab: <code>chữ Hán | pinyin | nghĩa | Hán Việt</code>. Có thể dán thẳng từ Excel.</p>
   <textarea id="bulk" placeholder="电话 | diànhuà | điện thoại | điện thoại&#10;银行 | yínháng | ngân hàng | ngân hàng"></textarea><div class="row" style="margin-top:8px"><button class="btn pri" id="bAdd">Thêm tất cả</button></div>
   <h2>Danh sách (${list.length})</h2>${list.length?`<table class="stack"><thead><tr><th>Chữ Hán</th><th>Pinyin</th><th>Nghĩa</th><th>Hán Việt</th><th></th></tr></thead><tbody>${list.map(w=>`<tr><td class="h">${esc(w.hz)}</td><td class="py">${esc(w.py)}</td><td>${esc(w.vi)}</td><td class="hv">${esc(w.hv||'')}</td><td><div class="row">${sayBtn(w.hz)}<button class="btn sm" data-del="${esc(w.id)}">Xoá</button></div></td></tr>`).join('')}</tbody></table>`:'<p class="mut">Chưa có từ nào.</p>'}`;
  const add=(hz,py,vi,hv)=>{hz=hz.trim();vi=(vi||'').trim();if(!hz||!vi)return 0;const id='M-'+now().toString(36)+Math.random().toString(36).slice(2,6);
    S.custom.push({id,hz,py:(py||'').trim(),vi,hv:(hv||'').trim(),u:now()});S.srs[id]={b:0,d:now(),u:now()};return 1};
  $('#f1').onsubmit=e=>{e.preventDefault();if(add($('#fHz').value,$('#fPy').value,$('#fVi').value,$('#fHv').value)){applyCustom();save();toast('Đã thêm');vMine()}};
  $('#bAdd').onclick=()=>{let k=0;for(const line of $('#bulk').value.split(/\n/)){const c=line.split(/\s*[|\t]\s*/);if(c.length>=2)k+=add(c[0],c.length>=3?c[1]:'',c.length>=3?c[2]:c[1],c[3]||'')}applyCustom();save();toast(`Đã thêm ${k} từ`);vMine()};
  $$('[data-del]').forEach(b=>b.onclick=()=>{const c=S.custom.find(x=>x.id===b.dataset.del);if(c){c.del=1;c.u=now();delete S.srs[c.id]}applyCustom();save();vMine()});
}

/* ---------- Router ---------- */
function route(){
  const h=location.hash.slice(1);
  if(!S.lessons.length)return;
  let r='home';
  if(/^bai-\d+$/.test(h)){vLesson(+h.slice(4));r='home'}
  else if(h==='phat-am'){vPinyin();r=h}
  else if(h==='on-tap'){vReview();r=h}
  else if(h==='kiem-tra'){vQuizHome();r=h}
  else if(h==='nghe'){vListen();r=h}
  else if(h==='tra-tu'){vDict();r=h}
  else if(h==='cua-toi'){vMine();r=h}
  else vHome();
  $$('#nav a').forEach(a=>a.classList.toggle('on',a.dataset.r===r&&!/^bai-/.test(h)));
  updateBadge();
}
window.addEventListener('hashchange',()=>{seqStop++;try{speechSynthesis.cancel()}catch(e){};route();window.scrollTo(0,0)});

async function load(){
  try{
    const get=async p=>{const r=await fetch(p);if(!r.ok)throw new Error(p);return r.json()};
    const [les,voc,aud]=await Promise.all([get('data/lessons.json'),get('data/vocab.json'),get('data/audio.json').catch(()=>({tracks:[]}))]);
    S.lessons=les.lessons;S.roadmap=les.roadmap;S.vocab=voc;S.audio=aud;
    S.prog=mergeProg({done:{},quiz:{},started:{},days:{}},LS.get('prog',{}));S.srs=LS.get('srs',{});S.custom=LS.get('custom',[]);
    applyCustom();route();startSync();
  }catch(e){app.innerHTML=`<p>Không tải được dữ liệu bài học (${esc(e.message)}). Hãy tải lại trang.</p>`}
}
load();
}
