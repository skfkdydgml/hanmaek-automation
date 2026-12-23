/* ───────── 배차신청서 ─────────
   링컨 님이 쓰시는 양식 파일을 그대로 틀로 쓰고 값만 채운다.
   수식은 한 칸도 넣지 않는다 — 받은 뒤 한 칸을 고쳐도 다른 칸이 따라 바뀌지 않게.
   하루에 여러 장을 쓰므로, 한 장씩 «목록에 추가» 해 두었다가 마지막에 골라서
   한 파일 안에 시트로 나눠 받는다. 목록은 3일만 두고 저절로 지워진다. */

const BCN=8;                      /* 적재내용 8줄 — 양식의 줄 수 */
const BCKEY='bc_slips';
const BCKEEP=3;                   /* 목록 보관 일수 */
const BCPAIR={'26-106':'P5 FAB ST-2','26-108':'P5 대기방지'};
const BCL={
  car  : ['T/R','CARGO','S T/R','L/B','T/R & S T/R'],
  size : ['1TON','2.5TON','5TON','11TON','25TON'],
  use  : ['현장출하','제작장 이동','도장장 이동','HOLE가공','부재 이동'],
  item : ['BEAM','GIRDER','COLUMN','ANGLE','CHANNEL','PLATE','POST','HANDRAIL','BRACE'],
  firm : ['삼진물류','안국운수','현대글로빌','서진물류'],
  place: ['화성한맥','현장','야적장','EY기공','하나산업','JY스틸','코스모플랜트','모리E&C','성진','웅진']
};
const BCUW=new Array(BCN).fill(0);   /* 줄별 단중(kg) — 수량을 바꾸면 중량을 다시 센다 */
let BCPICK=-1;                       /* 검색창을 연 줄 */
let BCSLIP=[];                       /* 작성해 둔 신청서 목록 */
let BCEDIT='';                       /* 고치는 중인 항목 id */

function bcv(id){ const e=document.getElementById(id); return e?String(e.value).trim():''; }
function bcnum(v){ const n=parseFloat(String(v==null?'':v).replace(/,/g,'')); return isFinite(n)?n:0; }
function bcEsc(s){ return String(s==null?'':s)
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function bcToday(){ if(typeof wToday==='function')return wToday();
  const d=new Date(),p=n=>String(n).padStart(2,'0');
  return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); }
function bcId(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,6); }

/* ── 화면 만들기 ── */
function bcFillLists(){
  const put=(id,arr)=>{ const e=document.getElementById(id);
    if(e)e.innerHTML=arr.map(v=>'<option value="'+bcEsc(v)+'"></option>').join(''); };
  put('bcCarL',BCL.car); put('bcSizeL',BCL.size); put('bcUseL',BCL.use);
  put('bcFirmL',BCL.firm); put('bcFromL',BCL.place); put('bcToL',BCL.place);
  put('bcNoL',Object.keys(BCPAIR)); put('bcProjL',Object.values(BCPAIR));
  for(let i=0;i<BCN;i++) put('bcItemL'+i,BCL.item);
}
function bcRows(){
  const box=document.getElementById('bcRows'); if(!box)return;
  let h='';
  for(let i=0;i<BCN;i++){
    h+='<tr><td class="bcn">'+(i+1)+'</td>'
      +'<td><input id="bcItem'+i+'" list="bcItemL'+i+'" placeholder="BEAM" autocomplete="off">'
        +'<datalist id="bcItemL'+i+'"></datalist></td>'
      +'<td><input id="bcMark'+i+'" placeholder="부재명" autocomplete="off"></td>'
      +'<td><input id="bcSpec'+i+'" placeholder="규격" autocomplete="off"></td>'
      +'<td><input id="bcLen'+i+'" type="number" step="1" placeholder="길이"></td>'
      +'<td><input id="bcQty'+i+'" type="number" step="1" min="0" placeholder="0" '
        +'oninput="bcQtyChg('+i+')"></td>'
      +'<td><input id="bcWgt'+i+'" type="number" step="1" min="0" placeholder="0" '
        +'oninput="bcSum()"></td>'
      +'<td><input id="bcRmk'+i+'" placeholder="비고" autocomplete="off"></td>'
      +'<td class="bcact">'
        +'<button type="button" title="작업일보에서 찾기" onclick="bcOpen('+i+')">찾기</button>'
        +'<button type="button" title="이 줄 비우기" onclick="bcClr('+i+')">×</button>'
      +'</td></tr>';
  }
  box.innerHTML=h;
  bcFillLists();
}
function bcQtyChg(i){
  if(BCUW[i]>0){
    const q=bcnum(bcv('bcQty'+i));
    const e=document.getElementById('bcWgt'+i);
    if(e)e.value = q>0 ? Math.round(BCUW[i]*q) : '';
  }
  bcSum();
}
function bcClr(i){
  BCUW[i]=0;
  ['bcItem','bcMark','bcSpec','bcLen','bcQty','bcWgt','bcRmk'].forEach(p=>{
    const e=document.getElementById(p+i); if(e)e.value=''; });
  bcSum();
}
function bcSum(){
  let q=0,w=0,n=0;
  for(let i=0;i<BCN;i++){
    const qq=bcnum(bcv('bcQty'+i)), ww=bcnum(bcv('bcWgt'+i));
    if(bcv('bcMark'+i)||qq||ww)n++;
    q+=qq; w+=ww;
  }
  const el=document.getElementById('bcSum');
  if(el)el.innerHTML = n
    ? '적재 <b>'+n+'줄</b> · 수량 <b>'+q.toLocaleString()+'개</b> · 중량 <b>'
      +Math.round(w).toLocaleString()+' kg</b>'+(w>=1000?' <s>('+(w/1000).toFixed(1)+' t)</s>':'')
    : '적재 내용이 비어 있습니다';
}
function bcNoChg(){
  const no=bcv('bcNo'), pj=document.getElementById('bcProj');
  if(pj&&BCPAIR[no]&&(!pj.value.trim()||Object.values(BCPAIR).indexOf(pj.value.trim())>=0))
    pj.value=BCPAIR[no];
}

/* ── 작업일보에서 찾기 ──
   한 글자만 쳐도 바로 넣지 않고 걸리는 걸 모두 띄운다.
   같은 부재번호가 공사·유니트별로 여러 개일 수 있어서, 고르는 단계를 반드시 거친다. */
function bcOpen(i){
  BCPICK=i;
  const ov=document.getElementById('bcOv'); if(!ov)return;
  ov.style.display='flex';
  const q=document.getElementById('bcQ');
  if(q){ q.value=bcv('bcMark'+i); q.focus(); q.select(); }
  bcFind();
}
function bcClose(){ const ov=document.getElementById('bcOv'); if(ov)ov.style.display='none'; BCPICK=-1; }

function bcPool(){
  const out=new Map();
  if(typeof WSTAT==='undefined')return out;
  Object.keys(WSTAT).forEach(name=>{
    const g=WSTAT[name]; if(!g||!g.rows)return;
    const last=g.names.length-1;              /* 마지막 공정 = 출하 */
    g.rows.forEach(r=>{
      const uw=r.qty>0 ? r.wgt/r.qty : r.wgt;
      const k=[g.job,g.part,r.unit,r.mark,r.spec,r.len,Math.round(uw*100)].join('\u0001');
      if(!out.has(k))out.set(k,{job:g.job,part:g.part,unit:r.unit,kind:r.kind,
                               mark:r.mark,spec:r.spec,len:r.len,uw:uw,all:0,ready:0});
      const o=out.get(k);
      o.all+=r.qty;
      if(!r.st[last]&&(last===0||r.st[last-1]))o.ready+=r.qty;
    });
  });
  return out;
}
function bcFind(){
  const box=document.getElementById('bcList'); if(!box)return;
  const q=(bcv('bcQ')||'').toLowerCase().replace(/\s+/g,'');
  const only=document.getElementById('bcReady');
  const readyOnly=only?only.checked:false;
  const pool=bcPool();
  const cnt=document.getElementById('bcCnt');
  if(!pool.size){
    if(cnt)cnt.textContent='';
    box.innerHTML='<div class="bcempty"><b>작업일보가 없습니다.</b>'
      +'<span>«공정현황» 에서 작업일보를 먼저 올려 주세요. 올리신 자료는 3일 동안 남습니다.</span></div>';
    return;
  }
  let list=[...pool.values()];
  if(q)list=list.filter(o=>(o.mark+' '+o.spec+' '+o.unit).toLowerCase().replace(/\s+/g,'').indexOf(q)>=0);
  if(readyOnly)list=list.filter(o=>o.ready>0);
  list.sort((a,b)=>(b.ready-a.ready)||a.mark.localeCompare(b.mark,'ko'));
  if(cnt)cnt.textContent=list.length.toLocaleString()+'건';
  if(!list.length){
    box.innerHTML='<div class="bcempty"><b>걸리는 부재가 없습니다.</b>'
      +'<span>검색어를 줄여 보시거나 «출하 가능만» 을 꺼 보세요.</span></div>';
    return;
  }
  const show=list.slice(0,300);
  box.innerHTML='<table class="bctbl"><thead><tr>'
    +'<th>부재명</th><th>품명</th><th>공사 · 유니트</th><th>규격</th><th>길이</th>'
    +'<th>단중</th><th>보유</th><th>출하 가능</th><th></th></tr></thead><tbody>'
    +show.map((o,n)=>'<tr'+(o.ready?'':' class="dim"')+'>'
      +'<td class="mk">'+bcEsc(o.mark)+'</td>'
      +'<td>'+bcEsc(o.kind)+'</td>'
      +'<td class="sm">'+bcEsc(o.part?o.job+' · '+o.part+' · '+o.unit:o.job+' · '+o.unit)+'</td>'
      +'<td class="sm">'+bcEsc(o.spec)+'</td>'
      +'<td class="num">'+(o.len||'')+'</td>'
      +'<td class="num">'+Math.round(o.uw).toLocaleString()+'</td>'
      +'<td class="num">'+o.all+'</td>'
      +'<td class="num'+(o.ready?' ok':'')+'">'+(o.ready||'—')+'</td>'
      +'<td><button type="button" onclick="bcTake('+n+')">넣기</button></td></tr>').join('')
    +'</tbody></table>'
    +(list.length>show.length?'<div class="bcmore">'+list.length+'건 중 앞 300건만 보입니다. 검색어를 좁혀 주세요.</div>':'');
  window.__BCLIST=show;
}
function bcTake(n){
  const o=(window.__BCLIST||[])[n]; if(!o||BCPICK<0)return;
  const i=BCPICK;
  const set=(p,v)=>{ const e=document.getElementById(p+i); if(e)e.value=v; };
  set('bcItem',o.kind&&o.kind.indexOf('없음')<0?o.kind:'');
  set('bcMark',o.mark); set('bcSpec',o.spec); set('bcLen',o.len||'');
  const q=o.ready>0?o.ready:(o.all||1);
  set('bcQty',q);
  BCUW[i]=o.uw;
  set('bcWgt',Math.round(o.uw*q));
  bcSum(); bcClose();
}

/* ── 목록 ── */
function bcForm(){
  const rows=[];
  for(let i=0;i<BCN;i++){
    const mk=bcv('bcMark'+i), it=bcv('bcItem'+i);
    const q=bcnum(bcv('bcQty'+i)), w=bcnum(bcv('bcWgt'+i));
    if(!mk&&!it&&!q&&!w)continue;
    rows.push({item:it,mark:mk,spec:bcv('bcSpec'+i),len:bcnum(bcv('bcLen'+i)),
               qty:q,wgt:Math.round(w),rmk:bcv('bcRmk'+i)});
  }
  return { date:bcv('bcDate'), no:bcv('bcNo'), proj:bcv('bcProj'),
           from:bcv('bcFrom'), via:bcv('bcVia'), to:bcv('bcTo'),
           car:bcv('bcCar'), size:bcv('bcSize'), cnt:bcnum(bcv('bcCnt2')), cars:bcCars(),
           use:bcv('bcUse'), rmk:bcv('bcRmk'), firm:bcv('bcFirm'), rows:rows };
}
async function bcStore(){
  let ok=false;
  try{ ok=await dbSet(BCKEY,BCSLIP); }catch(e){ ok=false; }
  if(!ok)ok=lsSet(BCKEY,BCSLIP);
  return ok;
}
function bcPrune(a){
  const lim=Date.now()-BCKEEP*86400000;
  return (a||[]).filter(x=>x&&x.at&&Date.parse(x.at)>lim);
}
async function bcLoad(){
  let v=null;
  try{ v=await dbGet(BCKEY); }catch(e){ v=null; }
  if(!v)v=lsGet(BCKEY);
  const before=Array.isArray(v)?v.length:0;
  BCSLIP=bcPrune(Array.isArray(v)?v:[]);
  if(BCSLIP.length!==before)await bcStore();
  bcSlips();
}
async function bcAdd(){
  const f=bcForm();
  if(!f.date){ bcMsg('신청일을 적어 주세요.',1); return; }
  if(!f.rows.length){ bcMsg('적재 내용이 비어 있습니다.',1); return; }
  if(BCEDIT){
    const i=BCSLIP.findIndex(x=>x.id===BCEDIT);
    if(i>=0){ BCSLIP[i]=Object.assign({},BCSLIP[i],f); }
    BCEDIT='';
  }else{
    BCSLIP.push(Object.assign({id:bcId(),at:new Date().toISOString()},f));
  }
  const ok=await bcStore();
  bcSlips();
  bcMsg(ok?'목록에 넣었습니다 — 모두 '+BCSLIP.length+'장':'목록 저장이 안 됐습니다.',!ok);
  bcNew(1);
}
function bcNew(keepHead){
  BCEDIT='';
  if(!keepHead){
    ['bcNo','bcProj','bcCar','bcSize','bcCnt2','bcUse','bcRmk','bcFrom','bcVia','bcTo','bcFirm']
      .forEach(id=>{ const e=document.getElementById(id); if(e)e.value=''; });
    const d=document.getElementById('bcDate'); if(d)d.value=bcToday();
    bcVehReset();
  }
  for(let i=0;i<BCN;i++)bcClr(i);
  const b=document.getElementById('bcAddBtn'); if(b)b.textContent='목록에 추가';
  const c=document.getElementById('bcCancel'); if(c)c.style.display='none';
  bcSum();
}
function bcPull(id){
  const s=BCSLIP.find(x=>x.id===id); if(!s)return;
  BCEDIT=id;
  const set=(i,v)=>{ const e=document.getElementById(i); if(e)e.value=(v===0?'':(v||'')); };
  set('bcDate',s.date); set('bcNo',s.no); set('bcProj',s.proj);
  set('bcFrom',s.from); set('bcVia',s.via); set('bcTo',s.to);
  bcVehReset();
  const cars=(s.cars&&s.cars.length)?s.cars:[{car:s.car,size:s.size,cnt:s.cnt}];
  cars.slice(0,3).forEach((v,i)=>{
    if(i>0){ const e=document.getElementById('bcVeh'+(i+1)); if(e)e.hidden=false; }
    set(BCVEH[i][0],v.car); set(BCVEH[i][1],v.size); set(BCVEH[i][2],v.cnt);
  });
  bcVehBtn();
  set('bcUse',s.use); set('bcRmk',s.rmk); set('bcFirm',s.firm);
  for(let i=0;i<BCN;i++)bcClr(i);
  (s.rows||[]).forEach((r,i)=>{
    if(i>=BCN)return;
    set('bcItem'+i,r.item); set('bcMark'+i,r.mark); set('bcSpec'+i,r.spec);
    set('bcLen'+i,r.len); set('bcQty'+i,r.qty); set('bcWgt'+i,r.wgt); set('bcRmk'+i,r.rmk);
    BCUW[i]= r.qty>0 ? r.wgt/r.qty : 0;
  });
  bcSum();
  document.getElementById('bcAddBtn').textContent='고친 내용 저장';
  document.getElementById('bcCancel').style.display='';
  document.getElementById('bcForm').scrollIntoView({behavior:'smooth',block:'start'});
  bcMsg('고치는 중입니다. 저장을 누르면 목록의 그 장이 바뀝니다.');
}
async function bcDel(id){
  const s=BCSLIP.find(x=>x.id===id); if(!s)return;
  if(!confirm('이 신청서를 목록에서 지웁니다.\n\n'+s.date+' · '+(s.from||'?')+' → '+(s.to||'?')))return;
  BCSLIP=BCSLIP.filter(x=>x.id!==id);
  if(BCEDIT===id)bcNew(1);
  const ok=await bcStore();
  bcSlips();
  bcMsg(ok?'지웠습니다. 남은 '+BCSLIP.length+'장':'저장이 안 됐습니다.',!ok);
}
function bcAll(on){
  document.querySelectorAll('#bcSlips input.bcck').forEach(c=>{ c.checked=on; });
  bcPicked();
}
function bcPicked(){
  const n=document.querySelectorAll('#bcSlips input.bcck:checked').length;
  const b=document.getElementById('bcDlBtn');
  if(b){ b.disabled=!n; b.textContent = n?'선택한 '+n+'장 엑셀로 받기':'선택한 장 엑셀로 받기'; }
  return n;
}
function bcSlips(){
  const box=document.getElementById('bcSlips'); if(!box)return;
  const cnt=document.getElementById('bcSlipCnt');
  if(cnt)cnt.textContent = BCSLIP.length ? '모두 '+BCSLIP.length+'장 · '+BCKEEP+'일 보관' : '';
  if(!BCSLIP.length){
    box.innerHTML='<div class="bcempty"><b>작성해 둔 신청서가 없습니다.</b>'
      +'<span>위에서 채우고 «목록에 추가» 를 누르시면 여기에 쌓입니다. '+BCKEEP+'일 뒤에 저절로 지워집니다.</span></div>';
    bcPicked(); return;
  }
  const list=BCSLIP.slice().sort((a,b)=>(b.date<a.date?-1:b.date>a.date?1:0)||(b.at<a.at?-1:1));
  box.innerHTML='<table class="bcsl"><thead><tr>'
    +'<th class="ck"><input type="checkbox" onchange="bcAll(this.checked)" title="전체 선택"></th>'
    +'<th>신청일</th><th>수주 · 공사</th><th>구간</th><th>차량</th><th>사용목적</th>'
    +'<th>적재</th><th>운송사</th><th></th></tr></thead><tbody>'
    +list.map(s=>{
      const q=(s.rows||[]).reduce((a,r)=>a+(r.qty||0),0);
      const w=(s.rows||[]).reduce((a,r)=>a+(r.wgt||0),0);
      const marks=(s.rows||[]).map(r=>r.mark).filter(Boolean);
      return '<tr'+(BCEDIT===s.id?' class="on"':'')+'>'
        +'<td class="ck"><input type="checkbox" class="bcck" value="'+s.id+'" onchange="bcPicked()"></td>'
        +'<td class="nm">'+bcEsc(s.date)+'</td>'
        +'<td class="sm">'+bcEsc([s.no,s.proj].filter(Boolean).join(' · ')||'—')+'</td>'
        +'<td class="sm">'+bcEsc((s.from||'?')+' → '+(s.to||'?'))+'</td>'
        +'<td class="sm">'+bcEsc(((s.cars&&s.cars.length)?s.cars:[{car:s.car,size:s.size,cnt:s.cnt}])
             .map(v=>[v.car,v.size,v.cnt?v.cnt+'대':''].filter(Boolean).join(' · '))
             .filter(Boolean).join(' / ')||'—')+'</td>'
        +'<td class="sm">'+bcEsc(s.use||'—')+'</td>'
        +'<td class="sm">'+(s.rows||[]).length+'줄 · '+q+'개 · '+Math.round(w).toLocaleString()+' kg'
          +(marks.length?'<i>'+bcEsc(cut(marks.join(', '),46))+'</i>':'')+'</td>'
        +'<td class="sm">'+bcEsc(s.firm||'—')+'</td>'
        +'<td class="bcact"><button type="button" onclick="bcPull(\''+s.id+'\')">고치기</button>'
          +'<button type="button" class="dang" onclick="bcDel(\''+s.id+'\')">삭제</button></td></tr>';
    }).join('')+'</tbody></table>';
  bcPicked();
}

/* ── 엑셀 만들기 (값만, 수식 없음) ── */
function bcB64(s){ const b=atob(s), u=new Uint8Array(b.length);
  for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i); return u; }
function bcXE(s){ return String(s)
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
/* ── 차량 줄 (한 장에 차종·크기·대수를 여러 줄 적는 경우) ──
   칸 묶음 2·3번은 숨겨 두고 '+ 차량 줄 추가' 를 누를 때마다 하나씩 연다. */
const BCVEH=[['bcCar','bcSize','bcCnt2'],['bcCarB','bcSizeB','bcCntB'],['bcCarC','bcSizeC','bcCntC']];
function bcVehShown(){
  let n=1;
  for(let i=2;i<=3;i++){ const e=document.getElementById('bcVeh'+i); if(e&&!e.hidden)n=i; }
  return n;
}
function bcVehAdd(){
  for(let i=2;i<=3;i++){
    const e=document.getElementById('bcVeh'+i);
    if(e&&e.hidden){ e.hidden=false; const f=document.getElementById(BCVEH[i-1][0]); if(f)f.focus(); break; }
  }
  bcVehBtn();
}
function bcVehDel(n){
  const e=document.getElementById('bcVeh'+n); if(!e)return;
  BCVEH[n-1].forEach(id=>{ const f=document.getElementById(id); if(f)f.value=''; });
  /* 가운데 줄을 지우면 아래 줄을 끌어올려 빈 줄이 생기지 않게 한다 */
  for(let i=n;i<3;i++){
    BCVEH[i-1].forEach((id,k)=>{ const a=document.getElementById(id), b=document.getElementById(BCVEH[i][k]);
      if(a&&b){ a.value=b.value; b.value=''; } });
  }
  const last=bcVehShown();
  const le=document.getElementById('bcVeh'+last); if(le&&last>1)le.hidden=true;
  bcVehBtn();
}
function bcVehBtn(){
  const b=document.getElementById('bcVehAdd'); if(b)b.style.display=(bcVehShown()>=3)?'none':'';
}
function bcVehReset(){
  for(let i=2;i<=3;i++){ const e=document.getElementById('bcVeh'+i); if(e)e.hidden=true; }
  BCVEH.slice(1).forEach(g=>g.forEach(id=>{const f=document.getElementById(id); if(f)f.value='';}));
  bcVehBtn();
}
/* 적은 차량 줄만 추려 돌려준다 */
function bcCars(){
  const out=[];
  BCVEH.forEach(([a,b,c])=>{
    const car=bcv(a), size=bcv(b), cnt=bcnum(bcv(c));
    if(car||size||cnt)out.push({car:car,size:size,cnt:cnt});
  });
  return out;
}
/* 차량 줄을 양식 한 칸에 적을 글자로 — 여러 줄이면 줄바꿈으로 잇는다 */
function bcCarTxt(cars,key){
  return cars.map(v=>{
    if(key==='car')return v.car||'';
    if(key==='size'){ const n=bcnum(v.size); return v.size===''?'':(n>0?n+' TON':v.size); }
    return v.cnt?v.cnt+' 대':'';
  }).join('\n');
}
function bcPut(xml,ref,val,isNum){
  if(val===''||val===null||val===undefined)return xml;
  const re=new RegExp('<c r="'+ref+'"([^>]*?)(?:/>|></c>)');
  const m=xml.match(re);
  if(!m)return xml;
  const sm=m[1].match(/s="(\d+)"/);
  const st=sm?' s="'+sm[1]+'"':'';
  return xml.replace(re, isNum
    ? '<c r="'+ref+'"'+st+'><v>'+val+'</v></c>'
    : '<c r="'+ref+'"'+st+' t="inlineStr"><is><t xml:space="preserve">'+bcXE(val)+'</t></is></c>');
}
function bcSheet(base,s){
  let x=base;
  const d=(s.date||bcToday()).split('-').map(Number);
  x=bcPut(x,'B4',d[0],1); x=bcPut(x,'E4',d[1],1); x=bcPut(x,'G4',d[2],1);
  x=bcPut(x,'B5',d[0],1); x=bcPut(x,'E5',d[1],1); x=bcPut(x,'G5',d[2],1); /* 사용예정일시 = 신청일 */
  x=bcPut(x,'B6',s.proj,0);
  x=bcPut(x,'P6',s.no,0);
  x=bcPut(x,'D7',s.from,0);
  x=bcPut(x,'J7',s.via||'-',0);
  x=bcPut(x,'P7',s.to,0);
  /* 차량이 한 줄이면 예전처럼 숫자로 적어 양식의 '25 TON' 표시형식을 살리고,
     여러 줄이면 단위를 붙인 글자를 줄바꿈으로 이어 적는다. 칸은 줄바꿈 설정이 켜져 있다. */
  const cars=(s.cars&&s.cars.length)?s.cars:[{car:s.car,size:s.size,cnt:s.cnt}];
  if(cars.length>1){
    x=bcPut(x,'A9',bcCarTxt(cars,'car'),0);
    x=bcPut(x,'B9',bcCarTxt(cars,'size'),0);
    x=bcPut(x,'F9',bcCarTxt(cars,'cnt'),0);
  }else{
    x=bcPut(x,'A9',cars[0].car,0);
    const szn=bcnum(cars[0].size);
    x = szn>0 ? bcPut(x,'B9',szn,1) : bcPut(x,'B9',cars[0].size,0);
    if(cars[0].cnt)x=bcPut(x,'F9',cars[0].cnt,1);
  }
  x=bcPut(x,'J9',s.use,0);
  x=bcPut(x,'O9',s.rmk,0);
  x=bcPut(x,'B32',s.firm,0);
  (s.rows||[]).forEach((r,n)=>{
    if(n>=BCN)return;
    const R=14+n;
    x=bcPut(x,'A'+R,r.item,0);
    x=bcPut(x,'B'+R,r.mark,0);
    if(r.qty)x=bcPut(x,'H'+R,r.qty,1);
    x=bcPut(x,'J'+R,r.spec,0);
    if(r.len)x=bcPut(x,'L'+R,r.len,1);
    if(r.wgt)x=bcPut(x,'O'+R,Math.round(r.wgt),1);
    x=bcPut(x,'R'+R,r.rmk,0);
  });
  return x;
}
function bcSheetName(s,used){
  const d=(s.date||bcToday()).replace(/-/g,'').slice(2);
  let n=d, k=2;
  while(used.has(n)){ n=d+'-'+k; k++; }
  used.add(n);
  return n;
}
function bcBuild(slips){
  const T=fflate.unzipSync(bcB64(BCTPL));
  const dec=new TextDecoder(), enc=new TextEncoder();
  const base=dec.decode(T['xl/worksheets/sheet1.xml']);
  let wbx=dec.decode(T['xl/workbook.xml']);
  let rel=dec.decode(T['xl/_rels/workbook.xml.rels']);
  let ct =dec.decode(T['[Content_Types].xml']);
  const used=new Set(), names=[];

  slips.forEach((s,i)=>{
    const nm=bcSheetName(s,used); names.push(nm);
    T['xl/worksheets/sheet'+(i+1)+'.xml']=enc.encode(bcSheet(base,s));
  });
  for(let i=slips.length+1;;i++){
    if(!T['xl/worksheets/sheet'+i+'.xml'])break;
    delete T['xl/worksheets/sheet'+i+'.xml'];
  }

  const R='xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  wbx=wbx.replace(/<sheets>[\s\S]*?<\/sheets>/,
    '<sheets>'+names.map((n,i)=>'<sheet '+R+' name="'+bcXE(n)+'" sheetId="'+(i+1)
      +'" state="visible" r:id="rId'+(i+1)+'"/>').join('')+'</sheets>');
  wbx=wbx.replace(/<definedName name="_xlnm\.Print_Area"[\s\S]*?<\/definedName>/,
    names.map((n,i)=>'<definedName name="_xlnm.Print_Area" localSheetId="'+i+'">\''
      +bcXE(n)+'\'!$A$1:$T$39</definedName>').join(''));
  wbx=wbx.replace(/firstSheet="\d+"/,'firstSheet="0"');

  const N=names.length;
  rel='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    +names.map((n,i)=>'<Relationship Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="/xl/worksheets/sheet'+(i+1)+'.xml" Id="rId'+(i+1)+'"/>').join('')
    +'<Relationship Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml" Id="rId'+(N+1)+'"/>'
    +'<Relationship Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml" Id="rId'+(N+2)+'"/>'
    +'</Relationships>';

  ct=ct.replace(/<Override PartName="\/xl\/worksheets\/sheet\d+\.xml"[^>]*\/>/g,'');
  ct=ct.replace('</Types>', names.map((n,i)=>
    '<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>');

  T['xl/workbook.xml']=enc.encode(wbx);
  T['xl/_rels/workbook.xml.rels']=enc.encode(rel);
  T['[Content_Types].xml']=enc.encode(ct);
  return { bytes:fflate.zipSync(T,{level:6}), names:names };
}
function bcDown(){
  if(typeof fflate==='undefined'){ bcMsg('엑셀 생성기를 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.',1); return; }
  const ids=[...document.querySelectorAll('#bcSlips input.bcck:checked')].map(c=>c.value);
  if(!ids.length){ bcMsg('받을 신청서를 골라 주세요.',1); return; }
  const slips=BCSLIP.filter(s=>ids.indexOf(s.id)>=0)
    .sort((a,b)=>(a.date<b.date?-1:a.date>b.date?1:0)||(a.at<b.at?-1:1));
  const out=bcBuild(slips);
  const f=slips[0];
  const tag = slips.length>1 ? slips.length+'장' : '';
  const name=[f.no,f.proj,'배차신청서',(f.date||'').replace(/-/g,''),tag]
    .filter(Boolean).join('_')+'.xlsx';
  const blob=new Blob([out.bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download=name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  bcMsg('받았습니다 — '+name+' · 시트 '+out.names.join(', '));
}
function bcMsg(t,bad){
  const el=document.getElementById('bcMsg'); if(!el)return;
  el.textContent=t; el.className=bad?'wmsg bad':'wmsg';
  if(t)setTimeout(()=>{ if(el.textContent===t)el.textContent=''; },6000);
}

function bcBoot(){
  const d=document.getElementById('bcDate');
  if(d&&!d.value)d.value=bcToday();
  bcRows(); bcSum();
  const no=document.getElementById('bcNo');
  if(no){ no.addEventListener('input',bcNoChg); no.addEventListener('change',bcNoChg); }
  const q=document.getElementById('bcQ');
  if(q)q.addEventListener('input',bcFind);
  const rc=document.getElementById('bcReady');
  if(rc)rc.addEventListener('change',bcFind);
  const ov=document.getElementById('bcOv');
  if(ov)ov.addEventListener('click',e=>{ if(e.target===ov)bcClose(); });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){ const o=document.getElementById('bcOv');
      if(o&&o.style.display==='flex')bcClose(); } });
  bcLoad();
}
try{ bcBoot(); }catch(e){}
