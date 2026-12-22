/* ===== 소부재 발주 양식 전용 엑셀 작성기 =====
   사용자가 준 '소부재_발주_양식.xlsx' 의 서식(글꼴·채움·테두리·열너비·행높이·표시형식)을
   그대로 재현한다. SheetJS 0.18.5 커뮤니티판은 셀 서식을 쓰지 못하므로
   fflate 로 xlsx(OOXML) 를 직접 만든다. */

function fxE(s){return String(s)
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
  .replace(/"/g,'&quot;').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'');}

function fxL(n){let s='';while(n>0){const m=(n-1)%26;s=String.fromCharCode(65+m)+s;n=(n-m-1)/26;}return s;}

/* 원본 양식에서 추출한 서식 그대로 */
const FX_STYLES=
'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
+'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
+'<numFmts count="2">'
 +'<numFmt numFmtId="176" formatCode="#,##0_);[Red]\\(#,##0\\)"/>'
 +'<numFmt numFmtId="177" formatCode="#,##0.0_);[Red]\\(#,##0.0\\)"/>'
+'</numFmts>'
+'<fonts count="2">'
 +'<font><sz val="11"/><color theme="1"/><name val="\uB9D1\uC740 \uACE0\uB515"/><family val="2"/><charset val="129"/><scheme val="minor"/></font>'
 +'<font><b/><sz val="11"/><color theme="1"/><name val="\uB9D1\uC740 \uACE0\uB515"/><family val="3"/><charset val="129"/><scheme val="minor"/></font>'
+'</fonts>'
+'<fills count="3">'
 +'<fill><patternFill patternType="none"/></fill>'
 +'<fill><patternFill patternType="gray125"/></fill>'
 +'<fill><patternFill patternType="solid"><fgColor theme="0" tint="-4.9989318521683403E-2"/><bgColor indexed="64"/></patternFill></fill>'
+'</fills>'
+'<borders count="5">'
 +'<border><left/><right/><top/><bottom/><diagonal/></border>'
 +'<border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border>'
 +'<border><left style="thin"><color auto="1"/></left><right style="medium"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border>'
 +'<border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="medium"><color auto="1"/></bottom><diagonal/></border>'
 +'<border><left style="thin"><color auto="1"/></left><right style="medium"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="medium"><color auto="1"/></bottom><diagonal/></border>'
+'</borders>'
+'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
+'<cellXfs count="13">'
 +'<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
 /* 1~4 머리글 */
 +'<xf numFmtId="0"   fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
 +'<xf numFmtId="176" fontId="1" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
 +'<xf numFmtId="177" fontId="1" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
 +'<xf numFmtId="177" fontId="1" fillId="2" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
 /* 5~8 본문 */
 +'<xf numFmtId="0"   fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
 +'<xf numFmtId="176" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
 +'<xf numFmtId="177" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
 +'<xf numFmtId="177" fontId="0" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
 /* 9~12 합계행 */
 +'<xf numFmtId="0"   fontId="1" fillId="2" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
 +'<xf numFmtId="176" fontId="1" fillId="2" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
 +'<xf numFmtId="177" fontId="1" fillId="2" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
 +'<xf numFmtId="177" fontId="1" fillId="2" borderId="4" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
+'</cellXfs>'
+'<cellStyles count="1"><cellStyle name="\uD45C\uC900" xfId="0" builtinId="0"/></cellStyles>'+XLSTYLE_TAIL+'</styleSheet>';

/* 열별 서식 인덱스 : A B C D | E F G H I | J | K */
const FX_HEAD =[1,1,1,1, 2,2,2,2,2, 3, 4];
const FX_BODY =[5,5,5,5, 6,6,6,6,6, 7, 8];
const FX_TOTAL=[9,9,9,9, 10,10,10,10,10, 11, 12];
const FX_WIDTH=[9,10.6,10.9,14.5,5.6,6.6,9.2,8.5,11.8,13.1,8.5];
/* 글자가 잘리면 발주처가 부재번호를 못 읽으므로 내용에 맞춰 넓힌다.
   원본 양식 너비가 최소값, 아래 값이 최대값 (0 = 양식 너비 고정) */
const FX_GROW=[0,32,32,30,0,0,0,0,0,0,0];

/* 한글·한자는 영문 두 칸 폭으로 센다 */
function fxW(v){
  const s=String(v??''); let n=0;
  for(let i=0;i<s.length;i++) n += (s.charCodeAt(i)>0x2E7F)?2:1;
  return n;
}
function fxWidths(rows){
  return FX_WIDTH.map((w,c)=>{
    if(!FX_GROW[c])return w;
    let mx=fxW(FX_COLS[c]);
    for(let i=0;i<rows.length;i++){const n=fxW(rows[i][c]); if(n>mx)mx=n;}
    return Math.min(FX_GROW[c], Math.max(w, Math.round((mx+2.4)*10)/10));
  });
}
const FX_COLS =['NO','ASSM-MK','MARK','DESCRIPTION','THK','WIDE','LENGTH','MATL','TOTALQTY','WEIGHT(Kg)','PAINT'];

function fxCell(ref,st,v,isF){
  if(isF)   return '<c r="'+ref+'" s="'+st+'"><f>'+fxE(v)+'</f></c>';
  if(v===''||v===null||v===undefined) return '<c r="'+ref+'" s="'+st+'"/>';
  if(typeof v==='number'&&isFinite(v)) return '<c r="'+ref+'" s="'+st+'"><v>'+v+'</v></c>';
  return '<c r="'+ref+'" s="'+st+'" t="inlineStr"><is><t xml:space="preserve">'+fxE(v)+'</t></is></c>';
}

/* rows : [[11개 값], ...]  — 머리글은 3행, 본문 4행부터, 합계는 마지막 행 */
function fxSheetXml(rows){
  const n=rows.length, first=4, last=first+n-1, tot=last+1;
  let cols='<cols>';
  fxWidths(rows).forEach((w,i)=>{cols+='<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>';});
  cols+='</cols>';

  let sd='<sheetData>';
  /* 1~2행 : 양식과 동일하게 비워 둔다 */
  sd+='<row r="3" ht="30" customHeight="1" spans="1:11">';
  FX_COLS.forEach((h,i)=>{sd+=fxCell(fxL(i+1)+'3',FX_HEAD[i],h);});
  sd+='</row>';
  rows.forEach((r,ri)=>{
    const rn=first+ri;
    sd+='<row r="'+rn+'" ht="18" customHeight="1" spans="1:11">';
    for(let c=0;c<11;c++) sd+=fxCell(fxL(c+1)+rn,FX_BODY[c],r[c]);
    sd+='</row>';
  });
  sd+='<row r="'+tot+'" ht="30" customHeight="1" spans="1:11">';
  for(let c=0;c<11;c++){
    const ref=fxL(c+1)+tot;
    /* I(총수량)·J(총중량) 만 합계 — 원본 양식과 동일 */
    if(n>0&&(c===8||c===9))
      sd+=fxCell(ref,FX_TOTAL[c],'SUM('+fxL(c+1)+first+':'+fxL(c+1)+last+')',true);
    else sd+=fxCell(ref,FX_TOTAL[c],'');
  }
  sd+='</row></sheetData>';

  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
   +'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
   +'<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
   +'<dimension ref="A3:K'+tot+'"/>'
   +'<sheetViews><sheetView tabSelected="1" workbookViewId="0">'
    +'<pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/>'
    +'<selection pane="bottomLeft" activeCell="A4" sqref="A4"/></sheetView></sheetViews>'
   +'<sheetFormatPr defaultRowHeight="16.5"/>'
   +cols+sd
   +'<pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>'
   +'<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>'
   +'</worksheet>';
}

/* 수정본 양식의 서식 번호 (A~K) */
const FXS_HEAD=[1,1,1,1,2,2,2,2,2,3,4];     /* 3행 머리글 */
const FXS_R1  =[7,7,7,7,8,8,8,8,8,9,10];    /* 4행 첫 본문 */
const FXS_ROW =[13,13,13,13,14,14,14,14,14,15,16]; /* 그 아래 본문 */
const FXS_TOT =[17,17,17,17,18,18,18,18,18,18,19]; /* 합계 */

function fxSave(rows,fname){
  if(typeof fflate==='undefined'){ alert('엑셀 생성기(fflate)를 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.'); return false; }
  const n=rows.length, first=4, last=first+n-1, tot=last+1;
  const W=fxWidths(rows);
  const cel=(ref,st,v,f,cache)=>{
    if(f!==undefined&&f!==null)
      return '<c r="'+ref+'" s="'+st+'"><f>'+fxE(f)+'</f>'
        +(cache===null||cache===undefined||cache===''?'':'<v>'+cache+'</v>')+'</c>';
    if(v===null||v===undefined||v==='')return '<c r="'+ref+'" s="'+st+'"/>';
    if(typeof v==='number'&&isFinite(v))return '<c r="'+ref+'" s="'+st+'"><v>'+v+'</v></c>';
    return '<c r="'+ref+'" s="'+st+'" t="inlineStr"><is><t xml:space="preserve">'+fxE(v)+'</t></is></c>';
  };
  let sd='<sheetData><row r="3" ht="30" customHeight="1" spans="1:11">';
  FX_COLS.forEach((h,i)=>{ sd+=cel(fxL(i+1)+'3',FXS_HEAD[i],h); });
  sd+='</row>';
  rows.forEach((r,ri)=>{
    const rn=first+ri, S=ri===0?FXS_R1:FXS_ROW;
    sd+='<row r="'+rn+'" ht="18" customHeight="1" spans="1:11">';
    for(let c=0;c<11;c++) sd+=cel(fxL(c+1)+rn,S[c],r[c]);
    sd+='</row>';
  });
  let sq=0,sw=0;
  rows.forEach(r=>{ sq+=(typeof r[8]==='number'?r[8]:0); sw+=(typeof r[9]==='number'?r[9]:0); });
  sd+='<row r="'+tot+'" ht="30" customHeight="1" spans="1:11">';
  for(let c=0;c<11;c++){
    const ref=fxL(c+1)+tot;
    sd+=(n>0&&(c===8||c===9))
      ? cel(ref,FXS_TOT[c],null,'SUM('+fxL(c+1)+first+':'+fxL(c+1)+last+')',c===8?sq:Math.round(sw*10)/10)
      : cel(ref,FXS_TOT[c],null);
  }
  sd+='</row></sheetData>';

  let cols='<cols>';
  W.forEach((w,i)=>{cols+='<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>';});
  cols+='</cols>';

  const bin=atob(FXTPL), u=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  const T=fflate.unzipSync(u), D=new TextDecoder(), E=new TextEncoder();
  let s1=D.decode(T['xl/worksheets/sheet1.xml'])
          .replace('@@DATA@@',sd).replace('@@DIM@@','A3:K'+tot);
  s1=s1.replace(/<cols>.*?<\/cols>/,cols);
  if(s1.indexOf('<cols>')<0) s1=s1.replace('@@NOCOLS@@','');
  T['xl/worksheets/sheet1.xml']=E.encode(s1);
  const NM='소부재 발주양식';
  let wbx=D.decode(T['xl/workbook.xml'])
    .replace('@@SHEETS@@','<sheets><sheet name="'+NM+'" sheetId="1" r:id="rId1"/></sheets>')
    .replace('@@NAMES@@','<definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">'
      +'\''+NM+'\'!$3:$3</definedName></definedNames>');
  T['xl/workbook.xml']=E.encode(wbx);

  const bytes=fflate.zipSync(T,{level:6});
  const url=URL.createObjectURL(new Blob([bytes],
    {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const a=document.createElement('a');
  a.href=url;a.download=fname;document.body.appendChild(a);a.click();
  document.body.removeChild(a);setTimeout(()=>URL.revokeObjectURL(url),1500);
  return true;
}
