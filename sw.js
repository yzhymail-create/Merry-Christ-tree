/* 圣诞树离线缓存：GLB/MP3/three.min.js 走 cache-first。
   首开下载一遍、写进缓存，之后再开直接读缓存，不用再下约 10.4MB。
   index.html 本身不进缓存，每次都从网络取新的。
   缓存名带 xmas-tree- 前缀：activate 只清理这个命名空间内的旧缓存，
   同域名下别的页面/应用的缓存不动（GPT 评审 P2）。 */
var CACHE = 'xmas-tree-v2';
var CORE = [
  'assets/three.min.js',
  'assets/snowy-fir.glb',
  'assets/snowy-cottage.glb',
  'assets/toy-shop.glb',
  'assets/bakery.glb',
  'assets/snowman.glb',
  'assets/sleigh.glb',
  'assets/reindeer.glb',
  'assets/kid-flashlight.glb',
  'assets/kid-skater.glb',
  'assets/jingle_bells_120bpm.mp3'
];
self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(CORE); })
      .then(function () { return self.skipWaiting(); })
      .catch(function (err) {
        /* 预缓存失败不能静默吞掉：记一条日志，并告诉页面缓存没装全，
           页面会记下 window.__swCacheIncomplete，下次打开仍要下载缺的模型 */
        console.warn('[xmas-sw] precache incomplete:', err && err.message);
        self.clients.matchAll().then(function (clients) {
          clients.forEach(function (cl) { cl.postMessage({ type: 'xmas-sw-cache-incomplete' }); });
        }).catch(function () {});
      })
  );
});
self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      /* GPT 评审 P2：原来删掉除本缓存外的全部缓存，同一域名下
         别的页面/应用的缓存会被误删。现在只删明确属于本应用
         命名空间（xmas-tree- 开头）且已过期的缓存，未知名字
         的缓存一律不动 */
      return Promise.all(keys.filter(function (k) { return k !== CACHE && k.indexOf('xmas-tree-') === 0; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); }).catch(function () {})
  );
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  if (e.request.headers.get('range')) return;   /* 音频 Range 请求直接走网络，不进缓存，免得播到一半断 */
  var url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/assets/') !== 0) return;
  e.respondWith(
    caches.match(e.request).then(function (hit) {
      if (hit) return hit;
      return fetch(e.request).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); }).catch(function () {});
        }
        return res;
      });
    }).catch(function () { return fetch(e.request); })
  );
});
