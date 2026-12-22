/* ===== DWG → DXF 한꺼번에 변환 =====
   LibreDWG WASM 의 dwg_write_dxf 를 그대로 쓴다. 파일은 브라우저 밖으로 나가지 않는다. */

const CONVF=[];                 /* [{file,name,st,out,ms,err}] */
let CONVBUSY=false;
let CONVZIP=null;               /* {chunks:[], done:bool} */

function convFmt(n){
  if(n<1024)return n+' B';
  if(n<1048576)return (n/1024).toFixed(0)+' KB';
  return (n/1048576).toFixed(1)+' MB';
}

function convPick(files){
  if(CONVBUSY)return alert('변환하는 중입니다. 끝난 뒤에 추가해 주세요.');
  const list=[...files];
  const bad=list.filter(f=>!/\.dwg$/i.test(f.name));
  const good=list.filter(f=>/\.dwg$/i.test(f.name));
  good.forEach(f=>{
    if(CONVF.some(x=>x.name===f.name&&x.file.size===f.size))return;   /* 같은 파일 두 번 막기 */
    CONVF.push({file:f,name:f.name,st:'wait',out:null,ms:0,err:''});
  });
  CONVZIP=null;
  document.getElementById('convZip').disabled=true;
  convRender();
  if(bad.length)
    alert('DWG 가 아닌 파일 '+bad.length+'개는 뺐습니다.\n'+bad.slice(0,5).map(f=>f.name).join('\n'));
}

function convReset(){
  if(CONVBUSY)return alert('변환하는 중입니다.');
  CONVF.length=0; CONVZIP=null;
  const i=document.getElementById('convFiles'); if(i)i.value='';
  document.getElementById('convZip').disabled=true;
  document.getElementById('convBar').style.display='none';
  convRender();
}

function convRender(){
  const tb=document.querySelector('#convTbl tbody'), th=document.querySelector('#convTbl thead');
  const sum=document.getElementById('convSum');
  if(!CONVF.length){ th.innerHTML=''; tb.innerHTML=''; sum.innerHTML=''; return; }
  th.innerHTML='<tr><th style="width:46px">#</th><th>파일 이름</th>'
    +'<th style="width:100px">DWG 크기</th><th style="width:100px">DXF 크기</th>'
    +'<th style="width:92px">걸린 시간</th><th style="width:130px">상태</th></tr>';
  const lbl={wait:['st-wait','대기'],run:['st-run','변환 중'],ok:['st-ok','완료'],no:['st-no','실패']};
  tb.innerHTML=CONVF.map((r,i)=>{
    const L=lbl[r.st];
    return '<tr><td>'+(i+1)+'</td>'
      +'<td title="'+cut(r.name,200)+'">'+cut(r.name,200)+'</td>'
      +'<td>'+convFmt(r.file.size)+'</td>'
      +'<td>'+(r.out?convFmt(r.outSize):'—')+'</td>'
      +'<td>'+(r.ms?(r.ms/1000).toFixed(1)+'초':'—')+'</td>'
      +'<td><span class="st '+L[0]+'">'+L[1]+'</span>'
      +(r.err?'<div class="file-info err" style="display:block;margin-top:4px">'+cut(r.err,120)+'</div>':'')
      +'</td></tr>';
  }).join('');
  const ok=CONVF.filter(r=>r.st==='ok').length, no=CONVF.filter(r=>r.st==='no').length;
  const sec=CONVF.reduce((a,r)=>a+r.ms,0)/1000;
  sum.innerHTML=
     '<div class="sum-box"><div class="lbl">올린 파일</div><div class="val">'+CONVF.length+'<span> 개</span></div></div>'
    +'<div class="sum-box"><div class="lbl">변환 완료</div><div class="val" style="color:var(--ok)">'+ok+'<span> 개</span></div></div>'
    +(no?'<div class="sum-box"><div class="lbl">실패</div><div class="val" style="color:var(--err)">'+no+'<span> 개</span></div></div>':'')
    +'<div class="sum-box"><div class="lbl">걸린 시간</div><div class="val">'+sec.toFixed(1)+'<span> 초</span></div></div>';
}

function convSaveOne(name,bytes){
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/dxf'}));
  const a=document.createElement('a');
  a.href=url; a.download=name.replace(/\.dwg$/i,'')+'.dxf';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url),4000);
}

/* 새 해독기 인스턴스 — 큰 파일을 연달아 돌리면 WASM 메모리가 계속 불어나므로 중간에 갈아 끼운다 */
async function convFreshEngine(){
  const e=await dwgEngine(); if(!e)return null;
  try{ const n=await e.api.LibreDwg.create(e.from==='저장소/lib'?docURL('./lib/'):docURL('./')); if(n)return n; }catch(_){}
  return e.libre;
}

async function convRun(){
  if(CONVBUSY)return;
  if(!CONVF.length)return alert('DWG 파일을 먼저 올려 주세요.');
  const todo=CONVF.filter(r=>r.st!=='ok');
  if(!todo.length)return alert('이미 전부 변환했습니다.');

  const auto=document.getElementById('convAuto').checked;
  const go=document.getElementById('convGo');
  const bar=document.getElementById('convBar'), barIn=document.getElementById('convBarIn');
  const msg=document.getElementById('convEngineMsg');

  CONVBUSY=true; go.disabled=true; go.textContent='변환 중…';
  bar.style.display='block'; barIn.style.width='0%';
  msg.style.display='block'; msg.className='file-info'; msg.innerHTML='DWG 해독기를 불러오는 중입니다…';

  let libre=null;
  try{ libre=await convFreshEngine(); }catch(e){ }
  if(!libre){
    msg.className='file-info err';
    msg.innerHTML='DWG 해독기를 불러오지 못했습니다. '
      +'libredwg-core.js · libredwg-web.js · libredwg-web.wasm 세 파일이 이 HTML 과 같은 폴더에 있어야 합니다.'
      +(DWGENG_ERR?'<br>사유: '+cut(DWGENG_ERR,160):'');
    CONVBUSY=false; go.disabled=false; go.textContent='변환 시작'; return;
  }
  msg.innerHTML='DWG 해독기 사용 가능 ('+(DWGENG?DWGENG.from:'저장소')+') — 변환은 이 브라우저 안에서만 이뤄집니다.';

  /* ZIP 으로 받을 때는 변환하는 즉시 압축해 넣고 원본은 버린다 (메모리 절약) */
  let zip=null, chunks=null;
  if(!auto){
    chunks=[];
    zip=new fflate.Zip((err,dat)=>{ if(!err&&dat)chunks.push(dat); });
  }

  let since=0, done=0;
  for(const r of todo){
    r.st='run'; r.err=''; convRender();
    await new Promise(res=>setTimeout(res,16));          /* 화면 갱신 틈 주기 */
    const t0=performance.now();
    try{
      if(since>150*1048576){                              /* 누적 150MB 마다 해독기 교체 */
        const nx=await convFreshEngine(); if(nx)libre=nx; since=0;
      }
      const buf=await r.file.arrayBuffer();
      let out=null;
      try{ out=libre.dwg_write_dxf(buf); }
      catch(e){                                           /* 메모리 부족 등 — 새 해독기로 한 번 더 */
        const nx=await convFreshEngine(); since=0;
        if(nx){ libre=nx; out=libre.dwg_write_dxf(buf); } else throw e;
      }
      if(!out||!out.length)throw new Error('해독기가 이 DWG 를 읽지 못했습니다 (손상됐거나 지원하지 않는 판).');
      r.ms=performance.now()-t0; r.outSize=out.length; r.st='ok'; r.out=true;
      since+=r.file.size;
      if(auto){ convSaveOne(r.name,out); }
      else{
        const f=new fflate.ZipDeflate(r.name.replace(/\.dwg$/i,'')+'.dxf',{level:6});
        zip.add(f); f.push(out,true);
      }
      out=null;
    }catch(e){
      r.st='no'; r.ms=performance.now()-t0; r.err=(e&&e.message)||String(e);
    }
    done++; barIn.style.width=Math.round(done/todo.length*100)+'%';
    convRender();
    await new Promise(res=>setTimeout(res,16));
  }

  if(!auto&&zip){
    zip.end();
    CONVZIP=chunks;
    document.getElementById('convZip').disabled=!CONVF.some(r=>r.st==='ok');
  }
  CONVBUSY=false; go.disabled=false; go.textContent='변환 시작';
  const ok=CONVF.filter(r=>r.st==='ok').length, no=CONVF.filter(r=>r.st==='no').length;
  msg.className='file-info'+(no?' warn':'');
  msg.innerHTML='변환 끝 — 완료 '+ok+'개'+(no?' / 실패 '+no+'개':'')
    +(auto?' · 내려받기 폴더를 확인해 주세요.':' · 아래 「ZIP으로 묶어 받기」를 누르세요.');
}

function convZipSave(){
  if(!CONVZIP||!CONVZIP.length)return alert('묶을 파일이 없습니다. 먼저 변환해 주세요.');
  const url=URL.createObjectURL(new Blob(CONVZIP,{type:'application/zip'}));
  const a=document.createElement('a');
  a.href=url; a.download='DXF변환_'+stamp()+'.zip';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url),6000);
}

/* ===== 중량 계산기 =====
   다른 곳에서 만든 페이지를 한 글자도 고치지 않고 iframe 안에 그대로 띄운다.
   같은 문서에 붙이면 :root 변수·button 서식·num()·render()·DATA 가 전부 부딪혀
   페이지가 통째로 멈추므로, 칸을 나눠 따로 돌린다. */

/* ===== 계산기 어두운 화면 =====
   원본 파일은 그대로 두고, iframe 안에 색만 한 겹 덮어씌운다. */
const CALCDARK=
 ':root{color-scheme:dark;--bg:#131E2B;--card:#1A2737;--line:#26374D;'
+'--text:#E6EDF5;--muted:#9AA8BB;--dark:#344860;--red:#F07A82;--green:#7EE2B0;--blue:#8FB4E3}'
+'.card{box-shadow:0 1px 2px rgba(0,0,0,.45)}'
+'.tab{background:#1B2939;color:var(--text)}'
+'.tab.active{background:var(--dark);color:#E6EDF5;border-color:#44597A}'
+'label{color:#9AA8BB}'
+'input,select{background:#1B2939;color:var(--text);border-color:#26374D}'
+'input:focus,select:focus{outline:2px solid #8FB4E3}'
+'.unitbox{background:#1B2939;color:var(--text)}'
+'.secondary{background:#1B2939;color:var(--text);border-color:#26374D}'
+'.quick{background:#1B2939;color:var(--text);border-color:#26374D}'
+'.quick:active{background:#24374F}'
+'.status{background:#15302A;border-color:#2E6B52;color:#7EE2B0}'
+'.result{background:#344860;color:#E6EDF5}'
+'.result-actions button{background:#405673;color:#E6EDF5;border-color:#5B739A}'
+'.item{background:#1B2939;border-color:#26374D}'
+'.remove{background:#33202A;border-color:#6B3B44;color:#F07A82}'
+'.info{background:#1A2737}'
+'.empty{color:#8290A2}'
+'.footer-note strong{color:#C7D4E3}';

/* 지금 화면이 어두운지 */
function calcIsDark(){
  const t=document.documentElement.getAttribute('data-theme');
  if(t==='dark')return true;
  if(t==='light')return false;
  return window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches;
}
/* 계산기 칸에 어두운 색을 얹거나 걷어낸다 */
function calcTheme(){
  const f=document.getElementById('calcFrame'); if(!f)return;
  let d; try{ d=f.contentDocument; }catch(_){ return; }
  if(!d||!d.head)return;
  let st=d.getElementById('__dark');
  if(calcIsDark()){
    if(!st){ st=d.createElement('style'); st.id='__dark'; d.head.appendChild(st); }
    st.textContent=CALCDARK;
  }else if(st){ st.remove(); }
}

let CALCON=false;
function calcBoot(){
  const f=document.getElementById('calcFrame');
  if(!f||CALCON)return;
  const box=document.getElementById('calcSrc');
  if(!box){f.srcdoc='<p style="font:15px sans-serif;padding:24px">계산기 내용을 찾지 못했습니다.</p>';return;}
  CALCON=true;
  f.srcdoc=box.textContent;
  /* 내용 높이에 맞춰 칸 키우기 — 막히면 CSS 기본 높이를 그대로 쓴다 */
  f.addEventListener('load',()=>{
    /* 내용 높이에 맞춰 칸을 키운다.
       body.scrollHeight 를 재면 '칸이 커짐 → body 가 커짐 → 칸이 또 커짐' 되먹임이 생기므로,
       내용을 담은 .app 의 실제 높이만 잰다. */
    const fit=()=>{ try{
      const d=f.contentDocument; if(!d)return;
      const box=d.querySelector('.app')||d.body; if(!box)return;
      const r=box.getBoundingClientRect();
      const h=Math.min(Math.ceil(r.height)+16,4000);
      if(h>200&&Math.abs(h-f.clientHeight)>8)f.style.height=h+'px';
    }catch(_){} };
    calcTheme();
    fit(); setTimeout(fit,200); setTimeout(fit,800);
    try{ new f.contentWindow.ResizeObserver(fit).observe(f.contentDocument.querySelector('.app')||f.contentDocument.body); }catch(_){}
  });
}
