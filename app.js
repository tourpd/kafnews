// KAF뉴스 — 기사는 data/articles.json, 영상은 data/videos.json 에서 읽는다
const CATS={policy:["농정·정책","#1f4e5f"],support:["지원사업","#7a4a1e"],weather:["날씨·재해","#2c4a7c"],livestock:["축산","#8a2f2a"],fishery:["수산·어촌","#12606b"],forest:["산림","#2f6b3a"],tech:["재배기술","#3d6b2f"],machine:["농자재·농기계","#4a4a52"]};
const EXTRA={voice:"현장의 목소리",comments:"댓글 여론",video:"영상뉴스",my:"나의 신문"};
const WHO={farm:"농민의 목소리",livestock:"축산인의 목소리",fishery:"어민의 목소리"};
let Q=[];
let A=[],V=[],AD=[],CM=[];
const KAKAO="https://pf.kakao.com/_tySHxj/chat";
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const cn=c=>c==="notice"?"알림":(CATS[c]||["뉴스"])[0], cc=c=>(CATS[c]||["","#3a4a44"])[1];
const live=a=>!a.deadline||a.deadline>=today();
const vlive=v=>!v.until||v.until>=today();
const adsOf=slot=>AD.filter(x=>x.slot===slot&&(!x.until||x.until>=today()));
const adBox=x=>`<a class="adbox" href="${esc(x.url)}" target="_blank" rel="sponsored noopener"><span class="adtag">광고</span>${x.img?`<img src="${esc(x.img)}" alt="${esc(x.name)}" loading="lazy">`:""}<span class="adb">${esc(x.brand)}</span><strong>${esc(x.name)}</strong><span class="adc">${esc(x.copy)}</span>${x.price?`<span class="adp">${esc(x.price)}</span>`:""}<span class="adgo">${esc(x.cta||"자세히 보기")} ›</span></a>`;
const adBand=x=>`<a class="adband" href="${esc(x.url)}" target="_blank" rel="sponsored noopener"><span class="adtag">광고</span>${x.img?`<img src="${esc(x.img)}" alt="${esc(x.name)}" loading="lazy">`:""}<span class="adbt"><span class="adb">${esc(x.brand)}</span><strong>${esc(x.name)}</strong><span class="adc">${esc(x.copy)}</span></span>${x.price?`<span class="adp">${esc(x.price)}</span>`:""}<span class="adgo">${esc(x.cta||"자세히 보기")} ›</span></a>`;
const fmt=d=>{const p=d.split("-");return p[0]+"."+p[1]+"."+p[2]};
const yurl=(id,kind)=>kind==="shorts"?"https://www.youtube.com/shorts/"+id:"https://www.youtube.com/watch?v="+id;
// 사진: 유튜브 썸네일을 시도하고, 막힌 곳에서는 색 칸으로 남는다
const ph=(color,label,vid,play,card)=>`<span class="ph${play?" play":""}" style="--c1:${color}">${vid?`<img src="https://i.ytimg.com/vi/${vid}/mqdefault.jpg" alt="" loading="lazy" onerror="this.remove()">`:card?`<img src="${card.startsWith("img/")?card:"img/"+card+".png"}" alt="" loading="lazy" onerror="this.remove()">`:""}<span>${label||""}</span></span>`;
const pf=a=>a.photo&&a.photo.file?a.photo.file:null;
const aph=(a,l)=>ph(cc(a.cat),l||cn(a.cat),pf(a)?null:a.video,!!(a.video&&pf(a)),pf(a)||(a.video?null:(a.cat==="notice"?a.id:"img/d/"+a.cat+".jpg")));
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
  <section class="tip"><div class="box-h">기사 제보</div><p>현장에서 겪은 일, 피해, 제도의 불편을 알려 주십시오.</p><p class="tel">010-8216-1253 · 010-8556-1010</p><a class="kbtn" href="${KAKAO}" target="_blank" rel="noopener">카카오톡으로 제보하기</a><a class="btn solid" href="#voice">영상 제보 방법 보기</a></section>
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
    <div class="heads">${heads.map(a=>alink(a,`<span class="kick">${cn(a.cat)}${a.sponsored?` · <em class="spn">제품 소개</em>`:""}</span><h3 class="t">${esc(a.title)}</h3><p>${esc(a.lead)}</p>`)).join("")}${adsOf("side").slice(0,1).map(adBox).join("")}</div>
    ${side()}
  </div>
  ${adsOf("band").slice(0,1).map(adBand).join("")}
  <div class="secs">${secs}</div>
  ${commentsHome()}
  <section class="voice"><div class="sec-h"><h2>현장의 목소리</h2><a href="${KAKAO}" target="_blank" rel="noopener">카카오톡으로 제보하기 ›</a></div>
    <p class="voice-lead">농민·축산인·어민이 직접 찍어 보낸 현장을 그대로 전하고, 담당 기관에 묻고, 답을 받아 다시 알립니다.</p>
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
    <p class="crumb"><a href="#${a.cat}">${cn(a.cat)}</a>${a.sponsored?` <span class="spn">제품 소개 · ${esc(a.sponsored)}</span>`:""}</p>
    <h1>${esc(a.title)}</h1>
    <div class="by meta"><span>KAF뉴스</span><span>입력 ${fmt(a.date)}</span>${a.deadline?`<span class="${live(a)?"dl-on":"dl-off"}">${live(a)?"마감 "+fmt(a.deadline):"마감된 사업입니다"}</span>`:""}</div>
    <div class="txt">
      <p class="sub">${esc(a.lead)}</p>
      ${a.video?`<div class="vembed${a.videoKind==="shorts"?" tall":""}"><iframe src="https://www.youtube-nocookie.com/embed/${a.video}" title="${esc(a.title)} 영상" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div><p class="vcap"><a class="t" href="${yurl(a.video,a.videoKind)}">한국농수산TV 유튜브에서 보기 ›</a></p>`:(pf(a)?`<figure class="afig"><img src="${pf(a)}" alt="${esc(a.title)}" onerror="this.onerror=null;this.src='img/d/${a.cat}.jpg';this.nextElementSibling.textContent='KAF뉴스 자료 이미지'"><figcaption>사진 ${esc(a.photo.credit||"")}</figcaption></figure>`:`<figure class="afig"><img src="img/${a.id}.png" alt="${esc(a.fig||a.title)}" onerror="this.parentNode.remove()"><figcaption>그림 KAF뉴스</figcaption></figure>`)}
      ${(a.body||[]).map(p=>`<p>${esc(p)}</p>`).join("")}
      ${a.sponsored?"":adsOf("article").slice(0,1).map(adBand).join("")}
      ${src?`<div class="srcbox"><b>근거 자료</b><ul>${src}</ul></div>`:""}
      <div class="share"><button class="k" data-share="${a.id}">이 기사 보내기</button><button data-copy="${a.id}">주소 복사</button></div>
    </div></article>${side()}</div>`;
}
/* 댓글 여론 — 농수축산·임업 분야에서 그날 댓글이 가장 많이 몰린 유튜브 영상과 댓글 흐름. 데이터는 data/comments.json */
const CMF={farm:"농업",livestock:"축산",fishery:"수산",forest:"임업"};
const cmLive=l=>l.filter(x=>x&&x.video&&x.video.id&&x.date).sort((a,b)=>a.date<b.date?1:-1);
const num=n=>Number(n||0).toLocaleString("ko-KR");
function cmCard(x,full){
  const v=x.video,f=CMF[x.field]||"농수축산";
  const iss=(x.issues||[]).map(i=>`<li>${esc(i)}</li>`).join("");
  const top=(x.top||[]).slice(0,3).map(t=>`<li>“${esc(t.text)}”${t.likes?` <small>공감 ${num(t.likes)}</small>`:""}</li>`).join("");
  const st=x.stance||null;
  return `<article class="cm">
    <p class="kick">${f} · ${fmt(x.date)} 기준</p>
    <h3 class="t"><a href="https://www.youtube.com/watch?v=${esc(v.id)}" target="_blank" rel="noopener">${esc(v.title)}</a></h3>
    <p class="meta">${esc(v.channel||"")} · 댓글 ${num(v.comments)}개${v.delta?` (하루 새 ${num(v.delta)}개 늘어남)`:""} · 조회 ${num(v.views)}회</p>
    ${x.summary?`<p>${esc(x.summary)}</p>`:""}
    ${full&&st?`<div class="cm-st">${[["찬성·공감","agree"],["반대·비판","disagree"],["분노","anger"],["불안·걱정","worry"]].filter(k=>st[k[1]]!=null).map(k=>`<span><b>${esc(st[k[1]])}%</b>${k[0]}</span>`).join("")}</div>`:""}
    ${iss?`<p class="cm-h">댓글이 가장 많이 말한 것</p><ol class="cm-l">${iss}</ol>`:""}
    ${full&&top?`<p class="cm-h">공감을 많이 받은 댓글</p><ul class="cm-q">${top}</ul>`:""}
    ${x.meaning?`<p class="cm-m"><b>여론의 뜻</b> ${esc(x.meaning)}</p>`:""}
    ${full&&x.kaf?`<p class="vcap"><a class="t" href="${esc(x.kaf)}">KAF뉴스 관련 기사 보기 ›</a></p>`:""}
  </article>`;
}
function commentsPage(){
  const L=cmLive(CM);
  return `<h1 class="page-h">댓글 여론</h1>
  <p class="voice-lead" style="margin-top:14px">농업·축산·수산·임업 분야에서 그날 댓글이 가장 많이 몰린 유튜브 영상을 찾아, 댓글이 무엇을 말하는지 정리합니다. 농어민과 축산인이 어떤 일에 반응하는지 기사보다 먼저 보여 주는 지표입니다.</p>
  ${L.length?L.slice(0,12).map(x=>cmCard(x,true)).join(""):`<p class="empty">댓글 여론 집계를 준비하고 있습니다. 첫 집계가 나오면 이곳에 실립니다.</p>`}
  <div class="note" style="margin-top:22px"><b>읽는 법</b> 유튜브에 댓글을 남긴 사람들의 반응이며 농어민 전체의 의견이 아닙니다. 영상 시청자층에 따라 한쪽으로 쏠릴 수 있습니다. 광고성·도배 댓글은 뺐고, 댓글 작성자의 이름은 싣지 않습니다. 특정인을 겨냥한 비방은 싣지 않습니다.</div>`;
}
function commentsHome(){
  const L=cmLive(CM).slice(0,3);if(!L.length)return "";
  return `<section class="voice cm-home"><div class="sec-h"><h2>오늘의 댓글 여론</h2><a href="#comments">더 보기 ›</a></div>
    <p class="voice-lead">농수축산·임업 영상 가운데 댓글이 가장 많이 몰린 곳의 반응을 정리했습니다.</p>${L.map(x=>cmCard(x,false)).join("")}</section>`;
}
function voicePage(who){
  const v=vsec("voice").filter(x=>!who||(x.who||"farm")===who);
  const q=Q.filter(x=>!who||x.who===who);
  const days=d=>Math.max(0,Math.round((new Date(today())-new Date(d))/864e5));
  const tabs=`<div class="wtabs"><a href="#voice" class="${!who?"on":""}">전체</a>${Object.keys(WHO).map(k=>`<a href="#voice-${k}" class="${who===k?"on":""}">${WHO[k]}</a>`).join("")}</div>`;
  const qa=q.length?`<ul class="qa">${q.map(x=>`<li><span class="qs ${x.answered?"ok":"wait"}">${x.answered?"답변 받음":"질의 "+days(x.asked)+"일째"}</span><span><b>${esc(x.title)}</b><small>${esc(WHO[x.who]||"")} · ${esc(x.region||"")} · ${esc(x.agency||"")} · 질의 ${fmt(x.asked)}${x.answered?" · 답변 "+fmt(x.answered):""}</small>${x.note?`<small>${esc(x.note)}</small>`:""}</span></li>`).join("")}</ul>`:`<p class="empty sm">아직 기관에 보낸 질의가 없습니다. 첫 제보를 기다립니다.</p>`;
  return `<h1 class="page-h">현장의 목소리</h1>
  <p class="voice-lead" style="margin-top:14px">정책은 서울에서 만들어지지만 결과는 밭과 축사와 바다에서 나타납니다. 농민·축산인·어민이 직접 찍어 보낸 현장을 그대로 전하고, 담당 기관에 묻고, 답을 받아 다시 알립니다.</p>
  ${tabs}
  <div class="rep">
    <div class="rep-how"><h2>제보하는 법 — 휴대폰으로 1분</h2>
      <ol><li><b>가로로</b> 들고 찍습니다.</li><li><b>얼굴 먼저</b> 보이고 "어디에서 무엇을 하는 누구"인지 말합니다.</li><li><b>무슨 일</b>인지 현장을 보여 주며 말합니다.</li><li><b>언제부터, 얼마나</b>인지 아는 만큼 말합니다.</li><li><b>바라는 것</b> 한 가지를 말합니다.</li></ol>
      <p class="note">병해충이나 가축 질병이 의심되면 영상보다 신고가 먼저입니다. 의심 식물·가축은 만지지 말고 시·군 농업기술센터(식물)나 가축전염병 신고 전화 1588-9060·1588-4060(가축)으로 알려 주십시오. 배 위에서는 안전이 먼저이며 조업 중에는 찍지 마십시오.</p></div>
    <div class="rep-send"><h2>보내는 곳</h2>
      <a class="kbtn" href="${KAKAO}" target="_blank" rel="noopener">카카오톡으로 제보하기</a><p>카카오톡에서 채널 <b>한국농수산TV</b>(검색 아이디 tourpd)를 찾아 채팅으로 보내셔도 됩니다. 영상과 함께 <b>지역, 품목(작물·축종·어종), 이름</b>을 적어 주십시오.</p><p>전화·문자 010-8216-1253 · 010-8556-1010 · 이메일 tourpd70@gmail.com</p>
      <p class="agree">보내 주신 영상은 KAF뉴스와 한국농수산TV에서 보도에 쓰입니다. 얼굴과 이름을 가리길 원하면 함께 적어 주십시오. 특정 업체나 사람을 지목한 제보는 상대의 답을 들은 뒤 보도합니다.</p></div>
  </div>
  <div class="sec-h" style="margin-top:34px"><h2>답을 받아 드립니다</h2></div>
  <p class="meta" style="margin-bottom:8px">제보를 바탕으로 KAF뉴스가 담당 기관에 보낸 질의와 답변 현황입니다.</p>${qa}
  <div class="sec-h" style="margin-top:34px"><h2>현장 영상</h2></div>
  ${v.length?`<div class="vgrid">${v.map(vcard).join("")}</div>`:`<p class="empty sm">${who?esc(WHO[who])+" 영상을 기다립니다. 첫 제보의 주인공이 되어 주십시오.":"영상을 준비하고 있습니다."}</p>`}`;
}
function videoPage(){
  const blk=(t,s)=>{const l=vsec(s);return l.length?`<div class="sec-h" style="margin-top:28px"><h2>${t}</h2></div><div class="vgrid">${l.map(vcard).join("")}</div>`:""};
  return `<h1 class="page-h">영상뉴스</h1>${blk("뉴스","news")}${blk("쇼츠뉴스","shorts")}${blk("재배 강의","lecture")}<p class="note" style="margin-top:20px">영상은 한국농수산TV 유튜브 채널(@tourpd)에서 재생됩니다.</p>`;
}
const row=(k,v)=>`<tr><th>${k}</th><td>${v}</td></tr>`;
const DOCS={
about:["회사소개",`<p>KAF뉴스는 주식회사 한국농수산티브이가 발행하는 농어업 전문 인터넷신문입니다. 유튜브 채널 한국농수산TV가 농업 현장에서 쌓아 온 취재를 글 기사로 전합니다.</p>
<table><tbody>${row("제호","KAF뉴스")}${row("발행 법인","주식회사 한국농수산티브이")}${row("발행인·편집인","조세환")}${row("발행소","충청남도 홍성군 홍성읍 내포로251번길 45")}${row("보도 분야","농정·정책, 지원사업, 재배기술, 날씨·재해, 축산, 수산·어촌, 산림")}${row("보도 원칙","지원사업과 제도 기사는 정부·지방정부의 발표와 공고 원문을 근거로 씁니다. 마감이 지난 사업은 첫 화면에 싣지 않습니다. 농산물 가격 전망과 판매 시기 조언은 다루지 않습니다.")}</tbody></table>`],
app:["KAF뉴스 홈 화면에 추가하기",`<p><img src="/icons/icon-192.png" alt="KAF뉴스 아이콘" style="width:72px;height:72px;border-radius:14px;float:right;margin:0 0 10px 14px">휴대폰 바탕화면에 KAF뉴스 아이콘을 만들어 두면, 앱처럼 한 번 눌러 바로 오늘 농수산 뉴스를 볼 수 있습니다. 돈도 들지 않고 따로 설치할 것도 없습니다.</p>
<h3>갤럭시 — 삼성 인터넷</h3><ol class="ah-steps"><li>kafnews.co.kr 을 엽니다</li><li>화면 아래 <b>≡ (메뉴)</b>를 누릅니다</li><li><b>현재 페이지 추가 → 홈 화면</b>을 누르고 <b>추가</b></li></ol>
<h3>갤럭시 — 크롬</h3><ol class="ah-steps"><li>kafnews.co.kr 을 엽니다</li><li>오른쪽 위 <b>⋮</b>를 누릅니다</li><li><b>홈 화면에 추가</b>(또는 <b>앱 설치</b>) → <b>추가</b></li></ol>
<h3>아이폰 — 사파리</h3><ol class="ah-steps"><li>kafnews.co.kr 을 엽니다</li><li>아래쪽 <b>공유 버튼(네모에 위 화살표)</b>을 누릅니다</li><li><b>홈 화면에 추가</b> → 오른쪽 위 <b>추가</b></li></ol>
<p>화면 맨 위 초록 띠의 <b>[홈 화면에 추가]</b> 단추가 보이면 그것만 누르셔도 됩니다.</p>`],
report:["기사제보 · 광고·제휴 문의",`<p>농어업 현장의 일, 피해, 제도에서 겪은 불편을 알려 주십시오. 제보자의 신원은 본인 동의 없이 밝히지 않습니다.</p>
<table><tbody>${row("카카오톡","<a class=\"t\" href=\""+KAKAO+"\" target=\"_blank\" rel=\"noopener\" style=\"color:var(--brand);text-decoration:underline\">채널 한국농수산TV로 사진·영상 보내기</a>")}${row("전화","010-8216-1253 · 010-8556-1010")}${row("이메일","tourpd70@gmail.com")}${row("보내실 내용","언제·어디서·무슨 일인지, 연락받을 번호, 사진이나 영상")}${row("영상 제보","<a class=\"t\" href=\"#voice\" style=\"color:var(--brand);text-decoration:underline\">현장의 목소리 — 1분 촬영법과 보내는 곳 보기</a>")}${row("광고·제휴","회사명, 담당자 연락처, 제안 내용을 이메일로 보내 주십시오.")}</tbody></table>`],
youth:["청소년보호정책",`<p>KAF뉴스는 청소년이 유해한 정보에 노출되지 않도록 「정보통신망 이용촉진 및 정보보호 등에 관한 법률」과 「청소년 보호법」에 따라 청소년보호정책을 시행합니다.</p>
<h3>1. 유해 정보 차단</h3><p>청소년에게 해로운 기사·광고·댓글이 실리지 않도록 게재 전에 확인하고, 발견하면 바로 내립니다.</p>
<h3>2. 신고와 처리</h3><p>유해하다고 판단되는 내용을 아래 책임자에게 알려 주시면 확인 뒤 조치하고 결과를 알려 드립니다.</p>
<h3>3. 청소년보호책임자</h3><table><tbody>${row("책임자","조세환 (발행인)")}${row("카카오톡","<a class=\"t\" href=\""+KAKAO+"\" target=\"_blank\" rel=\"noopener\" style=\"color:var(--brand);text-decoration:underline\">채널 한국농수산TV로 사진·영상 보내기</a>")}${row("전화","010-8216-1253 · 010-8556-1010")}${row("이메일","tourpd70@gmail.com")}</tbody></table>
<p class="note">등록 신청 전에 법정 문구와 맞는지 다시 확인해야 하는 초안입니다.</p>`],
privacy:["개인정보처리방침",`<p>KAF뉴스는 어떤 기사가 많이 읽히는지 알기 위해 구글 애널리틱스로 방문 통계(본 화면, 들어온 경로, 기기 종류)를 모읍니다. 이름이나 연락처는 여기에 들어가지 않습니다.</p><p>KAF뉴스는 기사제보와 문의에 답하는 데 필요한 정보(이름, 연락처, 제보 내용)만 받습니다. 받은 정보는 답변과 취재 확인에만 쓰고, 목적을 이루면 지체 없이 지웁니다.</p><table><tbody>${row("개인정보 보호책임자","조세환")}${row("문의","tourpd70@gmail.com · 010-8216-1253 · 010-8556-1010")}</tbody></table><p class="note">회원가입·댓글 기능을 붙이면 항목을 다시 써야 하는 초안입니다.</p>`],
ethics:["윤리강령",`<p>KAF뉴스는 사실을 확인한 뒤 보도합니다. 근거는 공문과 공고 원문에서 찾고, 틀린 내용은 바로잡아 알립니다.</p><p>협찬·광고가 들어간 콘텐츠는 기사와 구분해 표시합니다. 취재원에게서 금품이나 부당한 편의를 받지 않습니다.</p><p>농어민의 사생활과 명예를 존중하고, 제보자의 신원을 보호합니다.</p>`]
};

const PAPERS={all:"종합판",farm:"농업판",livestock:"축산판",fishery:"수산판"};
const CROPS=["딸기","배추","무","사과","배","양파","마늘","벼"];
function myCrops(){try{const v=JSON.parse(localStorage.getItem("kaf_crops")||"[]");if(Array.isArray(v))return v.filter(c=>CROPS.includes(c))}catch(_){}return []}
function myCats(){try{const v=JSON.parse(localStorage.getItem("kaf_my")||"null");if(Array.isArray(v)&&v.length)return v.filter(c=>CATS[c])}catch(_){}return null}
function myPage(){
  const pick=myCats(),on=pick||Object.keys(CATS);
  const cr=myCrops(),hit=a=>(a.crops||[]).some(c=>cr.includes(c));
  const L=A.filter(a=>live(a)&&on.includes(a.cat)&&(!cr.length||!(a.crops||[]).length||hit(a))).sort((x,y)=>(hit(y)?1:0)-(hit(x)?1:0)).slice(0,10);
  const d=new Date(),day=`${d.getFullYear()}년 ${d.getMonth()+1}월 ${d.getDate()}일 ${"일월화수목금토"[d.getDay()]}요일`;
  const lead=L[0],rest=L.slice(1);
  const dls=L.filter(a=>a.deadline).sort((x,y)=>x.deadline<y.deadline?-1:1).slice(0,5);
  return `<section class="my-set"><h1 class="page-h">나의 신문</h1>
    <p>받아 보고 싶은 분야를 고르십시오. 고른 분야의 기사만 모아 매일 한 장짜리 신문으로 보여 드립니다. 고른 내용은 이 기기에만 저장됩니다.</p>
    <div class="my-cats">${Object.keys(CATS).map(c=>`<label><input type="checkbox" data-mycat="${c}" ${on.includes(c)?"checked":""}> ${cn(c)}</label>`).join("")}</div>
    <p style="margin-top:14px">기르는 작물을 고르면 그 작물 기사를 맨 앞에 싣고, 다른 작물만 다룬 기사는 뺍니다. 고르지 않으면 모두 싣습니다.</p>
    <div class="my-cats">${CROPS.map(c=>`<label><input type="checkbox" data-mycrop="${c}" ${cr.includes(c)?"checked":""}> ${c}</label>`).join("")}</div>
    <div class="share"><button class="k" data-myprint>내 신문 PDF로 저장·인쇄</button></div>
    <h2 class="my-h">지면으로 받기</h2>
    <p>매일 아침 새로 찍는 지면(PDF)입니다. 주소가 늘 같아서 한 번 저장해 두면 날마다 새 신문이 열립니다.</p>
    <div class="my-pdf">${Object.keys(PAPERS).map(k=>`<a href="paper/latest-${k}.pdf">${PAPERS[k]} 지면</a>`).join("")}</div>
  </section>
  <article class="paper">
    <header class="p-mast"><b>KAF<i>뉴스</i></b><span>나의 신문 · ${day}${cr.length?" · "+cr.join("·"):""}</span></header>
    ${lead?`<div class="p-lead"><p class="kick">${cn(lead.cat)}</p><h2><a href="#a-${lead.id}">${esc(lead.title)}</a></h2><p class="sub">${esc(lead.lead)}</p><div class="p-cols">${(lead.body||[]).map(p=>`<p>${esc(p)}</p>`).join("")}</div></div>`:`<p class="empty">고른 분야에 새 기사가 없습니다. 분야를 더 골라 보십시오.</p>`}
    <div class="p-rest">
      ${dls.length?`<div class="p-dl"><b>놓치면 안 되는 마감</b>${dls.map(a=>`<div>${esc(a.deadlineLabel||a.title)}<span>${fmt(a.deadline)}까지</span></div>`).join("")}</div>`:""}
      ${rest.map(a=>`<div class="p-it"><p class="kick">${cn(a.cat)}</p><h3><a href="#a-${a.id}">${esc(a.title)}</a></h3><p class="ld">${esc(a.lead)}</p>${(a.body||[]).slice(0,2).map(p=>`<p>${esc(p)}</p>`).join("")}</div>`).join("")}
    </div>
    <footer class="p-foot">kafnews.co.kr · 현장 제보는 <a href="${KAKAO}" target="_blank" rel="noopener">카카오톡 채널 한국농수산TV</a></footer>
  </article>`;
}
document.addEventListener("change",e=>{
  if(!e.target.matches("[data-mycat],[data-mycrop]"))return;
  const v=[...document.querySelectorAll("[data-mycat]:checked")].map(x=>x.dataset.mycat);
  const c=[...document.querySelectorAll("[data-mycrop]:checked")].map(x=>x.dataset.mycrop);
  try{localStorage.setItem("kaf_my",JSON.stringify(v));localStorage.setItem("kaf_crops",JSON.stringify(c))}catch(_){}
  try{if(window.gtag)gtag("event","my_pick",{cats:v.join(","),crops:c.join(",")})}catch(_){}
  const y=window.scrollY;route();window.scrollTo(0,y);
});
document.addEventListener("click",e=>{if(e.target.closest("[data-myprint]"))window.print()});
const doc=k=>`<h1 class="page-h">${DOCS[k][0]}</h1><div class="doc">${DOCS[k][1]}</div>`;

/* 기사 검색 — 주소는 #search/검색어. 제목·요약·본문·분야·작물·근거 기관에서 찾는다 */
const SCHIPS=["폭설","구제역","직불금","청년농","양식","농작물 보험","딸기"];
const norm=s=>String(s||"").toLowerCase().replace(/\s+/g," ");
const terms=q=>norm(q).split(" ").filter(Boolean).slice(0,6);
const hl=(s,t)=>{let h=esc(s);t.forEach(w=>{const k=esc(w).replace(/[.*+?^${}()|[\]\\]/g,"\\$&");h=h.replace(new RegExp(k,"gi"),m=>`<mark>${m}</mark>`)});return h};
function searchHits(q){
  const t=terms(q);if(!t.length)return {t,arts:[],vids:[]};
  const arts=A.map(a=>{
    const ti=norm(a.title),le=norm(a.lead),all=[ti,le,norm((a.body||[]).join(" ")),norm(cn(a.cat)),norm((a.crops||[]).join(" ")),norm((a.src||[]).map(s=>s.name).join(" ")),norm(a.deadlineLabel)].join(" ");
    if(!t.every(w=>all.includes(w)))return null;
    const sc=t.reduce((n,w)=>n+(ti.includes(w)?10:0)+(le.includes(w)?3:0),0)+(live(a)?2:0);
    return {a,sc}}).filter(Boolean).sort((x,y)=>y.sc-x.sc||(x.a.date<y.a.date?1:-1)).map(x=>x.a);
  const vids=V.filter(v=>t.every(w=>norm(v.title).includes(w)));
  return {t,arts,vids};
}
function searchList(q){
  const {t,arts,vids}=searchHits(q);
  if(!t.length)return `<p class="scount">찾을 낱말을 넣어 주십시오. 예: 폭설, 구제역, 직불금, 딸기</p>`;
  if(!arts.length&&!vids.length)return `<p class="scount">「${esc(q)}」 기사를 찾지 못했습니다. 낱말을 줄이거나 다른 말로 찾아 보십시오.</p>`;
  return `<p class="scount">「${esc(q)}」 기사 ${arts.length}건${vids.length?` · 영상 ${vids.length}건`:""}</p>
    ${arts.length?`<div class="list">${arts.slice(0,50).map(a=>alink(a,`${aph(a)}<span><span class="kick">${cn(a.cat)}${live(a)?"":" · 마감"}</span><h3 class="t">${hl(a.title,t)}</h3><p>${hl(a.lead,t)}</p><span class="meta">${fmt(a.date)}</span></span>`)).join("")}</div>`:""}
    ${vids.length?`<div class="sec-h" style="margin-top:28px"><h2>영상</h2></div><ul class="svlist">${vids.slice(0,20).map(v=>`<li><a class="t" href="${yurl(v.id,v.kind)}">${hl(v.title,t)}</a></li>`).join("")}</ul>`:""}`;
}
function searchPage(q){
  return `<div class="cols"><section><h1 class="page-h">기사 검색</h1>
    <form class="sform" role="search" data-sform><input type="search" name="q" value="${esc(q)}" placeholder="작물, 지역, 사업 이름으로 찾기" aria-label="검색어" autocomplete="off" enterkeyhint="search"><button>찾기</button></form>
    <div class="schips">${SCHIPS.map(s=>`<a href="#search/${encodeURIComponent(s)}">${s}</a>`).join("")}</div>
    <div id="sres">${q?searchList(q):""}</div>
  </section>${side()}</div>`;
}
let sT=0;
document.addEventListener("input",e=>{
  if(!e.target.matches("[data-sform] input"))return;
  clearTimeout(sT);sT=setTimeout(()=>{const q=e.target.value.trim();
    document.getElementById("sres").innerHTML=q?searchList(q):"";
    history.replaceState(null,"","#search"+(q?"/"+encodeURIComponent(q):""))},200);
});
document.addEventListener("submit",e=>{
  if(!e.target.matches("[data-sform]"))return;e.preventDefault();
  const i=e.target.querySelector("input"),q=i.value.trim();i.blur();
  document.getElementById("sres").innerHTML=q?searchList(q):"";
  history.replaceState(null,"","#search"+(q?"/"+encodeURIComponent(q):""));
  try{if(window.gtag&&q)gtag("event","search",{search_term:q})}catch(_){}
});

const PID=(location.pathname.match(/\/a\/([\w-]+)\.html$/)||[])[1];
const aurl=id=>"https://kafnews.co.kr/a/"+id+".html";
document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-share],[data-copy]");if(!b)return;
  const id=b.dataset.share||b.dataset.copy,a=A.find(x=>x.id===id);if(!a)return;
  if(b.dataset.share&&navigator.share){try{await navigator.share({title:a.title,text:a.title,url:aurl(id)})}catch(_){}return}
  try{await navigator.clipboard.writeText(aurl(id));b.textContent="주소를 복사했습니다"}catch(_){prompt("주소를 길게 눌러 복사하십시오",aurl(id))}
});
const gnb=document.getElementById("gnb"),view=document.getElementById("view");
function route(){
  const h=PID&&!location.hash?"a-"+PID:(location.hash||"#home").slice(1);
  let html,on="home";
  const a=h.startsWith("a-")?A.find(x=>x.id===h.slice(2)):null;
  if(PID&&!location.hash&&!a)return;
  if(a){html=art(a);on=a.cat}
  else if(CATS[h]){html=cat(h);on=h}
  else if(h==="voice"||(h.startsWith("voice-")&&WHO[h.slice(6)])){html=voicePage(h.slice(6)||null);on="voice"}
  else if(h==="comments"){html=commentsPage();on="comments"}
  else if(h==="video"){html=videoPage();on=h}
  else if(h==="my"){html=myPage();on=h}
  else if(h==="search"||h.startsWith("search/")){let q="";try{q=decodeURIComponent(h.slice(7))}catch(_){q=h.slice(7)}html=searchPage(q);on="search"}
  else if(DOCS[h]){html=doc(h);on=""}
  else html=home();
  view.innerHTML=html;
  document.title=a?a.title+" - KAF뉴스":"KAF뉴스";
  gnb.innerHTML=`<a href="#home" class="${on==="home"?"on":""}">전체</a>`+Object.keys(CATS).map(c=>`<a href="#${c}" class="${on===c?"on":""}">${cn(c)}</a>`).join("")+Object.keys(EXTRA).map(c=>`<a href="#${c}" class="${on===c?"on":""}${c==="voice"?" hl":""}">${EXTRA[c]}</a>`).join("")+`<a href="/global.html" lang="en" title="Global partnership — English, 中文, 日本語, 한국어">Global</a>`;
  document.querySelectorAll(".tabbar a").forEach(x=>x.classList.toggle("on",x.dataset.t===(on||h)));
  window.scrollTo(0,0);
  if(on==="search"){const i=view.querySelector("[data-sform] input");if(i&&!i.value)i.focus()}
}
const d=new Date();
document.getElementById("today").textContent=`${d.getFullYear()}년 ${d.getMonth()+1}월 ${d.getDate()}일 ${"일월화수목금토"[d.getDay()]}요일`;
const tk=document.getElementById("tick");let ti=0;
let BR=[];
/* 속보 띠: YTN으로 내보내지 않는다. KAF뉴스가 다시 쓴 속보 기사만 띠에 올리고 우리 기사로 연결한다 */
function tick(){const tb=document.querySelector(".tick b");const seen=new Set();
  const B=BR.filter(x=>x.live&&x.article).map(x=>A.find(a=>a.id===x.article)).filter(a=>a&&!seen.has(a.id)&&seen.add(a.id)).slice(0,5);
  const L=[...B.map(a=>({br:1,a})),...A.filter(a=>live(a)&&!seen.has(a.id)).slice(0,6).map(a=>({a}))];if(!L.length)return;const it=L[ti%L.length];ti++;
  tb.textContent=it.br?"속보":"최신";tb.className=it.br?"br":"";tk.textContent=it.a.title;tk.href="#a-"+it.a.id;tk.removeAttribute("target");tk.removeAttribute("rel")}
async function boot(){
  view.innerHTML=`<p class="empty">기사를 불러오는 중입니다.</p>`;
  try{[A,V]=await Promise.all([fetch("data/articles.json",{cache:"no-cache"}).then(r=>r.json()),fetch("data/videos.json",{cache:"no-cache"}).then(r=>r.json())])}
  catch(e){view.innerHTML=`<p class="empty">기사를 불러오지 못했습니다. 화면을 새로 고쳐 주십시오.</p>`;return}
  A.sort((x,y)=>x.date<y.date?1:x.date>y.date?-1:(y.top?1:0)-(x.top?1:0));
  try{AD=await fetch("data/ads.json",{cache:"no-cache"}).then(r=>r.json())}catch(e){AD=[]}
  try{BR=await fetch("data/breaking.json",{cache:"no-cache"}).then(r=>r.json())}catch(e){BR=[]}
  try{CM=await fetch("data/comments.json",{cache:"no-cache"}).then(r=>r.json());if(!Array.isArray(CM))CM=[]}catch(e){CM=[]}
  try{Q=await fetch("data/voices.json",{cache:"no-cache"}).then(r=>r.json())}catch(e){Q=[]}
  window.addEventListener("hashchange",route);route();tick();
  if(!matchMedia("(prefers-reduced-motion: reduce)").matches)setInterval(tick,4000);
}
boot();

/* 홈 화면에 추가 — 안드로이드는 바로 설치 창, 아이폰·설치 창이 안 뜨는 폰은 #app 안내 화면 */
(()=>{let dp=null;const bar=document.getElementById("addhome");if(!bar)return;
 if("serviceWorker" in navigator)navigator.serviceWorker.register("/sw.js").catch(()=>{});
 const app=matchMedia("(display-mode: standalone)").matches||navigator.standalone;
 let no=false;try{no=localStorage.getItem("kafAddHome")==="no"}catch(e){}
 const mob=/Android|iPhone|iPad|SamsungBrowser/i.test(navigator.userAgent);
 if(!app&&!no&&mob)bar.style.display="flex";
 addEventListener("beforeinstallprompt",e=>{e.preventDefault();dp=e;if(!app&&!no)bar.style.display="flex"});
 document.getElementById("ahbtn").onclick=async()=>{if(dp){dp.prompt();await dp.userChoice;dp=null;bar.style.display="none"}else location.hash="#app"};
 document.getElementById("ahx").onclick=()=>{bar.style.display="none";try{localStorage.setItem("kafAddHome","no")}catch(e){}};
 addEventListener("appinstalled",()=>bar.style.display="none");})();
