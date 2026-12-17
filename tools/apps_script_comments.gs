/**
 * KAF뉴스 독자 소통창 — 구글 시트 댓글 엔드포인트 (Google Apps Script 웹앱)
 *
 * 스프레드시트: KAF뉴스_독자댓글_DB (탭: 댓글)
 *   https://docs.google.com/spreadsheets/d/1lO3iNSWkBiRiFIfeP4pNmuzLRerJCjSTVO6-NlTBAMA/edit
 * 배포: 배포 > 새 배포 > 유형 '웹앱' · 다음 사용자로 실행 '나' · 액세스 권한 '모든 사용자'
 *
 *  - GET  ?target=20261217-08      : 그 기사(또는 회차)의 공개 댓글 JSON (오래된 것 → 최신 순, 최근 100개)
 *  - GET  ?target=podcast-20261217-mureung
 *  - GET  ?action=health           : 살아 있는지·행 수
 *  - POST 본문(JSON 문자열) : {target, target_title, kind, nickname, region, content, cid, hp, ua}
 *         → 검증(빈 값·500자·욕설·URL·중복·연속 도배·허니팟) 후 시트에 저장, 등록된 댓글 반환
 *
 * 운영: 시트의 status 칸을 'show' → 'hide' 로 바꾸면 그 댓글은 사이트에서 사라진다.
 * 개인정보 최소 수집: 닉네임(선택)·지역/작물(선택)·의견·접속 브라우저 표시(ua). IP 는 수집하지 않는다.
 */

var SHEET_ID = '1lO3iNSWkBiRiFIfeP4pNmuzLRerJCjSTVO6-NlTBAMA';
var TAB = '댓글';
var HEAD = ['created_at', 'id', 'kind', 'target', 'target_title', 'nickname', 'region',
  'content', 'status', 'flag', 'ua'];
var MAX_LEN = 500;      // 의견 길이 제한
var MAX_NICK = 16;      // 닉네임 길이
var MAX_REGION = 24;    // 지역·작물 길이
var LIST_LIMIT = 100;   // 한 번에 돌려줄 최근 댓글 수
var RATE_MAX = 6;       // 같은 브라우저에서 10분에 남길 수 있는 수
var RATE_WINDOW = 600;  // 초

var BAD_WORDS = ['씨발', '시발', 'ㅅㅂ', 'ㅆㅂ', '개새끼', '병신', '좆', '지랄', '썅', '니미',
  '창녀', '걸레', '엠창', '도박', '카지노', '토토', '대출광고', '비아그라', '정력제',
  '텔레그램', '오피', '조건만남', '리딩방', '주식리딩', '재택알바', '부업알바', '홍보문의', '광고문의'];
var URL_RE = /(https?:\/\/|www\.|[a-z0-9-]+\.(com|net|kr|shop|xyz|top|info|me|ly|gl|cc|io)\b)/i;

function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (String(p.action || '') === 'health') {
      var sh = sheet_();
      return out_({ ok: true, tab: TAB, rows: Math.max(0, sh.getLastRow() - 1), at: nowStr_() });
    }
    var target = clean_(p.target, 80);
    if (!target) return out_({ ok: false, error: 'target_required' });
    var limit = Math.min(LIST_LIMIT, Math.max(1, parseInt(p.limit, 10) || LIST_LIMIT));

    var sh2 = sheet_();
    var last = sh2.getLastRow();
    var list = [];
    if (last > 1) {
      var values = sh2.getRange(2, 1, last - 1, HEAD.length).getValues();
      for (var i = 0; i < values.length; i++) {
        var r = values[i];
        if (String(r[3]) !== target) continue;      // target
        if (String(r[8]) !== 'show') continue;      // status
        list.push({
          id: String(r[1] || ''),
          nickname: String(r[5] || '익명'),
          region: String(r[6] || ''),
          content: String(r[7] || ''),
          at: atStr_(r[0]),
          ts: ts_(r[0])
        });
      }
    }
    list.sort(function (a, b) { return a.ts - b.ts; });   // 오래된 것 → 최신
    var total = list.length;
    if (list.length > limit) list = list.slice(list.length - limit);
    list = list.map(function (c) { return { id: c.id, nickname: c.nickname, region: c.region, content: c.content, at: c.at }; });
    return out_({ ok: true, target: target, count: total, comments: list });
  } catch (err) {
    return out_({ ok: false, error: 'server_error', detail: String(err && err.message || err).slice(0, 200) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var body = readBody_(e);
    if (String(body.hp || '').trim()) return out_({ ok: true, skipped: 'honeypot' });  // 봇

    var target = clean_(body.target, 80);
    var kind = clean_(body.kind, 12) || 'article';
    var targetTitle = clean_(body.target_title, 160);
    var nick = clean_(body.nickname, MAX_NICK) || '익명';
    var region = clean_(body.region, MAX_REGION);
    var content = clean_(body.content, MAX_LEN);
    var cid = clean_(body.cid, 40);
    var ua = clean_(body.ua, 200);

    if (!target) return out_({ ok: false, error: 'target_required', message: '어느 기사에 남길지 확인하지 못했습니다. 화면을 새로 고쳐 주세요.' });
    if (!content) return out_({ ok: false, error: 'content_required', message: '의견을 한 줄 적어 주세요.' });
    if (content.length < 2) return out_({ ok: false, error: 'content_short', message: '두 글자 이상 적어 주세요.' });
    if (String(body.content || '').length > MAX_LEN) return out_({ ok: false, error: 'content_long', message: '의견은 ' + MAX_LEN + '자까지 남길 수 있습니다.' });
    if (URL_RE.test(content)) return out_({ ok: false, error: 'spam_url', message: '인터넷 주소(링크)가 들어간 글은 올릴 수 없습니다. 링크 없이 적어 주세요.' });
    if (hasBad_(content) || hasBad_(nick) || hasBad_(region)) return out_({ ok: false, error: 'spam_word', message: '욕설이나 광고로 보이는 말은 올릴 수 없습니다. 다르게 적어 주세요.' });
    if (/(.)\1{7,}/.test(content)) return out_({ ok: false, error: 'spam_repeat', message: '같은 글자를 너무 많이 반복했습니다. 다르게 적어 주세요.' });

    var cache = CacheService.getScriptCache();
    var dupKey = 'c_' + digest_(target + '|' + content);
    if (cache.get(dupKey)) return out_({ ok: false, error: 'duplicate', message: '같은 의견이 이미 올라가 있습니다.' });

    var rateKey = 'r_' + digest_(cid || 'anon');
    var used = parseInt(cache.get(rateKey) || '0', 10) || 0;
    if (cid && used >= RATE_MAX) return out_({ ok: false, error: 'rate_limited', message: '잠시 쉬었다가 다시 남겨 주세요. (' + RATE_MAX + '건까지 연속으로 남길 수 있습니다)' });

    lock.waitLock(20000);
    var sh = sheet_();
    var nowAt = new Date();
    var now = nowStr_();
    var id = Utilities.getUuid().replace(/-/g, '').slice(0, 12);
    sh.appendRow([nowAt, id, kind, target, targetTitle, nick, region, content, 'show', '', ua]);
    lock.releaseLock();

    cache.put(dupKey, '1', RATE_WINDOW);
    cache.put(rateKey, String(used + 1), RATE_WINDOW);

    return out_({
      ok: true, count: 1,
      comment: { id: id, nickname: nick, region: region, content: content, at: now }
    });
  } catch (err) {
    return out_({ ok: false, error: 'server_error', message: '저장하지 못했습니다. 잠시 뒤 다시 남겨 주세요.', detail: String(err && err.message || err).slice(0, 200) });
  }
}

/* ── 시트 ─────────────────────────────────────────── */
function sheet_() {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var cache = CacheService.getScriptCache();
  if (!cache.get('tzok')) {   // 시트 표시 시간대를 한국 시간으로 (6시간에 한 번만 확인)
    try { ss.setSpreadsheetTimeZone('Asia/Seoul'); cache.put('tzok', '1', 21600); } catch (e) { }
  }
  var sh = ss.getSheetByName(TAB);
  if (!sh) {
    sh = ss.insertSheet(TAB);
    sh.appendRow(HEAD);
    sh.setFrozenRows(1);
    return sh;
  }
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEAD);
    sh.setFrozenRows(1);
  }
  return sh;
}

/* ── 검증 도우미 ──────────────────────────────────── */
function readBody_(e) {
  if (!e) return {};
  var raw = (e.postData && e.postData.contents) || '';
  if (raw) {
    try { return JSON.parse(raw); } catch (err) { }
    try {
      var o = {};
      raw.split('&').forEach(function (kv) {
        var i = kv.indexOf('=');
        if (i > 0) o[decodeURIComponent(kv.slice(0, i).replace(/\+/g, ' '))] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
      });
      return o;
    } catch (err2) { }
  }
  return (e.parameter || {});
}
function clean_(v, max) {
  var s = String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return max ? s.slice(0, max) : s;
}
function hasBad_(s) {
  if (!s) return false;
  var t = String(s).toLowerCase().replace(/[\s._-]+/g, '');
  for (var i = 0; i < BAD_WORDS.length; i++) {
    if (t.indexOf(BAD_WORDS[i]) >= 0) return true;
  }
  return false;
}
function digest_(s) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, String(s), Utilities.Charset.UTF_8)).replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
}
function nowStr_() {
  return Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
}
function atStr_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
  return String(v || '');
}
function ts_(v) {
  if (v instanceof Date) return v.getTime();
  var m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return 0;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 9, +m[5], +(m[6] || 0));  // KST → UTC
}
function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
