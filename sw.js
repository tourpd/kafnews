// KAF뉴스 서비스워커 — 늘 최신 기사를 먼저 받고(네트워크 우선), 인터넷이 끊기면 마지막에 본 화면을 보여 준다.
// 맞춤 알림을 누르면 해당 기사 주소를 바로 열고, 서버 푸시가 오면 알림으로 띄운다.
const C = "kaf-v4";
const CORE = ["/", "/app.js", "/kaf-points.js", "/manifest.json", "/icons/icon-192.png"];

self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(C).then(c => c.addAll(CORE).catch(() => {})));
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter(k => k !== C).map(k => caches.delete(k)));
    } catch (_) {}
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET") return;
  let u; try { u = new URL(r.url); } catch (_) { return; }
  if (u.origin !== location.origin) return;
  if (u.pathname.startsWith("/audio/")) return; // 음성은 서비스워커를 거치지 않고 브라우저가 직접 받는다(구간 요청·탐색)
  e.respondWith(
    fetch(r).then(res => {
      if (res && res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(r).then(m => m || caches.match("/")))
  );
});

// 서버 웹 푸시(자체 Web Push 또는 OneSignal 등) 수신 → 알림 표시
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: "KAF뉴스", body: e.data ? e.data.text() : "" }; }
  if (d.custom && d.custom.a) d = Object.assign({}, d, d.custom.a); // OneSignal 추가 데이터 형식
  const title = d.title || (d.headings && (d.headings.ko || d.headings.en)) || "KAF뉴스 새 소식";
  const body = d.body || (d.contents && (d.contents.ko || d.contents.en)) || "";
  let url = d.url || (d.data && d.data.url) || (d.launch && d.launch.url) || "/";
  if (d.additionalData && d.additionalData.url) url = d.additionalData.url;
  e.waitUntil(self.registration.showNotification(title, {
    body: body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: d.tag || undefined,
    data: { url: url }
  }));
});

// 알림 클릭 → 그 기사(또는 맞춤 페이지)를 바로 연다. 이미 열린 창이 있으면 그 창을 이동한다.
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const data = e.notification.data || {};
  let url = data.url || "/";
  if (!/^https?:\/\//.test(url)) { try { url = new URL(url, self.location.origin).href; } catch (_) { url = self.location.origin + "/"; } }
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) { if (w.url === url && "focus" in w) return w.focus(); }
    for (const w of wins) {
      try {
        if (new URL(w.url).origin === self.location.origin && "navigate" in w) { await w.focus(); return w.navigate(url); }
      } catch (_) {}
    }
    if (self.clients.openWindow) return self.clients.openWindow(url);
  })());
});

// 페이지에서 요청한 알림 표시(선택)
self.addEventListener("message", e => {
  const d = e.data || {};
  if (d.type === "SHOW_NOTIFICATION" && d.title) {
    e.waitUntil(self.registration.showNotification(d.title, {
      body: d.body || "", icon: "/icons/icon-192.png", badge: "/icons/icon-192.png",
      tag: d.tag || undefined, data: { url: d.url || "/" }
    }));
  }
});
