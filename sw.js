/* Service worker: menyimpan aplikasi di HP agar bisa dibuka tanpa internet */
var VERSI = 'binawa-office-2.2.0';
var BERKAS = ['./', 'index.html', 'styles.css', 'config.js', 'core.js', 'demo.js', 'kasir.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'pustaka/zxing.js', 'pustaka/qrcode.js', 'pustaka/leaflet.js', 'pustaka/leaflet.css'].concat(['ikon3d/api.webp','ikon3d/atur.webp','ikon3d/awas.webp','ikon3d/basreng.webp','ikon3d/beku.webp','ikon3d/bintang.webp','ikon3d/bintang2.webp','ikon3d/bufalo.webp','ikon3d/buku.webp','ikon3d/bulan.webp','ikon3d/burger.webp','ikon3d/cari.webp','ikon3d/cek.webp','ikon3d/cireng.webp','ikon3d/daftar.webp','ikon3d/dompet.webp','ikon3d/foto.webp','ikon3d/garam.webp','ikon3d/grafik.webp','ikon3d/grid.webp','ikon3d/home.webp','ikon3d/hp.webp','ikon3d/jam.webp','ikon3d/jilid.webp','ikon3d/kalender.webp','ikon3d/kamera.webp','ikon3d/kaos.webp','ikon3d/keju.webp','ikon3d/keranjang.webp','ikon3d/kertas.webp','ikon3d/kitab.webp','ikon3d/koin.webp','ikon3d/kotak.webp','ikon3d/kukis.webp','ikon3d/kunci.webp','ikon3d/label.webp','ikon3d/lambai.webp','ikon3d/lokasi.webp','ikon3d/lukisan.webp','ikon3d/manajer.webp','ikon3d/mie.webp','ikon3d/mika.webp','ikon3d/minuman.webp','ikon3d/nugget.webp','ikon3d/offline.webp','ikon3d/otak.webp','ikon3d/palet.webp','ikon3d/pangsit.webp','ikon3d/pengawas.webp','ikon3d/pensil.webp','ikon3d/permen.webp','ikon3d/pesta.webp','ikon3d/printer.webp','ikon3d/sabun.webp','ikon3d/scalop.webp','ikon3d/sosis.webp','ikon3d/sotong.webp','ikon3d/struk.webp','ikon3d/tas.webp','ikon3d/tisu.webp','ikon3d/toko.webp','ikon3d/tunai.webp','ikon3d/uang.webp','ikon3d/unduh.webp','ikon3d/user.webp','ikon3d/users.webp']);
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSI).then(function (c) { return c.addAll(BERKAS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSI; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  var font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (url.origin !== location.origin && !font) return;
  /* Berkas aplikasi: ambil dari internet bila bisa (agar pembaruan cepat masuk), cadangan dari HP */
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && (res.ok || res.type === 'opaque')) { var salin = res.clone(); caches.open(VERSI).then(function (c) { c.put(req, salin); }); }
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (r) { return r || caches.match('index.html'); });
    })
  );
});
