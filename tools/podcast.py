#!/usr/bin/env python3
"""KAF 라디오 팟캐스트 — 회차 장부(data/podcasts.json)와 RSS(podcast.xml)를 다룬다.

  python3 tools/podcast.py build                      # 장부 → podcast.xml (사이트는 이 파일을 읽는다)
  python3 tools/podcast.py add --id 20261216 \
        --title "..." --summary "..." \
        --file audio/podcast_20261216.mp3 \
        --items "제목1|/a/20261216-54.html;제목2|/a/20261216-53.html" \
        --slot am --hosts "한지원,김도현" [--duration 07:32]
  python3 tools/podcast.py list

회차 하나는 data/podcasts.json 에 이렇게 들어간다.
  {"id":"20261216","date":"2026-12-16","slot":"am","title":"...","summary":"...",
   "file":"audio/podcast_20261216.mp3","seconds":452,"bytes":7234567,
   "hosts":["한지원","김도현"],"items":[{"title":"...","link":"/a/20261216-54.html"}]}
file 이 없거나 그 파일이 저장소에 없으면 '음성 준비 중' 회차로 남고 RSS 에는 들어가지 않는다
(애플·스포티파이는 enclosure 없는 항목을 거부한다).
"""
import argparse, datetime, json, pathlib, re, subprocess, sys
from email.utils import format_datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://kafnews.co.kr"
KST = datetime.timezone(datetime.timedelta(hours=9))
DATA = ROOT / "data/podcasts.json"
FEED = ROOT / "podcast.xml"
TITLE = "KAF 라디오 — 오늘의 농수산 뉴스"
SUMMARY = ("농민·축산인·어민이 작업 중·운전 중에 귀로 듣는 KAF 라디오. "
           "매일 아침·저녁 7분 뉴스에, 매주 수요일 30분 분야별 종합판이 함께 올라옵니다. "
           "한국농수산TV KAF뉴스가 농정·재해·병해충·농기계·지원금 소식을 "
           "한지원 앵커와 김도현 기자가 대담으로 정리합니다.")
EMAIL = "tourpd70@gmail.com"


def esc(s):
    return (str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            .replace('"', "&quot;"))


def load():
    try:
        v = json.loads(DATA.read_text(encoding="utf-8"))
        return v if isinstance(v, list) else []
    except Exception:
        return []


def save(eps):
    eps.sort(key=lambda e: (e.get("date", ""), e.get("slot", "")), reverse=True)
    DATA.write_text("[\n" + ",\n".join(json.dumps(x, ensure_ascii=False) for x in eps) + "\n]\n",
                    encoding="utf-8")


def mmss(sec):
    sec = int(round(float(sec or 0)))
    if sec >= 3600:
        return "%d:%02d:%02d" % (sec // 3600, sec % 3600 // 60, sec % 60)
    return "%02d:%02d" % (sec // 60, sec % 60)


def probe(path):
    """(초, 바이트). ffprobe 가 없으면 (None, 크기)"""
    sec = None
    try:
        r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                            "-of", "default=nw=1:nk=1", str(path)],
                           capture_output=True, text=True, timeout=30)
        sec = round(float(r.stdout.strip()), 1)
    except Exception:
        pass
    return sec, path.stat().st_size


def ready(e):
    f = e.get("file")
    return bool(f) and (ROOT / f).exists()


def home_cover(name):
    """홈 ON AIR 배너가 쓰는 600x600 img/<name> — img/podcast 원본에서 없거나 낡았을 때만 만든다."""
    if not name:
        return
    src = ROOT / "img/podcast" / name
    dst = ROOT / "img" / name
    if not src.exists():
        print("회차 표지 원본이 없습니다: img/podcast/%s" % name, file=sys.stderr)
        return
    if dst.exists() and dst.stat().st_mtime >= src.stat().st_mtime:
        return
    try:
        from PIL import Image
        im = Image.open(src).convert("RGB").resize((600, 600), Image.LANCZOS)
        dst.parent.mkdir(parents=True, exist_ok=True)
        im.save(dst, "JPEG", quality=90, optimize=True)
        print("홈 표지 600x600 생성: img/%s" % name)
    except Exception as exc:
        print("홈 표지 만들기 실패: %s (%s)" % (name, exc), file=sys.stderr)


def build():
    eps = [e for e in load() if ready(e)]
    eps.sort(key=lambda e: e.get("date", ""), reverse=True)
    for e in eps:
        home_cover(e.get("image"))
    items = []
    for e in eps:
        p = ROOT / e["file"]
        url = "%s/%s" % (SITE, e["file"])
        y, m, d = map(int, e["date"].split("-"))
        hour = {"am": 6, "pm": 17, "lecture": 12}.get(e.get("slot", "am"), 17)
        pub = datetime.datetime(y, m, d, hour, 0, tzinfo=KST)
        body = "<p>%s</p>" % esc(e.get("summary", ""))
        if e.get("kind") == "lecture":
            body = ("<p><b>[농사강의]</b> 시기별·작물별 농사 강의 — 실제 농사 시기보다 두 주 먼저. "
                    "자료: 안이영 소장(한국농업기술컨설팅)·코리아아그로TV 강의 정리</p>" + body)
        lis = "".join('<li><a href="%s%s">%s</a></li>' % (SITE, i.get("link", ""), esc(i.get("title", "")))
                      for i in e.get("items", []) if i.get("title"))
        if lis:
            body += "<p><b>오늘 다룬 꼭지</b></p><ul>%s</ul>" % lis
        guid = ("kaf-lecture-%s" % e["id"]) if e.get("kind") == "lecture" \
            else ("kaf-radio-%s-%s" % (e["id"], e.get("slot", "am")))
        hosts = e.get("hosts") or ["한지원", "김도현"]
        body += "<p>진행 %s · 한국농수산TV KAF뉴스</p>" % " · ".join(esc(h) for h in hosts)
        # itunes:episode 는 값이 있을 때만 (빈 태그는 Apple 검증 오류)
        ep_tag = ("<itunes:episode>%s</itunes:episode>" % esc(e["episode"])) if e.get("episode") not in (None, "") else ""
        # 회차별 주제 썸네일(정사각 1400x1400 → img/podcast/) — 애플·스포티파이가 회차 그림으로 쓴다
        img_tag = ('<itunes:image href="%s/img/podcast/%s"/>' % (SITE, esc(e["image"]))) if e.get("image") else ""
        items.append(
            "<item>"
            "<title>%s</title>"
            '<itunes:title>%s</itunes:title>'
            "<description><![CDATA[%s]]></description>"
            "<link>%s/#podcast</link>"
            '<guid isPermaLink="false">%s</guid>'
            "<pubDate>%s</pubDate>"
            '<enclosure url="%s" length="%d" type="audio/mpeg"/>'
            "<itunes:duration>%s</itunes:duration>"
            "%s"
            "%s"
            "<itunes:explicit>false</itunes:explicit>"
            "<itunes:summary><![CDATA[%s]]></itunes:summary>"
            "</item>\n"
            % (esc(e.get("title", "")), esc(e.get("title", "")), body, SITE,
               esc(guid), format_datetime(pub),
               esc(url), p.stat().st_size, mmss(e.get("seconds")),
               img_tag, ep_tag, esc(e.get("summary", ""))))
    now = datetime.datetime.now(KST)
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" '
        'xmlns:content="http://purl.org/rss/1.0/modules/content/" '
        'xmlns:atom="http://www.w3.org/2005/Atom">\n<channel>\n'
        "<title>%s</title>\n"
        "<link>%s/</link>\n"
        '<atom:link href="%s/podcast.xml" rel="self" type="application/rss+xml"/>\n'
        "<description>%s</description>\n"
        "<language>ko</language>\n"
        "<copyright>© 2026 한국농수산TV KAF뉴스</copyright>\n"
        "<lastBuildDate>%s</lastBuildDate>\n"
        "<itunes:author>한국농수산TV KAF뉴스</itunes:author>\n"
        "<itunes:summary>%s</itunes:summary>\n"
        "<itunes:owner><itunes:name>KAF뉴스</itunes:name><itunes:email>%s</itunes:email></itunes:owner>\n"
        '<itunes:image href="%s/img/podcast_cover.jpg"/>\n'
        '<itunes:category text="News"/>\n'
        '<itunes:category text="Business"/>\n'
        "<itunes:explicit>false</itunes:explicit>\n"
        "<itunes:type>episodic</itunes:type>\n"
        "%s</channel>\n</rss>\n"
        % (esc(TITLE), SITE, SITE, esc(SUMMARY), format_datetime(now), esc(SUMMARY), EMAIL,
           SITE, "".join(items)))
    FEED.write_text(xml, encoding="utf-8")
    print("podcast.xml — 회차 %d개 (장부 %d개)" % (len(eps), len(load())))
    return len(eps)


def add(a):
    eps = load()
    p = ROOT / a.file if a.file else None
    if a.file and p and not p.exists():
        sys.exit("파일이 없습니다: %s — MP3를 먼저 저장소에 넣으십시오." % a.file)
    sec, size = (probe(p) if p else (None, 0))
    if a.duration:  # 07:32 형태 우선
        t = [int(x) for x in a.duration.split(":")]
        sec = t[0] * 60 + t[1] if len(t) == 2 else t[0] * 3600 + t[1] * 60 + t[2]
    items = []
    for part in (a.items or "").split(";"):
        if "|" in part:
            t, l = part.split("|", 1)
            items.append({"title": t.strip(), "link": l.strip()})
    e = next((x for x in eps if x.get("id") == a.id), None) or {"id": a.id}
    e.update({"date": a.date or e.get("date") or "%s-%s-%s" % (a.id[:4], a.id[4:6], a.id[6:8]),
              "slot": a.slot or e.get("slot", "am"), "title": a.title or e.get("title", ""),
              "summary": a.summary or e.get("summary", "")})
    if a.file:
        e["file"] = a.file
    if sec:
        e["seconds"] = sec
    if size:
        e["bytes"] = size
    if a.hosts:
        e["hosts"] = [h.strip() for h in a.hosts.split(",")]
    if items:
        e["items"] = items
    if a.kind:
        e["kind"] = a.kind
    if a.image:
        e["image"] = a.image
    if a.script_file:
        e["script"] = [l.rstrip() for l in pathlib.Path(a.script_file).read_text(encoding="utf-8").splitlines()]
    if e.get("title") and e.get("id") not in [x.get("id") for x in eps]:
        eps.append(e)
    elif e.get("title"):
        eps = [x if x.get("id") != e["id"] else e for x in eps]
    save(eps)
    print("장부 저장: %s (%s, %s)" % (e["id"], e.get("title", ""), mmss(e.get("seconds"))))
    build()


def main():
    ap = argparse.ArgumentParser(description="KAF 라디오 팟캐스트 장부·RSS 도구")
    sub = ap.add_subparsers(dest="cmd")
    sub.add_parser("build")
    sub.add_parser("list")
    p = sub.add_parser("add")
    p.add_argument("--id", required=True, help="YYYYMMDD")
    p.add_argument("--date")
    p.add_argument("--slot", choices=["am", "pm", "lecture"], default="am")
    p.add_argument("--kind", help="lecture 이면 [농사강의]로 표시")
    p.add_argument("--script-file", help="대본 파일(사이트 '대본 보기'에 그대로 올라간다)")
    p.add_argument("--title")
    p.add_argument("--summary")
    p.add_argument("--file", help="예: audio/podcast_20261216.mp3")
    p.add_argument("--duration", help="07:32")
    p.add_argument("--hosts", default="한지원,김도현")
    p.add_argument("--items", help='제목|/a/20261216-54.html;제목2|/a/...')
    p.add_argument("--image", help="회차 주제 썸네일 파일명(img/podcast/ 아래, 1400x1400 정사각) 예: ep_20261217_mureung.jpg")
    a = ap.parse_args()
    if a.cmd == "add":
        add(a)
    elif a.cmd == "list":
        for e in load():
            print(e.get("id"), e.get("slot"), "음성" if ready(e) else "준비중",
                  mmss(e.get("seconds")), e.get("title", ""))
    else:
        build()


if __name__ == "__main__":
    main()
