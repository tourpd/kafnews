/* KAF뉴스 #fit — [내 맞춤 뉴스 + 맞춤 혜택 받기] 구독 카드
 *
 * app.js 의 #fit 화면(주제·작물·지역 고르기) 아래에 이메일·동의·푸시를 받는 카드를 끼워 넣고,
 * 고른 조건 + 이메일을 구글 시트(KAF뉴스_맞춤구독자_DB)에 저장한 뒤 OneSignal 태그를 붙인다.
 *
 * 저장 서버: tools/apps_script_subscribe.gs (구글 Apps Script 웹앱, 아래 SUBMIT_URL)
 * 화면에 그리는 것: fitPage() 가 이미 만든 #fitset 뒤에 #kafSubCard 한 장.
 */
(function () {
  'use strict';

  var SUBMIT_URL = 'https://script.google.com/macros/s/AKfycbzrscYNxzTIgtGFpsNhCbXuWzLU_CPjb8XMrfG_YW_d0shRsPS-_YMO6wWu9_70wVVtEA/exec'; // 구글 Apps Script 웹앱(맞춤구독 저장)
  var HEALTH_URL = 'https://script.google.com/macros/s/AKfycbzrscYNxzTIgtGFpsNhCbXuWzLU_CPjb8XMrfG_YW_d0shRsPS-_YMO6wWu9_70wVVtEA/exec?action=health';
  var STORE = 'kaf_sub_v1'; // {email,name,at,status,unsub}
  var FIT_STORE = 'kaf_fit_v1'; // app.js 와 같은 키

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function loadJSON(key, dflt) {
    try { var v = JSON.parse(localStorage.getItem(key) || ''); return v && typeof v === 'object' ? v : dflt; }
    catch (e) { return dflt; }
  }
  function saveJSON(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { } }

  function fit() {
    var f = loadJSON(FIT_STORE, {});
    return {
      topics: Array.isArray(f.topics) ? f.topics : [],
      crops: Array.isArray(f.crops) ? f.crops : [],
      regions: Array.isArray(f.regions) ? f.regions : []
    };
  }
  function hasFit() { var f = fit(); return !!(f.topics.length || f.crops.length || f.regions.length); }
  function pickedLabel() {
    var out = [];
    var boxes = document.querySelectorAll('#fitset .fit-chip.on');
    for (var i = 0; i < boxes.length; i++) {
      var t = (boxes[i].textContent || '').trim();
      if (t && out.indexOf(t) < 0) out.push(t);
    }
    return out;
  }
  function os() { return window.__kafOneSignal || null; }
  function pushId() {
    try {
      var o = os();
      var p = o && o.User && o.User.PushSubscription;
      return (p && (p.id || p.token)) || '';
    } catch (e) { return ''; }
  }
  function pushOn() {
    try { var o = os(); var p = o && o.User && o.User.PushSubscription; return !!(p && p.optedIn); } catch (e) { return false; }
  }

  /* ── 카드 그리기 ─────────────────────────────── */
  var CSS = [
    '.ksub{border:1px solid #0b4d2c;border-radius:10px;background:#f5f8f4;padding:16px 16px 14px;margin:0 0 18px}',
    '.ksub h2{font-family:\'Black Han Sans\',var(--body,sans-serif);font-size:20px;margin:0 0 6px;color:#0b4d2c;line-height:1.3}',
    '.ksub .ks-lead{font-size:14px;color:#4a4a4a;margin:0 0 12px;line-height:1.55}',
    '.ksub .ks-pick{font-size:13px;background:#fff;border:1px dashed #b9cdb8;border-radius:8px;padding:8px 10px;margin:0 0 12px;line-height:1.5}',
    '.ksub .ks-pick b{color:#0b4d2c}',
    '.ksub label.ks-f{display:block;font-size:13px;font-weight:700;color:#333;margin:10px 0 4px}',
    '.ksub input[type=text],.ksub input[type=email]{width:100%;box-sizing:border-box;padding:11px 12px;border:1px solid #c9d3c8;border-radius:8px;font-size:16px;background:#fff}',
    '.ksub .ks-consent{margin:12px 0 0;border:0;padding:0}',
    '.ksub .ks-consent label{display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:1.45;margin:0 0 8px;color:#333;font-weight:500}',
    '.ksub .ks-consent input{width:18px;height:18px;margin:1px 0 0;accent-color:#0b4d2c;flex:none}',
    '.ksub .ks-consent .ks-tag{font-weight:700;color:#0b4d2c;margin-right:2px}',
    '.ksub .ks-consent small{display:block;color:#6b6b6b;font-size:12px;margin-top:2px;font-weight:400}',
    '.ksub .ks-btns{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 0}',
    '.ksub .ks-btn{appearance:none;border:1px solid #0b4d2c;background:#0b4d2c;color:#fff;font-weight:700;font-size:15px;padding:12px 18px;border-radius:8px;cursor:pointer;font-family:inherit}',
    '.ksub .ks-btn[disabled]{opacity:.45;cursor:default}',
    '.ksub .ks-btn.ghost{background:#fff;color:#0b4d2c}',
    '.ksub .ks-msg{font-size:13px;margin:10px 0 0;line-height:1.5}',
    '.ksub .ks-msg.ok{color:#0b4d2c;font-weight:700}',
    '.ksub .ks-msg.err{color:#a3231b;font-weight:700}',
    '.ksub .ks-foot{font-size:11.5px;color:#7a7a7a;margin:12px 0 0;line-height:1.5}',
    '.ksub .ks-foot a{color:#5a6b58}',
    '.ksub .ks-done{font-size:14px;line-height:1.6}',
    '.ksub .ks-done b{color:#0b4d2c}',
    '@media (prefers-color-scheme:dark){.ksub{background:#16211a;border-color:#3f6b4d}.ksub h2{color:#b9e0c4}.ksub .ks-pick{background:#0f1a13;border-color:#3f6b4d;color:#d7e4d6}.ksub input[type=text],.ksub input[type=email]{background:#0f1a13;color:#eef4ee;border-color:#3f6b4d}.ksub .ks-consent label{color:#e2ece2}.ksub .ks-btn.ghost{background:#16211a;color:#b9e0c4}}'
  ].join('');

  function style() {
    if ($('#kafSubCss')) return;
    var s = document.createElement('style');
    s.id = 'kafSubCss';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function saved() { return loadJSON(STORE, null); }
  var reopened = false; // '다시 저장'으로 폼을 다시 연 상태 — 이미 받은 동의를 다시 요구하지 않는다
  var lastEmail = '';
  var lastArea = '';

  function chk(cond) { return cond ? ' checked' : ''; }

  function cardHTML() {
    var s = saved();
    var picks = pickedLabel();
    var pickHTML = picks.length
      ? '<div class="ks-pick">내가 고른 조건 <b>' + picks.map(esc).join(' · ') + '</b></div>'
      : '<div class="ks-pick">아직 고른 조건이 없습니다. 위에서 <b>작물·지역·관심 주제</b>를 하나 이상 골라야 맞춤 뉴스를 보내 드릴 수 있습니다.</div>';

    if (s && s.email) {
      return '<div class="ks-done">✅ <b>' + esc(s.email) + '</b> 주소로 맞춤 뉴스 신청이 저장되어 있습니다.' + (s.area ? ' <span style="font-size:13px;color:#5c5c5c">(' + esc(s.area) + ')</span>' : '') + '<br>'
        + '<span style="color:#5c5c5c;font-size:13px">조건을 바꾸셨다면 아래 버튼으로 다시 저장해 주세요.</span></div>'
        + pickHTML
        + '<div class="ks-btns">'
        + '<button class="ks-btn" type="button" data-ks="update">바뀐 조건으로 다시 저장</button>'
        + '<button class="ks-btn ghost" type="button" data-ks="push">' + (pushOn() ? '🔔 알림 켜짐' : '🔔 휴대폰 알림도 받기') + '</button>'
        + '</div>'
        + (s.unsub ? '<p class="ks-foot"><a href="' + esc(s.unsub) + '" target="_blank" rel="noopener">수신 해지</a> · 언제든 끌 수 있습니다.</p>' : '');
    }

    return pickHTML
      + '<label class="ks-f" for="ksEmail">① 받으실 이메일</label>'
      + '<input type="email" id="ksEmail" name="email" inputmode="email" autocomplete="email" placeholder="예: abc@naver.com" enterkeyhint="next" value="' + esc(lastEmail) + '">'
      + '<label class="ks-f" for="ksName">② 성함 (선택 · 농장 이름도 좋습니다)</label>'
      + '<input type="text" id="ksName" name="name" autocomplete="name" maxlength="30" placeholder="예: 김영수 / 영수딸기농장">'
      + '<label class="ks-f" for="ksArea">③ 사는 곳 시·군 (선택 · 동네 소식까지 골라 드립니다)</label>'
      + '<input type="text" id="ksArea" name="area" autocomplete="address-level2" maxlength="20" placeholder="예: 청송군 / 해남군 / 진안읍" value="' + esc(lastArea) + '">'
      + '<fieldset class="ks-consent">'
      + '<label><input type="checkbox" name="agreePrivacy" data-ks-agree="privacy"' + chk(reopened) + '><span><span class="ks-tag">[필수]</span>개인정보 수집·이용에 동의합니다.<small>항목: 이메일, 성함(선택), 기르는 작물·지역·관심 주제 / 목적: 맞춤 기사·혜택 발송 / 보관: 수신 해지 또는 2년 미사용 시 파기 (저장: Google 시트, 알림 발송: OneSignal)</small></span></label>'
      + '<label><input type="checkbox" name="agreeNews" data-ks-agree="news"' + chk(reopened) + '><span><span class="ks-tag">[필수]</span>뉴스와 소식(이메일·앱 알림)을 받겠습니다.<small>기상특보·지원사업·병해충처럼 꼭 필요한 소식</small></span></label>'
      + '<label><input type="checkbox" name="agreeAd" data-ks-agree="ad"><span><span class="ks-tag">[선택]</span>맞춤 농자재·혜택 광고성 정보도 받겠습니다.<small>기르는 작물·시기에 맞는 제품 소식. 원치 않으시면 체크하지 않으셔도 됩니다. 밤 9시~아침 8시에는 보내지 않습니다.</small></span></label>'
      + '</fieldset>'
      + '<input type="text" name="hp" id="ksHp" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0">'
      + '<div class="ks-btns">'
      + '<button class="ks-btn" type="button" data-ks="submit">맞춤 뉴스 받기</button>'
      + '<button class="ks-btn ghost" type="button" data-ks="push">🔔 휴대폰 알림도 받기</button>'
      + '</div>'
      + '<p class="ks-msg" id="ksMsg" hidden></p>'
      + '<p class="ks-foot">신청은 무료입니다. 언제든 메일 아래 해지 링크나 <a href="#fit">이 화면</a>에서 끌 수 있습니다.</p>';
  }

  function inject() {
    if (!location.hash || location.hash.indexOf('#fit') !== 0) return;
    var set = document.getElementById('fitset');
    if (!set) return;
    style();
    var card = document.getElementById('kafSubCard');
    if (card) return;
    card = document.createElement('section');
    card.id = 'kafSubCard';
    card.className = 'ksub';
    card.setAttribute('aria-label', '맞춤 뉴스 · 맞춤 혜택 구독');
    card.innerHTML = '<h2>📬 내 맞춤 뉴스 + 맞춤 혜택 받기</h2>'
      + '<p class="ks-lead">위에서 고른 작물·지역에 맞는 기사와 그 시기에 필요한 농자재·혜택만 골라 이메일과 휴대폰 알림으로 보내 드립니다. 무료입니다.</p>'
      + '<div id="ksBody">' + cardHTML() + '</div>';
    set.parentNode.insertBefore(card, set.nextSibling);
  }

  function refresh() {
    var body = document.getElementById('ksBody');
    if (body) body.innerHTML = cardHTML();
  }

  function msg(text, cls) {
    var m = document.getElementById('ksMsg');
    if (!m) return;
    m.hidden = !text;
    m.className = 'ks-msg' + (cls ? ' ' + cls : '');
    m.innerHTML = text;
  }

  /* ── 저장 ─────────────────────────────── */
  function payload() {
    var f = fit();
    return {
      name: (($('#ksName') || {}).value || '').trim(),
      area: (($('#ksArea') || {}).value || '').trim(),
      email: (($('#ksEmail') || {}).value || '').trim(),
      region: f.regions.join(','),
      crops: f.crops.join(','),
      topics: f.topics.join(','),
      push_id: pushId(),
      consent_news: true,
      consent_ad: !!($('[data-ks-agree="ad"]') || {}).checked,
      hp: (($('#ksHp') || {}).value || ''),
      ua: (navigator.userAgent || '').slice(0, 180),
      ref: location.href.slice(0, 180)
    };
  }

  function post(data) {
    if (!SUBMIT_URL) return Promise.reject(new Error('noserver'));
    var body = JSON.stringify(data);
    // 캡처 링크가 붙은 간단한 POST(프리플라이트 없음) — Apps Script 웹앱이 그대로 받는다.
    return fetch(SUBMIT_URL, { method: 'POST', body: body, redirect: 'follow', credentials: 'omit' })
      .then(function (r) { return r.text(); })
      .then(function (t) { var j = null; try { j = JSON.parse(t); } catch (e) { } return j || { ok: true, raw: t.slice(0, 200) }; });
  }

  function submit(reopen) {
    var p = payload();
    var ag = {
      privacy: !!($('[data-ks-agree="privacy"]') || {}).checked,
      news: !!($('[data-ks-agree="news"]') || {}).checked,
      ad: !!($('[data-ks-agree="ad"]') || {}).checked
    };
    if (!hasFit()) { msg('먼저 위에서 기르는 작물이나 사는 지역을 하나 이상 골라 주세요.', 'err'); scrollToSet(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(p.email)) { msg('이메일 주소를 다시 확인해 주세요. 예: abc@naver.com', 'err'); return; }
    if (!reopened && (!ag.privacy || !ag.news)) { msg('개인정보 수집·이용과 뉴스 수신 동의(필수 2칸)에 체크해 주세요.', 'err'); return; }
    var consentNews = reopened ? true : (ag.privacy && ag.news);
    p.consent_news = consentNews; p.consent_ad = ag.ad;

    var btn = $('[data-ks="submit"],[data-ks="update"]');
    if (btn) { btn.disabled = true; btn.textContent = '저장하는 중…'; }
    msg('');

    post(p).then(function (res) {
      if (res && res.ok === false) {
        var map = { email_required: '이메일을 넣어 주세요.', email_invalid: '이메일 주소 형식이 맞지 않습니다.', consent_required: '수신 동의에 체크해 주세요.', fit_required: '작물·지역을 하나 이상 골라 주세요.' };
        throw new Error(map[res.error] || '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
      }
      saveJSON(STORE, { email: p.email, name: p.name, area: p.area, at: new Date().toISOString(), status: (res && res.status) || 'active', unsub: (res && res.unsubscribe) || '' });
      reopened = false;
      tagPush(p);
      refresh();
      msg(res && res.action === 'update' ? '✅ 조건을 새로 저장했습니다. 이 메일로 맞춤 뉴스를 보내 드립니다.' : '✅ 신청이 끝났습니다. 이 메일로 맞춤 뉴스를 보내 드립니다.', 'ok');
      try { if (window.gtag) gtag('event', 'fit_subscribe', { crops: p.crops, region: p.region, topics: p.topics, consent_ad: p.consent_ad ? 1 : 0 }); } catch (e) { }
    }).catch(function (err) {
      var b = $('[data-ks="submit"],[data-ks="update"]');
      if (b) { b.disabled = false; b.textContent = reopen ? '바뀐 조건으로 다시 저장' : '맞춤 뉴스 받기'; }
      msg((err && err.message === 'noserver')
        ? '저장 서버가 아직 연결되지 않았습니다. 카카오톡 채널로 문의해 주세요.'
        : '저장하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요. (' + esc(err && err.message ? err.message : '') + ')', 'err');
    });
  }

  function scrollToSet() {
    var el = document.getElementById('fitset');
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* OneSignal 태그 — 세그먼트 발송용 */
  function tagPush(p) {
    var o = os();
    if (!o || !o.User || !o.User.addTags) return;
    try {
      o.User.addTags({
        email: p.email,
        crops: p.crops || '',
        region: p.region || '',
        topics: p.topics || '',
        consent_ad: p.consent_ad ? '1' : '0',
        fit_news: '1'
      });
    } catch (e) { }
  }

  function askPush() {
    var o = os();
    var done = function () {
      refresh();
      var id = pushId();
      if (id) { msg('🔔 이 휴대폰·브라우저로도 알림을 받습니다.', 'ok'); return; }
      if (window.Notification && Notification.permission === 'denied') {
        msg('브라우저가 알림을 차단하고 있습니다. 주소창의 자물쇠(또는 ⋮ 메뉴) → 사이트 설정 → 알림 → <b>허용</b>으로 바꾸면 휴대폰 알림도 켜집니다. 이메일은 그대로 받으십니다.', 'err');
        return;
      }
      msg('알림 권한을 받지 못했습니다. 이메일로는 그대로 받으십니다.', '');
    };
    if (o && window.Notification) {
      try {
        o.Notifications.requestPermission().then(function () { done(); }, function () { done(); });
        return;
      } catch (e) { }
    }
    if (window.Notification && Notification.requestPermission) {
      Notification.requestPermission().then(done, done);
      return;
    }
    msg('이 브라우저는 알림을 지원하지 않습니다. 이메일로 받으실 수 있습니다.', 'err');
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ks]');
    if (!b) return;
    e.preventDefault();
    var act = b.getAttribute('data-ks');
    if (act === 'submit') submit(false);
    else if (act === 'update') {
      var s = saved();
      if (s) {
        reopened = true;
        lastEmail = s.email || '';
        lastArea = s.area || '';
        saveJSON(STORE, null);
        refresh();
        msg('바뀐 조건을 확인하고 [맞춤 뉴스 받기]를 눌러 주세요. 이미 받은 동의는 그대로 둡니다.', '');
      }
    }
    else if (act === 'push') askPush();
  });

  // 화면이 다시 그려질 때마다 카드가 있게 한다(app.js 는 해시 라우팅으로 #view 를 통째로 갈아 끼운다).
  function watch() {
    inject();
    var view = document.getElementById('view');
    if (view && window.MutationObserver) {
      new MutationObserver(function () { inject(); }).observe(view, { childList: true, subtree: true });
    }
  }
  window.addEventListener('hashchange', function () { setTimeout(inject, 60); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
  else watch();
  window.KAF_SUB = { submit: submit, refresh: refresh, payload: payload };
})();
