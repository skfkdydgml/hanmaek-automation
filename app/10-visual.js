
/* ===================================================================
   도면 그림 비교 — Rev.(전) 왼쪽 / Rev.(후) 오른쪽 나란히
   ───────────────────────────────────────────────────────────────────
   · 바뀌지 않은 선과 글자는 색을 넣지 않는다 (도면 그대로)
   · 없어진 것은 왼쪽에 빨강, 새로 생긴 것은 오른쪽에 초록
   · 오른쪽에는 바뀐 자리를 번호 상자로 표시하고 아래에 목록을 단다
   · 두 그림은 같은 좌표계를 쓰므로 확대·이동이 함께 움직인다
   =================================================================== */
function dxfGeom(txt){
  const L=txt.split(/\r\n|\r|\n/), N=L.length;
  const g={lines:[],circles:[],arcs:[]};
  let e=null, et='';
  const flush=()=>{
    if(!e)return;
    const n=k=>Number(e[k]||0);
    if(et==='LINE')g.lines.push([n(10),n(20),n(11),n(21)]);
    else if(et==='CIRCLE'&&n(40)>0)g.circles.push([n(10),n(20),n(40)]);
    else if(et==='ARC'&&n(40)>0)g.arcs.push([n(10),n(20),n(40),n(50),n(51)]);
    e=null;et='';
  };
  for(let i=0;i+1<N;i+=2){
    const c=L[i].trim(), v=L[i+1];
    if(c==='0'){ flush(); const t=v.trim();
      if(t==='LINE'||t==='CIRCLE'||t==='ARC'){e={};et=t;}
      continue; }
    if(!e)continue;
    if(/^(10|20|11|21|40|50|51)$/.test(c))e[c]=parseFloat(v);
  }
  flush();
  return g;
}
function w2dGeom(txt){
  const g={lines:[],circles:[],arcs:[]};
  const re=/[\s\n\r]P\s+(\d+)\s+([-\d,\s]+)/g;
  let m;
  while((m=re.exec(txt))){
    const pts=m[2].trim().split(/\s+/).map(s=>s.split(',').map(Number));
    for(let i=0;i+1<pts.length;i++){
      const a=pts[i],b=pts[i+1];
      if(a&&b&&a.length>1&&b.length>1&&isFinite(a[0])&&isFinite(b[0]))
        g.lines.push([a[0],a[1],b[0],b[1]]);
    }
  }
  return g;
}
function dwgGeomFrom(model){
  const g={lines:[],circles:[],arcs:[]};
  (model.entities||[]).forEach(e=>{
    if(e.type==='LINE'&&e.startPoint&&e.endPoint)
      g.lines.push([+e.startPoint.x||0,+e.startPoint.y||0,+e.endPoint.x||0,+e.endPoint.y||0]);
    else if(e.type==='CIRCLE'&&e.center)
      g.circles.push([+e.center.x||0,+e.center.y||0,+e.radius||0]);
    else if(e.type==='ARC'&&e.center)
      g.arcs.push([+e.center.x||0,+e.center.y||0,+e.radius||0,
                   (+e.startAngle||0)*180/Math.PI,(+e.endAngle||0)*180/Math.PI]);
    else if((e.type==='LWPOLYLINE'||e.type==='POLYLINE')&&e.vertices){
      const v=e.vertices;
      for(let i=0;i+1<v.length;i++)
        g.lines.push([+v[i].x||0,+v[i].y||0,+v[i+1].x||0,+v[i+1].y||0]);
      if(e.closed&&v.length>2)
        g.lines.push([+v[v.length-1].x||0,+v[v.length-1].y||0,+v[0].x||0,+v[0].y||0]);
    }
  });
  return g;
}
function gKey(kind,a){
  const r=v=>Math.round(v*100)/100;
  if(kind==='L'){
    let [x1,y1,x2,y2]=a;
    if(x1>x2||(x1===x2&&y1>y2)){const t1=x1,t2=y1;x1=x2;y1=y2;x2=t1;y2=t2;}
    return 'L'+r(x1)+','+r(y1)+','+r(x2)+','+r(y2);
  }
  if(kind==='C')return 'C'+r(a[0])+','+r(a[1])+','+r(a[2]);
  return 'A'+r(a[0])+','+r(a[1])+','+r(a[2])+','+Math.round(a[3]*10)/10+','+Math.round(a[4]*10)/10;
}
function tKey(t){
  return 'T'+String(t.t).toUpperCase().trim()+'@'+Math.round(t.x*10)/10+','+Math.round(t.y*10)/10;
}
function geomDiff(gA,gB,tA,tB){
  const put=(m,kind,arr)=>arr.forEach(a=>{
    const k=gKey(kind,a);
    if(!m.has(k))m.set(k,[]);
    m.get(k).push({kind:kind,a:a});
  });
  const MA=new Map(), MB=new Map();
  put(MA,'L',gA.lines);put(MA,'C',gA.circles);put(MA,'A',gA.arcs);
  put(MB,'L',gB.lines);put(MB,'C',gB.circles);put(MB,'A',gB.arcs);
  const same=[],del=[],add=[];
  MA.forEach((va,k)=>{
    const vb=MB.get(k)||[];
    const n=Math.min(va.length,vb.length);
    for(let i=0;i<n;i++)same.push(va[i]);
    for(let i=n;i<va.length;i++)del.push(va[i]);
  });
  MB.forEach((vb,k)=>{
    const va=MA.get(k)||[];
    for(let i=va.length;i<vb.length;i++)add.push(vb[i]);
  });
  /* 글자도 같은 방식으로 */
  const SA=new Set((tA||[]).map(tKey)), SB=new Set((tB||[]).map(tKey));
  const delT=(tA||[]).filter(t=>!SB.has(tKey(t)));
  const addT=(tB||[]).filter(t=>!SA.has(tKey(t)));

  let x0=1e18,y0=1e18,x1=-1e18,y1=-1e18;
  const ext=(x,y)=>{if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;};
  const scan=g=>{
    g.lines.forEach(a=>{ext(a[0],a[1]);ext(a[2],a[3]);});
    g.circles.forEach(a=>{ext(a[0]-a[2],a[1]-a[2]);ext(a[0]+a[2],a[1]+a[2]);});
    g.arcs.forEach(a=>{ext(a[0]-a[2],a[1]-a[2]);ext(a[0]+a[2],a[1]+a[2]);});
  };
  scan(gA);scan(gB);
  if(x0>x1){x0=0;y0=0;x1=100;y1=100;}
  return {same:same,del:del,add:add,delT:delT,addT:addT,bbox:[x0,y0,x1,y1]};
}

/* 바뀐 자리를 덩어리로 묶어 번호를 매긴다 */
function changeSpots(d){
  const pts=[];
  d.add.forEach(o=>{const a=o.a;
    if(o.kind==='L'){pts.push([(a[0]+a[2])/2,(a[1]+a[3])/2]);}else pts.push([a[0],a[1]]);});
  d.addT.forEach(t=>pts.push([t.x,t.y,t]));
  if(!pts.length)return [];
  const [bx0,by0,bx1,by1]=d.bbox;
  const cell=Math.max(1,Math.max(bx1-bx0,by1-by0)/26);
  const buck=new Map();
  pts.forEach(p=>{
    const k=Math.floor(p[0]/cell)+'_'+Math.floor(p[1]/cell);
    if(!buck.has(k))buck.set(k,[]);
    buck.get(k).push(p);
  });
  const spots=[];
  buck.forEach(ps=>{
    if(ps.length<3)return;
    let a0=1e18,b0=1e18,a1=-1e18,b1=-1e18;
    const marks=new Set();
    ps.forEach(p=>{
      if(p[0]<a0)a0=p[0]; if(p[0]>a1)a1=p[0];
      if(p[1]<b0)b0=p[1]; if(p[1]>b1)b1=p[1];
      if(p[2]&&looksMark(p[2].t))marks.add(String(p[2].t).toUpperCase());
    });
    spots.push({x0:a0,y0:b0,x1:a1,y1:b1,n:ps.length,marks:[...marks]});
  });
  spots.sort((p,q)=>q.n-p.n);
  return spots.slice(0,24).sort((p,q)=>(q.y1-p.y1)||(p.x0-q.x0));
}

/* ---- 그리기 ---- */
const DVIEW={zoom:1,ox:0,oy:0,drag:null,text:true,spots:true};
function cssVar(n,fb){
  try{const v=getComputedStyle(document.documentElement).getPropertyValue(n).trim();return v||fb;}
  catch(e){return fb;}
}
function paneTransform(cv){
  const d=DWGCMP.geom;
  const [bx0,by0,bx1,by1]=d.bbox;
  const bw=Math.max(1,bx1-bx0), bh=Math.max(1,by1-by0);
  const W=cv.clientWidth,H=cv.clientHeight,pad=12;
  const s=Math.min((W-pad*2)/bw,(H-pad*2)/bh)*DVIEW.zoom;
  const cx=W/2+DVIEW.ox, cy=H/2+DVIEW.oy;
  const mx=(bx0+bx1)/2, my=(by0+by1)/2;
  return {s:s, X:px=>cx+(px-mx)*s, Y:py=>cy-(py-my)*s};
}
function drawPane(side){
  const cv=document.getElementById(side==='A'?'cvA':'cvB');
  if(!cv||!DWGCMP||!DWGCMP.geom)return;
  const d=DWGCMP.geom;
  const src=DWGF[side]||{};
  const g=src.geom||{lines:[],circles:[],arcs:[]};
  const txts=src.texts||[];
  const dpr=Math.min(2,window.devicePixelRatio||1);
  const W=cv.clientWidth,H=cv.clientHeight;
  cv.width=Math.round(W*dpr); cv.height=Math.round(H*dpr);
  const x=cv.getContext('2d');
  x.setTransform(dpr,0,0,dpr,0,0);
  x.fillStyle=cssVar('--surface','#fff'); x.fillRect(0,0,W,H);
  const T=paneTransform(cv), s=T.s;

  /* 1) 도면 전체 — 색 없이 그대로 */
  const INK=cssVar('--text-2','#55585e');
  x.save(); x.strokeStyle=INK; x.lineWidth=0.8; x.globalAlpha=.75; x.beginPath();
  g.lines.forEach(a=>{x.moveTo(T.X(a[0]),T.Y(a[1]));x.lineTo(T.X(a[2]),T.Y(a[3]));});
  g.circles.forEach(a=>{const r=a[2]*s; if(r>0.3){x.moveTo(T.X(a[0])+r,T.Y(a[1]));x.arc(T.X(a[0]),T.Y(a[1]),r,0,Math.PI*2);}});
  g.arcs.forEach(a=>{const r=a[2]*s; if(r>0.3){
    const s1=-a[4]*Math.PI/180,s2=-a[3]*Math.PI/180;
    x.moveTo(T.X(a[0])+Math.cos(s1)*r,T.Y(a[1])+Math.sin(s1)*r);
    x.arc(T.X(a[0]),T.Y(a[1]),r,s1,s2);}});
  x.stroke(); x.restore();

  /* 2) 글자 */
  if(DVIEW.text){
    const TC=cssVar('--text','#101822');
    x.save(); x.fillStyle=TC; x.textBaseline='alphabetic';
    txts.forEach(t=>{
      const px=(t.h||2.5)*s;
      if(px<5||px>260)return;
      x.save();
      x.translate(T.X(t.x),T.Y(t.y));
      if(t.rot)x.rotate(-t.rot*Math.PI/180);
      x.font=Math.round(px)+'px ui-monospace,Menlo,Consolas,monospace';
      x.fillText(String(t.t).slice(0,40),0,0);
      x.restore();
    });
    x.restore();
  }

  /* 3) 바뀐 것만 색 */
  const list=side==='A'?d.del:d.add;
  const col=side==='A'?cssVar('--err','#d6453a'):cssVar('--ok','#0f9d63');
  if(list.length){
    x.save(); x.strokeStyle=col; x.lineWidth=1.8; x.beginPath();
    list.forEach(o=>{const a=o.a;
      if(o.kind==='L'){x.moveTo(T.X(a[0]),T.Y(a[1]));x.lineTo(T.X(a[2]),T.Y(a[3]));}
      else if(o.kind==='C'){const r=a[2]*s;if(r>0.3){x.moveTo(T.X(a[0])+r,T.Y(a[1]));x.arc(T.X(a[0]),T.Y(a[1]),r,0,Math.PI*2);}}
      else{const r=a[2]*s;if(r>0.3){const s1=-a[4]*Math.PI/180,s2=-a[3]*Math.PI/180;
        x.moveTo(T.X(a[0])+Math.cos(s1)*r,T.Y(a[1])+Math.sin(s1)*r);x.arc(T.X(a[0]),T.Y(a[1]),r,s1,s2);}}
    });
    x.stroke(); x.restore();
  }
  const tl=side==='A'?d.delT:d.addT;
  if(DVIEW.text&&tl.length){
    x.save(); x.fillStyle=col;
    tl.forEach(t=>{
      const px=(t.h||2.5)*s; if(px<5||px>260)return;
      x.save(); x.translate(T.X(t.x),T.Y(t.y));
      if(t.rot)x.rotate(-t.rot*Math.PI/180);
      x.font='700 '+Math.round(px)+'px ui-monospace,Menlo,Consolas,monospace';
      x.fillText(String(t.t).slice(0,40),0,0);
      x.restore();
    });
    x.restore();
  }

  /* 4) 오른쪽에만 — 바뀐 자리 번호 표시 */
  if(side==='B'&&DVIEW.spots&&DWGCMP.spots&&DWGCMP.spots.length){
    x.save();
    DWGCMP.spots.forEach((sp,i)=>{
      const pad=Math.max(6,s*2);
      const X0=T.X(sp.x0)-pad, X1=T.X(sp.x1)+pad;
      const Y0=T.Y(sp.y1)-pad, Y1=T.Y(sp.y0)+pad;
      if(X1<0||Y1<0||X0>W||Y0>H)return;
      x.strokeStyle=col; x.lineWidth=1.2; x.setLineDash([5,3]); x.globalAlpha=.85;
      x.strokeRect(X0,Y0,X1-X0,Y1-Y0);
      x.setLineDash([]); x.globalAlpha=1;
      const r=10;
      x.fillStyle=col; x.beginPath(); x.arc(X0+r,Y0-r,r,0,Math.PI*2); x.fill();
      x.fillStyle=cssVar('--surface','#fff');
      x.font='700 12px system-ui,sans-serif'; x.textAlign='center'; x.textBaseline='middle';
      x.fillText(String(i+1),X0+r,Y0-r);
      x.textAlign='start'; x.textBaseline='alphabetic';
    });
    x.restore();
  }
}
function drawDiff(){ drawPane('A'); drawPane('B'); spotList(); }
function spotList(){
  const el=document.getElementById('dwgSpots'); if(!el)return;
  const sp=(DWGCMP&&DWGCMP.spots)||[];
  if(!sp.length){el.innerHTML='';return;}
  el.innerHTML='<div class="cmap-title">바뀐 자리 '+sp.length+'곳 — 오른쪽 그림의 번호와 같습니다</div>'
    +'<div class="spot-grid">'+sp.map((s,i)=>
      '<div class="spot"><span class="spot-no">'+(i+1)+'</span>'
      +(s.marks.length?'<strong>'+s.marks.slice(0,3).map(clean).join(', ')+'</strong>'
                      :'<span class="spot-dim">부재번호 없음</span>')
      +'<span class="spot-dim">새 선 '+s.n+'개</span></div>').join('')+'</div>';
}
function dwgZoom(f){
  if(f===0){DVIEW.zoom=1;DVIEW.ox=0;DVIEW.oy=0;}
  else DVIEW.zoom=Math.max(.2,Math.min(40,DVIEW.zoom*f));
  drawDiff();
}
function dwgToggle(k,btn){
  DVIEW[k]=!DVIEW[k];
  if(btn)btn.classList.toggle('active',DVIEW[k]);
  drawDiff();
}
function dwgCanvasInit(){
  ['cvA','cvB'].forEach(id=>{
    const cv=document.getElementById(id); if(!cv||cv.dataset.on)return;
    cv.dataset.on='1';
    cv.addEventListener('wheel',e=>{
      e.preventDefault();
      const r=cv.getBoundingClientRect();
      const px=e.clientX-r.left-r.width/2-DVIEW.ox, py=e.clientY-r.top-r.height/2-DVIEW.oy;
      const f=e.deltaY<0?1.18:1/1.18;
      DVIEW.zoom=Math.max(.2,Math.min(40,DVIEW.zoom*f));
      DVIEW.ox-=px*(f-1); DVIEW.oy-=py*(f-1);
      drawDiff();
    },{passive:false});
    cv.addEventListener('pointerdown',e=>{DVIEW.drag={x:e.clientX,y:e.clientY};cv.setPointerCapture(e.pointerId);});
    cv.addEventListener('pointermove',e=>{
      if(!DVIEW.drag)return;
      DVIEW.ox+=e.clientX-DVIEW.drag.x; DVIEW.oy+=e.clientY-DVIEW.drag.y;
      DVIEW.drag={x:e.clientX,y:e.clientY}; drawDiff();
    });
    ['pointerup','pointercancel'].forEach(k=>cv.addEventListener(k,()=>{DVIEW.drag=null;}));
  });
  if(!window.__dwgResize){
    window.__dwgResize=1;
    window.addEventListener('resize',()=>{ if(DWGCMP&&DWGCMP.geom)drawDiff(); });
  }
}
/* 두 그림을 한 장으로 */
function dwgPng(){
  const a=document.getElementById('cvA'), b=document.getElementById('cvB');
  if(!a||!b||!DWGCMP||!DWGCMP.geom)return alert('먼저 비교를 실행하세요.');
  const gap=16, head=42;
  const c=document.createElement('canvas');
  c.width=a.width+b.width+gap; c.height=Math.max(a.height,b.height)+head;
  const x=c.getContext('2d');
  x.fillStyle=cssVar('--surface','#fff'); x.fillRect(0,0,c.width,c.height);
  x.fillStyle=cssVar('--text','#101822');
  x.font='700 22px system-ui,sans-serif'; x.textBaseline='middle';
  x.fillText('Rev. (전)',8,head/2);
  x.fillText('Rev. (후)',a.width+gap+8,head/2);
  x.drawImage(a,0,head); x.drawImage(b,a.width+gap,head);
  const el=document.createElement('a');
  el.download='도면_Rev전후_'+stamp()+'.png';
  el.href=c.toDataURL('image/png');
  document.body.appendChild(el);el.click();document.body.removeChild(el);
}
