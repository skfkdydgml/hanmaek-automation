/* ===================================================================
   전역 선언 — 조항 38: 최상단 일괄 선언 (TDZ ReferenceError 재발 방지)
   =================================================================== */
const DATA={}, VIEW={}, SORT={}, AGG={};
const LOC={}, CHK={};
const SHIP={};                       /* allBackup 호환용 빈 보관함 */
const PROJECTS={ main:{title:'한맥 부재관리', no:'', note:''} };
const C={
  no:['NO','NO.','번호','순번','SEQ'],
  floor:['FLOOR','층','FL'],
  mark:['MARK','부재번호','부재 NO','PARTNO','PART NO','PART MARK','품번','MEMBER','MEMBER NO','부재'],
  assm:['ASSM-MK','ASSMMK','조립번호','ASSY','ASSYMK','ASSEMBLY','ASS_MK','ASSMARK','조립 MK'],
  main:['MAIN','주부재'],
  item:['ITEM','품목','구분'],
  km:['KM'],
  desc:['DESCRIPTION','규격','MEMBER SIZE','SIZE','품명','SECTION','형강규격'],
  thk:['THK','두께'],
  wide:['WIDE','WIDTH','폭'],
  len:['LENGTH','길이','길이(mm)','LEN','절단길이'],
  qty:['TOTALQTY','QTY','수량','수량(EA)','QTY(EA)','EA','개수','T/QTY'],
  unit:['UNIT','단위'],
  netwgt:['NET_WEIGHT','NETWEIGHT','NET WEIGHT','단중','UNIT WEIGHT','UNITWEIGHT'],
  netpaint:['NET_PAINT','NETPAINT','NET PAINT','단위도장면적'],
  wgt:['WEIGHT(Kg)','WEIGHT','중량','T/Weight(kg)','TWEIGHT','총중량','총중량,KG','중량(kg)','중량(ton)','WGT'],
  paint:['PAINT','도장','AREA','도장면적'],
  matl:['MATL','재질','MATERIAL','MAT'],
  rmk:['REMARK','비고','NOTE','REMARKS'],
  hold:['HOLD','보류'],
  finish:['FINISH'],
  grid:['GRID','GRID_1','구간'],
  elev:['ELEVATION','ELEV','EL'],
  rev:['REV. COMMENT','REVCOMMENT','REV DATE','REVDATE','REV']
};
/* 장소 4분류 — 가공 공정은 물리적으로 같은 제작장에서 이뤄지므로 제작장에 포함 */
const STATUS={
  '제작장':['절단','개선가공','홀작업','가공완료','취부','용접','용접완료','제작완료'],
  '도장장':['쇼트 전','쇼트완료','하도 전','하도완료','중도완료','상도 전','상도완료'],
  '포장장':['상도 후 포장 전','포장 중','포장완료','서프라이스 체결 전','서프라이스 체결 완료'],
  '기타'  :['자재입고','불출대기','불출완료','출하대기','상차 중','상차완료','보류','재작업']
};
const STATUS_ALL=[].concat(...Object.values(STATUS));
const LCOLS=['날짜','위치','상태','세부위치','조립번호','바코드','품명','규격','길이','재질','수량','단중','중량','구간','진행현황','비고'];

/* 도면 / BOM 비교 상태 */
const DWGF={A:null,B:null};          /* 추출된 도면 텍스트 */
let DWGCMP=null;                     /* 도면 비교 결과 */
let TXTD=null;                       /* 텍스트화 결과 */
const BDF={A:null,B:null};           /* 파싱된 BOM */
let BDCMP=null;                      /* BOM 비교 결과 */
/* 재발행 때마다 바뀌어 설계 변경을 가리는 관리용 열 */
const ADMINRE=/^(NO|FLOOR|UNIT)$|REV|PHASE|BASIC\s*NAME|HOLD|FINISH|DATE|COMMENT|발행|개정|차수/i;
const BDSKIP=new Set();              /* 사용자가 비교에서 뺀 열 */
function cut(s,n){ s=String(s==null?'':s); n=n||70; return s.length>n?s.slice(0,n)+'…':s; }

/* 사진 / 바코드 / OCR */
const PHOTOS=[];                     /* {name,url,bar,ocr,dup} */
let OCRW=null;                       /* tesseract worker */
let DWGENG=null;                     /* libredwg 인스턴스 */
let DWGENG_TRIED=false;
let DWGENG_ERR='';

/* 부재번호 자동 판별.
   현장 번호 체계는 FN3-11500-aSF006, FN3-1MTS-11500-B029, N3-K-HR001,
   FD4-6B016, B4MC004 처럼 하이픈이 0~3개로 제각각이라 느슨하게 받는다. */
const MARKRE=/^[A-Z][A-Z0-9]{0,7}(?:-[A-Z0-9]{1,10}){0,3}$/;
const MARKNOT=/^(?:SCALE|DETAIL|SECTION|VIEW|NOTE|TYP|EA|QTY|MARK|REV|SHEET|DWG|NO|PL|EL|GL|FL|THK|MIN|MAX|TOTAL|SUM|DATE|NAME|SIZE|UNIT|KG|MM|TON)$/;
function looksMark(s){
  const t=String(s||'').toUpperCase().trim();
  if(t.length<4||t.length>40)return false;
  if(!/[0-9]/.test(t))return false;          /* 숫자가 하나도 없으면 번호가 아니다 */
  if(!/[A-Z]/.test(t))return false;          /* 순수 숫자는 치수다 */
  if(MARKNOT.test(t))return false;
  return MARKRE.test(t);
}

/* 문서(HTML) 가 있는 폴더 기준으로 주소를 만든다.
   스크립트를 여러 파일로 쪼개 올리면 import('./x.js') 는 "그 스크립트" 폴더에서 찾으므로,
   해독기 파일을 엉뚱한 곳에서 찾게 된다. 늘 HTML 옆을 보게 못 박는다. */
function docURL(p){ try{ return new URL(p,document.baseURI).href; }catch(e){ return p; } }
