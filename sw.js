/* Service worker: menyimpan aplikasi di HP agar langsung terbuka, juga tanpa internet atau saat sinyal macet */
var VERSI = 'binawa-office-3.2.0', FONT = 'binawa-font', BAGIKAN = 'binawa-bagikan';
var BERKAS = ['./', 'index.html', 'styles.css', 'config.js', 'core.js', 'buku.js', 'ikon.js', 'demo.js', 'kasir.js', 'keuangan.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'pustaka/zxing.js', 'pustaka/qrcode.js', 'pustaka/leaflet.js', 'pustaka/leaflet.css'];
self.addEventListener('install', function (e) {
  /* Semua berkas diambil baru dari internet; bila satu saja gagal, versi lama tetap dipakai */
  e.waitUntil(caches.open(VERSI).then(function (c) { return c.addAll(BERKAS.map(function (b) { return new Request(b, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSI && k !== FONT && k !== BAGIKAN; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
function tunggu(janji, ms) { return Promise.race([janji, new Promise(function (ok, gagal) { setTimeout(gagal, ms); })]); }
function simpanKe(nama, req, res) { if (res && (res.ok || res.type === 'opaque')) { var s = res.clone(); caches.open(nama).then(function (c) { c.put(req, s); }); } return res; }
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  /* Foto atau teks dari menu Bagikan WhatsApp: disimpan dulu, lalu aplikasi dibuka untuk memeriksanya */
  if (req.method === 'POST' && url.origin === location.origin && /\/bagikan$/.test(url.pathname)) {
    e.respondWith(req.formData().then(function (f) {
      var foto = f.getAll('foto').filter(function (x) { return x && x.size; }).slice(0, 8), teks = [f.get('teks'), f.get('judul')].filter(Boolean)[0] || '';
      return caches.delete(BAGIKAN).then(function () { return caches.open(BAGIKAN); }).then(function (c) {
        return Promise.all(foto.map(function (x, i) { return c.put('bagikan/' + i, new Response(x, { headers: { 'content-type': x.type || 'image/jpeg' } })); }).concat(teks && !foto.length ? [c.put('bagikan/teks', new Response(String(teks)))] : []));
      });
    }).catch(function () { }).then(function () { return Response.redirect('./?bagikan=1', 303); }));
    return;
  }
  if (req.method !== 'GET') return;
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    /* Huruf hanya hiasan: paling lama ditunggu 2,5 detik, lalu memakai huruf bawaan HP */
    e.respondWith(caches.match(req).then(function (r) {
      return r || tunggu(fetch(req).then(function (x) { return simpanKe(FONT, req, x); }), 2500).catch(function () { return new Response('', { headers: { 'content-type': 'text/css' } }); });
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  /* Berkas aplikasi: dari HP dulu. Versi baru dipasang oleh 'install' di atas saat isi sw.js berubah. */
  e.respondWith(caches.open(VERSI).then(function (c) { return c.match(req, { ignoreSearch: true }); }).then(function (r) {
    if (r) {
      if (/config\.js$/.test(url.pathname)) e.waitUntil(fetch(new Request(req.url, { cache: 'no-cache' })).then(function (x) { return simpanKe(VERSI, req, x); }).catch(function () { }));
      return r;
    }
    return fetch(req).then(function (x) { return simpanKe(VERSI, req, x); }).catch(function () {
      return req.mode === 'navigate' ? caches.match('index.html') : Response.error();
    });
  }));
});
