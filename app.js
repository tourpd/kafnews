// KAF뉴스 — 기사는 data/articles.json, 영상은 data/videos.json 에서 읽는다
const CATS={policy:["농정·정책","#1f4e5f"],support:["지원사업","#7a4a1e"],weather:["날씨·재해","#2c4a7c"],livestock:["축산","#8a2f2a"],fishery:["수산·어촌","#12606b"],forest:["산림","#2f6b3a"],tech:["재배기술","#3d6b2f"],machine:["농자재·농기계","#4a4a52"]};
const EXTRA={podcast:"🎙️ 라디오·팟캐스트",voice:"현장의 목소리",comments:"댓글 여론",video:"영상뉴스",my:"나의 신문"};
const WHO={farm:"농민의 목소리",livestock:"축산인의 목소리",fishery:"어민의 목소리"};
let Q=[];
let A=[],V=[],AD=[],CM=[],P=[],RG=null,MK=null,PR=null;
let rwCat=null;  // 홈 위젯에서 고른 카테고리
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
const btext=a=>(a.body||[]).filter(p=>typeof p==="string");  // 본문 글 문단만(그림 항목 제외)
const bodyHTML=a=>(a.body||[]).map(p=>typeof p==="string"?`<p>${esc(p)}</p>`:(p&&p.img?`<figure class="bfig"><img src="${esc(p.img)}" alt="${esc(p.alt||p.cap||"")}" loading="lazy" onerror="this.parentNode.remove()">${p.cap?`<figcaption>${esc(p.cap)}</figcaption>`:""}</figure>`:"")).join("");
const yurl=(id,kind)=>kind==="shorts"?"https://www.youtube.com/shorts/"+id:"https://www.youtube.com/watch?v="+id;
// 사진: 유튜브 썸네일을 시도하고, 막힌 곳에서는 색 칸으로 남는다
const ph=(color,label,vid,play,card)=>`<span class="ph${play?" play":""}" style="--c1:${color}">${vid?`<img src="https://i.ytimg.com/vi/${vid}/mqdefault.jpg" alt="" loading="lazy" onerror="this.remove()">`:card?`<img src="${card.startsWith("img/")?card:"img/"+card+".png"}" alt="" loading="lazy" onerror="this.remove()">`:""}<span>${label||""}</span></span>`;
const pf=a=>a.photo&&a.photo.file?a.photo.file:null;
const aph=(a,l)=>ph(cc(a.cat),l||cn(a.cat),pf(a)?null:a.video,!!(a.video&&pf(a)),pf(a)||(a.video?null:(a.cat==="notice"?a.id:"img/d/"+a.cat+".jpg")));
const alink=(a,inner)=>`<a href="#a-${a.id}">${inner}</a>`;
const of=c=>A.filter(a=>a.cat===c);
const vcard=v=>`<a href="${yurl(v.id,v.kind)}">${ph("#1c5a44",v.kind==="shorts"?"쇼츠":"영상",v.id,true)}<h3 class="t">${esc(v.title)}</h3></a>`;
const vsec=s=>V.filter(v=>v.sec===s&&vlive(v));

function side(hideRw){
  return `<aside class="side">
  ${hideRw?"":rankWidget()}
  <section class="sec-latest"><div class="box-h">최신 기사</div><ol class="rank">${A.filter(live).slice(0,6).map(a=>`<li><a class="t" href="#a-${a.id}">${esc(a.title)}</a></li>`).join("")}</ol></section>
  <section class="tip"><div class="box-h">기사 제보</div><p>현장에서 겪은 일, 피해, 제도의 불편을 알려 주십시오.</p><p class="tel">010-8216-1253 · 010-8556-1010</p><a class="kbtn" href="${KAKAO}" target="_blank" rel="noopener">카카오톡으로 제보하기</a><a class="btn solid" href="#voice">영상 제보 방법 보기</a></section>
  </aside>`;
}

/* ── 마감 임박 · 내 시·군 필터 ───────────────────────────────────
   기사 제목·마감 라벨에서 도 이름과 '○○시/군'을 뽑아 칩으로 세운다.
   '내 시·군'은 이용자가 정한 지명(localStorage kaf_dl_sgg)으로 기사 글 전체를 훑어 걸러낸다. */
const DONAMES=["서울","부산","대구","인천","광주","대전","울산","세종","경기","강원","충북","충남","전북","전남","경북","경남","제주"];
const SGGSTOP=["수산","축산","농산","예산","결산","계산","청산","추산","도산","특산","공산","개산","보산","감산","증산","생산"];
const ddayOf=d=>{const n=Math.round((new Date(d)-new Date(today()))/864e5);return n===0?"오늘":"D-"+n};
const dlAll=()=>A.filter(a=>a.deadline&&live(a)).sort((x,y)=>x.deadline<y.deadline?-1:1);
const dlText=a=>[a.deadlineLabel||"",a.title||"",a.lead||""].join(" ");
function dlTags(a){
  const s=(a.deadlineLabel||"")+" "+(a.title||""),out=new Set();
  DONAMES.forEach(d=>{if(s.includes(d))out.add(d)});
  const re=/([가-힣]{2,5})(시|군)(?=[\s·,)\]까지\-]|$)/g;let m,n=0;
  while((m=re.exec(s))&&n<2){const t=m[1]+m[2];if(!SGGSTOP.includes(m[1])&&!out.has(t)){out.add(t);n++}}
  return [...out];
}
function dlMy(){try{return localStorage.getItem("kaf_dl_sgg")||""}catch(_){return ""}}
function dlRank(){try{return localStorage.getItem("kaf_dl_reg")||"전국"}catch(_){return "전국"}}
function dlHit(a,reg){
  if(!reg||reg==="전국")return true;
  const t=dlText(a)+ " " + btext(a).join(" ");
  return t.includes(reg);
}
function dlMoney(a){
  const t=[a.deadlineLabel||"",a.title||"",a.lead||""].join(" ");
  const m=t.match(/(최대\s*)?([\d,]{1,7}(?:\.\d+)?)\s*(억|만)\s*원?/);
  return m?(m[1]?"최대 ":"")+m[2]+m[3]+" 원":null;
}
function dlSection(){
  const dl=dlAll();if(!dl.length)return "";
  const cur=dlRank(),my=dlMy(),tags={};
  dl.forEach(a=>dlTags(a).forEach(t=>{tags[t]=(tags[t]||0)+1}));
  const chips=[];
  chips.push(`<button type="button" class="dlc${cur==="전국"?" on":""}" data-dlreg="전국">전국 <i>${dl.length}</i></button>`);
  if(my)chips.push(`<button type="button" class="dlc my${cur===my?" on":""}" data-dlreg="${esc(my)}">★ ${esc(my)} <i>${dl.filter(a=>dlHit(a,my)).length}</i></button>`);
  DONAMES.forEach(d=>{if(tags[d])chips.push(`<button type="button" class="dlc${cur===d?" on":""}" data-dlreg="${esc(d)}">${d} <i>${tags[d]}</i></button>`)});
  Object.keys(tags).filter(t=>!DONAMES.includes(t)).slice(0,6).forEach(t=>chips.push(`<button type="button" class="dlc${cur===t?" on":""}" data-dlreg="${esc(t)}">${esc(t)} <i>${tags[t]}</i></button>`));
  chips.push(`<button type="button" class="dlc set${my?"":" first"}" data-dlset="1" title="내 시·군 정하기">${my?"⚙ 시·군 변경":"⚙ 내 시·군"}</button>`);
  const list=dl.filter(a=>dlHit(a,cur));
  const tn=dl.filter(a=>ddayOf(a.deadline)==="오늘").length;
  return `<section class="sec-dl" id="dlsec">
    <div class="dl-h"><h3>⏰ 마감 임박</h3><span class="dl-cnt">${tn?`오늘 마감 <b>${tn}</b>건 · `:""}임박 ${dl.length}건</span></div>
    <div class="dl-chips">${chips.join("")}</div>
    ${list.length?`<ol class="dl2">${list.map(a=>{const d=ddayOf(a.deadline),tg=dlTags(a).filter(t=>!DONAMES.includes(t))[0]||dlTags(a)[0]||"",mn=dlMoney(a);
      return `<li><a href="#a-${a.id}"><b class="dl2-d${(d==="오늘"||d==="D-1")?" hot":""}">${d}</b><span class="dl2-b"><span class="dl2-t">${esc(a.deadlineLabel||a.title)}</span><span class="dl2-m">${mn?`<span class="dl2-money" title="기사에 나온 금액">${esc(mn)}</span>`:""}${tg?`<span class="dl2-tag">${esc(tg)}</span>`:""}<span class="dl2-date">${fmt(a.deadline)}</span></span></span><span class="dl2-go">보기 ›</span></a></li>`}).join("")}</ol>`:`<p class="dl-none">${esc(cur)}에 해당하는 마감 사업이 없습니다.</p>`}</section>`;
}
function dlApply(reg){
  try{localStorage.setItem("kaf_dl_reg",reg)}catch(_){}
  document.querySelectorAll(".sec-dl").forEach(el=>{el.outerHTML=dlSection()});
}
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-dlreg],[data-dlset]");if(!b)return;
  if(b.dataset.dlset){
    const cur=dlMy()||"";
    const v=prompt("내 시·군을 적어 주십시오. (예: 청송, 의성, 진도 — '군' 없이 지명만)",cur);
    if(v===null)return;
    const t=v.trim().replace(/\s+/g,"");
    try{t?localStorage.setItem("kaf_dl_sgg",t):localStorage.removeItem("kaf_dl_sgg")}catch(_){}
    dlApply(t||"전국");return;
  }
  dlApply(b.dataset.dlreg);
});

// ── 🎙️ KAF 농수산 라디오·팟캐스트 (data/podcasts.json) ───────────────
const podReady=e=>!!(e&&e.file);
const podDur=s=>{const n=Math.round(+(s||0));return n?(Math.floor(n/60)+"분 "+String(n%60).padStart(2,"0")+"초"):""};
const podFmt=s=>{s=Math.max(0,Math.round(+s||0));return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0")};
const podLatest=()=>P.filter(podReady)[0]||P[0]||null;
const podKindName=e=>e&&e.kind==="lecture"?"농사강의":e&&e.kind==="weekly"?"주간 종합판":e&&e.kind==="feature"?"화제농가 특집":(e&&e.slot==="pm"?"일간 브리핑 · 저녁":"일간 브리핑 · 아침");
const podKind=e=>e?`<span class="pod-badge${e.kind==="lecture"?" lec":e.kind==="weekly"?" wk":" day"}">${e.kind==="lecture"?"🌱 ":""}${podKindName(e)}</span>`:"";
const podTitle=e=>String((e&&e.title)||"").replace(/^\[농사강의\]\s*/,"");
const POD_EQ=[5,9,13,7,12,6,11,8,4];
function podPlayer(e){
  if(!podReady(e)) return `<p class="pod-hold">음성 파일을 마무리하고 있습니다. 아래 대본으로 먼저 들으실 수 있습니다.</p>`;
  return `<div class="podp" data-podp data-pod-seconds="${+e.seconds||0}">
    <audio class="podp-a" preload="metadata" src="${esc(e.file)}"></audio>
    <button type="button" class="podp-play" data-pod-play aria-label="재생" title="재생"><svg class="podp-ico-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><svg class="podp-ico-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z"/></svg></button>
    <div class="podp-mid">
      <div class="podp-dial" aria-hidden="true"><span class="podp-eq">${POD_EQ.map((h,i)=>`<i style="--i:${i};--h:${h}px"></i>`).join("")}</span><span class="podp-freq">KAF RADIO</span><span class="podp-ticks"></span></div>
      <input class="podp-seek" data-pod-seek type="range" min="0" max="1000" step="1" value="0" aria-label="재생 위치">
      <div class="podp-info"><span class="podp-time"><span data-pod-cur>00:00</span><em> / </em><span data-pod-dur>${podFmt(e.seconds)||"00:00"}</span></span><span class="podp-state" data-pod-state>재생 대기</span></div>
    </div>
  </div>`;
}
function podBind(root){
  root.querySelectorAll("[data-podp]").forEach(box=>{
    if(box.dataset.bound) return; box.dataset.bound="1";
    const audio=box.querySelector("audio"),btn=box.querySelector("[data-pod-play]"),seek=box.querySelector("[data-pod-seek]"),cur=box.querySelector("[data-pod-cur]"),dur=box.querySelector("[data-pod-dur]"),state=box.querySelector("[data-pod-state]");
    if(!audio||!btn||!seek||!cur||!dur) return;
    const total=+box.dataset.podSeconds||0; let dragging=false;
    const durOf=()=>isFinite(audio.duration)&&audio.duration>0?audio.duration:total;
    const pctOf=()=>{const d=durOf();return d?Math.min(1000,Math.round((audio.currentTime||0)/d*1000)):0};
    const paint=()=>seek.style.setProperty("--fill",(+seek.value/10)+"%");
    const setDur=()=>{const d=durOf();if(d)dur.textContent=podFmt(d)};
    const sync=()=>{
      const playing=!audio.paused&&!audio.ended;
      box.classList.toggle("is-playing",playing);
      btn.setAttribute("aria-label",playing?"일시정지":"재생"); btn.title=playing?"일시정지":"재생";
      if(state) state.textContent=playing?"지금 재생 중":(audio.currentTime>0?"일시정지":"재생 대기");
      if(!dragging){seek.value=String(pctOf());paint();cur.textContent=podFmt(audio.currentTime)}
    };
    btn.addEventListener("click",()=>{
      if(audio.paused){
        document.querySelectorAll("audio").forEach(x=>{if(x!==audio&&!x.paused)x.pause()});
        const pr=audio.play();
        if(pr&&pr.catch)pr.catch(()=>{if(state)state.textContent="재생할 수 없습니다"});
      } else audio.pause();
    });
    seek.addEventListener("input",()=>{
      dragging=true; paint();
      const p=+seek.value/1000, d=durOf(); cur.textContent=podFmt(p*d);
    });
    const commit=()=>{
      if(!dragging) return; dragging=false;
      const p=+seek.value/1000;
      if(isFinite(audio.duration)&&audio.duration>0) audio.currentTime=p*audio.duration;
      sync();
    };
    seek.addEventListener("change",commit);
    seek.addEventListener("pointerup",commit);
    seek.addEventListener("touchend",commit);
    audio.addEventListener("loadedmetadata",()=>{setDur();sync()});
    audio.addEventListener("durationchange",()=>{setDur();sync()});
    audio.addEventListener("timeupdate",()=>{if(!dragging)sync()});
    audio.addEventListener("play",sync);
    audio.addEventListener("pause",sync);
    audio.addEventListener("ended",sync);
    audio.addEventListener("error",()=>{if(state)state.textContent="음성 파일을 불러오지 못했습니다"});
    setDur(); sync();
  });
}
function podHome(){
  const e=podLatest(); if(!e) return "";
  const items=(e.items||[]).slice(0,6);
  const art=e.image?("img/"+e.image):"img/podcast_cover_600.jpg";
  const artFallback=e.image?("img/podcast/"+e.image):"img/podcast_cover_600.jpg";
  return `<section class="pod" aria-label="KAF 농수산 라디오·팟캐스트">
    <div class="pod-grid">
      <div class="pod-art"><img src="${esc(art)}" onerror="this.onerror=null;this.src='${esc(artFallback)}'" alt="${esc(podTitle(e))}" width="132" height="132" loading="lazy"><span class="pod-onair"><i></i>ON AIR</span></div>
      <div class="pod-main">
        <div class="pod-h"><span class="pod-tag">🎙️ KAF 농수산 라디오 · 팟캐스트</span><a href="#podcast">지난 회차 ›</a></div>
        <h2 class="pod-t">${podKind(e)}<span>${esc(podTitle(e))}</span></h2>
        <p class="pod-s">${esc(e.summary||"")}</p>
        ${podPlayer(e)}
        <div class="pod-foot">
          <span class="pod-meta">${fmt(e.date)} · ${podReady(e)?podDur(e.seconds):"준비 중"} · ${esc((e.hosts||[]).join(" · "))}</span>
          ${items.length?`<nav class="pod-chips" aria-label="오늘의 코너">${items.map(i=>`<a class="pod-chip" href="${esc(i.link)}">${esc(i.title)}</a>`).join("")}</nav>`:""}
        </div>
      </div>
    </div>
  </section>`;
}
function podcastPage(){
  const head=`<h1 class="page-h">🎙️ KAF 농수산 라디오·팟캐스트</h1>
    <p class="page-s">농민·축산인·어민이 작업 중·운전 중에 귀로 듣는 KAF 농수산 라디오·팟캐스트입니다. 매일 아침·저녁 7분 뉴스에, 매주 수요일 30분 분야별 종합판이 함께 올라옵니다. 한지원 앵커와 김도현 기자가 농정·재해·병해충·농기계·지원금을 대담으로 정리합니다. 여기에 <b>🌱 농사강의</b>가 더해져, 시기별·작물별로 실제 농사 시기보다 두 주 먼저 무엇을 준비할지 알려 드립니다. 팟캐스트 앱에서도 <b>kafnews.co.kr/podcast.xml</b> 로 구독하실 수 있습니다.</p>`;
  if(!P.length) return head+`<p class="empty">첫 회차를 준비하고 있습니다.</p>`;
  const card=e=>{
    const list=(e.items||[]).map((i,n)=>`<li><b>${esc(i.no||String(n+1).padStart(2,"0"))}</b><a href="${esc(i.link)}">${esc(i.title)}</a></li>`).join("");
    const sc=(e.script||[]).map(l=>{
      const m=String(l).match(/^([가-힣A-Za-z]{2,6})\s*:\s*(.+)$/);
      return m?`<p><b>${esc(m[1])}</b> ${esc(m[2])}</p>`:`<p>${esc(l)}</p>`;
    }).join("");
    return `<article class="podcard">
      <div class="pod-meta">${fmt(e.date)} · ${podReady(e)?podDur(e.seconds):"음성 준비 중"} · ${esc((e.hosts||[]).join(" · "))}</div>
      <h2 class="pod-t">${podKind(e)}${esc(podTitle(e))}</h2>
      <p class="pod-s">${esc(e.summary||"")}</p>
      ${podPlayer(e)}
      ${list?`<ol class="pod-items">${list}</ol>`:""}
      ${sc?`<details class="pod-sc"><summary>대본 보기</summary>${sc}</details>`:""}
    </article>`;
  };
  return head+P.map(card).join("");
}

/* ── 🔥 실시간 농어민 검색순위 (data/ranking.json · 네이버 데이터랩 1개월 기준) ─────
   순위 = 네이버 데이터랩 쇼핑인사이트(분야별 인기검색어) 최근 1개월 클릭 순서, 또는 데이터랩에
   분야가 없을 때 검색어트렌드 상대 검색량. 광고비로 순위를 바꾸지 않는다.
   링크 = 자사몰(직접 판매) · 쿠팡(제휴 단축링크가 있을 때만 '제휴') · 네이버 쇼핑 최저가. */
const rcats=()=>RG&&Array.isArray(RG.categories)?RG.categories:[];
const rcat=id=>rcats().find(c=>c.id===id)||null;
const rwon=n=>n==null?"":Number(n).toLocaleString("ko-KR")+"원";
const nsLink=n=>"https://search.shopping.naver.com/search/all?query="+encodeURIComponent(n);
const cpLink=n=>"https://www.coupang.com/np/search?q="+encodeURIComponent(n);
const rkw=it=>it.keyword||it.name||"";
const rlabel=it=>it.label||it.keyword||it.name||"";
const rfield=it=>it.field||"";
const rdrank=it=>it.datalabRank==null?null:`${it.field?it.field+" ":""}${it.datalabRank}위`;
/* 항목별 수익 링크 버튼 — 자사몰(대표 1개 + 추가 상품) · 쿠팡(제휴 있으면 '제휴') · 최저가(네이버 쇼핑) */
const rOwns=it=>{
  const L=it.links||{},out=[];
  if(Array.isArray(L.owns))L.owns.forEach(o=>{if(o&&o.href)out.push(o)});
  if(!out.length&&L.own)out.push({href:L.own});
  return out;
};
const rlinks=it=>{
  const L=it.links||{},out=[],owns=rOwns(it);
  owns.forEach((o,i)=>{
    const nm=(o.short||o.name||"").trim();
    out.push({k:i===0?"own":"own more",label:nm?("자사몰 · "+nm):"자사몰",href:o.href,rel:"noopener",
      title:((o.name||"").trim()+(o.price?" · "+rwon(o.price):""))||undefined});
  });
  if(L.coupang)out.push({k:"coupang",label:"쿠팡 제휴",href:L.coupang,rel:"noopener sponsored"});
  else out.push({k:"coupang",label:"쿠팡",href:cpLink(rkw(it)),rel:"noopener"});
  out.push({k:"naver",label:"최저가",href:L.naver||nsLink(rkw(it)),rel:"noopener"});
  return out;
};
const rlBtns=(it,cls)=>{
  let ls=rlinks(it);
  if(cls==="sm"){ /* 사이드바·검색결과: 자사몰은 대표 상품 버튼 하나만 간단히 */
    const own=ls.find(l=>l.k==="own"),rest=ls.filter(l=>l.k!=="own"&&l.k!=="own more");
    ls=own?[{...own,label:"자사몰"},...rest]:rest;
  }
  return ls.map(l=>`<a class="rlb ${cls||""} ${l.k}" href="${esc(l.href)}" target="_blank" rel="${l.rel}"${l.title?` title="${esc(l.title)}"`:''}>${esc(l.label)}</a>`).join("");
};
/* 순위 행 아래에 자사몰 상품명·가격을 칩으로 보여 준다 */
const rmall=it=>{
  const os=rOwns(it);if(!os.length)return "";
  return `<div class="rk-mall"><span class="rk-mall-h">자사몰</span>${os.map(o=>`<a href="${esc(o.href)}" target="_blank" rel="noopener">${esc(o.short||o.name||"상품")}${o.price?` <b>${rwon(o.price)}</b>`:""}</a>`).join("")}</div>`;
};
const rbadge=it=>(RG&&RG.basisChanged)?""
  :it.prev==null?`<span class="rbd new">NEW</span>`
  :it.prev>it.rank?`<span class="rbd up">▲${it.prev-it.rank}</span>`
  :it.prev<it.rank?`<span class="rbd down">▼${it.rank-it.prev}</span>`:`<span class="rbd same">–</span>`;
const rmeta=it=>[it.tags?it.tags.join(" · "):null,it.index?("검색지수 "+it.index):null].filter(Boolean);
const rwCur=()=>rcat(rwCat)||rcats()[0]||null;
const rbasis=c=>String((c&&c.basis)||"").replace(/^데이터랩\s*쇼핑인사이트\s*·\s*/,"")||"데이터랩 인기검색어";
const rnow=()=>String((RG&&RG.updated)||"").replace(/-/g,".");
const rperiod=()=>RG&&RG.period?RG.period.label:"";

/* ── 검색: 6대 카테고리·품목명·제조사·모델·특징말을 한 번에 훑는다 ── */
function rIndex(){
  if(rIndex.cache&&rIndex.cache.length===rcats().length)return rIndex.cache;
  const out=[];
  rcats().forEach(c=>(c.items||[]).forEach(it=>out.push({c,it,rel:false,
    text:[rlabel(it),rkw(it),c.name,c.field||"",(it.tags||[]).join(" "),it.note||"",rOwns(it).map(o=>[o.name,o.short].join(" ")).join(" ")].join(" ").toLowerCase()})));
  /* 순위 밖 상시 품목(related)도 찾을 수 있게 — 순위는 매기지 않고 '순위 밖'으로 표시한다 */
  rcats().forEach(c=>(c.related||[]).forEach(k=>{
    const it={keyword:k,links:{}};
    out.push({c,it,rel:true,text:[k,c.name,c.field||"","순위밖 상시품목"].join(" ").toLowerCase()});
  }));
  rIndex.cache=out;return out;
}
const rq=()=>rIndex();
function rFind(q){
  const t=String(q||"").trim().toLowerCase();
  if(!t)return [];
  const words=t.split(/\s+/);
  return rq().filter(r=>words.every(w=>r.text.includes(w))).slice(0,40);
}
const rEmptySearch=q=>`<div class="rs-none"><b>‘${esc(q)}’</b> 는 이번 달 데이터랩 순위 안에 없습니다. 아래에서 바로 찾아보세요.
  <div class="rs-go"><a href="${esc(nsLink(q))}" target="_blank" rel="noopener">네이버 최저가</a><a href="${esc(cpLink(q))}" target="_blank" rel="noopener">쿠팡</a><a href="https://kaftv24.cafe24.com/product/search.html?banner_action=&keyword=${encodeURIComponent(q)}" target="_blank" rel="noopener">자사몰</a></div></div>`;
const rFound=(q,rows,cls)=>rows.length?`<ol class="rw-list ${cls||""}">${rows.map((r,i)=>`<li><a class="rw-row" href="${esc(rlinks(r.it)[rlinks(r.it).length-1].href)}" target="_blank" rel="noopener"><b class="rw-n">${r.rel?"·":i+1}</b><span class="rw-b"><span class="rw-tl"><span class="rw-t">${esc(rlabel(r.it))}</span></span><span class="rw-nb">${esc(r.c.name)} · ${esc(r.rel?"순위 밖 상시 품목":rdrank(r.it)||"")}</span></span><span class="rw-bt">${rlBtns(r.it,"sm")}</span></a></li>`).join("")}</ol>`:rEmptySearch(q);

/* ── 홈 우측 사이드바 위젯: 옛 실검처럼 콤팩트하게 1~10위 ── */
function rwList(c,n){
  return `<ol class="rw-list">${(c.items||[]).slice(0,n||10).map(it=>`<li>
    <div class="rw-row"><b class="rw-n">${it.rank}</b>
      <span class="rw-b"><span class="rw-tl"><span class="rw-t">${esc(rlabel(it))}</span>${rbadge(it)}</span>
      <span class="rw-nb">${esc(rdrank(it)||(it.tags||[]).join(" · ")||(it.note||"").slice(0,36))}</span></span>
      <span class="rw-bt">${rlBtns(it,"sm")}</span>
    </div></li>`).join("")}</ol>`;
}
function rankWidget(){
  const c=rwCur();if(!c)return "";
  const stamp=(RG.updated||"").replace(/-/g,".");
  return `<section class="rw side-rw" id="rw" aria-labelledby="rw-t">
    <div class="rw-h">
      <div class="rw-hl"><h2 id="rw-t"><span class="rw-fire" aria-hidden="true">🔥</span>실시간 농어민 검색순위</h2>
        <p class="rw-sub"><b>네이버 데이터랩</b><span class="rw-dot">·</span>최근 1개월</p></div>
      <div class="rw-hr"><a class="rw-more" href="#ranking-${c.id}">전체 ›</a></div>
    </div>
    <div class="rw-in">
      <div class="rw-tabs">${rcats().map(k=>`<button type="button" class="rw-tab${k.id===c.id?" on":""}" data-rw="${k.id}" title="${esc(k.name)}">${k.emoji}<span>${esc(k.name)}</span></button>`).join("")}</div>
      <div class="rw-search"><input id="rw-q" type="search" inputmode="search" autocomplete="off" placeholder="🔍 퇴비, 고추모종, 전지가위…" aria-label="검색순위 안에서 찾기"><button type="button" class="rw-qx" data-rwclear="1" aria-label="지우기">×</button></div>
      <p class="rw-stamp">${esc(rperiod()||"최근 1개월")} · ${esc(c.query||"")} 분야</p>
      <div id="rw-res">${rwList(c,10)}</div>
    </div>
    <p class="rw-foot">순위는 판매 실적이 아니라 데이터랩 인기검색어 클릭 순서. '쿠팡 제휴' 링크는 일정액 수수료를 받습니다.</p>
  </section>`;
}
document.addEventListener("input",e=>{
  if(e.target.id!=="rw-q")return;
  const q=e.target.value.trim(),box=document.getElementById("rw-res");
  if(!box)return;
  box.innerHTML=q?`<div class="rw-srch">${rFound(q,rFind(q),"sm")}</div>`:rwList(rwCur(),10);
});
document.addEventListener("click",e=>{
  if(e.target.closest("[data-rwclear]")){
    const q=document.getElementById("rw-q"),box=document.getElementById("rw-res");
    if(q)q.value="";if(box)box.innerHTML=rwList(rwCur(),10);return;
  }
  const b=e.target.closest("[data-rw]");if(!b)return;
  e.preventDefault();rwCat=b.dataset.rw;
  const el=document.getElementById("rw");if(el){el.outerHTML=rankWidget()}
  const rp=document.getElementById("rk-res");
  if(rp&&typeof rkRender==="function"){rkRender(rwCat)}
});

function rankPickHtml(){
  const picks=(RG&&RG.editorPicks)||[];if(!picks.length)return "";
  return `<section class="rpick"><div class="sec-h"><h2>이번 주 KAF 픽</h2><span class="meta">제휴·자사몰 상품</span></div>
    <div class="rpick-g">${picks.map(p=>`<a class="rpick-c" href="${esc(p.link)}" target="_blank" rel="noopener sponsored"><b>${esc(p.name)}</b><span class="rpick-p">${rwon(p.price)}</span><span class="rpick-n">${esc(p.note||"")}</span><span class="rpick-go">${p.linkKind==="coupang"?"쿠팡에서 보기":"자사몰에서 보기"} ›</span></a>`).join("")}</div></section>`;
}

function rankGuide(g){
  if(!g)return "";
  return `<section class="rguide"><h3>${esc(g.headline||"")}</h3><p>${esc(g.body||"")}</p>
    <div class="rg-2"><div><b>어디서 사나</b><ul>${(g.where||[]).map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>
    <div><b>안전사용 기준</b><ul>${(g.safety||[]).map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div></div>
    ${(g.searchedKeywords||[]).length?`<p class="rg-kw"><b>농가가 함께 찾은 말</b> ${g.searchedKeywords.map(k=>`<a href="${esc(nsLink(k))}" target="_blank" rel="noopener">${esc(k)}</a>`).join(" ")}</p>`:""}</section>`;
}

/* ── 농기계 카테고리: 국내 트랙터·이앙기 제조사 매출·점유율·주력 모델 ── */
function rankMachinery(m){
  if(!m)return "";
  const mk=m.makers||[];
  return `<section class="rmach">
    <div class="sec-h"><h2>🚜 ${esc(m.title||"농기계 제조사")}</h2><span class="meta">2025 사업연도 결산</span></div>
    <p class="rm-lead">${esc(m.market||"")}</p>
    <div class="rm-wrap"><table class="rm-t"><thead><tr><th scope="col">순위</th><th scope="col">제조사</th><th scope="col">매출</th><th scope="col">영업이익</th><th scope="col">영업이익률</th><th scope="col">내수 비중</th></tr></thead><tbody>
      ${mk.map(x=>`<tr><th scope="row">${x.rank}</th><td><b>${esc(x.name)}</b><small>${esc(x.listed||"")}</small></td><td>${Number(x.revenue_eok).toLocaleString("ko-KR")}억</td><td>${Number(x.op_income_eok).toLocaleString("ko-KR")}억</td><td>${x.op_margin_pct}%</td><td>${x.domestic_pct}%</td></tr>`).join("")}
    </tbody></table></div>
    <ul class="rm-models">${mk.map(x=>`<li><b>${esc(x.name)}</b><span>${esc(x.models||"")}</span></li>`).join("")}</ul>
    ${m.share?`<div class="rm-share">
      <div><b>트랙터 점유율(2025·대수)</b>${(m.share.tractor||[]).map(s=>`<span>${esc(s.maker)} ${s.pct}%</span>`).join("")}</div>
      <div><b>이앙기 점유율(2025·대수)</b>${(m.share.transplanter||[]).map(s=>`<span>${esc(s.maker)} ${s.pct}%</span>`).join("")}</div></div>`:""}
    ${m.loan?`<p class="rm-note"><b>구매 참고</b> ${esc(m.loan)}</p>`:""}
    ${m.caveat?`<p class="rm-cav">${esc(m.caveat)}</p>`:""}
    <p class="rm-src">근거 ${esc(m.basis||"")}</p>
  </section>`;
}

/* ── 🪴 베란다·텃밭 소포장 가든파머 (data/ranking.json · gardenFarmer) ── */
function rankGarden(){
  const g=RG&&RG.gardenFarmer;if(!g||!Array.isArray(g.items)||!g.items.length)return "";
  return `<section class="rgarden" id="rk-garden" aria-labelledby="rg-t">
    <div class="rg-h"><h2 id="rg-t">${esc(g.title||"🪴 베란다·텃밭 소포장 가든파머")}</h2>${g.categoryUrl?`<a class="rg-all" href="${esc(g.categoryUrl)}" target="_blank" rel="noopener">${esc(g.categoryLabel||"가든파머 전체 보기")}</a>`:""}</div>
    <p class="rg-lead">${esc(g.lead||"")}</p>
    <div class="rg-grid">${g.items.map(o=>`<a class="rg-c" href="${esc(o.url)}" target="_blank" rel="noopener sponsored">${o.img?`<img src="${esc(o.img)}" alt="" loading="lazy" onerror="this.style.display='none'">`:""}<span class="rg-b"><span class="rg-n">${o.tag?`<span class="rg-tag">${esc(o.tag)}</span>`:""}${esc(o.name)}</span><span class="rg-cp">${esc(o.copy||"")}</span><span class="rg-p">${rwon(o.price)}</span></span></a>`).join("")}</div>
    <p class="rg-note">자사몰 ${esc(g.checkedAt||"")} 확인 가격 · 배송비 별도 · 표시가는 변동될 수 있습니다.</p>
  </section>`;
}

function rkList(c){
  const list=(c.items||[]).slice().sort((x,y)=>x.rank-y.rank);
  return `<div class="rk-head"><h2>${c.emoji} ${esc(c.name)} TOP ${list.length}</h2><span class="meta">데이터랩 ${esc(c.field||"")}</span></div>
  <ol class="rk">${list.map(it=>`<li>
    <b class="rk-n">${it.rank}</b>
    <div class="rk-b"><div class="rk-name"><span class="t">${esc(rlabel(it))}</span> ${rbadge(it)} ${rdrank(it)?`<span class="rk-dr">${esc(rdrank(it))}</span>`:""}${it.label&&it.keyword?`<span class="rk-kw">네이버 검색어 ${esc(it.keyword)}</span>`:""}</div>
      <div class="rk-meta">${rmeta(it).map(x=>`<span>${esc(x)}</span>`).join("")}</div>
      ${rmall(it)}
      ${it.note?`<p class="rk-note">${esc(it.note)}</p>`:""}</div>
    <div class="rk-buy">${rlBtns(it)}</div></li>`).join("")}</ol>`;
}
function rkSearchBox(){
  return `<div class="rk-search"><input id="rk-q" type="search" inputmode="search" autocomplete="off" placeholder="🔍 예: 퇴비, 고추모종, 전지가위, 트랙터 — 6대 카테고리·품목·제조사·모델에서 바로 찾기" aria-label="검색순위 검색"><button type="button" class="rk-qx" data-rkclear="1">지우기</button></div>`;
}
function rkRender(id){
  const c=rcat(id)||rcats()[0];rwCat=c.id;
  const box=document.getElementById("rk-res");if(!box)return;
  box.innerHTML=rkList(c);
  document.querySelectorAll(".rk-tab").forEach(a=>a.classList.toggle("on",a.getAttribute("href")==="#ranking-"+c.id));
  const mg=document.getElementById("rk-mach"),pg=document.getElementById("rk-guide"),gw=document.getElementById("rk-garden-wrap");
  if(mg)mg.innerHTML=c.id==="machine"?rankMachinery(RG.machinery):"";
  if(pg)pg.innerHTML=c.id==="protect"?rankGuide(RG.pesticideGuide):"";
  if(gw)gw.innerHTML=c.id==="fertilizer"?rankGarden():"";
}
document.addEventListener("input",e=>{
  if(e.target.id!=="rk-q")return;
  const q=e.target.value.trim(),box=document.getElementById("rk-res");if(!box)return;
  if(!q){rkRender(rwCat);return}
  const rows=rFind(q);
  box.innerHTML=`<div class="rk-head"><h2>🔍 ‘${esc(q)}’ 검색 결과 ${rows.length}건</h2><span class="meta">데이터랩 순위에서 찾기</span></div>`+
    (rows.length?`<ol class="rk">${rows.map((r,i)=>`<li><b class="rk-n">${r.rel?"·":i+1}</b><div class="rk-b"><div class="rk-name"><span class="t">${esc(rlabel(r.it))}</span> <span class="rk-dr">${esc(r.c.name)}</span>${r.rel?`<span class="rk-dr">순위 밖 상시 품목</span>`:(rdrank(r.it)?`<span class="rk-dr">${esc(rdrank(r.it))}</span>`:"")}</div><div class="rk-meta">${rmeta(r.it).map(x=>`<span>${esc(x)}</span>`).join("")}</div>${rmall(r.it)}${r.it.note?`<p class="rk-note">${esc(r.it.note)}</p>`:""}</div><div class="rk-buy">${rlBtns(r.it)}</div></li>`).join("")}</ol>`
    :rEmptySearch(q));
});
document.addEventListener("click",e=>{
  const f=e.target.closest("[data-rkfill]");
  if(f){const q=document.getElementById("rk-q");if(q){q.value=f.dataset.rkfill;q.dispatchEvent(new Event("input",{bubbles:true}));q.focus()}return}
  if(!e.target.closest("[data-rkclear]"))return;
  const q=document.getElementById("rk-q");if(q)q.value="";rkRender(rwCat);
});

function rankingPage(id){
  if(!rcats().length)
    return `<div class="cols"><section><h1 class="page-h">🔥 실시간 농어민 검색순위</h1><p class="empty">순위 자료를 불러오지 못했습니다. 잠시 뒤 화면을 새로 고쳐 주십시오.</p></section>${side()}</div>`;
  const c=rcat(id)||rcats()[0];rwCat=c.id;
  return `<div class="cols"><section class="rank-page">
    <h1 class="page-h">🔥 실시간 농어민 검색순위</h1>
    <p class="rk-lead"><b>${esc(RG.week||"")}</b> · <b>네이버 데이터랩 최근 1개월(${esc(rperiod()||"")})</b> 인기검색어 순위를 뼈대로, 항목마다 <b>자사몰 · 쿠팡 · 네이버 최저가</b>로 바로 이어집니다. 순위는 판매 실적이 아니라 데이터랩 클릭 순서이며 광고비와 무관합니다.</p>
    <div class="rk-tabs">${rcats().map(k=>`<a href="#ranking-${k.id}" class="rk-tab${k.id===c.id?" on":""}">${k.emoji} ${esc(k.name)}</a>`).join("")}</div>
    ${rkSearchBox()}
    <div id="rk-res">${rkList(c)}</div>
    <div id="rk-garden-wrap">${c.id==="fertilizer"?rankGarden():""}</div>
    ${(c.related||[]).length?`<p class="rk-rel"><b>농가가 함께 찾는 말</b> <span class="rk-reln">데이터랩 1개월 순위 밖 · 순위 아님</span> ${c.related.map(k=>`<button type="button" class="rk-relc" data-rkfill="${esc(k)}">${esc(k)}</button>`).join("")}</p>`:""}
    <div id="rk-mach">${c.id==="machine"?rankMachinery(RG.machinery):""}</div>
    <div id="rk-guide">${c.id==="protect"?rankGuide(RG.pesticideGuide):""}</div>
    <p class="rk-note2"><b>근거</b> ${esc(RG.method||"")}<br><b>추림 규칙</b> ${esc(RG.filterRule||"")}<br><b>출처</b> 네이버 데이터랩 쇼핑인사이트(분야별 인기검색어)·검색어트렌드 · 수집 ${esc(RG.collectedAt||"")}${RG.mallCheckedAt?`<br><b>자사몰 상품·가격 확인</b> ${esc(RG.mallCheckedAt)} — ${esc(RG.mallNote||"")}`:""}</p>
    ${rankPickHtml()}
    <div class="rk-ad" id="coupang-carousel"></div>
    <p class="rk-disc"><b>대가성 고지</b> ${esc(RG.disclosure||"")}</p>
  </section>${side(1)}</div>`;
}

/* ── 📈 도매시세 (data/market_prices.json · tools/fetch_market.py 가 매일 채운다) ──
   값은 전국 공영도매시장 경매 실거래의 물량가중 평균(원/kg). 추정·보간 없음. */
const mkw=n=>Number(n||0).toLocaleString("ko-KR");
const mkDay=s=>s?`${+s.slice(5,7)}월 ${+s.slice(8,10)}일`: "";
function mkChg(p){
  if(p===null||p===undefined||isNaN(p))return `<span class="mk-ch flat">–</span>`;
  const cls=p>0?"up":p<0?"down":"flat",ar=p>0?"▲":p<0?"▼":"–";
  return `<span class="mk-ch ${cls}">${ar}${Math.abs(p).toFixed(1)}%</span>`;
}
function marketWidget(){
  if(!MK||!Array.isArray(MK.items)||!MK.items.length)return "";
  const its=MK.items.slice(0,7);
  return `<section class="mk" id="mk">
    <div class="mk-h"><h2>📈 도매시세 <small>${esc(mkDay(MK.tradeDate))} 기준</small></h2><a href="#market">자세히 ›</a></div>
    <table class="mk-t"><thead><tr><th scope="col">품목</th><th scope="col">원/kg</th><th scope="col">전일비</th></tr></thead><tbody>
    ${its.map(it=>`<tr><th scope="row">${esc(it.name)}${it.thin?` <small>표본 ${it.rows}건</small>`:""}</th><td class="mk-p">${mkw(it.price)}</td><td>${mkChg(it.changePct)}</td></tr>`).join("")}
    </tbody></table>
    <p class="mk-n">전국 공영도매시장(가락·엄궁 등) 경매 실거래 물량가중 평균 · 자료 ${esc(MK.source)} · 참고용(계약·증빙 불가)</p></section>`;
}
function marketPage(){
  if(!MK||!Array.isArray(MK.items)||!MK.items.length)return `<p class="empty">시세 자료를 불러오지 못했습니다.</p>`;
  const its=MK.items;
  return `<div class="cols"><section class="mkt-page">
    <h1>📈 도매시장 주요 작물 시세</h1>
    <p class="mk-lead">기준일 <b>${fmt(MK.tradeDate)}</b>${MK.prevDates&&MK.prevDates.length?` · 비교일 ${MK.prevDates.map(fmt).join(", ")}`:""} · ${esc(MK.updated||"")} 수집</p>
    ${MK.incomplete?`<p class="mk-warn">${esc(mkDay(MK.latestDate))} 경락 자료가 아직 모두 올라오지 않아, 집계가 끝난 직전 거래일(${fmt(MK.tradeDate)}) 값으로 보여 드립니다.</p>`:""}
    <table class="mk-t wide"><thead><tr><th scope="col">품목</th><th scope="col">평균</th><th scope="col">상자</th><th scope="col">전일비</th><th scope="col">전일가</th><th scope="col">물량</th><th scope="col">많이 거래된 시장</th></tr></thead><tbody>
    ${its.map(it=>`<tr><th scope="row">${esc(it.name)}${it.thin?`<small> 표본 ${it.rows}건</small>`:""}<small class="mk-top">${esc(it.topVariety||"")}</small></th><td class="mk-p">${mkw(it.price)}<small>원/kg</small></td><td class="mk-b">${it.boxPrice?mkw(it.boxPrice)+"원":"–"}</td><td>${mkChg(it.changePct)}</td><td>${it.prevPrice?mkw(it.prevPrice):"–"}</td><td>${mkw(it.qtyTon)}t</td><td class="mk-mks">${(it.markets||[]).map(m=>esc(m.name)+" "+mkw(m.qtyTon)+"t").join(" · ")}</td></tr>`).join("")}
    </tbody></table>
    <div class="mk-src"><b>자료</b> <a href="${esc(MK.sourceUrl||"https://at.agromarket.kr/domeinfo/sanRealtime.do")}" target="_blank" rel="noopener">${esc(MK.source)}</a>
      ${MK.collectedVia?`<span>· 경유 ${esc(MK.collectedVia)}</span>`:""}
      <p>${esc(MK.method||"")}</p><p>${esc(MK.note||"")}</p>
      <p class="mk-fine">이 자료는 출하·구매 참고용입니다. 계약·납품 산출 근거나 손해배상 청구 등 사실조회 증빙으로 쓸 수 없습니다. 경매 시간·산지·품종에 따라 실제 거래가와 차이가 날 수 있습니다.</p></div>
  </section>${side()}</div>`;
}

/* ── 🛍 기사 주제별 자사몰·쿠팡 상품 자동 매칭 (data/products.json) ── */
function matchProducts(a){
  if(!PR||!Array.isArray(PR.products))return [];
  const text=[a.title,a.lead,cn(a.cat),(a.crops||[]).join(" "),btext(a).slice(0,8).join(" ")].join(" ");
  const score={};
  (PR.rules||[]).forEach(r=>{
    let hit=0;(r.kw||[]).forEach(k=>{if(k&&k.length>1&&text.includes(k))hit++});
    if(hit)(r.pick||[]).forEach((id,i)=>{score[id]=(score[id]||0)+hit*(i===0?3:2)});
  });
  PR.products.forEach(p=>(p.kw||[]).forEach(k=>{if(k&&k.length>1&&text.includes(k))score[p.id]=(score[p.id]||0)+1}));
  return Object.keys(score).filter(id=>score[id]>=3).sort((x,y)=>score[y]-score[x]).slice(0,2).map(id=>PR.products.find(p=>p.id===id)).filter(Boolean);
}
function prodBlock(a){
  const ps=matchProducts(a);if(!ps.length)return "";
  return `<aside class="pblock"><div class="pb-h">이 기사의 작물·작업에 맞춘 준비물</div><div class="pb-g">
  ${ps.map(p=>`<a class="pb-c" href="${esc(p.url)}" target="_blank" rel="noopener sponsored">${p.img?`<img src="${esc(p.img)}" alt="${esc(p.name)}" loading="lazy" onerror="this.remove()">`:""}<span class="pb-b"><b>${esc(p.brand)}</b><span class="pb-n">${esc(p.name)}</span><span class="pb-cp">${esc(p.copy||"")}</span><span class="pb-f"><span class="pb-p">${esc(p.price||"")}</span><span class="pb-go">${esc(p.where)} ›</span></span></span></a>`).join("")}
  </div><p class="pb-d">${esc(PR.disclosure||"")}</p></aside>`;
}

function mountCoupangBanner(){
  const box=document.getElementById("coupang-carousel");
  if(!box||box.dataset.mounted)return;
  box.dataset.mounted="1";
  const w=Math.max(300,Math.min(680,Math.round(box.clientWidth||680)));
  const s=document.createElement("script");
  s.src="https://ads-partners.coupang.com/g.js";
  s.async=true;
  s.onload=()=>{try{new window.PartnersCoupang.G({id:1065986,template:"carousel",trackingCode:"AF5886979",width:String(w),height:"140",tsource:""})}catch(_){}};
  document.body.appendChild(s);
}

/* ── 1면 분야별 톱 캐러셀 ─────────────────────────────────────────
   분야(농업·수산·축산·임업/정책·해외)마다 그날 가장 앞에 세울 기사 한 편씩을
   자동으로 골라 5초마다 좌→우로 넘긴다. 기사에 "top":true 를 달면 그 분야에서
   먼저 뽑히고, "topField":"farm" 처럼 분야를 직접 지정할 수도 있다.
   → 매일 기사가 늘어도 사람 손 없이 분야별 4~5편이 채워진다. */
const TOPF=[
  {id:"farm",emoji:"🌾",label:"농업",c:"#2f6b3a",cats:["weather","tech","machine"]},
  {id:"fishery",emoji:"🐟",label:"수산",c:"#12606b",cats:["fishery"]},
  {id:"livestock",emoji:"🐄",label:"축산",c:"#8a2f2a",cats:["livestock"]},
  {id:"policy",emoji:"🌲",label:"임업/정책",c:"#5a6b1f",cats:["forest","policy","support"]},
  {id:"world",emoji:"🌏",label:"해외",c:"#2c4a7c",cats:[]}
];
const WORLDRX=/(해외|글로벌|수출|미국|일본|중국|인도|베트남|네덜란드|이스라엘|유럽|남미|아프리카|브라질|태국|인도네시아|필리핀|호주|캐나다|러시아|우크라이나|칠레|페루|멕시코|사우디|이집트|케냐|탄자니아|뉴질랜드|덴마크|프랑스|독일|스페인|이탈리아|영국)/;
const topFieldOf=a=>{
  if(a.topField)return a.topField;
  if(a.cat==="notice"||a.sponsored)return null;
  if(WORLDRX.test(a.title||""))return "world";
  const f=TOPF.find(x=>x.cats.includes(a.cat));
  return f?f.id:null;
};
const topScore=a=>{
  const days=Math.round((new Date(today())-new Date(a.date))/864e5);
  const fresh=days<=0?5:days===1?4:days===2?3:days<=4?2:days<=6?1:0; // 오늘 것이 먼저
  return fresh*1000+Math.min(btext(a).length,20)*3+(a.top?200:0)+(a.breaking?10:0);
};
function topSlides(){
  const L=A.filter(a=>live(a)&&a.cat!=="notice"&&!a.sponsored),used=new Set(),out=[];
  TOPF.forEach(f=>{
    const pool=L.filter(a=>!used.has(a.id)&&topFieldOf(a)===f.id);
    if(!pool.length)return;
    pool.sort((x,y)=>topScore(y)-topScore(x)||(x.id<y.id?1:x.id>y.id?-1:0));
    used.add(pool[0].id);
    out.push({a:pool[0],f});
  });
  return out;
}
function topCarousel(items){
  const slide=(it,i)=>`<article class="tcar-sl${i===0?" on":""}" role="group" aria-roledescription="슬라이드" aria-label="${i+1}/${items.length} ${it.f.label} 톱 기사">
      <a class="tcar-a" href="#a-${it.a.id}">
        <span class="tcar-fig">${aph(it.a)}</span>
        <span class="tcar-kick" style="color:${it.f.c}">${it.f.emoji} ${it.f.label}</span>
        <h2>${esc(it.a.title)}</h2>
        <p>${esc(it.a.lead)}</p>
      </a></article>`;
  const dots=items.map((it,i)=>`<button type="button" class="tcar-dot${i===0?" on":""}" data-go="${i}" data-em="${it.f.emoji}" data-lb="${it.f.label}" data-c="${it.f.c}" style="--fc:${it.f.c}" title="${it.f.label}" aria-label="${i+1}번 ${it.f.label} 톱 기사"${i===0?' aria-current="true"':""}>${i+1}</button>`).join("");
  return `<div class="tcar" data-tcar role="region" aria-label="오늘의 분야별 톱 기사" aria-roledescription="캐러셀">
    <div class="tcar-vp"><div class="tcar-tr">${items.map(slide).join("")}</div></div>
    <div class="tcar-bar">
      <button type="button" class="tcar-ar" data-tcar-prev aria-label="이전 톱 기사">‹</button>
      <span class="tcar-now" data-tcar-now style="color:${items[0].f.c}">${items[0].f.emoji} ${items[0].f.label}</span>
      <div class="tcar-dots" role="group" aria-label="톱 기사 순서">${dots}</div>
      <button type="button" class="tcar-ar tcar-pause" data-tcar-pause aria-label="자동 넘김 멈춤" aria-pressed="false"><i></i></button>
      <button type="button" class="tcar-ar" data-tcar-next aria-label="다음 톱 기사">›</button>
    </div>
  </div>`;
}
let TCAR=null;
function mountTopCarousel(root){
  if(TCAR){clearInterval(TCAR.timer);TCAR=null}
  const car=root&&root.querySelector("[data-tcar]");
  if(!car)return;
  const vp=car.querySelector(".tcar-vp"),tr=car.querySelector(".tcar-tr"),
        sl=[...car.querySelectorAll(".tcar-sl")],dots=[...car.querySelectorAll("[data-go]")],
        now=car.querySelector("[data-tcar-now]"),pau=car.querySelector("[data-tcar-pause]");
  const N=sl.length;if(N<2)return;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  let i=0,paused=false,hover=false,drag=null;
  const place=(dx=0)=>{tr.style.transform=`translateX(calc(${-i*100}% + ${dx}px))`};
  function go(n){
    i=(n%N+N)%N;
    tr.style.transition="";place();
    sl.forEach((s,k)=>s.classList.toggle("on",k===i));
    dots.forEach((d,k)=>{d.classList.toggle("on",k===i);if(k===i)d.setAttribute("aria-current","true");else d.removeAttribute("aria-current")});
    now.textContent=dots[i].dataset.em+" "+dots[i].dataset.lb;
    now.style.color=dots[i].dataset.c||"";
  }
  const stop=()=>{if(TCAR){clearInterval(TCAR.timer);TCAR.timer=0}};
  const play=()=>{stop();if(!TCAR||reduced||paused||hover||drag)return;TCAR.timer=setInterval(()=>go(i+1),5000)};
  TCAR={timer:0};play();
  car.addEventListener("click",e=>{
    const b=e.target.closest("[data-go],[data-tcar-prev],[data-tcar-next],[data-tcar-pause]");if(!b)return;
    if(b.hasAttribute("data-tcar-pause")){
      paused=!paused;b.setAttribute("aria-pressed",paused?"true":"false");
      b.setAttribute("aria-label",paused?"자동 넘김 다시 시작":"자동 넘김 멈춤");
      paused?stop():play();return;
    }
    if(b.hasAttribute("data-tcar-prev"))go(i-1);
    else if(b.hasAttribute("data-tcar-next"))go(i+1);
    else go(Number(b.dataset.go)||0);
    play();
  });
  car.addEventListener("mouseenter",()=>{hover=true;stop()});
  car.addEventListener("mouseleave",()=>{hover=false;play()});
  car.addEventListener("focusin",stop);
  car.addEventListener("focusout",e=>{if(!car.contains(e.relatedTarget))play()});
  car.addEventListener("keydown",e=>{
    if(e.key==="ArrowLeft"){e.preventDefault();go(i-1);play()}
    else if(e.key==="ArrowRight"){e.preventDefault();go(i+1);play()}
  });
  const endDrag=()=>{
    if(!drag)return;
    const dx=drag.dx;drag=null;tr.style.transition="";
    if(Math.abs(dx)>Math.max(40,vp.clientWidth*0.12))go(dx<0?i+1:i-1);
    else place();
    play();
  };
  vp.addEventListener("pointerdown",e=>{
    if(e.pointerType==="mouse")return;
    drag={x:e.clientX,dx:0,id:e.pointerId};stop();tr.style.transition="none";place(0);
    try{vp.setPointerCapture(e.pointerId)}catch(_){}
  });
  vp.addEventListener("pointermove",e=>{
    if(!drag||e.pointerId!==drag.id)return;
    drag.dx=e.clientX-drag.x;place(drag.dx);
  });
  vp.addEventListener("pointerup",endDrag);
  vp.addEventListener("pointercancel",endDrag);
}
/* ── 🎁 KAF뉴스 포인트 참여 (kaf-points.js 가 그립니다) — 빠른 참여 줄 · 홈 참여 구역 · 기사 완독 도장 ── */
function kptQuickBar(){
  return `<div class="kpt-quick" role="navigation" aria-label="포인트 참여">
    <button type="button" class="kpt-qb" data-kpt-open="report"><span>📸</span>현장 제보 <b>+200P</b></button>
    <button type="button" class="kpt-qb" data-kpt-scroll="kptPollMount"><span>🗳️</span>오늘의 투표 <b>+30P</b></button>
    <button type="button" class="kpt-qb" data-kpt-scroll="kptQuizMount"><span>✅</span>농사 O/X 퀴즈 <b>+50P</b></button>
    <button type="button" class="kpt-qb" data-kpt-open="wallet"><span>🎁</span>내 포인트 <b data-kpt-quickbal>+P</b></button>
  </div>`;
}
function kptHomeZone(){
  return `<section class="kpt-zone" aria-label="오늘의 참여">
    <div class="kpt-report">
      <div><p class="kpt-kicker">📸 현장 제보 · 농사 사진</p><h2>밭에서 겪은 일, 사진 한 장으로 알려 주세요</h2><p>제보를 보내면 <b>+200P</b>, 기사에 채택되면 <b>+1,000P</b>를 더 드립니다.</p></div>
      <button type="button" class="kpt-btn" data-kpt-open="report">제보하고 +200P 받기</button>
    </div>
    <div class="kpt-grid">
      <div id="kptPollMount" class="kpt-mount"></div>
      <div id="kptQuizMount" class="kpt-mount"></div>
    </div>
  </section>`;
}
function kptReadBlock(a){
  return `<div class="kpt-read" data-kpt-read="${esc(a.id)}">
    <div class="kpt-read-t"><b>📖 이 기사 다 읽고 +30P 받기</b><span data-kpt-read-hint>본문 끝까지 내리면 버튼이 켜집니다</span></div>
    <button type="button" class="kpt-read-btn" data-kpt-read-btn disabled>끝까지 읽었어요 · +30P 받기</button>
  </div>`;
}
function home(){
  const L=A.filter(live);
  if(!L.length)return `<p class="empty">기사를 준비하고 있습니다.</p>`;
  const slides=topSlides(),car=slides.length>=2;
  const h=car?slides[0].a:(L.find(a=>a.top)||L[0]);
  const skip=new Set(car?slides.map(s=>s.a.id):[h.id]);
  const rest=L.filter(a=>!skip.has(a.id)),subs=rest.slice(0,2),heads=rest.slice(2,6);
  const secs=Object.keys(CATS).map(c=>{
    const l=of(c).filter(live);
    if(c==="tech"){const lv=vsec("lecture").slice(0,4);if(!lv.length)return "";
      return `<section class="sec"><div class="sec-h"><h2>${cn(c)}</h2><a href="#tech">더보기 ›</a></div><a class="lead" href="${yurl(lv[0].id,lv[0].kind)}">${ph(cc(c),"영상 강의",lv[0].id,true)}<h3 class="t">${esc(lv[0].title)}</h3></a><ul>${lv.slice(1).map(v=>`<li><a class="t" href="${yurl(v.id,v.kind)}">${esc(v.title)}</a></li>`).join("")}</ul></section>`}
    if(!l.length)return "";
    return `<section class="sec"><div class="sec-h"><h2>${cn(c)}</h2><a href="#${c}">더보기 ›</a></div>
      <a class="lead" href="#a-${l[0].id}">${aph(l[0])}<h3 class="t">${esc(l[0].title)}</h3><p class="meta">${esc(l[0].lead)}</p></a>
      ${l.length>1?`<ul>${l.slice(1,4).map(a=>`<li><a class="t" href="#a-${a.id}">${esc(a.title)}</a></li>`).join("")}</ul>`:""}</section>`}).join("");
  const voice=vsec("voice"),news=vsec("news"),shorts=vsec("shorts");
  return `${kptQuickBar()}<div class="top">
    <div class="top-main">
    <div class="top-row">
    <article class="hero">${car?topCarousel(slides):`<a href="#a-${h.id}">${aph(h)}<h2 class="t">${esc(h.title)}</h2><p>${esc(h.lead)}</p></a>`}
      <div class="subs">${subs.map(a=>alink(a,`${aph(a)}<h3 class="t">${esc(a.title)}</h3>`)).join("")}</div></article>
    <div class="heads">${heads.map(a=>alink(a,`<span class="kick">${cn(a.cat)}${a.sponsored?` · <em class="spn">제품 소개</em>`:""}</span><h3 class="t">${esc(a.title)}</h3><p>${esc(a.lead)}</p>`)).join("")}${adsOf("side").slice(0,1).map(adBox).join("")}</div>
    </div>
    ${dlSection()}
    ${marketWidget()}
    </div>
    ${side()}
  </div>
  ${kptHomeZone()}
  ${podHome()}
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
      ${bodyHTML(a)}
      ${prodBlock(a)}
      ${a.sponsored?"":adsOf("article").slice(0,1).map(adBand).join("")}
      ${src?`<div class="srcbox"><b>근거 자료</b><ul>${src}</ul></div>`:""}
      <div class="share"><button class="k" data-share="${a.id}">이 기사 보내기</button><button data-copy="${a.id}">주소 복사</button></div>
      ${kptReadBlock(a)}
      <div id="kptQuizMount" class="kpt-mount"></div>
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
  const kafHref=x.kaf?esc(x.kaf):"#comments";
  return `<article class="cm">
    <p class="kick">${f} · ${fmt(x.date)} 기준</p>
    <h3 class="t"><a href="${kafHref}">${esc(v.title)}</a></h3>
    <p class="meta">${esc(v.channel||"")} · 댓글 ${num(v.comments)}개${v.delta?` (하루 새 ${num(v.delta)}개 늘어남)`:""} · 조회 ${num(v.views)}회</p>
    ${x.summary?`<p>${esc(x.summary)}</p>`:""}
    ${full&&st?`<div class="cm-st">${[["찬성·공감","agree"],["반대·비판","disagree"],["분노","anger"],["불안·걱정","worry"]].filter(k=>st[k[1]]!=null).map(k=>`<span><b>${esc(st[k[1]])}%</b>${k[0]}</span>`).join("")}</div>`:""}
    ${iss?`<p class="cm-h">댓글이 가장 많이 말한 것</p><ol class="cm-l">${iss}</ol>`:""}
    ${full&&top?`<p class="cm-h">공감을 많이 받은 댓글</p><ul class="cm-q">${top}</ul>`:""}
    ${x.meaning?`<p class="cm-m"><b>여론의 뜻</b> ${esc(x.meaning)}</p>`:""}
    <div class="cm-actions">${x.kaf?`<a class="main" href="${kafHref}">기사 읽기 ›</a>`:""}${x.our_video?`<a href="${esc(x.our_video)}" target="_blank" rel="noopener">한국농수산TV 영상 보기</a>`:""}<a href="${KAKAO}" target="_blank" rel="noopener">의견·제보 남기기</a></div>
    <p class="cm-src">원본 반응: ${esc(v.channel||"")} · <a href="https://www.youtube.com/watch?v=${esc(v.id)}" target="_blank" rel="noopener noreferrer">외부 영상 보기</a></p>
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
    ${lead?`<div class="p-lead"><p class="kick">${cn(lead.cat)}</p><h2><a href="#a-${lead.id}">${esc(lead.title)}</a></h2><p class="sub">${esc(lead.lead)}</p><div class="p-cols">${btext(lead).map(p=>`<p>${esc(p)}</p>`).join("")}</div></div>`:`<p class="empty">고른 분야에 새 기사가 없습니다. 분야를 더 골라 보십시오.</p>`}
    <div class="p-rest">
      ${dls.length?`<div class="p-dl"><b>놓치면 안 되는 마감</b>${dls.map(a=>`<div>${esc(a.deadlineLabel||a.title)}<span>${fmt(a.deadline)}까지</span></div>`).join("")}</div>`:""}
      ${rest.map(a=>`<div class="p-it"><p class="kick">${cn(a.cat)}</p><h3><a href="#a-${a.id}">${esc(a.title)}</a></h3><p class="ld">${esc(a.lead)}</p>${btext(a).slice(0,2).map(p=>`<p>${esc(p)}</p>`).join("")}</div>`).join("")}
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

/* ⭐ 내 맞춤 뉴스 — 주제·작물·지역 3축을 골라 기사를 거르고, 맞춤 링크와 알림까지 연결한다.
   조건은 이 기기의 localStorage(kaf_fit_v1)에 저장되고, 기사 본문·제목·요약·분야·작물 태그의 낱말로 맞춘다. */
const FIT_REGION_WORDS={
  metro:["수도권","경기","인천","서울","수원","화성","안성","평택","이천시","여주","용인","파주","김포","강화군","포천","양평","가평","남양주","시흥","안산","부천","성남","고양","의정부","연천","옹진"],
  gangwon:["강원","춘천","원주","강릉","태백","속초","삼척","홍천","횡성","영월","평창","정선","철원","화천","양구","인제","양양","대관령","향로봉","설악","동해안","동해"],
  chungcheong:["충북","충남","충청","대전","세종","청주","충주","제천","단양","음성군","진천","보령","홍성","예산군","서산","당진","태안","아산","천안","공주","부여군","논산","금산","옥천","영동","괴산"],
  jeolla:["전남","전북","전라","광주","전주","순창","장흥","진도군","나주","목포","여수","순천","무안군","해남","완도","고흥","보성","담양","곡성","구례","함평","영광군","장성군","화순","강진군","신안군","영암","정읍","남원","김제","부안","군산","익산","고창","임실","장수군","진안","무주","남해"],
  gyeongsang:["경남","경북","경상","부산","울산","창원","진주","사천","양산시","거제","통영","하동","산청","함양","거창","합천","밀양","창녕","의령","김해","포항","경주","김천","안동","구미","영주시","영천","상주시","문경","칠곡","성주","고령군","군위","청도군","봉화","영덕","울진","예천","의성","남해","동해안"],
  jeju:["제주","서귀포","감귤","한라산"]
};
const FIT_REGION_SPECIAL={
  "경기":"re:(^|[^가-힣])경기(?!\\s?(?:침체|부진|회복|전망|지표|둔화|불황|성장|소비|흐름|상황|영향|타격))",
  "부산":"re:(^|[^가-힣])부산(?!물)"
};
const FIT_REGION_LABEL={metro:["수도권","경기·인천"],gangwon:["강원",""],chungcheong:["충청",""],jeolla:["전라",""],gyeongsang:["경상",""],jeju:["제주",""]};
const FIT={
  topics:[
    {id:"weather",label:"기상특보·재해",cats:["weather"],kw:["대설","폭설","호우","풍랑","한파","태풍","강풍","우박","홍수","가뭄","냉해","특보","주의보","경보","예비특보","영하","적설","강수","기온","폭우","겨울비","장마"]},
    {id:"support",label:"지원금·보조금",cats:["support"],kw:["지원금","직불","보조금","보조사업","지원사업","장학금","재난지원금","융자"]},
    {id:"pest",label:"병해충·재배법",cats:["tech"],kw:["병해충","병해","re:(^|[^가-힣])충해","곰팡이","바이러스","방제","재배","파종","육묘","전정","시비","살포","예찰","잿빛","노균","응애","진딧물"]},
    {id:"machine",label:"농기계·스마트팜",cats:["machine"],kw:["트랙터","농기계","이앙기","드론","스마트팜","위성","자율주행","전지가위","농자재","부품","농기구"]},
    {id:"global",label:"해외농업",cats:[],kw:["해외","일본","중국","미국","유럽","인도","베트남","태국","국제","수출","수입","아그리노트","바이엘","얀마","이세키","kioti"]},
    {id:"livestock",label:"축산·수산·곤충",cats:["livestock","fishery"],kw:["축산","축사","가축","한우","돼지","닭고기","산란계","육계","오리농장","가금","구제역","방역","조류인플루엔자","수산","어업","re:(^|[^가-힣])어가","어선","양식장","양봉","꿀벌","곤충","누에"]}
  ],
  crops:[
    {id:"greens",label:"딸기·과채류",kw:["딸기","토마토","고추","오이","참외","멜론","수박","호박","파프리카","과채"]},
    {id:"fruit",label:"사과·배·과수",kw:["사과","과수","감귤","포도","복숭아","자두","매실","단감","대추","키위"]},
    {id:"field",label:"배추·마늘·노지",kw:["배추","마늘","양파","월동무","노지","고랭지","양배추","당근","감자","고구마"]},
    {id:"rice",label:"벼·밭작물",kw:["벼","쌀","콩","팥","녹두","보리","re:(^|[^가-힣])밀([^가-힣]|$)","메밀","정부보급종","못자리","수도작","이앙","밭작물","맥류"]},
    {id:"greenhouse",label:"시설하우스 전반",kw:["하우스","온실","시설원예","관수","차광","보온","환기","상토","필름","육묘","비닐"]},
    {id:"livestock",label:"축산·수산",kw:["축산","축사","한우","돼지","닭고기","산란계","육계","가금","구제역","수산","어업","re:(^|[^가-힣])어가","어선","양식장","양봉","꿀벌","곤충"]}
  ],
  regions:[{id:"all",label:"전국",sub:"",all:true}].concat(Object.keys(FIT_REGION_WORDS).map(id=>({
    id:id,label:FIT_REGION_LABEL[id][0],sub:FIT_REGION_LABEL[id][1],
    kw:FIT_REGION_WORDS[id].map(w=>FIT_REGION_SPECIAL[w]||("re:(^|[^가-힣])"+w))
  })))
};
const FIT_STORE="kaf_fit_v1";
const fitNorm=s=>String(s||"").toLowerCase().replace(/\s+/g," ");
const FIT_RE={};
function fitCount(t,kw){
  if(kw.startsWith("re:")){
    let r=FIT_RE[kw]; if(r===undefined){ try{r=FIT_RE[kw]=new RegExp(kw.slice(3),"g")}catch(_){r=FIT_RE[kw]=null} }
    if(!r)return 0; let n=0,m; r.lastIndex=0; while((m=r.exec(t))){n++; if(m.index===r.lastIndex)r.lastIndex++;} return n;
  }
  let n=0,i=0; while((i=t.indexOf(kw,i))>=0){n++;i+=kw.length;} return n;
}
function fitHay(a){
  if(a._fh===undefined)a._fh=fitNorm([a.title,a.lead,(a.crops||[]).join(" "),cn(a.cat)].join(" "));
  if(a._fb===undefined)a._fb=fitNorm(btext(a).join(" "));
}
function fitOptHit(a,o,isRegion){
  if(!isRegion&&o.cats&&o.cats.includes(a.cat))return true;
  fitHay(a);
  const need=isRegion?1:2;
  for(const kw of (o.kw||[])){
    if(fitCount(a._fh,kw)>0)return true;
    if(fitCount(a._fb,kw)>=need)return true;
  }
  return false;
}
const fitOpt=(key,id)=>FIT[key].find(o=>o.id===id)||null;
function fitNormalize(f){
  f=f||{};
  const ok=(k,arr)=>(Array.isArray(arr)?arr:[]).filter(id=>FIT[k].some(o=>o.id===id));
  const out={topics:ok("topics",f.topics),crops:ok("crops",f.crops),regions:ok("regions",f.regions)};
  if(out.regions.includes("all"))out.regions=["all"];
  return out;
}
function fitLoad(){try{return fitNormalize(JSON.parse(localStorage.getItem(FIT_STORE)||"{}"))}catch(_){return {topics:[],crops:[],regions:[]}}}
function fitSave(f){try{localStorage.setItem(FIT_STORE,JSON.stringify(fitNormalize(f)))}catch(_){}}
const fitActive=f=>!!(f.topics.length||f.crops.length||f.regions.length);
function fitMatch(a,f){
  const T=f.topics.map(id=>fitOpt("topics",id)).filter(Boolean);
  const C=f.crops.map(id=>fitOpt("crops",id)).filter(Boolean);
  const R=f.regions.filter(id=>id!=="all").map(id=>fitOpt("regions",id)).filter(Boolean);
  if(T.length&&!T.some(o=>fitOptHit(a,o,false)))return false;
  if(C.length&&!C.some(o=>fitOptHit(a,o,false)))return false;
  if(R.length&&!R.some(o=>fitOptHit(a,o,true)))return false;
  return true;
}
function fitList(f){f=f||fitLoad();return A.filter(a=>live(a)&&fitMatch(a,f));}
function fitLabelList(f){
  const out=[];
  ["topics","crops","regions"].forEach(k=>f[k].forEach(id=>{const o=fitOpt(k,id);if(o)out.push(o.label)}));
  return out;
}
function fitFeedHtml(L,f){
  if(!L.length)return `<p class="empty fit-empty">고른 조건에 맞는 기사가 아직 없습니다.<br>조건을 하나 줄이거나 넓혀 보세요.<br><button class="btn" type="button" data-fit-reset>고른 조건 모두 지우기</button></p>`;
  return `<div class="list">${L.map(a=>alink(a,`${aph(a)}<span><span class="kick">${cn(a.cat)}${live(a)?"":" · 마감"}</span><h3 class="t">${esc(a.title)}</h3><p>${esc(a.lead)}</p><span class="meta">${fmt(a.date)}${a.deadline?` · ${live(a)?"마감 "+fmt(a.deadline):"마감된 사업"}`:""}</span></span>`)).join("")}</div>`;
}
function fitPage(){
  const f=fitLoad(),L=fitList(f),names=fitLabelList(f);
  const axis=(key,title)=>`<div class="fit-ax"><b>${title}</b><div class="fit-chips">${FIT[key].map(o=>`<label class="fit-chip${f[key].includes(o.id)?" on":""}"><input type="checkbox" data-fit="${key}" data-fit-id="${o.id}" ${f[key].includes(o.id)?"checked":""}>${esc(o.label)}${o.sub?`<small>${esc(o.sub)}</small>`:""}</label>`).join("")}</div></div>`;
  return `<div class="cols"><section>
    <h1 class="page-h">⭐ 내 맞춤 뉴스<span class="fit-count" id="fitCount">${L.length}건</span></h1>
    <p class="fit-lead">기르는 작물과 사는 지역, 관심 있는 소식을 고르면 꼭 필요한 기사만 모아 드립니다. 고른 조건은 이 기기에 저장되고, 내 맞춤 링크로 카톡·문자에 보내 가족과 함께 받아 볼 수 있습니다.</p>
    <div class="fit-actions">
      <button class="btn solid" type="button" data-fit-open>⚙ 맞춤 설정</button>
      <button class="btn" type="button" data-fit-copy>내 맞춤 링크 복사</button>
      <button class="btn" type="button" data-notify-open>🔔 맞춤 알림 받기</button>
    </div>
    <div class="fit-set" id="fitset">
      ${axis("topics","① 어떤 소식이 궁금하세요? <small>여러 개 고를 수 있어요</small>")}
      ${axis("crops","② 무엇을 기르세요? <small>여러 개 고를 수 있어요</small>")}
      ${axis("regions","③ 어디에 계세요? <small>하나만 또는 전국</small>")}
      <div class="fit-setfoot"><button class="btn" type="button" data-fit-reset>고른 조건 모두 지우기</button></div>
    </div>
    <p class="fit-sum" id="fitSum">${names.length?"고른 조건: <b>"+esc(names.join(" · "))+"</b>":"아직 고른 조건이 없습니다. 위에서 주제·작물·지역 중 하나 이상 골라 주세요. 지금은 전체 최신 기사를 보여 드립니다."}</p>
    <div class="sec-h"><h2>내 맞춤 뉴스</h2><span class="fit-count" id="fitCount2">${L.length}건</span></div>
    <div id="fitFeed">${fitFeedHtml(L,f)}</div>
  </section>${side()}</div>`;
}
function refreshFitUI(){
  const f=fitLoad(),L=fitList(f);
  document.querySelectorAll("[data-fit]").forEach(i=>{const on=f[i.dataset.fit].includes(i.dataset.fitId);i.checked=on;const lb=i.closest(".fit-chip");if(lb)lb.classList.toggle("on",on)});
  const feed=document.getElementById("fitFeed");if(feed)feed.innerHTML=fitFeedHtml(L,f);
  const c1=document.getElementById("fitCount"),c2=document.getElementById("fitCount2");if(c1)c1.textContent=L.length+"건";if(c2)c2.textContent=L.length+"건";
  const sum=document.getElementById("fitSum");
  if(sum){const names=fitLabelList(f);sum.innerHTML=names.length?"고른 조건: <b>"+esc(names.join(" · "))+"</b>":"아직 고른 조건이 없습니다. 위에서 주제·작물·지역 중 하나 이상 골라 주세요. 지금은 전체 최신 기사를 보여 드립니다."}
  const b=document.querySelector("[data-gnb-fit-badge]");if(b){b.textContent=L.length;b.hidden=!fitActive(f)}
  syncPushTags();
}
function fitApplyQuery(){
  if(PID)return false;
  const q=new URLSearchParams(location.search);
  if(!["topics","crops","regions"].some(k=>q.has(k)))return false;
  const pick=(k,str)=>String(str||"").split(",").map(s=>s.trim()).filter(s=>FIT[k].some(o=>o.id===s));
  const f=fitNormalize({topics:pick("topics",q.get("topics")),crops:pick("crops",q.get("crops")),regions:pick("regions",q.get("regions"))});
  fitSave(f);
  try{history.replaceState(null,"",location.pathname+"#fit")}catch(_){}
  try{if(window.gtag)gtag("event","fit_link_open",{topics:f.topics.join(","),crops:f.crops.join(","),regions:f.regions.join(",")})}catch(_){}
  return true;
}
let toastT=0;
function toast(msg){const el=document.getElementById("toast");if(!el)return;el.textContent=msg;el.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>{el.hidden=true},2800)}

/* 맞춤 알림 — 앱을 열 때 새 맞춤 기사를 서비스워커 알림으로 띄우고, 누르면 기사 주소를 연다.
   data/push_config.json 에 OneSignal App ID를 넣으면 앱을 닫아 둬도 오는 서버 푸시로 바뀐다. */
const NOTI_SEEN="kaf_noti_seen",NOTI_LAST="kaf_noti_last";
function notiSeen(){try{const v=JSON.parse(localStorage.getItem(NOTI_SEEN)||"[]");return Array.isArray(v)?v:[]}catch(_){return[]}}
function notiSetSeen(ids){try{localStorage.setItem(NOTI_SEEN,JSON.stringify([...new Set(ids)].slice(-500)))}catch(_){}}
const notiOK=()=>("Notification" in window);
function notiState(){
  if(!notiOK())return {cls:"no",text:"이 브라우저는 알림 기능을 지원하지 않습니다. ② 카카오톡 채널로 소식을 받아 보세요."};
  if(Notification.permission==="granted"){let last="";try{const t=Number(localStorage.getItem(NOTI_LAST)||0);if(t)last=" · 마지막 확인 "+new Date(t).toLocaleString("ko-KR",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})}catch(_){}return {cls:"ok",text:"알림 켜짐"+last}}
  if(Notification.permission==="denied")return {cls:"no",text:"알림이 차단되어 있습니다. 주소창의 자물쇠(사이트 설정) → 알림 → 허용으로 바꿔 주세요."};
  return {cls:"",text:"알림이 아직 꺼져 있습니다. [알림 켜기]를 눌러 주세요."};
}
function renderNotify(){
  const st=document.getElementById("nmStatus");if(st){const s=notiState();st.textContent=s.text;st.className="nm-st"+(s.cls?" "+s.cls:"")}
  const allow=document.getElementById("nmAllow");if(allow){const on=notiOK()&&Notification.permission==="granted";allow.textContent=on?"✓ 알림 켜짐":"알림 켜기";allow.disabled=on}
  const cur=document.getElementById("nmCur");if(cur){const f=fitLoad(),names=fitLabelList(f);cur.innerHTML="내 맞춤 조건: <b>"+(names.length?esc(names.join(" · ")):"아직 없음")+"</b>"+(names.length?"":' <a href="#fit" data-notify-close>조건 고르기 ›</a>')}
  const installed=matchMedia("(display-mode: standalone)").matches||navigator.standalone||false;
  const isIOS=/iPhone|iPad|iPod/i.test(navigator.userAgent||"");
  const btn=document.getElementById("nmInstall"),desc=document.getElementById("nmInstallDesc"),ios=document.getElementById("nmIosGuide");
  if(btn&&desc&&ios){
    if(installed){desc.textContent="이미 KAF뉴스가 홈 화면 앱으로 설치되어 있습니다.";btn.hidden=true;ios.hidden=true}
    else if(window.__kafDP){desc.textContent="아래 버튼을 누르면 휴대폰 홈 화면에 KAF뉴스 아이콘이 바로 생깁니다.";btn.hidden=false;ios.hidden=true}
    else if(isIOS){desc.textContent="아이폰은 사파리에서 홈 화면에 추가한 뒤, 그 앱에서 알림을 켤 수 있습니다.";btn.hidden=true;ios.hidden=false}
    else {desc.textContent="브라우저 메뉴(⋮ 또는 ≡) → '홈 화면에 추가'(또는 '앱 설치')를 누르면 됩니다.";btn.hidden=true;ios.hidden=true}
  }
}
function openNotify(){const m=document.getElementById("notifyModal");if(!m)return;renderNotify();m.hidden=false;try{document.documentElement.style.overflow="hidden"}catch(_){}}
function closeNotify(){const m=document.getElementById("notifyModal");if(m)m.hidden=true;try{document.documentElement.style.overflow=""}catch(_){}}
async function showFitNotification(title,opt){
  opt=opt||{};const url=opt.url||(location.origin+"/#fit");
  const o={body:opt.body||"",icon:"/icons/icon-192.png",badge:"/icons/icon-192.png",tag:opt.tag||"kaf-fit",data:{url:url}};
  try{const reg=("serviceWorker" in navigator)?await navigator.serviceWorker.getRegistration():null;if(reg&&reg.showNotification){await reg.showNotification(title,o);return true}}catch(_){}
  try{if(notiOK()&&Notification.permission==="granted"){const n=new Notification(title,o);n.onclick=()=>{window.focus();location.href=url;n.close()};return true}}catch(_){}
  return false;
}
async function askNotify(){
  const f=fitLoad();
  if(!fitActive(f)){toast("먼저 내 맞춤 조건(주제·작물·지역)을 하나 이상 골라 주세요.");return}
  if(!notiOK()){toast("이 브라우저는 알림을 지원하지 않습니다. ② 카카오톡 채널을 이용해 주세요.");return}
  const os=window.__kafOneSignal;
  if(os&&os.Notifications&&os.Notifications.requestPermission){try{await os.Notifications.requestPermission()}catch(_){}}
  if(notiOK()&&Notification.permission==="default"){try{await Notification.requestPermission()}catch(_){}}
  if(!notiOK()||Notification.permission!=="granted"){toast(notiOK()&&Notification.permission==="denied"?"알림이 차단되었습니다. 주소창의 자물쇠(사이트 설정)에서 알림을 허용으로 바꿔 주세요.":"알림 권한을 받지 못했습니다.");renderNotify();return}
  notiSetSeen(fitList(f).map(a=>a.id));
  try{localStorage.setItem(NOTI_LAST,String(Date.now()))}catch(_){}
  await showFitNotification("KAF뉴스 맞춤 알림을 켰습니다",{body:"고른 조건에 맞는 새 기사가 올라오면 알려 드립니다.",url:location.origin+"/#fit",tag:"kaf-welcome"});
  toast("알림을 켰습니다. 새 맞춤 기사가 올라오면 제목과 함께 알려 드립니다.");
  renderNotify();
  try{if(window.gtag)gtag("event","fit_notify_on",{topics:f.topics.join(","),crops:f.crops.join(","),regions:f.regions.join(",")})}catch(_){}
}
async function testNotify(){
  if(!notiOK()||Notification.permission!=="granted"){toast("먼저 [알림 켜기]로 알림을 허용해 주세요.");return}
  const a=fitList(fitLoad())[0]||A[0];if(!a){toast("기사를 불러오는 중입니다.");return}
  const ok=await showFitNotification(a.title,{body:"KAF뉴스 · "+cn(a.cat)+" — 눌러서 기사 보기",url:aurl(a.id),tag:"kaf-test-"+a.id});
  toast(ok?"테스트 알림을 보냈습니다. 알림을 누르면 이 기사가 열립니다.":"알림을 보내지 못했습니다. 브라우저의 알림 권한을 확인해 주세요.");
}
async function checkFitNews(){
  try{localStorage.setItem(NOTI_LAST,String(Date.now()))}catch(_){}
  if(!notiOK()||Notification.permission!=="granted")return 0;
  const f=fitLoad();if(!fitActive(f))return 0;
  const L=fitList(f);if(!L.length)return 0;
  const seen=new Set(notiSeen());
  const fresh=L.filter(a=>!seen.has(a.id));
  if(!fresh.length){renderNotify();return 0}
  const show=fresh.slice(0,3);
  for(const a of show)await showFitNotification(a.title,{body:"KAF뉴스 · "+cn(a.cat)+" · "+String(a.lead||"").slice(0,90),url:aurl(a.id),tag:"kaf-"+a.id});
  if(fresh.length>show.length)await showFitNotification("내 맞춤 뉴스 "+fresh.length+"건이 새로 올라왔습니다",{body:"눌러서 내 맞춤 뉴스 전체 보기",url:location.origin+"/#fit",tag:"kaf-fit-more"});
  notiSetSeen([...notiSeen(),...fresh.map(a=>a.id)]);
  renderNotify();
  return fresh.length;
}
let pollT=0;
async function pollFitNews(){
  const now=Date.now();if(now-pollT<60000)return;pollT=now;
  try{
    const arr=await fetch("data/articles.json",{cache:"no-cache"}).then(r=>r.json());
    if(Array.isArray(arr)){arr.sort((x,y)=>x.date<y.date?1:x.date>y.date?-1:(y.top?1:0)-(x.top?1:0));A=arr;if(document.getElementById("fitFeed"))refreshFitUI()}
  }catch(_){}
  await checkFitNews();
}
async function initPush(){
  let cfg=null;try{cfg=await fetch("data/push_config.json",{cache:"no-cache"}).then(r=>r.json())}catch(_){return}
  window.KAF_PUSH=cfg||{};
  const appId=String((cfg&&cfg.onesignal_app_id)||"").trim();
  if(!appId)return;
  try{
    if(!window.OneSignalDeferred){
      await new Promise((res,rej)=>{const s=document.createElement("script");s.src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";s.defer=true;s.onload=res;s.onerror=rej;document.head.appendChild(s)});
    }
    window.OneSignalDeferred=window.OneSignalDeferred||[];
    window.OneSignalDeferred.push(async function(OneSignal){
      try{
        await OneSignal.init({appId:appId,safari_web_id:(cfg.safari_web_id||undefined),serviceWorkerPath:"OneSignalSDKWorker.js",serviceWorkerParam:{scope:"/"}});
        window.__kafOneSignal=OneSignal;syncPushTags();renderNotify();
        try{OneSignal.Notifications.addEventListener("permissionChange",()=>renderNotify())}catch(_){}
      }catch(_){}
    });
  }catch(_){}
}
function syncPushTags(){
  const os=window.__kafOneSignal;if(!os)return;
  const f=fitLoad();
  try{os.User.addTags({fit_topics:f.topics.join(","),fit_crops:f.crops.join(","),fit_regions:f.regions.join(",")})}catch(_){}
}
document.addEventListener("change",e=>{
  const inp=e.target.closest("[data-fit]");if(!inp)return;
  const key=inp.dataset.fit,id=inp.dataset.fitId,f=fitLoad();
  if(key==="regions"){
    if(inp.checked)f.regions=id==="all"?["all"]:f.regions.filter(x=>x!=="all"&&x!==id).concat(id);
    else f.regions=f.regions.filter(x=>x!==id);
  }else{
    f[key]=inp.checked?[...new Set([...f[key],id])]:f[key].filter(x=>x!==id);
  }
  fitSave(f);refreshFitUI();
  try{if(window.gtag)gtag("event","fit_pick",{topics:f.topics.join(","),crops:f.crops.join(","),regions:f.regions.join(",")})}catch(_){}
});
document.addEventListener("click",async e=>{
  if(e.target.id==="notifyModal"){closeNotify();return}
  if(e.target.closest("[data-notify-close]")){closeNotify();return}
  const setBtn=e.target.closest("[data-fit-settings],[data-fit-open]");
  if(setBtn){
    e.preventDefault();
    const go=()=>{const el=document.getElementById("fitset");if(el){el.scrollIntoView({behavior:"smooth",block:"start"});el.classList.remove("pulse");void el.offsetWidth;el.classList.add("pulse");setTimeout(()=>el.classList.remove("pulse"),1500)}};
    if(location.hash==="#fit"){go()}else{location.hash="#fit";setTimeout(go,40)}
    return;
  }
  if(e.target.closest("[data-fit-reset]")){fitSave({topics:[],crops:[],regions:[]});refreshFitUI();toast("고른 조건을 모두 지웠습니다.");return}
  if(e.target.closest("[data-fit-copy]")){
    const b=e.target.closest("[data-fit-copy]"),f=fitLoad(),q=new URLSearchParams();
    if(f.topics.length)q.set("topics",f.topics.join(","));
    if(f.crops.length)q.set("crops",f.crops.join(","));
    if(f.regions.length)q.set("regions",f.regions.join(","));
    const qs=q.toString(),url=location.origin+"/"+(qs?"?"+qs:"")+"#fit";
    const done=()=>{const t=b.textContent;b.textContent="✓ 맞춤 링크를 복사했습니다";toast("내 맞춤 링크를 복사했습니다. 카톡이나 문자로 보내 보세요.");setTimeout(()=>{b.textContent=t},2200)};
    try{await navigator.clipboard.writeText(url);done()}catch(_){prompt("주소를 길게 눌러 복사하십시오",url)}
    try{if(window.gtag)gtag("event","fit_link_copy",{topics:f.topics.join(","),crops:f.crops.join(","),regions:f.regions.join(",")})}catch(_){}
    return;
  }
  if(e.target.closest("[data-notify-open]")){e.preventDefault();openNotify();return}
  if(e.target.closest("[data-notify-allow]")){askNotify();return}
  if(e.target.closest("[data-notify-test]")){testNotify();return}
  if(e.target.id==="nmInstall"){
    const p=window.__kafDP;
    if(p){try{p.prompt();await p.userChoice}catch(_){}window.__kafDP=null;const bar=document.getElementById("addhome");if(bar)bar.style.display="none";renderNotify()}
    return;
  }
});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){const m=document.getElementById("notifyModal");if(m&&!m.hidden)closeNotify()}});

/* 기사 검색 — 주소는 #search/검색어. 제목·요약·본문·분야·작물·근거 기관에서 찾는다 */
const SCHIPS=["폭설","구제역","직불금","청년농","양식","농작물 보험","딸기"];
const norm=s=>String(s||"").toLowerCase().replace(/\s+/g," ");
const terms=q=>norm(q).split(" ").filter(Boolean).slice(0,6);
const hl=(s,t)=>{let h=esc(s);t.forEach(w=>{const k=esc(w).replace(/[.*+?^${}()|[\]\\]/g,"\\$&");h=h.replace(new RegExp(k,"gi"),m=>`<mark>${m}</mark>`)});return h};
function searchHits(q){
  const t=terms(q);if(!t.length)return {t,arts:[],vids:[]};
  const arts=A.map(a=>{
    const ti=norm(a.title),le=norm(a.lead),all=[ti,le,norm(btext(a).join(" ")),norm(cn(a.cat)),norm((a.crops||[]).join(" ")),norm((a.src||[]).map(s=>s.name).join(" ")),norm(a.deadlineLabel)].join(" ");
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
  const id=b.dataset.share||b.dataset.copy,a=A.find(x=>x.id===id)||(window.KAFEN||{})[id];if(!a)return;
  if(b.dataset.share&&navigator.share){try{await navigator.share({title:a.title,text:a.title,url:aurl(id)})}catch(_){}return}
  try{await navigator.clipboard.writeText(aurl(id));b.textContent="주소를 복사했습니다"}catch(_){prompt("주소를 길게 눌러 복사하십시오",aurl(id))}
});
const gnb=document.getElementById("gnb"),view=document.getElementById("view");
function route(){
  const h=PID&&!location.hash?"a-"+PID:(location.hash||"#home").slice(1);
  let html,on="home";
  const a=h.startsWith("a-")?(A.find(x=>x.id===h.slice(2))||(window.KAFEN||{})[h.slice(2)]):null;
  if(PID&&!location.hash&&!a)return;
  if(a){html=art(a);on=a.cat}
  else if(CATS[h]){html=cat(h);on=h}
  else if(h==="voice"||(h.startsWith("voice-")&&WHO[h.slice(6)])){html=voicePage(h.slice(6)||null);on="voice"}
  else if(h==="comments"){html=commentsPage();on="comments"}
  else if(h==="podcast"){html=podcastPage();on=h}
  else if(h==="video"){html=videoPage();on=h}
  else if(h==="my"){html=myPage();on=h}
  else if(h==="market"){html=marketPage();on="market"}
  else if(h==="fit"){html=fitPage();on="fit"}
  else if(h==="ranking"||h.startsWith("ranking-")||h.startsWith("ranking/")){const rid=h.replace(/^ranking[-/]/,"");html=rankingPage(rid||null);on="ranking"}
  else if(h==="search"||h.startsWith("search/")){let q="";try{q=decodeURIComponent(h.slice(7))}catch(_){q=h.slice(7)}html=searchPage(q);on="search"}
  else if(h==="archive"||h.indexOf("archive/")===0||h.indexOf("date/")===0){html=window.KAFArchive?window.KAFArchive.page(h):`<p class="empty">날짜별 신문을 불러오지 못했습니다.</p>`;on="archive"}
  else if(DOCS[h]){html=doc(h);on=""}
  else html=home();
  view.innerHTML=html;
  podBind(view);
  mountTopCarousel(view);
  if(window.KAF_POINTS&&window.KAF_POINTS.onRoute)window.KAF_POINTS.onRoute();
  if(on==="ranking")mountCoupangBanner();
  document.title=a?a.title+" - KAF뉴스":(on==="fit"?"⭐ 내 맞춤 뉴스 - KAF뉴스":on==="market"?"📈 도매시세 - KAF뉴스":on==="ranking"?"🔥 실시간 농어민 검색순위 - KAF뉴스":on==="archive"?"📅 날짜별 신문 - KAF뉴스":"KAF뉴스");
  const ffit=fitLoad(),fcnt=fitList(ffit).length,fact=fitActive(ffit);
  gnb.innerHTML=`<a href="#home" class="${on==="home"?"on":""}">전체</a>`
    +`<a href="#fit" class="gnb-fit${on==="fit"?" on":""}">⭐ 내 맞춤<span class="fit-badge" data-gnb-fit-badge ${fact?"":"hidden"}>${fcnt}</span></a>`
    +`<a href="#fit" class="gnb-set" data-fit-settings="1">맞춤 설정</a>`
    +`<a href="#ranking" class="gnb-rk${on==="ranking"?" on":""}">🏆 인기순위</a>`
    +`<a href="#archive" class="gnb-arc${on==="archive"?" on":""}">📅 날짜별 신문</a>`
    +Object.keys(CATS).map(c=>`<a href="#${c}" class="${on===c?"on":""}">${cn(c)}</a>`).join("")
    +Object.keys(EXTRA).map(c=>`<a href="#${c}" class="${on===c?"on":""}${c==="voice"?" hl":""}">${EXTRA[c]}</a>`).join("")
    +`<a href="#fit" class="gnb-bell" data-notify-open="1">🔔 맞춤 알림</a>`
    +`<a href="/global.html" lang="en" title="Global partnership — English, 中文, 日本語, 한국어">Global</a>`;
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
  /* 영문 원문 보존판(enOriginal → a/<id>-en.html)은 한국판 목록(A)에는 넣지 않고 상세 조회용으로만 둔다(2026-12-21) */
  window.KAFEN={};A.forEach(x=>{if(x.enOriginal)window.KAFEN[x.id+"-en"]=Object.assign({},x,x.enOriginal,{id:x.id+"-en",lang:"en"})});
  window.KAFARTS=A;  /* 날짜별 신문(archive.js)이 같은 기사 목록을 쓴다 */
  try{AD=await fetch("data/ads.json",{cache:"no-cache"}).then(r=>r.json())}catch(e){AD=[]}
  try{P=await fetch("data/podcasts.json",{cache:"no-cache"}).then(r=>r.json());if(!Array.isArray(P))P=[]}catch(e){P=[]}
  try{BR=await fetch("data/breaking.json",{cache:"no-cache"}).then(r=>r.json())}catch(e){BR=[]}
  try{CM=await fetch("data/comments.json",{cache:"no-cache"}).then(r=>r.json());if(!Array.isArray(CM))CM=[]}catch(e){CM=[]}
  try{RG=await fetch("data/ranking.json",{cache:"no-cache"}).then(r=>r.json());if(!RG||!Array.isArray(RG.categories))RG=null}catch(e){RG=null}
  try{MK=await fetch("data/market_prices.json",{cache:"no-cache"}).then(r=>r.json());if(!MK||!Array.isArray(MK.items))MK=null}catch(e){MK=null}
  try{PR=await fetch("data/products.json",{cache:"no-cache"}).then(r=>r.json());if(!PR||!Array.isArray(PR.products))PR=null}catch(e){PR=null}
  try{Q=await fetch("data/voices.json",{cache:"no-cache"}).then(r=>r.json())}catch(e){Q=[]}
  const fitLink=fitApplyQuery();
  window.addEventListener("hashchange",route);route();tick();
  if(fitLink)toast("맞춤 링크의 조건을 적용했습니다.");
  checkFitNews();
  initPush();
  setInterval(pollFitNews,5*60*1000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)pollFitNews()});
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
 addEventListener("beforeinstallprompt",e=>{e.preventDefault();dp=e;window.__kafDP=e;if(!app&&!no)bar.style.display="flex"});
 document.getElementById("ahbtn").onclick=async()=>{const p=dp||window.__kafDP;if(p){p.prompt();await p.userChoice;dp=null;window.__kafDP=null;bar.style.display="none"}else location.hash="#app"};
 document.getElementById("ahx").onclick=()=>{bar.style.display="none";try{localStorage.setItem("kafAddHome","no")}catch(e){}};
 addEventListener("appinstalled",()=>{dp=null;window.__kafDP=null;bar.style.display="none";renderNotify()});})();
