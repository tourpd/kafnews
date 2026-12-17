/* KAF뉴스 현장 의견 — 로그인 없는 0원 댓글 소통창
 *
 * 어디에 붙나: 기사 화면(본문 끝, 공유 버튼 아래)과 #podcast(라디오·팟캐스트) 화면 아래.
 * 저장 서버: tools/apps_script_comments.gs (구글 시트 KAF뉴스_독자댓글_DB + Apps Script 웹앱)
 *
 * 농민이 쓰기 쉽게: 큰 글씨, 칸 세 개(닉네임·지역/작물·의견 한 줄), 새로고침 없이 바로 표시.
 * 개인정보: 닉네임(선택)·지역/작물(선택)·의견만 저장한다. IP 는 저장하지 않는다.
 */
(function () {
  'use strict';

  var API = 'https://script.google.com/macros/s/AKfycbxeArfjijvaXlcZnNZBzm0p4tLdT7ZyYcbFmHXx4uzXagHq8JP8FE3lUdShtyEUx-wP/exec';
  var NICK_KEY = 'kaf_cmt_nick_v1';
  var REGION_KEY = 'kaf_cmt_region_v1';
  var CID_KEY = 'kaf_cmt_cid_v1';
  var PODS_URL = 'data/podcasts.json';
  var MAX = 500;
  var POD_KIND = { lecture: '농사강의', weekly: '주간 종합판', feature: '화제농가 특집' };

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k) || ''; localStorage.setItem(k, v); } catch (e) { return ''; } }
  function cid() {
    var v = store(CID_KEY);
    if (!v) { v = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); store(CID_KEY, v); }
    return v;
  }
  function kst(ts) {   // "2026-12-17 16:14:10" (한국시간) → 밀리초
    var m = String(ts || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
    if (!m) return 0;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 9, +m[5], +(m[6] || 0));
  }
  function ago(ts) {
    var t = kst(ts); if (!t) return '';
    var d = Math.round((Date.now() - t) / 1000);
    if (d < 60) return '방금 전';
    if (d < 3600) return Math.floor(d / 60) + '분 전';
    if (d < 86400) return Math.floor(d / 3600) + '시간 전';
    if (d < 86400 * 7) return Math.floor(d / 86400) + '일 전';
    var m = String(ts).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? (m[1] + '.' + m[2] + '.' + m[3]) : '';
  }

  var CSS = [
    '.kcm{border:1px solid #0b4d2c;border-radius:12px;background:#f7faf6;padding:18px 16px 14px;margin:26px 0 8px;font-size:16px}',
    '.kcm *{box-sizing:border-box}',
    '.kcm h2{font-family:"Black Han Sans",var(--body,sans-serif);font-size:22px;margin:0 0 6px;color:#0b4d2c;line-height:1.3;letter-spacing:-.5px}',
    '.kcm h2 .kcm-n{display:inline-block;min-width:26px;padding:1px 8px;margin-left:4px;border-radius:999px;background:#0b4d2c;color:#fff;font-family:inherit;font-size:15px;vertical-align:3px;text-align:center}',
    '.kcm .kcm-lead{font-size:15px;line-height:1.6;color:#41503f;margin:0 0 14px}',
    '.kcm .kcm-row{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 8px}',
    '.kcm .kcm-f{flex:1 1 140px;min-width:120px;display:block}',
    '.kcm .kcm-f span{display:block;font-size:13px;font-weight:700;color:#33452f;margin:0 0 4px}',
    '.kcm input[type=text]{width:100%;padding:13px 12px;border:1px solid #bfd0bc;border-radius:9px;font-size:17px;background:#fff;font-family:inherit}',
    '.kcm textarea{width:100%;padding:13px 12px;border:1px solid #bfd0bc;border-radius:9px;font-size:17px;line-height:1.55;background:#fff;font-family:inherit;resize:vertical;min-height:74px}',
    '.kcm input[type=text]:focus,.kcm textarea:focus{outline:2px solid #0b4d2c;outline-offset:1px}',
    '.kcm .kcm-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:10px 0 0;flex-wrap:wrap}',
    '.kcm .kcm-cnt{font-size:13px;color:#6f7d6c;font-variant-numeric:tabular-nums}',
    '.kcm .kcm-btn{appearance:none;border:1px solid #0b4d2c;background:#0b4d2c;color:#fff;font-weight:800;font-size:17px;padding:13px 22px;border-radius:9px;cursor:pointer;font-family:inherit;min-width:150px}',
    '.kcm .kcm-btn[disabled]{opacity:.5;cursor:default}',
    '.kcm .kcm-msg{font-size:15px;line-height:1.5;margin:10px 0 0;min-height:0}',
    '.kcm .kcm-msg.ok{color:#0b4d2c;font-weight:800}',
    '.kcm .kcm-msg.err{color:#a3231b;font-weight:800}',
    '.kcm .kcm-hp{position:absolute;left:-9999px;width:1px;height:1px;opacity:0}',
    '.kcm .kcm-list{list-style:none;margin:16px 0 0;padding:0;border-top:1px solid #dbe5d8}',
    '.kcm .kcm-i{padding:14px 2px;border-bottom:1px solid #e6eee4}',
    '.kcm .kcm-m{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:14px;color:#5c6b59;margin:0 0 6px}',
    '.kcm .kcm-m b{font-size:16px;color:#0b4d2c}',
    '.kcm .kcm-m .kcm-r{background:#e7f0e4;border-radius:999px;padding:2px 9px;font-size:13px;color:#33502e;font-weight:700}',
    '.kcm .kcm-m time{margin-left:auto;font-size:13px;color:#8a9787}',
    '.kcm .kcm-t{font-size:17px;line-height:1.65;margin:0;white-space:pre-wrap;word-break:break-word;color:#1e2a1c}',
    '.kcm .kcm-empty{list-style:none;padding:22px 4px;text-align:center;color:#6b7a68;font-size:16px}',
    '.kcm .kcm-sel{display:flex;align-items:center;gap:8px;margin:0 0 14px;flex-wrap:wrap}',
    '.kcm .kcm-sel label{font-size:14px;font-weight:700;color:#33452f}',
    '.kcm .kcm-sel select{flex:1 1 220px;min-width:180px;padding:12px;border:1px solid #bfd0bc;border-radius:9px;font-size:16px;background:#fff;font-family:inherit;color:#1e2a1c}',
    '.kcm .kcm-foot{font-size:13px;line-height:1.6;color:#7c8a79;margin:14px 0 0}',
    '@media (max-width:520px){.kcm{padding:16px 13px 12px}.kcm h2{font-size:20px}.kcm .kcm-btn{width:100%}}',
    '@media (prefers-color-scheme:dark){.kcm{background:#151f18;border-color:#3f6b4d}.kcm h2{color:#b9e0c4}.kcm .kcm-lead{color:#cfdccc}.kcm .kcm-f span{color:#cfdccc}.kcm input[type=text],.kcm textarea,.kcm .kcm-sel select{background:#0f1a13;color:#eef4ee;border-color:#3f6b4d}.kcm .kcm-t{color:#e7efe6}.kcm .kcm-m{color:#a9b8a6}.kcm .kcm-m b{color:#b9e0c4}.kcm .kcm-m .kcm-r{background:#22331f;color:#cfe4c9}.kcm .kcm-list{border-top-color:#2c4233}.kcm .kcm-i{border-bottom-color:#233629}.kcm .kcm-empty{color:#9aab97}.kcm .kcm-foot{color:#8d9c8a}}'
  ].join('');

  function style() {
    if ($('#kafCmtCss')) return;
    var s = document.createElement('style');
    s.id = 'kafCmtCss';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ── 통신 ─────────────────────────────────────── */
  function getJSON(target) {
    return fetch(API + '?target=' + encodeURIComponent(target) + '&_=' + Date.now(), { cache: 'no-store', credentials: 'omit' })
      .then(function (r) { return r.text(); })
      .then(function (t) { var j = JSON.parse(t); if (!j || j.ok !== true) throw new Error((j && j.error) || 'bad'); return j; });
  }
  function postJSON(payload) {
    return fetch(API, {
      method: 'POST',
      body: JSON.stringify(payload),
      redirect: 'follow',
      credentials: 'omit'
    }).then(function (r) { return r.text(); })
      .then(function (t) { var j = JSON.parse(t); if (!j) throw new Error('bad'); return j; });
  }

  /* ── 화면 그리기 ──────────────────────────────── */
  function panelHTML(opts) {
    var sel = opts.select || '';
    return '<div class="kcm-h">'
      + '<h2>' + esc(opts.heading) + '<span class="kcm-n" data-kcm-n>0</span></h2>'
      + '<p class="kcm-lead">' + opts.lead + '</p>'
      + '</div>'
      + sel
      + '<form class="kcm-form" data-kcm-form novalidate>'
      + '<div class="kcm-row">'
      + '<label class="kcm-f"><span>닉네임 (없으면 익명)</span><input type="text" name="nickname" maxlength="16" value="' + esc(store(NICK_KEY)) + '" placeholder="예: 청송 사과농부" autocomplete="nickname" enterkeyhint="next"></label>'
      + '<label class="kcm-f"><span>지역·작물 (선택)</span><input type="text" name="region" maxlength="24" value="' + esc(store(REGION_KEY)) + '" placeholder="예: 안동 사과" autocomplete="off" enterkeyhint="next"></label>'
      + '</div>'
      + '<textarea name="content" rows="2" maxlength="' + MAX + '" placeholder="한 줄 의견을 적어 주세요. (500자까지)" data-kcm-text enterkeyhint="enter"></textarea>'
      + '<div class="kcm-bar"><span class="kcm-cnt" data-kcm-cnt>0 / ' + MAX + '</span>'
      + '<button type="submit" class="kcm-btn" data-kcm-send>의견 남기기</button></div>'
      + '<input class="kcm-hp" type="text" name="hp" tabindex="-1" autocomplete="off" aria-hidden="true">'
      + '<p class="kcm-msg" data-kcm-msg role="status" aria-live="polite"></p>'
      + '</form>'
      + '<ol class="kcm-list" data-kcm-list><li class="kcm-empty">의견을 불러오는 중입니다…</li></ol>'
      + '<p class="kcm-foot">서로 존중하는 말로 남겨 주세요. 링크·광고·욕설은 자동으로 걸러집니다. 운영: KAF뉴스</p>';
  }

  function itemHTML(c) {
    return '<li class="kcm-i">'
      + '<div class="kcm-m"><b>' + esc(c.nickname || '익명') + '</b>'
      + (c.region ? '<span class="kcm-r">' + esc(c.region) + '</span>' : '')
      + '<time datetime="' + esc(String(c.at || '').replace(' ', 'T')) + '">' + esc(ago(c.at)) + '</time></div>'
      + '<p class="kcm-t">' + esc(c.content) + '</p></li>';
  }

  function renderList(list, box, n) {
    if (!list.length) {
      box.innerHTML = '<li class="kcm-empty">첫 번째 현장 의견을 남겨 주세요.</li>';
    } else {
      box.innerHTML = list.map(itemHTML).join('');
    }
    if (n) n.textContent = String(list.length);
  }

  function msg(el, text, kind) {
    el.textContent = text || '';
    el.className = 'kcm-msg' + (kind ? ' ' + kind : '');
  }

  function bind(el, target, title, opts) {
    style();
    el.dataset.kcm = '1';
    var form = $('[data-kcm-form]', el);
    var text = $('[data-kcm-text]', el);
    var cnt = $('[data-kcm-cnt]', el);
    var listBox = $('[data-kcm-list]', el);
    var nEl = $('[data-kcm-n]', el);
    var msgEl = $('[data-kcm-msg]', el);
    var btn = $('[data-kcm-send]', el);
    var nickIn = form.querySelector('[name=nickname]');
    var regIn = form.querySelector('[name=region]');
    var state = { target: target, title: title, kind: opts.kind, items: [] };

    function load() {
      if (!state.target) {
        renderList([], listBox, nEl);
        listBox.innerHTML = '<li class="kcm-empty">회차를 고르면 그 회차의 의견을 볼 수 있습니다.</li>';
        return;
      }
      getJSON(state.target).then(function (j) {
        state.items = j.comments || [];
        renderList(state.items, listBox, nEl);
      }).catch(function () {
        listBox.innerHTML = '<li class="kcm-empty">의견을 불러오지 못했습니다. 잠시 뒤 화면을 새로 고쳐 주세요. 그래도 의견은 남기실 수 있습니다.</li>';
      });
    }

    text.addEventListener('input', function () {
      cnt.textContent = text.value.length + ' / ' + MAX;
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (btn.disabled) return;
      var body = text.value.trim();
      var hp = form.querySelector('[name=hp]').value;
      if (!body) { msg(msgEl, '의견을 한 줄 적어 주세요.', 'err'); text.focus(); return; }
      if (body.length < 2) { msg(msgEl, '두 글자 이상 적어 주세요.', 'err'); text.focus(); return; }
      if (!state.target) { msg(msgEl, '회차를 먼저 골라 주세요.', 'err'); return; }

      var nick = (nickIn.value || '').trim();
      var region = (regIn.value || '').trim();
      btn.disabled = true;
      btn.textContent = '올리는 중…';
      msg(msgEl, '', '');

      postJSON({
        target: state.target,
        target_title: state.title || '',
        kind: state.kind,
        nickname: nick,
        region: region,
        content: body,
        cid: cid(),
        hp: hp,
        ua: navigator.userAgent
      }).then(function (j) {
        if (j.ok && j.comment) {
          store(NICK_KEY, nick);
          store(REGION_KEY, region);
          state.items.push(j.comment);
          renderList(state.items, listBox, nEl);
          text.value = '';
          cnt.textContent = '0 / ' + MAX;
          msg(msgEl, '의견을 남겼습니다. 고맙습니다.', 'ok');
          var last = listBox.lastElementChild;
          if (last && last.scrollIntoView) { try { last.scrollIntoView({ block: 'nearest' }); } catch (_) { } }
        } else if (j.ok && j.skipped) {
          msg(msgEl, '등록하지 못했습니다. 잠시 뒤 다시 남겨 주세요.', 'err');
        } else {
          msg(msgEl, (j && j.message) || '등록하지 못했습니다. 잠시 뒤 다시 남겨 주세요.', 'err');
        }
      }).catch(function () {
        msg(msgEl, '지금은 연결이 되지 않아 등록하지 못했습니다. 잠시 뒤 다시 눌러 주세요.', 'err');
      }).then(function () {
        btn.disabled = false;
        btn.textContent = '의견 남기기';
      });
    });

    // 회차 고르기(팟캐스트) — 고른 회차의 의견을 다시 불러온다
    var sel = el.querySelector('[data-kcm-sel]');
    if (sel) {
      sel.addEventListener('change', function () {
        var e2 = (opts.pods || []).filter(function (p) { return String(p.id) === sel.value; })[0];
        state.target = 'podcast-' + sel.value;
        state.title = e2 ? String(e2.title || '') : '';
        nEl.textContent = '0';
        listBox.innerHTML = '<li class="kcm-empty">의견을 불러오는 중입니다…</li>';
        msg(msgEl, '', '');
        load();
      });
    }

    load();
    return el;
  }

  /* ── 붙이기 ───────────────────────────────────── */
  var view = document.getElementById('view');
  var podCache = null;

  function currentTarget() {
    var m = location.pathname.match(/\/a\/([\w-]+)\.html$/);
    if (m) return { kind: 'article', id: m[1] };
    var h = (location.hash || '').replace(/^#/, '');
    if (h.indexOf('a-') === 0) return { kind: 'article', id: h.slice(2) };
    if (h === 'podcast') return { kind: 'podcast' };
    return null;
  }

  function make(kind, id, title, opts) {
    var el = document.createElement('section');
    el.className = 'kcm';
    el.setAttribute('aria-label', '현장 의견');
    el.dataset.kind = kind;
    el.dataset.target = id || '';
    var lead = kind === 'podcast'
      ? '로그인 없이 한 줄이면 됩니다. 오늘 방송에 대한 생각·궁금한 점을 남겨 주세요. 다음 회차에 반영합니다.'
      : '로그인 없이 한 줄이면 됩니다. 이 기사에 대한 경험·궁금한 점을 남겨 주세요.';
    var sel = '';
    if (kind === 'podcast' && opts && opts.pods && opts.pods.length) {
      sel = '<div class="kcm-sel"><label for="kcmSel">회차</label><select id="kcmSel" data-kcm-sel>'
        + opts.pods.map(function (p) {
          return '<option value="' + esc(p.id) + '"' + (('podcast-' + p.id) === id ? ' selected' : '') + '>'
            + esc(p.label) + '</option>';
        }).join('')
        + '</select></div>';
    }
    el.innerHTML = panelHTML({
      heading: kind === 'podcast' ? '💬 청취자 의견' : '💬 현장 의견',
      lead: lead,
      select: sel
    });
    return bind(el, id, title, { kind: kind, pods: (opts && opts.pods) || [] });
  }

  function loadPods(cb) {
    if (podCache) { cb(podCache); return; }
    fetch(PODS_URL, { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (arr) {
      if (!Array.isArray(arr)) arr = [];
      podCache = arr.filter(function (p) { return p && p.id; }).map(function (p) {
        var d = String(p.date || '');
        var mmdd = d ? (d.slice(5, 7).replace(/^0/, '') + '월 ' + d.slice(8, 10).replace(/^0/, '') + '일') : '';
        var kind = POD_KIND[p.kind] || (p.slot === 'pm' ? '저녁 브리핑' : '아침 브리핑');
        var t = String(p.title || '').replace(/^\[농사강의\]\s*/, '').replace(/\s*\|\s*KAF 라디오\s*$/, '');
        if (t.length > 42) t = t.slice(0, 42) + '…';
        return { id: String(p.id), title: String(p.title || ''), label: (mmdd ? mmdd + ' · ' : '') + kind + ' — ' + t };
      });
      cb(podCache);
    }).catch(function () { podCache = []; cb(podCache); });
  }

  var queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    setTimeout(function () { queued = false; mount(); }, 60);
  }

  function mount() {
    if (!view) return;
    var t = currentTarget();
    var existing = view.querySelector('[data-kcm]');

    if (!t) { if (existing) existing.remove(); return; }

    if (t.kind === 'article') {
      var art = view.querySelector('article.art');
      if (!art) return;
      var holder = art.querySelector('.txt') || art;
      var titleEl = art.querySelector('h1');
      var title = titleEl ? titleEl.textContent : '';
      if (existing && existing.dataset.kind === 'article' && existing.dataset.target === t.id && existing.parentNode === holder) return;
      if (existing) existing.remove();
      holder.appendChild(make('article', t.id, title));
      return;
    }

    // #podcast
    if (existing && existing.dataset.kind === 'podcast' && existing.parentNode === view) return;
    if (existing) existing.remove();
    loadPods(function (pods) {
      var h = (location.hash || '').replace(/^#/, '');
      if (h !== 'podcast') return;
      var still = view.querySelector('[data-kcm]');
      if (still) return;
      var first = pods[0];
      var target = first ? 'podcast-' + first.id : '';
      var title = first ? first.title : '';
      view.appendChild(make('podcast', target, title, { pods: pods }));
    });
  }

  if (view) {
    new MutationObserver(schedule).observe(view, { childList: true, subtree: false });
    window.addEventListener('hashchange', schedule);
    window.addEventListener('load', schedule);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', schedule);
    schedule();
  }
})();
