#!/usr/bin/env python3
"""KAF 속보 뉴스 쇼츠 만들기 — 깃허브 액션(.github/workflows/render.yml)에서 돈다.
data/videojobs/<id>.json (Claude 예약 작업이 쓰는 대본) → 세로 1080x1920 MP4 + 쇼츠 썸네일 JPG.
  - 화면: 위 검은 칸 큰 제목 2줄(아주 굵은 글씨, 흰색+노랑) · 가운데 현장 사진 · 아래 검은 칸 자막 1줄(마침표 없음)
          · 한국농수산TV 실제 로고 · 맨 아래 '문의 010-8216-1253'
  - 소리: 장면마다 한국어 AI 내레이션(edge-tts), 장면 사이 빈 구간 없음
  - 사진: job 의 photo(주소) → 없으면 위키미디어 공용 자유 이용 사진(photoQuery) → 없으면 기사 사진(img/p)
결과는 깃허브 릴리스 'videos' 에 <id>.mp4 / <id>-thumb.jpg 로 올린다(업로드는 대표님 확인 뒤 따로).
대본 형식(JSON):
{"id":"20261205-01","title":["첫째 줄","둘째 줄"],"thumb":["줄1","줄2","줄3"],"article":"20261205-01",
 "scenes":[{"say":"읽을 문장","sub":"화면 자막 한 줄","photo":"https://...jpg","photoQuery":"pig farm barn"}]}
"""
import asyncio, io, json, pathlib, subprocess, sys, tempfile, urllib.request

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import photos  # noqa: E402  (사진 받기·위키미디어 검색 재사용)

W, H = 1080, 1920
TOP, MID = 560, 1080          # 위 검은 칸 높이, 가운데 사진 높이
FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc"
VOICE = "ko-KR-InJoonNeural"
YEL, SKY, WHITE = (255, 214, 0), (110, 200, 255), (255, 255, 255)


def font(size):
    return ImageFont.truetype(FONT, size, index=1)  # index 1 = Korean


def fit(draw, text, maxw, start):
    s = start
    while s > 30 and draw.textlength(text, font=font(s)) > maxw:
        s -= 4
    return font(s)


def stroke_text(d, xy, text, f, fill, anchor="mm", sw=8):
    d.text(xy, text, font=f, fill=fill, anchor=anchor, stroke_width=sw, stroke_fill=(0, 0, 0))


def get_photo(sc, used):
    tries = []
    if sc.get("photo", "").startswith("http"):
        tries.append(sc["photo"])
    elif sc.get("photo"):
        p = ROOT / sc["photo"]
        if p.exists():
            return Image.open(p).convert("RGB")
    if sc.get("photoQuery"):
        try:
            u, info = photos.commons(sc["photoQuery"], used)
            if u:
                tries.append(u)
                used.add(info.get("title"))
        except Exception as ex:
            print("사진 검색 실패:", ex)
    for u in tries:
        try:
            return Image.open(io.BytesIO(photos.get(u))).convert("RGB")
        except Exception as ex:
            print("사진 받기 실패:", u[:80], ex)
    return None


def cover(im, w, h):
    s = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * s) + 1, round(im.height * s) + 1), Image.LANCZOS)
    l, t = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((l, t, l + w, t + h))


def frame(job, sc, photo, logo):
    im = Image.new("RGB", (W, H), (0, 0, 0))
    if photo is not None:
        im.paste(cover(photo, W, MID), (0, TOP))
    d = ImageDraw.Draw(im)
    t1, t2 = (job["title"] + ["", ""])[:2]
    f1 = fit(d, t1, W - 80, 112)
    f2 = fit(d, t2, W - 80, 112)
    stroke_text(d, (W // 2, 250), t1, f1, WHITE)
    stroke_text(d, (W // 2, 400), t2, f2, YEL)
    # 로고 (흰 바탕 판 위에 실제 로고)
    lw = 300
    lg = logo.resize((lw, round(logo.height * lw / logo.width)))
    plate = Image.new("RGB", (lw + 24, lg.height + 16), (255, 255, 255))
    plate.paste(lg, (12, 8))
    im.paste(plate, (24, 24))
    # 자막 1줄 (마침표 없이)
    sub = sc.get("sub", "").rstrip(".").strip()
    fs = fit(d, sub, W - 70, 78)
    stroke_text(d, (W // 2, TOP + MID + 120), sub, fs, WHITE, sw=7)
    d.text((W // 2, H - 60), "문의 010-8216-1253", font=font(40), fill=(220, 220, 220), anchor="mm")
    return im


def thumb(job, photo, logo):
    tt, tm = 590, 740  # 썸네일: 위 3줄 · 가운데 사진 · 아래 같은 3줄
    im = Image.new("RGB", (W, H), (0, 0, 0))
    if photo is not None:
        im.paste(cover(photo, W, tm), (0, tt))
    d = ImageDraw.Draw(im)
    lines = (job.get("thumb") or job["title"])[:3]
    cols = [YEL, WHITE, SKY]
    for block_y in (110, tt + tm + 95):  # 위아래 같은 3줄 반복
        for i, t in enumerate(lines):
            f = fit(d, t, W - 60, 118)
            stroke_text(d, (W // 2, block_y + i * 132), t, f, cols[i % 3], sw=9)
    lw = 260
    lg = logo.resize((lw, round(logo.height * lw / logo.width)))
    plate = Image.new("RGB", (lw + 20, lg.height + 14), (255, 255, 255))
    plate.paste(lg, (10, 7))
    im.paste(plate, (W - lw - 44, tt + 24))
    d.text((W // 2, H - 28), "문의 010-8216-1253", font=font(38), fill=(230, 230, 230), anchor="mm")
    return im


async def tts(text, out):
    import edge_tts
    await edge_tts.Communicate(text, VOICE, rate="+8%").save(out)


def dur(p):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p],
                       capture_output=True, text=True)
    return float(r.stdout.strip() or 0)


def render(job, outdir):
    logo = Image.open(ROOT / "assets/logo.png").convert("RGB")
    tmp = pathlib.Path(tempfile.mkdtemp())
    used, parts, first_photo = set(), [], None
    last = None
    for i, sc in enumerate(job["scenes"]):
        ph = get_photo(sc, used) or last
        last = ph
        first_photo = first_photo or ph
        png, mp3, mp4 = tmp / f"{i}.png", tmp / f"{i}.mp3", tmp / f"{i}.mp4"
        frame(job, sc, ph, logo).save(png)
        asyncio.run(tts(sc["say"], str(mp3)))
        t = dur(str(mp3)) + 0.05  # 마 없이 바로 다음 장면
        # 사진을 아주 천천히 당겨 화면이 멈춰 보이지 않게
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-i", str(png), "-i", str(mp3),
                        "-vf", "scale=1188:2112,zoompan=z='min(zoom+0.0006,1.06)':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30",
                        "-t", f"{t:.2f}", "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p",
                        "-c:a", "aac", "-b:a", "160k", "-ar", "44100", str(mp4)], check=True)
        parts.append(mp4)
    lst = tmp / "list.txt"
    lst.write_text("".join(f"file '{p}'\n" for p in parts))
    out = outdir / f"{job['id']}.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lst),
                    "-c", "copy", "-movflags", "+faststart", str(out)], check=True)
    thumb(job, first_photo, logo).convert("RGB").save(outdir / f"{job['id']}-thumb.jpg", quality=90)
    total = dur(str(out))
    print("영상 완성: %s %.1f초%s" % (out.name, total, "" if total >= 70 else "  (70초 미만 — 대본 보강 필요)"))
    return out, total


def main():
    outdir = ROOT / "out"
    outdir.mkdir(exist_ok=True)
    done = set(sys.argv[1:2] and sys.argv[1].split(",") or [])
    for f in sorted((ROOT / "data/videojobs").glob("*.json")):
        job = json.loads(f.read_text(encoding="utf-8"))
        if job["id"] in done:
            print("이미 만든 영상:", job["id"])
            continue
        _, total = render(job, outdir)
        (outdir / f"{job['id']}.txt").write_text("%.1f" % total)


if __name__ == "__main__":
    main()
