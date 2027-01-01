/* =====================================================================
 * BINAWA OFFICE — APLIKASI (app.js)
 * Rilis 1: login 3 peran, mode HP unit, absensi offline, rekap,
 * koreksi, bisyaroh, pengguna, pengaturan.
 * Rilis 2: kasir, bon, kas harian, barang, stok ada di kasir.js.
 * Rilis 3: belanja, kas, laporan ada di keuangan.js; hitungannya di buku.js.
 * ===================================================================== */
(function () {
  'use strict';
  var CFG = window.BINAWA_CONFIG || {};
  var DEMO = !CFG.API_URL;
  var $app = document.getElementById('app');

  /* ================= UTILITAS ================= */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rp(n) { var v = Math.round(Number(n) || 0); return (v < 0 ? '-Rp ' : 'Rp ') + Math.abs(v).toLocaleString('id-ID'); }
  var FMT = {
    tgl: new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric' }),
    tglPendek: new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short' }),
    hari: new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    hariPendek: new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'short', day: 'numeric', month: 'short' }),
    bulan: new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', month: 'long', year: 'numeric' })
  };
  function fmtTgl(d) { return d ? FMT.tgl.format(new Date(d)) : '–'; }
  function fmtJam(d) { if (!d) return '–'; var l = Core.lokal(d); return Core.menitKeJam(l.menit); }
  function durasi(m) {
    if (m == null || m === '') return '–';
    m = Math.round(m);
    var j = Math.floor(m / 60), s = m % 60;
    return j ? j + ' j' + (s ? ' ' + s + ' m' : '') : s + ' m';
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function inisial(n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map(function (x) { return x[0]; }).join('').toUpperCase(); }
  var PALET = ['#2f6b4f', '#35657a', '#48608f', '#67588d', '#8a5a3a', '#84506a', '#5f6d38', '#4c6168'];
  function warna(n) { var h = 0; String(n).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return PALET[h % PALET.length]; }
  function avatar(n, cls) { return '<div class="avatar ' + (cls || '') + '" style="background:' + warna(n) + '">' + esc(inisial(n)) + '</div>'; }
  function muat(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function simpan(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Penyimpanan HP penuh.', true); } }
  function tidur(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function namaUnit(u) { return Core.UNIT_JAGA[u] || u || '–'; }
  function labelUnit(u) { return '<span class="label ' + (u === 'BK' ? 'oranye' : '') + '">' + esc(namaUnit(u)) + '</span>'; }
  function sapaan() {
    var m = Core.lokal(new Date()).menit;
    return m < 660 ? 'Selamat pagi' : m < 900 ? 'Selamat siang' : m < 1080 ? 'Selamat sore' : 'Selamat malam';
  }
  function keInputWaktu(d) {
    var l = Core.lokal(d);
    return l.tahun + '-' + ('0' + (l.bulan + 1)).slice(-2) + '-' + ('0' + l.tanggal).slice(-2) + 'T' + Core.menitKeJam(l.menit);
  }
  function dariInputWaktu(v) { return v ? new Date(v + ':00+07:00') : null; }
  function angka(v) { var s = String(v || '').replace(/[^\d-]/g, ''); return s === '' || s === '-' ? 0 : Number(s); }
  function formatRibuan(v) {
    var neg = String(v).trim().charAt(0) === '-';
    var d = String(v).replace(/\D/g, '');
    if (!d) return neg ? '-' : '';
    return (neg ? '-' : '') + Number(d).toLocaleString('id-ID');
  }

  /* ================= IKON ================= */
  var IK = IKON; /* ikon.js */
  function ik(n, cls) { return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IK[n] || '') + '</svg>'; }
  /* Ikon berukuran menurut tempatnya (kelas i3 di styles.css) */
  function ik3(n, cls) { return ik(n, 'i3 ' + (cls || '')); }

  /* ================= STATE ================= */
  var S = {
    sesi: muat('bo_sesi'),            // { token, user }
    perangkat: muat('bo_perangkat'),  // { token, id, nama, unit, roster, salt }
    cache: muat('bo_cache') || {},    // { jadwal, pengaturan, daftarPegawai, sinkronTerakhir }
    aktif: muat('bo_aktif') || {},    // userId -> { sesiId, masuk, unit }
    jejak: muat('bo_jejak') || {},    // userId -> [{ tipe, waktu, unit }] (hari ini)
    ditolak: muat('bo_ditolak') || [],
    offlineDemo: false, antrean: 0, tertahan: [], sedangSinkron: false,
    layar: null, param: {}, riwayat: [], aksi: {}, data: {}, unitUser: null
  };
  function simpanCache() { simpan('bo_cache', S.cache); }
  function simpanAktif() { simpan('bo_aktif', S.aktif); simpan('bo_jejak', S.jejak); }
  function jadwal() { return S.cache.jadwal || Core.JADWAL_AWAL; }
  function setel() { var p = {}, k; for (k in Core.PENGATURAN_AWAL) p[k] = Core.PENGATURAN_AWAL[k]; var c = S.cache.pengaturan || {}; for (k in c) p[k] = c[k]; return p; }
  function peran() { return S.sesi && S.sesi.user ? S.sesi.user.peran : null; }

  /* ================= ANTREAN OFFLINE (IndexedDB) ================= */
  var dbJanji = null;
  function idb() {
    if (dbJanji) return dbJanji;
    dbJanji = new Promise(function (ok, gagal) {
      var r = indexedDB.open('binawa-office', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('antrean', { keyPath: 'id' }); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { gagal(r.error); };
    });
    return dbJanji;
  }
  function qOp(mode, fn) {
    return idb().then(function (db) {
      return new Promise(function (ok, gagal) {
        var tx = db.transaction('antrean', mode), st = tx.objectStore('antrean'), hasil;
        var r = fn(st);
        if (r) r.onsuccess = function () { hasil = r.result; };
        tx.oncomplete = function () { ok(hasil); };
        tx.onerror = function () { gagal(tx.error); };
      });
    });
  }
  function qTambah(item) { return qOp('readwrite', function (st) { return st.put(item); }); }
  function qSemua() { return qOp('readonly', function (st) { return st.getAll(); }).then(function (a) { return (a || []).sort(function (x, y) { return x.dibuat - y.dibuat; }); }); }
  function qHapus(id) { return qOp('readwrite', function (st) { return st.delete(id); }); }

  /* ================= API ================= */
  function GalatApi(pesan, offline) { this.pesan = pesan; this.offline = !!offline; this.sesiHabis = /masuk lagi|sudah dicabut|Akun tidak aktif/i.test(pesan || ''); }
  /* Tiap permintaan bernomor (rid). Bila jawabannya tidak sampai lalu tombolnya ditekan lagi, nomornya tetap sama
     sehingga server tahu itu pekerjaan yang sama dan tidak mencatatnya dua kali. */
  var ridKu = {};
  function api(action, data, token) {
    if (action === 'sync' || action === 'awal' || action === 'kasirData') return kirimApi(action, data, token);
    var k = action + JSON.stringify(data || {}), r = ridKu[k];
    if (!r || Date.now() - r.t > 1800000) r = ridKu[k] = { id: uid(), t: Date.now() };
    return kirimApi(action, data, token, r.id).then(function (h) { delete ridKu[k]; return h; }, function (e) {
      if (!e.offline && !e.ragu) delete ridKu[k];
      throw e;
    });
  }
  /* Laporan membaca banyak data dan AI perlu waktu, jadi ditunggu lebih lama */
  var LAMA = { bacaNota: 170000, aiKunci: 90000, laporan: 90000, neraca: 90000, ringkasan: 90000, kasData: 90000, titipanDaftar: 90000, belanjaSimpan: 120000, belanjaBatal: 60000, laporanStok: 90000, cadangan: 170000, bisyarohSimpan: 90000 };
  function kirimApi(action, data, token, rid) {
    if (DEMO) {
      return tidur(220).then(function () {
        if (S.offlineDemo || !navigator.onLine) throw new GalatApi('Tidak ada koneksi internet.', true);
        var r = Demo.panggil({ action: action, data: data || {}, token: token, rid: rid });
        if (!r.ok) throw new GalatApi(r.pesan);
        return r.data;
      });
    }
    var ctrl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, LAMA[action] || 30000);
    return fetch(CFG.API_URL, {
      method: 'POST', redirect: 'follow', signal: ctrl ? ctrl.signal : undefined,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: action, data: data || {}, token: token, rid: rid })
    }).then(function (res) {
      return res.text().then(function (teks) {
        try { return JSON.parse(teks); } catch (e) { var g = new GalatApi('Server tidak memberi jawaban yang benar.'); g.ragu = true; throw g; }
      }, function () { throw new GalatApi('Sinyal terputus sebelum server menjawab.', true); });
    }, function () {
      throw new GalatApi('Tidak ada koneksi internet.', true);
    }).then(function (j) {
      clearTimeout(t);
      if (!j.ok) { var g = new GalatApi(j.pesan); g.ragu = /kesalahan di server|sibuk/i.test(j.pesan || ''); throw g; }
      return j.data;
    }, function (e) { clearTimeout(t); throw e; });
  }
  /* Jam yang benar: jam server ditambah waktu berjalan, tidak ikut berubah bila jam HP diubah */
  var jamServer = null;
  function setelJam(w) { var t = new Date(w).getTime(); if (t && window.performance) jamServer = { t: t, p: performance.now(), d: Date.now() }; }
  function waktuPasti() {
    if (!jamServer) return undefined;
    var p = performance.now() - jamServer.p, d = Date.now() - jamServer.d;
    return d > p + 5000 ? undefined : Math.round(jamServer.t + p); // HP sempat tidur: penghitungnya ikut berhenti, jadi tidak dipakai
  }
  function apiU(action, data) {
    return api(action, data, S.sesi && S.sesi.token).catch(function (e) {
      if (e.sesiHabis) { keluar(e.pesan); }
      throw e;
    });
  }
  function apiD(action, data) {
    return api(action, data, S.perangkat && S.perangkat.token).catch(function (e) {
      if (e.sesiHabis && S.perangkat) { simpan('bo_perangkat', null); S.perangkat = null; S.unitUser = null; kasirApi.kosongkanKasir(); toast(e.pesan, true); go('pilihPeran', {}, { akar: true }); hitungAntrean(); }
      throw e;
    });
  }

  /* ================= SINKRON ================= */
  function hitungAntrean() {
    return qSemua().then(function (a) {
      var tahan = a.filter(function (it) { return !milikSesi(it); });
      S.antrean = a.length - tahan.length; S.tertahan = tahan; perbaruiPil();
      var w = document.getElementById('wadahTahan'); if (w) w.innerHTML = kartuTertahan();
      return a;
    });
  }
  /* Data milik akun lain (atau HP unit yang sudah dicabut) tidak bisa dikirim oleh yang sedang masuk, kecuali dititipkan ke manajer */
  function milikSesi(it) {
    if (it.titip) return !!(S.sesi && !S.perangkat && peran() === 'manajer');
    if (it.auth === 'dev') return !!(S.perangkat && S.perangkat.token);
    return !!(S.sesi && S.sesi.user && String(S.sesi.user.id) === String(it.userId));
  }
  function namaTertahan() { var n = {}; S.tertahan.forEach(function (i) { n[i.nama || 'tanpa nama'] = 1; }); return Object.keys(n).slice(0, 4).join(', '); }
  function bolehTitip() { return !S.perangkat && peran() === 'manajer'; }
  function teksTertahan() {
    return '<b>' + S.tertahan.length + ' data milik ' + esc(namaTertahan()) + ' belum terkirim dari HP ini.</b> ' + (bolehTitip() ? 'Anda bisa mengirimkannya. Nota dan absennya tetap atas nama mereka.' : 'Data aman di HP ini. Terkirim saat ia masuk lagi di sini, atau minta manajer masuk di HP ini.');
  }
  function kartuTertahan() {
    if (!S.tertahan.length) return '';
    return '<div class="kartu perhatian"><div class="status-baris" style="padding:0">' + ik('awas') + '<span class="kecil">' + teksTertahan() + '</span></div>' + (bolehTitip() ? '<button class="tombol penuh kecil" style="margin-top:12px" data-a="kirimTitipan">' + ik('unggah') + 'Kirim ' + S.tertahan.length + ' data</button>' : '') + '</div>';
  }
  function kirimTitipan() {
    if (!onlineSekarang()) return toast('Belum ada internet.', true);
    var d = S.tertahan.slice(), lama = S.ditolak.length;
    Promise.all(d.map(function (it) { it.titip = true; it.ev.titipan = true; return qTambah(it); })).then(sinkron).then(function () {
      var gagal = S.ditolak.length - lama;
      toast(gagal > 0 ? gagal + ' data ditolak server. Lihat di Lainnya.' : S.antrean ? 'Sebagian data belum terkirim.' : d.length + ' data terkirim.', gagal > 0 || !!S.antrean);
      render();
    });
  }
  var janjiSinkron = null;
  function sinkron() {
    if (janjiSinkron) return janjiSinkron;
    var lewati = {}, adaKasir = false; // lewati: ditolak sementara oleh server pada putaran ini
    S.sedangSinkron = true; perbaruiPil();
    function putaran() { return hitungAntrean().then(function (semua) {
      var batch = semua.filter(milikSesi).filter(function (it) { return !lewati[it.id]; });
      /* Foto absen besar, jadi dikirim sedikit demi sedikit; nota kecil boleh lebih banyak */
      var foto = 0; batch = batch.filter(function (it, i) { if (it.ev.foto) foto++; return i < 12 && foto <= 4; });
      if (!batch.length) return;
      var dev = batch.filter(function (b) { return b.auth === 'dev' && !b.titip; });
      var usr = batch.filter(function (b) { return b.auth !== 'dev' || b.titip; });
      var kirim = function (items, fn) {
        if (!items.length) return Promise.resolve();
        return fn('sync', { events: items.map(function (i) { return i.ev; }), kirim: Date.now() }).then(function (r) {
          if (r.waktuServer) setelJam(r.waktuServer);
          return Promise.all(r.hasil.map(function (h) {
            var it = items.filter(function (i) { return i.ev.id === h.id; })[0];
            if (!it) return null;
            if (kasirApi.kejadianKasir(it)) adaKasir = true;
            if (h.ok) return qHapus(it.id);
            if (h.tolak) {
              return tolak(it, h.pesan);
            }
            lewati[it.id] = true;
            it.coba = (it.coba || 0) + 1;
            return it.coba >= 30 ? tolak(it, h.pesan) : qTambah(it);
          }));
        });
      };
      return kirim(dev, apiD).then(function () { return kirim(usr, apiU); }).then(function () {
        S.cache.sinkronTerakhir = new Date().toISOString(); simpanCache();
        return putaran();
      });
    }); }
    janjiSinkron = putaran().catch(function () { /* offline: coba lagi nanti */ }).then(function () {
      S.sedangSinkron = false; janjiSinkron = null;
      if (adaKasir) kasirApi.muatKasir().catch(function () { });
      return hitungAntrean();
    });
    return janjiSinkron;
  }
  var NAMA_KEJADIAN = { masuk: 'Absen masuk', pulang: 'Absen pulang', jual: 'Nota', batalJual: 'Pembatalan nota', lunas: 'Pelunasan bon', batalLunas: 'Batal lunas', antrean: 'Antrean', kasBuka: 'Buka kas', kasTutup: 'Tutup kas', retur: 'Barang dikembalikan', cicil: 'Cicilan bon', kasKeluar: 'Uang keluar', batalKeluar: 'Batal uang keluar', ajukanMasuk: 'Barang masuk', perluBeli: 'Catatan barang habis', tutupBeli: 'Daftar belanja' };
  function tolak(it, pesan) {
    var ev = it.ev, rinci = ev.tipe === 'jual' ? ' ' + ev.nota.nomor + ' ' + rp(ev.nota.total) : ev.jumlah && /kasKeluar|cicil/.test(ev.tipe) ? ' ' + rp(ev.jumlah) : '';
    var catatan = { id: it.id, waktu: new Date().toISOString(), pesan: pesan, tipe: (NAMA_KEJADIAN[ev.tipe] || ev.tipe) + rinci, nama: it.nama, saat: ev.waktu };
    /* Disimpan utuh (kecuali foto) agar bisa dikirim ulang setelah penyebabnya dibereskan */
    var salin = JSON.parse(JSON.stringify(it)); delete salin.ev.foto; catatan.it = salin;
    S.ditolak = S.ditolak.filter(function (d) { return d.id !== it.id; });
    S.ditolak.unshift(catatan); S.ditolak = S.ditolak.slice(0, 100); simpan('bo_ditolak', S.ditolak);
    toast(catatan.tipe + ' ' + (it.nama || '') + ' ditolak: ' + pesan, true);
    return qHapus(it.id);
  }
  function onlineSekarang() { return navigator.onLine && !S.offlineDemo; }
  function pil() {
    var cls = '', ikon = 'awan', teks = 'Tersimpan';
    if (!onlineSekarang()) { cls = 'offline'; ikon = 'offline'; teks = S.antrean ? S.antrean + ' menunggu' : 'Offline'; }
    else if (S.antrean) { cls = 'tunggu'; ikon = 'unggah'; teks = S.sedangSinkron ? 'Mengirim…' : S.antrean + ' menunggu'; }
    else if (S.tertahan.length) { cls = 'tunggu'; ikon = 'awas'; teks = S.tertahan.length + ' tertahan'; }
    return '<button class="status-sinkron ' + cls + '" data-a="pilSinkron" id="pil">' + ik(ikon) + esc(teks) + '</button>';
  }
  function perbaruiPil() { var el = document.getElementById('pil'); if (el) el.outerHTML = pil(); }

  /* ================= TOAST & LEMBAR ================= */
  function toast(pesan, galat) {
    var w = document.getElementById('toast');
    var el = document.createElement('div');
    el.className = 'toast' + (galat ? ' galat' : ' biasa');
    el.innerHTML = ik(galat ? 'awas' : 'cek') + '<span>' + esc(pesan) + '</span>';
    if (!galat) w.querySelectorAll('.toast.biasa').forEach(function (x) { x.remove(); }); // scan cepat: cukup pesan terakhir
    else { var g = w.querySelectorAll('.toast.galat'); g.forEach(function (x, i) { if (i < g.length - 1 || x.textContent.indexOf('PIN salah') >= 0) x.remove(); }); }
    w.appendChild(el);
    if (navigator.vibrate && !galat) navigator.vibrate(30);
    setTimeout(function () { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(function () { el.remove(); }, 300); }, galat ? 4500 : 2600);
  }
  function lembar(html, setelah) {
    tutupLembar();
    var l = document.createElement('div');
    l.className = 'latar'; l.id = 'latar';
    l.innerHTML = '<div class="lembar" role="dialog"><div class="pegangan"></div>' + html + '</div>';
    l.addEventListener('click', function (e) { if (e.target === l) tutupLembar(); });
    document.body.appendChild(l); tambahLangkah();
    if (setelah) setelah(l.querySelector('.lembar'));
    return l;
  }
  /* Pustaka besar baru dimuat saat dipakai; berkasnya ikut tersimpan di HP oleh sw.js */
  var PUSTAKA = { zxing: 'ZXing', qrcode: 'qrcode', leaflet: 'L' }, pustakaJanji = {};
  function muatPustaka(nama) {
    if (window[PUSTAKA[nama]]) return Promise.resolve();
    if (!pustakaJanji[nama]) pustakaJanji[nama] = new Promise(function (ok, gagal) {
      if (nama === 'leaflet') { var c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'pustaka/leaflet.css'; document.head.appendChild(c); }
      var s = document.createElement('script'); s.src = 'pustaka/' + nama + '.js';
      s.onload = function () { if (window[PUSTAKA[nama]]) ok(); else s.onerror(); };
      s.onerror = function () { pustakaJanji[nama] = null; s.remove(); gagal(new Error('Pustaka ' + nama + ' tidak termuat')); };
      document.head.appendChild(s);
    });
    return pustakaJanji[nama];
  }
  function tutupLembar() { var l = document.getElementById('latar'); if (l) l.remove(); }
  function konfirmasi(judul, pesan, label, bahaya) {
    return new Promise(function (ok) {
      lembar('<h3>' + esc(judul) + '</h3><p class="redup">' + esc(pesan) + '</p><div class="grid2" style="margin-top:16px"><button class="tombol garis" data-k="0">Batal</button><button class="tombol ' + (bahaya ? 'bahaya' : '') + '" data-k="1">' + esc(label || 'Ya') + '</button></div>', function (el) {
        el.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { tutupLembar(); ok(b.getAttribute('data-k') === '1'); }; });
      });
    });
  }

  /* ================= RUTE & RENDER ================= */
  var nomorRender = 0;
  function go(layar, param, opsi) {
    opsi = opsi || {};
    if (opsi.akar) S.riwayat = [];
    else if (S.layar && !opsi.ganti) S.riwayat.push({ layar: S.layar, param: S.param });
    S.layar = layar; S.param = param || {};
    tambahLangkah();
    window.scrollTo(0, 0);
    return render();
  }
  /* Tombol kembali Android: setiap langkah maju menambah satu riwayat peramban. Saat tombol kembali ditekan,
     lembar ditutup dulu, lalu layar sebelumnya, lalu beranda; baru setelah itu aplikasi tertutup. */
  var langkah = (history.state && history.state.bo) || 0, lewatkan = false;
  function diBeranda() { return S.layar === beranda() && !S.riwayat.length; }
  function tambahLangkah() {
    var perlu = S.riwayat.length + (S.layar !== beranda() && !S.riwayat.length ? 1 : 0) + (document.getElementById('latar') ? 1 : 0);
    if (langkah < perlu) { langkah++; history.pushState({ bo: langkah }, ''); }
  }
  window.addEventListener('popstate', function (e) {
    var ke = (e.state && e.state.bo) || 0, maju = ke > langkah; langkah = ke;
    if (lewatkan) { lewatkan = false; return; }
    if (maju) return;
    if (document.getElementById('latar')) return tutupLembar();
    if (!diBeranda()) return kembali();
    toast('Tekan kembali sekali lagi untuk keluar.');
    if (ke > 0) { lewatkan = true; history.go(-ke); }
  });
  function kembali() {
    var p = S.riwayat.pop();
    if (p) { S.layar = p.layar; S.param = p.param; return render(); }
    return go(beranda(), {}, { akar: true });
  }
  function beranda() {
    if (S.perangkat) return S.unitUser ? 'unitMenu' : 'unitRoster';
    var p = peran();
    if (p === 'manajer' && S.sesi.buatPin && !S.tundaPin) return 'gantiPin';
    return p === 'pegawai' ? 'beranda' : p ? 'mBeranda' : 'pilihPeran';
  }
  function act(nama, fn) { S.aksi[nama] = fn; return 'data-a="' + nama + '"'; }
  function render() {
    var nomor = ++nomorRender;
    var v = LAYAR[S.layar];
    S.aksi = {}; S.segar = null;
    var tunda = setTimeout(function () {
      if (nomor === nomorRender) $app.innerHTML = kerangka({ judul: '', html: '<div class="muat"><div class="putar"></div></div>', kembali: S.riwayat.length > 0 });
    }, 180);
    return Promise.resolve().then(function () { return v(S.param); }).catch(function (e) {
      return { judul: 'Ada kendala', kembali: true, html: '<div class="kartu kosong">' + ik3('awas') + '<div class="tebal">' + esc(e && e.pesan || 'Gagal memuat.') + '</div><p class="kecil">' + (e && e.offline ? 'Data ini butuh internet. Coba lagi saat sinyal ada.' : '') + '</p><button class="tombol kedua" ' + act('ulang', render) + '>' + ik('segar') + 'Coba lagi</button></div>' };
    }).then(function (o) {
      clearTimeout(tunda);
      if (nomor !== nomorRender || !o) return;
      if (versiBaru && amanMuatUlang()) { location.reload(); return; }
      $app.innerHTML = kerangka(o); $app.classList.toggle('lebar', !!o.lebar);
      if (o.setelah) o.setelah();
      document.querySelectorAll('.cari input').forEach(tandaiCari);
      document.querySelectorAll('.chips:not(.lipat) .chip.aktif').forEach(function (c) { var w = c.parentNode, k = c.offsetLeft - w.offsetLeft; if (k + c.offsetWidth > w.clientWidth) w.scrollLeft = k - 40; });
      perbaruiJam();
    });
  }
  function kerangka(o) {
    var atas = '<header class="atas">' + (o.kembali ? '<button class="kembali" data-a="kembali" aria-label="Kembali">' + ik('kiri') + '</button>' : '') +
      '<h1>' + esc(o.judul || '') + '</h1>' + (o.tanpaPil ? '' : pil()) + '</header>';
    var demo = DEMO && o.pitaDemo ? '<div class="pita-demo">' + ik('info') + '<span><b>Mode demo</b> — data contoh, tersimpan di HP ini saja.</span></div>' : '';
    return atas + demo + '<main class="layar ' + (o.kelas || '') + ' ' + (o.nav ? '' : 'tanpa-nav') + '">' + o.html + '</main>' + (o.nav ? navBawah(o.nav) : '');
  }
  var NAV = {
    pegawai: [['beranda', 'Beranda', 'home'], ['kasir', 'Kasir', 'keranjang'], ['bon', 'Bon', 'buku'], ['stok', 'Stok', 'kotak'], ['akun', 'Akun', 'user']],
    unit: [['unitMenu', 'Beranda', 'home'], ['kasir', 'Kasir', 'keranjang'], ['bon', 'Bon', 'buku'], ['stok', 'Stok', 'kotak'], ['unitRoster', 'Ganti orang', 'users']],
    manajer: [['mBeranda', 'Beranda', 'home'], ['kasir', 'Kasir', 'keranjang'], ['belanja', 'Belanja', 'belanja'], ['laporan', 'Laporan', 'grafik'], ['lainnya', 'Lainnya', 'grid']],
    pengawas: [['mBeranda', 'Beranda', 'home'], ['laporan', 'Laporan', 'grafik'], ['rekap', 'Absensi', 'jam'], ['bisyaroh', 'Bisyaroh', 'koin'], ['akun', 'Akun', 'user']]
  };
  function navBawah(aktif) {
    return '<nav class="nav">' + (NAV[S.perangkat ? 'unit' : peran()] || []).map(function (n) {
      return '<button class="' + (n[0] === aktif ? 'aktif' : '') + '" data-nav="' + n[0] + '"><span class="ikon-nav">' + ik3(n[2]) + '</span>' + n[1] + '</button>';
    }).join('') + '</nav>';
  }
  document.addEventListener('click', function (e) {
    var nav = e.target.closest('[data-nav]');
    if (nav) { go(nav.getAttribute('data-nav'), {}, { akar: true }); return; }
    var el = e.target.closest('[data-a]');
    if (!el) return;
    var n = el.getAttribute('data-a');
    if (n === 'kembali') return kembali();
    if (n === 'pilSinkron') return infoSinkron();
    if (n === 'kirimTitipan') { tutupLembar(); return kirimTitipan(); }
    if (S.aksi[n]) S.aksi[n](el, e);
  });
  function perbaruiJam() {
    var now = new Date();
    document.querySelectorAll('[data-jam]').forEach(function (el) { el.textContent = fmtJam(now); });
    document.querySelectorAll('[data-tgl]').forEach(function (el) { el.textContent = FMT.hari.format(now); });
  }
  function infoSinkron() {
    var t = S.cache.sinkronTerakhir;
    lembar('<h3>Status penyimpanan</h3>' +
      '<div class="status-baris">' + ik(onlineSekarang() ? 'awan' : 'offline') + '<span>' + (onlineSekarang() ? 'Terhubung ke internet' : 'Sedang offline — data tetap tersimpan di HP') + '</span></div>' +
      '<div class="status-baris">' + ik('unggah') + '<span>' + (S.antrean ? S.antrean + ' data menunggu dikirim' : 'Semua data sudah terkirim') + '</span></div>' +
      kartuTertahan() +
      '<div class="status-baris">' + ik('jam') + '<span>Terakhir terkirim: ' + (t ? fmtTgl(t) + ' ' + fmtJam(t) : 'belum pernah') + '</span></div>' +
      '<button class="tombol penuh" id="sinkronSekarang" style="margin-top:12px">' + ik('segar') + 'Kirim sekarang</button>', function (el) {
      el.querySelector('#sinkronSekarang').onclick = function () {
        tutupLembar();
        if (!onlineSekarang()) return toast('Belum ada internet. Data akan terkirim otomatis nanti.', true);
        sinkron().then(function () { toast(S.antrean ? 'Sebagian data belum terkirim.' : 'Semua data terkirim.', !!S.antrean); });
      };
    });
  }

  /* ================= PIN PAD ================= */
  function pinPad(id) {
    var tombol = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button data-pin="' + n + '">' + n + '</button>'; }).join('');
    return '<div class="pin-wadah" id="' + id + '"><div class="pin-titik">' + '<span></span>'.repeat(6) + '</div>' +
      '<div class="pin-pad">' + tombol + '<button class="kosong-btn" disabled></button><button data-pin="0">0</button><button data-pin="del" aria-label="Hapus">' + ik('hapusKiri') + '</button></div></div>';
  }
  function pasangPin(id, selesai) {
    var wadah = document.getElementById(id), nilai = '', sibuk = false;
    if (!wadah) return;
    var titik = wadah.querySelector('.pin-titik');
    function tampil() { titik.querySelectorAll('span').forEach(function (s, i) { s.className = i < nilai.length ? 'isi' : ''; }); }
    function tekan(k) {
      if (sibuk) return;
      if (k === 'del') nilai = nilai.slice(0, -1);
      else if (nilai.length < 6) nilai += k;
      tampil();
      if (nilai.length === 6) {
        sibuk = true;
        Promise.resolve(selesai(nilai)).then(function (hasil) {
          if (hasil === true) return;
          titik.classList.remove('goyang'); void titik.offsetWidth; titik.classList.add('goyang');
          if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
          if (hasil) toast(hasil, true);
          nilai = ''; tampil();
        }).then(function () { sibuk = false; });
      }
    }
    wadah.querySelectorAll('[data-pin]').forEach(function (b) { b.onclick = function () { tekan(b.getAttribute('data-pin')); }; });
    var kb = function (e) {
      if (!document.getElementById(id)) return document.removeEventListener('keydown', kb);
      if (/^\d$/.test(e.key)) tekan(e.key); else if (e.key === 'Backspace') tekan('del');
    };
    document.addEventListener('keydown', kb);
  }

  /* ================= SESI ABSEN (lokal) ================= */
  function sesiAktif(userId) {
    var a = S.aktif[userId];
    if (!a) return null;
    var tutup = Core.waktuTutupOtomatis(Core.jadwalUnit(jadwal(), a.unit), a.masuk, setel().durasiDefaultJam);
    if (Date.now() > Core.batasPulang(tutup, setel().lemburMaksMenit).getTime()) { a.kadaluarsa = true; a.tutupOtomatis = tutup.toISOString(); }
    return a;
  }
  function catatJejak(userId, tipe, waktu, unit) {
    var hariIni = Core.tglKey(new Date());
    var list = (S.jejak[userId] || []).filter(function (j) { return Core.tglKey(j.waktu) === hariIni; });
    list.push({ tipe: tipe, waktu: waktu, unit: unit });
    S.jejak[userId] = list;
  }
  function jejakHariIni(userId) {
    var hariIni = Core.tglKey(new Date());
    return (S.jejak[userId] || []).filter(function (j) { return Core.tglKey(j.waktu) === hariIni; });
  }
  function rekonsiliasi(userId, sesiServer) {
    var terbuka = sesiServer.filter(function (a) { return !a.pulang && a.status !== 'batal' && String(a.userId) === String(userId); })[0];
    var lokal = S.aktif[userId];
    return qSemua().then(function (antre) {
      var pending = function (sesiId, tipe) { return antre.some(function (i) { return i.ev.sesiId === sesiId && (!tipe || i.ev.tipe === tipe); }); };
      if (terbuka) {
        if (!lokal || lokal.sesiId !== terbuka.id) {
          if (!(lokal && pending(lokal.sesiId, 'masuk')) && !pending(terbuka.id, 'pulang')) S.aktif[userId] = { sesiId: terbuka.id, masuk: terbuka.masuk, unit: terbuka.unit };
        }
      } else if (lokal && !pending(lokal.sesiId)) {
        var srv = sesiServer.filter(function (a) { return a.id === lokal.sesiId; })[0];
        if (srv && srv.otomatis) toast('Sesi sejak ' + fmtJam(srv.masuk) + ' ditutup otomatis pukul ' + fmtJam(srv.pulang) + ' karena lupa absen pulang.', true);
        delete S.aktif[userId];
      }
      simpanAktif();
    });
  }
  function catatAwal(r) { S.awalPada = Date.now(); S.cache.versiServer = r.versi || 'lama'; if (r.waktuServer) setelJam(r.waktuServer); }
  /* Aplikasi di GitHub dan server di Apps Script harus diperbarui bersama */
  function pitaVersi() {
    var v = S.cache.versiServer; if (!v || v === Core.VERSI) return '';
    var urut = function (x) { return String(x).split('.').reduce(function (a, b) { return a * 1000 + (parseInt(b, 10) || 0); }, 0); }, lama = urut(v) < urut(Core.VERSI);
    return '<div class="kartu perhatian"><div class="status-baris" style="padding:0">' + ik('awas') + '<span class="kecil"><b>Versi belum sama.</b> ' + (lama ? 'Server di Apps Script masih versi ' + esc(v) + ', aplikasi sudah ' + Core.VERSI + '. Tempel Code.gs yang baru, lalu Kelola deployment dan pilih Versi baru.' : 'Server sudah versi ' + esc(v) + ', aplikasi di HP ini masih ' + Core.VERSI + '. Unggah berkas aplikasi yang baru ke GitHub, atau tutup dan buka lagi aplikasi ini.') + '</span></div></div>';
  }
  function muatAwal() {
    if (S.perangkat) {
      return apiD('awal').then(function (r) {
        catatAwal(r); S.cache.jadwal = r.jadwal; S.cache.pengaturan = r.pengaturan; simpanCache();
        S.perangkat.roster = r.roster; S.perangkat.salt = r.salt; S.perangkat.nama = r.perangkat.nama;
        simpan('bo_perangkat', S.perangkat);
        return Promise.all(r.roster.map(function (u) { return rekonsiliasi(u.id, r.terbuka); }));
      }).catch(function () { });
    }
    if (!S.sesi) return Promise.resolve();
    return apiU('awal').then(function (r) {
      if (!S.sesi) return;
      catatAwal(r); S.cache.jadwal = r.jadwal; S.cache.pengaturan = r.pengaturan; simpanCache();
      if (r.token) S.sesi.token = r.token; // login diperpanjang selama aplikasi dipakai
      S.sesi.buatPin = !!r.buatPin; S.sesi.user = r.user; simpan('bo_sesi', S.sesi);
      return rekonsiliasi(r.user.id, r.sesiSaya);
    }).catch(function () { });
  }

  function muatKasirDiam() { return kasirApi.muatKasir().catch(function () { }); }

  /* ================= LAYAR ================= */
  var LAYAR = {};
  /* Tanda Binawa: atap kios dengan garis emas. Sama dengan ikon aplikasi (alat/logo.js). */
  var LOGO = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 23v15a3 3 0 0 0 3 3h24a3 3 0 0 0 3-3V23"/><path d="M11 7h26l5 10a6 6 0 0 1-12 0 6 6 0 0 1-12 0 6 6 0 0 1-12 0z"/><path d="M18 33h12" stroke="#e3c36a"/></svg>';

  /* ---------- Pencarian di layar ----------
     Isian cari disimpan di parameter layar, jadi masih ada saat kembali dari hasil yang dibuka. */
  function kotakCari(id, teks) {
    return '<div class="cari">' + ik('cari') + '<input class="input" type="search" id="' + id + '" placeholder="' + teks + '" aria-label="' + teks + '" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"><button class="bersih" type="button" aria-label="Hapus pencarian">' + ik('x') + '</button></div>';
  }
  function tandaiCari(i) { var w = i.closest('.cari'); if (w) w.classList.toggle('isi', !!i.value); }
  document.addEventListener('input', function (e) { if (e.target.closest && e.target.closest('.cari')) tandaiCari(e.target); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.cari .bersih'); if (!b) return;
    var i = b.parentNode.querySelector('input'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus();
  });
  function kataCari(v) { return String(v || '').toLowerCase().trim().split(/\s+/).filter(Boolean); }
  /* Menyaring baris .item yang sudah tergambar; judul bagian yang tidak punya hasil ikut disembunyikan */
  function saringBaris(id, selesai) {
    var c = document.getElementById(id), main = document.querySelector('main'); if (!c) return;
    var param = S.param, kosong = document.createElement('div'); kosong.className = 'kosong'; kosong.style.display = 'none'; main.appendChild(kosong);
    var jalan = function () {
      var q = kataCari(c.value), ada = 0; param['cari_' + id] = c.value;
      main.querySelectorAll('.kartu.rapat').forEach(function (k) {
        var n = 0, item = k.querySelectorAll('.item'); if (!item.length) { k.style.display = q.length ? 'none' : ''; return; }
        item.forEach(function (x) { var t = (x.textContent + ' ' + (x.getAttribute('data-kata') || '')).toLowerCase(), cocok = q.every(function (w) { return t.indexOf(w) >= 0; }); x.style.display = cocok ? '' : 'none'; if (cocok) n++; });
        var tampak = Array.prototype.filter.call(item, function (x) { x.style.borderBottomColor = ''; return x.style.display !== 'none'; }); if (n) tampak[n - 1].style.borderBottomColor = 'transparent';
        k.style.display = n ? '' : 'none'; ada += n;
        var j = k.previousElementSibling; if (j && j.classList.contains('judul-bagian')) j.style.display = n ? '' : 'none';
      });
      kosong.style.display = q.length && !ada ? '' : 'none'; kosong.innerHTML = ik3('cari') + '<div>Tidak ada yang cocok dengan “' + esc(c.value.trim()) + '”.</div>';
      if (selesai) selesai(q.length > 0);
    };
    c.value = param['cari_' + id] || ''; c.oninput = jalan; if (c.value) jalan();
  }

  /* ---------- Login ---------- */
  LAYAR.pilihPeran = function () {
    var kartu = function (p, ikon, judul, sub) {
      return '<button class="kartu-peran" ' + act('peran_' + p, function () { go('loginPegawai', { peran: p }); }) + '><div class="ikon-bulat">' + ik3(ikon) + '</div><div class="isi" style="flex:1"><div class="t1">' + judul + '</div><div class="t2">' + sub + '</div></div>' + ik('kanan', 'panah') + '</button>';
    };
    return {
      judul: '', tanpaPil: true, pitaDemo: true,
      html: '<div class="logo-besar"><div class="logo-ikon">' + LOGO + '</div><h1>Binawa Office</h1><p>Absensi & Kasir Unit Usaha Santri</p></div>' +
        '<div id="wadahTahan">' + kartuTertahan() + '</div><div class="judul-bagian">Masuk sebagai</div>' +
        kartu('pegawai', 'user', 'Pegawai', 'Absen dan jaga unit') +
        kartu('manajer', 'manajer', 'Manajer', 'Kelola semua unit dan laporan') +
        kartu('pengawas', 'pengawas', 'Pengawas / Pengasuh', 'Pantau absensi dan laporan') +
        (DEMO ? '<div class="kartu kecil"><b>PIN demo</b><br>Pegawai 111111 · Manajer 246810 · Pengawas 135790</div>' : '') +
        '<div class="versi">Versi ' + Core.VERSI + '</div>'
    };
  };
  LAYAR.loginPegawai = function (p) {
    var pr = p.peran || 'pegawai', daftarHp = S.cache.daftarLogin || (S.cache.daftarPegawai ? { pegawai: S.cache.daftarPegawai } : {});
    var tampil = function (daftar) {
      return {
        judul: 'Pilih nama Anda', kembali: true,
        html: (daftar.length > 5 ? '<div class="cari-layar">' + kotakCari('cariNama', 'Cari nama') + '</div>' : '') +
          (daftar.length ? '<div class="kartu rapat" id="daftarNama">' + daftar.map(function (u) {
            return '<button class="item" ' + act('pilih_' + u.id, function () { go('loginPin', { peran: pr, userId: u.id, nama: u.nama, keluarUnit: p.keluarUnit }); }) + '>' + avatar(u.nama) + '<div class="isi"><div class="t1">' + esc(u.nama) + '</div><div class="t2">' + (pr === 'pegawai' ? String(u.unit).split(',').map(namaUnit).join(' · ') : pr === 'manajer' ? 'Manajer' : 'Pengawas') + '</div></div>' + ik('kanan', 'panah') + '</button>';
          }).join('') + '</div>' : '<div class="kartu kosong">' + ik3('users') + '<div>Belum ada nama. Minta manajer menambahkan nama Anda.</div></div>'),
        setelah: function () { saringBaris('cariNama'); }
      };
    };
    return api('daftarLogin', kunciHp({ peran: pr })).then(function (r) {
      daftarHp[pr] = r.pengguna; S.cache.daftarLogin = daftarHp; delete S.cache.daftarPegawai; simpanCache();
      return tampil(r.pengguna);
    }, function (e) {
      if (e.offline && daftarHp[pr]) return tampil(daftarHp[pr]);
      if (/kode usaha/i.test(e.pesan || '')) return layarKode(e.pesan);
      if (!e.offline) throw e;
      throw new GalatApi('Untuk masuk pertama kali, HP perlu internet.', true);
    });
  };
  /* Setiap HP punya tanda pengenal sendiri, supaya PIN yang salah di satu HP tidak mengunci orang lain. Kode usaha cukup diisi sekali. */
  function kunciHp(d) { var h = muat('bo_hp'); if (!h) { h = uid(); simpan('bo_hp', h); } d.hp = h; d.kode = muat('bo_kode') || ''; return d; }
  function layarKode(pesan) {
    return {
      judul: 'Kode usaha', kembali: true, tanpaPil: true,
      html: kepalaPin('', 'Masukkan kode usaha', 'Cukup sekali di HP ini. Kodenya bisa ditanyakan ke manajer.') + '<div class="kartu"><div class="medan" style="margin-top:0"><label>Kode usaha</label><input class="input besar" id="kodeU" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12"></div>' + (muat('bo_kode') ? '<p class="kecil" style="color:var(--merah)">' + esc(pesan) + '</p>' : '') + '<button class="tombol penuh besar" id="kodeOk">' + ik('cek') + 'Lanjut</button></div>',
      setelah: function () {
        var i = document.getElementById('kodeU'), jalan = function () { var v = i.value.trim(); if (v.length < 4) return toast('Tulis kode usahanya.', true); simpan('bo_kode', v); render(); };
        document.getElementById('kodeOk').onclick = jalan; i.onkeydown = function (e) { if (e.key === 'Enter') jalan(); }; i.focus();
      }
    };
  }
  LAYAR.loginPin = function (p) {
    var sub = p.keluarUnit ? 'PIN manajer, untuk keluar dari mode HP unit' : p.peran === 'pegawai' ? 'Masukkan PIN 6 angka Anda' : p.peran === 'manajer' ? 'Masukkan PIN Anda. Bila belum pernah membuat PIN sendiri, pakai PIN bersama manajer.' : 'Masukkan PIN Anda atau PIN bersama pengawas';
    return {
      judul: '', kembali: true, tanpaPil: true,
      html: kepalaPin(p.nama, 'Halo, ' + p.nama, sub) + pinPad('padLogin'),
      setelah: function () {
        pasangPin('padLogin', function (pin) {
          return api('login', kunciHp({ peran: p.peran, userId: p.userId, pin: pin, perangkat: jenisHp() })).then(function (r) {
            S.pinTadi = r.buatPin ? pin : null;
            return p.keluarUnit ? matikanHpUnit(r) : selesaiLogin(r);
          }).catch(function (e) { return e.pesan || 'Gagal masuk.'; });
        });
      }
    };
  };
  function kepalaPin(nama, judul, sub) {
    return '<div style="text-align:center;padding-top:10px">' + (nama ? avatar(nama, '').replace('class="avatar ', 'style="margin:0 auto 10px;width:64px;height:64px;font-size:24px;border-radius:22px" class="avatar ') : '<div class="ikon-bulat" style="margin:0 auto 10px;width:64px;height:64px;border-radius:22px">' + ik3('kunci') + '</div>') +
      '<div class="tebal" style="font-size:22px">' + esc(judul) + '</div><div class="redup" style="max-width:300px;margin:0 auto">' + esc(sub) + '</div></div>';
  }
  function jenisHp() {
    var u = navigator.userAgent, a = /Android[^;)]*;\s*([^;)]+)/.exec(u), nama = a ? 'Android' + (a[1] && a[1].length > 2 ? ' ' + a[1].replace(/\s*Build.*/, '') : '') : /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Windows/.test(u) ? 'Laptop Windows' : /Mac/.test(u) ? 'Mac' : 'Perangkat lain';
    return nama.slice(0, 40);
  }
  /* PIN sendiri: PIN lama, PIN baru, lalu diulang. Manajer yang masih memakai PIN bersama diminta membuatnya saat masuk. */
  LAYAR.gantiPin = function (p) {
    var wajib = !!S.sesi.buatPin, lama = p.lama || (wajib && S.pinTadi) || '', tahap = !lama ? 'lama' : !p.baru ? 'baru' : 'ulang';
    var teks = { lama: [wajib ? 'PIN bersama dulu' : 'PIN lama', 'Masukkan PIN yang Anda pakai sekarang'], baru: [wajib ? 'Buat PIN sendiri' : 'PIN baru', wajib ? 'Mulai sekarang tiap manajer punya PIN sendiri, 6 angka. Jangan pakai tanggal lahir atau 123456.' : 'Masukkan 6 angka yang mudah Anda ingat'], ulang: ['Ulangi PIN baru', 'Ketik sekali lagi supaya tidak salah'] }[tahap];
    return {
      judul: '', kembali: !wajib, tanpaPil: true,
      html: kepalaPin('', teks[0], teks[1]) + pinPad('padGanti') + (wajib && !onlineSekarang() ? '<button class="tombol garis penuh" style="margin-top:16px" ' + act('tunda', function () { S.tundaPin = true; go(beranda(), {}, { akar: true }); }) + '>Nanti saja, sedang tidak ada internet</button>' : ''),
      setelah: function () {
        pasangPin('padGanti', function (pin) {
          if (tahap === 'lama') { go('gantiPin', { lama: pin }, { ganti: true }); return true; }
          if (tahap === 'baru') {
            if (pin === lama) return 'PIN baru harus berbeda dari PIN lama.';
            if (/^(\d)\1{5}$/.test(pin) || '01234567890'.indexOf(pin) >= 0 || '09876543210'.indexOf(pin) >= 0) return 'PIN itu terlalu mudah ditebak.';
            go('gantiPin', { lama: lama, baru: pin }, { ganti: true }); return true;
          }
          if (pin !== p.baru) { go('gantiPin', { lama: lama }, { ganti: true }); toast('Kedua PIN tidak sama. Ulangi dari awal.', true); return true; }
          return apiU('pinSaya', { pinLama: lama, pinBaru: pin }).then(function (r) {
            S.sesi.token = r.token; S.sesi.buatPin = false; S.pinTadi = null; simpan('bo_sesi', S.sesi);
            toast('PIN Anda sudah diganti.');
            if (wajib || !S.riwayat.length) go(beranda(), {}, { akar: true }); else kembali();
            return true;
          }).catch(function (e) { if (!e.offline && S.sesi) { S.pinTadi = null; go('gantiPin', {}, { ganti: true }); } return e.pesan; });
        });
      }
    };
  };
  function selesaiLogin(r) {
    S.sesi = { token: r.token, user: r.user, buatPin: !!r.buatPin }; S.tundaPin = false; simpan('bo_sesi', S.sesi);
    kasirApi.kosongkanKasir(); kasirApi.pulihkanKeranjang();
    toast('Selamat datang, ' + r.user.nama);
    go(beranda(), {}, { akar: true }); hitungAntrean();
    muatAwal().then(muatKasirDiam).then(function () { if (S.layar === beranda()) render(); sinkron(); });
    return true;
  }
  function keluar(pesan) {
    if (!S.sesi) return;
    S.sesi = null; simpan('bo_sesi', null); S.data = {}; S.pinTadi = null; kasirApi.kosongkanKasir();
    if (pesan) toast(pesan, true);
    go(S.perangkat ? 'unitRoster' : 'pilihPeran', {}, { akar: true }); hitungAntrean();
  }

  /* ---------- Beranda pegawai ---------- */
  function kartuShift(unit) {
    var jd = Core.jadwalUnit(jadwal(), unit), l = Core.lokal(new Date()), daftar = Core.shiftHari(jd, l.hari);
    if (!daftar.length) return '<div class="kartu"><div class="baris"><div class="ikon-bulat">' + ik3('kalender') + '</div><div><div class="tebal">Hari ini libur</div><div class="redup kecil">Absen tetap bisa bila ada tugas.</div></div></div></div>';
    var berjalan = Core.cariShift(jd, new Date(), 0);
    return '<div class="kartu"><h2>Jadwal hari ini' + (unit ? ' · ' + esc(namaUnit(unit)) : '') + '</h2>' + daftar.map(function (s) {
      var now = l.menit, status = now > s.tutup ? '<span class="label abu">Selesai</span>' : berjalan && berjalan.buka === s.buka ? '<span class="label">Sekarang</span>' : '<span class="label kuning">Nanti</span>';
      return '<div class="baris antara" style="padding:6px 0"><div><b>' + esc(s.sesi) + '</b> <span class="redup angka">' + Core.menitKeJam(s.buka) + '–' + Core.menitKeJam(s.tutup) + '</span></div>' + status + '</div>';
    }).join('') + '</div>';
  }
  /* Pegawai dua unit melihat dua jadwal hanya bila jadwal Bakaran memang berbeda */
  function kartuShiftSaya(u) {
    var unit = String(u.unit || '').split(',').filter(Boolean), beda = jadwal().some(function (s) { return s.unit === 'BK'; });
    return beda && unit.length ? unit.map(kartuShift).join('') : kartuShift(unit.length === 1 ? unit[0] : '');
  }
  function kartuAbsenSaya(user, unitOpsi) {
    var a = sesiAktif(user.id);
    var jejak = jejakHariIni(user.id);
    var tombol, status;
    if (a && !a.kadaluarsa) {
      status = '<span class="lencana kuning">' + ik('jam').replace('<svg', '<svg width="14" height="14"') + 'Bertugas sejak ' + fmtJam(a.masuk) + ' · ' + esc(namaUnit(a.unit)) + '</span>';
      tombol = '<button class="tombol-absen pulang" ' + act('absenPulang', function () { go('absen', { userId: user.id, nama: user.nama, mode: 'pulang' }); }) + '>' + ik('keluar') + 'Absen Pulang</button>';
    } else {
      status = '<span class="lencana">' + (a && a.kadaluarsa ? 'Sesi tadi ditutup otomatis ' + fmtJam(a.tutupOtomatis) : 'Belum absen') + '</span>';
      tombol = '<button class="tombol-absen" ' + act('absenMasuk', function () { go('absen', { userId: user.id, nama: user.nama, mode: 'masuk', unitOpsi: unitOpsi }); }) + '>' + ik('masuk') + 'Absen Masuk</button>';
    }
    return { status: status, tombol: tombol, jejak: jejak };
  }
  LAYAR.beranda = function () {
    var u = S.sesi.user, k = kartuAbsenSaya(u, String(u.unit || 'MP').split(','));
    return {
      judul: 'Binawa Office', nav: 'beranda', pitaDemo: true,
      html: '<div class="hero">' + '<div class="sapaan">' + sapaan() + ',</div><div class="nama">' + esc(u.nama) + '</div><div class="jam angka" data-jam></div><div class="tgl" data-tgl></div><div style="margin-top:14px">' + k.status + '</div></div><div id="wadahTahan">' + kartuTertahan() + '</div>' +
        k.tombol + '<button class="tombol penuh besar kuning" style="margin-top:12px" ' + act('keKasir', function () { go('kasir', {}, { akar: true }); }) + '>' + ik3('keranjang') + 'Buka kasir</button>' + kasirApi.pintasBeli() + kartuShiftSaya(u) +
        (k.jejak.length ? '<div class="kartu"><h2>Aktivitas saya hari ini</h2>' + k.jejak.slice().reverse().map(function (j) {
          return '<div class="baris antara" style="padding:6px 0"><div class="baris">' + (j.tipe === 'masuk' ? '<span class="label">Masuk</span>' : '<span class="label oranye">Pulang</span>') + '<span class="redup kecil">' + esc(namaUnit(j.unit)) + '</span></div><b class="angka">' + fmtJam(j.waktu) + '</b></div>';
        }).join('') + '</div>' : '')
    };
  };

  /* ---------- Absen ---------- */
  function kompresFoto(file, teks) {
    return new Promise(function (ok, gagal) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var maks = 480, s = Math.min(1, maks / Math.max(img.width, img.height));
        var w = Math.round(img.width * s), h = Math.round(img.height * s);
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        var g = c.getContext('2d');
        g.drawImage(img, 0, 0, w, h);
        g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, h - 44, w, 44);
        g.fillStyle = '#fff'; g.font = 'bold 15px sans-serif'; g.fillText(teks[0], 10, h - 25);
        g.font = '13px sans-serif'; g.fillText(teks[1], 10, h - 8);
        URL.revokeObjectURL(url);
        var q = 0.62, hasil = c.toDataURL('image/jpeg', q);
        while (hasil.length > 90000 && q > 0.3) { q -= 0.1; hasil = c.toDataURL('image/jpeg', q); }
        ok(hasil);
      };
      img.onerror = function () { URL.revokeObjectURL(url); gagal(new Error('Foto tidak bisa dibaca.')); };
      img.src = url;
    });
  }
  LAYAR.absen = function (p) {
    var st = { foto: null, lok: null, lokStatus: 'cari', unit: null };
    var set = setel();
    var masuk = p.mode === 'masuk';
    var a = S.aktif[p.userId];
    var opsiUnit = masuk ? (p.unitOpsi && p.unitOpsi.length ? p.unitOpsi : ['MP', 'BK']).filter(function (u) { return Core.UNIT_JAGA[u]; }) : [a && a.unit];
    st.unit = opsiUnit[0];
    function perbarui() {
      var lok = document.getElementById('statusLok');
      if (lok) lok.innerHTML = st.lokStatus === 'cari' ? '<div class="putar" style="width:18px;height:18px;border-width:2px"></div><span>Mencari lokasi…</span>' :
        st.lok ? ik('lokasi') + '<span>Lokasi didapat (±' + Math.round(st.lok.akurasi) + ' m)</span>' : ik('awas') + '<span class="redup">Lokasi tidak tersedia. Absen tetap bisa, akan dicatat tanpa lokasi.</span>';
      var btn = document.getElementById('kirimAbsen');
      if (btn) btn.disabled = set.wajibFoto && !st.foto;
    }
    return {
      judul: masuk ? 'Absen Masuk' : 'Absen Pulang', kembali: true,
      html: '<div style="text-align:center;margin-top:4px"><div class="tebal" style="font-size:18px">' + esc(p.nama) + '</div><div class="angka" style="font-size:44px;font-weight:800;letter-spacing:-.03em;line-height:1.1" data-jam></div><div class="redup kecil" data-tgl></div></div>' +
        '<label class="kamera" id="kamera" for="fileFoto"><div class="isi-kamera">' + ik('kamera') + 'Ketuk untuk foto</div></label>' +
        '<input type="file" id="fileFoto" accept="image/*" capture="user" hidden>' +
        (opsiUnit.length > 1 ? '<div class="judul-bagian" style="margin-top:4px">Unit yang dijaga</div><div class="chips" id="pilihUnit">' + opsiUnit.map(function (u, i) { return '<button class="chip ' + (i === 0 ? 'aktif' : '') + '" data-unit="' + u + '">' + esc(namaUnit(u)) + '</button>'; }).join('') + '</div>' :
          '<div class="baris" style="justify-content:center">' + labelUnit(st.unit) + '</div>') +
        '<div class="kartu" style="padding:6px 16px"><div class="status-baris" id="statusLok"></div>' +
        (!masuk && a ? '<div class="status-baris">' + ik('jam') + '<span>Masuk pukul <b>' + fmtJam(a.masuk) + '</b> · sudah ' + durasi(Core.selisihMenit(a.masuk, new Date())) + '</span></div>' : '') + '</div>' +
        '<button class="tombol-absen ' + (masuk ? '' : 'pulang') + '" id="kirimAbsen" disabled>' + ik(masuk ? 'masuk' : 'keluar') + (masuk ? 'Absen Masuk Sekarang' : 'Absen Pulang Sekarang') + '</button>' +
        (set.wajibFoto ? '<p class="redup kecil" style="text-align:center">Foto wajib diambil sebelum absen.</p>' : ''),
      setelah: function () {
        perbarui();
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(function (pos) {
            st.lok = { lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6), akurasi: pos.coords.accuracy };
            st.lokStatus = 'ok'; perbarui();
          }, function () { st.lokStatus = 'gagal'; perbarui(); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
        } else { st.lokStatus = 'gagal'; }
        var pu = document.getElementById('pilihUnit');
        if (pu) pu.onclick = function (e) {
          var b = e.target.closest('[data-unit]'); if (!b) return;
          st.unit = b.getAttribute('data-unit');
          pu.querySelectorAll('.chip').forEach(function (c) { c.classList.toggle('aktif', c === b); });
        };
        document.getElementById('fileFoto').onchange = function (e) {
          var f = e.target.files[0]; if (!f) return;
          var now = new Date();
          kompresFoto(f, [p.nama + ' · ' + (masuk ? 'MASUK' : 'PULANG'), fmtTgl(now) + ' ' + fmtJam(now) + ' WIB · ' + namaUnit(st.unit)]).then(function (d) {
            st.foto = d;
            var k = document.getElementById('kamera');
            k.classList.add('ada'); k.innerHTML = '<img src="' + d + '" alt="Foto absen">';
            perbarui();
          }).catch(function (er) { toast(er.message, true); });
        };
        document.getElementById('kirimAbsen').onclick = function () {
          this.disabled = true;
          kirimAbsen(p, st).catch(function (er) { toast(er.message || 'Gagal menyimpan absen.', true); });
        };
      }
    };
  };
  function kirimAbsen(p, st) {
    var now = new Date(), masuk = p.mode === 'masuk';
    var ev = {
      id: uid(), tipe: p.mode, userId: p.userId, waktu: now.toISOString(),
      lat: st.lok ? st.lok.lat : null, lng: st.lok ? st.lok.lng : null, akurasi: st.lok ? Math.round(st.lok.akurasi) : null,
      foto: st.foto, perangkat: S.perangkat ? S.perangkat.nama : 'HP pribadi', pasti: waktuPasti()
    };
    var info = { mode: p.mode, nama: p.nama, waktu: ev.waktu, unit: st.unit, dariUnit: !!S.perangkat };
    if (masuk) {
      ev.sesiId = uid(); ev.unit = st.unit;
      S.aktif[p.userId] = { sesiId: ev.sesiId, masuk: ev.waktu, unit: st.unit };
      info.telat = Core.hitungTelat(Core.jadwalUnit(jadwal(), st.unit), now, setel().toleransiMenit);
      info.diLuarJadwal = !Core.cariShift(Core.jadwalUnit(jadwal(), st.unit), now);
    } else {
      var a = S.aktif[p.userId];
      if (!a) throw new Error('Tidak ada sesi masuk yang terbuka.');
      ev.sesiId = a.sesiId; ev.masuk = a.masuk; ev.unit = a.unit;
      info.unit = a.unit; info.durasi = Core.selisihMenit(a.masuk, now);
      delete S.aktif[p.userId];
    }
    catatJejak(p.userId, p.mode, ev.waktu, ev.unit);
    simpanAktif();
    return qTambah({ id: ev.id, auth: S.perangkat ? 'dev' : 'user', userId: p.userId, nama: p.nama, ev: ev, dibuat: Date.now() }).then(function () {
      go('absenSukses', info, { ganti: true });
      setTimeout(sinkron, 300);
    });
  }
  LAYAR.absenSukses = function (p) {
    var masuk = p.mode === 'masuk';
    var info = masuk ? (p.diLuarJadwal ? '<span class="label abu">Di luar jadwal</span>' : p.telat ? '<span class="label merah">Terlambat ' + p.telat + ' menit</span>' : '<span class="label">Tepat waktu</span>') : '<span class="label oranye">Durasi ' + durasi(p.durasi) + '</span>';
    var selesai = function () {
      if (p.dariUnit) { S.unitUser = null; go('unitRoster', {}, { akar: true }); } else go(beranda(), {}, { akar: true });
    };
    return {
      judul: '', tanpaPil: false,
      html: '<div class="sukses">' + ik3(masuk ? 'cek' : 'lambai', 'besar') + '<h2>' + (masuk ? 'Absen masuk tercatat' : 'Absen pulang tercatat') + '</h2>' +
        '<div class="redup">' + esc(p.nama) + ' · ' + esc(namaUnit(p.unit)) + '</div><div class="angka" style="font-size:48px;font-weight:800;margin:8px 0">' + fmtJam(p.waktu) + '</div>' + info +
        '<p class="redup kecil" style="margin-top:18px">' + (onlineSekarang() ? 'Sedang dikirim ke server…' : 'Tersimpan di HP. Akan terkirim otomatis saat ada internet.') + '</p>' +
        '<button class="tombol penuh besar" style="margin-top:10px" ' + act('selesai', selesai) + '>Selesai</button></div>',
      setelah: function () {
        if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
        if (p.dariUnit) setTimeout(function () { if (S.layar === 'absenSukses') selesai(); }, 5000);
      }
    };
  };

  /* ---------- Akun ---------- */
  function bagianTema() {
    var t = localStorage.getItem('bo_tema') || 'auto';
    var opsi = [['auto', 'Ikuti HP'], ['terang', 'Terang'], ['gelap', 'Gelap']];
    return '<div class="kartu"><h2>Tampilan</h2><div class="chips">' + opsi.map(function (o) {
      return '<button class="chip ' + (t === o[0] ? 'aktif' : '') + '" ' + act('tema_' + o[0], function () { localStorage.setItem('bo_tema', o[0]); terapkanTema(); render(); }) + '>' + o[1] + '</button>';
    }).join('') + '</div></div>';
  }
  function bagianDemo() {
    if (!DEMO) return '';
    return '<div class="kartu"><h2>Mode demo</h2><label class="saklar"><span>Simulasi tanpa internet</span><input type="checkbox" id="simOffline" ' + (S.offlineDemo ? 'checked' : '') + '></label>' +
      '<button class="tombol garis penuh" ' + act('resetDemo', function () {
        konfirmasi('Reset data demo?', 'Semua data contoh di HP ini dikembalikan ke awal.', 'Reset', true).then(function (y) {
          if (!y) return;
          Demo.reset(); localStorage.clear(); indexedDB.deleteDatabase('binawa-office'); location.reload();
        });
      }) + '>' + ik('segar') + 'Reset data demo</button></div>';
  }
  function pasangDemo() {
    var s = document.getElementById('simOffline');
    if (s) s.onchange = function () { S.offlineDemo = s.checked; perbaruiPil(); if (!s.checked) sinkron(); toast(s.checked ? 'Simulasi offline aktif' : 'Kembali online'); };
  }
  function bagianDitolak() {
    if (!S.ditolak.length) return '';
    return '<div class="kartu perhatian"><h2>Ditolak server (' + S.ditolak.length + ')</h2><p class="redup kecil" style="margin-top:-6px">Data ini belum tercatat di server. Bereskan penyebabnya dulu, lalu kirim ulang. Hapus hanya bila memang tidak perlu.</p>' + S.ditolak.slice(0, 10).map(function (d, i) {
      return '<div class="baris-tolak"><div class="kecil"><b>' + esc(d.tipe) + ' · ' + esc(d.nama || '') + '</b> <span class="redup">' + fmtTgl(d.saat) + ' ' + fmtJam(d.saat) + '</span><div style="color:var(--merah)">' + esc(d.pesan) + '</div></div><div class="baris" style="margin-top:8px">' +
        (d.it ? '<button class="tombol kecil kedua" ' + act('tk_' + i, function () { ulangTolak(d); }) + '>' + ik('segar') + 'Kirim ulang</button>' : '') +
        '<button class="tombol kecil garis" ' + act('th_' + i, function () {
          konfirmasi('Hapus data ini?', d.tipe + ' ' + (d.nama || '') + ' tidak akan tercatat di server dan tidak bisa dikembalikan.', 'Hapus', true).then(function (y) { if (y) { buangTolak(d); render(); } });
        }) + '>' + ik('hapus') + 'Hapus</button></div></div>';
    }).join('') + (S.ditolak.length > 10 ? '<p class="redup kecil">Dan ' + (S.ditolak.length - 10) + ' lagi.</p>' : '') + '</div>';
  }
  function buangTolak(d) { S.ditolak = S.ditolak.filter(function (x) { return x !== d; }); simpan('bo_ditolak', S.ditolak); }
  function ulangTolak(d) {
    if (!onlineSekarang()) return toast('Belum ada internet.', true);
    var it = JSON.parse(JSON.stringify(d.it)); it.coba = 0;
    if (!milikSesi(it)) {
      if (!bolehTitip()) return toast('Data ini milik ' + (it.nama || 'akun lain') + '. Minta manajer masuk di HP ini untuk mengirimnya.', true);
      it.titip = true; it.ev.titipan = true;
    }
    buangTolak(d);
    qTambah(it).then(sinkron).then(function () {
      if (!S.ditolak.some(function (x) { return x.id === it.id; })) toast(S.antrean ? 'Belum terkirim. Dicoba lagi otomatis.' : 'Terkirim.', !!S.antrean);
      render();
    });
  }
  LAYAR.akun = function () {
    var u = S.sesi.user;
    return {
      judul: 'Akun', nav: 'akun', pitaDemo: true,
      html: '<div class="kartu baris">' + avatar(u.nama) + '<div><div class="tebal">' + esc(u.nama) + '</div><div class="redup kecil">' + esc(u.peran.charAt(0).toUpperCase() + u.peran.slice(1)) + (u.unit ? ' · ' + String(u.unit).split(',').map(namaUnit).join(', ') : '') + '</div></div></div>' +
        '<div class="kartu"><h2>Penyimpanan</h2><div class="status-baris">' + ik('unggah') + '<span>' + (S.antrean ? S.antrean + ' data menunggu dikirim' : 'Semua data sudah terkirim') + '</span></div><button class="tombol kedua penuh" data-a="pilSinkron">' + ik('segar') + 'Lihat status & kirim</button></div>' +
        bagianDitolak() + '<div class="kartu rapat">' + (u.peran === 'pegawai' ? itemMenu('jamKu', 'jam', 'Jam kerja saya', 'Absen, jumlah jam, dan bisyaroh Anda', function () { go('jamSaya'); }) : '') + itemMenu('pinKu', 'kunci', 'Ganti PIN saya', 'PIN untuk masuk dan absen', function () { S.pinTadi = null; go('gantiPin'); }) + '</div>' + bagianTema() + bagianDemo() +
        '<button class="tombol garis penuh" style="margin-top:8px" ' + act('keluar', tanyaKeluar) + '>' + ik('keluar') + 'Keluar</button>' +
        '<div class="versi">Binawa Office versi ' + Core.VERSI + '</div>',
      setelah: pasangDemo
    };
  };
  LAYAR.jamSaya = function (p) {
    var bulan = p.bulan || kunciBulan(0), r = rentangBulan(bulan);
    return apiU('jamSaya', { dari: r[0].toISOString(), sampai: r[1].toISOString() }).then(function (d) {
      var sah = d.sesi.filter(function (a) { return a.status !== 'batal'; }), telat = sah.filter(function (a) { return a.telatMenit > 0; }).length;
      return {
        judul: 'Jam kerja saya', kembali: true,
        html: '<div class="chips">' + [0, -1, -2].map(function (s) { var b = kunciBulan(s); return '<button class="chip ' + (b === bulan ? 'aktif' : '') + '" ' + act('js_' + b, function () { go('jamSaya', { bulan: b }, { ganti: true }); }) + '>' + esc(FMT.bulan.format(rentangBulan(b)[0].getTime() + 86400000)) + '</button>'; }).join('') + '</div>' +
          '<div class="kartu">' + ik3('jam', 'sudut') + '<div class="redup kecil">Jumlah jam</div><div class="total-besar angka">' + durasi(d.menit) + '</div><div class="redup kecil">' + sah.length + ' kali jaga' + (telat ? ' · ' + telat + ' kali terlambat' : '') + '</div></div>' +
          '<div class="kartu rapat">' + (d.sesi.length ? d.sesi.map(function (a) {
            return '<div class="item"><div class="isi"><div class="t1">' + FMT.hariPendek.format(new Date(a.masuk)) + '</div><div class="t2 angka" style="white-space:normal">' + fmtJam(a.masuk) + ' sampai ' + (a.pulang ? fmtJam(a.pulang) : 'sekarang') + ' · ' + esc(namaUnit(a.unit)) + (a.telatMenit ? ' · <span style="color:var(--merah)">telat ' + a.telatMenit + ' menit</span>' : '') + (a.otomatis ? ' · pulang otomatis' : '') + (a.dikoreksiOleh ? ' · dikoreksi ' + esc(a.dikoreksiOleh) : '') + '</div></div><div class="kanan angka">' + (a.status === 'batal' ? '<span class="label abu">Batal</span>' : durasi(a.menit)) + '</div></div>';
          }).join('') : '<div class="kosong">' + ik3('kalender') + '<div>Belum ada absen pada bulan ini.</div></div>') + '</div>' +
          '<div class="judul-bagian">Bisyaroh saya</div><div class="kartu rapat">' + (d.bisyaroh.length ? d.bisyaroh.map(function (b) { return '<div class="item"><div class="ikon-bulat">' + ik3('koin') + '</div><div class="isi"><div class="t1">' + esc(FMT.bulan.format(new Date(new Date(b.dari).getTime() + 86400000))) + '</div><div class="t2">' + durasi(b.menit) + '</div></div><div class="kolom" style="align-items:flex-end"><b class="angka">' + rp(b.nominal) + '</b>' + (b.status === 'dibayar' ? '<span class="label">Sudah dibayar</span>' : '<span class="label kuning">Belum dibayar</span>') + '</div></div>'; }).join('') : '<div class="kosong kecil">Muncul di sini setelah manajer menyimpan perhitungannya.</div>') + '</div>' +
          '<p class="redup kecil" style="margin:12px 4px">Ada jam yang keliru? Beri tahu manajer, nanti dikoreksi dari menu Absensi.</p>'
      };
    });
  };
  function tanyaKeluar() {
    var pesan = S.antrean ? 'Masih ada ' + S.antrean + ' data belum terkirim. Data tetap tersimpan di HP dan terkirim saat Anda masuk lagi.' : 'Anda perlu PIN untuk masuk lagi.';
    konfirmasi('Keluar dari akun?', pesan, 'Keluar', true).then(function (y) {
      if (!y) return;
      var t = S.sesi && S.sesi.token;
      (onlineSekarang() && S.antrean ? Promise.race([sinkron(), tidur(8000)]) : Promise.resolve()).then(function () {
        keluar(); if (t) api('keluar', {}, t).catch(function () { });
      });
    });
  }

  /* ---------- Beranda manajer & pengawas ---------- */
  LAYAR.mBeranda = function () {
    var u = S.sesi.user, man = u.peran === 'manajer';
    /* Sinyal macet tidak boleh menahan beranda: setelah 8 detik ditampilkan tanpa ringkasan absensi */
    return Promise.race([apiU('bertugas'), tidur(8000).then(function () { return null; })]).catch(function (e) { if (e.offline) return null; throw e; }).then(function (r) {
      var k = man ? kartuAbsenSaya(u, ['MP', 'BK']) : null;
      var isi = '';
      if (r) {
        var hari = r.hariIni.filter(function (a) { return a.status !== 'batal'; });
        var telat = hari.filter(function (a) { return a.telatMenit > 0; }).length;
        var oto = hari.filter(function (a) { return a.otomatis; }).length;
        var jam = ringkasOrang(hari, []).reduce(function (s, o) { return s + o.menit; }, 0);
        isi += '<div class="grid2" style="margin-top:12px">' +
          '<div class="stat hijau">' + ik3('users') + '<div class="n angka">' + r.terbuka.length + '</div><div class="k">Sedang bertugas</div></div>' +
          '<div class="stat biru">' + ik3('kalender') + '<div class="n angka">' + hari.length + '</div><div class="k">Sesi hari ini · ' + durasi(jam) + '</div></div>' +
          '<div class="stat merah">' + ik3('jam') + '<div class="n angka">' + telat + '</div><div class="k">Terlambat hari ini</div></div>' +
          '<div class="stat kuning">' + ik3('bulan') + '<div class="n angka">' + oto + '</div><div class="k">Pulang otomatis</div></div></div>';
        isi += '<div class="judul-bagian">Sedang bertugas</div><div class="kartu rapat">' + (r.terbuka.length ? r.terbuka.map(function (a) {
          return '<div class="item">' + avatar(a.nama) + '<div class="isi"><div class="t1">' + esc(a.nama) + '</div><div class="t2">Sejak ' + fmtJam(a.masuk) + ' · ' + durasi(Core.selisihMenit(a.masuk, new Date())) + (a.telatMenit ? ' · <span style="color:var(--merah)">telat ' + a.telatMenit + ' m</span>' : '') + '</div></div>' + labelUnit(a.unit) + '</div>';
        }).join('') : '<div class="kosong">' + ik3('users') + '<div>Belum ada yang bertugas.</div></div>') + '</div>';
      } else {
        isi += '<div class="kartu kosong">' + ik3('offline') + '<div>Internet tidak ada atau lambat. Ringkasan akan tampil saat sinyal membaik.</div></div>';
      }
      var pintas = '<div class="judul-bagian">Pintasan</div><div class="kartu rapat">' +
        itemMenu('pRekap', 'jam', 'Rekap absensi', 'Per orang, per unit, koreksi jam', function () { go('rekap', {}, { akar: !man }); }) +
        itemMenu('pBis', 'koin', 'Bisyaroh', man ? 'Hitung dari laba dan jam kerja' : 'Lihat pembagian', function () { go('bisyaroh', {}, { akar: !man }); }) +
        (man ? kasirApi.menuUang() : kasirApi.menuUang() + kasirApi.menuKasir() + kasirApi.menuStok()) +
        (man ? itemMenu('pPengguna', 'users', 'Pegawai & pengguna', 'Tambah pegawai, atur PIN', function () { go('pengguna'); }) : '') + '</div>';
      return {
        judul: 'Binawa Office', nav: 'mBeranda', pitaDemo: true, lebar: true,
        html: '<div class="hero">' + '<div class="sapaan">' + sapaan() + ',</div><div class="nama">' + esc(u.nama) + '</div><div class="baris antara" style="align-items:flex-end"><div><div class="jam angka" data-jam></div><div class="tgl" data-tgl></div></div><span class="lencana">' + (man ? 'Manajer' : 'Pengawas') + '</span></div>' + (k ? '<div style="margin-top:12px">' + k.status + '</div>' : '') + '</div>' +
          (man ? pitaVersi() : '') + '<div id="wadahTahan">' + kartuTertahan() + '</div>' + (S.ditolak.length ? '<button class="kartu tombol-kartu perhatian" ' + act('keTolak', function () { go(man ? 'lainnya' : 'akun', {}, { akar: true }); }) + '><div class="status-baris" style="padding:0">' + ik('awas') + '<span class="kecil"><b>' + S.ditolak.length + ' data ditolak server.</b> Ketuk untuk melihat dan mengirim ulang.</span></div></button>' : '') +
          (k ? k.tombol : '') + '<div class="dua-kolom"><div>' + kasirApi.kartuPeriksa() + kasirApi.ringkasJualan() + kasirApi.kartuRingkas() + '</div><div><div class="judul-bagian">Absensi hari ini</div>' + isi + pintas + '</div></div>',
        setelah: kasirApi.muatRingkas
      };
    });
  };
  /* Kata lain yang mungkin diketik orang saat mencari menu */
  var KATA_MENU = {
    zKas: 'kas harian buka kas setor bri uang laci', zNota: 'nota struk penjualan whatsapp wa retur pengembalian', zBon: 'utang piutang hutang pelanggan cicilan lunas', zPeriksa: 'batal retur diskon', zQris: 'gopay bri qr',
    uKas: 'pengeluaran biaya pinjaman titipan saldo bri tunai keuangan modal', uBelanja: 'pembelian nota kulakan', zBeli: 'barang habis kosong perlu dibeli belanjaan restok kulakan', zStok: 'persediaan habis menipis opname hitung', zBarang: 'produk foto barcode diskon merch menu harga jual beli kategori',
    mRekap: 'rekap jam telat kehadiran pegawai', mBis: 'gaji honor upah bagi hasil', mPengguna: 'karyawan santri akun user pin manajer pengawas', mKelola: 'setelan setting',
    mJadwal: 'jam buka tutup libur shift sesi hari', mAtur: 'whatsapp wa diskon stok minimum telat persen kode usaha alamat', mLok: 'gps peta maps titik', mAi: 'gemini foto nota kunci api', mPinKu: 'sandi password', mPin: 'sandi password', mMasuk: 'perangkat keluar hilang logout', mHp: 'perangkat tablet kasir', mCadang: 'backup ekspor salinan data', mLog: 'log jejak catatan perubahan', mTema: 'gelap terang dark mode warna layar'
  };
  function itemMenu(nama, ikon, t1, t2, fn) {
    return '<button class="item" data-kata="' + (KATA_MENU[nama] || '') + '" ' + act(nama, fn) + '><div class="ikon-bulat">' + ik3(ikon) + '</div><div class="isi"><div class="t1">' + t1 + '</div>' + (t2 ? '<div class="t2">' + t2 + '</div>' : '') + '</div>' + ik('kanan', 'panah') + '</button>';
  }

  /* ---------- Rekap absensi ---------- */
  function rentang(periode, dari, sampai) {
    var now = new Date(), awal = Core.awalHari(now), H = 86400000, l = Core.lokal(now);
    var awalBulan = function (y, m) { return new Date(Date.UTC(y, m, 1) - 7 * 3600000); };
    switch (periode) {
      case 'hari': return [awal, new Date(awal.getTime() + H), 'Hari ini'];
      case 'minggu': return [new Date(awal.getTime() - 6 * H), new Date(awal.getTime() + H), '7 hari terakhir'];
      case 'bulanLalu': return [awalBulan(l.tahun, l.bulan - 1), awalBulan(l.tahun, l.bulan), FMT.bulan.format(new Date(awalBulan(l.tahun, l.bulan - 1).getTime() + 86400000))];
      case 'pilih': return [new Date(dari), new Date(sampai), fmtTgl(dari) + ' – ' + fmtTgl(new Date(new Date(sampai).getTime() - 1))];
      default: return [awalBulan(l.tahun, l.bulan), awalBulan(l.tahun, l.bulan + 1), FMT.bulan.format(now)];
    }
  }
  function ringkasOrang(sesi, pengguna) {
    var per = {};
    sesi.forEach(function (a) {
      if (a.status === 'batal') return;
      var o = per[a.userId] = per[a.userId] || { userId: a.userId, nama: a.nama, menit: 0, sesi: 0, telat: 0, otomatis: 0, terbuka: 0 };
      o.sesi++; (o.daftar = o.daftar || []).push(a); if (a.telatMenit) o.telat++; if (a.otomatis) o.otomatis++; if (!a.pulang) o.terbuka++;
    });
    return Object.keys(per).map(function (k) {
      var u = pengguna.filter(function (x) { return String(x.id) === String(k); })[0];
      per[k].peran = u ? u.peran : ''; per[k].menit = Core.menitGabung(per[k].daftar); // jam tumpang tindih dihitung sekali
      return per[k];
    }).sort(function (a, b) { return b.menit - a.menit; });
  }
  LAYAR.rekap = function (p) {
    var periode = p.periode || 'bulan', unit = p.unit || 'semua';
    var r = rentang(periode, p.dari, p.sampai);
    return apiU('rekap', { dari: r[0].toISOString(), sampai: r[1].toISOString() }).then(function (d) {
      var sesi = d.sesi.filter(function (a) { return unit === 'semua' || a.unit === unit; });
      S.data.rekap = { sesi: sesi, tabrakan: Core.sesiTabrakan(d.sesi), pengguna: d.pengguna, label: r[2], dari: r[0], sampai: r[1] };
      var orang = ringkasOrang(sesi, d.pengguna);
      var total = orang.reduce(function (s, o) { return s + o.menit; }, 0);
      var telat = orang.reduce(function (s, o) { return s + o.telat; }, 0);
      var chipP = [['hari', 'Hari ini'], ['minggu', '7 hari'], ['bulan', 'Bulan ini'], ['bulanLalu', 'Bulan lalu'], ['pilih', 'Pilih tanggal']].map(function (c) {
        return '<button class="chip ' + (periode === c[0] ? 'aktif' : '') + '" ' + act('per_' + c[0], function () {
          if (c[0] === 'pilih') return pilihTanggal(unit);
          go('rekap', { periode: c[0], unit: unit }, { ganti: true });
        }) + '>' + c[1] + '</button>';
      }).join('');
      var chipU = [['semua', 'Semua unit'], ['MP', 'Mart & Printing'], ['BK', 'Bakaran']].map(function (c) {
        return '<button class="chip ' + (unit === c[0] ? 'aktif' : '') + '" ' + act('u_' + c[0], function () { go('rekap', { periode: periode, unit: c[0], dari: p.dari, sampai: p.sampai }, { ganti: true }); }) + '>' + c[1] + '</button>';
      }).join('');
      var man = peran() === 'manajer';
      return {
        judul: 'Absensi', nav: 'rekap', kembali: man,
        html: '<div class="chips">' + chipP + '</div><div class="chips">' + chipU + '</div>' +
          '<div class="redup kecil" style="margin:4px 4px 0">' + esc(r[2]) + '</div>' +
          '<div class="grid2" style="margin-top:10px"><div class="stat hijau"><div class="n angka">' + durasi(total) + '</div><div class="k">Total jam kerja</div></div><div class="stat merah"><div class="n angka">' + telat + '</div><div class="k">Kali terlambat</div></div></div>' +
          '<div class="baris antara" style="margin-top:16px"><div class="judul-bagian" style="margin:0 4px">Per orang (' + orang.length + ')</div><div class="baris">' +
          '<button class="tombol kecil garis" ' + act('csv', function () { unduhCsv(sesi, r); }) + '>' + ik('unduh') + 'CSV</button>' +
          (man ? '<button class="tombol kecil" ' + act('tambahSesi', function () { formKoreksi(null, d.pengguna); }) + '>' + ik('plus') + 'Sesi</button>' : '') + '</div></div>' +
          (orang.length > 5 ? '<div class="cari-layar" style="margin-top:10px">' + kotakCari('cariRekap', 'Cari nama') + '</div>' : '') + '<div class="kartu rapat">' + (orang.length ? orang.map(function (o) {
            return '<button class="item" ' + act('o_' + o.userId, function () { go('rekapOrang', { userId: o.userId, nama: o.nama, kembaliKe: { periode: periode, unit: unit, dari: p.dari, sampai: p.sampai } }); }) + '>' + avatar(o.nama) +
              '<div class="isi"><div class="t1">' + esc(o.nama) + (o.peran === 'manajer' ? ' <span class="label biru">Manajer</span>' : '') + '</div><div class="t2">' + o.sesi + ' sesi' +
              (o.telat ? ' · <span style="color:var(--merah)">' + o.telat + '× telat</span>' : '') + (o.otomatis ? ' · ' + o.otomatis + '× otomatis' : '') + (o.terbuka ? ' · <b>bertugas</b>' : '') + '</div></div>' +
              '<div class="kanan angka">' + durasi(o.menit) + '</div>' + ik('kanan', 'panah') + '</button>';
          }).join('') : '<div class="kosong">' + ik3('kalender') + '<div>Tidak ada absensi pada periode ini.</div></div>') + '</div>',
        setelah: function () { saringBaris('cariRekap'); }
      };
    });
  };
  function pilihTanggal(unit) {
    var hari = Core.tglKey(new Date());
    lembar('<h3>Pilih rentang tanggal</h3><div class="medan"><label>Dari</label><input type="date" class="input" id="tglDari" value="' + hari + '"></div><div class="medan"><label>Sampai</label><input type="date" class="input" id="tglSampai" value="' + hari + '"></div><button class="tombol penuh" id="okTgl">Tampilkan</button>', function (el) {
      el.querySelector('#okTgl').onclick = function () {
        var d = el.querySelector('#tglDari').value, s = el.querySelector('#tglSampai').value;
        if (!d || !s || s < d) return toast('Tanggal tidak valid.', true);
        tutupLembar();
        var dari = new Date(d + 'T00:00:00+07:00'), sampai = new Date(new Date(s + 'T00:00:00+07:00').getTime() + 86400000);
        go('rekap', { periode: 'pilih', unit: unit, dari: dari.toISOString(), sampai: sampai.toISOString() }, { ganti: true });
      };
    });
  }
  function unduhCsv(sesi, r) {
    var baris = [['Tanggal', 'Nama', 'Unit', 'Masuk', 'Pulang', 'Durasi (menit)', 'Terlambat (menit)', 'Pulang otomatis', 'Status', 'Catatan', 'Dikoreksi oleh', 'Alasan koreksi', 'Jam bertabrakan']], tabrakan = Core.sesiTabrakan(sesi);
    sesi.slice().sort(function (a, b) { return a.masuk < b.masuk ? -1 : 1; }).forEach(function (a) {
      baris.push([fmtTgl(a.masuk), a.nama, namaUnit(a.unit), fmtJam(a.masuk), a.pulang ? fmtJam(a.pulang) : '', a.menit == null ? '' : a.menit, a.telatMenit, a.otomatis ? 'ya' : '', a.status, a.catatan, a.dikoreksiOleh, a.alasanKoreksi, tabrakan[a.id] ? 'ya' : '']);
    });
    var csv = '\ufeff' + baris.map(function (b) { return b.map(function (x) { var s = String(x == null ? '' : x); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';'); }).join('\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'absensi_' + Core.tglKey(r[0]) + '_' + Core.tglKey(new Date(r[1].getTime() - 1)) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    toast('File CSV diunduh. Bisa dibuka di Excel.');
  }
  LAYAR.rekapOrang = function (p) {
    var muatData = S.data.rekap ? Promise.resolve(S.data.rekap) : LAYAR.rekap(p.kembaliKe || {}).then(function () { return S.data.rekap; });
    return muatData.then(function (d) {
      var sesi = d.sesi.filter(function (a) { return String(a.userId) === String(p.userId); }).sort(function (a, b) { return a.masuk < b.masuk ? 1 : -1; });
      var man = peran() === 'manajer';
      var aktif = sesi.filter(function (a) { return a.status !== 'batal'; });
      var total = Core.menitGabung(aktif), tabrakan = d.tabrakan || {};
      var perTgl = {};
      sesi.forEach(function (a) { var k = Core.tglKey(a.masuk); (perTgl[k] = perTgl[k] || []).push(a); });
      var html = '<div class="kartu baris">' + avatar(p.nama) + '<div style="flex:1"><div class="tebal">' + esc(p.nama) + '</div><div class="redup kecil">' + esc(d.label) + '</div></div><div style="text-align:right"><div class="tebal angka">' + durasi(total) + '</div><div class="redup kecil">' + aktif.length + ' sesi</div></div></div>';
      Object.keys(perTgl).forEach(function (k) {
        html += '<div class="judul-bagian">' + FMT.hariPendek.format(new Date(k + 'T12:00:00+07:00')) + '</div><div class="kartu rapat">' + perTgl[k].map(function (a) {
          var lbl = [];
          if (a.status === 'batal') lbl.push('<span class="label abu">Dibatalkan</span>');
          if (!a.pulang && a.status !== 'batal') lbl.push('<span class="label">Bertugas</span>');
          if (a.telatMenit) lbl.push('<span class="label merah">Telat ' + a.telatMenit + ' m</span>');
          if (a.otomatis) lbl.push('<span class="label kuning">Pulang otomatis</span>');
          if (a.dikoreksiOleh) lbl.push('<span class="label biru">Dikoreksi</span>');
          if (tabrakan[a.id]) lbl.push('<span class="label merah">Jam bertabrakan</span>');
          if (/jam HP/.test(a.catatan)) lbl.push('<span class="label kuning">Jam HP berbeda</span>');
          if (/luar lokasi/.test(a.catatan)) lbl.push('<span class="label oranye">Di luar lokasi</span>');
          return '<div class="item" style="flex-wrap:wrap"><div class="isi"><div class="t1 angka">' + fmtJam(a.masuk) + ' – ' + (a.pulang ? fmtJam(a.pulang) : '…') + ' <span class="redup" style="font-weight:600">· ' + durasi(a.menit) + '</span></div>' +
            '<div class="t2">' + esc(namaUnit(a.unit)) + (a.catatan ? ' · ' + esc(a.catatan) : '') + (a.alasanKoreksi ? ' · koreksi: ' + esc(a.alasanKoreksi) + ' (' + esc(a.dikoreksiOleh) + ')' : '') + '</div>' +
            '<div class="baris" style="flex-wrap:wrap;gap:6px;margin-top:6px">' + lbl.join('') + '</div></div>' +
            '<div class="baris" style="gap:6px">' + (a.fotoMasuk ? '<button class="tombol kecil garis" ' + act('fm_' + a.id, function () { lihatFoto(a, 'masuk'); }) + '>' + ik('gambar') + '</button>' : '') +
            (man && a.status !== 'batal' ? '<button class="tombol kecil kedua" ' + act('k_' + a.id, function () { formKoreksi(a, d.pengguna); }) + ' aria-label="Koreksi">' + ik('edit') + '</button>' : '') + '</div></div>';
        }).join('') + '</div>';
      });
      if (!sesi.length) html += '<div class="kartu kosong">Tidak ada sesi.</div>';
      if (aktif.some(function (a) { return tabrakan[a.id]; })) html += '<p class="redup kecil" style="margin:12px 4px">Sesi yang jamnya bertabrakan (mis. absen di dua HP) dihitung sekali. Batalkan salah satunya lewat tombol koreksi bila keliru.</p>';
      return { judul: 'Rincian absensi', kembali: true, html: html };
    });
  };
  function lihatFoto(a, jenis) {
    lembar('<h3>Foto ' + jenis + ' · ' + esc(a.nama) + '</h3><div id="wadahFoto" class="muat"><div class="putar"></div></div>', function (el) {
      apiU('foto', { sesiId: a.id, jenis: jenis }).then(function (r) {
        el.querySelector('#wadahFoto').innerHTML = '<img src="' + r.dataUrl + '" style="width:100%;border-radius:16px" alt="Foto absen">' +
          (a.fotoPulang && jenis === 'masuk' ? '<button class="tombol garis penuh" style="margin-top:10px" id="fotoPulang">Lihat foto pulang</button>' : '');
        var b = el.querySelector('#fotoPulang'); if (b) b.onclick = function () { lihatFoto(a, 'pulang'); };
      }).catch(function (e) { el.querySelector('#wadahFoto').innerHTML = '<div class="kosong">' + esc(e.pesan) + '</div>'; });
    });
  }
  function formKoreksi(a, pengguna) {
    var baru = !a;
    var pegawai = pengguna.filter(function (u) { return u.aktif && u.peran !== 'pengawas'; });
    var sekarang = new Date();
    lembar('<h3>' + (baru ? 'Tambah sesi manual' : 'Koreksi absen ' + esc(a.nama)) + '</h3>' +
      (baru ? '<div class="medan"><label>Nama</label><select class="input" id="kUser">' + pegawai.map(function (u) { return '<option value="' + esc(u.id) + '">' + esc(u.nama) + '</option>'; }).join('') + '</select></div>' : '') +
      '<div class="medan"><label>Unit</label><select class="input" id="kUnit">' + Object.keys(Core.UNIT_JAGA).map(function (u) { return '<option value="' + u + '" ' + (a && a.unit === u ? 'selected' : '') + '>' + Core.UNIT_JAGA[u] + '</option>'; }).join('') + '</select></div>' +
      '<div class="medan"><label>Jam masuk</label><input type="datetime-local" class="input" id="kMasuk" value="' + keInputWaktu(a ? a.masuk : sekarang) + '"></div>' +
      '<div class="medan"><label>Jam pulang (kosongkan bila masih bertugas)</label><input type="datetime-local" class="input" id="kPulang" value="' + (a && a.pulang ? keInputWaktu(a.pulang) : '') + '"></div>' +
      '<div class="medan"><label>Alasan (wajib)</label><input class="input" id="kAlasan" placeholder="mis. lupa absen pulang"></div>' +
      '<button class="tombol penuh" id="kSimpan">' + ik('cek') + 'Simpan</button>' +
      (baru ? '' : '<button class="tombol garis penuh" style="margin-top:8px;color:var(--merah)" id="kBatal">' + ik('hapus') + 'Batalkan sesi ini</button>'), function (el) {
      var kirim = function (batal) {
        var data = {
          sesiId: a ? a.id : null, userId: baru ? el.querySelector('#kUser').value : a.userId, unit: el.querySelector('#kUnit').value,
          masuk: dariInputWaktu(el.querySelector('#kMasuk').value), pulang: dariInputWaktu(el.querySelector('#kPulang').value),
          alasan: el.querySelector('#kAlasan').value.trim(), batal: !!batal
        };
        if (!data.masuk) return toast('Isi jam masuk.', true);
        if (data.alasan.length < 3) return toast('Tulis alasan koreksi.', true);
        data.masuk = data.masuk.toISOString(); data.pulang = data.pulang ? data.pulang.toISOString() : '';
        apiU('koreksiAbsen', data).then(function () {
          tutupLembar(); toast(batal ? 'Sesi dibatalkan.' : 'Tersimpan.');
          S.data.rekap = null;
          var kb = S.riwayat.length && S.riwayat[S.riwayat.length - 1].layar === 'rekap' ? S.riwayat[S.riwayat.length - 1].param : S.param;
          if (S.layar === 'rekapOrang') LAYAR.rekap(kb).then(render); else render();
        }).catch(function (e) { toast(e.pesan, true); });
      };
      el.querySelector('#kSimpan').onclick = function () { kirim(false); };
      var b = el.querySelector('#kBatal');
      if (b) b.onclick = function () { konfirmasi('Batalkan sesi ini?', 'Sesi tidak dihitung lagi, tetapi tetap tercatat di riwayat.', 'Batalkan', true).then(function (y) { if (y) kirim(true); }); };
    });
  }

  /* ---------- Bisyaroh ---------- */
  function rentangBulan(kunci) {
    var y = Number(kunci.slice(0, 4)), m = Number(kunci.slice(5, 7)) - 1;
    return [new Date(Date.UTC(y, m, 1) - 7 * 3600000), new Date(Date.UTC(y, m + 1, 1) - 7 * 3600000)];
  }
  function kunciBulan(selisih) {
    var l = Core.lokal(new Date()), d = new Date(Date.UTC(l.tahun, l.bulan + selisih, 1));
    return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2);
  }
  LAYAR.bisyaroh = function (p) {
    var man = peran() === 'manajer';
    var tab = man ? (p.tab || 'hitung') : 'riwayat';
    var bulan = p.bulan || kunciBulan(-1);
    var r = rentangBulan(bulan);
    return Promise.all([apiU('bisyarohData', { dari: r[0].toISOString(), sampai: r[1].toISOString() }), tab === 'hitung' ? kasirApi.labaBulan(r) : null]).then(function (dua) {
      var d = dua[0], otomatis = dua[1];
      var tabs = man ? '<div class="chips"><button class="chip ' + (tab === 'hitung' ? 'aktif' : '') + '" ' + act('tHit', function () { go('bisyaroh', { tab: 'hitung', bulan: bulan }, { ganti: true }); }) + '>Hitung baru</button><button class="chip ' + (tab === 'riwayat' ? 'aktif' : '') + '" ' + act('tRiw', function () { go('bisyaroh', { tab: 'riwayat', bulan: bulan }, { ganti: true }); }) + '>Riwayat (' + d.riwayat.length + ')</button></div>' : '';
      if (tab === 'riwayat') {
        return {
          judul: 'Bisyaroh', nav: 'bisyaroh', kembali: man,
          html: tabs + '<div class="kartu rapat">' + (d.riwayat.length ? d.riwayat.map(function (b) {
            return '<button class="item" ' + act('b_' + b.id, function () { go('bisyarohDetail', { id: b.id }); }) + '><div class="ikon-bulat">' + ik3('koin') + '</div><div class="isi"><div class="t1">' + esc(FMT.bulan.format(new Date(new Date(b.dari).getTime() + 86400000))) + '</div><div class="t2">Laba ' + rp(b.totalLaba) + ' · oleh ' + esc(b.dibuatOleh) + '</div></div><div class="kanan angka">' + rp(b.posGaji) + '</div>' + ik('kanan', 'panah') + '</button>';
          }).join('') : '<div class="kosong">' + ik3('koin') + '<div>Belum ada perhitungan bisyaroh.</div></div>') + '</div>'
        };
      }
      var set = d.pengaturan;
      var f = S.data.formBis && S.data.formBis.bulan === bulan ? S.data.formBis : {
        bulan: bulan, laba: { MART: '', PRINT: '', BAKAR: '', MERCH: '' }, tambahan: {},
        persenGaji: set.persenGaji, persenOperasional: set.persenOperasional, persenSaving: set.persenSaving, persenPegawai: set.persenPegawai,
        manajerIds: d.manajer.map(function (m) { return m.userId; })
      };
      S.data.formBis = f;
      function isiOtomatis() { Object.keys(f.laba).forEach(function (k) { f.laba[k] = otomatis.unit[k].omzet || otomatis.unit[k].laba ? formatRibuan(otomatis.unit[k].laba) || '0' : ''; }); f.diisi = true; }
      if (otomatis && otomatis.omzet && !f.diisi && !f.diubah) isiOtomatis();
      var bulanOpsi = [-2, -1, 0].map(function (s) { return kunciBulan(s); });
      if (bulanOpsi.indexOf(bulan) < 0) bulanOpsi.unshift(bulan);
      function hitung() {
        var labaUnit = {}; Object.keys(f.laba).forEach(function (k) { labaUnit[k] = angka(f.laba[k]); });
        return Core.hitungBisyaroh({
          labaUnit: labaUnit, persenGaji: f.persenGaji, persenOperasional: f.persenOperasional, persenSaving: f.persenSaving, persenPegawai: f.persenPegawai,
          pegawai: d.pegawai.map(function (x) { return { userId: x.userId, nama: x.nama, menit: x.menit, tambahanJam: Number(f.tambahan[x.userId]) || 0 }; }).filter(function (x) { return x.menit > 0 || x.tambahanJam > 0; }),
          manajer: d.manajer.filter(function (m) { return f.manajerIds.indexOf(m.userId) >= 0; })
        });
      }
      function htmlHasil() {
        var h = hitung(), tot = Math.max(1, h.posGaji + h.posOperasional + h.posSaving);
        return '<div class="redup kecil">Total laba operasional</div><div class="total-besar angka">' + rp(h.totalLaba) + '</div>' +
          '<div class="batang"><span style="width:' + (h.posGaji / tot * 100) + '%;background:var(--hijau-2)"></span><span style="width:' + (h.posOperasional / tot * 100) + '%;background:var(--print)"></span><span style="width:' + (h.posSaving / tot * 100) + '%;background:var(--kuning)"></span></div>' +
          '<div class="legenda"><span><i style="background:var(--hijau-2)"></i>Gaji ' + rp(h.posGaji) + '</span><span><i style="background:var(--print)"></i>Operasional ' + rp(h.posOperasional) + '</span><span><i style="background:var(--kuning)"></i>Saving ' + rp(h.posSaving) + '</span></div>' +
          '<table class="tabel" style="margin-top:14px"><thead><tr><th>Nama</th><th class="r">Jam</th><th class="r">Bisyaroh</th></tr></thead><tbody>' +
          h.rincian.map(function (x) { return '<tr><td>' + esc(x.nama) + (x.peran === 'manajer' ? ' <span class="label biru">Manajer</span>' : '') + '</td><td class="r angka redup">' + (x.peran === 'manajer' ? '–' : durasi(x.menit)) + '</td><td class="r angka tebal">' + rp(x.nominal) + '</td></tr>'; }).join('') +
          '</tbody></table><div class="baris antara kecil" style="margin-top:10px"><span class="redup">Pos pegawai ' + rp(h.posPegawai) + ' · pos manajer ' + rp(h.posManajer) + '</span><span class="redup">Sisa pembulatan ' + rp(h.sisa) + '</span></div>' +
          h.peringatan.map(function (w) { return '<div class="status-baris kecil" style="color:var(--merah)">' + ik('awas') + w + '</div>'; }).join('');
      }
      var belum = Core.tglKey(new Date()) < Core.tglKey(new Date(r[1].getTime() - 1)), ada = d.riwayat.some(function (b) { return b.dari === r[0].toISOString(); });
      var html = tabs +
        '<div class="judul-bagian">Periode</div><div class="chips">' + bulanOpsi.map(function (b) {
          return '<button class="chip ' + (b === bulan ? 'aktif' : '') + '" ' + act('bl_' + b, function () { go('bisyaroh', { tab: 'hitung', bulan: b }, { ganti: true }); }) + '>' + esc(FMT.bulan.format(rentangBulan(b)[0].getTime() + 86400000)) + '</button>';
        }).join('') + '</div>' +
        (belum ? '<div class="kartu perhatian"><div class="status-baris" style="padding:0">' + ik('info') + '<span class="kecil">Bulan ini belum selesai, jadi angkanya masih perkiraan. Bisyaroh bisa disimpan mulai ' + fmtTgl(new Date(r[1].getTime() - 1)) + '.</span></div></div>' : ada ? '' : '<div class="kartu kecil redup">Setelah disimpan, laba bulan ini dikunci. Nota, belanja, atau pembatalan yang dicatat belakangan dihitung di bulan berjalan.</div>') +
        '<div class="kartu"><h2>1. Laba operasional per unit</h2><p class="redup kecil" style="margin-top:-6px">' + (otomatis && otomatis.omzet ? 'Terisi otomatis dari kasir, belanja, dan catatan kas. Masih bisa diubah bila perlu.' : 'Belum ada penjualan tercatat pada bulan ini, jadi isi dari laporan keuangan.') + '</p>' +
        Core.UNIT_LABA.map(function (u) { return '<div class="medan"><label>' + u.nama + '</label><div class="input-rp"><input class="input angka" inputmode="numeric" data-laba="' + u.kode + '" value="' + esc(f.laba[u.kode]) + '" placeholder="0"></div></div>'; }).join('') + (otomatis && otomatis.omzet ? (otomatis.peringatan.map(function (w) { return '<div class="status-baris kecil" style="color:var(--merah);padding:4px 0">' + ik('awas') + '<span>' + esc(w) + '</span></div>'; }).join('') + (otomatis.biayaBersama ? '<p class="redup kecil">Biaya bersama ' + rp(otomatis.biayaBersama) + ' (listrik, internet, dan sejenisnya) tidak dikurangkan di sini, karena dibayar dari pos operasional.</p>' : '') + '<button class="tombol kecil garis" ' + act('isiLaba', function () { isiOtomatis(); render(); }) + '>' + ik('segar') + 'Isi ulang dari kasir</button>') : '') + '</div>' +
        '<div class="kartu"><div class="baris antara"><h2 style="margin:0">2. Persentase</h2><span class="redup kecil">bisa diubah</span></div>' +
        '<div class="grid2" style="margin-top:6px">' + [['persenGaji', 'Gaji'], ['persenOperasional', 'Operasional'], ['persenSaving', 'Saving'], ['persenPegawai', 'Bagian pegawai dari gaji']].map(function (x) {
          return '<div class="medan" style="margin:6px 0"><label>' + x[1] + ' (%)</label><input class="input angka" inputmode="numeric" data-persen="' + x[0] + '" value="' + esc(f[x[0]]) + '"></div>';
        }).join('') + '</div></div>' +
        '<div class="kartu"><h2>3. Jam kerja pegawai</h2><p class="redup kecil" style="margin-top:-6px">Dari absensi. Tambah jam bila ada kerja di luar absen.</p><table class="tabel"><thead><tr><th>Nama</th><th class="r">Absensi</th><th class="r">+ Jam</th></tr></thead><tbody>' +
        (d.pegawai.length ? d.pegawai.map(function (x) {
          return '<tr><td>' + esc(x.nama) + '</td><td class="r angka">' + durasi(x.menit) + '</td><td class="r"><input class="input-mini" inputmode="decimal" data-tambah="' + esc(x.userId) + '" value="' + esc(f.tambahan[x.userId] || '') + '" placeholder="0"></td></tr>';
        }).join('') : '<tr><td colspan="3" class="redup">Belum ada pegawai.</td></tr>') + '</tbody></table>' +
        '<h2 style="margin-top:16px">Manajer penerima</h2>' + d.manajer.map(function (m) {
          return '<label class="cek"><input type="checkbox" data-man="' + esc(m.userId) + '" ' + (f.manajerIds.indexOf(m.userId) >= 0 ? 'checked' : '') + '>' + esc(m.nama) + '</label>';
        }).join('') + '</div>' +
        '<div class="kartu" id="hasilBis"></div>' +
        '<button class="tombol penuh besar" ' + act('simpanBis', function () {
          var h = hitung();
          if (belum) return toast('Bulan ini belum selesai. Simpan mulai ' + fmtTgl(new Date(r[1].getTime() - 1)) + '.', true);
          if (h.totalLaba <= 0) return toast('Isi laba operasional dulu.', true);
          if (f.persenGaji + f.persenOperasional + f.persenSaving !== 100) return toast('Persen gaji + operasional + saving harus 100%.', true);
          konfirmasi('Simpan bisyaroh ' + FMT.bulan.format(r[0].getTime() + 86400000) + '?', 'Total dibagikan ' + rp(h.dibagi) + ' untuk ' + h.rincian.length + ' orang.', 'Simpan').then(function (y) {
            if (!y) return;
            var labaUnit = {}; Object.keys(f.laba).forEach(function (k) { labaUnit[k] = angka(f.laba[k]); });
            apiU('bisyarohSimpan', { dari: r[0].toISOString(), sampai: r[1].toISOString(), labaUnit: labaUnit, persenGaji: f.persenGaji, persenOperasional: f.persenOperasional, persenSaving: f.persenSaving, persenPegawai: f.persenPegawai, tambahan: f.tambahan, manajerIds: f.manajerIds })
              .then(function (x) { S.data.formBis = null; toast('Bisyaroh tersimpan.'); go('bisyarohDetail', { id: x.id }, { ganti: true }); })
              .catch(function (e) { toast(e.pesan, true); });
          });
        }) + '>' + ik('cek') + 'Simpan perhitungan</button>';
      return {
        judul: 'Bisyaroh', nav: 'bisyaroh', kembali: true, html: html,
        setelah: function () {
          var hasil = document.getElementById('hasilBis');
          var segar = function () { hasil.innerHTML = htmlHasil(); };
          segar();
          document.querySelectorAll('[data-laba]').forEach(function (el) {
            el.oninput = function () { el.value = formatRibuan(el.value); f.laba[el.getAttribute('data-laba')] = el.value; f.diubah = true; segar(); };
          });
          document.querySelectorAll('[data-persen]').forEach(function (el) {
            el.oninput = function () { f[el.getAttribute('data-persen')] = Number(el.value.replace(/[^\d.]/g, '')) || 0; segar(); };
          });
          document.querySelectorAll('[data-tambah]').forEach(function (el) {
            el.oninput = function () { f.tambahan[el.getAttribute('data-tambah')] = Number(el.value.replace(',', '.')) || 0; segar(); };
          });
          document.querySelectorAll('[data-man]').forEach(function (el) {
            el.onchange = function () {
              var id = el.getAttribute('data-man');
              f.manajerIds = f.manajerIds.filter(function (x) { return x !== id; });
              if (el.checked) f.manajerIds.push(id);
              segar();
            };
          });
        }
      };
    });
  };
  LAYAR.bisyarohDetail = function (p) {
    var man = peran() === 'manajer';
    return apiU('bisyarohDetail', { id: p.id }).then(function (d) {
      var b = d.bisyaroh, judulBulan = FMT.bulan.format(new Date(new Date(b.dari).getTime() + 86400000));
      var dibayar = d.rincian.filter(function (x) { return x.status === 'dibayar'; }).length;
      var teksWa = function () {
        var peg = d.rincian.filter(function (x) { return x.peran === 'pegawai'; }), mgr = d.rincian.filter(function (x) { return x.peran === 'manajer'; });
        return '*Bisyaroh ' + (setel().namaUsaha || 'BINAWA') + ' — ' + judulBulan + '*\n' +
          'Laba operasional: ' + rp(b.totalLaba) + '\n' +
          'Gaji: ' + rp(b.posGaji) + ' · Operasional: ' + rp(b.posOperasional) + ' · Saving: ' + rp(b.posSaving) + '\n\n' +
          '*Pegawai* (sesuai jam kerja)\n' + peg.map(function (x, i) { return (i + 1) + '. ' + x.nama + ' — ' + durasi(x.menit) + ' — ' + rp(x.nominal); }).join('\n') +
          (mgr.length ? '\n\n*Manajer*\n' + mgr.map(function (x) { return '- ' + x.nama + ' — ' + rp(x.nominal); }).join('\n') : '') + '\n\nJazakumullah khairan.';
      };
      return {
        judul: judulBulan, kembali: true,
        html: '<div class="kartu"><div class="redup kecil">Total laba operasional</div><div class="total-besar angka">' + rp(b.totalLaba) + '</div>' +
          '<div class="grid2" style="margin-top:10px"><div><div class="redup kecil">Gaji</div><b class="angka">' + rp(b.posGaji) + '</b></div><div><div class="redup kecil">Operasional</div><b class="angka">' + rp(b.posOperasional) + '</b></div><div><div class="redup kecil">Saving</div><b class="angka">' + rp(b.posSaving) + '</b></div><div><div class="redup kecil">Sisa pembulatan</div><b class="angka">' + rp(b.sisa) + '</b></div></div>' +
          '<div class="redup kecil" style="margin-top:10px">Dihitung oleh ' + esc(b.dibuatOleh) + ' · ' + fmtTgl(b.dibuat) + '</div></div>' +
          '<div class="baris antara"><div class="judul-bagian" style="margin:16px 4px 8px">Rincian · ' + dibayar + '/' + d.rincian.length + ' dibayar</div>' +
          '<button class="tombol kecil garis" ' + act('salinWa', function () {
            var t = teksWa();
            (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('Ringkasan disalin. Tempel di WhatsApp.'); }, function () { lembar('<h3>Salin teks ini</h3><textarea class="input" style="min-height:260px">' + esc(t) + '</textarea>'); });
          }) + '>' + ik('salin') + 'Salin untuk WA</button></div>' +
          '<div class="kartu rapat">' + d.rincian.map(function (x) {
            return '<div class="item">' + avatar(x.nama) + '<div class="isi"><div class="t1">' + esc(x.nama) + '</div><div class="t2">' + (x.peran === 'manajer' ? 'Manajer' : durasi(x.menit) + (x.tambahanJam ? ' (termasuk +' + x.tambahanJam + ' jam)' : '')) +
              (x.status === 'dibayar' ? ' · <span style="color:var(--hijau-2)">dibayar ' + esc(x.metode) + '</span>' : '') + '</div></div><div class="kolom" style="align-items:flex-end"><b class="angka">' + rp(x.nominal) + '</b>' +
              (man ? (x.status === 'dibayar' ? '<button class="tombol kecil garis" ' + act('ub_' + x.id, function () { bayar(x, true); }) + '>Batal</button>' : '<button class="tombol kecil kedua" ' + act('by_' + x.id, function () { bayar(x); }) + '>Bayar</button>') : (x.status === 'dibayar' ? '<span class="label">Dibayar</span>' : '<span class="label kuning">Belum</span>')) +
              '</div></div>';
          }).join('') + '</div>' +
          (man ? '<button class="tombol garis penuh" style="margin-top:14px;color:var(--merah)" ' + act('hapusBis', function () {
            konfirmasi('Hapus perhitungan ini?', 'Gunakan bila ada salah hitung. Riwayat penghapusan tetap tercatat.', 'Hapus', true).then(function (y) {
              if (y) apiU('bisyarohHapus', { id: b.id }).then(function () { toast('Dihapus.'); go('bisyaroh', { tab: 'riwayat' }, { akar: true }); }).catch(function (e) { toast(e.pesan, true); });
            });
          }) + '>' + ik('hapus') + 'Hapus perhitungan</button>' : '')
      };
    });
    function bayar(x, batal) {
      if (batal) return apiU('bisyarohBayar', { rincianId: x.id, batal: true }).then(render).catch(function (e) { toast(e.pesan, true); });
      lembar('<h3>Bayar ' + esc(x.nama) + '</h3><div class="total-besar angka" style="margin-bottom:12px">' + rp(x.nominal) + '</div><div class="grid2"><button class="tombol" data-m="Tunai">Tunai</button><button class="tombol kedua" data-m="BRI">Transfer BRI</button></div>', function (el) {
        el.querySelectorAll('[data-m]').forEach(function (bt) {
          bt.onclick = function () { tutupLembar(); apiU('bisyarohBayar', { rincianId: x.id, metode: bt.getAttribute('data-m') }).then(function () { toast('Ditandai dibayar.'); render(); }).catch(function (e) { toast(e.pesan, true); }); };
        });
      });
    }
  };

  /* ---------- Lainnya (manajer) ---------- */
  LAYAR.lainnya = function () {
    var u = S.sesi.user, buka = function (l, p) { return function () { go(l, p); }; };
    return {
      judul: 'Lainnya', nav: 'lainnya', pitaDemo: true,
      html: '<div class="cari-layar">' + kotakCari('cariMenu', 'Cari menu atau pengaturan') + '</div>' +
        '<div class="judul-bagian">Kasir</div><div class="kartu rapat">' + kasirApi.menuKasir() + '</div>' +
        '<div class="judul-bagian">Uang & barang</div><div class="kartu rapat">' + kasirApi.menuUang() + kasirApi.menuStok() + '</div>' +
        '<div class="judul-bagian">Pegawai</div><div class="kartu rapat">' + itemMenu('mRekap', 'jam', 'Absensi', 'Rekap jam, koreksi, unduh', buka('rekap')) + itemMenu('mBis', 'koin', 'Bisyaroh', 'Hitung dari laba dan jam kerja', buka('bisyaroh')) +
        itemMenu('mPengguna', 'users', 'Pegawai & pengguna', 'Tambah, ubah unit, ganti PIN', buka('pengguna')) + '</div>' +
        '<div class="judul-bagian">Lain-lain</div><div class="kartu rapat">' + itemMenu('mKelola', 'atur', 'Pengaturan', 'Jadwal, struk, keamanan, AI, cadangan', buka('kelola')) + '</div>' +
        /* Hanya muncul saat mencari: isi layar lain yang letaknya lebih dalam */
        '<div id="menuDalam" style="display:none">' + bagianKelola('Pengaturan') +
        '<div class="judul-bagian">Langsung ke</div><div class="kartu rapat">' +
        itemMenu('cOpname', 'catat', 'Hitung fisik stok', 'Di dalam Stok', buka('opname')) + itemMenu('cTipis', 'habis', 'Stok menipis', 'Di dalam Stok', buka('stok', { f: 'menipis' })) + itemMenu('cLengkapi', 'label', 'Lengkapi harga beli', 'Di dalam Barang & harga', buka('lengkapi')) +
        itemMenu('cRiwayatKas', 'kalender', 'Riwayat laci kasir', 'Di dalam Laci kasir', buka('kasRiwayat')) + itemMenu('cAntre', 'daftar', 'Antrean Bakaran', 'Di dalam Kasir', buka('antrean')) +
        [['laba', 'Laba-rugi'], ['jual', 'Penjualan'], ['stok', 'Laporan stok'], ['arus', 'Arus kas'], ['neraca', 'Neraca']].map(function (x) { return itemMenu('cLap_' + x[0], 'grafik', x[1], 'Di dalam Laporan', buka('laporan', { tab: x[0] })); }).join('') +
        itemMenu('mTema', 'bulan', 'Tampilan gelap atau terang', 'Di dalam Pengaturan', buka('kelola')) + '</div></div>' +
        '<div id="kakiLainnya"><div class="judul-bagian">Akun</div>' +
        '<div class="kartu baris">' + avatar(u.nama) + '<div style="flex:1;min-width:0"><div class="tebal">' + esc(u.nama) + '</div><div class="redup kecil">Manajer · ' + (S.antrean ? S.antrean + ' data menunggu dikirim' : 'semua data sudah terkirim') + '</div></div></div>' +
        '<div id="wadahTahan">' + kartuTertahan() + '</div>' + bagianDitolak() + bagianDemo() +
        '<button class="tombol garis penuh" style="margin-top:8px" ' + act('keluarM', tanyaKeluar) + '>' + ik('keluar') + 'Keluar</button>' +
        '<div class="versi">Binawa Office versi ' + Core.VERSI + (S.cache.versiServer && S.cache.versiServer !== Core.VERSI ? ' · server ' + esc(S.cache.versiServer) : '') + '</div></div>',
      setelah: function () {
        pasangDemo();
        saringBaris('cariMenu', function (mencari) { document.getElementById('menuDalam').style.display = mencari ? '' : 'none'; document.getElementById('kakiLainnya').style.display = mencari ? 'none' : ''; });
        document.getElementById('cariMenu').onkeydown = function (e) {
          if (e.key !== 'Enter' || !this.value.trim()) return;
          var d = Array.prototype.filter.call(document.querySelectorAll('main .item'), function (x) { return x.offsetParent; })[0]; if (d) d.click();
        };
      }
    };
  };
  function bagianKelola(induk) {
    var j = function (t) { return '<div class="judul-bagian">' + (induk ? induk + ' · ' : '') + t + '</div><div class="kartu rapat">'; };
    return j('Usaha') +
        itemMenu('mJadwal', 'kalender', 'Jadwal operasional', 'Sesi buka per hari, Mart dan Bakaran', function () { go('jadwal'); }) +
        itemMenu('mAtur', 'struk', 'Aturan & struk', 'Toleransi, persentase, struk, QRIS, nomor WA', function () { go('pengaturan'); }) +
        itemMenu('mLok', 'lokasi', 'Lokasi absen', 'Titik BINAWA dan radius', function () { go('lokasi'); }) +
        itemMenu('mAi', 'kilau', 'Baca nota dengan AI', 'Pasang kunci gratis dari Google', function () { go('aiAtur'); }) + '</div>' +
        j('Keamanan') +
        itemMenu('mPinKu', 'kunci', 'Ganti PIN saya', 'PIN Anda sendiri', function () { S.pinTadi = null; go('gantiPin'); }) +
        itemMenu('mPin', 'perisai', 'PIN bersama', 'Untuk pengawas dan manajer baru', function () { go('pinBersama'); }) +
        itemMenu('mMasuk', 'user', 'HP yang sedang masuk', 'Keluarkan HP yang hilang atau diganti', function () { go('hpMasuk'); }) +
        itemMenu('mHp', 'hp', 'HP unit', 'Jadikan HP ini HP unit, cabut akses', function () { go('hpUnit'); }) + '</div>' +
        j('Data') +
        itemMenu('mCadang', 'unduh', 'Unduh cadangan', 'Simpan salinan data di luar akun Google', function () { go('cadangan'); }) +
        itemMenu('mLog', 'riwayat', 'Riwayat aktivitas', 'Siapa mengubah apa', function () { go('log'); }) + '</div>';
  }
  LAYAR.kelola = function () {
    return { judul: 'Pengaturan', kembali: true, html: bagianKelola('') + bagianTema() };
  };
  LAYAR.hpMasuk = function () {
    return apiU('sesiDaftar').then(function (d) {
      return {
        judul: 'HP yang sedang masuk', kembali: true,
        html: '<p class="redup kecil" style="margin:4px">Keluarkan HP yang hilang, dijual, atau milik orang yang sudah berhenti. HP yang tidak dipakai 30 hari keluar sendiri. HP unit diatur di Lainnya, Pengaturan, HP unit.</p><div class="kartu rapat">' + (d.sesi.map(function (x) {
          return '<div class="item">' + avatar(x.nama) + '<div class="isi"><div class="t1">' + esc(x.nama) + '</div><div class="t2">' + esc(x.perangkat || 'HP') + ' · ' + esc(x.peran) + '</div><div class="t2">Terakhir ' + fmtTgl(x.terakhir) + ' ' + fmtJam(x.terakhir) + '</div></div>' + (x.ini ? '<span class="label">HP ini</span>' : '<button class="tombol kecil garis" ' + act('sc_' + x.id, function () {
            konfirmasi('Keluarkan HP ' + x.nama + '?', 'HP itu harus memasukkan PIN lagi. Data yang belum terkirim tetap tersimpan di HP itu.', 'Keluarkan', true).then(function (y) { if (y) apiU('sesiCabut', { id: x.id }).then(function () { toast('HP dikeluarkan.'); render(); }).catch(function (e) { toast(e.pesan, true); }); });
          }) + '>Keluarkan</button>') + '</div>';
        }).join('') || '<div class="kosong kecil">Belum ada.</div>') + '</div>'
      };
    });
  };
  LAYAR.cadangan = function () {
    return {
      judul: 'Cadangan data', kembali: true,
      html: '<div class="kartu"><div class="baris"><div class="ikon-bulat">' + ik3('perisai') + '</div><div><div class="tebal">Salinan harian berjalan sendiri</div><div class="redup kecil">Server menyalin seluruh data ke Google Drive setiap hari dan menyimpan 14 hari terakhir ditambah tanggal 1 tiap bulan.</div></div></div></div>' +
        '<div class="kartu"><h2>Simpan di luar akun Google</h2><p class="redup kecil" style="margin-top:-6px">Bila akun Google-nya terkunci atau terhapus, salinan di Drive ikut hilang. Unduh berkas ini sebulan sekali dan simpan di laptop atau akun lain. Isinya seluruh data termasuk harga beli, tanpa PIN dan foto, jadi jangan dibagikan di grup.</p><div class="medan"><label>Yang diunduh</label><select class="input" id="bulanCad"><option value="">Semua data</option>' + [0, -1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11].map(function (s) { var b = kunciBulan(s); return '<option value="' + b + '">' + esc(FMT.bulan.format(rentangBulan(b)[0].getTime() + 86400000)) + '</option>'; }).join('') + '</select></div><p class="redup kecil" id="ketCad">Semua data bisa berukuran besar setelah beberapa bulan. Bila sinyalnya lemah, unduh per bulan.</p><button class="tombol penuh" id="unduhCad">' + ik('unduh') + 'Unduh cadangan</button><p class="redup kecil" id="infoCad" style="margin-bottom:0">' + (S.cache.cadangan ? 'Terakhir diunduh dari HP ini: ' + fmtTgl(S.cache.cadangan) : 'Belum pernah diunduh dari HP ini.') + '</p></div>',
      setelah: function () {
        document.getElementById('unduhCad').onclick = function () {
          var b = this, bl = document.getElementById('bulanCad').value, isi = b.innerHTML; b.disabled = true; b.innerHTML = '<div class="putar kecil-putar"></div>Menyiapkan…';
          apiU('cadangan', { bulan: bl }).then(function (d) {
            var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' }));
            a.download = 'cadangan-binawa-' + (bl ? 'bulan-' + bl : 'semua-' + Core.tglKey(new Date())) + '.json'; document.body.appendChild(a); a.click(); a.remove();
            S.cache.cadangan = new Date().toISOString(); simpanCache(); toast('Cadangan diunduh.'); render();
          }).catch(function (e) { b.disabled = false; b.innerHTML = isi; toast(e.pesan, true); });
        };
      }
    };
  };

  LAYAR.pengguna = function () {
    return apiU('pengguna').then(function (d) {
      var grup = { pegawai: [], manajer: [], pengawas: [] };
      d.pengguna.forEach(function (u) { (grup[u.peran] || []).push(u); });
      var bagian = function (k, judul) {
        var list = grup[k].sort(function (a, b) { return (b.aktif - a.aktif) || a.nama.localeCompare(b.nama); });
        return '<div class="judul-bagian">' + judul + ' (' + list.filter(function (u) { return u.aktif; }).length + ')</div><div class="kartu rapat">' + (list.length ? list.map(function (u) {
          return '<button class="item" ' + act('u_' + u.id, function () { formPengguna(u); }) + ' style="' + (u.aktif ? '' : 'opacity:.5') + '">' + avatar(u.nama) + '<div class="isi"><div class="t1">' + esc(u.nama) + '</div><div class="t2">' + (u.peran === 'pegawai' ? String(u.unit).split(',').map(namaUnit).join(' · ') : u.peran) + (u.peran === 'manajer' && u.aktif && u.punyaPin === false ? ' · <span style="color:var(--merah)">belum punya PIN sendiri</span>' : '') + (u.aktif ? '' : ' · nonaktif') + '</div></div>' + ik('edit', 'panah') + '</button>';
        }).join('') : '<div class="kosong kecil">Belum ada.</div>') + '</div>';
      };
      return {
        judul: 'Pegawai & pengguna', kembali: true,
        html: '<button class="tombol penuh" ' + act('tambahU', function () { formPengguna(null); }) + '>' + ik('plus') + 'Tambah orang</button><div class="cari-layar" style="margin-top:12px">' + kotakCari('cariOrang', 'Cari nama atau unit') + '</div>' +
          bagian('pegawai', 'Pegawai') + bagian('manajer', 'Manajer') + bagian('pengawas', 'Pengawas / pengasuh') +
          '<p class="redup kecil" style="margin:12px 4px">Pegawai dan manajer punya PIN sendiri. Pengawas boleh memakai PIN bersama (Lainnya, Pengaturan, PIN bersama). Bila ada yang lupa PIN, ketuk namanya lalu isi PIN baru.</p>',
        setelah: function () { saringBaris('cariOrang'); }
      };
    });
  };
  function formPengguna(u) {
    var baru = !u;
    var st = { peran: u ? u.peran : 'pegawai', unit: u ? String(u.unit || '').split(',').filter(Boolean) : ['MP'] };
    lembar('<h3>' + (baru ? 'Tambah orang' : 'Ubah ' + esc(u.nama)) + '</h3>' +
      '<div class="medan"><label>Nama</label><input class="input" id="uNama" value="' + esc(u ? u.nama : '') + '" placeholder="Nama lengkap atau panggilan"></div>' +
      '<div class="medan"><label>Peran</label><div class="chips" id="uPeran">' + [['pegawai', 'Pegawai'], ['manajer', 'Manajer'], ['pengawas', 'Pengawas']].map(function (p) { return '<button class="chip ' + (st.peran === p[0] ? 'aktif' : '') + '" data-p="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</div></div>' +
      '<div id="uPegawai"><div class="medan"><label>Unit yang dijaga</label>' + Object.keys(Core.UNIT_JAGA).map(function (k) { return '<label class="cek"><input type="checkbox" data-u="' + k + '" ' + (st.unit.indexOf(k) >= 0 ? 'checked' : '') + '>' + Core.UNIT_JAGA[k] + '</label>'; }).join('') + '</div></div>' +
      '<div class="medan"><label>PIN 6 angka <span id="uPinKet"></span></label><input class="input angka" id="uPin" inputmode="numeric" maxlength="6" placeholder="••••••" autocomplete="off"></div>' +
      (baru ? '' : '<label class="saklar"><span>Akun aktif</span><input type="checkbox" id="uAktif" ' + (u.aktif ? 'checked' : '') + '></label>') +
      '<button class="tombol penuh" id="uSimpan" style="margin-top:8px">' + ik('cek') + 'Simpan</button>', function (el) {
      var tampilPeran = function () {
        el.querySelector('#uPegawai').style.display = st.peran === 'pegawai' ? '' : 'none';
        el.querySelector('#uPinKet').textContent = !baru ? '(kosongkan bila tidak diganti)' : st.peran === 'pengawas' ? '(kosongkan bila memakai PIN bersama)' : '';
      };
      tampilPeran();
      el.querySelector('#uPeran').onclick = function (e) {
        var b = e.target.closest('[data-p]'); if (!b) return;
        st.peran = b.getAttribute('data-p');
        el.querySelectorAll('#uPeran .chip').forEach(function (c) { c.classList.toggle('aktif', c === b); });
        tampilPeran();
      };
      el.querySelector('#uPin').oninput = function () { this.value = this.value.replace(/\D/g, '').slice(0, 6); };
      el.querySelector('#uSimpan').onclick = function () {
        var data = {
          id: u ? u.id : null, nama: el.querySelector('#uNama').value.trim(), peran: st.peran,
          unit: [].slice.call(el.querySelectorAll('[data-u]')).filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute('data-u'); }),
          pin: el.querySelector('#uPin').value, aktif: u ? el.querySelector('#uAktif').checked : true
        };
        if (data.peran !== 'pegawai') data.unit = [];
        if (baru && !data.pin && data.peran !== 'pengawas') return toast('Isi PIN 6 angka.', true);
        if (data.pin && !Core.pinValid(data.pin)) return toast('PIN harus 6 angka.', true);
        apiU('penggunaSimpan', data).then(function () { tutupLembar(); toast('Tersimpan.' + (data.pin ? ' Beri tahu PIN ke ' + data.nama + '.' : '')); render(); }).catch(function (e) { toast(e.pesan, true); });
      };
    });
  }

  LAYAR.jadwal = function (p) {
    return apiU('pengaturan').then(function (d) {
      var unit = p.unit === 'BK' ? 'BK' : '', lain = d.jadwal.filter(function (s) { return (s.unit === 'BK') !== (unit === 'BK'); });
      var j = d.jadwal.filter(function (s) { return (s.unit === 'BK') === (unit === 'BK'); }).map(function (s) { return Object.assign({}, s); });
      var ikut = unit === 'BK' && !j.length;
      var urutan = [1, 2, 3, 4, 5, 6, 0];
      var html = '<div class="chips">' + [['', 'Mart + Printing'], ['BK', 'Bakaran']].map(function (u) { return '<button class="chip ' + (u[0] === unit ? 'aktif' : '') + '" ' + act('jd_' + u[0], function () { go('jadwal', { unit: u[0] }, { ganti: true }); }) + '>' + u[1] + '</button>'; }).join('') + '</div>' +
        (unit ? '<div class="kartu"><label class="saklar" style="padding:0"><span><b>Samakan dengan jadwal Mart</b><br><span class="redup kecil">Matikan untuk membuat jadwal Bakaran sendiri.</span></span><input type="checkbox" id="ikutMart" ' + (ikut ? 'checked' : '') + '></label></div>' : '') +
        '<div id="isiJadwal"><p class="redup kecil" style="margin:4px">Hari tanpa sesi berarti libur. Jam tutup dipakai untuk mengisi absen pulang otomatis.</p>' +
        urutan.map(function (h) {
          return '<div class="kartu" data-hari="' + h + '"><div class="baris antara"><h2 style="margin:0">' + Core.HARI[h] + '</h2><button class="tombol kecil kedua" data-tambah-sesi="' + h + '">' + ik('plus') + 'Sesi</button></div><div class="sesi-list"></div></div>';
        }).join('') + '</div><button class="tombol penuh besar" id="simpanJadwal">' + ik('cek') + 'Simpan jadwal</button>';
      return {
        judul: 'Jadwal operasional', kembali: true, html: html,
        setelah: function () {
          var gambar = function () {
            urutan.forEach(function (h) {
              var wadah = document.querySelector('[data-hari="' + h + '"] .sesi-list');
              var list = j.map(function (s, i) { return { s: s, i: i }; }).filter(function (x) { return Number(x.s.hari) === h; });
              wadah.innerHTML = list.length ? list.map(function (x) {
                return '<div class="baris-sesi"><div class="baris"><input class="input" data-f="sesi" data-i="' + x.i + '" value="' + esc(x.s.sesi) + '" aria-label="Nama sesi"><button class="tombol kecil garis" data-hapus-sesi="' + x.i + '" aria-label="Hapus sesi">' + ik('x') + '</button></div>' +
                  '<input type="time" class="input angka" data-f="buka" data-i="' + x.i + '" value="' + esc(x.s.buka) + '" aria-label="Jam buka"><input type="time" class="input angka" data-f="tutup" data-i="' + x.i + '" value="' + esc(x.s.tutup) + '" aria-label="Jam tutup"></div>';
              }).join('') : '<div class="redup kecil" style="margin-top:8px">Libur</div>';
            });
          };
          gambar();
          var sk = document.getElementById('ikutMart'), isi = document.getElementById('isiJadwal');
          isi.style.display = ikut ? 'none' : '';
          if (sk) sk.onchange = function () {
            ikut = sk.checked; isi.style.display = ikut ? 'none' : '';
            if (!ikut && !j.length) { j = lain.map(function (s) { return Object.assign({}, s, { unit: 'BK' }); }); gambar(); }
          };
          var main = document.querySelector('main');
          main.oninput = function (e) { var i = e.target.getAttribute('data-i'); if (i != null) j[i][e.target.getAttribute('data-f')] = e.target.value; };
          main.onclick = function (e) {
            var t = e.target.closest('[data-tambah-sesi]'), h = e.target.closest('[data-hapus-sesi]');
            if (t) { j.push({ hari: Number(t.getAttribute('data-tambah-sesi')), sesi: 'Sesi', buka: '08:00', tutup: '10:00', unit: unit }); gambar(); }
            if (h) { j.splice(Number(h.getAttribute('data-hapus-sesi')), 1); gambar(); }
          };
          document.getElementById('simpanJadwal').onclick = function () {
            if (unit && !ikut && !j.length) return toast('Isi minimal satu sesi, atau samakan dengan Mart.', true);
            apiU('pengaturanSimpan', { jadwal: lain.concat(ikut ? [] : j) }).then(function (r) { S.cache.jadwal = r.jadwal; simpanCache(); toast('Jadwal tersimpan.'); kembali(); }).catch(function (e) { toast(e.pesan, true); });
          };
        }
      };
    });
  };

  LAYAR.pengaturan = function () {
    return apiU('pengaturan').then(function (d) {
      var p = d.pengaturan;
      var medan = function (k, label, sat) { return '<div class="medan"><label>' + label + '</label><div class="baris"><input class="input angka" inputmode="numeric" data-k="' + k + '" value="' + esc(p[k]) + '">' + (sat ? '<span class="redup" style="min-width:52px">' + sat + '</span>' : '') + '</div></div>'; };
      return {
        judul: 'Aturan & struk', kembali: true,
        html: '<div class="kartu"><h2>Umum</h2><div class="medan"><label>Nama usaha (tampil di struk & laporan)</label><input class="input" data-k="namaUsaha" data-teks value="' + esc(p.namaUsaha) + '"></div><div class="medan"><label>Nomor WhatsApp laporan (boleh kosong)</label><input class="input angka" inputmode="tel" data-k="waLaporan" data-teks value="' + esc(p.waLaporan || '') + '" placeholder="mis. 0812…"></div><p class="redup kecil" style="margin:0">Ringkasan laporan langsung dibuka ke nomor ini, misalnya nomor pengasuh.</p></div>' +
          '<div class="kartu"><h2>Kode usaha</h2><p class="redup kecil" style="margin-top:-6px">Bila diisi, HP yang baru pertama masuk harus menulis kode ini dulu sebelum melihat daftar nama. HP yang sedang masuk tidak terganggu. Kosongkan untuk mematikan.</p><div class="medan"><label>Kode (4 sampai 12 huruf atau angka)</label><input class="input" data-k="kodeUsaha" data-teks autocomplete="off" autocapitalize="characters" maxlength="12" value="' + esc(p.kodeUsaha || '') + '" placeholder="kosong = tidak dipakai"></div></div>' +
          '<div class="kartu"><h2>Absensi</h2>' + medan('toleransiMenit', 'Toleransi terlambat', 'menit') + medan('lemburMaksMenit', 'Absen pulang masih bisa sampai lewat jam tutup', 'menit') + medan('durasiDefaultJam', 'Lupa pulang di luar jadwal ditutup setelah', 'jam') + medan('logoutHpUnitMenit', 'HP unit kembali ke daftar nama setelah diam', 'menit') +
          '<label class="saklar"><span>Wajib foto saat absen</span><input type="checkbox" data-k="wajibFoto" ' + (p.wajibFoto ? 'checked' : '') + '></label></div>' +
          '<div class="kartu"><h2>Bisyaroh (bawaan)</h2><p class="redup kecil" style="margin-top:-6px">Gaji + operasional + saving harus 100%.</p>' + medan('persenGaji', 'Pos gaji', '%') + medan('persenOperasional', 'Pos operasional', '%') + medan('persenSaving', 'Pos saving', '%') + medan('persenPegawai', 'Bagian pegawai dari pos gaji (sisanya manajer)', '%') + '</div>' +
          '<div class="kartu"><h2>Kasir & struk</h2>' + [['strukKepala', 'Judul struk Mart + Printing'], ['strukKepalaBakaran', 'Judul struk Bakaran'], ['strukKaki', 'Penutup struk']].map(function (x) { return '<div class="medan"><label>' + x[1] + '</label><input class="input" data-k="' + x[0] + '" data-teks value="' + esc(p[x[0]]) + '"></div>'; }).join('') + medan('stokMinBawaan', 'Stok dianggap menipis bila tinggal', 'buah') + medan('diskonMaksPersen', 'Batas diskon Printing oleh pegawai', '%') + '</div>' +
          '<div class="kartu"><h2>Kode QRIS</h2><p class="redup kecil" style="margin-top:-6px">Dipakai kasir untuk membuat QRIS dengan nominal. Ganti bila QRIS usaha berganti.</p><div class="status-baris" id="qLihat"></div><button class="tombol kedua penuh" id="qScan">' + ik('kamera') + 'Scan QRIS yang tercetak</button><div class="medan"><label>Atau tempel isi kodenya</label><textarea class="input" id="qIsi" data-k="qrisIsi" data-teks style="min-height:90px;font-size:13px;word-break:break-all">' + esc(p.qrisIsi) + '</textarea></div></div>' +
          '<button class="tombol penuh besar" id="simpanAtur">' + ik('cek') + 'Simpan</button>',
        setelah: function () {
          var qi = document.getElementById('qIsi'), lihatQ = function () {
            var t = qi.value.trim() && Core.bacaQris(qi.value.trim()), isi = function (k) { return t ? (t.filter(function (x) { return x[0] === k; })[0] || ['', ''])[1] : ''; };
            document.getElementById('qLihat').innerHTML = t ? ik('cek') + '<span>Atas nama <b>' + esc(isi('59')) + '</b>, ' + esc(isi('60')) + '</span>' : ik('awas') + '<span style="color:var(--merah)">' + (qi.value.trim() ? 'Isi QRIS tidak terbaca benar.' : 'Kosong. Kasir akan meminta pembeli scan QRIS cetak.') + '</span>';
          };
          qi.oninput = lihatQ; lihatQ();
          document.getElementById('qScan').onclick = function () { kasirApi.pindaiKamera(function (kode) { if (!Core.bacaQris(kode)) return toast('Itu bukan kode QRIS.', true); qi.value = kode; lihatQ(); toast('QRIS terbaca. Ketuk Simpan di bawah.'); }, false, true); };
          document.getElementById('simpanAtur').onclick = function () {
            var baru = {};
            document.querySelectorAll('[data-k]').forEach(function (el) {
              var k = el.getAttribute('data-k');
              baru[k] = el.type === 'checkbox' ? el.checked : el.hasAttribute('data-teks') ? el.value.trim() : Number(el.value.replace(',', '.'));
            });
            apiU('pengaturanSimpan', { pengaturan: baru }).then(function (r) { simpan('bo_kode', r.pengaturan.kodeUsaha || null); S.cache.pengaturan = r.pengaturan; simpanCache(); toast('Tersimpan.'); kembali(); }).catch(function (e) { toast(e.pesan, true); });
          };
        }
      };
    });
  };

  LAYAR.lokasi = function () {
    return apiU('pengaturan').then(function (d) {
      var p = d.pengaturan, ada = p.lokasiLat !== '' && p.lokasiLng !== '' && !isNaN(Number(p.lokasiLat));
      var titik = ada ? { lat: Number(p.lokasiLat), lng: Number(p.lokasiLng) } : null;
      return {
        judul: 'Lokasi absen', kembali: true,
        html: '<div class="kartu"><div class="baris"><div class="ikon-bulat">' + ik3('lokasi') + '</div><div><div class="tebal">' + (ada ? 'Titik BINAWA sudah diatur' : 'Belum diatur') + '</div><div class="redup kecil">' + (ada ? titik.lat + ', ' + titik.lng : 'Absen dicatat tanpa pengecekan jarak.') + '</div></div></div>' +
          (ada ? '<a class="tombol kecil garis" style="margin-top:12px" target="_blank" rel="noopener" href="https://www.google.com/maps?q=' + encodeURIComponent(titik.lat + ',' + titik.lng) + '">' + ik('lokasi') + 'Lihat di Google Maps</a>' : '') + '</div>' +
          '<div class="kartu"><h2>Pilih titik sendiri</h2><p class="redup kecil" style="margin-top:-6px">Geser dan perbesar peta, lalu ketuk letak BINAWA. Anda tidak perlu sedang berada di sana.</p>' +
          '<div class="peta" id="peta"><div class="peta-kosong">Memuat peta…</div></div>' +
          '<div class="medan"><label>Atau tempel koordinat / tautan Google Maps</label><input class="input" id="titikTeks" autocomplete="off" placeholder="mis. -7.050123, 110.440456" value="' + (ada ? titik.lat + ', ' + titik.lng : '') + '"></div>' +
          '<p class="redup kecil">Di Google Maps, tekan lama letak BINAWA. Koordinatnya muncul di kotak pencarian dan bisa disalin.</p>' +
          '<div class="medan"><label>Radius yang dianggap "di lokasi"</label><div class="baris"><input class="input angka" id="radius" inputmode="numeric" value="' + esc(p.radiusMeter) + '"><span class="redup">meter</span></div></div>' +
          '<p class="redup kecil">Absen di luar radius tetap diterima, tetapi diberi tanda "di luar lokasi" di rekap.</p>' +
          '<button class="tombol penuh besar" id="simpanTitik">' + ik('cek') + 'Simpan lokasi</button>' +
          '<button class="tombol garis penuh" style="margin-top:8px" id="pakaiLok">' + ik('lokasi') + 'Isi dari lokasi HP ini</button>' +
          (ada ? '<button class="tombol garis penuh" style="margin-top:8px" id="hapusLok">Matikan pengecekan lokasi</button>' : '') + '</div>',
        setelah: function () {
          var teks = document.getElementById('titikTeks'), rad = document.getElementById('radius'), wadah = document.getElementById('peta'), peta, pin, ling;
          var simpanLok = function (patch, tombol) { if (tombol) tombol.disabled = true; return apiU('pengaturanSimpan', { pengaturan: patch }).then(function (r) { S.cache.pengaturan = r.pengaturan; simpanCache(); toast('Tersimpan.'); render(); }).catch(function (e) { if (tombol) tombol.disabled = false; toast(e.pesan, true); }); };
          var gambar = function (geser) {
            if (!peta || !titik) return;
            var r = Number(rad.value) || 150;
            if (!pin) { pin = L.marker(titik, { icon: L.divIcon({ className: 'pin-peta', html: ik('lokasi'), iconSize: [44, 44], iconAnchor: [22, 42] }) }).addTo(peta); ling = L.circle(titik, { radius: r, color: '#166534', weight: 2, fillOpacity: .15 }).addTo(peta); }
            pin.setLatLng(titik); ling.setLatLng(titik); ling.setRadius(r);
            if (geser) peta.setView(titik, Math.max(peta.getZoom(), 17));
          };
          var pilih = function (t, geser) { titik = { lat: Number(t.lat.toFixed(6)), lng: Number(t.lng.toFixed(6)) }; teks.value = titik.lat + ', ' + titik.lng; gambar(geser); };
          teks.oninput = function () { var t = Core.bacaTitik(teks.value); titik = t; if (t) gambar(true); };
          rad.oninput = function () { gambar(); };
          document.getElementById('pakaiLok').onclick = function () {
            var b = this, isi = b.innerHTML;
            if (!navigator.geolocation) return toast('HP tidak mendukung lokasi.', true);
            b.disabled = true; b.textContent = 'Mencari lokasi…';
            navigator.geolocation.getCurrentPosition(function (pos) {
              b.disabled = false; b.innerHTML = isi; pilih({ lat: pos.coords.latitude, lng: pos.coords.longitude }, true); toast('Titik terisi. Ketuk Simpan lokasi.');
            }, function () { b.disabled = false; b.innerHTML = isi; toast('Lokasi HP tidak didapat. Pilih titiknya di peta saja.', true); }, { enableHighAccuracy: true, timeout: 15000 });
          };
          document.getElementById('simpanTitik').onclick = function () {
            if (teks.value.trim() && !titik) return toast(/goo\.gl/.test(teks.value) ? 'Tautan pendek tidak bisa dibaca. Salin angka koordinatnya dari Google Maps.' : 'Koordinat belum benar. Contoh: -7.050123, 110.440456', true);
            if (!titik) return toast('Ketuk letak BINAWA di peta dulu.', true);
            simpanLok({ lokasiLat: titik.lat, lokasiLng: titik.lng, radiusMeter: Number(rad.value) || 150 }, this);
          };
          var h = document.getElementById('hapusLok'); if (h) h.onclick = function () { simpanLok({ lokasiLat: '', lokasiLng: '' }, h); };
          muatPustaka('leaflet').then(function () {
            if (!document.body.contains(wadah)) return;
            wadah.innerHTML = '';
            peta = L.map(wadah).setView(titik || [-7.1, 110.4], titik ? 17 : 8);
            L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(peta);
            peta.on('click', function (e) { pilih(e.latlng); });
            gambar();
          }).catch(function () { wadah.innerHTML = '<div class="peta-kosong">Peta butuh internet. Koordinat tetap bisa ditempel di bawah.</div>'; });
        }
      };
    });
  };

  LAYAR.pinBersama = function () {
    var form = function (peranPin) {
      lembar('<h3>Ganti PIN ' + peranPin + '</h3><p class="redup kecil">' + (peranPin === 'manajer' ? 'Hanya dipakai manajer yang belum membuat PIN sendiri. Manajer yang sudah punya PIN tidak terpengaruh.' : 'Pengawas yang memakai PIN bersama akan keluar dan masuk lagi dengan PIN baru.') + '</p>' +
        '<div class="medan"><label>PIN baru (6 angka)</label><input class="input angka" id="pin1" inputmode="numeric" maxlength="6" type="password" autocomplete="off"></div>' +
        '<div class="medan"><label>Ulangi PIN baru</label><input class="input angka" id="pin2" inputmode="numeric" maxlength="6" type="password" autocomplete="off"></div>' +
        '<button class="tombol penuh" id="okPin">' + ik('kunci') + 'Ganti PIN</button>', function (el) {
        el.querySelector('#okPin').onclick = function () {
          var a = el.querySelector('#pin1').value, b = el.querySelector('#pin2').value;
          if (!Core.pinValid(a)) return toast('PIN harus 6 angka.', true);
          if (a !== b) return toast('Kedua PIN tidak sama.', true);
          apiU('gantiPinBersama', { peran: peranPin, pinBaru: a }).then(function (r) {
            tutupLembar();
            if (r.keluar) keluar('PIN manajer diganti. Silakan masuk dengan PIN baru.');
            else toast('PIN bersama ' + peranPin + ' diganti.');
          }).catch(function (e) { toast(e.pesan, true); });
        };
      });
    };
    return {
      judul: 'PIN bersama', kembali: true,
      html: '<p class="redup kecil" style="margin:4px">PIN bersama hanya untuk pengawas, dan untuk manajer yang belum membuat PIN sendiri. Setelah seorang manajer membuat PIN, PIN bersama tidak berlaku lagi untuknya.</p>' +
        '<div class="kartu rapat">' + itemMenu('pinM', 'perisai', 'PIN bersama manajer', 'Dipakai sekali saat manajer masuk pertama', function () { form('manajer'); }) +
        itemMenu('pinP', 'users', 'PIN bersama pengawas', 'Untuk pengawas dan pengasuh', function () { form('pengawas'); }) + '</div>'
    };
  };

  LAYAR.hpUnit = function () {
    return apiU('perangkatList').then(function (d) {
      return {
        judul: 'HP unit', kembali: true,
        html: '<div class="kartu"><div class="baris"><div class="ikon-bulat">' + ik3('hp') + '</div><div><div class="tebal">Jadikan HP ini HP unit</div><div class="redup kecil">Semua pegawai unit bisa absen dan memakai kasir bergantian di HP ini dengan PIN masing-masing, tetap jalan tanpa internet.</div></div></div>' +
          '<button class="tombol penuh" style="margin-top:12px" ' + act('jadikan', jadikanHpUnit) + '>' + ik('hp') + 'Jadikan HP unit</button></div>' +
          '<div class="judul-bagian">HP unit terdaftar</div><div class="kartu rapat">' + (d.perangkat.length ? d.perangkat.slice().reverse().map(function (p) {
            return '<div class="item"><div class="ikon-bulat">' + ik3('hp') + '</div><div class="isi"><div class="t1">' + esc(p.nama) + '</div><div class="t2">' + esc(namaUnit(p.unit)) + ' · ' + fmtTgl(p.dibuat) + ' oleh ' + esc(p.dibuatOleh) + '</div></div>' +
              (p.aktif ? '<button class="tombol kecil garis" ' + act('cabut_' + p.id, function () {
                konfirmasi('Cabut ' + p.nama + '?', 'HP itu tidak bisa dipakai absen lagi sampai didaftarkan ulang.', 'Cabut', true).then(function (y) { if (y) apiU('perangkatCabut', { id: p.id }).then(render); });
              }) + '>Cabut</button>' : '<span class="label abu">Dicabut</span>') + '</div>';
          }).join('') : '<div class="kosong kecil">Belum ada.</div>') + '</div>'
      };
    });
  };
  function jadikanHpUnit() {
    var unit = 'MP';
    lembar('<h3>Jadikan HP unit</h3><div class="medan"><label>Unit</label><div class="chips" id="hUnit">' + Object.keys(Core.UNIT_JAGA).map(function (k, i) { return '<button class="chip ' + (i === 0 ? 'aktif' : '') + '" data-u="' + k + '">' + Core.UNIT_JAGA[k] + '</button>'; }).join('') + '</div></div>' +
      '<div class="medan"><label>Nama HP</label><input class="input" id="hNama" value="HP Mart & Printing"></div>' +
      '<p class="redup kecil">Anda akan keluar dari akun manajer di HP ini. Untuk keluar dari mode HP unit nanti, perlu PIN manajer dan internet.</p>' +
      '<button class="tombol penuh" id="hOk">' + ik('cek') + 'Jadikan HP unit</button>', function (el) {
      el.querySelector('#hUnit').onclick = function (e) {
        var b = e.target.closest('[data-u]'); if (!b) return;
        unit = b.getAttribute('data-u');
        el.querySelectorAll('#hUnit .chip').forEach(function (c) { c.classList.toggle('aktif', c === b); });
        el.querySelector('#hNama').value = 'HP ' + Core.UNIT_JAGA[unit];
      };
      el.querySelector('#hOk').onclick = function () {
        apiU('perangkatDaftar', { unit: unit, nama: el.querySelector('#hNama').value }).then(function (r) {
          tutupLembar();
          S.perangkat = { token: r.token, id: r.perangkat.id, nama: r.perangkat.nama, unit: r.perangkat.unit, roster: [], salt: '' };
          simpan('bo_perangkat', S.perangkat);
          S.sesi = null; simpan('bo_sesi', null); S.unitUser = null; kasirApi.kosongkanKasir();
          return muatAwal().then(muatKasirDiam).then(function () { toast('HP ini sekarang HP unit ' + namaUnit(unit) + '.'); go('unitRoster', {}, { akar: true }); });
        }).catch(function (e) { toast(e.pesan, true); });
      };
    });
  }

  LAYAR.log = function () {
    return apiU('log').then(function (d) {
      return {
        judul: 'Riwayat aktivitas', kembali: true,
        setelah: function () { saringBaris('cariLog'); },
        html: '<div class="cari-layar">' + kotakCari('cariLog', 'Cari aktivitas atau nama') + '</div><div class="kartu rapat">' + (d.log.length ? d.log.map(function (l) {
          var det = ''; try { var o = JSON.parse(l.detail); det = o.nama || o.alasan || o.peran || ''; } catch (e) { det = ''; }
          return '<div class="item"><div class="isi"><div class="t1">' + esc(l.aksi) + (det ? ' <span class="redup" style="font-weight:600">· ' + esc(det) + '</span>' : '') + '</div><div class="t2">' + esc(l.oleh) + ' · ' + fmtTgl(l.waktu) + ' ' + fmtJam(l.waktu) + '</div></div></div>';
        }).join('') : '<div class="kosong">Belum ada aktivitas.</div>') + '</div>'
      };
    });
  };

  /* ---------- Mode HP unit ---------- */
  var pengatur = null;
  function aturDiam() {
    clearTimeout(pengatur);
    if (!S.perangkat || S.layar === 'unitRoster') return;
    var menit = Math.max(1, Number(setel().logoutHpUnitMenit) || 5);
    pengatur = setTimeout(function () { if (S.perangkat && S.layar !== 'unitRoster') { tutupLembar(); S.unitUser = null; go('unitRoster', {}, { akar: true }); } }, menit * 60000);
  }
  ['click', 'touchstart', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { if (S.perangkat) aturDiam(); }, { passive: true }); });

  LAYAR.unitRoster = function () {
    var pr = S.perangkat, roster = pr.roster || [];
    S.unitUser = null; S.keranjang = { MP: [], BK: [] };
    return {
      judul: pr.nama || 'HP unit',
      html: '<div class="hero" style="padding:16px 20px"><div class="baris antara" style="align-items:flex-end"><div><div class="jam angka" data-jam style="font-size:36px"></div><div class="tgl" data-tgl></div></div><span class="lencana">' + esc(namaUnit(pr.unit)) + '</span></div></div>' +
        '<div id="wadahTahan">' + kartuTertahan() + '</div><div class="judul-bagian">Ketuk nama Anda</div>' +
        (roster.length ? '<div class="roster">' + roster.map(function (u) {
          var a = sesiAktif(u.id), bertugas = a && !a.kadaluarsa;
          return '<button ' + act('r_' + u.id, function () { go('unitPin', { userId: u.id }); }) + '>' + (bertugas ? '<span class="label">Bertugas</span>' : '') + avatar(u.nama) + '<span>' + esc(u.nama) + '</span>' + (bertugas ? '<span class="redup kecil" style="font-weight:600">sejak ' + fmtJam(a.masuk) + '</span>' : '<span class="redup kecil" style="font-weight:600">&nbsp;</span>') + '</button>';
        }).join('') + '</div>' : '<div class="kartu kosong">' + ik3('users') + '<div>Belum ada pegawai untuk unit ini, atau data belum termuat. Sambungkan internet sekali.</div><button class="tombol kedua" style="margin-top:10px" ' + act('muatUlang', function () { muatAwal().then(render); }) + '>' + ik('segar') + 'Muat ulang</button></div>') +
        '<button class="tombol garis penuh" style="margin-top:22px" ' + act('keluarUnit', function () { go('loginPegawai', { peran: 'manajer', keluarUnit: true }); }) + '>' + ik('kunci') + 'Kelola (PIN manajer)</button>' +
        bagianDitolak() + (DEMO ? '<div class="kartu kecil" style="margin-top:12px"><b>Demo:</b> PIN semua pegawai 111111.</div>' : '') +
        '<div class="versi">Binawa Office ' + Core.VERSI + '</div>'
    };
  };
  LAYAR.unitPin = function (p) {
    var u = (S.perangkat.roster || []).filter(function (x) { return x.id === p.userId; })[0];
    if (!u) return kembali();
    return {
      judul: '', kembali: true,
      html: '<div style="text-align:center;padding-top:6px">' + avatar(u.nama).replace('class="avatar ', 'style="margin:0 auto 10px;width:64px;height:64px;font-size:24px;border-radius:22px" class="avatar ') + '<div class="tebal" style="font-size:22px">' + esc(u.nama) + '</div><div class="redup">Masukkan PIN Anda</div></div>' + pinPad('padUnit'),
      setelah: function () {
        aturDiam();
        pasangPin('padUnit', function (pin) {
          /* Salah 5 kali: nama ini dikunci 5 menit di HP ini, juga tanpa internet */
          var salah = muat('bo_salah') || {}, s = salah[u.id];
          if (s && s.n >= 5 && s.sampai > Date.now()) return 'Terlalu banyak PIN salah. Coba lagi ' + Math.ceil((s.sampai - Date.now()) / 60000) + ' menit lagi.';
          var h = Core.hashPin(S.perangkat.salt, u.id, pin);
          if (u.kunci ? Core.perasPin(h, S.perangkat.id) !== u.kunci : !u.pinHash || h !== u.pinHash) {
            salah[u.id] = { n: (s && s.sampai > Date.now() ? s.n : 0) + 1, sampai: Date.now() + 300000 }; simpan('bo_salah', salah);
            return salah[u.id].n >= 5 ? 'PIN salah 5 kali. Coba lagi 5 menit lagi.' : 'PIN salah.';
          }
          delete salah[u.id]; simpan('bo_salah', salah);
          S.unitUser = u; kasirApi.pulihkanKeranjang();
          go('unitMenu', {}, { akar: true });
          return true;
        });
      }
    };
  };
  /* Keluar dari mode HP unit: kirim dulu semua data, baru daftar HP-nya dicabut */
  function matikanHpUnit(x) {
    return sinkron().then(function () {
      var sisa = S.antrean;
      return sisa ? konfirmasi('Masih ada ' + sisa + ' data belum terkirim', 'Datanya tetap aman di HP ini dan bisa Anda kirim sendiri setelah masuk sebagai manajer.', 'Lanjutkan') : true;
    }).then(function (y) {
      if (!y) { api('keluar', {}, x.token).catch(function () { }); go('unitRoster', {}, { akar: true }); return true; }
      return api('keluarHpUnit', { tokenPerangkat: S.perangkat.token }, x.token).then(function () {
        simpan('bo_perangkat', null); S.perangkat = null; S.unitUser = null; kasirApi.kosongkanKasir();
        selesaiLogin(x); toast('Mode HP unit dimatikan.');
        return true;
      });
    });
  }

  /* ================= KASIR (kasir.js) ================= */
  var kasirApi = {
    S: S, LAYAR: LAYAR, IK: IK, FMT: FMT, esc: esc, rp: rp, ik: ik, act: act, go: go, kembali: kembali, render: render, toast: toast, lembar: lembar, tutupLembar: tutupLembar,
    konfirmasi: konfirmasi, angka: angka, formatRibuan: formatRibuan, fmtTgl: fmtTgl, fmtJam: fmtJam, uid: uid, muat: muat, simpan: simpan, avatar: avatar, itemMenu: itemMenu, sapaan: sapaan,
    peran: peran, setel: setel, rentang: rentang, ik3: ik3, kotakCari: kotakCari, saringBaris: saringBaris, apiU: apiU, apiD: apiD, qTambah: qTambah, qSemua: qSemua, hitungAntrean: hitungAntrean, sinkron: sinkron, onlineSekarang: onlineSekarang, sesiAktif: sesiAktif, kartuTertahan: kartuTertahan, waktuPasti: waktuPasti, muatPustaka: muatPustaka, demo: DEMO
  };
  pasangKasir(kasirApi);
  pasangKeuangan(kasirApi);

  /* ================= TEMA & MULAI ================= */
  function terapkanTema() {
    var t = localStorage.getItem('bo_tema') || 'auto';
    if (t === 'auto') document.documentElement.removeAttribute('data-tema'); else document.documentElement.setAttribute('data-tema', t);
    var gelap = t === 'gelap' || (t === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    var meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = gelap ? '#0f1311' : '#f5f6f6';
  }
  /* Versi baru dipasang diam-diam; aplikasi dimuat ulang hanya saat sedang tidak dipakai mengisi sesuatu */
  var versiBaru = false, pekerja = null, cekVersi = Date.now();
  function amanMuatUlang() {
    return ['pilihPeran', 'beranda', 'mBeranda', 'unitRoster'].indexOf(S.layar) >= 0 && !document.getElementById('latar') && !S.sedangSinkron && !S.keranjang.MP.length && !S.keranjang.BK.length;
  }
  function kembaliTerlihat() {
    sinkron(); perbaruiJam();
    if (pekerja && Date.now() - cekVersi > 1800000) { cekVersi = Date.now(); pekerja.update().catch(function () { }); }
    if (Date.now() - (S.awalPada || 0) > 6 * 3600000 && onlineSekarang()) muatAwal();
  }
  function mulai() {
    terapkanTema();
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      var sudahAda = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (!sudahAda) { sudahAda = true; return; } // pemasangan pertama, bukan pembaruan
        versiBaru = true; if (amanMuatUlang()) location.reload();
      });
      navigator.serviceWorker.register('sw.js').then(function (r) { pekerja = r; }).catch(function () { });
    }
    window.addEventListener('online', function () { perbaruiPil(); sinkron(); });
    window.addEventListener('offline', perbaruiPil);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) kembaliTerlihat(); });
    setInterval(function () { if (S.antrean && onlineSekarang()) sinkron(); }, 20000);
    setInterval(perbaruiJam, 1000);
    kasirApi.pulihkanKeranjang();
    go(beranda(), {}, { akar: true });
    hitungAntrean();
    kasirApi.terimaBagikan().catch(function () { });
    muatAwal().then(function () { if (S.sesi && S.sesi.buatPin && !S.perangkat) go('gantiPin', {}, { akar: true }); return muatKasirDiam(); }).then(function () {
      if (['beranda', 'mBeranda', 'unitRoster'].indexOf(S.layar) >= 0) render();
      sinkron();
    });
  }
  window.BinawaApp = { go: go, S: S, sinkron: sinkron };
  mulai();
})();
