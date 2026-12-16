#!/usr/bin/env python3
"""도매시장 주요 작물 시세 수집 — data/market_prices.json 을 만든다.

자료: 전국 공영도매시장(서울가락·부산엄궁·대전오정·인천남촌 등) 경매 실거래.
     값은 aT 도매시장 통합홈페이지(https://at.agromarket.kr)가 공개하는 경락정보이며,
     수집은 그 데이터를 그대로 중계하는 farmmorning.com 공개 GraphQL 로 한다.
     (KAMIS·농넷·at.agromarket.kr 은 이 실행 환경에서 접속이 막혀 있다 — 2026-12-17 확인)

계산: 품목별 그날 경매 줄의 (총금액 합 ÷ 총물량 합) = 물량가중 평균 원/kg.
     전일 대비는 직전 거래일의 같은 계산값과 비교한다. 추정·보간은 하지 않는다.
     가공·절임·수입 품종은 뺀다(신선 경락가만).

실행: python3 tools/fetch_market.py          (오늘 기준, 없으면 직전 거래일로 물러남)
     python3 tools/fetch_market.py 2026-12-16
"""
import json, re, ssl, sys, time, datetime, pathlib, statistics, urllib.request, urllib.error

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "data/market_prices.json"
KST = datetime.timezone(datetime.timedelta(hours=9))
API = "https://api.farmmorning.com/graphql"
SOURCE = "aT 도매시장 통합홈페이지 전국 공영도매시장 실시간 경매정보"
SOURCE_URL = "https://at.agromarket.kr/domeinfo/sanRealtime.do"
VIA = "farmmorning.com 공개 GraphQL(aT 경락데이터 중계)"
UA = "Mozilla/5.0 (compatible; KAFnews-market/1.0; +https://kafnews.co.kr)"

ITEMS = [
    # name(표시) crop(조회 품목명) exclude(품종 제외어) note
    {"name": "배추", "crop": "배추", "ex": ["절임", "수입", "우거지", "뿌리", "배양채"],
     "box": 10, "note": "10kg 상자 환산"},
    {"name": "무", "crop": "무", "ex": ["수입", "무순", "우거지"], "box": 20, "note": "20kg 상자 환산"},
    {"name": "양파", "crop": "양파", "ex": ["수입", "가공"], "box": 20, "note": "20kg 망 환산"},
    {"name": "대파", "crop": "대파", "ex": ["수입", "가공"], "box": 1, "note": "kg당"},
    {"name": "딸기", "crop": "딸기", "ex": ["수입", "가공", "냉동"], "box": 1, "note": "kg당"},
    {"name": "사과", "crop": "사과", "ex": ["수입", "가공"], "box": 10, "note": "10kg 상자 환산"},
    {"name": "건고추", "crop": "건고추", "ex": ["수입", "가공"], "box": 1, "note": "kg당"},
]

PAGE = 3000        # 한 번에 받는 경매 줄 수
MAX_PAGES = 4      # 딸기처럼 줄이 많은 품목은 이만큼 페이징
SLEEP = 2.0        # 요청 간격(초) — 상대 서버 부담을 줄인다
MIN_ROWS = 3       # 이보다 적게 잡히면 '표본 적음'으로 표시

SSL_CTX = ssl.create_default_context()
SSL_CTX.check_hostname = False
SSL_CTX.verify_mode = ssl.CERT_NONE     # 이 환경의 TLS 가로채기 대응(공개 데이터 조회)


def log(*a):
    print(*a, flush=True)


def gql(query, timeout=60):
    body = json.dumps({"query": query}).encode()
    req = urllib.request.Request(API, data=body, headers={
        "Content-Type": "application/json", "User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as r:
        data = json.loads(r.read().decode("utf-8"))
    if data.get("errors"):
        raise RuntimeError(data["errors"][0].get("message", "graphql error"))
    return data.get("data") or {}


def rows(crop, date, pages=MAX_PAGES):
    """그날 그 품목의 경매 줄 전부(최대 pages 쪽)."""
    out, after = [], None
    for i in range(pages):
        aft = ', after:"%s"' % after if after else ""
        q = ('{ marketPricesV3(cropName:"%s", varietyName:"전체", date:"%s", first:%d%s){'
             ' pageInfo{ hasNextPage endCursor } edges{ node{ marketName productName varietyName'
             ' std unitPrice totalAmount2 totalQty2 } } } }' % (crop, date, PAGE, aft))
        g = gql(q).get("marketPricesV3") or {}
        edges = g.get("edges") or []
        out += [e["node"] for e in edges]
        pi = g.get("pageInfo") or {}
        if not edges or not pi.get("hasNextPage"):
            break
        after = pi.get("endCursor")
        time.sleep(SLEEP)
    return out


def clean(nodes, ex):
    keep = []
    for n in nodes:
        name = (n.get("productName") or "") + " " + (n.get("varietyName") or "")
        if any(w in name for w in ex):
            continue
        if not n.get("totalQty2") or not n.get("totalAmount2"):
            continue
        keep.append(n)
    return keep


def summarize(nodes):
    amt = sum(n["totalAmount2"] for n in nodes)
    qty = sum(n["totalQty2"] for n in nodes)
    if not qty or not amt:
        return None
    mkt, var = {}, {}
    for n in nodes:
        mkt[n["marketName"]] = mkt.get(n["marketName"], 0) + n["totalQty2"]
        var[n["varietyName"]] = var.get(n["varietyName"], 0) + n["totalQty2"]
    top = sorted(mkt.items(), key=lambda kv: -kv[1])[:3]
    return {
        "price": round(amt / qty),
        "qtyTon": round(qty / 1000, 1),
        "rows": len(nodes),
        "topVariety": max(var.items(), key=lambda kv: kv[1])[0] if var else "",
        "markets": [{"name": k, "qtyTon": round(v / 1000, 1)} for k, v in top],
    }


def pick_trade_date(today):
    """기준일 정하기 — 집계가 덜 끝난 날(반입·경락 일부만 올라온 날)은 건너뛴다.

    배추 하루 경매물량을 최근 9일치로 보고, 앞선 날들의 중앙값의 60%에 못 미치면
    "아직 집계 중"으로 보고 하루 더 물러난다. (2026-12-17 01:30 확인: 12-16은 123t만
    올라와 있었고 12-15는 996t — 이런 날을 그대로 쓰면 평균가가 크게 왜곡된다.)
    """
    seen = []
    for i in range(9):
        day = (today - datetime.timedelta(days=i)).isoformat()
        time.sleep(SLEEP if i else 0)
        try:
            q = sum(n["totalQty2"] or 0 for n in rows("배추", day, pages=2))
        except Exception as e:
            log("물량 확인 실패 %s: %s" % (day, e))
            q = 0
        seen.append((day, q))
    full = [q for _, q in seen[1:7] if q > 0]
    ref = statistics.median(full) if full else 0
    log("배추 일별 물량: " + ", ".join("%s %.0ft" % (d, q / 1000) for d, q in seen))
    for day, q in seen:
        if q > 0 and (ref == 0 or q >= 0.6 * ref):
            return day, q, ref
    return None, 0, ref


def prev_trade_day(date, crop, back=6):
    """date 이전 거래일 중 그 품목 경매 줄이 충분히 있던 날(기준일보다 앞선 날이라 집계는 끝나 있다)."""
    d = datetime.date.fromisoformat(date)
    for i in range(1, back + 1):
        day = (d - datetime.timedelta(days=i)).isoformat()
        time.sleep(SLEEP)
        rs = clean(rows(crop, day, pages=2), [])
        if len(rs) >= MIN_ROWS:
            return day
    return None


def main():
    today = datetime.datetime.now(KST).date()
    if len(sys.argv) > 1 and re.match(r"^\d{4}-\d{2}-\d{2}$", sys.argv[1]):
        today = datetime.date.fromisoformat(sys.argv[1])

    # 1) 기준일: 집계가 끝난 가장 최근 거래일(오늘 → 최대 9일 전).
    trade, tq, ref = pick_trade_date(today)
    if not trade:
        log("기준일을 찾지 못했습니다 — 시세 수집 중단(기존 파일 유지)")
        return 1
    latest = today.isoformat()
    log("기준일 %s (배추 %.0ft)" % (trade, tq / 1000))

    # 2) 품목별 계산
    items, prev_days = [], set()
    for it in ITEMS:
        time.sleep(SLEEP)
        try:
            cur = summarize(clean(rows(it["crop"], trade), it["ex"]))
        except Exception as e:
            log("  %s 조회 실패: %s" % (it["name"], e))
            cur = None
        if not cur:
            log("  %s — 기준일 거래 없음(생략)" % it["name"])
            continue
        time.sleep(SLEEP)
        try:
            pd = prev_trade_day(trade, it["crop"])
            prev = summarize(clean(rows(it["crop"], pd, pages=MAX_PAGES), it["ex"])) if pd else None
        except Exception as e:
            log("  %s 전일 조회 실패: %s" % (it["name"], e))
            pd, prev = None, None
        if pd:
            prev_days.add(pd)
        row = {
            "name": it["name"], "unit": "원/kg", "price": cur["price"],
            "boxLabel": it["note"],
            "boxPrice": cur["price"] * it["box"] if it["box"] > 1 else None,
            "qtyTon": cur["qtyTon"], "rows": cur["rows"],
            "topVariety": cur["topVariety"], "markets": cur["markets"],
            "prevDate": pd, "prevPrice": (prev or {}).get("price"),
            "thin": cur["rows"] < MIN_ROWS,
        }
        if prev and prev.get("price"):
            row["change"] = cur["price"] - prev["price"]
            row["changePct"] = round((cur["price"] - prev["price"]) / prev["price"] * 100, 1)
        items.append(row)
        log("  %-4s %6d원/kg  전일 %s (%s%%)  물량 %.1ft  %d줄" % (
            it["name"], cur["price"], row.get("prevPrice", "-"), row.get("changePct", "-"),
            cur["qtyTon"], cur["rows"]))

    if len(items) < 3:
        log("품목이 %d개만 잡혔습니다 — 실패로 보고 기존 파일 유지" % len(items))
        return 1

    doc = {
        "updated": datetime.datetime.now(KST).isoformat(timespec="seconds"),
        "tradeDate": trade,
        "latestDate": latest,
        "incomplete": bool(latest and trade != latest),
        "prevDates": sorted(prev_days),
        "unit": "원/kg",
        "source": SOURCE,
        "sourceUrl": SOURCE_URL,
        "collectedVia": VIA,
        "method": "품목별 당일 경매 줄의 총금액 합 ÷ 총물량 합(물량가중 평균). 가공·절임·수입 품종 제외.",
        "note": ("%s일 경락 자료가 아직 다 올라오지 않아 직전 거래일(%s) 기준으로 보여 줍니다. " % (latest, trade) if latest and trade != latest else "") +
                "당일 경매는 채소 새벽 3시경, 과일 오전 9~11시경 확정됩니다. 잠정치일 수 있습니다.",
        "items": items,
    }
    tmp = OUT.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    tmp.replace(OUT)
    log("저장: data/market_prices.json (%d품목, 기준일 %s)" % (len(items), trade))
    return 0


if __name__ == "__main__":
    sys.exit(main())
