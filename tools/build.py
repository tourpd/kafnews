#!/usr/bin/env python3
"""KAF뉴스 발행 도구.
data/articles.json 을 읽어 검색·공유용 파일을 만든다.
  a/<id>.html  기사별 고정 주소(제목·요약·미리보기 그림 포함)
  index.html   머리 정보와 최신 기사 목록(검색 로봇용)
  sitemap.xml, rss.xml, robots.txt
기사를 넣거나 고친 뒤 반드시 한 번 돌린다:  python3 tools/build.py
"""
import json, re, html, datetime, pathlib, sys
from email.utils import format_datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://kafnews.co.kr"
NAME = "KAF뉴스"
DESC = "농민·축산인·어민에게 필요한 농정, 지원사업, 날씨·재해, 재배기술 소식을 전하는 농수산 전문 인터넷신문"
CATS = {"policy": "농정·정책", "support": "지원사업", "weather": "날씨·재해", "livestock": "축산",
        "fishery": "수산·어촌", "forest": "산림", "tech": "재배기술", "machine": "농자재·농기계", "notice": "알림"}
KST = datetime.timezone(datetime.timedelta(hours=9))
e = lambda s: html.escape(str(s), quote=True)


def region(text, tag, new):
    pat = re.compile(r"<!--%s-->.*?<!--/%s-->" % (tag, tag), re.S)
    if not pat.search(text):
        sys.exit("index.html 에 <!--%s--> 표시가 없습니다" % tag)
    return pat.sub(lambda m: "<!--%s-->%s<!--/%s-->" % (tag, new, tag), text, count=1)


def head(title, desc, url, image, extra=""):
    return ("<title>%s</title>\n<base href=\"/\">\n"
            "<meta name=\"description\" content=\"%s\">\n"
            "<link rel=\"canonical\" href=\"%s\">\n"
            "<link rel=\"alternate\" type=\"application/rss+xml\" title=\"%s\" href=\"%s/rss.xml\">\n"
            "<link rel=\"alternate\" type=\"application/rss+xml\" title=\"KAF 라디오 팟캐스트\" href=\"%s/podcast.xml\">\n"
            "<meta property=\"og:site_name\" content=\"%s\">\n<meta property=\"og:locale\" content=\"ko_KR\">\n"
            "<meta property=\"og:title\" content=\"%s\">\n<meta property=\"og:description\" content=\"%s\">\n"
            "<meta property=\"og:url\" content=\"%s\">\n<meta property=\"og:image\" content=\"%s\">\n"
            "<meta name=\"twitter:card\" content=\"summary_large_image\">\n%s"
            % (e(title), e(desc), e(url), NAME, SITE, SITE, NAME, e(title), e(desc), e(url), e(image), extra))


def when(a):
    y, m, d = map(int, a["date"].split("-"))
    return datetime.datetime(y, m, d, 6, 0, tzinfo=KST)


def body_html(a):
    """본문: 글 문단은 <p>, {"img":..., "cap":...} 항목은 본문 그림 <figure>로 그린다."""
    out = []
    for p in a.get("body", []):
        if isinstance(p, str):
            out.append("<p>%s</p>" % e(p))
        elif isinstance(p, dict) and p.get("img"):
            out.append("<figure class=\"bfig\"><img src=\"%s\" alt=\"%s\" loading=\"lazy\">%s</figure>"
                       % (e(p["img"]), e(p.get("alt") or p.get("cap") or ""),
                          ("<figcaption>%s</figcaption>" % e(p["cap"])) if p.get("cap") else ""))
    return "".join(out)


DEFAULT_RULES = [  # 사진 없는 기사에 넣을 분야별 기본 사진(제미나이로 만든 그림). 숫자 카드는 기사 사진으로 쓰지 않는다(대표 규칙 2026-12-05)
    ("weather", r"비|호우|폭우|장마|태풍|강수|침수", "weather-rain"),
]


def fill_default_photos(arts):
    """img/p 사진이 없는 기사에 분야별 기본 사진을 넣고 articles.json 에 적어 둔다."""
    import re, shutil
    changed = False
    for a in arts:
        if a.get("cat") == "notice":
            continue
        f = ROOT / "img/p" / (a["id"] + ".jpg")
        if f.exists():
            continue
        key = a.get("cat", "")
        text = a.get("title", "") + " " + a.get("lead", "")
        for cat, pat, k in DEFAULT_RULES:
            if cat == key and re.search(pat, text):
                key = k
                break
        src = ROOT / "img/d" / (key + ".jpg")
        if not src.exists():
            src = ROOT / "img/d" / "policy.jpg"
        f.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, f)
        a["photo"] = {"file": "img/p/%s.jpg" % a["id"], "credit": "KAF뉴스 자료 이미지(AI 생성)", "title": "default-" + key, "default": True}
        changed = True
        print("기본 사진 넣음 %s ← %s" % (a["id"], src.name))
    return changed


def main():
    try:  # 영상·사진 없는 기사에 넣을 그림
        import subprocess
        r = subprocess.run([sys.executable, str(ROOT / "tools/cards.py")], capture_output=True, text=True, timeout=300)
        print((r.stdout or r.stderr).strip()[-200:])
    except Exception as ex:
        print("기사 그림 건너뜀: %s" % ex)
    arts = json.loads((ROOT / "data/articles.json").read_text(encoding="utf-8"))
    if fill_default_photos(arts):
        (ROOT / "data/articles.json").write_text("[\n" + ",\n".join(json.dumps(x, ensure_ascii=False) for x in arts) + "\n]\n", encoding="utf-8")
    arts.sort(key=lambda a: (a["date"], a["id"]), reverse=True)
    tpl = (ROOT / "index.html").read_text(encoding="utf-8")
    out = ROOT / "a"
    out.mkdir(exist_ok=True)
    keep = set()
    for a in arts:
        url = "%s/a/%s.html" % (SITE, a["id"])
        pho = a.get("photo") if isinstance(a.get("photo"), dict) and (ROOT / "img/p" / (a["id"] + ".jpg")).exists() else None
        img = ("https://i.ytimg.com/vi/%s/hqdefault.jpg" % a["video"]) if a.get("video") else \
            ("%s/img/p/%s.jpg" % (SITE, a["id"]) if pho else "%s/img/%s.png" % (SITE, a["id"]))
        cap = ("사진 %s" % pho.get("credit", "")) if pho else "그림 KAF뉴스"
        figs = [SITE + "/" + p["img"].lstrip("/") for p in a.get("body", [])
                if isinstance(p, dict) and p.get("img")]
        ld = {"@context": "https://schema.org", "@type": "NewsArticle", "headline": a["title"],
              "description": a["lead"], "datePublished": when(a).isoformat(), "image": [img] + figs,
              "mainEntityOfPage": url, "articleSection": CATS.get(a["cat"], ""),
              "author": {"@type": "Organization", "name": NAME, "url": SITE},
              "publisher": {"@type": "Organization", "name": NAME, "url": SITE}}
        extra = ("<meta property=\"og:type\" content=\"article\">\n"
                 "<meta property=\"article:published_time\" content=\"%s\">\n"
                 "<script type=\"application/ld+json\">%s</script>\n"
                 % (when(a).isoformat(), json.dumps(ld, ensure_ascii=False).replace("</", "<\\/")))
        src = "".join("<li>%s</li>" % (("<a href=\"%s\">%s</a>" % (e(s["url"]), e(s["name"]))) if s.get("url") else e(s["name"]))
                      for s in a.get("src", []))
        body = ("<article class=\"art\"><p class=\"crumb\">%s</p><h1>%s</h1>"
                "<div class=\"by meta\"><span>%s</span><span>입력 %s</span></div>"
                "<div class=\"txt\"><p class=\"sub\">%s</p><figure class=\"afig\"><img src=\"%s\" alt=\"%s\"><figcaption>%s</figcaption></figure>%s%s</div></article>"
                % (e(CATS.get(a["cat"], "")), e(a["title"]), NAME, e(a["date"]), e(a["lead"]), e(img), e(a["title"]), e(cap),
                   body_html(a),
                   ("<div class=\"srcbox\"><b>근거 자료</b><ul>%s</ul></div>" % src) if src else ""))
        page = region(tpl, "HEAD", head("%s - %s" % (a["title"], NAME), a["lead"], url, img, extra))
        page = region(page, "VIEW", body)
        (out / (a["id"] + ".html")).write_text(page, encoding="utf-8")
        keep.add(a["id"] + ".html")
    for f in out.glob("*.html"):
        if f.name not in keep:
            f.unlink()

    # 첫 화면: 머리 정보 + 검색 로봇이 읽을 최신 기사 목록(사람 화면은 app.js 가 다시 그린다)
    site_ld = {"@context": "https://schema.org", "@type": "NewsMediaOrganization", "name": NAME, "url": SITE}
    extra = ("<meta property=\"og:type\" content=\"website\">\n<script type=\"application/ld+json\">%s</script>\n"
             % json.dumps(site_ld, ensure_ascii=False))
    lst = "<ul>%s</ul>" % "".join("<li><a href=\"/a/%s.html\">%s</a> <span>%s</span></li>"
                                  % (a["id"], e(a["title"]), e(a["date"])) for a in arts[:40])
    idx = region(tpl, "HEAD", head("%s - 농수산 전문 인터넷신문" % NAME, DESC, SITE + "/", SITE + "/og.png", extra))
    idx = region(idx, "VIEW", "<h1 class=\"page-h\">최신 기사</h1>" + lst)
    (ROOT / "index.html").write_text(idx, encoding="utf-8")

    today = datetime.datetime.now(KST).date().isoformat()
    urls = ["<url><loc>%s/</loc><lastmod>%s</lastmod><changefreq>daily</changefreq></url>" % (SITE, today)]
    if (ROOT / "global.html").exists():  # 해외 제휴 안내(영·중·일·한)
        urls.append("<url><loc>%s/global.html</loc><lastmod>%s</lastmod><changefreq>monthly</changefreq></url>" % (SITE, today))
    urls += ["<url><loc>%s/a/%s.html</loc><lastmod>%s</lastmod></url>" % (SITE, a["id"], a["date"]) for a in arts]
    (ROOT / "sitemap.xml").write_text(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n%s\n</urlset>\n"
        % "\n".join(urls), encoding="utf-8")
    items = "".join(
        "<item><title>%s</title><link>%s/a/%s.html</link><guid>%s/a/%s.html</guid><category>%s</category>"
        "<pubDate>%s</pubDate><description>%s</description></item>\n"
        % (e(a["title"]), SITE, a["id"], SITE, a["id"], e(CATS.get(a["cat"], "")), format_datetime(when(a)), e(a["lead"]))
        for a in arts[:30])
    (ROOT / "rss.xml").write_text(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<rss version=\"2.0\"><channel><title>%s</title><link>%s/</link>"
        "<description>%s</description><language>ko</language>\n%s</channel></rss>\n" % (NAME, SITE, e(DESC), items),
        encoding="utf-8")
    (ROOT / "robots.txt").write_text("User-agent: *\nAllow: /\nSitemap: %s/sitemap.xml\n" % SITE, encoding="utf-8")
    try:  # 팟캐스트 피드도 함께 갱신(회차 장부 기준)
        import subprocess
        r = subprocess.run([sys.executable, str(ROOT / "tools/podcast.py"), "build"],
                           capture_output=True, text=True, timeout=60)
        print((r.stdout or r.stderr).strip()[-120:])
    except Exception as ex:
        print("팟캐스트 피드 건너뜀: %s" % ex)
    print("기사 %d건, 고정 주소 %d개, sitemap·rss·robots 갱신" % (len(arts), len(keep)))
    # 지면 PDF(판별). 실패해도 사이트 발행은 계속한다.
    try:
        import subprocess
        r = subprocess.run([sys.executable, str(ROOT / "tools/paper.py")], capture_output=True, text=True, timeout=600)
        print((r.stdout or r.stderr).strip()[-300:])
    except Exception as ex:
        print("지면 PDF 건너뜀: %s" % ex)


if __name__ == "__main__":
    main()
