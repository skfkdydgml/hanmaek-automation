/* ===== 양식 생성 : CP → 가공일보 체크용 =====
   CP_REPORT 를 받아 링컨 님 '수정본' 서식 그대로 다시 짠다.
   확인한 변환 규칙 (수정본 76행과 한 줄도 틀리지 않게 대조함)
     ① 모재 묶음 = MATL 이 적힌 줄부터 다음 MATL 까지
     ② 한 묶음을 CPQTY(모재 개수)만큼 반복
     ③ 묶음 안의 각 절단은 EACH 수만큼 반복, CPQTY·TOTAL 은 1 로 바꾼다
     ④ 묶음의 첫 줄만 MATL·JAEGO·CPQTY·JOHAP·SCRAP 를 적고 나머지는 MEMBSIZE 만
     ⑤ USAGE·SNO·EACH·UNIT·WGT·DWGNO·REMARK 는 버리고 단중·중량·가공·이동을 붙인다 */

const CPCOLS=['MATL','MEMBSIZE','JAEGO','CPQTY','JOHAP','SCRAP','CPLENG','TOTAL',
              '단중(kg/m)','중량(kg)','IDMK','가공','이동'];
const CPW=[10.125,25.75,10.5,10.5,10.5,10.5,11.625,10.75,14.125,11.875,43.375,12,12.125];

/* KS 표준 H형강 단중(kg/m). 수정본에 적혀 있던 4개(H488·H588·H800·H200)와 전부 일치함. */
const CPUW={
 'H100X100X6X8':17.2,'H125X125X6.5X9':23.8,'H150X75X5X7':14.0,'H150X150X7X10':31.5,
 'H175X90X5X8':18.1,'H175X175X7.5X11':40.4,'H194X150X6X9':30.6,'H198X99X4.5X7':18.2,
 'H200X100X5.5X8':21.3,'H200X200X8X12':49.9,'H244X175X7X11':44.1,'H248X124X5X8':25.7,
 'H250X125X6X9':29.6,'H250X250X9X14':72.4,'H294X200X8X12':56.8,'H298X149X5.5X8':32.0,
 'H300X150X6.5X9':36.7,'H300X300X10X15':94.0,'H340X250X9X14':79.7,'H346X174X6X9':41.4,
 'H350X175X7X11':49.6,'H350X350X12X19':137.0,'H390X300X10X16':107.0,'H400X200X8X13':66.0,
 'H400X400X13X21':172.0,'H440X300X11X18':124.0,'H450X200X9X14':76.0,'H482X300X11X15':114.0,
 'H488X300X11X18':128.0,'H500X200X10X16':89.6,'H582X300X12X17':137.0,'H588X300X12X20':151.0,
 'H596X199X10X15':94.6,'H600X200X11X17':106.0,'H692X300X13X20':166.0,'H700X300X13X24':185.0,
 'H792X300X14X22':191.0,'H800X300X14X26':210.0,'H900X300X16X28':243.0,'H912X302X18X34':286.0
};
const CPMORE='cp_unitweight';     /* 직접 넣은 단중을 저장해 둔다 */
let CPUSER={};
const CPF=[];                     /* 읽은 CP 들 */

function cpNorm(s){
  return String(s??'').trim().toUpperCase().replace(/[×*]/g,'X').replace(/\s+/g,'');
}
function cpUW(size){
  const k=cpNorm(size);
  if(CPUSER[k]!==undefined&&CPUSER[k]!=='')return {v:+CPUSER[k],src:'직접'};
  if(CPUW[k]!==undefined)return {v:CPUW[k],src:'표준'};
  return {v:null,src:''};
}

/* ---- CP 읽기 ---- */
async function cpPick(files){
  const msg=document.getElementById('cpMsg');
  msg.style.display='block'; msg.className='file-info';
  for(const f of [...files]){
    msg.innerHTML='읽는 중 — '+cut(f.name,60)+' …';
    await new Promise(r=>setTimeout(r,20));
    try{
      const wb=XLSX.read(new Uint8Array(await f.arrayBuffer()),{type:'array',raw:true});
      const sh=wb.SheetNames.find(n=>/CP[_ ]?REPORT/i.test(n))||wb.SheetNames[0];
      const aoa=XLSX.utils.sheet_to_json(wb.Sheets[sh],{header:1,raw:true,defval:null,blankrows:true});
      const hi=aoa.findIndex(r=>r&&String(r[0]||'').trim().toUpperCase()==='MATL');
      if(hi<0)throw new Error('MATL 로 시작하는 머리글 줄을 찾지 못했습니다. CP_REPORT 파일이 맞는지 봐 주세요.');
      const H=aoa[hi].map(v=>String(v??'').trim().toUpperCase());
      const ix=n=>H.indexOf(n);
      const need=['MATL','MEMBSIZE','JAEGO','CPQTY','JOHAP','SCRAP','CPLENG','EACH','TOTAL','IDMK'];
      const miss=need.filter(n=>ix(n)<0);
      if(miss.length)throw new Error('열을 찾지 못했습니다 — '+miss.join(', '));
      const C={}; need.forEach(n=>C[n]=ix(n));
      const rows=[];
      for(let i=hi+1;i<aoa.length;i++){
        const r=aoa[i]||[];
        if(r.every(v=>v===null||v===''))continue;
        rows.push(r);
      }
      if(!rows.length)throw new Error('본문 줄이 없습니다.');
      CPF.push({name:f.name,rows:rows,C:C,sheet:sh});
    }catch(e){
      msg.className='file-info err';
      msg.innerHTML='<strong>'+cut(f.name,50)+'</strong> — '+cut((e&&e.message)||String(e),150);
      return;
    }
  }
  msg.className='file-info';
  msg.innerHTML='읽었습니다 — '+CPF.map(f=>cut(f.name,40)+' '+f.rows.length+'행').join(' / ');
  cpRender();
}

/* ---- 변환 ---- */
function cpBuild(f){
  const C=f.C, out=[];
  const groups=[];
  f.rows.forEach(r=>{
    const matl=String(r[C.MATL]??'').trim();
    if(matl)groups.push({h:r,segs:[]});
    if(groups.length)groups[groups.length-1].segs.push(r);
  });
  groups.forEach(g=>{
    const h=g.h, nbar=Math.max(1,parseInt(h[C.CPQTY],10)||1);
    for(let b=0;b<nbar;b++){
      let first=true;
      g.segs.forEach(s=>{
        const size=(s[C.MEMBSIZE]??h[C.MEMBSIZE]);
        const each=Math.max(1,parseInt(s[C.EACH],10)||1);
        for(let e=0;e<each;e++){
          const uw=cpUW(size);
          const leng=sNum(s[C.CPLENG]);
          const w=uw.v===null?null:+(uw.v*leng/1000).toFixed(3);
          out.push(first
            ? [h[C.MATL],size,h[C.JAEGO],1,h[C.JOHAP],h[C.SCRAP],leng,1,uw.v,w,s[C.IDMK],null,null,true]
            : [null,size,null,null,null,null,leng,1,uw.v,w,s[C.IDMK],null,null,false]);
          first=false;
        }
      });
    }
  });
  return {rows:out,bars:groups.reduce((a,g)=>a+Math.max(1,parseInt(g.h[C.CPQTY],10)||1),0),groups:groups.length};
}
function cpSizes(){
  const m=new Map();
  CPF.forEach(f=>f.rows.forEach(r=>{
    const v=r[f.C.MEMBSIZE]; if(v===null||v===undefined||v==='')return;
    const k=cpNorm(v); if(!m.has(k))m.set(k,String(v).trim());
  }));
  return m;
}

function cpRender(){
  const host=document.getElementById('cpBody');
  if(!CPF.length){ host.innerHTML='<div class="panel empty-hint">CP 파일을 올려 주세요.</div>'; return; }
  const sizes=[...cpSizes().entries()].sort();
  const unknown=sizes.filter(([k])=>cpUW(k).v===null);
  let h='<div class="panel"><h2>단중표 확인</h2>'
    +'<p class="desc">CP 에 나온 규격마다 단중을 붙였습니다. 「표준」은 KS 표준 H형강 값이고, 직접 넣으신 값이 있으면 그게 우선입니다. '
    +(unknown.length?'<strong style="color:var(--err)">단중을 모르는 규격 '+unknown.length+'개는 중량이 비어 나갑니다.</strong> 아래에 직접 넣어 주시면 다음부터 기억합니다.'
                    :'모든 규격에 단중이 붙었습니다.')+'</p>'
    +'<div class="table-wrap"><table><thead><tr><th class="l">규격</th><th style="width:130px">단중 (kg/m)</th>'
    +'<th style="width:90px">출처</th></tr></thead><tbody>';
  sizes.forEach(([k,disp])=>{
    const u=cpUW(k);
    h+='<tr><td class="l" style="font-family:var(--mono)">'+cut(disp,34)+'</td>'
      +'<td><input type="number" step="0.1" class="uw-in" value="'+(u.v===null?'':u.v)+'" '
      +'oninput="cpSetUW(\''+k+'\',this.value)" placeholder="직접 입력"></td>'
      +'<td>'+(u.src?'<span class="st '+(u.src==='표준'?'st-ok':'st-run')+'">'+u.src+'</span>'
                    :'<span class="st st-no">없음</span>')+'</td></tr>';
  });
  h+='</tbody></table></div></div>';

  CPF.forEach((f,i)=>{
    const b=cpBuild(f);
    const tw=b.rows.reduce((a,r)=>a+(r[9]||0),0);
    const nw=b.rows.filter(r=>r[9]===null).length;
    h+='<div class="panel"><h2>'+cut(f.name,70)+'</h2>'
      +'<div class="sum-row">'
      +'<div class="sum-box"><div class="lbl">원본 줄</div><div class="val">'+f.rows.length+'<span> 줄</span></div></div>'
      +'<div class="sum-box"><div class="lbl">모재</div><div class="val">'+b.bars+'<span> 개</span></div></div>'
      +'<div class="sum-box"><div class="lbl">만들 줄</div><div class="val" style="color:var(--accent)">'+b.rows.length+'<span> 줄</span></div></div>'
      +'<div class="sum-box"><div class="lbl">총중량</div><div class="val">'+(tw/1000).toFixed(1)+'<span> t</span></div></div>'
      +(nw?'<div class="sum-box"><div class="lbl">중량 빈 줄</div><div class="val" style="color:var(--err)">'+nw+'<span> 줄</span></div></div>':'')
      +'</div>'
      +'<div class="btns"><button class="btn btn-green" onclick="cpSave('+i+')">엑셀로 내려받기</button></div>'
      +'<div class="table-wrap"><table class="stbl"><thead><tr>'
      +CPCOLS.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody>'
      +b.rows.slice(0,25).map(r=>'<tr'+(r[13]?' class="cp-new"':'')+'>'
        +r.slice(0,13).map((v,ci)=>'<td'+(ci===10?' class="l"':'')+'>'
          +(v===null||v===undefined?'':(typeof v==='number'?v.toLocaleString():cut(v,34)))+'</td>').join('')
        +'</tr>').join('')
      +'</tbody></table></div>'
      +(b.rows.length>25?'<p class="desc" style="margin:10px 0 0">앞 25줄만 보여 드립니다. 전체는 엑셀에서 보세요.</p>':'')
      +'</div>';
  });
  host.innerHTML=h;
}

async function cpSetUW(k,v){
  CPUSER[k]=v;
  try{ await dbSet(CPMORE,CPUSER); }catch(_){}
  clearTimeout(window.__cpT);
  window.__cpT=setTimeout(cpRender,500);
}
function cpReset(){
  CPF.length=0;
  const i=document.getElementById('cpFiles'); if(i)i.value='';
  document.getElementById('cpMsg').style.display='none';
  cpRender();
}
async function cpBoot(){
  try{ CPUSER=(await dbGet(CPMORE))||{}; }catch(_){ CPUSER={}; }
  cpRender();
}

/* ---- 엑셀 쓰기 : 수정본에서 뽑은 틀에 값만 채운다 ----
   서식(테두리 색 포함)·테마·문서속성이 전부 엑셀이 만든 그대로라
   다른 파일로 시트 이동/복사가 정상 동작한다. */

/* 수정본의 서식 번호. 본문은 10칸 블록이고 열마다 쓰는 자리가 정해져 있다. */
const CPOFF=[0,1,2,3,2,2,4,5,6,6,7,8,9];      /* A~M 이 블록 안에서 쓰는 자리 */
const CPS1 =[1,1,1,2,1,1,1,2,1,1,1,3,3];      /* 1행 (합계) */
const CPS2 =[4,5,6,6,6,6,6,6,7,7,6,8,9];      /* 2행 (머리글) */
/* 본문 블록 — 위/아래 테두리 조합마다 다르다 */
const CPB={ plain:10, newTop:20, newTopThinBot:30, contBoth:40, contTop:50,
            lastNew:70, lastCont:83, firstThinBot:93 };

function cpB64(b64){
  const bin=atob(b64), u=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  return u;
}
function cpEsc(s){
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'');
}
function cpL(n){let s='';while(n>0){const m=(n-1)%26;s=String.fromCharCode(65+m)+s;n=(n-m-1)/26;}return s;}
function cpCell(ref,st,v,f,cache){
  if(f!==undefined&&f!==null)
    return '<c r="'+ref+'" s="'+st+'"><f>'+cpEsc(f)+'</f>'
      +(cache===null||cache===undefined||cache===''?'':'<v>'+cache+'</v>')+'</c>';
  if(v===null||v===undefined||v==='')return '<c r="'+ref+'" s="'+st+'"/>';
  if(typeof v==='number'&&isFinite(v))return '<c r="'+ref+'" s="'+st+'"><v>'+v+'</v></c>';
  return '<c r="'+ref+'" s="'+st+'" t="inlineStr"><is><t xml:space="preserve">'+cpEsc(v)+'</t></is></c>';
}

function cpSave(i){
  if(typeof fflate==='undefined')return alert('엑셀 생성기를 불러오지 못했습니다. 새로고침 후 다시 해 주세요.');
  const f=CPF[i], b=cpBuild(f);
  if(!b.rows.length)return alert('만들 줄이 없습니다.');
  const rows=b.rows, first=3, last=first+rows.length-1;

  let sd='<sheetData><row r="1" ht="14.25" customHeight="1" spans="1:13">';
  for(let c=0;c<13;c++){
    const ref=cpL(c+1)+'1';
    sd+=(c===3||c===7)
      ? cpCell(ref,CPS1[c],null,'SUBTOTAL(9,'+cpL(c+1)+'2:'+cpL(c+1)+last+')',c===3?b.bars:rows.length)
      : cpCell(ref,CPS1[c],null);
  }
  sd+='</row><row r="2" ht="14.25" customHeight="1" spans="1:13">';
  for(let c=0;c<13;c++) sd+=cpCell(cpL(c+1)+'2',CPS2[c],CPCOLS[c]);
  sd+='</row>';
  rows.forEach((r,ri)=>{
    const rn=first+ri, nx=rows[ri+1], nextCont=!!(nx&&!nx[13]), isNew=r[13];
    let base;
    if(ri===0)                 base = nextCont?CPB.firstThinBot:CPB.plain;
    else if(ri===rows.length-1)base = isNew?CPB.lastNew:CPB.lastCont;
    else if(isNew)             base = nextCont?CPB.newTopThinBot:CPB.newTop;
    else                       base = nextCont?CPB.contBoth:CPB.contTop;
    sd+='<row r="'+rn+'" ht="14.25" customHeight="1" spans="1:13">';
    for(let c=0;c<13;c++){
      const st=base+CPOFF[c], ref=cpL(c+1)+rn;
      if(c===8)      sd+=cpCell(ref,st,null,'IFERROR(INDEX(단중표!$B:$B,MATCH($B'+rn+',단중표!$A:$A,0)),"")',r[8]);
      else if(c===9) sd+=cpCell(ref,st,null,'IF(I'+rn+'="","",I'+rn+'*G'+rn+'/1000)',r[9]);
      else           sd+=cpCell(ref,st,r[c]);
    }
    sd+='</row>';
  });
  sd+='</sheetData>';

  /* 단중표 — 파일 안에 넣어 두면 외부 파일 없이도 수식이 살아 있다 */
  const uw=[], seen={};
  CPF.forEach(ff=>ff.rows.forEach(rr=>{
    const v=rr[ff.C.MEMBSIZE]; if(v===null||v===undefined||v==='')return;
    const d=String(v).trim(); if(seen[d])return; seen[d]=1; uw.push([d,cpUW(d).v]);
  }));
  Object.keys(CPUW).sort().forEach(k=>{ if(!seen[k]){seen[k]=1;uw.push([k,CPUW[k]]);} });
  Object.keys(CPUSER).forEach(k=>{ if(!seen[k]&&CPUSER[k]!==''){seen[k]=1;uw.push([k,+CPUSER[k]]);} });
  let us='<sheetData><row r="1" ht="14.25" customHeight="1" spans="1:2">'
    +cpCell('A1',CPS2[0],'MEMBSIZE')+cpCell('B1',CPS2[8],'단중(kg/m)')+'</row>';
  uw.forEach((u,k)=>{
    const rn=k+2, bs=(k===uw.length-1)?CPB.lastCont:CPB.contBoth;
    us+='<row r="'+rn+'" ht="14.25" customHeight="1" spans="1:2">'
      +cpCell('A'+rn,bs+CPOFF[0],u[0])+cpCell('B'+rn,bs+CPOFF[8],u[1])+'</row>';
  });
  us+='</sheetData>';

  /* 시트 이름 — 파일명에서 FNx / n절 / 부재종류 를 뽑아 본다 */
  let nm=f.name.replace(/\.xlsx?$/i,'');
  const p1=(nm.match(/FN\d+/i)||[])[0], p2=(nm.match(/\d+\s*절/)||[])[0],
        p3=(nm.match(/H-?BEAM|BOX|PIPE|CHANNEL|ANGLE/i)||[])[0];
  const sheetName=((p1?p1+'_':'')+(p2?p2.replace(/\s/g,'')+'_':'')+(p3?p3.toUpperCase()+'_':'')+'CP')
    .replace(/[\\/?*\[\]:]/g,'_').slice(0,31);

  /* 틀을 풀어 값만 갈아 끼운다 */
  const T=fflate.unzipSync(cpB64(CPTPL));
  const D=new TextDecoder(), E=new TextEncoder();
  let s1=D.decode(T['xl/worksheets/sheet1.xml'])
          .replace('@@DATA@@',sd).replace('@@DIM@@','A1:M'+last);
  T['xl/worksheets/sheet1.xml']=E.encode(s1);
  let wbx=D.decode(T['xl/workbook.xml'])
    .replace('@@SHEETS@@','<sheets><sheet name="'+cpEsc(sheetName)+'" sheetId="1" r:id="rId1"/>'
      +'<sheet name="단중표" sheetId="2" r:id="rId900"/></sheets>')
    .replace('@@NAMES@@','<definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">'
      +'\''+cpEsc(sheetName)+'\'!$2:$2</definedName></definedNames>');
  T['xl/workbook.xml']=E.encode(wbx);
  T['xl/worksheets/sheet2.xml']=E.encode(
     '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    +'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    +'<dimension ref="A1:B'+(uw.length+1)+'"/>'
    +'<sheetViews><sheetView workbookViewId="0">'
     +'<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
     +'<selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>'
    +'<sheetFormatPr defaultRowHeight="16.5"/>'
    +'<cols><col min="1" max="1" width="25.75" customWidth="1"/>'
          +'<col min="2" max="2" width="14.125" customWidth="1"/></cols>'
    +us+'<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>');

  const bytes=fflate.zipSync(T,{level:6});
  const url=URL.createObjectURL(new Blob([bytes],
    {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const a=document.createElement('a');
  a.href=url; a.download=f.name.replace(/\.xlsx?$/i,'')+'_가공일보용.xlsx';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
