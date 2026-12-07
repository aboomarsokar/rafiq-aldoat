// رفيق الدعاة — عامل الخدمة: يحفظ ملفات البرنامج ليعمل دون إنترنت.
// غيّر رقم الإصدار عند كل تعديل على الملفات ليُحدَّث البرنامج على الهواتف.
const CACHE = 'rafiq-aldoat-v5';
const FONTS = [400, 500, 600, 700].flatMap(w => [`./fonts/plex-arabic-${w}-arabic.woff2`, `./fonts/plex-arabic-${w}-latin.woff2`]);
const FILES = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png',
  './fonts/amiri-700-title.woff2', ...FONTS];

// cache:'reload' يتخطّى ذاكرة المتصفح فيُخزَّن الإصدار الجديد فعلاً لا نسخةٌ قديمة منه.
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// الصفحة: الشبكة أولاً (مع التحقق من الخادم لا من ذاكرة المتصفح) بمهلة قصيرة، ثم المخزَّن دون إنترنت.
// الباقي: المخزَّن أولاً.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await Promise.race([
          fetch(req.url, { cache: 'no-cache' }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3500)),
        ]);
        if (res.ok) cache.put('./index.html', res.clone());
        return res;
      } catch {
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })());
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});
