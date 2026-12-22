
/* ================= 화면 전환 ================= */
function showPage(id,btn){
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.getElementById('page-'+id).classList.add('active');
  document.querySelectorAll('.main-tab').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  if(id==='dwg')dwgEngineBadge();
  if(id==='calc')calcBoot();   /* 처음 들어갈 때만 계산기를 띄운다 */
}
function showSub(key,sub,btn){
  document.querySelectorAll('#page-'+key+' .subpage').forEach(p=>p.classList.remove('active'));
  document.getElementById('sub-'+key+'-'+sub).classList.add('active');
  btn.parentNode.querySelectorAll('.sub-tab').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  if(sub==='txt')dwgEngineBadge();
}
function toggleAgg(key){
  if(!DATA[key]||!DATA[key].rows.length)return;
  AGG[key]=!AGG[key];
  const b=document.getElementById('agg-'+key);
  b.textContent=AGG[key]?'집계 ON (부재번호별 합산)':'집계 OFF';
  b.classList.toggle('active',AGG[key]);
  render(key);          /* render 안에서 AGG 를 읽어 실제로 합산한다 */
}

/* ================= 2. BOM 리뷰전 비교 ================= */
function bdPick(side,file,opt){
  const info=document.getElementById('bd'+side+'Info');
  info.style.display='block';info.className='file-info';
  info.innerHTML='⏳ 읽는 중... ('+clean(file.name)+')';
  const fr=new FileReader();
  fr.onload=ev=>bdLoad(side,new Uint8Array(ev.target.result),file.name,opt||{});
  fr.readAsArrayBuffer(file);
}
function bdLoad(side,buf,fname,opt){
  const info=document.getElementById('bd'+side+'Info');
  try{
    const d=parseSheet(buf,opt);
    const st={buf:buf,name:fname,d:d,map:autoMap(d.cols)};
    BDF[side]=st;
    bdSummary(side);
    mapUI('bd'+side+'Map',st,chg=>{
      if(chg)bdLoad(side,buf,fname,{sheet:chg.sheet,headerRow:chg.headerRow});
      else{ bdSummary(side); if(BDCMP)bomCompare(); }
    });
  }catch(err){
    BDF[side]=null;
    info.className='file-info err';
    info.innerHTML='❌ 읽기 실패: '+err.message;
    const h=document.getElementById('bd'+side+'Map'); if(h)h.style.display='none';
  }
}
function bdSummary(side){
  const st=BDF[side]; if(!st)return;
  const info=document.getElementById('bd'+side+'Info');
  const d=st.d, m=st.map;
  const isSummary=r=>{
    const empty=[m.item,m.assm,m.mark].every(c=>!c||clean(r[c])==='');
    return empty&&m.wgt&&num(r[m.wgt])>0;
  };
  const summaries=d.rows.filter(isSummary);
  st.data=d.rows.filter(r=>!isSummary(r));
  let sum=0; st.data.forEach(r=>sum+=num(r[m.wgt]));
  st.realSum=r1(sum);
  const keyOk=!!(m.mark||m.assm);
  info.className='file-info'+(keyOk?'':' err');
  info.innerHTML=(keyOk?'':'⚠️ ')+'<strong>'+clean(st.name)+'</strong><br>'+d.mode
    +'<br>시트 「'+clean(d.sheet)+'」 · <strong>머리글 '+(d.headerRow+1)+'행</strong>'
    +' · 데이터 <strong>'+st.data.length.toLocaleString()+'행</strong>'
    +(m.wgt?' · 총중량 '+st.realSum.toLocaleString()+' Kg':'')
    +(summaries.length?'<br>TOTAL 요약행 '+summaries.length+'건 제외':'')
    +(keyOk?'':'<br><strong>부재번호로 쓸 열을 아래에서 골라 주세요.</strong>');
}

function bdKeyOf(r,m,mode){
  const a=m.assm?clean(r[m.assm]).toUpperCase():'';
  const k=m.mark?clean(r[m.mark]).toUpperCase():'';
  if(mode==='assm')return a;
  if(mode==='both')return a+'|'+k;
  return k;
}
function bdAgg(st,mode){
  const m=st.map, cols=st.d.cols, out=new Map();
  (st.data||st.d.rows).forEach(r=>{
    const k=bdKeyOf(r,m,mode); if(!k||k==='|')return;
    let o=out.get(k);
    if(!o){ o={key:k,qty:0,wgt:0,n:0,v:{}}; out.set(k,o); }
    o.qty+=num(r[m.qty]); o.wgt+=num(r[m.wgt]); o.n++;
    /* 연결된 열만 보면 MEMBER SIZE 같은 열의 변경을 놓치므로 모든 열 값을 모아둔다 */
    for(let c=0;c<cols.length;c++){
      const name=cols[c];
      if(name===m.qty||name===m.wgt)continue;
      const val=clean(r[name]);
      if(val==='')continue;
      if(!o.v[name])o.v[name]=new Set();
      o.v[name].add(val);
    }
  });
  out.forEach(o=>{
    o.qty=r1(o.qty); o.wgt=r1(o.wgt);
    o.s={};
    for(const c in o.v)o.s[c]=[...o.v[c]].sort().join(' / ');
    const g=k=>m[k]?(o.s[m[k]]||''):'';
    o.mark=g('mark'); o.assm=g('assm'); o.desc=g('desc'); o.thk=g('thk');
    o.wide=g('wide'); o.len=g('len'); o.matl=g('matl'); o.rmk=g('rmk');
    delete o.v;
  });
  return out;
}

function bomCompare(){
  const msg=document.getElementById('bdMsg');
  msg.style.display='block';msg.className='file-info';
  if(!BDF.A||!BDF.B){msg.className='file-info err';msg.innerHTML='❌ Rev. (전)·(후) BOM 을 모두 올려 주세요.';return;}
  for(const sd of ['A','B']){
    const m=BDF[sd].map;
    if(!m.mark&&!m.assm){
      msg.className='file-info err';
      msg.innerHTML='❌ '+(sd==='A'?'Rev. (전)':'Rev. (후)')+' BOM 에서 <strong>부재번호로 쓸 열</strong>이 정해지지 않았습니다.'
        +'<br>해당 파일의 「열 연결」에서 부재번호(또는 조립번호)를 골라 주세요.';
      return;
    }
  }
  const mode=document.getElementById('bdKey').value;
  const A=bdAgg(BDF.A,mode), B=bdAgg(BDF.B,mode);
  const skipA=(BDF.A.data||BDF.A.d.rows).filter(r=>{const k=bdKeyOf(r,BDF.A.map,mode);return !k||k==='|';}).length;
  const skipB=(BDF.B.data||BDF.B.d.rows).filter(r=>{const k=bdKeyOf(r,BDF.B.map,mode);return !k||k==='|';}).length;
  const keys=[...new Set([...A.keys(),...B.keys()])].sort();
  /* 양쪽에 모두 있는 열은 전부 비교한다. 키로 쓰는 열과 수량·중량은 따로 처리. */
  const mA=BDF.A.map, mB=BDF.B.map;
  const keyCols=[mA.mark,mA.assm,mB.mark,mB.assm].filter(Boolean);
  const common=BDF.A.d.cols.filter(c=>BDF.B.d.cols.indexOf(c)>=0
    && c!==mA.qty && c!==mA.wgt && keyCols.indexOf(c)<0);
  /* 규격으로 볼 열 — 이 열이 바뀌면 발주 사고로 이어지므로 등급을 높인다 */
  const specCols=new Set([mA.desc,mA.thk,mA.wide,mA.len,mA.matl].filter(Boolean));
  common.forEach(c=>{ if(/SIZE|규격|THK|두께|WIDE|폭|LENGTH|길이|MATL|재질|SECTION/i.test(c))specCols.add(c); });
  /* 재발행 때마다 바뀌는 관리용 열은 설계 변경과 구분한다.
     (REV DATE·PHASE·BASIC NAME 등이 전 행에서 바뀌면 진짜 변경이 묻힌다) */
  const admin=new Set();
  common.forEach(c=>{ if(ADMINRE.test(c))admin.add(c); });
  BDSKIP.forEach(c=>admin.add(c));
  /* 연결된 열은 친숙한 이름으로, 그 밖의 열은 BOM 에 적힌 이름 그대로 표시한다 */
  const LBL={};
  [['desc','규격'],['thk','THK'],['wide','WIDE'],['len','길이'],['matl','재질'],
   ['rmk','비고'],['item','ITEM'],['netwgt','단중'],['paint','도장면적']].forEach(([k,l])=>{
    if(mA[k])LBL[mA[k]]=l;
  });

  const rows=keys.map(k=>{
    const a=A.get(k), b=B.get(k);
    if(!b)return {key:k,kind:'삭제',a:a,b:null,changed:['삭제됨'],spec:false};
    if(!a)return {key:k,kind:'신규',a:null,b:b,changed:['신규'],spec:false};
    const ch=[], adm=[]; let spec=false, qtyCh=false;
    if(a.qty!==b.qty){ ch.push('수량 '+a.qty+'→'+b.qty); qtyCh=true; }
    if(Math.abs(a.wgt-b.wgt)>0.05)ch.push('중량 '+a.wgt.toLocaleString()+'→'+b.wgt.toLocaleString());
    common.forEach(c=>{
      const x=a.s[c]||'', y=b.s[c]||'';
      if(x===y)return;
      if(BDSKIP.has(c))return;                       /* 사용자가 끈 열은 아예 안 본다 */
      const txt=(LBL[c]||c)+' 「'+cut(x)+'」→「'+cut(y)+'」';
      if(admin.has(c)){ adm.push('[관리] '+txt); return; }
      ch.push(txt);
      if(specCols.has(c))spec=true;
    });
    let kind='동일';
    if(ch.length)kind = spec ? '규격변경' : (qtyCh ? (b.qty>a.qty?'수량 증가':'수량 감소') : '내용변경');
    else if(adm.length)kind='관리정보';
    return {key:k,kind:kind,a:a,b:b,changed:ch.concat(adm),design:ch,admin:adm,spec:spec};
  });
  /* 한쪽에만 있는 열 알림 */
  const onlyA=BDF.A.d.cols.filter(c=>BDF.B.d.cols.indexOf(c)<0);
  const onlyB=BDF.B.d.cols.filter(c=>BDF.A.d.cols.indexOf(c)<0);
  bdRename(rows);
  BDCMP={rows:rows,mode:mode};
  const c=t=>rows.filter(r=>r.kind===t).length;
  const chg=rows.filter(r=>r.kind!=='동일').length;
  msg.innerHTML='비교 완료 — 기준 '+({mark:'MARK',assm:'ASSM-MK',both:'조립번호+부재번호'})[mode]
    +'<br>Rev. (전) '+A.size.toLocaleString()+'종 / Rev. (후) '+B.size.toLocaleString()+'종 · '
    +'<strong>변경 '+chg.toLocaleString()+'건</strong>'
    +'<br>비교한 열 '+(common.length-admin.size)+'개'
    +(admin.size?' · 관리용 열 '+admin.size+'개는 따로 분류 ('+[...admin].join(', ')+')':'');
  if(skipA||skipB)msg.innerHTML+='<br>⚠️ 기준 열이 비어 비교에서 빠진 행: Rev. (전) <strong>'+skipA.toLocaleString()
    +'행</strong> / Rev. (후) <strong>'+skipB.toLocaleString()+'행</strong>'
    +(mode==='mark'?' — 부재번호가 없는 볼트·소물은 「조립번호」 기준으로 바꾸면 포함됩니다.':'');
  if(onlyA.length)msg.innerHTML+='<br>⚠️ Rev. (전)에만 있는 열: <strong>'+onlyA.join(', ')+'</strong>';
  if(onlyB.length)msg.innerHTML+='<br>⚠️ Rev. (후)에만 있는 열: <strong>'+onlyB.join(', ')+'</strong>';
  if(!chg)msg.innerHTML+='<br>바뀐 내용이 없습니다.';
  const rn=rows.filter(r=>r.rename).length;
  document.getElementById('bdSum').innerHTML=`
    <div class="sum-box"><div class="lbl">삭제됨</div><div class="val" style="${c('삭제')?'color:var(--err)':''}">${c('삭제')}<span> 종</span></div></div>
    <div class="sum-box"><div class="lbl">신규</div><div class="val" style="${c('신규')?'color:var(--ok)':''}">${c('신규')}<span> 종</span></div></div>
    <div class="sum-box"><div class="lbl">번호변경 의심</div><div class="val" style="${rn?'color:var(--accent)':''}">${rn}<span> 종</span></div></div>
    <div class="sum-box"><div class="lbl">수량 증가</div><div class="val" style="${rows.filter(r=>/^수량 증가/.test(r.kind)).length?'color:var(--warn)':''}">${rows.filter(r=>/^수량 증가/.test(r.kind)).length}<span> 종</span></div></div>
    <div class="sum-box"><div class="lbl">수량 감소</div><div class="val" style="${rows.filter(r=>/^수량 감소/.test(r.kind)).length?'color:var(--warn)':''}">${rows.filter(r=>/^수량 감소/.test(r.kind)).length}<span> 종</span></div></div>
    <div class="sum-box"><div class="lbl">규격 변경</div><div class="val" style="${c('규격변경')?'color:var(--err)':''}">${c('규격변경')}<span> 종</span></div></div>
    <div class="sum-box"><div class="lbl">기타 내용 변경</div><div class="val" style="${c('내용변경')?'color:var(--warn)':''}">${c('내용변경')}<span> 종</span></div></div>
    <div class="sum-box"><div class="lbl">관리정보만</div><div class="val">${c('관리정보')}<span> 종</span></div></div>
    <div class="sum-box"><div class="lbl">동일</div><div class="val">${c('동일')}<span> 종</span></div></div>`;
  document.getElementById('bdSearch').style.display='flex';
  bdColsUI(common,admin);
  bomDiffRender();
}
/* 비교에 쓸 열을 직접 켜고 끌 수 있게 한다 */
function bdColsUI(common,admin){
  const host=document.getElementById('bdCols'); if(!host)return;
  host.style.display='block';
  host.innerHTML='<div class="cmap-title">비교 대상 열 — 누르면 켜고 끕니다 '
    +'<span class="tag mute">회색 = 관리용(설계 변경으로 세지 않음)</span> '
    +'<span class="tag bad">취소선 = 아예 비교 안 함</span></div>'
    +'<div class="chip-row">'+common.map(c=>{
      const off=BDSKIP.has(c), ad=admin.has(c)&&!off;
      return '<button type="button" class="chip'+(off?' off':'')+(ad?' adm':'')
        +'" data-col="'+clean(c).replace(/"/g,'')+'">'+clean(c)+'</button>';
    }).join('')+'</div>';
  host.querySelectorAll('[data-col]').forEach(b=>{
    b.addEventListener('click',()=>{
      const c=b.dataset.col;
      if(BDSKIP.has(c))BDSKIP.delete(c); else BDSKIP.add(c);
      bomCompare();
    });
  });
}
/* 부재번호만 바뀐 것으로 보이는 짝 찾기
   ───────────────────────────────────────────────────────────────
   줄어들거나 없어진 부재(공급)와 새로 생기거나 늘어난 부재(수요) 중
   규격·THK·WIDE·길이·재질이 모두 같고 개수까지 딱 맞는 것이 있으면
   번호만 바뀐 것일 수 있으므로 양쪽에 표시해 둔다.
   단정하지 않고 「도면 검토 필요」로 남긴다. */
function bdRename(rows){
  const sig=o=>{
    if(!o)return null;
    const v=[o.desc||'',o.thk||'',o.wide||'',o.len||'',o.matl||''];
    return v.join('|')==='||||' ? null : v.join('|');
  };
  const put=(m,k,x)=>{ if(!k)return; if(!m.has(k))m.set(k,[]); m.get(k).push(x); };
  const supply=new Map(), demand=new Map();
  rows.forEach(r=>{
    if(r.kind==='삭제')            put(supply,sig(r.a),{r:r,q:r.a.qty});
    else if(r.kind==='수량 감소')  put(supply,sig(r.a),{r:r,q:r1(r.a.qty-r.b.qty)});
    else if(r.kind==='신규')       put(demand,sig(r.b),{r:r,q:r.b.qty});
    else if(r.kind==='수량 증가')  put(demand,sig(r.b),{r:r,q:r1(r.b.qty-r.a.qty)});
  });
  /* 같은 부재번호가 다른 조립에 있을 수 있으므로 조립번호까지 붙여 구분한다 */
  const nm=r=>{
    const o=r.b||r.a;
    const a=(o&&o.assm)||'', m=(o&&o.mark)||'';
    if(a&&m&&a!==m)return a+' ▸ '+m;
    return m||a||String(r.key).replace(/\|$/,'').replace(/\|/g,' ▸ ');
  };
  demand.forEach((ds,k)=>{
    const ss=supply.get(k); if(!ss||!ss.length)return;
    ds.forEach(d=>{
      const hit=ss.filter(x=>Math.abs(x.q-d.q)<0.0001);
      if(!hit.length)return;
      const all=[...new Set(hit.map(h=>nm(h.r)))].filter(x=>x!==nm(d.r));
      if(!all.length)return;
      const names=all.slice(0,3);
      const more=all.length>3?(' 외 '+(all.length-3)+'건'):'';
      /* 새로 생긴 쪽 */
      d.r.rename=true;
      d.r.kind = (d.r.kind==='신규') ? '신규(부재번호 변경)' : '수량 증가(번호변경 의심)';
      d.r.changed=[names.join(' / ')+more+' 과 규격·길이·수량이 똑같음 / 도면 검토 필요']
                  .concat(d.r.changed.filter(x=>x!=='신규'));
      /* 없어진 쪽 */
      hit.forEach(h=>{
        h.r.rename=true;
        if(h.r.kind==='삭제')h.r.kind='삭제(부재번호 변경)';
        else if(h.r.kind==='수량 감소')h.r.kind='수량 감소(번호변경 의심)';
        h.r.changed=[nm(d.r)+' 로 번호가 바뀐 것으로 보임 / 도면 검토 필요']
                    .concat(h.r.changed.filter(x=>x!=='삭제됨'));
      });
    });
  });
}
function bomDiffRender(){
  if(!BDCMP)return;
  const q=document.getElementById('bdQ').value.trim().toLowerCase();
  const f=document.getElementById('bdF').value;
  let rows=BDCMP.rows;
  if(f===''){rows=rows.filter(r=>r.kind!=='동일'&&r.kind!=='관리정보');}
  else if(f==='삭제')rows=rows.filter(r=>/^삭제/.test(r.kind));
  else if(f==='신규')rows=rows.filter(r=>/^신규/.test(r.kind));
  else if(f==='증가')rows=rows.filter(r=>/^수량 증가/.test(r.kind));
  else if(f==='감소')rows=rows.filter(r=>/^수량 감소/.test(r.kind));
  else if(f==='번호')rows=rows.filter(r=>r.rename);
  else if(f==='규격')rows=rows.filter(r=>r.kind==='규격변경');
  else if(f==='내용')rows=rows.filter(r=>r.kind==='내용변경');
  else if(f==='관리')rows=rows.filter(r=>r.kind==='관리정보');
  if(q)rows=rows.filter(r=>{
    const o=r.b||r.a;
    return [r.key,o.desc,o.thk,o.len,o.matl,o.rmk].join(' ').toLowerCase().includes(q);
  });
  const tbl=document.getElementById('bdTbl');
  const th=tbl.querySelector('thead'), tb=tbl.querySelector('tbody');
  if(!rows.length){th.innerHTML='';tb.innerHTML='<tr><td class="empty">조건에 맞는 항목이 없습니다.</td></tr>';return;}
  th.innerHTML='<tr><th>구분</th><th>조립번호</th><th>부재번호</th><th>규격</th><th>THK</th><th>길이</th>'
    +'<th>재질</th><th>수량 전</th><th>수량 후</th><th>중량 전</th><th>중량 후</th><th>바뀐 내용</th></tr>';
  const badge=k=>{
    if(/부재번호 변경|번호변경/.test(k))return '<span class="tag rn">'+k+'</span>';
    const m={'삭제':'bad','신규':'good','규격변경':'bad',
             '수량 증가':'warn','수량 감소':'warn','내용변경':'warn','관리정보':'mute','동일':'mute'};
    return '<span class="tag '+(m[k]||'mute')+'">'+k+'</span>';
  };
  tb.innerHTML=rows.slice(0,800).map(r=>{
    const o=r.b||r.a, p=r.a, n=r.b;
    return '<tr><td>'+badge(r.kind)+'</td>'
      +'<td>'+(o.assm||'')+'</td><td class="mark">'+(o.mark||String(r.key).replace(/\|$/,'').replace(/\|/g,' ▸ '))+'</td>'
      +'<td>'+(o.desc||'')+'</td><td>'+(o.thk||'')+'</td><td>'+(o.len||'')+'</td><td>'+(o.matl||'')+'</td>'
      +'<td class="num">'+(p?p.qty.toLocaleString():'-')+'</td>'
      +'<td class="num">'+(n?n.qty.toLocaleString():'-')+'</td>'
      +'<td class="num">'+(p?p.wgt.toLocaleString():'-')+'</td>'
      +'<td class="num">'+(n?n.wgt.toLocaleString():'-')+'</td>'
      +'<td style="white-space:normal;max-width:420px">'+(r.changed.join('<br>')||'-')+'</td></tr>';
  }).join('')+(rows.length>800?'<tr><td class="empty" colspan="12">상위 800건만 표시 — 전체는 엑셀로 받으세요.</td></tr>':'');
}
function bomDiffExport(){
  if(!BDCMP)return alert('먼저 비교를 실행하세요.');
  const idx=new Map();
  BDCMP.rows.forEach(r=>idx.set(r.key,r));
  const mode=BDCMP.mode;

  /* 원본 서식을 그대로 두고 맨 앞에 구분 / 바뀐 내용 두 열을 끼워 넣는다.
     원본의 제목행·합계행·빈행까지 위치 그대로 유지하므로 평소 보시던 모양 그대로다. */
  const build=(side,label)=>{
    const st=BDF[side];
    if(!st||!st.d||!st.d.aoa)return null;
    const d=st.d, m=st.map, h=d.headerRow;
    const verdict=new Map();
    (st.data||d.rows).forEach(r=>{
      if(r.__row===undefined)return;
      const k=bdKeyOf(r,m,mode);
      if(!k||k==='|')return;
      const hit=idx.get(k);
      if(hit)verdict.set(r.__row,hit);
    });
    let maxc=0;
    d.aoa.forEach(r=>{ if(r&&r.length>maxc)maxc=r.length; });
    const out=d.aoa.map((row,i)=>{
      let a='',b='';
      if(i===h){ a='구분'; b='바뀐 내용'; }
      else if(i>h){
        const v=verdict.get(i);
        if(v&&v.kind!=='동일'){ a=v.kind; b=v.changed.join(' / '); }
      }
      const src=[];
      for(let j=0;j<maxc;j++)src.push(asIs((row||[])[j]));   /* 원본 그대로 — * 표기 보존 */
      return [a,b].concat(src);
    });
    const w=[11,42];
    for(let j=0;j<maxc;j++){
      let mx=5;
      for(let i=h;i<Math.min(d.aoa.length,500);i++){
        const v=String((d.aoa[i]||[])[j]==null?'':(d.aoa[i]||[])[j]);
        if(v.length>mx)mx=v.length;
      }
      w.push(Math.min(mx+2,30));
    }
    const last=colLetter(maxc+2);
    return {name:label, aoa:out, lastColIdx:maxc+2, widths:w,
            freezeRow:h+1, filterRef:'A'+(h+1)+':'+last+(h+1)};
  };

  const sheets=[];
  const sB=build('B','Rev.(후) 원본'), sA=build('A','Rev.(전) 원본');
  if(sB)sheets.push(sB);
  if(sA)sheets.push(sA);
  if(!sheets.length)return alert('원본 자료를 찾지 못했습니다. 파일을 다시 올려 주세요.');

  /* 셋째 장 — 변경된 것만 모은 요약 (빠르게 훑어볼 때 쓰는 보조 자료) */
  const chg=BDCMP.rows.filter(r=>r.kind!=='동일');
  const head=['구분','조립번호','부재번호','규격','THK','WIDE','길이','재질',
              '수량(전)','수량(후)','수량차','중량(전)','중량(후)','중량차','바뀐 내용'];
  const body=chg.map(r=>{
    const o=r.b||r.a, pz=r.a, n=r.b;
    return [r.kind,o.assm||'',o.mark||String(r.key).replace(/\|$/,'').replace(/\|/g,' ▸ '),o.desc||'',keepExact(o.thk),keepExact(o.wide),
            keepExact(o.len),o.matl||'',
            pz?keepNum(pz.qty):'', n?keepNum(n.qty):'', (pz&&n)?keepNum(r1(n.qty-pz.qty)):'',
            pz?keepNum(pz.wgt):'', n?keepNum(n.wgt):'', (pz&&n)?keepNum(r1(n.wgt-pz.wgt)):'',
            r.changed.join(' / ')];
  });
  sheets.push({
    name:'변경요약', aoa:[[],[],head].concat(body.length?body:[['(바뀐 내용 없음)']]),
    lastColIdx:15, freezeRow:3, filterRef:'A3:O3',
    formulas:[['I2','SUBTOTAL(9,I3:I1048576)'],['J2','SUBTOTAL(9,J3:J1048576)'],
              ['L2','SUBTOTAL(9,L3:L1048576)'],['M2','SUBTOTAL(9,M3:M1048576)']],
    widths:[10,16,18,24,8,8,10,10,10,10,9,12,12,11,52]
  });

  saveBookMulti({sheets:sheets, file:'BOM_Rev전후_비교_'+stamp()+'.xlsx'});
}

function bomDiffReset(){
  BDF.A=null;BDF.B=null;BDCMP=null;
  ['bdA','bdB'].forEach(i=>{document.getElementById(i).value='';});
  BDSKIP.clear();
  ['bdAInfo','bdBInfo','bdMsg','bdAMap','bdBMap','bdCols'].forEach(i=>{const e=document.getElementById(i);if(e){e.style.display='none';e.innerHTML='';}});
  document.getElementById('bdSum').innerHTML='';
  document.getElementById('bdSearch').style.display='none';
  const t=document.getElementById('bdTbl');
  t.querySelector('thead').innerHTML='';t.querySelector('tbody').innerHTML='';
}
