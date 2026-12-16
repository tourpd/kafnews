# audio/ — KAF 라디오 팟캐스트 음성

| 파일 | 쓰임 |
|---|---|
| `podcast_YYYYMMDD.mp3` | 그날 회차 본편(128kbps · 44.1kHz · 스테레오 · -16 LUFS) |
| `kaf_jingle_open.mp3` | 오프닝 징글 (4.6초) |
| `kaf_sting.mp3` | 꼭지 전환음 (1.9초) |
| `kaf_jingle_close.mp3` | 클로징 징글 (3.6초) |
| `kaf_bed_loop.mp3` | 멘트 아래 깔개 32초 루프(볼륨 0.07로 깐다) |

회차를 올리는 순서:
1. mp3를 `audio/podcast_YYYYMMDD.mp3`로 넣는다(파일당 100MB·사이트 1GB 제한).
2. `python3 tools/podcast.py add --id YYYYMMDD --file audio/podcast_YYYYMMDD.mp3 --title "…" --summary "…" --items "꼭지|/a/기사ID.html;…"`
3. `git add -A && git commit -m "🎙️ 라디오 YYYY-MM-DD" && git push`
4. 확인: https://kafnews.co.kr/podcast.xml · https://kafnews.co.kr/#podcast
