/* =====================================================================
 * BINAWA OFFICE — KASIR, BON, KAS HARIAN, BARANG & STOK (Rilis 2)
 * Dipasang oleh app.js lewat pasangKasir(A). A berisi alat bersama:
 * state (S), rute (go/render/act), api, antrean offline, toast, lembar.
 * Semua kejadian kasir disimpan di HP dulu, baru dikirim ke server.
 * ===================================================================== */
function pasangKasir(A) {
  'use strict';
  var S = A.S, LAYAR = A.LAYAR, esc = A.esc, rp = A.rp, ik = A.ik, ik3 = A.ik3, kotakCari = A.kotakCari, act = A.act, go = A.go, toast = A.toast, lembar = A.lembar;
  var angka = A.angka, formatRibuan = A.formatRibuan, fmtTgl = A.fmtTgl, fmtJam = A.fmtJam;


  var NAMA_UNIT = { MART: 'Mart', PRINT: 'Printing', BAKAR: 'Bakaran', MERCH: 'Merch' };
  var KELAS_UNIT = { MART: '', PRINT: 'biru', BAKAR: 'oranye', MERCH: 'ungu' };
  var NAMA_TEMPAT = { MP: 'Mart + Printing', BK: 'Bakaran' };
  var LABEL_MUTASI = { jual: 'Terjual', batal: 'Nota dibatalkan', masuk: 'Barang masuk', batalMasuk: 'Belanja dibatalkan', retur: 'Dikembalikan pembeli', rusak: 'Rusak', hilang: 'Hilang', pakai: 'Dipakai', opname: 'Hitung fisik' };
  function lblUnit(u) { return '<span class="label ' + (KELAS_UNIT[u] || '') + '">' + esc(NAMA_UNIT[u] || u) + '</span>'; }
  function lblMetode(n) {
    if (n.status === 'batal') return '<span class="label merah">Dibatalkan</span>';
    var r = n.retur && n.retur.length ? '<span class="label oranye">Ada retur</span>' : '';
    if (n.metode === 'Belum') return n.lunasPada ? (n.lunasMetode === 'Retur' ? '<span class="label oranye">Dikembalikan</span>' : '<span class="label">Lunas ' + esc(n.lunasMetode) + '</span>' + r) : '<span class="label kuning">' + (n.bayarBon && n.bayarBon.length ? 'Sisa ' + rp(Core.sisaBon(n)) : 'Belum bayar') + '</span>' + r;
    return '<span class="label ' + (n.metode === 'QRIS' ? 'biru' : '') + '">' + esc(n.metode) + '</span>' + r;
  }

  /* ================= PELAKU & HAK ================= */
  function pelaku() { return S.perangkat ? S.unitUser : S.sesi && S.sesi.user; }
  function peran() { return S.perangkat ? 'pegawai' : A.peran(); }
  function manajer() { return peran() === 'manajer'; }
  function hanyaLihat() { return peran() === 'pengawas'; }
  function tempatSaya() {
    if (S.perangkat) return [S.perangkat.unit];
    var u = S.sesi && S.sesi.user; if (!u) return [];
    return u.peran === 'pegawai' ? String(u.unit || '').split(',').filter(function (t) { return Core.UNIT_TEMPAT[t]; }) : ['MP', 'BK'];
  }
  function tempatAktif() { var t = tempatSaya(); if (t.indexOf(S.tempat) < 0) S.tempat = t[0]; return S.tempat; }
  function chipTempat(semua, terpilih, pilih) {
    var t = tempatSaya(); if (t.length < 2) return '';
    return '<div class="chips">' + (semua ? [['semua', 'Semua']] : []).concat(t.map(function (x) { return [x, NAMA_TEMPAT[x]]; })).map(function (c) {
      return '<button class="chip ' + (terpilih === c[0] ? 'aktif' : '') + '" ' + act('tp_' + c[0], function () { pilih(c[0]); }) + '>' + c[1] + '</button>';
    }).join('') + '</div>';
  }

  /* ================= DATA KASIR DI HP ================= */
  S.kasir = A.muat('bo_kasir');
  S.keranjang = { MP: [], BK: [] };
  setTimeout(bacaFoto, 0);
  function simpanKasir() { A.simpan('bo_kasir', S.kasir); }
  function kejadianKasir(it) { return ['masuk', 'pulang'].indexOf(it.ev.tipe) < 0; }
  function tokenKini() { return S.perangkat ? S.perangkat.token : S.sesi && S.sesi.token; }
  var sedangMuat = null, dicatat = []; // dicatat: kejadian yang dibuat selama data diambil
  function muatKasir() {
    if (sedangMuat) return sedangMuat;
    var pemilik = tokenKini(), sebelum;
    if (!pemilik) return Promise.resolve();
    dicatat = [];
    sedangMuat = A.qSemua().then(function (q) {
      sebelum = q;
      /* Bila di server tidak ada yang berubah, data penuh tidak perlu diunduh lagi */
      var rev = S.kasir && S.kasir.rev && Date.now() - (S.kasir.penuh || 0) < 600000 ? S.kasir.rev : '';
      return (S.perangkat ? A.apiD : A.apiU)('kasirData', { rev: rev });
    }).then(function (r) {
      if (pemilik !== tokenKini()) return; // sudah ganti akun
      if (r.sama) { if (S.kasir) { S.kasir.dimuat = Date.now(); simpanKasir(); muatFoto(); } return; }
      /* Kejadian yang belum (atau baru saja) terkirim diterapkan lagi di atas data server */
      var ada = {};
      sebelum.concat(dicatat).filter(kejadianKasir).forEach(function (it) {
        if (ada[it.id]) return; ada[it.id] = true; Core.terapkanKejadian(r, it.ev, it.nama);
      });
      r.dimuat = r.penuh = Date.now(); S.kasir = r; simpanKasir();
      if (S.segar) S.segar();
      muatFoto();
    }).then(function () { sedangMuat = null; }, function (e) { sedangMuat = null; throw e; });
    return sedangMuat;
  }
  /* ================= FOTO PRODUK ================= */
  /* Disimpan di HP (IndexedDB) agar tetap tampil tanpa internet; server hanya dihubungi untuk foto yang berubah */
  var FOTO = {}, fotoDb = null, fotoSiap = null, sedangFoto = false;
  function bukaFoto() {
    if (fotoDb) return fotoDb;
    fotoDb = new Promise(function (ok, gagal) {
      var q = indexedDB.open('binawa-foto', 1);
      q.onupgradeneeded = function () { q.result.createObjectStore('foto', { keyPath: 'id' }); };
      q.onsuccess = function () { ok(q.result); }; q.onerror = function () { fotoDb = null; gagal(q.error); };
    });
    return fotoDb;
  }
  function tulisFoto(daftar, hapus) {
    return bukaFoto().then(function (db) {
      return new Promise(function (ok, gagal) {
        var tx = db.transaction('foto', 'readwrite'), st = tx.objectStore('foto');
        daftar.forEach(function (f) { st.put(f); }); (hapus || []).forEach(function (id) { st.delete(id); });
        tx.oncomplete = ok; tx.onerror = tx.onabort = function () { gagal(tx.error); };
      });
    }).catch(function () { /* memori HP penuh: foto tetap tampil sampai aplikasi ditutup */ });
  }
  function bacaFoto() {
    if (!fotoSiap) fotoSiap = bukaFoto().then(function (db) {
      return new Promise(function (ok, gagal) { var q = db.transaction('foto').objectStore('foto').getAll(); q.onsuccess = function () { ok(q.result); }; q.onerror = function () { gagal(q.error); }; });
    }).then(function (a) { a.forEach(function (f) { if (!FOTO[f.id]) FOTO[f.id] = f; }); if (a.length && S.segar) S.segar(); }, function () { });
    return fotoSiap;
  }
  function muatFoto() {
    if (sedangFoto || !S.kasir || !S.kasir.foto) return;
    sedangFoto = true;
    bacaFoto().then(function () {
      var peta = S.kasir.foto, buang = Object.keys(FOTO).filter(function (id) { return !peta[id]; });
      if (buang.length) { buang.forEach(function (id) { delete FOTO[id]; }); tulisFoto([], buang); }
      var milik = {}; S.kasir.barang.forEach(function (b) { milik['B:' + b.id] = 1; }); S.kasir.layanan.forEach(function (l) { milik['L:' + l.id] = 1; });
      var perlu = Object.keys(peta).filter(function (id) { return milik[id] && (!FOTO[id] || FOTO[id].v !== peta[id]); });
      function lanjut() {
        var ids = perlu.splice(0, 20); if (!ids.length) return null;
        return (S.perangkat ? A.apiD : A.apiU)('fotoBarang', { ids: ids }).then(function (r) {
          var baru = r.foto.filter(function (f) { return fotoSah(f.foto); }).map(function (f) { return { id: f.id, v: peta[f.id], foto: f.foto }; });
          baru.forEach(function (f) { FOTO[f.id] = f; });
          if (S.segar && baru.length) S.segar();
          return tulisFoto(baru).then(lanjut);
        });
      }
      return lanjut();
    }).catch(function () { /* dicoba lagi saat data kasir dimuat berikutnya */ }).then(function () { sedangFoto = false; });
  }
  function fotoSah(f) { return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(f || ''); }
  function fotoProduk(jenis, x) { var id = (jenis === 'layanan' ? 'L:' : 'B:') + x.id, f = FOTO[id]; return f && (!S.kasir.foto || S.kasir.foto[id]) ? f.foto : ''; }
  function gambarProduk(jenis, x) { var f = fotoProduk(jenis, x); return f ? '<img class="foto-produk" src="' + f + '" alt="" draggable="false">' : ik3(gambarBarang(x)); }
  /* Potong tengah jadi persegi lalu kecilkan, supaya muat di satu sel Google Sheets dan ringan di HP */
  function siapkanFoto(file) {
    return new Promise(function (ok, gagal) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onerror = function () { URL.revokeObjectURL(url); gagal({ pesan: 'Foto tidak bisa dibaca. Coba foto lain berformat JPG atau PNG.' }); };
      img.onload = function () {
        var s = Math.min(img.naturalWidth, img.naturalHeight), uk = Math.min(360, s), c = document.createElement('canvas'), g = c.getContext('2d'), hasil, q = .8;
        function lukis() { c.width = c.height = uk; g.fillStyle = '#fff'; g.fillRect(0, 0, uk, uk); g.imageSmoothingQuality = 'high'; g.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, uk, uk); }
        lukis(); hasil = c.toDataURL('image/jpeg', q);
        while (hasil.length > 30000 && (q > .45 || uk > 200)) { if (q > .45) q -= .1; else { uk = Math.round(uk * .8); q = .7; lukis(); } hasil = c.toDataURL('image/jpeg', q); }
        URL.revokeObjectURL(url); ok(hasil);
      };
      img.src = url;
    });
  }
  /* Bagian foto di formulir. keadaan.fotoBaru: undefined = tetap, '' = dihapus, lainnya = foto baru */
  function isianFoto() {
    return '<div class="isian-foto"><div class="bingkai" id="fLihat"></div><div class="aksi">' + (!S.kasir.foto ? '<p class="redup kecil">Foto produk aktif setelah server di Apps Script diperbarui ke versi 2.3.0.</p>' :
      '<label class="tombol kedua kecil">' + ik('kamera') + 'Ambil foto<input type="file" accept="image/*" capture="environment" id="fKamera"></label><label class="tombol garis kecil">' + ik('unggah') + 'Pilih dari galeri<input type="file" accept="image/*" id="fGaleri"></label><button class="tombol garis kecil" id="fHapus" style="color:var(--merah)">' + ik('hapus') + 'Hapus foto</button>') + '</div></div>';
  }
  function pasangIsianFoto(el, jenis, x, keadaan) {
    var lihat = el.querySelector('#fLihat'), hapus = el.querySelector('#fHapus');
    function tampil() {
      var f = keadaan.fotoBaru !== undefined ? keadaan.fotoBaru : x.id ? fotoProduk(jenis, x) : '';
      lihat.innerHTML = f ? '<img class="foto-produk" src="' + f + '" alt="Foto produk">' : ik3(gambarBarang(x));
      if (hapus) hapus.style.display = f ? '' : 'none';
    }
    tampil();
    if (!hapus) return;
    ['#fKamera', '#fGaleri'].forEach(function (s) {
      el.querySelector(s).onchange = function () {
        var i = this, file = i.files[0]; if (!file) return;
        siapkanFoto(file).then(function (f) { keadaan.fotoBaru = f; tampil(); }).catch(galat).then(function () { i.value = ''; });
      };
    });
    hapus.onclick = function () { keadaan.fotoBaru = ''; tampil(); };
  }
  /* Tampilkan data di HP dulu, lalu perbarui diam-diam */
  function siap() {
    if (S.perangkat && !S.unitUser) { go('unitRoster', {}, { akar: true }); return Promise.resolve(false); }
    if (!S.kasir) return muatKasir().then(function () { return !!S.kasir; }, function (e) { if (e && e.offline) e.pesan = 'Data kasir belum ada di HP ini. Sambungkan internet sekali.'; throw e; });
    if (Date.now() - (S.kasir.dimuat || 0) > 60000) muatKasir().catch(function () { });
    return Promise.resolve(true);
  }
  function segarBiasa() { /* gambar ulang bila pengguna tidak sedang mengisi sesuatu */
    var layar = S.layar;
    S.segar = function () {
      var f = document.activeElement;
      if (S.layar === layar && !document.getElementById('latar') && !(f && /INPUT|TEXTAREA|SELECT/.test(f.tagName))) A.render();
    };
  }
  function catat(ev) {
    var u = pelaku();
    if (!u) return Promise.reject({ pesan: 'Masukkan PIN lagi.' });
    ev.id = A.uid(); ev.userId = u.id; ev.waktu = ev.waktu || new Date().toISOString();
    ev.perangkat = S.perangkat ? S.perangkat.nama : 'HP pribadi'; ev.versi = Core.VERSI; ev.pasti = A.waktuPasti();
    var it = { id: ev.id, auth: S.perangkat ? 'dev' : 'user', userId: u.id, nama: u.nama, ev: ev, dibuat: Date.now() };
    dicatat.push(it);
    return A.qTambah(it).then(function () {
      Core.terapkanKejadian(S.kasir, ev, u.nama); simpanKasir();
      A.hitungAntrean(); setTimeout(A.sinkron, 200);
    });
  }
  function galat(e) { toast(e && (e.pesan || e.message) || 'Gagal menyimpan.', true); }
  function hariIni() { return Core.tglKey(new Date()); }
  function notaHari(tempat, tgl) { return S.kasir.nota.filter(function (n) { return n.tempat === tempat && Core.tglKey(n.waktu) === tgl; }); }
  function cariNota(id) { return (S.kasir ? S.kasir.nota : []).concat(S.data.nota || []).filter(function (n) { return n.id === id; })[0]; }
  function tglTeks(k) { return fmtTgl(k + 'T12:00:00+07:00'); }
  function kasnya(tempat, tgl) { return S.kasir.kas.filter(function (k) { return k.tempat === tempat && k.tanggal === tgl; })[0]; }
  function batasStok(b) { return b.stokMin === null || b.stokMin === undefined ? Number(A.setel().stokMinBawaan) : b.stokMin; }
  function menipis(b) { return b.aktif && b.stok !== null && b.stok <= batasStok(b); }

  function toastUrung(pesan, fn) {
    var w = document.getElementById('toast'), el = document.createElement('div');
    el.className = 'toast'; el.style.pointerEvents = 'auto';
    el.innerHTML = ik('hapus') + '<span style="flex:1">' + esc(pesan) + '</span><button class="tombol kecil kuning">Urungkan</button>';
    w.appendChild(el);
    var t = setTimeout(function () { el.remove(); }, 5000);
    el.querySelector('button').onclick = function () { clearTimeout(t); el.remove(); fn(); };
  }

  /* ================= KERANJANG ================= */
  function isiKeranjang() { return S.keranjang[tempatAktif()]; }
  /* Keranjang disimpan per orang, supaya tidak hilang bila aplikasi tertutup, dimuat ulang, atau HP unit kembali ke daftar nama */
  function simpanKeranjang() {
    var u = pelaku(), semua = A.muat('bo_keranjang') || {}; if (!u) return;
    if (S.keranjang.MP.length || S.keranjang.BK.length) semua[u.id] = { isi: S.keranjang, waktu: Date.now() };
    else if (semua[u.id]) delete semua[u.id]; else return;
    A.simpan('bo_keranjang', semua);
  }
  A.pulihkanKeranjang = function () {
    var u = pelaku(), semua = A.muat('bo_keranjang') || {}, k;
    Object.keys(semua).forEach(function (id) { if (Date.now() - semua[id].waktu > (S.perangkat ? 3600000 : 43200000)) delete semua[id]; });
    A.simpan('bo_keranjang', Object.keys(semua).length ? semua : null);
    k = u && semua[u.id]; if (!k) return;
    S.keranjang = { MP: k.isi.MP || [], BK: k.isi.BK || [] };
    if (S.kasir) S.keranjang.MP.forEach(function (b) { var x = b.jenis === 'barang' && S.kasir.barang.filter(function (y) { return y.id === b.refId; })[0]; if (x) b.harga = x.hargaJual; if (b.jenis !== 'lain') hitungBaris(b); });
    toast('Keranjang tadi masih ada.');
  };
  function totalKeranjang(k) { return k.reduce(function (s, i) { return s + i.subtotal; }, 0); }
  function hitungBaris(b) {
    if (b.jenis === 'layanan') {
      var l = S.kasir.layanan.filter(function (x) { return x.id === b.refId; })[0];
      if (l) {
        var h = Core.hargaLayanan(l, b.jumlah); b.harga = h.harga;
        b.diskon = b.diskonNilai ? Core.hitungDiskon(h.subtotal, b.diskonJenis, b.diskonNilai) : 0;
        b.subtotal = h.subtotal - b.diskon; return b;
      }
    }
    b.subtotal = b.harga * b.jumlah; return b;
  }
  function tambah(jenis, asal, jumlah) {
    var k = isiKeranjang(), b = k.filter(function (x) { return x.jenis === jenis && x.refId === asal.id; })[0];
    if (!b) { b = { refId: asal.id, kode: asal.kode, nama: asal.nama, jenis: jenis, unit: asal.unit, harga: jenis === 'barang' ? asal.hargaJual : asal.harga, jumlah: 0 }; k.push(b); }
    b.jumlah += jumlah || 1; hitungBaris(b);
    if (jenis === 'barang' && asal.stok !== null && b.jumlah > asal.stok) toast('Stok ' + asal.nama + ' tercatat tinggal ' + asal.stok + '. Penjualan tetap bisa.', true);
    if (navigator.vibrate) navigator.vibrate(15);
    return b;
  }
  function ubahJumlah(b, jumlah) {
    var k = isiKeranjang();
    if (jumlah > 0) { b.jumlah = Math.min(100000, Math.floor(jumlah)); hitungBaris(b); return; }
    var i = k.indexOf(b); if (i < 0) return;
    k.splice(i, 1);
    toastUrung(b.nama + ' dihapus', function () { k.splice(Math.min(i, k.length), 0, b); if (S.segar) S.segar(); });
  }

  /* ================= LAYAR KASIR ================= */
  LAYAR.kasir = function (p) {
    if (p.tempat) S.tempat = p.tempat;
    return siap().then(function (ok) {
      if (!ok) return null;
      var t = tempatAktif(), bk = t === 'BK';
      if (!t) return { judul: 'Kasir', nav: 'kasir', html: '<div class="kartu kosong">' + ik3('struk') + '<div>Anda belum punya unit kasir. Hubungi manajer.</div></div>' };
      var saring = S.data.saring || '', kas = kasnya(t, hariIni());
      var lupa = S.kasir.kas.filter(function (k) { return k.tempat === t && k.status === 'buka' && k.tanggal < hariIni(); });
      var antre = notaHari(t, hariIni()).filter(function (n) { return n.status !== 'batal' && !n.antreanSelesai; }).length;
      var kategori = [];
      if (!bk) {
        S.kasir.barang.forEach(function (b) { if (b.aktif && b.jenis !== 'bahan' && b.unit !== 'MERCH' && b.kategori && kategori.indexOf(b.kategori) < 0) kategori.push(b.kategori); });
        kategori.sort();
        kategori = [['', 'Utama'], ['@PRINT', 'Printing']].concat(kategori.map(function (k) { return [k, k]; }));
        if (S.kasir.barang.some(function (b) { return b.aktif && b.unit === 'MERCH'; })) kategori.push(['@MERCH', 'Merch']);
      }
      return {
        judul: 'Kasir ' + (bk ? 'Bakaran' : 'Mart'), nav: 'kasir', kelas: 'kasir',
        html: chipTempat(false, t, function (x) { S.tempat = x; S.data.saring = ''; go('kasir', {}, { ganti: true }); }) +
          '<div class="pintas-kasir">' +
          (bk ? '<button ' + act('kAntre', function () { go('antrean'); }) + '>' + ik3('daftar') + 'Antrean' + (antre ? '<b>' + antre + '</b>' : '') + '</button>' : '') +
          '<button ' + act('kRiwayat', function () { go('riwayatNota'); }) + '>' + ik3('struk') + 'Riwayat</button>' +
          '<button class="' + (kas && !lupa.length ? '' : 'perlu') + '" ' + act('kKas', function () { go('kasHarian', { tempat: t }); }) + '>' + ik3('dompet') + (!kas ? 'Buka kas' : kas.status === 'tutup' ? 'Kas tutup' : bk ? 'Kas' : 'Kas harian') + '</button></div>' +
          (lupa.length ? '<div class="pita-demo" style="margin:0 0 8px">' + ik('awas') + '<span>Kas ' + tglTeks(lupa[0].tanggal) + ' belum ditutup.</span></div>' : '') +
          (bk ? '' : '<div class="cari-kasir">' + kotakCari('cariBarang', 'Cari nama, kode, atau scan') + '<button class="tombol kedua" id="bukaKamera" aria-label="Scan dengan kamera">' + ik('scan') + '</button></div>' +
            '<div class="chips" id="chipKat">' + kategori.map(function (k) { return '<button class="chip ' + (saring === k[0] ? 'aktif' : '') + '" data-kat="' + esc(k[0]) + '">' + esc(k[1]) + '</button>'; }).join('') + '</div>') +
          '<div id="etalase"></div>' +
          '<button class="tombol garis penuh" style="margin-top:12px" ' + act('kLain', formLain) + '>' + ik('plus') + (bk ? 'Menu lain (harga manual)' : 'Barang/layanan lain (harga manual)') + '</button>' +
          (manajer() ? '<div class="grid2" style="margin-top:10px"><button class="tombol kedua" ' + act('kBaru', function () { if (bk) formLayanan(null, 'BAKAR'); else formBarang(null); }) + '>' + ik('plus') + (bk ? 'Menu baru' : 'Barang baru') + '</button><button class="tombol garis" ' + act('kHarga', function () { go('barang'); }) + '>' + ik('edit') + 'Ubah harga</button></div>' : '') + '<div style="height:76px"></div><div id="bilahBayar"></div>',
        setelah: function () { pasangKasirLayar(t); }
      };
    });
  };

  /* Ikon dipilih dari nama (Bakaran, Printing) atau kategori (barang) */
  var GAMBAR = {
    BAKAR: [[/mie/, 'mie'], [/sosis/, 'sosis'], [/keju/, 'keju'], [/dumpling|pangsit/, 'pangsit'], [/coin/, 'kukis'], [/nugget|ayam/, 'nugget'], [/cireng|basreng/, 'sate'], [/patrick/, 'bintang'], [/bintang/, 'bintang'], [/burger/, 'burger'], [/scal+op|kerang/, 'scalop'], [/sotong|cumi/, 'sate'], [/./, 'otak']],
    PRINT: [[/foto/, 'foto'], [/jilid/, 'jilid'], [/mika|laminasi/, 'mika'], [/full/, 'lukisan'], [/warna/, 'palet'], [/buffalo/, 'bufalo'], [/print|copy/, 'printer'], [/./, 'kertas']],
    MART: [[/alat tulis/, 'pensil'], [/buku/, 'kitab'], [/kertas/, 'kertas'], [/kemasan/, 'tas'], [/bumbu/, 'garam'], [/mie/, 'mie'], [/minuman/, 'minuman'], [/mandi/, 'sabun'], [/tisu/, 'tisu'], [/beku/, 'beku'], [/jajan/, 'permen'], [/./, 'kotak']],
    MERCH: [[/./, 'kaos']]
  };
  function gambarBarang(x) {
    var teks = String(x.unit === 'MART' ? (/^buku/i.test(x.nama) ? 'buku' : x.kategori) || '-' : x.nama).toLowerCase();
    return (GAMBAR[x.unit] || GAMBAR.MART).filter(function (g) { return g[0].test(teks); })[0][1];
  }
  function ubin(jenis, x) {
    var k = isiKeranjang().filter(function (b) { return b.jenis === jenis && b.refId === x.id; })[0], kunci = jenis + ':' + esc(x.id);
    var info = jenis === 'barang' ? (x.stok === null ? '' : '<span class="' + (menipis(x) ? 'merah' : '') + '">stok ' + x.stok + '</span>') : x.unit === 'PRINT' ? '/' + esc(x.satuan) : '';
    return '<div class="ubin u-' + x.unit + (k ? ' ada' : '') + '"><button class="ubin-utama" data-tambah="' + kunci + '"><span class="alas' + (fotoProduk(jenis, x) ? ' berfoto' : '') + '">' + gambarProduk(jenis, x) + '</span><span class="nm">' + esc(x.nama) + '</span><span class="hg angka">' + rp(jenis === 'barang' ? x.hargaJual : x.harga) + ' <small>' + info + '</small></span></button>' +
      (k ? '<div class="langkah"><button data-kurang="' + kunci + '" aria-label="Kurangi ' + esc(x.nama) + '">' + ik('minus') + '</button><b class="angka">' + k.jumlah + '</b><button data-lagi="' + kunci + '" aria-label="Tambah ' + esc(x.nama) + '">' + ik('plus') + '</button></div>' : '') + '</div>';
  }
  function cocok(b, q) {
    var teks = (b.nama + ' ' + b.kode + ' ' + (b.barcode || '') + ' ' + (b.kategori || '')).toLowerCase();
    return q.split(/\s+/).every(function (w) { return teks.indexOf(w) >= 0; });
  }
  function pasangKasirLayar(t) {
    var bk = t === 'BK', input = document.getElementById('cariBarang'), etalase = document.getElementById('etalase');
    var barang = function () { return S.kasir.barang.filter(function (b) { return b.aktif && b.jenis !== 'bahan'; }); };
    var layanan = function () { return S.kasir.layanan.filter(function (l) { return l.aktif && l.unit === (bk ? 'BAKAR' : 'PRINT'); }); };
    var grid = function (judul, isi) { return isi.length ? (judul ? '<div class="judul-bagian">' + judul + '</div>' : '') + '<div class="etalase">' + isi.join('') + '</div>' : ''; };
    var kosong = function (teks) { return '<div class="kartu kosong">' + ik3('cari') + '<div>' + teks + '</div></div>'; };
    function gambar() {
      if (!document.body.contains(etalase)) return;
      var q = input ? input.value.trim().toLowerCase() : '', saring = S.data.saring || '', html;
      var ubL = function (l) { return ubin('layanan', l); }, ubB = function (b) { return ubin('barang', b); };
      var urut = function (a, b) { return b.laku - a.laku || a.nama.localeCompare(b.nama); };
      if (bk) html = grid('', layanan().map(ubL)) || kosong('Menu Bakaran belum diisi manajer.');
      else if (q) {
        var tepat = Core.cariKode(barang(), q), hb = tepat.length ? tepat : barang().filter(function (b) { return cocok(b, q); }).sort(urut);
        html = grid('', layanan().filter(function (l) { return cocok(l, q); }).map(ubL).concat(hb.slice(0, 60).map(ubB))) || kosong('Tidak ditemukan. Pakai tombol harga manual di bawah, lalu minta manajer mendaftarkan barangnya.');
      } else if (saring === '@PRINT') html = grid('', layanan().map(ubL));
      else if (saring === '@MERCH') html = grid('', barang().filter(function (b) { return b.unit === 'MERCH'; }).map(ubB));
      else if (saring) html = grid('', barang().filter(function (b) { return b.kategori === saring && b.unit !== 'MERCH'; }).sort(urut).map(ubB));
      else html = grid('Printing', layanan().slice(0, 6).map(ubL)) + grid('Paling sering dibeli', barang().sort(urut).slice(0, 24).map(ubB));
      etalase.innerHTML = html;
      bilah();
    }
    function bilah() {
      var k = isiKeranjang(), n = k.reduce(function (s, i) { return s + i.jumlah; }, 0), el = document.getElementById('bilahBayar');
      el.innerHTML = k.length ? '<div class="bilah-bayar"><button id="bukaKeranjang">' + ik3('keranjang') + '<span class="angka">' + n + ' item</span><b class="angka">' + rp(totalKeranjang(k)) + '</b><span class="lanjut">Bayar ' + ik('kanan') + '</span></button></div>' : '';
      simpanKeranjang();
      if (k.length) el.querySelector('#bukaKeranjang').onclick = function () { lembarKeranjang(gambar); };
    }
    function asal(kunci) {
      var i = kunci.indexOf(':'), jenis = kunci.slice(0, i), id = kunci.slice(i + 1);
      var x = (jenis === 'barang' ? S.kasir.barang : S.kasir.layanan).filter(function (b) { return b.id === id; })[0];
      return { jenis: jenis, x: x, baris: isiKeranjang().filter(function (b) { return b.jenis === jenis && b.refId === id; })[0] };
    }
    etalase.onclick = function (e) {
      var el = e.target.closest('[data-tambah],[data-kurang],[data-lagi]'); if (!el) return;
      var a = asal(el.getAttribute('data-tambah') || el.getAttribute('data-kurang') || el.getAttribute('data-lagi')); if (!a.x) return;
      if (el.hasAttribute('data-kurang')) { if (a.baris) ubahJumlah(a.baris, a.baris.jumlah - 1); }
      else if (el.hasAttribute('data-tambah') && a.x.unit === 'PRINT') return lembarJumlah(a.x, a.baris, gambar);
      else tambah(a.jenis, a.x, 1);
      gambar();
    };
    /* Kode dari scanner, kamera, atau ketikan + Enter */
    function pindai(kode) {
      var c = Core.cariKode(barang(), kode);
      if (!c.length) {
        var l = layanan().filter(function (x) { return Core.normBarcode(x.kode) === Core.normBarcode(kode); })[0];
        if (!l) return false;
        lembarJumlah(l, asal('layanan:' + l.id).baris, gambar); return true;
      }
      if (c.length > 1) {
        lembar('<h3>Pilih barang</h3><div class="etalase">' + c.map(function (b) { return ubin('barang', b); }).join('') + '</div>', function (el) {
          el.onclick = function (e) { var x = e.target.closest('[data-tambah]'); if (x) { tambah('barang', asal(x.getAttribute('data-tambah')).x, 1); A.tutupLembar(); gambar(); } };
        });
        return true;
      }
      tambah('barang', c[0], 1); toast(c[0].nama + ' · ' + rp(c[0].hargaJual)); gambar(); return true;
    }
    if (input) {
      input.oninput = gambar;
      input.onkeydown = function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        var v = input.value.trim(); if (!v) return;
        if (pindai(v)) { input.value = ''; gambar(); }
        else if (/^\d{6,}$/.test(v)) { toast('Barcode ' + v + ' belum terdaftar.', true); input.select(); }
      };
      document.getElementById('bukaKamera').onclick = function () { pindaiKamera(function (kode) { if (!pindai(kode)) toast('Barcode ' + kode + ' belum terdaftar.', true); }, true); };
      document.getElementById('chipKat').onclick = function (e) {
        var b = e.target.closest('[data-kat]'); if (!b) return;
        S.data.saring = b.getAttribute('data-kat'); input.value = '';
        this.querySelectorAll('.chip').forEach(function (c) { c.classList.toggle('aktif', c === b); });
        gambar();
      };
    }
    scanFn = input ? pindai : null; buf = '';
    S.segar = gambar;
    gambar();
  }

  /* Scanner USB/Bluetooth mengetik sangat cepat lalu Enter; ditangkap walau kotak cari tidak dipilih */
  var scanFn = null, buf = '', bufT = 0;
  document.addEventListener('keydown', function (e) {
    if (S.layar !== 'kasir' || !scanFn || document.getElementById('latar') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    var now = Date.now(); if (now - bufT > 120) buf = ''; bufT = now;
    if (e.key === 'Enter') { if (buf.length >= 4) { e.preventDefault(); if (!scanFn(buf)) toast('Barcode ' + buf + ' belum terdaftar.', true); } buf = ''; }
    else if (e.key.length === 1) buf += e.key;
  });

  /* Pembaca bawaan Chrome Android dipakai bila ada; selain itu (iPhone, laptop, HP lama) memakai pustaka ZXing */
  function buatPembaca(qr) {
    var FORMAT = qr ? ['qr_code'] : ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39'];
    var zxing = function () {
      return A.muatPustaka('zxing').then(function () {
        var Z = window.ZXing, h = new Map(), F = Z.BarcodeFormat, baca = new Z.MultiFormatReader(), kv = document.createElement('canvas'), putaran = 0;
        h.set(Z.DecodeHintType.POSSIBLE_FORMATS, qr ? [F.QR_CODE] : [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39]); h.set(Z.DecodeHintType.TRY_HARDER, true);
        baca.setHints(h);
        return function (vid) {
          if (!vid.videoWidth) return Promise.resolve('');
          /* Bergantian: bagian tengah (barcode kecil) dan gambar penuh */
          var tengah = putaran++ % 2 === 0, w = vid.videoWidth * (tengah ? .7 : 1), t = vid.videoHeight * (tengah ? .5 : 1), sk = Math.min(1, 1000 / w);
          kv.width = Math.round(w * sk); kv.height = Math.round(t * sk);
          kv.getContext('2d').drawImage(vid, (vid.videoWidth - w) / 2, (vid.videoHeight - t) / 2, w, t, 0, 0, kv.width, kv.height);
          try { return Promise.resolve(baca.decodeWithState(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(kv)))).getText()); } catch (e) { return Promise.resolve(''); }
        };
      });
    };
    if (!('BarcodeDetector' in window)) return zxing();
    return Promise.resolve().then(function () { return window.BarcodeDetector.getSupportedFormats(); }).then(function (ada) {
      var f = FORMAT.filter(function (x) { return ada.indexOf(x) >= 0; });
      if (f.indexOf(FORMAT[0]) < 0) return zxing();
      var det = new window.BarcodeDetector({ formats: f }), cadangan = null;
      return function (vid) {
        if (cadangan) return cadangan.then(function (z) { return z(vid); });
        if (vid.readyState < 2) return Promise.resolve('');
        return det.detect(vid).then(function (r) { return r[0] ? r[0].rawValue : ''; }, function () { cadangan = zxing(); return ''; });
      };
    }).catch(zxing);
  }
  function pindaiKamera(hasil, terus, qr) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return toast('Peramban ini tidak bisa membuka kamera. Buka aplikasi lewat Chrome, atau ketik kodenya.', true);
    var aliran, jalan = true, akhir = '', waktuAkhir = 0, vid, info;
    lembar('<h3>Arahkan ke ' + (qr ? 'QRIS' : 'barcode') + '</h3><video id="vidScan" playsinline muted autoplay></video><p class="redup kecil" id="infoScan" style="text-align:center">Membuka kamera…</p><button class="tombol garis penuh" id="tutupScan">Selesai</button>', function (el) { vid = el.querySelector('#vidScan'); info = el.querySelector('#infoScan'); el.querySelector('#tutupScan').onclick = berhenti; });
    function berhenti() { jalan = false; if (aliran) aliran.getTracks().forEach(function (t) { t.stop(); }); if (document.body.contains(vid)) A.tutupLembar(); }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } }).then(function (s) {
      aliran = s; if (!jalan || !document.body.contains(vid)) return berhenti();
      vid.srcObject = s; var main = vid.play(); if (main && main.catch) main.catch(function () { });
      return buatPembaca(qr).then(function (baca) {
        info.textContent = qr ? 'Pastikan seluruh kotak QRIS terlihat.' : 'Jarak sekitar 15 cm, barcode mendatar dan terang.';
        (function cek() {
          if (!jalan) return;
          if (!document.body.contains(vid)) return berhenti();
          baca(vid).then(function (kode) {
            if (jalan && kode && (kode !== akhir || Date.now() - waktuAkhir > 2000)) { akhir = kode; waktuAkhir = Date.now(); if (navigator.vibrate) navigator.vibrate(60); if (!terus) berhenti(); hasil(kode); }
          }).catch(function () { }).then(function () { if (jalan) setTimeout(cek, 150); });
        })();
      }, function () { berhenti(); toast('Pembaca barcode belum termuat. Sambungkan internet, lalu coba lagi.', true); });
    }).catch(function (e) {
      berhenti();
      toast(e && e.name === 'NotAllowedError' ? 'Izin kamera ditolak. Ketuk ikon gembok di samping alamat, lalu izinkan Kamera.' : e && e.name === 'NotFoundError' ? 'Perangkat ini tidak punya kamera.' : 'Kamera tidak bisa dibuka. Tutup aplikasi lain yang memakai kamera, lalu coba lagi.', true);
    });
  }

  function lembarJumlah(l, baris, selesai) {
    var tk = Core.bacaTingkat(l.tingkat);
    lembar('<h3>' + esc(l.nama) + '</h3><div class="redup kecil">' + rp(l.harga) + ' per ' + esc(l.satuan) + (l.hargaMin > l.harga ? ' · minimal ' + rp(l.hargaMin) : '') + tk.map(function (t) { return ' · mulai ' + t.min + ': ' + rp(t.harga); }).join('') + '</div>' +
      '<div class="medan"><label>Jumlah ' + esc(l.satuan) + '</label><input class="input angka besar" id="jml" inputmode="numeric" value="' + (baris ? baris.jumlah : '') + '" placeholder="0"></div>' +
      '<div class="chips">' + [1, 2, 5, 10, 20, 50].map(function (n) { return '<button class="chip" data-n="' + n + '">' + n + '</button>'; }).join('') + '</div>' +
      (l.unit !== 'PRINT' ? '' : '<details class="kartu diskon" ' + (baris && baris.diskonNilai ? 'open' : '') + '><summary class="tebal">Diskon job besar</summary><div class="baris" style="margin-top:10px"><div class="dua-pilih" id="dJenis"><button data-d="persen">%</button><button data-d="rupiah">Rp</button></div><input class="input angka" id="dNilai" inputmode="numeric" placeholder="0" aria-label="Besar diskon"></div><div class="redup kecil" id="dInfo" style="margin-top:8px"></div></details>') +
      '<div class="baris antara" style="margin:12px 4px"><span class="redup">Jumlah harga</span><b class="angka" id="hrg" style="font-size:22px">Rp 0</b></div>' +
      '<button class="tombol penuh besar" id="okJml">' + ik('cek') + (baris ? 'Ubah' : 'Masukkan') + '</button>', function (el) {
      var i = el.querySelector('#jml'), n = function () { return angka(i.value); };
      var dn = el.querySelector('#dNilai'), dj = el.querySelector('#dJenis'), jenis = baris && baris.diskonJenis || 'persen', maks = manajer() ? 100 : Number(A.setel().diskonMaksPersen);
      if (dn && baris && baris.diskonNilai) dn.value = formatRibuan(baris.diskonNilai);
      var normal = function () { return n() > 0 ? Core.hargaLayanan(l, n()).subtotal : 0; };
      var diskon = function () { return dn ? Core.hitungDiskon(normal(), jenis, angka(dn.value)) : 0; };
      var lebih = function () { return diskon() > normal() * maks / 100 || (dn && (jenis === 'persen' ? angka(dn.value) > 100 : angka(dn.value) > normal())); };
      var segar = function () {
        el.querySelector('#hrg').textContent = rp(normal() - diskon());
        if (!dn) return;
        dj.querySelectorAll('[data-d]').forEach(function (b) { b.classList.toggle('aktif', b.getAttribute('data-d') === jenis); });
        el.querySelector('#dInfo').innerHTML = !diskon() ? 'Isi persen atau potongan rupiah untuk seluruh pesanan ini.' : lebih() ? '<span style="color:var(--merah)">' + (maks < 100 ? 'Batas diskon untuk pegawai ' + maks + '%. Minta manajer bila perlu lebih besar.' : 'Diskon melebihi harga.') + '</span>' : 'Harga normal ' + rp(normal()) + ', diskon ' + rp(diskon());
      };
      if (dn) {
        dn.oninput = function () { dn.value = formatRibuan(dn.value.replace('-', '')); segar(); };
        dj.onclick = function (e) { var b = e.target.closest('[data-d]'); if (b) { jenis = b.getAttribute('data-d'); segar(); } };
      }
      i.oninput = function () { i.value = i.value.replace(/\D/g, '').slice(0, 5); segar(); };
      el.querySelector('.chips').onclick = function (e) { var b = e.target.closest('[data-n]'); if (b) { i.value = b.getAttribute('data-n'); segar(); } };
      var ok = function () {
        if (!(n() > 0)) return toast('Isi jumlahnya dulu.', true);
        if (lebih()) return toast('Diskon terlalu besar.', true);
        var b = baris || tambah('layanan', l, n());
        b.diskonJenis = jenis; b.diskonNilai = dn ? angka(dn.value) : 0; ubahJumlah(b, n());
        A.tutupLembar(); selesai();
      };
      el.querySelector('#okJml').onclick = ok; i.onkeydown = function (e) { if (e.key === 'Enter') ok(); };
      segar(); i.focus(); i.select();
    });
  }
  function formLain() {
    var unit = Core.UNIT_TEMPAT[tempatAktif()], pilih = unit[0];
    lembar('<h3>Harga manual</h3><p class="redup kecil">Untuk barang atau layanan yang belum terdaftar. Nota ditandai agar manajer bisa mendaftarkannya.</p>' +
      (unit.length > 1 ? '<div class="chips" id="lUnit">' + unit.map(function (u) { return '<button class="chip ' + (u === pilih ? 'aktif' : '') + '" data-u="' + u + '">' + NAMA_UNIT[u] + '</button>'; }).join('') + '</div>' : '') +
      '<div class="medan"><label>Nama</label><input class="input" id="lNama" placeholder="mis. Laminasi F4"></div><div class="grid2"><div class="medan"><label>Harga satuan</label><div class="input-rp"><input class="input angka" id="lHarga" inputmode="numeric" placeholder="0"></div></div><div class="medan"><label>Jumlah</label><input class="input angka" id="lJml" inputmode="numeric" value="1"></div></div>' +
      '<button class="tombol penuh" id="lOk">' + ik('plus') + 'Masukkan ke keranjang</button>', function (el) {
      var c = el.querySelector('#lUnit'), h = el.querySelector('#lHarga');
      if (c) c.onclick = function (e) { var b = e.target.closest('[data-u]'); if (!b) return; pilih = b.getAttribute('data-u'); c.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('aktif', x === b); }); };
      h.oninput = function () { h.value = formatRibuan(h.value.replace('-', '')); };
      el.querySelector('#lOk').onclick = function () {
        var nama = el.querySelector('#lNama').value.trim(), harga = angka(h.value), jml = angka(el.querySelector('#lJml').value);
        if (nama.length < 2 || !(harga > 0) || !(jml > 0)) return toast('Isi nama, harga, dan jumlah.', true);
        isiKeranjang().push({ refId: 'lain' + A.uid(), kode: '', nama: nama, jenis: 'lain', unit: pilih, harga: harga, jumlah: jml, subtotal: harga * jml });
        A.tutupLembar(); if (S.segar) S.segar();
      };
    });
  }

  function lembarKeranjang(selesai) {
    var k = isiKeranjang();
    lembar('<div class="baris antara"><h3>Keranjang</h3><button class="tombol kecil garis" id="kosongkan">' + ik('hapus') + 'Kosongkan</button></div><div class="kartu rapat" id="isiK"></div><div class="baris antara" style="margin:14px 4px"><span class="redup tebal">Total</span><b class="total-besar angka" id="totK"></b></div><button class="tombol penuh besar" id="keBayar">Pilih cara bayar</button>', function (el) {
      function gambar() {
        if (!k.length) { A.tutupLembar(); return; }
        el.querySelector('#totK').textContent = rp(totalKeranjang(k));
        el.querySelector('#isiK').innerHTML = k.map(function (b, i) {
          return '<div class="item"><div class="isi"><div class="t1 lipat">' + esc(b.nama) + '</div><div class="t2 angka">' + rp(b.harga) + ' · <b>' + rp(b.subtotal) + '</b>' + (b.diskon ? ' · diskon ' + rp(b.diskon) : '') + '</div></div><div class="langkah"><button data-k="' + i + '" aria-label="Kurangi">' + ik('minus') + '</button><input class="angka" inputmode="numeric" data-j="' + i + '" value="' + b.jumlah + '" aria-label="Jumlah"><button data-t="' + i + '" aria-label="Tambah">' + ik('plus') + '</button></div></div>';
        }).join('');
      }
      gambar();
      el.querySelector('#isiK').onclick = function (e) {
        var a = e.target.closest('[data-k]'), t = e.target.closest('[data-t]'); if (!a && !t) return;
        var b = k[Number((a || t).getAttribute(a ? 'data-k' : 'data-t'))]; ubahJumlah(b, b.jumlah + (a ? -1 : 1)); gambar(); selesai();
      };
      el.querySelector('#isiK').onchange = function (e) { var i = e.target.getAttribute('data-j'); if (i !== null) { ubahJumlah(k[Number(i)], angka(e.target.value)); gambar(); selesai(); } };
      el.querySelector('#kosongkan').onclick = function () {
        var lama = k.splice(0, k.length); A.tutupLembar(); selesai();
        toastUrung('Keranjang dikosongkan', function () { lama.forEach(function (b) { k.push(b); }); selesai(); });
      };
      el.querySelector('#keBayar').onclick = lembarBayar;
    });
  }

  function pecahanUang(total) {
    var h = [];
    [1000, 2000, 5000, 10000, 20000, 50000, 100000].forEach(function (p) { var v = Math.ceil(total / p) * p; if (v > total && h.indexOf(v) < 0) h.push(v); });
    return h.sort(function (a, b) { return a - b; }).slice(0, 5);
  }
  function namaBon() {
    var ada = {}; S.kasir.nota.forEach(function (n) { if (n.metode === 'Belum' && n.namaPembeli) ada[Core.kunciNama(n.namaPembeli)] = n.namaPembeli; });
    return Object.keys(ada).sort().map(function (k) { return ada[k]; });
  }
  /* Kode QRIS BINAWA berisi nominal; bila aplikasi bank pembeli menolak, bisa beralih ke kode biasa */
  function gambarQris(wadah, total) {
    var isi = A.setel().qrisIsi, tag = Core.bacaQris(isi), nominal = true;
    if (!tag) { wadah.innerHTML = '<div class="kartu"><div class="status-baris">' + ik('info') + '<span>Minta pembeli scan QRIS BINAWA yang tercetak, sebesar <b>' + rp(total) + '</b>.</span></div></div>'; return; }
    var nama = (tag.filter(function (x) { return x[0] === '59'; })[0] || ['', ''])[1];
    function tampil(svg) {
      wadah.innerHTML = '<div class="qris"><div class="kode">' + svg + '</div><b>' + esc(nama.toUpperCase()) + '</b><div class="nominal angka">' + rp(total) + '</div><small>' +
        (A.demo ? 'Mode demo, jangan dibayar.' : nominal ? 'Nominal terisi otomatis saat di-scan.' : 'Pembeli mengetik sendiri nominalnya.') + '</small></div>' +
        '<p class="redup kecil" style="text-align:center;margin:10px 4px 4px">Cek dulu uangnya masuk di aplikasi GoPay Merchant, baru tekan tombol di bawah.</p>' +
        '<button class="tombol garis penuh kecil" id="gantiQris">' + (nominal ? 'Kode ditolak? Pakai QRIS tanpa nominal' : 'Kembali ke QRIS dengan nominal') + '</button>';
      wadah.querySelector('#gantiQris').onclick = function () { nominal = !nominal; buat(); };
    }
    function buat() {
      A.muatPustaka('qrcode').then(function () {
        if (!document.body.contains(wadah)) return;
        var q = window.qrcode(0, 'M'); q.addData(nominal ? Core.qrisNominal(isi, total) : isi); q.make();
        tampil(q.createSvgTag({ cellSize: 4, margin: 12, scalable: true }));
      }).catch(function () { wadah.innerHTML = '<div class="kartu">Kode QRIS belum termuat. Pakai QRIS yang tercetak, sebesar <b>' + rp(total) + '</b>.</div>'; });
    }
    wadah.innerHTML = '<div class="muat" style="min-height:120px"><div class="putar"></div></div>';
    buat();
  }
  function lembarBayar() {
    var t = tempatAktif(), k = isiKeranjang(), total = totalKeranjang(k), metode = 'Tunai', kirim = false;
    lembar('<div class="redup kecil" style="text-align:center">Total bayar</div><div class="total-besar angka" style="text-align:center;font-size:38px">' + rp(total) + '</div>' +
      '<div class="pilih-metode" id="mBayar">' + [['Tunai', 'tunai', 'Tunai'], ['QRIS', 'qris', 'QRIS'], ['Belum', 'buku', 'Belum bayar']].map(function (m) { return '<button data-m="' + m[0] + '">' + ik3(m[1]) + m[2] + '</button>'; }).join('') + '</div><div id="isiBayar"></div>' +
      '<button class="tombol penuh besar" id="okBayar" style="margin-top:12px"></button>', function (el) {
      var isi = el.querySelector('#isiBayar'), ok = el.querySelector('#okBayar'), diterima = 0;
      function gambar() {
        el.querySelectorAll('[data-m]').forEach(function (b) { b.classList.toggle('aktif', b.getAttribute('data-m') === metode); });
        ok.disabled = false; diterima = 0;
        if (metode === 'Tunai') {
          isi.innerHTML = '<div class="medan"><label>Uang diterima</label><div class="input-rp"><input class="input angka besar" id="uang" inputmode="numeric" placeholder="Uang pas"></div></div><div class="chips"><button class="chip" data-v="' + total + '">Uang pas</button>' + pecahanUang(total).map(function (v) { return '<button class="chip angka" data-v="' + v + '">' + formatRibuan(v) + '</button>'; }).join('') + '</div><div class="kembalian"><span>Kembalian</span><b class="angka" id="kembali">Rp 0</b></div>';
          var u = isi.querySelector('#uang');
          var hitung = function () { diterima = angka(u.value); var s = diterima - total, kb = isi.querySelector('#kembali'); kb.textContent = !diterima ? 'Rp 0' : s < 0 ? 'Kurang ' + rp(-s) : rp(s); kb.style.color = diterima && s < 0 ? 'var(--merah)' : ''; ok.disabled = !!diterima && s < 0; };
          u.oninput = function () { u.value = formatRibuan(u.value.replace('-', '')); hitung(); };
          isi.querySelector('.chips').onclick = function (e) { var b = e.target.closest('[data-v]'); if (b) { u.value = formatRibuan(b.getAttribute('data-v')); hitung(); } };
          ok.innerHTML = ik('cek') + 'Selesai, uang diterima';
        } else if (metode === 'QRIS') {
          isi.innerHTML = '<div id="qrisBayar"></div>'; gambarQris(isi.firstChild, total);
          ok.innerHTML = ik('cek') + 'Uang QRIS sudah masuk';
        } else {
          isi.innerHTML = '<div class="medan"><label>Nama pembeli (wajib)</label><input class="input" id="nmBon" list="dNama" autocomplete="off" placeholder="mis. Diza kelas 4"><datalist id="dNama">' + namaBon().map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist></div><div class="medan"><label>Nomor WhatsApp (boleh kosong)</label><input class="input angka" id="hpBon" inputmode="tel" placeholder="08…"></div>';
          ok.innerHTML = ik('buku') + 'Catat sebagai bon';
        }
      }
      gambar();
      el.querySelector('#mBayar').onclick = function (e) { var b = e.target.closest('[data-m]'); if (b) { metode = b.getAttribute('data-m'); gambar(); } };
      ok.onclick = function () {
        if (kirim) return;
        var nama = '', hp = '';
        if (metode === 'Belum') { nama = isi.querySelector('#nmBon').value.trim().replace(/\s+/g, ' '); hp = isi.querySelector('#hpBon').value.trim(); if (nama.length < 2) return toast('Tulis nama pembeli.', true); }
        kirim = true; ok.disabled = true;
        var id = A.uid(), now = new Date().toISOString(), byr = metode === 'Tunai' ? diterima || total : 0;
        var nota = {
          id: id, nomor: Core.nomorNota(t, now, id), waktu: now, tempat: t, antrean: t === 'BK' ? antreanBerikut() : '', metode: metode, namaPembeli: nama, hpPembeli: hp,
          total: total, bayar: byr, kembali: metode === 'Tunai' ? byr - total : 0,
          items: k.map(function (b) { return { refId: b.jenis === 'lain' ? '' : b.refId, kode: b.kode, nama: b.nama, jenis: b.jenis, unit: b.unit, jumlah: b.jumlah, harga: b.harga, subtotal: b.subtotal, diskon: b.diskon || 0 }; })
        };
        catat({ tipe: 'jual', nota: nota, waktu: now }).then(function () {
          S.keranjang[t] = []; simpanKeranjang(); A.tutupLembar(); go('notaSukses', { id: id });
        }).catch(function (e) { kirim = false; ok.disabled = false; galat(e); });
      };
    });
  }
  function antreanBerikut() { return Core.antreanBerikut(notaHari('BK', hariIni()), S.kasir.deret); }

  LAYAR.notaSukses = function (p) {
    var n = cariNota(p.id); if (!n) { go('kasir', {}, { akar: true }); return null; }
    return {
      judul: '', nav: 'kasir',
      html: '<div class="sukses" style="padding-top:8px">' + (n.tempat === 'BK' ? '<div class="redup tebal">Nomor antrean</div><div class="nomor-antrean angka">' + n.antrean + '</div>' : ik3(n.metode === 'Belum' ? 'buku' : 'cek', 'besar')) +
        '<h2>' + (n.metode === 'Belum' ? 'Bon ' + esc(n.namaPembeli) + ' tercatat' : 'Transaksi tersimpan') + '</h2><div class="total-besar angka">' + rp(n.total) + '</div>' +
        (n.metode === 'Tunai' ? '<div class="kembalian" style="max-width:320px;margin:12px auto"><span>Kembalian</span><b class="angka">' + rp(n.kembali) + '</b></div>' : '<div style="margin:10px">' + lblMetode(n) + '</div>') +
        '<div class="kartu rapat" style="text-align:left">' + n.items.map(function (i) { return '<div class="item"><div class="isi"><div class="t1 lipat">' + i.jumlah + '× ' + esc(i.nama) + '</div></div><b class="angka">' + rp(i.subtotal) + '</b></div>'; }).join('') + '</div>' +
        '<button class="tombol penuh besar" ' + act('nBaru', function () { go('kasir', {}, { akar: true }); }) + '>' + ik('plus') + 'Transaksi baru</button><button class="tombol kedua penuh" style="margin-top:10px" ' + act('nStruk', function () { lembarStruk(n); }) + '>' + ik('kirim') + 'Kirim struk WA</button>' +
        (A.onlineSekarang() ? '' : '<p class="redup kecil">Tersimpan di HP. Terkirim otomatis saat ada internet.</p>') + '</div>'
    };
  };

  /* ================= STRUK ================= */
  function barisStruk(n) {
    var set = A.setel(), g = [];
    g.push(['judul', n.tempat === 'BK' ? set.strukKepalaBakaran : set.strukKepala]);
    g.push(['kecil', n.nomor + ' · ' + fmtTgl(n.waktu) + ' ' + fmtJam(n.waktu)]); g.push(['kecil', 'Kasir: ' + n.kasirNama]);
    if (n.antrean) g.push(['besar', 'Antrean ' + n.antrean]);
    g.push(['garis']);
    n.items.forEach(function (i) { g.push(['item', i.nama, i.jumlah + ' × ' + rp(i.harga) + (i.diskon ? ', diskon ' + rp(i.diskon) : i.subtotal !== i.harga * i.jumlah ? ' (minimal)' : ''), rp(i.subtotal)]); });
    g.push(['garis']); g.push(['total', 'TOTAL', rp(n.total)]);
    if (n.metode === 'Tunai') { g.push(['dua', 'Tunai', rp(n.bayar)]); g.push(['dua', 'Kembali', rp(n.kembali)]); }
    else if (n.metode === 'QRIS') g.push(['dua', 'QRIS', rp(n.total)]);
    else g.push(n.lunasPada ? ['dua', 'Lunas ' + n.lunasMetode, fmtTgl(n.lunasPada)] : ['total', 'BELUM BAYAR', n.namaPembeli]);
    if (n.metode === 'Belum' && !n.lunasPada && (n.bayarBon || []).length) { g.push(['dua', 'Sudah dicicil', rp(n.bayarBon.reduce(function (s, b) { return s + b.jumlah; }, 0))]); g.push(['dua', 'Sisa', rp(Core.sisaBon(n))]); }
    if (n.status !== 'batal') (n.retur || []).forEach(function (r) { g.push(['dua', 'Kembali ' + r.jumlah + '× ' + (n.items[r.no] || {}).nama, '-' + rp(r.nilai)]); });
    if (n.status === 'batal') g.push(['total', 'DIBATALKAN', '']);
    g.push(['garis']); if (set.strukKaki) g.push(['kecil', set.strukKaki]);
    return g;
  }
  function teksStruk(n) {
    return barisStruk(n).map(function (b) {
      if (b[0] === 'garis') return '----------------------------';
      if (b[0] === 'judul' || b[0] === 'besar') return '*' + b[1] + '*';
      if (b[0] === 'item') return b[1] + '\n   ' + b[2] + ' = ' + b[3];
      if (b[0] === 'total') return '*' + b[1] + (b[2] ? ': ' + b[2] : '') + '*';
      return b[0] === 'dua' ? b[1] + ': ' + b[2] : b[1];
    }).join('\n');
  }
  function gambarStruk(n) {
    var L = 720, P = 44, F = ' "Plus Jakarta Sans", system-ui, sans-serif', c = document.createElement('canvas'), x = c.getContext('2d');
    var REDUP = '#5b6b61', HITAM = '#14231a', perintah = [], y = P + 10;
    function pecah(teks, font) {
      x.font = font + F; var h = [], b = '';
      String(teks).split(' ').forEach(function (w) { if (b && x.measureText(b + ' ' + w).width > L - P * 2) { h.push(b); b = w; } else b = b ? b + ' ' + w : w; });
      h.push(b); return h;
    }
    function tulis(teks, px, font, rata, warna) { perintah.push([teks, px, y, font, rata, warna || HITAM]); }
    /* Susun dulu supaya tinggi gambar diketahui, baru digambar */
    barisStruk(n).forEach(function (b) {
      if (b[0] === 'garis') { perintah.push(['garis', y + 4]); y += 24; }
      else if (b[0] === 'judul') pecah(b[1], '800 34px').forEach(function (s) { y += 34; tulis(s, L / 2, '800 34px', 'center', '#166534'); y += 10; });
      else if (b[0] === 'besar') { y += 42; tulis(b[1], L / 2, '800 38px', 'center'); y += 18; }
      else if (b[0] === 'kecil') pecah(b[1], '500 23px').forEach(function (s) { y += 26; tulis(s, L / 2, '500 23px', 'center', REDUP); y += 7; });
      else if (b[0] === 'item') { pecah(b[1], '600 26px').forEach(function (s) { y += 32; tulis(s, P, '600 26px', 'left'); }); y += 32; tulis(b[2], P, '500 24px', 'left', REDUP); tulis(b[3], L - P, '700 26px', 'right'); y += 14; }
      else if (b[0] === 'total') { y += 36; tulis(b[1], P, '800 32px', 'left'); tulis(b[2], L - P, '800 32px', 'right'); y += 14; }
      else { y += 28; tulis(b[1], P, '500 25px', 'left', REDUP); tulis(b[2], L - P, '600 25px', 'right'); y += 10; }
    });
    c.width = L; c.height = y + P;
    x.fillStyle = '#fff'; x.fillRect(0, 0, L, c.height); x.fillStyle = '#166534'; x.fillRect(0, 0, L, 12);
    x.strokeStyle = '#b8c4bb'; x.setLineDash([8, 7]); x.lineWidth = 2;
    perintah.forEach(function (p) {
      if (p[0] === 'garis') { x.beginPath(); x.moveTo(P, p[1]); x.lineTo(L - P, p[1]); x.stroke(); return; }
      x.font = p[3] + F; x.textAlign = p[4]; x.fillStyle = p[5]; x.fillText(p[0], p[1], p[2]);
    });
    return c;
  }
  function nomorWa(hp) { var d = String(hp || '').replace(/\D/g, ''); return d.charAt(0) === '0' ? '62' + d.slice(1) : d; }
  function bukaWa(hp, teks) { var a = document.createElement('a'); a.href = 'https://wa.me/' + nomorWa(hp) + '?text=' + encodeURIComponent(teks); a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); }
  function lembarStruk(n) {
    var c = gambarStruk(n);
    lembar('<h3>Kirim struk</h3><div class="pratinjau-struk"></div><div class="medan"><label>Nomor WhatsApp (kosongkan untuk memilih kontak)</label><input class="input angka" id="hpS" inputmode="tel" placeholder="08…" value="' + esc(n.hpPembeli) + '"></div><button class="tombol penuh" id="sTeks">' + ik('kirim') + 'Kirim teks lewat WhatsApp</button><button class="tombol kedua penuh" style="margin-top:8px" id="sGambar">' + ik('unduh') + 'Bagikan gambar struk</button>', function (el) {
      c.style.cssText = 'width:100%;display:block'; el.querySelector('.pratinjau-struk').appendChild(c);
      el.querySelector('#sTeks').onclick = function () { bukaWa(el.querySelector('#hpS').value, teksStruk(n)); };
      el.querySelector('#sGambar').onclick = function () {
        c.toBlob(function (b) {
          var f = new File([b], 'struk-' + n.nomor + '.png', { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f] }).catch(function () { });
          else { unduh(b, f.name); toast('Gambar struk diunduh. Lampirkan di WhatsApp.'); }
        }, 'image/png');
      };
    });
  }
  function unduh(blob, nama) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000); }
  function unduhCsv(baris, nama) {
    var csv = '\ufeff' + baris.map(function (b) { return b.map(function (x) { var s = String(x === null || x === undefined ? '' : x); if (/^[=+@]/.test(s)) s = "'" + s; return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';'); }).join('\n');
    unduh(new Blob([csv], { type: 'text/csv;charset=utf-8' }), nama); toast('File CSV diunduh. Bisa dibuka di Excel.');
  }
  function salin(teks) {
    (navigator.clipboard ? navigator.clipboard.writeText(teks) : Promise.reject()).then(function () { toast('Teks disalin. Tempel di WhatsApp.'); }, function () { lembar('<h3>Salin teks ini</h3><textarea class="input" style="min-height:240px">' + esc(teks) + '</textarea>'); });
  }

  /* ================= ANTREAN BAKARAN ================= */
  LAYAR.antrean = function () {
    return siap().then(function (ok) {
      if (!ok) return null;
      var semua = notaHari('BK', hariIni()).filter(function (n) { return n.status !== 'batal'; }).sort(function (a, b) { return a.antrean - b.antrean; });
      var kembar = {}; semua.forEach(function (n) { kembar[n.antrean] = (kembar[n.antrean] || 0) + 1; });
      var kartu = function (n) {
        return '<div class="kartu antre ' + (n.antreanSelesai ? 'usai' : '') + '"><div class="no angka">' + n.antrean + '</div><div class="isi"><div class="tebal">' + n.items.map(function (i) { return i.jumlah + '× ' + esc(i.nama); }).join(', ') + '</div><div class="redup kecil">' + fmtJam(n.waktu) + ' · ' + rp(n.total) + (kembar[n.antrean] > 1 ? ' · kasir ' + esc(n.kasirNama) : '') + (Core.bonTerbuka(n) ? ' · <span style="color:var(--merah)">belum bayar</span>' : '') + '</div></div>' +
          (hanyaLihat() ? '' : '<button class="tombol kecil ' + (n.antreanSelesai ? 'garis' : '') + '" ' + act('an_' + n.id, function () { catat({ tipe: 'antrean', notaId: n.id, selesai: !n.antreanSelesai }).then(A.render).catch(galat); }) + '>' + (n.antreanSelesai ? 'Ulangi' : ik('cek') + 'Selesai') + '</button>') + '</div>';
      };
      var tunggu = semua.filter(function (n) { return !n.antreanSelesai; }), usai = semua.filter(function (n) { return n.antreanSelesai; }).reverse();
      return {
        judul: 'Antrean hari ini', kembali: true, setelah: segarBiasa,
        html: '<div class="judul-bagian">Menunggu (' + tunggu.length + ')</div>' + (tunggu.length ? tunggu.map(kartu).join('') : '<div class="kartu kosong">' + ik3('cek') + '<div>Tidak ada yang menunggu.</div></div>') + (usai.length ? '<div class="judul-bagian">Selesai (' + usai.length + ')</div>' + usai.map(kartu).join('') : '')
      };
    });
  };

  /* ================= RIWAYAT NOTA ================= */
  function isiNota(n) { return n.items.map(function (i) { return i.jumlah + '× ' + i.nama; }).join(', '); }
  LAYAR.riwayatNota = function (p) {
    var luas = peran() !== 'pegawai', periode = luas ? p.periode || 'hari' : 'hari', filter = p.tempat || (luas ? 'semua' : tempatAktif());
    var r = A.rentang(periode);
    return siap().then(function (ok) {
      if (!ok) return null;
      if (periode === 'hari') return S.kasir.nota.filter(function (n) { return Core.tglKey(n.waktu) === hariIni(); });
      return A.apiU('nota', { dari: r[0].toISOString(), sampai: r[1].toISOString() }).then(function (d) { return d.nota; });
    }).then(function (nota) {
      if (!nota) return null;
      S.data.nota = periode === 'hari' ? [] : nota;
      var u = pelaku(), saya = !luas && !p.semua;
      nota = nota.filter(function (n) { return (filter === 'semua' || n.tempat === filter) && (!saya || n.kasirId === u.id); }).sort(function (a, b) { return a.waktu < b.waktu ? 1 : -1; });
      var sah = nota.filter(function (n) { return n.status !== 'batal'; }), jml = function (m) { return sah.filter(function (n) { return !m || n.metode === m; }).reduce(function (s, n) { return s + Core.nilaiBersih(n); }, 0); }, perUnit = {};
      sah.forEach(function (n) { n.items.forEach(function (i) { perUnit[i.unit] = (perUnit[i.unit] || 0) + i.subtotal; }); (n.retur || []).forEach(function (r) { var i = n.items[r.no]; if (i) perUnit[i.unit] -= r.nilai; }); });
      var ganti = function (x) { go('riwayatNota', Object.assign({}, p, x), { ganti: true }); };
      return {
        judul: 'Riwayat transaksi', kembali: true,
        html: (luas ? '<div class="chips">' + [['hari', 'Hari ini'], ['minggu', '7 hari'], ['bulan', 'Bulan ini'], ['bulanLalu', 'Bulan lalu']].map(function (c) { return '<button class="chip ' + (periode === c[0] ? 'aktif' : '') + '" ' + act('rp_' + c[0], function () { ganti({ periode: c[0] }); }) + '>' + c[1] + '</button>'; }).join('') + '</div>' :
          '<div class="chips"><button class="chip ' + (saya ? 'aktif' : '') + '" ' + act('rSaya', function () { ganti({ semua: false }); }) + '>Nota saya</button><button class="chip ' + (saya ? '' : 'aktif') + '" ' + act('rSemua', function () { ganti({ semua: true }); }) + '>Semua kasir hari ini</button></div>') +
          chipTempat(luas, filter, function (x) { if (!luas) S.tempat = x; ganti({ tempat: x }); }) +
          '<div class="kartu"><div class="redup kecil">' + esc(r[2]) + ' · ' + sah.length + ' nota</div><div class="total-besar angka">' + rp(jml()) + '</div><div class="grid3">' +
          '<div><small>Tunai</small><b class="angka">' + rp(jml('Tunai')) + '</b></div><div><small>QRIS</small><b class="angka">' + rp(jml('QRIS')) + '</b></div><div><small>Bon</small><b class="angka">' + rp(jml('Belum')) + '</b></div></div>' +
          (luas && sah.length ? '<div class="baris" style="flex-wrap:wrap;margin-top:12px">' + Object.keys(perUnit).map(function (k) { return lblUnit(k) + '<b class="angka kecil">' + rp(perUnit[k]) + '</b>'; }).join('') + '</div>' : '') + '</div>' +
          '<div class="baris">' + kotakCari('cariNota', 'Cari nomor, barang, kasir, pembeli') + (luas ? '<button class="tombol garis" aria-label="Unduh CSV" ' + act('csvNota', function () { csvNota(nota, r); }) + '>' + ik('unduh') + '</button>' : '') + '</div>' +
          '<div class="kartu rapat" id="dNota">' + (nota.length ? nota.map(function (n) {
            return '<button class="item" data-cari="' + esc((n.nomor + ' ' + n.kasirNama + ' ' + n.namaPembeli + ' ' + isiNota(n)).toLowerCase()) + '" ' + act('nt_' + n.id, function () { go('notaDetail', { id: n.id }); }) + '><div class="isi"><div class="t1">' + (n.antrean ? '#' + n.antrean + ' · ' : '') + esc(isiNota(n)) + '</div><div class="t2">' + (periode === 'hari' ? '' : A.FMT.tglPendek.format(new Date(n.waktu)) + ' ') + fmtJam(n.waktu) + ' · ' + esc(n.kasirNama) + (n.namaPembeli ? ' · ' + esc(n.namaPembeli) : '') + '</div></div><div class="kolom" style="align-items:flex-end"><b class="angka" style="' + (n.status === 'batal' ? 'text-decoration:line-through;opacity:.6' : '') + '">' + rp(n.status === 'batal' ? n.total : Core.nilaiBersih(n)) + '</b>' + lblMetode(n) + '</div></button>';
          }).join('') : '<div class="kosong">' + ik3('struk') + '<div>Belum ada transaksi.</div></div>') + '</div>',
        setelah: function () { saringDaftar('cariNota', '#dNota'); if (periode === 'hari') segarBiasa(); }
      };
    });
  };
  function csvNota(nota, r) {
    var b = [['Tanggal', 'Jam', 'Nomor nota', 'Kasir', 'Tempat', 'Unit', 'Kode', 'Barang/layanan', 'Jumlah', 'Harga', 'Diskon', 'Subtotal', 'Cara bayar', 'Pembeli', 'Status', 'Lunas pada', 'Lunas dengan', 'Alasan batal', 'Dikembalikan (jumlah)', 'Dikembalikan (Rp)', 'Catatan']];
    nota.slice().reverse().forEach(function (n) { n.items.forEach(function (i, no) { b.push([fmtTgl(n.waktu), fmtJam(n.waktu), n.nomor, n.kasirNama, NAMA_TEMPAT[n.tempat], NAMA_UNIT[i.unit], i.kode, i.nama, i.jumlah, i.harga, i.diskon || 0, i.subtotal, n.metode === 'Belum' ? 'Belum bayar' : n.metode, n.namaPembeli, n.status, n.lunasPada ? fmtTgl(n.lunasPada) : '', n.lunasMetode, n.alasanBatal, Core.sudahRetur(n, no) || '', (n.retur || []).reduce(function (s, r) { return s + (r.no === no ? r.nilai : 0); }, 0) || '', n.catatan]); }); });
    unduhCsv(b, 'transaksi_' + Core.tglKey(r[0]) + '_' + Core.tglKey(new Date(r[1].getTime() - 1)) + '.csv');
  }

  /* Catat kejadian dan samakan salinan nota periode lama yang sedang dibuka */
  function catatNota(ev) {
    return catat(ev).then(function () {
      (S.data.nota || []).forEach(function (n, i, d) { if (n.id === ev.notaId || (ev.notaIds || []).indexOf(n.id) >= 0) Core.terapkanKejadian({ barang: [], layanan: [], kas: [], sisaTerakhir: {}, nota: [n] }, ev, pelaku().nama); });
      A.render();
    });
  }
  LAYAR.notaDetail = function (p) {
    var n = cariNota(p.id); if (!n) { A.kembali(); return null; }
    var u = pelaku(), bolehBatal = n.status !== 'batal' && (manajer() || (!hanyaLihat() && n.kasirId === u.id && Core.tglKey(n.waktu) === hariIni()));
    var bisaRetur = bolehBatal && n.items.some(function (i, no) { return Core.sudahRetur(n, no) < i.jumlah; });
    return {
      judul: n.nomor, kembali: true,
      html: '<div class="kartu"><div class="baris antara"><div><div class="tebal">' + A.FMT.hariPendek.format(new Date(n.waktu)) + ' · ' + fmtJam(n.waktu) + '</div><div class="redup kecil">Kasir ' + esc(n.kasirNama) + ' · ' + NAMA_TEMPAT[n.tempat] + (n.antrean ? ' · antrean ' + n.antrean : '') + '</div></div>' + lblMetode(n) + '</div>' +
        (n.namaPembeli ? '<div class="status-baris">' + ik('user') + '<span>' + esc(n.namaPembeli) + (n.hpPembeli ? ' · ' + esc(n.hpPembeli) : '') + '</span></div>' : '') + '</div>' +
        '<div class="kartu rapat">' + n.items.map(function (i, no) { var dr = Core.sudahRetur(n, no); return '<div class="item"><div class="isi"><div class="t1 lipat">' + esc(i.nama) + '</div><div class="t2 angka">' + i.jumlah + ' × ' + rp(i.harga) + (i.diskon ? ' · diskon ' + rp(i.diskon) : '') + ' · ' + NAMA_UNIT[i.unit] + '</div>' + (dr ? '<div class="t2" style="color:var(--merah)">' + dr + ' dikembalikan pembeli</div>' : '') + '</div><b class="angka">' + rp(i.subtotal) + '</b></div>'; }).join('') +
        '<div class="item"><div class="isi tebal">Total</div><b class="angka" style="font-size:20px">' + rp(n.total) + '</b></div>' +
        (n.status !== 'batal' && (n.retur || []).length ? '<div class="item"><div class="isi">Setelah pengembalian barang</div><b class="angka">' + rp(Core.nilaiBersih(n)) + '</b></div>' : '') +
        (Core.bonTerbuka(n) && Core.sisaBon(n) !== n.total ? '<div class="item"><div class="isi tebal">Sisa bon</div><b class="angka" style="color:var(--merah)">' + rp(Core.sisaBon(n)) + '</b></div>' : '') + '</div>' +
        ((n.bayarBon || []).length || (n.retur || []).length ? '<div class="kartu rapat">' + (n.bayarBon || []).map(function (b) { return '<div class="item"><div class="isi"><div class="t1">Cicilan ' + esc(b.metode) + '</div><div class="t2">' + fmtTgl(b.waktu) + ' ' + fmtJam(b.waktu) + ' · ' + esc(b.oleh) + '</div></div><b class="angka">' + rp(b.jumlah) + '</b></div>'; }).join('') +
          (n.retur || []).map(function (r) { return '<div class="item"><div class="isi"><div class="t1">Barang dikembalikan</div><div class="t2" style="white-space:normal">' + r.jumlah + '× ' + esc((n.items[r.no] || {}).nama) + ' · ' + fmtTgl(r.waktu) + ' ' + fmtJam(r.waktu) + ' · ' + esc(r.oleh) + ' · ' + esc(r.alasan) + '</div></div><div class="kolom" style="align-items:flex-end"><b class="angka">-' + rp(r.nilai) + '</b><span class="redup kecil">' + (r.metode === 'Bon' ? 'potong bon' : esc(r.metode)) + '</span></div></div>'; }).join('') + '</div>' : '') +
        (n.metode === 'Tunai' ? '<div class="redup kecil" style="margin:0 4px">Diterima ' + rp(n.bayar) + ' · kembali ' + rp(n.kembali) + '</div>' : '') +
        (n.lunasPada ? '<div class="redup kecil" style="margin:0 4px">Dilunasi ' + fmtTgl(n.lunasPada) + ' ' + fmtJam(n.lunasPada) + ' · ' + esc(n.lunasMetode) + ' · dicatat ' + esc(n.lunasOleh) + '</div>' : '') +
        (n.status === 'batal' ? '<div class="kartu"><div class="status-baris">' + ik('awas') + '<span>Dibatalkan ' + esc(n.dibatalkanOleh) + ': ' + esc(n.alasanBatal) + (n.dibatalkanPada ? ' (' + fmtTgl(n.dibatalkanPada) + ' ' + fmtJam(n.dibatalkanPada) + ')' : '') + (n.kembaliMetode ? '. Uang dikembalikan lewat ' + esc(n.kembaliMetode) + '.' : '') + '</span></div></div>' : '') +
        (n.catatan && peran() !== 'pegawai' ? '<div class="kartu"><div class="status-baris kecil">' + ik('info') + '<span>' + esc(n.catatan) + '</span></div></div>' : '') +
        (Core.bonTerbuka(n) && !hanyaLihat() ? '<button class="tombol penuh" style="margin-top:12px" ' + act('dLunas', function () { lembarLunas(n.namaPembeli, [n]); }) + '>' + ik('cek') + 'Lunasi ' + rp(Core.sisaBon(n)) + '</button><button class="tombol kedua penuh" style="margin-top:8px" ' + act('dCicil', function () { lembarCicil(n.namaPembeli, [n]); }) + '>' + ik3('koin') + 'Bayar sebagian</button>' : '') +
        '<button class="tombol kedua penuh" style="margin-top:8px" ' + act('dStruk', function () { lembarStruk(n); }) + '>' + ik('kirim') + 'Kirim ulang struk</button>' +
        (manajer() && n.lunasPada && n.status !== 'batal' ? '<button class="tombol garis penuh" style="margin-top:8px" ' + act('dBatalLunas', function () { A.konfirmasi('Batalkan pelunasan?', 'Bon ' + n.namaPembeli + ' kembali menjadi belum bayar.', 'Batalkan').then(function (y) { if (y) catatNota({ tipe: 'batalLunas', notaId: n.id }).catch(galat); }); }) + '>' + ik('urung') + 'Batalkan pelunasan</button>' : '') +
        (bisaRetur ? '<button class="tombol garis penuh" style="margin-top:8px" ' + act('dRetur', function () { lembarRetur(n); }) + '>' + ik('urung') + 'Barang dikembalikan</button>' : '') +
        (bolehBatal ? '<button class="tombol garis penuh" style="margin-top:8px;color:var(--merah)" ' + act('dBatal', function () { lembarBatal(n); }) + '>' + ik('hapus') + 'Batalkan nota</button>' : '')
    };
  };
  /* Pilihan cara mengembalikan uang: tunai dari laci, atau transfer/QRIS */
  function pilihKembali(nilai, awal) {
    return '<div class="medan"><label>Uang ' + rp(nilai) + ' dikembalikan lewat</label><div class="dua-pilih" id="kMetode"><button data-m="Tunai" class="' + (awal === 'Tunai' ? 'aktif' : '') + '">Tunai dari laci</button><button data-m="QRIS" class="' + (awal === 'QRIS' ? 'aktif' : '') + '">Transfer</button></div><p class="redup kecil" id="kInfo"></p></div>';
  }
  function pasangKembali(el) {
    var w = el.querySelector('#kMetode'), pilih = function () { var b = w.querySelector('.aktif'); return b ? b.getAttribute('data-m') : 'Tunai'; };
    if (!w) return function () { return ''; };
    var info = function () { var i = el.querySelector('#kInfo'); i.textContent = pilih() === 'Tunai' ? 'Ambil dari laci dan serahkan ke pembeli. Kas hari ini berkurang otomatis.' : 'Minta manajer mentransfer balik ke pembeli. QRIS tidak bisa dibatalkan dari aplikasi ini.'; };
    w.onclick = function (e) { var b = e.target.closest('[data-m]'); if (!b) return; w.querySelectorAll('button').forEach(function (x) { x.classList.toggle('aktif', x === b); }); info(); };
    info(); return pilih;
  }
  function lembarBatal(n) {
    var uang = Core.uangDiterima(n);
    lembar('<h3>Batalkan nota?</h3><p class="redup kecil">Stok dikembalikan dan nota tidak dihitung lagi, tetapi tetap tercatat di riwayat.' + (uang ? '' : ' Belum ada uang yang diterima, jadi tidak ada yang dikembalikan.') + '</p>' + (uang ? pilihKembali(uang, (n.metode === 'Belum' ? n.lunasMetode : n.metode) === 'QRIS' ? 'QRIS' : 'Tunai') : '') + '<div class="medan"><label>Alasan (wajib)</label><input class="input" id="alasan" placeholder="mis. salah jumlah"></div><button class="tombol bahaya penuh" id="okBatal">' + ik('hapus') + 'Batalkan nota</button>', function (el) {
      var metode = pasangKembali(el);
      el.querySelector('#okBatal').onclick = function () {
        var a = el.querySelector('#alasan').value.trim(), m = metode(); if (a.length < 3) return toast('Tulis alasannya dulu.', true);
        this.disabled = true; A.tutupLembar(); catatNota({ tipe: 'batalJual', notaId: n.id, alasan: a, kembaliMetode: m }).then(function () { toast('Nota dibatalkan.' + (uang ? ' Kembalikan ' + rp(uang) + '.' : '')); }).catch(galat);
      };
    });
  }
  function lembarRetur(n) {
    var pilih = n.items.map(function () { return 0; }), bon = Core.bonTerbuka(n);
    lembar('<h3>Barang dikembalikan</h3><p class="redup kecil">Pilih barang yang dikembalikan pembeli. Barang lain di nota ini tetap tercatat terjual.</p><div class="kartu rapat" id="rIsi"></div><div class="baris antara" style="margin:12px 4px"><span class="redup tebal">' + (bon ? 'Mengurangi bon' : 'Uang dikembalikan') + '</span><b class="angka" id="rTot" style="font-size:22px"></b></div>' + (bon ? '' : pilihKembali(0, n.metode === 'QRIS' || n.lunasMetode === 'QRIS' ? 'QRIS' : 'Tunai').replace('Uang ' + rp(0) + ' dikembalikan', 'Dikembalikan')) + '<div class="medan"><label>Alasan (wajib)</label><input class="input" id="rAlasan" placeholder="mis. rusak, salah ambil"></div><button class="tombol penuh besar" id="rOk">' + ik('cek') + 'Catat pengembalian</button>', function (el) {
      var metode = pasangKembali(el), nilai = function () { return pilih.reduce(function (s, q, no) { return s + (q ? Core.nilaiRetur(n, no, q) : 0); }, 0); };
      function gambar() {
        el.querySelector('#rIsi').innerHTML = n.items.map(function (i, no) {
          var bisa = i.jumlah - Core.sudahRetur(n, no);
          return '<div class="item"><div class="isi"><div class="t1 lipat">' + esc(i.nama) + '</div><div class="t2">' + (bisa ? 'dibeli ' + bisa : 'sudah dikembalikan semua') + '</div></div>' + (bisa ? '<div class="langkah"><button data-k="' + no + '" aria-label="Kurangi">' + ik('minus') + '</button><b class="angka">' + pilih[no] + '</b><button data-t="' + no + '" aria-label="Tambah">' + ik('plus') + '</button></div>' : '') + '</div>';
        }).join('');
        el.querySelector('#rTot').textContent = rp(nilai());
      }
      el.querySelector('#rIsi').onclick = function (e) {
        var k = e.target.closest('[data-k]'), t = e.target.closest('[data-t]'); if (!k && !t) return;
        var no = Number((k || t).getAttribute(k ? 'data-k' : 'data-t')), bisa = n.items[no].jumlah - Core.sudahRetur(n, no);
        pilih[no] = Math.max(0, Math.min(bisa, pilih[no] + (k ? -1 : 1))); gambar();
      };
      el.querySelector('#rOk').onclick = function () {
        var items = pilih.map(function (q, no) { return { no: no, jumlah: q }; }).filter(function (x) { return x.jumlah; }), a = el.querySelector('#rAlasan').value.trim(), v = nilai(), m = bon ? 'Bon' : metode();
        if (!items.length) return toast('Pilih barang yang dikembalikan.', true);
        if (a.length < 3) return toast('Tulis alasannya dulu.', true);
        if (bon && v > Core.sisaBon(n)) return toast('Nilainya lebih besar dari sisa bon. Batalkan notanya saja.', true);
        this.disabled = true; A.tutupLembar();
        catatNota({ tipe: 'retur', notaId: n.id, items: items, metode: m, alasan: a }).then(function () { toast(bon ? 'Bon berkurang ' + rp(v) + '.' : 'Tercatat. Kembalikan ' + rp(v) + (m === 'QRIS' ? ' lewat transfer.' : ' tunai.')); }).catch(galat);
      };
      gambar();
    });
  }

  /* ================= BON ================= */
  function kelompokBon(filter) {
    var per = {};
    S.kasir.nota.filter(function (n) { return Core.bonTerbuka(n) && (filter === 'semua' || n.tempat === filter); }).forEach(function (n) {
      var k = Core.kunciNama(n.namaPembeli), o = per[k] = per[k] || { kunci: k, nama: n.namaPembeli, hp: '', total: 0, nota: [], tertua: n.waktu };
      o.nota.push(n); o.total += Core.sisaBon(n); o.hp = n.hpPembeli || o.hp; if (n.waktu < o.tertua) o.tertua = n.waktu;
    });
    return Object.keys(per).map(function (k) { return per[k]; });
  }
  function umur(w) { var h = Math.round((Core.awalHari(new Date()) - Core.awalHari(w)) / 86400000); return h === 0 ? 'hari ini' : h + ' hari lalu'; }
  function namaUsaha() { return A.setel().namaUsaha || 'BINAWA'; }
  function teksPengingat(o) {
    return 'Assalamu\'alaikum ' + o.nama + ', ini dari ' + namaUsaha() + '. Mengingatkan ada pembelian yang belum dibayar:\n' + o.nota.slice().sort(function (a, b) { return a.waktu < b.waktu ? -1 : 1; }).map(function (n) { return '- ' + fmtTgl(n.waktu) + ': ' + isiNota(n) + ' = ' + rp(Core.sisaBon(n)) + (Core.sisaBon(n) !== n.total ? ' (sisa dari ' + rp(n.total) + ')' : ''); }).join('\n') + '\n*Total: ' + rp(o.total) + '*\nBisa dibayar tunai atau QRIS. Terima kasih.';
  }
  function teksRekapBon(d, tot) {
    return '*Rekap bon ' + namaUsaha() + ' per ' + fmtTgl(new Date()) + '*\n' + d.map(function (o, i) { return (i + 1) + '. ' + o.nama + ': ' + rp(o.total) + ' (' + o.nota.length + ' nota)'; }).join('\n') + '\n*Total: ' + rp(tot) + '*';
  }
  LAYAR.bon = function (p) {
    return siap().then(function (ok) {
      if (!ok) return null;
      var filter = p.tempat || 'semua', lama = p.urut === 'lama', nav = peran() === 'pegawai';
      var d = kelompokBon(filter).sort(function (a, b) { return lama ? (a.tertua < b.tertua ? -1 : 1) : b.total - a.total; }), tot = d.reduce(function (s, o) { return s + o.total; }, 0);
      return {
        judul: 'Bon belum bayar', nav: nav ? 'bon' : null, kembali: !nav, setelah: function () { segarBiasa(); saringDaftar('cariBon', '#dBon'); },
        html: chipTempat(true, filter, function (x) { go('bon', { tempat: x, urut: p.urut }, { ganti: true }); }) +
          '<div class="kartu"><div class="redup kecil">' + d.length + ' orang belum bayar</div><div class="total-besar angka">' + rp(tot) + '</div></div>' +
          (d.length ? '<div class="baris">' + kotakCari('cariBon', 'Cari nama') + '<button class="tombol garis" ' + act('urutBon', function () { go('bon', { tempat: filter, urut: lama ? '' : 'lama' }, { ganti: true }); }) + '>' + (lama ? 'Terlama' : 'Terbesar') + '</button>' +
            (nav ? '' : '<button class="tombol garis" aria-label="Salin rekap" ' + act('salinBon', function () { salin(teksRekapBon(d, tot)); }) + '>' + ik('salin') + '</button>') + '</div>' : '') +
          '<div class="kartu rapat" id="dBon">' + (d.length ? d.map(function (o, i) {
            return '<button class="item" data-cari="' + esc(o.nama.toLowerCase()) + '" ' + act('bo_' + i, function () { go('bonOrang', { kunci: o.kunci, tempat: filter }); }) + '>' + A.avatar(o.nama) + '<div class="isi"><div class="t1">' + esc(o.nama) + '</div><div class="t2">' + o.nota.length + ' nota · terlama ' + umur(o.tertua) + '</div></div><div class="kanan angka">' + rp(o.total) + '</div>' + ik('kanan', 'panah') + '</button>';
          }).join('') : '<div class="kosong">' + ik3('cek') + '<div>Tidak ada bon. Semua sudah lunas.</div></div>') + '</div>'
      };
    });
  };
  LAYAR.bonOrang = function (p) {
    return siap().then(function (ok) {
      if (!ok) return null;
      var o = kelompokBon(p.tempat || 'semua').filter(function (x) { return x.kunci === p.kunci; })[0];
      if (!o) { A.kembali(); return null; }
      return {
        judul: o.nama, kembali: true, setelah: segarBiasa,
        html: '<div class="kartu"><div class="redup kecil">Belum dibayar</div><div class="total-besar angka">' + rp(o.total) + '</div></div><div class="kartu rapat">' + o.nota.slice().sort(function (a, b) { return a.waktu < b.waktu ? 1 : -1; }).map(function (n) {
          return '<button class="item" ' + act('bn_' + n.id, function () { go('notaDetail', { id: n.id }); }) + '><div class="isi"><div class="t1 lipat">' + esc(isiNota(n)) + '</div><div class="t2">' + fmtTgl(n.waktu) + ' · kasir ' + esc(n.kasirNama) + (Core.sisaBon(n) !== n.total ? ' · dari ' + rp(n.total) : '') + '</div></div><b class="angka">' + rp(Core.sisaBon(n)) + '</b>' + ik('kanan', 'panah') + '</button>';
        }).join('') + '</div>' +
          (hanyaLihat() ? '' : '<button class="tombol penuh besar" ' + act('lunasSemua', function () { lembarLunas(o.nama, o.nota); }) + '>' + ik('cek') + 'Lunasi ' + (o.nota.length > 1 ? 'semua (' + o.nota.length + ' nota)' : 'bon ini') + '</button>' + (o.nota.length > 1 ? '<p class="redup kecil" style="text-align:center">Untuk melunasi satu nota saja, ketuk notanya.</p>' : '') +
            '<button class="tombol kedua penuh" style="margin-top:8px" ' + act('cicilBon', function () { lembarCicil(o.nama, o.nota); }) + '>' + ik3('koin') + 'Bayar sebagian</button>' +
            '<div class="grid2" style="margin-top:8px"><button class="tombol kedua" ' + act('waBon', function () { bukaWa(o.hp, teksPengingat(o)); }) + '>' + ik('kirim') + 'Ingatkan</button><button class="tombol garis" ' + act('salinIngat', function () { salin(teksPengingat(o)); }) + '>' + ik('salin') + 'Salin teks</button></div>')
      };
    });
  };
  function sisaSemua(nota) { return nota.reduce(function (s, n) { return s + Core.sisaBon(n); }, 0); }
  function lembarLunas(nama, nota) { lembarTerima('Lunas: ' + nama, nama, sisaSemua(nota), function (metode) { return catatNota({ tipe: 'lunas', notaIds: nota.map(function (n) { return n.id; }), metode: metode }).then(function () { toast('Bon ' + nama + ' lunas.'); }); }); }
  function lembarCicil(nama, nota) {
    var sisa = sisaSemua(nota);
    lembar('<h3>Bayar sebagian: ' + esc(nama) + '</h3><p class="redup kecil">Sisa bon ' + rp(sisa) + '. ' + (nota.length > 1 ? 'Uangnya dipakai untuk nota terlama dulu.' : '') + '</p><div class="medan"><label>Dibayar sekarang</label><div class="input-rp"><input class="input angka besar" id="cJml" inputmode="numeric" placeholder="0"></div></div><div class="baris antara" style="margin:12px 4px"><span class="redup">Sisa setelah ini</span><b class="angka" id="cSisa">' + rp(sisa) + '</b></div><button class="tombol penuh besar" id="cOk">Pilih cara bayar</button>', function (el) {
      var i = el.querySelector('#cJml');
      i.oninput = function () { i.value = formatRibuan(i.value.replace('-', '')); var s = sisa - angka(i.value); el.querySelector('#cSisa').textContent = s < 0 ? 'Lebih ' + rp(-s) : rp(s); };
      el.querySelector('#cOk').onclick = function () {
        var j = angka(i.value);
        if (!(j > 0)) return toast('Isi jumlah yang dibayar.', true);
        if (j > sisa) return toast('Lebih besar dari sisa bon.', true);
        if (j === sisa) return lembarLunas(nama, nota);
        lembarTerima('Cicilan: ' + nama, nama, j, function (metode) { return catatNota({ tipe: 'cicil', notaIds: nota.map(function (n) { return n.id; }), jumlah: j, metode: metode }).then(function () { toast('Cicilan ' + rp(j) + ' tercatat. Sisa ' + rp(sisa - j) + '.'); }); });
      };
      i.focus();
    });
  }
  function lembarTerima(judul, nama, total, catatkan) {
    lembar('<h3>' + esc(judul) + '</h3><div class="total-besar angka" style="margin-bottom:4px">' + rp(total) + '</div><p class="redup kecil">Uangnya dihitung di kas hari ini.</p><div class="grid2"><button class="tombol" data-m="Tunai">' + ik3('tunai') + 'Tunai</button><button class="tombol kedua" data-m="QRIS">' + ik3('hp') + 'QRIS</button></div>', function (el) {
      var sudah = false;
      el.querySelectorAll('[data-m]').forEach(function (b) {
        var metode = b.getAttribute('data-m'), simpan = function () { if (sudah) return; sudah = true; A.tutupLembar(); catatkan(metode).catch(galat); };
        b.onclick = metode === 'Tunai' ? simpan : function () {
          lembar('<h3>QRIS: ' + esc(nama) + '</h3><div id="qrisLunas"></div><button class="tombol penuh besar" id="okLunas" style="margin-top:12px">' + ik('cek') + 'Uang QRIS sudah masuk</button>', function (l) {
            gambarQris(l.querySelector('#qrisLunas'), total);
            l.querySelector('#okLunas').onclick = simpan;
          });
        };
      });
    });
  }

  /* ================= KAS HARIAN ================= */
  function barisUang(label, nilai, kelas) { return '<div class="baris antara baris-uang ' + (kelas || '') + '"><span>' + label + '</span><b class="angka">' + rp(nilai) + '</b></div>'; }
  function lblSelisih(s) { return s === 0 ? '<span class="label">Pas</span>' : '<span class="label ' + (s < 0 ? 'merah' : 'kuning') + '">' + (s < 0 ? 'Kurang ' : 'Lebih ') + rp(Math.abs(s)) + '</span>'; }
  function isianUang(el) { el.oninput = function () { el.value = formatRibuan(el.value.replace('-', '')); }; }
  LAYAR.kasHarian = function (p) {
    return siap().then(function (ok) {
      if (!ok) return null;
      if (p.tempat) S.tempat = p.tempat;
      var t = tempatAktif(), tgl = p.tanggal || hariIni(), k = kasnya(t, tgl), keluar = S.kasir.keluar || [], h = Core.hitungKas(S.kasir.nota, t, tgl, keluar, k && k.status === 'tutup' ? k.ditutupPada : ''), lihat = hanyaLihat(), tutup = k && k.status === 'tutup';
      var lupa = S.kasir.kas.filter(function (x) { return x.tempat === t && x.status === 'buka' && x.tanggal < hariIni() && x.tanggal !== tgl; });
      var seharusnya = (k ? k.modalAwal : 0) + h.tunaiBersih, kel = keluar.filter(function (x) { return x.tempat === t && x.tanggal === tgl; }), sisa = S.kasir.sisaTerakhir[t];
      var html = tgl !== hariIni() ? '' : chipTempat(false, t, function (x) { go('kasHarian', { tempat: x }, { ganti: true }); });
      if (!lihat) html += lupa.map(function (x) { return '<div class="kartu"><div class="status-baris">' + ik('awas') + '<span>Kas <b>' + tglTeks(x.tanggal) + '</b> belum ditutup.</span></div><button class="tombol kedua penuh" ' + act('lp_' + x.tanggal, function () { go('kasHarian', { tempat: t, tanggal: x.tanggal }); }) + '>Tutup kas ' + tglTeks(x.tanggal) + '</button></div>'; }).join('');
      if (!k && !lihat) html += '<div class="kartu"><h2>Buka kas ' + (tgl === hariIni() ? 'hari ini' : tglTeks(tgl)) + '</h2><p class="redup kecil" style="margin-top:-6px">Hitung uang yang sudah ada di laci sebelum mulai berjualan.</p><div class="medan"><label>Modal awal</label><div class="input-rp"><input class="input angka besar" id="modal" inputmode="numeric" placeholder="0" value="' + (sisa ? formatRibuan(sisa) : '') + '"></div></div>' + (sisa ? '<p class="redup kecil">Terisi dari sisa kas terakhir. Ubah bila berbeda.</p>' : '') + '<button class="tombol penuh besar" id="bukaKas">' + ik('cek') + 'Buka kas</button></div>';
      html += '<div class="kartu"><div class="baris antara"><h2 style="margin:0">Uang di laci</h2><span class="label ' + (!k ? 'kuning' : tutup ? 'abu' : '') + '">' + (!k ? 'Belum dibuka' : tutup ? 'Sudah ditutup' : 'Buka') + '</span></div>' +
        barisUang('Modal awal' + (k && !tutup && !lihat ? ' <button class="tautan" id="ubahModal">ubah</button>' : ''), k ? k.modalAwal : 0) + barisUang('Penjualan tunai', h.tunai) + barisUang('Bon dibayar tunai', h.bonTunai) + (h.kembaliTunai ? barisUang('Dikembalikan ke pembeli', -h.kembaliTunai) : '') + (h.keluar ? barisUang('Uang keluar', -h.keluar) : '') + (h.tambahan ? barisUang('Ditambah manajer ke laci', h.tambahan) : '') + barisUang('Seharusnya di laci', seharusnya, 'jumlah') + '</div>' +
        bagianKeluar(kel, t, tgl, k, tutup, lihat, seharusnya) +
        '<div class="kartu"><h2>Masuk ke BRI</h2>' + barisUang('Penjualan QRIS', h.qris) + barisUang('Bon dibayar QRIS', h.bonQris) + (h.kembaliQris ? barisUang('Dikembalikan ke pembeli', -h.kembaliQris) : '') + (tutup ? (k.setorKe === 'TUNAI' ? '' : barisUang('Setoran tunai', k.setorBri)) : '') + barisUang('Jumlah', h.qrisMasuk + (tutup && k.setorKe !== 'TUNAI' ? k.setorBri : 0), 'jumlah') + '</div>' +
        '<div class="kartu"><h2>Penjualan · ' + h.jumlahNota + ' nota</h2>' + Object.keys(h.perUnit).map(function (u) { return barisUang(NAMA_UNIT[u], h.perUnit[u]); }).join('') + barisUang('Omzet', h.omzet, 'jumlah') + (h.belum ? '<div class="redup kecil">Termasuk ' + rp(h.belum) + ' yang belum dibayar (bon).</div>' : '') + '</div>';
      if (tutup) {
        html += '<div class="kartu"><div class="baris antara"><h2 style="margin:0">Tutup kas</h2>' + lblSelisih(Core.selisihKas(k, h)) + '</div>' + barisUang('Uang dihitung', k.tunaiFisik) + barisUang(k.setorKe === 'TUNAI' ? 'Diserahkan ke manajer' : 'Disetor ke BRI', k.setorBri) + barisUang('Disimpan untuk modal besok', k.sisaKas, 'jumlah') + (k.catatan ? '<div class="redup kecil">Catatan: ' + esc(k.catatan) + '</div>' : '') + '<div class="redup kecil">Ditutup ' + esc(k.ditutupOleh) + ' · ' + fmtJam(k.ditutupPada) + '</div>' +
          (h.tunaiSesudah ? '<div class="status-baris kecil">' + ik('info') + '<span>' + (h.tunaiSesudah > 0 ? rp(h.tunaiSesudah) + ' masuk setelah kas ditutup. Uang itu tidak dihitung sebagai selisih, dan ikut menjadi modal awal kas berikutnya.' : rp(-h.tunaiSesudah) + ' keluar setelah kas ditutup, jadi tidak dihitung sebagai selisih.') + '</span></div>' : '') +
          (Core.selisihKas(k, h) !== k.selisih ? '<div class="status-baris kecil" style="color:var(--merah)">' + ik('awas') + '<span>Ada nota yang baru terkirim atau berubah setelah kas ditutup. Saat ditutup selisihnya ' + selisihTeks(k.selisih) + ', setelah dihitung ulang ' + selisihTeks(Core.selisihKas(k, h)) + '.</span></div>' : '') + '</div>' +
          '<button class="tombol kedua penuh" ' + act('salinKas', function () { salin(teksKas(k, h)); }) + '>' + ik('salin') + 'Salin rekap untuk WA</button>' +
          (manajer() ? '<button class="tombol garis penuh" style="margin-top:8px" ' + act('bukaLagi', function () { A.konfirmasi('Buka lagi kas ini?', 'Dipakai bila ada salah hitung. Kas harus ditutup lagi setelah diperbaiki.', 'Buka lagi').then(function (y) { if (y) A.sinkron().then(function () { return A.apiU('kasBukaLagi', { id: k.id }); }).then(muatKasir).then(A.render).catch(galat); }); }) + '>' + ik('urung') + 'Buka lagi</button>' : '');
      } else if (!lihat && k) html += '<button class="tombol penuh besar" ' + act('tutupKas', function () { lembarTutup(t, tgl, k, h, seharusnya); }) + '>' + ik('dompet') + 'Tutup kas</button>';
      if (peran() !== 'pegawai') html += '<button class="tombol garis penuh" style="margin-top:8px" ' + act('kasLalu', function () { go('kasRiwayat'); }) + '>' + ik('kalender') + 'Riwayat laci kasir</button>';
      return {
        judul: tgl === hariIni() ? 'Laci kasir' : 'Laci ' + tglTeks(tgl), kembali: true, html: html,
        setelah: function () {
          segarBiasa();
          var m = document.getElementById('modal'), um = document.getElementById('ubahModal');
          var buka = function (nilai) { return catat({ tipe: 'kasBuka', tempat: t, tanggal: tgl, modalAwal: angka(nilai) }).then(A.render); };
          if (m) {
            isianUang(m);
            document.getElementById('bukaKas').onclick = function () { this.disabled = true; buka(m.value).then(function () { toast('Kas dibuka.'); }).catch(galat); };
          }
          if (um) um.onclick = function () {
            lembar('<h3>Ubah modal awal</h3><div class="medan"><div class="input-rp"><input class="input angka besar" id="mBaru" inputmode="numeric" value="' + formatRibuan(k.modalAwal) + '"></div></div><button class="tombol penuh" id="mOk">Simpan</button>', function (el) {
              var i = el.querySelector('#mBaru'); isianUang(i);
              el.querySelector('#mOk').onclick = function () { A.tutupLembar(); buka(i.value).catch(galat); };
            });
          };
        }
      };
    });
  };
  /* Uang yang diambil dari laci untuk belanja kecil, supaya selisih kas tidak dikira hilang */
  function bagianKeluar(kel, t, tgl, k, tutup, lihat, seharusnya) {
    var u = pelaku(), boleh = function (x) { return x.status !== 'batal' && !x.refId && !tutup && !lihat && (manajer() || (String(x.userId) === String(u.id) && x.tanggal === hariIni())); };
    if (!kel.length && (lihat || tutup || !k)) return '';
    return '<div class="kartu"><div class="baris antara"><h2 style="margin:0">Uang keluar dari laci</h2>' + (lihat || tutup || !k ? '' : '<button class="tombol kecil kedua" ' + act('kkBaru', function () { lembarKeluar(t, tgl, seharusnya); }) + '>' + ik('plus') + 'Catat</button>') + '</div>' +
      (kel.length ? kel.map(function (x) { return '<div class="baris antara" style="padding:8px 0"><div style="min-width:0"><div class="tebal kecil" style="' + (x.status === 'batal' ? 'text-decoration:line-through;opacity:.6' : '') + '">' + esc(x.untuk) + '</div><div class="redup kecil">' + fmtJam(x.waktu) + ' · ' + esc(x.oleh) + (x.status === 'batal' ? ' · dibatalkan' : '') + '</div></div><div class="baris"><b class="angka" style="' + (x.status === 'batal' ? 'text-decoration:line-through;opacity:.6' : '') + '">' + (x.jumlah < 0 ? '+' : '') + rp(Math.abs(x.jumlah)) + '</b>' + (boleh(x) ? '<button class="tombol kecil garis" aria-label="Batalkan" ' + act('kkb_' + x.id, function () { A.konfirmasi('Batalkan uang keluar?', x.untuk + ', ' + rp(x.jumlah) + '. Pakai bila salah catat.', 'Batalkan', true).then(function (y) { if (y) catat({ tipe: 'batalKeluar', keluarId: x.id }).then(A.render).catch(galat); }); }) + '>' + ik('x') + '</button>' : '') + '</div></div>'; }).join('') : '<p class="redup kecil" style="margin-bottom:0">Catat bila ada uang diambil dari laci, mis. beli es batu atau plastik.</p>') + '</div>';
  }
  function lembarKeluar(t, tgl, ada) {
    lembar('<h3>Uang keluar dari laci</h3><p class="redup kecil">Uang di laci menurut aplikasi ' + rp(ada) + '. Setoran ke BRI atau uang yang diserahkan ke manajer dicatat saat tutup kas, bukan di sini. Belanja yang notanya dicatat manajer juga boleh dicatat di sini, nanti manajer yang menyatukannya.</p><div class="medan"><label>Jumlah</label><div class="input-rp"><input class="input angka besar" id="oJml" inputmode="numeric" placeholder="0"></div></div><div class="medan"><label>Untuk apa (wajib)</label><input class="input" id="oUntuk" placeholder="mis. beli es batu"></div><div class="chips" id="oPilih">' + ['Es batu', 'Plastik', 'Gas', 'Parkir/ongkir'].map(function (x) { return '<button class="chip">' + x + '</button>'; }).join('') + '</div><button class="tombol penuh besar" id="oOk" style="margin-top:8px">' + ik('cek') + 'Simpan</button>', function (el) {
      var i = el.querySelector('#oJml'), u = el.querySelector('#oUntuk'); isianUang(i);
      el.querySelector('#oPilih').onclick = function (e) { var b = e.target.closest('.chip'); if (b) u.value = b.textContent; };
      el.querySelector('#oOk').onclick = function () {
        var j = angka(i.value), x = u.value.trim();
        if (!(j > 0)) return toast('Isi jumlahnya.', true);
        if (x.length < 3) return toast('Tulis uangnya untuk apa.', true);
        if (j > ada) return toast('Lebih besar dari uang di laci. Periksa jumlahnya atau modal awal.', true);
        this.disabled = true; A.tutupLembar();
        catat({ tipe: 'kasKeluar', tempat: t, tanggal: tgl, jumlah: j, untuk: x }).then(function () { toast('Uang keluar tercatat.'); A.render(); }).catch(galat);
      };
    });
  }
  function selisihTeks(s) { return s === 0 ? 'pas' : (s < 0 ? 'kurang ' : 'lebih ') + rp(Math.abs(s)); }
  function teksKas(k, h) {
    var s = Core.selisihKas(k, h);
    return '*Kas ' + NAMA_TEMPAT[k.tempat] + ', ' + tglTeks(k.tanggal) + '*\nOmzet: ' + rp(h.omzet) + ' (' + h.jumlahNota + ' nota)\n' + Object.keys(h.perUnit).map(function (u) { return '- ' + NAMA_UNIT[u] + ': ' + rp(h.perUnit[u]) + '\n'; }).join('') + 'Tunai masuk: ' + rp(h.tunaiMasuk) + (h.kembaliTunai ? '\nDikembalikan ke pembeli: ' + rp(h.kembaliTunai) : '') + (h.keluar ? '\nUang keluar: ' + rp(h.keluar) + ' (' + (S.kasir.keluar || []).filter(function (x) { return x.tempat === k.tempat && x.tanggal === k.tanggal && x.status !== 'batal'; }).map(function (x) { return x.untuk + ' ' + rp(x.jumlah); }).join(', ') + ')' : '') + '\nQRIS (BRI): ' + rp(h.qrisMasuk) + '\nBon hari ini: ' + rp(h.belum) +
      '\nUang di laci: ' + rp(k.tunaiFisik) + ' (' + selisihTeks(s) + ')\n' + (k.setorKe === 'TUNAI' ? 'Diserahkan ke manajer: ' : 'Setor BRI: ') + rp(k.setorBri) + '\nSisa untuk besok: ' + rp(k.sisaKas) + '\nDitutup oleh ' + k.ditutupOleh;
  }
  function lembarTutup(t, tgl, k, h, seharusnya) {
    var pecahan = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100];
    lembar('<h3>Tutup kas ' + NAMA_TEMPAT[t] + '</h3>' + barisUang('Seharusnya di laci', seharusnya) +
      '<div class="medan"><label>Uang yang dihitung di laci</label><div class="input-rp"><input class="input angka besar" id="fisik" inputmode="numeric" placeholder="0"></div></div>' +
      '<details class="kartu" style="margin:0"><summary class="tebal">Bantu hitung per pecahan</summary><div class="grid2" style="margin-top:10px">' + pecahan.map(function (v) { return '<label class="baris antara kecil"><span class="angka">' + formatRibuan(v) + '</span><input class="input-mini angka" inputmode="numeric" data-p="' + v + '" placeholder="0"></label>'; }).join('') + '</div></details>' +
      '<div class="kembalian" style="margin-top:12px"><span>Selisih</span><b id="slsh">–</b></div>' +
      '<div class="medan"><label>Uang yang dikeluarkan dari laci</label><div class="chips lipat" id="pKe"><button class="chip aktif" data-ke="BRI">Setor ke BRI</button><button class="chip" data-ke="TUNAI">Serahkan ke manajer</button></div><div class="input-rp"><input class="input angka" id="setor" inputmode="numeric" placeholder="0" aria-label="Jumlah yang dikeluarkan"></div><div class="chips" id="pSetor"><button class="chip" data-s="0">Simpan semua di laci</button><button class="chip" data-s="modal">Sisakan modal ' + rp(k.modalAwal) + '</button><button class="chip" data-s="semua">Keluarkan semua</button></div><div class="redup kecil" id="sisa"></div></div>' +
      '<div class="medan"><label>Catatan <span id="wajibCat"></span></label><input class="input" id="catK" placeholder="mis. kembalian kurang"></div><button class="tombol penuh besar" id="okTutup">' + ik('cek') + 'Tutup kas</button>', function (el) {
      var f = el.querySelector('#fisik'), s = el.querySelector('#setor'), ke = 'BRI';
      el.querySelector('#pKe').onclick = function (e) { var b = e.target.closest('[data-ke]'); if (!b) return; ke = b.getAttribute('data-ke'); this.querySelectorAll('.chip').forEach(function (c) { c.classList.toggle('aktif', c === b); }); };
      var segar = function () {
        var ada = f.value !== '', sel = angka(f.value) - seharusnya;
        el.querySelector('#slsh').innerHTML = ada ? lblSelisih(sel) : '–'; el.querySelector('#wajibCat').textContent = ada && sel !== 0 ? '(tulis sebab selisihnya)' : '(boleh kosong)';
        el.querySelector('#sisa').textContent = ada ? 'Sisa di laci untuk besok: ' + rp(angka(f.value) - angka(s.value)) : '';
      };
      f.oninput = function () { f.value = formatRibuan(f.value.replace('-', '')); segar(); }; s.oninput = function () { s.value = formatRibuan(s.value.replace('-', '')); segar(); };
      el.querySelector('details').oninput = function () { var j = 0; el.querySelectorAll('[data-p]').forEach(function (i) { j += Number(i.getAttribute('data-p')) * angka(i.value); }); f.value = formatRibuan(j) || '0'; segar(); };
      el.querySelector('#pSetor').onclick = function (e) { var b = e.target.closest('[data-s]'); if (!b) return; var m = b.getAttribute('data-s'), x = angka(f.value); s.value = formatRibuan(m === '0' ? 0 : m === 'semua' ? x : Math.max(0, x - k.modalAwal)); segar(); };
      el.querySelector('#okTutup').onclick = function () {
        if (f.value === '') return toast('Hitung dan isi uang di laci dulu.', true);
        if (seharusnya < 0) return toast('Uang seharusnya di laci minus. Betulkan modal awal atau uang keluar dulu.', true);
        var x = angka(f.value), st = angka(s.value), c = el.querySelector('#catK').value.trim();
        if (st > x) return toast('Uang yang dikeluarkan lebih besar dari uang di laci.', true);
        if (x !== seharusnya && c.length < 3) return toast('Tulis sebab selisihnya di catatan.', true);
        this.disabled = true;
        catat({ tipe: 'kasTutup', tempat: t, tanggal: tgl, modalAwal: k.modalAwal, tunaiSistem: seharusnya, qrisSistem: h.qrisMasuk, tunaiFisik: x, setorBri: st, setorKe: ke, catatan: c }).then(function () { A.tutupLembar(); toast('Kas ditutup.'); A.render(); }).catch(galat);
      };
      segar();
    });
  }
  LAYAR.kasRiwayat = function (p) {
    var periode = p.periode || 'bulan', filter = p.tempat || 'semua', r = A.rentang(periode);
    return A.apiU('kasDaftar', { dari: Core.tglKey(r[0]), sampai: Core.tglKey(new Date(r[1].getTime() - 1)) }).then(function (d) {
      var hari = d.hari.filter(function (x) { return filter === 'semua' || x.tempat === filter; }), jml = function (f) { return hari.reduce(function (s, x) { return s + f(x); }, 0); };
      var tutup = function (x) { return x.kas && x.kas.status === 'tutup'; };
      return {
        judul: 'Riwayat laci kasir', kembali: true,
        html: '<div class="chips">' + [['minggu', '7 hari'], ['bulan', 'Bulan ini'], ['bulanLalu', 'Bulan lalu']].map(function (c) { return '<button class="chip ' + (periode === c[0] ? 'aktif' : '') + '" ' + act('kp_' + c[0], function () { go('kasRiwayat', { periode: c[0], tempat: filter }, { ganti: true }); }) + '>' + c[1] + '</button>'; }).join('') + '</div>' +
          chipTempat(true, filter, function (x) { go('kasRiwayat', { periode: periode, tempat: x }, { ganti: true }); }) +
          '<div class="kartu"><h2>' + esc(r[2]) + '</h2>' + barisUang('Tunai masuk', jml(function (x) { return x.hitung.tunaiMasuk; })) + barisUang('Dikembalikan ke pembeli', -jml(function (x) { return x.hitung.kembaliTunai; })) + barisUang('Uang keluar dari laci', -jml(function (x) { return x.hitung.keluar; })) + (jml(function (x) { return x.hitung.tambahan || 0; }) ? barisUang('Ditambah manajer ke laci', jml(function (x) { return x.hitung.tambahan; })) : '') + barisUang('QRIS masuk (BRI)', jml(function (x) { return x.hitung.qrisMasuk; })) + barisUang('Tunai disetor ke BRI', jml(function (x) { return tutup(x) && x.kas.setorKe !== 'TUNAI' ? x.kas.setorBri : 0; })) + (hari.some(function (x) { return tutup(x) && x.kas.setorKe === 'TUNAI'; }) ? barisUang('Diserahkan ke manajer', jml(function (x) { return tutup(x) && x.kas.setorKe === 'TUNAI' ? x.kas.setorBri : 0; })) : '') + barisUang('Jumlah selisih kas', jml(function (x) { return tutup(x) ? x.kas.selisih : 0; })) + barisUang('Omzet', jml(function (x) { return x.hitung.omzet; }), 'jumlah') + '</div>' +
          '<button class="tombol garis penuh" ' + act('csvKas', function () { csvKas(hari, r); }) + '>' + ik('unduh') + 'Unduh CSV</button>' +
          '<div class="kartu rapat">' + (hari.length ? hari.map(function (x) {
            var berubah = tutup(x) && x.kas.selisihCatat !== undefined && x.kas.selisihCatat !== x.kas.selisih;
            return '<div class="item"><div class="isi"><div class="t1">' + A.FMT.hariPendek.format(new Date(x.tanggal + 'T12:00:00+07:00')) + ' · ' + NAMA_TEMPAT[x.tempat] + '</div><div class="t2 angka" style="white-space:normal">Tunai ' + rp(x.hitung.tunaiMasuk) + ' · QRIS ' + rp(x.hitung.qrisMasuk) + (x.hitung.keluar ? ' · keluar ' + rp(x.hitung.keluar) : '') + (tutup(x) && x.kas.setorBri ? (x.kas.setorKe === 'TUNAI' ? ' · ke manajer ' : ' · setor ') + rp(x.kas.setorBri) : '') + '</div>' + (x.kas && x.kas.catatan ? '<div class="t2">' + esc(x.kas.catatan) + '</div>' : '') + (berubah ? '<div class="t2" style="color:var(--merah)">Dihitung ulang karena ada nota yang terkirim atau berubah setelah ditutup. Dulu tercatat ' + selisihTeks(x.kas.selisihCatat) + '</div>' : '') + '</div><div class="kolom" style="align-items:flex-end"><b class="angka">' + rp(x.hitung.omzet) + '</b>' + (tutup(x) ? lblSelisih(x.kas.selisih) : '<span class="label kuning">' + (x.kas ? 'Belum ditutup' : 'Tidak dibuka') + '</span>') + '</div></div>';
          }).join('') : '<div class="kosong">' + ik3('dompet') + '<div>Belum ada catatan kas.</div></div>') + '</div>'
      };
    });
  };
  function csvKas(hari, r) {
    unduhCsv([['Tanggal', 'Kasir', 'Omzet', 'Tunai masuk', 'Dikembalikan tunai', 'Uang keluar', 'QRIS masuk', 'Modal awal', 'Seharusnya', 'Uang dihitung', 'Selisih', 'Setor BRI', 'Ke manajer', 'Sisa kas', 'Status', 'Ditutup oleh', 'Catatan']].concat(hari.map(function (x) {
      var k = x.kas || {}, t = k.status === 'tutup';
      return [x.tanggal, NAMA_TEMPAT[x.tempat], x.hitung.omzet, x.hitung.tunaiMasuk, x.hitung.kembaliTunai, x.hitung.keluar, x.hitung.qrisMasuk, k.modalAwal, t ? k.tunaiFisik - k.selisih : (k.modalAwal || 0) + x.hitung.tunaiBersih, t ? k.tunaiFisik : '', t ? k.selisih : '', t && k.setorKe !== 'TUNAI' ? k.setorBri : '', t && k.setorKe === 'TUNAI' ? k.setorBri : '', t ? k.sisaKas : '', k.status || 'tidak dibuka', k.ditutupOleh, k.catatan];
    })), 'kas_' + Core.tglKey(r[0]) + '.csv');
  }

  /* ================= STOK ================= */
  function saringDaftar(id, wadah) {
    var c = document.getElementById(id); if (!c) return;
    var jalan = function () { var q = c.value.toLowerCase().trim().split(/\s+/); S.data[id] = c.value; document.querySelectorAll(wadah + ' [data-cari]').forEach(function (e) { e.style.display = q.every(function (w) { return e.getAttribute('data-cari').indexOf(w) >= 0; }) ? '' : 'none'; }); };
    c.value = S.data[id] || ''; c.oninput = jalan; if (c.value) jalan();
  }
  var SEKALI = 40;
  /* Daftar panjang: baris digambar 40 dulu dan bertambah saat digulir. Pencarian tetap menjangkau semuanya. */
  function daftarBertahap(id, wadah, d, gambar, kosong) {
    var c = document.getElementById(id), w = document.querySelector(wadah), isi, n; if (!w) return;
    var tambah = function () {
      var lama = w.querySelector('.lagi'); if (lama) lama.remove();
      var bagian = isi.slice(n, n + SEKALI); n += bagian.length; w.insertAdjacentHTML('beforeend', bagian.map(gambar).join(''));
      if (n < isi.length) { w.insertAdjacentHTML('beforeend', '<button class="item lagi" type="button"><span class="isi redup kecil" style="text-align:center">' + (isi.length - n) + ' lagi, gulir atau ketuk</span></button>'); var l = w.querySelector('.lagi'); l.onclick = tambah; if (intip) { intip.disconnect(); intip.observe(l); } }
    };
    var intip = window.IntersectionObserver ? new IntersectionObserver(function (e) { if (e.some(function (x) { return x.isIntersecting; })) tambah(); }, { rootMargin: '300px' }) : null;
    var jalan = function () {
      var q = c ? c.value.toLowerCase().trim().split(/\s+/) : ['']; if (c) S.data[id] = c.value;
      isi = d.filter(function (b) { var t = teksCari(b); return q.every(function (x) { return t.indexOf(esc(x)) >= 0; }); }); n = 0; w.innerHTML = isi.length ? '' : kosong; if (isi.length) tambah();
    };
    if (c) { c.value = S.data[id] || ''; c.oninput = jalan; } jalan();
  }
  function pilihKategori(id, d, nilai, fn) {
    var h = {}; d.forEach(function (b) { var k = b.kategori || 'Tanpa kategori'; h[k] = (h[k] || 0) + 1; }); var nama = Object.keys(h).sort(); if (nama.length < 2 && !nilai) return '';
    S.segarKat = S.segarKat || {}; S.segarKat[id] = fn;
    return '<select class="input pilih-kategori" id="' + id + '" aria-label="Kategori"><option value="">Semua kategori (' + d.length + ')</option>' + nama.map(function (k) { return '<option value="' + esc(k) + '"' + (k === nilai ? ' selected' : '') + '>' + esc(k) + ' (' + h[k] + ')</option>'; }).join('') + '</select>';
  }
  function pasangKategori(id) { var s = document.getElementById(id); if (s) s.onchange = function () { S.segarKat[id](s.value); }; }
  function sekategori(k) { return function (b) { return !k || (b.kategori || 'Tanpa kategori') === k; }; }
  function teksCari(b) { return esc((b.nama + ' ' + b.kode + ' ' + (b.barcode || '') + ' ' + (b.kategori || '')).toLowerCase()); }
  function menurutNama(a, b) { return a.nama.localeCompare(b.nama); }
  LAYAR.stok = function (p) {
    return siap().then(function (ok) {
      if (!ok) return null;
      var f = p.f || 'semua', semua = S.kasir.barang.filter(function (b) { return b.aktif; }), nav = peran() === 'pegawai';
      var jenis = { semua: function () { return true; }, menipis: menipis, belum: function (b) { return b.stok === null; }, bahan: function (b) { return b.jenis === 'bahan'; } };
      var chip = [['semua', 'Semua'], ['menipis', 'Menipis'], ['belum', 'Belum dihitung'], ['bahan', 'Bahan']];
      var sebelum = semua.filter(jenis[f]), d = sebelum.filter(sekategori(p.kat)).sort(f === 'menipis' ? function (a, b) { return a.stok - b.stok; } : menurutNama);
      return {
        judul: 'Stok', nav: nav ? 'stok' : null, kembali: !nav,
        html: (manajer() ? '<button class="tombol penuh" ' + act('keOpname', function () { go('opname'); }) + '>' + ik('edit') + 'Hitung fisik stok</button>' : nav || S.perangkat ? '<button class="tombol penuh" ' + act('sHabis', function () { lembarPerlu(null); }) + '>' + ik('catat') + 'Catat barang habis</button>' : '') + bagianAjuan() +
          '<div class="chips" style="margin-top:10px">' + chip.map(function (c) { return '<button class="chip ' + (f === c[0] ? 'aktif' : '') + '" ' + act('sf_' + c[0], function () { go('stok', { f: c[0], kat: p.kat }, { ganti: true }); }) + '>' + c[1] + ' ' + semua.filter(jenis[c[0]]).length + '</button>'; }).join('') + '</div><div class="cari-saring">' + kotakCari('cariStok', 'Cari barang') + pilihKategori('katStok', sebelum, p.kat, function (v) { go('stok', { f: f, kat: v }, { ganti: true }); }) + '</div><div class="kartu rapat" id="dStok"></div>',
        setelah: function () {
          segarBiasa(); pasangKategori('katStok');
          daftarBertahap('cariStok', '#dStok', d, function (b) {
            var isi = '<div class="isi"><div class="t1 lipat">' + esc(b.nama) + '</div><div class="t2">' + esc(b.kode) + ' · ' + esc(NAMA_UNIT[b.unit]) + (b.jenis === 'bahan' ? ' · bahan' : '') + '</div></div>' + (b.stok === null ? '<span class="label abu">Belum dihitung</span>' : '<div class="kolom" style="align-items:flex-end"><b class="angka">' + b.stok + ' ' + esc(b.satuan) + '</b>' + (menipis(b) ? '<span class="label merah">' + (b.stok <= 0 ? 'Habis' : 'Menipis') + '</span>' : '') + '</div>');
            return nav ? '<button class="item" data-cari ' + act('sa_' + b.id, function () { lembarAjukan(b); }) + '>' + isi + ik('plus', 'panah') + '</button>' : '<button class="item" data-cari ' + act('sb_' + b.id, function () { lembarStok(b); }) + '>' + isi + ik('kanan', 'panah') + '</button>';
          }, '<div class="kosong">' + ik3('kotak') + '<div>' + (f === 'menipis' ? 'Tidak ada stok menipis di antara barang yang sudah dihitung.' : 'Tidak ada barang.') + '</div></div>');
        }
      };
    });
  };
  /* Pegawai mencatat barang datang; stok baru bertambah setelah manajer menyetujui */
  function lembarAjukan(b) {
    lembar('<h3>' + esc(b.nama) + '</h3><div class="total-besar angka">' + (b.stok === null ? 'Belum dihitung' : b.stok + ' ' + esc(b.satuan)) + '</div>' + (b.stok === null ? '<p class="redup kecil">Stok barang ini belum pernah dihitung. Minta manajer menghitungnya dulu.</p>' :
      '<h2 style="margin:16px 0 0;font-size:16px">Barang datang?</h2><p class="redup kecil">Isi jumlah yang Anda terima. Stok bertambah setelah manajer menyetujui.</p><div class="medan"><label>Jumlah masuk (' + esc(b.satuan) + ')</label><input class="input angka besar" id="aJml" inputmode="numeric" placeholder="0"></div><div class="medan"><label>Catatan (boleh kosong)</label><input class="input" id="aCat" placeholder="mis. dari agen, 1 dus"></div><button class="tombol penuh besar" id="aOk">' + ik('kirim') + 'Kirim ke manajer</button>') + '<h2 style="margin:22px 0 10px;font-size:16px">Barang habis atau tinggal sedikit?</h2><button class="tombol garis penuh" id="aHabis">' + ik('catat') + 'Masukkan ke daftar belanja</button>', function (el) {
      el.querySelector('#aHabis').onclick = function () { A.tutupLembar(); lembarPerlu(b); };
      var i = el.querySelector('#aJml'); if (!i) return;
      i.oninput = function () { i.value = i.value.replace(/\D/g, '').slice(0, 5); };
      el.querySelector('#aOk').onclick = function () {
        if (!(Number(i.value) > 0)) return toast('Isi jumlahnya.', true);
        this.disabled = true; A.tutupLembar();
        catat({ tipe: 'ajukanMasuk', barangId: b.id, nama: b.nama, jumlah: Number(i.value), catatan: el.querySelector('#aCat').value.trim() }).then(function () { toast('Terkirim ke manajer.'); A.render(); }).catch(galat);
      };
    });
  }

  /* ================= DAFTAR BELANJA ================= */
  var KELAS_ALASAN = { habis: 'merah', hampir: 'kuning', perlu: 'biru' };
  function perluBeli() { return (S.kasir && S.kasir.perlu || []).slice().sort(function (a, b) { return a.waktu < b.waktu ? 1 : -1; }); }
  function unitSaya() { return (S.kasir.tempat || []).reduce(function (a, t) { return a.concat(t === 'BK' ? ['BAKAR'] : ['MART', 'PRINT', 'MERCH']); }, []); }
  function kirimPerlu(x, el) { return catat(Object.assign({ tipe: 'perluBeli' }, x)).then(function () { if (el) A.tutupLembar(); toast(x.nama + ' masuk daftar belanja.'); A.render(); }).catch(galat); }
  /* Tanpa b: pegawai mencari barangnya dulu, atau menulis namanya bila belum terdaftar (mis. arang, gas) */
  function lembarPerlu(b) {
    var unit = b ? b.unit : unitSaya()[0], alasan = 'habis', units = unitSaya();
    lembar('<h3>Catat barang habis</h3>' + '<div id="pbCari"><div class="medan"><label>Barang apa?</label>' + kotakCari('pbQ', 'Ketik nama barang') + '</div><div id="pbHasil"></div></div><div id="pbPilih"></div>' +
      '<div id="pbUnit"' + (b || units.length < 2 ? ' style="display:none"' : '') + '></div>' +
      '<div class="medan"><label>Keadaannya</label><div class="chips lipat" id="pbAlasan">' + Object.keys(Core.ALASAN_BELI).map(function (k) { return '<button class="chip ' + (k === alasan ? 'aktif' : '') + '" data-v="' + k + '">' + Core.ALASAN_BELI[k] + '</button>'; }).join('') + '</div></div>' +
      '<div class="medan"><label>Jumlah atau catatan (boleh kosong)</label><input class="input" id="pbCat" maxlength="120" placeholder="mis. 2 dus, merek yang biasa" autocomplete="off"></div><button class="tombol penuh besar" id="pbOk">' + ik('catat') + 'Masukkan ke daftar belanja</button>', function (el) {
      var q = function (s) { return el.querySelector(s); }, barang = S.kasir.barang.filter(function (x) { return x.aktif; }).sort(menurutNama), c = q('#pbQ');
      var tampil = function () {
        q('#pbCari').style.display = b ? 'none' : '';
        q('#pbPilih').innerHTML = b ? '<div class="terpilih"><div style="min-width:0"><b>' + esc(b.nama) + '</b><div class="redup kecil">' + esc(NAMA_UNIT[b.unit]) + (b.stok === null ? '' : ' · stok tercatat ' + b.stok) + '</div></div><button class="tombol kecil garis" id="pbGanti">Ganti</button></div>' : '';
        if (b) q('#pbGanti').onclick = function () { b = null; tampil(); c.focus(); };
        q('#pbUnit').style.display = b || units.length < 2 ? 'none' : ''; hasil();
      };
      var hasil = function () {
        var kata = c.value.trim().toLowerCase(), h = !kata || b ? [] : barang.filter(function (x) { return cocok(x, kata); }).slice(0, 6);
        q('#pbHasil').innerHTML = h.map(function (x) { return '<button class="hasil-cari" data-id="' + esc(x.id) + '"><span>' + esc(x.nama) + '</span><small class="redup">' + (x.stok === null ? esc(NAMA_UNIT[x.unit]) : 'stok ' + x.stok) + '</small></button>'; }).join('') + (kata && !b ? '<p class="redup kecil" style="margin:8px 2px 0">' + (h.length ? 'Pilih barangnya. Bila tidak ada di sini, tulisan Anda yang dicatat.' : 'Belum terdaftar. Akan dicatat sesuai tulisan Anda.') + '</p>' : '');
      };
      q('#pbUnit').innerHTML = '<div class="medan"><label>Untuk unit</label><div class="chips lipat" id="pbU">' + units.map(function (x) { return '<button class="chip ' + (x === unit ? 'aktif' : '') + '" data-v="' + x + '">' + esc(NAMA_UNIT[x]) + '</button>'; }).join('') + '</div></div>';
      var pilih = function (w, fn) { w.onclick = function (e) { var t = e.target.closest('[data-v]'); if (!t) return; w.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('aktif', x === t); }); fn(t.getAttribute('data-v')); }; };
      pilih(q('#pbAlasan'), function (v) { alasan = v; }); pilih(q('#pbU'), function (v) { unit = v; });
      c.oninput = hasil; q('#pbHasil').onclick = function (e) { var t = e.target.closest('[data-id]'); if (!t) return; b = barang.filter(function (x) { return x.id === t.getAttribute('data-id'); })[0]; tampil(); };
      q('#pbOk').onclick = function () {
        var nama = b ? b.nama : c.value.trim(); if (nama.length < 2) return toast('Tulis atau pilih barangnya dulu.', true);
        this.disabled = true; kirimPerlu({ barangId: b ? b.id : '', nama: nama, unit: b ? b.unit : unit, alasan: alasan, catatan: q('#pbCat').value.trim() }, el);
      };
      tampil();
    });
  }
  function tutupPerlu(x, status) { return catat({ tipe: 'tutupBeli', perluId: x.id, status: status }).then(function () { toast(status === 'dibeli' ? x.nama + ' ditandai sudah dibeli.' : x.nama + ' dihapus dari daftar.'); A.render(); }).catch(galat); }
  function tipisBelumDicatat(f) { var ada = {}; perluBeli().forEach(function (x) { ada[x.barangId] = 1; }); return S.kasir.barang.filter(function (b) { return menipis(b) && !ada[b.id] && (f === 'semua' || b.unit === f); }).sort(function (a, b) { return a.stok - b.stok || menurutNama(a, b); }); }
  function teksBelanja(d, tipis) {
    var per = {}; d.forEach(function (x) { (per[x.unit] = per[x.unit] || []).push('- ' + x.nama + (x.catatan ? ' (' + x.catatan + ')' : '') + (x.alasan === 'habis' ? ', habis' : '')); });
    tipis.forEach(function (b) { (per[b.unit] = per[b.unit] || []).push('- ' + b.nama + ', sisa ' + b.stok); });
    return '*Daftar belanja BINAWA*\n' + fmtTgl(new Date()) + Object.keys(per).map(function (u) { return '\n\n*' + NAMA_UNIT[u] + '*\n' + per[u].join('\n'); }).join('');
  }
  LAYAR.daftarBeli = function (p) {
    return siap().then(function (ok) {
      if (!ok) return null;
      var f = p.f || 'semua', semua = perluBeli(), d = semua.filter(function (x) { return f === 'semua' || x.unit === f; }), luas = peran() === 'manajer' || peran() === 'pengawas', tipis = luas ? tipisBelumDicatat(f) : [], u = pelaku(), banyak = p.n || 20;
      var units = unitSaya(), chip = units.length > 1 ? '<div class="chips" style="margin-top:12px">' + [['semua', 'Semua']].concat(units.map(function (x) { return [x, NAMA_UNIT[x]]; })).map(function (c) { var n = semua.filter(function (x) { return c[0] === 'semua' || x.unit === c[0]; }).length; return '<button class="chip ' + (f === c[0] ? 'aktif' : '') + '" ' + act('db_' + c[0], function () { go('daftarBeli', { f: c[0] }, { ganti: true }); }) + '>' + c[1] + (n ? ' ' + n : '') + '</button>'; }).join('') + '</div>' : '';
      return {
        judul: 'Daftar belanja', kembali: true,
        html: (hanyaLihat() ? '' : '<button class="tombol penuh" ' + act('dbBaru', function () { lembarPerlu(null); }) + '>' + ik('plus') + 'Catat barang habis</button>') + chip +
          '<div class="judul-bagian">Dicatat pegawai (' + d.length + ')</div><div class="kartu rapat" id="dBeli">' + (d.length ? d.map(function (x) {
            var b = x.barangId && S.kasir.barang.filter(function (y) { return y.id === x.barangId; })[0], hapus = !hanyaLihat() && (manajer() || u && String(x.userId) === String(u.id));
            return '<div class="item" style="flex-wrap:wrap"><div class="isi"><div class="t1 lipat">' + esc(x.nama) + '</div>' + (x.catatan ? '<div class="kecil" style="font-weight:600">' + esc(x.catatan) + '</div>' : '') + '<div class="t2" style="white-space:normal">' + esc(NAMA_UNIT[x.unit]) + ' · ' + esc(x.oleh) + ', ' + fmtTgl(x.waktu) + ' ' + fmtJam(x.waktu) + '</div>' + (x.alasan === 'habis' && b && b.stok > 0 ? '<div class="t2" style="color:var(--merah);white-space:normal">Stok tercatat masih ' + b.stok + ', perlu dihitung ulang</div>' : '') + '</div><span class="label ' + KELAS_ALASAN[x.alasan] + '">' + Core.ALASAN_BELI[x.alasan] + '</span>' +
              (hapus ? '<div class="' + (manajer() ? 'grid2' : '') + '" style="width:100%"><button class="tombol kecil garis penuh" ' + act('dbH_' + x.id, function () { tutupPerlu(x, 'batal'); }) + '>Hapus</button>' + (manajer() ? '<button class="tombol kecil kedua penuh" ' + act('dbD_' + x.id, function () { tutupPerlu(x, 'dibeli'); }) + '>' + ik('cek') + 'Sudah dibeli</button>' : '') + '</div>' : '') + '</div>';
          }).join('') : '<div class="kosong">' + ik3('daftar') + '<div>Belum ada catatan. ' + (luas ? 'Pegawai mencatatnya dari Beranda atau Stok.' : 'Catat di sini bila ada barang yang habis.') + '</div></div>') + '</div>' +
          (tipis.length ? '<div class="judul-bagian">Menipis menurut stok (' + tipis.length + ')</div><div class="kartu rapat">' + tipis.slice(0, banyak).map(function (b) {
            return '<div class="item"><div class="isi"><div class="t1 lipat">' + esc(b.nama) + '</div><div class="t2">' + esc(NAMA_UNIT[b.unit]) + '</div></div><span class="label ' + (b.stok <= 0 ? 'merah' : 'kuning') + '">' + (b.stok <= 0 ? 'Habis' : 'Sisa ' + b.stok) + '</span></div>';
          }).join('') + (tipis.length > banyak ? '<button class="item lagi" ' + act('dbLagi', function () { go('daftarBeli', { f: f, n: banyak + 60 }, { ganti: true }); }) + '><span class="isi redup kecil" style="text-align:center">' + (tipis.length - banyak) + ' lagi</span></button>' : '') + '</div>' : '') +
          (luas && (d.length || tipis.length) ? '<div class="grid2" style="margin-top:12px"><button class="tombol garis" ' + act('dbWa', function () { bukaWa('', teksBelanja(d, tipis)); }) + '>' + ik('kirim') + 'Kirim WA</button><button class="tombol garis" ' + act('dbSalin', function () { salin(teksBelanja(d, tipis)); }) + '>' + ik('salin') + 'Salin</button></div>' : '') +
          (manajer() ? '<p class="redup kecil" style="margin:12px 4px">Barang hilang sendiri dari daftar ini setelah belanjanya dicatat di menu Belanja.</p>' : ''),
        setelah: segarBiasa
      };
    });
  };
  /* Tombol di beranda pegawai dan HP unit */
  function pintasBeli() {
    var n = perluBeli().length;
    return '<div class="kartu rapat">' + A.itemMenu('zBeli', 'catat', 'Catat barang habis', n ? n + ' barang sudah di daftar belanja' : 'Masuk daftar belanja manajer', function () { go('daftarBeli'); }) + '</div>';
  }

  function bagianAjuan() {
    var d = (S.kasir.ajuan || []).filter(function (x) { return x.status === 'menunggu'; }); if (!d.length) return '';
    return '<div class="judul-bagian">Barang masuk menunggu persetujuan (' + d.length + ')</div><div class="kartu rapat">' + d.map(function (x) {
      return '<div class="item" style="flex-wrap:wrap"><div class="isi"><div class="t1 lipat">' + esc(x.nama) + '</div><div class="t2" style="white-space:normal">' + esc(x.oleh) + ' · ' + fmtTgl(x.waktu) + ' ' + fmtJam(x.waktu) + (x.catatan ? ' · ' + esc(x.catatan) : '') + '</div></div><b class="angka" style="font-size:20px">+' + x.jumlah + '</b>' +
        (manajer() ? '<div class="grid2" style="width:100%;margin-top:4px"><button class="tombol kecil garis" ' + act('aT_' + x.id, function () { A.konfirmasi('Tolak barang masuk?', x.nama + ', ' + x.jumlah + ' dari ' + x.oleh + '.', 'Tolak', true).then(function (y) { if (y) putuskan(x, false); }); }) + '>Tolak</button><button class="tombol kecil" ' + act('aS_' + x.id, function () { lembarSetuju(x); }) + '>' + ik('cek') + 'Periksa</button></div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function putuskan(x, setuju, jumlah) {
    return A.apiU('masukPutuskan', { id: x.id, setuju: setuju, jumlah: jumlah }).then(function () { toast(setuju ? 'Stok ' + x.nama + ' bertambah ' + jumlah + '.' : 'Ditolak.'); return muatKasir(); }).then(A.render).catch(galat);
  }
  function lembarSetuju(x) {
    var b = S.kasir.barang.filter(function (y) { return y.id === x.barangId; })[0];
    lembar('<h3>' + esc(x.nama) + '</h3><p class="redup kecil">Dicatat ' + esc(x.oleh) + '. Stok sekarang ' + (b && b.stok !== null ? b.stok : 'belum dihitung') + '. Betulkan jumlahnya bila perlu.</p><div class="medan"><label>Jumlah masuk</label><input class="input angka besar" id="tJml" inputmode="numeric" value="' + x.jumlah + '"></div><button class="tombol penuh besar" id="tOk">' + ik('cek') + 'Setujui, tambah stok</button>', function (el) {
      var i = el.querySelector('#tJml'); i.oninput = function () { i.value = i.value.replace(/\D/g, '').slice(0, 5); };
      el.querySelector('#tOk').onclick = function () { if (!(Number(i.value) > 0)) return toast('Isi jumlahnya.', true); this.disabled = true; A.tutupLembar(); putuskan(x, true, Number(i.value)); };
    });
  }
  function lembarStok(b) {
    var jenis = b.stok === null ? 'opname' : 'masuk', belum = b.stok === null;
    lembar('<h3>' + esc(b.nama) + '</h3><div class="total-besar angka">' + (belum ? 'Belum dihitung' : b.stok + ' ' + esc(b.satuan)) + '</div>' +
      (!manajer() ? '' : (belum ? '' : '<div class="chips" id="sJenis" style="margin-top:10px">' + [['masuk', 'Barang masuk'], ['opname', 'Hitung ulang'], ['rusak', 'Rusak'], ['hilang', 'Hilang'], ['pakai', 'Dipakai']].map(function (j) { return '<button class="chip ' + (j[0] === jenis ? 'aktif' : '') + '" data-j="' + j[0] + '">' + j[1] + '</button>'; }).join('') + '</div>') +
        '<div class="medan"><label id="sLabel">' + (belum ? 'Jumlah hasil hitung fisik' : 'Jumlah') + '</label><input class="input angka besar" id="sJml" inputmode="numeric" placeholder="0"></div>' + (belum ? '' : '<div class="medan" id="sCatW"><label>Catatan (boleh kosong)</label><input class="input" id="sCat"></div>') + '<button class="tombol penuh" id="sOk">' + ik('cek') + 'Simpan</button>') +
      '<div class="judul-bagian">Riwayat</div><div id="sRiw" class="muat" style="padding:16px"><div class="putar"></div></div>', function (el) {
      var j = el.querySelector('#sJenis'), i = el.querySelector('#sJml');
      if (j) j.onclick = function (e) {
        var x = e.target.closest('[data-j]'); if (!x) return; jenis = x.getAttribute('data-j');
        j.querySelectorAll('.chip').forEach(function (c) { c.classList.toggle('aktif', c === x); });
        el.querySelector('#sLabel').textContent = jenis === 'opname' ? 'Jumlah hasil hitung fisik' : 'Jumlah'; el.querySelector('#sCatW').style.display = jenis === 'opname' ? 'none' : '';
      };
      if (i) {
        i.oninput = function () { i.value = i.value.replace(/\D/g, '').slice(0, 6); };
        el.querySelector('#sOk').onclick = function () {
          if (i.value === '') return toast('Isi jumlahnya.', true);
          var tombol = this, jml = Number(i.value); tombol.disabled = true;
          /* Nota di HP ini dikirim dulu supaya stok tidak terpotong dua kali */
          A.sinkron().then(function () { return jenis === 'opname' ? A.apiU('stokOpname', { baris: [{ barangId: b.id, jumlah: jml }] }) : A.apiU('stokCatat', { barangId: b.id, jenis: jenis, jumlah: jml, catatan: el.querySelector('#sCat').value }); })
            .then(function () { A.tutupLembar(); toast('Stok tersimpan.'); return muatKasir().then(A.render); }).catch(function (e) { tombol.disabled = false; galat(e); });
        };
      }
      A.apiU('stokRiwayat', { barangId: b.id }).then(function (r) {
        var w = el.querySelector('#sRiw'); if (!w) return; w.className = 'kartu rapat'; w.style.padding = '';
        w.innerHTML = r.mutasi.length ? r.mutasi.map(function (m) { return '<div class="item"><div class="isi"><div class="t1">' + (LABEL_MUTASI[m.jenis] || esc(m.jenis)) + '</div><div class="t2">' + fmtTgl(m.waktu) + ' ' + fmtJam(m.waktu) + ' · ' + esc(m.oleh) + (m.catatan ? ' · ' + esc(m.catatan) : '') + '</div></div><div class="kolom angka" style="align-items:flex-end"><b>' + (m.jumlah > 0 ? '+' : '') + m.jumlah + '</b><span class="redup kecil">' + (m.stokSetelah === null || m.stokSetelah === '' ? '' : 'jadi ' + m.stokSetelah) + '</span></div></div>'; }).join('') : '<div class="kosong kecil">Belum ada perubahan stok.</div>';
      }).catch(function (e) { var w = el.querySelector('#sRiw'); if (w) w.innerHTML = '<span class="redup kecil">' + esc(e.pesan) + '</span>'; });
    });
  }

  LAYAR.opname = function (p) {
    return siap().then(function (ok) {
      if (!ok) return null;
      if (!manajer()) { A.kembali(); return null; }
      var draf = A.muat('bo_opname') || {}, kat = [];
      S.kasir.barang.forEach(function (b) { if (b.aktif && kat.indexOf(b.kategori) < 0) kat.push(b.kategori); }); kat.sort();
      var pilih = p.kat === undefined ? kat[0] : p.kat, d = S.kasir.barang.filter(function (b) { return b.aktif && b.kategori === pilih; }).sort(menurutNama);
      return {
        judul: 'Hitung fisik stok', kembali: true,
        html: '<p class="redup kecil" style="margin:4px">Isi jumlah yang benar-benar ada di rak. Barang yang dikosongkan tidak berubah. Isian tersimpan sementara di HP ini. Lakukan saat kasir sedang tutup.</p><div class="chips">' + kat.map(function (k, i) { return '<button class="chip ' + (k === pilih ? 'aktif' : '') + '" ' + act('ok_' + i, function () { go('opname', { kat: k }, { ganti: true }); }) + '>' + esc(k || 'Tanpa kategori') + '</button>'; }).join('') + '</div>' +
          '<div class="cari-layar">' + kotakCari('cariOp', 'Cari di semua kategori') + '</div><div class="kartu rapat" id="dOp"></div><button class="tombol penuh besar lengket" id="simpanOp"></button>',
        setelah: function () {
          var semua = S.kasir.barang.filter(function (b) { return b.aktif; }).sort(menurutNama), cr = document.getElementById('cariOp'), wadah = document.getElementById('dOp');
          var baris = function (b) { return '<div class="item"><div class="isi"><div class="t1 lipat">' + esc(b.nama) + '</div><div class="t2">' + (b.stok === null ? 'belum pernah dihitung' : 'menurut aplikasi ' + b.stok) + '</div></div><input class="input-mini angka" inputmode="numeric" data-id="' + esc(b.id) + '" value="' + (draf[b.id] === undefined ? '' : Number(draf[b.id])) + '" placeholder="–" aria-label="Jumlah ' + esc(b.nama) + '"></div>'; };
          var gambarOp = function () {
            var q = cr.value.toLowerCase().trim().split(/\s+/), h = cr.value.trim() ? semua.filter(function (b) { var t = teksCari(b); return q.every(function (w) { return t.indexOf(esc(w)) >= 0; }); }) : d;
            wadah.innerHTML = h.slice(0, 200).map(baris).join('') || '<div class="kosong">' + ik3('cari') + '<div>Barang tidak ditemukan.</div></div>';
          };
          cr.oninput = gambarOp; gambarOp();
          var t = document.getElementById('simpanOp'), label = function () { var n = Object.keys(draf).length; t.innerHTML = ik('cek') + 'Simpan ' + n + ' barang'; t.disabled = !n; }; label();
          document.querySelector('main').oninput = function (e) { var id = e.target.getAttribute('data-id'); if (!id) return; e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); if (e.target.value === '') delete draf[id]; else draf[id] = Number(e.target.value); A.simpan('bo_opname', draf); label(); };
          t.onclick = function () {
            t.disabled = true;
            A.sinkron().then(function () { return A.apiU('stokOpname', { baris: Object.keys(draf).map(function (id) { return { barangId: id, jumlah: draf[id] }; }) }); })
              .then(function () { A.simpan('bo_opname', null); toast('Stok ' + Object.keys(draf).length + ' barang tersimpan.'); return muatKasir().then(function () { A.kembali(); }); }).catch(function (e) { t.disabled = false; galat(e); });
          };
        }
      };
    });
  };

  /* ================= DATA BARANG, LAYANAN, MENU ================= */
  LAYAR.barang = function (p) {
    return siap().then(function (ok) {
      if (!ok) return null;
      var f = p.f || 'aktif', lay = f === 'PRINT' || f === 'BAKAR';
      var saring = { aktif: function (b) { return b.aktif && b.jenis !== 'bahan'; }, cek: function (b) { return !!b.perluCek; }, merch: function (b) { return b.unit === 'MERCH'; }, titipan: function (b) { return b.titipan; }, bahan: function (b) { return b.jenis === 'bahan'; }, mati: function (b) { return !b.aktif; } };
      var chip = [['aktif', 'Barang'], ['cek', 'Perlu dilengkapi'], ['PRINT', 'Printing'], ['BAKAR', 'Menu Bakaran'], ['merch', 'Merch'], ['bahan', 'Bahan'], ['titipan', 'Titipan santri'], ['mati', 'Nonaktif']];
      var ambil = function (k) { return k === 'PRINT' || k === 'BAKAR' ? S.kasir.layanan.filter(function (l) { return l.unit === k; }) : S.kasir.barang.filter(saring[k]).sort(menurutNama); };
      var sebelum = ambil(f), isi = lay ? sebelum : sebelum.filter(sekategori(p.kat)), lengkap = manajer() ? kurangHarga() : [];
      return {
        judul: 'Barang & harga', kembali: true,
        html: (lengkap.length ? '<button class="kartu tombol-kartu perhatian" ' + act('bLengkapi', function () { go('lengkapi'); }) + '><div class="status-baris" style="padding:0">' + ik('awas') + '<span class="kecil"><b>' + lengkap.length + ' barang perlu dilengkapi.</b> Ketuk untuk mengisi harganya sekaligus.</span></div></button>' : '') + '<button class="tombol penuh" ' + act('bBaru', function () { if (lay) formLayanan(null, f); else formBarang(null, f === 'bahan'); }) + '>' + ik('plus') + (f === 'PRINT' ? 'Tambah layanan' : f === 'BAKAR' ? 'Tambah menu' : f === 'bahan' ? 'Tambah bahan' : 'Tambah barang') + '</button>' +
          '<div class="chips" style="margin-top:10px">' + chip.map(function (c) { return '<button class="chip ' + (f === c[0] ? 'aktif' : '') + '" ' + act('bf_' + c[0], function () { S.data.cariBrg = ''; go('barang', { f: c[0], kat: p.kat }, { ganti: true }); }) + '>' + c[1] + ' ' + ambil(c[0]).length + '</button>'; }).join('') + '</div>' + '<div class="cari-saring">' + kotakCari('cariBrg', lay ? 'Cari nama' : 'Cari nama, kode, barcode') + (lay ? '' : pilihKategori('katBrg', sebelum, p.kat, function (v) { go('barang', { f: f, kat: v }, { ganti: true }); })) + '</div>' +
          (f === 'cek' ? '<p class="redup kecil" style="margin:8px 4px 0">Barang tanpa harga beli tetap bisa dijual, tetapi labanya belum bisa dihitung.</p>' : '') +
          '<div class="kartu rapat" id="dBrg"></div>',
        setelah: function () {
          segarBiasa(); pasangKategori('katBrg');
          daftarBertahap('cariBrg', '#dBrg', isi, function (b) {
            var info = lay ? (b.tingkat ? ' · job besar ' + esc(b.tingkat) : '') : ' · ' + NAMA_UNIT[b.unit] + (b.titipan ? ' · titipan ' + esc(b.pemilik) : b.hargaBeli ? ' · <span style="white-space:nowrap">beli ' + rp(b.hargaBeli) + '</span>' : '');
            return '<button class="item" style="' + (b.aktif ? '' : 'opacity:.65') + '" data-cari ' + act('be_' + b.id, function () { if (lay) formLayanan(b, f); else formBarang(b); }) + '>' + (b.jenis === 'bahan' ? '' : '<span class="mini-produk">' + gambarProduk(lay ? 'layanan' : 'barang', b) + '</span>') + '<div class="isi"><div class="t1 lipat">' + esc(b.nama) + '</div><div class="t2">' + esc(b.kode) + info + (b.aktif ? '' : ' · nonaktif') + '</div>' + (b.perluCek ? '<div class="t2" style="color:var(--merah);white-space:normal">' + esc(b.perluCek) + '</div>' : '') + '</div><div class="kanan angka">' + (lay ? rp(b.harga) : b.jenis === 'bahan' ? '' : rp(b.hargaJual)) + '</div>' + ik('edit', 'panah') + '</button>';
          }, '<div class="kosong">' + ik3('kotak') + '<div>Tidak ada data.</div></div>');
        }
      };
    });
  };
  /* Barang yang harganya belum lengkap diisi di satu layar. Isian tersimpan sementara di HP. */
  function kurangHarga() { return S.kasir.barang.filter(function (b) { return b.jenis !== 'bahan' && !b.titipan && (b.aktif || b.perluCek) && (b.perluCek || !b.hargaBeli || !(b.hargaJual > 0)); }).sort(menurutNama); }
  /* Tanda selain harga kosong harus dinyatakan benar oleh manajer */
  function cekLain(b) { return String(b.perluCek || '').split(/;\s*/).some(function (x) { return x && x !== 'harga beli kosong' && x !== 'harga jual kosong'; }); }
  LAYAR.lengkapi = function (p) {
    return siap().then(function (ok) {
      if (!ok) return null; if (!manajer()) { A.kembali(); return null; }
      var semua = kurangHarga(), draf = A.muat('bo_lengkapi') || {}, cocok = semua.filter(sekategori(p.kat)).filter(function (b) { var t = teksCari(b); return String(p.q || '').toLowerCase().trim().split(/\s+/).every(function (w) { return t.indexOf(esc(w)) >= 0; }); }), d = cocok.slice(0, p.n || 30);
      return {
        judul: 'Lengkapi harga', kembali: true,
        html: '<p class="redup kecil" style="margin:4px">Isi harga beli per buah. Yang dikosongkan tidak berubah. Barang tanpa harga beli tetap bisa dijual, tetapi labanya terhitung terlalu besar.</p>' + pilihKategori('katLkp', semua, p.kat, function (v) { go('lengkapi', { kat: v }, { ganti: true }); }) + (semua.length > 5 ? '<div class="cari-layar" style="margin-top:10px">' + kotakCari('cariLkp', 'Cari nama atau kode, lalu Enter') + '</div>' : '') +
          (d.length ? d.map(function (b) {
            var x = draf[b.id] || {}, i = esc(b.id), lain = cekLain(b), tanpaNama = /^\(TANPA NAMA/.test(b.nama);
            return '<div class="kartu isian-harga" data-id="' + i + '"><div class="tebal">' + esc(b.nama) + '</div><div class="redup kecil">' + esc(b.kode) + ' · ' + esc(b.kategori || NAMA_UNIT[b.unit]) + '</div>' + (b.perluCek ? '<div class="kecil" style="color:var(--merah)">' + esc(b.perluCek) + '</div>' : '') + (tanpaNama ? '<button class="tautan" ' + act('lkN_' + b.id, function () { formBarang(b); }) + '>Isi namanya</button>' : '') +
              '<div class="grid2"><div class="medan"><label>Harga beli</label><div class="input-rp"><input class="input angka" data-h="beli" inputmode="decimal" value="' + esc(x.beli === undefined ? tampilUang(b.hargaBeli) : x.beli) + '" placeholder="kosong"></div></div><div class="medan"><label>Harga jual</label><div class="input-rp"><input class="input angka" data-h="jual" inputmode="decimal" value="' + esc(x.jual === undefined ? tampilUang(b.hargaJual) : x.jual) + '" placeholder="0"></div></div></div><div class="kecil" data-h="ket"></div>' + (lain && !tanpaNama ? '<label class="cek"><input type="checkbox" data-h="benar" ' + (x.benar ? 'checked' : '') + '>Sudah benar, hapus tandanya</label>' : '') + '</div>';
          }).join('') + (cocok.length > d.length ? '<button class="tombol garis penuh" ' + act('lkLagi', function () { go('lengkapi', { kat: p.kat, q: p.q, n: d.length + 30 }, { ganti: true }); }) + '>Tampilkan ' + Math.min(30, cocok.length - d.length) + ' lagi dari ' + (cocok.length - d.length) + '</button>' : '') + '<button class="tombol penuh besar lengket" id="lkOk"></button>' : '<div class="kartu kosong">' + ik3('cek') + '<div>' + (semua.length ? 'Tidak ada yang cocok.' : 'Semua harga barang sudah lengkap.') + '</div></div>'),
        setelah: function () {
          pasangKategori('katLkp'); var cl = document.getElementById('cariLkp'); if (cl) { cl.value = p.q || ''; cl.onchange = function () { if (cl.value !== (p.q || '')) go('lengkapi', { kat: p.kat, q: cl.value }, { ganti: true }); }; }
          var t = document.getElementById('lkOk'); if (!t) return;
          var asal = {}; semua.forEach(function (b) { asal[b.id] = b; });
          var siapKirim = function () { return Object.keys(draf).filter(function (id) { return asal[id]; }).map(function (id) { var x = draf[id], b = asal[id], o = { id: id }, beli = x.beli === undefined ? '' : uang(x.beli), jual = x.jual === undefined ? '' : uang(x.jual); if (beli !== '' && beli !== b.hargaBeli) o.hargaBeli = beli; if (jual !== '' && jual !== b.hargaJual) o.hargaJual = jual; if (x.benar || (b.perluCek && !cekLain(b) && Object.keys(o).length > 1 && (o.hargaBeli || b.hargaBeli) > 0 && (o.hargaJual || b.hargaJual) > 0)) o.benar = true; return o; }).filter(function (o) { return Object.keys(o).length > 1; }); };
          var label = function () { var n = siapKirim().length; t.innerHTML = ik('cek') + 'Simpan ' + n + ' barang'; t.disabled = !n; };
          var nilai = function (k) { var q = function (s) { return k.querySelector('[data-h="' + s + '"]'); }, m = uang(q('beli').value), j = uang(q('jual').value); q('ket').innerHTML = m !== '' && m > 0 && j ? j > m ? '<span class="redup">Laba ' + rp(j - m) + ' per buah</span>' : '<span style="color:var(--merah)">Harga jual tidak lebih besar dari harga beli.</span>' : ''; };
          document.querySelectorAll('.isian-harga').forEach(nilai); label();
          document.querySelector('main').oninput = function (e) {
            var k = e.target.closest('.isian-harga'), h = e.target.getAttribute('data-h'); if (!k || !h) return; var id = k.getAttribute('data-id'), x = draf[id] = draf[id] || {};
            if (h === 'benar') x.benar = e.target.checked; else x[h] = e.target.value; A.simpan('bo_lengkapi', draf); nilai(k); label();
          };
          t.onclick = function () {
            var b = siapKirim(); t.disabled = true;
            A.apiU('barangLengkapi', { baris: b }).then(function (r) { A.simpan('bo_lengkapi', null); toast(r.jumlah + ' barang tersimpan.'); return muatKasir(); }).then(A.render).catch(function (e) { t.disabled = false; galat(e); });
          };
        }
      };
    });
  };
  /* Harga beli boleh pecahan (mis. 791,6); titik = pemisah ribuan */
  function uang(v) { v = String(v || '').replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, ''); return v === '' ? '' : Number(v); }
  function tampilUang(v) { return v ? Number(v).toLocaleString('id-ID', { maximumFractionDigits: 2 }) : ''; }
  function medanRp(id, label, v) { return '<div class="medan"><label>' + label + '</label><div class="input-rp"><input class="input angka" id="' + id + '" inputmode="decimal" value="' + tampilUang(v) + '" placeholder="0"></div></div>'; }
  function simpanMaster(aksi, data, tombol, foto) {
    tombol.disabled = true;
    A.apiU(aksi, data).then(function (r) {
      if (foto === undefined) return;
      var jenis = aksi === 'layananSimpan' ? 'layanan' : 'barang';
      return A.apiU('fotoBarangSimpan', { jenis: jenis, id: r.id, foto: foto }).then(function (h) {
        if (!foto) { delete FOTO[h.id]; return tulisFoto([], [h.id]); }
        FOTO[h.id] = { id: h.id, v: h.versi, foto: foto }; return tulisFoto([FOTO[h.id]]);
      }).catch(function (e) { return 'Data tersimpan, tetapi fotonya belum. ' + (e.pesan || 'Coba lagi.'); });
    }).then(function (kurang) { A.tutupLembar(); toast(typeof kurang === 'string' ? kurang : 'Tersimpan.', typeof kurang === 'string'); return muatKasir().then(A.render); }).catch(function (e) { tombol.disabled = false; galat(e); });
  }
  function formBarang(b, bahan) {
    b = b || { id: '', nama: '', barcode: '', unit: bahan ? 'BAKAR' : 'MART', jenis: bahan ? 'bahan' : 'barang', kategori: '', satuan: 'Pcs', hargaBeli: '', hargaJual: '', stokMin: null, titipan: false, pemilik: '', hargaSetor: '', aktif: true, catatan: '' };
    var kat = {}; S.kasir.barang.forEach(function (x) { if (x.kategori) kat[x.kategori] = 1; });
    var dagang = b.jenis !== 'bahan', units = dagang ? ['MART', 'MERCH'] : ['PRINT', 'BAKAR'];
    lembar('<h3>' + (b.id ? 'Ubah ' + esc(b.kode || 'barang') : 'Tambah ' + (dagang ? 'barang' : 'bahan')) + '</h3>' + (b.perluCek ? '<div class="status-baris kecil" style="color:var(--merah)">' + ik('awas') + '<span>' + esc(b.perluCek) + '</span></div>' : '') +
      (dagang ? isianFoto() : '') + '<div class="medan"><label>Nama</label><input class="input" id="gNama" value="' + esc(/^\(TANPA NAMA/.test(b.nama) ? '' : b.nama) + '"></div>' +
      '<div class="medan"><label>Unit</label><div class="chips" id="gUnit">' + units.map(function (u) { return '<button class="chip ' + (u === b.unit ? 'aktif' : '') + '" data-u="' + u + '">' + NAMA_UNIT[u] + '</button>'; }).join('') + '</div></div>' +
      (dagang ? '<div class="medan"><label>Barcode (boleh kosong)</label><div class="baris"><input class="input angka" id="gBar" inputmode="numeric" value="' + esc(b.barcode) + '"><button class="tombol kedua" id="gScan" aria-label="Scan">' + ik('scan') + '</button></div></div>' +
        '<label class="saklar"><span>Titipan santri (bagi hasil)</span><input type="checkbox" id="gTitip" ' + (b.titipan ? 'checked' : '') + '></label><div id="gTitipIsi"><div class="medan"><label>Pemilik</label><input class="input" id="gPemilik" value="' + esc(b.pemilik) + '"></div>' + medanRp('gSetor', 'Harga setor ke pemilik', b.hargaSetor) + '</div>' : '') +
      '<div class="' + (dagang ? 'grid2' : '') + '"><div id="gBeliIsi">' + medanRp('gBeli', 'Harga beli', b.hargaBeli) + '</div>' + (dagang ? medanRp('gJual', 'Harga jual', b.hargaJual) : '') + '</div>' + (dagang ? '<div class="redup kecil" id="gLaba"></div>' : '') +
      '<div class="grid2"><div class="medan"><label>Kategori</label><input class="input" id="gKat" list="dKat" value="' + esc(b.kategori) + '"><datalist id="dKat">' + Object.keys(kat).sort().map(function (k) { return '<option value="' + esc(k) + '">'; }).join('') + '</datalist></div><div class="medan"><label>Satuan</label><input class="input" id="gSat" value="' + esc(b.satuan) + '"></div></div>' +
      '<div class="medan"><label>Beri tanda menipis bila stok tinggal</label><input class="input angka" id="gMin" inputmode="numeric" value="' + (b.stokMin === null ? '' : esc(b.stokMin)) + '" placeholder="' + esc(A.setel().stokMinBawaan) + ' (bawaan)"></div>' +
      '<label class="saklar"><span>Aktif' + (dagang ? ' (tampil di kasir)' : '') + '</span><input type="checkbox" id="gAktif" ' + (b.aktif ? 'checked' : '') + '></label><button class="tombol penuh besar" id="gOk">' + ik('cek') + 'Simpan</button>', function (el) {
      var q = function (s) { return el.querySelector(s); }, unit = b.unit, kf = { fotoBaru: b.fotoBaru };
      if (dagang) pasangIsianFoto(el, 'barang', b, kf);
      q('#gUnit').onclick = function (e) { var x = e.target.closest('[data-u]'); if (!x) return; unit = x.getAttribute('data-u'); el.querySelectorAll('#gUnit .chip').forEach(function (c) { c.classList.toggle('aktif', c === x); }); };
      var segar = function () {
        if (!dagang) return;
        var t = q('#gTitip').checked; q('#gTitipIsi').style.display = t ? '' : 'none'; q('#gBeliIsi').style.display = t ? 'none' : '';
        var m = uang(q(t ? '#gSetor' : '#gBeli').value), j = uang(q('#gJual').value);
        q('#gLaba').innerHTML = m !== '' && j ? (j > m ? 'Laba ' + rp(j - m) + ' per ' + esc(q('#gSat').value) : '<span style="color:var(--merah)">Harga jual tidak lebih besar dari harga ' + (t ? 'setor' : 'beli') + '.</span>') : '';
      };
      var kumpul = function () {
        return { id: b.id, nama: q('#gNama').value, unit: unit, jenis: b.jenis, barcode: dagang ? q('#gBar').value.trim() : '', titipan: dagang && q('#gTitip').checked, pemilik: dagang ? q('#gPemilik').value : '', hargaSetor: dagang ? uang(q('#gSetor').value) : '', hargaBeli: uang(q('#gBeli').value), hargaJual: dagang ? uang(q('#gJual').value) : 0, kategori: q('#gKat').value, satuan: q('#gSat').value, stokMin: q('#gMin').value === '' ? null : angka(q('#gMin').value), aktif: q('#gAktif').checked, catatan: b.catatan || '' };
      };
      /* Barang nonaktif karena belum berharga langsung aktif begitu harga jualnya diisi */
      if (dagang && b.id && !b.aktif && !(b.hargaJual > 0)) q('#gJual').addEventListener('input', function () { q('#gAktif').checked = uang(q('#gJual').value) > 0; });
      el.oninput = segar; el.onchange = segar; segar();
      /* Lembar scan menggantikan formulir ini, jadi isian dibawa kembali setelahnya */
      if (dagang) q('#gScan').onclick = function () { var isi = kumpul(); isi.kode = b.kode; isi.perluCek = b.perluCek; isi.fotoBaru = kf.fotoBaru; pindaiKamera(function (kode) { isi.barcode = kode; formBarang(isi); }); };
      q('#gOk').onclick = function () { simpanMaster('barangSimpan', kumpul(), this, kf.fotoBaru); };
    });
  }
  function formLayanan(l, unit) {
    l = l || { id: '', nama: '', satuan: unit === 'BAKAR' ? 'pcs' : 'lembar', harga: '', hargaMin: 0, tingkat: '', aktif: true };
    lembar('<h3>' + (l.id ? 'Ubah ' + esc(l.nama) : 'Tambah ' + (unit === 'BAKAR' ? 'menu' : 'layanan')) + '</h3>' + isianFoto() + '<div class="medan"><label>Nama</label><input class="input" id="yNama" value="' + esc(l.nama) + '"></div><div class="grid2">' + medanRp('yHarga', 'Harga', l.harga) + '<div class="medan"><label>Satuan</label><input class="input" id="ySat" value="' + esc(l.satuan) + '"></div></div>' +
      (unit === 'PRINT' ? medanRp('yMin', 'Paling sedikit per pesanan (mis. 1 lembar = 500)', l.hargaMin) : '') +
      '<label class="saklar"><span>Aktif (tampil di kasir)</span><input type="checkbox" id="yAktif" ' + (l.aktif ? 'checked' : '') + '></label><button class="tombol penuh besar" id="yOk">' + ik('cek') + 'Simpan</button>', function (el) {
      var q = function (s) { return el.querySelector(s); }, kf = {};
      pasangIsianFoto(el, 'layanan', l.id ? l : { unit: unit, nama: '' }, kf);
      q('#yOk').onclick = function () {
        simpanMaster('layananSimpan', { id: l.id, unit: unit, nama: q('#yNama').value, satuan: q('#ySat').value, harga: uang(q('#yHarga').value), hargaMin: q('#yMin') ? uang(q('#yMin').value) || 0 : l.hargaMin, tingkat: l.tingkat, aktif: q('#yAktif').checked }, this, kf.fotoBaru);
      };
    });
  }

  /* ================= RINGKASAN BERANDA & HP UNIT ================= */
  function ringkasJualan() {
    if (!S.kasir) return '';
    var t = hariIni(), h = ['MP', 'BK'].map(function (x) { return Core.hitungKas(S.kasir.nota, x, t, S.kasir.keluar); }), j = function (k) { return h[0][k] + h[1][k]; }, bon = kelompokBon('semua'), tipis = S.kasir.barang.filter(menipis).length;
    return '<div class="judul-bagian">Penjualan hari ini</div><button class="kartu tombol-kartu" ' + act('keNota', function () { go('riwayatNota'); }) + '>' + ik3('uang', 'sudut') + '<div class="total-besar angka">' + rp(j('omzet')) + '</div><div class="redup kecil">' + j('jumlahNota') + ' nota · Mart + Printing ' + rp(h[0].omzet) + ' · Bakaran ' + rp(h[1].omzet) + '</div><div class="grid3"><div><small>Tunai masuk</small><b class="angka">' + rp(j('tunaiMasuk')) + '</b></div><div><small>QRIS (BRI)</small><b class="angka">' + rp(j('qrisMasuk')) + '</b></div><div><small>Bon hari ini</small><b class="angka">' + rp(j('belum')) + '</b></div></div></button>' +
      '<div class="grid2"><button class="stat kuning" ' + act('keBon', function () { go('bon'); }) + '>' + ik3('buku') + '<div class="n angka" style="font-size:21px">' + rp(bon.reduce(function (s, o) { return s + o.total; }, 0)) + '</div><div class="k">Belum dibayar ' + bon.length + ' orang</div></button><button class="stat merah" ' + act('keTipis', function () { go('stok', { f: 'menipis' }); }) + '>' + ik3('kotak') + '<div class="n angka" style="font-size:21px">' + tipis + '</div><div class="k">Stok menipis</div></button></div>';
  }
  /* Kartu di beranda manajer dan pengawas: hal yang butuh dilihat hari ini */
  function kartuPeriksa() {
    if (!S.kasir) return '';
    var d = [], n = S.kasir.perluPeriksa || 0, a = (S.kasir.ajuan || []).filter(function (x) { return x.status === 'menunggu'; }).length, baris = function (kunci, ikon, teks, ket, fn) { return '<button class="item" ' + act(kunci, fn) + '><div class="ikon-bulat">' + ik3(ikon) + '</div><div class="isi"><div class="t1">' + teks + '</div><div class="t2">' + ket + '</div></div>' + ik('kanan', 'panah') + '</button>'; };
    if (n) d.push(baris('pkNota', 'awas', n + ' nota perlu diperiksa', 'Dibatalkan, dikembalikan, atau harganya lain', function () { go('periksa'); }));
    if (a && manajer()) d.push(baris('pkMasuk', 'kotak', a + ' barang masuk menunggu', 'Dicatat pegawai, belum menambah stok', function () { go('stok'); }));
    var pb = perluBeli(), hb = pb.filter(function (x) { return x.alasan === 'habis'; }).length;
    if (pb.length) d.push(baris('pkBeli', 'catat', pb.length + ' barang di daftar belanja', hb ? hb + ' di antaranya habis' : 'Dicatat pegawai', function () { go('daftarBeli'); }));
    S.kasir.kas.filter(function (k) { return k.status === 'buka' && k.tanggal < hariIni(); }).forEach(function (k) { d.push(baris('pkKas_' + k.id, 'dompet', 'Kas ' + NAMA_TEMPAT[k.tempat] + ' belum ditutup', tglTeks(k.tanggal), function () { go('kasHarian', { tempat: k.tempat, tanggal: k.tanggal }); })); });
    return d.length ? '<div class="judul-bagian">Perlu diperiksa</div><div class="kartu rapat">' + d.join('') + '</div>' : '';
  }
  LAYAR.periksa = function () {
    return A.apiU('notaPeriksa').then(function (d) {
      var nota = d.nota.sort(function (a, b) { return a.waktu < b.waktu ? 1 : -1; }); S.data.nota = nota;
      var sebab = function (n) {
        var s = [], c = String(n.catatan || '');
        if (n.status === 'batal') s.push('Dibatalkan ' + (n.dibatalkanOleh || '') + ': ' + (n.alasanBatal || ''));
        (n.retur || []).forEach(function (r) { s.push(r.jumlah + '× ' + (n.items[r.no] || {}).nama + ' dikembalikan: ' + r.alasan); });
        if (c) s.push(c);
        return s.join('. ');
      };
      var tandai = function (ids) { A.apiU('notaDiperiksa', { ids: ids }).then(function () { if (S.kasir) S.kasir.perluPeriksa = Math.max(0, (S.kasir.perluPeriksa || 0) - ids.length); toast('Ditandai sudah diperiksa.'); A.render(); }).catch(galat); };
      return {
        judul: 'Perlu diperiksa', kembali: true,
        html: '<p class="redup kecil" style="margin:4px">Nota 31 hari terakhir yang dibatalkan, dikembalikan, memakai harga manual, atau harganya berbeda dari daftar.</p>' +
          (manajer() && nota.length > 1 ? '<button class="tombol garis penuh" ' + act('pSemua', function () { A.konfirmasi('Tandai semua?', nota.length + ' nota dianggap sudah Anda periksa.', 'Tandai').then(function (y) { if (y) tandai(nota.slice(0, 200).map(function (n) { return n.id; })); }); }) + '>' + ik('cek') + 'Tandai semua sudah diperiksa</button>' : '') +
          (nota.length ? nota.map(function (n) {
            return '<div class="kartu"><div class="baris antara"><div><b>' + esc(n.kasirNama) + '</b><div class="redup kecil">' + fmtTgl(n.waktu) + ' ' + fmtJam(n.waktu) + ' · ' + NAMA_TEMPAT[n.tempat] + '</div></div><div class="kolom" style="align-items:flex-end"><b class="angka">' + rp(n.total) + '</b>' + lblMetode(n) + '</div></div><div class="status-baris kecil">' + ik('awas') + '<span>' + esc(sebab(n)) + '</span></div><div class="baris"><button class="tombol kecil garis" style="flex:1" ' + act('pl_' + n.id, function () { go('notaDetail', { id: n.id }); }) + '>Lihat nota</button>' + (manajer() ? '<button class="tombol kecil kedua" style="flex:1" ' + act('pt_' + n.id, function () { tandai([n.id]); }) + '>' + ik('cek') + 'Selesai</button>' : '') + '</div></div>';
          }).join('') : '<div class="kartu kosong">' + ik3('cek') + '<div>Tidak ada yang perlu diperiksa.</div></div>')
      };
    });
  };
  /* Uang QRIS menurut kasir dibandingkan dengan yang benar-benar masuk menurut GoPay Merchant / BRI */
  LAYAR.cocokQris = function (p) {
    var periode = p.periode || 'minggu', r = A.rentang(periode);
    return A.apiU('qrisDaftar', { dari: Core.tglKey(r[0]), sampai: Core.tglKey(new Date(r[1].getTime() - 1)) }).then(function (d) {
      var beda = d.hari.reduce(function (s, h) { return s + (h.masuk === null ? 0 : h.masuk - h.sistem); }, 0), belum = d.hari.filter(function (h) { return h.masuk === null && h.sistem > 0; }).length;
      return {
        judul: 'Cocokkan QRIS', kembali: true,
        html: '<div class="chips">' + [['minggu', '7 hari'], ['bulan', 'Bulan ini'], ['bulanLalu', 'Bulan lalu']].map(function (c) { return '<button class="chip ' + (periode === c[0] ? 'aktif' : '') + '" ' + act('qp_' + c[0], function () { go('cocokQris', { periode: c[0] }, { ganti: true }); }) + '>' + c[1] + '</button>'; }).join('') + '</div><p class="redup kecil" style="margin:4px">Buka GoPay Merchant, lihat jumlah transaksi per hari (sebelum potongan biaya), lalu isi di sini. Selisih berarti ada kasir menekan "sudah masuk" padahal belum, atau ada pembayaran yang lupa dicatat.</p>' +
          '<div class="grid2"><div class="stat ' + (beda ? 'merah' : 'hijau') + '"><div class="n angka" style="font-size:21px">' + (beda > 0 ? '+' : '') + rp(beda) + '</div><div class="k">Jumlah selisih</div></div><div class="stat kuning"><div class="n angka" style="font-size:21px">' + belum + '</div><div class="k">Hari belum dicocokkan</div></div></div>' +
          '<div class="kartu rapat" style="margin-top:12px">' + (d.hari.length ? d.hari.map(function (h) {
            var s = h.masuk === null ? null : h.masuk - h.sistem, isi = '<div class="isi"><div class="t1">' + A.FMT.hariPendek.format(new Date(h.tanggal + 'T12:00:00+07:00')) + '</div><div class="t2 angka" style="white-space:normal">Menurut kasir ' + rp(h.sistem) + (h.masuk === null ? '' : ' · masuk ' + rp(h.masuk)) + (h.catatan ? ' · ' + esc(h.catatan) : '') + '</div></div>' + (s === null ? '<span class="label abu">Belum</span>' : lblSelisih(s));
            return manajer() ? '<button class="item" ' + act('qh_' + h.tanggal, function () { lembarCocok(h); }) + '>' + isi + ik('edit', 'panah') + '</button>' : '<div class="item">' + isi + '</div>';
          }).join('') : '<div class="kosong">' + ik3('hp') + '<div>Belum ada pembayaran QRIS.</div></div>') + '</div>'
      };
    });
  };
  function lembarCocok(h) {
    lembar('<h3>QRIS ' + tglTeks(h.tanggal) + '</h3>' + barisUang('Menurut kasir', h.sistem) + '<div class="medan"><label>Masuk menurut GoPay Merchant</label><div class="input-rp"><input class="input angka besar" id="qMasuk" inputmode="numeric" placeholder="0" value="' + (h.masuk === null ? '' : formatRibuan(h.masuk) || '0') + '"></div></div><div class="kembalian"><span>Selisih</span><b id="qSel">–</b></div><div class="medan"><label>Catatan (boleh kosong)</label><input class="input" id="qCat" value="' + esc(h.catatan) + '"></div><button class="tombol penuh besar" id="qOk">' + ik('cek') + 'Simpan</button>', function (el) {
      var i = el.querySelector('#qMasuk'), segar = function () { el.querySelector('#qSel').innerHTML = i.value === '' ? '–' : lblSelisih(angka(i.value) - h.sistem); };
      i.oninput = function () { i.value = formatRibuan(i.value.replace('-', '')); segar(); }; segar();
      el.querySelector('#qOk').onclick = function () {
        if (i.value === '') return toast('Isi jumlah yang masuk.', true);
        var b = this; b.disabled = true;
        A.apiU('qrisSimpan', { tanggal: h.tanggal, masuk: angka(i.value), catatan: el.querySelector('#qCat').value.trim() }).then(function () { A.tutupLembar(); toast('Tersimpan.'); A.render(); }).catch(function (e) { b.disabled = false; galat(e); });
      };
    });
  }
  function menuKasir() {
    var m = A.itemMenu, man = manajer();
    return m('zKas', 'dompet', 'Laci kasir', 'Modal awal, tutup kas, selisih', function () { go('kasHarian'); }) + m('zNota', 'struk', 'Riwayat transaksi', 'Cari nota, kirim ulang struk' + (man ? ', batalkan' : ''), function () { go('riwayatNota'); }) + m('zBon', 'buku', 'Bon belum bayar', 'Rekap per nama, teks pengingat', function () { go('bon'); }) +
      m('zPeriksa', 'awas', 'Perlu diperiksa', 'Nota batal, retur, dan harga berbeda', function () { go('periksa'); }) + m('zQris', 'qris', 'Cocokkan QRIS', 'Bandingkan dengan GoPay Merchant', function () { go('cocokQris'); });
  }
  function menuStok() {
    var m = A.itemMenu, man = manajer();
    var nb = perluBeli().length;
    return m('zBeli', 'catat', 'Daftar belanja', nb ? nb + ' barang dicatat habis atau perlu dibeli' : 'Barang habis dan perlu dibeli', function () { go('daftarBeli'); }) + m('zStok', 'kotak', 'Stok', man ? 'Barang masuk, rusak, hitung fisik' : 'Lihat stok dan yang menipis', function () { go('stok'); }) + (man ? m('zBarang', 'label', 'Barang & harga', 'Barang, layanan print, menu Bakaran', function () { go('barang'); }) : '');
  }
  LAYAR.unitMenu = function () {
    var u = S.unitUser; if (!u) { go('unitRoster', {}, { akar: true }); return null; }
    var a = A.sesiAktif(u.id), masuk = !(a && !a.kadaluarsa);
    return {
      judul: S.perangkat.nama, nav: 'unitMenu',
      html: '<div class="hero" style="padding:16px 20px">' + '<div class="sapaan">' + A.sapaan() + ',</div><div class="nama">' + esc(u.nama) + '</div><span class="lencana ' + (masuk ? '' : 'kuning') + '">' + (masuk ? 'Belum absen' : 'Bertugas sejak ' + fmtJam(a.masuk)) + '</span></div>' +
        '<div id="wadahTahan">' + A.kartuTertahan() + '</div><button class="tombol-absen ' + (masuk ? '' : 'pulang') + '" ' + act('uAbsen', function () { go('absen', { userId: u.id, nama: u.nama, mode: masuk ? 'masuk' : 'pulang', unitOpsi: [S.perangkat.unit] }); }) + '>' + ik(masuk ? 'masuk' : 'keluar') + (masuk ? 'Absen Masuk' : 'Absen Pulang') + '</button>' +
        '<button class="tombol penuh besar kuning" style="margin-top:12px" ' + act('uKasir', function () { go('kasir', {}, { akar: true }); }) + '>' + ik3('keranjang') + 'Buka kasir</button><div class="kartu rapat">' + A.itemMenu('uKas', 'dompet', 'Laci kasir', 'Modal awal dan tutup kas', function () { go('kasHarian'); }) + A.itemMenu('uNota', 'struk', 'Riwayat transaksi', 'Nota hari ini', function () { go('riwayatNota'); }) + '</div>' + pintasBeli()
    };
  };

  A.kasirAlat = { siap: siap, muat: muatKasir, barisUang: barisUang, isianUang: isianUang, uang: uang, unduh: unduh, salin: salin, bukaWa: bukaWa, lblUnit: lblUnit, lblSelisih: lblSelisih, galat: galat, tglTeks: tglTeks, hariIni: hariIni };
  A.muatKasir = muatKasir; A.ringkasJualan = ringkasJualan; A.menuKasir = menuKasir; A.menuStok = menuStok; A.pintasBeli = pintasBeli; A.kartuPeriksa = kartuPeriksa; A.pindaiKamera = pindaiKamera; A.kejadianKasir = kejadianKasir;
  A.kosongkanKasir = function () { S.kasir = null; S.keranjang = { MP: [], BK: [] }; A.simpan('bo_kasir', null); };
}
