// KAF뉴스 — 기사는 data/articles.json, 영상은 data/videos.json 에서 읽는다
const CATS={policy:["농정·정책","#1f4e5f"],support:["지원사업","#7a4a1e"],weather:["날씨·재해","#2c4a7c"],livestock:["축산","#8a2f2a"],fishery:["수산·어촌","#12606b"],forest:["산림","#2f6b3a"],tech:["재배기술","#3d6b2f"]};
const EXTRA={voice:"농민의 목소리",video:"영상뉴스"};
let A=[],V=[];
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const cn=c=>(CATS[c]||["뉴스"])[0], cc=c=>(CATS[c]||["","#3a4a44"])[1];
const live=a=>!a.deadline||a.deadline>=today();
const vlive=v=>!v.until||v.until>=today();
const fmt=d=>{const p=d.split("-");return p[0]+"."+p[1]+"."+p[2]};
const yurl=(id,kind)=>kind==="shorts"?"https://www.youtube.com/shorts/"+id:"https://www.youtube.com/watch?v="+id;
// 사진: 유튜브 썸네일을 시도하고, 막힌 곳에서는 색 칸으로 남는다
const ph=(color,label,vid,play)=>`<span class="ph${play?" play":""}" style="--c1:${color}">${vid?`<img src="https://i.ytimg.com/vi/${vid}/mqdefault.jpg" alt="" loading="lazy" onerror="this.remove()">`:""}<span>${label||""}</span></span>`;
const aph=(a,l)=>ph(cc(a.cat),l||cn(a.cat),a.video);
const alink=(a,inner)=>`<a href="#a-${a.id}">${inner}</a>`;
const of=c=>A.filter(a=>a.cat===c);
const vcard=v=>`<a href="${yurl(v.id,v.kind)}">${ph("#1c5a44",v.kind==="shorts"?"쇼츠":"영상",v.id,true)}<h3 class="t">${esc(v.title)}</h3></a>`;
const vsec=s=>V.filter(v=>v.sec===s&&vlive(v));

function side(){
  const dl=A.filter(a=>a.deadline&&live(a)).sort((x,y)=>x.deadline<y.deadline?-1:1);
  const dday=d=>{const n=Math.round((new Date(d)-new Date(today()))/864e5);return n===0?"오늘":"D-"+n};
  return `<aside class="side">
  ${dl.length?`<section class="sec-dl"><div class="box-h">마감 임박</div><ul class="dl">${dl.map(a=>`<li><b>${dday(a.deadline)}</b><a class="t" href="#a-${a.id}">${esc(a.deadlineLabel||a.title)}<small>${fmt(a.deadline)}까지</small></a></li>`).join("")}</ul></section>`:""}
  <section class="sec-latest"><div class="box-h">최신 기사</div><ol class="rank">${A.filter(live).slice(0,6).map(a=>`<li><a class="t" href="#a-${a.id}">${esc(a.title)}</a></li>`).join("")}</ol></section>
  <section class="tip"><div class="box-h">기사 제보</div><p>현장에서 겪은 일, 피해, 제도의 불편을 알려 주십시오.</p><p class="tel">010-8216-1253</p><a class="btn solid" href="#report">제보 방법 보기</a></section>
  </aside>`;
}
function home(){
  const L=A.filter(live);
  if(!L.length)return `<p class="empty">기사를 준비하고 있습니다.</p>`;
  const h=L.find(a=>a.top)||L[0],rest=L.filter(a=>a!==h),subs=rest.slice(0,2),heads=rest.slice(2,6);
  const secs=Object.keys(CATS).map(c=>{
    const l=of(c).filter(live);
    if(c==="tech"){const lv=vsec("lecture").slice(0,4);if(!lv.length)return "";
      return `<section class="sec"><div class="sec-h"><h2>${cn(c)}</h2><a href="#tech">더보기 ›</a></div><a class="lead" href="${yurl(lv[0].id,lv[0].kind)}">${ph(cc(c),"영상 강의",lv[0].id,true)}<h3 class="t">${esc(lv[0].title)}</h3></a><ul>${lv.slice(1).map(v=>`<li><a class="t" href="${yurl(v.id,v.kind)}">${esc(v.title)}</a></li>`).join("")}</ul></section>`}
    if(!l.length)return "";
    return `<section class="sec"><div class="sec-h"><h2>${cn(c)}</h2><a href="#${c}">더보기 ›</a></div>
      <a class="lead" href="#a-${l[0].id}">${aph(l[0])}<h3 class="t">${esc(l[0].title)}</h3><p class="meta">${esc(l[0].lead)}</p></a>
      ${l.length>1?`<ul>${l.slice(1,4).map(a=>`<li><a class="t" href="#a-${a.id}">${esc(a.title)}</a></li>`).join("")}</ul>`:""}</section>`}).join("");
  const voice=vsec("voice"),news=vsec("news"),shorts=vsec("shorts");
  return `<div class="top">
    <article class="hero"><a href="#a-${h.id}">${aph(h)}<h2 class="t">${esc(h.title)}</h2><p>${esc(h.lead)}</p></a>
      <div class="subs">${subs.map(a=>alink(a,`${aph(a)}<h3 class="t">${esc(a.title)}</h3>`)).join("")}</div></article>
    <div class="heads">${heads.map(a=>alink(a,`<span class="kick">${cn(a.cat)}</span><h3 class="t">${esc(a.title)}</h3><p>${esc(a.lead)}</p>`)).join("")}</div>
    ${side()}
  </div>
  <div class="secs">${secs}</div>
  <section class="voice"><div class="sec-h"><h2>농민의 목소리</h2><a href="#voice">전체 보기 ›</a></div>
    <p class="voice-lead">책상이 아니라 밭에서 나온 말을 그대로 전합니다. 하고 싶은 말이 있는 농어민은 누구나 제보할 수 있습니다.</p>
    <div class="vod-g">${voice.slice(0,4).map(vcard).join("")}</div></section>
  <section class="vod"><div><div class="sec-h"><h2>KAF 영상 뉴스</h2><a href="#video">전체 보기 ›</a></div>
    <div class="vod-g">${news.slice(0,4).map(vcard).join("")}</div>
    <div class="sec-h sub"><h2>쇼츠뉴스</h2><a href="https://www.youtube.com/@tourpd/shorts">유튜브에서 더 보기 ›</a></div>
    <div class="vod-g six">${shorts.slice(0,6).map(vcard).join("")}</div></div></section>`;
}
function cat(c){
  const l=of(c);
  const vids=c==="tech"?vsec("lecture"):[];
  return `<div class="cols"><section><h1 class="page-h">${cn(c)}</h1>
    ${l.length?`<div class="list">${l.map(a=>alink(a,`${aph(a)}<span><span class="kick">${cn(c)}${live(a)?"":" · 마감"}</span><h3 class="t">${esc(a.title)}</h3><p>${esc(a.lead)}</p><span class="meta">${fmt(a.date)}</span></span>`)).join("")}</div>`:""}
    ${vids.length?`<div class="vgrid">${vids.map(vcard).join("")}</div>`:""}
    ${!l.length&&!vids.length?`<p class="empty">이 분야 기사를 준비하고 있습니다.</p>`:""}
  </section>${side()}</div>`;
}
function art(a){
  const src=(a.src||[]).map(s=>s.url?`<li><a class="t" href="${esc(s.url)}">${esc(s.name)}</a></li>`:`<li>${esc(s.name)}</li>`).join("");
  return `<div class="cols"><article class="art">
    <p class="crumb"><a href="#${a.cat}">${cn(a.cat)}</a></p>
    <h1>${esc(a.title)}</h1>
    <div class="by meta"><span>KAF뉴스</span><span>입력 ${fmt(a.date)}</span>${a.deadline?`<span class="${live(a)?"dl-on":"dl-off"}">${live(a)?"마감 "+fmt(a.deadline):"마감된 사업입니다"}</span>`:""}</div>
    <div class="txt">
      <p class="sub">${esc(a.lead)}</p>
      ${a.video?`<a class="vlink" href="${yurl(a.video,a.videoKind)}">${ph(cc(a.cat),"영상으로 보기",a.video,true)}<span>이 소식을 한국농수산TV 영상으로 보기 ›</span></a>`:""}
      ${(a.body||[]).map(p=>`<p>${esc(p)}</p>`).join("")}
      ${src?`<div class="srcbox"><b>근거 자료</b><ul>${src}</ul></div>`:""}
    </div></article>${side()}</div>`;
}
function voicePage(){
  const v=vsec("voice");
  return `<h1 class="page-h">농민의 목소리</h1><div class="doc"><p>정책은 서울에서 만들어지지만 결과는 밭과 바다에서 나타납니다. KAF뉴스는 농어민이 직접 한 말을 고치지 않고 전합니다. 병해충 피해, 보상 문제, 제도의 빈틈처럼 알려야 할 일이 있으면 연락해 주십시오. 취재해서 영상과 기사로 싣겠습니다.</p>
  <table><tbody><tr><th>제보 전화</th><td>010-8216-1253</td></tr><tr><th>이메일</th><td>tourpd@naver.com</td></tr></tbody></table></div>
  <div class="vgrid" style="margin-top:28px">${v.map(vcard).join("")}</div>`;
}
function videoPage(){
  const blk=(t,s)=>{const l=vsec(s);return l.length?`<div class="sec-h" style="margin-top:28px"><h2>${t}</h2></div><div class="vgrid">${l.map(vcard).join("")}</div>`:""};
  return `<h1 class="page-h">영상뉴스</h1>${blk("뉴스","news")}${blk("쇼츠뉴스","shorts")}${blk("재배 강의","lecture")}<p class="note" style="margin-top:20px">영상은 한국농수산TV 유튜브 채널(@tourpd)에서 재생됩니다.</p>`;
}
const row=(k,v)=>`<tr><th>${k}</th><td>${v}</td></tr>`;
const DOCS={
about:["회사소개",`<p>KAF뉴스는 주식회사 한국농수산티브이가 발행하는 농어업 전문 인터넷신문입니다. 유튜브 채널 한국농수산TV가 농업 현장에서 쌓아 온 취재를 글 기사로 전합니다.</p>
<table><tbody>${row("제호","KAF뉴스")}${row("발행 법인","주식회사 한국농수산티브이")}${row("발행인·편집인","조세환")}${row("발행소","충청남도 홍성군 홍성읍 내포로251번길 45")}${row("보도 분야","농정·정책, 지원사업, 재배기술, 날씨·재해, 축산, 수산·어촌, 산림")}${row("보도 원칙","지원사업과 제도 기사는 정부·지방정부의 발표와 공고 원문을 근거로 씁니다. 마감이 지난 사업은 첫 화면에 싣지 않습니다. 농산물 가격 전망과 판매 시기 조언은 다루지 않습니다.")}</tbody></table>`],
report:["기사제보 · 광고·제휴 문의",`<p>농어업 현장의 일, 피해, 제도에서 겪은 불편을 알려 주십시오. 제보자의 신원은 본인 동의 없이 밝히지 않습니다.</p>
<table><tbody>${row("전화","010-8216-1253")}${row("이메일","tourpd@naver.com")}${row("보내실 내용","언제·어디서·무슨 일인지, 연락받을 번호, 사진이나 영상")}${row("광고·제휴","회사명, 담당자 연락처, 제안 내용을 이메일로 보내 주십시오.")}</tbody></table>`],
youth:["청소년보호정책",`<p>KAF뉴스는 청소년이 유해한 정보에 노출되지 않도록 「정보통신망 이용촉진 및 정보보호 등에 관한 법률」과 「청소년 보호법」에 따라 청소년보호정책을 시행합니다.</p>
<h3>1. 유해 정보 차단</h3><p>청소년에게 해로운 기사·광고·댓글이 실리지 않도록 게재 전에 확인하고, 발견하면 바로 내립니다.</p>
<h3>2. 신고와 처리</h3><p>유해하다고 판단되는 내용을 아래 책임자에게 알려 주시면 확인 뒤 조치하고 결과를 알려 드립니다.</p>
<h3>3. 청소년보호책임자</h3><table><tbody>${row("책임자","조세환 (발행인)")}${row("전화","010-8216-1253")}${row("이메일","tourpd@naver.com")}</tbody></table>
<p class="note">등록 신청 전에 법정 문구와 맞는지 다시 확인해야 하는 초안입니다.</p>`],
privacy:["개인정보처리방침",`<p>KAF뉴스는 기사제보와 문의에 답하는 데 필요한 정보(이름, 연락처, 제보 내용)만 받습니다. 받은 정보는 답변과 취재 확인에만 쓰고, 목적을 이루면 지체 없이 지웁니다.</p><table><tbody>${row("개인정보 보호책임자","조세환")}${row("문의","tourpd@naver.com · 010-8216-1253")}</tbody></table><p class="note">회원가입·댓글 기능을 붙이면 항목을 다시 써야 하는 초안입니다.</p>`],
ethics:["윤리강령",`<p>KAF뉴스는 사실을 확인한 뒤 보도합니다. 근거는 공문과 공고 원문에서 찾고, 틀린 내용은 바로잡아 알립니다.</p><p>협찬·광고가 들어간 콘텐츠는 기사와 구분해 표시합니다. 취재원에게서 금품이나 부당한 편의를 받지 않습니다.</p><p>농어민의 사생활과 명예를 존중하고, 제보자의 신원을 보호합니다.</p>`]
};
const doc=k=>`<h1 class="page-h">${DOCS[k][0]}</h1><div class="doc">${DOCS[k][1]}</div>`;

const gnb=document.getElementById("gnb"),view=document.getElementById("view");
function route(){
  const h=(location.hash||"#home").slice(1);
  let html,on="home";
  const a=h.startsWith("a-")?A.find(x=>x.id===h.slice(2)):null;
  if(a){html=art(a);on=a.cat}
  else if(CATS[h]){html=cat(h);on=h}
  else if(h==="voice"){html=voicePage();on=h}
  else if(h==="video"){html=videoPage();on=h}
  else if(DOCS[h]){html=doc(h);on=""}
  else html=home();
  view.innerHTML=html;
  gnb.innerHTML=`<a href="#home" class="${on==="home"?"on":""}">전체</a>`+Object.keys(CATS).map(c=>`<a href="#${c}" class="${on===c?"on":""}">${cn(c)}</a>`).join("")+Object.keys(EXTRA).map(c=>`<a href="#${c}" class="${on===c?"on":""}${c==="voice"?" hl":""}">${EXTRA[c]}</a>`).join("");
  document.querySelectorAll(".tabbar a").forEach(x=>x.classList.toggle("on",x.dataset.t===(on||h)));
  window.scrollTo(0,0);
}
const d=new Date();
document.getElementById("today").textContent=`${d.getFullYear()}년 ${d.getMonth()+1}월 ${d.getDate()}일 ${"일월화수목금토"[d.getDay()]}요일`;
const tk=document.getElementById("tick");let ti=0;
function tick(){const L=A.filter(live).slice(0,6);if(!L.length)return;const a=L[ti%L.length];tk.textContent=a.title;tk.href="#a-"+a.id;ti++}
async function boot(){
  view.innerHTML=`<p class="empty">기사를 불러오는 중입니다.</p>`;
  try{[A,V]=await Promise.all([fetch("data/articles.json").then(r=>r.json()),fetch("data/videos.json").then(r=>r.json())])}
  catch(e){view.innerHTML=`<p class="empty">기사를 불러오지 못했습니다. 화면을 새로 고쳐 주십시오.</p>`;return}
  A.sort((x,y)=>x.date<y.date?1:x.date>y.date?-1:(y.top?1:0)-(x.top?1:0));
  window.addEventListener("hashchange",route);route();tick();
  if(!matchMedia("(prefers-reduced-motion: reduce)").matches)setInterval(tick,4000);
}
boot();
