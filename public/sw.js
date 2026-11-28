// Service Worker وَشيجة: صفحة «لا يوجد اتصال» فقط.
// لا يخزّن أي صفحة أو بيانات (طلاب، تقارير، محادثات): الكاش فيه offline.html وحدها،
// وكل الطلبات الأخرى تذهب إلى الشبكة كما هي دون نسخ.
const CACHE = "washijah-offline-v1";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.add(new Request(OFFLINE_URL, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  // تنقلات الصفحات فقط؛ عند انقطاع الشبكة تُعرض صفحة «لا يوجد اتصال»
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE_URL)));
});
