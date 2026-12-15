#!/usr/bin/env python3
"""global.html 점검: 태그 균형, data-i18n 키 누락, 언어별 키 일치, 스크립트 문법."""
import json, re, sys, subprocess, tempfile, pathlib
from html.parser import HTMLParser

P = pathlib.Path(__file__).resolve().parent.parent / "global.html"
src = P.read_text(encoding="utf-8")
VOID = {"area","base","br","col","embed","hr","img","input","link","meta","source","track","wbr"}

class Check(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack, self.errors = [], []
    def handle_starttag(self, tag, attrs):
        if tag not in VOID: self.stack.append((tag, self.getpos()))
    def handle_endtag(self, tag):
        if tag in VOID: return
        if not self.stack:
            self.errors.append("닫는 태그 </%s> 위치 %s 에 열린 태그 없음" % (tag, self.getpos())); return
        t, pos = self.stack.pop()
        if t != tag:
            self.errors.append("태그 불일치: <%s> (열림 %s) vs </%s> (%s)" % (t, pos, tag, self.getpos()))

c = Check(); c.feed(src)
if c.stack: c.errors.append("닫히지 않은 태그: %s" % [(t, p) for t, p in c.stack])
print("[1] 태그 검사:", "OK" if not c.errors else "실패")
for e in c.errors: print("    -", e)

m = re.search(r'<script id="i18n" type="application/json">(.*?)</script>', src, re.S)
T = json.loads(m.group(1))
langs = list(T)
keysets = {l: set(T[l]) for l in langs}
base = keysets["en"]
print("[2] 언어:", ", ".join(langs), "/ 키 %d개" % len(base))
ok = True
for l in langs:
    miss = base - keysets[l]; extra = keysets[l] - base
    if miss: ok = False; print("    - %s 누락 키: %s" % (l, sorted(miss)))
    if extra: ok = False; print("    - %s 초과 키: %s" % (l, sorted(extra)))
print("    키 일치:", "OK" if ok else "실패")

used = set(re.findall(r'data-i18n(?:-html)?="([^"]+)"', src))
unused = base - used
missing = used - base
print("[3] 본문이 쓰는 키 %d개 / 사전 키 %d개" % (len(used), len(base)))
if missing: print("    - 사전에 없는 키:", sorted(missing))
if unused: print("    - 쓰이지 않는 사전 키:", sorted(unused))
print("    사용 키 전부 존재:", "OK" if not missing else "실패")

tpl = set(re.findall(r'data-copy="([^"]+)"', src))
print("[4] 복사 버튼 대상:", sorted(tpl))

scripts = re.findall(r"<script>(.*?)</script>", src, re.S)
try:
    import esprima
except ImportError:
    esprima = None
for i, s in enumerate(scripts):
    if esprima is None:
        print("[5] 인라인 스크립트 %d: 문법 검사기 없음(건너뜀)" % (i + 1)); break
    try:
        esprima.parseScript(s)
        print("[5] 인라인 스크립트 %d 문법: OK" % (i + 1))
    except Exception as ex:
        ok = False
        print("[5] 인라인 스크립트 %d 문법: 실패 — %s" % (i + 1, ex))

for need in ["tourpd70@gmail.com", "https://pf.kakao.com/_tySHxj/chat", "kafnews.co.kr/global.html"]:
    print("[6] 포함 확인 %-40s %s" % (need, "OK" if need in src else "없음"))

sys.exit(0 if ok and not c.errors and not missing else 1)
