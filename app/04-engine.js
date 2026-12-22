
function LKEY(k){return 'hanmaek_loc_'+k;}

function dv(k,id){const e=document.getElementById(id+'-'+k);return e?e.value.trim():'';}

function dset(k,id,v){const e=document.getElementById(id+'-'+k);if(e)e.value=v;}

/* 위치별 작업 상태 — 공정 순서대로 */


/* 상태 → 배지 색 계열 */

function statClass(s){
  for(const [p,list] of Object.entries(STATUS)) if(list.includes(s))
    return 'bd-'+(p==='가공장'?'가공':p==='제작장'?'제작':p==='도장장'?'도장':p==='포장장'?'포장':'출하');
  return 'bd-가공';
}

function fillStatus(key){
  const place=document.getElementById('lPlace-'+key).value;
  const all=document.getElementById('lStatAll-'+key).checked;
  const sel=document.getElementById('lStat-'+key);
  const keep=sel.value;
  const list=all?STATUS_ALL:(STATUS[place]||STATUS_ALL);
  sel.innerHTML='<option value="">— 상태 선택 —</option>'
    +list.map(s=>'<option'+(s===keep?' selected':'')+'>'+s+'</option>').join('')
    +'<option value="__etc">＋ 직접 입력</option>';
  toggleStatEtc(key);
}

function toggleStatEtc(key){
  const sel=document.getElementById('lStat-'+key);
  const inp=document.getElementById('lStatEtc-'+key);
  inp.style.display=(sel.value==='__etc')?'block':'none';
  if(sel.value!=='__etc')inp.value='';
}


/* ================= 저장소 =================
   localStorage 는 5MB 한도를 평면도 이미지와 나눠 써서 위치 기록이 저장되지 않는
   문제가 있었다. 용량이 훨씬 큰 IndexedDB 로 옮기고, 기존 데이터는 자동 이관한다. */
let DBP=null, DBOK=false;
const SAVED={};                 /* 마지막 저장 시각 표시용 */

function dbOpen(){
  if(DBP)return DBP;
  DBP=new Promise(res=>{
    let done=false;
    const fin=v=>{if(done)return;done=true;DBOK=!!v;if(!v)DBP=null;/* 실패는 캐시하지 않고 다음에 다시 시도 */res(v);};
    try{
      if(typeof indexedDB==='undefined'||!indexedDB)return fin(null);
      const rq=indexedDB.open('hanmaek',1);
      rq.onupgradeneeded=()=>{const d=rq.result;if(!d.objectStoreNames.contains('kv'))d.createObjectStore('kv');};
      rq.onsuccess=()=>fin(rq.result);
      rq.onerror=()=>fin(null);
      rq.onblocked=()=>fin(null);
      setTimeout(()=>fin(null),4000);          /* 응답이 없으면 대체 저장으로 넘어간다 */
    }catch(e){fin(null);}
  });
  return DBP;
}
/* IndexedDB 를 못 쓰는 환경(시크릿 모드·정책 차단)에서는 localStorage 로 넘어간다 */

function lsGet(k){try{const s=localStorage.getItem(k);return s?JSON.parse(s):null;}catch(e){return null;}}

function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true;}catch(e){return false;}}
async function dbGet(k){
  const d=await dbOpen();
  if(!d)return null;
  return new Promise(res=>{
    try{const r=d.transaction('kv','readonly').objectStore('kv').get(k);
      r.onsuccess=()=>res(r.result===undefined?null:r.result);r.onerror=()=>res(null);}
    catch(e){res(null);}
  });
}
async function dbSet(k,v){
  const d=await dbOpen();
  if(!d)return false;
  return new Promise(res=>{
    try{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);
      t.oncomplete=()=>res(true);t.onerror=()=>res(false);t.onabort=()=>res(false);}
    catch(e){res(false);}
  });
}

function stampNow(){const d=new Date(),p=n=>String(n).padStart(2,'0');
  return p(d.getHours())+':'+p(d.getMinutes())+':'+p(d.getSeconds());}

/* 저장 상태를 항상 눈에 보이게 */

function saveBadge(key,which,ok,where){
  SAVED[key]=SAVED[key]||{};
  SAVED[key][which]={ok:ok,at:stampNow(),where:where};
  const el=document.getElementById('saveState-'+key);
  if(!el)return;
  const n=(LOC[key]||[]).length, s=SAVED[key].loc;
  if(!s){el.innerHTML='💾 기록 '+n+'건';return;}
  if(s.ok){
    el.style.background='var(--ok-soft)';el.style.borderLeftColor='var(--ok)';
    el.innerHTML='💾 <strong>자동 저장됨</strong> · 기록 '+n+'건 · 마지막 저장 '+s.at
      +' <span style="color:var(--text-3)">— 이 브라우저에 보관되어 새로고침·재접속해도 남습니다'
      +(s.where==='ls'?' (보조 저장소 사용 중)':'')+'</span>';
  }else{
    el.style.background='var(--err-soft)';el.style.borderLeftColor='var(--err)';
    el.innerHTML='⚠️ <strong style="color:var(--err)">저장 실패</strong> — 기록 '+n+'건이 아직 파일로 보관되지 않았습니다.'
      +'<br>브라우저가 저장을 막고 있습니다(시크릿 모드 등). <strong>「🧳 전체 백업 받기」</strong>를 눌러 파일로 남겨 주세요.';
  }
}

/* ================= 공통 유틸 ================= */
/* BOM의 '*' 는 '해당없음' 표기이므로 화면·엑셀 모두에서 공백 처리 */

function clean(v){
  const s=String(v??'').trim();
  return (s==='*'||s==='-'||s.toLowerCase()==='nan')?'':s;
}

function num(v){
  const n=parseFloat(String(v??'').replace(/[^0-9.\-]/g,''));
  return isNaN(n)?0:n;
}

function r1(n){return Math.round(n*10)/10;}

/* ================= BOM 페이지 생성 ================= */


function col(key,cands){
  /* 사용자가 지정했거나 자동으로 연결한 표가 있으면 그것을 먼저 쓴다 */
  const dd=DATA[key];
  if(dd&&dd.map){ for(const k in C){ if(C[k]===cands)return dd.map[k]||null; } }
  const cols=DATA[key].cols, norm=s=>String(s).toUpperCase().replace(/[\s_().]/g,'');
  for(const c of cands){
    const hit=cols.find(x=>norm(x)===norm(c));
    if(hit)return hit;
  }
  return null;
}

function readFile(key,file,opt){
  const info=document.getElementById('info-'+key);
  info.style.display='block';info.className='file-info';
  info.innerHTML='⏳ 읽는 중... ('+file.name+')';
  const fr=new FileReader();
  fr.onload=ev=>{
    const buf=new Uint8Array(ev.target.result);
    bomLoad(key,buf,file.name,opt||{});
  };
  fr.readAsArrayBuffer(file);
}
function bomLoad(key,buf,fname,opt){
  const info=document.getElementById('info-'+key);
  try{
    const d=parseSheet(buf,opt);
    const prev=DATA[key];
    const map=(opt&&opt.keepMap&&prev&&prev.map)?prev.map:autoMap(d.cols);
    DATA[key]={rows:[],cols:d.cols,name:fname,map:map,buf:buf,parsed:d};
    const cItem=col(key,C.item),cAssm=col(key,C.assm),cMark=col(key,C.mark),cWgt=col(key,C.wgt);

    /* 요약(TOTAL) 행 분리 — 식별 열이 모두 비었는데 중량만 있는 행 */
    const isSummary=r=>{
      const keyEmpty=[cItem,cAssm,cMark].every(c=>!c||clean(r[c])==='');
      return keyEmpty&&cWgt&&num(r[cWgt])>0;
    };
    const summaries=d.rows.filter(isSummary);
    const data=d.rows.filter(r=>!isSummary(r));
    DATA[key].rows=data; SORT[key]=null;

    let realSum=0; data.forEach(r=>realSum+=num(r[cWgt]));
    let noteTotal='';
    if(summaries.length){
      const declared=summaries.reduce((s,r)=>s+num(r[cWgt]),0);
      const gap=r1(declared-realSum);
      noteTotal='<br><strong>TOTAL 요약행 '+summaries.length+'건 자동 제외</strong> (합계 중복 방지)'
        +'<br>&nbsp;&nbsp;&nbsp;· 파일에 적힌 TOTAL: '+r1(declared).toLocaleString()+' Kg'
        +'<br>&nbsp;&nbsp;&nbsp;· 실제 행 합계: <strong>'+r1(realSum).toLocaleString()+' Kg</strong>'
        +(Math.abs(gap)>0.5?'<br>&nbsp;&nbsp;&nbsp;· ⚠️ 원본 파일 자체 오차 '+gap.toLocaleString()+' Kg':'');
    }
    info.className='file-info';
    info.innerHTML='<strong>'+clean(fname)+'</strong><br>형식: '+d.mode
      +'<br>시트 「'+clean(d.sheet)+'」 · <strong>머리글 '+(d.headerRow+1)+'행</strong>'
      +' · 데이터 <strong>'+data.length.toLocaleString()+'행</strong> · 열 '+d.cols.length+'개'+noteTotal;

    mapUI('cmap-'+key,{d:d,map:DATA[key].map},chg=>{
      if(chg)bomLoad(key,buf,fname,{sheet:chg.sheet,headerRow:chg.headerRow});
      else{ bomRemap(key); }
    });
    document.getElementById('search-'+key).style.display='block';
    fillFilters(key);render(key);locRender(key);
  }catch(err){
    info.className='file-info err';
    info.innerHTML='❌ 읽기 실패: '+err.message;
  }
}
function bomRemap(key){
  const d=DATA[key]; if(!d||!d.parsed)return;
  const cItem=col(key,C.item),cAssm=col(key,C.assm),cMark=col(key,C.mark),cWgt=col(key,C.wgt);
  const isSummary=r=>{
    const keyEmpty=[cItem,cAssm,cMark].every(c=>!c||clean(r[c])==='');
    return keyEmpty&&cWgt&&num(r[cWgt])>0;
  };
  d.rows=d.parsed.rows.filter(r=>!isSummary(r));
  SORT[key]=null;
  fillFilters(key);render(key);
}

function fillFilters(key){
  const d=DATA[key];
  [['fItem-',C.item,'ITEM'],['fKm-',C.km,'KM'],['fMatl-',C.matl,'재질']].forEach(([pre,cands,lbl])=>{
    const c=col(key,cands),sel=document.getElementById(pre+key);
    sel.innerHTML='<option value="">'+lbl+' 전체</option>';
    if(!c){sel.disabled=true;return;}
    sel.disabled=false;
    [...new Set(d.rows.map(r=>clean(r[c])).filter(v=>v))].sort()
      .forEach(v=>sel.insertAdjacentHTML('beforeend','<option>'+v+'</option>'));
  });
}

/* ================= 검색 · 집계 · 렌더 ================= */

function render(key){
  const d=DATA[key];if(!d)return;
  const gv=id=>document.getElementById(id+'-'+key).value.trim().toLowerCase();
  const terms=gv('q')?gv('q').split(/\s+/):[];
  const tDesc=gv('qDesc')?gv('qDesc').split(/\s+/):[];
  const tThk=gv('qThk');
  const tRmk=gv('qRmk')?gv('qRmk').split(/\s+/):[];

  const cItem=col(key,C.item),cKm=col(key,C.km),cMatl=col(key,C.matl);
  const cDesc=col(key,C.desc),cThk=col(key,C.thk),cRmk=col(key,C.rmk);
  const cAssmA=col(key,C.assm),cPaintA=col(key,C.paint);
  const vItem=document.getElementById('fItem-'+key).value;
  const vKm=document.getElementById('fKm-'+key).value;
  const vMatl=document.getElementById('fMatl-'+key).value;

  const rows=d.rows.filter(r=>{
    if(vItem&&cItem&&clean(r[cItem])!==vItem)return false;
    if(vKm&&cKm&&clean(r[cKm])!==vKm)return false;
    if(vMatl&&cMatl&&clean(r[cMatl])!==vMatl)return false;
    if(tDesc.length){
      const s=clean(r[cDesc]).toLowerCase();
      if(!tDesc.every(t=>s.includes(t)))return false;
    }
    if(tThk){ /* THK 는 완전일치 */
      if(num(clean(r[cThk]))!==num(tThk))return false;
      if(clean(r[cThk])==='')return false;
    }
    if(tRmk.length){
      const s=clean(r[cRmk]).toLowerCase();
      if(!tRmk.every(t=>s.includes(t)))return false;
    }
    if(terms.length){
      const blob=Object.values(r).map(clean).join(' ').toLowerCase();
      if(!terms.every(t=>blob.includes(t)))return false;
    }
    return true;
  });

  const agg=!!AGG[key];   /* 집계 버튼 상태 (버튼에는 .checked 가 없다) */
  const cMark=col(key,C.mark),cQty=col(key,C.qty),cWgt=col(key,C.wgt);
  let out,cols;

  if(agg&&cMark){
    const m=new Map();
    rows.forEach(r=>{
      const k=clean(r[cMark])||'(부재번호 없음)';
      if(!m.has(k))m.set(k,{n:0,qty:0,wgt:0,paint:0,assm:new Set(),src:r});
      const o=m.get(k);o.n++;o.qty+=num(r[cQty]);o.wgt+=num(r[cWgt]);
      if(cPaintA)o.paint+=num(r[cPaintA]);
      if(cAssmA){const a=clean(r[cAssmA]);if(a)o.assm.add(a);}
    });
    out=[...m.entries()].map(([mark,o])=>{
      const s=o.src,row={'부재번호':mark};
      if(cAssmA){const L=[...o.assm];row['ASSM-MK']=L.length<=1?(L[0]||''):(L[0]+' 외 '+(L.length-1));}
      if(cItem)row['ITEM']=clean(s[cItem]);
      if(cKm)row['KM']=clean(s[cKm]);
      if(cDesc)row['규격']=clean(s[cDesc]);
      if(cThk)row['THK']=clean(s[cThk]);
      if(col(key,C.wide))row['WIDE']=clean(s[col(key,C.wide)]);
      if(col(key,C.len))row['LENGTH']=clean(s[col(key,C.len)]);
      row['총수량']=o.qty;
      row['총중량(Kg)']=r1(o.wgt);
      if(cPaintA)row['총도장']=r1(o.paint);
      if(cMatl)row['재질']=clean(s[cMatl]);
      row['등장행수']=o.n;
      if(cRmk)row['비고']=clean(s[cRmk]);
      return row;
    });
    cols=out.length?Object.keys(out[0]):[];
  }else{
    const pick=[C.mark,C.assm,C.item,C.km,C.desc,C.thk,C.wide,C.len,C.qty,C.wgt,C.matl,C.grid,C.finish,C.rmk]
      .map(c=>col(key,c)).filter(Boolean);
    cols=pick.length?pick:d.cols;
    out=rows.map(r=>{const o={};cols.forEach(c=>o[c]=clean(r[c]));return o;});
  }

  const s=SORT[key];
  if(s&&cols.includes(s.c)){
    out.sort((a,b)=>{
      const x=a[s.c],y=b[s.c],nx=parseFloat(x),ny=parseFloat(y);
      const cmp=(!isNaN(nx)&&!isNaN(ny)&&String(x)!==''&&String(y)!=='')?nx-ny:String(x).localeCompare(String(y),'ko');
      return s.asc?cmp:-cmp;
    });
  }

  VIEW[key]={rows:out,cols:cols,agg:agg,raw:rows};
  drawSummary(key,rows,out,agg,cQty,cWgt,cMark);
  drawTable(key,[...terms,...tDesc,...tRmk]);
}

function drawSummary(key,raw,out,agg,cQty,cWgt,cMark){
  let qty=0,wgt=0;
  raw.forEach(r=>{qty+=num(r[cQty]);wgt+=num(r[cWgt]);});
  const marks=agg?out.length:new Set(raw.map(r=>clean(r[cMark])).filter(v=>v)).size;
  document.getElementById('sum-'+key).innerHTML=`
    <div class="sum-box"><div class="lbl">검색된 행</div><div class="val">${raw.length.toLocaleString()}<span> 행</span></div></div>
    <div class="sum-box"><div class="lbl">고유 부재번호</div><div class="val">${marks.toLocaleString()}<span> 종</span></div></div>
    <div class="sum-box"><div class="lbl">총 수량</div><div class="val">${qty.toLocaleString()}<span> EA</span></div></div>
    <div class="sum-box"><div class="lbl">총 중량</div><div class="val">${r1(wgt).toLocaleString()}<span> Kg</span></div></div>
    <div class="sum-box"><div class="lbl">환산 중량</div><div class="val">${(Math.round(wgt/100)/10).toLocaleString()}<span> ton</span></div></div>`;
}

function hl(v,terms){
  let s=String(v??'');
  if(!s||!terms.length)return s;
  terms.filter(Boolean).forEach(t=>{
    const re=new RegExp('('+t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','gi');
    s=s.replace(re,'<mark>$1</mark>');
  });
  return s;
}

function drawTable(key,terms){
  const v=VIEW[key],tbl=document.getElementById('tbl-'+key);
  const thead=tbl.querySelector('thead'),tbody=tbl.querySelector('tbody');
  if(!v.rows.length){
    thead.innerHTML='';tbody.innerHTML='<tr><td class="empty">조건에 맞는 부재가 없습니다.</td></tr>';return;
  }
  thead.innerHTML='<tr>'+v.cols.map(c=>{
    const s=SORT[key],ar=(s&&s.c===c)?(s.asc?' ▲':' ▼'):'';
    return '<th onclick="doSort(\''+key+'\',\''+String(c).replace(/'/g,"\\'")+'\')">'+c+ar+'</th>';
  }).join('')+'</tr>';
  const MAX=800;
  tbody.innerHTML=v.rows.slice(0,MAX).map(r=>'<tr>'+v.cols.map(c=>{
    const val=r[c];
    const isNum=typeof val==='number'||(/^-?[\d,.]+$/.test(String(val))&&String(val)!=='');
    const isMark=/부재번호|MARK/i.test(c);
    return '<td class="'+(isNum?'num ':'')+(isMark?'mark':'')+'">'+hl(val,terms)+'</td>';
  }).join('')+'</tr>').join('')
  +(v.rows.length>MAX?'<tr><td colspan="'+v.cols.length+'" class="empty">화면에는 '+MAX+'행까지만 표시됩니다. 전체 '+v.rows.length.toLocaleString()+'행은 엑셀 다운로드로 확인하세요.</td></tr>':'');
}

function doSort(key,c){
  const s=SORT[key];
  SORT[key]=(s&&s.c===c)?{c:c,asc:!s.asc}:{c:c,asc:true};
  render(key);
}

function resetSearch(key){
  ['q','qDesc','qThk','qRmk'].forEach(i=>document.getElementById(i+'-'+key).value='');
  ['fItem','fKm','fMatl'].forEach(i=>document.getElementById(i+'-'+key).value='');
  SORT[key]=null;render(key);
}

/* ================= 엑셀 다운로드 ================= */

/* '오늘' 은 반드시 로컬 달력으로 — toISOString 은 한국 새벽(00~09시)에 어제를 준다 */
function todayLocal(){ const d=new Date(),p=n=>String(n).padStart(2,'0');
  return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); }
function stamp(){
  const d=new Date(),p=n=>String(n).padStart(2,'0');
  return d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'_'+p(d.getHours())+p(d.getMinutes());
}
/* 규격류(THK/WIDE/LENGTH) — 왕복 변환이 완전히 일치할 때만 숫자로,
   아니면 원본 문자열 그대로 유지한다. '016','16mm','0.0' 등을 절대 변형하지 않음 */

function keepExact(v){
  const s=clean(v);
  if(s==='')return '';
  const n=Number(s);
  return (!isNaN(n)&&String(n)===s)?n:s;
}
/* 계산 대상(수량/중량/도장) — 원본이 비어있을 때만 공백, 0은 0으로 보존 */

function keepNum(v){
  const s=clean(v);
  if(s==='')return '';
  const n=Number(s.replace(/,/g,''));
  return isNaN(n)?s:n;
}
/* 엑셀 저장 엔진
   - 3행 헤더 고정, 2행 SUBTOTAL 총값, 4행 틀고정, 헤더 자동필터
   - SheetJS 0.18.5 는 틀고정 쓰기를 지원하지 않아 fflate 로 시트 XML 을 직접 패치한다 */

function colLetter(n){            /* 1 → A, 27 → AA (27열 이상 깨지던 문제 수정) */
  let out='';
  while(n>0){ const m=(n-1)%26; out=String.fromCharCode(65+m)+out; n=(n-1-m)/26; }
  return out||'A';
}
/* 시트 하나를 만들어 돌려준다 */
function makeSheet(sp){
  const ws=XLSX.utils.aoa_to_sheet(sp.aoa);
  const lastCol=colLetter(sp.lastColIdx||(sp.aoa[0]?sp.aoa[0].length:1));
  ws['!ref']='A1:'+lastCol+Math.max(4,sp.aoa.length);
  (sp.formulas||[]).forEach(([cell,f])=>{ws[cell]={t:'n',f:f};});
  if(sp.widths)ws['!cols']=sp.widths.map(w=>({wch:w}));
  if(sp.filterRef)ws['!autofilter']={ref:sp.filterRef};
  return ws;
}
/* 여러 시트를 한 파일로 저장. 시트마다 틀고정 행을 따로 지정한다.
   SheetJS 0.18.5 는 틀고정 쓰기를 지원하지 않아 fflate 로 시트 XML 을 직접 패치한다. */
function saveBookMulti(opt){
  const wb=XLSX.utils.book_new();
  const used={};
  const order=[];
  opt.sheets.forEach(sp=>{
    let nm=String(sp.name||'Sheet').replace(/[\\/?*\[\]:]/g,' ').slice(0,31);
    used[nm]=(used[nm]||0)+1;
    if(used[nm]>1)nm=(nm.slice(0,28)+'_'+used[nm]);
    XLSX.utils.book_append_sheet(wb,makeSheet(sp),nm);
    order.push(sp.freezeRow||0);
  });
  const buf=XLSX.write(wb,{type:'array',bookType:'xlsx'});
  let bytes;
  try{
    const files=fflate.unzipSync(new Uint8Array(buf));
    order.forEach((fr,idx)=>{
      if(!fr)return;
      const path=Object.keys(files).find(k=>new RegExp('xl/worksheets/sheet'+(idx+1)+'\\.xml$').test(k));
      if(!path)return;
      let xml=fflate.strFromU8(files[path]);
      const pane='<sheetView workbookViewId="0">'
        +'<pane ySplit="'+fr+'" topLeftCell="A'+(fr+1)+'" activePane="bottomLeft" state="frozen"/>'
        +'<selection pane="bottomLeft" activeCell="A'+(fr+1)+'" sqref="A'+(fr+1)+'"/></sheetView>';
      xml=xml.replace('<sheetView workbookViewId="0"/>',pane);
      files[path]=fflate.strToU8(xml);
    });
    bytes=fflate.zipSync(files);
  }catch(e){
    console.warn('틀고정 주입 실패 — 틀고정 없이 저장합니다.',e);
    bytes=new Uint8Array(buf);
  }
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const a=document.createElement('a');
  a.href=url;a.download=opt.file;document.body.appendChild(a);a.click();
  document.body.removeChild(a);setTimeout(()=>URL.revokeObjectURL(url),1500);
}
/* 기존 단일 시트 저장 — 헤더 3행 / 2행 SUBTOTAL / 4행 틀고정 / 헤더 필터 */
function saveBook(opt){
  saveBookMulti({file:opt.file,sheets:[{
    name:opt.sheet, aoa:opt.aoa, lastColIdx:opt.lastColIdx,
    formulas:opt.formulas, widths:opt.widths, filterRef:opt.filterRef, freezeRow:3
  }]});
}

function nz(v){const s=clean(v);return s===''?'':s;}

/* 양식 1 : 검색 결과 (첨부 양식 — 3행부터 헤더) */

function exportSearch(key){
  const d=DATA[key],v=VIEW[key];
  if(!v||!v.raw.length)return alert('다운로드할 검색 결과가 없습니다.');
  const g=c=>col(key,c);
  const cRev=g(C.rev);
  const head=['NO','ITEM','ASSM-MK','MARK','DESCRIPTION','THK','WIDE','LENGTH','TOTALQTY','WEIGHT(Kg)','PAINT','MATL','REMARK', cRev||'REV. COMMENT'];
  const body=v.raw.map((r,i)=>[
    i+1,
    nz(r[g(C.item)]), nz(r[g(C.assm)]), nz(r[g(C.mark)]), nz(r[g(C.desc)]),
    keepExact(r[g(C.thk)]), keepExact(r[g(C.wide)]), keepExact(r[g(C.len)]),
    keepNum(r[g(C.qty)]), keepNum(r[g(C.wgt)]), keepNum(r[g(C.paint)]),
    nz(r[g(C.matl)]), nz(r[g(C.rmk)]), cRev?nz(r[cRev]):''
  ]);
  const tq=body.reduce((s,r)=>s+(Number(r[8])||0),0);
  const tw=body.reduce((s,r)=>s+(Number(r[9])||0),0);
  /* 총값은 2행 SUBTOTAL 수식이 담당 — 하단 합계행을 두면 이중 합산되므로 넣지 않음 */
  saveBook({
    aoa:[[],[],head,...body],
    lastColIdx:14,                       /* N열 */
    formulas:[['I2','SUBTOTAL(9,I3:I1048576)'],['J2','SUBTOTAL(9,J3:J1048576)']],
    filterRef:'A3:N3',
    widths:[6,12,16,20,26,7,8,9,10,12,9,10,20,18],
    sheet:'검색결과',
    file:PROJECTS[key].title.replace(/\s/g,'')+'_검색결과_'+stamp()+'.xlsx'
  });
  console.log('검색결과 총수량',tq,'총중량',r1(tw));
}

/* 양식 2 : 소부재 발주 — 사용자 제공 '소부재_발주_양식.xlsx' 서식 그대로
   A:NO B:ASSM-MK C:MARK D:DESCRIPTION E:THK F:WIDE G:LENGTH H:MATL I:TOTALQTY J:WEIGHT(Kg) K:PAINT
   머리글 3행 / 본문 4행부터 / 마지막 행 합계 */

function exportOrder(key){
  const v=VIEW[key], d=DATA[key];
  if(!v||!v.rows.length)return alert('다운로드할 검색 결과가 없습니다.');
  /* 업체명은 파일 제목과 작업지시 기록의 기준이므로 먼저 확인한다 */
  const meta=(typeof woMeta==='function')?woMeta():null;
  if(meta&&!meta.maker){
    alert('업체명을 적어 주세요.\n파일 제목과 시트 이름, 작업지시 기록에 들어갑니다.');
    const el=document.getElementById('oMaker'); if(el)el.focus();
    return;
  }
  if(!v.agg&&!confirm('현재 집계가 꺼져 있어 원본 행이 그대로 나갑니다.\n소부재 발주서는 보통 집계 ON 상태로 뽑습니다. 계속할까요?'))return;
  const g=c=>col(key,c);
  /* 양식 9열 — NO·ASSM-MK 없이 MARK 부터 */
  const rows=v.rows.map(r=>[
    nz(r['부재번호']  ?? r[g(C.mark)]),
    nz(r['규격']      ?? r[g(C.desc)]),
    keepExact(r['THK']    ?? r[g(C.thk)]),
    keepExact(r['WIDE']   ?? r[g(C.wide)]),
    keepExact(r['LENGTH'] ?? r[g(C.len)]),
    nz(r['재질']      ?? r[g(C.matl)]),
    keepNum(r['총수량']     ?? r[g(C.qty)]),
    keepNum(r['총중량(Kg)'] ?? r[g(C.wgt)]),
    keepNum(r['총도장']     ?? r[g(C.paint)])
  ]);
  /* BOM 원본 시트 — 올리신 파일을 그대로 한 장 더 넣는다 */
  const bom = (d&&d.cols&&d.rows)
    ? { head:d.cols.slice(), rows:d.rows.map(r=>d.cols.map(c=>{
        const x=r[c]; return (x===null||x===undefined)?'':x; })) }
    : null;

  const name = meta ? woName(meta)
                    : PROJECTS[key].title.replace(/\s/g,'')+'_소부재발주_'+stamp()+'.xlsx';
  const M = meta ? {no:meta.no,proj:meta.proj,topic:meta.topic,maker:meta.maker,file:name}
                 : {no:'',proj:PROJECTS[key].title,topic:'',maker:'',file:name};
  if(fxSave(rows,M,bom)){
    console.log('소부재 발주 양식 저장 —',rows.length,'행 —',name,
                '· 시트',fxSheetName(M.maker,M.topic),'· BOM 원본',bom?bom.rows.length:0,'행');
    if(meta&&typeof woLog==='function'){
      const sum=i=>rows.reduce((a,r)=>a+(parseFloat(String(r[i]).replace(/,/g,''))||0),0);
      woLog(meta,name,{qty:sum(6), wgt:sum(7), lines:rows.length});
    }
  }
}

/* ================= 📍 현장 위치 기록 (작업일보 Check list 기준) ================= */


/* ---- 작업일보 읽기 ----
   Check list 시트는 3행=공정 그룹명(병합), 4행=날짜/수량/중량, 5행부터 데이터 구조이므로
   'IDMK' 가 들어 있는 행을 찾아 헤더로 삼고, 바로 아래 행을 하위 헤더로 합쳐 열 이름을 만든다 */
/* 파일명에서 날짜를 읽어 오늘과 대조한다 (예: ..._26_08_26.xlsx / ..._260826.xlsx) */

function fileDate(name){
  let m=name.match(/(\d{2})[_\-.](\d{2})[_\-.](\d{2})(?!\d)/);
  if(m)return '20'+m[1]+'-'+m[2]+'-'+m[3];
  m=name.match(/(?:^|[^\d])(\d{2})(\d{2})(\d{2})(?!\d)/);
  if(m)return '20'+m[1]+'-'+m[2]+'-'+m[3];
  return '';
}

function readChk(key,file,infoId){
  const info=document.getElementById(infoId||('cinfo-'+key));
  info.style.display='block';info.className='file-info';
  info.innerHTML='⏳ 읽는 중... ('+file.name+')';
  const fr=new FileReader();
  fr.onload=ev=>{
    try{
      const wb=XLSX.read(new Uint8Array(ev.target.result),{type:'array',cellDates:true});
      /* Check list 시트 우선 선택 */
      let sn=wb.SheetNames.find(n=>/check\s*list|체크\s*리스트/i.test(n));
      if(!sn){
        sn=wb.SheetNames.find(n=>{
          const a=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:'',raw:false,range:0});
          return a.slice(0,15).some(r=>r.some(c=>/IDMK|ASSM|조립번호/i.test(String(c))));
        });
      }
      if(!sn)throw new Error('IDMK(조립번호) 열이 있는 시트를 찾지 못했습니다.');

      const aoa=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:'',raw:false});
      const norm=v=>String(v??'').replace(/\s+/g,' ').trim();
      /* 헤더 행 찾기 */
      let hr=-1;
      for(let i=0;i<Math.min(20,aoa.length);i++){
        if(aoa[i].some(c=>/^IDMK$|조립번호|ASSM/i.test(norm(c)))){hr=i;break;}
      }
      if(hr<0)throw new Error('IDMK 헤더 행을 찾지 못했습니다.');

      /* 하위 헤더 행 판정 (날짜/수량/중량 이 2개 이상) */
      const sub=aoa[hr+1]||[];
      const hasSub=sub.filter(c=>/^(날짜|수량|중량|출하중량|#번들)$/.test(norm(c))).length>=2;
      const subRow=hasSub?sub:null;

      /* 병합된 그룹명을 오른쪽으로 이어 붙여 복합 열 이름 생성 */
      const width=Math.max(...aoa.slice(hr,hr+2).map(r=>r.length));
      const names=[];let carry='';
      for(let c=0;c<width;c++){
        const g=norm(aoa[hr][c]);
        if(g)carry=g;
        const s=subRow?norm(subRow[c]):'';
        let n=s?((g||carry)+'_'+s):(g||'');
        if(!n)n='열'+(c+1);
        while(names.includes(n))n+='_';
        names.push(n);
      }

      const start=hr+(subRow?2:1);
      const rows=[];
      for(let i=start;i<aoa.length;i++){
        const r=aoa[i];if(!r)continue;
        const o={};let any=false;
        names.forEach((n,c)=>{const v=norm(r[c]);o[n]=v;if(v)any=true;});
        if(any)rows.push(o);
      }

      /* 핵심 열 자동 지정 */
      const find=(kw,ex)=>names.find(n=>!(ex||[]).includes(n)&&kw.some(k=>n.toUpperCase().includes(k.toUpperCase())));
      const map={
        id   : find(['IDMK'])||find(['조립번호'])||find(['ASSM'])||'',
        품명 : find(['품명'])||'',
        규격 : names.find(n=>/^규격/.test(n))||find(['규격','DESCRIPTION'])||'',
        길이 : names.find(n=>/^길이/.test(n))||find(['길이','LENGTH'])||'',
        수량 : names.find(n=>/^수량$/.test(n))||'',
        중량 : names.find(n=>/^중량$/.test(n))||'',
        도장면적: find(['도장면적'])||'',
        재질 : find(['재질','MATL'])||'',
        구분 : names.find(n=>/^구분$/.test(n))||'',
        절주 : find(['절주'])||'',
        업체 : find(['제작업체'])||'',
        출하순서: find(['출하순서'])||'',
        구간L: find(['구간 Level','구간Level','구간_Level'])||names.find(n=>/구간.*Level/i.test(n))||'',
        구간Y: names.find(n=>/구간\(Y\)/.test(n))||'',
        구간X: names.find(n=>/구간\(X\)/.test(n))||'',
        비고 : find(['Remark','비고'])||''
      };
      /* 공정 그룹 = '_날짜' 로 끝나는 열 */
      const stages=names.filter(n=>/_날짜$/.test(n)).map(n=>{
        const g=n.replace(/_날짜$/,'');
        return {name:g.replace(/\s+/g,''), 날짜:n,
                수량:names.find(x=>x===g+'_수량')||'',
                중량:names.find(x=>x===g+'_중량')||names.find(x=>x===g+'_출하중량')||''};
      });
      map.stages=stages;

      if(!map.id)throw new Error('IDMK 열을 특정하지 못했습니다.');
      /* IDMK 가 비어 있는 행(소계·여백 등)은 조회 대상에서 제외 */
      const data=rows.filter(r=>clean(r[map.id])!=='');
      if(!data.length)throw new Error('IDMK 값이 있는 데이터 행이 없습니다.');
      CHK[key]={rows:data,cols:names,map,sheet:sn,name:file.name};

      const tot=data.reduce((s,r)=>s+num(r[map.중량]),0);
      const fd=fileDate(file.name), today=todayLocal();
      let dnote='';
      if(fd&&fd!==today)dnote='<br>🔴 <strong>이 작업일보는 '+fd+' 자입니다. 오늘('+today+')이 아닙니다.</strong> 최신 파일이 맞는지 확인하세요.';
      else if(fd)dnote='<br>오늘('+fd+') 자 작업일보입니다.';
      CHK[key].날짜=fd||today;
      info.className=(fd&&fd!==today)?'file-info err':'file-info';
      info.innerHTML='<strong>'+file.name+'</strong> › 시트 「'+sn+'」'
        +'<br>개체 <strong>'+data.length.toLocaleString()+'기</strong> · '
        +'조립번호 <strong>'+new Set(data.map(r=>clean(r[map.id]))).size+'종</strong> · '
        +'총중량 <strong>'+r1(tot/1000).toLocaleString()+' ton</strong>'
        +'<br>인식된 공정: <strong>'+(stages.length?stages.map(s=>s.name).join(' → '):'없음')+'</strong>'
        +dnote;
      drawMap(key);
      locRender(key);
    }catch(err){
      info.className='file-info err';
      info.innerHTML='❌ 읽기 실패: '+err.message;
    }
  };
  fr.readAsArrayBuffer(file);
}

/* 인식 결과 확인 및 수동 변경 */

function drawMap(key){
  const c=CHK[key];if(!c)return;
  const body=document.getElementById('cmapBody-'+key);
  const opt=sel=>'<option value="">— 없음 —</option>'+c.cols.map(x=>'<option'+(x===sel?' selected':'')+'>'+x+'</option>').join('');
  const F=[['id','조회 기준 번호'],['규격','규격'],['길이','길이'],['중량','중량(개당)'],
           ['재질','재질'],['구간L','구간 Level'],['구간Y','구간(Y)'],['구간X','구간(X)']];
  body.innerHTML=F.map(([f,lbl])=>
    '<div><div style="color:#888;font-size:11px;margin-bottom:4px">'+lbl+'</div>'
    +'<select onchange="CHK[\''+key+'\'].map.'+f+'=this.value" style="width:100%;padding:7px;border:1px solid #dfe3f0;border-radius:6px;font-size:12px">'
    +opt(c.map[f])+'</select></div>').join('')
    +'<div style="grid-column:1/-1;color:#666;font-size:12px;padding-top:8px;border-top:1px solid #e8eaf2;margin-top:4px">'
    +'공정 진행 판정 기준: 각 공정의 <strong>날짜 칸에 값이 있으면 완료</strong>로 봅니다.</div>';
  document.getElementById('cmap-'+key).style.display='block';
}

function locLoad(key){                       /* 즉시 빈 배열, 실제 적재는 비동기 */
  return [];
}
async function locBoot(key){
  let v=await dbGet(LKEY(key));
  if(v===null)v=lsGet(LKEY(key));            /* 예전 저장분·대체 저장분 회수 */
  LOC[key]=Array.isArray(v)?v:[];
  if(LOC[key].length)await dbSet(LKEY(key),LOC[key]);   /* 이관 */
  saveBadge(key,'loc',true,DBOK?'db':'ls');
  locRender(key);
}

function locSave(key){
  const ls=lsSet(LKEY(key),LOC[key]);        /* 위치 기록은 작으므로 항상 이중 보관 */
  dbSet(LKEY(key),LOC[key]).then(ok=>saveBadge(key,'loc',ok||ls,ok?'db':(ls?'ls':'')));
  return true;
}

/* 조립번호 조회 — 체크리스트 1순위, 없으면 BOM 보충 */

function findSpec(key,code){
  const up=String(code).trim().toUpperCase();
  const base=up.replace(/-\d{1,3}$/,'');
  const c=CHK[key];

  if(c&&c.map.id){
    const m=c.map;
    const hit=c.rows.filter(r=>{
      const v=clean(r[m.id]).toUpperCase();
      return v===up||v===base;
    });
    if(hit.length){
      const s=hit[0];
      /* 공정별 완료 기수 집계 — 같은 조립번호라도 개체마다 진행이 다르다 */
      const prog=m.stages.map(st=>({
        name:st.name,
        done:hit.filter(r=>clean(r[st.날짜])!=='').length
      }));
      const reached=prog.filter(p=>p.done>0);
      const 구간=[m.구간L&&clean(s[m.구간L]),m.구간Y&&clean(s[m.구간Y]),m.구간X&&clean(s[m.구간X])]
                 .filter(Boolean).join(' / ');
      return {
        출처:'체크리스트', 구분:'조립부재',
        품명:m.품명?clean(s[m.품명]):'',
        규격:m.규격?clean(s[m.규격]):'',
        길이:m.길이?clean(s[m.길이]):'',
        재질:m.재질?clean(s[m.재질]):'',
        도장면적:m.도장면적?num(s[m.도장면적]):0,
        공사:m.구분?clean(s[m.구분]):'',
        절주:m.절주?clean(s[m.절주]):'',
        업체:m.업체?clean(s[m.업체]):'',
        출하순서:m.출하순서?clean(s[m.출하순서]):'',
        구간:구간,
        단중:m.중량?r1(num(s[m.중량])):0,
        총기수:hit.length,
        최종공정:reached.length?reached[reached.length-1].name:'미착수',
        진행현황:prog.filter(p=>p.done>0).map(p=>p.name+' '+p.done).join(' / ')||'미착수'
      };
    }
  }
  if(DATA[key]){
    const b=findSpecBOM(key,code);
    if(b.구분!=='⚠️미확인')
      return Object.assign({출처:'BOM',길이:b.LENGTH,구간:'',총기수:'',최종공정:'',진행현황:''},b);
  }
  return {구분:'⚠️미확인',출처:(CHK[key]||DATA[key])?'':'파일없음'};
}

function findSpecBOM(key,code){
  const d=DATA[key];
  if(!d)return {구분:'⚠️미확인'};
  const g=c=>col(key,c);
  const cMark=g(C.mark),cAssm=g(C.assm),cQty=g(C.qty),cWgt=g(C.wgt);
  const up=String(code).trim().toUpperCase();
  const hit=d.rows.filter(r=>clean(r[cMark]).toUpperCase()===up);
  if(hit.length){
    let q=0,w=0;hit.forEach(r=>{q+=num(r[cQty]);w+=num(r[cWgt]);});
    const s=hit[0];
    return {구분:'파트부재',규격:clean(s[g(C.desc)]),길이:clean(s[g(C.len)]),
      재질:clean(s[g(C.matl)]),품명:clean(s[g(C.item)]),
      단중:q>0?Math.round(w/q*100)/100:0};
  }
  const base=up.replace(/-\d{1,3}$/,'');
  for(const t of [up,base]){
    const rs=d.rows.filter(r=>clean(r[cAssm]).toUpperCase()===t);
    if(!rs.length)continue;
    /* NET_WEIGHT(단중) 열이 있으면 추정하지 않고 그 값을 그대로 쓴다 */
    const cNet=col(key,C.netwgt);
    if(cNet){
      const sMain=rs.find(r=>{const cm=col(key,C.main);return cm&&clean(r[cm])!=='';})||rs[0];
      let unitSum=0; rs.forEach(r=>unitSum+=num(r[cNet]));
      return {구분:'조립부재',규격:clean(sMain[g(C.desc)]),길이:clean(sMain[g(C.len)]),
        재질:clean(sMain[g(C.matl)]),품명:clean(sMain[g(C.item)]),
        단중:r1(unitSum)};
    }
    let w=0,qmax=0;rs.forEach(r=>{w+=num(r[cWgt]);qmax=Math.max(qmax,num(r[cQty]));});
    const cMain=col(key,['MAIN']);
    const n=cMain?rs.filter(r=>clean(r[cMain])!=='').length:0;
    const s=rs.find(r=>cMain&&clean(r[cMain])!=='')||rs[0];
    /* 단중(1기당 중량) 산출.
       BOM 의 WEIGHT 는 TOTALQTY 기수를 합친 총중량이므로 기수로 나눠야 한다.
       MAIN 열이 있으면 그 개수가 조립 기수 → w/n.
       MAIN 열이 없을 때 행이 하나면 TOTALQTY 가 곧 기수 → w/q (확실).
       행이 여럿이면 기수를 단정할 수 없어 최대 TOTALQTY 로 추정하고 '추정' 으로 표시한다. */
    let unit, note='';
    if(n>0)            unit=r1(w/n);
    else if(rs.length===1 && num(rs[0][cQty])>0) unit=r1(w/num(rs[0][cQty]));
    else if(qmax>1){   unit=r1(w/qmax); note='추정'; }
    else               unit=r1(w);
    return {구분:'조립부재'+(note?'(단중 추정)':''),규격:clean(s[g(C.desc)]),길이:clean(s[g(C.len)]),
      재질:clean(s[g(C.matl)]),품명:clean(s[g(C.item)]),
      단중:unit};
  }
  return {구분:'⚠️미확인'};
}

/* ---- 기록 추가 ---- */




function allBackup(key){
  const data={ver:2,at:new Date().toISOString(),project:PROJECTS[key].title,
              loc:LOC[key]||[]};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;
  a.download=PROJECTS[key].title.replace(/\s/g,'')+'_전체백업_'+stamp()+'.json';
  document.body.appendChild(a);a.click();document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}

function allRestore(key,file){
  const msg=document.getElementById('lMsg-'+key);
  msg.style.display='block';msg.className='file-info';
  const fr=new FileReader();
  fr.onload=ev=>{
    try{
      const d=JSON.parse(ev.target.result);
      if(!d||!d.ver)throw new Error('백업 파일 형식이 아닙니다.');
      if(!confirm('현재 데이터를 백업본으로 바꿉니다.\n\n백업 시각: '+(d.at||'?')
        +'\n위치 기록 '+((d.loc||[]).length)+'건'
        +'\n\n계속할까요?'))return;
      LOC[key]=d.loc||[];
      /* 출하 현황 기능은 제거되어 백업 안의 ship 항목은 무시한다 */
      locSave(key);locRender(key);
      msg.innerHTML='백업을 복원했습니다. 위치 기록 '+LOC[key].length+'건'
        +(d.ship?(' · 출하 목록 '+((d.ship.list||[]).length)+'건'):'');
    }catch(e){msg.className='file-info err';msg.innerHTML='❌ 복원 실패: '+e.message;}
  };
  fr.readAsText(file);
}

function locDel(key,id){LOC[key]=LOC[key].filter(r=>r.id!==id);locSave(key);locRender(key);}

function locUndo(key){
  if(!LOC[key].length)return alert('취소할 기록이 없습니다.');
  LOC[key].pop();locSave(key);locRender(key);
}

function locClear(key){
  if(!LOC[key].length)return alert('삭제할 기록이 없습니다.');
  if(!confirm('위치 기록 '+LOC[key].length+'건을 모두 삭제합니다.\n먼저 엑셀로 다운로드하셨는지 확인하세요.\n\n계속할까요?'))return;
  LOC[key]=[];locSave(key);locRender(key);
}

function locExport(key){
  const all=LOC[key]||[];
  if(!all.length)return alert('다운로드할 기록이 없습니다.');
  const head=['날짜','위치','상태','세부위치','조립번호','공사','절주','품명','규격','길이','재질',
              '수량','단중(Kg)','중량(Kg)','도장면적','구간','제작업체','출하순서','총기수','최종공정','진행현황','작업일보날짜'];
  const body=all.slice().sort((a,b)=>String(a.날짜).localeCompare(String(b.날짜))||String(a.위치).localeCompare(String(b.위치)))
    .map(r=>[r.날짜,r.위치,r.상태,r.세부위치,r.조립번호,r.공사,r.절주,r.품명,r.규격,keepExact(r.길이),r.재질,
             keepNum(r.수량),keepNum(r.단중),keepNum(r.중량),keepNum(r.도장면적),r.구간,
             r.업체,r.출하순서,keepNum(r.총기수),r.최종공정,r.진행현황,r.일보날짜||'']);
  saveBook({
    aoa:[[],[],head,...body],
    lastColIdx:22,
    formulas:[['L2','SUBTOTAL(9,L3:L1048576)'],['N2','SUBTOTAL(9,N3:N1048576)']],
    filterRef:'A3:V3',
    widths:[12,12,20,16,18,8,8,10,22,9,10,7,10,12,10,18,12,10,8,12,26,12],
    sheet:'현장위치기록',
    file:PROJECTS[key].title.replace(/\s/g,'')+'_현장위치기록_'+stamp()+'.xlsx'
  });
}

function locRestoreBtn(key){document.getElementById('lFile-'+key).click();}

function locRestore(key,file){
  const msg=document.getElementById('lMsg-'+key);
  msg.style.display='block';msg.className='file-info';
  const fr=new FileReader();
  fr.onload=ev=>{
    try{
      const wb=XLSX.read(new Uint8Array(ev.target.result),{type:'array'});
      const rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{range:2,defval:'',raw:false});
      let n=0;
      rows.forEach(r=>{
        const code=String(r['조립번호']??'').trim();
        if(!code)return;
        LOC[key].push({
          id:Date.now()+'_'+Math.random().toString(36).slice(2,7),
          날짜:String(r['날짜']??'').trim(), 위치:String(r['위치']??'').trim(), 상태:String(r['상태']??'').trim(),
          세부위치:String(r['세부위치']??'').trim(), 조립번호:code,
          수량:num(r['수량'])||1, 품명:String(r['품명']??'').trim(),
          규격:String(r['규격']??'').trim(), 길이:String(r['길이']??'').trim(),
          재질:String(r['재질']??'').trim(), 단중:num(r['단중(Kg)']), 중량:num(r['중량(Kg)']),
          도장면적:num(r['도장면적']), 구간:String(r['구간']??'').trim(),
          공사:String(r['공사']??'').trim(), 절주:String(r['절주']??'').trim(),
          업체:String(r['제작업체']??'').trim(), 출하순서:String(r['출하순서']??'').trim(),
          총기수:r['총기수']??'', 최종공정:String(r['최종공정']??'').trim(),
          진행현황:String(r['진행현황']??'').trim(), 일보날짜:String(r['작업일보날짜']??'').trim()
        });n++;
      });
      locSave(key);locRender(key);
      msg.innerHTML='백업에서 <strong>'+n+'건</strong>을 불러왔습니다. (기존 기록에 추가)';
    }catch(e){
      msg.className='file-info err';
      msg.innerHTML='❌ 불러오기 실패: '+e.message;
    }
  };
  fr.readAsArrayBuffer(file);
}



/* DXF 에서 글자와 좌표만 뽑는 가벼운 스캐너.
   도면 전체를 해석하지 않고 BLOCKS 의 글자와 ENTITIES 의 배치 정보만 읽어 합성한다. */

