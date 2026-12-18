#!/usr/bin/env python3
"""기사 사진 도구 — 깃허브 액션(.github/workflows/photos.yml)에서 돈다(인터넷이 되는 곳).
기사마다 실제 사진 1장을 img/p/<id>.jpg (1200x675) 로 받아 두고, 기사에 "photo" 칸을 채운다.
사진을 고르는 순서:
  1) 기사에 "photo": {"url": "...", "credit": "..."} 가 있으면 그 주소에서 받는다
     (정부·지방정부 보도자료의 공공누리 제1유형 사진, 한국농수산TV 영상 장면 https://i.ytimg.com/vi/<영상id>/maxres2.jpg 등)
  2) 없으면 위키미디어 공용(Wikimedia Commons)에서 자유 이용 사진(CC0·퍼블릭 도메인·CC BY·CC BY-SA)을 찾는다.
     검색어는 기사의 "photoQuery"(영어 권장), 없으면 분야별 기본 검색어.
  3) 다 실패하면 사진 없이 둔다(사이트는 핵심 숫자 그림 img/<id>.png 를 쓴다).
이미 받은 사진은 다시 받지 않는다. 출처(사진 제공처·저작자·이용 조건)는 기사 photo.credit 에 적어 화면에 표시한다.
쓰는 법: python3 tools/photos.py
"""
import io, json, pathlib, re, sys, urllib.parse, urllib.request, html

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "img" / "p"
UA = "KAFNewsPhotoBot/1.0 (https://kafnews.co.kr; tourpd@naver.com)"
DEFAULT_Q = {
    "livestock": "Hanwoo cattle barn", "fishery": "fish farm aquaculture sea", "forest": "Korea forest mountain",
    "weather": "frost farm field winter", "tech": "greenhouse vegetable farm", "policy": "rice paddy field Korea",
    "support": "farmer field Korea",
}
OK_LIC = re.compile(r"^(CC0|Public domain|PD|CC BY(-SA)? [0-9.]+)", re.I)


def get(url, referer=None, timeout=40):
    h = {"User-Agent": UA}
    if referer:
        h["Referer"] = referer
    with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=timeout) as r:
        return r.read()


def save(raw, path):
    from PIL import Image
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    W, H = 1200, 675
    if im.width < 500 or im.height < 280:
        raise ValueError("사진이 너무 작음 %dx%d" % im.size)
    s = max(W / im.width, H / im.height)
    im = im.resize((max(W, round(im.width * s)), max(H, round(im.height * s))), Image.LANCZOS)
    l, t = (im.width - W) // 2, (im.height - H) // 2
    im.crop((l, t, l + W, t + H)).save(path, "JPEG", quality=82, optimize=True, progressive=True)


def strip(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", s or ""))).strip()


def commons(q, used):
    api = ("https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6"
           "&gsrlimit=30&gsrsearch=%s&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1600"
           % urllib.parse.quote(q + " filetype:bitmap -painting -drawing -illustration -museum -insect"))
    pages = json.loads(get(api)).get("query", {}).get("pages", {})
    for p in sorted(pages.values(), key=lambda x: x.get("index", 99)):
        ii = (p.get("imageinfo") or [{}])[0]
        md = ii.get("extmetadata", {})
        lic = strip(md.get("LicenseShortName", {}).get("value"))
        if ii.get("mime") not in ("image/jpeg", "image/png") or not OK_LIC.match(lic):
            continue
        if ii.get("width", 0) < 1000 or ii.get("width", 0) < ii.get("height", 0) * 1.2:
            continue
        if p["title"] in used:
            continue
        who = strip(md.get("Artist", {}).get("value"))[:60] or "작자 미상"
        return ii.get("thumburl") or ii["url"], {"credit": "%s / Wikimedia Commons (%s)" % (who, lic),
                                                 "page": ii.get("descriptionurl", ""), "title": p["title"]}
    return None, None


def md5(path):
    import hashlib
    h = hashlib.md5()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    path = ROOT / "data/articles.json"
    arts = json.loads(path.read_text(encoding="utf-8"))
    OUT.mkdir(parents=True, exist_ok=True)
    # 분야 기본 사진(img/d)을 복사해 둔 파일은 대표 사진으로 치지 않고 다시 받는다(2026-12-19 중복 썸네일 방지).
    default_hash = {md5(x) for x in (ROOT / "img/d").glob("*.jpg")}
    used = {a["photo"].get("title") for a in arts if isinstance(a.get("photo"), dict) and a["photo"].get("title")}
    got = fail = 0
    VOUT = ROOT / "img" / "v"
    VOUT.mkdir(parents=True, exist_ok=True)
    for a in arts:  # 영상 기사: 지면에 넣을 우리 영상 장면(가운데 장면 → 대표 썸네일)
        if not a.get("video"):
            continue
        f = VOUT / (a["id"] + ".jpg")
        if f.exists():
            continue
        for n in ("maxres2", "maxresdefault", "hq2", "hqdefault"):
            try:
                save(get("https://i.ytimg.com/vi/%s/%s.jpg" % (a["video"], n)), f)
                break
            except Exception as ex:
                print("영상 장면 실패 %s %s: %s" % (a["id"], n, ex))
    for x in VOUT.glob("*.jpg"):
        if x.stem not in {a["id"] for a in arts if a.get("video")}:
            x.unlink()
    for a in arts:  # 영상 기사도 지면용 사진을 받는다(영상 장면은 글자 화면이 많아서)
        if a.get("cat") == "notice":
            continue
        f = OUT / (a["id"] + ".jpg")
        ph = a.get("photo") if isinstance(a.get("photo"), dict) else {}
        if f.exists() and ph.get("file") and md5(f) not in default_hash:
            continue
        tries = []
        if ph.get("url"):
            tries.append((ph["url"], {"credit": ph.get("credit") or "사진 제공처 표시 필요", "page": ph.get("page", "")}))
        q = a.get("photoQuery") or DEFAULT_Q.get(a.get("cat"))
        done = False
        for i in range(2):
            if i == 1 and q:
                try:
                    u, info = commons(q, used)
                    if u:
                        tries.append((u, info))
                except Exception as ex:
                    print("공용 검색 실패 %s: %s" % (a["id"], ex))
            while tries and not done:
                u, info = tries.pop(0)
                try:
                    save(get(u, referer=info.get("page") or None), f)
                    newph = dict(ph, **info, file="img/p/%s.jpg" % a["id"], url=u)
                    newph.pop("default", None)
                    a["photo"] = {k: v for k, v in newph.items() if v}
                    used.add(info.get("title"))
                    got += 1
                    done = True
                except Exception as ex:
                    print("사진 받기 실패 %s %s: %s" % (a["id"], u[:80], ex))
            if done:
                break
        if not done:
            fail += 1
    # 같은 사진을 두 기사 이상이 쓰면 알린다(고유 이미지로 바꿀 대상).
    by_hash = {}
    for a in arts:
        f = OUT / (a["id"] + ".jpg")
        if f.exists():
            by_hash.setdefault(md5(f), []).append(a["id"])
    for ids in by_hash.values():
        if len(ids) > 1:
            print("⚠️ 같은 사진 기사 %d건: %s" % (len(ids), ", ".join(ids)))
    path.write_text("[\n" + ",\n".join(json.dumps(x, ensure_ascii=False) for x in arts) + "\n]\n", encoding="utf-8")
    keep = {a["id"] + ".jpg" for a in arts}
    for a in arts:  # 본문 그림(인포그래픽·삽화)은 대표 사진 정리에서 지우지 않는다(2026-12-19)
        for p in a.get("body", []):
            if isinstance(p, dict) and p.get("img"):
                keep.add(pathlib.Path(p["img"]).name)
    for x in OUT.glob("*.jpg"):
        if x.name not in keep:
            x.unlink()
    print("기사 사진: 새로 %d장, 못 구함 %d건" % (got, fail))


if __name__ == "__main__":
    main()
