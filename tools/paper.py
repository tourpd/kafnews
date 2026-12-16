#!/usr/bin/env python3
"""KAF뉴스 지면(PDF) 발행 도구.
data/articles.json 에서 최근 기사를 골라 A4 신문 지면 PDF 를 판별로 만든다.
  paper/latest-<판>.pdf      늘 같은 주소(오늘 치)
  paper/YYYY-MM-DD-<판>.pdf  날짜별 보관(14일 지나면 지움)
판: all 종합판 / farm 농업판 / livestock 축산판 / fishery 수산판
크롬(google-chrome 또는 chromium)이 없으면 아무것도 만들지 않고 0이 아닌 값으로 끝난다.
쓰는 법:  python3 tools/paper.py
"""
import json, html, datetime, pathlib, shutil, subprocess, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
KST = datetime.timezone(datetime.timedelta(hours=9))
CATS = {"policy": "농정·정책", "support": "지원사업", "weather": "날씨·재해", "livestock": "축산",
        "fishery": "수산·어촌", "forest": "산림", "tech": "재배기술", "machine": "농자재·농기계", "notice": "알림"}
EDITIONS = {
    "all": ("종합판", None),
    "farm": ("농업판", {"policy", "support", "weather", "forest", "tech", "notice"}),
    "livestock": ("축산판", {"livestock", "policy", "support", "weather", "notice"}),
    "fishery": ("수산판", {"fishery", "policy", "support", "weather", "notice"}),
}
FIRST = {"farm": None, "livestock": "livestock", "fishery": "fishery", "all": None}
e = lambda s: html.escape(str(s), quote=True)


def paras(a, n=None):  # 본문 가운데 글 문단만(본문 그림 항목은 지면에서는 건너뜀)
    ps = [p for p in a.get("body", []) if isinstance(p, str)]
    return ps[:n] if n else ps


CSS = """
@page{size:A4;margin:13mm 12mm 14mm}
*{box-sizing:border-box}
body{margin:0;color:#111;font:10.2pt/1.62 "Noto Sans CJK KR","Noto Sans KR",sans-serif;word-break:keep-all}
.mast{text-align:center;border-bottom:3px double #111;padding-bottom:5pt;margin-bottom:4pt}
.mast h1{margin:0;font:900 38pt/1.1 "Noto Serif CJK KR",serif;letter-spacing:-1pt;color:#0e3b2c}
.mast h1 i{font-style:normal;color:#d5401f}
.mast p{margin:2pt 0 0;font-size:8pt;letter-spacing:2.5pt;color:#444}
.bar{display:flex;justify-content:space-between;font-size:8.6pt;border-bottom:1px solid #111;padding:3pt 0;margin-bottom:9pt}
.bar b{color:#0e3b2c}
.k{font:700 8.4pt "Noto Sans CJK KR",sans-serif;color:#d5401f;margin:0 0 2pt}
.lead h2{margin:0 0 5pt;font:900 23pt/1.25 "Noto Serif CJK KR",serif;letter-spacing:-.6pt}
.lead .sub{font:600 11.4pt/1.55 "Noto Serif CJK KR",serif;color:#333;margin:0 0 7pt;padding-left:8pt;border-left:3px solid #0e3b2c}
.top{display:grid;grid-template-columns:1fr 46%;gap:12pt;align-items:start;margin-bottom:8pt}
.pic{margin:0}
.pic img,.it .im img{display:block;width:100%;object-fit:cover}
.pic img{height:44mm}
.pic small,.it .im small{display:block;font-size:6.6pt;color:#777;margin-top:1.5pt;line-height:1.3}
.it .im{margin:0 0 5pt;break-inside:avoid;break-after:avoid}
.it h3,.it .k{break-after:avoid}
.it .im img{height:25mm}

.cols{column-count:2;column-gap:16pt;column-rule:1px solid #ccc}
.cols p{margin:0 0 6pt;text-align:justify;text-indent:9pt}
.rest{column-count:2;column-gap:16pt;column-rule:1px solid #ccc;margin-top:9pt;border-top:2px solid #111;padding-top:8pt}
.it{margin:0 0 11pt;padding-bottom:9pt;border-bottom:1px solid #ccc}
.it h3{margin:0 0 3pt;font:900 13.4pt/1.32 "Noto Serif CJK KR",serif;letter-spacing:-.3pt}
.it p{margin:0 0 4pt;text-align:justify}
.it .ld{font-weight:600;color:#333}
.src{font-size:7.8pt;color:#555;margin-top:2pt}
.dl{break-inside:avoid;border:1.5px solid #0e3b2c;padding:6pt 8pt;margin:0 0 11pt}
.dl b{display:block;font:900 10.6pt "Noto Serif CJK KR",serif;color:#0e3b2c;margin-bottom:3pt}
.dl div{font-size:9pt;display:flex;justify-content:space-between;gap:8pt;padding:1.5pt 0}
.dl span{color:#d5401f;font-weight:700;white-space:nowrap}
.foot{margin-top:8pt;border-top:3px double #111;padding-top:5pt;font-size:7.8pt;color:#333;display:flex;justify-content:space-between;gap:10pt}
"""


def chrome():
    for n in ("google-chrome", "chromium", "chromium-browser", "google-chrome-stable"):
        p = shutil.which(n)
        if p:
            return p
    return None


def img(a, cls):
    """기사 사진(img/p) → 우리 영상 장면(img/v) → 숫자 그림(img) 순서로 1장."""
    ph = a.get("photo") if isinstance(a.get("photo"), dict) else {}
    for f, cap in ((ROOT / "img/p" / (a["id"] + ".jpg"), "사진 " + ph.get("credit", "")),
                   (ROOT / "img/v" / (a["id"] + ".jpg"), "영상 한국농수산TV"),
                   (ROOT / "img" / (a["id"] + ".png"), "")):
        if f.exists():
            return "<div class=\"%s\"><img src=\"%s\">%s</div>" % (cls, f.as_uri(), ("<small>%s</small>" % e(cap)) if cap else "")
    return ""


def page(key, arts, today):
    name, _ = EDITIONS[key]
    wd = "월화수목금토일"[today.weekday()]
    lead, rest = arts[0], arts[1:]
    own = FIRST.get(key)
    dls = sorted([a for a in arts if a.get("deadline") and (not own or a["cat"] in (own, "weather"))], key=lambda a: a["deadline"])[:5]
    box = ""
    if dls:
        rows = "".join("<div>%s<span>%s까지</span></div>" % (e(a.get("deadlineLabel") or a["title"]),
                       e(a["deadline"][5:].replace("-", "월 ") + "일")) for a in dls)
        box = "<div class=\"dl\"><b>놓치면 안 되는 마감</b>%s</div>" % rows
    pic = img(lead, "pic") if (lead.get("fig") or lead["cat"] != "notice") else ""
    def src(a):
        s = " · ".join(x["name"] for x in a.get("src", []))
        return "<p class=\"src\">근거 자료: %s</p>" % e(s) if s else ""
    items = "".join(
        "<div class=\"it\">%s<p class=\"k\">%s</p><h3>%s</h3><p class=\"ld\">%s</p>%s%s</div>"
        % (img(a, "im"), e(CATS.get(a["cat"], "")), e(a["title"]), e(a["lead"]),
           "".join("<p>%s</p>" % e(p) for p in paras(a, 2)), src(a)) for a in rest)
    return ("<!DOCTYPE html><html lang=\"ko\"><head><meta charset=\"utf-8\"><title>KAF뉴스 %s %s</title><style>%s</style></head><body>"
            "<div class=\"mast\"><h1>KAF<i>뉴스</i></h1><p>KOREA AGRI·FISHERIES NEWS</p></div>"
            "<div class=\"bar\"><span><b>%s</b></span><span>%d년 %d월 %d일 %s요일</span><span>kafnews.co.kr</span></div>"
            "<div class=\"lead\"><div class=\"top\"><div><p class=\"k\">%s</p><h2>%s</h2><p class=\"sub\">%s</p></div>%s</div><div class=\"cols\">%s%s</div></div>"
            "<div class=\"rest\">%s%s</div>"
            "<div class=\"foot\"><span>발행 주식회사 한국농수산티브이 · 발행인 조세환 · 시험 운영 중</span>"
            "<span>현장 제보: 카카오톡 채널 한국농수산TV <a href=\"https://pf.kakao.com/_tySHxj/chat\">pf.kakao.com/_tySHxj</a></span></div></body></html>"
            % (name, today.isoformat(), CSS, name, today.year, today.month, today.day, wd,
               e(CATS.get(lead["cat"], "")), e(lead["title"]), e(lead["lead"]), pic,
               "".join("<p>%s</p>" % e(p) for p in paras(lead)), src(lead), box, items))


def main():
    ch = chrome()
    if not ch:
        print("크롬이 없어 지면 PDF 를 만들지 못했습니다")
        return 2
    today = datetime.datetime.now(KST).date()
    ts = today.isoformat()
    arts = json.loads((ROOT / "data/articles.json").read_text(encoding="utf-8"))
    since = (today - datetime.timedelta(days=3)).isoformat()
    arts = [a for a in arts if a["date"] >= since and not (a.get("deadline") and a["deadline"] < ts)]
    arts.sort(key=lambda a: (a["date"], 1 if a.get("top") else 0, a["id"]), reverse=True)
    out = ROOT / "paper"
    out.mkdir(exist_ok=True)
    made = []
    with tempfile.TemporaryDirectory() as td:
        for key, (name, cats) in EDITIONS.items():
            sel = [a for a in arts if cats is None or a["cat"] in cats]
            if FIRST.get(key):
                sel.sort(key=lambda a: 0 if a["cat"] == FIRST[key] else 1)
            sel = [a for a in sel if a["cat"] != "notice" or a["date"] == ts][:8] or sel[:8]
            if not sel:
                continue
            h = pathlib.Path(td) / (key + ".html")
            h.write_text(page(key, sel, today), encoding="utf-8")
            pdf = out / ("latest-%s.pdf" % key)
            r = subprocess.run([ch, "--headless=new", "--no-sandbox", "--disable-gpu", "--no-pdf-header-footer",
                                "--print-to-pdf=%s" % pdf, h.as_uri()], capture_output=True, text=True, timeout=120)
            if not pdf.exists() or pdf.stat().st_size < 3000:
                print("PDF 실패(%s): %s" % (name, (r.stderr or "")[-200:]))
                continue
            shutil.copyfile(pdf, out / ("%s-%s.pdf" % (ts, key)))
            made.append("%s %d건" % (name, len(sel)))
    limit = (today - datetime.timedelta(days=14)).isoformat()
    for f in out.glob("20??-??-??-*.pdf"):
        if f.name[:10] < limit:
            f.unlink()
    (out / "index.json").write_text(json.dumps({"date": ts, "editions": [k for k in EDITIONS if (out / ("latest-%s.pdf" % k)).exists()]}), encoding="utf-8")
    print("지면 PDF: " + (", ".join(made) or "없음"))
    return 0 if made else 3


if __name__ == "__main__":
    sys.exit(main())
