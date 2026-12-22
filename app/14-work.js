/* ───────── 작업지시 기록 ─────────
   업체에 내린 지시를 한 줄씩 쌓아 두고, 날짜 타임라인으로 되짚어 본다.
   저장은 이 브라우저 안(IndexedDB, 막히면 localStorage). 서버로 나가지 않는다. */

const WKEY='work_orders';
const WKIND0=['소부재 가공','CP 발행 / 가공 지시'];
const WDOW=['일','월','화','수','목','금','토'];
let WO=[];          /* 기록 전체 */
let WEDIT='';       /* 수정 중인 기록 id */
let WVIEW='maker';  /* 보기 — maker: 업체별 / date: 날짜순 */
let WMK='';         /* 고른 업체 (빈 값이면 전체) */

function wToday(){ const d=new Date(),p=n=>String(n).padStart(2,'0');
  return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); }
function wId(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
function wNum(v){ const n=parseFloat(String(v==null?'':v).replace(/,/g,'')); return isFinite(n)?n:0; }
function wEsc(s){ return String(s==null?'':s)
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function wWgtTxt(kg){
  if(!kg)return '';
  return kg>=1000 ? (kg/1000).toFixed(kg>=100000?0:1)+' t' : kg.toLocaleString()+' kg';
}
function wDayTxt(s){
  const d=new Date(s+'T00:00:00');
  if(isNaN(d))return s;
  return s+' ('+WDOW[d.getDay()]+')';
}
function wAgo(s){
  const d=new Date(s+'T00:00:00'), t=new Date(wToday()+'T00:00:00');
  if(isNaN(d))return '';
  const n=Math.round((t-d)/86400000);
  return n<=0?'오늘':(n===1?'어제':n+'일 전');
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
  if(t)setTimeout(()=>{ if(el.textContent===t)el.textContent=''; },4000);
}

/* ── 드롭다운 목록은 지금까지 적은 값에서 모은다 ── */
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
  const mk=wUniq('maker'), pj=wUniq('proj'), kd=wUniq('kind',WKIND0);
  wFill('wMakerL',mk); wFill('wProjL',pj); wFill('wKindL',kd);
  wFill('fProj',pj,true); wFill('fKind',kd,true);
}

/* ── 추가 / 수정 ── */
async function wAdd(){
  const g=id=>{ const e=document.getElementById(id); return e?e.value.trim():''; };
  const rec={
    id   : WEDIT||wId(),
    date : g('wDate')||wToday(),
    maker: g('wMaker'),
    proj : g('wProj'),
    kind : g('wKind'),
    text : document.getElementById('wText').value.trim(),
    qty  : wNum(g('wQty')),
    wgt  : wNum(g('wWgt')),
    at   : WEDIT ? (WO.find(r=>r.id===WEDIT)||{}).at||new Date().toISOString()
                 : new Date().toISOString()
  };
  if(!rec.maker){ wMsg('업체를 적어 주세요.',1); document.getElementById('wMaker').focus(); return; }
  if(!rec.text){ wMsg('지시 내용을 적어 주세요.',1); document.getElementById('wText').focus(); return; }

  if(WEDIT){ const i=WO.findIndex(r=>r.id===WEDIT); if(i>=0)WO[i]=rec; else WO.push(rec); }
  else WO.push(rec);

  const ok=await wStore();
  wMsg(ok ? (WEDIT?'고쳤습니다.':'기록했습니다. 총 '+WO.length+'건')
          : '저장이 안 됐습니다. 브라우저 저장이 막힌 환경일 수 있습니다.', !ok);
  WEDIT=''; wReset(1); wLists(); wRender();
}
function wReset(keepHead){
  WEDIT='';
  const s=(id,v)=>{ const e=document.getElementById(id); if(e)e.value=v; };
  if(!keepHead){ s('wDate',wToday()); s('wMaker',''); s('wProj',''); s('wKind',''); }
  s('wText',''); s('wQty',''); s('wWgt','');
  const b=document.getElementById('wAddBtn'); if(b)b.textContent='기록 추가';
  const c=document.getElementById('wCancel'); if(c)c.style.display='none';
}
function wEdit(id){
  const r=WO.find(x=>x.id===id); if(!r)return;
  WEDIT=id;
  const s=(i,v)=>{ const e=document.getElementById(i); if(e)e.value=v; };
  s('wDate',r.date); s('wMaker',r.maker); s('wProj',r.proj); s('wKind',r.kind);
  s('wText',r.text); s('wQty',r.qty||''); s('wWgt',r.wgt||'');
  document.getElementById('wAddBtn').textContent='고친 내용 저장';
  document.getElementById('wCancel').style.display='';
  document.getElementById('wForm').scrollIntoView({behavior:'smooth',block:'center'});
  wMsg('수정 중입니다. 저장을 누르면 이 기록이 바뀝니다.');
}
async function wDel(id){
  const r=WO.find(x=>x.id===id); if(!r)return;
  if(!confirm('이 기록을 지웁니다.\n\n'+r.date+' · '+r.maker+'\n'+cut(r.text,60)))return;
  WO=WO.filter(x=>x.id!==id);
  if(WEDIT===id)wReset();
  const ok=await wStore();
  wMsg(ok?'지웠습니다. 총 '+WO.length+'건':'저장이 안 됐습니다.',!ok);
  wLists(); wRender();
}

/* ── 걸러내기 ──
   기간은 «언제 지시했나» 를 찾는 조건이 아니라, 분기·월 단위로 범위를 좁힐 때 쓴다.
   비워 두면 전체. 한쪽만 적어도 된다 (10-01 부터 / ~ 12-31 까지). */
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
  if(q){ const hay=[r.date,r.maker,r.proj,r.kind,r.text].join(' ').toLowerCase();
         if(hay.indexOf(q)<0)return false; }
  return true;
}
function wFiltered(){
  const g=id=>{ const e=document.getElementById(id); return e?e.value.trim():''; };
  const q=g('fQ').toLowerCase(), pj=g('fProj'), kd=g('fKind'), R=wRange();
  return WO.filter(r=>WMK&&r.maker!==WMK?false:wPass(r,q,pj,kd,R))
    .sort((a,b)=>(b.date<a.date?-1:b.date>a.date?1:0)||(b.at<a.at?-1:1));
}

/* ── 보기 ──
   찾는 쪽은 «언제·어디에» 이므로, 업체를 먼저 고르고 날짜를 읽는 순서로 둔다.
   기간으로 거르는 칸은 두지 않는다 — 날짜는 찾는 조건이 아니라 찾아낼 답이다. */
function wView(v){
  WVIEW=v;
  const a=document.getElementById('vMaker'), b=document.getElementById('vDate');
  if(a)a.className=v==='maker'?'on':'';
  if(b)b.className=v==='date'?'on':'';
  wRender();
}
function wPick(mk){ WMK=(WMK===mk?'':mk); wRender(); }

/* 업체 칩 — 한 번 눌러 좁힌다. 마지막 지시일이 칩에 붙어 있어 누르기 전에도 보인다. */
function wChips(){
  const box=document.getElementById('wChips'); if(!box)return;
  const g=id=>{ const e=document.getElementById(id); return e?e.value.trim():''; };
  const q=g('fQ').toLowerCase(), pj=g('fProj'), kd=g('fKind'), R=wRange();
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

/* 한 줄 — 날짜를 맨 앞 고정 칸에 둬서 눈으로 훑어 내려갈 수 있게 한다 */
function wRowHtml(r,showMaker){
  const meta=[];
  if(r.qty)meta.push(r.qty.toLocaleString()+'개');
  if(r.wgt)meta.push(wWgtTxt(r.wgt));
  const d=new Date(r.date+'T00:00:00');
  const dw=isNaN(d)?'':'('+WDOW[d.getDay()]+')';
  const yr=r.date.slice(0,4)!==wToday().slice(0,4) ? '<s>'+r.date.slice(0,4)+'</s>' : '';
  return '<div class="wline">'
    +'<div class="wdt">'+yr+'<b>'+r.date.slice(5)+'</b><i>'+dw+'</i><u>'+wAgo(r.date)+'</u></div>'
    +'<div class="wbody"><div class="wtop">'
      +(showMaker?'<b>'+wEsc(r.maker)+'</b>':'')
      +(r.kind?'<i class="wk">'+wEsc(r.kind)+'</i>':'')
      +(r.proj?'<i class="wp">'+wEsc(r.proj)+'</i>':'')
      +(meta.length?'<span class="wm">'+meta.join(' · ')+'</span>':'')
      +'<span class="wact">'
      +'<button type="button" onclick="wEdit(\''+r.id+'\')">수정</button>'
      +'<button type="button" class="dang" onclick="wDel(\''+r.id+'\')">삭제</button>'
      +'</span></div>'
    +'<div class="wtx">'+wEsc(r.text).replace(/\n/g,'<br>')+'</div></div></div>';
}

function wRender(){
  const box=document.getElementById('wTl'); if(!box)return;
  wChips();
  const list=wFiltered();
  const cnt=document.getElementById('wCount');
  const rt=wRangeTxt();
  const clr=document.getElementById('fClr');
  if(clr)clr.style.visibility=rt?'visible':'hidden';
  if(cnt)cnt.textContent = WO.length
    ? '전체 '+WO.length.toLocaleString()+'건 중 '+list.length.toLocaleString()+'건'
      +(rt?' · '+rt:'')
    : '아직 기록이 없습니다';

  if(!WO.length){
    box.innerHTML='<div class="wempty"><b>아직 기록이 없습니다.</b>'
      +'<span>위에 업체와 지시 내용을 적고 «기록 추가»를 누르시면 여기에 쌓입니다.</span></div>';
    return;
  }
  if(!list.length){
    const R=wRange();
    const bad = R.from&&R.to&&R.from>R.to;
    box.innerHTML='<div class="wempty"><b>조건에 맞는 기록이 없습니다.</b><span>'
      +(bad ? '시작일이 종료일보다 뒤입니다 — 두 날짜를 바꿔 넣어 보세요.'
            : '검색어나 기간을 지우거나 «전체» 칩을 눌러 보세요.')
      +'</span></div>';
    return;
  }

  let h='';
  if(WVIEW==='maker'){
    const m=new Map();
    list.forEach(r=>{ if(!m.has(r.maker))m.set(r.maker,[]); m.get(r.maker).push(r); });
    const keys=[...m.keys()].sort((x,y)=>{
      const a=m.get(x)[0].date, b=m.get(y)[0].date;
      return b<a?-1:b>a?1:0; });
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
  const aoa=[['지시일','요일','업체','공사','구분','지시 내용','수량(개)','중량(kg)','기록 시각']];
  list.forEach(r=>{
    const d=new Date(r.date+'T00:00:00');
    aoa.push([r.date, isNaN(d)?'':WDOW[d.getDay()], r.maker, r.proj, r.kind, r.text,
              r.qty||'', r.wgt||'', (r.at||'').replace('T',' ').slice(0,16)]);
  });
  const R=wRange(), d=x=>x.replace(/-/g,'');
  const tag = (R.from&&R.to) ? d(R.from)+'-'+d(R.to)
            : R.from ? d(R.from)+'-이후'
            : R.to   ? '~'+d(R.to)
            : wToday().replace(/-/g,'');
  const fname='작업지시_기록_'+tag+'.xlsx';
  saveBookMulti({ file:fname,
    sheets:[{ name:'작업지시', aoa:aoa, widths:[12,6,14,16,20,60,10,12,17],
              lastColIdx:8, freezeRow:1, filterRef:'A1:I'+aoa.length }] });
  wMsg(list.length+'건을 엑셀로 내려받았습니다.');
}

/* ── 백업 / 복원 ──
   이 기록은 이 브라우저 안에만 있다. PC를 바꾸거나 브라우저 자료를 지우면 사라지므로
   파일로 빼 두는 길을 열어 둔다. */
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
      const rec={id:id,date:r.date,maker:r.maker,proj:r.proj||'',kind:r.kind||'',
                 text:r.text||'',qty:wNum(r.qty),wgt:wNum(r.wgt),at:r.at||new Date().toISOString()};
      if(have.has(id)){ Object.assign(have.get(id),rec); upd++; } else { WO.push(rec); add++; }
    });
    const ok=await wStore();
    wLists(); wRender();
    wMsg(ok?('복원했습니다 — 새로 '+add+'건, 덮어쓴 것 '+upd+'건. 총 '+WO.length+'건')
           :'읽기는 됐지만 저장이 안 됐습니다.',!ok);
  }catch(e){ wMsg('백업 파일을 읽지 못했습니다. 이 메뉴에서 받은 .json 파일인지 확인해 주세요.',1); }
}

function wBoot(){
  const d=document.getElementById('wDate');
  if(d&&!d.value)d.value=wToday();
  wLoad();
}
try{ wBoot(); }catch(e){}
