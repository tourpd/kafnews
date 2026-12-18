# 🏹 KAF 카테고리 정보 헌터 (8개 카테고리 + 해외농업)

조세환 대표님 지시(2026-12-19 01:03): "내가 모르더라도 클라우드에 시켜서 이런 반복적이고 정보를 헌터할 헌터를 만들어서 계속 자동으로 정보를 각 카테고리별로 운영하게 시스템을 만들어라"

KAF뉴스 8개 카테고리(`농정·정책`, `지원사업`, `날씨·재해`, `축산`, `수산·어촌`, `산림`, `재배기술`, `농자재·농기계`)에
`해외농업`을 더한 **9개 트랙**을 0원 Python 표준 라이브러리만으로 자동 사냥한다.
대표님이 유튜브 링크를 직접 찾아 보내지 않아도, 아래 원천을 스스로 뒤져 KAF뉴스 3대 기둥
(피해예방·돈되는뉴스·농민손익) 기준 점수를 매기고, 기존 기사·대기열과 중복을 걸러
카테고리별 상위 후보를 `data/hunter_queue.json`에 남긴다.

## 구성

| 파일 | 역할 |
| --- | --- |
| `tools/category_hunter.py` | 수집·분류·점수·중복제거·대기열 저장·GitHub Issue 등록 (stdlib 전용) |
| `data/hunter_queue.json` | 헌터 대기열(카테고리별 상위 후보 + pending + seen) |
| `docs/hunter.workflow.yml` | GitHub Actions 워크플로 원본 — **저장소 `.github/workflows/hunter.yml`로 설치해야 매 2시간 자동 실행** |
| `work/kaf_category_hunter_imac_setup.md` | 아이맥(`funtoryui-imac`) 클로드용 설치 지시문 (5분 작업함 감시 + 2시간 로컬 헌터 + claude -p 기사·쇼츠·비공개 업로드) |

## 수집 원천 (0원·공개 피드)

1. **Google News RSS** — 카테고리별 한국어 검색어 9개 (최근 2~3일)
2. **농업 언론 RSS** — 한국농어민신문(`cdn.agrinet.co.kr`), 농업인신문(`cdn.nongupin.co.kr`)
3. **YouTube 공개 피드(최신 15편)**
   - 방송사: KBS News, MBCNEWS, YTN, 연합뉴스TV, 대구MBC뉴스 — 제목에 농수산 키워드가 있는 것만 통과
   - 농업 언론·기관: 한국농어민신문, 농민신문, 농촌진흥청, 농촌진흥청 농사로TV, 해양수산부, 산림청, 기상청
4. **정책브리핑 korea.kr 공식 보도자료** 목록 1~5쪽 (공공누리) — 농수산 관련 부처·키워드만 통과

## 점수 (KAF뉴스 3대 기둥 가중치)

| 기둥 | 예시 키워드·가중치 |
| --- | --- |
| 피해예방 | 회생·부도·파산 +6 / 특보·경보·주의보 +5 / 대설·한파·태풍·산불·산사태 등 +4 / 병해충·구제역·조류인플루엔자·ASF 등 +4 / 긴급·피해·중단 +3 |
| 돈되는뉴스 | 보조금·지원금·직불금·지원사업 +5 / 마감·접수·신청·공모 +3 / 임박·선정·융자·환급·감면 +3 |
| 농민손익 | 급락·폭락·급등 +5 / 시세·가격·수매·출하 +2 / 관세·수출·수입 +2 / 인상·인하·원가·사료값 +3 / 회생·매각·인수·유증 +4 |

여기에 최신 보너스(3h +4, 12h +3, 24h +2, 48h +1), 출처 보너스(공식 +2, 유튜브·언론 +1),
유튜브 조회수 보너스(1천 +1 ~ 50만 +4), 카테고리 일치 보너스를 더한다.
`priority: high`는 12점 이상 또는 긴급 키워드+9점 이상, `breaking: true`는 긴급 키워드+10점 이상.

## 중복 제거

- URL 정규화 일치 (`articles.json` 기사 + 기존 `hunter_queue.json`)
- 제목 정규화 일치·포함·유사도(`difflib.SequenceMatcher` ≥ 0.74)
- 핵심 토큰 겹침: `보조사업→지원사업`, `법정관리→회생` 같은 동의어 정규화, 복합어 어간(`회생절차→회생`) 추출
  - 사건 키워드(회생·구제역·조류인플루엔자·산불·적조·소나무재선충병 등) 공유 → 같은 사건으로 제외
  - 공모 키워드(보조금·지원사업·농정시책 등) 3개 이상 + 유사도 0.4 이상 → 같은 사업으로 제외
  - 일반 토큰 2개 이상·3개 이상 겹침 규칙
- 처리한 항목 ID는 `seen`(최근 8000개)에 남겨 다음 회차에 다시 올라오지 않게 한다.
- 같은 기사가 여러 원천에 있으면 **공식 발표(korea.kr) → 언론 원문 RSS → 유튜브 → Google News** 순으로 대표를 선점한다.
- 해외 단독 사건(정상 외교·해외 산사태 애도 등)은 농수산 단어가 제목에 없으면 거른다.

## 실행

```bash
# 1) 검증만 (파일 저장·이슈 없음)
python3 tools/category_hunter.py --dry-run

# 2) 대기열 저장 (data/hunter_queue.json)
python3 tools/category_hunter.py

# 3) 대기열 저장 + 고득점 후보 GitHub Issue 등록 (라벨 hunter)
python3 tools/category_hunter.py --create-issues --issue-min-score 10 --issue-max 6
```

옵션: `--out PATH`(대기열 경로), `--articles PATH|URL`(기본 `data/articles.json`, 없으면 `https://kafnews.co.kr/data/articles.json`),
`--max-age-hours 72`, `--per-category 5`, `--issue-min-score 10`, `--issue-max 6`, `--no-youtube`, `--no-gnews`.
이슈 제목 형식: `🏹 [헌터/카테고리명] 제목`, 라벨 `hunter`.

## GitHub Actions 설치 (현재 막힌 부분)

`.github/workflows/hunter.yml`:
- `cron: '15 */2 * * *'` (매 2시간 15분) + `workflow_dispatch`
- `tools/category_hunter.py --create-issues --issue-min-score 10 --issue-max 6` 실행
- `data/hunter_queue.json` 변경 시 커밋·푸시 (rebase 재시도 3회)
- 실행 로그는 Actions Step Summary에 남는다.

**2026-12-19 01:27 기준 푸시 차단:** 저장소 쓰기에 쓰는 GitHub App(Pickle 연결)에
`workflows` 권한이 없어 `.github/workflows/` 파일 추가가 거부된다.
- `git push` → `refusing to allow a GitHub App to create or update workflow ... without workflows permission`
- Contents API(PUT) → `403 Resource not accessible by integration`

해결 방법(둘 중 하나, 대표님/메인 확인 필요):
1. GitHub 웹에서 `docs/hunter.workflow.yml` 내용을 복사해 `.github/workflows/hunter.yml` 새 파일로 커밋.
2. Pickle GitHub App 설치 설정에서 `Workflows: Read and write` 권한을 허용한 뒤
   `git add .github/workflows/hunter.yml && git commit && git push`.

그 전까지는 아래 둘로 같은 주기를 돌린다.
- **아이맥 launchd**(`work/kaf_category_hunter_imac_setup.md`): 2시간마다 로컬 `category_hunter.py` → `claude -p` 기사·쇼츠 → 유튜브 **비공개** 업로드
- **피클 예약 작업 초안** `scheduled-actions/🏹-kaf-카테고리-정보-헌터/`(every 2h, 등록은 메인에서)

## `hunter_queue.json` 포맷과 피클 감시 호환

```json
{
  "format": "kafnews-hunter-queue-v1",
  "updated": "2026-12-19 01:25 KST",
  "stats": {"collected": 778, "duplicates": 314, "new": 464, "pending": 45, "issued_this_run": 0},
  "categories": {"policy": {"name": "농정·정책", "collected": 138, "duplicates": 47, "new": 91, "top": [...]}, ...},
  "pending": [
    {
      "id": "h_1bde7ec527", "kind": "hunter", "category": "weather", "category_name": "날씨·재해",
      "cat": "weather", "date": "2026-12-18", "breaking": true,
      "priority": "high", "score": 16.0, "breakdown": {...}, "matched": ["경보", "가뭄"],
      "title": "12월 가뭄 예·경보 발표", "lead": "...", "url": "...",
      "source": "정책브리핑 · 행정안전부", "source_type": "official",
      "published": "2026-12-18 09:00", "views": null,
      "found_at": "2026-12-19 01:25", "state": "queued"
    }
  ],
  "seen": ["h_..."]
}
```

`pending` 항목은 기존 피클 감시 state(`kafnews_watch.json`)의
`{id, date, cat, breaking, title, lead, url}` 키를 그대로 포함하므로 그대로 합쳐 쓸 수 있다.

### `🚨 KAF뉴스 속보·마감임박 자동 전개/action.md`에 추가할 연결 규칙 초안

> (action.md는 메인 조율 영역이라 수정하지 않고 초안만 남긴다.)

```text
- 헌터 대기열 연결: `kafnews-repo/data/hunter_queue.json`(라이브 raw:
  https://raw.githubusercontent.com/tourpd/kafnews/main/data/hunter_queue.json )의
  `pending` 중 `state=="queued"`, `score>=12`, `breaking==true` 인 항목을
  `kafnews_watch.json`의 pending과 함께 검토한다. 시급도는 score 내림차순.
  처리한 헌터 항목은 `kafnews-repo/data/hunter_queue.json`에서 `state:"issued"`로 표시(또는 별도 기록)하고
  기사화할 때는 원문 링크·출처를 반드시 대조한다. 헌터는 후보 제안까지만 하며
  공개 발행·공개 업로드는 대표님 검수 승인 후 기존 규칙대로 한다.
```
