#!/usr/bin/env python3
"""KAF 라디오 대본 → MP3 (아이맥·맥북 로컬 실행용, macOS + ffmpeg)

  python3 make_podcast.py --script script.txt --out podcast_20261216.mp3 \
      --voice "한지원=Yuna" --voice "김도현=Yuna:0.93" \
      --sting kaf_sting.mp3 --bed kaf_bed_loop.mp3 --target 7:30

  · 2026-12-27 대표 지시: 오프닝송 사용 안 함. `--jingle-open` 기본값이 빈 문자열이라
    대본에 [징글 오픈] 큐가 있어도 그 자리를 건너뛰고 곧바로 대사가 시작된다.
    오프닝송을 다시 넣으려면 `--jingle-open kaf_jingle_open.mp3` 를 명시해야 한다.

대본 규칙
  · 대사 줄: "한지원: 어쩌고" 처럼 이름 뒤에 콜론(:)을 찍는다. 콜론 뒤가 읽는 글이다.
  · 큐 줄(읽지 않음): [징글 오픈] [전환] [징글 글로벌] [징글 클로즈]
    — 그 자리에 해당 징글·전환음을 넣는다. [징글 글로벌] 은 해외·글로벌 코너
    타이틀 앞에 쓰는 4초 브릿지(kaf_jingle_global.mp3, 2026-12-17 신규).
  · [지시], #, ♪, // 로 시작하는 줄은 소리 없이 건너뛴다.
  · 숫자는 대본에 적힌 대로 읽는다. 대본에 '육백이십칠 농가'라고 적혀 있어야 그렇게 읽는다.

음성
  --voice "이름=음성"            macOS 음성(Yuna, Sora …) `say -v '?' | grep ko_` 로 확인
  --voice "이름=음성:0.93"       배속을 낮춰 톤을 어둡게(다른 사람 목소리 대체)
  --voice "이름=/경로/line.wav"  그 이름의 줄을 이미 만든 음성 파일로(상용 TTS 결과 붙이기)
  --rate 178                     say 읽기 속도
  --target 7:30                  전체 길이를 이 시간에 맞춘다(대사만 미세 조정, 징글은 그대로). 0이면 끔
  --tone-test                    say 대신 시험음으로 합성(파이프라인 점검용)

상용 TTS(Gemini·ElevenLabs)로 품질을 올리려면 synth() 함수만 바꾸면 된다. 대본 파싱·큐·믹싱·정규화는 그대로 쓴다.
"""
import argparse, pathlib, re, shutil, subprocess, sys, tempfile

SPEAKER = re.compile(r"^([가-힣A-Za-z]{2,6})\s*[:：]\s*(.+)$")
CUES = {"[징글 오픈]": "open", "[징글오픈]": "open", "[전환]": "sting", "[코너]": "sting",
        "[징글 글로벌]": "global", "[징글글로벌]": "global", "[글로벌]": "global",
        "[징글 클로즈]": "close", "[징글클로즈]": "close"}


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        sys.exit("명령 실패: %s\n%s" % (" ".join(cmd[:6]), (r.stderr or "")[-800:]))
    return r


def dur(path):
    r = run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "default=nw=1:nk=1", str(path)])
    return float(r.stdout.strip())


def synth_say(text, voice, rate, out):
    aiff = out.with_suffix(".aiff")
    run(["say", "-v", voice, "-r", str(rate), "-o", str(aiff), "--", text])
    run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(aiff), "-ac", "1", "-ar", "44100", str(out)])
    aiff.unlink(missing_ok=True)


def synth(text, spec, rate, out):
    """spec: 'Yuna' | 'Yuna:0.93' | '/path/file.wav'"""
    if spec.endswith((".wav", ".mp3", ".m4a", ".aiff")):
        src = pathlib.Path(spec)
        if not src.exists():
            sys.exit("음성 파일이 없습니다: %s" % spec)
        run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-ac", "1", "-ar", "44100", str(out)])
        return
    voice, _, tempo = spec.partition(":")
    tmp = out.with_name(out.stem + "_raw.wav")
    synth_say(text, voice, rate, tmp)
    if tempo and abs(float(tempo) - 1.0) > 0.001:
        t = float(tempo)
        run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp),
             "-af", "asetrate=44100*%.3f,aresample=44100,atempo=%.4f" % (t, 1 / t), str(out)])
        tmp.unlink(missing_ok=True)
    else:
        tmp.replace(out)


def silence(seconds, out):
    run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i",
         "anullsrc=r=44100:cl=mono", "-t", "%.3f" % seconds, str(out)])


def atempo(path, tempo):
    tmp = path.with_name(path.stem + "_t.wav")
    run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(path), "-af", "atempo=%.4f" % tempo, str(tmp)])
    tmp.replace(path)


def parse(text):
    segs = []
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith(("[지시]", "#", "♪", "✗", "//", ">")):
            continue
        if line in CUES:
            segs.append(("cue", CUES[line]))
            continue
        m = SPEAKER.match(line)
        if m:
            segs.append(("say", (m.group(1), m.group(2).strip())))
    return segs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--script", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--voice", action="append", default=[], help="이름=음성[:배속] 또는 이름=/경로.wav")
    ap.add_argument("--rate", type=int, default=178)
    ap.add_argument("--target", default="7:30", help="7:30 또는 초 단위 숫자. 0이면 조정 안 함")
    ap.add_argument("--jingle-open", default="",
                    help="오프닝송 파일. 기본값 없음(미사용) — 파일 경로를 명시할 때만 [징글 오픈] 큐를 재생한다")
    ap.add_argument("--sting", default="kaf_sting.mp3")
    ap.add_argument("--jingle-global", default="kaf_jingle_global.mp3",
                    help="해외·글로벌 코너 브릿지(4초). [징글 글로벌] 큐 자리에 들어간다")
    ap.add_argument("--jingle-close", default="kaf_jingle_close.mp3")
    ap.add_argument("--bed", default="kaf_bed_loop.mp3", help="없으면 깔개 없이 간다")
    ap.add_argument("--bed-volume", type=float, default=0.085)
    ap.add_argument("--gap", type=float, default=0.34, help="대사 사이 쉼(초)")
    ap.add_argument("--tone-test", action="store_true")
    a = ap.parse_args()

    voices = {}
    for v in a.voice:
        name, _, spec = v.partition("=")
        voices[name.strip()] = spec.strip()
    if not voices:
        sys.exit('--voice 를 주십시오. 예: --voice "한지원=Yuna" --voice "김도현=Yuna:0.93"')

    if a.target == "0":
        target = 0
    elif ":" in a.target:
        mm, ss = a.target.split(":")
        target = int(mm) * 60 + int(ss)
    else:
        target = int(a.target)

    segs = parse(pathlib.Path(a.script).read_text(encoding="utf-8"))
    n_say = sum(1 for s in segs if s[0] == "say")
    if not n_say:
        sys.exit("대본에서 대사를 찾지 못했습니다. '이름: 글' 형식인지 확인하십시오.")
    print("대사 %d줄, 큐 %d개" % (n_say, len(segs) - n_say))

    work = pathlib.Path(tempfile.mkdtemp(prefix="kafpod_"))
    sil = work / "gap.wav"
    silence(a.gap, sil)
    fixed = 0.0
    lines = []      # (path, name, text)
    timeline = []   # ('f', path) | ('gap',)
    for i, (kind, payload) in enumerate(segs, 1):
        if kind == "cue":
            if payload == "open" and not a.jingle_open:
                print("  오프닝송 미사용 — [징글 오픈] 큐 건너뜀")
                continue
            src = {"open": a.jingle_open, "sting": a.sting, "global": a.jingle_global,
                   "close": a.jingle_close}[payload]
            p = pathlib.Path(src)
            if not p.exists():
                print("  큐 파일 없음, 건너뜀: %s" % src)
                continue
            p = p.resolve()
            cue_wav = work / ("cue_%03d.wav" % i)
            run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(p), "-ac", "1", "-ar", "44100", str(cue_wav)])
            p = cue_wav
            timeline.append(("f", p))
            fixed += dur(p)
            continue
        name, text = payload
        spec = voices.get(name) or list(voices.values())[0]
        out = work / ("%03d.wav" % i)
        if a.tone_test:
            run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i",
                 "sine=frequency=%d:duration=%.2f" % (300 + (i * 37) % 300, max(0.4, len(text) / 11)),
                 "-ac", "1", "-ar", "44100", str(out)])
        else:
            synth(text, spec, a.rate, out)
        lines.append((out, name, text))
        timeline.append(("f", out))
        timeline.append(("gap", None))
        fixed += a.gap
        print("  %-4s %s" % (name, text[:30] + ("…" if len(text) > 30 else "")))

    speech = sum(dur(p) for p, _, _ in lines)
    total_est = speech + fixed
    print("발화 %.1f초 + 큐·쉼 %.1f초 = 약 %d분 %02.0f초" % (speech, fixed, total_est // 60, total_est % 60))
    if target and abs(total_est - target) > 4:
        tempo = speech / max(1.0, target - fixed)
        tempo = min(1.25, max(0.8, tempo))
        if abs(tempo - 1) > 0.02 and not a.tone_test:
            print("길이 맞춤: 대사 속도 %.3f배 (목표 %d:%02d)" % (tempo, target // 60, target % 60))
            for p, _, _ in lines:
                atempo(p, tempo)
            speech = sum(dur(p) for p, _, _ in lines)
            print("조정 뒤 발화 %.1f초" % speech)
        else:
            print("길이 맞춤 건너뜀(배율 %.3f)" % tempo)

    lst = work / "list.txt"
    lst.write_text("".join("file '%s'\n" % (sil if k == "gap" else p) for k, p in timeline), encoding="utf-8")
    voice = work / "voice.wav"
    run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lst),
         "-ac", "1", "-ar", "44100", str(voice)])
    total = dur(voice)
    print("전체 %d분 %04.1f초" % (int(total // 60), total % 60))

    mixed = voice
    if a.bed and pathlib.Path(a.bed).exists():
        bed = work / "bed.wav"
        run(["ffmpeg", "-y", "-loglevel", "error", "-stream_loop", "-1", "-i", a.bed,
             "-t", "%.2f" % total, "-af", "volume=%.3f" % a.bed_volume,
             "-ac", "1", "-ar", "44100", str(bed)])
        mixed = work / "mixed.wav"
        run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(voice), "-i", str(bed),
             "-filter_complex", "amix=inputs=2:duration=first:normalize=0", str(mixed)])

    out = pathlib.Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(mixed),
         "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ac", "2", "-ar", "44100",
         "-codec:a", "libmp3lame", "-b:a", "128k", str(out)])
    d = dur(out)
    print("완성 %s  %d분 %04.1f초  %.1fMB" % (out, int(d // 60), d % 60, out.stat().st_size / 1e6))
    shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
