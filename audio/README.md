# audio/ — KAF 라디오 팟캐스트 음성

| 파일 | 쓰임 |
|---|---|
| `podcast_YYYYMMDD.mp3` | 그날 회차 본편(128kbps · 44.1kHz · 스테레오 · -16 LUFS) |
| `kaf_jingle_open.mp3` | 오프닝 뉴스 시그널 (5.97초 · 2026-12-17 신곡) |
| `kaf_sting.mp3` | 코너 전환 스팅 (2.50초 · 2026-12-17 신곡) |
| `kaf_jingle_global.mp3` | 글로벌·해외 농업 뉴스 브릿지 (4.00초 · 2026-12-17 신규) |
| `kaf_jingle_close.mp3` | 클로징 시그널 (4.20초 · 2026-12-17 신곡) |
| `kaf_bed_loop.mp3` | 멘트 아래 깔개 32초 루프(볼륨 0.07로 깐다) |

## 2026-12-17 시그널 전면 교체 (대표 지시 #18911)

"띵딩딩 종 치는 거 말고 무슨 뉴스데스크처럼 음악을 좀 … 딴따단 따다다단 딴딴"
→ 옛 종소리 징글을 폐기하고 방송국 뉴스데스크풍 인스트루멘털 4종으로 갈았다.
제작 원본·컷 지점은 `work/kaf_signal_20261217/`(원곡 `raw_open|sting|global.mp3` + 컷본),
교체 전 파일 백업은 `backup/kaf_audio_20261217/`(작업공간) 에 있다.

| 큐 | 파일 | 길이 | 음량 | 컷 |
|---|---|---|---|---|
| `[징글 오픈]` | `kaf_jingle_open.mp3` | 5.97초 | −14.1 LUFS | 원곡 3.05~9.02초 (스트링 상승 → 팀파니·브라스 히트 → 그루브) |
| `[전환]`·`[코너]` | `kaf_sting.mp3` | 2.50초 | −14.6 LUFS | 원곡 1.30~3.80초 (심벌 휩쓸기 → 로우 브라스 히트) |
| `[징글 글로벌]` | `kaf_jingle_global.mp3` | 4.00초 | −14.1 LUFS | 원곡 0~4.00초 (타악 리듬 + 신스 아르페지오) |
| `[징글 클로즈]` | `kaf_jingle_close.mp3` | 4.20초 | −14.5 LUFS | 오프닝 원곡 114.40~118.60초 (마지막 카덴차) |

- 네 파일 모두 128kbps · 44.1kHz · 스테레오, 피크 −1.5 dBTP(리미터), 앞 20ms·뒤 250~400ms 페이드.
- **큐 문법**: 대본에 `[징글 오픈]` `[전환]` (=`[코너]`) `[징글 글로벌]` `[징글 클로즈]` 줄을 그대로 쓴다.
  `tools/make_podcast.py` 가 2026-12-17 부로 `[징글 글로벌]`·`--jingle-global` 을 지원한다
  (아이맥의 `~/kafnews/work/make_podcast.py` 를 쓰는 경우 이 저장소 사본으로 바꿔 쓴다).
- 되돌리기: 교체 직전 커밋은 `3742e51` 이다 —
  `git checkout 3742e51 -- audio/kaf_jingle_open.mp3 audio/kaf_sting.mp3 audio/kaf_jingle_close.mp3`
  (옛 파일: 오프닝 4.6초 −12.4 LUFS · 스팅 1.9초 −13.8 LUFS · 클로즈 3.6초 −11.4 LUFS 의 종소리 계열).

회차를 올리는 순서:
1. mp3를 `audio/podcast_YYYYMMDD.mp3`로 넣는다(파일당 100MB·사이트 1GB 제한).
2. `python3 tools/podcast.py add --id YYYYMMDD --file audio/podcast_YYYYMMDD.mp3 --title "…" --summary "…" --items "꼭지|/a/기사ID.html;…"`
3. `git add -A && git commit -m "🎙️ 라디오 YYYY-MM-DD" && git push`
4. 확인: https://kafnews.co.kr/podcast.xml · https://kafnews.co.kr/#podcast
