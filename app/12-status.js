/* ===== 업무 현황 =====
   공사마다 페이지가 하나씩 있고, 그 페이지에서 그 공사 작업일보를 올린다.
   읽는 양식 두 가지
     ① 대기방지 CHECK LIST : 시트 'P5-MAIN(CHECK LIST)', 본문 6행부터 (복합동·FAB동)
     ② ST 작업일보         : 시트 'Check list',          본문 5행부터
                             ST-2 / C열 '2-2절' 만 추린다
   한 번 올린 자료는 3일간 브라우저에 남아, 다시 들어와도 바로 보인다. */

const SKEEP=3;                 /* 보관 일수 */
const SCACHE='wstat_cache';
const WSTAT={};                /* { 그룹이름: {jk,job,part,names,rows,base,file} } */
const SPART={};                /* 공사별로 지금 보고 있는 동 */
let SBUSY=false, SOPEN='', SSAVED=0;

/* 공사 — 화면 id 접미사(jk)로 구분한다 */
const SJOBS={
  D:{ title:'P5 대기방지', kind:'daeki' },
  S:{ title:'P5 FAB ST-2', kind:'st2'  }
};

/* 열 번호는 0부터. 공정은 작업일보에 '날짜'가 들어가는 칸만 센다
   (도면출도·포장은 날짜가 아니라 기성/메모라 뺀다). */
const SMAP={
  daeki:{ sheet:'P5-MAIN(CHECK LIST)', first:5, key:7,
          maker:33, kind:6, mark:7, spec:9, len:10, qty:11, wgt:12, unit:4, sub:5,
          /* 1차가공 AK · 취부 AN · 제작 AQ · 검사 AT · 하도 AX · 상도 BC · 출하 BJ */
          names:['1차가공','취부','제작','검사','하도','상도','출하'],
          steps:[36,39,42,45,49,54,61] },
  st2  :{ sheet:'Check list', first:4, key:11,
          maker:3, kind:10, mark:11, spec:12, len:13, qty:14, wgt:15, unit:-1, sub:-1,
          /* 1차가공 V · 제관취부 Y · 주철골(용접)=제작 AB · 도장 AI · 출고 AL
             커버(용접)은 주철골과 같은 날짜가 들어가므로 따로 세지 않고,
             쇼트·하도·상도는 '도장' 하나로 합친다 */
          names:['1차가공','취부','제작','도장','출하'],
          steps:[21,24,27,34,37] }
};

function sNum(v){ const n=typeof v==='number'?v:parseFloat(String(v??'').replace(/[^\d.\-]/g,'')); return isFinite(n)?n:0; }
function sTxt(v){ return String(v??'').trim(); }
function sFmtT(t){ return t>=100?t.toFixed(0):t.toFixed(1); }
function sEl(id,jk){ return document.getElementById(id+jk); }

/* 엑셀 날짜(숫자·문자·Date) → YYYY-MM-DD, 아니면 ''
   SheetJS 가 돌려주는 Date 는 ①달력값이 로컬 시각으로 들어 있고 ②초 단위 오차가 있다.
   그래서 toISOString 을 그대로 쓰면 한국(UTC+9)에서는 12-22 자료가 12-21 로 하루 밀린다.
   로컬 벽시계를 UTC 축에 올린 뒤, 자정 근처면 가장 가까운 자정으로 맞춰 달력 날짜를 되살린다.
   (시각이 진짜로 들어 있는 칸은 그날 날짜를 그대로 쓴다) */
function sDate(v){
  if(v===null||v===undefined||v==='')return '';
  if(v instanceof Date){
    if(isNaN(v))return '';
    const DAY=86400000, t=v.getTime()-v.getTimezoneOffset()*60000;
    const r=((t%DAY)+DAY)%DAY, near=120000;
    const k=(r<near||r>DAY-near)?Math.round(t/DAY)*DAY:Math.floor(t/DAY)*DAY;
    return new Date(k).toISOString().slice(0,10);
  }
  if(typeof v==='number'){
    if(v<20000||v>80000)return '';
    const d=new Date(Date.UTC(1899,11,30)+v*86400000);
    return isNaN(d)?'':d.toISOString().slice(0,10);
  }
  const m=String(v).trim().match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  return m?m[1]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[3]).slice(-2):'';
}
function sDays(a,b){ return Math.round((Date.parse(b)-Date.parse(a))/86400000); }

function sDetect(wb){
  if(wb.SheetNames.indexOf(SMAP.daeki.sheet)>=0)return 'daeki';
  if(wb.SheetNames.indexOf(SMAP.st2.sheet)>=0)return 'st2';
  return '';
}
/* 대기방지는 한 공사에 동이 둘이라 제목에서 갈라낸다 */
function sPartOf(aoa){
  const t=sTxt(aoa[0]&&aoa[0][0])+' '+sTxt(aoa[1]&&aoa[1][0]);
  if(/복합동/.test(t))return '복합동';
  if(/FAB/i.test(t))return 'FAB동';
  return '기타';
}
/* 구역 차례는 올린 순서가 아니라 이름 차례로 고정한다 —
   FAB동 → 복합동, 1-1절 → 1-2절 → 2-2절 */
function sNamesOf(jk){
  return Object.keys(WSTAT).filter(n=>WSTAT[n].jk===jk)
    .sort((a,b)=>sNat(WSTAT[a].part,WSTAT[b].part));
}

/* ---------------- 올리기 ---------------- */
async function sPick(jk,files){
  if(SBUSY)return alert('읽는 중입니다.');
  const want=SJOBS[jk].kind, msg=sEl('sMsg',jk);
  SBUSY=true; msg.style.display='block'; msg.className='file-info';
  const added=[]; let wiped=false;
  for(const f of [...files]){
    msg.innerHTML='읽는 중 — '+cut(f.name,60)+' …';
    await new Promise(r=>setTimeout(r,20));
    try{
      const wb=XLSX.read(new Uint8Array(await f.arrayBuffer()),{type:'array',cellDates:true});
      const kind=sDetect(wb);
      if(!kind)throw new Error('아는 양식이 아닙니다.');
      if(kind!==want)throw new Error(
        kind==='daeki' ? '이건 대기방지 CHECK LIST 입니다. 「P5 대기방지」 쪽에 올려 주세요.'
                       : '이건 ST 작업일보 입니다. 「P5 FAB ST-2」 쪽에 올려 주세요.');
      /* ST 작업일보는 한 장이 그 공사 전체(모든 절)를 담는다. 새로 올리면
         앞서 만들어 둔 절 묶음을 모두 걷어내야 한다 — 그러지 않으면 절 이름이
         바뀌거나 절이 빠졌을 때 옛 탭이 그대로 남아 중복으로 보인다.
         대기방지 CHECK LIST 는 한 장이 한 동이므로 그 동만 바뀐다. */
      if(kind==='st2'&&!wiped){
        Object.keys(WSTAT).forEach(k=>{ if(WSTAT[k].jk===jk&&WSTAT[k].kind==='st2')delete WSTAT[k]; });
        SPART[jk]=''; wiped=true;
      }
      const M=SMAP[kind];
      const aoa=XLSX.utils.sheet_to_json(wb.Sheets[M.sheet],{header:1,raw:true,defval:null,blankrows:true});
      /* 묶음은 '구분 절주'(ST-1 3-1절, ST-2 1-2절 …) 마다 하나씩 만든다.
         예전에는 'ST-2 2-2절' 만 읽도록 박혀 있어 나머지 절이 통째로 빠졌다. */
      const groups=new Map(); const dPart=(kind==='daeki')?sPartOf(aoa):'';
      for(let i=M.first;i<aoa.length;i++){
        const r=aoa[i]||[], kv=sTxt(r[M.key]);
        if(!kv)continue;
        /* 시트에 끼어 있는 합계 줄 거르기 — 글자 칸이 전부 '*' 이고 숫자 칸에만 총계가 들어 있다 */
        if(/^[*\-\s]+$/.test(kv))continue;
        if(/^(합계|소계|총계|계|TOTAL|SUM)$/i.test(kv))continue;
        let gkey=dPart;
        if(kind==='st2'){
          const g1=sTxt(r[1]), g2=sTxt(r[2]);
          if(g1!=='ST-2')continue;      /* ST-1 은 이 공사에서 쓰지 않는다 */
          gkey=(g2&&!/^[*\-]$/.test(g2))?g2:'ST-2';     /* 묶음 이름은 절만 — 1-2절 */
        }
        if(!groups.has(gkey))groups.set(gkey,{rows:[],base:''});
        const G=groups.get(gkey);
        const st=M.steps.map(c=>sDate(r[c]));
        st.forEach(d=>{ if(d&&d>G.base)G.base=d; });
        const mk=sTxt(r[M.maker]), kd=sTxt(r[M.kind]), qv=r[M.qty];
        /* 수량이 비어 있으면 1장으로 본다. 수량·중량이 둘 다 0 인 빈 줄은 아예 뺀다
           — 물량이 없어 합계엔 영향이 없고 멈춤 목록만 더럽힌다. */
        const q0=(qv===null||qv===undefined||qv==='')?1:sNum(qv);
        const w0=sNum(r[M.wgt]);
        if(q0<=0&&w0<=0)continue;
        /* 유니트 — 대기방지는 '구간'(FN1·N3…), ST 는 부재번호 앞머리(FD4) */
        const mkk=sTxt(r[M.mark]);
        let un = M.unit>=0 ? sTxt(r[M.unit]) : mkk.split('-')[0];
        if(!un||/^[*\-]$/.test(un))un='(유니트 없음)';
        let sb = (M.sub>=0) ? sTxt(r[M.sub]) : '';
        if(/^[*\-]$/.test(sb))sb='';
        G.rows.push({ unit:un, sub:sb, maker:(!mk||/^[*\-]$/.test(mk))?'(업체 없음)':mk,
                    kind :(!kd||/^[*\-]$/.test(kd))?'(종류 없음)':kd,
                    mark:mkk, spec:sTxt(r[M.spec]), len:sNum(r[M.len]),
                    qty:q0, wgt:w0, st:st });
      }
      if(!groups.size)throw new Error('가져올 줄이 없습니다.');
      for(const [part,G] of groups){
        if(!G.rows.length)continue;
        const name = SJOBS[jk].title+' · '+part;
        WSTAT[name]={jk:jk,job:SJOBS[jk].title,part:part,names:M.names,
                     rows:G.rows,base:G.base,file:f.name,kind:kind};
        added.push(part+' '+G.rows.length.toLocaleString()+'행');
        await sSnap(name);
      }
    }catch(e){
      msg.className='file-info err';
      msg.innerHTML='<strong>'+cut(f.name,50)+'</strong> — '+cut((e&&e.message)||String(e),150);
      SBUSY=false; sRender(jk); return;
    }
  }
  SBUSY=false;
  msg.className='file-info';
  msg.innerHTML='읽었습니다 — '+added.join(' / ');
  await sStore();
  sRender(jk); sKeptBar(jk);
}

/* ---------------- 보관 (3일) ---------------- */
async function sStore(){
  try{
    const g={}; Object.entries(WSTAT).forEach(([k,v])=>{
      g[k]={jk:v.jk,job:v.job,part:v.part,names:v.names,base:v.base,file:v.file,kind:v.kind,rows:v.rows};
    });
    SSAVED=Date.now();
    await dbSet(SCACHE,{at:SSAVED,groups:g});
  }catch(_){}
}
async function sLoad(){
  let c=null; try{ c=await dbGet(SCACHE); }catch(_){}
  if(!c||!c.groups)return false;
  if((Date.now()-(c.at||0))/86400000>SKEEP){ try{ await dbSet(SCACHE,null); }catch(_){} return false; }
  SSAVED=c.at||0;
  /* 묵은 보관본 걸러내기 — 예전에는 ST 작업일보 묶음 이름이 'ST-2 2-2절' 꼴이었고
     ST-1 까지 들어 있었다. 그대로 되살리면 새 이름('2-2절')과 나란히 떠서
     탭이 중복된다. 옛 이름은 버리고, 다음에 일보를 올리면 새로 채워진다. */
  let dropped=0;
  Object.entries(c.groups).forEach(([k,v])=>{
    if(!v||!v.jk)return;
    if(v.kind==='st2'&&/^ST-/.test(v.part||'')){ dropped++; return; }
    WSTAT[k]=v; });
  if(dropped)sStore();
  return Object.keys(WSTAT).length>0;
}
function sKeptBar(jk){
  const el=sEl('sKept',jk); if(!el)return;
  if(!SSAVED||!sNamesOf(jk).length){ el.style.display='none'; return; }
  const d=new Date(SSAVED);
  const left=Math.max(0,SKEEP-Math.floor((Date.now()-SSAVED)/86400000));
  el.style.display='block'; el.className='file-info';
  el.innerHTML=(d.getMonth()+1)+'월 '+d.getDate()+'일 '
    +('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2)+'에 올린 자료 · '
    +left+'일 더 보관 — 다시 올리지 않으셔도 됩니다. 새 작업일보를 올리면 바뀝니다.';
}
async function sBoot(){
  const had=await sLoad();
  for(const n of (had?Object.keys(WSTAT):[])){
    const g=WSTAT[n]; if(!g.base)continue;
    try{
      const hist=(await dbGet('status_snap_'+n))||{};
      const before=Object.keys(hist).sort()
        .filter(d=>d<g.base&&hist[d]&&hist[d].v===SNAPV);
      if(before.length){ g.prevDate=before[before.length-1]; g.prev=hist[g.prevDate]; }
    }catch(_){}
  }
  Object.keys(SJOBS).forEach(jk=>{ sRender(jk); sKeptBar(jk); });   /* 비어 있어도 안내문은 띄운다 */
}

/* 어제 대비 — 기준일별 진도를 남겨 둔다 */
/* 어제 대비 — 업체별·유니트별·종류별로 따로 남겨 둔다.
   예전에는 동 전체 합계만 남겨서, 칸 하나(유니트 FN6 등)의 오늘 값에서
   동 전체의 어제 값을 빼는 바람에 '전일 -1716개' 같은 엉터리가 나왔다. */
const SNAPV=2;
function sSnapCalc(g){
  const cur={v:SNAPV,all:{},unit:{},maker:{},kind:{}};
  g.names.forEach((nm,i)=>{
    let q=0,w=0;
    g.rows.forEach(r=>{ if(r.st[i]){ q+=r.qty; w+=r.wgt; } });
    cur.all[nm]={q:q,w:w};
  });
  ['unit','maker','kind'].forEach(by=>{
    g.rows.forEach(r=>{
      const k=r[by];
      if(!cur[by][k])cur[by][k]={};
      g.names.forEach((nm,i)=>{
        if(!cur[by][k][nm])cur[by][k][nm]={q:0,w:0};
        if(r.st[i]){ cur[by][k][nm].q+=r.qty; cur[by][k][nm].w+=r.wgt; }
      });
    });
  });
  return cur;
}
async function sSnap(name){
  const g=WSTAT[name]; if(!g||!g.base)return;
  const key='status_snap_'+name;
  let hist={}; try{ hist=(await dbGet(key))||{}; }catch(_){}
  /* 예전 형식(동 전체 합계만)은 버린다 — 칸별 비교에 쓸 수 없다 */
  Object.keys(hist).forEach(d=>{ if(!hist[d]||hist[d].v!==SNAPV)delete hist[d]; });
  g.prev=null; g.prevDate='';
  const before=Object.keys(hist).sort().filter(d=>d<g.base);
  if(before.length){ g.prevDate=before[before.length-1]; g.prev=hist[g.prevDate]; }
  hist[g.base]=sSnapCalc(g);
  const days=Object.keys(hist).sort();
  while(days.length>60)delete hist[days.shift()];
  try{ await dbSet(key,hist); }catch(_){}
}

async function sReset(jk){
  sNamesOf(jk).forEach(n=>delete WSTAT[n]);
  SOPEN=''; SPART[jk]='';
  const i=sEl('sFiles',jk); if(i)i.value='';
  const m=sEl('sMsg',jk); if(m)m.style.display='none';
  if(!Object.keys(WSTAT).length){ SSAVED=0; try{ await dbSet(SCACHE,null); }catch(_){} }
  else await sStore();
  sRender(jk); sKeptBar(jk);
}

/* ---------------- 집계 ---------------- */
function sLateDays(jk){ const e=sEl('sLate',jk); const v=e?parseInt(e.value,10):7; return isFinite(v)?v:7; }
function sByWgt(jk){ const e=sEl('sBase',jk); return !e||e.value==='wgt'; }

function sCalc(rows,by,base,lateN,N){
  const m=new Map();
  rows.forEach(r=>{
    const k=r[by];
    if(!m.has(k))m.set(k,{q:0,w:0,rows:[],st:Array.from({length:N},()=>({q:0,w:0,late:0,lateRows:[]}))});
    const o=m.get(k); o.q+=r.qty; o.w+=r.wgt; o.rows.push(r);
  });
  m.forEach(o=>{
    o.rows.forEach(r=>{
      for(let i=0;i<N;i++){
        if(r.st[i]){ o.st[i].q+=r.qty; o.st[i].w+=r.wgt; }
        else if(i>0&&r.st[i-1]&&base&&sDays(r.st[i-1],base)>lateN){
          o.st[i].late+=r.qty; o.st[i].lateRows.push(r);   /* 앞 공정 끝난 지 N일 넘게 멈춤 */
        }
      }
    });
  });
  return m;
}

/* 전일 대비 표기 — 늘었으면 +, 줄었으면 − */
function sDelta(d,s){
  if(!d)return '';
  const dq=s.q-d.q, dw=(s.w-d.w)/1000;
  if(!dq&&Math.abs(dw)<0.05)return '';
  const sg=n=>(n>0?'+':(n<0?'\u2212':''))+Math.abs(n).toLocaleString();
  const sf=n=>(n>0?'+':(n<0?'\u2212':''))+sFmtT(Math.abs(n));
  return '<i class="dl'+(dq<0||dw<0?' dn':'')+'">전일 '+sg(dq)+'개 · '+sf(dw)+'t</i>';
}
function sCell(jk,g,o,i,gname,by,key){
  const s=o.st[i];
  const pct = sByWgt(jk) ? (o.w?s.w/o.w*100:0) : (o.q?s.q/o.q*100:0);
  const cls = s.late>0?'r':(pct>=99.95?'g':'n');
  /* 같은 칸(이 업체·이 유니트)의 어제 값하고만 견준다 */
  const pv = g.prev&&g.prev[by]&&g.prev[by][key] ? g.prev[by][key][g.names[i]] : null;
  return '<td class="pc" onclick="sOpen(\''+jk+'\',\''+gname+'|'+by+'|'+key+'|'+i+'\')">'
    +'<div class="cell2 '+cls+'"><b>'+pct.toFixed(0)+'<i>%</i></b>'
    +'<i class="qw">'+s.q.toLocaleString()+'개 · '+sFmtT(s.w/1000)+'t</i>'
    +sDelta(pv,s)
    +(s.late?'<i class="lg">멈춤 '+s.late.toLocaleString()+'개</i>':'')+'</div></td>';
}

/* 유니트 이름 차례대로 — FN1 < FN2 < FN3 < FN10 < SN2. 글자와 숫자를 나눠 견준다.
   '(유니트 없음)' 처럼 괄호로 시작하는 것은 늘 맨 뒤로 보낸다. */
function sNat(a,b){
  const A=String(a), B=String(b);
  /* 차례 : 영문·숫자로 시작하는 이름(FN1·SN7) → 한글 이름(양중박스) → 괄호('(유니트 없음)') */
  const rk=v=>/^[(（]/.test(v)?2:(/^[A-Za-z0-9]/.test(v)?0:1);
  const ra=rk(A), rb=rk(B);
  if(ra!==rb)return ra-rb;
  const ax=A.match(/(\d+|\D+)/g)||[], bx=B.match(/(\d+|\D+)/g)||[];
  for(let i=0;i<Math.max(ax.length,bx.length);i++){
    const x=ax[i], y=bx[i];
    if(x===undefined)return -1;
    if(y===undefined)return 1;
    const nx=/^\d+$/.test(x), ny=/^\d+$/.test(y);
    if(nx&&ny){ const d=parseInt(x,10)-parseInt(y,10); if(d)return d; }
    else { const d=x.localeCompare(y,'ko'); if(d)return d; }
  }
  return 0;
}

/* 한 유니트를 맡은 업체들 — 중량이 많은 순 */
function sMakers(o){
  const m=new Map();
  o.rows.forEach(r=>m.set(r.maker,(m.get(r.maker)||0)+r.wgt));
  return [...m.entries()].sort((a,b)=>b[1]-a[1]).map(e=>e[0]);
}
/* 한 묶음 안을 key(업체 또는 유니트)로 다시 나누고, 각자 맡은 세부구간을 붙인다.
   유니트별 표에서는 '업체 — 세부구간', 업체별 표에서는 '유니트 — 세부구간'.
   둘 다 중량이 많은 순. 세부구간이 없는 양식(ST 작업일보)은 이름만 나온다. */
function sPair(o,key){
  const m=new Map();
  o.rows.forEach(r=>{
    const k=r[key]||'(없음)';
    if(!m.has(k))m.set(k,{w:0,sub:new Map()});
    const e=m.get(k); e.w+=r.wgt;
    if(r.sub)e.sub.set(r.sub,(e.sub.get(r.sub)||0)+r.wgt);
  });
  /* 유니트를 늘어놓을 때는 이름 차례(FN1·FN2…), 업체는 중량 많은 순 */
  const ord = key==='unit' ? (a,b)=>sNat(a[0],b[0]) : (a,b)=>b[1].w-a[1].w;
  return [...m.entries()].sort(ord).map(([k,e])=>({
    name:k, subs:[...e.sub.entries()].sort((a,b)=>b[1]-a[1]).map(x=>x[0]) }));
}
const SPMAX=6, SPSUB=4;          /* 너무 길어지지 않게 자른다 */
function sPairHtml(list){
  if(!list.length)return '';
  const row=v=>'<span class="usub-r"><b>'+cut(v.name,18)+'</b><i>'
    +(v.subs.length?cut(v.subs.slice(0,SPSUB).join(' · '),52)
      +(v.subs.length>SPSUB?' +'+(v.subs.length-SPSUB):'') : '')+'</i></span>';
  return '<span class="usub">'+list.slice(0,SPMAX).map(row).join('')
    +(list.length>SPMAX?'<span class="usub-r more">그 밖 '+(list.length-SPMAX)+'곳</span>':'')+'</span>';
}

function sTable(jk,g,gname,by,title,base){
  const NM=g.names, N=NM.length;
  const m=sCalc(g.rows,by,base,sLateDays(jk),N);
  if(by==='unit'&&m.size<2)return '';            /* 유니트가 하나뿐이면 표를 내지 않는다 */
  /* 유니트는 이름 차례대로(FN1·FN2·FN3…), 업체·종류는 중량 많은 순 */
  const keys=[...m.keys()].sort(by==='unit'?sNat:(a,b)=>m.get(b).w-m.get(a).w);
  const head = by==='maker'?'협력업체':(by==='unit'?'유니트':'부재 종류');
  let h='<h3 class="sub-h">'+title+'</h3><div class="table-wrap"><table class="stbl"><thead><tr>'
    +'<th class="l">'+head+'</th><th style="width:104px">물량</th>'
    +NM.map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>';
  keys.forEach(k=>{
    const o=m.get(k);
    const sub = by==='unit'  ? sPairHtml(sPair(o,'maker'))
              : by==='maker' ? sPairHtml(sPair(o,'unit')) : '';
    h+='<tr><td class="l"><b>'+cut(k,40)+'</b>'+sub+'</td>'
      +'<td class="tot">'+o.q.toLocaleString()+'개<br><s>'+sFmtT(o.w/1000)+' t</s></td>'
      +NM.map((s,i)=>sCell(jk,g,o,i,gname,by,k)).join('')+'</tr>';
    const open=NM.map((s,i)=>gname+'|'+by+'|'+k+'|'+i).indexOf(SOPEN);
    if(open>=0)h+='<tr class="drow"><td colspan="'+(N+2)+'">'+sList(o,open,NM,by,base,sLateDays(jk))+'</td></tr>';
  });
  const tot={q:0,w:0,st:Array.from({length:N},()=>({q:0,w:0}))};
  m.forEach(o=>{ tot.q+=o.q; tot.w+=o.w; o.st.forEach((s,i)=>{tot.st[i].q+=s.q;tot.st[i].w+=s.w;}); });
  h+='<tr class="sumrow"><td class="l"><b>합계</b></td>'
    +'<td class="tot">'+tot.q.toLocaleString()+'개<br><s>'+sFmtT(tot.w/1000)+' t</s></td>'
    +NM.map((s,i)=>{
      const pct=sByWgt(jk)?(tot.w?tot.st[i].w/tot.w*100:0):(tot.q?tot.st[i].q/tot.q*100:0);
      const pv=g.prev&&g.prev.all?g.prev.all[NM[i]]:null;
      return '<td><div class="cell2 '+(pct>=99.95?'g':'n')+'"><b>'+pct.toFixed(0)+'<i>%</i></b>'
        +'<i class="qw">'+tot.st[i].q.toLocaleString()+'개 · '+sFmtT(tot.st[i].w/1000)+'t</i>'
        +sDelta(pv,tot.st[i])+'</div></td>';
    }).join('')+'</tr>';
  return h+'</tbody></table></div>';
}

/* 칸을 누르면 그 칸에서 아직 안 끝난 부재를 한 줄씩 펼친다 (시안 B).
   부재번호 · 진행 막대 · 현재 위치 · 완료일 · 대기 일수 · 반대쪽 기준 · 다음 할 일.
   오래 멈춘 순서로 세워서, 위에서부터 전화를 돌릴 수 있게 한다. */
const SOTHER={unit:'maker',maker:'unit',kind:'maker'};
const SOLBL ={unit:'업체',  maker:'유니트', kind:'업체'};
const SLCAP=200;

/* 이 부재가 끝낸 가장 앞선 공정 (i 앞쪽만). 하나도 없으면 -1 */
function sStage(r,i){
  for(let j=i-1;j>=0;j--) if(r.st[j])return j;
  return -1;
}
/* 대기 일수 색: 기준 일수 이내 회색 · 3배 이내 주황 · 그 위 빨강 */
function sWaitCls(d,lateN){
  if(d<0)return 'w0';
  if(d<=lateN)return 'w0';
  return d<=lateN*3?'w1':'w2';
}
function sBar(e,i){
  let h='<span class="steps">';
  for(let j=0;j<=i;j++){
    if(j)h+='<i class="ln'+(e.fill[j]?'':' e')+'"></i>';
    h+= e.fill[j] ? '<b class="sq">\u2713</b>'
                  : '<b class="sq '+(j===e.sj+1?'n':'e')+'"></b>';
  }
  const rem=i-e.sj;
  return h+'<em>'+(rem===1?NMX+' 남음':rem+'공정 남음')+'</em></span>';
}
let NMX='';

function sList(o,i,NM,by,base,lateN){
  const not=o.rows.filter(r=>!r.st[i]);
  if(!not.length)return '<div class="dnone">이 공정은 전부 끝났습니다.</div>';
  const other=SOTHER[by]||'maker';
  const lateSet=new Set(o.st[i].lateRows);
  NMX=NM[i];

  /* (현재 단계 + 부재번호) 로 한 줄씩 묶는다 */
  const g=new Map();
  not.forEach(r=>{
    const sj=sStage(r,i);
    const dt=sj>=0?r.st[sj]:'';
    /* 완료일까지 키에 넣는다. 같은 부재번호라도 날짜가 다르면 대기 일수가 다르므로
       묶으면 한 줄의 대기 일수가 실제와 어긋난다. */
    const k=sj+'\u0001'+r.mark+'\u0001'+dt;
    if(!g.has(k))g.set(k,{sj:sj,mark:r.mark,q:0,w:0,dt:dt,late:0,spec:r.spec,len:r.len,
                          who:new Map(),fill:Array.from({length:i+1},()=>true)});
    const e=g.get(k);
    e.q+=r.qty; e.w+=r.wgt;
    e.who.set(r[other],(e.who.get(r[other])||0)+r.wgt);
    if(lateSet.has(r))e.late+=r.qty;
    for(let j=0;j<=i;j++) if(!r.st[j]) e.fill[j]=false;
  });

  const list=[...g.values()];
  list.forEach(e=>{
    e.days = (e.dt&&base) ? sDays(e.dt,base) : -1;
    e.whoS = [...e.who.entries()].sort((x,y)=>y[1]-x[1]).map(x=>x[0]).join(', ');
  });
  list.sort((x,y)=>(y.sj-x.sj)||(y.days-x.days)||(y.q-x.q));

  const show=list.slice(0,SLCAP);
  let body='',last=null;
  show.forEach(e=>{
    if(e.sj!==last){
      last=e.sj;
      const sub=list.filter(x=>x.sj===e.sj);
      const sq=sub.reduce((a,x)=>a+x.q,0), sw=sub.reduce((a,x)=>a+x.w,0);
      const sl=sub.reduce((a,x)=>a+x.late,0);
      const lab = e.sj<0 ? '아직 '+NM[0]+' 전 — 손도 안 댄 것'
                         : NM[e.sj]+'까지 끝남 — 다음은 '+NM[e.sj+1]
                           +(e.sj===i-1?' (바로 할 수 있음)':'');
      body+='<tr class="dgrp"><td colspan="8">'+lab
        +'<span>'+sq.toLocaleString()+'개 · '+sFmtT(sw/1000)+' t</span>'
        +(sl?'<em>멈춤 '+sl.toLocaleString()+'개</em>':'')+'</td></tr>';
    }
    const nx = e.sj+1<=i ? NM[e.sj+1] : '';
    const act = nx==='출하' ? '출하 배차' : (nx?nx+' 투입':'');
    body+='<tr'+(e.late?' class="lt"':'')+'>'
      +'<td class="dmkc" title="'+cut(e.spec+' / L'+e.len,70)+'">'+cut(e.mark,34)+'</td>'
      +'<td class="dq">'+e.q.toLocaleString()+'개<s>'+sFmtT(e.w/1000)+' t</s></td>'
      +'<td>'+sBar(e,i)+'</td>'
      +'<td class="ds">'+(e.sj<0?'시작 전':NM[e.sj])+'</td>'
      +'<td class="ds nm">'+(e.dt?e.dt.slice(5):'—')+'</td>'
      +'<td><span class="wait '+sWaitCls(e.days,lateN)+'">'+(e.days<0?'—':e.days+'일')+'</span>'
        +(e.late?'<em class="ltm">멈춤 '+e.late+'</em>':'')+'</td>'
      +'<td class="ds">'+cut(e.whoS,24)+'</td>'
      +'<td class="ds">'+act+'</td></tr>';
  });

  const notQ=not.reduce((a,r)=>a+r.qty,0);
  const readyQ=not.filter(r=>sStage(r,i)===i-1).reduce((a,r)=>a+r.qty,0);
  const head='<div class="dhead">아직 '+NM[i]+' 안 끝난 부재 <strong>'+notQ.toLocaleString()+'개</strong>'
    +(i>0?' · 그중 '+NM[i-1]+'까지 끝나 바로 할 수 있는 것 <strong>'+readyQ.toLocaleString()+'개</strong>':'')
    +(o.st[i].late?' · 그중 <strong style="color:var(--err)">기준 '+lateN+'일을 넘겨 멈춘 것 '
        +o.st[i].late.toLocaleString()+'개</strong>':'')
    +' — 오래 멈춘 순서</div>';
  const note='대기 일수 = 현재 위치 공정이 끝난 뒤 지난 날. 색은 회색 '+lateN+'일 이하 · 주황 '
    +(lateN+1)+'~'+(lateN*3)+'일 · 빨강 '+(lateN*3+1)+'일 이상. '
    +'「멈춤」 배지는 위 표 '+NM[i]+' 칸의 멈춤 수와 같은 기준이라 '
    +(i>0?NM[i-1]:NM[0])+'까지 끝난 줄에만 붙습니다.';
  const foot = '<div class="dfoot">'
    +(list.length>show.length
        ? '전체 '+list.length+'줄 중 상위 '+SLCAP+'줄만 표시했습니다. 전부 보시려면 엑셀 받기를 쓰세요. '
        : '')
    +note+'</div>';

  return head+'<div class="table-wrap"><table class="dtbl"><thead><tr>'
    +'<th>부재번호</th><th class="dr">수량</th><th>'+NM.slice(0,i+1).join(' \u2192 ')+'</th>'
    +'<th>현재 위치</th><th>완료일</th><th>대기 일수</th><th>'+SOLBL[by]+'</th><th>다음 할 일</th>'
    +'</tr></thead><tbody>'+body+'</tbody></table></div>'+foot;
}
/* ───── 통합 묶음 ─────
   공사 안의 동·절을 하나로 합쳐 전체 물량을 먼저 보여준다. 실제로 저장하지 않고
   그릴 때만 만든다. 공정 이름이 서로 다르면 합칠 수 없으므로 만들지 않는다. */
const SALL='*통합*';
function sAllGroup(jk,all){
  if(all.length<2)return null;
  const f=WSTAT[all[0]], key=f.names.join('>');
  if(!all.every(n=>WSTAT[n].names.join('>')===key))return null;
  let rows=[], base='', prev='', files=[];
  all.forEach(n=>{ const g=WSTAT[n];
    rows=rows.concat(g.rows);
    if(g.base>base)base=g.base;
    if(g.prevDate&&g.prevDate>prev)prev=g.prevDate;
    if(files.indexOf(g.file)<0)files.push(g.file); });
  return {jk:jk,job:f.job,part:'통합',names:f.names,rows:rows,base:base,
          prevDate:prev,file:files.join(' / '),kind:f.kind,
          note:all.length+'개 구역을 합친 값입니다 — '+all.map(n=>WSTAT[n].part).join(' · ')};
}
function sOpen(jk,id){ SOPEN=(SOPEN===id?'':id); sRender(jk); }
function sSetPart(jk,n){ SPART[jk]=n; SOPEN=''; sRender(jk); }

/* ---------------- 그리기 ---------------- */
/* ───── 금일(기준일) 공정별 실적 ─────
   «오늘 무엇이 얼마나 넘어갔나» 는 누적 진도와 다른 질문이다.
   기준일에 날짜가 찍힌 줄만 세고, 그 아래에 유니트별로 쪼개 보여준다. */
function sTodayCalc(g,base){
  const N=g.names.length;
  const tot=Array.from({length:N},()=>({q:0,w:0}));
  const by=new Map();
  if(!base)return {tot:tot,by:by,any:false,dim:'unit'};
  /* 유니트가 둘 이상이면 유니트로, 아니면 업체로 쪼갠다 */
  const us=new Set(); g.rows.forEach(r=>us.add(r.unit));
  const dim = us.size>1 ? 'unit' : 'maker';
  let any=false;
  g.rows.forEach(r=>{
    for(let i=0;i<N;i++){
      if(r.st[i]!==base)continue;
      any=true;
      tot[i].q+=r.qty; tot[i].w+=r.wgt;
      const k=r[dim];
      if(!by.has(k))by.set(k,Array.from({length:N},()=>({q:0,w:0})));
      const c=by.get(k)[i]; c.q+=r.qty; c.w+=r.wgt;
    }
  });
  return {tot:tot,by:by,any:any,dim:dim};
}
function sTdCell(c,click,on){
  if(!c||(!c.q&&!c.w))return '<td class="tdyc zero">—</td>';
  return '<td class="tdyc'+(click?' pc':'')+(on?' on':'')+'"'
    +(click?' onclick="'+click+'"':'')+'><b>'+c.q.toLocaleString()+'</b><s>개</s>'
    +'<i>'+sFmtT(c.w/1000)+' t</i></td>';
}
/* 금일 칸을 누르면 그날 그 공정을 넘어간 부재를 펼친다 */
function sTdList(g,day,i){
  const NM=g.names;
  const rows=g.rows.filter(r=>r.st[i]===day);
  if(!rows.length)return '<div class="dnone">이 칸에 해당하는 부재가 없습니다.</div>';
  const m=new Map();
  rows.forEach(r=>{
    const k=r.unit+'\u0001'+r.maker+'\u0001'+r.mark+'\u0001'+r.spec+'\u0001'+r.len;
    if(!m.has(k))m.set(k,{unit:r.unit,maker:r.maker,mark:r.mark,spec:r.spec,len:r.len,q:0,w:0});
    const o=m.get(k); o.q+=r.qty; o.w+=r.wgt;
  });
  const list=[...m.values()].sort((a,b)=>b.w-a.w);
  const q=list.reduce((a,x)=>a+x.q,0), w=list.reduce((a,x)=>a+x.w,0);
  return '<div class="dhead">'+day+' 에 <strong>'+NM[i]+'</strong> 를 넘어간 부재 '
    +'<strong>'+q.toLocaleString()+'개</strong> · <strong>'+sFmtT(w/1000)+' t</strong></div>'
    +'<div class="table-wrap"><table class="dtbl"><thead><tr>'
    +'<th>부재번호</th><th>유니트</th><th>업체</th><th>규격</th>'
    +'<th class="dr">길이</th><th class="dr">수량</th><th class="dr">중량</th>'
    +'</tr></thead><tbody>'
    +list.map(o=>'<tr><td class="dmkc">'+cut(o.mark,34)+'</td>'
      +'<td class="ds">'+cut(o.unit,16)+'</td><td class="ds">'+cut(o.maker,20)+'</td>'
      +'<td class="ds">'+cut(o.spec,28)+'</td><td class="ds nm dr">'+(o.len||'')+'</td>'
      +'<td class="dq">'+o.q.toLocaleString()+'개</td>'
      +'<td class="dq">'+sFmtT(o.w/1000)+' t</td></tr>').join('')
    +'</tbody></table></div>';
}
/* «금일» 은 이 동의 마지막 기록일로 잡는다.
   공사 공통 기준일(가장 늦은 동의 날짜)로 재면, 기록이 하루라도 뜸한 동은
   늘 «실적 없음» 으로 나와 아무 쓸모가 없다. 쓴 날짜는 표에 적어 둔다. */
const SDOW=['일','월','화','수','목','금','토'];
function sDowTxt(d){
  const x=new Date(d+'T00:00:00');
  return isNaN(x)?'':' ('+SDOW[x.getDay()]+')';
}
/* 날짜가 이 표의 전부다. 제목 옆 작은 글씨가 아니라 눈에 먼저 들어오게 세운다. */
function sDayHead(title,day,note,sub){
  return '<div class="tdy-h"><div class="tdy-t">'+title
    +(sub?'<em>'+sub+'</em>':'')+'</div>'
    +(day?'<div class="tdy-d"><b>'+day+'</b><s>'+sDowTxt(day).trim()+'</s></div>':'')
    +(note?'<div class="tdy-n">'+note+'</div>':'')+'</div>';
}
function sToday(g,base){
  const NM=g.names, N=NM.length;
  const day=g.base||base;
  const T=sTodayCalc(g,day);
  const note = (day&&base&&day!==base)
    ? '이 동의 마지막 기록일입니다 · 공사 기준일 '+base+' 보다 '+sDays(day,base)+'일 앞섭니다'
    : '이 날짜로 기록된 것만 셉니다';
  const head=sDayHead('금일 공정별 물량',day,note,'');
  if(!T.any){
    return head+'<div class="tdy-none">'+(day||'—')+sDowTxt(day)+' 에 이 동에서 넘어간 물량이 없습니다.</div>';
  }
  const dshort=(day||'').slice(5)+sDowTxt(day);
  const jk=g.jk;
  const oid=n=>'TDY|'+g.part+'|'+n;
  let body='<tr><td class="l"><b>전체</b></td>'
    +T.tot.map((c,i)=>sTdCell(c,(c&&(c.q||c.w))?('sOpen(\''+jk+'\',\''+oid(i)+'\')'):'',
                              SOPEN===oid(i))).join('')+'</tr>';
  const opn=NM.map((n,i)=>oid(i)).indexOf(SOPEN);
  if(opn>=0)body+='<tr class="drow"><td colspan="'+(N+1)+'">'+sTdList(g,day,opn)+'</td></tr>';
  let h=head+'<div class="table-wrap"><table class="stbl tdy"><thead><tr>'
    +'<th class="l dcol">'+dshort+' 실적 <em>칸을 누르면 부재가 보입니다</em></th>'
    +NM.map(n=>'<th>'+n+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>';

  const lbl = T.dim==='unit' ? '유니트' : '업체';
  const keys=[...T.by.keys()].sort((a,b)=>{
    const wa=T.by.get(a).reduce((x,c)=>x+c.w,0), wb=T.by.get(b).reduce((x,c)=>x+c.w,0);
    return wb-wa; });
  h+=sDayHead('금일 공정별 물량 세부내역','','',lbl+'별')
    +'<div class="table-wrap"><table class="stbl tdy"><thead><tr>'
    +'<th class="l dcol">'+lbl+' <s>'+dshort+'</s></th>'
    +NM.map(n=>'<th>'+n+'</th>').join('')+'</tr></thead><tbody>';
  keys.forEach(k=>{
    h+='<tr><td class="l"><b>'+cut(k,30)+'</b></td>'+T.by.get(k).map(c=>sTdCell(c)).join('')+'</tr>';
  });
  h+='<tr class="sumrow"><td class="l"><b>합계</b></td>'+T.tot.map(c=>sTdCell(c)).join('')+'</tr>'
    +'</tbody></table></div>';
  return h;
}

function sRender(jk){
  const host=sEl('sBody',jk), top=sEl('sTop',jk), pbox=sEl('sParts',jk);
  if(!host)return;
  const all=sNamesOf(jk);
  if(!all.length){
    pbox.innerHTML=''; pbox.style.display='none'; top.innerHTML='';
    host.innerHTML='<div class="panel empty-hint">아직 올린 작업일보가 없습니다. 위에 파일을 올려 주세요.</div>';
    return;
  }
  /* 구역 탭 — 둘 이상이면 맨 앞에 '통합'. 처음 열면 통합이 보인다. */
  const agg=sAllGroup(jk,all);
  if(!agg&&!all.includes(SPART[jk]))SPART[jk]=all[0];
  if(agg&&SPART[jk]!==SALL&&!all.includes(SPART[jk]))SPART[jk]=SALL;
  if(all.length>1){
    const tabs=(agg?[SALL]:[]).concat(all);
    pbox.style.display='flex';
    pbox.innerHTML=tabs.map(n=>'<button class="part-tab'+(n===SPART[jk]?' active':'')
      +(n===SALL?' all':'')
      +'" onclick="sSetPart(\''+jk+'\',\''+n.replace(/'/g,"\\'")+'\')">'
      +(n===SALL?'통합':WSTAT[n].part)+'</button>').join('');
  }else{ pbox.innerHTML=''; pbox.style.display='none'; }

  /* 멈춤 판정 기준일 — 이 공사에서 가장 늦은 날짜로 통일한다.
     동마다 자기 마지막 기록일로 재면, 기록이 뜸한 동일수록 멈춤이 적게 잡혀 거꾸로 보인다. */
  let base=''; all.forEach(n=>{ if(WSTAT[n].base>base)base=WSTAT[n].base; });

  const g=(SPART[jk]===SALL&&agg)?agg:WSTAT[SPART[jk]], last=g.names.length-1;
  let tq=0,tw=0,dq=0,dw=0,late=0;
  g.rows.forEach(r=>{ tq+=r.qty; tw+=r.wgt; if(r.st[last]){dq+=r.qty;dw+=r.wgt;} });
  sCalc(g.rows,'maker',base,sLateDays(jk),g.names.length)
    .forEach(o=>o.st.forEach(s=>late+=s.late));

  top.innerHTML=
     '<div class="sum-box"><div class="lbl">전체 물량</div><div class="val">'+sFmtT(tw/1000)+'<span> t</span></div></div>'
    +'<div class="sum-box"><div class="lbl">출하 완료</div><div class="val" style="color:var(--ok)">'+sFmtT(dw/1000)+'<span> t</span></div></div>'
    +'<div class="sum-box"><div class="lbl">출하율</div><div class="val">'+(tw?dw/tw*100:0).toFixed(0)+'<span> %</span></div></div>'
    +'<div class="sum-box"><div class="lbl">멈춘 부재</div><div class="val" style="color:'+(late?'var(--err)':'var(--text)')+'">'+late.toLocaleString()+'<span> 개</span></div></div>'
    +'<div class="sum-box"><div class="lbl">기준일</div><div class="val" style="font-size:19px">'+(base||'—')+'</div></div>';

  host.innerHTML='<div class="panel"><h2>'+g.part+'</h2>'
    +(g.note?'<p class="desc">'+g.note+'</p>':'')
    +'<p class="desc">'+cut(g.file,80)+' · 마지막 기록일 '+(g.base||'—')
    +(g.prevDate?' · 전일 비교 '+g.prevDate:' · 전일 자료 없음 (내일 또 올리시면 하루치 진행분이 나옵니다)')+'</p>'
    +sToday(g,base)
    +sTable(jk,g,SPART[jk],'unit','유니트별 공정 진도',base)
    +sTable(jk,g,SPART[jk],'maker','업체별 공정 진도',base)
    +sTable(jk,g,SPART[jk],'kind','부재 종류별 공정 진도',base)
    +'</div>';
}

/* ===== 엑셀로 내려받기 =====
   공사 하나를 파일 하나로. 동(파트)마다 유니트별·업체별·종류별 시트를 만들고,
   맨 뒤에 멈춘 부재를 한 장에 모은다. */

function sRows(jk,g,by,base){
  const NM=g.names, N=NM.length;
  const m=sCalc(g.rows,by,base,sLateDays(jk),N);
  const keys=[...m.keys()].sort(by==='unit'?sNat:(a,b)=>m.get(b).w-m.get(a).w);
  const head=by==='maker'?'협력업체':(by==='unit'?'유니트':'부재 종류');
  const h1=[head, by==='unit'?'담당 업체':'', '수량(개)','중량(t)'];
  const h2=['','',''  ,''];
  NM.forEach(s=>{ h1.push(s,'','',''); h2.push('진도(%)','수량(개)','중량(t)','멈춤(개)'); });
  /* 머리글 2줄 — 1줄째는 공정 이름, 2줄째는 항목 */
  const aoa=[h1.map((v,i)=>i<4?v:(i%4===0?v:'')), h2];
  const tot={q:0,w:0,st:NM.map(()=>({q:0,w:0,late:0}))};
  keys.forEach(k=>{
    const o=m.get(k);
    const row=[k, by==='unit'?sMakers(o).join(', '):'', o.q, +(o.w/1000).toFixed(1)];
    NM.forEach((s,i)=>{
      const c=o.st[i];
      const pct=sByWgt(jk)?(o.w?c.w/o.w*100:0):(o.q?c.q/o.q*100:0);
      row.push(+pct.toFixed(1), c.q, +(c.w/1000).toFixed(1), c.late||'');
    });
    aoa.push(row);
    tot.q+=o.q; tot.w+=o.w;
    o.st.forEach((c,i)=>{tot.st[i].q+=c.q;tot.st[i].w+=c.w;tot.st[i].late+=c.late;});
  });
  const tr=['합계','',tot.q,+(tot.w/1000).toFixed(1)];
  NM.forEach((s,i)=>{
    const pct=sByWgt(jk)?(tot.w?tot.st[i].w/tot.w*100:0):(tot.q?tot.st[i].q/tot.q*100:0);
    tr.push(+pct.toFixed(1), tot.st[i].q, +(tot.st[i].w/1000).toFixed(1), tot.st[i].late||'');
  });
  aoa.push(tr);
  const widths=[22, by==='unit'?40:2, 10, 10].concat(NM.flatMap(()=>[9,9,9,9]));
  return {aoa:aoa, widths:widths, lastColIdx:4+N*4};
}

/* 멈춘 부재를 한 장에 — 어느 공정에서 며칠째 멈췄는지까지 */
function sLateRows(jk,base){
  const NM0=['동','유니트','협력업체','부재 종류','부재번호','규격','길이','수량(개)','중량(t)',
             '멈춘 공정','직전 공정','직전 완료일','멈춘 일수'];
  const aoa=[NM0];
  const lateN=sLateDays(jk);
  sNamesOf(jk).forEach(n=>{
    const g=WSTAT[n], NM=g.names;
    g.rows.forEach(r=>{
      for(let i=1;i<NM.length;i++){
        if(!r.st[i]&&r.st[i-1]&&base&&sDays(r.st[i-1],base)>lateN){
          aoa.push([g.part,r.unit,r.maker,r.kind,r.mark,r.spec,r.len,r.qty,
                    +(r.wgt/1000).toFixed(3),NM[i],NM[i-1],r.st[i-1],sDays(r.st[i-1],base)]);
          break;                       /* 가장 앞서 막힌 공정 하나만 */
        }
      }
    });
  });
  aoa.sort((a,b)=>a===aoa[0]||b===aoa[0]?0:(b[12]-a[12]));
  return {aoa:aoa, widths:[10,12,18,14,24,20,9,9,10,10,10,12,10], lastColIdx:13};
}

/* 부재 하나에 한 줄 — 공정 칸에 완료일이 들어간다.
   어느 공정 열을 '비어 있음'으로 거르면 그 공정이 안 끝난 부재번호가 바로 나온다. */
function sPartRows(jk,g,base){
  const NM=g.names;
  const head=['동','유니트','협력업체','부재 종류','부재번호','규격','길이','수량(개)','중량(t)']
    .concat(NM.map(n=>n+' 완료일'))
    .concat(['현재 단계','다음 공정','대기 일수','멈춤']);
  const aoa=[head];
  const lateN=sLateDays(jk);
  g.rows.forEach(r=>{
    let doneTo=-1;
    for(let i=0;i<NM.length;i++){ if(r.st[i])doneTo=i; else break; }
    const nextI=doneTo+1;
    const wait=(doneTo>=0&&nextI<NM.length&&base)?sDays(r.st[doneTo],base):'';
    aoa.push([g.part,r.unit,r.maker,r.kind,r.mark,r.spec,r.len,r.qty,+(r.wgt/1000).toFixed(3)]
      .concat(NM.map((n,i)=>r.st[i]||''))
      .concat([ doneTo<0?'시작 전':NM[doneTo],
                nextI>=NM.length?'완료':NM[nextI],
                nextI>=NM.length?'':wait,
                (wait!==''&&wait>lateN)?'O':'' ]));
  });
  const W=[10,12,18,14,24,20,9,9,10].concat(NM.map(()=>12)).concat([10,10,10,7]);
  const last=head.length;
  return {aoa:aoa,widths:W,lastColIdx:last,filterRef:'A1:'+colLetter(last)+'1'};
}

function sExport(jk){
  const all=sNamesOf(jk);
  if(!all.length)return alert('먼저 작업일보를 올려 주세요.');
  let base=''; all.forEach(n=>{ if(WSTAT[n].base>base)base=WSTAT[n].base; });
  const sheets=[];
  /* 요약 */
  const sum=[['공사',SJOBS[jk].title],['기준일',base],
             ['진도 기준',sByWgt(jk)?'중량(t)':'개수'],['멈춤 판정',sLateDays(jk)+'일 넘게'],
             ['만든 날짜',stamp()],[],
             ['구역','부재(개)','중량(t)','출하(개)','출하(t)','출하율(%)','멈춘 부재(개)','마지막 기록일','원본 파일']];
  all.forEach(n=>{
    const g=WSTAT[n], last=g.names.length-1;
    let tq=0,tw=0,dq=0,dw=0,late=0;
    g.rows.forEach(r=>{ tq+=r.qty; tw+=r.wgt; if(r.st[last]){dq+=r.qty;dw+=r.wgt;} });
    sCalc(g.rows,'maker',base,sLateDays(jk),g.names.length).forEach(o=>o.st.forEach(c=>late+=c.late));
    sum.push([g.part,tq,+(tw/1000).toFixed(1),dq,+(dw/1000).toFixed(1),
              +(tw?dw/tw*100:0).toFixed(1),late,g.base,g.file]);
  });
  sheets.push({name:'요약',aoa:sum,widths:[16,12,12,12,12,12,14,14,40],lastColIdx:9});
  /* 동마다 세 장씩 */
  all.forEach(n=>{
    const g=WSTAT[n];
    [['unit','유니트별'],['maker','업체별'],['kind','종류별']].forEach(([by,lbl])=>{
      if(by==='unit'){
        const cnt=new Set(g.rows.map(r=>r.unit)).size;
        if(cnt<2)return;
      }
      const d=sRows(jk,g,by,base);
      sheets.push({name:g.part+' '+lbl,aoa:d.aoa,widths:d.widths,lastColIdx:d.lastColIdx,freezeRow:2});
    });
    const pr=sPartRows(jk,g,base);
    sheets.push({name:g.part+' 부재목록',aoa:pr.aoa,widths:pr.widths,
                 lastColIdx:pr.lastColIdx,freezeRow:1,filterRef:pr.filterRef});
  });
  const lr=sLateRows(jk,base);
  sheets.push({name:'멈춘 부재',aoa:lr.aoa,widths:lr.widths,lastColIdx:lr.lastColIdx,
               freezeRow:1,filterRef:'A1:M1'});
  saveBookMulti({file:SJOBS[jk].title.replace(/\s/g,'')+'_공정현황_'+stamp()+'.xlsx',sheets:sheets});
}
