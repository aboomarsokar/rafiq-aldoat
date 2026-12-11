// رفيق الدعاة — عامل الخدمة: يحفظ ملفات البرنامج ليعمل دون إنترنت.
// غيّر رقم الإصدار عند كل تعديل على الملفات ليُحدَّث البرنامج على الهواتف.
const CACHE = 'rafiq-aldoat-v36';
// الكتب في ذاكرةٍ لا تتبع رقم الإصدار: تُنزَّل مرةً عند أول فتح، ولا يُعاد تنزيلها مع كل تحديث.
// إن تغيّر كتابٌ فليُرفع باسم ملفٍّ جديد.
const BOOKS = 'rafiq-aldoat-books';
const FONTS = [400, 500, 600, 700].flatMap(w => [`./fonts/plex-arabic-${w}-arabic.woff2`, `./fonts/plex-arabic-${w}-latin.woff2`]);
const FILES = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './cover-sifat-sitt.jpg',
  './fonts/komission-black.otf', ...FONTS];

// يُخبر الصفحات المفتوحة بتقدّم التنزيل، لتُظهر «يجري تنزيل نسخة جديدة… N%»
const tell = async msg => (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).forEach(c => c.postMessage(msg));

// cache:'reload' يتخطّى ذاكرة المتصفح فيُخزَّن الإصدار الجديد فعلاً لا نسخةٌ قديمة منه.
// ملفاً ملفاً لا addAll، ليُعدّ ما وصل؛ وفشلُ ملفٍ واحد يُفشل التثبيت كلَّه فتبقى النسخة السابقة سليمة.
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    let done = 0;
    await Promise.all(FILES.map(async f => {
      const res = await fetch(new Request(f, { cache: 'reload' }));
      if (!res.ok) throw new Error(`${f}: ${res.status}`);
      await c.put(f, res);
      tell({ t: 'sw-progress', done: ++done, total: FILES.length });
    }));
    await self.skipWaiting();
  })().catch(async err => { await caches.delete(CACHE); tell({ t: 'sw-failed' }); throw err; }));
});

// بعد التفعيل: إن كانت نسخةٌ سابقةٌ مخزَّنة فهذا تحديث، فتُعاد الصفحات المفتوحة لتعمل بالجديد.
// يُعاد فتحها من هنا لا من الصفحة، لأن الصفحات القديمة لا تعرف أن تعيد نفسها.
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter(k => k !== CACHE && k !== BOOKS);
    await Promise.all(old.map(k => caches.delete(k)));
    await self.clients.claim();
    if (!old.length) return;
    for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
  })());
});

// الصفحة: الشبكة أولاً (مع التحقق من الخادم لا من ذاكرة المتصفح) بمهلة قصيرة، ثم المخزَّن دون إنترنت.
// الباقي: المخزَّن أولاً.
self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // الكتب قبل الصفحة: فتحُ الكتاب تنقّلٌ، ولولا هذا لخُزّن الكتاب مكان index.html.
  // يُطلب الملف كاملاً بلا Range، لأن الذاكرة لا تقبل جزءاً من ملف، وقارئ PDF يقبل الكامل.
  if (url.pathname.includes('/books/')) {
    e.respondWith((async () => {
      const cache = await caches.open(BOOKS), key = url.origin + url.pathname;
      const hit = await cache.match(key);
      if (hit) return hit;
      const res = await fetch(key);
      if (res.status === 200) await cache.put(key, res.clone());
      return res;
    })());
    return;
  }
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
