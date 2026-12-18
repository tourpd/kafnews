#!/usr/bin/env python3
"""KAF뉴스 8개 카테고리(+해외농업) 자동 정보 헌터 — 0원(stdlib only).

매 2시간 GitHub Actions(.github/workflows/hunter.yml)와 아이맥 launchd에서 돈다.
대표님이 유튜브 링크를 직접 찾아 보내지 않아도, 아래 원천을 스스로 뒤져
KAF뉴스 3대 기둥(피해예방·돈되는뉴스·농민손익) 기준으로 점수를 매기고
기존 기사/대기열과의 중복을 걸러 카테고리별 상위 후보를 남긴다.

원천
  - Google News RSS (카테고리별 한국어 검색, 최근 2~3일)
  - 국내 농업 언론 RSS (한국농어민신문·농업인신문)
  - 주요 방송사·농업기관·농업 언론 YouTube 공개 피드
  - 정책브리핑 korea.kr 공식 보도자료 목록(공공누리)
중복 제거
  - data/articles.json 기존 기사의 제목·URL·핵심 키워드
  - 기존 data/hunter_queue.json(seen/id·pending)
  - 제목 정규화 일치, 제목 유사도(SequenceMatcher), 핵심 토큰 겹침

사용
  python3 tools/category_hunter.py --dry-run          # 수집·점수·중복제거만 출력(저장·이슈 없음)
  python3 tools/category_hunter.py                    # data/hunter_queue.json 저장
  python3 tools/category_hunter.py --create-issues    # 저장 + 고득점 후보 GitHub Issue 등록(라벨 hunter)

산출물 data/hunter_queue.json 은 피클의 기존 감시 state(kafnews_watch.json)의
pending 항목과 같은 키(id·date·cat·breaking·title·lead·url)를 포함해 그대로 연결할 수 있다.
"""
from __future__ import annotations

import argparse
import datetime as dt
import difflib
import email.utils
import hashlib
import html
import json
import os
import pathlib
import re
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
KST = dt.timezone(dt.timedelta(hours=9))
UA = {"User-Agent": "Mozilla/5.0 (compatible; KAFNewsHunter/1.0; +https://kafnews.co.kr)"}
REPO = os.environ.get("GITHUB_REPOSITORY") or "tourpd/kafnews"
ARTICLES_URL = "https://kafnews.co.kr/data/articles.json"

# ───────────────────────── 카테고리 ─────────────────────────
CAT_ORDER = ["policy", "support", "weather", "livestock", "fishery", "forest", "tech", "machine", "global"]
CATEGORIES = {
    "policy": {
        "name": "농정·정책", "icon": "🏛️",
        "kw": ["농정", "정책", "정부", "국회", "법안", "개정", "시행령", "시행", "제도", "규제", "완화", "강화", "대책",
               "종합대책", "기본계획", "예산", "장관", "차관", "농식품부", "농림축산식품부", "해수부", "해양수산부",
               "산림청", "농촌진흥청", "기상청", "지자체", "조례", "물가", "유통", "도매시장", "공공급식", "농지",
               "임대", "계절근로자", "외국인근로자", "귀농", "청년농", "농어업회의소", "농협", "농정기구"],
        "queries": ["(농업 정책 OR 농식품부 OR 농정) when:2d"],
    },
    "support": {
        "name": "지원사업", "icon": "💰",
        "kw": ["지원사업", "보조사업", "보조금", "지원금", "직불금", "직불제", "신청", "접수", "마감", "공모", "선정",
               "융자", "저리", "무이자", "환급", "감면", "특별지원", "긴급지원", "시범사업", "사업비", "국비", "도비",
               "지원 대상", "지원대상", "신청자격", "신청 자격", "지원내용", "지원 내용", "공모전", "접수기간"],
        "queries": ["(농가 지원사업 OR 농업 보조금 OR 농업 지원금 OR 직불금) (신청 OR 접수 OR 마감 OR 공모) when:3d"],
    },
    "weather": {
        "name": "날씨·재해", "icon": "🌦️",
        "kw": ["특보", "경보", "주의보", "대설", "폭설", "한파", "태풍", "호우", "폭우", "장마", "가뭄", "폭염", "우박",
               "냉해", "서리", "저온", "강풍", "풍랑", "기상", "예보", "적설", "강수", "동상해", "습해", "일조", "한랭",
               "눈", "비", "재해", "피해", "대비", "대피", "산불", "산사태"],
        "queries": ["(기상특보 OR 대설 OR 한파 OR 태풍 OR 가뭄) 농업 when:2d"],
    },
    "livestock": {
        "name": "축산", "icon": "🐄",
        "kw": ["축산", "가축", "한우", "한돈", "양돈", "돼지", "닭", "산란계", "육계", "종계", "양계", "오리", "젖소", "낙농", "사슴",
               "양봉", "꿀벌", "구제역", "조류인플루엔자", "고병원성", "아프리카돼지열병", "ASF", "럼피스킨", "방역",
               "살처분", "사료", "사료값", "축협", "축산물", "소고기", "돼지고기", "계란", "우유", "육우", "번식",
               "인공수정", "축사", "도축", "가금", "브루셀라", "결핵병", "사육", "축산농가", "축산업"],
        "queries": ["(축산 OR 한우 OR 양돈 OR 구제역 OR 조류인플루엔자) when:2d"],
    },
    "fishery": {
        "name": "수산·어촌", "icon": "🐟",
        "kw": ["수산", "어업", "어민", "어가", "어선", "양식", "어촌", "적조", "고수온", "저수온", "해파리", "수산물",
               "수협", "어장", "양식장", "전복", "굴", "김 양식", "광어", "넙치", "오징어", "명태", "참치", "원양",
               "연근해", "해수부", "해양수산부", "해양", "조업", "금어기", "어구", "수산자원", "패류독소", "양식수산물",
               "수산업", "어업인", "수면", "양식업"],
        "queries": ["(수산 OR 어업 OR 어민 OR 양식 OR 적조) when:2d"],
    },
    "forest": {
        "name": "산림", "icon": "🌲",
        "kw": ["산림", "임업", "임산물", "산불", "산사태", "산림청", "지방산림청", "국유림", "사유림", "조림", "숲",
               "목재", "원목", "펄프", "산약초", "더덕", "표고버섯", "송이", "소나무재선충병", "재선충", "참나무시들음병",
               "산림병해충", "임도", "산지", "산촌", "임업인", "임업직불금", "밤", "잣", "산림자원", "수목원"],
        "queries": ["(산림 OR 임업 OR 산불 OR 산사태 OR 소나무재선충병) when:2d"],
    },
    "tech": {
        "name": "재배기술", "icon": "🌱",
        "kw": ["재배", "재배기술", "영농기술", "농사기술", "농법", "파종", "육묘", "정식", "수확", "시비", "관수", "관비",
               "가지치기", "전정", "접목", "병해충", "방제", "발아", "착과", "생육", "품종", "신품종", "시험재배",
               "온실", "하우스", "스마트팜", "양액", "토양", "비배관리", "관리법", "키우기", "겨울나기", "월동",
               "연작장해", "염류집적", "농촌진흥청", "농사로", "농업기술", "기술지원", "연구", "시범재배", "품질",
               "당도", "생산성", "수확량"],
        "queries": ["(농촌진흥청 OR 재배기술 OR 영농기술 OR 병해충 방제) when:2d"],
    },
    "machine": {
        "name": "농자재·농기계", "icon": "🚜",
        "kw": ["농기계", "농자재", "트랙터", "콤바인", "이앙기", "수확기", "전지가위", "예초기", "관리기", "방제기",
               "드론", "무인기", "부품", "정비", "보조금", "비료", "농약", "상토", "자재", "비닐", "난방기", "커튼",
               "스크린", "대동", "KIOTI", "얀마", "이세키", "구보다", "존디어", "장비", "기계", "로봇", "자율주행",
               "농기구", "윙바디", "파이프", "하우스자재", "농기계업체", "A/S", "AS"],
        "queries": ["(농기계 OR 트랙터 OR 농자재 OR 비료 OR 농약) when:2d"],
    },
    "global": {
        "name": "해외농업", "icon": "🌏",
        "kw": ["해외", "미국", "일본", "중국", "베트남", "태국", "인도", "인도네시아", "필리핀", "중앙아시아",
               "우즈베키스탄", "카자흐스탄", "몽골", "EU", "유럽", "브라질", "아르헨티나", "호주", "뉴질랜드",
               "아프리카", "USDA", "FAO", "OECD", "국제", "곡물", "밀", "옥수수", "대두", "수출", "수입", "관세",
               "검역", "할당관세", "국제가격", "시카고", "WASDE", "농무부", "농림수산성", "기후변화", "페루"],
        "queries": ["(해외농업 OR USDA OR FAO OR 국제 곡물) when:2d"],
    },
}

# 카테고리 가중치와 별개로 '농수산' 기사인지 거르는 넓은 정규식(방송사 유튜브·정부 발표 필터)
AGRI_ANY = re.compile(
    r"농업|농가|농민|농작물|농산물|농식품|농촌|농협|농어|작물|벼|쌀|과수|채소|하우스|비닐하우스|비료|농약|병해충|"
    r"축산|가축|한우|돼지|양돈|닭|산란계|오리|젖소|구제역|조류인플루엔자|AI 발생|고병원성|ASF|아프리카돼지열병|럼피스킨|"
    r"수산|어업|어민|어선|양식|어촌|적조|고수온|해파리|수협|"
    r"산림|산불|임업|산사태|소나무재선충|"
    r"한파|폭설|대설|서리|냉해|우박|태풍|호우|폭우|가뭄|폭염|강풍|풍랑|기상특보|"
    r"농림축산식품부|농식품부|해양수산부|해수부|농촌진흥청|산림청|검역본부|농기계|트랙터|농정|농사"
)

# ───────────────────────── 3대 기둥 점수 ─────────────────────────
# (이름, [(정규식, 가중치), ...]) — 제목에 있으면 가중치, 요약/설명에만 있으면 절반.
PILLAR_PATTERNS = [
    ("피해예방", [
        (re.compile(r"회생|법정관리|부도|파산"), 6),
        (re.compile(r"특보|경보|주의보"), 5),
        (re.compile(r"대설|폭설|한파|태풍|호우|폭우|우박|냉해|가뭄|폭염|강풍|풍랑|산불|산사태"), 4),
        (re.compile(r"병해충|확산|방역|살처분|확진|고병원성|구제역|조류인플루엔자|아프리카돼지열병|ASF|럼피스킨"), 4),
        (re.compile(r"긴급|대피|피해|붕괴|중단|금지|해제"), 3),
        (re.compile(r"저수온|고수온|적조|해파리"), 3),
        (re.compile(r"속보"), 3),
    ]),
    ("돈되는뉴스", [
        (re.compile(r"보조금|지원금|직불금|직불제|보조사업|지원사업"), 5),
        (re.compile(r"마감임박|마감 임박|마감|접수|신청|공모"), 3),
        (re.compile(r"임박|선정|융자|저리|무상|환급|감면|특별지원|국비|도비"), 3),
        (re.compile(r"수출지원|수출 지원|가격안정|수매"), 2),
    ]),
    ("농민손익", [
        (re.compile(r"급락|폭락|급등|폭등"), 5),
        (re.compile(r"시세|가격|수매|출하"), 2),
        (re.compile(r"관세|수출|수입|금수|통상"), 2),
        (re.compile(r"인상|인하|원가|유가|사료값|비료값|전기요금"), 3),
        (re.compile(r"회생|부도|매각|인수|구조조정|유증|감자|상장폐지"), 4),
        (re.compile(r"계약|보험|손실|보상"), 2),
    ]),
]

URGENT_RX = re.compile(r"특보|경보|긴급|속보|대피|살처분|확진|회생|부도|파산|마감임박|마감 임박|폭락|급락")
FOREIGN_RX = re.compile(r"페루|미국|일본|중국|베트남|태국|인도네시아|필리핀|우즈베키스탄|카자흐스탄|몽골|유럽|EU|브라질|아르헨티나|호주|뉴질랜드|아프리카|캐나다|멕시코|칠레|독일|프랑스|영국|스페인|이탈리아|터키|이집트|사우디|대통령")
AGRI_TITLE_OK = re.compile(r"농업|농가|농민|농산물|농기계|트랙터|가축|축산|수산|어업|어민|산림|임업|농촌|수출|수입|검역|관세|곡물|사료|비료|농약|작물|재배|품종|종자|원예|과수|축사|양식")

# ───────────────────────── 원천 ─────────────────────────
AG_RSS = [
    {"name": "한국농어민신문", "url": "https://cdn.agrinet.co.kr/rss/gn_rss_allArticle.xml"},
    {"name": "농업인신문", "url": "https://cdn.nongupin.co.kr/rss/gns_allArticle.xml"},
]

YT_CHANNELS = [
    # 방송사(농수산 관련 제목만 통과)
    {"name": "KBS News", "id": "UCcQTRi69dsVYHN3exePtZ1A", "kind": "broadcast"},
    {"name": "MBCNEWS", "id": "UCF4Wxdo3inmxP-Y59wXDsFw", "kind": "broadcast"},
    {"name": "YTN", "id": "UChlgI3UHCOnwUGzWzbJ3H5w", "kind": "broadcast"},
    {"name": "연합뉴스TV", "id": "UCTHCOPwqNfZ0uiKOvFyhGwg", "kind": "broadcast"},
    {"name": "대구MBC뉴스", "id": "UCNbYt65wiTchnxD-KNwXsAA", "kind": "broadcast"},
    # 농업 언론·기관
    {"name": "한국농어민신문", "id": "UCtUAyBkMG0c7bKTM4424lCw", "kind": "agri"},
    {"name": "농민신문", "id": "UCHjojsi4jGV6ypT7oyiqIIQ", "kind": "agri"},
    {"name": "농촌진흥청", "id": "UCLUJsGYtuS2vRovTGqSCbbw", "kind": "agri"},
    {"name": "농촌진흥청 농사로TV", "id": "UC2KGt8uvjYQDSl0mlVO9glA", "kind": "agri"},
    {"name": "해양수산부", "id": "UCgISSs3Odu2Wj_bhH-GHvnw", "kind": "agri"},
    {"name": "산림청", "id": "UC6FtBqEUWOcv5E8CnyHbfAw", "kind": "agri"},
    {"name": "기상청", "id": "UCzabZr4PsKnQuTg_GQbiZqg", "kind": "agri"},
]

KOREA_KR_PAGES = 5


def log(msg=""):
    print(msg, flush=True)


def clean(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


def http_get(url, timeout=25, retries=2):
    req = urllib.request.Request(url, headers=UA)
    for attempt in range(retries + 1):
        try:
            return urllib.request.urlopen(req, timeout=timeout).read()
        except urllib.error.HTTPError as ex:
            if ex.code == 429 and attempt < retries:
                time.sleep(4 * (attempt + 1))
                continue
            raise


def parse_dt(s):
    """RSS pubDate/Atom published를 KST aware datetime으로."""
    if not s:
        return None
    s = s.strip()
    try:
        d = email.utils.parsedate_to_datetime(s)
        if d.tzinfo is None:
            d = d.replace(tzinfo=KST)
        return d.astimezone(KST)
    except Exception:
        pass
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?", s)
    if m:
        y, mo, d_, h, mi, se = m.groups()
        return dt.datetime(int(y), int(mo), int(d_), int(h), int(mi), int(se or 0), tzinfo=KST)
    m = re.match(r"(\d{4})[.\-](\d{2})[.\-](\d{2})", s)
    if m:
        y, mo, d_ = map(int, m.groups())
        return dt.datetime(y, mo, d_, 9, 0, tzinfo=KST)
    return None


# ───────────────────────── 수집: Google News RSS ─────────────────────────
def fetch_google_news(query, cat, now, max_age_hours):
    url = "https://news.google.com/rss/search?" + urllib.parse.urlencode(
        {"q": query, "hl": "ko", "gl": "KR", "ceid": "KR:ko"})
    try:
        raw = http_get(url)
    except Exception as ex:
        log("  · Google News 실패 [%s] %s → %s" % (CATEGORIES[cat]["name"], query, ex))
        return []
    out = []
    try:
        root = ET.fromstring(raw)
    except Exception as ex:
        log("  · Google News 파싱 실패 [%s] %s" % (cat, ex))
        return []
    for it in root.iter("item"):
        title = html.unescape(it.findtext("title") or "").strip()
        src = it.find("source")
        src_name = (src.text or "").strip() if src is not None else ""
        if src_name and title.endswith(" - " + src_name):
            title = title[: -(len(src_name) + 3)].strip()
        elif " - " in title:
            parts = title.rsplit(" - ", 1)
            if len(parts[1]) <= 20:
                title, src_name = parts[0].strip(), parts[1].strip()
        link = (it.findtext("link") or "").strip()
        pub = parse_dt(it.findtext("pubDate") or "")
        if not title or not link:
            continue
        if pub and (now - pub).total_seconds() > max_age_hours * 3600:
            continue
        desc = clean(it.findtext("description") or "")
        out.append({
            "title": title, "lead": desc[:240], "url": link,
            "source": src_name or "Google News", "source_type": "news", "rank": 3,
            "published": pub.isoformat() if pub else None,
            "hint": cat, "views": None,
        })
    return out


# ───────────────────────── 수집: 농업 언론 RSS ─────────────────────────
def fetch_rss(feed, max_age_hours, now):
    try:
        raw = http_get(feed["url"], timeout=30)
        root = ET.fromstring(raw)
    except Exception as ex:
        log("  · RSS 실패 %s → %s" % (feed["name"], ex))
        return []
    out = []
    for it in root.iter("item"):
        title = clean(it.findtext("title") or "")
        link = (it.findtext("link") or "").strip()
        pub = parse_dt(it.findtext("pubDate") or "")
        if not title or not link:
            continue
        if pub and (now - pub).total_seconds() > max_age_hours * 3600:
            continue
        desc = clean(it.findtext("description") or "")[:300]
        out.append({
            "title": title, "lead": desc, "url": link,
            "source": feed["name"], "source_type": "news", "rank": 1,
            "published": pub.isoformat() if pub else None,
            "hint": None, "views": None,
        })
    return out


# ───────────────────────── 수집: YouTube 채널 RSS ─────────────────────────
def fetch_youtube(ch, now, max_age_hours):
    url = "https://www.youtube.com/feeds/videos.xml?channel_id=" + ch["id"]
    try:
        raw = http_get(url, timeout=25)
        root = ET.fromstring(raw)
    except Exception as ex:
        log("  · YouTube 실패 %s → %s" % (ch["name"], ex))
        return []
    ns = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015",
          "media": "http://search.yahoo.com/mrss/"}
    out = []
    for e in root.findall("a:entry", ns):
        vid = e.findtext("yt:videoId", namespaces=ns) or ""
        title = clean(e.findtext("a:title", namespaces=ns) or "")
        title = re.sub(r"(?:\s*#[^\s#]+)+\s*$", "", title).strip() or title
        pub = parse_dt(e.findtext("a:published", namespaces=ns) or "")
        link = ""
        for l in e.findall("a:link", ns):
            if l.get("rel") == "alternate":
                link = l.get("href") or ""
        if not link and vid:
            link = "https://www.youtube.com/watch?v=" + vid
        if not title or not link:
            continue
        if pub and (now - pub).total_seconds() > max_age_hours * 3600:
            continue
        desc = clean(e.findtext("media:group/media:description", namespaces=ns) or "")[:300]
        views = None
        st = e.find("media:group/media:community/media:statistics", ns)
        if st is not None:
            try:
                views = int(st.get("views") or 0)
            except Exception:
                views = None
        if ch["kind"] == "broadcast" and not AGRI_ANY.search(title):
            continue
        out.append({
            "title": title, "lead": desc, "url": link,
            "source": ch["name"] + " (YouTube)", "source_type": "youtube", "rank": 2,
            "published": pub.isoformat() if pub else None,
            "hint": None, "views": views, "video_id": vid,
        })
    return out


# ───────────────────────── 수집: korea.kr 공식 보도자료 ─────────────────────────
def parse_koreakr(page):
    out = []
    for m in re.finditer(r'<a href="/briefing/pressReleaseView\.do\?newsId=(\d+)[^"]*"[^>]*>(.*?)</a>', page, re.S):
        nid, body = m.group(1), m.group(2)
        t = re.search(r"<strong>(.*?)</strong>", body, re.S)
        ld = re.search(r'<span class="lead">(.*?)</span>', body, re.S)
        src = re.search(r'<span class="source">\s*<span>(.*?)</span>\s*<span>(.*?)</span>', body, re.S)
        title = clean(t.group(1) if t else "")
        if not title:
            continue
        lead = clean(ld.group(1) if ld else "")
        date = src.group(1).strip().replace(".", "-") if src else ""
        dept = clean(src.group(2) if src else "")
        out.append({
            "id": nid, "title": title, "lead": lead[:300],
            "url": "https://www.korea.kr/briefing/pressReleaseView.do?newsId=" + nid,
            "source": "정책브리핑" + ((" · " + dept) if dept else ""),
            "source_type": "official", "rank": 0, "published": parse_dt(date).isoformat() if date else None,
            "date": date, "hint": None,
        })
    return out


def fetch_koreakr(now, max_age_hours):
    out, seen_ids = [], set()
    for n in range(1, KOREA_KR_PAGES + 1):
        try:
            page = http_get("https://www.korea.kr/briefing/pressReleaseList.do?pageIndex=%d" % n, timeout=30) \
                .decode("utf-8", "ignore")
        except Exception as ex:
            log("  · korea.kr 실패 page %d → %s" % (n, ex))
            continue
        for it in parse_koreakr(page):
            if it["id"] in seen_ids:
                continue
            seen_ids.add(it["id"])
            if it.get("published"):
                pub = parse_dt(it["published"])
                if pub and (now - pub).total_seconds() > max_age_hours * 3600:
                    continue
            text = it["title"] + " " + it["lead"]
            if not (AGRI_ANY.search(text) or re.search(r"농림축산식품부|해양수산부|산림청|농촌진흥청|농림축산검역본부|국립수산과학원|국립농산물품질관리원|기상청", text)):
                continue
            it.pop("id", None)
            out.append(it)
        time.sleep(0.25)
    return out


# ───────────────────────── 분류·점수 ─────────────────────────
GENERIC_KW = {"정부", "발표", "시행", "개정", "강화", "완화", "대책", "수출", "수입", "가격", "피해", "지원", "신청", "접수",
              "마감", "연구", "관리", "품질", "확대", "축소", "국회", "예산", "법안", "제도", "정책", "사업", "공모", "선정",
              "시장", "생산", "소비", "유통", "위기", "전망", "현장", "지자체", "농협", "수협", "해양", "기상", "예보"}


def classify(title, extra, hint):
    scores = {}
    for cat in CAT_ORDER:
        kws = CATEGORIES[cat]["kw"]
        s = 0
        for kw in kws:
            if kw in title:
                s += 1 if kw in GENERIC_KW else 2
            elif kw in extra:
                s += 0.5 if kw in GENERIC_KW else 1
        scores[cat] = s
    if hint:
        scores[hint] = scores.get(hint, 0) + 2
    best = max(CAT_ORDER, key=lambda c: (scores[c], c == hint))
    if scores[best] <= 0:
        if hint:
            return hint, scores
        return None, scores
    # hint가 있고 신호가 비슷하면 hint 우선(검색 쿼리가 카테고리 지정)
    if hint and scores[hint] >= scores[best] - 1 and scores[hint] > 0:
        return hint, scores
    return best, scores


def score_item(it, cat, now, cat_scores):
    title = it["title"]
    extra = it.get("lead") or ""
    breakdown = {}
    matched = []
    for pillar, pats in PILLAR_PATTERNS:
        s = 0.0
        for rx, w in pats:
            hit_t = rx.findall(title)
            if hit_t:
                s += w
                matched += hit_t
            elif rx.search(extra):
                s += max(1.0, w * 0.5)
                matched += rx.findall(extra)[:1]
        if s:
            breakdown[pillar] = round(s, 1)
    pillar_total = sum(breakdown.values())

    recency = 0.0
    pub = parse_dt(it.get("published") or "") if it.get("published") else None
    age_h = None
    if pub:
        age_h = max(0.0, (now - pub).total_seconds() / 3600.0)
        if age_h <= 3:
            recency = 4.0
        elif age_h <= 12:
            recency = 3.0
        elif age_h <= 24:
            recency = 2.0
        elif age_h <= 48:
            recency = 1.0
    breakdown["최신"] = recency

    src_bonus = {"official": 2.0, "youtube": 1.0, "news": 1.0}.get(it.get("source_type"), 0.0)
    breakdown["출처"] = src_bonus

    views = it.get("views")
    vbonus = 0.0
    if views:
        if views >= 500000:
            vbonus = 4.0
        elif views >= 100000:
            vbonus = 3.0
        elif views >= 10000:
            vbonus = 2.0
        elif views >= 1000:
            vbonus = 1.0
    if vbonus:
        breakdown["화제"] = vbonus

    cat_bonus = min(3.0, max(0, cat_scores.get(cat, 0)) * 0.5)
    if cat_bonus:
        breakdown["분류일치"] = cat_bonus
    if cat == "global":
        breakdown["해외"] = 1.0

    total = round(pillar_total + recency + src_bonus + vbonus + cat_bonus + (1.0 if cat == "global" else 0.0), 1)
    urgent = bool(URGENT_RX.search(title))
    priority = "high" if (total >= 12 or (urgent and total >= 9)) else "normal"
    matched = list(dict.fromkeys(x for x in matched if x))
    return {
        "score": total,
        "breakdown": breakdown,
        "matched": matched[:8],
        "urgent": urgent,
        "priority": priority,
        "breaking": bool(urgent and total >= 10),
        "age_hours": round(age_h, 1) if age_h is not None else None,
    }


# ───────────────────────── 중복 제거 ─────────────────────────
STOPTOK = {"국내", "최대", "기준", "관련", "위해", "대한", "통해", "따른", "잇따라", "확인", "발표", "나와", "나온",
           "오늘", "내일", "올해", "내년", "지난", "이번", "모두", "가운데", "대비", "위한", "에서", "으로",
           "신청", "접수", "마감", "지원", "사업", "발생", "대책", "확대", "추진",
           "농촌진흥청", "농식품부", "농림축산식품부", "산림청", "해양수산부", "해수부", "농협", "수협", "정부"}
SUFFIXES = ("에서는", "으로는", "에서", "부터", "까지", "에게", "이라", "라고", "하고", "한다", "했다", "된다",
            "되는", "이다", "은", "는", "이", "가", "을", "를", "의", "에", "과", "와", "도", "로", "만", "서")
# 복합어 꼬리(회생절차→회생, 지원사업→지원 등)를 떼어 공통 어간을 잡는다
COMPOUND_TAILS = ("절차", "사업", "발생", "확산", "지원", "발표", "대책", "피해", "가격", "시세", "전망", "현황",
                  "문제", "논란", "위기", "경고", "우려", "추진", "검토", "확인", "강화", "마감", "접수", "선정",
                  "모집", "공모", "신청", "개시", "발표")
# 사건을 특정하는 고신호 키워드(날씨 현상처럼 흔한 말은 넣지 않는다)
EVENT_SIGNAL = {"회생", "회생절차", "법정관리", "부도", "파산", "구제역", "조류인플루엔자", "아프리카돼지열병",
                "asf", "럼피스킨", "고병원성", "살처분", "확진", "병해충", "적조", "고수온", "소나무재선충병",
                "재선충", "선충", "산불", "산사태", "급락", "폭락", "급등", "폭등", "수출금지", "수입금지"}
# 지원사업·공모를 특정하는 키워드 — 3개 이상 겹칠 때만 같은 건으로 본다
OFFER_SIGNAL = {"보조금", "지원금", "직불금", "직불제", "마감", "공모", "수매", "지원사업", "보조사업",
                "농정시책", "반값"}
HIGH_SIGNAL = EVENT_SIGNAL | OFFER_SIGNAL
SKIP_TITLE_PREFIX = re.compile(r"^\s*(?:\[[^\]]{1,20}\]\s*|【[^】]{1,20}】\s*)+")


def norm_title(s):
    s = html.unescape(s or "")
    s = SKIP_TITLE_PREFIX.sub("", s)
    s = re.sub(r"\s*[-–—|]\s*[^-–—|]{1,20}$", "", s)
    s = re.sub(r"[\W_]+", "", s, flags=re.UNICODE)
    return s.lower()


SYNONYMS = {"보조사업": "지원사업", "보조": "지원사업", "보조금": "지원금", "직불": "직불금", "보조사업자": "지원사업",
            "법정관리": "회생", "회생절차": "회생"}


def tokens(s):
    s = html.unescape(s or "").lower()
    words = re.findall(r"[가-힣]{2,}|[a-z]{2,}|\d+(?:\.\d+)?", s)
    out = set()
    for w in words:
        for suf in SUFFIXES:
            if w.endswith(suf) and len(w) - len(suf) >= 2:
                w = w[: -len(suf)]
                break
        if w not in STOPTOK:
            out.add(w)
        for tail in COMPOUND_TAILS:
            if w.endswith(tail) and len(w) - len(tail) >= 2:
                stem = w[: -len(tail)]
                if stem not in STOPTOK:
                    out.add(stem)
    # 같은 말을 하나로 바꿔(보조사업→지원사업) '보조'+'보조사업'+'지원사업' 중복 카운트를 막는다
    out = {SYNONYMS.get(t, t) for t in out}
    # '기업회생'처럼 붙어 있는 사건 키워드도 따로 잡는다(회생, 재선충 등)
    for kw in HIGH_SIGNAL:
        if len(kw) >= 2 and kw not in out and any(kw in t for t in out):
            out.add(kw)
    return out


def strong_tokens(toks):
    return {t for t in toks if len(t) >= 3 and not re.fullmatch(r"\d+(?:\.\d+)?", t)}


class DedupeIndex:
    def __init__(self, articles, queue):
        self.urls = set()
        self.titles = []          # (norm, raw)
        self.toks = []            # set
        self.ids = set()
        self.raw_queue = []
        for a in articles or []:
            if not isinstance(a, dict):
                continue
            title = a.get("title") or ""
            u = a.get("url") or ""
            if u:
                self.urls.add(self.canon_url(u))
            if title:
                self.titles.append((norm_title(title), title))
                self.toks.append(tokens(title))
        for q in queue or []:
            if not isinstance(q, dict):
                continue
            title = q.get("title") or ""
            u = q.get("url") or ""
            if q.get("id"):
                self.ids.add(q["id"])
            if u:
                self.urls.add(self.canon_url(u))
            if title:
                self.titles.append((norm_title(title), title))
                self.toks.append(tokens(title))
        self.raw_queue = queue or []

    @staticmethod
    def canon_url(u):
        u = (u or "").strip()
        try:
            p = urllib.parse.urlsplit(u)
            q = urllib.parse.parse_qsl(p.query)
            keep = [(k, v) for k, v in q if k in ("newsId", "idxno", "v", "id")]
            return urllib.parse.urlunsplit((p.scheme, p.netloc.lower(), p.path.rstrip("/"), urllib.parse.urlencode(keep), ""))
        except Exception:
            return u

    def check(self, title, url):
        nu = norm_title(title)
        if not nu:
            return "빈 제목", None
        cu = self.canon_url(url)
        if cu and cu in self.urls:
            return "URL 중복", None
        nt = tokens(title)
        strong = strong_tokens(nt)
        for i, (en, raw) in enumerate(self.titles):
            if nu == en:
                return "제목 일치", raw
            if len(nu) >= 10 and len(en) >= 8 and (nu in en or en in nu):
                return "제목 포함", raw
            ratio = difflib.SequenceMatcher(None, nu, en).ratio()
            if ratio >= 0.74:
                return ("제목 유사 %.2f" % ratio), raw
            et = self.toks[i]
            shared_all = nt & et
            if len(shared_all) < 2:
                continue
            # 어간이 원형에 포함되는 중복 카운트("보조"+"보조사업")는 하나로 접는다
            shared = set(shared_all)
            for x in list(shared):
                if any(x != y and y.startswith(x) for y in shared):
                    shared.discard(x)
            if len(shared) < 2:
                continue
            # 숫자만 있는 토큰(연도·금액)은 겹침 개수에서 제외 — 같은 숫자만으로 같은 기사가 되면 안 된다
            meaningful = {t for t in shared if not re.fullmatch(r"\d+(?:\.\d+)?", t)}
            ratio = len(shared) / max(1, min(len(nt), len(et)))
            ev = shared_all & EVENT_SIGNAL
            off = shared_all & OFFER_SIGNAL
            if len(meaningful) < 2:
                continue
            if ev:
                return ("같은 사건(사건키워드 %s)" % ", ".join(sorted(ev))), raw
            if off and len(shared) >= 3 and ratio >= 0.4:
                return ("같은 사업(공모키워드 %s)" % ", ".join(sorted(off))), raw
            if shared & (strong & strong_tokens(et)) and (ratio >= 0.5 or (len(shared) >= 3 and ratio >= 0.4)):
                return ("키워드 겹침 %d개" % len(shared)), raw
        return None, None

    def add(self, title, url, toks=None):
        self.urls.add(self.canon_url(url))
        self.titles.append((norm_title(title), title))
        self.toks.append(toks if toks is not None else tokens(title))


# ───────────────────────── 실행 ─────────────────────────
def load_articles(arg):
    if arg:
        if arg.startswith("http"):
            return json.loads(http_get(arg, timeout=30).decode("utf-8"))
        p = pathlib.Path(arg)
        if p.exists():
            return json.loads(p.read_text(encoding="utf-8"))
        log("articles 파일 없음: %s → 라이브 기사 목록 사용" % arg)
    local = ROOT / "data/articles.json"
    if local.exists() and not arg:
        try:
            return json.loads(local.read_text(encoding="utf-8"))
        except Exception:
            pass
    try:
        return json.loads(http_get(ARTICLES_URL, timeout=30).decode("utf-8"))
    except Exception as ex:
        log(" 기사 목록 읽기 실패: %s" % ex)
        return []


def load_queue(path):
    try:
        q = json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
        if isinstance(q, dict):
            return q
    except Exception:
        pass
    return {}


def gha_issue_create(title, body, label="hunter"):
    """gh CLI로 이슈 생성 → 이슈 URL 또는 None."""
    try:
        subprocess.run(["gh", "label", "create", label, "--repo", REPO, "--color", "b8860b",
                        "--description", "🏹 카테고리 정보 헌터 후보", "--force"],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=30)
    except Exception:
        pass
    body_file = None
    try:
        fd, body_file = tempfile.mkstemp(suffix=".md")
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(body)
        r = subprocess.run(["gh", "issue", "create", "--repo", REPO, "--title", title,
                            "--body-file", body_file, "--label", label],
                           capture_output=True, text=True, timeout=60)
        if r.returncode == 0:
            out = (r.stdout or "").strip().splitlines()
            return out[-1].strip() if out else "created"
        log("  · 이슈 생성 실패: %s" % (r.stderr or r.stdout or "").strip()[:200])
        return None
    except Exception as ex:
        log("  · 이슈 생성 예외: %s" % ex)
        return None
    finally:
        if body_file:
            try:
                os.unlink(body_file)
            except Exception:
                pass


def issue_body(it, now):
    bd = it.get("breakdown") or {}
    lines = [
        "## 🏹 정보 헌터 후보 — [%s] %s" % (it["category_name"], it["title"]),
        "",
        "- **카테고리**: %s (`%s`)" % (it["category_name"], it["category"]),
        "- **우선순위 점수**: **%s점** (%s)" % (it["score"], it["priority"]),
        "- **출처**: %s · %s" % (it["source"], it.get("published") or "시각 미상"),
        "- **원문 링크**: %s" % it["url"],
        "- **매칭 키워드**: %s" % (", ".join(it.get("matched") or []) or "—"),
        "- **점수 근거**: %s" % (", ".join("%s %+g" % (k, v) for k, v in bd.items()) or "—"),
        "- **요약**: %s" % (it.get("lead") or "—"),
        "",
        "### 데스크 검수 체크 (KAF뉴스 3대 기둥)",
        "- [ ] 팩트·근거·시기 확인 (원문·공식 발표 대조, 타사 보도 비교)",
        "- [ ] 농어민 손익·대안 제시 가능한지 확인",
        "- [ ] 기사화 → 티스토리·네이버 밴드 → 쇼츠(아이맥 클로드 지시문) 전개 여부 결정",
        "",
        "_🏹 카테고리 정보 헌터 자동 등록 · %s · `data/hunter_queue.json`_" % now.strftime("%Y-%m-%d %H:%M KST"),
    ]
    return "\n".join(lines)


def main(argv=None):
    ap = argparse.ArgumentParser(description="KAF뉴스 카테고리 자동 정보 헌터")
    ap.add_argument("--dry-run", action="store_true", help="수집·점수·중복제거만 출력 (파일 저장·이슈 없음)")
    ap.add_argument("--create-issues", action="store_true", help="고득점 신규 후보를 GitHub Issue로 등록")
    ap.add_argument("--out", default=str(ROOT / "data/hunter_queue.json"), help="hunter_queue.json 경로")
    ap.add_argument("--articles", default=None, help="기존 기사 목록 경로 또는 URL (기본 data/articles.json)")
    ap.add_argument("--max-age-hours", type=float, default=72, help="이 시간보다 오래된 항목 제외 (기본 72)")
    ap.add_argument("--per-category", type=int, default=5, help="카테고리별 저장 상위 후보 수 (기본 5)")
    ap.add_argument("--issue-min-score", type=float, default=10, help="이슈 등록 최소 점수 (기본 10)")
    ap.add_argument("--issue-max", type=int, default=6, help="회차당 최대 이슈 수 (기본 6)")
    ap.add_argument("--no-youtube", action="store_true", help="YouTube 피드 수집 생략")
    ap.add_argument("--no-gnews", action="store_true", help="Google News RSS 수집 생략")
    args = ap.parse_args(argv)

    now = dt.datetime.now(KST)
    out_path = pathlib.Path(args.out)
    queue = load_queue(out_path)
    old_pending = queue.get("pending", []) if isinstance(queue.get("pending"), list) else []
    old_seen = set(queue.get("seen", []) if isinstance(queue.get("seen"), list) else [])

    articles = load_articles(args.articles)
    log("🏹 KAF 카테고리 정보 헌터 — %s%s" % (now.strftime("%Y-%m-%d %H:%M KST"), "  [DRY-RUN]" if args.dry_run else ""))
    log("기존 기사 %d건 · 기존 대기열 %d건 · 기존 seen %d건" % (len(articles), len(old_pending), len(old_seen)))
    log("─" * 64)

    # 1) 수집
    items = []
    log("① 수집")
    if not args.no_gnews:
        for cat in CAT_ORDER:
            for q in CATEGORIES[cat]["queries"]:
                got = fetch_google_news(q, cat, now, args.max_age_hours)
                items.extend(got)
                log("  · Google News [%s] %r → %d건" % (CATEGORIES[cat]["name"], q, len(got)))
                time.sleep(1.2)
    for feed in AG_RSS:
        got = fetch_rss(feed, args.max_age_hours, now)
        items.extend(got)
        log("  · RSS %s → %d건" % (feed["name"], len(got)))
    if not args.no_youtube:
        for ch in YT_CHANNELS:
            got = fetch_youtube(ch, now, args.max_age_hours)
            items.extend(got)
            log("  · YouTube %s → %d건" % (ch["name"], len(got)))
    off = fetch_koreakr(now, args.max_age_hours)
    items.extend(off)
    log("  · korea.kr 공식 보도자료 → 농수산 %d건" % len(off))
    log("  → 원천 수집 합계 %d건" % len(items))
    # 같은 기사가 여러 원천에 있으면 공식 발표 → 언론 원문 RSS → 유튜브 → Google News 순으로 대표를 선점한다
    items.sort(key=lambda x: x.get("rank", 9))

    # 2) 분류·점수
    dedupe = DedupeIndex(articles, old_pending)
    per_cat_all = {c: 0 for c in CAT_ORDER}
    per_cat_dup = {c: 0 for c in CAT_ORDER}
    per_cat_new = {c: 0 for c in CAT_ORDER}
    duplicate_samples = []
    seen_in_run = set()
    processed_ids = []          # 중복으로 걸러진 것까지 seen에 남겨 다음 회차에 다시 올라오지 않게 한다
    candidates = []
    url_once = set()

    for it in items:
        title = (it.get("title") or "").strip()
        url = (it.get("url") or "").strip()
        if not title or not url:
            continue
        # 같은 회차 내 같은 URL은 한 번만
        cu = DedupeIndex.canon_url(url)
        if cu in url_once:
            continue
        url_once.add(cu)

        # 해외 단독 사건(정상 외교·해외 산사태 애도 등)은 해외농업 칼럼이 아니면 거른다
        if FOREIGN_RX.search(title) and not AGRI_TITLE_OK.search(title):
            continue

        cat, cscores = classify(title, (it.get("lead") or ""), it.get("hint"))
        if cat is None:
            continue
        if cscores.get(cat, 0) <= 0:
            continue
        per_cat_all[cat] += 1

        sc = score_item(it, cat, now, cscores)
        if sc["score"] <= 0:
            continue

        item_id = "h_" + hashlib.sha1((norm_title(title) or url).encode("utf-8")).hexdigest()[:10]
        processed_ids.append(item_id)

        # 중복 검사 (기존 기사·대기열·이번 회차)
        dup_reason, dup_of = dedupe.check(title, url)
        if dup_reason:
            per_cat_dup[cat] += 1
            if len(duplicate_samples) < 30:
                duplicate_samples.append((cat, title, dup_reason, dup_of))
            continue

        if item_id in old_seen or item_id in seen_in_run:
            per_cat_dup[cat] += 1
            continue
        seen_in_run.add(item_id)
        dedupe.add(title, url)

        pub = parse_dt(it.get("published") or "") if it.get("published") else None
        cand = {
            "id": item_id,
            "kind": "hunter",
            "category": cat,
            "category_name": CATEGORIES[cat]["name"],
            "cat": cat,  # kafnews_watch.json 호환
            "date": pub.strftime("%Y-%m-%d") if pub else now.strftime("%Y-%m-%d"),
            "breaking": sc["breaking"],
            "priority": sc["priority"],
            "score": sc["score"],
            "breakdown": sc["breakdown"],
            "matched": sc["matched"],
            "title": title,
            "lead": (it.get("lead") or "")[:240],
            "url": url,
            "source": it.get("source") or "",
            "source_type": it.get("source_type") or "news",
            "published": pub.strftime("%Y-%m-%d %H:%M") if pub else "",
            "views": it.get("views"),
            "found_at": now.strftime("%Y-%m-%d %H:%M"),
            "state": "queued",
        }
        candidates.append(cand)
        per_cat_new[cat] += 1

    candidates.sort(key=lambda x: (-x["score"], x["category"]))
    log("② 분류·점수·중복제거")
    log("  수집 분류 %d건 → 중복 제거 %d건 → 신규 후보 %d건" %
        (sum(per_cat_all.values()), sum(per_cat_dup.values()), len(candidates)))

    top_by_cat = {}
    for cat in CAT_ORDER:
        lst = [c for c in candidates if c["category"] == cat][: args.per_category]
        top_by_cat[cat] = lst

    log("③ 카테고리별 결과")
    for cat in CAT_ORDER:
        name = CATEGORIES[cat]["name"]
        lst = top_by_cat[cat]
        log("")
        log("[%s %s] 수집 %d건 · 중복제외 %d건 · 신규 %d건 · 상위 %d건" %
            (CATEGORIES[cat]["icon"], name, per_cat_all[cat], per_cat_dup[cat], per_cat_new[cat], len(lst)))
        if not lst:
            log("   (신규 후보 없음 — 다음 주기 재수집)")
        for i, c in enumerate(lst, 1):
            log("   %d. %4.1f점 [%s] %s" % (i, c["score"], c["priority"], c["title"]))
            log("      ↳ %s · %s · %s" % (c["source"], c["published"] or "시각미상", c["url"]))
            if c["matched"]:
                log("      ↳ 키워드: %s | 근거: %s" % (", ".join(c["matched"]),
                                                     ", ".join("%s %+g" % kv for kv in c["breakdown"].items())))

    if duplicate_samples:
        log("")
        log("④ 중복 제거 예시")
        for cat, title, reason, dup_of in duplicate_samples[:12]:
            log("   - [%s] %s → 제외(%s)%s" % (CATEGORIES[cat]["name"], title[:54], reason,
                                            (" ↔ 기존: " + dup_of[:34]) if dup_of else ""))

    # 3) 저장 (dry-run 아님)
    all_new = candidates
    pending_new = []
    issued_now = []
    if not args.dry_run:
        # 기존 pending: 72시간 이내 + 아직 유효한 항목 유지
        keep_old = []
        cutoff = now - dt.timedelta(hours=72)
        for p in old_pending:
            if not isinstance(p, dict):
                continue
            found = parse_dt(p.get("found_at") or p.get("date") or "")
            if found and found < cutoff and p.get("state") != "issued":
                continue
            keep_old.append(p)

        # 이슈 등록 대상: 이번 신규 + 기존 대기열 중 미등록(queued/issue_failed), 점수 기준 이상,
        # 카테고리당 최대 2건, 전체 issue_max건
        if args.create_issues:
            pool = {c["id"]: c for c in candidates}
            for p in keep_old:
                if isinstance(p, dict) and p.get("state") in ("queued", "issue_failed") \
                        and (p.get("score") or 0) >= args.issue_min_score:
                    pool.setdefault(p["id"], p)
            eligible = sorted(pool.values(), key=lambda x: -(x.get("score") or 0))
            per_cat_issued = {}
            for c in eligible:
                if len(issued_now) >= args.issue_max:
                    break
                if per_cat_issued.get(c["category"], 0) >= 2:
                    continue
                if not shutil_which("gh"):
                    log("  · gh 없음 → 이슈 등록 건너뜀")
                    break
                title = "🏹 [헌터/%s] %s" % (c["category_name"], c["title"][:90])
                url = gha_issue_create(title, issue_body(c, now))
                if url:
                    c["state"] = "issued"
                    c["issue_url"] = url
                    c["issued_at"] = now.strftime("%Y-%m-%d %H:%M")
                    per_cat_issued[c["category"]] = per_cat_issued.get(c["category"], 0) + 1
                    issued_now.append(c)
                    log("  · 이슈 등록: %s → %s" % (title[:60], url))
                else:
                    c["state"] = "issue_failed"
                    c["issue_attempted"] = now.strftime("%Y-%m-%d %H:%M")
                    log("  · 이슈 등록 실패(다음 주기 재시도): %s" % title[:60])

        # 신규 후보 저장: 카테고리별 상위 per_category건 (이슈 등록분 포함)
        saved_pending = []
        for cat in CAT_ORDER:
            saved_pending.extend(top_by_cat[cat])
        # 이슈 등록된 것도 candidates 객체와 같은 dict이므로 state 반영됨
        old_ids = {p.get("id") for p in keep_old}
        pending_new = keep_old + [c for c in saved_pending if c["id"] not in old_ids]
        pending_new.sort(key=lambda x: (-(x.get("score") or 0), x.get("found_at", "")))

        seen_list = list(old_seen) + processed_ids + [c["id"] for c in candidates]
        # 순서 보존 중복 제거 후 최근 8000개
        seen_list = list(dict.fromkeys(seen_list))[-8000:]

        categories_summary = {}
        for cat in CAT_ORDER:
            plist = sorted([p for p in pending_new if p.get("category") == cat],
                           key=lambda x: -(x.get("score") or 0))[: args.per_category]
            categories_summary[cat] = {
                "name": CATEGORIES[cat]["name"],
                "collected": per_cat_all[cat],
                "duplicates": per_cat_dup[cat],
                "new": per_cat_new[cat],
                "top": [{"id": c["id"], "title": c["title"], "score": c["score"], "source": c["source"],
                         "url": c["url"], "published": c.get("published"), "state": c.get("state")}
                        for c in plist],
            }

        out = {
            "format": "kafnews-hunter-queue-v1",
            "updated": now.strftime("%Y-%m-%d %H:%M KST"),
            "stats": {"collected": sum(per_cat_all.values()), "duplicates": sum(per_cat_dup.values()),
                      "new": len(candidates), "pending": len(pending_new), "issued_this_run": len(issued_now)},
            "categories": categories_summary,
            "pending": pending_new,
            "seen": seen_list,
        }
        out_path.parent.mkdir(parents=True, exist_ok=True)
        tmp = out_path.with_suffix(out_path.suffix + ".tmp")
        tmp.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
        os.replace(tmp, out_path)
        log("")
        log("💾 저장: %s (pending %d건, 이번 이슈 %d건)" % (out_path, len(pending_new), len(issued_now)))
    else:
        log("")
        log("🧪 DRY-RUN — 파일 저장·이슈 등록 없음. (실제 실행: --create-issues)")

    return 0


def shutil_which(cmd):
    from shutil import which
    return which(cmd)


if __name__ == "__main__":
    sys.exit(main())
