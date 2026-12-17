#!/usr/bin/env python3
"""기사 그림 도구. 영상이나 사진이 없는 기사에 넣을 '핵심 숫자 그림'을 만든다.
  img/<id>.png (1200x675). 기사에 "fig"(큰 글자, 예: "155억 원")와 "figcap"(설명 한 줄)이 있으면 그것을 쓰고,
  없으면 제목에서 첫 숫자를 찾아 쓴다. 이미 있는 그림은 다시 만들지 않는다(--force 로 전부 다시).
쓰는 법:  python3 tools/cards.py
"""
import json, re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
CATS = {"policy": ("농정·정책", "#1f4e5f"), "support": ("지원사업", "#7a4a1e"), "weather": ("날씨·재해", "#2c4a7c"),
        "livestock": ("축산", "#8a2f2a"), "fishery": ("수산·어촌", "#12606b"), "forest": ("산림", "#2f6b3a"),
        "tech": ("재배기술", "#3d6b2f"), "notice": ("알림", "#0e3b2c")}
SERIF = ["/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc", "/usr/share/fonts/opentype/noto/NotoSerifCJK-Black.ttc",
         "/usr/share/fonts/pickle-hwp/NotoSerifCJKkr-Regular.otf", "/workspace/work/fonts/BlackHanSans.ttf"]
SANS = ["/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf", "/workspace/assets/fonts/NanumGothic-Bold.ttf"]
NUM = re.compile(r"\d[\d,\.~]*\s?(?:억\s?원|만\s?원|조\s?원|원|어가|농가|곳|명|건|도|%|㏊|ha|톤|마리|일|개)")


def font(paths, size):
    from PIL import ImageFont
    for p in paths:
        if pathlib.Path(p).exists():
            for idx in (1, 0):
                try:
                    return ImageFont.truetype(p, size, index=idx)
                except Exception:
                    continue
    raise RuntimeError("한글 글꼴 없음")


def wrap(d, text, f, width, maxlines):
    lines, cur = [], ""
    for w in text.split(" "):
        t = (cur + " " + w).strip()
        if d.textlength(t, font=f) <= width:
            cur = t
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    if len(lines) > maxlines:
        lines = lines[:maxlines]
        lines[-1] = lines[-1].rstrip(" ,.·") + "…"
    return lines


def shade(hexc, k):
    r, g, b = (int(hexc[i:i + 2], 16) for i in (1, 3, 5))
    return tuple(max(0, min(255, int(c * k))) for c in (r, g, b))


def card(a, path):
    from PIL import Image, ImageDraw
    W, H = 1200, 675
    name, col = CATS.get(a["cat"], ("뉴스", "#3a4a44"))
    im = Image.new("RGB", (W, H), shade(col, 0.82))
    d = ImageDraw.Draw(im)
    for y in range(H):  # 아래로 갈수록 살짝 어둡게
        d.line([(0, y), (W, y)], fill=shade(col, 0.95 - 0.33 * y / H))
    d.rectangle((0, 0, 14, H), fill="#d5401f")
    d.text((70, 54), "KAF", font=font(SERIF, 40), fill="#ffffff")
    d.text((70 + d.textlength("KAF", font=font(SERIF, 40)), 54), "뉴스", font=font(SERIF, 40), fill="#f0b9a8")
    chip = font(SANS, 28)
    cw = d.textlength(name, font=chip)
    d.rounded_rectangle((W - 70 - cw - 36, 52, W - 70, 104), 8, outline="#ffffff", width=2)
    d.text((W - 70 - cw - 18, 60), name, font=chip, fill="#ffffff")
    fig = (a.get("fig") or "").strip()
    if not fig:
        m = NUM.search(a["title"])
        fig = m.group(0).strip() if m else ""
    cap = (a.get("figcap") or a["title"]).strip()
    y = 170
    if fig:
        size = 190
        while size > 80 and d.textlength(fig, font=font(SERIF, size)) > W - 140:
            size -= 10
        d.text((66, y), fig, font=font(SERIF, size), fill="#ffe9a8")
        y += int(size * 1.28) + 18
        cf, n = font(SANS, 44), 3
    else:
        cf, n = font(SERIF, 64), 4
        y = 190
    d.rectangle((70, y, 190, y + 6), fill="#d5401f")
    y += 30
    for ln in wrap(d, cap, cf, W - 140, n):
        if y > H - 120:
            break
        d.text((70, y), ln, font=cf, fill="#ffffff")
        y += int(cf.size * 1.38)
    d.text((70, H - 62), "%s · kafnews.co.kr" % a["date"], font=font(SANS, 24), fill=(255, 255, 255))
    im.save(path, optimize=True)


def main():
    force = "--force" in sys.argv
    arts = json.loads((ROOT / "data/articles.json").read_text(encoding="utf-8"))
    out = ROOT / "img"
    out.mkdir(exist_ok=True)
    made = 0
    keep = set()
    for a in arts:
        p = out / (a["id"] + ".png")
        keep.add(p.name)
        if force or not p.exists():
            card(a, p)
            made += 1
    for f in out.glob("20??????-??.png"):
        if f.name not in keep:
            f.unlink()
    print("기사 그림: 새로 %d장 (전체 %d장)" % (made, len(keep)))


if __name__ == "__main__":
    main()
