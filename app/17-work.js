/* ───────── 작업지시 기록 (소부재 발주 탭 안) ─────────
   따로 적는 칸은 없다. 소부재 발주 양식을 받을 때마다
   업체·주제·지시일·수량·중량·파일명이 그대로 한 줄로 쌓인다. */

const WKEY='work_orders';
const WDOW=['일','월','화','수','목','금','토'];
let WO=[];
let WVIEW='maker';   /* 보기 — maker: 업체별 / date: 날짜순 */
let WMK='';          /* 고른 업체 (빈 값이면 전체) */

function wToday(){ const d=new Date(),p=n=>String(n).padStart(2,'0');
  return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); }
function wId(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
function wNum(v){ const n=parseFloat(String(v==null?'':v).replace(/,/g,'')); return isFinite(n)?n:0; }
function wEsc(s){ return String(s==null?'':s)
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function wWgtTxt(kg){
  if(!kg)return '';
  return kg>=1000 ? (kg/1000).toFixed(kg>=100000?0:1)+' t' : Math.round(kg).toLocaleString()+' kg';
}
function wDayTxt(s){ const d=new Date(s+'T00:00:00');
  return isNaN(d)?s:s+' ('+WDOW[d.getDay()]+')'; }
function wAgo(s){
  const d=new Date(s+'T00:00:00'), t=new Date(wToday()+'T00:00:00');
  if(isNaN(d))return '';
  const n=Math.round((t-d)/86400000);
  return n<0?(-n)+'일 뒤':(n===0?'오늘':(n===1?'어제':n+'일 전'));
}

/* ── 저장·복원 ── */
async function wLoad(){
  let v=null;
  try{ v=await dbGet(WKEY); }catch(e){ v=null; }
  if(!v)v=lsGet(WKEY);
  WO=Array.isArray(v)?v:[];
  wLists(); wRender();
}
async function wStore(){
  let ok=false;
  try{ ok=await dbSet(WKEY,WO); }catch(e){ ok=false; }
  if(!ok)ok=lsSet(WKEY,WO);
  return ok;
}
function wMsg(t,bad){
  const el=document.getElementById('wMsg');
  if(!el)return;
  el.textContent=t; el.className=bad?'wmsg bad':'wmsg';
  if(t)setTimeout(()=>{ if(el.textContent===t)el.textContent=''; },5000);
}

/* ── 드롭다운은 지금까지 쌓인 값에서 모은다 ── */
function wUniq(f,seed){
  const s=new Set(seed||[]);
  WO.forEach(r=>{ const v=(r[f]||'').trim(); if(v)s.add(v); });
  return [...s].sort((a,b)=>a.localeCompare(b,'ko'));
}
function wFill(id,arr,keep){
  const el=document.getElementById(id);
  if(!el)return;
  const cur=keep?el.value:'';
  if(el.tagName==='SELECT'){
    el.innerHTML='<option value="">'+el.dataset.all+'</option>'
      +arr.map(v=>'<option>'+wEsc(v)+'</option>').join('');
    el.value=arr.indexOf(cur)>=0?cur:'';
  }else{
    el.innerHTML=arr.map(v=>'<option value="'+wEsc(v)+'"></option>').join('');
  }
}
function wLists(){
  wFill('wMakerL',wUniq('maker'));
  wFill('wTopicL',wUniq('text'));
  wFill('wNoL',  wUniq('no'));
  wFill('wProjL',wUniq('proj'));
  wFill('fKind', wUniq('kind'),true);
  wFill('fProjF',wUniq('proj'),true);
}

/* ── 파일명 = 업체_주제_날짜 ──
   메일로 보낸 뒤 파일 제목만 보고도 «누구에게 무엇을 언제» 가 읽혀야 한다. */
function wSafe(s){
  return String(s==null?'':s).replace(/[\\/:*?"<>|]/g,'')
    .replace(/[\u0000-\u001f]/g,'').replace(/\s+/g,' ').trim();
}
function woMeta(){
  const g=id=>{ const e=document.getElementById(id); return e?e.value:''; };
  return { no:wSafe(g('oNo')), proj:wSafe(g('oProj')), topic:wSafe(g('oTopic')),
           maker:wSafe(g('oMaker')), date:g('oDate')||wToday() };
}
/* 수주번호_공사명_주제_(업체명)_날짜 — 빈 칸은 빠지고 밑줄도 겹치지 않는다 */
function woName(m){
  const d=(m.date||wToday()).replace(/-/g,'');
  return [m.no, m.proj, m.topic, m.maker?'('+m.maker+')':'', d]
    .filter(Boolean).join('_')+'.xlsx';
}
function woPreview(){
  const el=document.getElementById('oName'); if(!el)return;
  const m=woMeta();
  el.textContent = m.maker ? woName(m) : '업체명을 적으면 파일명이 만들어집니다';
  el.className = m.maker ? '' : 'dim';
  const hint=document.getElementById('oHint');
  if(hint){
    const miss=[['수주번호',m.no],['공사명',m.proj],['주제',m.topic]]
      .filter(x=>!x[1]).map(x=>x[0]);
    const sh = m.maker&&typeof fxSheetName==='function'
      ? '시트 이름 ' + fxSheetName(m.maker,m.topic) : '';
    hint.textContent = [sh, miss.length?'비어 있어 빠짐 — '+miss.join(' · '):'']
      .filter(Boolean).join('   ·   ');
  }
}

/* 발주 양식을 받은 직후 호출된다. 사람이 적는 값은 업체·주제뿐이고
   수량·중량·행수는 방금 내보낸 표에서 그대로 가져오므로 손으로 틀릴 일이 없다. */
async function woLog(m,fname,stat){
  const rd=(v,n)=>Math.round(((v||0)+Number.EPSILON)*Math.pow(10,n))/Math.pow(10,n);
  const rec={ id:wId(), date:m.date, maker:m.maker, no:m.no||'', proj:m.proj||'',
              kind:'소부재 가공', text:m.topic||'소부재 발주',
              qty:rd(stat&&stat.qty,2), wgt:rd(stat&&stat.wgt,2), lines:(stat&&stat.lines)||0,
              file:fname, at:new Date().toISOString() };
  WO.push(rec);
  const ok=await wStore();
  wLists(); wRender();
  wMsg(ok ? '아래에 기록했습니다 — '+rec.maker+' · '+rec.text
          : '파일은 받았지만 기록 저장이 안 됐습니다 (브라우저 저장이 막힌 환경일 수 있습니다).', !ok);
  return ok;
}

async function wEditTopic(id){
  const r=WO.find(x=>x.id===id); if(!r)return;
  const v=prompt('주제를 고칩니다. (이미 받은 파일의 이름은 바뀌지 않습니다)', r.text);
  if(v===null)return;
  r.text=wSafe(v);
  const ok=await wStore();
  wLists(); wRender();
  wMsg(ok?'고쳤습니다.':'저장이 안 됐습니다.',!ok);
}
async function wDel(id){
  const r=WO.find(x=>x.id===id); if(!r)return;
  if(!confirm('이 기록을 지웁니다.\n\n'+r.date+' · '+r.maker+'\n'+cut(r.text,60)))return;
  WO=WO.filter(x=>x.id!==id);
  const ok=await wStore();
  wLists(); wRender();
  wMsg(ok?'지웠습니다. 총 '+WO.length+'건':'저장이 안 됐습니다.',!ok);
}

/* ── 걸러내기 ── */
function wRange(){
  const g=id=>{ const e=document.getElementById(id); return e?e.value:''; };
  return {from:g('fFrom'), to:g('fTo')};
}
function wClrRange(){
  const a=document.getElementById('fFrom'), b=document.getElementById('fTo');
  if(a)a.value=''; if(b)b.value=''; wRender();
}
function wRangeTxt(){
  const R=wRange();
  if(!R.from&&!R.to)return '';
  if(R.from&&R.to)return R.from+' ~ '+R.to;
  return R.from ? R.from+' 이후' : R.to+' 까지';
}
function wPass(r,q,pj,kd,R){
  if(pj&&r.proj!==pj)return false;
  if(kd&&r.kind!==kd)return false;
  if(R.from&&r.date<R.from)return false;
  if(R.to&&r.date>R.to)return false;
  if(q){ const hay=[r.date,r.maker,r.no,r.proj,r.kind,r.text,r.file].join(' ').toLowerCase();
         if(hay.indexOf(q)<0)return false; }
  return true;
}
function wFiltered(){
  const g=id=>{ const e=document.getElementById(id); return e?e.value.trim():''; };
  const q=g('fQ').toLowerCase(), pj=g('fProjF'), kd=g('fKind'), R=wRange();
  return WO.filter(r=>WMK&&r.maker!==WMK?false:wPass(r,q,pj,kd,R))
    .sort((a,b)=>(b.date<a.date?-1:b.date>a.date?1:0)||(b.at<a.at?-1:1));
}

/* ── 보기 ── */
function wView(v){
  WVIEW=v;
  const a=document.getElementById('vMaker'), b=document.getElementById('vDate');
  if(a)a.className=v==='maker'?'on':'';
  if(b)b.className=v==='date'?'on':'';
  wRender();
}
function wPick(mk){ WMK=(WMK===mk?'':mk); wRender(); }

function wChips(){
  const box=document.getElementById('wChips'); if(!box)return;
  const g=id=>{ const e=document.getElementById(id); return e?e.value.trim():''; };
  const q=g('fQ').toLowerCase(), pj=g('fProjF'), kd=g('fKind'), R=wRange();
  const base=WO.filter(r=>wPass(r,q,pj,kd,R));
  const m=new Map();
  base.forEach(r=>{ const o=m.get(r.maker)||{n:0,last:''};
    o.n++; if(r.date>o.last)o.last=r.date; m.set(r.maker,o); });
  if(!m.size){ box.innerHTML=''; return; }
  const keys=[...m.keys()].sort((x,y)=> m.get(y).last<m.get(x).last?-1:m.get(y).last>m.get(x).last?1:0);
  box.innerHTML='<button type="button" class="wchip'+(WMK?'':' on')+'" onclick="wPick(\'\')">'
      +'전체<s>'+base.length+'건</s></button>'
    +keys.map(k=>{ const o=m.get(k);
      return '<button type="button" class="wchip'+(WMK===k?' on':'')+'" onclick="wPick('
        +JSON.stringify(k).replace(/"/g,'&quot;')+')">'+wEsc(cut(k,18))
        +'<s>'+o.n+'건</s><u>'+o.last.slice(5)+'</u></button>'; }).join('');
}

function wRowHtml(r,showMaker){
  const meta=[];
  if(r.qty)meta.push(r.qty.toLocaleString()+'개');
  if(r.wgt)meta.push(wWgtTxt(r.wgt));
  if(r.lines)meta.push(r.lines.toLocaleString()+'행');
  const d=new Date(r.date+'T00:00:00');
  const dw=isNaN(d)?'':'('+WDOW[d.getDay()]+')';
  const yr=r.date.slice(0,4)!==wToday().slice(0,4) ? '<s>'+r.date.slice(0,4)+'</s>' : '';
  return '<div class="wline">'
    +'<div class="wdt">'+yr+'<b>'+r.date.slice(5)+'</b><i>'+dw+'</i><u>'+wAgo(r.date)+'</u></div>'
    +'<div class="wbody"><div class="wtop">'
      +(showMaker?'<b>'+wEsc(r.maker)+'</b>':'')
      +(r.no?'<i class="wn">'+wEsc(r.no)+'</i>':'')
      +(r.proj?'<i class="wp">'+wEsc(r.proj)+'</i>':'')
      +(r.kind?'<i class="wk">'+wEsc(r.kind)+'</i>':'')
      +(meta.length?'<span class="wm">'+meta.join(' · ')+'</span>':'')
      +'<span class="wact">'
      +'<button type="button" onclick="wEditTopic(\''+r.id+'\')">주제 수정</button>'
      +'<button type="button" class="dang" onclick="wDel(\''+r.id+'\')">삭제</button>'
      +'</span></div>'
    +'<div class="wtx">'+wEsc(r.text)+'</div>'
    +(r.file?'<div class="wfile">'+wEsc(r.file)+'</div>':'')
    +'</div></div>';
}

function wRender(){
  const box=document.getElementById('wTl'); if(!box)return;
  wChips();
  const list=wFiltered();
  const rt=wRangeTxt();
  const clr=document.getElementById('fClr');
  if(clr)clr.style.visibility=rt?'visible':'hidden';
  const cnt=document.getElementById('wCount');
  if(cnt)cnt.textContent = WO.length
    ? '전체 '+WO.length.toLocaleString()+'건 중 '+list.length.toLocaleString()+'건'+(rt?' · '+rt:'')
    : '아직 기록이 없습니다';

  if(!WO.length){
    box.innerHTML='<div class="wempty"><b>아직 기록이 없습니다.</b>'
      +'<span>위에서 업체와 주제를 적고 «소부재 발주 양식 다운로드» 를 누르시면 여기에 쌓입니다.</span></div>';
    return;
  }
  if(!list.length){
    const R=wRange();
    const bad = R.from&&R.to&&R.from>R.to;
    box.innerHTML='<div class="wempty"><b>조건에 맞는 기록이 없습니다.</b><span>'
      +(bad?'시작일이 종료일보다 뒤입니다 — 두 날짜를 바꿔 넣어 보세요.'
           :'검색어나 기간을 지우거나 «전체» 칩을 눌러 보세요.')+'</span></div>';
    return;
  }

  let h='';
  if(WVIEW==='maker'){
    const m=new Map();
    list.forEach(r=>{ if(!m.has(r.maker))m.set(r.maker,[]); m.get(r.maker).push(r); });
    const keys=[...m.keys()].sort((x,y)=>{
      const a=m.get(x)[0].date, b=m.get(y)[0].date; return b<a?-1:b>a?1:0; });
    keys.forEach(k=>{
      const rs=m.get(k);
      const q=rs.reduce((a,x)=>a+(x.qty||0),0), w=rs.reduce((a,x)=>a+(x.wgt||0),0);
      h+='<div class="wsec"><div class="wsec-h"><b>'+wEsc(k)+'</b>'
        +'<i>마지막 지시 '+rs[0].date.slice(5)+' · '+wAgo(rs[0].date)+'</i>'
        +'<span>'+rs.length+'건'+(q?' · '+q.toLocaleString()+'개':'')
        +(w?' · '+wWgtTxt(w):'')+'</span></div>'
        +rs.map(r=>wRowHtml(r,false)).join('')+'</div>';
    });
  }else{
    let day='';
    list.forEach(r=>{
      if(r.date!==day){
        day=r.date;
        const n=list.filter(x=>x.date===day);
        const q=n.reduce((a,x)=>a+(x.qty||0),0), w=n.reduce((a,x)=>a+(x.wgt||0),0);
        h+='<div class="wday"><b>'+wDayTxt(day)+'</b><s>'+wAgo(day)+'</s>'
          +'<span>'+n.length+'건'+(q?' · '+q.toLocaleString()+'개':'')
          +(w?' · '+wWgtTxt(w):'')+'</span></div>';
      }
      h+='<div class="wsec plain">'+wRowHtml(r,true)+'</div>';
    });
  }
  box.innerHTML=h;
}

/* ── 엑셀 받기 ── */
function wExport(){
  const list=wFiltered();
  if(!list.length){ wMsg('내보낼 기록이 없습니다.',1); return; }
  const aoa=[['지시일','요일','수주번호','공사명','주제','업체','구분','수량(개)','중량(kg)','행수','보낸 파일명','기록 시각']];
  list.forEach(r=>{
    const d=new Date(r.date+'T00:00:00');
    aoa.push([r.date, isNaN(d)?'':WDOW[d.getDay()], r.no||'', r.proj||'', r.text, r.maker, r.kind,
              r.qty||'', r.wgt||'', r.lines||'', r.file||'',
              (r.at||'').replace('T',' ').slice(0,16)]);
  });
  const R=wRange(), dd=x=>x.replace(/-/g,'');
  const tag = (R.from&&R.to) ? dd(R.from)+'-'+dd(R.to)
            : R.from ? dd(R.from)+'-이후'
            : R.to   ? '~'+dd(R.to)
            : wToday().replace(/-/g,'');
  saveBookMulti({ file:'작업지시_기록_'+tag+'.xlsx',
    sheets:[{ name:'작업지시', aoa:aoa, widths:[12,6,12,18,34,14,12,10,12,8,52,17],
              lastColIdx:11, freezeRow:1, filterRef:'A1:L'+aoa.length }] });
  wMsg(list.length+'건을 엑셀로 내려받았습니다.');
}

/* ── 백업 / 복원 ── */
function wBackup(){
  if(!WO.length){ wMsg('백업할 기록이 없습니다.',1); return; }
  const blob=new Blob([JSON.stringify({v:1,at:new Date().toISOString(),rows:WO},null,1)],
                      {type:'application/json'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='작업지시_백업_'+wToday().replace(/-/g,'')+'.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  wMsg(WO.length+'건을 백업 파일로 내려받았습니다.');
}
function wRestorePick(){ document.getElementById('wFile').click(); }
async function wRestore(inp){
  const f=inp.files&&inp.files[0]; if(!f)return;
  inp.value='';
  try{
    const o=JSON.parse(await f.text());
    const rows=Array.isArray(o)?o:(o&&Array.isArray(o.rows)?o.rows:null);
    if(!rows)throw new Error('형식');
    const have=new Map(WO.map(r=>[r.id,r]));
    let add=0,upd=0;
    rows.forEach(r=>{
      if(!r||!r.date||!r.maker)return;
      const id=r.id||wId();
      const rec={id:id,date:r.date,maker:r.maker,no:r.no||'',proj:r.proj||'',kind:r.kind||'소부재 가공',
                 text:r.text||'',qty:wNum(r.qty),wgt:wNum(r.wgt),lines:wNum(r.lines),
                 file:r.file||'',at:r.at||new Date().toISOString()};
      if(have.has(id)){ Object.assign(have.get(id),rec); upd++; } else { WO.push(rec); add++; }
    });
    const ok=await wStore();
    wLists(); wRender();
    wMsg(ok?('복원했습니다 — 새로 '+add+'건, 덮어쓴 것 '+upd+'건. 총 '+WO.length+'건')
           :'읽기는 됐지만 저장이 안 됐습니다.',!ok);
  }catch(e){ wMsg('백업 파일을 읽지 못했습니다. 이 메뉴에서 받은 .json 파일인지 확인해 주세요.',1); }
}

function wBoot(){
  const d=document.getElementById('oDate');
  if(d&&!d.value)d.value=wToday();
  ['oNo','oProj','oTopic','oMaker','oDate'].forEach(id=>{
    const e=document.getElementById(id);
    if(e){ e.addEventListener('input',woPreview); e.addEventListener('change',woPreview); }
  });
  woPreview();
  wLoad();
}
try{ wBoot(); }catch(e){}
