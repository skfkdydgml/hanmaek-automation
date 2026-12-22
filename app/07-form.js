/* ───────── 소부재 발주 양식 ─────────
   링컨 님이 주신 양식 파일을 틀로 쓰고 값만 채운다.
   시트 1 = «업체명_유니트» (유니트는 주제에서 뽑는다), 시트 2 = «BOM 원본». */

function fxE(s){ return String(s)
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function fxL(n){ let s=''; while(n>0){ const m=(n-1)%26; s=String.fromCharCode(65+m)+s; n=(n-m-1)/26; } return s; }

const FX_COLS=['MARK','DESCRIPTION','THK','WIDE','LENGTH','MATL','TOTALQTY','WEIGHT(Kg)','PAINT'];
/* 틀에서 뽑은 서식 번호 — 3행 머리글 / 4행 본문 / 합계행 */
const FXS_HEAD=[1,1,20,20,20,20,20,21,22];
const FXS_ROW =[7,7,23,23,23,23,23,24,25];
const FXS_TOT =[13,13,26,26,26,26,26,27,28];

/* 주제에 적힌 유니트를 뽑는다. FN3 · SN7 · FD4 · N5 같은 꼴을 먼저 찾고,
   없으면 첫 낱말을 쓴다. 만들어질 시트 이름은 화면에 미리 보여 주므로 눈으로 확인하실 수 있다. */
function fxUnit(topic){
  const t=String(topic||'').trim();
  if(!t)return '';
  const m=t.match(/\b([A-Z]{1,3})\s*-?\s*(\d{1,3})\b/i);
  if(m)return (m[1]+m[2]).toUpperCase();
  return t.split(/\s+/)[0];
}
function fxSheetName(maker,topic){
  const u=fxUnit(topic);
  let n=[maker,u].filter(Boolean).join('_') || '소부재발주';
  n=n.replace(/[\\\/\?\*\[\]:]/g,'').trim();
  return n.slice(0,31) || '소부재발주';
}

/* 한글은 폭을 2칸으로 센다 — 부재번호가 잘리면 업체가 그대로 잘못 읽는다 */
function fxW(v){
  const t=String(v==null?'':v); let n=0;
  for(const ch of t) n += /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF\u4E00-\u9FFF\uFF01-\uFF60]/.test(ch)?2:1;
  return n;
}
const FX_BASE=[10.875,14.5];        /* 틀의 A·B 너비 */
const FX_CAP =[34,32];              /* 너무 넓어지지 않게 */
function fxAuto(rows){
  return [0,1].map(c=>{
    let mx=fxW(FX_COLS[c]);
    rows.forEach(r=>{ const w=fxW(r[c]); if(w>mx)mx=w; });
    return Math.min(FX_CAP[c], Math.max(FX_BASE[c], Math.round((mx+2.4)*10)/10));
  });
}
function fxNum(v){
  if(v===null||v===undefined||v==='')return null;
  const n=Number(String(v).replace(/,/g,''));
  return isFinite(n)&&String(v).trim()!=='' ? n : null;
}
function fxCell(ref,st,v,f,cache){
  const s=' s="'+st+'"';
  if(f)return '<c r="'+ref+'"'+s+'><f>'+fxE(f)+'</f>'
    +(cache===null||cache===undefined?'':'<v>'+cache+'</v>')+'</c>';
  if(v===null||v===undefined||v==='')return '<c r="'+ref+'"'+s+'/>';
  const n=fxNum(v);
  if(n!==null)return '<c r="'+ref+'"'+s+'><v>'+n+'</v></c>';
  return '<c r="'+ref+'"'+s+' t="inlineStr"><is><t xml:space="preserve">'+fxE(v)+'</t></is></c>';
}
/* 서식 없는 맨 칸 (1~2행 머리말) */
function fxPlain(ref,v,bold){
  if(v===null||v===undefined||v==='')return '';
  const n=fxNum(v);
  const s=bold?' s="1"':'';
  if(n!==null)return '<c r="'+ref+'"'+s+'><v>'+n+'</v></c>';
  return '<c r="'+ref+'"'+s+' t="inlineStr"><is><t xml:space="preserve">'+fxE(v)+'</t></is></c>';
}

/* ── 시트 1 : 발주 양식 ── */
function fxSheet1(rows,meta){
  const n=rows.length, first=4, last=first+n-1, tot=last+1;
  let sd='';
  /* 1~2행 — 수주번호 · 공사명 · 주제 · 업체명 */
  sd+='<row r="1">'
    +fxPlain('A1','수주번호')+fxPlain('B1',meta.no)
    +fxPlain('E1','주제')    +fxPlain('F1',meta.topic)+'</row>';
  sd+='<row r="2">'
    +fxPlain('A2','공사명')  +fxPlain('B2',meta.proj)
    +fxPlain('E2','업체명')  +fxPlain('F2',meta.maker)+'</row>';
  /* 3행 머리글 */
  sd+='<row r="3" ht="30" customHeight="1" s="19" customFormat="1">'
    +FX_COLS.map((h,i)=>fxCell(fxL(i+1)+'3',FXS_HEAD[i],h)).join('')+'</row>';
  /* 본문 */
  rows.forEach((r,ri)=>{
    const R=first+ri;
    sd+='<row r="'+R+'">'+r.map((v,i)=>fxCell(fxL(i+1)+R,FXS_ROW[i],v)).join('')+'</row>';
  });
  /* 합계 — 그때그때 들어간 줄 수만큼 범위를 잡는다 */
  const sum=i=>rows.reduce((a,r)=>a+(fxNum(r[i])||0),0);
  let tr='<row r="'+tot+'">';
  for(let i=0;i<FX_COLS.length;i++){
    const ref=fxL(i+1)+tot;
    if(i>=6){
      const col=fxL(i+1);
      const cache=i===6?Math.round(sum(i)):Math.round(sum(i)*10)/10;
      tr+=fxCell(ref,FXS_TOT[i],null,'SUM('+col+first+':'+col+last+')',cache);
    }else tr+=fxCell(ref,FXS_TOT[i],null);
  }
  sd+=tr+'</row>';
  const mg='<mergeCells count="4">'
    +'<mergeCell ref="B1:D1"/><mergeCell ref="F1:I1"/>'
    +'<mergeCell ref="B2:D2"/><mergeCell ref="F2:I2"/></mergeCells>';
  return {sd:sd,dim:'A1:'+fxL(FX_COLS.length)+tot,mg:mg,w:fxAuto(rows)};
}

/* ── 시트 2 : BOM 원본 ── */
function fxSheet2(bom){
  if(!bom||!bom.head||!bom.head.length)return {sd:'',dim:'A1:A1',cols:''};
  const H=bom.head, R=bom.rows||[];
  let sd='<row r="1">'+H.map((h,i)=>fxPlain(fxL(i+1)+'1',h,1)).join('')+'</row>';
  R.forEach((r,ri)=>{
    const rn=ri+2;
    let line='';
    for(let i=0;i<H.length;i++) line+=fxPlain(fxL(i+1)+rn,r[i]);
    if(line)sd+='<row r="'+rn+'">'+line+'</row>';
  });
  let cols='<cols>';
  H.forEach((h,i)=>{
    let mx=String(h).length;
    for(let k=0;k<Math.min(R.length,400);k++){
      const v=R[k][i]; if(v!=null)mx=Math.max(mx,String(v).length);
    }
    cols+='<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+Math.min(34,Math.max(7,mx+2.4)).toFixed(1)+'" customWidth="1"/>';
  });
  cols+='</cols>';
  return {sd:sd,dim:'A1:'+fxL(H.length)+(R.length+1),cols:cols};
}

function fxSave(rows,meta,bom){
  if(typeof fflate==='undefined'){ alert('엑셀 생성기(fflate)를 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.'); return false; }
  if(!rows.length){ alert('내보낼 줄이 없습니다.'); return false; }
  const bin=atob(FXTPL), u=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  const T=fflate.unzipSync(u);
  const dec=new TextDecoder(), enc=new TextEncoder();

  const s1=fxSheet1(rows,meta);
  let x1=dec.decode(T['xl/worksheets/sheet1.xml']);
  x1=x1.replace(/<dimension ref="[^"]*"\/>/,'<dimension ref="'+s1.dim+'"/>');
  /* A·B 열은 내용에 맞춰 넓힌다 (나머지 열 너비·서식은 틀 그대로) */
  s1.w.forEach((w,i)=>{
    const re=new RegExp('(<col [^>]*min="'+(i+1)+'" max="'+(i+1)+'"[^>]*/>)');
    const m=x1.match(re);
    if(m)x1=x1.replace(re,m[1].replace(/width="[^"]*"/,'width="'+w+'"'));
  });
  x1=x1.replace(/<sheetData>[\s\S]*?<\/sheetData>/,'<sheetData>'+s1.sd+'</sheetData>');
  x1=x1.replace(/<mergeCells[\s\S]*?<\/mergeCells>/,'');
  x1=x1.replace('<pageMargins',s1.mg+'<pageMargins');
  T['xl/worksheets/sheet1.xml']=enc.encode(x1);

  const s2=fxSheet2(bom);
  let x2=dec.decode(T['xl/worksheets/sheet2.xml']);
  x2=x2.replace(/<dimension ref="[^"]*"\/>/,'<dimension ref="'+s2.dim+'"/>');
  if(s2.cols)x2=x2.replace(/<sheetData>/,s2.cols+'<sheetData>');
  x2=x2.replace(/<sheetData><\/sheetData>|<sheetData\/>/,'<sheetData>'+s2.sd+'</sheetData>');
  T['xl/worksheets/sheet2.xml']=enc.encode(x2);

  /* 시트 이름 = 업체명_유니트 */
  const nm=fxSheetName(meta.maker,meta.topic);
  let wb=dec.decode(T['xl/workbook.xml']);
  wb=wb.replace(/name="업체명_유니트"/,'name="'+fxE(nm)+'"');
  wb=wb.replace(/activeTab="\d+"/,'activeTab="0"');
  T['xl/workbook.xml']=enc.encode(wb);

  const bytes=fflate.zipSync(T,{level:6});
  const blob=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download=meta.file;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  return true;
}
