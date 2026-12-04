#!/usr/bin/env python3
"""한국농수산TV 유튜브 → KAF뉴스 영상 자동 연동. 깃허브 액션(.github/workflows/videos.yml)에서 2시간마다 돈다.
유튜브 채널 공개 피드(최신 15편)를 읽어 data/videos.json 에 없는 영상을 분야를 나눠 맨 앞에 넣는다.
  shorts  : 쇼츠 (뉴스·날씨·지원사업 등)
  news    : 롱폼 뉴스·날씨·정책
  lecture : 재배 강의 (재배기술 칸·영상뉴스 '재배 강의')
  voice   : 농민·축산인·어민 현장 인터뷰 (현장의 목소리)
넣지 않는 것: 시세·가격 영상, 제품 홍보(꿀템·다이소·협찬), 거래 끝난 회사 제품 영상.
"""
import http.client, json, pathlib, re, urllib.request, xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
CH = "UCWDRUYPimgcykfULH6J8YsQ"
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}
SKIP = re.compile(r"시세|경락|가격 전망|꿀템|다이소|협찬|광고|모두싹|코리아아그로|글로벌아그로|남해화학|휴바스코리아"
                  r"|얀마|신기종|신제품|출시|휴바이옴|루테온|휴트리|가든파머|카이로스|두루기계|영진로타리|부성바이오|와성원예|아미노|발근")
LECT = re.compile(r"강의|재배|키우기|기르기|비법|방법|관리법|텃밭|베란다|전정|정식|육묘|파종|시비|비료 주|병해충 방제|겨울나기|수확")
VOICE = re.compile(r"인터뷰|농민의 목소리|현장의 목소리|어민|축산인|농가 이야기|농부 이야기|만나다|현장 르포")
FISH = re.compile(r"어민|어업|양식|바다|어선|수산")
LIVE = re.compile(r"축산|한우|돼지|양돈|닭|산란계|젖소|낙농|양봉|가축")


def clean(t):
    t = re.sub(r"\[한국농수산TV\]|#\S+", "", t)
    return re.sub(r"\s+", " ", t).strip(" -|·")


def is_short(vid):
    try:
        c = http.client.HTTPSConnection("www.youtube.com", timeout=20)
        c.request("HEAD", "/shorts/" + vid, headers={"User-Agent": "Mozilla/5.0"})
        return c.getresponse().status == 200
    except Exception:
        return False


def main():
    req = urllib.request.Request("https://www.youtube.com/feeds/videos.xml?channel_id=" + CH, headers={"User-Agent": "Mozilla/5.0"})
    feed = ET.fromstring(urllib.request.urlopen(req, timeout=30).read())
    path = ROOT / "data/videos.json"
    vids = json.loads(path.read_text(encoding="utf-8"))
    have = {v["id"] for v in vids}
    new = []
    for e in feed.findall("a:entry", NS):
        vid = e.find("yt:videoId", NS).text
        raw = e.find("a:title", NS).text or ""
        if vid in have or SKIP.search(raw):
            continue
        title = clean(raw)
        short = is_short(vid) or "#shorts" in raw.lower()
        if short:
            sec = "shorts"
        elif VOICE.search(raw):
            sec = "voice"
        elif LECT.search(raw):
            sec = "lecture"
        else:
            sec = "news"
        v = {"id": vid, "sec": sec, "kind": "shorts" if short else "long", "title": title,
             "date": (e.find("a:published", NS).text or "")[:10]}
        if sec == "voice":
            v["who"] = "fishery" if FISH.search(raw) else "livestock" if LIVE.search(raw) else "farm"
        new.append(v)
    vids = [v for v in new + vids if not SKIP.search(v["title"])]
    seen, uniq = set(), []
    for v in vids:  # 같은 제목은 1편만
        if v["title"] in seen:
            continue
        seen.add(v["title"]); uniq.append(v)
    vids = uniq
    # 분야별 최신 20편만
    out, cnt = [], {}
    for v in vids:
        cnt[v["sec"]] = cnt.get(v["sec"], 0) + 1
        if cnt[v["sec"]] <= 20:
            out.append(v)
    path.write_text("[\n" + ",\n".join(json.dumps(v, ensure_ascii=False) for v in out) + "\n]\n", encoding="utf-8")
    print("유튜브 연동: 새 영상 %d편 %s" % (len(new), [(v["sec"], v["title"][:20]) for v in new]))


if __name__ == "__main__":
    main()
