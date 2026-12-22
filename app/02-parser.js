
/* ===================================================================
   표 파일 공통 해석기
   ───────────────────────────────────────────────────────────────────
   현장 파일은 1행이 제목이고 머리글이 2~4행에 있는 경우가 흔하다.
   또 부재번호 열 이름이 MARK 가 아니라 'NO.' 인 양식도 있다.
   그래서 머리글 행을 점수로 찾아내고, 열 이름 후보를 넓게 잡는다.
   그래도 못 찾으면 사용자가 직접 열을 지정할 수 있게 한다.
   =================================================================== */
function normHead(s){ return String(s==null?'':s).toUpperCase().replace(/[\s_().,\-·:]/g,''); }

/* 알려진 열 이름이면 어느 항목인지 돌려준다 */
function whichCol(name){
  const n=normHead(name);
  if(!n)return null;
  for(const k in C){
    if(C[k].some(c=>normHead(c)===n))return k;
  }
  return null;
}

/* 머리글로 가장 그럴듯한 행 고르기 */
function detectHeader(aoa){
  let best=0, bestScore=-1e9;
  const lim=Math.min(aoa.length,25);
  for(let i=0;i<lim;i++){
    const cells=(aoa[i]||[]).map(c=>String(c==null?'':c).trim());
    const filled=cells.filter(c=>c!=='');
    if(filled.length<2)continue;
    const uniq=new Set(filled.map(c=>c.toUpperCase())).size;
    const known=filled.filter(c=>whichCol(c)).length;
    const numeric=filled.filter(c=>/^-?[\d,. ]+$/.test(c)).length;
    const longish=filled.filter(c=>c.length>28).length;
    /* 아는 이름이 많을수록·칸이 많고 서로 다를수록 머리글답다.
       숫자 칸이 많거나 문장처럼 길면 데이터 행이다. 위쪽 행을 살짝 우대한다. */
    const score=known*12 + filled.length*1.2 + uniq - numeric*5 - longish*4 - i*0.4;
    if(score>bestScore){bestScore=score;best=i;}
  }
  return best;
}

/* 머리글 행 기준으로 객체 배열 만들기 */
function aoaToRows(aoa,h){
  const raw=(aoa[h]||[]).map((c,i)=>{
    const s=String(c==null?'':c).trim();
    return s||('빈열'+(i+1));
  });
  const seen={}, cols=raw.map(n=>{ seen[n]=(seen[n]||0)+1; return seen[n]>1?n+' ('+seen[n]+')':n; });
  const rows=[];
  for(let i=h+1;i<aoa.length;i++){
    const r=aoa[i]||[]; const o={}; let any=false;
    for(let j=0;j<cols.length;j++){
      const v=String(r[j]==null?'':r[j]).trim();
      o[cols[j]]=v; if(v)any=true;
    }
    if(any){ o.__row=i; rows.push(o); }   /* __row = 원본 시트의 행 번호(0부터) */
  }
  return {rows:rows,cols:cols};
}

/* 파일 → 시트 목록 (바이트 서명으로 형식 판별, CP949 자동 변환) */
function readBook(buf){
  const isZip=buf[0]===0x50&&buf[1]===0x4B;
  const isOle=buf[0]===0xD0&&buf[1]===0xCF&&buf[2]===0x11&&buf[3]===0xE0;
  if(isZip||isOle)
    return {wb:XLSX.read(buf,{type:'array'}), mode:isZip?'정상 Excel(xlsx)':'정상 Excel(xls)'};
  let txt;
  try{txt=new TextDecoder('euc-kr',{fatal:false}).decode(buf);}
  catch(e){txt=new TextDecoder('utf-8').decode(buf);}
  if((txt.match(/\uFFFD/g)||[]).length>txt.length*0.02)txt=new TextDecoder('utf-8').decode(buf);
  const l0=txt.split('\n')[0];
  const sep=(l0.split('\t').length>l0.split(',').length)?'\t':',';
  return {wb:XLSX.read(txt,{type:'string',FS:sep}),
          mode:'텍스트형 파일('+(sep==='\t'?'탭구분':'쉼표구분')+', CP949 자동변환)'};
}

/* 시트 하나를 해석 — sheetName / headerRow 를 주면 그대로 쓰고, 없으면 자동 */
function parseSheet(buf,opt){
  opt=opt||{};
  const bk=readBook(buf);
  const wb=bk.wb;
  const sheets=wb.SheetNames;
  const sn=(opt.sheet&&sheets.includes(opt.sheet))?opt.sheet:sheets[0];
  const aoa=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,defval:'',raw:false,blankrows:true});
  if(!aoa.length)throw new Error('시트 「'+sn+'」 에 내용이 없습니다.');
  const h=(opt.headerRow>=0)?opt.headerRow:detectHeader(aoa);
  const t=aoaToRows(aoa,h);
  if(!t.rows.length)throw new Error('머리글 '+(h+1)+'행 아래에 데이터가 없습니다.');
  return {rows:t.rows, cols:t.cols, sheets:sheets, sheet:sn,
          headerRow:h, mode:bk.mode, totalRows:aoa.length, aoa:aoa};
}

/* 열 자동 연결 — 후보 목록 순서대로 먼저 맞는 것을 쓴다 */
function autoMap(cols){
  const m={};
  const take=(k,cands)=>{
    for(const c of cands){
      const hit=cols.find(x=>normHead(x)===normHead(c));
      if(hit){m[k]=hit;return;}
    }
    m[k]=null;
  };
  for(const k in C)take(k,C[k]);
  /* 부재번호가 전혀 없으면 'NO.' 류를 부재번호로 쓴다 (ASS_LOCATION 양식) */
  if(!m.mark&&!m.assm&&m.no){
    const vals=null;
    m.mark=m.no; m.markFromNo=true;
  }
  return m;
}

/* ---- 열 연결 수정 UI ----
   자동 인식이 틀렸거나 못 찾았을 때 사용자가 직접 고르게 한다. */
const MAPSLOTS=[['mark','부재번호'],['assm','조립번호'],['desc','규격'],['thk','THK'],
                ['wide','WIDE'],['len','길이'],['qty','수량'],['wgt','중량'],
                ['matl','재질'],['rmk','비고']];
function mapUI(hostId,st,onChange){
  const host=document.getElementById(hostId); if(!host)return;
  const d=st.d;
  host.style.display='block';
  const opt=(cur)=>'<option value=""'+(cur?'':' selected')+'>— 없음 —</option>'
    +d.cols.map(c=>'<option'+(c===cur?' selected':'')+'>'+clean(c)+'</option>').join('');
  const sheetSel=d.sheets.length>1
    ? '<label class="mapf"><span>시트</span><select data-mk="__sheet">'
      +d.sheets.map(x=>'<option'+(x===d.sheet?' selected':'')+'>'+clean(x)+'</option>').join('')
      +'</select></label>' : '';
  const miss=!st.map.mark&&!st.map.assm;
  /* 자동 인식은 대개 맞으므로 요약만 보여주고, 고칠 때만 펼친다 */
  const chips=[['mark','부재번호'],['assm','조립번호'],['desc','규격'],['qty','수량'],['wgt','중량']]
    .filter(([k])=>st.map[k])
    .map(([k,l])=>'<span class="sm-pair"><i>'+l+'</i>'+clean(st.map[k])+'</span>').join('');
  host.innerHTML=
     '<div class="cmap-head">'
    +'<div class="cmap-sum'+(miss?' miss':'')+'">'
      +(miss?'부재번호로 쓸 열이 정해지지 않았습니다'
            :'<span class="sm-pair"><i>머리글</i>'+(d.headerRow+1)+'행</span>'+chips)
    +'</div>'
    +'<button type="button" class="cmap-toggle" data-mk="__open">'+(miss?'열 고르기':'열 연결 고치기')+'</button>'
    +'</div>'
    +'<div class="cmap-body'+(miss?'':' folded')+'">'
    +sheetSel
    +'<label class="mapf"><span>머리글 행</span><input type="number" min="1" max="30" '
      +'value="'+(d.headerRow+1)+'" data-mk="__hdr" style="width:74px"></label>'
    +MAPSLOTS.map(([k,lbl])=>
       '<label class="mapf'+((k==='mark'||k==='assm')&&miss?' miss':'')+'">'
       +'<span>'+lbl+'</span><select data-mk="'+k+'">'+opt(st.map[k])+'</select></label>').join('')
    +'</div>'
    +(st.map.markFromNo?'<div class="cmap-note">MARK 열이 없어 <strong>'+clean(st.map.mark)
       +'</strong> 열을 부재번호로 쓰고 있습니다.</div>':'');
  const body=host.querySelector('.cmap-body');
  host.querySelector('[data-mk="__open"]').addEventListener('click',e=>{
    body.classList.toggle('folded');
    e.target.textContent=body.classList.contains('folded')?'열 연결 고치기':'접기';
  });
  host.querySelectorAll('[data-mk]').forEach(el=>{
    if(el.dataset.mk==='__open')return;
    el.addEventListener('change',()=>{
      const k=el.dataset.mk;
      if(k==='__sheet'||k==='__hdr'){
        const sl=host.querySelector('[data-mk="__sheet"]');
        onChange({sheet:sl?sl.value:d.sheet,
                  headerRow:Number(host.querySelector('[data-mk="__hdr"]').value)-1});
      }else{
        st.map[k]=el.value||null;
        if(k==='mark')st.map.markFromNo=false;
        onChange(null);
      }
    });
  });
}

/* 원본서식 출력용 — 값을 손대지 않는다.
   * 나 - 같은 표기는 원본의 일부이므로 그대로 두고,
   깔끔한 숫자만 숫자형으로 바꿔 엑셀에서 합계가 잡히게 한다. */
function asIs(v){
  const s=String(v==null?'':v).trim();
  if(s==='')return '';
  if(/^[-+]?[0-9,]*\.?[0-9]+$/.test(s)){
    const n=Number(s.replace(/,/g,''));
    if(!isNaN(n))return n;
  }
  return s;
}
