#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""네이버 데이터랩(쇼핑인사이트·검색어트렌드) 1개월 실측값으로 data/ranking.json 을 만든다.
2026-12-23 회차(2회차). 기간 2026-11-22 ~ 2026-12-22.
원자료: work/datalab_20261223_raw.md · work/datalab_20261223/*.json · trend_raw.json · feed_*.xlsx
직전 회차(1회차) 값: work/ranking_20261217_backup.json — prev(지난 회차 우리 목록 순위)의 근거.
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
NS = "https://search.shopping.naver.com/search/all?query="
OWN = "https://kaftv24.cafe24.com/product/%s"
CP = "https://link.coupang.com/a/%s"

# 자사몰 상품(2026-12-17 자사몰 첫 화면에서 실제 링크 확인 — work/_own_links.json)
import json as _j
_L = _j.loads(pathlib.Path(__file__).resolve().parent.parent.joinpath("work/_own_links.json").read_text(encoding="utf-8")) \
    if pathlib.Path(__file__).resolve().parent.parent.joinpath("work/_own_links.json").exists() else {}
_MALL = pathlib.Path("/workspace/work/_own_links.json")
if _MALL.exists():
    _L = _j.loads(_MALL.read_text(encoding="utf-8"))


# 2026-12-18 대표 지시로 자사몰에서 실제 확인한 상품(가격·재고 포함 확인)
_MALL_NEW = {
    "132": "https://kaftv24.cafe24.com/product/완효성비료/132/category/1/display/2/",
    "144": "https://kaftv24.cafe24.com/product/씨에스타-500ml-해조추출물-50-고함량-국내-추출기술/144/category/66/display/1/",
    "85": "https://kaftv24.cafe24.com/product/모종-활착·뿌리발근-촉진용-해조추출물-켈팍-500ml-정식-직후/85/category/64/display/1/",
    "17": "https://kaftv24.cafe24.com/product/퍼스비컬/17/category/1/display/4/",
    "20": "https://kaftv24.cafe24.com/product/메소나/20/category/81/display/1/",
    "22": "https://kaftv24.cafe24.com/product/랜드콘js/22/category/1/display/4/",
    "50": "https://kaftv24.cafe24.com/product/루멘토-500ml-뿌리발근-미세근-발근촉진-뿌리활착-질소-아미노산-마그네슘-붕소-영양제/50/category/64/display/1/",
    "142": "https://kaftv24.cafe24.com/product/육묘짱-1kg-20-10-20mgote-조성으로-육묘-단계-초기-생육-균형을-빠르게-구축/142/category/66/display/1/",
    "118": "https://kaftv24.cafe24.com/product/싹쓰리충/118/category/1/display/2/",
    "119": "https://kaftv24.cafe24.com/product/싹쓰리층-골드-500ml-유기농-살충제/119/category/28/display/1/",
    "147": "https://kaftv24.cafe24.com/product/깨씨뚝/147/category/28/display/1/",
    "174": "https://kaftv24.cafe24.com/product/가든파머-알비료-250g-화분-완효성-알갱이-비료-베란다-텃밭-분갈이/174/category/90/display/1/",
    "175": "https://kaftv24.cafe24.com/product/가든파머-베란다-화분-시작-키트-알비료뿌리잘나와잎커요-화분-비료-세트/175/category/90/display/1/",
    "176": "https://kaftv24.cafe24.com/product/가든파머-주말농장-510평-키트-한방에끝추비원샷과커요-텃밭-비료-세트/176/category/90/display/1/",
    "177": "https://kaftv24.cafe24.com/product/가든파머-한방에끝-1kg-텃밭-유기질-비료-주말농장-밑거름/177/category/90/display/1/",
    "178": "https://kaftv24.cafe24.com/product/가든파머-기비원샷-1kg-올코팅-완효성-밑거름-비료-텃밭-화분/178/category/90/display/1/",
    "179": "https://kaftv24.cafe24.com/product/가든파머-추비원샷-1kg-수용성-웃거름-칼슘-마그네슘-텃밭-비료/179/category/90/display/1/",
    "180": "https://kaftv24.cafe24.com/product/가든파머-노란칼슘-1kg-입상-칼슘-웃거름-토마토-고추-텃밭/180/category/90/display/1/",
    "181": "https://kaftv24.cafe24.com/product/가든파머-황코팅요소-1kg-완효성-질소-비료-잎채소-텃밭/181/category/90/display/1/",
    "182": "https://kaftv24.cafe24.com/product/가든파머-베스트유기-1kg-입상-유기질-비료-텃밭-화분-밑거름/182/category/90/display/1/",
    "183": "https://kaftv24.cafe24.com/product/가든파머-뿌리잘나와-100ml-뿌리-활력-액상-비료-모종-분갈이-몸살/183/category/90/display/1/",
    "184": "https://kaftv24.cafe24.com/product/가든파머-잎커요-100ml-잎에-주는-액상-비료-상추-쌈채소-엽면시비/184/category/90/display/1/",
    "185": "https://kaftv24.cafe24.com/product/가든파머-과커요-100ml-열매-크기-품질-액상-비료-방울토마토-고추-딸기/185/category/90/display/1/",
    "186": "https://kaftv24.cafe24.com/product/가든파머-아미참피언-100ml-아미노산-식물-종합-활력제/186/category/90/display/1/",
    "187": "https://kaftv24.cafe24.com/product/가든파머-아미칼마붕-100ml-아미노산-칼슘-마그네슘-붕소-액상-비료/187/category/90/display/1/",
    "188": "https://kaftv24.cafe24.com/product/가든파머-아미65-500ml-고농도-아미노산-액상-비료-텃밭-화분/188/category/90/display/1/",
    "189": "https://kaftv24.cafe24.com/product/가든파머-씨에스타-500ml-해조추출물-액상-비료-텃밭-화분-몸살-회복/189/category/90/display/1/",
    "190": "https://kaftv24.cafe24.com/product/가든파머-플라워나라-500ml-꽃-개화-착과-영양제-스프레이-토마토-고추-딸기-화분/190/category/90/display/1/",
}


def _own(no):
    """자사몰 상품 링크 — 추적 파라미터(icid)만 떼고 그대로 쓴다."""
    if str(no) in _MALL_NEW:
        return _MALL_NEW[str(no)]
    return _L[no].split("?")[0]


# 직전 회차(2026-12-17 · 1회차) data/ranking.json 의 우리 목록 순위 — 변동 배지(▲▼·NEW)의 prev.
# 여기 없는 keyword 는 이번 회차 NEW(prev=None).
PREV = {
    # 영양제·비료
    "식물영양제": 1, "복합비료": 2, "뿌리발근제": 3, "유박비료": 4, "석회고토": 5,
    "질산칼슘": 6, "오스모코트": 7, "토양활성제": 8, "하이포넥스": 9, "해조추출물": 10,
    # 묘종·종자
    "항암배추": 1, "딸기모종": 2, "양파모종": 3, "고추냉이모종": 4, "상추모종": 5, "만차랑단호박": 6,
    # 농자재
    "비닐하우스": 1, "부직포": 2, "미니비닐하우스": 3, "조립식비닐하우스": 4, "볏짚": 5,
    "미니온실": 6, "비닐하우스비닐": 7, "하우스비닐": 8, "제초매트": 9, "온실하우스": 10,
    # 농기계 (원예공구 1~10 = 1~10위, 예초기 1~10 = 11~20위)
    "전지가위": 1, "비료살포기": 2, "염화칼슘살포기": 3, "풍년에코텍": 4, "전동전지가위": 5,
    "잔가지파쇄기": 6, "중고트랙터": 7, "화신가위": 8, "전동가위": 9, "압축분무기": 10,
    "엔진전정기": 11, "예초기": 12, "전기예초기추천신상": 13, "전정기엔진": 14, "예초기안전날구매": 15,
    "제초기": 16, "2행정엔진오일": 17, "엔진예초기": 18, "예초기날": 19, "제노아예초기": 20,
    # 사료
    "닭사료": 1, "건초": 2, "사일리지": 3, "조사료": 4, "소사료": 5, "돼지사료": 6, "배합사료": 7,
    # 농약·방제
    "제초제": 1, "농약": 2, "톱신페스트": 3, "살충제": 4, "석회유황합제": 5, "토양살충제": 6, "살균제": 7,
}

P = {
    "ami65_500": _own("126"),
    "ami65_1l": OWN % "%EC%95%84%EB%AF%B865-1%EB%A6%AC%ED%84%B0-%EA%B3%A0%EB%86%8D%EB%8F%84-%EC%95%84%EB%AF%B8%EB%85%B8%EC%82%B0-%EB%B6%95%EC%86%8C-%EB%AF%B8%EB%9F%89%EC%9A%94%EC%86%8C-%EB%B3%B5%ED%95%A9%EB%B9%84%EB%A3%8C/128/category/64/display/1/",
    "multifeed25": _own("84"),
    "kelpak": _own("82"),
    "kelpak500": _own("85"),
    "gwanggaeto": _own("94"),
    "hicao": _own("138"),
    "multicoat": _own("83"),
    "cstar1l": _own("139"),
    "cstar500": _own("144"),
    "escort": _own("132"),
    "pusbicool": _own("17"),
    "mesona": _own("20"),
    "landcon": _own("22"),
    "lumento500": _own("50"),
    "yukmyo": _own("142"),
    "ssak3chung": _own("118"),
    "ssak3gold": _own("119"),
    "kkaessittuk": _own("147"),
    "azmo": _own("27"),
    "myeolgyuni": _own("127"),
    "whitepowder": _own("13"),
    "seeder": _own("12"),
    "transplanter": _own("16"),
    "g174": _own("174"), "g175": _own("175"), "g176": _own("176"), "g177": _own("177"),
    "g178": _own("178"), "g179": _own("179"), "g180": _own("180"), "g181": _own("181"),
    "g182": _own("182"), "g183": _own("183"), "g184": _own("184"), "g185": _own("185"),
    "g186": _own("186"), "g187": _own("187"), "g188": _own("188"), "g189": _own("189"),
    "g190": _own("190"),
}


def ow(name, short, price, href):
    """자사몰 상품 하나 — 이름·짧은 버튼명·가격(원)·링크."""
    return {"name": name, "short": short, "price": price, "href": href}
NARION = CP % "jsFu0VBLQO"      # 나리온 21V 전동 전지가위 풀세트
CAS = CP % "juGPazMHOS"         # 카스 디지털 온습도계 T023


def it(rank, kw, dr, field, note, own=None, coupang=None, tags=None, index=None, owns=None, label=None):
    links = {"naver": NS + kw.replace(" ", "%20")}
    if owns:
        links["owns"] = owns
        own = own or owns[0]["href"]
    if own:
        links["own"] = own
    if coupang:
        links["coupang"] = coupang
    d = {"rank": rank, "keyword": kw, "datalabRank": dr, "field": field, "prev": PREV.get(kw), "note": note, "links": links}
    if label:
        d["label"] = label
    if tags:
        d["tags"] = tags
    if index is not None:
        d["index"] = index
    return d


FERT = "화분영양제/비료"
SEED = "씨앗/모종"
MAT = "원예부자재"
TOOL = "원예공구"
MOW = "예초기"

fertilizer = [
    it(1, "식물영양제", 1, FERT, "지난주에 이어 이번 주에도 이 분야 1위. 텃밭·화분·과수 모두 같은 말로 찾는다.",
       owns=[ow("아미65 500ml", "아미65 500ml", 22000, P["ami65_500"]),
             ow("가든파머 아미65 500ml", "가든파머 아미65", 8000, P["g188"]),
             ow("가든파머 아미참피언 100ml", "가든파머 아미참피언", 5000, P["g186"])],
       tags=["아미노산·미량요소", "가든파머 소포장"]),
    it(2, "토양활성제", 3, FERT, "지난주 8위에서 3위로 뛰었다(검색 순위 12위→3위). 미생물·효소로 토양을 살리는 제품군. 상품명이 제각각이라 '토양활성제'로 뭉쳐 검색된다. 자사몰은 고농축 미생물제 퍼스비컬과 균제 메소나로 연결합니다.",
       owns=[ow("퍼스비컬 (고농축 미생물제)", "퍼스비컬", 25000, P["pusbicool"]),
             ow("메소나 (균제)", "메소나", 26000, P["mesona"])],
       tags=["미생물·균제"]),
    it(3, "뿌리발근제", 5, FERT, "정식·이식 직후 활착을 노리는 검색. 모종 철(2~4월)보다 겨울 삽목·과수 이식에서 먼저 오른다.",
       owns=[ow("켈팍 1L", "켈팍 1L", 49500, P["kelpak"]),
             ow("켈팍 500ml", "켈팍 500ml", 28000, P["kelpak500"]),
             ow("가든파머 뿌리잘나와 100ml", "가든파머 뿌리잘나와", 5000, P["g183"]),
             ow("루멘토 500ml", "루멘토 500ml", 12000, P["lumento500"])],
       tags=["활착·발근", "가든파머 뿌리잘나와"]),
    it(4, "복합비료", 6, FERT, "NPK를 한 포에 담은 비료. 웃거름·추비용 수용성 제품이 상위에 붙는다. 지난주 2위에서 4위로 내려왔다.",
       owns=[ow("하이파 멀티피드 25kg", "하이파 멀티피드 25kg", 154000, P["multifeed25"]),
             ow("가든파머 추비원샷 1kg", "가든파머 추비원샷", 6000, P["g179"]),
             ow("가든파머 기비원샷 1kg", "가든파머 기비원샷", 7000, P["g178"])],
       tags=["수용성 NPK", "가든파머 소포장"]),
    it(5, "유박비료", 7, FERT, "유기질(유박) 비료. 냄새·발효 정도를 후기로 확인하는 축이라 상품명보다 '유박'으로 검색된다.",
       owns=[ow("슈퍼 광개토 15kg", "슈퍼 광개토 15kg", 27000, P["gwanggaeto"]),
             ow("가든파머 한방에끝 1kg", "가든파머 한방에끝", 6000, P["g177"]),
             ow("가든파머 베스트유기 1kg", "가든파머 베스트유기", 5000, P["g182"])],
       tags=["유기농업자재", "가든파머 텃밭"]),
    it(6, "질산칼슘", 9, FERT, "칼슘 결핍(배꼽썩음·열과) 대응 질산칼슘. 엽면시비·관비용 소포장이 많다.",
       owns=[ow("하이CaO 23 4L", "하이CaO 23 4L", 33000, P["hicao"]),
             ow("가든파머 노란칼슘 1kg", "가든파머 노란칼슘", 8000, P["g180"])],
       tags=["칼슘 결핍", "가든파머 노란칼슘"]),
    it(7, "메네델", 11, FERT, "이번 주 새로 10위 안에 든 검색어. 2가철 이온(Fe++)을 뿌리로 바로 흡수시키는 식물활력제로, 삽목·정식·이식 직후 발근·활착과 수세 회복에 쓴다. 일반 비료·농약과 다른 축이라 상품명 '메네델'로 직접 찾는다. 자사몰은 같은 용도의 켈팍·루멘토·가든파머 뿌리잘나와로 연결합니다.",
       owns=[ow("켈팍 1L", "켈팍 1L", 49500, P["kelpak"]),
             ow("켈팍 500ml", "켈팍 500ml", 28000, P["kelpak500"]),
             ow("루멘토 500ml", "루멘토 500ml", 12000, P["lumento500"]),
             ow("가든파머 뿌리잘나와 100ml", "가든파머 뿌리잘나와", 5000, P["g183"])],
       tags=["식물활력제", "발근·활착"]),
    it(8, "석회고토", 12, FERT, "산성토양 개량용 고토석회. 지난주 5위에서 8위로 내려왔다(검색 순위 8위→12위). 논·밭갈이 전 살포 수요가 12월에 먼저 움직인다.",
       owns=[ow("하이CaO 23 4L", "하이CaO 23 4L", 33000, P["hicao"])],
       tags=["칼슘 23%"]),
    it(9, "하이포넥스", 14, FERT, "수경·관비용 고농도 수용성 비료의 대표 상품명. 시설재배 농가가 상품명으로 바로 찾는다.",
       owns=[ow("하이파 멀티피드 25kg", "하이파 멀티피드 25kg", 154000, P["multifeed25"]),
             ow("육묘짱 1kg", "육묘짱 1kg", 11000, P["yukmyo"]),
             ow("가든파머 추비원샷 1kg", "가든파머 추비원샷", 6000, P["g179"])],
       tags=["관비·수경", "육묘짱"]),
    it(10, "오스모코트", 15, FERT, "수지피복 완효성 비료의 대표 검색어. 지난주 7위에서 15위로 내려왔지만 화분·육묘 상토부터 고추 두둑까지 같은 수요다. 자사몰은 도프의 6개월 완효성 비료 20kg로, 화분용은 가든파머 알비료로 연결합니다.",
       owns=[ow("완효성비료 20kg (6개월)", "완효성비료 20kg", 93500, P["escort"]),
             ow("가든파머 알비료 250g", "가든파머 알비료", 6000, P["g174"])],
       tags=["6개월 완효성", "완효성비료"], label="완효성비료"),
]

seed = [
    it(1, "항암배추", 4, SEED, "기능성 성분을 앞세운 배추 품종. 상위 40위에서 가장 높은 채소 작목이다.", P["transplanter"], tags=["모종 이식"]),
    it(2, "딸기모종", 9, SEED, "딸기 정식은 9~10월이지만 묘 보관·2차 정식 문의로 겨울에도 검색이 남는다. 지난주 11위에서 9위로 올랐다.", P["transplanter"]),
    it(3, "양파모종", 17, SEED, "중부 이남 양파 육묘·정식 시기(10~11월)가 끝난 뒤에도 추위 피해 문의로 이어진다. 지난주 12위에서 17위로 내려왔다."),
    it(4, "상추모종", 24, SEED, "시설·텃밭 상추 모종. 겨울 시설재배용으로 상위 40위 안에 남았다."),
    it(5, "만차랑단호박", 37, SEED, "당도 높은 단호박 품종명으로 검색되는 축. 종자·모종 문의가 함께 붙는다.", P["seeder"], tags=["파종기"]),
]

material = [
    it(1, "비닐하우스", 1, MAT, "이 분야 1위. 규격(폭·길이)·골조 자재까지 같은 말로 검색된다."),
    it(2, "조립식비닐하우스", 2, MAT, "파이프 프레임 조립형. 판매처마다 구성이 달라 규격 확인이 필수다. 지난주 4위에서 2위로 올라섰다."),
    it(3, "부직포", 3, MAT, "겨울 보온덮개용 부직포. 평량(㎡당 무게)으로 사양을 고른다."),
    it(4, "미니비닐하우스", 4, MAT, "텃밭용 소형 터널하우스. 12월 한파 대비 수요가 집중된다."),
    it(5, "볏짚", 6, MAT, "축사 깔짚·보온용 볏짚. 겨울철에 단가가 오르는 품목."),
    it(6, "비닐하우스비닐", 7, MAT, "교체용 하우스 비닐. 두께(0.1·0.15mm)와 내후성 등급을 확인해야 한다."),
    it(7, "미니온실", 8, MAT, "가정·소규모 온실. 육묘·월동용으로 미니하우스와 같이 검색된다."),
    it(8, "제초매트", 9, MAT, "과수원·밭 고랑 잡초 차단 매트. 겨울에도 깔아 두는 자재라 수요가 꾸준하다."),
    it(9, "하우스비닐", 10, MAT, "위와 같은 수요의 다른 표기. 검색어가 둘로 갈려 순위가 나뉜다."),
    it(10, "온실하우스", 11, MAT, "온실·하우스를 함께 부르는 표기. 소형 조립 온실 검색이 붙는다."),
]

machine = [
    it(1, "비료살포기", 1, TOOL, "밑거름·웃거름 살포기. 엔진식과 수동식이 같은 말로 검색된다. 지난주 2위에서 1위로 올라섰다."),
    it(2, "풍년에코텍", 2, TOOL, "농기구 브랜드명으로 검색되는 축. 동력 분무기·살포기 라인이 주력. 지난주 4위에서 2위."),
    it(3, "전지가위", 3, TOOL, "과수 전정의 기본 공구. 지난주 1위에서 3위로 내려왔지만 12월 전정철 상위권이다.", None, NARION, tags=["나리온 21V"]),
    it(4, "염화칼슘살포기", 4, TOOL, "제설용 염화칼슘 살포기. 12월 한파·폭설에 순위가 급등하는 계절 품목."),
    it(5, "전동전지가위", 5, TOOL, "충전식 전정가위. 손목 부담을 줄이려는 50~60대 농가가 많이 찾는다.", None, NARION, tags=["충전식"]),
    it(6, "전동가위", 6, TOOL, "전동전지가위의 줄임 표기. 같은 수요가 세 갈래로 나뉘어 순위가 분산된다. 지난주 9위에서 6위로 올랐다.", None, NARION),
    it(7, "잔가지파쇄기", 7, TOOL, "전정 뒤 가지를 잘게 부수는 파쇄기. 전정철과 함께 검색이 는다."),
    it(8, "중고트랙터", 8, TOOL, "트랙터 신품 가격(5,000만~6,500만원대) 부담에 중고 검색이 상위에 붙는다."),
    it(9, "압축분무기", 9, TOOL, "손펌프 압축 분무기. 방제·엽면시비 소면적 작업용. 지난주 10위에서 9위."),
    it(10, "화신가위", 10, TOOL, "국산 전정가위 브랜드명 검색. 전지가위와 같은 수요의 브랜드 축. 지난주 8위에서 10위."),
    it(11, "엔진전정기", 1, MOW, "예초기 분야 1위. 엔진 전정기·예초기 겸용 장비 검색이 몰린다."),
    it(12, "예초기", 2, MOW, "예초기 대표 검색어. 2월부터 본격 상승하고 겨울엔 정비·부품 검색이 붙는다."),
    it(13, "전기예초기추천신상", 3, MOW, "추천·신상 키워드가 붙은 롱테일. 전기식 예초기를 찾는 흐름."),
    it(14, "전정기", 4, MOW, "이번 주 새로 들어온 검색어. 가지치기용 전동·엔진 전정기를 '전정기' 한 단어로 찾는 축으로, 예초기 분야 5위 '전정기엔진'과 같은 수요다."),
    it(15, "전정기엔진", 5, MOW, "엔진식 전정기. 전지가위(수동·충전)와 다른 축으로 검색된다."),
    it(16, "예초기안전날구매", 6, MOW, "안전날만 따로 사는 수요. 소모품 검색이 상위에 오른다."),
    it(17, "제초기", 7, MOW, "제초기(풀깎기) 표기. 예초기와 같은 수요의 다른 이름."),
    it(18, "엔진예초기", 8, MOW, "가솔린 엔진 예초기. 넓은 면적 작업용."),
    it(19, "예초기날", 9, MOW, "날(칼날·나일론) 소모품. 안전날과 함께 소모품 축을 이룬다."),
    it(20, "제노아예초기", 10, MOW, "제노아 브랜드 예초기 검색."),
]

feed = [
    it(1, "닭사료", None, "검색어트렌드", "검색량 지수 59.5로 이 묶음에서 압도적 1위. 소규모·뒷마당 사육 수요가 섞여 있다.", index=59.5),
    it(2, "건초", None, "검색어트렌드", "지수 24.8. 소·말·반려동물 건초 수요가 함께 잡힌다.", index=24.8),
    it(3, "사일리지", None, "검색어트렌드", "지수 16.6. 옥수수·볏짚 사일리지 담근 뒤 관리 문의가 겨울에 이어진다.", index=16.6),
    it(4, "조사료", None, "검색어트렌드", "지수 14.5. 겨울 조사료 수급·가격 문의.", index=14.5),
    it(5, "소사료", None, "검색어트렌드", "지수 3.5. 실제 구매는 배합사료 상호명으로 이뤄져 검색량이 적다.", index=3.5),
    it(6, "돼지사료", None, "검색어트렌드", "지수 2.9. 자가배합 농가 위주로 검색된다.", index=2.9),
    it(7, "배합사료", None, "검색어트렌드", "지수 0.9. 대부분 사료회사 상호(품명)로 주문해 일반 검색은 적다.", index=0.9),
]

protect = [
    it(1, "제초제", None, "검색어트렌드", "지수 72.5로 이 묶음 1위. 겨울엔 과수원·하우스 주변 잡초 방제 문의.", index=72.5),
    it(2, "농약", None, "검색어트렌드", "지수 61.9. 품목명보다 '농약'으로 먼저 찾는 검색.", index=61.9),
    it(3, "톱신페스트", None, "검색어트렌드", "지수 39.1. 살균제 상품명 검색(쇼핑인사이트 화분영양제/비료 4위).", index=39.1),
    it(4, "살충제", None, "검색어트렌드", "지수 35.6. 겨울 시설재배 해충(진딧물·총채·응애) 대응 검색. 자사몰은 유기농 살충제 싹쓰리층 골드와 식물추출물 싹쓰리충으로 연결합니다.", index=35.6,
       owns=[ow("싹쓰리층 골드 500ml (유기농 살충제)", "싹쓰리층 골드", 30000, P["ssak3gold"]),
             ow("싹쓰리충 500ml (식물추출물)", "싹쓰리충", 33000, P["ssak3chung"])],
       tags=["유기농자재"]),
    it(5, "토양살충제", None, "검색어트렌드", "지수 33.0(교차 정규화). 정식 전 토양 처리용. 쇼핑인사이트 화분영양제/비료 10위. 지난주 6위에서 5위로 올라섰다.", index=33.0),
    it(6, "석회유황합제", None, "검색어트렌드", "지수 32.9(교차 정규화). 월동기 동해·병해 방제용으로 12~2월에 집중된다. 쇼핑인사이트 화분영양제/비료 8위. 지난주 5위와 0.1 차이 접전.", index=32.9,
       owns=[ow("아즈모엠지 1kg (유황 입제)", "아즈모엠지 1kg", 19800, P["azmo"])],
       tags=["유황 입제"]),
    it(7, "살균제", None, "검색어트렌드", "지수 10.5. 병해 이름(흰가루·탄저·노균)으로 먼저 검색해 일반 검색량은 적다. 자사몰은 멸규니·흰가루박사·깨씨뚝으로 연결합니다.", index=10.5,
       owns=[ow("멸규니 500ml (유기농자재)", "멸규니 500ml", 33000, P["myeolgyuni"]),
             ow("흰가루박사 500ml", "흰가루박사", 29700, P["whitepowder"]),
             ow("깨씨뚝 (깨씨무늬병 방제)", "깨씨뚝", 40000, P["kkaessittuk"])],
       tags=["유기농자재"]),
]

# 데이터랩 1개월 순위(상위 40위)에 들지 않았지만 농가가 상시 찾는 품목 — 순위를 주장하지 않고 '검색용'으로만 붙인다.
RELATED = {
    "fert": ["퇴비", "유박", "요소비료", "황산가리", "붕소비료", "미량요소"],
    "seed": ["고추모종", "대파모종", "수박모종", "참외모종", "오이모종", "고구마순"],
    "mat": ["상토", "멀칭비닐", "관수자재", "차광막", "결속기", "하우스밴드"],
    "mac": ["트랙터", "경운기", "관리기", "동력분무기", "이앙기", "파종기"],
    "feed": ["옥수수사일리지", "사료첨가제", "TMR", "광물질첨가제", "비육사료"],
    "prot": ["응애약", "진딧물약", "노균병약", "흰가루병약", "유기농자재", "살포기"],
}


doc = {
    "updated": "2026-12-23",
    "week": "2026년 12월 4주차 (2회차)",
    "title": "실시간 농어민 검색순위",
    "period": {"from": "2026-11-22", "to": "2026-12-22", "preset": "최근 1개월", "label": "2026.11.22 ~ 12.22 · 최근 1개월"},
    "source": {
        "name": "네이버 데이터랩 쇼핑인사이트 · 분야별 인기검색어",
        "url": "https://datalab.naver.com/shoppingInsight/sCategory.naver",
        "trendUrl": "https://datalab.naver.com/keyword/trendSearch.naver",
        "how": "분야통계 > 검색어 통계에서 1분류·2분류(필요 시 3분류)를 고르고 기간을 '1개월'로 조회. 기기·성별·연령은 전체, TOP 500 중 1~2페이지를 읽었다. 데이터랩에 분야가 없는 축산 사료·농약은 검색어트렌드(같은 1개월)로 상대 검색량을 재서 교차 검증했다.",
    },
    "method": "순위는 판매 실적이 아니라 **네이버 데이터랩 쇼핑인사이트의 최근 1개월 인기검색어 클릭 순위**다. 데이터랩 화면의 '1개월' 프리셋은 조회일 전날까지(2026.11.22~12.22)를 잡는다. 1회차와 같은 카테고리·같은 분야를 다시 조회해 지난주 순위와 비교했고, 항목의 prev(지난 회차 우리 목록 순위)로 ▲▼·NEW를 계산했다. 카테고리별 분야가 하나로 정해지지 않는 경우(농기계는 '원예공구'와 '예초기', 농약은 검색어트렌드)는 각 항목에 어느 분야·몇 위인지 함께 적었다.",
    "collectedAt": "2026-12-23 10:05~10:20 (KST)",
    "mallCheckedAt": "2026-12-23 10:15 KST",
    "mallNote": "자사몰 상품명·가격은 2026-12-23 자사몰(kaftv24.cafe24.com) 상품 페이지 서른여섯 개를 직접 열어 확인했고 표시가가 같았습니다. 표시가는 변동될 수 있습니다.",
    "filterRule": "판매처·브랜드 이름만 검색되는 말(태민농자재)과 다른 분야 품목(톱신페스트·석회유황합제·토양살충제=농약)은 해당 분야로 옮겼다. 영양제·비료는 화분영양제/비료 1~20위에서 판매처명·농약 품목과 소매점 자체 상표의 가정용 소포장 영양제 검색어(다이소식물영양제, 13위)를 빼고 비료·영양제 10개를 뽑았다. 묘종·종자 분야는 상위 40위 중 농가가 실제 재배하는 채소·작목 모종만 추렸다(관상 화훼·구근·제라늄류 제외). 지난 회차 목록에 있던 항목이 이번 상위 10개 밖으로 밀리면 목록에서 빠진다(해조추출물 16위, 고추냉이모종 40위 밖, 2행정엔진오일 11위). 각 항목의 '데이터랩 N위'가 실제 분야 순위다.",
    "disclosure": "이 페이지의 쿠팡 링크 중 '제휴'로 표시한 것은 쿠팡 파트너스 활동의 일환으로 일정액의 수수료를 제공받는다. 제휴 표시가 없는 쿠팡·네이버 링크는 수수료와 무관한 검색 이동이며, 자사몰 링크는 한국농수산TV가 직접 판매하는 상품이다. 순위는 광고비와 무관하며, 돈을 받고 순위를 올려 드리지 않는다.",
    "basisChanged": False,
    "categories": [
        {"id": "fertilizer", "name": "영양제·비료", "emoji": "🌱", "field": "생활/건강 > 정원/원예용품 > 화분영양제/비료", "fieldCid": "50001804", "query": "화분영양제/비료", "basis": "데이터랩 쇼핑인사이트 · 화분영양제/비료 · 최근 1개월 1~15위 중 비료·영양제 10개", "items": fertilizer, "related": RELATED["fert"]},
        {"id": "seed", "name": "묘종·종자", "emoji": "🌶️", "field": "생활/건강 > 원예/식물 > 씨앗/모종", "fieldCid": "50001805", "query": "씨앗/모종", "basis": "데이터랩 쇼핑인사이트 · 씨앗/모종 · 최근 1개월 상위 40위 중 농가 작목 모종", "items": seed, "related": RELATED["seed"]},
        {"id": "material", "name": "농자재", "emoji": "🧰", "field": "생활/건강 > 정원/원예용품 > 원예부자재", "fieldCid": "50001796", "query": "원예부자재", "basis": "데이터랩 쇼핑인사이트 · 원예부자재 · 최근 1개월 1~11위", "items": material, "related": RELATED["mat"]},
        {"id": "machine", "name": "농기계", "emoji": "🚜", "field": "생활/건강 > 공구 > 원예공구 + 예초기", "fieldCid": "50001024", "query": "원예공구·예초기", "basis": "데이터랩 쇼핑인사이트 · 원예공구 1~10위 + 예초기 1~10위 (최근 1개월)", "items": machine, "related": RELATED["mac"]},
        {"id": "feed", "name": "사료", "emoji": "🐄", "field": "검색어트렌드 · 축산 사료 분야 없음", "fieldCid": None, "query": "사료", "basis": "데이터랩 검색어트렌드 최근 1개월 일평균 상대지수(일 최다 검색일=100)", "items": feed, "related": RELATED["feed"]},
        {"id": "protect", "name": "농약·방제", "emoji": "🛡️", "field": "검색어트렌드 · 농약 분야 없음", "fieldCid": None, "query": "농약·방제", "basis": "데이터랩 검색어트렌드 최근 1개월 일평균 상대지수 + 쇼핑인사이트 화분영양제/비료 내 농약 품목 순위", "items": protect, "related": RELATED["prot"]},
    ],
    "gardenFarmer": {
        "title": "🪴 베란다·텃밭 소포장 가든파머",
        "lead": "화분·베란다·주말농장처럼 적은 양만 쓸 때 고르는 가든파머입니다. 100ml~1kg 소포장, 5,000~16,000원대라 처음 텃밭·베란다를 시작해도 부담이 적습니다.",
        "categoryUrl": "https://kaftv24.cafe24.com/category/%EA%B0%80%EB%93%A0%ED%8C%8C%EB%A8%B8-%ED%85%83%EB%B0%AD%C2%B7%EB%B2%A0%EB%9E%80%EB%8B%A4/90/",
        "categoryLabel": "가든파머 17종 전체 보기 ›",
        "checkedAt": "2026-12-23",
        "items": [
            {"no": 175, "tag": "베란다", "name": "베란다 화분 시작 키트", "copy": "알비료+뿌리잘나와+잎커요 3종", "price": 15000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/efff1a701b1d0f6314e3767f42bd489a.jpg", "url": P["g175"]},
            {"no": 176, "tag": "텃밭", "name": "주말농장 5~10평 키트", "copy": "한방에끝+추비원샷+과커요 3종", "price": 16000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/75e567e683ae6f07e5e13fac4a85fb26.jpg", "url": P["g176"]},
            {"no": 174, "tag": "화분", "name": "알비료 250g", "copy": "화분에 20~30알, 120일 이상 완효성", "price": 6000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/88aa019eac6d2fdb1d5267ad1382c1d5.jpg", "url": P["g174"]},
            {"no": 183, "tag": "뿌리", "name": "뿌리잘나와 100ml", "copy": "잔뿌리 발달·분갈이·몸살", "price": 5000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/ba382cdb945abf2453042d2905f5330c.jpg", "url": P["g183"]},
            {"no": 184, "tag": "잎채소", "name": "잎커요 100ml", "copy": "잎에 빠르게 스며드는 엽면 영양제", "price": 5000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/19ab781ab5f1ae59bc3738c7bc56d0e0.jpg", "url": P["g184"]},
            {"no": 185, "tag": "열매", "name": "과커요 100ml", "copy": "열매 크기·품질, 방울토마토·고추", "price": 5000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/0f41bdfb3f81be553dae7f12258b3a7b.jpg", "url": P["g185"]},
            {"no": 189, "tag": "해조", "name": "씨에스타 500ml", "copy": "해조추출물 50% 이상, 몸살 회복", "price": 7000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/59ca29d7eb10c02fbef540d04f88fbc8.png", "url": P["g189"]},
            {"no": 188, "tag": "아미노산", "name": "아미65 500ml", "copy": "총 아미노산 65% 고농도, 텃밭용", "price": 8000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/0256e5bec8ba47774814f284a21ade50.jpg", "url": P["g188"]},
            {"no": 180, "tag": "칼슘", "name": "노란칼슘 1kg", "copy": "빠른 흡수 입상 칼슘, 토마토·고추", "price": 8000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/072871cae88334515dbc9e05e5c3b6a1.jpg", "url": P["g180"]},
            {"no": 190, "tag": "꽃·착과", "name": "플라워나라 500ml", "copy": "꽃떨이 예방·수정·착과 스프레이", "price": 8000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/8a61a504583645f47b6621abd3f90af8.png", "url": P["g190"]},
            {"no": 177, "tag": "텃밭", "name": "한방에끝 1kg", "copy": "텃밭 유기질 밑거름, 주말농장용", "price": 6000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/1cf0c0b00219d1aa6ce1b15d7cd99669.jpg", "url": P["g177"]},
            {"no": 178, "tag": "밑거름", "name": "기비원샷 1kg", "copy": "올코팅 완효성 밑거름, 화분·텃밭", "price": 7000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/604de598d3bc6365bb9cf5cd341b77b3.jpg", "url": P["g178"]},
            {"no": 179, "tag": "웃거름", "name": "추비원샷 1kg", "copy": "100% 수용성, 칼슘·마그네슘 웃거름", "price": 6000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/7bf7080da1756782bfec0e5e42a93274.jpg", "url": P["g179"]},
            {"no": 181, "tag": "질소", "name": "황코팅요소 1kg", "copy": "천천히 녹는 완효성 질소, 잎채소", "price": 7000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/d46f01d2bf15ab3db87250f5c4cd5dc7.jpg", "url": P["g181"]},
            {"no": 182, "tag": "유기질", "name": "베스트유기 1kg", "copy": "속효성+완효성 입상 유기질 밑거름", "price": 5000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/c3c66b36e739a7858294e50d2f6f030f.jpg", "url": P["g182"]},
            {"no": 186, "tag": "활력", "name": "아미참피언 100ml", "copy": "아미노산 식물 종합 활력제", "price": 5000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/106e56e726eac51c8ee213357c45285e.jpg", "url": P["g186"]},
            {"no": 187, "tag": "칼슘", "name": "아미칼마붕 100ml", "copy": "아미노산·칼슘·마그네슘·붕소 한 번에", "price": 5000, "img": "https://kaftv24.cafe24.com/web/product/big/202612/16cda7cec94ca53bd9750284063923d7.jpg", "url": P["g187"]},
        ],
    },
    "editorPicks": [
        {"cat": "machine", "name": "나리온 21V 전동 전지가위 풀세트(배터리 2개+하드케이스)", "price": 208000,
         "note": "12월 전정철 대표 검색어 '전지가위'(원예공구 3위). 상품평 900건대, 국내 A/S.", "link": NARION, "linkKind": "coupang"},
        {"cat": "fertilizer", "name": "아미65 1L 고농도 아미노산·붕소 미량요소 복합비료", "price": 44000,
         "note": "1순위 검색어 '식물영양제'. 총 아미노산 65%·유리아미노산 40%.", "link": P["ami65_1l"], "linkKind": "own"},
        {"cat": "material", "name": "카스 디지털 온습도계 T023", "price": 9870,
         "note": "하우스·저온저장고 온습도 관리용. 만 원 이하 로켓배송.", "link": CAS, "linkKind": "coupang"},
    ],
    "machinery": {
        "title": "국내 트랙터·이앙기 제조사 매출·점유율과 주력 모델",
        "basis": "2025 사업연도 확정 결산(대동·TYM·LS엠트론·한국구보다 2025.12, 얀마 2024.4~2025.3, 아세아텍 2024.7~2025.6) · 점유율은 대동기어 증권신고서(2026-05-22) 추정, 5개사 기준",
        "market": "2025년 국내 농기계 시장 2조 8,786억 원(전년 -4.2%), 농협 구매 20,803대(-4.7%)·6,850억 원, 트랙터 10,200대(브랜드 추정), 정부 융자 공급 7,453억 원, 수출 13.67억 달러(+12.2%)",
        "makers": [
            {"rank": 1, "name": "대동", "listed": "코스피 000490", "revenue_eok": 14847, "op_income_eok": 312, "op_margin_pct": 2.1, "net_income_eok": -299, "domestic_pct": 23.2, "models": "트랙터 LK280(28마력)·RX730(74마력, 2019년 농협 융자 단일모델 1위 401대)·HX1400-A(142마력, 국내 최초 3단계 자율작업) / 이앙기 DRP80(D) 8조"},
            {"rank": 2, "name": "LS엠트론", "listed": "비상장", "revenue_eok": 11177, "op_income_eok": 439, "op_margin_pct": 3.9, "net_income_eok": 6, "domestic_pct": 34.0, "models": "트랙터 MT5/MT4(74·59~69마력, 자동수평제어)·MT7.115(117마력) / 이앙기 없음(트랙터 중심)"},
            {"rank": 3, "name": "TYM", "listed": "코스피 002900", "revenue_eok": 9294, "op_income_eok": 641, "op_margin_pct": 6.9, "net_income_eok": 401, "domestic_pct": 26.2, "models": "트랙터 T4058P(58마력, 2025 베스트셀러)·T70(70마력)·T5088(88마력) / 이앙기 RGO-690DL 6조 자율주행"},
            {"rank": 4, "name": "한국구보다", "listed": "비상장", "revenue_eok": 2426, "op_income_eok": 116, "op_margin_pct": 4.8, "net_income_eok": 98, "domestic_pct": 100.0, "models": "트랙터 MR627/677/707(63~73마력)·MR1157H(115마력) / 이앙기 KNW8S·KNW10S(10조는 국내 최초)"},
            {"rank": 5, "name": "얀마농기코리아", "listed": "비상장", "revenue_eok": 2264, "op_income_eok": 84, "op_margin_pct": 3.7, "net_income_eok": 64, "domestic_pct": 100.0, "models": "트랙터 YT470A(70마력, RTK 직진보조)·YT5113A(113마력) / 이앙기 YR8DA-R 8조(RTK 7cm)"},
            {"rank": 6, "name": "아세아텍", "listed": "코스닥 050860", "revenue_eok": 1133, "op_income_eok": 40, "op_margin_pct": 3.5, "net_income_eok": 28, "domestic_pct": 99.2, "models": "관리기·승용관리기 중심(트랙터·이앙기 주력 아님)"},
        ],
        "share": {
            "tractor": [{"maker": "대동", "pct": 38.1}, {"maker": "LS엠트론", "pct": 24.8}, {"maker": "TYM", "pct": 18.5}],
            "transplanter": [{"maker": "얀마농기코리아", "pct": 27.8}, {"maker": "TYM", "pct": 25.1}, {"maker": "한국구보다", "pct": 21.5}],
        },
        "loan": "2026년 정부 융자 예시 — 50~55마력 트랙터 2,714만 원, 60~70마력 4,116만 원(금리 2.0%), 자율작업 옵션은 +20%. 참고 2025년 평균 판매가: 대동 트랙터 6,567만 원, 콤바인 7,949만 원, 이앙기 2,710만 원.",
        "caveat": "모델별 국내 판매 대수·순위는 공식 집계가 없다. 점유율은 추정치이며 TYM·LS의 2·3위 순서는 추정기관에 따라 뒤집힌다(GTM 브랜드 추정: Kioti 36.3%·TYM 27.0%·LS 21.1%).",
        "sourceFile": "work/agri_machinery_makers_ranking_20261217.json",
    },
    "pesticideGuide": {
        "headline": "농약은 '검색 1위'와 '온라인 구매'가 다릅니다",
        "body": "데이터랩에서 가장 많이 검색되는 말은 제초제·농약·톱신페스트·살충제 같은 일반명이지만, 농약은 취급자 교육 이수와 판매업 등록이 있어야 팔 수 있어 온라인몰은 성분·품목명을 앞세운 일부 제품만 취급합니다. 이 표의 '최저가'는 네이버 쇼핑 검색 이동이고, 구매 전 농협자재센터·시판상에서 품목명(예: 톱신페스트)과 작물 등록 여부를 확인해야 합니다.",
        "where": ["농협자재센터·지역 농협 판매점(품목 상담·등록작물 확인)", "시판상(농약 판매업 등록 업체)", "온라인은 유기농자재·친환경 자재 중심(자사몰 멸규니·아즈모엠지 등)"],
        "safety": ["작물별 등록 여부와 희석배수를 라벨에서 확인", "방제복·마스크·장갑 착용, 바람 없는 시간대 살포", "살포 후 잔류(안전사용기준) 일수 지키기", "빈 병·봉지는 시·군 수거함으로"],
        "searchedKeywords": ["제초제", "농약", "톱신페스트", "살충제", "석회유황합제", "토양살충제", "살균제"],
    },
}

(ROOT / "data/ranking.json").write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
n = sum(len(c["items"]) for c in doc["categories"])
print("wrote data/ranking.json · categories", len(doc["categories"]), "· items", n)
