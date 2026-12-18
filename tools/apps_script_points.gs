/**
 * 에브리데이 포스트 + KAF뉴스 — 공용 포인트 지갑 · 자사몰 교환 · 독자 사연 마당 서버 (Google Apps Script · 0원)
 * ──────────────────────────────────────────────────────────────────────────────
 * KAF뉴스(kafnews.co.kr)도 같은 시트·같은 웹앱 주소를 써서, 한 휴대폰 번호로
 * 에브리데이 포스트 · KAF 라디오 · KAF뉴스 포인트가 한 지갑에 합산됩니다.
 *   · KAF뉴스 추가 탭: 현장제보 · 농민투표 · 투표참여 · 투표의견 · 농사퀴즈 · 농사퀴즈응모 · 맞춤구독
 *   · KAF뉴스 추가 API: kafSubscribe | kafReport | kafPoll | kafVote | kafVoteComment |
 *                      kafRead | kafQuiz | kafQuizAnswer  (GET ?action=kafPoll|kafQuiz)
 *   · 채택 보너스: Apps Script 편집기에서 adoptKafReport('R-20261218-XXXX') 실행 → +1,000P
 *
 * 저장처: 구글 시트 「에브리데이포스트_포인트_DB」
 *   · 회원DB   : A phone | B name | C consent | D points | E streak | F best_streak
 *                G last_attend_date | H welcome_paid | I total_earned | J created_at | K updated_at
 *   · 적립내역 : A id | B created_at | C date | D phone | E reason | F points | G note | H balance_after
 *   · 교환신청 : A code | B created_at | C phone | D name | E item_id | F item_name | G points | H status | I note
 *   · 사연마당 : A id | B nickname | C phone | D title | E body | F likes | G status | H created_at
 *   · 사연공감 : A story_id | B liker | C created_at   (같은 사람이 같은 사연에 두 번 공감하지 못하게)
 *   · 라디오퀴즈 : A quiz_id | B question | C answer | D reward | E max_winners | F winners_count
 *   · 퀴즈응모   : A quiz_id | B phone | C nickname | D submitted_answer | E is_correct | F won | G created_at
 *
 * API (POST JSON, Content-Type: text/plain;charset=utf-8 로 보내면 CORS 없이 됩니다)
 *   { action:'register', name, phone, consent, pendingItems:[{date,reason}] }
 *   { action:'state', phone }
 *   { action:'earn', phone, date, reason }            reason: attend | omok_play | omok_win | brain_3
 *   { action:'redeem', phone, itemId }                itemId: p3000 | p5000 | p10000
 *   { action:'submitStory', nickname, phone, title, body, hp }
 *   { action:'listStories', sort:'popular'|'recent', limit, viewer }
 *   { action:'likeStory', storyId, liker }
 *   { action:'getQuiz', quizId }                      quizId 생략 시 마지막(최신) 퀴즈
 *   { action:'submitQuiz', quizId, phone, answer, nickname }
 *   GET ?health=1 , GET ?action=listStories&sort=popular , GET ?action=getQuiz
 *
 * 배포: 배포 → 새 배포 → 웹 앱 · 실행: 나(tourpd70@gmail.com) · 액세스: 모든 사용자
 *   주소(/exec)는 assets/points.js 의 endpoint 에 넣습니다.
 */

var SHEET_ID = '1ZHOOvO3-9Os4b5BN3dTsLggLLvzmaUn_8zI9b0MWsu4';
var TZ = 'Asia/Seoul';
var NOTIFY_TO = 'tourpd70@gmail.com';     // 교환 신청·새 사연 알림 (끄려면 '')
var SITE_MALL = 'https://kaftv24.cafe24.com';

var TABS = {
  members: '회원DB',
  ledger: '적립내역',
  redeem: '교환신청',
  stories: '사연마당',
  likes: '사연공감',
  quiz: '라디오퀴즈',
  quizEntries: '퀴즈응모',
  report: '현장제보',
  poll: '농민투표',
  pollVotes: '투표참여',
  pollOpinions: '투표의견',
  agriQuiz: '농사퀴즈',
  agriQuizEntries: '농사퀴즈응모',
  kafSubs: '맞춤구독'
};
var HEADERS = {
  members: ['phone', 'name', 'consent', 'points', 'streak', 'best_streak', 'last_attend_date',
    'welcome_paid', 'total_earned', 'created_at', 'updated_at'],
  ledger: ['id', 'created_at', 'date', 'phone', 'reason', 'points', 'note', 'balance_after'],
  redeem: ['code', 'created_at', 'phone', 'name', 'item_id', 'item_name', 'points', 'status', 'note'],
  stories: ['id', 'nickname', 'phone', 'title', 'body', 'likes', 'status', 'created_at'],
  likes: ['story_id', 'liker', 'created_at'],
  quiz: ['quiz_id', 'question', 'answer', 'reward', 'max_winners', 'winners_count'],
  quizEntries: ['quiz_id', 'phone', 'nickname', 'submitted_answer', 'is_correct', 'won', 'created_at']
};
/* KAF뉴스 탭 — sheet_(탭이름) 이 이름 그대로 찾으므로 탭 이름으로도 넣어 둡니다. */
HEADERS['현장제보'] = ['id', 'created_at', 'date', 'name', 'phone', 'region', 'crops', 'body', 'photo_note', 'photo_url', 'status', 'awarded', 'adopted_at'];
HEADERS['농민투표'] = ['poll_key', 'question', 'options', 'active', 'created_at'];
HEADERS['투표참여'] = ['vote_id', 'date', 'phone', 'choice', 'created_at'];
HEADERS['투표의견'] = ['id', 'vote_id', 'date', 'phone', 'name', 'region', 'text', 'created_at'];
HEADERS['농사퀴즈'] = ['quiz_key', 'question', 'answer', 'explain', 'reward', 'active'];
HEADERS['농사퀴즈응모'] = ['quiz_id', 'date', 'phone', 'answer', 'correct', 'awarded', 'created_at'];
HEADERS['맞춤구독'] = ['phone', 'name', 'region', 'crops', 'topics', 'created_at', 'updated_at'];

/* ── 포인트 규칙 (적자 방지) ─────────────────────────────── */
var POINTS = {
  welcome: 3000,          // 첫 등록 (이름 + 휴대폰 + 혜택 알림 동의)
  attend: 50,             // 매일 출석 1회
  attend_streak7: 300,    // 7일 연속 출석 보너스
  omok_play: 30,          // 오목 하루 첫 대국
  omok_win: 100,          // 오목 승리 (하루 1회 · 참여 30P 를 이미 받았으면 70P 더해 하루 오목 100P)
  brain_3: 100,           // 두뇌 놀이터 오늘 도장 3/3
  story_submit: 100,      // 따뜻한 사연 올리기 (하루 1회)
  radio_quiz: 500,        // 라디오 퀴즈 선착순 정답 (기본값 — 시트의 reward 칸을 씁니다)
  /* ── KAF뉴스 포인트 참여 ── */
  kaf_subscribe: 500,     // 내 지역·작물 맞춤 뉴스 구독 (1번호 1회)
  kaf_report: 200,        // 현장 제보·농사 사진 (하루 1회)
  kaf_report_adopt: 1000, // 제보가 기사에 채택 (건당 1회 · 편집기 adoptKafReport 실행)
  kaf_vote: 30,           // 오늘의 농민 투표 (하루 1회)
  kaf_vote_comment: 50,   // 투표 한 줄 의견 (하루 1회)
  kaf_read: 30,           // 기사 완독 도장 (하루 1회)
  kaf_quiz: 50            // 오늘의 농사 O/X 퀴즈 정답 (하루 1회)
};
var EARN_REASONS = ['attend', 'omok_play', 'omok_win', 'brain_3'];
var PENDING_REASONS = ['attend', 'attend_streak7', 'omok_play', 'omok_win', 'brain_3'];
var PENDING_MAX_DAYS = 60;
var PENDING_MAX_TOTAL = 15000;
var STORY_BONUS_REASON = 'story_submit';

var ITEMS = {
  p3000: { id: 'p3000', cost: 3000, short: '3,000원 할인권',
    name: '자사몰 3만 원 이상 주문 시 3,000원 할인권' },
  p5000: { id: 'p5000', cost: 5000, short: '5,000원 할인 + 시식팩',
    name: '자사몰 5만 원 이상 주문 시 5,000원 할인 + ABC주스·제철 사과 시식팩 증정' },
  p10000: { id: 'p10000', cost: 10000, short: '1만 원 상당 무료 증정',
    name: '자사몰 주문 시 아미65 소포장 / 농자재·가공식품 1만 원 상당 무료 증정' }
};

/* ── HTTP 입구 ────────────────────────────────────────────── */
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.health || p.ping) {
    try {
      return out({
        ok: true, service: 'everyday-post-points', sheet: SHEET_ID, at: now_(),
        members: Math.max(0, sheet_(TABS.members).getLastRow() - 1),
        ledger: Math.max(0, sheet_(TABS.ledger).getLastRow() - 1),
        redeems: Math.max(0, sheet_(TABS.redeem).getLastRow() - 1),
        stories: Math.max(0, sheet_(TABS.stories).getLastRow() - 1),
        likes: Math.max(0, sheet_(TABS.likes).getLastRow() - 1),
        quizzes: Math.max(0, sheet_(TABS.quiz).getLastRow() - 1),
        quizEntries: Math.max(0, sheet_(TABS.quizEntries).getLastRow() - 1),
        reports: Math.max(0, sheet_(TABS.report).getLastRow() - 1),
        pollVotes: Math.max(0, sheet_(TABS.pollVotes).getLastRow() - 1),
        pollOpinions: Math.max(0, sheet_(TABS.pollOpinions).getLastRow() - 1),
        agriQuizEntries: Math.max(0, sheet_(TABS.agriQuizEntries).getLastRow() - 1),
        kafSubs: Math.max(0, sheet_(TABS.kafSubs).getLastRow() - 1)
      });
    } catch (err) {
      return out({ ok: false, error: 'server', detail: String(err && err.message || err) });
    }
  }
  if (p.action === 'listStories') {
    try { return out(listStories_(p)); }
    catch (err) { return out({ ok: false, error: 'server', detail: String(err && err.message || err) }); }
  }
  if (p.action === 'state' && p.phone) {
    try { return out(state_({ phone: p.phone })); }
    catch (err) { return out({ ok: false, error: 'server', detail: String(err && err.message || err) }); }
  }
  if (p.action === 'getQuiz') {
    try { return out(getQuiz_(p)); }
    catch (err) { return out({ ok: false, error: 'server', detail: String(err && err.message || err) }); }
  }
  if (p.action === 'kafPoll') {
    try { return out(kafPoll_(p)); }
    catch (err) { return out({ ok: false, error: 'server', detail: String(err && err.message || err) }); }
  }
  if (p.action === 'kafQuiz') {
    try { return out(kafQuiz_(p)); }
    catch (err) { return out({ ok: false, error: 'server', detail: String(err && err.message || err) }); }
  }
  return out({ ok: true, service: 'everyday-post-points', hint: 'POST JSON {action: register|state|earn|redeem|submitStory|listStories|likeStory|getQuiz|submitQuiz|kafSubscribe|kafReport|kafPoll|kafVote|kafVoteComment|kafRead|kafQuiz|kafQuizAnswer}' });
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) || '';
    var d = {};
    try { d = JSON.parse(raw); } catch (err) { d = (e && e.parameter) || {}; }
    if (!d || typeof d !== 'object') d = {};

    // 허니팟 — 사람에게는 보이지 않는 칸
    if (String(d.hp || '').trim()) return out({ ok: true, skipped: 'bot' });

    var action = String(d.action || '');
    if (action === 'register') return out(register_(d));
    if (action === 'state') return out(state_(d));
    if (action === 'earn') return out(earn_(d));
    if (action === 'redeem') return out(redeem_(d));
    if (action === 'submitStory') return out(submitStory_(d));
    if (action === 'listStories') return out(listStories_(d));
    if (action === 'likeStory') return out(likeStory_(d));
    if (action === 'getQuiz') return out(getQuiz_(d));
    if (action === 'submitQuiz') return out(submitQuiz_(d));
    /* ── KAF뉴스 포인트 참여 ── */
    if (action === 'kafSubscribe') return out(kafSubscribe_(d));
    if (action === 'kafReport') return out(kafReport_(d));
    if (action === 'kafPoll') return out(kafPoll_(d));
    if (action === 'kafVote') return out(kafVote_(d));
    if (action === 'kafVoteComment') return out(kafVoteComment_(d));
    if (action === 'kafRead') return out(kafRead_(d));
    if (action === 'kafQuiz') return out(kafQuiz_(d));
    if (action === 'kafQuizAnswer') return out(kafQuizAnswer_(d));
    if (action === 'health') return doGet({ parameter: { health: 1 } });
    return out({ ok: false, error: 'unknown_action' });
  } catch (err) {
    return out({ ok: false, error: 'server', detail: String(err && err.message || err) });
  }
}

/* ── 1) 회원 등록 · 조회 ──────────────────────────────────── */
function register_(d) {
  var phone = normPhone_(d.phone);
  if (!phone) return { ok: false, error: 'phone_invalid' };
  var name = cut_(d.name, 20);
  if (!name) return { ok: false, error: 'name_required' };
  var consent = truthy_(d.consent);
  if (!consent) return { ok: false, error: 'consent_required' };

  return withLock_(function () {
    var msh = sheet_(TABS.members);
    var lsh = sheet_(TABS.ledger);
    var row = findMemberRow_(msh, phone);
    var at = now_();
    var today = today_();
    var isNew = row === 0;
    var member, awarded = 0, welcome = 0, merged = 0;

    if (isNew) {
      member = {
        phone: phone, name: name, consent: 'Y', points: 0, streak: 0, best_streak: 0,
        last_attend_date: '', welcome_paid: 'N', total_earned: 0, created_at: at, updated_at: at
      };
      welcome = POINTS.welcome;
      member.welcome_paid = 'Y';
      awarded += welcome;
    } else {
      member = memberFromRow_(msh.getRange(row, 1, 1, HEADERS.members.length).getValues()[0]);
      member.name = name || member.name;
      member.consent = 'Y';
      member.updated_at = at;
    }

    // 대기중 로컬 포인트 합산 (무로그인 체험 → 첫 등록)
    var pre = applyPending_(member, lsh, d.pendingItems, phone, at);
    merged = pre.merged;
    awarded += merged;

    if (isNew) {
      row = msh.getLastRow() + 1;
      msh.getRange(row, 1, 1, HEADERS.members.length).setNumberFormat('@');
      msh.getRange(row, 1, 1, HEADERS.members.length).setValues([memberRow_(member)]);
    } else {
      msh.getRange(row, 1, 1, HEADERS.members.length).setNumberFormat('@');
      msh.getRange(row, 1, 1, HEADERS.members.length).setValues([memberRow_(member)]);
    }

    if (welcome > 0) addLedger_(lsh, phone, today, 'welcome', welcome, '첫 등록 웰컴 포인트', member);
    if (pre.rows.length) {
      pre.rows.forEach(function (r) {
        addLedger_(lsh, phone, r.date, r.reason, r.pts, r.note, member);
      });
    }
    member.updated_at = at;
    msh.getRange(row, 1, 1, HEADERS.members.length).setValues([memberRow_(member)]);

    var res = stateFrom_(member, lsh, msh);
    res.isNew = isNew;
    res.awarded = awarded;
    res.welcome = welcome;
    res.merged = merged;
    res.at = at;
    return res;
  });
}

function state_(d) {
  var phone = normPhone_(d.phone);
  if (!phone) return { ok: false, error: 'phone_invalid' };
  return withLock_(function () {
    var msh = sheet_(TABS.members);
    var row = findMemberRow_(msh, phone);
    if (!row) return { ok: true, found: false, phone: phone };
    var member = memberFromRow_(msh.getRange(row, 1, 1, HEADERS.members.length).getValues()[0]);
    var res = stateFrom_(member, sheet_(TABS.ledger), msh);
    res.found = true;
    return res;
  });
}

function stateFrom_(member, lsh, msh) {
  var today = today_();
  var flags = { attend: false, omok_play: false, omok_win: false, brain_3: false, story_submit: false,
    kaf_report: false, kaf_vote: false, kaf_vote_comment: false, kaf_read: false, kaf_quiz: false,
    kaf_subscribe: false };
  var history = [];
  var redemptions = [];
  var lrows = ledgerRows_(lsh);
  for (var i = lrows.length - 1; i >= 0; i--) {
    var r = lrows[i];
    if (r.phone !== member.phone) continue;
    if (r.reason === 'kaf_subscribe') flags.kaf_subscribe = true; // 1번호 1회(평생)
    if (r.date === today && flags.hasOwnProperty(r.reason)) flags[r.reason] = true;
    if (history.length < 25) {
      history.push({ date: r.date, reason: r.reason, points: r.points, note: r.note, at: r.created_at });
    }
  }
  var rsh = sheet_(TABS.redeem);
  var rn = rsh.getLastRow();
  if (rn > 1) {
    var rv = rsh.getRange(2, 1, rn - 1, HEADERS.redeem.length).getValues();
    for (var j = rv.length - 1; j >= 0 && redemptions.length < 10; j--) {
      if (String(rv[j][2]).replace(/[^0-9]/g, '') !== member.phone) continue;
      redemptions.push({
        code: String(rv[j][0]), at: String(rv[j][1]), itemId: String(rv[j][4]),
        itemName: String(rv[j][5]), points: Number(rv[j][6]) || 0, status: String(rv[j][7])
      });
    }
  }
  return {
    ok: true, found: true,
    member: { name: member.name, phone: member.phone, consent: member.consent === 'Y' },
    points: member.points,
    streak: member.streak,
    best_streak: member.best_streak,
    last_attend_date: member.last_attend_date,
    total_earned: member.total_earned,
    today: flags,
    history: history,
    redemptions: redemptions
  };
}

/* 무로그인 때 쌓인 대기 항목을 서버 규칙으로 다시 계산해 넣습니다.
   {date:'YYYY-MM-DD', reason:'attend'...} 배열 — 포인트 값을 보내도 무시하고 표에서 계산합니다. */
function applyPending_(member, lsh, items, phone, at) {
  var res = { merged: 0, rows: [] };
  if (!items || !items.length) return res;
  if (typeof items === 'string') { try { items = JSON.parse(items); } catch (e) { items = []; } }
  if (!Array.isArray(items)) return res;

  var today = today_();
  var minDate = shiftDate_(today, -PENDING_MAX_DAYS);
  var seen = {};
  var attendSet = {};
  var clean = [];

  items.forEach(function (it) {
    if (!it) return;
    var date = String(it.date || '');
    var reason = String(it.reason || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    if (date < minDate || date > today) return;
    if (PENDING_REASONS.indexOf(reason) < 0) return;
    var key = date + '|' + reason;
    if (seen[key]) return;
    seen[key] = 1;
    if (reason === 'attend') attendSet[date] = 1;
    clean.push({ date: date, reason: reason });
  });

  // 이미 서버에 있는 같은 날·같은 사유는 건너뜁니다.
  var existing = {};
  ledgerRows_(lsh).forEach(function (r) {
    if (r.phone === phone) existing[r.date + '|' + r.reason] = 1;
  });

  clean.sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });

  // 같은 날 오목 승리(100P)가 있으면 참여 30P 는 따로 주지 않습니다 (하루 오목 최대 100P).
  var winDates = {};
  clean.forEach(function (it) { if (it.reason === 'omok_win') winDates[it.date] = 1; });

  clean.forEach(function (it) {
    var key = it.date + '|' + it.reason;
    if (existing[key]) return;
    if (it.reason === 'omok_play' && winDates[it.date]) return;
    if (it.reason === 'attend_streak7') {
      // 7일 연속(7·14·21…)인 날만 인정
      var run = 0;
      for (var i = 0; i < 60; i++) {
        var dd = shiftDate_(it.date, -i);
        if (attendSet[dd]) run++; else break;
      }
      if (run < 7 || run % 7 !== 0) return;
    }
    var pts = POINTS[it.reason] || 0;
    if (!pts) return;
    if (res.merged + pts > PENDING_MAX_TOTAL) return;
    var note = it.reason === 'attend_streak7' ? '7일 연속 출석 보너스(등록 전 체험 합산)' : '등록 전 체험 포인트 합산';
    res.rows.push({ date: it.date, reason: it.reason, pts: pts, note: note });
    res.merged += pts;
    existing[key] = 1;
  });

  // 출석 streak 씨앗 — 대기 출석 날짜로 연속 일수를 다시 계산합니다.
  var attendDates = Object.keys(attendSet).sort();
  if (attendDates.length) {
    var last = attendDates[attendDates.length - 1];
    if (last >= member.last_attend_date) {
      var streak = 0;
      for (var j = 0; j < 60; j++) {
        var d2 = shiftDate_(last, -j);
        if (attendSet[d2]) streak++; else break;
      }
      member.last_attend_date = last;
      member.streak = streak;
      if (streak > (member.best_streak || 0)) member.best_streak = streak;
      // 가장 긴 연속 구간도 best 로
      var best = 0, run2 = 0, prev = '';
      attendDates.forEach(function (dt) {
        if (prev && shiftDate_(prev, 1) === dt) run2++; else run2 = 1;
        if (run2 > best) best = run2;
        prev = dt;
      });
      if (best > member.best_streak) member.best_streak = best;
    }
  }
  member.updated_at = at;
  return res;
}

/* ── 2) 적립 ──────────────────────────────────────────────── */
function earn_(d) {
  var phone = normPhone_(d.phone);
  if (!phone) return { ok: false, error: 'phone_invalid' };
  var reason = String(d.reason || '');
  if (EARN_REASONS.indexOf(reason) < 0) return { ok: false, error: 'reason_invalid' };
  var today = today_();
  var date = String(d.date || today);
  if (date !== today) return { ok: false, error: 'date_mismatch', today: today };

  return withLock_(function () {
    var msh = sheet_(TABS.members);
    var lsh = sheet_(TABS.ledger);
    var row = findMemberRow_(msh, phone);
    if (!row) return { ok: false, error: 'not_registered' };
    var member = memberFromRow_(msh.getRange(row, 1, 1, HEADERS.members.length).getValues()[0]);
    var now = now_();

    // 당일 중복 적립 서버단 차단
    var lrows = ledgerRows_(lsh);
    for (var i = 0; i < lrows.length; i++) {
      if (lrows[i].phone === phone && lrows[i].date === today && lrows[i].reason === reason) {
        var dup = stateFrom_(member, lsh, msh);
        dup.duplicate = true;
        dup.awarded = 0;
        dup.reason = reason;
        return dup;
      }
    }

    // 오늘 오목 기록 — 하루 오목 보상은 최대 100P 로 묶습니다.
    //   승리 없이 첫 판을 마치면 참여 30P · 이기면 승리 100P(이미 참여 30P를 받았으면 70P 더)
    var omokPlayedToday = false, omokWonToday = false;
    for (var j = 0; j < lrows.length; j++) {
      if (lrows[j].phone !== phone || lrows[j].date !== today) continue;
      if (lrows[j].reason === 'omok_play') omokPlayedToday = true;
      if (lrows[j].reason === 'omok_win') omokWonToday = true;
    }

    var awarded = 0;
    var bonus = 0;
    var note = '';
    if (reason === 'attend') {
      var yest = shiftDate_(today, -1);
      if (member.last_attend_date === today) {
        var dup2 = stateFrom_(member, lsh, msh);
        dup2.duplicate = true; dup2.awarded = 0; dup2.reason = reason;
        return dup2;
      }
      if (member.last_attend_date === yest) member.streak = (member.streak || 0) + 1;
      else member.streak = 1;
      if (member.streak > (member.best_streak || 0)) member.best_streak = member.streak;
      member.last_attend_date = today;
      awarded += POINTS.attend;
      addLedger_(lsh, phone, today, 'attend', POINTS.attend, '출석 체크', member);
      note = '출석 체크';
      if (member.streak % 7 === 0) {
        bonus = POINTS.attend_streak7;
        awarded += bonus;
        addLedger_(lsh, phone, today, 'attend_streak7', bonus, member.streak + '일 연속 출석 보너스', member);
        note = member.streak + '일 연속 출석';
      }
    } else if (reason === 'omok_play') {
      if (omokWonToday) { awarded = 0; note = ''; }
      else {
        awarded = POINTS.omok_play;
        addLedger_(lsh, phone, today, 'omok_play', awarded, '오목 하루 첫 대국', member);
        note = '오목 첫 대국';
      }
    } else if (reason === 'omok_win') {
      awarded = omokPlayedToday ? (POINTS.omok_win - POINTS.omok_play) : POINTS.omok_win;
      addLedger_(lsh, phone, today, 'omok_win', awarded,
        omokPlayedToday ? '오목 승리 보너스 (오늘 오목 합계 100P)' : '오목 승리', member);
      note = '오목 승리';
    } else if (reason === 'brain_3') {
      awarded = POINTS.brain_3;
      addLedger_(lsh, phone, today, 'brain_3', awarded, '두뇌 놀이터 오늘 도장 3/3', member);
      note = '두뇌 놀이터 3/3';
    }

    member.updated_at = now;
    msh.getRange(row, 1, 1, HEADERS.members.length).setValues([memberRow_(member)]);

    var res = stateFrom_(member, lsh, msh);
    res.duplicate = false;
    res.awarded = awarded;
    res.bonus = bonus;
    res.reason = reason;
    res.note = note;
    return res;
  });
}

/* ── 3) 자사몰 혜택 교환 ──────────────────────────────────── */
function redeem_(d) {
  var phone = normPhone_(d.phone);
  if (!phone) return { ok: false, error: 'phone_invalid' };
  var itemId = String(d.itemId || d.item || '');
  var item = ITEMS[itemId];
  if (!item) return { ok: false, error: 'item_invalid' };

  return withLock_(function () {
    var msh = sheet_(TABS.members);
    var lsh = sheet_(TABS.ledger);
    var rsh = sheet_(TABS.redeem);
    var row = findMemberRow_(msh, phone);
    if (!row) return { ok: false, error: 'not_registered' };
    var member = memberFromRow_(msh.getRange(row, 1, 1, HEADERS.members.length).getValues()[0]);
    if (member.points < item.cost) {
      return { ok: false, error: 'insufficient', need: item.cost, points: member.points };
    }
    var at = now_();
    var today = today_();
    var code = newCode_(rsh, today);
    member.updated_at = at;
    addLedger_(lsh, phone, today, 'redeem', -item.cost,
      item.short + ' 교환 (' + code + ')', member);
    msh.getRange(row, 1, 1, HEADERS.members.length).setValues([memberRow_(member)]);

    var rr = rsh.getLastRow() + 1;
    rsh.getRange(rr, 1, 1, HEADERS.redeem.length).setNumberFormat('@');
    rsh.getRange(rr, 1, 1, HEADERS.redeem.length).setValues([[
      code, at, phone, member.name, item.id, item.name, item.cost, '접수',
      '자사몰 주문 시 배송메모에 접수번호 기재 또는 가입 번호 매칭'
    ]]);

    notifyRedeem_(member, item, code, at);

    var res = stateFrom_(member, lsh, msh);
    res.code = code;
    res.item = { id: item.id, name: item.name, short: item.short, cost: item.cost };
    res.mallUrl = SITE_MALL;
    res.awarded = 0;
    return res;
  });
}

/* ── 4) 독자 따뜻한 사연 마당 ─────────────────────────────── */
function submitStory_(d) {
  var nickname = cut_(d.nickname, 20);
  var title = cut_(d.title, 40);
  var body = cut_(d.body, 400);
  var phone = normPhone_(d.phone);
  if (!nickname) return { ok: false, error: 'nickname_required' };
  if (!phone) return { ok: false, error: 'phone_invalid' };
  if (title.length < 2) return { ok: false, error: 'title_short' };
  if (body.length < 10) return { ok: false, error: 'body_short' };

  var blocked = isBlocked_(title + ' ' + body + ' ' + nickname);

  return withLock_(function () {
    var ssh = sheet_(TABS.stories);
    var msh = sheet_(TABS.members);
    var lsh = sheet_(TABS.ledger);
    var at = now_();
    var today = today_();
    var id = newStoryId_(ssh, today);
    var status = blocked ? 'blocked' : 'approved';

    var sr = ssh.getLastRow() + 1;
    ssh.getRange(sr, 1, 1, HEADERS.stories.length).setNumberFormat('@');
    ssh.getRange(sr, 1, 1, HEADERS.stories.length).setValues([[
      id, nickname, phone, title, body, 0, status, at
    ]]);

    var awarded = 0, balance = null, isMember = false;
    if (!blocked) {
      var mrow = findMemberRow_(msh, phone);
      if (mrow) {
        isMember = true;
        var member = memberFromRow_(msh.getRange(mrow, 1, 1, HEADERS.members.length).getValues()[0]);
        // 하루 1회만 +100P
        var dup = false;
        var lrows = ledgerRows_(lsh);
        for (var i = 0; i < lrows.length; i++) {
          if (lrows[i].phone === phone && lrows[i].date === today && lrows[i].reason === STORY_BONUS_REASON) { dup = true; break; }
        }
        if (!dup) {
          awarded = POINTS.story_submit;
          addLedger_(lsh, phone, today, STORY_BONUS_REASON, awarded, '따뜻한 사연 올리기 (' + title + ')', member);
          member.updated_at = at;
          msh.getRange(mrow, 1, 1, HEADERS.members.length).setValues([memberRow_(member)]);
        }
        balance = member.points;
      }
    }

    notifyStory_(nickname, phone, title, body, status, awarded, at);

    var res = {
      ok: true, blocked: blocked, status: status,
      story: { id: id, nickname: nickname, title: title, body: body, likes: 0, created_at: at, status: status },
      awarded: awarded, isMember: isMember
    };
    if (balance !== null) res.points = balance;
    if (blocked) res.message = '광고·욕설·링크가 포함된 사연은 게시할 수 없습니다.';
    return res;
  });
}

function listStories_(d) {
  var sort = String(d.sort || 'popular');
  var limit = parseInt(d.limit, 10);
  if (!(limit > 0)) limit = 30;
  if (limit > 60) limit = 60;
  var viewer = String(d.viewer || '');

  var ssh = sheet_(TABS.stories);
  var liked = {};
  if (viewer) {
    var lk = sheet_(TABS.likes);
    var lkn = lk.getLastRow();
    if (lkn > 1) {
      var lv = lk.getRange(2, 1, lkn - 1, 2).getValues();
      for (var i = 0; i < lv.length; i++) {
        if (String(lv[i][1]) === viewer) liked[String(lv[i][0])] = 1;
      }
    }
  }
  var list = [];
  var n = ssh.getLastRow();
  if (n > 1) {
    var v = ssh.getRange(2, 1, n - 1, HEADERS.stories.length).getValues();
    for (var j = 0; j < v.length; j++) {
      if (String(v[j][6]) !== 'approved') continue;
      list.push({
        id: String(v[j][0]), nickname: String(v[j][1]),
        title: String(v[j][3]), body: String(v[j][4]),
        likes: Number(v[j][5]) || 0, created_at: String(v[j][7]),
        liked: !!liked[String(v[j][0])]
      });
    }
  }
  if (sort === 'recent') {
    list.sort(function (a, b) { return a.created_at < b.created_at ? 1 : (a.created_at > b.created_at ? -1 : 0); });
  } else {
    list.sort(function (a, b) {
      if (b.likes !== a.likes) return b.likes - a.likes;
      return a.created_at < b.created_at ? 1 : -1;
    });
  }
  return { ok: true, sort: sort === 'recent' ? 'recent' : 'popular', total: list.length, stories: list.slice(0, limit) };
}

function likeStory_(d) {
  var storyId = cut_(d.storyId, 40);
  var liker = cut_(d.liker, 40);
  if (!storyId) return { ok: false, error: 'story_required' };
  if (!liker) return { ok: false, error: 'liker_required' };

  return withLock_(function () {
    var ssh = sheet_(TABS.stories);
    var lk = sheet_(TABS.likes);
    var n = ssh.getLastRow();
    if (n < 2) return { ok: false, error: 'not_found' };
    var v = ssh.getRange(2, 1, n - 1, HEADERS.stories.length).getValues();
    var row = 0, story = null;
    for (var i = 0; i < v.length; i++) {
      if (String(v[i][0]) === storyId) {
        row = i + 2;
        story = { id: String(v[i][0]), likes: Number(v[i][5]) || 0, status: String(v[i][6]), phone: String(v[i][2]) };
        break;
      }
    }
    if (!story) return { ok: false, error: 'not_found' };
    if (story.status !== 'approved') return { ok: false, error: 'not_found' };

    var ln = lk.getLastRow();
    if (ln > 1) {
      var lv = lk.getRange(2, 1, ln - 1, 2).getValues();
      for (var j = 0; j < lv.length; j++) {
        if (String(lv[j][0]) === storyId && String(lv[j][1]) === liker) {
          return { ok: true, already: true, likes: story.likes, storyId: storyId };
        }
      }
    }
    var likes = story.likes + 1;
    ssh.getRange(row, 6).setValue(likes);
    var lr = lk.getLastRow() + 1;
    lk.getRange(lr, 1, 1, 3).setNumberFormat('@');
    lk.getRange(lr, 1, 1, 3).setValues([[storyId, liker, now_()]]);
    return { ok: true, already: false, likes: likes, storyId: storyId };
  });
}

/* ── 5) 📻 라디오 퀴즈 선착순 10명 ──────────────────────── */
function quizRows_(qsh) {
  var n = qsh.getLastRow();
  if (n < 2) return [];
  var v = qsh.getRange(2, 1, n - 1, HEADERS.quiz.length).getValues();
  var list = [];
  for (var i = 0; i < v.length; i++) {
    if (!String(v[i][0] || '').trim()) continue;
    list.push({
      quiz_id: String(v[i][0]).trim(), question: String(v[i][1] || ''), answer: String(v[i][2] || ''),
      reward: Number(v[i][3]) || POINTS.radio_quiz, max_winners: Number(v[i][4]) || 10,
      winners_count: Number(v[i][5]) || 0, row: i + 2
    });
  }
  return list;
}
function findQuiz_(qsh, quizId) {
  var list = quizRows_(qsh);
  if (!list.length) return null;
  if (quizId) {
    for (var i = 0; i < list.length; i++) if (list[i].quiz_id === quizId) return list[i];
    return null;
  }
  return list[list.length - 1];  // 마지막 줄 = 지금 열린 퀴즈
}
function getQuiz_(d) {
  var qsh = sheet_(TABS.quiz);
  var q = findQuiz_(qsh, String(d.quizId || d.quiz_id || ''));
  if (!q) return { ok: true, found: false };
  var remaining = Math.max(0, q.max_winners - q.winners_count);
  return {
    ok: true, found: true,
    quiz: {
      quizId: q.quiz_id, question: q.question, reward: q.reward,
      maxWinners: q.max_winners, winnersCount: q.winners_count,
      remaining: remaining, closed: remaining <= 0
    }
  };
}
function normAnswer_(s) {
  return String(s === undefined || s === null ? '' : s)
    .toLowerCase().replace(/[\s\u00a0]+/g, '').replace(/[.,!?~·'"`]/g, '');
}
function answerMatches_(given, answerCell) {
  var g = normAnswer_(given);
  if (!g) return false;
  var keys = String(answerCell || '').split(/[|,;/]/);
  for (var i = 0; i < keys.length; i++) {
    var k = normAnswer_(keys[i]);
    if (k && k === g) return true;
  }
  return false;
}
function submitQuiz_(d) {
  var phone = normPhone_(d.phone);
  if (!phone) return { ok: false, error: 'phone_invalid' };
  var given = cut_(d.answer, 60);
  if (!given) return { ok: false, error: 'answer_required' };
  var quizId = cut_(d.quizId || d.quiz_id, 40);
  var nickname = cut_(d.nickname, 20);

  return withLock_(function () {
    var qsh = sheet_(TABS.quiz);
    var esh = sheet_(TABS.quizEntries);
    var msh = sheet_(TABS.members);
    var lsh = sheet_(TABS.ledger);
    var q = findQuiz_(qsh, quizId);
    if (!q) return { ok: false, error: 'no_quiz' };

    var mrow = findMemberRow_(msh, phone);
    if (!mrow) {
      return { ok: false, error: 'not_registered',
        message: '먼저 🎁 포인트 지갑에서 이름과 전화번호로 등록해 주세요. (첫 등록 3,000P)' };
    }

    // 같은 quiz_id + phone 중복 응모 차단
    var en = esh.getLastRow();
    if (en > 1) {
      var ev = esh.getRange(2, 1, en - 1, HEADERS.quizEntries.length).getValues();
      for (var i = 0; i < ev.length; i++) {
        if (String(ev[i][0]) === q.quiz_id && String(ev[i][1]).replace(/[^0-9]/g, '') === phone) {
          return { ok: false, error: 'already_entered',
            message: '이미 이 퀴즈에 응모하셨습니다. (한 번만 응모할 수 있어요)' };
        }
      }
    }

    var at = now_();
    var today = today_();
    var member = memberFromRow_(msh.getRange(mrow, 1, 1, HEADERS.members.length).getValues()[0]);
    if (!nickname) nickname = member.name;
    var correct = answerMatches_(given, q.answer);
    var won = false, rank = 0, awarded = 0;
    var message = '';

    if (!correct) {
      message = '아쉽지만 정답이 아닙니다. 정답은 라디오 방송을 다시 확인해 보세요.';
    } else if (q.winners_count >= q.max_winners) {
      message = '아쉽지만 오늘 선착순 ' + q.max_winners + '명이 마감되었어요';
    } else {
      won = true;
      rank = q.winners_count + 1;
      awarded = q.reward;
      qsh.getRange(q.row, 6).setValue(rank);
      addLedger_(lsh, phone, today, 'radio_quiz', awarded,
        '📻 라디오 퀴즈 선착순 ' + rank + '번째 정답 (' + q.quiz_id + ')', member);
      member.updated_at = at;
      msh.getRange(mrow, 1, 1, HEADERS.members.length).setValues([memberRow_(member)]);
      message = '🎉 선착순 ' + rank + '번째 정답자! ' + awarded + 'P 지급 완료';
    }

    var er = esh.getLastRow() + 1;
    esh.getRange(er, 1, 1, HEADERS.quizEntries.length).setNumberFormat('@');
    esh.getRange(er, 1, 1, HEADERS.quizEntries.length).setValues([[
      q.quiz_id, phone, nickname, given, correct ? 'Y' : 'N', won ? 'Y' : 'N', at
    ]]);

    var res = stateFrom_(member, lsh, msh);
    res.correct = correct;
    res.won = won;
    res.rank = rank;
    res.awarded = awarded;
    res.message = message;
    res.quiz = {
      quizId: q.quiz_id, question: q.question, reward: q.reward,
      maxWinners: q.max_winners, winnersCount: q.winners_count + (won ? 1 : 0),
      remaining: Math.max(0, q.max_winners - (q.winners_count + (won ? 1 : 0)))
    };
    return res;
  });
}

/* 인기 사연 특별 포인트(+3,000P) — 편집실에서 필요할 때 직접 실행합니다.
   예) awardTopStoryBonus('S-20261218-ABCD')  → 그 사연 작성자(회원)에게 3,000P 지급 */
function awardTopStoryBonus(storyId) {
  return withLock_(function () {
    var ssh = sheet_(TABS.stories);
    var n = ssh.getLastRow();
    if (n < 2) return { ok: false, error: 'not_found' };
    var v = ssh.getRange(2, 1, n - 1, HEADERS.stories.length).getValues();
    var story = null;
    for (var i = 0; i < v.length; i++) if (String(v[i][0]) === storyId) story = v[i];
    if (!story) return { ok: false, error: 'not_found' };
    var phone = String(story[2]).replace(/[^0-9]/g, '');
    var msh = sheet_(TABS.members);
    var row = findMemberRow_(msh, phone);
    if (!row) return { ok: false, error: 'not_registered' };
    var member = memberFromRow_(msh.getRange(row, 1, 1, HEADERS.members.length).getValues()[0]);
    addLedger_(sheet_(TABS.ledger), phone, today_(), 'story_popular', 3000,
      '인기 사연 특별 포인트 (' + storyId + ')', member);
    msh.getRange(row, 1, 1, HEADERS.members.length).setValues([memberRow_(member)]);
    return { ok: true, phone: phone, points: member.points };
  });
}

/* ── 도우미 ───────────────────────────────────────────────── */
function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
function now_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function shiftDate_(ymd, days) {
  var p = String(ymd).split('-');
  var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  d.setUTCDate(d.getUTCDate() + days);
  return Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd');
}
function cut_(v, n) {
  return String(v === undefined || v === null ? '' : v)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim().slice(0, n);
}
function truthy_(v) {
  return v === true || v === 'true' || v === 'Y' || v === 'y' || v === 1 || v === '1' || v === 'on';
}
function normPhone_(v) {
  var s = String(v === undefined || v === null ? '' : v).replace(/[^0-9]/g, '');
  if (s.indexOf('82') === 0 && s.length >= 11 && s.charAt(2) === '1' && s.charAt(3) === '0') s = '0' + s.slice(2);
  if (/^10\d{8}$/.test(s)) s = '0' + s;
  if (/^01[016789]\d{7,8}$/.test(s)) return s;
  return '';
}
function maskPhone_(p) {
  p = String(p || '');
  if (p.length < 8) return p;
  return p.slice(0, 3) + '-****-' + p.slice(-4);
}
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { return fn(); } finally { lock.releaseLock(); }
}
function sheet_(name) {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
  }
  if (sh.getLastRow() === 0 && HEADERS[name]) {
    sh.getRange(1, 1, 1, HEADERS[name].length).setValues([HEADERS[name]]);
    sh.setFrozenRows(1);
  }
  return sh;
}
function memberFromRow_(r) {
  return {
    phone: String(r[0]).replace(/[^0-9]/g, ''),
    name: String(r[1] || ''),
    consent: String(r[2] || 'N'),
    points: Number(r[3]) || 0,
    streak: Number(r[4]) || 0,
    best_streak: Number(r[5]) || 0,
    last_attend_date: String(r[6] || ''),
    welcome_paid: String(r[7] || 'N'),
    total_earned: Number(r[8]) || 0,
    created_at: String(r[9] || ''),
    updated_at: String(r[10] || '')
  };
}
function memberRow_(m) {
  return [m.phone, m.name, m.consent, m.points, m.streak, m.best_streak, m.last_attend_date,
    m.welcome_paid, m.total_earned, m.created_at, m.updated_at];
}
function findMemberRow_(msh, phone) {
  var last = msh.getLastRow();
  if (last < 2) return 0;
  var vals = msh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = vals.length - 1; i >= 0; i--) {
    if (String(vals[i][0]).replace(/[^0-9]/g, '') === phone) return i + 2;
  }
  return 0;
}
function ledgerRows_(lsh) {
  var n = lsh.getLastRow();
  if (n < 2) return [];
  var v = lsh.getRange(2, 1, n - 1, HEADERS.ledger.length).getValues();
  var outRows = [];
  for (var i = 0; i < v.length; i++) {
    outRows.push({
      id: String(v[i][0]), created_at: String(v[i][1]), date: String(v[i][2]),
      phone: String(v[i][3]).replace(/[^0-9]/g, ''), reason: String(v[i][4]),
      points: Number(v[i][5]) || 0, note: String(v[i][6]), balance_after: Number(v[i][7]) || 0
    });
  }
  return outRows;
}
function addLedger_(lsh, phone, date, reason, pts, note, member) {
  if (pts > 0) { member.points += pts; member.total_earned = (member.total_earned || 0) + pts; }
  else if (pts < 0) { member.points += pts; }
  if (member.points < 0) member.points = 0;
  var row = lsh.getLastRow() + 1;
  var id = 'L-' + Utilities.formatDate(new Date(), TZ, 'yyyyMMdd-HHmmss') + '-' + Math.floor(Math.random() * 9000 + 1000);
  lsh.getRange(row, 1, 1, HEADERS.ledger.length).setNumberFormat('@');
  lsh.getRange(row, 1, 1, HEADERS.ledger.length).setValues([[
    id, now_(), date, phone, reason, pts, note, member.points
  ]]);
}
function newCode_(rsh, today) {
  var alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var mmdd = String(today).slice(5, 7) + String(today).slice(8, 10);
  var used = {};
  var n = rsh.getLastRow();
  if (n > 1) {
    var v = rsh.getRange(2, 1, n - 1, 1).getValues();
    for (var i = 0; i < v.length; i++) used[String(v[i][0])] = 1;
  }
  for (var tries = 0; tries < 30; tries++) {
    var s = '';
    for (var k = 0; k < 4; k++) s += alpha.charAt(Math.floor(Math.random() * alpha.length));
    var code = 'EP-' + mmdd + '-' + s;
    if (!used[code]) return code;
  }
  return 'EP-' + mmdd + '-' + String(Date.now()).slice(-4);
}
function newStoryId_(ssh, today) {
  var alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var ymd = String(today).replace(/-/g, '');
  var used = {};
  var n = ssh.getLastRow();
  if (n > 1) {
    var v = ssh.getRange(2, 1, n - 1, 1).getValues();
    for (var i = 0; i < v.length; i++) used[String(v[i][0])] = 1;
  }
  for (var tries = 0; tries < 30; tries++) {
    var s = '';
    for (var k = 0; k < 4; k++) s += alpha.charAt(Math.floor(Math.random() * alpha.length));
    var id = 'S-' + ymd + '-' + s;
    if (!used[id]) return id;
  }
  return 'S-' + ymd + '-' + String(Date.now()).slice(-4);
}
var BLOCK_URL = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|kr|io|co|me|ly|shop|store)\b|bit\.ly|t\.me|open\.kakao|telegram)/i;
var BLOCK_WORDS = ['시발', '씨발', '개새끼', '병신', '좆', '엿먹', 'fuck', 'shit', 'bitch',
  '대출', '카지노', '바카라', '토토', '텔레그램', '성인용품', '비아그라', '도박', '먹튀',
  '리딩방', '수익보장', '수익률 보장', '무조건 수익'];
function isBlocked_(text) {
  var s = String(text || '').toLowerCase();
  if (BLOCK_URL.test(s)) return true;
  for (var i = 0; i < BLOCK_WORDS.length; i++) {
    if (s.indexOf(BLOCK_WORDS[i].toLowerCase()) >= 0) return true;
  }
  return false;
}

/* ── 알림 메일 (tourpd70@gmail.com 본인에게만) ────────────── */
function notifyRedeem_(member, item, code, at) {
  if (!NOTIFY_TO) return;
  try {
    var subject = '[에브리데이 포스트] 포인트 교환 신청 — ' + member.name + ' · ' + item.short + ' (' + code + ')';
    var body = [
      '에브리데이 포스트 포인트 교환이 접수되었습니다.',
      '',
      '접수번호: ' + code,
      '시각: ' + at + ' (KST)',
      '이름: ' + member.name,
      '전화번호: ' + member.phone,
      '교환 상품: ' + item.name,
      '차감 포인트: ' + item.cost + 'P',
      '교환 후 잔액: ' + member.points + 'P',
      '',
      '안내: 주문 시 자사몰(' + SITE_MALL + ') 배송메모에 접수번호를 적거나,',
      '카카오톡/전화 또는 자사몰 가입 번호로 매칭해 혜택을 드립니다.',
      '',
      '시트: https://docs.google.com/spreadsheets/d/' + SHEET_ID + '/edit'
    ].join('\n');
    MailApp.sendEmail(NOTIFY_TO, subject, body);
  } catch (err) { /* 메일 권한이 없어도 접수는 그대로 둡니다 */ }
}

function notifyStory_(nickname, phone, title, body, status, awarded, at) {
  if (!NOTIFY_TO) return;
  try {
    var subject = '[에브리데이 포스트] 새 사연 — ' + title + ' (' + nickname + ')';
    var lines = [
      '독자 따뜻한 사연 마당에 새 사연이 올라왔습니다.',
      '',
      '시각: ' + at + ' (KST)',
      '닉네임: ' + nickname,
      '전화번호: ' + phone,
      '제목: ' + title,
      '사연: ' + body,
      '상태: ' + status + (status === 'blocked' ? ' (광고·욕설·링크로 자동 차단됨)' : ''),
      '지급 포인트: ' + awarded + 'P',
      '',
      '시트: https://docs.google.com/spreadsheets/d/' + SHEET_ID + '/edit'
    ];
    MailApp.sendEmail(NOTIFY_TO, subject, lines.join('\n'));
  } catch (err) { /* 메일 권한이 없어도 접수는 그대로 둡니다 */ }
}

/* ══════════════════════════════════════════════════════════════════════════
 * KAF뉴스(kafnews.co.kr) 포인트 참여 — 같은 지갑(회원DB·적립내역)을 그대로 씁니다.
 *   1) ⭐ 내 지역·작물 맞춤 뉴스 구독 +500P (1번호 1회)   → kafSubscribe
 *   2) 📸 현장 제보 & 농사 사진 (+200P 하루 1회 · 채택 +1,000P) → kafReport / adoptKafReport()
 *   3) 🗳️ 오늘의 농민 투표 (+30P 하루 1회) · 한 줄 의견 (+50P 하루 1회) → kafPoll / kafVote / kafVoteComment
 *   4) 📖 기사 완독 도장 (+30P 하루 1회) · ✅ 오늘의 농사 O/X 퀴즈 (+50P 하루 1회) → kafRead / kafQuiz / kafQuizAnswer
 * ══════════════════════════════════════════════════════════════════════════ */

/* 시트가 비어 있을 때를 대비한 기본 투표·퀴즈(시트의 농민투표·농사퀴즈 탭이 있으면 그 내용을 씁니다) */
var KAF_FALLBACK_POLLS = [
  { key: 'winter-cost', question: '올겨울 한파 대비, 가장 걱정되는 비용은?',
    options: ['난방·전기요금', '비닐·보온자재', '동파·설비 수리', '사료·급수 관리'] },
  { key: 'first-job', question: '내년 영농, 가장 먼저 손대고 싶은 곳은?',
    options: ['하우스·시설 개선', '농기계 교체·수리', '품종·재배법 바꾸기', '판로·직거래 넓히기'] }
];
var KAF_FALLBACK_QUIZZES = [
  { key: 'humid-spray', question: '하우스 습도가 90%를 넘어 오래 머물 때, 물에 타서 뿌리는 약을 치면 병을 키운다.', answer: 'O',
    explain: '잿빛곰팡이병은 저온다습(20도 전후, 상대습도 90% 이상)에서 번집니다. 물에 타 뿌리는 약은 잎을 적시고 습도를 더 올려 병을 키우므로, 등록된 과립훈연제를 해 진 뒤 처리하고 다음 날 아침 일찍 환기해야 합니다.', reward: 50 },
  { key: 'silver-snow', question: '20일 동해안에 내리는 눈은 물기를 머금은 습설이라, 같은 양이어도 지붕에 더 무겁게 얹힌다.', answer: 'O',
    explain: '동해안으로 들어오는 눈은 습설이어서 하우스·축사 지붕에 무겁게 얹힙니다. 눈 오기 전에 골조 연결부와 비닐을 점검하고 보강 지주를 세우는 것이 우선입니다.', reward: 50 }
];

function kafYmd_() { return today_().replace(/-/g, ''); }
function kafDayIndex_() {
  var p = today_().split('-');
  return Math.floor(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000);
}

/* ── 시트 목록 읽기 ─────────────────────────────────────────── */
function kafPollDefs_() {
  var sh = sheet_(TABS.poll);
  var n = sh.getLastRow();
  var list = [];
  if (n > 1) {
    var v = sh.getRange(2, 1, n - 1, 5).getValues();
    for (var i = 0; i < v.length; i++) {
      var key = String(v[i][0] || '').trim();
      if (!key) continue;
      if (String(v[i][3] || 'Y').trim().toUpperCase() === 'N') continue;
      var opts = String(v[i][2] || '').split('|').map(function (s) { return s.trim(); }).filter(function (s) { return !!s; });
      if (opts.length < 2) continue;
      list.push({ key: key, question: String(v[i][1] || ''), options: opts });
    }
  }
  return list.length ? list : KAF_FALLBACK_POLLS;
}
function kafTodayPoll_() {
  var list = kafPollDefs_();
  var idx = kafDayIndex_() % list.length;
  var p = list[idx];
  return { voteId: p.key + '-' + kafYmd_(), key: p.key, date: today_(), question: p.question, options: p.options };
}
function kafQuizDefs_() {
  var sh = sheet_(TABS.agriQuiz);
  var n = sh.getLastRow();
  var list = [];
  if (n > 1) {
    var v = sh.getRange(2, 1, n - 1, 6).getValues();
    for (var i = 0; i < v.length; i++) {
      var key = String(v[i][0] || '').trim();
      if (!key) continue;
      if (String(v[i][5] || 'Y').trim().toUpperCase() === 'N') continue;
      var ans = String(v[i][2] || '').trim().toUpperCase();
      if (ans !== 'O' && ans !== 'X') continue;
      list.push({ key: key, question: String(v[i][1] || ''), answer: ans,
        explain: String(v[i][3] || ''), reward: Number(v[i][4]) || POINTS.kaf_quiz });
    }
  }
  return list.length ? list : KAF_FALLBACK_QUIZZES;
}
function kafTodayQuiz_() {
  var list = kafQuizDefs_();
  var q = list[kafDayIndex_() % list.length];
  return { quizId: q.key + '-' + kafYmd_(), key: q.key, date: today_(), question: q.question,
    answer: q.answer, explain: q.explain || '', reward: Number(q.reward) || POINTS.kaf_quiz };
}

/* ── 적립내역 확인 도우미 ───────────────────────────────────── */
function kafHasLedger_(lsh, phone, date, reason) {
  var rows = ledgerRows_(lsh);
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].phone === phone && rows[i].date === date && rows[i].reason === reason) return true;
  }
  return false;
}
function kafHasLedgerEver_(lsh, phone, reason) {
  var rows = ledgerRows_(lsh);
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].phone === phone && rows[i].reason === reason) return true;
  }
  return false;
}
function kafHasLedgerNote_(lsh, phone, reason, needle) {
  var rows = ledgerRows_(lsh);
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].phone === phone && rows[i].reason === reason && rows[i].note.indexOf(needle) >= 0) return true;
  }
  return false;
}
function kafNewCode_(sh, prefix, today) {
  var alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var ymd = String(today).replace(/-/g, '');
  var used = {};
  var n = sh.getLastRow();
  if (n > 1) {
    var v = sh.getRange(2, 1, n - 1, 1).getValues();
    for (var i = 0; i < v.length; i++) used[String(v[i][0])] = 1;
  }
  for (var tries = 0; tries < 30; tries++) {
    var s = '';
    for (var k = 0; k < 4; k++) s += alpha.charAt(Math.floor(Math.random() * alpha.length));
    var code = prefix + '-' + ymd + '-' + s;
    if (!used[code]) return code;
  }
  return prefix + '-' + ymd + '-' + String(Date.now()).slice(-4);
}

/* ── 1) ⭐ 내 지역·작물 맞춤 뉴스 구독 (+500P · 1번호 1회) ── */
function kafSubscribe_(d) {
  var phone = normPhone_(d.phone);
  if (!phone) return { ok: false, error: 'phone_invalid' };
  var name = cut_(d.name, 20);
  var region = cut_(d.region, 60);
  var crops = cut_(d.crops, 80);
  var topics = cut_(d.topics, 60);

  return withLock_(function () {
    var msh = sheet_(TABS.members);
    var lsh = sheet_(TABS.ledger);
    var row = findMemberRow_(msh, phone);
    if (!row) return { ok: false, error: 'not_registered' };
    var member = memberFromRow_(msh.getRange(row, 1, 1, HEADERS.members.length).getValues()[0]);
    if (name) member.name = name;
    var at = now_();
    var today = today_();

    // 맞춤구독 탭 — 전화번호 기준 upsert
    var ssh = sheet_(TABS.kafSubs);
    var sn = ssh.getLastRow();
    var srow = 0, created = at;
    if (sn > 1) {
      var sv = ssh.getRange(2, 1, sn - 1, HEADERS['맞춤구독'].length).getValues();
      for (var i = 0; i < sv.length; i++) {
        if (String(sv[i][0]).replace(/[^0-9]/g, '') === phone) {
          srow = i + 2; created = String(sv[i][5] || at);
          // 이번에 비워 보낸 칸은 앞서 저장한 값을 그대로 둡니다.
          if (!region) region = String(sv[i][2] || '');
          if (!crops) crops = String(sv[i][3] || '');
          if (!topics) topics = String(sv[i][4] || '');
          break;
        }
      }
    }
    var vals = [[phone, member.name, region, crops, topics, created, at]];
    if (srow) {
      ssh.getRange(srow, 1, 1, HEADERS['맞춤구독'].length).setNumberFormat('@');
      ssh.getRange(srow, 1, 1, HEADERS['맞춤구독'].length).setValues(vals);
    } else {
      var nr = ssh.getLastRow() + 1;
      ssh.getRange(nr, 1, 1, HEADERS['맞춤구독'].length).setNumberFormat('@');
      ssh.getRange(nr, 1, 1, HEADERS['맞춤구독'].length).setValues(vals);
    }

    var awarded = 0, already = false;
    if (!kafHasLedgerEver_(lsh, phone, 'kaf_subscribe')) {
      awarded = POINTS.kaf_subscribe;
      addLedger_(lsh, phone, today, 'kaf_subscribe', awarded,
        '⭐ KAF뉴스 내 지역·작물 맞춤 뉴스 구독', member);
    } else {
      already = true;
    }
    member.updated_at = at;
    msh.getRange(row, 1, 1, HEADERS.members.length).setValues([memberRow_(member)]);

    var res = stateFrom_(member, lsh, msh);
    res.awarded = awarded;
    res.already = already;
    res.subscription = { region: region, crops: crops, topics: topics };
    return res;
  });
}

/* ── 2) 📸 현장 제보 & 농사 사진 (+200P 하루 1회 · 채택 +1,000P) ── */
function kafReport_(d) {
  var phone = normPhone_(d.phone);
  if (!phone) return { ok: false, error: 'phone_invalid' };
  var body = cut_(d.body, 1000);
  if (body.length < 5) return { ok: false, error: 'body_short' };
  if (!truthy_(d.consent)) return { ok: false, error: 'consent_required' };
  var name = cut_(d.name, 20);
  var region = cut_(d.region, 40);
  var crops = cut_(d.crops, 60);
  var photoNote = cut_(d.photoNote, 200);
  var photo = (d.photo && typeof d.photo === 'object' && d.photo.data) ? d.photo : null;

  return withLock_(function () {
    var msh = sheet_(TABS.members);
    var lsh = sheet_(TABS.ledger);
    var row = findMemberRow_(msh, phone);
    if (!row) return { ok: false, error: 'not_registered' };
    var member = memberFromRow_(msh.getRange(row, 1, 1, HEADERS.members.length).getValues()[0]);
    if (name) member.name = name;
    var at = now_();
    var today = today_();
    var rsh = sheet_(TABS.report);
    var id = kafNewCode_(rsh, 'R', today);

    var photoUrl = '';
    if (photo) photoUrl = kafSaveReportPhoto_(id, photo);

    var awarded = 0;
    if (!kafHasLedger_(lsh, phone, today, 'kaf_report')) {
      awarded = POINTS.kaf_report;
      addLedger_(lsh, phone, today, 'kaf_report', awarded, '📸 현장 제보 접수 (' + id + ')', member);
    }
    member.updated_at = at;
    msh.getRange(row, 1, 1, HEADERS.members.length).setValues([memberRow_(member)]);

    var nr = rsh.getLastRow() + 1;
    rsh.getRange(nr, 1, 1, HEADERS['현장제보'].length).setNumberFormat('@');
    rsh.getRange(nr, 1, 1, HEADERS['현장제보'].length).setValues([[
      id, at, today, member.name, phone, region, crops, body, photoNote, photoUrl,
      '접수', awarded, ''
    ]]);

    kafNotifyReport_({ id: id, at: at, name: member.name, phone: phone, region: region, crops: crops,
      body: body, photoNote: photoNote, photoUrl: photoUrl, awarded: awarded }, photo);

    var res = stateFrom_(member, lsh, msh);
    res.awarded = awarded;
    res.reportId = id;
    res.photoUrl = photoUrl;
    return res;
  });
}

function kafSaveReportPhoto_(id, photo) {
  try {
    var b64 = String(photo.data || '').replace(/^data:[^,]+,/, '');
    if (!b64) return '';
    var bytes = Utilities.base64Decode(b64);
    if (!bytes || bytes.length > 6 * 1024 * 1024) return '';
    var mime = String(photo.type || 'image/jpeg').slice(0, 60);
    var ext = mime.indexOf('png') >= 0 ? '.png' : (mime.indexOf('webp') >= 0 ? '.webp' : '.jpg');
    var folder;
    var it = DriveApp.getFoldersByName('KAF뉴스_현장제보_사진');
    if (it.hasNext()) folder = it.next(); else folder = DriveApp.createFolder('KAF뉴스_현장제보_사진');
    var file = folder.createFile(Utilities.newBlob(bytes, mime, id + ext));
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
    return file.getUrl();
  } catch (err) { return ''; }
}

function kafNotifyReport_(rep, photo) {
  if (!NOTIFY_TO) return;
  try {
    var subject = '[KAF뉴스] 📸 현장 제보 — ' + rep.name + ' · ' + (rep.region || '지역 미입력') + ' (' + rep.id + ')';
    var lines = [
      'KAF뉴스 현장 제보 창구로 새 제보가 들어왔습니다.',
      '',
      '접수번호: ' + rep.id,
      '시각: ' + rep.at + ' (KST)',
      '이름: ' + rep.name,
      '전화번호: ' + rep.phone,
      '지역: ' + (rep.region || '-'),
      '작물·품목: ' + (rep.crops || '-'),
      '제보 내용: ' + rep.body,
      '사진 설명: ' + (rep.photoNote || '-'),
      '사진 파일: ' + (rep.photoUrl || (photo ? '메일 첨부' : '없음')),
      '지급 포인트: ' + rep.awarded + 'P (하루 1회)',
      '',
      '기사로 채택하면 Apps Script 편집기에서 adoptKafReport(\'' + rep.id + '\') 를 실행해 +1,000P를 지급하세요.',
      '시트: https://docs.google.com/spreadsheets/d/' + SHEET_ID + '/edit'
    ];
    var opts = {};
    if (photo && photo.data) {
      var b64 = String(photo.data).replace(/^data:[^,]+,/, '');
      opts.attachments = [{
        fileName: String(photo.name || (rep.id + '.jpg')).slice(0, 60),
        content: b64,
        mimeType: String(photo.type || 'image/jpeg')
      }];
      opts.name = 'KAF뉴스 현장제보';
    }
    MailApp.sendEmail(NOTIFY_TO, subject, lines.join('\n'), opts);
  } catch (err) { /* 사진 첨부·메일 권한이 없어도 접수는 그대로 */ }
}

/* 제보 기사 채택 보너스 +1,000P — Apps Script 편집기에서 직접 실행합니다.
   예) adoptKafReport('R-20261218-ABCD') → 그 제보자에게 +1,000P, 상태 '채택' */
function adoptKafReport(reportId) {
  return withLock_(function () {
    var rsh = sheet_(TABS.report);
    var n = rsh.getLastRow();
    if (n < 2) return { ok: false, error: 'not_found' };
    var v = rsh.getRange(2, 1, n - 1, HEADERS['현장제보'].length).getValues();
    var row = 0, rep = null;
    for (var i = 0; i < v.length; i++) {
      if (String(v[i][0]) === String(reportId)) { row = i + 2; rep = v[i]; break; }
    }
    if (!rep) return { ok: false, error: 'not_found' };
    var phone = String(rep[4]).replace(/[^0-9]/g, '');
    var msh = sheet_(TABS.members);
    var mrow = findMemberRow_(msh, phone);
    if (!mrow) return { ok: false, error: 'not_registered', phone: phone };
    var member = memberFromRow_(msh.getRange(mrow, 1, 1, HEADERS.members.length).getValues()[0]);
    var lsh = sheet_(TABS.ledger);
    if (kafHasLedgerNote_(lsh, phone, 'kaf_report_adopt', String(reportId))) {
      return { ok: true, already: true, phone: phone, points: member.points };
    }
    var at = now_();
    addLedger_(lsh, phone, today_(), 'kaf_report_adopt', POINTS.kaf_report_adopt,
      '📸 현장 제보 기사 채택 (' + reportId + ')', member);
    member.updated_at = at;
    msh.getRange(mrow, 1, 1, HEADERS.members.length).setValues([memberRow_(member)]);
    rsh.getRange(row, 11).setValue('채택');
    rsh.getRange(row, 13).setValue(at);
    return { ok: true, already: false, phone: phone, points: member.points, awarded: POINTS.kaf_report_adopt };
  });
}

/* ── 3) 🗳️ 오늘의 농민 투표 & 한 줄 의견 ─────────────────── */
function kafPollCounts_(voteId, nOpts) {
  var counts = [];
  for (var k = 0; k < nOpts; k++) counts.push(0);
  var sh = sheet_(TABS.pollVotes);
  var n = sh.getLastRow();
  if (n > 1) {
    var v = sh.getRange(2, 1, n - 1, 4).getValues();
    for (var i = 0; i < v.length; i++) {
      if (String(v[i][0]) !== voteId) continue;
      var c = Number(v[i][3]);
      if (c >= 1 && c <= nOpts) counts[c - 1]++;
    }
  }
  return counts;
}
function kafPercents_(counts) {
  var total = 0;
  counts.forEach(function (c) { total += c; });
  return counts.map(function (c) { return total ? Math.round(c * 100 / total) : 0; });
}
function kafMyVote_(voteId, phone) {
  if (!phone) return 0;
  var sh = sheet_(TABS.pollVotes);
  var n = sh.getLastRow();
  if (n < 2) return 0;
  var v = sh.getRange(2, 1, n - 1, 4).getValues();
  for (var i = v.length - 1; i >= 0; i--) {
    if (String(v[i][0]) === voteId && String(v[i][2]).replace(/[^0-9]/g, '') === phone) return Number(v[i][3]) || 0;
  }
  return 0;
}
function kafHasOpinion_(voteId, phone) {
  var sh = sheet_(TABS.pollOpinions);
  var n = sh.getLastRow();
  if (n < 2) return false;
  var v = sh.getRange(2, 1, n - 1, 4).getValues();
  for (var i = v.length - 1; i >= 0; i--) {
    if (String(v[i][1]) === voteId && String(v[i][3]).replace(/[^0-9]/g, '') === phone) return true;
  }
  return false;
}
function kafRecentOpinions_(voteId, limit) {
  var out = [];
  var sh = sheet_(TABS.pollOpinions);
  var n = sh.getLastRow();
  if (n > 1) {
    var v = sh.getRange(2, 1, n - 1, HEADERS['투표의견'].length).getValues();
    for (var i = v.length - 1; i >= 0 && out.length < limit; i--) {
      if (String(v[i][1]) !== voteId) continue;
      out.push({ id: String(v[i][0]), name: String(v[i][4] || '농민'), region: String(v[i][5] || ''),
        text: String(v[i][6] || ''), at: String(v[i][7] || '') });
    }
  }
  return out;
}
function kafPoll_(d) {
  var p = kafTodayPoll_();
  var counts = kafPollCounts_(p.voteId, p.options.length);
  var total = 0; counts.forEach(function (c) { total += c; });
  var phone = normPhone_(d.phone || '');
  var myChoice = kafMyVote_(p.voteId, phone);
  return {
    ok: true, today: p.date,
    poll: {
      voteId: p.voteId, question: p.question, options: p.options,
      counts: counts, percents: kafPercents_(counts), total: total,
      myChoice: myChoice, myComment: phone ? kafHasOpinion_(p.voteId, phone) : false,
      comments: kafRecentOpinions_(p.voteId, 8)
    }
  };
}
function kafVote_(d) {
  var phone = normPhone_(d.phone);
  if (!phone) return { ok: false, error: 'phone_invalid' };
  var p = kafTodayPoll_();
  var voteId = String(d.voteId || p.voteId);
  if (voteId !== p.voteId) return { ok: false, error: 'poll_expired', voteId: p.voteId };
  var choice = parseInt(d.choice, 10);
  if (!(choice >= 1 && choice <= p.options.length)) return { ok: false, error: 'choice_invalid' };
  var comment = cut_(d.comment, 100);
  var region = cut_(d.region, 30);

  return withLock_(function () {
    var msh = sheet_(TABS.members);
    var lsh = sheet_(TABS.ledger);
    var mrow = findMemberRow_(msh, phone);
    if (!mrow) return { ok: false, error: 'not_registered' };
    var member = memberFromRow_(msh.getRange(mrow, 1, 1, HEADERS.members.length).getValues()[0]);
    var at = now_();
    var today = today_();
    var awarded = 0;
    var duplicate = kafMyVote_(voteId, phone) > 0;

    if (!duplicate) {
      var vsh = sheet_(TABS.pollVotes);
      var vr = vsh.getLastRow() + 1;
      vsh.getRange(vr, 1, 1, HEADERS['투표참여'].length).setNumberFormat('@');
      vsh.getRange(vr, 1, 1, HEADERS['투표참여'].length).setValues([[voteId, today, phone, choice, at]]);
      if (!kafHasLedger_(lsh, phone, today, 'kaf_vote')) {
        addLedger_(lsh, phone, today, 'kaf_vote', POINTS.kaf_vote, '🗳️ 오늘의 농민 투표 참여', member);
        awarded += POINTS.kaf_vote;
      }
    }

    var commentAwarded = 0;
    if (comment && comment.length >= 2 && !kafHasOpinion_(voteId, phone)) {
      var osh = sheet_(TABS.pollOpinions);
      var or = osh.getLastRow() + 1;
      osh.getRange(or, 1, 1, HEADERS['투표의견'].length).setNumberFormat('@');
      osh.getRange(or, 1, 1, HEADERS['투표의견'].length).setValues([[
        kafNewCode_(osh, 'O', today), voteId, today, phone, member.name, region, comment, at
      ]]);
      if (!kafHasLedger_(lsh, phone, today, 'kaf_vote_comment')) {
        addLedger_(lsh, phone, today, 'kaf_vote_comment', POINTS.kaf_vote_comment, '🗳️ 투표 한 줄 의견', member);
        awarded += POINTS.kaf_vote_comment;
        commentAwarded = POINTS.kaf_vote_comment;
      }
    }

    member.updated_at = at;
    msh.getRange(mrow, 1, 1, HEADERS.members.length).setValues([memberRow_(member)]);

    var counts = kafPollCounts_(voteId, p.options.length);
    var total = 0; counts.forEach(function (c) { total += c; });
    var res = stateFrom_(member, lsh, msh);
    res.duplicate = duplicate;
    res.awarded = awarded;
    res.commentAwarded = commentAwarded;
    res.poll = {
      voteId: voteId, question: p.question, options: p.options,
      counts: counts, percents: kafPercents_(counts), total: total,
      myChoice: choice, myComment: kafHasOpinion_(voteId, phone),
      comments: kafRecentOpinions_(voteId, 8)
    };
    return res;
  });
}
function kafVoteComment_(d) {
  var phone = normPhone_(d.phone);
  if (!phone) return { ok: false, error: 'phone_invalid' };
  var text = cut_(d.text || d.comment, 100);
  if (text.length < 2) return { ok: false, error: 'text_short' };
  var p = kafTodayPoll_();
  var voteId = String(d.voteId || p.voteId);
  if (voteId !== p.voteId) return { ok: false, error: 'poll_expired', voteId: p.voteId };
  var region = cut_(d.region, 30);

  return withLock_(function () {
    var msh = sheet_(TABS.members);
    var lsh = sheet_(TABS.ledger);
    var mrow = findMemberRow_(msh, phone);
    if (!mrow) return { ok: false, error: 'not_registered' };
    var member = memberFromRow_(msh.getRange(mrow, 1, 1, HEADERS.members.length).getValues()[0]);
    var at = now_();
    var today = today_();
    var awarded = 0, already = false;

    if (kafHasOpinion_(voteId, phone)) {
      already = true;
    } else {
      var osh = sheet_(TABS.pollOpinions);
      var or = osh.getLastRow() + 1;
      osh.getRange(or, 1, 1, HEADERS['투표의견'].length).setNumberFormat('@');
      osh.getRange(or, 1, 1, HEADERS['투표의견'].length).setValues([[
        kafNewCode_(osh, 'O', today), voteId, today, phone, member.name, region, text, at
      ]]);
      if (!kafHasLedger_(lsh, phone, today, 'kaf_vote_comment')) {
        awarded = POINTS.kaf_vote_comment;
        addLedger_(lsh, phone, today, 'kaf_vote_comment', awarded, '🗳️ 투표 한 줄 의견', member);
      }
      member.updated_at = at;
      msh.getRange(mrow, 1, 1, HEADERS.members.length).setValues([memberRow_(member)]);
    }

    var counts = kafPollCounts_(voteId, p.options.length);
    var total = 0; counts.forEach(function (c) { total += c; });
    var res = stateFrom_(member, lsh, msh);
    res.already = already;
    res.awarded = awarded;
    res.poll = {
      voteId: voteId, question: p.question, options: p.options,
      counts: counts, percents: kafPercents_(counts), total: total,
      myChoice: kafMyVote_(voteId, phone), myComment: true,
      comments: kafRecentOpinions_(voteId, 8)
    };
    return res;
  });
}

/* ── 4a) 📖 기사 완독 도장 (+30P 하루 1회) ─────────────────── */
function kafRead_(d) {
  var phone = normPhone_(d.phone);
  if (!phone) return { ok: false, error: 'phone_invalid' };
  var articleId = cut_(d.articleId, 40);
  if (!articleId) return { ok: false, error: 'article_required' };

  return withLock_(function () {
    var msh = sheet_(TABS.members);
    var lsh = sheet_(TABS.ledger);
    var mrow = findMemberRow_(msh, phone);
    if (!mrow) return { ok: false, error: 'not_registered' };
    var member = memberFromRow_(msh.getRange(mrow, 1, 1, HEADERS.members.length).getValues()[0]);
    var at = now_();
    var today = today_();
    var awarded = 0, duplicate = false;
    if (kafHasLedger_(lsh, phone, today, 'kaf_read')) {
      duplicate = true;
    } else {
      awarded = POINTS.kaf_read;
      addLedger_(lsh, phone, today, 'kaf_read', awarded, '📖 기사 완독 도장 (' + articleId + ')', member);
      member.updated_at = at;
      msh.getRange(mrow, 1, 1, HEADERS.members.length).setValues([memberRow_(member)]);
    }
    var res = stateFrom_(member, lsh, msh);
    res.duplicate = duplicate;
    res.awarded = awarded;
    res.articleId = articleId;
    return res;
  });
}

/* ── 4b) ✅ 오늘의 농사 O/X 퀴즈 (+50P 하루 1회) ──────────── */
function kafQuizMy_(quizId, phone) {
  if (!phone) return null;
  var sh = sheet_(TABS.agriQuizEntries);
  var n = sh.getLastRow();
  if (n < 2) return null;
  var v = sh.getRange(2, 1, n - 1, HEADERS['농사퀴즈응모'].length).getValues();
  for (var i = v.length - 1; i >= 0; i--) {
    if (String(v[i][0]) === quizId && String(v[i][2]).replace(/[^0-9]/g, '') === phone) {
      return { answer: String(v[i][3] || '').toUpperCase(), correct: String(v[i][4]) === 'Y',
        awarded: Number(v[i][5]) || 0, at: String(v[i][6] || '') };
    }
  }
  return null;
}
function kafQuiz_(d) {
  var q = kafTodayQuiz_();
  var phone = normPhone_(d.phone || '');
  var my = kafQuizMy_(q.quizId, phone);
  var res = {
    ok: true, today: q.date,
    quiz: { quizId: q.quizId, question: q.question, reward: q.reward }
  };
  if (my) {
    res.my = { answered: true, answer: my.answer, correct: my.correct, awarded: my.awarded };
    res.answer = q.answer;
    res.explain = q.explain;
  }
  return res;
}
function kafQuizAnswer_(d) {
  var phone = normPhone_(d.phone);
  if (!phone) return { ok: false, error: 'phone_invalid' };
  var ans = String(d.answer || '').toUpperCase().replace(/[^OX]/g, '').charAt(0);
  if (ans !== 'O' && ans !== 'X') return { ok: false, error: 'answer_invalid' };
  var q = kafTodayQuiz_();
  var quizId = String(d.quizId || q.quizId);
  if (quizId !== q.quizId) return { ok: false, error: 'quiz_expired', quizId: q.quizId };

  return withLock_(function () {
    var msh = sheet_(TABS.members);
    var lsh = sheet_(TABS.ledger);
    var mrow = findMemberRow_(msh, phone);
    if (!mrow) return { ok: false, error: 'not_registered' };
    var member = memberFromRow_(msh.getRange(mrow, 1, 1, HEADERS.members.length).getValues()[0]);
    var at = now_();
    var today = today_();

    var mine = kafQuizMy_(quizId, phone);
    if (mine) {
      var prev = stateFrom_(member, lsh, msh);
      prev.already = true;
      prev.correct = mine.correct;
      prev.myAnswer = mine.answer;
      prev.answer = q.answer;
      prev.explain = q.explain;
      prev.awarded = 0;
      prev.quizId = quizId;
      return prev;
    }

    var correct = (ans === q.answer);
    var awarded = 0;
    if (correct && !kafHasLedger_(lsh, phone, today, 'kaf_quiz')) {
      awarded = q.reward;
      addLedger_(lsh, phone, today, 'kaf_quiz', awarded, '✅ 오늘의 농사 O/X 퀴즈 정답', member);
    }
    member.updated_at = at;
    msh.getRange(mrow, 1, 1, HEADERS.members.length).setValues([memberRow_(member)]);

    var esh = sheet_(TABS.agriQuizEntries);
    var er = esh.getLastRow() + 1;
    esh.getRange(er, 1, 1, HEADERS['농사퀴즈응모'].length).setNumberFormat('@');
    esh.getRange(er, 1, 1, HEADERS['농사퀴즈응모'].length).setValues([[
      quizId, today, phone, ans, correct ? 'Y' : 'N', awarded, at
    ]]);

    var res = stateFrom_(member, lsh, msh);
    res.already = false;
    res.correct = correct;
    res.myAnswer = ans;
    res.answer = q.answer;
    res.explain = q.explain;
    res.awarded = awarded;
    res.quizId = quizId;
    return res;
  });
}

/* Drive 권한 확인·승인용 — Apps Script 편집기에서 kafDriveCheck 를 한 번 실행하면
   현장 제보 사진 폴더(KAF뉴스_현장제보_사진)를 만들고 Drive 권한을 승인합니다.
   (웹앱 배포본은 '나'로 실행되므로 이 승인이 있으면 현장 제보 사진이 Drive에 저장됩니다.) */
function kafDriveCheck() {
  try {
    var it = DriveApp.getFoldersByName('KAF뉴스_현장제보_사진');
    var folder = it.hasNext() ? it.next() : DriveApp.createFolder('KAF뉴스_현장제보_사진');
    var bytes = Utilities.base64Decode('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=');
    var file = folder.createFile(Utilities.newBlob(bytes, 'image/jpeg', 'kaf-drive-check-' + Date.now() + '.jpg'));
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    var okMsg = 'OK ' + file.getUrl();
    Logger.log(okMsg);
    return okMsg;
  } catch (err) {
    var errMsg = 'ERR ' + (err && err.stack || err);
    Logger.log(errMsg);
    return errMsg;
  }
}
