// 한국농수산TV 명함 PWA 서비스워커.
// /card/ 안에서만 동작한다. /card/ 밖의 요청(KAF뉴스 본문·기사·이미지 등)과
// 다른 사이트(OCR CDN 등)는 절대 가로채지 않는다.
// 방식: 인터넷이 되면 늘 새 파일을 먼저 받고(네트워크 우선), 끊기면 마지막에 받아 둔 화면을 보여 준다.
const CACHE = 'kaf-card-v1';
const SCOPE_PATH = '/card/';
const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './logo_kaf_clean.png',
  './qr_vcard.png',
  './qr_youtube.png',
  './qr_kaf.png',
  './qr_shop.png',
  './qr_pd.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];

function shellKey(path) {
  try { return new URL(path, self.registration.scope).href; } catch (_) { return path; }
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => Promise.all(
      SHELL.map((p) => c.add(new Request(shellKey(p), { cache: 'reload' })).catch(() => {}))
    )).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k.indexOf('kaf-card-') === 0 && k !== CACHE).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  let u;
  try { u = new URL(r.url); } catch (_) { return; }
  if (u.origin !== self.location.origin) return;      // 외부 CDN(OCR 등)은 그대로 통과
  if (u.pathname.indexOf(SCOPE_PATH) !== 0) return;   // /card/ 밖은 손대지 않는다
  const isNav = r.mode === 'navigate';
  const fallbackKey = shellKey('./index.html');
  e.respondWith(
    fetch(r).then((res) => {
      if (res && res.ok) {
        const cp = res.clone();
        const key = isNav ? fallbackKey : r.url;
        caches.open(CACHE).then((c) => c.put(key, cp)).catch(() => {});
      }
      return res;
    }).catch(() =>
      caches.match(isNav ? fallbackKey : r.url).then((m) => m || caches.match(fallbackKey))
    )
  );
});
