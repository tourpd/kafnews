/**
 * KAF뉴스 맞춤 구독 DB — 구글 시트 수신 엔드포인트 (Google Apps Script 웹앱)
 *
 * 스프레드시트: KAF뉴스_맞춤구독자_DB (탭: 구독자)
 * 배포: 배포 > 새 배포 > 유형 '웹앱' · 다음 사용자로 실행 '나' · 액세스 권한 '모든 사용자'
 *
 *  - POST  본문(JSON 문자열 또는 폼) : 구독 저장(이메일 기준 upsert)
 *  - GET   ?action=health               : 살아 있는지·행 수
 *  - GET   ?action=unsubscribe&email=&sig= : 수신 해지(뉴스레터 하단 링크)
 *
 * 개인정보 최소 수집: 이름(선택)·이메일·작물·지역·주제·푸시ID·동의 여부·동의 시각/접속IP
 */

var SHEET_ID = '1cDSiyPl-g-o8o_09PDXBe-YZFmT-Ld0RObuq06qvZQg';
var TAB = '구독자';
var HEAD = ['created_at', 'name', 'email', 'region', 'crops', 'topics', 'push_id',
  'consent_news', 'consent_ad', 'status', 'consent_at', 'consent_ip', 'ua', 'updated_at', 'area'];
// 수신 해지 링크의 서명 키 (임의 문자열. 바꾸면 이미 나간 메일의 해지 링크가 무효가 된다)
var SIG_SALT = 'kaf-fit-2026-12';
var SITE = 'https://kafnews.co.kr';

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var body = readBody_(e);
    if (String(body.hp || '').trim()) return out_({ ok: true, skipped: 'honeypot' });

    var email = normEmail_(body.email);
    var pushId = String(body.push_id || '').trim().slice(0, 160);
    var consentNews = truthy_(body.consent_news);
    var consentAd = truthy_(body.consent_ad);
    var name = String(body.name || '').trim().slice(0, 30);
    var region = list_(body.region).slice(0, 3).join(',');
    var area = String(body.area || '').trim().slice(0, 20); // 시·군·읍면 (선택)
    var crops = list_(body.crops).slice(0, 12).join(',');
    var topics = list_(body.topics).slice(0, 12).join(',');

    if (!email && !pushId) return out_({ ok: false, error: 'email_required' });
    if (email && !isEmail_(email)) return out_({ ok: false, error: 'email_invalid' });
    if (!consentNews && !consentAd) return out_({ ok: false, error: 'consent_required' });
    if (!region && !crops && !topics) return out_({ ok: false, error: 'fit_required' });

    lock.waitLock(20000);
    var sh = sheet_();
    var values = sh.getDataRange().getValues();
    var now = nowStr_();
    var ip = String((e && e.parameter && e.parameter.ip) || '').slice(0, 40); // Apps Script 는 접속 IP 를 주지 않는다(빈 값)
    var ua = String(body.ua || (e && e.parameter && e.parameter.ua) || '').slice(0, 200);

    var rowIdx = findRow_(values, email, pushId);
    var status = consentNews ? 'active' : 'ad_only';
    var msg, id;
    if (rowIdx > 0) {
      var r = values[rowIdx - 1];
      var was = String(r[9] || '');
      // 이미 해지한 사람이 다시 동의하고 신청하면 되살린다. 조건만 바꾸는 경우엔 해지 상태를 유지한다.
      if (was === 'unsubscribed' && (consentNews || consentAd)) status = consentNews ? 'active' : 'ad_only';
      if (was === 'blocked') status = 'blocked';
      var row = [
        r[0] || now,                                  // created_at 유지
        name || r[1] || '',
        email || r[2] || '',
        region || r[3] || '',
        crops || r[4] || '',
        topics || r[5] || '',
        pushId || r[6] || '',
        consentNews ? 'Y' : (r[7] || 'N'),
        consentAd ? 'Y' : (r[8] || 'N'),
        status,
        (consentNews || consentAd) ? now : (r[10] || ''),
        ip || r[11] || '',
        ua || r[12] || '',
        now,
        area || r[14] || ''
      ];
      sh.getRange(rowIdx, 1, 1, HEAD.length).setValues([row]);
      msg = 'update';
      id = rowIdx;
    } else {
      var add = [now, name, email, region, crops, topics, pushId,
        consentNews ? 'Y' : 'N', consentAd ? 'Y' : 'N', status, now, ip, ua, now, area];
      sh.appendRow(add);
      msg = 'insert';
      id = sh.getLastRow();
    }
    return out_({ ok: true, action: msg, row: id, status: status, unsubscribe: unsubUrl_(email) });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) { }
  }
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  var action = String(p.action || 'health');
  try {
    if (action === 'unsubscribe') {
      var email = normEmail_(p.email);
      var sig = String(p.sig || '');
      if (!email || sig !== sig_(email)) return html_('수신 해지 링크가 올바르지 않습니다.', '메일의 해지 링크를 다시 눌러 주세요.');
      var sh = sheet_();
      var values = sh.getDataRange().getValues();
      var row = 0;
      for (var i = 1; i < values.length; i++) {
        if (normEmail_(values[i][2]) === email) { row = i + 1; break; }
      }
      if (!row) return html_('이미 등록되지 않은 주소입니다.', '');
      sh.getRange(row, 10).setValue('unsubscribed');
      sh.getRange(row, 14).setValue(nowStr_());
      return html_('수신 해지를 마쳤습니다.', 'KAF뉴스 맞춤 뉴스레터와 맞춤 소식을 더 보내지 않습니다. 다시 받으시려면 kafnews.co.kr/#fit 에서 신청해 주세요.');
    }
    var s = stats_();
    return out_({ ok: true, service: 'kaf-fit-subscribe', stats: s, time: nowStr_() });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}

/* ── 도우미 ─────────────────────────────────────────────── */

function sheet_() {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sh = ss.getSheetByName(TAB);
  if (!sh) sh = ss.insertSheet(TAB);
  if (sh.getLastRow() === 0) sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]);
  return sh;
}

function stats_() {
  var values = sheet_().getDataRange().getValues();
  var active = 0, adOnly = 0, unsub = 0, push = 0;
  for (var i = 1; i < values.length; i++) {
    var st = String(values[i][9] || '');
    if (st === 'active') active++;
    else if (st === 'ad_only') adOnly++;
    else if (st === 'unsubscribed') unsub++;
    if (String(values[i][6] || '')) push++;
  }
  return { rows: Math.max(values.length - 1, 0), active: active, ad_only: adOnly, unsubscribed: unsub, with_push: push };
}

function findRow_(values, email, pushId) {
  var byEmail = 0, byPush = 0;
  for (var i = 1; i < values.length; i++) {
    var e = normEmail_(values[i][2]);
    var q = String(values[i][6] || '').trim();
    if (!byEmail && email && e === email) byEmail = i + 1;
    if (!byPush && pushId && q && q === pushId) byPush = i + 1;
  }
  // 같은 사람이 기기를 바꿔 푸시ID가 새로 생겼을 때: 이메일 행을 먼저 쓴다
  return byEmail || byPush;
}

function readBody_(e) {
  var out = {};
  if (!e) return out;
  var raw = e.postData && e.postData.contents ? String(e.postData.contents) : '';
  if (raw) {
    try {
      var j = JSON.parse(raw);
      if (j && typeof j === 'object') out = j;
    } catch (ignore) {
      raw.split('&').forEach(function (kv) {
        if (!kv) return;
        var i = kv.indexOf('=');
        var k = decodeURIComponent((i < 0 ? kv : kv.slice(0, i)).replace(/\+/g, ' '));
        var v = i < 0 ? '' : decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
        out[k] = v;
      });
    }
  }
  if (e.parameter) for (var k in e.parameter) if (!(k in out)) out[k] = e.parameter[k];
  return out;
}

function normEmail_(v) { return String(v || '').trim().toLowerCase(); }
function isEmail_(v) { return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v); }
function truthy_(v) {
  var s = String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'y' || s === 'yes' || s === 'on';
}
function list_(v) {
  if (v === undefined || v === null) return [];
  var arr = Array.isArray(v) ? v : String(v).split(/[,|\s]+/);
  var out = [];
  for (var i = 0; i < arr.length; i++) {
    var s = String(arr[i] || '').trim();
    if (s && out.indexOf(s) < 0) out.push(s);
  }
  return out;
}
function sig_(email) {
  var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, email + '|' + SIG_SALT);
  var h = '';
  for (var i = 0; i < d.length; i++) {
    var b = (d[i] < 0 ? d[i] + 256 : d[i]).toString(16);
    h += b.length === 1 ? '0' + b : b;
  }
  return h.slice(0, 20);
}
function unsubUrl_(email) {
  if (!email) return '';
  try { return unsubApiUrl_(email); } catch (ignore) { return SITE + '/#fit'; }
}
function unsubApiUrl_(email) {
  if (!email) return '';
  return ScriptApp.getService().getUrl() + '?action=unsubscribe&email=' + encodeURIComponent(email) + '&sig=' + sig_(email);
}
function nowStr_() {
  return Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
}
function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function html_(title, body) {
  var page = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>' + title + ' - KAF뉴스</title>'
    + '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Malgun Gothic\',sans-serif;max-width:480px;margin:12vh auto;padding:0 22px;line-height:1.7;color:#1b1b1b">'
    + '<h1 style="font-size:20px;color:#0b4d2c">' + title + '</h1>'
    + '<p style="color:#555">' + body + '</p>'
    + '<p><a href="' + SITE + '/#fit" style="color:#0b4d2c;font-weight:700">kafnews.co.kr 열기</a></p>'
    + '<p style="color:#888;font-size:13px;margin-top:28px">한국농수산TV KAF뉴스</p></div>';
  return HtmlService.createHtmlOutput(page);
}
