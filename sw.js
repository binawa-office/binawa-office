/* Service worker: menyimpan aplikasi di HP agar langsung terbuka, juga tanpa internet atau saat sinyal macet */
var VERSI = 'binawa-office-3.0.0', FONT = 'binawa-font', BAGIKAN = 'binawa-bagikan';
var BERKAS = ['./', 'index.html', 'styles.css', 'config.js', 'core.js', 'buku.js', 'demo.js', 'kasir.js', 'keuangan.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'pustaka/zxing.js', 'pustaka/qrcode.js', 'pustaka/leaflet.js', 'pustaka/leaflet.css'].concat(['ikon3d/api.webp','ikon3d/atur.webp','ikon3d/awas.webp','ikon3d/basreng.webp','ikon3d/beku.webp','ikon3d/bintang.webp','ikon3d/bintang2.webp','ikon3d/bufalo.webp','ikon3d/buku.webp','ikon3d/bulan.webp','ikon3d/burger.webp','ikon3d/cari.webp','ikon3d/cek.webp','ikon3d/cireng.webp','ikon3d/daftar.webp','ikon3d/dompet.webp','ikon3d/foto.webp','ikon3d/garam.webp','ikon3d/grafik.webp','ikon3d/grid.webp','ikon3d/home.webp','ikon3d/hp.webp','ikon3d/jam.webp','ikon3d/jilid.webp','ikon3d/kalender.webp','ikon3d/kamera.webp','ikon3d/kaos.webp','ikon3d/keju.webp','ikon3d/keranjang.webp','ikon3d/kertas.webp','ikon3d/kitab.webp','ikon3d/koin.webp','ikon3d/kotak.webp','ikon3d/kukis.webp','ikon3d/kunci.webp','ikon3d/label.webp','ikon3d/lambai.webp','ikon3d/lokasi.webp','ikon3d/lukisan.webp','ikon3d/manajer.webp','ikon3d/mie.webp','ikon3d/mika.webp','ikon3d/minuman.webp','ikon3d/nugget.webp','ikon3d/offline.webp','ikon3d/otak.webp','ikon3d/palet.webp','ikon3d/pangsit.webp','ikon3d/pengawas.webp','ikon3d/pensil.webp','ikon3d/permen.webp','ikon3d/pesta.webp','ikon3d/printer.webp','ikon3d/sabun.webp','ikon3d/scalop.webp','ikon3d/sosis.webp','ikon3d/sotong.webp','ikon3d/struk.webp','ikon3d/tas.webp','ikon3d/tisu.webp','ikon3d/toko.webp','ikon3d/tunai.webp','ikon3d/uang.webp','ikon3d/unduh.webp','ikon3d/user.webp','ikon3d/users.webp']);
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
