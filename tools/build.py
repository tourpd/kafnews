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


def prod_match(a, pr):
    """기사 주제에 맞는 자사몰·쿠팡 상품 두 개까지 고른다(data/products.json 규칙).

    app.js 의 matchProducts() 와 같은 규칙을 쓴다 — 기사 고정 주소(a/<id>.html)에도 같은 카드가 보이도록.
    """
    if not pr or not pr.get("products"):
        return []
    text = " ".join([a.get("title", ""), a.get("lead", ""), CATS.get(a.get("cat"), ""),
                    " ".join(a.get("crops") or []),
                    " ".join([p for p in (a.get("body") or []) if isinstance(p, str)][:8])])
    score = {}
    for r in pr.get("rules") or []:
        hit = sum(1 for k in r.get("kw") or [] if len(k) > 1 and k in text)
        if hit:
            for i, pid in enumerate(r.get("pick") or []):
                score[pid] = score.get(pid, 0) + hit * (3 if i == 0 else 2)
    for p in pr["products"]:
        for k in p.get("kw") or []:
            if len(k) > 1 and k in text:
                score[p["id"]] = score.get(p["id"], 0) + 1
    order = [k for k in sorted(score, key=lambda k: -score[k]) if score[k] >= 3][:2]
    byid = {p["id"]: p for p in pr["products"]}
    return [byid[i] for i in order if i in byid]


def prod_html(a, pr):
    ps = prod_match(a, pr)
    if not ps:
        return ""
    cards = []
    for p in ps:
        img = ('<img src="%s" alt="%s" loading="lazy">' % (e(p["img"]), e(p["name"]))) if p.get("img") else ""
        cards.append('<a class="pb-c" href="%s" target="_blank" rel="noopener sponsored">%s<span class="pb-b">'
                     '<b>%s</b><span class="pb-n">%s</span><span class="pb-cp">%s</span>'
                     '<span class="pb-f"><span class="pb-p">%s</span><span class="pb-go">%s \u203a</span></span></span></a>'
                     % (e(p["url"]), img, e(p.get("brand", "")), e(p.get("name", "")), e(p.get("copy", "")),
                        e(p.get("price", "")), e(p.get("where", ""))))
    return ('<aside class="pblock"><div class="pb-h">\uc774 \uae30\uc0ac\uc758 \uc791\ubb3c\u00b7\uc791\uc5c5\uc5d0 \ub9de\ucd98 \uc900\ube44\ubb3c</div>'
            '<div class="pb-g">%s</div><p class="pb-d">%s</p></aside>' % ("".join(cards), e(pr.get("disclosure", ""))))


def body_html(a):
    """본문: 글 문단은 <p>, {"img":..., "cap":...} 항목은 본문 그림 <figure>로 그린다.
    문단 안의 http(s) 주소는 링크로 만든다(자사몰·출처 주소)."""
    out = []
    for p in a.get("body", []):
        if isinstance(p, str):
            t = e(p)
            t = re.sub(r'(https?://[^\s<>"]+)',
                       r'<a href="\1" target="_blank" rel="noopener">\1</a>', t)
            out.append("<p>%s</p>" % t)
        elif isinstance(p, dict) and p.get("img"):
            out.append("<figure class=\"bfig\"><img src=\"%s\" alt=\"%s\" loading=\"lazy\">%s</figure>"
                       % (e(p["img"]), e(p.get("alt") or p.get("cap") or ""),
                          ("<figcaption>%s</figcaption>" % e(p["cap"])) if p.get("cap") else ""))
    return "".join(out)


DEFAULT_RULES = [  # 사진 없는 기사에 넣을 분야별 기본 사진(제미나이로 만든 그림). 숫자 카드는 기사 사진으로 쓰지 않는다(대표 규칙 2026-12-05)
    ("weather", r"비|호우|폭우|장마|태풍|강수|침수", "weather-rain"),
]


def file_md5(path):
    import hashlib
    h = hashlib.md5()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def photo_dupe_audit(arts):
    """대표 사진이 없거나 다른 기사와 같은 사진(중복)을 쓰는 기사를 찾아
    data/photo_queue.json 에 고유 이미지 생성 대상으로 적는다. (2026-12-19)
    대표 사진 규칙: 기사마다 서로 다른 사진 1장. 분야 기본 사진(img/d)을 여러 기사에 돌려쓰지 않는다."""
    by_hash = {}
    for a in arts:
        f = ROOT / "img/p" / (a["id"] + ".jpg")
        if f.exists():
            by_hash.setdefault(file_md5(f), []).append(a["id"])
    dup_ids = {i for ids in by_hash.values() if len(ids) > 1 for i in ids}
    queue = []
    for a in arts:
        if a.get("cat") == "notice":
            continue
        f = ROOT / "img/p" / (a["id"] + ".jpg")
        reason = "missing" if not f.exists() else ("duplicate" if a["id"] in dup_ids else None)
        # 글자만 있는 숫자 카드(KAF뉴스 그래픽)는 대표 사진으로 쓰지 않는다 — 현장 사진 필수 (규칙 2026-12-21)
        if not reason and isinstance(a.get("photo"), dict) and "그래픽" in (a["photo"].get("credit") or ""):
            reason = "card"
        if reason:
            queue.append({"id": a["id"], "cat": a.get("cat"), "date": a.get("date"), "reason": reason,
                          "title": a.get("title"), "photoQuery": a.get("photoQuery")})
    (ROOT / "data/photo_queue.json").write_text(json.dumps(queue, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    if dup_ids:
        print("⚠️ 대표 사진 중복 %d건: %s — 고유 이미지로 바꿔야 합니다(data/photo_queue.json)"
              % (len(dup_ids), ", ".join(sorted(dup_ids))))
    missing = [q["id"] for q in queue if q["reason"] == "missing"]
    if missing:
        print("⚠️ 대표 사진 없음 %d건: %s — 고유 이미지가 필요합니다(data/photo_queue.json)"
              % (len(missing), ", ".join(missing)))
    cards = [q["id"] for q in queue if q["reason"] == "card"]
    if cards:
        print("⚠️ 글자만 있는 숫자 카드가 대표 사진 %d건: %s — 현장 사진으로 바꿔야 합니다(규칙 2026-12-21)"
              % (len(cards), ", ".join(cards)))
    return queue


def fill_default_photos(arts):
    """img/p 사진이 없는 기사에 분야별 기본 사진을 넣고 articles.json 에 적어 둔다.
    같은 기본 사진을 두 기사 이상에 돌려쓰지 않는다(2026-12-19 지적 후).
    이미 다른 기사가 쓰는 기본 사진이면 복사하지 않고 고유 이미지 대상으로 남긴다."""
    import re, shutil
    changed = False
    used_hash = set()
    for a in arts:
        f = ROOT / "img/p" / (a["id"] + ".jpg")
        if f.exists():
            used_hash.add(file_md5(f))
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
        sh = file_md5(src)
        if sh in used_hash:
            print("기본 사진 재사용 막음 %s (%s 는 이미 다른 기사가 씀) — 고유 이미지 생성 대기" % (a["id"], src.name))
            continue
        f.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, f)
        used_hash.add(sh)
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
    try:  # 기사 주제에 맞춘 자사몰·쿠팡 상품 카드 규칙
        PR = json.loads((ROOT / "data/products.json").read_text(encoding="utf-8"))
    except Exception:
        PR = None
    if fill_default_photos(arts):
        (ROOT / "data/articles.json").write_text("[\n" + ",\n".join(json.dumps(x, ensure_ascii=False) for x in arts) + "\n]\n", encoding="utf-8")
    photo_dupe_audit(arts)
    arts.sort(key=lambda a: (a["date"], a["id"]), reverse=True)
    tpl = (ROOT / "index.html").read_text(encoding="utf-8")
    out = ROOT / "a"
    out.mkdir(exist_ok=True)
    keep = set()
    def build_page(a):
        url = "%s/a/%s.html" % (SITE, a["id"])
        pho = a.get("photo") if isinstance(a.get("photo"), dict) and a["photo"].get("file") \
            and (ROOT / a["photo"]["file"]).exists() else None
        img = ("https://i.ytimg.com/vi/%s/hqdefault.jpg" % a["video"]) if a.get("video") else \
            ("%s/%s" % (SITE, pho["file"]) if pho else "%s/img/%s.png" % (SITE, a["id"]))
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
                "<div class=\"txt\"><p class=\"sub\">%s</p><figure class=\"afig\"><img src=\"%s\" alt=\"%s\"><figcaption>%s</figcaption></figure>%s%s%s%s</div></article>"
                % (e(CATS.get(a["cat"], "")), e(a["title"]), NAME, e(a["date"]), e(a["lead"]), e(img), e(a["title"]), e(cap),
                   body_html(a), prod_html(a, PR),
                   ("<div class=\"srcbox\"><b>근거 자료</b><ul>%s</ul></div>" % src) if src else "",
                   # 기사 완독 도장(+30P) · 오늘의 농사 O/X 퀴즈(+50P) — kaf-points.js 가 동작을 맡는다
                   ("<div class=\"kpt-read\" data-kpt-read=\"%s\"><div class=\"kpt-read-t\"><b>📖 이 기사 다 읽고 +30P 받기</b>"
                    "<span data-kpt-read-hint>본문 끝까지 내리면 버튼이 켜집니다</span></div>"
                    "<button type=\"button\" class=\"kpt-read-btn\" data-kpt-read-btn disabled>끝까지 읽었어요 · +30P 받기</button></div>"
                    "<div id=\"kptQuizMount\" class=\"kpt-mount\"></div>" % e(a["id"]))))
        page = region(tpl, "HEAD", head("%s - %s" % (a["title"], NAME), a["lead"], url, img, extra))
        page = region(page, "VIEW", body)
        (out / (a["id"] + ".html")).write_text(page, encoding="utf-8")
        keep.add(a["id"] + ".html")
    for a in arts:
        build_page(a)
    # 영문 원문 보존 페이지 — 한국어 기사에 enOriginal 이 있으면 a/<id>-en.html 로 따로 만든다
    # (한국판 홈·RSS에는 넣지 않고, 해외에 공유된 영문판 독자가 원문을 볼 수 있게 남긴다. 2026-12-21)
    en_arts = []
    for a in arts:
        if a.get("enOriginal"):
            en_a = dict(a); en_a.update(a["enOriginal"]); en_a["id"] = a["id"] + "-en"; en_a["lang"] = "en"
            en_arts.append(en_a)
            build_page(en_a)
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
    urls += ["<url><loc>%s/a/%s.html</loc><lastmod>%s</lastmod></url>" % (SITE, en_a["id"], en_a["date"]) for en_a in en_arts]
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
