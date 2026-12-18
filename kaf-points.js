/* KAF뉴스 포인트 참여 — 에브리데이 포스트 · KAF 라디오와 한 지갑
 * ─────────────────────────────────────────────────────────────────────
 * 저장 서버: 구글 Apps Script 웹앱(공용) — senior-daily/assets/points.js 와 같은 주소
 *   · 구글 시트 「에브리데이포스트_포인트_DB」의 회원DB·적립내역·교환신청 을 그대로 씁니다.
 *   · KAF뉴스 탭: 현장제보 · 농민투표 · 투표참여 · 투표의견 · 농사퀴즈 · 농사퀴즈응모 · 맞춤구독
 *   · 서버 코드: tools/apps_script_points.gs
 *
 * 기능
 *   1) ⭐ 내 지역·작물 맞춤 뉴스 구독 (+500P · 1번호 1회)  — #fit 화면
 *   2) 📸 현장 제보 & 농사 사진 (+200P 하루 1회 · 채택 +1,000P) — 상단·홈 제보 창구
 *   3) 🗳️ 오늘의 농민 투표 (+30P) · 한 줄 의견 (+50P)          — 홈
 *   4) 📖 기사 완독 도장 (+30P) · ✅ 오늘의 농사 O/X 퀴즈 (+50P) — 홈·기사
 *   5) 상단 🎁 내 포인트 지갑 — 보유 포인트 확인 · 자사몰 할인·사은품 교환
 */
(function () {
  'use strict';

  var CFG = {
    endpoint: 'https://script.google.com/macros/s/AKfycbykr62wdtjHjqijGxF8aqkUxU76xw8-80Ap69g876QXrhdpss7kM8RqtEWvvfF_zUaW/exec',
    sheetUrl: 'https://docs.google.com/spreadsheets/d/1ZHOOvO3-9Os4b5BN3dTsLggLLvzmaUn_8zI9b0MWsu4/edit',
    mallUrl: 'https://kaftv24.cafe24.com'
  };
  var STORE = 'kaf_pts_v1';
  var ITEMS = [
    { id: 'p3000', cost: 3000, name: '3,000원 할인권', desc: '자사몰 3만 원 이상 주문 시 3,000원 할인' },
    { id: 'p5000', cost: 5000, name: '5,000원 할인 + 시식팩', desc: '자사몰 5만 원 이상 주문 시 5,000원 할인 + ABC주스·제철 사과 시식팩 증정' },
    { id: 'p10000', cost: 10000, name: '1만 원 상당 무료 증정', desc: '자사몰 주문 시 아미65 소포장 / 농자재·가공식품 1만 원 상당 무료 증정' }
  ];
  var REASON_TXT = {
    kaf_subscribe: '⭐ 맞춤 뉴스 구독', kaf_report: '📸 현장 제보', kaf_report_adopt: '📸 제보 기사 채택',
    kaf_vote: '🗳️ 농민 투표', kaf_vote_comment: '🗳️ 투표 한 줄 의견', kaf_read: '📖 기사 완독 도장', kaf_quiz: '✅ 농사 O/X 퀴즈'
  };

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(n) { return String(Number(n) || 0).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function normPhone(v) {
    var s = String(v == null ? '' : v).replace(/[^0-9]/g, '');
    if (s.indexOf('82') === 0 && s.length >= 11 && s.charAt(2) === '1' && s.charAt(3) === '0') s = '0' + s.slice(2);
    if (/^10\d{8}$/.test(s)) s = '0' + s;
    return /^01[016789]\d{7,8}$/.test(s) ? s : '';
  }
  function fmtPhone(p) {
    p = String(p || '');
    return p.length === 11 ? p.slice(0, 3) + '-' + p.slice(3, 7) + '-' + p.slice(7) : p;
  }
  function kstToday() {
    var d = new Date();
    var t = new Date(d.getTime() + d.getTimezoneOffset() * 60000 + 9 * 3600000);
    var p = function (x) { return (x < 10 ? '0' : '') + x; };
    return t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate());
  }
  function loadS() {
    var d = { phone: '', name: '', member: false, balance: 0, today: {}, history: [], redemptions: [], syncedAt: 0 };
    try {
      var o = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (o && typeof o === 'object') Object.keys(d).forEach(function (k) { if (o[k] !== undefined) d[k] = o[k]; });
    } catch (e) { }
    if (!d.today || typeof d.today !== 'object') d.today = {};
    if (!Array.isArray(d.history)) d.history = [];
    if (!Array.isArray(d.redemptions)) d.redemptions = [];
    return d;
  }
  var S = loadS();
  function save() { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { } }

  function api(payload) {
    if (!CFG.endpoint) return Promise.reject(new Error('no_endpoint'));
    return fetch(CFG.endpoint, {
      method: 'POST', body: JSON.stringify(payload), redirect: 'follow', credentials: 'omit',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }
    }).then(function (r) { return r.text(); }).then(function (t) {
      var j = null; try { j = JSON.parse(t); } catch (e) { }
      if (!j) throw new Error('bad_response');
      return j;
    });
  }

  /* ── style ─────────────────────────────────────────── */
  var CSS = [
    '.kpt-quick{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0 0 16px}',
    '.kpt-qb{display:flex;align-items:center;justify-content:center;gap:5px;flex-wrap:wrap;border:1px solid #c6d6c9;background:#f4f8f4;color:#16352a;border-radius:9px;padding:9px 6px;font-weight:700;font-size:13.5px;line-height:1.3;cursor:pointer;font-family:inherit}',
    '.kpt-qb b{color:#c8451c;font-weight:800;font-variant-numeric:tabular-nums}',
    '.kpt-qb:hover{border-color:#0b4d2c;background:#eaf3ec}',
    '@media(max-width:760px){.kpt-quick{grid-template-columns:repeat(2,minmax(0,1fr))}}',
    '.kpt-zone{margin:22px 0 6px;display:flex;flex-direction:column;gap:14px}',
    '.kpt-report{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border:1px solid #0b4d2c;background:#f5f8f4;border-radius:10px;padding:14px 16px}',
    '.kpt-report h2{font-family:var(--display);font-size:19px;margin:2px 0 4px;color:#0b4d2c;line-height:1.35}',
    '.kpt-report p{font-size:13.5px;color:#3e4c46;margin:0;line-height:1.55}',
    '.kpt-report p b{color:#c8451c}',
    '.kpt-kicker{font-size:12.5px!important;font-weight:800;color:#0b4d2c!important;letter-spacing:-.01em}',
    '.kpt-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:start}',
    '@media(max-width:760px){.kpt-grid{grid-template-columns:1fr}}',
    '.kpt-mount{min-width:0}',
    '.kpt-card{border:1px solid var(--line,#dfe5e0);border-radius:10px;background:#fff;padding:14px 16px 14px}',
    '.kpt-card *{box-sizing:border-box}',
    '.kpt-cardh{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}',
    '.kpt-badge{font-size:15px;font-weight:800;color:#0b4d2c;letter-spacing:-.01em}',
    '.kpt-pts{background:#fff3e0;color:#a94a0a;font-weight:800;font-size:12.5px;padding:2px 9px;border-radius:999px;white-space:nowrap}',
    '.kpt-q{font-family:var(--body,sans-serif);font-weight:700;font-size:17px;line-height:1.42;margin:0 0 6px;color:var(--ink,#14201b)}',
    '.kpt-load{font-size:13px;color:var(--sub,#5b6a63);margin:6px 0}',
    '.kpt-opt{position:relative;display:flex;align-items:center;gap:8px;width:100%;min-height:44px;border:1px solid var(--line,#dfe5e0);border-radius:8px;background:#fff;color:var(--ink,#14201b);padding:10px 12px;margin-top:7px;font:inherit;font-size:15px;line-height:1.35;text-align:left;overflow:hidden}',
    'button.kpt-opt{cursor:pointer;font-weight:600}',
    'button.kpt-opt:hover{border-color:#0b4d2c;background:#f2f8f3}',
    '.kpt-opt.mine{border-color:#0b4d2c;box-shadow:0 0 0 1px #0b4d2c inset}',
    '.kpt-bar{position:absolute;left:0;top:0;bottom:0;background:#e1f0e6;z-index:0;border-radius:7px 0 0 7px}',
    '.kpt-opt-t{position:relative;z-index:1;flex:1;min-width:0;font-weight:600}',
    '.kpt-opt-p{position:relative;z-index:1;font-weight:800;white-space:nowrap;font-variant-numeric:tabular-nums}',
    '.kpt-opt-p small{font-weight:600;color:var(--sub,#5b6a63);font-size:12px;margin-left:2px}',
    '.kpt-pollmeta{font-size:12.5px;color:var(--sub,#5b6a63);margin:9px 0 0;line-height:1.5}',
    '.kpt-opin{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}',
    '.kpt-opin input{flex:1 1 200px;min-width:0;padding:11px 12px;border:1px solid #bfd0bc;border-radius:8px;font-size:16px;font-family:inherit}',
    '.kpt-opin button{flex:0 0 auto;border:1px solid #0b4d2c;background:#0b4d2c;color:#fff;font-weight:800;font-size:14.5px;padding:10px 14px;border-radius:8px;cursor:pointer;font-family:inherit}',
    '.kpt-comments{list-style:none;padding:0;margin:10px 0 0}',
    '.kpt-comments li{border-top:1px dashed var(--line,#dfe5e0);padding:8px 0;font-size:13.5px;line-height:1.5;color:#33423b}',
    '.kpt-comments b{color:#0b4d2c}',
    '.kpt-comments small{color:var(--sub,#5b6a63);margin-left:4px}',
    '.kpt-done-txt{font-size:13.5px;color:#0b4d2c;font-weight:700;margin:10px 0 0}',
    '.kpt-ox{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:4px}',
    '.kpt-ox-btn{border:2px solid #0b4d2c;border-radius:10px;background:#fff;padding:8px 0 9px;cursor:pointer;font-family:inherit;display:flex;flex-direction:column;align-items:center;line-height:1.15}',
    '.kpt-ox-btn b{font-size:28px;color:#0b4d2c;font-weight:900}',
    '.kpt-ox-btn span{font-size:12.5px;color:var(--sub,#5b6a63);font-weight:700}',
    '.kpt-ox-btn:hover{background:#eaf3ec}',
    '.kpt-quiz-result{font-size:17px;font-weight:800;margin:8px 0 4px}',
    '.kpt-quiz-result.ok{color:#0b4d2c}',
    '.kpt-quiz-result.ng{color:#a3231b}',
    '.kpt-explain{font-size:13.5px;line-height:1.6;background:var(--wash,#f4f6f3);border-left:3px solid #0b4d2c;padding:8px 10px;border-radius:3px;margin:8px 0 0;color:#2b3a34}',
    '.kpt-quiz-foot{font-size:12.5px;color:var(--sub,#5b6a63);margin:8px 0 0}',
    '.kpt-read{margin:22px 0 4px;border:1px solid #0b4d2c;border-radius:10px;background:#f5f8f4;padding:14px 16px;text-align:center}',
    '.kpt-read-t{display:flex;flex-direction:column;gap:3px}',
    '.kpt-read-t b{font-size:16px;color:#0b4d2c}',
    '.kpt-read-t span{font-size:12.5px;color:#5b6a63}',
    '.kpt-read-btn{display:block;width:100%;max-width:380px;margin:10px auto 0;padding:12px 14px;border-radius:9px;border:0;background:#0b4d2c;color:#fff;font-weight:800;font-size:16px;cursor:pointer;font-family:inherit}',
    '.kpt-read-btn[disabled]{background:#d9dedb;color:#6a756f;cursor:default}',
    '.kpt-read.done{border-color:#9cc4a8}',
    '.kpt-read.done .kpt-read-btn{background:#e3f0e8;color:#0b4d2c}',
    '.kpt-top{border:1px solid var(--brand,#0e3b2c);background:#fff;color:var(--brand,#0e3b2c);font-weight:700;font-size:12.5px;padding:2px 9px;border-radius:999px;white-space:nowrap;font-family:inherit;line-height:1.5}',
    '.kpt-top b{color:#c8451c;font-weight:800}',
    '.kpt-navbtn{border:0;background:none;padding:0;font:inherit;color:var(--brand,#0e3b2c);font-weight:700;cursor:pointer}',
    '.kpt-navbtn:hover{text-decoration:underline}',
    /* modal */
    '.kpt-mask{position:fixed;inset:0;z-index:120;background:rgba(8,18,13,.58);display:flex;align-items:flex-start;justify-content:center;padding:30px 10px 40px;overflow-y:auto}',
    '.kpt-mask[hidden]{display:none!important}',
    '.kpt-modal{position:relative;width:100%;max-width:520px;background:#fff;border-radius:14px;padding:20px 18px 18px;box-shadow:0 12px 44px rgba(0,0,0,.3)}',
    '.kpt-modal *{box-sizing:border-box}',
    '.kpt-x{position:absolute;right:6px;top:4px;border:0;background:none;font-size:30px;line-height:1;color:#5a6a63;cursor:pointer;padding:2px 10px}',
    '.kpt-h2{font-family:var(--display,"Noto Serif KR",serif);font-size:21px;line-height:1.35;margin:0 0 6px;padding-right:30px;color:#14201b}',
    '.kpt-lead{font-size:14px;line-height:1.6;color:#48564f;margin:0 0 8px}',
    '.kpt-lb{display:block;font-size:13px;font-weight:700;color:#33452f;margin:10px 0 4px}',
    '.kpt-in{width:100%;padding:12px;border:1px solid #c3d2c1;border-radius:9px;font-size:17px;font-family:inherit;background:#fff;color:#14201b}',
    '.kpt-in:focus{outline:2px solid #0b4d2c;outline-offset:1px}',
    'textarea.kpt-in{min-height:96px;resize:vertical;line-height:1.55}',
    '.kpt-chk{display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:1.5;color:#33452f;margin:12px 0 0;font-weight:500}',
    '.kpt-chk input{width:20px;height:20px;margin:1px 0 0;flex:none;accent-color:#0b4d2c}',
    '.kpt-btns{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 0}',
    '.kpt-btn{appearance:none;border:1px solid #0b4d2c;background:#0b4d2c;color:#fff;font-weight:800;font-size:16px;padding:12px 18px;border-radius:9px;cursor:pointer;font-family:inherit}',
    '.kpt-btn[disabled]{opacity:.5;cursor:default}',
    '.kpt-btn.ghost{background:#fff;color:#0b4d2c}',
    '.kpt-btn.sm{font-size:14px;padding:9px 13px}',
    '.kpt-msg{font-size:13.5px;line-height:1.5;margin:10px 0 0}',
    '.kpt-msg.ok{color:#0b4d2c;font-weight:700}',
    '.kpt-msg.err{color:#a3231b;font-weight:700}',
    '.kpt-bal{background:#0b4d2c;color:#fff;border-radius:12px;padding:12px 14px;text-align:center;margin:8px 0 4px}',
    '.kpt-bal small{display:block;font-size:12px;opacity:.8}',
    '.kpt-bal strong{font-size:36px;font-weight:900;letter-spacing:-.02em;font-variant-numeric:tabular-nums}',
    '.kpt-bal span{font-size:16px;font-weight:700;margin-left:2px}',
    '.kpt-who{font-size:13.5px;color:#48564f;margin:0 0 10px}',
    '.kpt-who button{border:0;background:none;color:#0b4d2c;text-decoration:underline;font-size:12.5px;cursor:pointer;padding:0;margin-left:4px}',
    '.kpt-h3{font-size:15px;font-weight:800;color:#0b4d2c;margin:16px 0 4px}',
    '.kpt-share{font-size:12.5px;line-height:1.55;color:#5b6a63;margin:6px 0 0}',
    '.kpt-item{border:1px solid #dfe5e0;border-radius:9px;padding:10px 12px;display:flex;align-items:center;gap:10px;justify-content:space-between;margin-top:8px}',
    '.kpt-item-b{min-width:0}',
    '.kpt-item-b b{display:block;font-size:14.5px;color:#14201b;line-height:1.35}',
    '.kpt-item-b span{display:block;font-size:12.5px;color:#5b6a63;line-height:1.45}',
    '.kpt-item .kpt-btn{white-space:nowrap}',
    '.kpt-code{background:#f0f7f2;border:1px dashed #0b4d2c;border-radius:10px;padding:12px 14px;margin:10px 0 0}',
    '.kpt-code b{font-size:20px;letter-spacing:.04em;color:#0b4d2c}',
    '.kpt-code p{font-size:13px;line-height:1.55;margin:6px 0 0;color:#33452f}',
    '.kpt-codelink{display:inline-block;margin-top:8px;background:#0b4d2c;color:#fff!important;font-weight:800;font-size:14.5px;padding:10px 14px;border-radius:8px;text-decoration:none}',
    '.kpt-hist{list-style:none;padding:0;margin:4px 0 0}',
    '.kpt-hist li{display:flex;justify-content:space-between;gap:8px;border-top:1px dashed #dfe5e0;padding:7px 0;font-size:13px;line-height:1.45;color:#33423b}',
    '.kpt-hist li span{flex:1;min-width:0}',
    '.kpt-hist li b{white-space:nowrap;font-variant-numeric:tabular-nums}',
    '.kpt-hist li b.plus{color:#0b4d2c}',
    '.kpt-hist li b.minus{color:#a3231b}',
    '.kpt-foot{font-size:12px;line-height:1.55;color:#6b7a73;margin:12px 0 0}',
    '.kpt-foot a{color:#0b4d2c;text-decoration:underline}',
    '.kpt-steps{font-size:13px;line-height:1.65;color:#33452f;margin:6px 0 0;padding-left:18px}',
    '.kpt-file{display:inline-flex;align-items:center;gap:6px;border:1px dashed #9cb4a3;border-radius:9px;padding:10px 13px;font-size:14px;font-weight:700;color:#0b4d2c;cursor:pointer;background:#f7faf7}',
    '.kpt-file input{position:absolute;left:-9999px;width:1px;height:1px;opacity:0}',
    '.kpt-filename{font-size:12.5px;color:#5b6a63;margin-left:6px}',
    '@media(max-width:520px){.kpt-modal{padding:18px 14px 16px}.kpt-h2{font-size:19px}.kpt-bal strong{font-size:32px}.kpt-btn{flex:1 1 auto}}'
  ].join('');
  function injectCss() {
    if ($('#kptCss')) return;
    var s = document.createElement('style');
    s.id = 'kptCss'; s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ── point helpers ─────────────────────────────────── */
  function applyState(res) {
    if (!res || !res.ok) return;
    if (typeof res.points === 'number') S.balance = res.points;
    if (res.member) {
      if (res.member.phone) S.phone = normPhone(res.member.phone) || S.phone;
      if (res.member.name) S.name = res.member.name;
    }
    if (res.today) S.today = res.today;
    if (res.history) S.history = res.history;
    if (res.redemptions) S.redemptions = res.redemptions;
    S.member = true; S.syncedAt = Date.now();
    save(); updateUI();
  }
  function updateUI() {
    // 바뀔 때만 글자를 고쳐 씁니다(#view 안의 DOM 이 바뀌면 다시 그리는 고리를 막기 위해)
    var b = $('#kptTopBal');
    if (b) { var bt = S.member ? num(S.balance) + 'P' : ''; if (b.textContent !== bt) b.textContent = bt; }
    var qs = document.querySelectorAll('[data-kpt-quickbal]');
    var qt = S.member ? num(S.balance) + 'P' : '+P';
    for (var i = 0; i < qs.length; i++) { if (qs[i].textContent !== qt) qs[i].textContent = qt; }
  }
  function syncState() {
    if (!S.phone) return;
    api({ action: 'state', phone: S.phone }).then(function (res) {
      if (res && res.ok && res.found) applyState(res);
      else if (res && res.ok && res.found === false) {
        S.member = false; S.balance = 0; S.today = {}; S.history = []; S.redemptions = [];
        save(); updateUI();
      }
    }).catch(function () { });
  }

  function toast(msg) {
    if (typeof window.toast === 'function') { try { window.toast(msg); return; } catch (e) { } }
    var el = document.getElementById('toast');
    if (el) { el.textContent = msg; el.hidden = false; clearTimeout(window.__kptToastT); window.__kptToastT = setTimeout(function () { el.hidden = true; }, 2800); }
  }

  /* ── modal ─────────────────────────────────────────── */
  var modalOpen = false;
  var MV = { view: 'phone', msg: '', msgKind: '', reason: '', pendingPhone: '', after: null, result: null, busy: false, photo: null };

  function ensureMask() {
    if ($('#kptMask')) return;
    var m = document.createElement('div');
    m.id = 'kptMask'; m.className = 'kpt-mask'; m.hidden = true;
    m.innerHTML = '<div class="kpt-modal" role="dialog" aria-modal="true" aria-labelledby="kptTitle"><button type="button" class="kpt-x" data-kpt-act="close" aria-label="닫기">×</button><div id="kptBody"></div></div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) { if (e.target === m) closeModal(); });
  }
  function openModal(view, opt) {
    opt = opt || {};
    injectCss(); ensureMask();
    MV = { view: view || (S.member ? 'wallet' : 'phone'), msg: '', msgKind: '', reason: opt.reason || '',
      pendingPhone: opt.phone || '', after: opt.after || null, result: null, busy: false, photo: null };
    if (view === 'report') { MV.msg = ''; }
    modalOpen = true;
    $('#kptMask').hidden = false;
    try { document.documentElement.style.overflow = 'hidden'; } catch (e) { }
    renderModal();
    var f = $('#kptPhone, #kptRegPhone, #kptRepBody, #kptFitPhone');
    if (f && f.focus) { try { f.focus(); } catch (e) { } }
  }
  function closeModal() {
    modalOpen = false;
    var m = $('#kptMask'); if (m) m.hidden = true;
    try { document.documentElement.style.overflow = ''; } catch (e) { }
    MV.after = null;
  }
  function setMsg(text, kind) {
    MV.msg = text || ''; MV.msgKind = kind || '';
    var el = $('#kptMsg'); if (el) { el.className = 'kpt-msg ' + (kind || ''); el.innerHTML = text || ''; el.hidden = !text; }
  }
  function renderModal() {
    var body = $('#kptBody'); if (!body) return;
    if (MV.view === 'wallet' && !S.member) MV.view = 'phone';
    if (MV.view === 'phone') body.innerHTML = vPhone();
    else if (MV.view === 'register') body.innerHTML = vRegister();
    else if (MV.view === 'wallet') body.innerHTML = vWallet();
    else if (MV.view === 'report') body.innerHTML = vReport();
    else if (MV.view === 'reportDone') body.innerHTML = vReportDone();
    if (MV.msg) { var m = $('#kptMsg'); if (m) { m.hidden = false; m.className = 'kpt-msg ' + MV.msgKind; m.innerHTML = MV.msg; } }
  }

  function vPhone() {
    return '<h2 class="kpt-h2" id="kptTitle">🎁 내 포인트</h2>'
      + '<p class="kpt-lead">휴대폰 번호 하나로 <b>KAF뉴스 · 에브리데이 포스트 · KAF 라디오</b> 포인트가 한 지갑에 모입니다. 번호를 넣으면 보유 포인트를 바로 보여 드립니다.</p>'
      + '<label class="kpt-lb" for="kptPhone">휴대폰 번호</label>'
      + '<input class="kpt-in" id="kptPhone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="13" placeholder="예: 010-1234-5678" value="' + esc(fmtPhone(MV.pendingPhone || S.phone)) + '">'
      + '<div class="kpt-btns"><button type="button" class="kpt-btn" data-kpt-act="phone-check">내 포인트 확인</button></div>'
      + '<p class="kpt-msg ' + (MV.msgKind || '') + '" id="kptMsg"' + (MV.msg ? '' : ' hidden') + '>' + (MV.msg || '') + '</p>'
      + '<p class="kpt-foot">처음이면 이름과 동의만 더하면 <b>3,000P</b> 웰컴 포인트를 드립니다. 번호는 포인트 적립·교환에만 씁니다.</p>';
  }
  function vRegister() {
    var p = MV.pendingPhone || S.phone;
    return '<h2 class="kpt-h2" id="kptTitle">🎁 포인트 첫 등록</h2>'
      + (MV.reason ? '<p class="kpt-lead">' + MV.reason + '</p>' : '')
      + '<label class="kpt-lb" for="kptRegPhone">휴대폰 번호</label>'
      + '<input class="kpt-in" id="kptRegPhone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="13" placeholder="예: 010-1234-5678" value="' + esc(fmtPhone(p)) + '">'
      + '<label class="kpt-lb" for="kptRegName">이름 (또는 농장 이름)</label>'
      + '<input class="kpt-in" id="kptRegName" type="text" autocomplete="name" maxlength="20" placeholder="예: 김영수 / 영수딸기농장" value="' + esc(S.name || '') + '">'
      + '<label class="kpt-chk"><input type="checkbox" id="kptRegConsent"><span>[필수] 포인트 적립·자사몰 교환을 위해 이름·휴대폰 번호를 수집·이용하고, 혜택·특가 소식(문자·앱 알림)을 받는 것에 동의합니다.</span></label>'
      + '<div class="kpt-btns"><button type="button" class="kpt-btn" data-kpt-act="register">등록하고 3,000P 받기</button></div>'
      + '<p class="kpt-msg ' + (MV.msgKind || '') + '" id="kptMsg"' + (MV.msg ? '' : ' hidden') + '>' + (MV.msg || '') + '</p>'
      + '<p class="kpt-foot">이미 등록한 번호라면 <button type="button" class="kpt-navbtn" data-kpt-act="goto-phone">번호 확인으로 돌아가기</button></p>';
  }
  function histHtml() {
    var h = S.history || [];
    if (!h.length) return '<p class="kpt-share">아직 적립 내역이 없습니다.</p>';
    return '<ul class="kpt-hist">' + h.slice(0, 15).map(function (x) {
      var pts = Number(x.points) || 0;
      return '<li><span>' + esc(x.note || REASON_TXT[x.reason] || x.reason || '') + '</span><b class="' + (pts >= 0 ? 'plus' : 'minus') + '">' + (pts > 0 ? '+' : '') + num(pts) + 'P</b></li>';
    }).join('') + '</ul>';
  }
  function vWallet() {
    var items = ITEMS.map(function (it) {
      var can = S.balance >= it.cost;
      return '<div class="kpt-item"><div class="kpt-item-b"><b>' + esc(it.name) + '</b><span>' + esc(it.desc) + '</span></div>'
        + '<button type="button" class="kpt-btn sm" data-kpt-act="redeem" data-item="' + it.id + '"' + (can ? '' : ' disabled') + '>' + num(it.cost) + 'P 교환</button></div>';
    }).join('');
    var red = (S.redemptions || []).map(function (r) {
      return '<li><span>🎟️ ' + esc(r.itemName) + ' <b>' + esc(r.code) + '</b></span><b class="minus">-' + num(r.points) + 'P</b></li>';
    }).join('');
    return '<h2 class="kpt-h2" id="kptTitle">🎁 내 포인트 지갑</h2>'
      + '<p class="kpt-who">' + esc(S.name || '농민') + '님 · ' + esc(fmtPhone(S.phone)) + '<button type="button" data-kpt-act="logout">다른 번호</button></p>'
      + '<div class="kpt-bal"><small>보유 포인트</small><strong>' + num(S.balance) + '</strong><span>P</span></div>'
      + '<p class="kpt-share">에브리데이 포스트(출석·오목·두뇌 놀이터)와 같은 지갑입니다. 같은 번호로 적립한 포인트가 모두 여기에 합산됩니다.</p>'
      + '<div class="kpt-h3">🛒 자사몰에서 쓰기</div>'
      + items
      + '<p class="kpt-foot">교환하면 <b>접수 번호</b>가 나옵니다. <a href="' + esc(CFG.mallUrl) + '" target="_blank" rel="noopener">한국농수산TV 자사몰(' + esc(CFG.mallUrl.replace(/^https?:\/\//, '')) + ')</a> 주문 시 배송메모에 접수 번호를 적거나 가입한 번호로 매칭해 드립니다.</p>'
      + (red ? '<div class="kpt-h3">🎟️ 교환 접수 내역</div><ul class="kpt-hist">' + red + '</ul>' : '')
      + '<div class="kpt-h3">📋 최근 적립 내역</div>' + histHtml()
      + '<div class="kpt-h3">💡 오늘 더 받을 수 있는 포인트</div>'
      + '<ol class="kpt-steps">'
      + '<li>⭐ <b>내 맞춤 뉴스 구독</b> +500P (1번호 1회) — <a href="#fit" data-kpt-act="gofit" style="color:#0b4d2c;text-decoration:underline">맞춤 설정 화면</a></li>'
      + '<li>📸 <b>현장 제보</b> +200P (하루 1회 · 채택 +1,000P)</li>'
      + '<li>🗳️ <b>오늘의 농민 투표</b> +30P · 한 줄 의견 +50P (하루 1회)</li>'
      + '<li>📖 <b>기사 완독 도장</b> +30P · ✅ <b>농사 O/X 퀴즈</b> +50P (하루 1회)</li>'
      + '</ol>'
      + '<p class="kpt-msg ' + (MV.msgKind || '') + '" id="kptMsg"' + (MV.msg ? '' : ' hidden') + '>' + (MV.msg || '') + '</p>';
  }
  function vReport() {
    return '<h2 class="kpt-h2" id="kptTitle">📸 현장 제보 · 농사 사진</h2>'
      + '<p class="kpt-lead">밭에서 겪은 일, 사진 한 장으로 알려 주세요. 접수하면 <b>+200P</b>, 기사에 채택되면 <b>+1,000P</b>를 더 드립니다.</p>'
      + '<label class="kpt-lb" for="kptRepName">이름</label>'
      + '<input class="kpt-in" id="kptRepName" type="text" maxlength="20" autocomplete="name" placeholder="예: 김영수" value="' + esc(S.name || '') + '">'
      + '<label class="kpt-lb" for="kptRepPhone">휴대폰 번호 (포인트 적립)</label>'
      + '<input class="kpt-in" id="kptRepPhone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="13" placeholder="예: 010-1234-5678" value="' + esc(fmtPhone(S.phone)) + '">'
      + '<label class="kpt-lb" for="kptRepRegion">지역 (시·군·읍면)</label>'
      + '<input class="kpt-in" id="kptRepRegion" type="text" maxlength="40" placeholder="예: 경북 의성군 점곡면">'
      + '<label class="kpt-lb" for="kptRepCrops">작물·품목 (선택)</label>'
      + '<input class="kpt-in" id="kptRepCrops" type="text" maxlength="60" placeholder="예: 마늘, 양파 / 한우 / 양식장">'
      + '<label class="kpt-lb" for="kptRepBody">제보 내용</label>'
      + '<textarea class="kpt-in" id="kptRepBody" maxlength="800" placeholder="언제·어디서·무슨 일이 있었는지 적어 주세요. 사진 설명도 함께 적으면 좋습니다."></textarea>'
      + '<label class="kpt-lb" for="kptRepNote">사진 설명 (선택)</label>'
      + '<input class="kpt-in" id="kptRepNote" type="text" maxlength="120" placeholder="예: 비 온 뒤 마늘밭 고랑에 물이 찬 모습">'
      + '<div style="margin-top:10px"><label class="kpt-file">📷 사진 첨부 (선택)<input type="file" accept="image/*" id="kptRepFile"></label><span class="kpt-filename" id="kptRepFileN"></span></div>'
      + '<label class="kpt-chk"><input type="checkbox" id="kptRepConsent"><span>[필수] 제보 내용과 사진은 KAF뉴스 보도와 한국농수산TV 영상에 쓰일 수 있으며, 연락처는 제보 확인과 포인트 적립에만 씁니다.</span></label>'
      + '<div class="kpt-btns"><button type="button" class="kpt-btn" data-kpt-act="report-submit">제보 보내고 +200P 받기</button></div>'
      + '<p class="kpt-msg ' + (MV.msgKind || '') + '" id="kptMsg"' + (MV.msg ? '' : ' hidden') + '>' + (MV.msg || '') + '</p>'
      + '<p class="kpt-foot">사진은 한 장을 보낼 수 있습니다. 여러 장이나 영상은 <a href="https://pf.kakao.com/_tySHxj/chat" target="_blank" rel="noopener">카카오톡 채널 한국농수산TV</a>로 보내 주세요.</p>';
  }
  function vReportDone() {
    var r = MV.result || {};
    return '<h2 class="kpt-h2" id="kptTitle">✅ 제보 접수 완료</h2>'
      + '<p class="kpt-lead">접수번호 <b>' + esc(r.reportId || '') + '</b>' + (r.awarded ? ' · <b>+' + r.awarded + 'P</b> 적립했습니다.' : ' · 오늘 제보 포인트는 이미 받으셨어요.') + '</p>'
      + '<p class="kpt-explain">기자가 내용을 확인한 뒤 기사에 채택되면 <b>+1,000P</b>를 더 드립니다. 보유 포인트: <b>' + num(S.balance) + 'P</b></p>'
      + '<div class="kpt-btns"><button type="button" class="kpt-btn ghost" data-kpt-act="report-again">다른 제보 보내기</button><button type="button" class="kpt-btn" data-kpt-act="close">닫기</button></div>';
  }

  /* ── modal actions ─────────────────────────────────── */
  function phoneCheck() {
    var v = normPhone(($('#kptPhone') || {}).value || '');
    if (!v) return setMsg('휴대폰 번호를 다시 확인해 주세요. 예: 010-1234-5678', 'err');
    setMsg('확인하는 중…', '');
    api({ action: 'state', phone: v }).then(function (res) {
      if (!res || res.ok === false) return setMsg('확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'err');
      if (res.found) { applyState(res); MV.view = 'wallet'; MV.msg = ''; MV.msgKind = ''; renderModal(); }
      else { MV.pendingPhone = v; MV.view = 'register'; MV.msg = ''; MV.msgKind = ''; renderModal(); }
    }).catch(function () { setMsg('인터넷 연결을 확인하고 다시 시도해 주세요.', 'err'); });
  }
  function doRegister() {
    var phone = normPhone(($('#kptRegPhone') || {}).value || '');
    var name = (($('#kptRegName') || {}).value || '').trim();
    var consent = !!($('#kptRegConsent') || {}).checked;
    if (!phone) return setMsg('휴대폰 번호를 다시 확인해 주세요.', 'err');
    if (!name) return setMsg('이름(또는 농장 이름)을 적어 주세요.', 'err');
    if (!consent) return setMsg('이름·휴대폰 번호 수집·이용과 혜택 소식 수신 동의(필수)에 체크해 주세요.', 'err');
    setMsg('등록하는 중…', '');
    api({ action: 'register', phone: phone, name: name, consent: true }).then(function (res) {
      if (!res || res.ok === false) {
        var map = { phone_invalid: '휴대폰 번호를 다시 확인해 주세요.', name_required: '이름을 적어 주세요.', consent_required: '동의에 체크해 주세요.' };
        return setMsg(map[res && res.error] || '등록하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'err');
      }
      applyState(res);
      S.phone = phone; S.name = name; S.member = true; save(); updateUI();
      var after = MV.after;
      if (after) { closeModal(); toast('🎉 등록 완료! 3,000P 웰컴 포인트를 드렸습니다.'); try { after(); } catch (e) { } return; }
      MV.view = 'wallet'; MV.msg = res.isNew ? '🎉 3,000P 웰컴 포인트를 드렸습니다.' : ''; MV.msgKind = 'ok'; renderModal();
    }).catch(function () { setMsg('인터넷 연결을 확인하고 다시 시도해 주세요.', 'err'); });
  }
  function requireMember(after, reason) {
    if (S.member && S.phone) { after(); return; }
    openModal('register', { after: after, reason: reason || '휴대폰 번호만 등록하면 바로 참여할 수 있어요. 처음 등록하면 3,000P 웰컴 포인트도 함께 드립니다.', phone: S.phone || '' });
  }
  function doRedeem(itemId) {
    var it = null; for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].id === itemId) it = ITEMS[i];
    if (!it) return;
    if (S.balance < it.cost) return setMsg('포인트가 부족합니다.', 'err');
    if (!window.confirm(num(it.cost) + 'P를 차감하고 「' + it.name + '」으로 교환 접수할까요?')) return;
    setMsg('교환 접수 중…', '');
    api({ action: 'redeem', phone: S.phone, itemId: it.id }).then(function (res) {
      if (!res || res.ok === false) {
        if (res && res.error === 'insufficient') return setMsg('포인트가 부족합니다. (필요 ' + num(res.need) + 'P)', 'err');
        return setMsg('교환하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'err');
      }
      applyState(res);
      var c = res.code || '';
      MV.msg = '✅ 교환 접수 완료 — 「' + esc(it.name) + '」<div class="kpt-code"><small>교환 접수 번호</small><br><b>' + esc(c) + '</b>'
        + '<p>한국농수산TV 자사몰 주문 시 <b>배송메모</b>에 접수 번호를 적거나 가입한 번호로 매칭해 드립니다.</p>'
        + '<a class="kpt-codelink" href="' + esc(CFG.mallUrl) + '" target="_blank" rel="noopener">🛒 자사몰 가기 (' + esc(CFG.mallUrl.replace(/^https?:\/\//, '')) + ') ›</a></div>';
      MV.msgKind = 'ok';
      renderModal();
    }).catch(function () { setMsg('인터넷 연결을 확인하고 다시 시도해 주세요.', 'err'); });
  }

  /* photo: resize on client → JPEG dataURL */
  function pickPhoto(file) {
    MV.photo = null;
    if (!file) return;
    if (!/^image\//.test(file.type)) { MV.photoErr = '이미지 파일만 올릴 수 있습니다.'; return; }
    var fr = new FileReader();
    fr.onload = function () {
      var img = new Image();
      img.onload = function () {
        var max = 1280, w = img.width, h = img.height;
        if (w > max || h > max) { var r = Math.min(max / w, max / h); w = Math.round(w * r); h = Math.round(h * r); }
        try {
          var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          var data = cv.toDataURL('image/jpeg', 0.72);
          MV.photo = { name: file.name || 'photo.jpg', type: 'image/jpeg', data: data };
          var n = $('#kptRepFileN'); if (n) n.textContent = (file.name || '사진') + ' · ' + Math.round(data.length * 0.75 / 1024) + 'KB';
        } catch (e) { MV.photo = { name: file.name || 'photo.jpg', type: file.type || 'image/jpeg', data: fr.result }; }
      };
      img.onerror = function () { MV.photo = { name: file.name || 'photo.jpg', type: file.type || 'image/jpeg', data: fr.result }; };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  }
  function doReportSubmit() {
    var name = (($('#kptRepName') || {}).value || '').trim();
    var phone = normPhone(($('#kptRepPhone') || {}).value || '');
    var region = (($('#kptRepRegion') || {}).value || '').trim();
    var crops = (($('#kptRepCrops') || {}).value || '').trim();
    var body = (($('#kptRepBody') || {}).value || '').trim();
    var photoNote = (($('#kptRepNote') || {}).value || '').trim();
    var consent = !!($('#kptRepConsent') || {}).checked;
    if (!phone) return setMsg('휴대폰 번호를 다시 확인해 주세요.', 'err');
    if (!name) return setMsg('이름을 적어 주세요.', 'err');
    if (body.length < 5) return setMsg('제보 내용을 5자 이상 적어 주세요.', 'err');
    if (!consent) return setMsg('제보 활용·연락처 이용 동의(필수)에 체크해 주세요.', 'err');
    MV.busy = true; setMsg('제보를 보내는 중…', '');
    var go = function () {
      var payload = { action: 'kafReport', phone: phone, name: name, region: region, crops: crops, body: body,
        photoNote: photoNote, consent: true };
      if (MV.photo) payload.photo = MV.photo;
      return api(payload);
    };
    var pre = (S.member && S.phone === phone) ? Promise.resolve({ ok: true }) : api({ action: 'register', phone: phone, name: name, consent: true });
    pre.then(function (r) {
      if (!r || r.ok === false) throw new Error(r && r.error || 'register_failed');
      if (r && r.found) applyState(r);
      return go();
    }).then(function (res) {
      MV.busy = false;
      if (!res || res.ok === false) {
        var map = { phone_invalid: '휴대폰 번호를 다시 확인해 주세요.', body_short: '제보 내용을 조금 더 적어 주세요.', consent_required: '동의에 체크해 주세요.', not_registered: '포인트 등록을 먼저 해 주세요.' };
        return setMsg(map[res && res.error] || '제보를 보내지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'err');
      }
      applyState(res);
      MV.result = { reportId: res.reportId, awarded: res.awarded };
      MV.view = 'reportDone'; MV.msg = ''; MV.msgKind = '';
      renderModal();
      toast(res.awarded ? '📸 제보 접수 완료! +' + res.awarded + 'P 적립' : '📸 제보 접수 완료');
    }).catch(function (e) {
      MV.busy = false;
      setMsg(e && e.message === 'consent_required' ? '동의에 체크해 주세요.' : '보내지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.', 'err');
    });
  }

  /* ── poll widget ───────────────────────────────────── */
  function pctWidth(pc) { return Math.max(pc || 0, 2); }
  function renderPoll(mount, p) {
    mount.__poll = p;
    if (!document.body.contains(mount)) return;
    var voted = p.myChoice > 0;
    var opts = p.options.map(function (text, i) {
      var idx = i + 1, c = p.counts[i] || 0, pc = p.percents[i] || 0;
      if (voted) {
        return '<div class="kpt-opt' + (idx === p.myChoice ? ' mine' : '') + '">'
          + '<span class="kpt-bar" style="width:' + pctWidth(pc) + '%"></span>'
          + '<span class="kpt-opt-t">' + (idx === p.myChoice ? '✓ ' : '') + esc(text) + '</span>'
          + '<span class="kpt-opt-p">' + pc + '%<small>' + c + '표</small></span></div>';
      }
      return '<button type="button" class="kpt-opt" data-kpt-vote="' + idx + '">' + esc(text) + '</button>';
    }).join('');
    var extra = '';
    if (voted) {
      extra += '<p class="kpt-pollmeta">참여 ' + num(p.total) + '명 · 1인 1표 · 매일 새 투표' + (p.myComment ? ' · <b style="color:#0b4d2c">내 의견 남김</b>' : '') + '</p>';
      if (!p.myComment) {
        extra += '<div class="kpt-opin"><input id="kptOpinion" type="text" maxlength="80" placeholder="한 줄 의견 (+50P)"><button type="button" data-kpt-opinion="1">의견 남기기</button></div>';
      } else {
        extra += '<p class="kpt-done-txt">✅ 오늘 한 줄 의견을 남겼습니다. 내일 또 새 투표로 +30P!</p>';
      }
    } else {
      extra += '<p class="kpt-pollmeta">1인 1표 · 누르면 바로 집계됩니다 · 참여 ' + num(p.total) + '명</p>';
    }
    if (p.comments && p.comments.length) {
      extra += '<ul class="kpt-comments">' + p.comments.slice(0, 5).map(function (c) {
        return '<li><b>' + esc(c.name || '농민') + '</b>' + (c.region ? ' <small>' + esc(c.region) + '</small>' : '') + '<br>' + esc(c.text) + '</li>';
      }).join('') + '</ul>';
    }
    mount.innerHTML = '<section class="kpt-card kpt-poll"><div class="kpt-cardh"><span class="kpt-badge">🗳️ 오늘의 농민 투표</span><span class="kpt-pts">+30P · 의견 +50P</span></div>'
      + '<h3 class="kpt-q">' + esc(p.question) + '</h3>' + opts + extra + '</section>';
  }
  function mountPoll(mount) {
    if (!mount || mount.getAttribute('data-kpt-mounted') === '1') return;
    mount.setAttribute('data-kpt-mounted', '1');
    mount.innerHTML = '<section class="kpt-card kpt-poll"><div class="kpt-cardh"><span class="kpt-badge">🗳️ 오늘의 농민 투표</span><span class="kpt-pts">+30P · 의견 +50P</span></div><p class="kpt-load">투표를 불러오는 중…</p></section>';
    api({ action: 'kafPoll', phone: S.phone || '' }).then(function (res) {
      if (!res || res.ok === false || !res.poll) { mount.innerHTML = '<section class="kpt-card"><p class="kpt-load">투표를 불러오지 못했습니다. 잠시 뒤 새로 고쳐 주세요.</p></section>'; return; }
      renderPoll(mount, res.poll);
    }).catch(function () { mount.innerHTML = '<section class="kpt-card"><p class="kpt-load">투표를 불러오지 못했습니다.</p></section>'; });
  }
  function doVote(mount, idx) {
    var p = mount.__poll; if (!p) return;
    requireMember(function () {
      var payload = { action: 'kafVote', phone: S.phone, voteId: p.voteId, choice: idx };
      api(payload).then(function (res) {
        if (res && res.ok === false && res.error === 'not_registered') { S.member = false; save(); requireMember(function () { doVote(mount, idx); }, ''); return; }
        if (!res || res.ok === false) { toast('투표하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); return; }
        applyState(res);
        if (res.poll) renderPoll(mount, res.poll);
        toast(res.duplicate ? '이미 오늘 투표에 참여하셨어요.' : ('🗳️ 투표 완료! +' + res.awarded + 'P 적립'));
      }).catch(function () { toast('인터넷 연결을 확인해 주세요.'); });
    }, '투표에 참여하려면 휴대폰 번호만 등록해 주세요.<br>처음 등록하면 <b>3,000P</b> 웰컴 포인트를 바로 드립니다.');
  }
  function doOpinion(mount) {
    var p = mount.__poll; if (!p) return;
    var inp = document.getElementById('kptOpinion');
    var text = ((inp && inp.value) || '').trim();
    if (text.length < 2) { toast('한 줄 의견을 2자 이상 적어 주세요.'); return; }
    requireMember(function () {
      api({ action: 'kafVoteComment', phone: S.phone, voteId: p.voteId, text: text, region: '' }).then(function (res) {
        if (!res || res.ok === false) { toast('의견을 남기지 못했습니다.'); return; }
        applyState(res);
        if (res.poll) renderPoll(mount, res.poll);
        toast(res.already ? '이미 의견을 남기셨어요.' : '🗳️ 한 줄 의견 완료! +' + res.awarded + 'P 적립');
      }).catch(function () { toast('인터넷 연결을 확인해 주세요.'); });
    }, '의견을 남기려면 휴대폰 번호를 먼저 등록해 주세요.');
  }

  /* ── quiz widget ───────────────────────────────────── */
  function renderQuiz(mount, res) {
    mount.__quiz = res;
    if (!document.body.contains(mount)) return;
    var q = res.quiz || {}, my = res.my || null;
    var body;
    if (my && my.answered) {
      var ok = !!my.correct;
      body = '<p class="kpt-quiz-result ' + (ok ? 'ok' : 'ng') + '">' + (ok ? '🎉 정답입니다! +' + (my.awarded || q.reward || 50) + 'P 적립' : '아쉽지만 오답입니다.') + '</p>'
        + '<p class="kpt-explain"><b>정답 ' + esc(res.answer || '') + '</b> — ' + esc(res.explain || '') + '</p>'
        + '<p class="kpt-quiz-foot">오늘 퀴즈에 참여하셨어요. 내일 새 문제로 다시 +50P를 드립니다.</p>';
    } else {
      body = '<div class="kpt-ox">'
        + '<button type="button" class="kpt-ox-btn" data-kpt-ox="O"><b>O</b><span>맞다</span></button>'
        + '<button type="button" class="kpt-ox-btn" data-kpt-ox="X"><b>X</b><span>아니다</span></button>'
        + '</div><p class="kpt-pollmeta">하루 한 문제 · 맞히면 +' + (q.reward || 50) + 'P</p>';
    }
    mount.innerHTML = '<section class="kpt-card kpt-quiz"><div class="kpt-cardh"><span class="kpt-badge">✅ 오늘의 농사 O/X 퀴즈</span><span class="kpt-pts">+' + (q.reward || 50) + 'P</span></div>'
      + '<h3 class="kpt-q">' + esc(q.question || '') + '</h3>' + body + '</section>';
  }
  function mountQuiz(mount) {
    if (!mount || mount.getAttribute('data-kpt-mounted') === '1') return;
    mount.setAttribute('data-kpt-mounted', '1');
    mount.innerHTML = '<section class="kpt-card kpt-quiz"><div class="kpt-cardh"><span class="kpt-badge">✅ 오늘의 농사 O/X 퀴즈</span><span class="kpt-pts">+50P</span></div><p class="kpt-load">퀴즈를 불러오는 중…</p></section>';
    api({ action: 'kafQuiz', phone: S.phone || '' }).then(function (res) {
      if (!res || res.ok === false || !res.quiz) { mount.innerHTML = '<section class="kpt-card"><p class="kpt-load">퀴즈를 불러오지 못했습니다.</p></section>'; return; }
      renderQuiz(mount, res);
    }).catch(function () { mount.innerHTML = '<section class="kpt-card"><p class="kpt-load">퀴즈를 불러오지 못했습니다.</p></section>'; });
  }
  function doQuizAnswer(mount, ans) {
    var cur = mount.__quiz; if (!cur || !cur.quiz) return;
    requireMember(function () {
      api({ action: 'kafQuizAnswer', phone: S.phone, quizId: cur.quiz.quizId, answer: ans }).then(function (res) {
        if (res && res.ok === false && res.error === 'not_registered') { S.member = false; save(); requireMember(function () { doQuizAnswer(mount, ans); }, ''); return; }
        if (!res || res.ok === false) { toast('퀴즈에 답하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); return; }
        applyState(res);
        renderQuiz(mount, {
          quiz: cur.quiz,
          my: { answered: true, answer: res.myAnswer || ans, correct: !!res.correct, awarded: res.awarded || 0 },
          answer: res.answer, explain: res.explain
        });
        toast(res.correct ? (res.awarded ? '✅ 정답! +' + res.awarded + 'P 적립' : '오늘 퀴즈 정답을 이미 받으셨어요.') : '아쉽지만 오답입니다. 해설을 확인해 보세요.');
      }).catch(function () { toast('인터넷 연결을 확인해 주세요.'); });
    }, '퀴즈에 답하려면 휴대폰 번호만 등록해 주세요.<br>처음 등록하면 <b>3,000P</b> 웰컴 포인트를 바로 드립니다.');
  }

  /* ── article read stamp ────────────────────────────── */
  var readScrollFn = null;
  function markReadDone(box) {
    box.classList.add('done');
    var btn = box.querySelector('[data-kpt-read-btn]');
    var hint = box.querySelector('[data-kpt-read-hint]');
    if (btn) { btn.disabled = true; btn.textContent = '✅ 오늘 완독 도장 완료 (+30P)'; }
    if (hint) hint.textContent = '내일 새 기사로 또 +30P를 드립니다.';
  }
  function initArticle() {
    var box = document.querySelector('[data-kpt-read]');
    if (box && box.getAttribute('data-kpt-init') !== '1') {
      box.setAttribute('data-kpt-init', '1');
      var btn = box.querySelector('[data-kpt-read-btn]');
      var hint = box.querySelector('[data-kpt-read-hint]');
      if (readScrollFn) { window.removeEventListener('scroll', readScrollFn); readScrollFn = null; }
      if (S.today && S.today.kaf_read) { markReadDone(box); }
      else {
        if (btn) btn.disabled = true;
        readScrollFn = function () {
          if (!document.body.contains(box)) { window.removeEventListener('scroll', readScrollFn); readScrollFn = null; return; }
          var doc = document.documentElement;
          var atBottom = (window.innerHeight + window.scrollY) >= (doc.scrollHeight - 180);
          if (atBottom) {
            if (btn) btn.disabled = false;
            box.classList.add('ready');
            if (hint) hint.textContent = '버튼이 켜졌어요! 누르면 +30P를 드립니다.';
            window.removeEventListener('scroll', readScrollFn); readScrollFn = null;
          }
        };
        window.addEventListener('scroll', readScrollFn, { passive: true });
        setTimeout(readScrollFn, 60);
      }
    }
    var qm = document.getElementById('kptQuizMount');
    if (qm) mountQuiz(qm);
  }
  function doRead(box) {
    var id = box.getAttribute('data-kpt-read');
    requireMember(function () {
      api({ action: 'kafRead', phone: S.phone, articleId: id }).then(function (res) {
        if (res && res.ok === false && res.error === 'not_registered') { S.member = false; save(); requireMember(function () { doRead(box); }, ''); return; }
        if (!res || res.ok === false) { toast('도장을 찍지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); return; }
        applyState(res);
        markReadDone(box);
        toast(res.duplicate ? '오늘 완독 도장은 이미 받으셨어요.' : '📖 완독 도장 완료! +' + res.awarded + 'P 적립');
      }).catch(function () { toast('인터넷 연결을 확인해 주세요.'); });
    }, '기사 완독 도장을 받으려면 휴대폰 번호만 등록해 주세요.<br>처음 등록하면 <b>3,000P</b> 웰컴 포인트를 바로 드립니다.');
  }

  /* ── #fit : 맞춤 뉴스 구독 +500P 카드 ──────────────── */
  function fitPicks() {
    var f = {};
    try { f = JSON.parse(localStorage.getItem('kaf_fit_v1') || '{}') || {}; } catch (e) { f = {}; }
    function labels(kind, ids) {
      var out = [];
      var src = (typeof FIT !== 'undefined' && FIT && FIT[kind]) ? FIT[kind] : [];
      (Array.isArray(ids) ? ids : []).forEach(function (id) {
        var hit = null;
        for (var i = 0; i < src.length; i++) if (src[i].id === id) hit = src[i];
        out.push(hit ? hit.label : id);
      });
      return out.join(', ');
    }
    return { regions: labels('regions', f.regions), crops: labels('crops', f.crops), topics: labels('topics', f.topics) };
  }
  function fitSummaryHtml() {
    var p = fitPicks();
    var bits = [];
    if (p.regions) bits.push('지역 ' + esc(p.regions));
    if (p.crops) bits.push('작물 ' + esc(p.crops));
    if (p.topics) bits.push('관심 ' + esc(p.topics));
    return bits.length ? '지금 고른 조건: <b>' + bits.join(' · ') + '</b>' : '위에서 <b>작물·지역</b>을 먼저 골라 주세요.';
  }
  function ensureFitCard() {
    if (location.hash.indexOf('#fit') !== 0) return;
    if (document.getElementById('kptFitCard')) { var sm = document.getElementById('kptFitSum'); if (sm) sm.innerHTML = fitSummaryHtml(); return; }
    var anchor = document.getElementById('kafSubCard') || document.getElementById('fitset');
    if (!anchor || !anchor.parentNode) return;
    var card = document.createElement('section');
    card.id = 'kptFitCard'; card.className = 'kpt-card kpt-fit';
    card.style.margin = '0 0 18px';
    card.innerHTML = '<div class="kpt-cardh"><span class="kpt-badge">🎁 맞춤 뉴스 구독하고 +500P 받기</span><span class="kpt-pts">1번호 1회</span></div>'
      + '<p class="kpt-lead">위에서 고른 <b>작물·지역</b>을 휴대폰 번호와 함께 저장하면 <b>+500P</b>를 드립니다. 같은 번호로 에브리데이 포스트·KAF 라디오 포인트와 합쳐서 한국농수산TV 자사몰에서 쓰세요.</p>'
      + '<p class="kpt-share" id="kptFitSum" style="margin-bottom:8px">' + fitSummaryHtml() + '</p>'
      + '<label class="kpt-lb" for="kptFitPhone">휴대폰 번호</label>'
      + '<input class="kpt-in" id="kptFitPhone" type="tel" inputmode="numeric" maxlength="13" placeholder="예: 010-1234-5678" value="' + esc(fmtPhone(S.phone)) + '">'
      + '<label class="kpt-lb" for="kptFitName">이름 (또는 농장 이름 · 선택)</label>'
      + '<input class="kpt-in" id="kptFitName" type="text" maxlength="20" placeholder="예: 김영수" value="' + esc(S.name || '') + '">'
      + '<label class="kpt-chk"><input type="checkbox" id="kptFitConsent"><span>[필수] 포인트 적립을 위해 이름·휴대폰 번호를 수집·이용하고, 혜택·특가 소식(문자·앱 알림)을 받는 것에 동의합니다.</span></label>'
      + '<div class="kpt-btns"><button type="button" class="kpt-btn" data-kpt-fit-claim="1">구독 등록하고 +500P 받기</button></div>'
      + '<p class="kpt-msg" id="kptFitMsg" hidden></p>';
    anchor.parentNode.insertBefore(card, anchor.nextSibling);
  }
  function fitMsg(text, kind) {
    var m = document.getElementById('kptFitMsg'); if (!m) return;
    m.hidden = !text; m.className = 'kpt-msg ' + (kind || ''); m.innerHTML = text || '';
  }
  function fitClaim() {
    var phone = normPhone(($('#kptFitPhone') || {}).value || '');
    var name = (($('#kptFitName') || {}).value || '').trim();
    var consent = !!($('#kptFitConsent') || {}).checked;
    var p = fitPicks();
    if (!phone) return fitMsg('휴대폰 번호를 다시 확인해 주세요. 예: 010-1234-5678', 'err');
    if (!p.crops && !p.regions && !p.topics) return fitMsg('먼저 위에서 기르는 작물이나 사는 지역을 하나 이상 골라 주세요.', 'err');
    if (!S.member && !consent) return fitMsg('이름·휴대폰 번호 수집·이용과 혜택 소식 수신 동의(필수)에 체크해 주세요.', 'err');
    fitMsg('등록하는 중…', '');
    var claimBtn = document.querySelector('[data-kpt-fit-claim]'); if (claimBtn) claimBtn.disabled = true;
    var pre = (S.member && S.phone === phone) ? Promise.resolve({ ok: true }) : api({ action: 'register', phone: phone, name: name || 'KAF독자', consent: true });
    pre.then(function (r) {
      if (!r || r.ok === false) throw new Error(r && r.error || 'register_failed');
      if (r && r.found) applyState(r);
      return api({ action: 'kafSubscribe', phone: phone, name: name || S.name || '', region: p.regions, crops: p.crops, topics: p.topics });
    }).then(function (res) {
      if (!res || res.ok === false) throw new Error(res && res.error || 'fail');
      applyState(res);
      if (res.awarded) fitMsg('✅ 맞춤 뉴스 구독 등록 완료! <b>+' + res.awarded + 'P</b> 적립했습니다. (보유 ' + num(res.points) + 'P)', 'ok');
      else fitMsg('✅ 맞춤 조건을 새로 저장했어요. 이 번호는 이미 +500P를 받았습니다. (보유 ' + num(res.points) + 'P)', 'ok');
      var sb = document.getElementById('kptFitSum'); if (sb) sb.innerHTML = fitSummaryHtml();
      var b = document.querySelector('[data-kpt-fit-claim]'); if (b) { b.disabled = false; b.textContent = '바뀐 조건으로 다시 저장'; }
      toast(res.awarded ? '⭐ 맞춤 뉴스 구독 +' + res.awarded + 'P 적립!' : '맞춤 조건을 저장했습니다.');
    }).catch(function (e) {
      var b = document.querySelector('[data-kpt-fit-claim]'); if (b) b.disabled = false;
      var map = { consent_required: '동의에 체크해 주세요.', phone_invalid: '휴대폰 번호를 다시 확인해 주세요.', not_registered: '포인트 등록을 먼저 해 주세요.' };
      fitMsg(map[e && e.message] || '등록하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.', 'err');
    });
  }

  /* ── delegated events ──────────────────────────────── */
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;

    var open = t.closest('[data-kpt-open]');
    if (open) {
      e.preventDefault();
      var which = open.getAttribute('data-kpt-open');
      openModal(which === 'report' ? 'report' : (S.member ? 'wallet' : 'phone'));
      return;
    }
    var sc = t.closest('[data-kpt-scroll]');
    if (sc) {
      e.preventDefault();
      var el = document.getElementById(sc.getAttribute('data-kpt-scroll'));
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    var vote = t.closest('[data-kpt-vote]');
    if (vote) {
      var pm = vote.closest('[data-kpt-mounted]');
      if (pm) doVote(pm, parseInt(vote.getAttribute('data-kpt-vote'), 10));
      return;
    }
    var op = t.closest('[data-kpt-opinion]');
    if (op) {
      var om = op.closest('[data-kpt-mounted]');
      if (om) doOpinion(om);
      return;
    }
    var ox = t.closest('[data-kpt-ox]');
    if (ox) {
      var qm = ox.closest('[data-kpt-mounted]');
      if (qm) doQuizAnswer(qm, ox.getAttribute('data-kpt-ox'));
      return;
    }
    var rb = t.closest('[data-kpt-read-btn]');
    if (rb) {
      if (rb.disabled) return;
      var rbox = rb.closest('[data-kpt-read]');
      if (rbox) doRead(rbox);
      return;
    }
    var fc = t.closest('[data-kpt-fit-claim]');
    if (fc) { fitClaim(); return; }

    var act = t.closest('[data-kpt-act]');
    if (act) {
      var a = act.getAttribute('data-kpt-act');
      if (a === 'close') closeModal();
      else if (a === 'phone-check') phoneCheck();
      else if (a === 'goto-phone') { MV.view = 'phone'; MV.msg = ''; MV.msgKind = ''; renderModal(); }
      else if (a === 'goto-register') { MV.pendingPhone = normPhone(($('#kptPhone') || {}).value || ''); MV.view = 'register'; renderModal(); }
      else if (a === 'register') doRegister();
      else if (a === 'logout') { if (window.confirm('다른 번호로 포인트를 확인할까요?')) { S.phone = ''; S.member = false; S.balance = 0; S.today = {}; S.history = []; S.redemptions = []; save(); updateUI(); MV.view = 'phone'; MV.msg = ''; renderModal(); } }
      else if (a === 'redeem') doRedeem(act.getAttribute('data-item'));
      else if (a === 'report-submit') { if (!MV.busy) doReportSubmit(); }
      else if (a === 'report-again') { MV.view = 'report'; MV.msg = ''; MV.msgKind = ''; MV.result = null; MV.photo = null; renderModal(); }
      else if (a === 'gofit') { e.preventDefault(); closeModal(); if (location.hash === '#fit') { var el2 = document.getElementById('kptFitCard'); if (el2) el2.scrollIntoView({ behavior: 'smooth' }); } else location.hash = 'fit'; }
      return;
    }
  });

  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'kptRepFile') {
      pickPhoto(e.target.files && e.target.files[0]);
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modalOpen) closeModal();
    if (e.key === 'Enter' && e.target && e.target.id === 'kptPhone') { e.preventDefault(); phoneCheck(); }
  });

  /* ── route hooks ───────────────────────────────────── */
  var schedTimer = 0;
  function runMounts() {
    injectCss();
    updateUI();
    var pm = document.getElementById('kptPollMount'); if (pm) mountPoll(pm);
    initArticle();
    ensureFitCard();
  }
  function onRoute() {
    clearTimeout(schedTimer);
    schedTimer = setTimeout(runMounts, 30);
  }
  function boot() {
    ensureMask();
    injectCss();
    var view = document.getElementById('view');
    if (view && window.MutationObserver) new MutationObserver(function () { onRoute(); }).observe(view, { childList: true, subtree: true });
    window.addEventListener('hashchange', onRoute);
    syncState();
    onRoute();
  }
  window.KAF_POINTS = { onRoute: onRoute, open: openModal, api: api, state: function () { return S; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
