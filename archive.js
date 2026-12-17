/* KAF뉴스 — 날짜·요일별 지난 기사(호별 아카이브)
   ────────────────────────────────────────────────────────────────
   app.js 의 화면 라우터가 아래 주소를 이 모듈로 넘긴다.
     #archive                 날짜별(달력 + 최근 호 칩) — 기본
     #archive/weekday         요일별(월~일 묶음)
     #archive/all             전체 기사(날짜별 전체 목록)
     #date/YYYY-MM-DD         그날의 호(일간지 지면처럼)
   기사 목록은 app.js 가 boot() 에서 window.KAFARTS 에 넣어 둔 것을 그대로 쓴다.
   검색(#search)에는 날짜·분야 필터를 덧붙이고, 결과의 날짜에 요일을 붙인다.
   기사 데이터는 읽기만 한다. 새 파일 하나로 끝나도록 app.js·index.html 연결은 최소로 두었다. */
(function () {
  "use strict";

  var WD = ["일", "월", "화", "수", "목", "금", "토"];
  var CN = {
    policy: "농정·정책", support: "지원사업", weather: "날씨·재해", livestock: "축산",
    fishery: "수산·어촌", forest: "산림", tech: "재배기술", machine: "농자재·농기계", notice: "알림"
  };
  var CATKEYS = ["policy", "support", "weather", "livestock", "fishery", "forest", "tech", "machine", "notice"];

  /* ── 작은 도구 ───────────────────────────────────────────── */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function p2(n) { return (n < 10 ? "0" : "") + n; }
  function parts(d) { var a = String(d).split("-"); return { y: +a[0], m: +a[1], d: +a[2] }; }
  function dobj(d) { var p = parts(d); return new Date(p.y, p.m - 1, p.d); }
  function wd(d) { return WD[dobj(d).getDay()]; }
  function longDate(d) { var p = parts(d); return p.y + "년 " + p.m + "월 " + p.d + "일 (" + wd(d) + ")"; }
  function shortDate(d) { var p = parts(d); return p.m + "월 " + p.d + "일 (" + wd(d) + ")"; }
  function tickDate(d) { var p = parts(d); return p.m + "/" + p.d + "(" + wd(d) + ")"; }
  function fmt(d) { var p = parts(d); return p.y + "." + p2(p.m) + "." + p2(p.d); }
  function iso(dt) { return dt.getFullYear() + "-" + p2(dt.getMonth() + 1) + "-" + p2(dt.getDate()); }
  function shift(d, n) { var o = dobj(d); o.setDate(o.getDate() + n); return iso(o); }
  function cn(c) { return CN[c] || "뉴스"; }
  function byId(a, b) {
    if (a.id === b.id) return 0;
    return a.id < b.id ? 1 : -1;  // 같은 날짜 안에서는 번호가 큰(나중) 기사부터
  }
  function hl(s, t) {
    var h = esc(s);
    (t || []).forEach(function (w) {
      if (!w) return;
      var k = esc(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      try { h = h.replace(new RegExp(k, "gi"), function (m) { return "<mark>" + m + "</mark>"; }); } catch (e) { }
    });
    return h;
  }

  /* ── 기사 목록·집계 ──────────────────────────────────────── */
  function arts() { return Array.isArray(window.KAFARTS) ? window.KAFARTS.slice() : []; }

  var CACHE = null;
  function data() {
    var list = arts();
    if (CACHE && CACHE.n === list.length && CACHE.first === (list[0] || {}).id) return CACHE;
    list.sort(function (x, y) {
      if (x.date !== y.date) return x.date < y.date ? 1 : -1;
      return byId(x, y);
    });
    var map = {}, dates = [];
    list.forEach(function (a) {
      if (!a.date) return;
      if (!map[a.date]) { map[a.date] = []; dates.push(a.date); }
      map[a.date].push(a);
    });
    dates.sort().reverse();
    dates.forEach(function (d) {
      map[d].sort(function (x, y) { return (y.top ? 1 : 0) - (x.top ? 1 : 0) || byId(x, y); });
    });
    CACHE = { n: list.length, first: (list[0] || {}).id, list: list, map: map, dates: dates };
    return CACHE;
  }
  function count(d) { var D = data(); return (D.map[d] || []).length; }

  /* ── 사진 ────────────────────────────────────────────────── */
  function pic(a) {
    var ph = a.photo && a.photo.file ? a.photo.file : null;
    var src = ph || (a.video ? "https://i.ytimg.com/vi/" + a.video + "/mqdefault.jpg" : "img/" + a.id + ".png");
    var fb = "img/d/" + (CN[a.cat] ? a.cat : "policy") + ".jpg";
    return '<span class="arc-ph"><img src="' + esc(src) + '" alt="" loading="lazy" data-fb="' + esc(fb) +
      '" onerror="if(!this.dataset.k){this.dataset.k=1;this.src=this.dataset.fb}else{this.parentNode.classList.add(\'noimg\');this.remove();}">' +
      "<span>" + esc(cn(a.cat)) + "</span></span>";
  }

  function item(a, t, opts) {
    opts = opts || {};
    var meta = opts.bare ? esc(cn(a.cat)) : '<span class="meta"><b class="arc-dt">' + fmt(a.date) + " (" + wd(a.date) + ")</b></span>";
    return '<a href="#a-' + a.id + '">' + pic(a) +
      "<span><span class=\"kick\">" + esc(cn(a.cat)) + (a.deadline ? ' <em class="arc-dl">마감</em>' : "") + "</span>" +
      '<h3 class="t">' + hl(a.title, t) + "</h3><p>" + hl(a.lead, t) + "</p>" + (opts.bare ? "" : meta) + "</span></a>";
  }

  function side() {
    try { return typeof window.side === "function" ? window.side() : ""; } catch (e) { return ""; }
  }

  /* ── 탭·검색 상자 ────────────────────────────────────────── */
  function tabs(on) {
    var T = [["#archive", "date", "날짜별"], ["#archive/weekday", "weekday", "요일별"], ["#archive/all", "all", "전체 기사"]];
    return '<div class="arc-tabs">' + T.map(function (x) {
      return '<a href="' + x[0] + '"' + (on === x[1] ? ' class="on"' : "") + ">" + x[2] + "</a>";
    }).join("") + "</div>";
  }
  function findBox() {
    return '<form class="arc-find" role="search" data-arc-find>' +
      '<input type="search" name="q" placeholder="낱말로 지난 기사 찾기 (예: 마늘, 직불금, 구제역)" aria-label="지난 기사 검색어" autocomplete="off" enterkeyhint="search">' +
      "<button>찾기</button></form>";
  }

  /* ── 날짜별(기본) ────────────────────────────────────────── */
  function recentBar(sel) {
    var D = data();
    if (!D.dates.length) return "";
    return '<div class="arc-bar">' + D.dates.slice(0, 10).map(function (d) {
      return '<a class="arc-chip' + (sel === d ? " on" : "") + '" href="#date/' + d + '">' + tickDate(d) +
        "<b>" + count(d) + "</b></a>";
    }).join("") + "</div>";
  }

  function monthCal(mk, sel) {
    var y = +mk.slice(0, 4), m = +mk.slice(5, 7);
    var first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate(), lead = first.getDay();
    var cells = "", i, ds, n;
    for (i = 0; i < lead; i++) cells += '<span class="arc-d off"></span>';
    for (i = 1; i <= days; i++) {
      ds = y + "-" + p2(m) + "-" + p2(i);
      n = count(ds);
      cells += n
        ? '<a class="arc-d has' + (sel === ds ? " on" : "") + '" href="#date/' + ds + '" title="' + esc(longDate(ds)) + " 기사 " + n + '건"><b>' + i + "</b><i>" + wd(ds) + '</i><span class="n">' + n + "</span></a>"
        : '<span class="arc-d off"><b>' + i + "</b><i>" + wd(ds) + "</i></span>";
    }
    return '<div class="arc-cal"><h3>' + y + "년 " + m + "월" +
      '<small>기사 ' + data().dates.filter(function (d) { return d.slice(0, 7) === mk; })
        .reduce(function (s, d) { return s + count(d); }, 0) + "건</small></h3>" +
      '<div class="arc-wd">' + WD.map(function (w) { return "<span>" + w + "</span>"; }).join("") + "</div>" +
      '<div class="arc-grid">' + cells + "</div></div>";
  }

  function dateHome(sel) {
    var D = data();
    if (!D.dates.length) return '<p class="empty">기사를 준비하고 있습니다.</p>';
    var months = [];
    D.dates.forEach(function (d) { var k = d.slice(0, 7); if (months.indexOf(k) < 0) months.push(k); });
    months.sort().reverse();
    var newest = D.dates[0], oldest = D.dates[D.dates.length - 1];
    var total = D.list.length;
    return '<div class="cols"><section>' +
      '<h1 class="page-h">📅 날짜별 신문</h1>' +
      '<p class="arc-intro">KAF뉴스가 지금까지 올린 기사 <b>' + total + '건</b>을 <b>날짜·요일(호)</b>로 모았습니다. ' +
      "날짜를 누르면 그날 기사 전체를 일간지 한 장처럼 볼 수 있고, 지난 기사는 아래 검색이나 <a href=\"#search\">🔍 기사 검색</a>에서 낱말·날짜·분야로 찾습니다.</p>" +
      tabs("date") + findBox() +
      '<div class="arc-h">최근 호</div>' + recentBar(sel) +
      months.map(function (mk) { return monthCal(mk, sel); }).join("") +
      '<p class="arc-note">전체 <b>' + total + "건</b> · " + longDate(oldest) + " ~ " + longDate(newest) +
      " (" + D.dates.length + "일) · 지난 기사는 모두 지워지지 않고 <code>data/articles.json</code>과 기사별 고정 주소(<code>/a/ID.html</code>)에 쌓입니다.</p>" +
      '<div class="arc-pdf"><a href="paper/latest-all.pdf">오늘 지면 PDF(종합판)</a><a href="paper/latest-farm.pdf">농업판</a><a href="paper/latest-livestock.pdf">축산판</a><a href="paper/latest-fishery.pdf">수산판</a></div>' +
      "</section>" + side() + "</div>";
  }

  /* ── 요일별 ──────────────────────────────────────────────── */
  function weekdayHome() {
    var D = data();
    if (!D.dates.length) return '<p class="empty">기사를 준비하고 있습니다.</p>';
    var groups = [[], [], [], [], [], [], []];  // 일~토
    D.dates.forEach(function (d) { groups[dobj(d).getDay()].push(d); });
    var order = [1, 2, 3, 4, 5, 6, 0];  // 월요일부터
    var html = order.map(function (i) {
      var ds = groups[i];
      if (!ds.length) return "";
      var n = ds.reduce(function (s, d) { return s + count(d); }, 0);
      return '<section class="arc-wk"><div class="arc-wk-h"><h2>' + WD[i] + "요일</h2>" +
        "<span>기사 <b>" + n + "건</b> · " + ds.length + "일</span></div>" +
        '<div class="arc-bar">' + ds.map(function (d) {
          return '<a class="arc-chip" href="#date/' + d + '">' + shortDate(d) + "<b>" + count(d) + "</b></a>";
        }).join("") + "</div></section>";
    }).join("");
    return "<div class=\"cols\"><section><h1 class=\"page-h\">📅 요일별 지난 기사</h1>" +
      '<p class="arc-intro">같은 요일에 올라온 호들을 모았습니다. 요일을 정해 두고 그날 나온 뉴스를 몰아 보거나, ' +
      "날짜를 눌러 그날 호 전체를 봅니다.</p>" + tabs("weekday") + findBox() + html + "</section>" + side() + "</div>";
  }

  /* ── 전체 기사(날짜별 전체 목록) ─────────────────────────── */
  var ALL = { n: 12 };
  function allPage() {
    var D = data();
    if (!D.dates.length) return '<p class="empty">기사를 준비하고 있습니다.</p>';
    var show = D.dates.slice(0, ALL.n);
    var html = show.map(function (d) {
      return '<section class="arc-day"><div class="arc-day-h"><h2>' + shortDate(d) + "</h2>" +
        '<span>' + count(d) + "건</span>" +
        '<a href="#date/' + d + '">이 날 호로 보기 ›</a></div>' +
        '<div class="list">' + D.map[d].map(function (a) { return item(a, null, { bare: true }); }).join("") + "</div></section>";
    }).join("");
    var more = ALL.n < D.dates.length
      ? '<div class="arc-more"><button class="btn solid" data-arc-more>이전 기사 더 보기 (+12일)</button>' +
        "<span>" + D.dates.length + "일 가운데 " + ALL.n + "일 보는 중</span></div>" : "";
    return '<div class="cols"><section><h1 class="page-h">📅 전체 기사</h1>' +
      '<p class="arc-intro">최신 호부터 날짜별로 이어 붙였습니다. ' + D.list.length + '건 · ' + D.dates.length + "일.</p>" +
      tabs("all") + findBox() + html + more + "</section>" + side() + "</div>";
  }

  /* ── 그날의 호 ───────────────────────────────────────────── */
  function edition(d) {
    var D = data();
    var list = D.map[d];
    if (!list || !list.length) {
      return '<div class="cols"><section><h1 class="page-h">' + longDate(d) + "</h1>" +
        '<p class="empty">이 날은 발행한 기사가 없습니다.<br>' +
        '<a class="btn" href="#archive">날짜별 신문에서 다른 날 고르기</a></p></section>' + side() + "</div>";
    }
    var i = D.dates.indexOf(d);
    var newer = i > 0 ? D.dates[i - 1] : null;       // 최신이 앞 → i-1 이 다음 날
    var older = i < D.dates.length - 1 ? D.dates[i + 1] : null;
    var cats = {};
    list.forEach(function (a) { cats[a.cat] = (cats[a.cat] || 0) + 1; });
    var catsHtml = CATKEYS.filter(function (c) { return cats[c]; })
      .map(function (c) { return "<span>" + esc(cn(c)) + " <b>" + cats[c] + "</b></span>"; }).join("");

    var nav = '<div class="arc-nav">' +
      (newer ? '<a href="#date/' + newer + '">‹ 다음 날 · ' + shortDate(newer) + "</a>" : "<span></span>") +
      '<a href="#archive">📅 전체 날짜</a>' +
      (older ? '<a href="#date/' + older + '">이전 날 · ' + shortDate(older) + " ›</a>" : "<span></span>") +
      "</div>";

    var lead = list[0], rest = list.slice(1);
    var body = (lead.body || []).filter(function (p) { return typeof p === "string"; }).slice(0, 2)
      .map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("");
    var leadHtml = '<article class="arc-lead"><p class="kick">' + esc(cn(lead.cat)) + "</p>" +
      '<h2><a href="#a-' + lead.id + '">' + esc(lead.title) + "</a></h2>" +
      '<p class="arc-sub">' + esc(lead.lead) + "</p>" + (body ? '<div class="arc-body">' + body + "</div>" : "") +
      '<a class="arc-more2" href="#a-' + lead.id + '">기사 전문 보기 ›</a></article>';

    return '<div class="cols"><section><p class="arc-crumb"><a href="#archive">📅 날짜별 신문</a> › ' + longDate(d) + "호</p>" +
      '<header class="arc-ed"><p class="arc-kicker">KAF뉴스 지난 호</p>' +
      '<h1>' + longDate(d) + "</h1>" +
      '<p class="arc-sum">이 날 발행한 기사 <b>' + list.length + "건</b></p>" +
      '<div class="arc-cats">' + catsHtml + "</div></header>" + nav + leadHtml +
      (rest.length ? '<div class="arc-h">같은 날 다른 기사</div><div class="list">' +
        rest.map(function (a) { return item(a, null, { bare: true }); }).join("") + "</div>" : "") +
      nav + '<p class="arc-note">이 날 기사는 모두 고정 주소로 남아 있습니다. 낱말로 더 찾으려면 <a href="#search">🔍 기사 검색</a>에서 날짜·분야를 함께 고르십시오.</p></section>' + side() + "</div>";
  }

  /* ── 검색(#search)에 날짜·분야 필터 덧붙이기 ─────────────── */
  var FS = { date: "", cat: "" };
  var origList = window.searchList, origPage = window.searchPage, origHits = window.searchHits;

  function stamp(h) {
    return String(h).replace(/<span class="meta">(\d{4})\.(\d{2})\.(\d{2})<\/span>/g, function (m, y, mo, d) {
      return '<span class="meta"><b class="arc-dt">' + y + "." + mo + "." + d + " (" + wd(y + "-" + mo + "-" + d) + ")</b></span>";
    });
  }

  function filtBar() {
    var D = data();
    if (!D.dates.length) return "";
    var on = FS.date || FS.cat;
    return '<div class="arc-filt">' +
      '<div class="arc-filt-r"><label for="arcFd">날짜·요일</label>' +
      '<select id="arcFd" data-arc-fdate><option value="">전체 날짜</option>' +
      D.dates.map(function (d) {
        return '<option value="' + d + '"' + (FS.date === d ? " selected" : "") + ">" + shortDate(d) + " · " + count(d) + "건</option>";
      }).join("") + "</select></div>" +
      '<div class="arc-filt-r"><span>분야</span><div class="arc-fc-box">' +
      ['<button type="button" class="arc-fc' + (FS.cat ? "" : " on") + '" data-arc-fcat="">전체</button>']
        .concat(CATKEYS.map(function (c) {
          return '<button type="button" class="arc-fc' + (FS.cat === c ? " on" : "") + '" data-arc-fcat="' + c + '">' + esc(cn(c)) + "</button>";
        })).join("") + "</div></div>" +
      (on ? '<p class="arc-filt-on">' + (FS.date ? longDate(FS.date) : "전체 날짜") + " · " + (FS.cat ? cn(FS.cat) : "전체 분야") +
        '만 보는 중 <button type="button" class="arc-fsend" data-arc-freset>조건 지우기</button></p>' : "") +
      "</div>";
  }

  function rerender() {
    var i = document.querySelector("[data-sform] input");
    var q = i ? i.value.trim() : "";
    var s = document.getElementById("sres");
    if (s) s.innerHTML = q ? window.searchList(q) : "";
    var box = document.getElementById("arcFiltBox");
    if (box) box.innerHTML = filtBar();
  }

  window.searchList = function (q) {
    if (typeof origList !== "function") return "";
    if (!FS.date && !FS.cat) return stamp(origList.apply(this, arguments));
    var H;
    try { H = origHits ? origHits(q) : { t: [], arts: [], vids: [] }; } catch (e) { H = { t: [], arts: [], vids: [] }; }
    var t = H.t || [];
    if (!t.length) return origList.apply(this, arguments);
    var hit = (H.arts || []).filter(function (a) {
      return (!FS.date || a.date === FS.date) && (!FS.cat || a.cat === FS.cat);
    });
    var who = (FS.date ? longDate(FS.date) : "전체 날짜") + " · " + (FS.cat ? cn(FS.cat) : "전체 분야");
    if (!hit.length) {
      return '<p class="scount">' + esc(q) + " — " + esc(who) + '에서는 찾지 못했습니다. 조건을 넓혀 보십시오. ' +
        '<button type="button" class="arc-fsend" data-arc-freset>조건 지우기</button></p>';
    }
    return '<p class="scount">「' + esc(q) + "」 " + esc(who) + " 기사 <b>" + hit.length + "</b>건" +
      (H.vids && H.vids.length && !FS.cat ? " · 영상 " + H.vids.length + "건(날짜 없음)" : "") + "</p>" +
      '<div class="list">' + hit.slice(0, 50).map(function (a) { return item(a, t); }).join("") + "</div>";
  };

  window.searchPage = function (q) {
    var h = typeof origPage === "function" ? origPage.apply(this, arguments) : "";
    if (!h) return h;
    return h.replace('<div id="sres">', '<div id="arcFiltBox">' + filtBar() + '</div><div id="sres">');
  };

  /* ── 필터 입력 처리 ──────────────────────────────────────── */
  document.addEventListener("change", function (e) {
    var el = e.target.closest("[data-arc-fdate]");
    if (!el) return;
    FS.date = el.value || "";
    rerender();
  });
  document.addEventListener("click", function (e) {
    var c = e.target.closest("[data-arc-fcat]");
    if (c) { FS.cat = c.dataset.arcFcat || ""; rerender(); return; }
    if (e.target.closest("[data-arc-freset]")) {
      FS.date = ""; FS.cat = "";
      var sel = document.querySelector("[data-arc-fdate]"); if (sel) sel.value = "";
      rerender(); return;
    }
    var m = e.target.closest("[data-arc-more]");
    if (m) {
      ALL.n += 12;
      var y = window.scrollY;
      try { if (typeof window.route === "function") window.route(); } catch (err) { }
      window.scrollTo(0, y); return;
    }
  });
  document.addEventListener("submit", function (e) {
    if (!e.target.matches("[data-arc-find]")) return;
    e.preventDefault();
    var i = e.target.querySelector("input"), q = i ? i.value.trim() : "";
    if (!q) { location.hash = "#archive"; return; }
    FS.date = ""; FS.cat = "";
    location.hash = "#search/" + encodeURIComponent(q);
  });

  /* ── 화면 ────────────────────────────────────────────────── */
  function page(h) {
    h = String(h || "archive").replace(/^#/, "");
    if (h.indexOf("date/") === 0) {
      var d = h.slice(5);
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return edition(d);
      return dateHome("");
    }
    if (h === "archive/weekday") return weekdayHome();
    if (h === "archive/all") return allPage();
    return dateHome("");
  }

  window.KAFArchive = { page: page, filter: FS, dates: function () { return data().dates.slice(); } };
  CACHE = null;  // 기사 목록이 바뀌면 다시 집계한다

  /* ── 스타일(이 파일 하나로 끝나도록 여기서 넣는다) ───────── */
  var CSS = [
    ".gnb a.gnb-arc{background:rgba(255,255,255,.12);color:#fff;font-weight:700}",
    ".gnb a.gnb-arc.on{background:#fff;color:var(--brand)}",
    ".arc-intro{font-size:15px;line-height:1.75;color:var(--sub);margin:12px 0 16px}",
    ".arc-intro b{color:var(--ink)}",
    ".arc-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 14px}",
    ".arc-tabs a{border:1px solid var(--line);border-radius:3px;padding:8px 15px;font-size:14px;font-weight:700;color:#33423b;background:var(--wash)}",
    ".arc-tabs a.on{background:var(--brand);border-color:var(--brand);color:#fff}",
    ".arc-find{display:flex;gap:8px;margin:0 0 18px}",
    ".arc-find input{flex:1;min-width:0;font:inherit;font-size:16px;padding:10px 13px;border:2px solid var(--brand);border-radius:3px;background:#fff;color:var(--ink)}",
    ".arc-find button{font:inherit;font-size:15px;font-weight:700;padding:0 18px;border:0;border-radius:3px;background:var(--brand);color:#fff}",
    ".arc-h{font-size:14px;font-weight:900;color:var(--brand);letter-spacing:.02em;margin:22px 0 4px}",
    ".arc-h::before{content:\"\";display:inline-block;width:4px;height:13px;background:var(--accent);margin-right:7px;vertical-align:-1px}",
    ".arc-bar{display:flex;gap:8px;overflow-x:auto;padding:8px 0 6px;scrollbar-width:none}",
    ".arc-bar::-webkit-scrollbar{display:none}",
    ".arc-chip{flex:0 0 auto;border:1px solid var(--line);background:#fff;border-radius:999px;padding:7px 14px;font-size:14px;font-weight:700;color:#33423b;white-space:nowrap}",
    ".arc-chip:hover{border-color:var(--brand);color:var(--brand)}",
    ".arc-chip b{margin-left:6px;font-size:12px;color:var(--accent)}",
    ".arc-chip.on{background:var(--brand);border-color:var(--brand);color:#fff}",
    ".arc-chip.on b{color:#ffd9a0}",
    ".arc-cal{margin:24px 0 8px}",
    ".arc-cal h3{font-size:18px;font-weight:900;margin-bottom:10px}",
    ".arc-cal h3 small{font-size:12px;font-weight:600;color:var(--sub);margin-left:8px}",
    ".arc-wd{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-bottom:5px;font-size:12px;font-weight:700;color:var(--sub);text-align:center}",
    ".arc-wd span:first-child{color:var(--accent)}",
    ".arc-wd span:last-child{color:#1f4fae}",
    ".arc-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}",
    ".arc-d{display:block;border:1px solid var(--line);border-radius:5px;background:#fff;padding:7px 3px 6px;text-align:center;min-height:60px}",
    ".arc-d b{display:block;font-family:var(--display);font-size:17px;font-weight:900;line-height:1.15}",
    ".arc-d i{display:block;font-style:normal;font-size:10px;color:var(--sub)}",
    ".arc-d .n{display:inline-block;margin-top:3px;font-size:10px;font-weight:700;color:#fff;background:var(--brand);border-radius:999px;padding:0 6px}",
    ".arc-d.off{background:var(--wash);border-color:transparent}",
    ".arc-d.off b{color:#b3bdb8;font-weight:700}",
    ".arc-d.has:hover{border-color:var(--brand);box-shadow:0 2px 8px rgba(14,59,44,.12)}",
    ".arc-d.on{border-color:var(--accent);border-width:2px;padding:6px 2px 5px}",
    ".arc-d.on .n{background:var(--accent)}",
    ".arc-wk{margin:0 0 6px}",
    ".arc-wk-h{display:flex;align-items:baseline;gap:10px;border-bottom:1px solid var(--line);margin:22px 0 6px;padding-bottom:6px}",
    ".arc-wk-h h2{font-size:19px;font-weight:900}",
    ".arc-wk-h h2::before{content:\"\";display:inline-block;width:4px;height:14px;background:var(--accent);margin-right:7px;vertical-align:-1px}",
    ".arc-wk-h span{font-size:12px;color:var(--sub)}",
    ".arc-wk-h span b{color:var(--ink)}",
    ".arc-day{margin:0 0 10px}",
    ".arc-day-h{display:flex;align-items:baseline;gap:10px;border-bottom:2px solid var(--ink);margin:26px 0 2px;padding-bottom:7px}",
    ".arc-day-h h2{font-size:20px;font-weight:900}",
    ".arc-day-h span{font-size:12px;font-weight:700;color:var(--accent)}",
    ".arc-day-h a{margin-left:auto;font-size:12px;color:var(--sub)}",
    ".arc-more{display:flex;align-items:center;gap:14px;margin:28px 0 8px}",
    ".arc-more span{font-size:12px;color:var(--sub)}",
    ".arc-crumb{font-size:13px;color:var(--sub);margin:14px 0 10px}",
    ".arc-crumb a{color:var(--brand);font-weight:700}",
    ".arc-ed{border-top:3px double var(--ink);border-bottom:1px solid var(--ink);padding:12px 0 13px;margin-bottom:14px}",
    ".arc-ed .arc-kicker{font-size:11px;font-weight:700;letter-spacing:.16em;color:var(--accent)}",
    ".arc-ed h1{font-family:var(--display);font-size:34px;font-weight:900;letter-spacing:-.03em;margin:6px 0 6px}",
    ".arc-ed .arc-sum{font-size:13px;color:var(--sub)}",
    ".arc-ed .arc-sum b{color:var(--ink)}",
    ".arc-cats{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}",
    ".arc-cats span{font-size:12px;border:1px solid var(--line);background:var(--wash);border-radius:999px;padding:3px 10px;color:#33423b}",
    ".arc-cats span b{color:var(--accent)}",
    ".arc-nav{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;font-size:13px;font-weight:700;margin:0 0 18px}",
    ".arc-nav a{color:var(--brand)}",
    ".arc-nav a:last-child{text-align:right}",
    ".arc-lead{border-bottom:1px solid var(--line);padding-bottom:20px;margin-bottom:8px}",
    ".arc-lead h2{font-family:var(--display);font-size:28px;font-weight:900;letter-spacing:-.03em;margin:4px 0 10px;line-height:1.3}",
    ".arc-lead .arc-sub{font-size:16px;font-weight:600;color:#26332c;border-left:3px solid var(--brand);padding-left:11px;margin-bottom:12px;line-height:1.6}",
    ".arc-lead .arc-body p{font-size:15px;color:#2b3831;margin-bottom:10px}",
    ".arc-more2{font-size:13px;font-weight:700;color:var(--accent)}",
    ".arc-ph{display:block;position:relative;aspect-ratio:16/10;background:var(--wash);border:1px solid var(--line);border-radius:4px;overflow:hidden}",
    ".arc-ph img{width:100%;height:100%;object-fit:cover;display:block}",
    ".arc-ph>span{position:absolute;left:6px;bottom:6px;font-size:11px;font-weight:700;color:#fff;background:rgba(14,59,44,.85);padding:2px 7px;border-radius:3px}",
    ".arc-ph.noimg{background:repeating-linear-gradient(45deg,#eef2ef,#eef2ef 8px,#e6ece8 8px,#e6ece8 16px)}",
    ".arc-dt{font-style:normal;font-size:12px;font-weight:700;color:#33423b;background:var(--wash);border:1px solid var(--line);border-radius:3px;padding:1px 7px;white-space:nowrap}",
    ".arc-dl{font-style:normal;font-size:11px;font-weight:700;color:#fff;background:var(--accent);border-radius:3px;padding:1px 5px;margin-left:4px}",
    ".arc-note{font-size:12px;color:var(--sub);line-height:1.8;margin:22px 0 6px;border-top:1px solid var(--line);padding-top:12px}",
    ".arc-note code{font-size:11px;background:var(--wash);padding:1px 5px;border-radius:3px}",
    ".arc-pdf{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 0}",
    ".arc-pdf a{font-size:12px;font-weight:700;border:1px solid var(--brand);color:var(--brand);border-radius:3px;padding:6px 12px}",
    ".arc-pdf a:hover{background:var(--brand);color:#fff}",
    ".arc-filt{border:1px solid var(--line);background:var(--wash);border-radius:4px;padding:12px 14px;margin:0 0 14px}",
    ".arc-filt-r{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin-bottom:7px}",
    ".arc-filt-r>label,.arc-filt-r>span{font-size:12px;font-weight:700;color:var(--brand);min-width:56px}",
    ".arc-filt-r select{font:inherit;font-size:13px;padding:6px 9px;border:1px solid var(--line);border-radius:3px;background:#fff;color:var(--ink)}",
    ".arc-fc-box{display:flex;gap:5px;flex-wrap:wrap}",
    ".arc-fc{font:inherit;font-size:12px;font-weight:700;border:1px solid var(--line);background:#fff;color:#33423b;border-radius:999px;padding:4px 11px}",
    ".arc-fc.on{background:var(--brand);border-color:var(--brand);color:#fff}",
    ".arc-filt-on{margin:4px 0 0;font-size:12px;font-weight:700;color:var(--accent)}",
    ".arc-fsend{font:inherit;font-size:12px;font-weight:700;border:0;background:none;color:var(--brand);text-decoration:underline;padding:0 0 0 6px}",
    "@media(max-width:560px){",
    ".arc-ed h1{font-size:25px}",
    ".arc-lead h2{font-size:21px}",
    ".arc-d{min-height:52px;padding:5px 2px}",
    ".arc-d b{font-size:15px}",
    ".arc-d .n{font-size:9px;padding:0 4px}",
    ".arc-find input{font-size:15px}",
    ".arc-filt{padding:10px}",
    "}"
  ].join("\n");

  function style() {
    if (document.getElementById("arcCss")) return;
    var s = document.createElement("style");
    s.id = "arcCss";
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  style();
})();
