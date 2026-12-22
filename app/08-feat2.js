
/* ===================================================================
   1. 도면 읽기 — DXF 는 자체 파서, DWG 는 LibreDWG 해독기
   ───────────────────────────────────────────────────────────────────
   기존 dxfScan 은 BLOCK 안의 글자만 모으고 모델공간에 직접 쓴 글자를
   버리는 결함이 있었다. 아래 dxfText 는 양쪽을 모두 모으고 도면층까지
   함께 돌려준다.
   =================================================================== */
function dxfText(txt){
  const L=txt.split(/\r\n|\r|\n/), N=L.length;
  const blocks={}, rootIns=[], root=[];
  let sec='', blk=null, ent=null, et='';

  const flush=()=>{
    if(!ent)return;
    if(et==='TEXT'||et==='MTEXT'||et==='ATTRIB'){
      if(ent.t!==undefined&&String(ent.t).trim()!==''){
        const o={t:ent.t,x:ent.x||0,y:ent.y||0,layer:ent.layer||'0',
                 h:ent.h||0,rot:ent.rot||0};
        (blk?blk.texts:root).push(o);
      }
    }else if(et==='INSERT'&&ent.name){
      (blk?blk.inserts:rootIns).push({name:ent.name,x:ent.x||0,y:ent.y||0,
        sx:(ent.sx===undefined?1:ent.sx),sy:(ent.sy===undefined?1:ent.sy),
        rot:(ent.rot||0)*Math.PI/180,layer:ent.layer||'0'});
    }
    ent=null;et='';
  };
  for(let i=0;i+1<N;i+=2){
    const code=L[i].trim(), val=L[i+1];
    if(code==='0'){
      const v=val.trim(); flush();
      if(v==='SECTION')sec='?';
      else if(v==='ENDSEC'){sec='';blk=null;}
      else if(v==='BLOCK'){blk={base:[0,0],texts:[],inserts:[],name:''};ent={};et='BLOCK';}
      else if(v==='ENDBLK'){if(blk&&blk.name)blocks[blk.name]=blk;blk=null;}
      else if(v==='TEXT'||v==='MTEXT'||v==='INSERT'||v==='ATTRIB'){ent={};et=v;}
      continue;
    }
    if(code==='2'&&sec==='?'){sec=val.trim();continue;}
    if(!ent)continue;
    const v=val;
    if(et==='BLOCK'){
      if(code==='2'&&blk&&!blk.name)blk.name=v.trim();
      else if(code==='10'&&blk)blk.base[0]=parseFloat(v);
      else if(code==='20'&&blk)blk.base[1]=parseFloat(v);
    }else if(et==='TEXT'||et==='MTEXT'||et==='ATTRIB'){
      if(code==='1'||code==='3')ent.t=(ent.t||'')+v;
      else if(code==='10')ent.x=parseFloat(v);
      else if(code==='20')ent.y=parseFloat(v);
      else if(code==='40')ent.h=parseFloat(v);
      else if(code==='50')ent.rot=parseFloat(v);
      else if(code==='8')ent.layer=v.trim();
    }else if(et==='INSERT'){
      if(code==='2')ent.name=v.trim();
      else if(code==='10')ent.x=parseFloat(v);
      else if(code==='20')ent.y=parseFloat(v);
      else if(code==='41')ent.sx=parseFloat(v);
      else if(code==='42')ent.sy=parseFloat(v);
      else if(code==='50')ent.rot=parseFloat(v);
      else if(code==='8')ent.layer=v.trim();
    }
  }
  flush();

  const cleanT=s=>String(s).replace(/\\[A-Za-z][^;]*;?/g,'').replace(/[{}]/g,'')
                           .replace(/\\P/g,' ').replace(/\s+/g,' ').trim();
  const out=[];
  root.forEach(t=>{const s=cleanT(t.t);if(s)out.push({t:s,x:t.x,y:t.y,layer:t.layer,src:'모델공간',h:t.h||0,rot:t.rot||0});});
  const walk=(ins,depth)=>{
    if(depth>4)return;
    const b=blocks[ins.name]; if(!b)return;
    const c=Math.cos(ins.rot), s=Math.sin(ins.rot);
    const map=(lx,ly)=>{
      const px=(lx-b.base[0])*ins.sx, py=(ly-b.base[1])*ins.sy;
      return [ins.x+px*c-py*s, ins.y+px*s+py*c];
    };
    b.texts.forEach(t=>{
      const s2=cleanT(t.t); if(!s2)return;
      const p=map(t.x,t.y);
      out.push({t:s2,x:p[0],y:p[1],layer:t.layer||ins.layer,src:'블록 '+ins.name,
                h:(t.h||0)*Math.abs(ins.sy||1),rot:(t.rot||0)+ins.rot*180/Math.PI});
    });
    b.inserts.forEach(ci=>{
      const p=map(ci.x,ci.y);
      walk({name:ci.name,x:p[0],y:p[1],sx:ins.sx*ci.sx,sy:ins.sy*ci.sy,
            rot:ins.rot+ci.rot,layer:ci.layer},depth+1);
    });
  };
  rootIns.forEach(i=>walk(i,0));
  return out;
}

/* ===================================================================
   DWF / DWFx 읽기
   ───────────────────────────────────────────────────────────────────
   · DWFx  : XPS(OPC) 규격 — ZIP 안의 .fpage(XML) 에 글자가 Glyphs 요소로
             들어 있어 내용과 좌표를 그대로 꺼낼 수 있다.
   · 구형 DWF : ZIP 안의 페이지가 W2D 독자 바이너리라 일반 해제만으로는
             글자를 꺼낼 수 없다. XML 파트와 텍스트형 W2D 까지만 처리하고
             그 외는 한계를 분명히 알린다.
   · 주의 : XPS 는 Y축이 아래로 증가(화면 좌표), DXF/DWG 는 위로 증가한다.
             한 파일 안에서는 일관되므로 비교에는 영향이 없다.
   =================================================================== */
function xmlAttr(s,name){
  const m=new RegExp(name+'\\s*=\\s*"([^"]*)"').exec(s);
  return m?m[1]:null;
}
function xmlUnesc(s){
  return String(s).replace(/&lt;/g,'<').replace(/&gt;/g,'>')
    .replace(/&quot;/g,'"').replace(/&apos;/g,"'")
    .replace(/&#x([0-9a-f]+);/gi,(_,h)=>String.fromCodePoint(parseInt(h,16)))
    .replace(/&#(\d+);/g,(_,d)=>String.fromCodePoint(+d))
    .replace(/&amp;/g,'&');
}
function dwfText(buf){
  if(typeof fflate==='undefined')
    throw new Error('압축 해제 기능(fflate)을 불러오지 못해 DWF 를 열 수 없습니다. 새로고침해 보세요.');
  /* 구형 DWF 는 ZIP 앞에 "(DWF V06.01)" 같은 머리가 붙는다.
     ZIP 목차에 적힌 위치는 그 머리까지 포함해 센 값이므로 잘라내면 오히려 깨진다.
     그래서 통째로 먼저 풀고, 실패할 때만 PK 위치부터 다시 시도한다. */
  let files=null, err1='';
  try{ files=fflate.unzipSync(buf); }
  catch(e){ err1=e.message; }
  if(!files){
    let off=-1;
    for(let i=0;i<Math.min(buf.length-4,8192);i++){
      if(buf[i]===0x50&&buf[i+1]===0x4B&&buf[i+2]===0x03&&buf[i+3]===0x04){off=i;break;}
    }
    if(off>0){ try{ files=fflate.unzipSync(buf.slice(off)); }catch(e){} }
  }
  if(!files)throw new Error('DWF 압축을 풀지 못했습니다. ('+err1+') 파일이 손상됐거나 아주 오래된 형식일 수 있습니다.');

  const names=Object.keys(files);
  const out=[];
  const dec=u8=>{ try{return fflate.strFromU8(u8);}catch(e){return new TextDecoder('utf-8',{fatal:false}).decode(u8);} };

  /* --- 1) DWFx : XPS FixedPage 의 Glyphs --- */
  const pages=names.filter(n=>/\.fpage$/i.test(n));
  pages.forEach(n=>{
    const xml=dec(files[n]);
    const page=n.split(/[\/\\]/).pop();
    const re=/<Glyphs\b([^>]*?)\/?>/g;
    let m;
    while((m=re.exec(xml))){
      const a=m[1];
      const t=xmlAttr(a,'UnicodeString');
      if(t===null)continue;
      const v=xmlUnesc(t).replace(/\s+/g,' ').trim();
      if(!v)continue;
      out.push({t:v, x:parseFloat(xmlAttr(a,'OriginX'))||0,
                y:parseFloat(xmlAttr(a,'OriginY'))||0,
                layer:page, src:'DWFx 페이지'});
    }
  });

  /* --- 2) W2D 페이지 --- */
  const w2d=names.filter(n=>/\.w2d$/i.test(n));
  let geomOnly=0, poly=0, textOps=0;
  w2d.forEach(n=>{
    const u=files[n];
    const txt=dec(u);
    /* 글자 명령: (Text / (String / 바이너리 Draw Text */
    const tm=txt.match(/\(\s*(?:Text|String)\s+(-?[\d.]+)\s+(-?[\d.]+)[^'"]*['"]([^'"]*)['"]/g);
    const re=/\(\s*(?:Text|String)\s+(-?[\d.]+)\s+(-?[\d.]+)[^'"]*['"]([^'"]*)['"]/g;
    let m, got=0;
    while((m=re.exec(txt))){
      const v=m[3].replace(/\s+/g,' ').trim();
      if(v){ out.push({t:v,x:parseFloat(m[1])||0,y:parseFloat(m[2])||0,
                       layer:n.split(/[\/\\]/).pop(),src:'W2D 글자'}); got++; }
    }
    textOps+=got;
    const pm=txt.match(/[\s\n\r]P\s+\d+\s/g);
    poly+=pm?pm.length:0;
    if(!got)geomOnly++;
  });

  /* --- 3) 만든 프로그램 알아내기 (문제 원인 안내용) --- */
  let maker='';
  names.filter(n=>/\.xml$/i.test(n)).forEach(n=>{
    const xml=dec(files[n]);
    const m=/(?:DWFProductVendor|Creator|provider)\s*=?\s*["']?\s*(?:value=")?([^"'<>]{2,60})/i.exec(xml);
    if(!maker&&m)maker=m[1].trim();
    const s2=/provider="([^"]+)"/i.exec(xml);
    if(s2)maker=s2[1];
  });

  /* --- 4) 글자가 없으면 메타정보라도 --- */
  if(!out.length){
    names.filter(n=>/\.(xml|fdoc|fdseq|rels)$/i.test(n)).forEach(n=>{
      const xml=dec(files[n]);
      const re2=/(?:title|name|Label)\s*=\s*"([^"]{2,80})"/g;
      let m;
      while((m=re2.exec(xml))){
        const v=xmlUnesc(m[1]).trim();
        if(v&&!/^\{?[0-9a-f-]{8,}\}?$/i.test(v))out.push({t:v,x:0,y:0,layer:n.split(/[\/\\]/).pop(),src:'DWF 메타정보'});
      }
    });
  }

  /* 글자가 없어도 선은 있을 수 있으므로 그림 비교용으로 도형을 뽑아 둔다 */
  const geom={lines:[],circles:[],arcs:[]};
  w2d.forEach(n=>{ const gg=w2dGeom(dec(files[n])); geom.lines=geom.lines.concat(gg.lines); });
  const kind = pages.length ? 'DWFx (XPS)' : (w2d.length ? '구형 DWF (W2D)' : 'DWF 패키지');
  return {list:out, geom:geom, kind:kind, parts:names.length, pages:pages.length,
          w2d:w2d.length, geomOnly:geomOnly, poly:poly, textOps:textOps, maker:maker};
}

/* ---- DWG 해독기 (LibreDWG WASM) 준비 ---- */
async function dwgEngine(){
  if(DWGENG)return DWGENG;
  if(DWGENG_TRIED)return null;
  DWGENG_TRIED=true;
  /* 해독기 = 파일 3개 한 묶음 (모두 HTML 과 같은 폴더에 둘 것)
       libredwg-core.js   : LibreDwg 클래스 (libredwg-web.js 를 스스로 불러온다)
       libredwg-web.js    : WASM 연결 코드
       libredwg-web.wasm  : 실제 해독 엔진 (7.5MB)
     저장소에 있으면 1순위, 없으면 외부 CDN 을 시도한다. */
  const srcs=[
    {url:docURL('./libredwg-core.js'),     wasm:docURL('./'),     tag:'저장소'},
    {url:docURL('./lib/libredwg-core.js'), wasm:docURL('./lib/'), tag:'저장소/lib'},
    {url:'https://cdn.jsdelivr.net/npm/@mlightcad/libredwg-web@0.9.12/dist/libredwg-web.js',
     wasm:'https://cdn.jsdelivr.net/npm/@mlightcad/libredwg-web@0.9.12/wasm/', tag:'CDN'}
  ];
  for(const s of srcs){
    try{
      const api=await import(s.url);
      if(!api.LibreDwg)continue;
      const libre=await api.LibreDwg.create(s.wasm);
      if(!libre)continue;
      DWGENG={libre:libre, api:api, from:s.tag};
      return DWGENG;
    }catch(e){ DWGENG_ERR=(e&&e.message)||String(e); }
  }
  return null;
}
function dwgEngineBadge(){
  const el=document.getElementById('dwgEngineMsg'); if(!el)return;
  el.style.display='block';
  if(DWGENG){el.className='file-info';el.innerHTML='DWG 해독기 사용 가능 ('+DWGENG.from+')';return;}
  if(!DWGENG_TRIED){
    el.className='file-info';el.innerHTML='⏳ DWG 해독기 확인 중...';
    dwgEngine().then(()=>dwgEngineBadge());
    return;
  }
  el.className='file-info err';
  el.innerHTML='⚠️ <strong>DWG 해독기를 불러오지 못했습니다.</strong> 지금은 <strong>DXF 만</strong> 읽을 수 있습니다.'
    +'<br>회사 방화벽이 외부 CDN 을 막고 있거나, 해독기 파일이 저장소에 없습니다.'
    +(DWGENG_ERR?'<br><span style="color:var(--text-3)">사유: '+clean(DWGENG_ERR)+'</span>':'')
    +'<br>→ 오토캐드에서 <code>DXFOUT</code> 으로 DXF 저장 후 올리시면 바로 됩니다. (정확도도 DXF 가 더 높습니다)';
}

/* ---- 도면 파일 하나 읽기 → [{t,x,y,layer,src}] ---- */
function dwgRead(file,onDone,onMsg){
  const ext=(file.name.split('.').pop()||'').toLowerCase();
  onMsg('⏳ 읽는 중... ('+file.name+', '+(file.size/1048576).toFixed(1)+'MB)',false);
  const fr=new FileReader();
  fr.onload=async ev=>{
    try{
      const buf=new Uint8Array(ev.target.result);
      const sig4=String.fromCharCode(buf[0],buf[1],buf[2],buf[3]);
      const isDwg = buf[0]===0x41&&buf[1]===0x43;      /* 'AC'  = DWG */
      const isZip = sig4==='PK\u0003\u0004';            /* DWFx / DWF v6+ */
      const isDwf = /^\(DWF/.test(String.fromCharCode.apply(null,buf.slice(0,8)));

      /* ---- DWF / DWFx ---- */
      if(ext==='dwf'||ext==='dwfx'||isZip||isDwf){
        const r=dwfText(buf);
        const ngeo=r.geom?r.geom.lines.length:0;
        if((!r.list.length||r.list.every(o=>o.src==='DWF 메타정보'))&&!ngeo){
          let why='<strong>이 DWF 안에는 글자가 들어 있지 않습니다.</strong>';
          if(r.geomOnly&&r.poly)
            why+='<br>도면 내용이 선 '+r.poly.toLocaleString()+'개로만 돼 있고 글자 명령은 0개입니다. '
              +'부재번호가 글자가 아니라 <strong>선으로 분해</strong>돼 저장됐습니다.';
          if(r.maker)why+='<br>만든 프로그램: <strong>'+clean(r.maker)+'</strong>';
          why+='<br><br><strong>해결 방법</strong>'
            +'<br>1. 오토캐드에서 원본 도면을 열고 <code>DXFOUT</code> → DXF 로 저장 (가장 정확, 권장)'
            +'<br>2. 원본 DWG 파일을 그대로 올리기'
            +'<br>3. DWF 를 꼭 쓰셔야 하면 <strong>온라인 변환기 말고 오토캐드에서 직접</strong> 게시하고, '
            +'글자 서체를 SHX 가 아닌 <strong>트루타입(TTF)</strong> 으로 바꿔 주십시오. '
            +'SHX 서체는 내보낼 때 항상 선으로 분해됩니다.';
          throw new Error(why);
        }
        onMsg('<strong>'+clean(file.name)+'</strong><br>형식: '+r.kind
          +' · 내부 파트 '+r.parts+'개'+(r.pages?' · 페이지 '+r.pages+'장':'')
          +'<br>문자 <strong>'+r.list.length.toLocaleString()+'개</strong>'
          +' · 도형 <strong>'+ngeo.toLocaleString()+'개</strong>'
          +(r.geomOnly?'<br>⚠️ 이 DWF 는 글자가 선으로 분해돼 있어 <strong>그림 비교만</strong> 가능합니다.':''),false);
        onDone({texts:r.list, geom:r.geom||{lines:[],circles:[],arcs:[]}});
        return;
      }

      if(ext==='dxf'||!isDwg){
        let txt;
        try{txt=new TextDecoder('euc-kr',{fatal:false}).decode(buf);}
        catch(e){txt=new TextDecoder('utf-8').decode(buf);}
        if((txt.match(/\uFFFD/g)||[]).length>txt.length*0.02)txt=new TextDecoder('utf-8').decode(buf);
        const out=dxfText(txt);
        const g=dxfGeom(txt);
        const ng=g.lines.length+g.circles.length+g.arcs.length;
        if(!out.length&&!ng)throw new Error('도면에서 아무것도 찾지 못했습니다. (DXF 가 맞는지 확인하세요)');
        onMsg('<strong>'+clean(file.name)+'</strong><br>형식: DXF · 문자 <strong>'+out.length.toLocaleString()
          +'개</strong> · 도형 <strong>'+ng.toLocaleString()+'개</strong>',false);
        onDone({texts:out, geom:g});
        return;
      }
      /* DWG */
      onMsg('⏳ DWG 해독기 불러오는 중... (최초 1회 약 8MB)',false);
      const eng=await dwgEngine();
      if(!eng){
        dwgEngineBadge();
        throw new Error('DWG 해독기를 불러오지 못했습니다. 오토캐드에서 DXFOUT 으로 DXF 저장 후 올려 주세요.');
      }
      const hdr=new TextDecoder('ascii').decode(buf.slice(0,6));
      const ex=dwgExtract(eng,buf);
      const out=ex.texts, g=ex.geom;
      const ng=g.lines.length+g.circles.length+g.arcs.length;
      if(!out.length&&!ng)throw new Error('DWG('+hdr+') 는 열었으나 내용을 찾지 못했습니다. DXF 로 저장해 보세요.');
      onMsg('<strong>'+clean(file.name)+'</strong><br>형식: DWG '+hdr+' · 문자 <strong>'+out.length.toLocaleString()
        +'개</strong> · 도형 <strong>'+ng.toLocaleString()+'개</strong>',false);
      onDone({texts:out, geom:g});
    }catch(err){
      onMsg('❌ '+err.message,true);
      onDone(null);
    }
  };
  fr.readAsArrayBuffer(file);
}
function dwgExtract(eng,buf){
  const libre=eng.libre, FT=eng.api.Dwg_File_Type;
  const dwg=libre.dwg_read_data(buf,FT?FT.DWG:0);
  if(!dwg)throw new Error('DWG 파일을 여는 데 실패했습니다.');
  const model=libre.convert(dwg);
  const out=[];
  const push=(s,x,y,layer,src,hh,rr)=>{
    const v=String(s==null?'':s).replace(/\\[A-Za-z][^;]*;?/g,'').replace(/[{}]/g,'')
            .replace(/\\P/g,' ').replace(/\s+/g,' ').trim();
    if(v)out.push({t:v,x:Number(x)||0,y:Number(y)||0,layer:layer||'0',src:src,
                   h:Number(hh)||0,rot:Number(rr)||0});
  };
  (model.entities||[]).forEach(e=>{
    if(e.type==='TEXT'||e.type==='MTEXT'){
      const p=e.insertionPoint||e.startPoint||{};
      push(e.text,p.x,p.y,e.layer,'모델공간',e.textHeight||e.height,e.rotation);
    }else if(e.type==='ATTRIB'||e.type==='ATTDEF'){
      /* ATTRIB 의 text 는 객체 안에 한 겹 더 들어있다 */
      const t=e.text;
      if(t&&typeof t==='object'){
        const p=t.startPoint||t.insertionPoint||{};
        push(t.text,p.x,p.y,e.layer,'속성 '+(e.tag||''));
      }else push(t,0,0,e.layer,'속성 '+(e.tag||''));
    }
  });
  const g=dwgGeomFrom(model);
  try{libre.dwg_free(dwg);}catch(e){}
  return {texts:out, geom:g};
}

/* ---- 부재번호 걸러내기 ---- */
function markFilter(list,pat){
  if(pat&&pat.trim()){
    let re=null;
    try{re=new RegExp(pat.trim(),'i');}catch(e){}
    if(re)return list.filter(o=>re.test(String(o.t).trim()));
  }
  return list.filter(o=>looksMark(o.t));
}

/* ================= 1-1. 도면 비교 ================= */
function dwgPick(side,file){
  const info=document.getElementById('dwg'+side+'Info');
  info.style.display='block';
  dwgRead(file,out=>{ if(out)out.name=file.name; DWGF[side]=out; },(html,isErr)=>{
    info.className='file-info'+(isErr?' err':'');
    info.innerHTML=html;
  });
}
function dwgCompare(){
  const msg=document.getElementById('dwgCmpMsg');
  msg.style.display='block';msg.className='file-info';
  if(!DWGF.A||!DWGF.B){msg.className='file-info err';msg.innerHTML='❌ Rev. (전)·(후) 도면을 모두 올려 주세요.';return;}
  const pat=document.getElementById('dwgPat').value;
  const tol=Number(document.getElementById('dwgTol').value);
  const A=markFilter(DWGF.A.texts||[],pat), B=markFilter(DWGF.B.texts||[],pat);
  /* 글자가 없어도 그림 비교는 할 수 있다 */
  const gd=geomDiff(DWGF.A.geom||{lines:[],circles:[],arcs:[]},
                    DWGF.B.geom||{lines:[],circles:[],arcs:[]},
                    DWGF.A.texts||[], DWGF.B.texts||[]);
  const hasGeom=gd.same.length+gd.del.length+gd.add.length>0;
  if(!A.length&&!B.length&&!hasGeom){
    msg.className='file-info err';
    msg.innerHTML='❌ 두 도면에서 비교할 내용을 찾지 못했습니다.'
      +'<br>부재번호 형태가 특이하면 「부재번호 형태 정규식」칸에 직접 넣어 보세요. 예: <code>^FN3-</code>';
    return;
  }
  const grp=list=>{
    const m=new Map();
    list.forEach(o=>{
      const k=String(o.t).toUpperCase().trim();
      if(!m.has(k))m.set(k,[]);
      m.get(k).push(o);
    });
    return m;
  };
  const GA=grp(A), GB=grp(B);
  const keys=[...new Set([...GA.keys(),...GB.keys()])].sort();
  const near=(p,q)=>Math.abs(p.x-q.x)<=tol&&Math.abs(p.y-q.y)<=tol;
  const rows=keys.map(k=>{
    const a=GA.get(k)||[], b=GB.get(k)||[];
    if(!b.length)return {mark:k,kind:'삭제',na:a.length,nb:0,a:a,b:b,note:'Rev. (전)에만 있음'};
    if(!a.length)return {mark:k,kind:'신규',na:0,nb:b.length,a:a,b:b,note:'Rev. (후)에만 있음'};
    if(a.length!==b.length)
      return {mark:k,kind:'수량변경',na:a.length,nb:b.length,a:a,b:b,
              note:'개수 '+a.length+'→'+b.length+' ('+(b.length>a.length?'+':'')+(b.length-a.length)+')'};
    if(tol>=0){
      const un=a.filter(p=>!b.some(q=>near(p,q)));
      if(un.length){
        const d=un.map(p=>{
          let best=null,bd=Infinity;
          b.forEach(q=>{const dd=Math.hypot(p.x-q.x,p.y-q.y);if(dd<bd){bd=dd;best=q;}});
          return best?'('+Math.round(p.x)+','+Math.round(p.y)+')→('+Math.round(best.x)+','+Math.round(best.y)+') '+Math.round(bd)+'mm':'';
        }).filter(Boolean);
        return {mark:k,kind:'위치변경',na:a.length,nb:b.length,a:a,b:b,note:d.slice(0,3).join(' / ')};
      }
    }
    return {mark:k,kind:'동일',na:a.length,nb:b.length,a:a,b:b,note:''};
  });
  DWGCMP={rows:rows,tol:tol,geom:hasGeom?gd:null};
  if(hasGeom)DWGCMP.spots=changeSpots(gd);
  const c=t=>rows.filter(r=>r.kind===t).length;
  const chg=rows.filter(r=>r.kind!=='동일').length;
  msg.innerHTML='비교 완료 — Rev. (전) 부재번호 '+GA.size.toLocaleString()+'종('+A.length+'개) / '
    +'Rev. (후) '+GB.size.toLocaleString()+'종('+B.length+'개) · <strong>변경 '+chg.toLocaleString()+'건</strong>'
    +(chg?'':'<br>바뀐 내용이 없습니다.');
  document.getElementById('dwgCmpSum').innerHTML=`
    <div class="sum-box"><div class="lbl">삭제됨</div><div class="val" style="${c('삭제')?'color:var(--err)':''}">${c('삭제')}<span> 종</span></div></div>
    <div class="sum-box"><div class="lbl">신규</div><div class="val" style="${c('신규')?'color:var(--ok)':''}">${c('신규')}<span> 종</span></div></div>
    <div class="sum-box"><div class="lbl">개수 변경</div><div class="val">${c('수량변경')}<span> 종</span></div></div>
    <div class="sum-box"><div class="lbl">위치 변경</div><div class="val" style="${c('위치변경')?'color:var(--warn)':''}">${c('위치변경')}<span> 종</span></div></div>
    <div class="sum-box"><div class="lbl">동일</div><div class="val">${c('동일')}<span> 종</span></div></div>`;
  if(hasGeom){
    document.getElementById('dwgPic').style.display='block';
    document.getElementById('dwgGeoSum').innerHTML=
       '<div class="sum-box"><div class="lbl">그대로</div><div class="val">'+gd.same.length.toLocaleString()+'<span> 개</span></div></div>'
      +'<div class="sum-box"><div class="lbl">없어진 선</div><div class="val" style="color:var(--err)">'+gd.del.length.toLocaleString()+'<span> 개</span></div></div>'
      +'<div class="sum-box"><div class="lbl">새로 생긴 선</div><div class="val" style="color:var(--ok)">'+gd.add.length.toLocaleString()+'<span> 개</span></div></div>'
      +'<div class="sum-box"><div class="lbl">없어진 글자</div><div class="val" style="color:var(--err)">'+gd.delT.length.toLocaleString()+'<span> 개</span></div></div>'
      +'<div class="sum-box"><div class="lbl">새로 생긴 글자</div><div class="val" style="color:var(--ok)">'+gd.addT.length.toLocaleString()+'<span> 개</span></div></div>'
      +'<div class="sum-box"><div class="lbl">바뀐 자리</div><div class="val" style="color:var(--accent)">'+(DWGCMP.spots||[]).length+'<span> 곳</span></div></div>';
    const pa=document.getElementById('paneSubA'), pb=document.getElementById('paneSubB');
    if(pa)pa.textContent=clean(DWGF.A.name||'');
    if(pb)pb.textContent=clean(DWGF.B.name||'');
    DVIEW.zoom=1;DVIEW.ox=0;DVIEW.oy=0;
    dwgCanvasInit();
    requestAnimationFrame(drawDiff);
  }else{
    document.getElementById('dwgPic').style.display='none';
  }
  document.getElementById('dwgCmpSearch').style.display='flex';
  dwgCmpRender();
}
function dwgCmpRender(){
  if(!DWGCMP)return;
  const q=document.getElementById('dwgCmpQ').value.trim().toLowerCase();
  const f=document.getElementById('dwgCmpF').value;
  let rows=DWGCMP.rows;
  if(f==='')rows=rows.filter(r=>r.kind!=='동일');
  else if(f!=='__all')rows=rows.filter(r=>r.kind===f);
  if(q)rows=rows.filter(r=>r.mark.toLowerCase().includes(q));
  const tbl=document.getElementById('dwgCmpTbl');
  const th=tbl.querySelector('thead'), tb=tbl.querySelector('tbody');
  if(!rows.length){th.innerHTML='';tb.innerHTML='<tr><td class="empty">조건에 맞는 항목이 없습니다.</td></tr>';return;}
  th.innerHTML='<tr><th>구분</th><th>부재번호</th><th>Rev. (전) 개수</th><th>Rev. (후) 개수</th><th>차이</th><th>도면층</th><th>내용</th></tr>';
  const badge=k=>{
    const m={'삭제':'bad','신규':'good','수량변경':'warn','위치변경':'warn','동일':'mute'};
    return '<span class="tag '+(m[k]||'mute')+'">'+k+'</span>';
  };
  tb.innerHTML=rows.slice(0,800).map(r=>{
    const ly=[...new Set([].concat(r.a,r.b).map(o=>o.layer))].filter(Boolean).slice(0,3).join(', ');
    return '<tr><td>'+badge(r.kind)+'</td><td class="mark">'+r.mark+'</td>'
      +'<td class="num">'+r.na+'</td><td class="num">'+r.nb+'</td>'
      +'<td class="num">'+(r.nb-r.na>0?'+':'')+(r.nb-r.na||'')+'</td>'
      +'<td>'+ly+'</td>'
      +'<td style="white-space:normal;max-width:460px">'+(r.note||'-')+'</td></tr>';
  }).join('')+(rows.length>800?'<tr><td class="empty" colspan="7">상위 800건만 표시 — 전체는 엑셀로 받으세요.</td></tr>':'');
}
function dwgCmpExport(){
  if(!DWGCMP)return alert('먼저 비교를 실행하세요.');
  const rows=DWGCMP.rows.filter(r=>r.kind!=='동일');
  if(!rows.length)return alert('바뀐 내용이 없습니다.');
  const head=['구분','부재번호','Rev.(전) 개수','Rev.(후) 개수','차이','도면층','내용'];
  const body=rows.map(r=>[r.kind,r.mark,keepNum(r.na),keepNum(r.nb),keepNum(r.nb-r.na),
    [...new Set([].concat(r.a,r.b).map(o=>o.layer))].filter(Boolean).join(', '),r.note||'']);
  saveBook({
    aoa:[[],[],head,...body], lastColIdx:7,
    formulas:[['C2','SUBTOTAL(9,C3:C1048576)'],['D2','SUBTOTAL(9,D3:D1048576)']],
    filterRef:'A3:G3', widths:[10,20,12,12,9,24,60],
    sheet:'도면비교', file:'도면_Rev전후_비교_'+stamp()+'.xlsx'
  });
}
function dwgCmpReset(){
  DWGF.A=null;DWGF.B=null;DWGCMP=null;
  ['dwgA','dwgB'].forEach(i=>{document.getElementById(i).value='';});
  ['dwgAInfo','dwgBInfo','dwgCmpMsg'].forEach(i=>{const e=document.getElementById(i);e.style.display='none';e.innerHTML='';});
  document.getElementById('dwgCmpSum').innerHTML='';
  document.getElementById('dwgCmpSearch').style.display='none';
  document.getElementById('dwgPic').style.display='none';
  const t=document.getElementById('dwgCmpTbl');
  t.querySelector('thead').innerHTML='';t.querySelector('tbody').innerHTML='';
}

/* ================= 1-2. 도면 텍스트화 ================= */
function txtPick(file){
  const info=document.getElementById('txtInfo');
  info.style.display='block';
  dwgRead(file,res=>{
    const out=res&&res.texts;
    TXTD=(out&&out.length)?{all:out,name:file.name}:null;
    if(TXTD){
      const ls=[...new Set(out.map(o=>o.layer))].filter(Boolean).sort();
      document.getElementById('txtLayer').innerHTML='<option value="">도면층 전체 ('+ls.length+')</option>'
        +ls.map(l=>'<option>'+l+'</option>').join('');
      txtRender();
    }
  },(html,isErr)=>{
    info.className='file-info'+(isErr?' err':'');
    info.innerHTML=html;
  });
}
function txtRows(){
  if(!TXTD)return [];
  const mode=document.getElementById('txtMode').value;
  const q=document.getElementById('txtQ').value.trim().toLowerCase();
  const ly=document.getElementById('txtLayer').value;
  let rows=mode==='mark'?markFilter(TXTD.all,''):TXTD.all;
  if(ly)rows=rows.filter(o=>o.layer===ly);
  if(q)rows=rows.filter(o=>(o.t+' '+o.layer+' '+o.src).toLowerCase().includes(q));
  return rows;
}
function txtRender(){
  const rows=txtRows();
  const tbl=document.getElementById('txtTbl');
  const th=tbl.querySelector('thead'), tb=tbl.querySelector('tbody');
  if(!TXTD){document.getElementById('txtSum').innerHTML='';th.innerHTML='';
    tb.innerHTML='<tr><td class="empty">도면 파일을 올려 주세요.</td></tr>';return;}
  const marks=markFilter(TXTD.all,'');
  document.getElementById('txtSum').innerHTML=`
    <div class="sum-box"><div class="lbl">전체 문자</div><div class="val">${TXTD.all.length.toLocaleString()}<span> 개</span></div></div>
    <div class="sum-box"><div class="lbl">부재번호 후보</div><div class="val">${marks.length.toLocaleString()}<span> 개</span></div></div>
    <div class="sum-box"><div class="lbl">서로 다른 번호</div><div class="val">${new Set(marks.map(o=>o.t.toUpperCase())).size.toLocaleString()}<span> 종</span></div></div>
    <div class="sum-box"><div class="lbl">도면층</div><div class="val">${new Set(TXTD.all.map(o=>o.layer)).size}<span> 개</span></div></div>
    <div class="sum-box"><div class="lbl">현재 표시</div><div class="val">${rows.length.toLocaleString()}<span> 개</span></div></div>`;
  if(!rows.length){th.innerHTML='';tb.innerHTML='<tr><td class="empty">조건에 맞는 문자가 없습니다.</td></tr>';return;}
  th.innerHTML='<tr><th>NO</th><th>내용</th><th>X 좌표</th><th>Y 좌표</th><th>도면층</th><th>출처</th></tr>';
  tb.innerHTML=rows.slice(0,800).map((o,i)=>'<tr><td class="num">'+(i+1)+'</td>'
    +'<td class="mark">'+clean(o.t)+'</td>'
    +'<td class="num">'+Math.round(o.x).toLocaleString()+'</td>'
    +'<td class="num">'+Math.round(o.y).toLocaleString()+'</td>'
    +'<td>'+o.layer+'</td><td>'+o.src+'</td></tr>').join('')
    +(rows.length>800?'<tr><td class="empty" colspan="6">상위 800건만 표시 — 전체는 엑셀로 받으세요.</td></tr>':'');
}
function txtExport(){
  const rows=txtRows();
  if(!rows.length)return alert('다운로드할 내용이 없습니다.');
  const head=['NO','내용','X 좌표','Y 좌표','도면층','출처'];
  const body=rows.map((o,i)=>[i+1,clean(o.t),keepNum(r1(o.x)),keepNum(r1(o.y)),o.layer,o.src]);
  saveBook({
    aoa:[[],[],head,...body], lastColIdx:6,
    formulas:[['A2','SUBTOTAL(103,A3:A1048576)']],
    filterRef:'A3:F3', widths:[7,30,14,14,22,20],
    sheet:'도면텍스트', file:'도면텍스트화_'+(TXTD.name||'').replace(/\.[^.]+$/,'')+'_'+stamp()+'.xlsx'
  });
}
function txtCopy(){
  if(!TXTD)return alert('도면 파일을 먼저 올려 주세요.');
  const u=[...new Set(markFilter(TXTD.all,'').map(o=>String(o.t).toUpperCase().trim()))].sort();
  if(!u.length)return alert('부재번호로 보이는 글자가 없습니다.');
  navigator.clipboard.writeText(u.join('\n'))
    .then(()=>alert('부재번호 '+u.length+'종을 복사했습니다.\n위치 관리 화면에 붙여넣기 하실 수 있습니다.'))
    .catch(()=>alert('복사 실패 — 브라우저 권한을 확인하세요.'));
}
