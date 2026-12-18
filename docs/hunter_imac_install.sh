#!/bin/bash
# 🏹 KAF 카테고리 정보 헌터 — 아이맥(funtoryui-imac) 설치 스크립트 (macOS)
# 설치 내용
#   1) ~/kafnews-hunter/category_hunter.py  (GitHub raw에서 최신본 내려받기)
#   2) ~/kafnews-hunter/kaf_claude_workbox.sh   — 00_대표실/클로드_작업지시/ 5분 감시 → claude -p → 클로드_결과/
#   3) ~/kafnews-hunter/kaf_category_hunter.sh  — 2시간마다 로컬 헌터 → 고득점 후보 claude -p 기사·쇼츠·유튜브 비공개 업로드
#   4) ~/Library/LaunchAgents/com.kafnews.claude-workbox.plist  (300초)
#      ~/Library/LaunchAgents/com.kafnews.category-hunter.plist (7200초)
#
# 사용:  bash kaf_category_hunter_imac_install.sh
# 검증:  bash ~/kafnews-hunter/kaf_category_hunter.sh --dry-run
set -u

ROOT="$HOME/kafnews-hunter"
LOG_DIR="$ROOT/logs"
mkdir -p "$ROOT" "$LOG_DIR" "$ROOT/done" "$ROOT/locks" "$ROOT/산출물" "$HOME/Library/LaunchAgents"
RAW="https://raw.githubusercontent.com/tourpd/kafnews/main/tools/category_hunter.py"

echo "== 1) category_hunter.py 내려받기 =="
if curl -fsSL "$RAW" -o "$ROOT/category_hunter.py.new"; then
  if python3 -m py_compile "$ROOT/category_hunter.py.new" 2>/dev/null; then
    mv "$ROOT/category_hunter.py.new" "$ROOT/category_hunter.py"
    chmod +x "$ROOT/category_hunter.py"
    echo "ok: $ROOT/category_hunter.py"
  else
    echo "warn: 새 파일 컴파일 실패 — 기존 파일 유지"
    rm -f "$ROOT/category_hunter.py.new"
  fi
else
  echo "warn: GitHub raw 내려받기 실패 — 기존 파일이 있으면 그것으로 계속"
  rm -f "$ROOT/category_hunter.py.new"
fi

echo "== 2) 5분 작업함 감시 스크립트 작성 =="
cat > "$ROOT/kaf_claude_workbox.sh" <<'WORKBOX'
#!/bin/bash
# KAF뉴스 클로드 작업함 5분 감시 (아이맥 funtoryui-imac)
# 00_대표실/클로드_작업지시/ 의 새 .md/.txt 를 찾아 claude -p 로 실행하고 결과를 00_대표실/클로드_결과/ 에 저장한다.
set -u
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$HOME/.local/bin:$HOME/.npm-global/bin:$PATH"
ROOT="$HOME/kafnews-hunter"
LOGDIR="$ROOT/logs"; mkdir -p "$LOGDIR" "$ROOT/done" "$ROOT/locks"
LOG="$LOGDIR/workbox.log"
log(){ echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >> "$LOG"; }

find_drive_root(){
  for cand in \
    "$HOME"/Library/CloudStorage/GoogleDrive-*/'내 드라이브'/00_대표실 \
    "$HOME"/Library/CloudStorage/GoogleDrive-*/'My Drive'/00_대표실 \
    "$HOME"/'Google Drive'/'내 드라이브'/00_대표실 \
    "$HOME"/'Google Drive'/'My Drive'/00_대표실 ; do
    if [ -d "$cand/클로드_작업지시" ]; then printf '%s\n' "$cand"; return 0; fi
  done
  return 1
}
DRIVE_ROOT="$(find_drive_root)" || { log "드라이브 00_대표실을 찾지 못함"; exit 0; }
INBOX="$DRIVE_ROOT/클로드_작업지시"
RESULTS="$DRIVE_ROOT/클로드_결과"
mkdir -p "$RESULTS" 2>/dev/null || true

# 중복 실행 방지(5분 간격이 겹칠 때)
if ! mkdir "$ROOT/locks/workbox.lock" 2>/dev/null; then exit 0; fi
trap 'rmdir "$ROOT/locks/workbox.lock" 2>/dev/null' EXIT

CLAUDE_BIN="$(command -v claude || true)"
if [ -z "$CLAUDE_BIN" ]; then
  for c in "$HOME/.local/bin/claude" "$HOME/.claude/local/claude" /opt/homebrew/bin/claude /usr/local/bin/claude; do
    [ -x "$c" ] && CLAUDE_BIN="$c" && break
  done
fi
if [ -z "$CLAUDE_BIN" ]; then log "claude CLI를 찾지 못함 — 건너뜀"; exit 0; fi

run_claude(){
  local prompt="$1"
  if command -v gtimeout >/dev/null 2>&1; then
    gtimeout 2400 "$CLAUDE_BIN" -p "$prompt"
  elif command -v timeout >/dev/null 2>&1; then
    timeout 2400 "$CLAUDE_BIN" -p "$prompt"
  else
    perl -e 'alarm shift; exec @ARGV' 2400 "$CLAUDE_BIN" -p "$prompt"
  fi
}

for f in "$INBOX"/*.md "$INBOX"/*.txt; do
  [ -e "$f" ] || continue
  base="$(basename "$f")"
  case "$base" in READY.md|.*|*_처리완료*) continue;; esac
  sig="$(printf '%s|%s|%s' "$base" "$(stat -f %m "$f" 2>/dev/null || echo 0)" "$(stat -f %z "$f" 2>/dev/null || echo 0)")"
  h="$(printf '%s' "$sig" | shasum -a 256 | awk '{print $1}')"
  [ -f "$ROOT/done/$h" ] && continue
  [ -f "$ROOT/done/$h.err" ] && continue
  ts="$(date '+%Y%m%d_%H%M')"
  out="$RESULTS/${base%.*}_결과_${ts}.md"
  log "시작: $base → $out"
  prompt="$(cat "$f")

---
[아이맥 클로드 작업 규칙 — 자동 5분 작업함]
- 위 지시문을 이 아이맥에서 실제로 실행하고, 실행 결과 요약을 마크다운 보고서로 작성하라.
- 결과 보고서(및 산출 파일)는 $out 경로에 저장하라.
- 공개 업로드·공개 발행·결제·삭제는 대표님 검수 전 금지. 유튜브 업로드는 비공개(unlisted)만 허용.
- 막히면 무엇이 막혔는지와 필요한 조치를 보고서에 적어라."
  if run_claude "$prompt" > "$out" 2>>"$LOG"; then
    touch "$ROOT/done/$h"
    log "완료: $base → $out"
  else
    touch "$ROOT/done/$h.err"
    log "실패: $base (같은 파일은 다시 시도하지 않음 — 지시문을 수정해 다시 넣으면 새 작업으로 처리)"
  fi
done
WORKBOX
chmod +x "$ROOT/kaf_claude_workbox.sh"
echo "ok: $ROOT/kaf_claude_workbox.sh"

echo "== 3) 2시간 카테고리 헌터 스크립트 작성 =="
cat > "$ROOT/kaf_category_hunter.sh" <<'HUNTER'
#!/bin/bash
# KAF 카테고리 정보 헌터 — 2시간마다 로컬 실행 + claude -p 기사·쇼츠 초안·유튜브 비공개 업로드
set -u
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$HOME/.local/bin:$HOME/.npm-global/bin:$PATH"
ROOT="$HOME/kafnews-hunter"
LOGDIR="$ROOT/logs"; mkdir -p "$LOGDIR" "$ROOT/산출물" "$ROOT/locks"
LOG="$LOGDIR/hunter.log"
log(){ echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >> "$LOG"; }

RAW="https://raw.githubusercontent.com/tourpd/kafnews/main/tools/category_hunter.py"
# 0) 스크립트 자동 갱신(실패해도 기존 것으로 계속)
if curl -fsSL "$RAW" -o "$ROOT/category_hunter.py.new" 2>/dev/null; then
  if python3 -m py_compile "$ROOT/category_hunter.py.new" 2>/dev/null; then mv "$ROOT/category_hunter.py.new" "$ROOT/category_hunter.py"; fi
else
  rm -f "$ROOT/category_hunter.py.new"
fi

# --dry-run: 수집·점수·중복제거만 검증(저장·이슈·claude 없음)
if [ "${1:-}" = "--dry-run" ]; then
  python3 "$ROOT/category_hunter.py" --dry-run --out "/tmp/kaf_hunter_dryrun_$$.json" \
    --articles "https://kafnews.co.kr/data/articles.json" --per-category 3
  exit $?
fi

# 중복 실행 방지
if ! mkdir "$ROOT/locks/hunter.lock" 2>/dev/null; then exit 0; fi
trap 'rmdir "$ROOT/locks/hunter.lock" 2>/dev/null' EXIT

# 1) 헌터 실행 → ~/kafnews-hunter/hunter_queue.json
{
  echo "=== $(date '+%F %T') 헌터 시작 ==="
  python3 "$ROOT/category_hunter.py" --out "$ROOT/hunter_queue.json" \
    --articles "https://kafnews.co.kr/data/articles.json" --per-category 5 --max-age-hours 72
  echo "=== $(date '+%F %T') 헌터 끝 ==="
} >> "$LOG" 2>&1

# 2) 고득점 신규 후보(10점 이상, 미처리)로 claude 작업지시 프롬프트 만들기
TS="$(date '+%Y%m%d_%H%M')"
PROMPT="$ROOT/산출물/claude_prompt_${TS}.md"
OUTDIR="$ROOT/산출물/$TS"
mkdir -p "$OUTDIR"
python3 - "$ROOT/hunter_queue.json" "$ROOT/agent_done.json" "$PROMPT" "$OUTDIR" "$TS" <<'PY'
import json, sys
qpath, donepath, promptpath, outdir, ts = sys.argv[1:6]
q = json.load(open(qpath, encoding='utf-8'))
try: done = set(json.load(open(donepath, encoding='utf-8')))
except Exception: done = set()
cands = [p for p in q.get('pending', []) if p.get('state') == 'queued'
         and p.get('score', 0) >= 10 and p.get('id') not in done]
cands = sorted(cands, key=lambda x: -x.get('score', 0))[:3]
if not cands:
    open(promptpath, 'w', encoding='utf-8').write('NO_CANDIDATES\n')
    print('agents: no candidates')
    sys.exit(0)
L = []
L.append('# KAF뉴스 정보 헌터 — 아이맥 클로드 작업 지시문 (%s)' % ts)
L.append('')
L.append('너는 아이맥에서 도는 KAF뉴스 정보 헌터 작업자다. 아래 고득점 후보를 취재·검수해 **초안**을 만들고,')
L.append('쇼츠가 나오면 유튜브에는 반드시 **비공개(unlisted)** 로만 업로드하라. 공개 전환·공개 발행·SNS 게시는 절대 금지(대표님 검수 후).')
L.append('')
L.append('## KAF뉴스 규칙 요약')
L.append('- 3대 기둥: 피해예방·돈되는뉴스·농민손익. 표준어. 숫자·기간·대상·신청처는 원문에서 확인하고 근거 링크를 적는다.')
L.append('- 기사 형식: 제목 · 리드(핵심 수치·기간) · 5문단 내외 본문 · 출처 링크.')
L.append('- 쇼츠: 9:16 세로 45~60초. 상단 큰 썸네일형 타이틀(주어 생략 금지·의문형 훅), 하단 문장성분 자막,')
L.append('  한지원 앵커+현장 기자 투트랙, 자료화면 위 무언 공백 0초, 마지막 클로징 멘트, 컷 사이 정적 0.3초 이상 금지.')
L.append('- 영상 끝 멘트: "더 많은 농어업 정보는 KAF뉴스에서 보실 수 있고, 내 지역과 작물에 딱 맞는 맞춤 뉴스도 직접 설정해서 받아보실 수 있습니다."')
L.append('- 쇼츠 고정댓글: KAF뉴스 원문 링크 + 카톡 제보 링크(https://pf.kakao.com/_tySHxj/chat)')
L.append('- 결과물 저장: %s/ (기사 초안 .md, 쇼츠 대본·업로드 세트 .md, 렌더 mp4)' % outdir)
L.append('- 유튜브 업로드는 기존 아이맥 업로드 도구(uploader.py 등)로 privacyStatus=unlisted. 영상 ID를 보고서에 적어라.')
L.append('- 확실하지 않은 사실은 "확인 필요"로 표시하라. 공개 업로드·공개 발행은 절대 하지 말라.')
L.append('')
L.append('## 오늘의 고득점 후보 (%d건)' % len(cands))
for i, c in enumerate(cands, 1):
    L.append('')
    L.append('### %d) [%s] %s (%s점)' % (i, c.get('category_name'), c.get('title'), c.get('score')))
    L.append('- 출처: %s · %s' % (c.get('source'), c.get('published')))
    L.append('- 원문: %s' % c.get('url'))
    L.append('- 요약: %s' % (c.get('lead') or ''))
    L.append('- 매칭 키워드: %s' % ', '.join(c.get('matched') or []))
    L.append('- 후보 ID: %s' % c.get('id'))
L.append('')
L.append('작업을 마치면 후보 ID별로 `기사 초안 / 쇼츠 대본 / 비공개 업로드 여부와 영상 ID`를 보고하라.')
open(promptpath, 'w', encoding='utf-8').write('\n'.join(L))
print('agents: %d candidates → %s' % (len(cands), promptpath))
PY

if [ -s "$PROMPT" ] && [ "$(cat "$PROMPT")" != "NO_CANDIDATES" ]; then
  CLAUDE_BIN="$(command -v claude || true)"
  if [ -z "$CLAUDE_BIN" ]; then
    for c in "$HOME/.local/bin/claude" "$HOME/.claude/local/claude" /opt/homebrew/bin/claude /usr/local/bin/claude; do
      [ -x "$c" ] && CLAUDE_BIN="$c" && break
    done
  fi
  if [ -n "$CLAUDE_BIN" ]; then
    OUT="$ROOT/산출물/claude_result_${TS}.md"
    log "claude 시작: $PROMPT"
    if perl -e 'alarm shift; exec @ARGV' 3600 "$CLAUDE_BIN" -p "$(cat "$PROMPT")" > "$OUT" 2>>"$LOG"; then
      log "claude 완료: $OUT"
      python3 - "$ROOT/hunter_queue.json" "$ROOT/agent_done.json" <<'PY'
import json, sys
q = json.load(open(sys.argv[1], encoding='utf-8'))
p = sys.argv[2]
try: done = json.load(open(p, encoding='utf-8'))
except Exception: done = []
ids = [x['id'] for x in q.get('pending', []) if x.get('state') == 'queued' and x.get('score', 0) >= 10][:3]
done = list(dict.fromkeys(list(done) + ids))
json.dump(done, open(p, 'w', encoding='utf-8'), ensure_ascii=False)
PY
    else
      log "claude 실패 — 다음 주기에 다시 시도"
    fi
  else
    log "claude CLI 없음 — 프롬프트만 저장: $PROMPT"
  fi
fi
HUNTER
chmod +x "$ROOT/kaf_category_hunter.sh"
echo "ok: $ROOT/kaf_category_hunter.sh"

echo "== 4) launchd plist 작성 =="
cat > "$HOME/Library/LaunchAgents/com.kafnews.claude-workbox.plist" <<PLIST1
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.kafnews.claude-workbox</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>$HOME/kafnews-hunter/kaf_claude_workbox.sh</string>
  </array>
  <key>StartInterval</key><integer>300</integer>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>$HOME/kafnews-hunter/logs/workbox.launchd.log</string>
  <key>StandardErrorPath</key><string>$HOME/kafnews-hunter/logs/workbox.launchd.err</string>
</dict>
</plist>
PLIST1

cat > "$HOME/Library/LaunchAgents/com.kafnews.category-hunter.plist" <<PLIST2
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.kafnews.category-hunter</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>$HOME/kafnews-hunter/kaf_category_hunter.sh</string>
  </array>
  <key>StartInterval</key><integer>7200</integer>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>$HOME/kafnews-hunter/logs/hunter.launchd.log</string>
  <key>StandardErrorPath</key><string>$HOME/kafnews-hunter/logs/hunter.launchd.err</string>
</dict>
</plist>
PLIST2
echo "ok: com.kafnews.claude-workbox.plist / com.kafnews.category-hunter.plist"

echo "== 5) launchd 등록 =="
UID_NUM="$(id -u)"
for LBL in com.kafnews.claude-workbox com.kafnews.category-hunter; do
  PLIST="$HOME/Library/LaunchAgents/$LBL.plist"
  launchctl bootout "gui/$UID_NUM/$LBL" 2>/dev/null || true
  if launchctl bootstrap "gui/$UID_NUM" "$PLIST" 2>/dev/null; then
    launchctl enable "gui/$UID_NUM/$LBL" 2>/dev/null || true
    echo "loaded(bootstrap): $LBL"
  else
    launchctl load -w "$PLIST" 2>/dev/null && echo "loaded(load -w): $LBL" || echo "warn: $LBL 등록 실패 — 수동 확인 필요"
  fi
done

echo "== 6) 상태 확인 =="
launchctl list 2>/dev/null | grep -E 'com\.kafnews\.(claude-workbox|category-hunter)' || true
echo "---- 자동 탐지 ----"
for cand in "$HOME"/Library/CloudStorage/GoogleDrive-*/'내 드라이브'/00_대표실 "$HOME"/Library/CloudStorage/GoogleDrive-*/'My Drive'/00_대표실 "$HOME"/'Google Drive'/'내 드라이브'/00_대표실; do
  [ -d "$cand/클로드_작업지시" ] && echo "드라이브 작업함: $cand/클로드_작업지시"
done
command -v claude >/dev/null 2>&1 && echo "claude: $(command -v claude)" || echo "claude: PATH에서 못 찾음(설치 스크립트가 따로 확인)"
echo "설치 완료. 검증:  bash $ROOT/kaf_category_hunter.sh --dry-run"
echo "로그:      $ROOT/logs/workbox.log , $ROOT/logs/hunter.log"
