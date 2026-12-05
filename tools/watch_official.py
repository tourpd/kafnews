#!/usr/bin/env python3
"""KAF 속보 감시 — 깃허브 액션(.github/workflows/watch.yml)에서 10분마다 돈다.
정부 공식 보도자료(정책브리핑 korea.kr 보도자료 목록, 공공누리)를 읽어
농업·축산·수산·산림·재난 관련 새 발표를 data/watch.json 의 queue 에 넣는다.
기사 쓰기·알림·영상 대본은 매시간 도는 Claude 예약 작업이 queue 를 보고 처리한다.
(YTN 등 언론사 사이트는 자동 수집·AI 활용을 금지하므로 긁지 않는다. 속보의 원천인 정부 발표를 직접 본다.)
"""
import html, json, pathlib, re, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
LIST = "https://www.korea.kr/briefing/pressReleaseList.do?pageIndex=%d"
UA = {"User-Agent": "Mozilla/5.0 (compatible; KAFNewsWatch/1.0; +https://kafnews.co.kr)"}

AGRI = re.compile(r"농업|농식품|농축산|농가|농민|농촌|농작물|농산물|축산|가축|한우|돼지|양돈|닭|산란계|계란|젖소|낙농|오리|"
                  r"구제역|조류인플루엔자|고병원성|AI 발생|아프리카돼지열병|ASF|럼피스킨|방역|살처분|"
                  r"수산|어업|어민|어가|어선|양식|수산물|김 양식|굴|전복|광어|적조|고수온|저수온|해파리|"
                  r"산림|산불|임업|병해충|과수|과원|화상병|쌀|벼|비료|농약|직불|재해보험|농협|수협|산림조합|"
                  r"한파|대설|폭설|냉해|서리|저온|태풍|호우|폭염|가뭄|우박|강풍|풍랑")
DEPT = re.compile(r"농림축산식품부|해양수산부|산림청|농촌진흥청|농림축산검역본부|국립수산과학원|국립농산물품질관리원|기상청")
URGENT = re.compile(r"긴급|발생|확진|의심|특보|경보|주의보|비상|위기경보|이동중지|일시이동중지|스탠드스틸|피해|대피|확산|금지|중단")
DISASTER = re.compile(r"지진|대형 산불|산불 확산|재난|붕괴|대피령|해일|쓰나미")


def clean(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


def fetch(n):
    req = urllib.request.Request(LIST % n, headers=UA)
    return urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "ignore")


def parse(page):
    out = []
    for m in re.finditer(r'<a href="(/briefing/pressReleaseView\.do\?newsId=(\d+))[^"]*">(.*?)</a>', page, re.S):
        body = m.group(3)
        t = re.search(r"<strong>(.*?)</strong>", body, re.S)
        ld = re.search(r'<span class="lead">(.*?)</span>', body, re.S)
        title, lead = clean(t.group(1) if t else ""), clean(ld.group(1) if ld else "")
        tail = clean(body[ld.end():] if ld else "")
        if title:
            out.append({"id": m.group(2), "title": title, "lead": lead[:400], "meta": tail[:80],
                        "url": "https://www.korea.kr/briefing/pressReleaseView.do?newsId=" + m.group(2)})
    return out


def body_of(it):
    """보도자료 첨부 PDF 원문 글자를 꺼낸다(기사 사실 확인용)."""
    try:
        req = urllib.request.Request(it["url"], headers=UA)
        v = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "ignore")
        it["kogl1"] = "유형1" in v or "제1유형" in v
        for m in re.finditer(r'href="(/common/download\.do\?fileId=\d+&amp;tblKey=\w+)"[^>]*>(.*?)</a>', v, re.S):
            name = clean(m.group(2))
            if name.lower().endswith(".pdf"):
                it["file"] = name
                raw = urllib.request.urlopen(urllib.request.Request(
                    "https://www.korea.kr" + html.unescape(m.group(1)), headers=UA), timeout=60).read()
                import io
                from pypdf import PdfReader
                text = "\n".join((pg.extract_text() or "") for pg in PdfReader(io.BytesIO(raw)).pages[:6])
                it["body"] = re.sub(r"[ \t]+", " ", text)[:7000]
                return
    except Exception as ex:
        print("원문 읽기 실패", it["id"], ex)


def level(it):
    text = it["title"] + " " + it["lead"][:250]
    agri = bool(AGRI.search(it["title"])) or bool(DEPT.search(it["lead"][:60] + " " + it["meta"]))
    if DISASTER.search(text):
        return "urgent"
    if agri and URGENT.search(it["title"]):
        return "urgent"
    if agri:
        return "agri"
    return None


def main():
    path = ROOT / "data/watch.json"
    st = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"seen": [], "queue": [], "done": []}
    seen = set(st["seen"])
    first = not st["seen"]
    new = []
    for n in (1, 2, 3):
        try:
            items = parse(fetch(n))
        except Exception as ex:
            print("목록 읽기 실패 %d: %s" % (n, ex))
            continue
        for it in items:
            if it["id"] in seen:
                continue
            seen.add(it["id"])
            st["seen"].append(it["id"])
            lv = level(it)
            if lv and first:
                print("기준(처음) — 해당 발표:", lv, it["title"][:60])
            if lv and not first:  # 처음 돌 때는 지난 자료를 쌓지 않고 기준만 잡는다
                it["level"] = lv
                it["found"] = time.strftime("%Y-%m-%d %H:%M", time.gmtime(time.time() + 9 * 3600))
                body_of(it)
                new.append(it)
        time.sleep(2)
    st["queue"] = (new + st.get("queue", []))[:40]
    st["seen"] = st["seen"][-1500:]
    path.write_text(json.dumps(st, ensure_ascii=False, indent=0), encoding="utf-8")
    print("속보 감시: 새 관련 발표 %d건 %s" % (len(new), [(x["level"], x["title"][:30]) for x in new]))


if __name__ == "__main__":
    main()
