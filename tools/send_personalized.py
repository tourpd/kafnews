#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""KAF뉴스 맞춤 발송 엔진 — 구독자 DB → 개인별 뉴스레터 HTML + OneSignal 푸시 payload

    구독자 DB      : 구글 시트 KAF뉴스_맞춤구독자_DB (탭 '구독자')  ← #fit 구독 카드가 쌓는 곳
    기사           : data/articles.json
    광고/상품      : data/products.json (자사몰·쿠팡 파트너스), data/ads.json (스폰서 슬롯)
    설정           : data/fit_config.json (웹앱 주소·시트 ID·OneSignal App ID·해지 서명키)

쓰는 법
    python3 tools/send_personalized.py                      # 드라이런: 전 구독자 메일·푸시 미리보기 생성
    python3 tools/send_personalized.py --limit 3            # 3명만
    python3 tools/send_personalized.py --email-test tourpd70@gmail.com
                                                            # 대표님 메일로 테스트 1통 실제 발송(gog 경유)
    python3 tools/send_personalized.py --push-dry           # OneSignal 로 보낼 payload 만 뽑기
    python3 tools/send_personalized.py --push               # 실제 푸시 발송 (ONESIGNAL_REST_API_KEY 필요)
    python3 tools/send_personalized.py --csv subs.csv       # 시트 대신 CSV 로 테스트

결과물
    out/personalized/<email>.html       개인별 메일 본문
    out/personalized/index.json         이번 발송 요약(누구에게 몇 건·어떤 상품)
    out/personalized/push_push.json     구독자별 OneSignal payload
    out/personalized/push_segments.json 태그 세그먼트 단위 payload(08:30·18:00 정규뉴스용)

정규뉴스 연동: tools/build.py 가 articles.json 을 갱신한 직후 이 스크립트를 --push 로 돌리면
18:00·08:30 편성과 같은 기사로 맞춤 푸시가 나간다. (docs/맞춤구독_운영.md 참고)
"""
import argparse
import csv
import hashlib
import html
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
OUT = os.path.join(ROOT, "out", "personalized")
KST = timezone(timedelta(hours=9))
SITE = "https://kafnews.co.kr"

DEFAULT_CONFIG = {
    "sheet_id": "1cDSiyPl-g-o8o_09PDXBe-YZFmT-Ld0RObuq06qvZQg",
    "sheet_tab": "구독자",
    "subscribe_url": "",
    "onesignal_app_id": "",
    "sig_salt": "kaf-fit-2026-12",
}

# app.js 의 FIT 정의와 같은 id — 라벨과 검색 낱말만 파이썬 쪽에 옮겨 둔다.
CROP = {
    "greens": ("딸기·과채류", ["딸기", "토마토", "고추", "오이", "참외", "멜론", "수박", "호박", "파프리카", "과채"]),
    "fruit": ("사과·배·과수", ["사과", "과수", "감귤", "포도", "복숭아", "자두", "매실", "단감", "대추", "키위"]),
    "field": ("배추·마늘·노지", ["배추", "마늘", "양파", "월동무", "노지", "고랭지", "양배추", "당근", "감자", "고구마"]),
    "rice": ("벼·밭작물", ["벼", "쌀", "콩", "팥", "녹두", "보리", "밀", "메밀", "못자리", "수도작", "이앙", "밭작물", "맥류"]),
    "greenhouse": ("시설하우스 전반", ["하우스", "온실", "시설원예", "관수", "차광", "보온", "환기", "상토", "필름", "육묘", "비닐"]),
    "livestock": ("축산·수산", ["축산", "축사", "한우", "돼지", "닭고기", "산란계", "육계", "가금", "구제역", "수산", "어업", "어가", "어선", "양식장", "양봉", "꿀벌", "곤충"]),
}
TOPIC = {
    "weather": ("기상특보·재해", ["대설", "폭설", "호우", "풍랑", "한파", "태풍", "강풍", "우박", "홍수", "가뭄", "냉해", "특보", "주의보", "경보", "영하", "적설", "강수", "기온", "폭우", "겨울비", "장마"]),
    "support": ("지원금·보조금", ["지원금", "직불", "보조금", "보조사업", "지원사업", "장학금", "재난지원금", "융자"]),
    "pest": ("병해충·재배법", ["병해충", "병해", "충해", "곰팡이", "바이러스", "방제", "재배", "파종", "육묘", "전정", "시비", "살포", "예찰", "잿빛", "노균", "응애", "진딧물"]),
    "machine": ("농기계·스마트팜", ["트랙터", "농기계", "이앙기", "드론", "스마트팜", "위성", "자율주행", "전지가위", "농자재", "부품", "농기구"]),
    "global": ("해외농업", ["해외", "일본", "중국", "미국", "유럽", "인도", "베트남", "태국", "국제", "수출", "수입", "아그리노트", "바이엘", "얀마", "이세키"]),
    "livestock": ("축산·수산·곤충", ["축산", "축사", "가축", "한우", "돼지", "닭고기", "산란계", "육계", "가금", "구제역", "방역", "조류인플루엔자", "수산", "어업", "어가", "어선", "양식장", "양봉", "꿀벌", "곤충", "누에"]),
}
REGION = {
    "metro": ("수도권", ["수도권", "경기", "인천", "서울", "수원", "화성", "안성", "평택", "이천", "여주", "용인", "파주", "김포", "강화", "포천", "양평", "가평", "남양주", "시흥", "안산", "부천", "성남", "고양", "의정부", "연천", "옹진"]),
    "gangwon": ("강원", ["강원", "춘천", "원주", "강릉", "태백", "속초", "삼척", "홍천", "횡성", "영월", "평창", "정선", "철원", "화천", "양구", "인제", "양양", "대관령", "설악", "동해안"]),
    "chungcheong": ("충청", ["충북", "충남", "충청", "대전", "세종", "청주", "충주", "제천", "단양", "음성", "진천", "보령", "홍성", "예산", "서산", "당진", "태안", "아산", "천안", "공주", "부여", "논산", "금산", "옥천", "영동", "괴산"]),
    "jeolla": ("전라", ["전남", "전북", "전라", "광주", "전주", "순창", "장흥", "진도", "나주", "목포", "여수", "순천", "무안", "해남", "완도", "고흥", "보성", "담양", "곡성", "구례", "함평", "영광", "장성", "화순", "강진", "신안", "영암", "정읍", "남원", "김제", "부안", "군산", "익산", "고창", "임실", "장수", "진안", "무주"]),
    "gyeongsang": ("경상", ["경남", "경북", "경상", "부산", "울산", "창원", "진주", "사천", "양산", "거제", "통영", "하동", "산청", "함양", "거창", "합천", "밀양", "창녕", "의령", "김해", "포항", "경주", "김천", "안동", "구미", "영주", "영천", "상주", "문경", "칠곡", "성주", "고령", "군위", "청도", "봉화", "영덕", "울진", "예천", "의성"]),
    "jeju": ("제주", ["제주", "서귀포", "감귤", "한라산"]),
}
CAT_KO = {
    "weather": "기상·재해", "support": "지원사업", "tech": "재배기술", "machine": "농기계",
    "livestock": "축산", "fishery": "수산", "policy": "농정", "market": "시세", "global": "해외농업",
    "people": "사람들", "video": "영상",
}


# ── 잡동사니 ─────────────────────────────────────────────
def load_json(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default


def config():
    cfg = dict(DEFAULT_CONFIG)
    cfg.update(load_json(os.path.join(DATA, "fit_config.json"), {}) or {})
    return cfg


def now_kst():
    return datetime.now(KST)


def esc(s):
    return html.escape(str(s or ""), quote=True)


def norm(s):
    return re.sub(r"\s+", " ", str(s or "").lower())


def hits(text, words):
    n = 0
    for w in words:
        if w and w.lower() in text:
            n += 1
    return n


# ── 구독자 읽기 ──────────────────────────────────────────
def read_sheet(cfg, limit=None):
    """gog 로 구글 시트의 구독자 탭을 읽는다."""
    rng = "%s!A2:O5000" % cfg["sheet_tab"]
    cmd = ["gog", "--readonly", "sheets", "get", cfg["sheet_id"], rng]
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=110).stdout
    except Exception as e:
        print("시트를 읽지 못했습니다: %s" % e, file=sys.stderr)
        return []
    # gog 는 앞뒤에 안내 문구/외부 콘텐츠 표식을 붙인다 → 첫 JSON 객체만 떼어 낸다
    body = out[out.find("{"):]
    if body.startswith("{"):
        depth, end = 0, None
        for i, ch in enumerate(body):
            if ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    end = i + 1
                    break
        body = body[:end] if end else body
    try:
        j = json.loads(body)
    except Exception:
        print("시트 응답을 해석하지 못했습니다.", file=sys.stderr)
        return []
    values = (((j.get("data") or {}).get("data") or {}).get("values")
              or ((j.get("data") or {}).get("values")) or [])
    rows = []
    for v in values:
        v = list(v) + [""] * (15 - len(v))
        rows.append(dict(zip(
            ["created_at", "name", "email", "region", "crops", "topics", "push_id",
             "consent_news", "consent_ad", "status", "consent_at", "consent_ip", "ua", "updated_at", "area"], v)))
    if limit:
        rows = rows[:limit]
    return rows


def read_csv(path, limit=None):
    rows = []
    with open(path, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            rows.append({k: (r.get(k) or "") for k in
                         ["created_at", "name", "email", "region", "crops", "topics", "push_id",
                          "consent_news", "consent_ad", "status", "consent_at", "consent_ip", "ua", "updated_at", "area"]})
    return rows[:limit] if limit else rows


def usable(s):
    st = (s.get("status") or "").strip()
    return st in ("active", "ad_only") and (s.get("email") or "").strip()


# ── 기사·상품 고르기 ─────────────────────────────────────
def flat(x):
    """body 는 문자열 리스트지만 소제목·표 같은 dict 가 섞이기도 한다 → 글자만 뽑아 평탄화."""
    if isinstance(x, str):
        return x
    if isinstance(x, dict):
        return " ".join(flat(v) for v in x.values())
    if isinstance(x, (list, tuple)):
        return " ".join(flat(v) for v in x)
    return "" if x is None else str(x)


def article_text(a):
    return norm(" ".join([a.get("title") or "", a.get("lead") or "",
                          " ".join(str(c) for c in (a.get("crops") or [])), flat(a.get("body") or "")]))


def pick_articles(sub, arts, days=21, n=3):
    crops = [c for c in (sub.get("crops") or "").split(",") if c in CROP]
    topics = [t for t in (sub.get("topics") or "").split(",") if t in TOPIC]
    regions = [r for r in (sub.get("region") or "").split(",") if r in REGION]
    cw = [w for c in crops for w in CROP[c][1]]
    tw = [w for t in topics for w in TOPIC[t][1]]
    rw = [w for r in regions for w in REGION[r][1]]
    area = [a for a in re.split(r"[,\s]+", str(sub.get("area") or "")) if len(a) >= 2][:4]  # 시·군·읍면(선택)
    since = (now_kst() - timedelta(days=days)).strftime("%Y-%m-%d")
    scored = []
    for a in arts:
        d = str(a.get("date") or "")[:10]
        if d and d < since:
            continue
        t = article_text(a)
        head = norm((a.get("title") or "") + " " + (a.get("lead") or ""))
        sc = 0
        sc += 6 * hits(norm(head), cw) + 3 * hits(t, cw)
        sc += 4 * hits(norm(head), tw) + 2 * hits(t, tw)
        sc += 3 * hits(norm(head), rw) + 1 * hits(t, rw)
        sc += 6 * hits(norm(head), area) + 2 * hits(t, area)
        if a.get("breaking"):
            sc += 2
        if not sc:
            continue
        scored.append((sc, d, a))
    scored.sort(key=lambda x: (-x[0], x[1]), reverse=False)
    out, seen = [], set()
    for sc, d, a in scored:
        if a.get("id") in seen:
            continue
        seen.add(a.get("id"))
        out.append(a)
        if len(out) >= n:
            break
    return out


def pick_ad(sub, arts, products):
    """구독자 작물 + 오늘 고른 기사에 맞는 상품 1개. 맞는 게 없으면 광고를 넣지 않는다."""
    crops = [c for c in (sub.get("crops") or "").split(",") if c in CROP]
    cw = [w for c in crops for w in CROP[c][1]]
    cntx = norm(" ".join([(a.get("title") or "") + " " + (a.get("lead") or "") for a in arts]))
    best, best_score = None, 0
    for p in products:
        kw = p.get("kw") or []
        sc = 0
        crop_text = " ".join(cw)
        for k in kw:
            k = norm(k)
            if k in crop_text:
                sc += 4
            if k in cntx:
                sc += 2
        if sc > best_score:
            best, best_score = p, sc
    return best if best_score >= 4 else None


# ── 메일 본문 ────────────────────────────────────────────
def unsub_url(cfg, email):
    sig = hashlib.sha256((email + "|" + cfg["sig_salt"]).encode()).hexdigest()[:20]
    base = cfg.get("subscribe_url") or (SITE + "/#fit")
    if not cfg.get("subscribe_url"):
        return base
    return "%s?action=unsubscribe&email=%s&sig=%s" % (base, urllib.parse.quote(email), sig)


def subject_for(sub, arts):
    crops = [CROP[c][0] for c in (sub.get("crops") or "").split(",") if c in CROP]
    reg = [REGION[r][0] for r in (sub.get("region") or "").split(",") if r in REGION]
    area = (sub.get("area") or "").strip()
    who = (sub.get("name") or "").strip()
    head = " · ".join([x for x in [area or (reg[0] if reg else ""), crops[0] if crops else ""] if x])
    nm = (who + "님, " if who else "")
    return "%s%s 맞춤 소식 %d건" % (nm, head, len(arts)) if head else "%s오늘의 KAF뉴스 %d건" % (nm, len(arts))


def ad_html(ad, consent_ad=True):
    label = "광고"
    disc = "판매 실적에 따라 수수료가 발생합니다"
    return f"""
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #dfe6dd;border-radius:8px;margin:18px 0">
      <tr><td style="padding:12px 14px;background:#f4f7f3;border-bottom:1px solid #e3eae1;font:700 11px/1.4 -apple-system,'Malgun Gothic',sans-serif;color:#6b7a69;letter-spacing:.04em">{label}</td></tr>
      <tr><td style="padding:14px">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td width="96" valign="top" style="padding-right:12px"><img src="{esc(ad.get('img'))}" width="96" alt="" style="width:96px;border-radius:6px;display:block;background:#fff"></td>
          <td valign="top" style="font:400 14px/1.5 -apple-system,'Malgun Gothic',sans-serif;color:#333">
            <div style="font-weight:700;color:#0b4d2c;font-size:15px">{esc(ad.get('name'))}</div>
            <div style="color:#555;margin:4px 0 8px">{esc(ad.get('copy'))}</div>
            <div style="font-weight:700;color:#1b1b1b;margin-bottom:8px">{esc(ad.get('price'))}</div>
            <a href="{esc(ad.get('url'))}" style="display:inline-block;background:#0b4d2c;color:#fff;text-decoration:none;font-weight:700;padding:9px 14px;border-radius:6px">{esc(ad.get('cta') or '자세히 보기')}</a>
          </td></tr></table>
        <div style="color:#8a8a8a;font-size:11px;margin-top:10px;line-height:1.4">이 뉴스레터의 상품 소개는 {disc}.</div>
      </td></tr>
    </table>"""


def render_mail(sub, arts, ad, cfg, issue_note=""):
    email = (sub.get("email") or "").strip()
    who = (sub.get("name") or "").strip() or "농어민"
    picks = ([ (sub.get("area") or "").strip() ] if (sub.get("area") or "").strip() else []) + \
            [CROP[c][0] for c in (sub.get("crops") or "").split(",") if c in CROP] + \
            [REGION[r][0] for r in (sub.get("region") or "").split(",") if r in REGION]
    picked = " · ".join(picks) if picks else "전국 농어민"
    rows = []
    for a in arts:
        rows.append(f"""
        <tr><td style="padding:0 0 16px">
          <div style="font:700 11px/1.4 -apple-system,'Malgun Gothic',sans-serif;color:#8a5a00;letter-spacing:.04em">{esc(CAT_KO.get(a.get('cat'), 'KAF뉴스'))}{' · 속보' if a.get('breaking') else ''}</div>
          <a href="{SITE}/a/{esc(a.get('id'))}.html" style="text-decoration:none;color:#12220f">
            <div style="font:700 17px/1.42 -apple-system,'Malgun Gothic',sans-serif;color:#12220f;margin:4px 0 6px">{esc(a.get('title'))}</div>
          </a>
          <div style="font:400 14px/1.6 -apple-system,'Malgun Gothic',sans-serif;color:#4b4b4b">{esc((a.get('lead') or '')[:180])}</div>
          <div style="font:400 12px/1.4 -apple-system,'Malgun Gothic',sans-serif;color:#8a8a8a;margin-top:6px">{esc(str(a.get('date') or '')[:10])} · <a href="{SITE}/a/{esc(a.get('id'))}.html" style="color:#0b4d2c;font-weight:700;text-decoration:none">기사 보기 →</a></div>
        </td></tr>""")
    ad_block = ""
    if ad:
        ad_block = ad_html(ad, str(sub.get("consent_ad") or "").upper() == "Y")
    unsub = unsub_url(cfg, email)
    return f"""<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(subject_for(sub, arts))}</title></head>
<body style="margin:0;padding:0;background:#eef1ed">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">{esc(who)}님을 위해 {esc(picked)} 소식만 골랐습니다.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1ed;padding:20px 10px">
<tr><td align="center">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#fff;border-radius:10px;overflow:hidden">
    <tr><td style="background:#0b4d2c;padding:18px 22px">
      <table role="presentation" width="100%"><tr>
        <td><img src="{SITE}/icons/icon-192.png" width="34" height="34" alt="KAF뉴스" style="border-radius:6px;display:block"></td>
        <td align="right" style="font:700 15px/1.3 -apple-system,'Malgun Gothic',sans-serif;color:#fff">KAF뉴스 · 한국농수산TV</td>
      </tr></table>
      <div style="font:700 21px/1.35 -apple-system,'Malgun Gothic',sans-serif;color:#fff;margin-top:14px">{esc(who)}님, 오늘의 맞춤 소식입니다</div>
      <div style="font:400 13px/1.5 -apple-system,'Malgun Gothic',sans-serif;color:#cfe6d6;margin-top:6px">{esc(picked)} 기준으로 골랐습니다 · {now_kst().strftime('%Y년 %m월 %d일')}</div>
    </td></tr>
    <tr><td style="padding:22px">
      {'<p style="font:400 14px/1.6 -apple-system,\'Malgun Gothic\',sans-serif;color:#5a5a5a;margin:0 0 16px">' + esc(issue_note) + '</p>' if issue_note else ''}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">{''.join(rows) or '<tr><td style="color:#777;font:400 14px/1.6 sans-serif">오늘은 고르신 조건에 맞는 새 기사가 없습니다. 내일 다시 보내 드리겠습니다.</td></tr>'}</table>
      {ad_block}
      <table role="presentation" width="100%" style="margin:8px 0 0"><tr><td align="center">
        <a href="{SITE}/#fit" style="display:inline-block;border:1px solid #0b4d2c;color:#0b4d2c;text-decoration:none;font:700 14px/1 -apple-system,'Malgun Gothic',sans-serif;padding:11px 18px;border-radius:6px">내 맞춤 조건 바꾸기</a>
      </td></tr></table>
    </td></tr>
    <tr><td style="padding:16px 22px 22px;background:#f7f9f6;font:400 11.5px/1.6 -apple-system,'Malgun Gothic',sans-serif;color:#7a7a7a">
      이 메일은 kafnews.co.kr/#fit 에서 {esc(picked)} 조건으로 맞춤 뉴스를 신청하신 분께 보냅니다.<br>
      보낸 사람: 한국농수산TV KAF뉴스 · 사업자등록번호 128-07-77107 · <a href="{SITE}" style="color:#5a6b58">{SITE}</a><br>
      <a href="{esc(unsub)}" style="color:#5a6b58;font-weight:700">수신 해지</a> · 해지하시면 맞춤 뉴스와 혜택 소식을 더 보내지 않습니다.
    </td></tr>
  </table>
</td></tr></table></body></html>"""


# ── OneSignal payload ────────────────────────────────────
def push_payload(sub, arts, cfg, ad=None):
    email = (sub.get("email") or "").strip()
    who = (sub.get("name") or "").strip() or "농어민"
    if arts:
        a = arts[0]
        title = a.get("title") or "KAF뉴스 맞춤 소식"
        body = (a.get("lead") or "")[:110]
        url = "%s/a/%s.html" % (SITE, a.get("id"))
    elif ad:
        title = "%s님 맞춤 혜택" % who
        body = "%s · %s" % (ad.get("name"), ad.get("price"))
        url = ad.get("url") or SITE + "/#fit"
    else:
        return None
    p = {
        "app_id": cfg.get("onesignal_app_id") or "",
        "target_channel": "push",
        "headings": {"ko": title[:60], "en": "KAF News"},
        "contents": {"ko": body[:120], "en": body[:120]},
        "url": url,
        "chrome_web_icon": SITE + "/icons/icon-192.png",
        "data": {"kind": "fit", "email": email},
    }
    if sub.get("push_id"):
        p["include_subscription_ids"] = [sub["push_id"]]
    else:
        # 푸시 구독이 없으면 태그 세그먼트로(작물이 비면 전국)
        crops = (sub.get("crops") or "").split(",")
        p["filters"] = [{"field": "tag", "key": "crops", "relation": "=", "value": crops[0]}] if crops and crops[0] else []
        if not p["filters"]:
            return None
    return p


def segment_payloads(subs, arts, cfg, n=2):
    """08:30·18:00 정규뉴스용 — 작물 태그별로 대표 기사 세트를 묶어 보낸다."""
    groups = {}
    for s in subs:
        for c in [x for x in (s.get("crops") or "").split(",") if x in CROP] or ["all"]:
            groups.setdefault(c, []).append(s)
    out = []
    for c, members in groups.items():
        first = members[0]
        picked = pick_articles(first, arts, days=3, n=n)
        if not picked:
            continue
        for a in picked:
            payload = {
                "app_id": cfg.get("onesignal_app_id") or "",
                "target_channel": "push",
                "headings": {"ko": a.get("title", "")[:60], "en": "KAF News"},
                "contents": {"ko": (a.get("lead") or "")[:120], "en": ""},
                "url": "%s/a/%s.html" % (SITE, a.get("id")),
                "chrome_web_icon": SITE + "/icons/icon-192.png",
            }
            if c != "all":
                payload["filters"] = [{"field": "tag", "key": "crops", "relation": "=", "value": c}]
            payload["_segment"] = c
            payload["_audience"] = len(members)
            out.append(payload)
    return out


def send_push(payloads, key):
    sent = []
    for p in payloads:
        p = {k: v for k, v in p.items() if not k.startswith("_")}
        req = urllib.request.Request(
            "https://api.onesignal.com/notifications",
            data=json.dumps(p).encode(),
            headers={"Content-Type": "application/json", "Authorization": "Key " + key},
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                body = json.loads(r.read().decode())
            if body.get("errors"):
                sent.append({"ok": False, "errors": body.get("errors")})
            else:
                sent.append({"ok": True, "id": body.get("id"), "recipients": body.get("recipients")})
        except urllib.error.HTTPError as e:
            body = e.read().decode()
            sent.append({"ok": False, "status": e.code, "error": body[:300]})
        except Exception as e:
            sent.append({"ok": False, "error": str(e)})
        time.sleep(0.3)
    return sent


def gmail_send(to, subject, html_body, plain_body):
    """gog 로 HTML 메일 한 통. 드래프트를 만들어 확인한 뒤 보낸다."""
    os.makedirs(os.path.join(ROOT, "out", "personalized", "_mail"), exist_ok=True)
    cmd = ["gog", "gmail", "drafts", "create", "--to", to, "--subject", subject,
           "--body", plain_body, "--body-html", html_body]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=110)
    txt = r.stdout
    did = None
    m = re.search(r'"draftId"\s*:\s*"([^"]+)"', txt) or re.search(r'"id"\s*:\s*"([^"]+)"', txt)
    if m:
        did = m.group(1)
    if not did:
        return {"ok": False, "step": "draft", "out": txt[-500:]}
    s = subprocess.run(["gog", "gmail", "drafts", "send", did], capture_output=True, text=True, timeout=110)
    return {"ok": s.returncode == 0 and '"ok": true' in s.stdout, "draft": did, "out": s.stdout[-300:]}


# ── main ─────────────────────────────────────────────────
def main():
    ap = argparse.ArgumentParser(description="KAF뉴스 맞춤 뉴스레터·푸시 생성")
    ap.add_argument("--csv", help="시트 대신 CSV 로 테스트")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--days", type=int, default=21, help="기사 최근 며칠까지 (기본 21)")
    ap.add_argument("--per-mail", type=int, default=3, help="메일당 기사 수 (기본 3)")
    ap.add_argument("--email-test", help="이 주소로 실제 테스트 메일 1통 발송 (보통 대표님 주소)")
    ap.add_argument("--push-dry", action="store_true", help="푸시 payload 만 만들기 (기본 동작에 포함)")
    ap.add_argument("--push", action="store_true", help="OneSignal 로 실제 발송 (ONESIGNAL_REST_API_KEY)")
    ap.add_argument("--note", default="", help="메일 머리말 한 줄")
    args = ap.parse_args()

    cfg = config()
    arts = load_json(os.path.join(DATA, "articles.json"), []) or []
    prods = (load_json(os.path.join(DATA, "products.json"), {}) or {}).get("products", [])
    subs = read_csv(args.csv, args.limit or None) if args.csv else read_sheet(cfg, args.limit or None)
    subs = [s for s in subs if usable(s)]

    os.makedirs(OUT, exist_ok=True)
    summary, push_ps = [], []
    for s in subs:
        email = s["email"].strip().lower()
        picked = pick_articles(s, arts, days=args.days, n=args.per_mail)
        # 광고성 정보는 consent_ad=Y 인 사람에게만 붙인다(정보통신망법 제50조). 동의 없으면 기사만 보낸다.
        ad = pick_ad(s, picked, prods) if str(s.get("consent_ad") or "").upper() == "Y" else None
        html_body = render_mail(s, picked, ad, cfg, issue_note=args.note)
        fn = re.sub(r"[^a-z0-9@._-]", "_", email)[:80] + ".html"
        with open(os.path.join(OUT, fn), "w", encoding="utf-8") as f:
            f.write(html_body)
        p = push_payload(s, picked, cfg, ad)
        if p:
            push_ps.append(p)
        summary.append({
            "email": email, "name": s.get("name"), "crops": s.get("crops"), "region": s.get("region"),
            "topics": s.get("topics"), "consent_ad": s.get("consent_ad"), "push_id": bool(s.get("push_id")),
            "articles": [a.get("id") for a in picked], "ad": ad.get("id") if ad else None,
            "file": os.path.join("out", "personalized", fn), "subject": subject_for(s, picked),
        })

    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as f:
        json.dump({"generated": now_kst().isoformat(timespec="seconds"), "count": len(summary),
                   "subscribers": summary}, f, ensure_ascii=False, indent=1)
    with open(os.path.join(OUT, "push_push.json"), "w", encoding="utf-8") as f:
        json.dump(push_ps, f, ensure_ascii=False, indent=1)
    with open(os.path.join(OUT, "push_segments.json"), "w", encoding="utf-8") as f:
        json.dump(segment_payloads(subs, arts, cfg), f, ensure_ascii=False, indent=1)

    print("구독자 %d명 · 메일 %d통 생성 → %s" % (len(summary), len(summary), OUT))
    print("푸시 payload %d건(push_push.json) · 세그먼트 %d건(push_segments.json)" % (
        len(push_ps), len(segment_payloads(subs, arts, cfg))))
    for row in summary[:10]:
        print(" - %s [%s/%s] 기사 %s · 광고 %s" % (row["email"], row["crops"] or "-", row["region"] or "-",
                                                  ",".join(row["articles"]) or "없음", row["ad"] or "없음"))

    if args.email_test:
        target = summary[0] if summary else None
        if not target:
            # 구독자가 없어도 대표님 메일로 모양을 확인할 수 있게 가짜 구독자 한 명으로 만든다
            demo = {"email": args.email_test, "name": "조세환", "crops": "greens,field",
                    "region": "gyeongsang", "topics": "weather,pest", "consent_news": "Y", "consent_ad": "Y"}
            picked = pick_articles(demo, arts, days=args.days, n=args.per_mail)
            ad = pick_ad(demo, picked, prods)
            html_body = render_mail(demo, picked, ad, cfg, issue_note=args.note)
            with open(os.path.join(OUT, "_test.html"), "w", encoding="utf-8") as f:
                f.write(html_body)
            subj = "[테스트] " + subject_for(demo, picked)
            plain = "KAF뉴스 맞춤 뉴스 테스트 메일입니다.\n" + "\n".join(
                "- %s %s/a/%s.html" % (a.get("title"), SITE, a.get("id")) for a in picked)
        else:
            with open(os.path.join(OUT, os.path.basename(target["file"])), encoding="utf-8") as f:
                html_body = f.read()
            picked = [a for a in arts if a.get("id") in target["articles"]]
            subj = "[테스트] " + target["subject"]
            plain = "KAF뉴스 맞춤 뉴스 테스트 메일입니다.\n" + "\n".join(
                "- %s %s/a/%s.html" % (a.get("title"), SITE, a.get("id")) for a in picked)
        res = gmail_send(args.email_test, subj, html_body, plain)
        print("테스트 메일:", json.dumps(res, ensure_ascii=False)[:400])

    if args.push:
        key = os.environ.get("ONESIGNAL_REST_API_KEY", "").strip()
        if not key:
            print("ONESIGNAL_REST_API_KEY 가 없어 푸시를 보내지 않았습니다. (OneSignal > Settings > Keys & IDs)", file=sys.stderr)
        else:
            res = send_push(push_ps, key)
            print("푸시 발송:", json.dumps(res[:5], ensure_ascii=False))


if __name__ == "__main__":
    main()
