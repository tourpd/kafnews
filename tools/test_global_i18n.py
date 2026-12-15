#!/usr/bin/env python3
"""global.html 의 다국어 전환 스크립트를 작은 DOM 대역 위에서 실제로 돌려 본다.
브라우저 없이 확인하기 위한 것: 탭을 누르면 각 요소의 글자가 사전 값으로 바뀌는지,
<html lang>·문서 제목·복사용 양식이 함께 바뀌는지.
"""
import json, pathlib, re, sys
import dukpy
from html.parser import HTMLParser

P = pathlib.Path(__file__).resolve().parent.parent / "global.html"
src = P.read_text(encoding="utf-8")
T = json.loads(re.search(r'<script id="i18n" type="application/json">(.*?)</script>', src, re.S).group(1))
code = re.findall(r"<script>(.*?)</script>", src, re.S)[-1]


class Nodes(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.items = []
        self.tabs = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        # 상단 언어 탭은 페이지에 적힌 순서 그대로 읽어 온다.
        if a.get("role") == "tab" and a.get("data-set"):
            self.tabs.append({"set": a["data-set"], "lang": a.get("lang", ""),
                              "selected": a.get("aria-selected", "")})
            return
        key = a.get("data-i18n") or a.get("data-i18n-html")
        if key:
            self.items.append({"tag": tag, "key": key, "html": "data-i18n-html" in a,
                               "attrs": {k: v for k, v in a.items() if k.startswith("data-i18n")}})


n = Nodes(); n.feed(src)
print("본문 요소 %d개" % len(n.items))
print("탭 순서:", " · ".join(d["set"] for d in n.tabs) or "(없음)")

PAGE_JS = code
CFG = json.dumps({"nodes": n.items, "tabs": n.tabs, "json": json.dumps(T, ensure_ascii=False)},
                 ensure_ascii=False)

prelude = r"""
var CFG = __CFG__;
var RESULTS = {errors: []};
(function(){
  function El(tag, attrs){
    this.tagName = tag; this._attrs = attrs || {}; this._text = ""; this._html = "";
    this._listeners = {}; this.tabIndex = 0; this.style = {};
  }
  El.prototype.getAttribute = function(k){ return k in this._attrs ? this._attrs[k] : null; };
  El.prototype.setAttribute = function(k, v){ this._attrs[k] = String(v); };
  El.prototype.hasAttribute = function(k){ return k in this._attrs; };
  El.prototype.addEventListener = function(t, f){ (this._listeners[t] = this._listeners[t] || []).push(f); };
  El.prototype.fire = function(t, ev){ (this._listeners[t] || []).forEach(function(f){ f(ev); }); };
  El.prototype.focus = function(){ document.activeElement = this; };
  El.prototype.closest = function(sel){
    var m = sel.match(/^\[([\w-]+)\]$/);
    if (m && m[1] in this._attrs) return this;
    return null;
  };
  Object.defineProperty(El.prototype, "textContent", {
    get: function(){ return this._text; }, set: function(v){ this._text = String(v); }
  });
  Object.defineProperty(El.prototype, "innerHTML", {
    get: function(){ return this._html; }, set: function(v){ this._html = String(v); }
  });

  var nodes = CFG.nodes.map(function(d){ return new El(d.tag, d.attrs); });
  var tabs = CFG.tabs.map(function(d){
    var e = new El("button", {"data-set": d.set, "lang": d.lang, "aria-selected": d.selected});
    e.textContent = d.set; return e;
  });
  function tabOf(set){
    for (var i = 0; i < tabs.length; i++) if (tabs[i]._attrs["data-set"] === set) return tabs[i];
    return null;
  }
  var langBox = new El("div", {});
  var i18nScript = new El("script", {"id": "i18n"}); i18nScript.textContent = CFG.json;
  var tplBox = new El("pre", {"id": "tplbox"});
  var statBox = new El("p", {"id": "copystat"});
  var metaDesc = new El("meta", {"name": "description"});
  var html = new El("html", {});

  var document = {
    documentElement: html, activeElement: null, title: "", _l: {},
    getElementById: function(id){
      if (id === "i18n") return i18nScript;
      if (id === "tplbox") return tplBox;
      if (id === "copystat") return statBox;
      return null;
    },
    querySelector: function(sel){
      if (sel === ".lang") return langBox;
      if (sel === 'meta[name="description"]') return metaDesc;
      return null;
    },
    querySelectorAll: function(sel){
      if (sel === "[data-i18n],[data-i18n-html]") return nodes;
      if (sel === ".lang [data-set]") return tabs;
      return [];
    },
    addEventListener: function(t, f){ (this._l[t] = this._l[t] || []).push(f); },
    fire: function(t, ev){ (this._l[t] || []).forEach(function(f){ f(ev); }); }
  };
  var location = { href: "https://kafnews.co.kr/global.html", search: "" };
  var history = { replaceState: function(){} };
  var localStorage = { _d: {}, getItem: function(k){ return (k in this._d) ? this._d[k] : null; },
                       setItem: function(k, v){ this._d[k] = v; } };
  var navigator = {};

  try { (function(PAGE){})(0); } catch(e) {}

  // 페이지 스크립트
  try {
  __PAGE__
  } catch (e) { RESULTS.errors.push(String(e && e.stack || e)); }

  RESULTS.afterLoad = {
    lang: html.lang || html._attrs.lang || "",
    selected: tabs.map(function(t){ return t._attrs["data-set"] + ":" + t._attrs["aria-selected"]; }),
    titles: tabs.map(function(t){ return t._attrs["data-set"] + ":" + t.tabIndex; })
  };

  // 中文 탭을 누른 것처럼
  langBox.fire("click", {target: tabOf("zh")});
  RESULTS.afterZh = {
    lang: html.lang || html._attrs.lang || "",
    selected: tabs.map(function(t){ return t._attrs["data-set"] + ":" + t._attrs["aria-selected"]; }),
    focused: tabs.filter(function(t){ return t.tabIndex === 0; }).map(function(t){ return t._attrs["data-set"]; }),
    title: document.title,
    desc: metaDesc._attrs.content || "",
    tpl: tplBox._text
  };
  RESULTS.nodesZh = nodes.map(function(el){
    return {key: (el._attrs["data-i18n"] || el._attrs["data-i18n-html"]),
            html: el._attrs["data-i18n-html"] ? el._html : null, text: el._text};
  });
  // 다시 English 탭
  langBox.fire("click", {target: tabOf("en")});
  RESULTS.afterEn = { lang: html.lang || "", title: document.title, tpl: tplBox._text };

  RESULTS.nodes = nodes.map(function(el){
    return {key: (el._attrs["data-i18n"] || el._attrs["data-i18n-html"]),
            html: el._attrs["data-i18n-html"] ? el._html : null, text: el._text};
  });
})();
RESULTS
"""
prelude = prelude.replace("__CFG__", CFG).replace("__PAGE__", PAGE_JS)

try:
    out = dukpy.evaljs(prelude)
except Exception as ex:
    print("스크립트 실행 실패:", ex)
    sys.exit(1)

print("로드 직후 상태:", out["afterLoad"])
if out["afterLoad"]["lang"] not in ("en",):
    print("  경고: 기본 언어가 en 이 아님")

# zh 로 바꾼 뒤의 각 요소 값을 사전과 대조
zh = T["zh"]
bad = []
for item, got in zip(n.items, out["nodesZh"]):
    want = zh.get(item["key"])
    actual = got["html"] if item["html"] else got["text"]
    if actual != want:
        bad.append((item["key"], want, actual))
print("中文 적용:", "OK (%d개 일치)" % len(n.items) if not bad else "%d개 불일치" % len(bad))
for k, w, a in bad[:8]:
    print("  - %-16s 기대=%r 실제=%r" % (k, (w or "")[:50], (a or "")[:50]))

sets = [d["set"] for d in n.tabs]
conclusion = []
if sorted(sets) != sorted(T) or len(set(sets)) != len(sets):
    conclusion.append("탭 data-set=%r (사전 언어 %r)" % (sets, sorted(T)))
if out["afterZh"]["lang"] != "zh-CN": conclusion.append("html lang=%r" % out["afterZh"]["lang"])
if "海外合作" not in out["afterZh"]["title"]: conclusion.append("제목=%r" % out["afterZh"]["title"])
if "收件人" not in out["afterZh"]["tpl"]: conclusion.append("복사 양식이 중문이 아님")
wantSel = [s + (":true" if s == "zh" else ":false") for s in sets]
if out["afterZh"]["selected"] != wantSel: conclusion.append("탭 선택=%r (기대 %r)" % (out["afterZh"]["selected"], wantSel))
if out["afterZh"]["focused"] != ["zh"]: conclusion.append("포커스 탭=%r" % out["afterZh"]["focused"])
if out["afterEn"]["lang"] != "en" or "To: tourpd70" not in out["afterEn"]["tpl"]: conclusion.append("영문 복귀 실패")
print("전환·복귀:", "OK" if not conclusion else "문제 — " + "; ".join(conclusion))
sys.exit(0 if not bad and not conclusion else 1)
