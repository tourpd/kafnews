#!/usr/bin/env python3
"""YTN 속보 감시 — 깃허브 액션(.github/workflows/breaking.yml)에서 10분마다 돈다. 토큰·비용 없음.
1) YTN 속보를 구글 뉴스 RSS(YTN 한정 검색)로 읽는다.
2) '[속보]'·특보 같은 중요한 것, 그리고 농업·축산·수산·산림 관련 소식만 고른다.
3) data/breaking.json 에 넣는다(감시 목록). 사이트 '속보' 띠에는 YTN 제목·링크를 올리지 않고,
   'KAF 속보 기사화' 작업이 공문으로 확인해 다시 쓴 KAF뉴스 기사(article 이 붙은 항목)만 우리 기사로 연결해 띄운다.
4) 새로 잡힌 것은 /tmp/new_alerts.md 로 써서 액션이 깃허브 알림(대표님 메일·앱)을 보낸다.
농수산 관련(agri=true)은 'KAF 속보 기사화' 예약 작업이 공문으로 확인해 KAF뉴스 기사와 쇼츠 대본으로 만든다.
"""
import datetime as dt, email.utils, hashlib, html, json, pathlib, re, urllib.parse, urllib.request
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
PATH = ROOT / "data/breaking.json"
KST = dt.timezone(dt.timedelta(hours=9))
AGRI = re.compile(r"농업|농가|농민|농작물|농산물|농식품|농촌|농협|농어|작물|벼|쌀|과수|채소|하우스|비닐하우스|비료|농약|병해충|"
                  r"축산|가축|한우|돼지|양돈|닭|산란계|오리|젖소|구제역|조류인플루엔자|AI 발생|고병원성|ASF|아프리카돼지열병|럼피스킨|"
                  r"수산|어업|어민|어선|양식|어촌|적조|고수온|해파리|수협|"
                  r"산림|산불|임업|산사태|"
                  r"한파|폭설|대설|서리|냉해|우박|태풍|호우|폭우|가뭄|폭염|강풍|풍랑|"
                  r"농림축산식품부|농식품부|해양수산부|해수부|농촌진흥청|산림청|검역본부")
BIG = re.compile(r"\[속보\]|\[긴급\]|특보|경보|재난문자|대피")
QUERIES = [
    "site:ytn.co.kr 속보 when:6h",
    "site:ytn.co.kr (농업 OR 농가 OR 축산 OR 가축 OR 수산 OR 어민 OR 양식 OR 산불 OR 한파 OR 대설 OR 구제역 OR 조류인플루엔자) when:6h",
]


def fetch(q):
    url = "https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": q, "hl": "ko", "gl": "KR", "ceid": "KR:ko"})
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (KAFNews watcher)"})
    root = ET.fromstring(urllib.request.urlopen(req, timeout=30).read())
    for it in root.iter("item"):
        src = it.find("source")
        if src is None or "YTN" not in (src.text or ""):
            continue
        title = html.unescape(it.findtext("title") or "")
        title = re.sub(r"\s*-\s*YTN\s*$", "", title).strip()
        try:
            when = email.utils.parsedate_to_datetime(it.findtext("pubDate")).astimezone(KST)
        except Exception:
            continue
        yield {"title": title, "url": it.findtext("link") or "", "time": when.strftime("%Y-%m-%d %H:%M")}


def main():
    now = dt.datetime.now(KST)
    try:
        items = json.loads(PATH.read_text(encoding="utf-8"))
    except Exception:
        items = []
    seen = {x["id"] for x in items}
    titles = {re.sub(r"\W", "", x["title"]) for x in items}
    new = []
    for q in QUERIES:
        try:
            got = list(fetch(q))
        except Exception as ex:
            print("읽기 실패:", q, ex)
            continue
        for x in got:
            t = dt.datetime.strptime(x["time"], "%Y-%m-%d %H:%M").replace(tzinfo=KST)
            if now - t > dt.timedelta(hours=3):
                continue
            agri, big = bool(AGRI.search(x["title"])), bool(BIG.search(x["title"]))
            if not (agri or big):
                continue
            key = re.sub(r"\W", "", x["title"])
            x["id"] = hashlib.sha1(key.encode()).hexdigest()[:10]
            if x["id"] in seen or key in titles:
                continue
            x.update(agri=agri, big=big, src="YTN", status="new" if agri else "ticker")
            items.insert(0, x)
            seen.add(x["id"]); titles.add(key)
            new.append(x)
    # 24시간 지난 것은 띠에서 내리고, 최근 60건만 보관
    for x in items:
        t = dt.datetime.strptime(x["time"], "%Y-%m-%d %H:%M").replace(tzinfo=KST)
        x["live"] = now - t < dt.timedelta(hours=24)
    items = sorted(items, key=lambda x: x["time"], reverse=True)[:60]
    PATH.write_text("[\n" + ",\n".join(json.dumps(x, ensure_ascii=False) for x in items) + "\n]\n", encoding="utf-8")
    if new:
        agri = [x for x in new if x["agri"]]
        head = ("🌾 농수산 속보 %d건" % len(agri)) if agri else ("속보 %d건" % len(new))
        lines = ["%s — KAF뉴스 속보 띠에 올렸습니다." % head, ""]
        for x in sorted(new, key=lambda x: not x["agri"]):
            lines.append("- %s[%s] %s  \n  %s" % ("**[농수산]** " if x["agri"] else "", x["time"][11:], x["title"], x["url"]))
        if agri:
            lines += ["", "농수산 관련은 'KAF 속보 기사화' 작업이 공문으로 확인해 기사·쇼츠 대본으로 만듭니다."]
        lines += ["", "@tourpd"]
        pathlib.Path("/tmp/new_alerts.md").write_text("\n".join(lines), encoding="utf-8")
        pathlib.Path("/tmp/new_title.txt").write_text(head + " — " + new[0]["title"][:60], encoding="utf-8")
    print("속보 감시: 새 %d건 (농수산 %d)" % (len(new), sum(x["agri"] for x in new)))


if __name__ == "__main__":
    main()
