
/* ===================================================================
   4. 부재 위치 관리 — 바코드 · 사진 · OCR
   =================================================================== */

/* ---- 사진 올리기 ---- */
function photoAdd(files){
  const info=document.getElementById('photoInfo');
  info.style.display='block';info.className='file-info';
  let added=0;
  [...files].forEach(f=>{
    if(!/^image\//.test(f.type))return;
    PHOTOS.push({name:f.name,size:f.size,file:f,url:URL.createObjectURL(f),
                 bar:'',ocr:'',note:'',weak:false,state:'대기',dup:false});
    added++;
  });
  info.innerHTML=added?('사진 <strong>'+PHOTOS.length+'장</strong> 준비됨. 「바코드 읽기 + 문자인식」을 누르세요.')
                     :'❌ 이미지 파일이 아닙니다.';
  if(!added)info.className='file-info err';
  photoRender();
}
function photoClear(){
  PHOTOS.forEach(p=>{try{URL.revokeObjectURL(p.url);}catch(e){}});
  PHOTOS.length=0;
  document.getElementById('photoFile').value='';
  const i=document.getElementById('photoInfo');i.style.display='none';i.innerHTML='';
  photoRender();
}
function photoRender(){
  const w=document.getElementById('photoWrap');
  if(!PHOTOS.length){w.innerHTML='';return;}
  w.innerHTML='<div class="photo-grid">'+PHOTOS.map((p,i)=>{
    const st=p.state==='완료'?(p.bar?'<span class="tag good">바코드 '+p.bar+'</span>'
                                    :'<span class="tag mute">바코드 없음</span>')
            :(p.state==='인식중'?'<span class="tag warn">인식 중...</span>':'<span class="tag mute">대기</span>');
    const dup=p.dup?'<span class="tag bad">중복 업로드</span>':'';
    const ocr=p.state==='완료'?('<div class="ocr-box">'
        +'<div class="ocr-head">문자인식 결과 <span class="tag '+(p.weak?'bad':'warn')+'">'
        +(p.weak?'인식 실패 — 직접 입력':'검증 필요')+'</span></div>'
        +'<textarea class="ocr-text" data-pi="'+i+'" rows="2" placeholder="사진을 눌러 크게 보고 부재번호를 직접 적으세요">'+clean(p.ocr)+'</textarea>'
        +(p.note?'<div class="ocr-note">라벨에서 읽음 — '+clean(p.note)+'</div>':'')
        +'<button class="btn btn-gray" style="padding:6px 12px;font-size:12px" onclick="photoUse('+i+')">입력칸으로 보내기</button></div>'):'';
    return '<div class="photo-card">'
      +'<a href="'+p.url+'" target="_blank" rel="noopener"><img src="'+p.url+'" alt="현장사진 '+(i+1)+'"></a>'
      +'<div class="photo-meta"><strong>'+clean(p.name)+'</strong><br>'+st+' '+dup+'</div>'
      +ocr+'</div>';
  }).join('')+'</div>';
}
function photoUse(i){
  const p=PHOTOS[i]; if(!p)return;
  const ta=document.querySelector('.ocr-text[data-pi="'+i+'"]');
  const txt=ta?ta.value:p.ocr;
  const box=document.getElementById('lInput-main');
  box.value=(box.value?box.value.replace(/\s*$/,'')+'\n':'')+txt.trim();
  if(p.bar)document.getElementById('lBar-main').value=p.bar;
  box.focus();
}

/* ---- 바코드 읽기 (Chrome 내장 BarcodeDetector) ---- */
async function barcodeOf(file){
  if(!('BarcodeDetector' in window))return {ok:false,reason:'이 브라우저는 바코드 자동 인식을 지원하지 않습니다 (크롬 권장)'};
  try{
    let fmts=['code_128','code_39','code_93','codabar','ean_13','ean_8','itf','qr_code','data_matrix','pdf417','upc_a','upc_e'];
    try{
      const sup=await window.BarcodeDetector.getSupportedFormats();
      if(sup&&sup.length)fmts=fmts.filter(f=>sup.includes(f));
    }catch(e){}
    const det=new window.BarcodeDetector({formats:fmts});
    const bmp=await createImageBitmap(file);
    const res=await det.detect(bmp);
    try{bmp.close();}catch(e){}
    if(res&&res.length)return {ok:true,value:res.map(r=>r.rawValue).join(' / '),format:res[0].format};
    return {ok:true,value:''};
  }catch(e){ return {ok:false,reason:e.message}; }
}

/* ---- 문자인식 (tesseract.js) ----
   현장 사진은 라벨이 비스듬히·거꾸로 찍히는 일이 많다. 그대로 넣으면
   가로 글씨를 전제한 인식기가 통째로 틀린다. 그래서
   ① 색이 진한 라벨 부분만 찾아 잘라내고 ② 기울기를 펴고
   ③ 네 방향으로 돌려 가며 읽어 가장 그럴듯한 결과를 고른다. */
function imgFromFile(file){
  return new Promise((res,rej)=>{
    const im=new Image();
    im.onload=()=>res(im);
    im.onerror=()=>rej(new Error('사진을 열지 못했습니다.'));
    im.src=URL.createObjectURL(file);
  });
}
/* 배경(철판)과 구분되는 밝은 라벨 찾기 → 중심·각도·크기
   녹슨 철판도 색이 진해서 「채도만」으로는 구분이 안 된다.
   라벨은 형광지라 훨씬 밝으므로 밝기로 1차 구분하고,
   흩어진 녹 얼룩을 걸러내려 가장 크고 반듯한 덩어리 하나만 고른다. */
function findLabel(im){
  const W=im.naturalWidth,H=im.naturalHeight;
  const sc=Math.min(1,400/Math.max(W,H));
  const w=Math.max(8,Math.round(W*sc)), h=Math.max(8,Math.round(H*sc));
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const cx2=c.getContext('2d',{willReadFrequently:true});
  cx2.drawImage(im,0,0,w,h);
  let d;
  try{ d=cx2.getImageData(0,0,w,h).data; }catch(e){ return null; }

  const N=w*h, V=new Uint8Array(N), S=new Float32Array(N), hist=new Int32Array(256);
  for(let i=0,k=0;k<N;k++,i+=4){
    const r=d[i],g=d[i+1],b=d[i+2];
    const mx=Math.max(r,g,b),mn=Math.min(r,g,b);
    V[k]=mx; S[k]=mx===0?0:(mx-mn)/mx; hist[mx]++;
  }
  /* 밝기 자동 경계 (Otsu) */
  let sum=0; for(let t=0;t<256;t++)sum+=t*hist[t];
  let sB=0,wB=0,best=-1,thr=128;
  for(let t=0;t<256;t++){
    wB+=hist[t]; if(!wB)continue;
    const wF=N-wB; if(!wF)break;
    sB+=t*hist[t];
    const mB=sB/wB, mF=(sum-sB)/wF, v=wB*wF*(mB-mF)*(mB-mF);
    if(v>best){best=v;thr=t;}
  }
  let m=new Uint8Array(N);
  for(let k=0;k<N;k++) m[k]=(V[k]>thr && (S[k]>0.15 || V[k]>200))?1:0;

  /* 잡점 제거(열기) → 구멍 메우기(닫기) */
  const morph=(src,r,erode)=>{
    const o=new Uint8Array(N);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      let v=erode?1:0;
      for(let dy=-r;dy<=r&&(erode?v:!v);dy++)for(let dx=-r;dx<=r;dx++){
        const yy=y+dy,xx=x+dx;
        const s2=(yy<0||yy>=h||xx<0||xx>=w)?0:src[yy*w+xx];
        if(erode){ if(!s2){v=0;break;} } else { if(s2){v=1;break;} }
      }
      o[y*w+x]=v;
    }
    return o;
  };
  m=morph(morph(m,1,true),1,false);     /* 열기 */
  m=morph(morph(m,3,false),3,true);     /* 닫기 */

  /* 연결 덩어리 나누기 */
  const lab=new Int32Array(N).fill(-1);
  const stack=new Int32Array(N);
  let bestScore=-1, bestPts=null;
  for(let st=0;st<N;st++){
    if(!m[st]||lab[st]>=0)continue;
    let sp=0; stack[sp++]=st; lab[st]=st;
    const pts=[];
    while(sp){
      const k=stack[--sp];
      const x=k%w, y=(k/w)|0;
      pts.push(x,y);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        const xx=x+dx,yy=y+dy;
        if(xx<0||yy<0||xx>=w||yy>=h)continue;
        const k2=yy*w+xx;
        if(m[k2]&&lab[k2]<0){lab[k2]=st;stack[sp++]=k2;}
      }
    }
    const n=pts.length/2;
    if(n<N*0.01)continue;                       /* 너무 작으면 버림 */
    /* 주축과 치수 */
    let sx=0,sy=0;
    for(let i=0;i<n;i++){sx+=pts[i*2];sy+=pts[i*2+1];}
    const mx2=sx/n, my2=sy/n;
    let vxx=0,vyy=0,vxy=0;
    for(let i=0;i<n;i++){const A=pts[i*2]-mx2,B=pts[i*2+1]-my2;vxx+=A*A;vyy+=B*B;vxy+=A*B;}
    vxx/=n;vyy/=n;vxy/=n;
    const ang=0.5*Math.atan2(2*vxy,vxx-vyy);
    const co=Math.cos(-ang),si=Math.sin(-ang);
    let lo=1e9,hi=-1e9,lo2=1e9,hi2=-1e9;
    for(let i=0;i<n;i++){
      const A=pts[i*2]-mx2,B=pts[i*2+1]-my2;
      const u=A*co-B*si, v2=A*si+B*co;
      if(u<lo)lo=u; if(u>hi)hi=u; if(v2<lo2)lo2=v2; if(v2>hi2)hi2=v2;
    }
    const bw=hi-lo, bh=hi2-lo2;
    const fill=n/Math.max(1,bw*bh);             /* 반듯한 사각형일수록 1에 가깝다 */
    const score=n*fill*fill;
    if(score>bestScore){
      bestScore=score;
      bestPts={cx:mx2/sc, cy:my2/sc, ang:ang, w:bw/sc, h:bh/sc, fill:fill, area:n/N};
    }
  }
  if(!bestPts||bestPts.fill<0.45)return null;   /* 라벨이라 보기 어려움 */
  return bestPts;
}
/* 기울기를 펴서 라벨만 잘라낸 캔버스 */
function cropLabel(im,lab,extraTurn){
  const pad=18;
  const w=Math.round(lab.w+pad*2), h=Math.round(lab.h+pad*2);
  const c=document.createElement('canvas');
  const turn=(extraTurn||0);
  const swap=(turn===90||turn===270);
  c.width = swap?h:w; c.height = swap?w:h;
  const x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
  x.translate(c.width/2,c.height/2);
  x.rotate(turn*Math.PI/180);
  x.rotate(-lab.ang);
  x.translate(-lab.cx,-lab.cy);
  x.drawImage(im,0,0);
  return c;
}
/* 3배 확대 + 회색 + 대비 강화 + 이진화 */
function prepOCR(src){
  const Z=3;
  const c=document.createElement('canvas');
  c.width=src.width*Z; c.height=src.height*Z;
  const x=c.getContext('2d',{willReadFrequently:true});
  x.imageSmoothingEnabled=true; x.imageSmoothingQuality='high';
  x.drawImage(src,0,0,c.width,c.height);
  let d;
  try{ d=x.getImageData(0,0,c.width,c.height); }catch(e){ return c; }
  const p=d.data;
  let mn=255,mx=0;
  for(let i=0;i<p.length;i+=4){
    const g=(p[i]*0.299+p[i+1]*0.587+p[i+2]*0.114)|0;
    p[i]=p[i+1]=p[i+2]=g;
    if(g<mn)mn=g; if(g>mx)mx=g;
  }
  const rng=Math.max(1,mx-mn), thr=mn+rng*0.55;
  for(let i=0;i<p.length;i+=4){
    const v=p[i]<thr?0:255;
    p[i]=p[i+1]=p[i+2]=v;
  }
  x.putImageData(d,0,0);
  return c;
}
/* 읽은 글이 라벨다운 정도를 점수로 */
function scoreOCR(t){
  const T=String(t||'').toUpperCase();
  let s=0;
  ['PROJECT','NAME','SIZE','LENGTH','WEIGHT','SAMSUNG','PROJ'].forEach(k=>{ if(T.includes(k))s+=12; });
  s+=(T.match(/[A-Z]{1,4}[0-9][A-Z0-9]*-[A-Z0-9]+/g)||[]).length*10;
  s+=(T.match(/\b\d{3,6}\b/g)||[]).length*2;
  const junk=(T.match(/[^A-Z0-9\s:.*\-\/()]/g)||[]).length;
  return s - junk*0.4;
}
async function ocrWorker(){
  if(OCRW)return OCRW;
  if(typeof Tesseract==='undefined'){
    await new Promise((res,rej)=>{
      const s=document.createElement('script');
      s.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
      s.onload=res; s.onerror=()=>rej(new Error('문자인식 엔진을 불러오지 못했습니다 (회사 방화벽 가능성)'));
      document.head.appendChild(s);
    });
  }
  OCRW=await Tesseract.createWorker('eng');
  await OCRW.setParameters({
    tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-:*./ ',
    tessedit_pageseg_mode:'6'      /* 하나의 글 덩어리로 본다 */
  });
  return OCRW;
}
/* 라벨에서 부재번호·규격·길이·중량을 뽑는다 */
function parseLabel(text){
  const T=String(text||'').toUpperCase().replace(/[|]/g,'I');
  const out={raw:text,mark:'',size:'',len:'',wgt:''};
  /* SIZE 가 SZE·S1ZE 로 잘못 읽히는 일이 잦아 느슨하게 찾는다 */
  const ms=T.match(/S\s*[I1L]?\s*Z\s*E\s*[:：]?\s*([A-Z0-9*×.\- ]{6,44})/);
  if(ms)out.size=ms[1].replace(/[×·]/g,'*').replace(/\s+/g,'*')
        .replace(/[^A-Z0-9*.\-]/g,'').replace(/\*+/g,'*').replace(/^\*|\*$/g,'');
  const ml=T.match(/LENGTH\s*[:：]?\s*([0-9]{2,6})/);
  if(ml)out.len=ml[1];
  const mw=T.match(/WEIGHT\s*[:：]?\s*([0-9]{1,6}(?:\.[0-9]{1,2})?)/);
  if(mw)out.wgt=mw[1];
  /* 부재번호 = 영문+숫자에 하이픈이 든 토큰 중 가장 그럴듯한 것 */
  const cand=(T.match(/[A-Z]{1,4}[0-9][A-Z0-9]*-[A-Z0-9]{2,}/g)||[])
    .filter(x=>!/^(SIZE|LENGTH|WEIGHT|PROJECT)/.test(x));
  if(cand.length)out.mark=cand.sort((a,b)=>b.length-a.length)[0];
  return out;
}
async function ocrOf(file){
  try{
    const w=await ocrWorker();
    const im=await imgFromFile(file);
    const lab=findLabel(im);
    /* 라벨을 못 찾으면 사진 전체를 네 방향으로 시도한다 */
    const srcs=[];
    if(lab){ [0,180,90,270].forEach(t=>srcs.push(cropLabel(im,lab,t))); }
    else{
      const c=document.createElement('canvas');
      c.width=im.naturalWidth;c.height=im.naturalHeight;
      c.getContext('2d').drawImage(im,0,0);
      srcs.push(c);
    }
    let best={score:-1e9,text:''};
    for(const s of srcs){
      let r;
      try{ r=await w.recognize(prepOCR(s)); }catch(e){ continue; }
      const t=(r.data&&r.data.text)||'';
      const sc=scoreOCR(t);
      if(sc>best.score)best={score:sc,text:t};
      if(sc>=40)break;                       /* 충분히 좋으면 더 안 돌린다 */
    }
    try{ URL.revokeObjectURL(im.src); }catch(e){}
    const f=parseLabel(best.text);
    const lines=[];
    if(f.mark)lines.push(f.mark);
    const extra=[];
    if(f.size)extra.push('규격 '+f.size);
    if(f.len)extra.push('길이 '+f.len);
    if(f.wgt)extra.push('중량 '+f.wgt);
    return {ok:true, value:lines.join('\n'), fields:f, note:extra.join(' · '),
            weak:best.score<20};
  }catch(e){ return {ok:false,reason:e.message}; }
}

/* ---- 전체 스캔 ---- */
async function photoScan(){
  const info=document.getElementById('photoInfo');
  if(!PHOTOS.length){info.style.display='block';info.className='file-info err';
    info.innerHTML='❌ 사진을 먼저 올려 주세요.';return;}
  info.style.display='block';info.className='file-info';

  const seen=new Set((LOC.main||[]).map(r=>String(r.바코드||'')).filter(Boolean));
  let nBar=0,nOcr=0,nDup=0;
  const warns=[];

  for(let i=0;i<PHOTOS.length;i++){
    const p=PHOTOS[i];
    p.state='인식중'; photoRender();
    info.innerHTML='⏳ '+(i+1)+' / '+PHOTOS.length+' 장 인식 중... (문자인식은 최초 1회 엔진 내려받기로 시간이 걸립니다)';

    const b=await barcodeOf(p.file);
    if(b.ok&&b.value){
      p.bar=b.value; nBar++;
      if(seen.has(p.bar)||PHOTOS.slice(0,i).some(q=>q.bar===p.bar)){p.dup=true;nDup++;}
      seen.add(p.bar);
    }else if(!b.ok&&warns.indexOf(b.reason)<0)warns.push(b.reason);

    const o=await ocrOf(p.file);
    if(o.ok&&o.value){p.ocr=o.value;p.note=o.note||'';p.weak=!!o.weak;nOcr++;}
    else if(o.ok&&!o.value){p.ocr='';p.note='';p.weak=true;}
    else if(!o.ok&&warns.indexOf(o.reason)<0)warns.push(o.reason);

    p.state='완료'; photoRender();
  }
  if(PHOTOS.length&&PHOTOS[0].bar)document.getElementById('lBar-main').value=PHOTOS[0].bar;

  let html='인식 완료 — 사진 '+PHOTOS.length+'장 · 바코드 <strong>'+nBar+'건</strong> · 문자인식 <strong>'+nOcr+'건</strong>';
  if(nDup)html+='<br>🔁 <strong style="color:var(--err)">중복 업로드 '+nDup+'건</strong> — 이미 기록된 바코드입니다. 두 번 기록하지 않도록 확인하세요.';
  if(nOcr)html+='<br>⚠️ <strong class="warn-text">문자인식 결과는 틀릴 수 있습니다. 사진을 눌러 크게 보고 반드시 확인·수정한 뒤 입력칸으로 보내세요.</strong>';
  if(warns.length)html+='<br>ℹ️ '+warns.join('<br>ℹ️ ');
  info.innerHTML=html;
  if(nDup)info.className='file-info err';
}

/* ---- 기록 추가 (바코드 · 중복 확인 포함) ---- */
function locAdd(key){
  const msg=document.getElementById('lMsg-'+key);
  const date=document.getElementById('lDate-'+key).value;
  const place=document.getElementById('lPlace-'+key).value;
  const etc=document.getElementById('lPlaceEtc-'+key).value.trim();
  const sv=document.getElementById('lStat-'+key).value;
  const stat=(sv==='__etc')?document.getElementById('lStatEtc-'+key).value.trim():sv;
  const bar=document.getElementById('lBar-'+key).value.trim();
  const raw=document.getElementById('lInput-'+key).value;
  msg.style.display='block';msg.className='file-info';

  if(!date){msg.className='file-info err';msg.innerHTML='❌ 날짜를 먼저 선택하세요.';return;}
  if(!stat){msg.className='file-info err';msg.innerHTML='❌ 현재상태를 선택하세요. (직접 입력을 고르셨다면 내용을 적어 주세요)';return;}
  const lines=raw.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(!lines.length){msg.className='file-info err';msg.innerHTML='❌ 조립번호를 입력하세요.';return;}
  if(!CHK[key]&&!DATA[key]){msg.className='file-info err';
    msg.innerHTML='❌ 작업일보(체크리스트) 또는 BOM 을 먼저 올려 주세요. 규격·중량을 붙일 수 없습니다.';return;}

  /* 같은 바코드가 이미 기록돼 있으면 중복 업로드 가능성 */
  let dupNote='';
  if(bar){
    const prev=(LOC[key]||[]).filter(r=>String(r.바코드||'')===bar);
    if(prev.length)dupNote='<br>🔁 <strong style="color:var(--err)">바코드 '+bar+' 는 이미 '+prev.length
      +'건 기록돼 있습니다</strong> (최초 '+prev[0].날짜+' '+prev[0].위치+'). 같은 사진을 두 번 올리신 건 아닌지 확인하세요.';
  }

  let ok=0; const miss=[], over=[];
  lines.forEach(line=>{
    const p=line.split(/[\s,\t]+/).filter(Boolean);
    const code=p[0];
    const qty=p.length>1?(num(p[1])||1):1;
    const sp=findSpec(key,code);
    if(sp.구분==='⚠️미확인')miss.push(code);
    else if(sp.총기수&&qty>sp.총기수)over.push(code+' ('+qty+'>'+sp.총기수+'기)');
    LOC[key].push({
      id:Date.now()+'_'+Math.random().toString(36).slice(2,7),
      날짜:date, 위치:place, 상태:stat, 세부위치:etc, 조립번호:code, 바코드:bar, 수량:qty,
      품명:sp.품명||'', 규격:sp.규격||'', 길이:sp.길이||'', 재질:sp.재질||'',
      단중:sp.단중||0, 중량:r1((sp.단중||0)*qty),
      도장면적:sp.도장면적?r1(sp.도장면적*qty):'',
      구간:sp.구간||'', 공사:sp.공사||'', 절주:sp.절주||'', 업체:sp.업체||'',
      출하순서:sp.출하순서||'', 총기수:sp.총기수||'',
      최종공정:sp.최종공정||'', 진행현황:sp.진행현황||'', 출처:sp.출처||'',
      일보날짜:(CHK[key]&&CHK[key].날짜)||''
    });
    ok++;
  });

  const saved=locSave(key);
  let html='<strong>'+ok+'건</strong> 추가했습니다.'+dupNote;
  if(over.length)html+='<br>⚠️ 체크리스트 총 기수보다 많이 입력됨: <strong>'+over.slice(0,6).join(', ')+'</strong>';
  if(miss.length)html+='<br>⚠️ 못 찾은 번호 '+miss.length+'건: <strong>'+miss.slice(0,10).join(', ')+(miss.length>10?' 외':'')+'</strong>'
    +'<br>&nbsp;&nbsp;&nbsp;(문자인식이 잘못 읽었을 수 있습니다. 사진과 대조해 보세요)';
  if(!saved)html+='<br>⚠️ 브라우저 저장 실패 — 반드시 엑셀로 다운로드하세요.';
  msg.innerHTML=html;
  if(miss.length||over.length||dupNote)msg.className='file-info err';
  document.getElementById('lInput-'+key).value='';
  locRender(key);
}

/* ---- 기록 표시 (바코드 열 · 바코드 검색 포함) ---- */
function locRender(key){
  const all=LOC[key]||[];
  const gq=id=>{const e=document.getElementById(id+'-'+key);return e?e.value:'';};
  const q=gq('lQ').trim().toLowerCase();
  const fp=gq('lFilter'), from=gq('lFrom'), to=gq('lTo');

  const sel=document.getElementById('lFilter-'+key);
  if(sel){
    const places=[...new Set(all.map(r=>r.위치))].filter(Boolean).sort();
    if(sel.options.length-1!==places.length)
      sel.innerHTML='<option value="">위치 전체</option>'
        +places.map(p=>'<option'+(p===fp?' selected':'')+'>'+p+'</option>').join('');
  }
  const rows=all.filter(r=>{
    if(fp&&r.위치!==fp)return false;
    if(from&&r.날짜<from)return false;
    if(to&&r.날짜>to)return false;
    if(q){
      const blob=[r.조립번호,r.바코드,r.위치,r.상태,r.세부위치,r.규격,r.재질,r.품명,r.구간,r.최종공정].join(' ').toLowerCase();
      if(!q.split(/\s+/).every(t=>blob.includes(t)))return false;
    }
    return true;
  }).sort((a,b)=>String(b.날짜).localeCompare(String(a.날짜))||String(b.id).localeCompare(String(a.id)));

  const qty=rows.reduce((s,r)=>s+num(r.수량),0);
  const wgt=rows.reduce((s,r)=>s+num(r.중량),0);
  const miss=rows.filter(r=>!r.규격&&!r.단중).length;
  const bars=new Set(rows.map(r=>r.바코드).filter(Boolean));
  const dupBar=[...bars].filter(b=>rows.filter(r=>r.바코드===b).length>1).length;
  const sum=document.getElementById('lSum-'+key);
  if(sum)sum.innerHTML=`
    <div class="sum-box"><div class="lbl">기록 건수</div><div class="val">${rows.length.toLocaleString()}<span> 건</span></div></div>
    <div class="sum-box"><div class="lbl">총 수량</div><div class="val">${qty.toLocaleString()}<span> 기</span></div></div>
    <div class="sum-box"><div class="lbl">총 중량</div><div class="val">${r1(wgt/1000).toLocaleString()}<span> ton</span></div></div>
    <div class="sum-box"><div class="lbl">바코드</div><div class="val" style="${dupBar?'color:var(--err)':''}">${bars.size}<span> 종${dupBar?' / 중복 '+dupBar:''}</span></div></div>
    <div class="sum-box"><div class="lbl">규격 미확인</div><div class="val" style="${miss?'color:var(--err)':''}">${miss}<span> 건</span></div></div>`;

  const tbl=document.getElementById('lTbl-'+key); if(!tbl)return;
  const th=tbl.querySelector('thead'), tb=tbl.querySelector('tbody');
  if(!rows.length){
    th.innerHTML='';
    tb.innerHTML='<tr><td class="empty">'+(all.length?'조건에 맞는 기록이 없습니다.':'아직 기록이 없습니다. 위에서 조립번호를 입력해 추가하세요.')+'</td></tr>';
    return;
  }
  const EDIT=['날짜','위치','상태','세부위치','바코드','수량','비고'];
  th.innerHTML='<tr>'+LCOLS.map(c=>'<th>'+c+(EDIT.includes(c)?' ✎':'')+'</th>').join('')+'<th>삭제</th></tr>';
  tb.innerHTML=rows.slice(0,600).map(r=>'<tr>'+LCOLS.map(c=>{
    const v=r[c]??'';
    const isNum=['수량','단중','중량','길이'].includes(c);
    const warn=(c==='조립번호'&&!r.규격&&!r.단중);
    const dup=(c==='바코드'&&v&&rows.filter(x=>x.바코드===v).length>1);
    if(EDIT.includes(c)){
      const cls=(c==='수량'?'num ':'')+'ed';
      return '<td class="'+cls+'" contenteditable="true" data-id="'+r.id+'" data-f="'+c+'"'
        +(dup?' style="color:var(--err);font-weight:700"':'')
        +' onblur="locEdit(this)" onkeydown="if(event.key===\'Enter\'){event.preventDefault();this.blur();}">'+v+'</td>';
    }
    return '<td class="'+(isNum?'num ':'')+(c==='조립번호'?'mark':'')+'"'+(warn?' style="color:var(--err)"':'')+'>'+v+'</td>';
  }).join('')+'<td><span onclick="locDel(\''+key+'\',\''+r.id+'\')" style="cursor:pointer;color:var(--err)">✕</span></td></tr>').join('')
  +(rows.length>600?'<tr><td colspan="'+(LCOLS.length+1)+'" class="empty">화면에는 600건까지만 표시됩니다. 전체는 엑셀로 확인하세요.</td></tr>':'');
}

/* ---- 표에서 바로 고치기 (공사별 구조가 사라져 key 를 고정) ---- */
function locEdit(td){
  const key='main';
  const id=td.dataset.id, f=td.dataset.f;
  const rec=(LOC[key]||[]).find(r=>String(r.id)===String(id));
  if(!rec)return;
  const v=td.textContent.trim();
  if(f==='수량'){
    const q=num(v)||0;
    if(q<=0){td.textContent=rec.수량;return;}
    rec.수량=q; rec.중량=r1((rec.단중||0)*q);
  }else if(f==='상태'){
    if(v&&!STATUS_ALL.includes(v)){
      alert('「'+v+'」 는 정해진 상태 목록에 없습니다.\n목록: '+STATUS_ALL.join(', '));
      td.textContent=rec.상태||'';return;
    }
    rec.상태=v;
  }else if(f==='날짜'){
    if(v&&!/^\d{4}-\d{2}-\d{2}$/.test(v)){
      alert('날짜는 2026-12-18 형식으로 적어 주세요.');
      td.textContent=rec.날짜||'';return;
    }
    rec.날짜=v;
  }else rec[f]=v;
  locSave(key);locRender(key);
}

/* ===================================================================
   부팅
   =================================================================== */
/* ---- 밝게 / 어둡게 ----
   운영체제 설정을 따르다가, 직접 고르면 그 선택을 기억한다. */
function applyTheme(t){
  const r=document.documentElement;
  if(t==='light'||t==='dark')r.setAttribute('data-theme',t);
  else r.removeAttribute('data-theme');
  const b=document.getElementById('themeBtn');
  if(b)b.textContent = t==='dark'?'밝게 보기' : (t==='light'?'어둡게 보기':'화면 설정 따름');
  if(typeof calcTheme==='function')calcTheme();   /* 계산기 칸도 같이 */
}
function curTheme(){
  const t=document.documentElement.getAttribute('data-theme');
  if(t)return t;
  return window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
}
function toggleTheme(){
  const next = curTheme()==='dark' ? 'light' : 'dark';
  applyTheme(next);
  try{ localStorage.setItem('hanmaek_theme',next); }catch(e){}
}
function bootTheme(){
  let t=null;
  try{ t=localStorage.getItem('hanmaek_theme'); }catch(e){}
  applyTheme(t||'');
}

/* ---- 파일 입력 + 드래그 투하 ----
   파일 선택창으로도, 상자 위에 끌어다 놓아도, 상자를 눌러도 올릴 수 있게 한다. */
function bindFile(id,fn,multi){
  const el=document.getElementById(id);
  if(!el)return;
  const take=list=>{
    if(!list||!list.length)return;
    /* 기본 파일 위젯을 감췄으므로 고른 파일 이름을 상자가 직접 보여준다 */
    const box0=el.closest('.drop-box');
    const h0=box0&&box0.querySelector('.drop-hint');
    if(h0){
      h0.textContent = list.length>1
        ? (list.length+'개 선택됨 · 다시 눌러 바꾸기')
        : '다시 눌러 다른 파일로 바꾸기';
      h0.classList.add('picked');
    }
    if(multi)fn(list); else fn(list[0]);
  };
  el.addEventListener('change',e=>take(e.target.files));

  /* 눈에 보이는 업로드 상자에만 투하 기능을 붙인다.
     숨겨둔 입력(백업 복원 등)까지 붙이면 버튼 줄이 통째로 파일창을 여는 문제가 생긴다. */
  const box=el.closest('.drop-box');
  if(!box||box.dataset.dropOn)return;
  box.dataset.dropOn='1';
  box.classList.add('dropzone');
  if(!box.querySelector('.drop-hint')){
    const h=document.createElement('div');
    h.className='drop-hint';
    h.textContent='파일을 끌어다 놓거나 눌러서 선택';
    el.after(h);
  }
  const stop=e=>{e.preventDefault();e.stopPropagation();};
  ['dragenter','dragover'].forEach(ev=>box.addEventListener(ev,e=>{
    stop(e);
    if(e.dataTransfer)e.dataTransfer.dropEffect='copy';
    box.classList.add('over');
  }));
  ['dragleave','dragend'].forEach(ev=>box.addEventListener(ev,e=>{
    stop(e);
    if(ev==='dragleave'&&box.contains(e.relatedTarget))return;
    box.classList.remove('over');
  }));
  box.addEventListener('drop',e=>{
    stop(e); box.classList.remove('over');
    const dt=e.dataTransfer; if(!dt)return;
    const fs=dt.files&&dt.files.length?[...dt.files]
      :[...(dt.items||[])].filter(i=>i.kind==='file').map(i=>i.getAsFile()).filter(Boolean);
    if(!fs.length)return;
    /* 선택창에도 반영해 파일명이 보이도록 한다 */
    try{ const t=new DataTransfer(); fs.forEach(f=>t.items.add(f)); el.files=t.files; }catch(err){}
    take(fs);
  });
  box.addEventListener('click',e=>{
    if(e.target===el||e.target.tagName==='A'||e.target.tagName==='BUTTON')return;
    el.click();
  });
}
/* 브라우저가 페이지 밖 영역에서 파일을 열어버리는 것을 막는다 */
function guardDrop(){
  ['dragover','drop'].forEach(ev=>
    window.addEventListener(ev,e=>{
      if(e.target.closest&&e.target.closest('.dropzone'))return;
      e.preventDefault();
    },false));
}
(function boot(){
  LOC.main=[]; VIEW.main=null;

  /* 라이브러리 적재 확인 */
  const warn=[];
  if(typeof XLSX==='undefined')warn.push('엑셀 라이브러리(SheetJS)');
  if(typeof fflate==='undefined')warn.push('압축 라이브러리(fflate)');
  if(warn.length){
    const b=document.createElement('div');
    b.className='file-info err';
    b.style.cssText='margin:0 0 16px';
    b.innerHTML='⚠️ <strong>'+warn.join(' · ')+'</strong> 를 불러오지 못했습니다. 엑셀 다운로드가 동작하지 않습니다.'
      +'<br>인터넷 연결 또는 회사 방화벽을 확인한 뒤 새로고침(F5)해 주세요.';
    document.querySelector('.main-tabs').after(b);
  }

  /* 오늘 날짜 기본값 */
  const d=new Date();
  const p=n=>String(n).padStart(2,'0');
  const el=document.getElementById('lDate-main');
  if(el)el.value=d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());

  fillStatus('main');

  /* 파일 입력 연결 */
  bindFile('dwgA',f=>dwgPick('A',f));
  bindFile('dwgB',f=>dwgPick('B',f));
  bindFile('txtFile',f=>txtPick(f));
  bindFile('convFiles',f=>convPick(f),true);
  bindFile('sFilesD',f=>sPick('D',f),true);
  bindFile('sFilesS',f=>sPick('S',f),true);
  bindFile('cpFiles',f=>cpPick(f),true);
  bindFile('bdA',f=>bdPick('A',f));
  bindFile('bdB',f=>bdPick('B',f));
  bindFile('bomFile-main',f=>readFile('main',f));
  bindFile('chkFile-main',f=>readChk('main',f,'cinfo-main'));
  bindFile('lbomFile-main',f=>readFile('main',f));
  const lf=document.getElementById('lFile-main');
  if(lf)lf.addEventListener('change',function(){ locRestore('main',this); });
  bindFile('photoFile',list=>photoAdd(list),true);

  bootTheme();
  guardDrop();
  txtRender();
  locBoot('main');
  if(typeof sBoot==='function')sBoot();
  if(typeof cpBoot==='function')cpBoot();   /* 3일 안에 올린 작업일보가 있으면 바로 띄운다 */
})();
