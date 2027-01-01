/* =====================================================================
 * BINAWA OFFICE — INTI (core.js)
 * Logika yang dipakai bersama oleh server (Google Apps Script) dan
 * aplikasi di HP (mode demo & perhitungan offline).
 * Jangan diubah di salah satu tempat saja: file ini disalin otomatis
 * ke Code.gs saat paket dibuat.
 * ===================================================================== */
var Core = (function () {
  'use strict';

  var VERSI = '3.2.0';
  var TZ_OFFSET_MENIT = 7 * 60; // WIB (UTC+7), Indonesia tidak memakai jam musim panas
  var HARI = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

  var UNIT_JAGA = { MP: 'Mart & Printing', BK: 'Bakaran' };
  var UNIT_LABA = [
    { kode: 'MART', nama: 'Mart' },
    { kode: 'PRINT', nama: 'Printing' },
    { kode: 'BAKAR', nama: 'Bakaran' },
    { kode: 'MERCH', nama: 'Merch' }
  ];

  /* Jadwal operasional BINAWA (Sabtu libur penuh). hari: 0 = Ahad ... 6 = Sabtu */
  var JADWAL_AWAL = [];
  [1, 2, 3, 5].forEach(function (h) {
    JADWAL_AWAL.push({ hari: h, sesi: 'Pagi', buka: '06:00', tutup: '08:00' });
    JADWAL_AWAL.push({ hari: h, sesi: 'Siang', buka: '13:00', tutup: '15:00' });
    JADWAL_AWAL.push({ hari: h, sesi: 'Malam', buka: '20:30', tutup: '22:00' });
  });
  JADWAL_AWAL.push({ hari: 4, sesi: 'Pagi', buka: '06:00', tutup: '08:00' });
  JADWAL_AWAL.push({ hari: 4, sesi: 'Siang', buka: '13:00', tutup: '15:00' });
  JADWAL_AWAL.push({ hari: 4, sesi: 'Malam', buka: '19:45', tutup: '21:45' });
  JADWAL_AWAL.push({ hari: 0, sesi: 'Pagi', buka: '07:30', tutup: '09:30' });
  JADWAL_AWAL.push({ hari: 0, sesi: 'Sore', buka: '15:30', tutup: '17:20' });
  JADWAL_AWAL.push({ hari: 0, sesi: 'Malam', buka: '20:30', tutup: '22:00' });

  var PENGATURAN_AWAL = {
    namaUsaha: 'BINAWA',
    /* Isi QRIS statis BINAWA (GoPay Merchant, NMID ID1026627014545), dibaca dari gambar cetaknya */
    qrisIsi: '00020101021126610014COM.GO-JEK.WWW01189360091439161209640210G9161209640303UMI51440014ID.CO.QRIS.WWW0215ID10266270145450303UMI5204581253033605802ID5906Binawa6008SEMARANG61055018562070703A016304773B',
    toleransiMenit: 10,          // terlambat dihitung setelah lewat menit ini
    lemburMaksMenit: 120,        // absen pulang masih bisa sampai menit ini setelah jam tutup
    durasiDefaultJam: 2,         // lupa pulang di luar jadwal: ditutup setelah jam ini
    persenGaji: 60,
    persenOperasional: 30,
    persenSaving: 10,
    persenPegawai: 60,           // bagian pegawai dari pos gaji; sisanya untuk manajer
    logoutHpUnitMenit: 5,
    lokasiLat: '',
    lokasiLng: '',
    radiusMeter: 150,
    wajibFoto: true,
    strukKepala: 'BINAWA Printing & Mart',
    strukKepalaBakaran: 'BINAWA Bakaran',
    strukKaki: 'Terima kasih, jazakumullah khairan.',
    diskonMaksPersen: 50,        // batas diskon job besar Printing untuk pegawai
    kodeUsaha: '',               // kosong = daftar nama tampil langsung di layar masuk
    waLaporan: '',               // nomor WhatsApp tujuan laporan, mis. pengasuh
    stokMinBawaan: 3             // batas stok menipis bila barang tidak punya batas sendiri
  };

  /* ---------------------------------------------------------------
   * SHA-256 & HMAC (JavaScript murni, agar sama di server dan HP)
   * --------------------------------------------------------------- */
  function utf8Bytes(str) {
    var out = [], i, c;
    str = String(str);
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        c = 0x10000 + ((c - 0xd800) << 10) + (str.charCodeAt(++i) - 0xdc00);
      }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  var K256 = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  function sha256Bytes(bytes) {
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var l = bytes.length, msg = bytes.slice(), i, j;
    msg.push(0x80);
    while ((msg.length % 64) !== 56) msg.push(0);
    var bitLenHi = Math.floor(l / 0x20000000), bitLenLo = (l * 8) >>> 0;
    msg.push((bitLenHi >>> 24) & 255, (bitLenHi >>> 16) & 255, (bitLenHi >>> 8) & 255, bitLenHi & 255);
    msg.push((bitLenLo >>> 24) & 255, (bitLenLo >>> 16) & 255, (bitLenLo >>> 8) & 255, bitLenLo & 255);
    var W = new Array(64);
    for (i = 0; i < msg.length; i += 64) {
      for (j = 0; j < 16; j++) W[j] = (msg[i + 4 * j] << 24) | (msg[i + 4 * j + 1] << 16) | (msg[i + 4 * j + 2] << 8) | msg[i + 4 * j + 3];
      for (j = 16; j < 64; j++) {
        var w15 = W[j - 15], w2 = W[j - 2];
        var s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
        var s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
        W[j] = (W[j - 16] + s0 + W[j - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (j = 0; j < 64; j++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K256[j] + W[j]) | 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    var out = [];
    for (i = 0; i < 8; i++) out.push((H[i] >>> 24) & 255, (H[i] >>> 16) & 255, (H[i] >>> 8) & 255, H[i] & 255);
    return out;
  }
  function toHex(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return s;
  }
  function sha256(str) { return toHex(sha256Bytes(utf8Bytes(str))); }
  function hmac(key, msg) {
    var k = utf8Bytes(key);
    if (k.length > 64) k = sha256Bytes(k);
    while (k.length < 64) k.push(0);
    var ipad = k.map(function (x) { return x ^ 0x36; });
    var opad = k.map(function (x) { return x ^ 0x5c; });
    return toHex(sha256Bytes(opad.concat(sha256Bytes(ipad.concat(utf8Bytes(msg))))));
  }

  /* Base64 URL-safe untuk isi token */
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function b64enc(str) {
    var b = utf8Bytes(str), s = '', i;
    for (i = 0; i < b.length; i += 3) {
      var n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0);
      s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
      if (i + 1 < b.length) s += B64[(n >> 6) & 63];
      if (i + 2 < b.length) s += B64[n & 63];
    }
    return s;
  }
  function b64dec(s) {
    var bytes = [], i, buf = 0, bits = 0;
    for (i = 0; i < s.length; i++) {
      var v = B64.indexOf(s[i]);
      if (v < 0) continue;
      buf = (buf << 6) | v; bits += 6;
      if (bits >= 8) { bits -= 8; bytes.push((buf >> bits) & 255); }
    }
    var out = '', j = 0;
    while (j < bytes.length) {
      var c = bytes[j++];
      if (c < 0x80) out += String.fromCharCode(c);
      else if (c < 0xe0) out += String.fromCharCode(((c & 31) << 6) | (bytes[j++] & 63));
      else if (c < 0xf0) out += String.fromCharCode(((c & 15) << 12) | ((bytes[j++] & 63) << 6) | (bytes[j++] & 63));
      else {
        var cp = ((c & 7) << 18) | ((bytes[j++] & 63) << 12) | ((bytes[j++] & 63) << 6) | (bytes[j++] & 63);
        cp -= 0x10000;
        out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023));
      }
    }
    return out;
  }
  function buatToken(secret, payload) {
    var body = b64enc(JSON.stringify(payload));
    return body + '.' + hmac(secret, body).slice(0, 32);
  }
  function bacaToken(secret, token) {
    if (!token || typeof token !== 'string' || token.indexOf('.') < 0) return null;
    var parts = token.split('.');
    if (hmac(secret, parts[0]).slice(0, 32) !== parts[1]) return null;
    try { return JSON.parse(b64dec(parts[0])); } catch (e) { return null; }
  }

  /* Hash PIN: pegawai memakai id-nya sendiri, PIN bersama memakai nama peran */
  function hashPin(salt, pemilik, pin) { return sha256(salt + ':' + pemilik + ':' + String(pin)); }
  /* HP unit memeriksa PIN tanpa internet, jadi yang dikirim ke HP bukan hash aslinya, melainkan
     hash yang diulang ribuan kali dan hanya berlaku untuk HP itu. */
  var ULANG_PIN = 3000;
  function perasPin(pinHash, perangkatId) {
    var h = String(pinHash), i;
    for (i = 0; i < ULANG_PIN; i++) h = sha256(h + perangkatId);
    return h;
  }
  function pinValid(pin) { return /^\d{6}$/.test(String(pin || '')); }

  /* ---------------------------------------------------------------
   * WAKTU & JADWAL (semua dihitung dalam WIB)
   * --------------------------------------------------------------- */
  function keDate(v) { return v instanceof Date ? v : new Date(v); }
  function lokal(t) {
    var d = new Date(keDate(t).getTime() + TZ_OFFSET_MENIT * 60000);
    return {
      tahun: d.getUTCFullYear(), bulan: d.getUTCMonth(), tanggal: d.getUTCDate(),
      hari: d.getUTCDay(), menit: d.getUTCHours() * 60 + d.getUTCMinutes()
    };
  }
  function dariLokal(t, menitHari) {
    var l = lokal(t);
    return new Date(Date.UTC(l.tahun, l.bulan, l.tanggal) - TZ_OFFSET_MENIT * 60000 + menitHari * 60000);
  }
  function awalHari(t) { return dariLokal(t, 0); }
  function tglKey(t) {
    var l = lokal(t);
    return l.tahun + '-' + ('0' + (l.bulan + 1)).slice(-2) + '-' + ('0' + l.tanggal).slice(-2);
  }
  function jamKeMenit(s) {
    var m = /^(\d{1,2})[:.](\d{2})$/.exec(String(s || '').trim());
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }
  function menitKeJam(m) {
    m = Math.round(m);
    return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2);
  }
  /* Bakaran memakai jadwal Mart sampai manajer membuat jadwalnya sendiri (baris berunit BK) */
  function jadwalUnit(jadwal, unit) {
    var khusus = (jadwal || []).filter(function (s) { return s.unit === 'BK'; });
    return unit === 'BK' && khusus.length ? khusus : (jadwal || []).filter(function (s) { return s.unit !== 'BK'; });
  }
  function shiftHari(jadwal, hari) {
    return (jadwal || []).filter(function (s) { return Number(s.hari) === hari; })
      .map(function (s) { return { hari: hari, sesi: s.sesi, buka: jamKeMenit(s.buka), tutup: jamKeMenit(s.tutup) }; })
      .filter(function (s) { return s.buka !== null && s.tutup !== null && s.tutup > s.buka; })
      .sort(function (a, b) { return a.buka - b.buka; });
  }
  /* Shift yang sedang berjalan (boleh absen sampai 60 menit sebelum buka) */
  function cariShift(jadwal, t, lebihAwal) {
    var l = lokal(t), awal = lebihAwal == null ? 60 : lebihAwal;
    var list = shiftHari(jadwal, l.hari);
    for (var i = 0; i < list.length; i++) {
      if (l.menit >= list[i].buka - awal && l.menit <= list[i].tutup) return list[i];
    }
    return null;
  }
  function shiftBerikut(jadwal, t) {
    var l = lokal(t), list = shiftHari(jadwal, l.hari);
    for (var i = 0; i < list.length; i++) if (list[i].buka > l.menit) return list[i];
    return null;
  }
  function hitungTelat(jadwal, masuk, toleransi) {
    var s = cariShift(jadwal, masuk);
    if (!s) return 0;
    var m = lokal(masuk).menit;
    return m > s.buka + Number(toleransi || 0) ? m - s.buka : 0;
  }
  /* Lupa absen pulang: ditutup pada jam tutup shift saat masuk */
  function waktuTutupOtomatis(jadwal, masuk, durasiDefaultJam) {
    masuk = keDate(masuk);
    var s = cariShift(jadwal, masuk) || shiftBerikut(jadwal, masuk);
    var hasil = s ? dariLokal(masuk, s.tutup) : null;
    if (!hasil || hasil.getTime() <= masuk.getTime()) {
      hasil = new Date(masuk.getTime() + Number(durasiDefaultJam || 2) * 3600000);
    }
    return hasil;
  }
  /* Setelah batas ini sesi dianggap lupa absen pulang */
  function batasPulang(tutup, lemburMenit) { return new Date(keDate(tutup).getTime() + Math.max(15, Number(lemburMenit) || 0) * 60000); }
  /* Jumlah menit kerja satu orang; jam yang tumpang tindih (mis. absen di dua HP) dihitung sekali */
  function menitGabung(sesi) {
    var d = sesi.filter(function (a) { return a.pulang && a.status !== 'batal'; }).map(function (a) { return [keDate(a.masuk).getTime(), keDate(a.pulang).getTime()]; })
      .sort(function (a, b) { return a[0] - b[0]; }), jumlah = 0, akhir = -Infinity;
    d.forEach(function (x) { var mulai = Math.max(x[0], akhir); if (x[1] > mulai) { jumlah += Math.round((x[1] - mulai) / 60000); akhir = x[1]; } });
    return jumlah;
  }
  /* id sesi yang waktunya bertabrakan dengan sesi lain milik orang yang sama */
  function sesiTabrakan(sesi) {
    var per = {}, kena = {};
    sesi.forEach(function (a) { if (a.status !== 'batal') (per[a.userId] = per[a.userId] || []).push(a); });
    Object.keys(per).forEach(function (u) {
      var d = per[u].sort(function (a, b) { return keDate(a.masuk) - keDate(b.masuk); }), akhir = -Infinity, terakhir = null;
      d.forEach(function (a) {
        var p = a.pulang ? keDate(a.pulang).getTime() : keDate(a.masuk).getTime() + 60000;
        if (terakhir && akhir - keDate(a.masuk).getTime() > 60000) kena[a.id] = kena[terakhir.id] = true;
        if (p > akhir) { akhir = p; terakhir = a; }
      });
    });
    return kena;
  }
  function selisihMenit(a, b) {
    return Math.max(0, Math.round((keDate(b).getTime() - keDate(a).getTime()) / 60000));
  }
  function jarakMeter(lat1, lng1, lat2, lng2) {
    var R = 6371000, r = Math.PI / 180;
    var dLat = (lat2 - lat1) * r, dLng = (lng2 - lng1) * r;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  /* ---------------------------------------------------------------
   * BISYAROH
   * Laba → pos gaji / operasional / saving → pos gaji dibagi
   * pegawai (sebanding menit kerja) dan manajer (rata).
   * Setiap bagian dibulatkan ke Rp1.000 terdekat.
   * --------------------------------------------------------------- */
  function bulat1000(x) { return Math.round(x / 1000) * 1000; }
  function hitungBisyaroh(inp) {
    var laba = inp.labaUnit || {};
    var totalLaba = 0;
    Object.keys(laba).forEach(function (k) { totalLaba += Number(laba[k]) || 0; });
    var dasar = Math.max(0, totalLaba);
    var pg = Number(inp.persenGaji) || 0, po = Number(inp.persenOperasional) || 0, ps = Number(inp.persenSaving) || 0;
    var pp = Number(inp.persenPegawai);
    if (isNaN(pp)) pp = 60;
    var posGaji = Math.round(dasar * pg / 100);
    var posOperasional = Math.round(dasar * po / 100);
    var posSaving = Math.round(dasar * ps / 100);
    var manajer = inp.manajer || [];
    var posPegawai = manajer.length ? Math.round(posGaji * pp / 100) : posGaji;
    var posManajer = posGaji - posPegawai;
    var pegawai = (inp.pegawai || []).map(function (p) {
      var menit = Math.max(0, Number(p.menit) || 0) + Math.max(0, Number(p.tambahanJam) || 0) * 60;
      return { userId: p.userId, nama: p.nama, peran: 'pegawai', menitAbsen: Number(p.menit) || 0, tambahanJam: Number(p.tambahanJam) || 0, menit: menit };
    });
    var totalMenit = pegawai.reduce(function (s, p) { return s + p.menit; }, 0);
    var rincian = pegawai.map(function (p) {
      p.nominal = totalMenit > 0 ? bulat1000(posPegawai * p.menit / totalMenit) : 0;
      return p;
    });
    manajer.forEach(function (m) {
      rincian.push({ userId: m.userId, nama: m.nama, peran: 'manajer', menitAbsen: 0, tambahanJam: 0, menit: 0, nominal: bulat1000(posManajer / manajer.length) });
    });
    var dibagi = rincian.reduce(function (s, r) { return s + r.nominal; }, 0);
    var peringatan = [];
    if (pg + po + ps !== 100) peringatan.push('Jumlah persen gaji + operasional + saving = ' + (pg + po + ps) + '%, bukan 100%.');
    if (totalLaba < 0) peringatan.push('Total laba negatif; tidak ada yang dibagikan.');
    if (posPegawai > 0 && totalMenit === 0) peringatan.push('Belum ada jam kerja pegawai pada periode ini.');
    return {
      totalLaba: totalLaba, posGaji: posGaji, posOperasional: posOperasional, posSaving: posSaving,
      posPegawai: posPegawai, posManajer: posManajer, totalMenit: totalMenit,
      rincian: rincian, dibagi: dibagi, sisa: posGaji - dibagi, peringatan: peringatan
    };
  }

  /* ---------------------------------------------------------------
   * KASIR — data awal & perhitungan (Rilis 2)
   * tempat: MP = kasir Mart + Printing + Merch, BK = kasir Bakaran
   * unit  : MART, PRINT, BAKAR, MERCH (untuk pemisahan laba)
   * --------------------------------------------------------------- */
  var UNIT_TEMPAT = { MP: ['MART', 'PRINT', 'MERCH'], BK: ['BAKAR'] };
  var METODE = { Tunai: 'Tunai', QRIS: 'QRIS (BRI)', Belum: 'Belum bayar' };
  var JENIS_MUTASI = { masuk: 1, rusak: -1, hilang: -1, pakai: -1, opname: 0 };

  /* Harga Printing: sheet Master Printing. hargaMin = jumlah terkecil per baris nota
     (print BW 1 lembar dibulatkan Rp500). */
  var LAYANAN_AWAL = [
    ['P001', 'Print BW HVS A4/F4', 'PRINT', 'lembar', 250, 500],
    ['P002', 'Print Warna sedikit HVS A4/F4', 'PRINT', 'lembar', 500, 0],
    ['P003', 'Print Warna agak banyak HVS A4/F4', 'PRINT', 'lembar', 1000, 0],
    ['P004', 'Print Full warna HVS A4/F4', 'PRINT', 'lembar', 2000, 0],
    ['P005', 'Print BW Buffalo A4/F4', 'PRINT', 'lembar', 2000, 0],
    ['P006', 'Print Warna sedikit Buffalo A4/F4', 'PRINT', 'lembar', 2000, 0],
    ['P007', 'Print Warna agak banyak Buffalo A4/F4', 'PRINT', 'lembar', 2500, 0],
    ['P008', 'Print Full warna Buffalo A4/F4', 'PRINT', 'lembar', 4000, 0],
    ['P009', 'Jilid', 'PRINT', 'buah', 2000, 0],
    ['P010', 'Mika', 'PRINT', 'lembar', 500, 0],
    ['P011', 'Cetak foto 3x4', 'PRINT', 'lembar', 2000, 0],
    /* Label harga Bakaran, 27 Des 2026 */
    ['BK01', 'Sosis Besar', 'BAKAR', 'pcs', 4000, 0],
    ['BK02', 'Sosis Kecil', 'BAKAR', 'pcs', 2000, 0],
    ['BK03', 'Dumpling Ayam', 'BAKAR', 'pcs', 2000, 0],
    ['BK04', 'Dumpling Keju', 'BAKAR', 'pcs', 2000, 0],
    ['BK05', 'Nugget', 'BAKAR', 'pcs', 1000, 0],
    ['BK06', 'Pangsit Panjang', 'BAKAR', 'pcs', 1000, 0],
    ['BK07', 'Mie Sosis', 'BAKAR', 'pcs', 1000, 0],
    ['BK08', 'Cireng', 'BAKAR', 'pcs', 1000, 0],
    ['BK09', 'Otak-Otak', 'BAKAR', 'pcs', 1000, 0],
    ['BK10', 'Basreng', 'BAKAR', 'pcs', 1000, 0],
    ['BK11', 'Bintang Patrick', 'BAKAR', 'pcs', 500, 0],
    ['BK12', 'Bintang Bulat', 'BAKAR', 'pcs', 500, 0],
    ['BK13', 'Nugget Coin', 'BAKAR', 'pcs', 500, 0],
    ['BK14', 'Tempura Burger', 'BAKAR', 'pcs', 500, 0],
    ['BK15', 'Scalop', 'BAKAR', 'pcs', 500, 0],
    ['BK16', 'Sotong', 'BAKAR', 'pcs', 500, 0],
    ['BK17', 'Pangsit Kecil', 'BAKAR', 'pcs', 500, 0]
  ].map(function (r, i) {
    return { id: r[0], kode: r[0], nama: r[1], unit: r[2], satuan: r[3], harga: r[4], hargaMin: r[5], tingkat: '', urutan: i + 1, aktif: true, diubah: '' };
  });

  /* Harga job besar: "100:200, 500:150" = mulai 100 lembar Rp200, mulai 500 lembar Rp150 */
  function bacaTingkat(teks) {
    return String(teks || '').split(/[,;\n]+/).map(function (b) {
      var m = /^\s*(\d+)\s*:\s*(\d+)\s*$/.exec(b);
      return m ? { min: Number(m[1]), harga: Number(m[2]) } : null;
    }).filter(Boolean).sort(function (a, b) { return a.min - b.min; });
  }
  function hargaLayanan(l, jumlah) {
    var harga = Number(l.harga) || 0;
    bacaTingkat(l.tingkat).forEach(function (t) { if (jumlah >= t.min) harga = t.harga; });
    return { harga: harga, subtotal: Math.max(harga * jumlah, Number(l.hargaMin) || 0) };
  }
  /* Diskon job besar Printing, dalam rupiah. Hasil persen dibulatkan ke Rp50 agar mudah dibayar tunai. */
  function hitungDiskon(normal, jenis, nilai) {
    nilai = Math.max(0, Number(nilai) || 0);
    var d = jenis === 'persen' ? Math.round(normal * Math.min(100, nilai) / 100 / 50) * 50 : Math.round(nilai);
    return Math.min(normal, d);
  }
  /* Barcode dibandingkan tanpa nol di depan: UPC-A 12 angka dan EAN-13 berawalan 0 dianggap sama */
  function normBarcode(s) { return String(s == null ? '' : s).trim().replace(/^0+(?=\d)/, '').toUpperCase(); }
  function cariKode(barang, kode) {
    var k = normBarcode(kode);
    if (!k) return [];
    return barang.filter(function (b) { return b.aktif && b.jenis !== 'bahan' && ((b.barcode && normBarcode(b.barcode) === k) || normBarcode(b.kode) === k); });
  }
  function nomorNota(tempat, waktu, id) {
    return tempat + '-' + tglKey(waktu).slice(2).replace(/-/g, '') + '-' + String(id).slice(-4).toUpperCase();
  }
  function kunciNama(n) { return String(n || '').trim().replace(/\s+/g, ' ').toLowerCase(); }
  /* ---- Uang satu nota. bayarBon = cicilan; retur = barang dikembalikan (metode 'Bon' = potong utang) ---- */
  function jml(d, f) { return (d || []).reduce(function (s, x) { return s + (Number(f(x)) || 0); }, 0); }
  function tagihanBon(n) { return (Number(n.total) || 0) - jml(n.retur, function (r) { return r.metode === 'Bon' ? r.nilai : 0; }); }
  function sisaBon(n) { return n.metode !== 'Belum' || n.status === 'batal' || n.lunasPada ? 0 : Math.max(0, tagihanBon(n) - jml(n.bayarBon, function (b) { return b.jumlah; })); }
  function bonTerbuka(n) { return n.metode === 'Belum' && n.status !== 'batal' && !n.lunasPada; }
  function nilaiBersih(n) { return n.status === 'batal' ? 0 : (Number(n.total) || 0) - jml(n.retur, function (r) { return r.nilai; }); }
  function sudahRetur(n, no) { return jml(n.retur, function (r) { return Number(r.no) === Number(no) ? r.jumlah : 0; }); }
  /* Nilai pengembalian dihitung dari sisa, supaya jumlahnya selalu pas dengan subtotal */
  function nilaiRetur(n, no, jumlah) {
    var i = n.items[no], lama = sudahRetur(n, no), f = function (q) { return Math.round(i.subtotal * q / i.jumlah); };
    return f(lama + jumlah) - f(lama);
  }
  /* Semua uang masuk dan keluar dari satu nota: [{ w, m, j, t }] */
  function uangNota(n) {
    var h = [], masuk;
    if (n.status === 'batal' && !n.kembaliMetode) return h;
    if (n.metode !== 'Belum') h.push({ w: n.waktu, m: n.metode, j: Number(n.total) || 0, t: 'jual' });
    (n.bayarBon || []).forEach(function (b) { h.push({ w: b.waktu, m: b.metode, j: Number(b.jumlah) || 0, t: 'bon' }); });
    if (n.metode === 'Belum' && n.lunasPada) {
      var akhir = tagihanBon(n) - jml(n.bayarBon, function (b) { return b.jumlah; });
      if (akhir > 0) h.push({ w: n.lunasPada, m: n.lunasMetode, j: akhir, t: 'bon' });
    }
    (n.retur || []).forEach(function (r) { if (r.metode !== 'Bon') h.push({ w: r.waktu, m: r.metode, j: -r.nilai, t: 'kembali' }); });
    if (n.status === 'batal') {
      masuk = jml(h, function (x) { return x.j; });
      /* Dibatalkan di hari yang sama dengan cara bayar yang sama: saling menghapus */
      if (h.length === 1 && h[0].m === n.kembaliMetode && tglKey(h[0].w) === tglKey(n.dibatalkanPada)) return [];
      if (masuk > 0) h.push({ w: n.dibatalkanPada, m: n.kembaliMetode, j: -masuk, t: 'kembali' });
    }
    return h;
  }
  function uangDiterima(n) { return n.status === 'batal' ? 0 : jml(uangNota(n), function (x) { return x.j; }); }
  /* Nota yang sebaiknya dilihat manajer */
  function perluPeriksa(n) {
    if (n.diperiksa) return false;
    return n.status === 'batal' || !!(n.retur && n.retur.length) || /beda dari daftar|harga manual|MELEBIHI|jam HP|nonaktif|tanpa nama|uang kurang|dikirim oleh/.test(n.catatan || '');
  }

  /* Ringkasan satu hari di satu kasir. Bon, cicilan, dan pengembalian dihitung pada hari uangnya berpindah. */
  function hitungKas(nota, tempat, tanggal, keluar, batas) {
    /* batas = jam kas ditutup. Uang dari nota sesudah jam itu tidak ikut terhitung saat uang laci dihitung (tunaiSesudah). */
    batas = batas ? keDate(batas).getTime() : Infinity;
    var h = { tunaiSesudah: 0, tunai: 0, qris: 0, bonTunai: 0, bonQris: 0, kembaliTunai: 0, kembaliQris: 0, keluar: 0, tambahan: 0, belum: 0, omzet: 0, jumlahNota: 0, perUnit: {} };
    nota.forEach(function (n) {
      if (n.tempat !== tempat) return;
      uangNota(n).forEach(function (x) {
        if (tglKey(x.w) !== tanggal) return;
        var q = x.m === 'QRIS';
        if (!q && keDate(x.w).getTime() > batas) h.tunaiSesudah += x.j;
        if (x.t === 'jual') h[q ? 'qris' : 'tunai'] += x.j; else if (x.t === 'bon') h[q ? 'bonQris' : 'bonTunai'] += x.j; else h[q ? 'kembaliQris' : 'kembaliTunai'] -= x.j;
      });
      if (n.status === 'batal' || tglKey(n.waktu) !== tanggal) return;
      h.jumlahNota++; h.omzet += nilaiBersih(n); h.belum += sisaBon(n);
      (n.items || []).forEach(function (i) { h.perUnit[i.unit] = (h.perUnit[i.unit] || 0) + (Number(i.subtotal) || 0); });
      (n.retur || []).forEach(function (r) { var i = (n.items || [])[r.no]; if (i) h.perUnit[i.unit] -= r.nilai; });
    });
    (keluar || []).forEach(function (k) { if (k.tempat === tempat && k.tanggal === tanggal && k.status !== 'batal') { var j = Number(k.jumlah) || 0; if (j < 0) h.tambahan -= j; else h.keluar += j; } }); // jumlah minus = uang dimasukkan manajer ke laci
    h.tunaiMasuk = h.tunai + h.bonTunai;
    h.tunaiBersih = h.tunaiMasuk - h.kembaliTunai - h.keluar + h.tambahan; // perubahan isi laci hari itu
    h.qrisMasuk = h.qris + h.bonQris - h.kembaliQris;
    return h;
  }
  /* Selisih laci dihitung dari catatan terbaru, bukan angka saat ditutup: nota dari HP yang offline bisa menyusul */
  function seharusnyaKas(k, h) { return (Number(k.modalAwal) || 0) + h.tunaiBersih - h.tunaiSesudah; }
  function selisihKas(k, h) { return (Number(k.tunaiFisik) || 0) - seharusnyaKas(k, h); }
  /* Nomor antrean Bakaran: tiap HP punya deretnya sendiri (1, 2, 3 / 101, 102 / 201, 202), jadi tidak kembar walau offline */
  function antreanBerikut(nota, deret) {
    deret = Number(deret) || 0; var n = 0;
    nota.forEach(function (x) { var a = Number(x.antrean) || 0, d = a >= 1000 ? Math.floor(a / 1000) - 1 : Math.floor(a / 100); if (a && d === deret) n = Math.max(n, a >= 1000 ? a % 1000 : a % 100); });
    return ++n > 99 ? (deret + 1) * 1000 + n : deret * 100 + n;
  }
  /* Bagi pembayaran cicilan ke nota terlama dulu */
  function bagiCicilan(nota, jumlah) {
    var h = [];
    nota.filter(bonTerbuka).sort(function (a, b) { return keDate(a.waktu) - keDate(b.waktu); }).forEach(function (n) {
      var j = Math.min(jumlah, sisaBon(n)); if (j > 0) { h.push({ nota: n, jumlah: j }); jumlah -= j; }
    });
    return { bagian: h, lebih: jumlah };
  }

  /* Daftar belanja: satu barang cukup satu baris, walau dicatat beberapa pegawai */
  var ALASAN_BELI = { habis: 'Habis', hampir: 'Hampir habis', perlu: 'Perlu dibeli' };
  function samaPerlu(a, b) { return a.barangId || b.barangId ? String(a.barangId || '') === String(b.barangId || '') : a.unit === b.unit && kunciNama(a.nama) === kunciNama(b.nama); }
  function gabungPerlu(lama, baru) {
    var u = {}, cat = String(baru.catatan || '').trim();
    if (baru.alasan === 'habis' && lama.alasan !== 'habis') u.alasan = 'habis';
    if (cat && String(lama.catatan || '').indexOf(cat) < 0) u.catatan = (lama.catatan ? lama.catatan + '; ' + cat : cat).slice(0, 200);
    Object.keys(u).forEach(function (k) { lama[k] = u[k]; }); return u;
  }

  /* Terapkan satu kejadian kasir ke data di HP (agar langsung terlihat walau offline).
     Aman dijalankan berulang: kejadian yang sama tidak dihitung dua kali. */
  function terapkanKejadian(st, ev, oleh) {
    var nota = st.nota, cari = function (id) { return nota.filter(function (n) { return n.id === id; })[0]; }, n;
    function ubahStok(items, tanda) {
      items.forEach(function (i) {
        if (i.jenis !== 'barang') return;
        (st.barang || []).forEach(function (b) { if (b.id === i.refId && b.stok !== null && b.stok !== undefined) b.stok += tanda * i.jumlah; });
      });
    }
    if (ev.tipe === 'jual') {
      if (cari(ev.nota.id)) return;
      n = JSON.parse(JSON.stringify(ev.nota)); n.kasirId = ev.userId; n.kasirNama = oleh; n.status = 'sah';
      nota.push(n); ubahStok(n.items, -1);
      if (n.metode === 'Tunai' && (st.kas || []).some(function (x) { return x.id === n.tempat + '_' + tglKey(n.waktu) && x.status === 'tutup' && keDate(n.waktu) > keDate(x.ditutupPada); })) (st.sisaTerakhir = st.sisaTerakhir || {})[n.tempat] = (Number(st.sisaTerakhir[n.tempat]) || 0) + n.total;
    } else if (ev.tipe === 'batalJual') {
      n = cari(ev.notaId);
      if (n && n.status !== 'batal') {
        var ada = uangDiterima(n) > 0;
        ubahStok(n.items.map(function (i, no) { return { jenis: i.jenis, refId: i.refId, jumlah: i.jumlah - sudahRetur(n, no) }; }), 1);
        n.status = 'batal'; n.alasanBatal = ev.alasan; n.dibatalkanOleh = oleh; n.dibatalkanPada = ev.waktu; n.diperiksa = '';
        n.kembaliMetode = ada ? ev.kembaliMetode || (n.metode === 'Belum' ? n.lunasMetode || 'Tunai' : n.metode) : '';
      }
    } else if (ev.tipe === 'retur') {
      n = cari(ev.notaId); if (!n || n.status === 'batal' || (n.retur || []).some(function (x) { return String(x.id).indexOf(ev.id + ':') === 0; })) return;
      n.diperiksa = '';
      ev.items.forEach(function (i) {
        var b = n.items[i.no], baru = { id: ev.id + ':' + i.no, no: i.no, jumlah: i.jumlah, nilai: nilaiRetur(n, i.no, i.jumlah), metode: ev.metode, waktu: ev.waktu, oleh: oleh, alasan: ev.alasan };
        (n.retur = n.retur || []).push(baru); ubahStok([{ jenis: b.jenis, refId: b.refId, jumlah: i.jumlah }], 1);
      });
      if (bonTerbuka(n) && sisaBon(n) === 0) { n.lunasPada = ev.waktu; n.lunasMetode = 'Retur'; n.lunasOleh = oleh; }
    } else if (ev.tipe === 'cicil') {
      bagiCicilan(ev.notaIds.map(cari).filter(Boolean), ev.jumlah).bagian.forEach(function (x) {
        if ((x.nota.bayarBon || []).some(function (b) { return b.id === ev.id + ':' + x.nota.id; })) return;
        (x.nota.bayarBon = x.nota.bayarBon || []).push({ id: ev.id + ':' + x.nota.id, waktu: ev.waktu, jumlah: x.jumlah, metode: ev.metode, oleh: oleh });
        if (sisaBon(x.nota) === 0) { x.nota.lunasPada = ev.waktu; x.nota.lunasMetode = ev.metode; x.nota.lunasOleh = oleh; }
      });
    } else if (ev.tipe === 'kasKeluar') {
      st.keluar = st.keluar || [];
      if (!st.keluar.some(function (k) { return k.id === ev.id; })) st.keluar.push({ id: ev.id, tempat: ev.tempat, tanggal: ev.tanggal, waktu: ev.waktu, jumlah: ev.jumlah, untuk: ev.untuk, oleh: oleh, userId: ev.userId, status: 'sah' });
    } else if (ev.tipe === 'batalKeluar') {
      (st.keluar || []).forEach(function (k) { if (k.id === ev.keluarId) k.status = 'batal'; });
    } else if (ev.tipe === 'ajukanMasuk') {
      st.ajuan = st.ajuan || [];
      if (!st.ajuan.some(function (k) { return k.id === ev.id; })) st.ajuan.push({ id: ev.id, waktu: ev.waktu, barangId: ev.barangId, nama: ev.nama, jumlah: ev.jumlah, catatan: ev.catatan || '', oleh: oleh, userId: ev.userId, status: 'menunggu' });
    } else if (ev.tipe === 'perluBeli') {
      st.perlu = st.perlu || [];
      var pb = st.perlu.filter(function (x) { return x.id === ev.id || samaPerlu(x, ev); })[0];
      if (!pb) st.perlu.push({ id: ev.id, waktu: ev.waktu, barangId: ev.barangId || '', nama: ev.nama, unit: ev.unit, alasan: ev.alasan, catatan: ev.catatan || '', oleh: oleh, userId: ev.userId });
      else if (pb.id !== ev.id) gabungPerlu(pb, ev);
    } else if (ev.tipe === 'tutupBeli') {
      st.perlu = (st.perlu || []).filter(function (x) { return x.id !== ev.perluId; });
    } else if (ev.tipe === 'lunas') {
      ev.notaIds.forEach(function (id) { n = cari(id); if (n && bonTerbuka(n)) { n.lunasPada = ev.waktu; n.lunasMetode = ev.metode; n.lunasOleh = oleh; } });
    } else if (ev.tipe === 'batalLunas') {
      n = cari(ev.notaId); if (n) { n.lunasPada = ''; n.lunasMetode = ''; n.lunasOleh = ''; n.bayarBon = []; }
    } else if (ev.tipe === 'antrean') {
      n = cari(ev.notaId); if (n) n.antreanSelesai = !!ev.selesai;
    } else if (ev.tipe === 'kasBuka' || ev.tipe === 'kasTutup') {
      var id = ev.tempat + '_' + ev.tanggal, k = st.kas.filter(function (x) { return x.id === id; })[0];
      if (!k) { k = { id: id, tempat: ev.tempat, tanggal: ev.tanggal, modalAwal: Number(ev.modalAwal) || 0, dibukaOleh: oleh, dibukaPada: ev.waktu, status: 'buka' }; st.kas.push(k); }
      else if (ev.tipe === 'kasBuka' && k.status === 'buka') k.modalAwal = Number(ev.modalAwal) || 0;
      if (ev.tipe === 'kasTutup') {
        k.status = 'tutup'; k.tunaiSistem = ev.tunaiSistem; k.qrisSistem = ev.qrisSistem; k.tunaiFisik = ev.tunaiFisik;
        k.selisih = ev.tunaiFisik - ev.tunaiSistem; k.setorBri = ev.setorBri; k.setorKe = ev.setorKe === 'TUNAI' ? 'TUNAI' : 'BRI'; k.sisaKas = ev.tunaiFisik - ev.setorBri;
        k.catatan = ev.catatan || ''; k.ditutupOleh = oleh; k.ditutupPada = ev.waktu;
        (st.sisaTerakhir = st.sisaTerakhir || {})[ev.tempat] = k.sisaKas;
      }
    }
  }

  /* ---------------------------------------------------------------
   * API — semua aksi aplikasi. env menyediakan penyimpanan:
   *  env.db.all(tabel) -> [obj]      env.db.add(tabel, obj)
   *  env.db.update(tabel, id, patch) env.db.setAll(tabel, rows)
   *  env.now(), env.secret, env.salt, env.uid()
   *  env.simpanFoto(dataUrl, nama) -> ref   env.ambilFoto(ref) -> dataUrl
   *  env.batasCoba(kunci) -> jumlah gagal; env.catatGagal(kunci); env.resetGagal(kunci)
   *  env.prop(k) / env.setProp(k, v) untuk PIN bersama
   * --------------------------------------------------------------- */
  function GalatPengguna(pesan) { this.pesan = pesan; }

  function buatApi(env) {
    var db = env.db;

    function gagal(p) { throw new GalatPengguna(p); }
    function iso(d) { return d ? keDate(d).toISOString() : ''; }
    function bool(v) { return v === true || v === 'TRUE' || v === 'true' || v === 1; }

    function pengaturan() {
      var p = JSON.parse(JSON.stringify(PENGATURAN_AWAL));
      db.all('Pengaturan').forEach(function (r) {
        if (!(r.kunci in p)) return;
        var awal = PENGATURAN_AWAL[r.kunci];
        if (typeof awal === 'number') p[r.kunci] = Number(r.nilai);
        else if (typeof awal === 'boolean') p[r.kunci] = bool(r.nilai);
        else p[r.kunci] = r.nilai === null || r.nilai === undefined ? '' : String(r.nilai);
      });
      return p;
    }
    function pengaturanUntuk(ctx) { var p = pengaturan(); if (ctx.peran !== 'manajer') { delete p.kodeUsaha; if (ctx.peran !== 'pengawas') delete p.waLaporan; } return p; }
    function jadwal() {
      var j = db.all('Jadwal');
      return j.length ? j.map(function (s) { return { hari: Number(s.hari), sesi: s.sesi, buka: normJam(s.buka), tutup: normJam(s.tutup), unit: s.unit === 'BK' ? 'BK' : '' }; }) : JADWAL_AWAL;
    }
    function normJam(v) {
      if (v instanceof Date) return menitKeJam(lokal(v).menit);
      var m = jamKeMenit(v);
      return m === null ? String(v) : menitKeJam(m);
    }
    function pengguna(id) {
      var all = db.all('Pengguna');
      for (var i = 0; i < all.length; i++) if (String(all[i].id) === String(id)) return all[i];
      return null;
    }
    var UMUR_LOGIN_HARI = 30;
    function catatLog(oleh, aksi, detail) {
      db.add('Log', { waktu: iso(env.now()), oleh: oleh || '-', aksi: aksi, detail: typeof detail === 'string' ? detail : JSON.stringify(detail || {}) });
    }
    function versiPin(peran) { return Number(env.prop('VERSI_PIN_' + peran) || 1); }
    function bersihPengguna(u) {
      return { id: u.id, nama: u.nama, peran: u.peran, unit: String(u.unit || ''), aktif: bool(u.aktif) };
    }

    /* --- Otorisasi --- */
    function cekAuth(req, peranBoleh) {
      var t = bacaToken(env.secret, req.token);
      if (!t) gagal('Sesi tidak valid. Silakan masuk lagi.');
      if (t.t === 'dev') {
        var dev = db.all('Perangkat').filter(function (d) { return String(d.id) === String(t.d); })[0];
        if (!dev || !bool(dev.aktif)) gagal('HP unit ini sudah dicabut oleh manajer.');
        if (peranBoleh && peranBoleh.indexOf('perangkat') < 0) gagal('Aksi ini tidak tersedia di HP unit.');
        return { perangkat: dev, unit: String(dev.unit), peran: 'perangkat' };
      }
      var u = pengguna(t.u);
      if (!u || !bool(u.aktif)) gagal('Akun tidak aktif. Hubungi manajer.');
      if (u.peran !== t.p) gagal('Peran akun berubah. Silakan masuk lagi.');
      if (u.pinHash || t.p === 'pegawai') { if (t.h !== String(u.pinHash || '').slice(0, 8)) gagal('PIN Anda sudah diganti. Silakan masuk lagi.'); }
      else if (t.v !== versiPin(t.p)) gagal('PIN bersama sudah diganti. Silakan masuk lagi.');
      if (!(env.now().getTime() - Number(t.iat) < UMUR_LOGIN_HARI * 86400000)) gagal('Sudah ' + UMUR_LOGIN_HARI + ' hari tidak dipakai. Silakan masuk lagi.');
      var sesi = db.all('Sesi').filter(function (x) { return String(x.id) === String(t.s); })[0];
      if (!sesi || !bool(sesi.aktif)) gagal('HP ini perlu login baru. Silakan masuk lagi.');
      if (peranBoleh && peranBoleh.indexOf(u.peran) < 0) gagal('Anda tidak punya akses untuk ini.');
      return { user: u, peran: u.peran, token: t, sesi: sesi };
    }
    function tokenPengguna(u, sesiId) {
      var isi = { u: u.id, p: u.peran, s: sesiId, iat: env.now().getTime() };
      if (u.pinHash) isi.h = String(u.pinHash).slice(0, 8); else isi.v = versiPin(u.peran);
      return buatToken(env.secret, isi);
    }
    /* Setiap login tercatat sebagai satu HP, supaya manajer bisa mengeluarkannya */
    function idHp(v) { return String(v || '').replace(/[^\w-]/g, '').slice(0, 40); }
    /* Kode usaha (bila dinyalakan manajer) diminta sekali tiap HP sebelum daftar nama ditampilkan */
    function rapiKode(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
    function cekKode(d) {
      var k = rapiKode(pengaturan().kodeUsaha); if (!k) return;
      if (env.batasCoba('kode:' + idHp(d.hp)) >= 10 || env.batasCoba('kode') >= 200) gagal('Terlalu banyak kode salah. Coba lagi 5 menit lagi.');
      if (rapiKode(d.kode) === k) return;
      if (d.kode) { env.catatGagal('kode:' + idHp(d.hp)); env.catatGagal('kode'); }
      gagal(d.kode ? 'Kode usaha salah. Tanyakan ke manajer.' : 'Masukkan kode usaha dulu. Tanyakan ke manajer.');
    }
    function sesiBaru(u, perangkat, hp) {
      var id = env.uid(), now = iso(env.now()), semua = db.all('Sesi'), batas = env.now().getTime() - 2 * UMUR_LOGIN_HARI * 86400000;
      var simpan = semua.filter(function (x) { return keDate(x.terakhir).getTime() > batas; });
      if (semua.length - simpan.length > 50) db.setAll('Sesi', simpan);
      db.add('Sesi', { id: id, userId: u.id, nama: u.nama, peran: u.peran, perangkat: String(perangkat || 'HP').slice(0, 60), dibuat: now, terakhir: now, aktif: true, hp: idHp(hp) });
      return id;
    }
    /* PIN salah dihitung per HP, supaya orang lain tidak bisa mengunci nama seseorang dari HP-nya sendiri. HP yang belum pernah
       dipakai orang itu juga kena batas bersama, supaya PIN tidak bisa ditebak dengan berganti-ganti HP. */
    function cekPin(u, pin, kunci, hp) {
      var bersama = kunci; if (hp) kunci += ':' + hp;
      var kenal = !!hp && db.all('Sesi').some(function (x) { return String(x.userId) === String(u.id) && String(x.hp || '') === hp; });
      if (env.batasCoba(kunci) >= 5 || (!kenal && env.batasCoba(bersama) >= (hp ? 20 : 5))) gagal('Terlalu banyak PIN salah untuk ' + u.nama + '. Coba lagi 5 menit lagi.');
      if (!pinValid(pin)) gagal('PIN harus 6 angka.');
      var benar = u.pinHash ? hashPin(env.salt, u.id, pin) === String(u.pinHash) : u.peran !== 'pegawai' && hashPin(env.salt, u.peran, pin) === env.prop('PIN_' + u.peran);
      if (!benar) { env.catatGagal(kunci); if (hp && !kenal) env.catatGagal(bersama); gagal(u.pinHash && u.peran !== 'pegawai' && hashPin(env.salt, u.peran, pin) === env.prop('PIN_' + u.peran) ? 'PIN bersama tidak berlaku lagi untuk ' + u.nama + '. Pakai PIN sendiri.' : 'PIN salah.'); }
      env.resetGagal(kunci);
    }

    /* --- Absensi --- */
    function sesiUser(userId) {
      return db.all('Absensi').filter(function (a) { return String(a.userId) === String(userId) && a.status !== 'batal'; });
    }
    function tutupOtomatis() {
      var now = env.now(), jd = jadwal(), set = pengaturan(), n = 0;
      db.all('Absensi').forEach(function (a) {
        if (a.status === 'batal' || a.pulang) return;
        var tutup = waktuTutupOtomatis(jadwalUnit(jd, a.unit), a.masuk, set.durasiDefaultJam);
        if (now.getTime() > batasPulang(tutup, set.lemburMaksMenit).getTime()) {
          db.update('Absensi', a.id, { pulang: iso(tutup), otomatis: true, menit: selisihMenit(a.masuk, tutup), diubah: iso(now) });
          n++;
        }
      });
      return n;
    }
    /* Data yang tertahan di HP (HP unit dicabut, akun lain) boleh dikirimkan oleh manajer atas nama pembuatnya */
    function titipan(ev, ctx) { return !!ev.titipan && ctx.peran === 'manajer'; }
    /* Jam HP dibandingkan dengan jam server saat data dikirim. Positif = jam HP lebih cepat. */
    function ukurJam(events, kirim) {
      var now = env.now().getTime(), beda = kirim ? Math.round((kirim - now) / 60000) : 0;
      events.forEach(function (ev) {
        var b = ev.pasti ? Math.round((keDate(ev.waktu).getTime() - ev.pasti) / 60000) : beda;
        ev.selisihJam = Math.abs(b) >= 3 ? b : 0;
      });
    }
    function prosesAbsen(ev, ctx) {
      var set = pengaturan(), jd = jadwal(), now = env.now();
      var u = pengguna(ev.userId);
      if (!u || (!bool(u.aktif) && !titipan(ev, ctx))) gagal('Pengguna tidak dikenal atau nonaktif.');
      if (ctx.peran === 'perangkat') {
        if (String(u.unit).split(',').indexOf(ctx.unit) < 0 && u.peran === 'pegawai') gagal(u.nama + ' bukan pegawai unit ini.');
      } else if (String(ctx.user.id) !== String(u.id) && !titipan(ev, ctx)) gagal('Tidak boleh absen untuk orang lain.');
      var waktu = keDate(ev.waktu);
      if (isNaN(waktu.getTime())) gagal('Waktu absen tidak valid.');
      var catatan = [];
      if (waktu.getTime() > now.getTime() + 5 * 60000) catatan.push('jam HP lebih cepat dari server');
      else if (ev.selisihJam) catatan.push('jam HP ' + (ev.selisihJam > 0 ? 'lebih cepat ' : 'lebih lambat ') + Math.abs(ev.selisihJam) + ' menit');
      if (titipan(ev, ctx)) catatan.push('dikirim oleh ' + ctx.user.nama);
      if (set.lokasiLat !== '' && set.lokasiLng !== '' && ev.lat != null && ev.lng != null) {
        var jarak = jarakMeter(Number(set.lokasiLat), Number(set.lokasiLng), Number(ev.lat), Number(ev.lng));
        if (jarak > Number(set.radiusMeter || 150)) catatan.push((ev.tipe === 'masuk' ? 'masuk' : 'pulang') + ' di luar lokasi (' + jarak + ' m)');
      } else if (ev.lat == null) catatan.push((ev.tipe === 'masuk' ? 'masuk' : 'pulang') + ' tanpa lokasi');
      var fotoRef = '';
      if (ev.fotoRef) fotoRef = ev.fotoRef; // sudah disimpan oleh siapkanFoto
      else if (ev.foto) fotoRef = env.simpanFoto(ev.foto, tglKey(waktu) + '_' + u.nama + '_' + ev.tipe + '_' + ev.sesiId);
      var ada = db.all('Absensi').filter(function (a) { return String(a.id) === String(ev.sesiId); })[0];
      var unit = ev.unit || (ctx.peran === 'perangkat' ? ctx.unit : String(u.unit).split(',')[0]);
      if (ev.tipe === 'masuk') {
        if (ada) return { id: ev.id, ok: true, pesan: 'sudah tercatat' };
        db.add('Absensi', {
          id: ev.sesiId, userId: u.id, nama: u.nama, unit: unit, masuk: iso(waktu), pulang: '', menit: '',
          telatMenit: hitungTelat(jadwalUnit(jd, unit), waktu, set.toleransiMenit), otomatis: false, status: 'aktif',
          latMasuk: ev.lat == null ? '' : ev.lat, lngMasuk: ev.lng == null ? '' : ev.lng, fotoMasuk: fotoRef,
          latPulang: '', lngPulang: '', fotoPulang: '', perangkat: ev.perangkat || '',
          catatan: catatan.join('; '), dikoreksiOleh: '', alasanKoreksi: '', diubah: iso(now)
        });
        return { id: ev.id, ok: true };
      }
      if (ev.tipe === 'pulang') {
        if (!ada) {
          if (!ev.masuk) gagal('Data masuk untuk sesi ini tidak ditemukan.');
          prosesAbsen({ id: ev.id + 'm', tipe: 'masuk', sesiId: ev.sesiId, userId: ev.userId, unit: ev.unit, waktu: ev.masuk, lat: null, lng: null, perangkat: ev.perangkat }, ctx);
          ada = db.all('Absensi').filter(function (a) { return String(a.id) === String(ev.sesiId); })[0];
        }
        if (ada.pulang && !bool(ada.otomatis)) return { id: ev.id, ok: true, pesan: 'sudah tercatat' };
        if (waktu.getTime() < keDate(ada.masuk).getTime()) gagal('Jam pulang lebih awal dari jam masuk.');
        var lewat = selisihMenit(waktuTutupOtomatis(jadwalUnit(jd, ada.unit), ada.masuk, set.durasiDefaultJam), waktu);
        if (lewat > Math.max(15, Number(set.lemburMaksMenit) || 0)) catatan.push('pulang ' + lewat + ' menit setelah jam tutup');
        var cat = [ada.catatan, catatan.join('; ')].filter(String).join('; ');
        db.update('Absensi', ada.id, {
          pulang: iso(waktu), menit: selisihMenit(ada.masuk, waktu), otomatis: false,
          latPulang: ev.lat == null ? '' : ev.lat, lngPulang: ev.lng == null ? '' : ev.lng, fotoPulang: fotoRef,
          catatan: cat, diubah: iso(now)
        });
        return { id: ev.id, ok: true };
      }
      gagal('Jenis absen tidak dikenal.');
    }
    function barisAbsen(a) {
      return {
        id: a.id, userId: a.userId, nama: a.nama, unit: a.unit, masuk: iso(a.masuk), pulang: a.pulang ? iso(a.pulang) : '',
        menit: a.pulang ? selisihMenit(a.masuk, a.pulang) : null, telatMenit: Number(a.telatMenit) || 0,
        otomatis: bool(a.otomatis), status: a.status || 'aktif', catatan: a.catatan || '',
        fotoMasuk: a.fotoMasuk ? 1 : 0, fotoPulang: a.fotoPulang ? 1 : 0,
        dikoreksiOleh: a.dikoreksiOleh || '', alasanKoreksi: a.alasanKoreksi || ''
      };
    }
    function absenDalamRentang(dari, sampai) {
      var d = keDate(dari).getTime(), s = keDate(sampai).getTime();
      return db.all('Absensi').filter(function (a) {
        var m = keDate(a.masuk).getTime();
        return m >= d && m < s;
      });
    }

    var aksi = {
      /* ---------- Umum ---------- */
      info: function () {
        var p = pengaturan();
        return { versi: VERSI, namaUsaha: p.namaUsaha, waktuServer: iso(env.now()) };
      },
      daftarLogin: function (req) {
        var peran = (req.data || {}).peran;
        if (['pegawai', 'manajer', 'pengawas'].indexOf(peran) < 0) gagal('Peran tidak dikenal.');
        cekKode(req.data);
        return {
          pengguna: db.all('Pengguna').filter(function (u) { return u.peran === peran && bool(u.aktif); })
            .map(bersihPengguna).sort(function (a, b) { return a.nama.localeCompare(b.nama); })
        };
      },
      login: function (req) {
        var d = req.data || {};
        if (['pegawai', 'manajer', 'pengawas'].indexOf(d.peran) < 0) gagal('Peran tidak dikenal.');
        cekKode(d);
        if (!d.userId && d.peran !== 'pegawai') { /* aplikasi versi lama: PIN bersama dulu, baru pilih nama */
          var kunci = 'login:' + d.peran + ':*';
          if (env.batasCoba(kunci) >= 5) gagal('Terlalu banyak PIN salah. Coba lagi 5 menit lagi.');
          if (!pinValid(d.pin)) gagal('PIN harus 6 angka.');
          if (hashPin(env.salt, d.peran, d.pin) !== env.prop('PIN_' + d.peran)) { env.catatGagal(kunci); gagal('PIN salah.'); }
          return { pilihNama: db.all('Pengguna').filter(function (x) { return x.peran === d.peran && bool(x.aktif); }).map(bersihPengguna) };
        }
        var u = pengguna(d.userId);
        if (!u || u.peran !== d.peran || !bool(u.aktif)) gagal('Nama tidak ditemukan.');
        cekPin(u, d.pin, 'login:' + d.peran + ':' + u.id, idHp(d.hp));
        catatLog(u.nama, 'masuk aplikasi', { peran: d.peran, perangkat: d.perangkat || '' });
        return { token: tokenPengguna(u, sesiBaru(u, d.perangkat, d.hp)), user: bersihPengguna(u), buatPin: u.peran === 'manajer' && !u.pinHash };
      },
      /* Setiap orang mengganti PIN-nya sendiri */
      pinSaya: function (req) {
        var ctx = cekAuth(req, ['pegawai', 'manajer', 'pengawas']), d = req.data || {}, u = ctx.user;
        cekPin(u, d.pinLama, 'login:' + u.peran + ':' + u.id, idHp(ctx.sesi.hp || ctx.sesi.id));
        if (!pinValid(d.pinBaru)) gagal('PIN baru harus 6 angka.');
        if (d.pinBaru === d.pinLama) gagal('PIN baru harus berbeda dari PIN lama.');
        u.pinHash = hashPin(env.salt, u.id, d.pinBaru);
        db.update('Pengguna', u.id, { pinHash: u.pinHash });
        catatLog(u.nama, 'ganti PIN sendiri', { nama: u.nama });
        return { token: tokenPengguna(u, ctx.sesi.id) };
      },
      sesiDaftar: function (req) {
        var ctx = cekAuth(req, ['manajer']), batas = env.now().getTime() - UMUR_LOGIN_HARI * 86400000;
        return { sesi: db.all('Sesi').filter(function (x) { return bool(x.aktif) && keDate(x.terakhir).getTime() > batas; }).map(function (x) {
          return { id: String(x.id), nama: x.nama, peran: x.peran, perangkat: x.perangkat, dibuat: iso(x.dibuat), terakhir: iso(x.terakhir), ini: String(x.id) === String(ctx.sesi.id) };
        }).sort(function (a, b) { return a.terakhir < b.terakhir ? 1 : -1; }) };
      },
      sesiCabut: function (req) {
        var ctx = cekAuth(req, ['manajer']), x = db.all('Sesi').filter(function (s) { return String(s.id) === String(req.data.id); })[0];
        if (!x) gagal('HP tidak ditemukan.');
        db.update('Sesi', x.id, { aktif: false });
        catatLog(ctx.user.nama, 'keluarkan HP', { nama: x.nama, perangkat: x.perangkat });
        return { ok: true };
      },
      keluar: function (req) {
        var ctx = cekAuth(req, ['pegawai', 'manajer', 'pengawas']);
        db.update('Sesi', ctx.sesi.id, { aktif: false });
        return { ok: true };
      },
      awal: function (req) {
        var ctx = cekAuth(req);
        tutupOtomatis(); pesanDeret(ctx);
        var hasil = { jadwal: jadwal(), pengaturan: pengaturanUntuk(ctx), versi: VERSI, waktuServer: iso(env.now()) };
        if (ctx.peran === 'perangkat') {
          hasil.perangkat = { id: ctx.perangkat.id, nama: ctx.perangkat.nama, unit: ctx.unit };
          hasil.roster = rosterUnit(ctx.unit, ctx.perangkat.id);
          hasil.salt = env.salt;
          hasil.terbuka = db.all('Absensi').filter(function (a) { return !a.pulang && a.status !== 'batal'; }).map(barisAbsen);
        } else {
          hasil.user = bersihPengguna(ctx.user); hasil.buatPin = ctx.peran === 'manajer' && !ctx.user.pinHash;
          if (env.now().getTime() - ctx.token.iat > 86400000) { /* dipakai terus = login diperpanjang */
            hasil.token = tokenPengguna(ctx.user, ctx.sesi.id); db.update('Sesi', ctx.sesi.id, { terakhir: iso(env.now()) });
          }
          var hariIni = awalHari(env.now()).getTime();
          hasil.sesiSaya = sesiUser(ctx.user.id).filter(function (a) { return !a.pulang || keDate(a.masuk).getTime() >= hariIni; }).map(barisAbsen);
        }
        return hasil;
      },
      sync: function (req) {
        var ctx = cekAuth(req, ['pegawai', 'manajer', 'perangkat']);
        tutupOtomatis();
        var events = req.data.events || [];
        ukurJam(events, req.data.kirim);
        var hasil = [], nota = [], kirimNota = function () { if (nota.length) { hasil = hasil.concat(prosesJualBanyak(nota, ctx)); nota = []; } };
        events.forEach(function (ev) {
          if (ev.tipe === 'jual') return nota.push(ev);
          kirimNota();
          try { hasil.push(TIPE_KASIR.indexOf(ev.tipe) >= 0 ? prosesKasir(ev, ctx) : prosesAbsen(ev, ctx)); } catch (e) { hasil.push(galatEv(ev, e)); }
        });
        kirimNota();
        if (events.some(function (ev) { return TIPE_KASIR.indexOf(ev.tipe) >= 0; })) naikRev();
        return { hasil: hasil, waktuServer: env.now().getTime() };
      },

      /* ---------- Manajer & pengawas: absensi ---------- */
      bertugas: function (req) {
        cekAuth(req, ['manajer', 'pengawas']);
        tutupOtomatis();
        var hariIni = awalHari(env.now()).getTime();
        var semua = db.all('Absensi').filter(function (a) { return a.status !== 'batal'; });
        return {
          terbuka: semua.filter(function (a) { return !a.pulang; }).map(barisAbsen),
          hariIni: semua.filter(function (a) { return keDate(a.masuk).getTime() >= hariIni; }).map(barisAbsen)
        };
      },
      rekap: function (req) {
        cekAuth(req, ['manajer', 'pengawas']);
        tutupOtomatis();
        var d = req.data || {};
        return {
          sesi: absenDalamRentang(d.dari, d.sampai).map(barisAbsen),
          pengguna: db.all('Pengguna').map(bersihPengguna)
        };
      },
      /* Pegawai hanya melihat jam dan bisyarohnya sendiri */
      jamSaya: function (req) {
        var ctx = cekAuth(req, ['pegawai', 'manajer']), d = req.data || {}, mulai = keDate(d.dari).getTime(), akhir = keDate(d.sampai).getTime();
        if (!(akhir > mulai) || akhir - mulai > 100 * 86400000) gagal('Periode tidak valid.');
        var s = absenDalamRentang(d.dari, d.sampai).filter(function (a) { return String(a.userId) === String(ctx.user.id); }), per = {};
        db.all('Bisyaroh').forEach(function (b) { per[b.id] = b; });
        return {
          sesi: s.map(barisAbsen).sort(function (a, b) { return a.masuk < b.masuk ? 1 : -1; }), menit: menitGabung(s),
          bisyaroh: db.all('BisyarohRincian').filter(function (r) { return String(r.userId) === String(ctx.user.id) && per[r.bisyarohId]; }).map(function (r) { var b = per[r.bisyarohId]; return { dari: iso(b.dari), sampai: iso(b.sampai), nominal: num(r.nominal), menit: num(r.menit), status: r.status, dibayarPada: r.dibayarPada ? iso(r.dibayarPada) : '' }; }).sort(function (a, b) { return a.dari < b.dari ? 1 : -1; }).slice(0, 12)
        };
      },
      foto: function (req) {
        cekAuth(req, ['manajer', 'pengawas']);
        var a = db.all('Absensi').filter(function (x) { return String(x.id) === String(req.data.sesiId); })[0];
        if (!a) gagal('Sesi tidak ditemukan.');
        var ref = req.data.jenis === 'pulang' ? a.fotoPulang : a.fotoMasuk;
        if (!ref) gagal('Tidak ada foto.');
        return { dataUrl: env.ambilFoto(ref) };
      },
      koreksiAbsen: function (req) {
        var ctx = cekAuth(req, ['manajer']);
        var d = req.data || {};
        if (!d.alasan || String(d.alasan).trim().length < 3) gagal('Alasan koreksi wajib diisi.');
        var masuk = keDate(d.masuk), pulang = d.pulang ? keDate(d.pulang) : null;
        if (isNaN(masuk.getTime())) gagal('Jam masuk tidak valid.');
        if (pulang && pulang.getTime() <= masuk.getTime()) gagal('Jam pulang harus setelah jam masuk.');
        var set = pengaturan(), jd = jadwal();
        if (d.sesiId) {
          var lama = db.all('Absensi').filter(function (a) { return String(a.id) === String(d.sesiId); })[0];
          if (!lama) gagal('Sesi tidak ditemukan.');
          var patch = d.batal ? { status: 'batal' } : {
            masuk: iso(masuk), pulang: pulang ? iso(pulang) : '', menit: pulang ? selisihMenit(masuk, pulang) : '',
            telatMenit: hitungTelat(jadwalUnit(jd, d.unit || lama.unit), masuk, set.toleransiMenit), otomatis: false, unit: d.unit || lama.unit
          };
          patch.dikoreksiOleh = ctx.user.nama; patch.alasanKoreksi = d.alasan; patch.diubah = iso(env.now());
          db.update('Absensi', lama.id, patch);
          catatLog(ctx.user.nama, d.batal ? 'batalkan absen' : 'koreksi absen', { sesi: lama.id, nama: lama.nama, sebelum: { masuk: iso(lama.masuk), pulang: lama.pulang ? iso(lama.pulang) : '' }, sesudah: patch, alasan: d.alasan });
          return { ok: true };
        }
        var u = pengguna(d.userId);
        if (!u) gagal('Pilih nama pegawai.');
        var id = env.uid();
        db.add('Absensi', {
          id: id, userId: u.id, nama: u.nama, unit: d.unit || String(u.unit).split(',')[0], masuk: iso(masuk), pulang: pulang ? iso(pulang) : '',
          menit: pulang ? selisihMenit(masuk, pulang) : '', telatMenit: hitungTelat(jadwalUnit(jd, d.unit || String(u.unit).split(',')[0]), masuk, set.toleransiMenit), otomatis: false, status: 'aktif',
          latMasuk: '', lngMasuk: '', fotoMasuk: '', latPulang: '', lngPulang: '', fotoPulang: '', perangkat: 'manual',
          catatan: 'ditambahkan manajer', dikoreksiOleh: ctx.user.nama, alasanKoreksi: d.alasan, diubah: iso(env.now())
        });
        catatLog(ctx.user.nama, 'tambah absen manual', { nama: u.nama, masuk: iso(masuk), pulang: pulang ? iso(pulang) : '', alasan: d.alasan });
        return { ok: true, id: id };
      },

      /* ---------- Bisyaroh ---------- */
      bisyarohData: function (req) {
        cekAuth(req, ['manajer', 'pengawas']);
        tutupOtomatis();
        var d = req.data || {};
        var menit = {}, per = {};
        absenDalamRentang(d.dari, d.sampai).forEach(function (a) { (per[a.userId] = per[a.userId] || []).push(a); });
        Object.keys(per).forEach(function (k) { var m = menitGabung(per[k]); if (m) menit[k] = m; });
        var semua = db.all('Pengguna');
        var pegawai = semua.filter(function (u) { return u.peran === 'pegawai' && (bool(u.aktif) || menit[u.id]); })
          .map(function (u) { return { userId: u.id, nama: u.nama, menit: menit[u.id] || 0 }; });
        var manajer = semua.filter(function (u) { return u.peran === 'manajer' && bool(u.aktif); })
          .map(function (u) { return { userId: u.id, nama: u.nama }; });
        var riwayat = db.all('Bisyaroh').map(function (b) {
          return { id: b.id, dari: iso(b.dari), sampai: iso(b.sampai), totalLaba: Number(b.totalLaba), posGaji: Number(b.posGaji), dibuatOleh: b.dibuatOleh, dibuat: iso(b.dibuat) };
        }).sort(function (a, b) { return a.dari < b.dari ? 1 : -1; });
        return { pegawai: pegawai, manajer: manajer, pengaturan: pengaturanUntuk({ peran: '' }), riwayat: riwayat };
      },
      bisyarohSimpan: function (req) {
        var ctx = cekAuth(req, ['manajer']);
        var d = req.data || {};
        var mulai = keDate(d.dari).getTime(), akhir = keDate(d.sampai).getTime();
        if (!(akhir > mulai)) gagal('Periode tidak valid.');
        if (tglKey(akhir - 1) > tglKey(env.now())) gagal('Periode ini belum selesai. Simpan bisyaroh pada hari terakhirnya atau sesudahnya, supaya semua labanya ikut terhitung.');
        var sama = db.all('Bisyaroh').filter(function (b) { return keDate(b.dari).getTime() < akhir && keDate(b.sampai).getTime() > mulai; })[0];
        if (sama) gagal('Bisyaroh periode ini sudah disimpan oleh ' + sama.dibuatOleh + '. Buka di Riwayat, lalu hapus dulu bila perlu dihitung ulang.');
        var data = aksi.bisyarohData(req);
        var tambahan = d.tambahan || {};
        var pilihManajer = d.manajerIds || data.manajer.map(function (m) { return m.userId; });
        var inp = {
          labaUnit: d.labaUnit, persenGaji: d.persenGaji, persenOperasional: d.persenOperasional,
          persenSaving: d.persenSaving, persenPegawai: d.persenPegawai,
          pegawai: data.pegawai.map(function (p) { return { userId: p.userId, nama: p.nama, menit: p.menit, tambahanJam: tambahan[p.userId] || 0 }; })
            .filter(function (p) { return p.menit > 0 || p.tambahanJam > 0; }),
          manajer: data.manajer.filter(function (m) { return pilihManajer.indexOf(m.userId) >= 0; })
        };
        var h = hitungBisyaroh(inp);
        var id = env.uid();
        inp.beku = true; buku.bekukan(tglKey(mulai), tglKey(akhir - 1)); // laba periode ini tidak berubah lagi
        db.add('Bisyaroh', {
          id: id, dari: iso(d.dari), sampai: iso(d.sampai), totalLaba: h.totalLaba, posGaji: h.posGaji,
          posOperasional: h.posOperasional, posSaving: h.posSaving, posPegawai: h.posPegawai, posManajer: h.posManajer,
          sisa: h.sisa, inputJson: JSON.stringify(inp), dibuatOleh: ctx.user.nama, dibuat: iso(env.now())
        });
        tambahBanyak('BisyarohRincian', h.rincian.map(function (r) {
          return {
            id: env.uid(), bisyarohId: id, userId: r.userId, nama: r.nama, peran: r.peran, menit: r.menit,
            tambahanJam: r.tambahanJam, nominal: r.nominal, status: 'belum', metode: '', dibayarPada: ''
          };
        }));
        naikRev(); catatLog(ctx.user.nama, 'simpan bisyaroh', { id: id, totalLaba: h.totalLaba, dibagi: h.dibagi });
        return { id: id };
      },
      bisyarohDetail: function (req) {
        cekAuth(req, ['manajer', 'pengawas']);
        var b = db.all('Bisyaroh').filter(function (x) { return String(x.id) === String(req.data.id); })[0];
        if (!b) gagal('Data bisyaroh tidak ditemukan.');
        var inp = {};
        try { inp = JSON.parse(b.inputJson || '{}'); } catch (e) { inp = {}; }
        return {
          bisyaroh: {
            id: b.id, dari: iso(b.dari), sampai: iso(b.sampai), totalLaba: Number(b.totalLaba), posGaji: Number(b.posGaji),
            posOperasional: Number(b.posOperasional), posSaving: Number(b.posSaving), posPegawai: Number(b.posPegawai),
            posManajer: Number(b.posManajer), sisa: Number(b.sisa), dibuatOleh: b.dibuatOleh, dibuat: iso(b.dibuat), input: inp
          },
          rincian: db.all('BisyarohRincian').filter(function (r) { return String(r.bisyarohId) === String(b.id); }).map(function (r) {
            return { id: r.id, userId: r.userId, nama: r.nama, peran: r.peran, menit: Number(r.menit), tambahanJam: Number(r.tambahanJam), nominal: Number(r.nominal), status: r.status, metode: r.metode || '', dibayarPada: r.dibayarPada ? iso(r.dibayarPada) : '' };
          })
        };
      },
      bisyarohBayar: function (req) {
        var ctx = cekAuth(req, ['manajer']);
        var d = req.data || {};
        var r = db.all('BisyarohRincian').filter(function (x) { return String(x.id) === String(d.rincianId); })[0];
        if (!r) gagal('Rincian tidak ditemukan.');
        var patch = d.batal ? { status: 'belum', metode: '', dibayarPada: '' } : { status: 'dibayar', metode: d.metode || 'Tunai', dibayarPada: iso(env.now()) };
        db.update('BisyarohRincian', r.id, patch);
        catatLog(ctx.user.nama, d.batal ? 'batal tandai bisyaroh' : 'bayar bisyaroh', { nama: r.nama, nominal: r.nominal, metode: patch.metode });
        return { ok: true };
      },
      bisyarohHapus: function (req) {
        var ctx = cekAuth(req, ['manajer']);
        var id = String(req.data.id);
        var b = db.all('Bisyaroh').filter(function (x) { return String(x.id) === id; })[0];
        if (!b) gagal('Data tidak ditemukan.');
        if (db.all('BisyarohRincian').some(function (x) { return String(x.bisyarohId) === id && x.status === 'dibayar'; })) gagal('Sudah ada yang dibayar, jadi perhitungan ini dikunci. Batalkan tanda bayarnya dulu bila memang salah.');
        db.setAll('Bisyaroh', db.all('Bisyaroh').filter(function (x) { return String(x.id) !== id; }));
        db.setAll('BisyarohRincian', db.all('BisyarohRincian').filter(function (x) { return String(x.bisyarohId) !== id; }));
        naikRev(); catatLog(ctx.user.nama, 'hapus perhitungan bisyaroh', { id: id, totalLaba: b.totalLaba });
        return { ok: true };
      },

      /* ---------- Pengguna ---------- */
      pengguna: function (req) {
        cekAuth(req, ['manajer']);
        return { pengguna: db.all('Pengguna').map(function (u) { var b = bersihPengguna(u); b.punyaPin = !!u.pinHash; return b; }) };
      },
      penggunaSimpan: function (req) {
        var ctx = cekAuth(req, ['manajer']);
        var d = req.data || {};
        var nama = String(d.nama || '').trim();
        if (nama.length < 2) gagal('Nama minimal 2 huruf.');
        if (['pegawai', 'manajer', 'pengawas'].indexOf(d.peran) < 0) gagal('Pilih peran.');
        var unit = (d.unit || []).filter(function (x) { return UNIT_JAGA[x]; }).join(',');
        if (d.peran === 'pegawai' && !unit) gagal('Pilih unit yang dijaga.');
        var duplikat = db.all('Pengguna').filter(function (u) { return u.nama.toLowerCase() === nama.toLowerCase() && String(u.id) !== String(d.id || ''); })[0];
        if (duplikat) gagal('Nama "' + nama + '" sudah ada. Tambahkan pembeda, mis. kelas.');
        if (d.id) {
          var lama = pengguna(d.id);
          if (!lama) gagal('Pengguna tidak ditemukan.');
          var patch = { nama: nama, peran: d.peran, unit: unit, aktif: d.aktif !== false };
          if (d.pin) {
            if (!pinValid(d.pin)) gagal('PIN harus 6 angka.');
            patch.pinHash = hashPin(env.salt, lama.id, d.pin);
          }
          if (d.peran === 'pegawai' && !lama.pinHash && !d.pin) gagal('Isi PIN untuk pegawai ini.');
          if (lama.peran === 'manajer' && (d.peran !== 'manajer' || d.aktif === false)) {
            var sisaManajer = db.all('Pengguna').filter(function (u) { return u.peran === 'manajer' && bool(u.aktif) && String(u.id) !== String(lama.id); });
            if (!sisaManajer.length) gagal('Harus ada minimal satu manajer aktif.');
          }
          db.update('Pengguna', lama.id, patch);
          catatLog(ctx.user.nama, 'ubah pengguna', { nama: nama, peran: d.peran, unit: unit, aktif: patch.aktif, gantiPin: !!d.pin });
          return { id: lama.id };
        }
        var id = env.uid();
        if (d.peran !== 'pengawas' || d.pin) if (!pinValid(d.pin)) gagal('PIN ' + d.peran + ' harus 6 angka.');
        db.add('Pengguna', { id: id, nama: nama, peran: d.peran, unit: unit, pinHash: d.pin ? hashPin(env.salt, id, d.pin) : '', aktif: true, dibuat: iso(env.now()) });
        catatLog(ctx.user.nama, 'tambah pengguna', { nama: nama, peran: d.peran, unit: unit });
        return { id: id };
      },

      /* ---------- Pengaturan ---------- */
      pengaturan: function (req) {
        return { pengaturan: pengaturanUntuk(cekAuth(req, ['manajer', 'pengawas'])), jadwal: jadwal() };
      },
      pengaturanSimpan: function (req) {
        var ctx = cekAuth(req, ['manajer']);
        var d = req.data || {};
        if (d.pengaturan) {
          var p = pengaturan(), baru = d.pengaturan;
          Object.keys(PENGATURAN_AWAL).forEach(function (k) { if (k in baru) p[k] = baru[k]; });
          ['toleransiMenit', 'lemburMaksMenit', 'durasiDefaultJam', 'persenGaji', 'persenOperasional', 'persenSaving', 'persenPegawai', 'logoutHpUnitMenit', 'radiusMeter', 'stokMinBawaan', 'diskonMaksPersen'].forEach(function (k) {
            var v = Number(p[k]);
            if (isNaN(v) || v < 0) gagal('Nilai "' + k + '" tidak valid.');
            p[k] = v;
          });
          if (p.persenGaji + p.persenOperasional + p.persenSaving !== 100) gagal('Persen gaji + operasional + saving harus 100%.');
          if (p.diskonMaksPersen > 100) gagal('Batas diskon paling besar 100%.');
          p.qrisIsi = String(p.qrisIsi || '').trim();
          if (p.qrisIsi && !bacaQris(p.qrisIsi)) gagal('Isi kode QRIS tidak valid. Salin seluruh teksnya, diawali 000201.');
          p.kodeUsaha = rapiKode(p.kodeUsaha); if (p.kodeUsaha && (p.kodeUsaha.length < 4 || p.kodeUsaha.length > 12)) gagal('Kode usaha 4 sampai 12 huruf atau angka.');
          p.waLaporan = String(p.waLaporan || '').replace(/\D/g, '').replace(/^0/, '62'); if (p.waLaporan && !/^\d{9,15}$/.test(p.waLaporan)) gagal('Nomor WhatsApp tujuan laporan tidak valid.');
          if (p.persenPegawai > 100) gagal('Persen pegawai maksimal 100%.');
          db.setAll('Pengaturan', Object.keys(p).map(function (k) { return { kunci: k, nilai: p[k] }; }));
        }
        if (d.jadwal) {
          var rows = d.jadwal.map(function (s) {
            var b = jamKeMenit(s.buka), t = jamKeMenit(s.tutup);
            if (b === null || t === null || t <= b) gagal('Jam sesi "' + (s.sesi || '') + '" hari ' + HARI[s.hari] + ' tidak valid.');
            return { hari: Number(s.hari), sesi: String(s.sesi || 'Sesi'), buka: menitKeJam(b), tutup: menitKeJam(t), unit: s.unit === 'BK' ? 'BK' : '' };
          });
          db.setAll('Jadwal', rows);
        }
        catatLog(ctx.user.nama, 'ubah pengaturan', { pengaturan: !!d.pengaturan, jadwal: !!d.jadwal });
        return { pengaturan: pengaturan(), jadwal: jadwal() };
      },
      gantiPinBersama: function (req) {
        var ctx = cekAuth(req, ['manajer']);
        var d = req.data || {};
        if (d.peran !== 'manajer' && d.peran !== 'pengawas') gagal('Peran tidak dikenal.');
        if (!pinValid(d.pinBaru)) gagal('PIN baru harus 6 angka.');
        var lain = d.peran === 'manajer' ? 'pengawas' : 'manajer';
        if (hashPin(env.salt, lain, d.pinBaru) === env.prop('PIN_' + lain)) gagal('PIN ' + d.peran + ' harus berbeda dari PIN ' + lain + '.');
        env.setProp('PIN_' + d.peran, hashPin(env.salt, d.peran, d.pinBaru));
        env.setProp('VERSI_PIN_' + d.peran, String(versiPin(d.peran) + 1));
        catatLog(ctx.user.nama, 'ganti PIN bersama', { peran: d.peran });
        return { ok: true, keluar: d.peran === 'manajer' && !ctx.user.pinHash };
      },

      /* ---------- HP unit ---------- */
      perangkatDaftar: function (req) {
        var ctx = cekAuth(req, ['manajer']);
        var d = req.data || {};
        if (!UNIT_JAGA[d.unit]) gagal('Pilih unit.');
        var id = env.uid();
        var nama = String(d.nama || ('HP ' + UNIT_JAGA[d.unit])).trim();
        db.add('Perangkat', { id: id, nama: nama, unit: d.unit, aktif: true, dibuatOleh: ctx.user.nama, dibuat: iso(env.now()) });
        catatLog(ctx.user.nama, 'jadikan HP unit', { nama: nama, unit: d.unit });
        return { token: buatToken(env.secret, { t: 'dev', d: id, iat: env.now().getTime() }), perangkat: { id: id, nama: nama, unit: d.unit } };
      },
      perangkatList: function (req) {
        cekAuth(req, ['manajer']);
        return { perangkat: db.all('Perangkat').map(function (p) { return { id: p.id, nama: p.nama, unit: p.unit, aktif: bool(p.aktif), dibuatOleh: p.dibuatOleh, dibuat: iso(p.dibuat) }; }) };
      },
      perangkatCabut: function (req) {
        var ctx = cekAuth(req, ['manajer']);
        db.update('Perangkat', req.data.id, { aktif: false });
        catatLog(ctx.user.nama, 'cabut HP unit', { id: req.data.id });
        return { ok: true };
      },
      keluarHpUnit: function (req) {
        cekAuth(req, ['manajer']);
        var t = bacaToken(env.secret, req.data.tokenPerangkat);
        if (t && t.t === 'dev') db.update('Perangkat', t.d, { aktif: false });
        return { ok: true };
      },

      /* ---------- Log ---------- */
      log: function (req) {
        cekAuth(req, ['manajer']);
        var all = db.all('Log');
        return { log: all.slice(Math.max(0, all.length - 200)).reverse().map(function (l) { return { waktu: iso(l.waktu), oleh: l.oleh, aksi: l.aksi, detail: l.detail }; }) };
      }
    };

    /* =============================================================
     * KASIR, BON, KAS HARIAN, BARANG, STOK (Rilis 2)
     * ============================================================= */
    var TIPE_KASIR = ['jual', 'batalJual', 'retur', 'lunas', 'cicil', 'batalLunas', 'antrean', 'kasBuka', 'kasTutup', 'kasKeluar', 'batalKeluar', 'ajukanMasuk', 'perluBeli', 'tutupBeli'];
    var HARI_ARSIP = 62; // nota selesai yang lebih tua dari ini dipindah ke sheet Arsip agar server tetap cepat
    function batasArsip() { return awalHari(env.now()).getTime() - HARI_ARSIP * 86400000; }
    /* Nomor perubahan data kasir: HP yang datanya masih sama tidak perlu mengunduh ulang */
    function naikRev() { env.setProp('REV', String((Number(env.prop('REV')) || 0) + 1)); }
    function cariId(tabel, id) { return db.satu ? db.satu(tabel, id) : db.all(tabel).filter(function (x) { return String(x.id) === String(id); })[0]; }
    /* Banyak baris diubah dalam satu kali tulis. daftar: [{ id, ubah }] */
    function ubahBanyak(t, daftar) { if (!daftar.length) return; if (db.updateMany) db.updateMany(t, daftar); else daftar.forEach(function (x) { db.update(t, x.id, x.ubah); }); }
    /* Hanya baris yang kolomnya berisi salah satu id; tabel besar tidak dibaca seluruhnya */
    function barisMilik(t, kolom, ids) { return db.milik ? db.milik(t, kolom, ids) : db.all(t).filter(function (x) { return ids[x[kolom]]; }); }
    function tambahBanyak(t, rows) { if (!rows.length) return; if (db.addMany) db.addMany(t, rows); else rows.forEach(function (r) { db.add(t, r); }); }
    function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
    function stokDari(b) { return b.stok === '' || b.stok === null || b.stok === undefined ? null : num(b.stok); }
    function bulatUang(v, label) { var n = Math.round(Number(v)); if (!isFinite(n) || n < 0 || n > 1e9) gagal(label + ' tidak valid.'); return n; }
    function tempatBoleh(ctx) {
      if (ctx.peran === 'perangkat') return [ctx.unit];
      if (ctx.peran === 'pegawai') return String(ctx.user.unit || '').split(',').filter(function (t) { return UNIT_JAGA[t]; });
      return Object.keys(UNIT_JAGA);
    }
    function barisBarang(b, lengkap) {
      var o = {
        id: String(b.id), kode: String(b.kode), barcode: String(b.barcode || ''), nama: String(b.nama), unit: b.unit, jenis: b.jenis || 'barang', kategori: String(b.kategori || ''),
        satuan: String(b.satuan || 'Pcs'), hargaJual: num(b.hargaJual), stok: stokDari(b), stokMin: b.stokMin === '' || b.stokMin === undefined ? null : num(b.stokMin),
        aktif: bool(b.aktif), laku: num(b.laku)
      };
      /* Harga modal hanya untuk manajer & pengawas */
      if (lengkap) {
        o.hargaBeli = b.hargaBeli === '' || b.hargaBeli === undefined ? null : num(b.hargaBeli); o.titipan = bool(b.titipan); o.pemilik = String(b.pemilik || '');
        o.hargaSetor = num(b.hargaSetor); o.perluCek = String(b.perluCek || ''); o.catatan = String(b.catatan || ''); o.opnamePada = b.opnamePada ? iso(b.opnamePada) : '';
      }
      return o;
    }
    function barisLayanan(l) {
      return { id: String(l.id), kode: String(l.kode), nama: String(l.nama), unit: l.unit, satuan: String(l.satuan || ''), harga: num(l.harga), hargaMin: num(l.hargaMin), tingkat: String(l.tingkat || ''), urutan: num(l.urutan), aktif: bool(l.aktif) };
    }
    function barisNota(t, items) {
      return {
        id: String(t.id), nomor: String(t.nomor), waktu: iso(t.waktu), tempat: t.tempat, kasirId: String(t.kasirId), kasirNama: String(t.kasirNama), antrean: num(t.antrean) || '', antreanSelesai: bool(t.antreanSelesai),
        metode: t.metode, namaPembeli: String(t.namaPembeli || ''), hpPembeli: String(t.hpPembeli || ''), total: num(t.total), bayar: num(t.bayar), kembali: num(t.kembali),
        status: t.status === 'batal' ? 'batal' : 'sah', lunasPada: t.lunasPada ? iso(t.lunasPada) : '', lunasMetode: t.lunasMetode || '', lunasOleh: t.lunasOleh || '',
        alasanBatal: t.alasanBatal || '', dibatalkanOleh: t.dibatalkanOleh || '', dibatalkanPada: t.dibatalkanPada ? iso(t.dibatalkanPada) : '', kembaliMetode: t.kembaliMetode || '', diperiksa: t.diperiksa || '',
        catatan: t.catatan || '', items: items || []
      };
    }
    /* modal hanya diminta oleh laporan; tidak pernah dikirim ke HP kasir */
    function denganItem(trx, arsip, modal) {
      var per = {}, ada = {}, retur = {}, cicil = {}, baca = function (t) { return db.all(t).concat(arsip ? db.all('Arsip' + t) : []); };
      trx.forEach(function (t) { ada[t.id] = true; });
      if (trx.length) {
        var lihat = {};
        (arsip ? baca('TransaksiItem') : barisMilik('TransaksiItem', 'transaksiId', ada)).forEach(function (i) {
          if (!ada[i.transaksiId] || lihat[i.id]) return;
          lihat[i.id] = true;
          var baris = { refId: String(i.refId || ''), kode: String(i.kode || ''), nama: String(i.nama), jenis: i.jenis, unit: i.unit, jumlah: num(i.jumlah), harga: num(i.harga), subtotal: num(i.subtotal), diskon: num(i.diskon) };
          if (modal) baris.modal = i.modal === '' || i.modal === null || i.modal === undefined ? null : num(i.modal);
          (per[i.transaksiId] = per[i.transaksiId] || []).push(baris);
        });
        db.all('Retur').forEach(function (r) { if (ada[r.transaksiId]) (retur[r.transaksiId] = retur[r.transaksiId] || []).push({ id: String(r.id), no: num(r.no), jumlah: num(r.jumlah), nilai: num(r.nilai), metode: r.metode, waktu: iso(r.waktu), oleh: r.oleh, alasan: r.alasan || '' }); });
        db.all('BayarBon').forEach(function (b) { if (ada[b.transaksiId] && b.status !== 'batal') (cicil[b.transaksiId] = cicil[b.transaksiId] || []).push({ id: String(b.id), waktu: iso(b.waktu), jumlah: num(b.jumlah), metode: b.metode, oleh: b.oleh }); });
      }
      return trx.map(function (t) { var n = barisNota(t, per[t.id]); n.retur = retur[t.id] || []; n.bayarBon = cicil[t.id] || []; if (modal) n.diterima = t.diterima ? iso(t.diterima) : ''; return n; });
    }
    /* Nota sejak waktu tertentu; arsip hanya dibaca bila periodenya memang lama */
    function notaSejak(dari, saring, modal) {
      var lama = dari < batasArsip() + 86400000, lihat = {};
      var t = db.all('Transaksi').concat(lama ? db.all('ArsipTransaksi') : []).filter(function (x) { if (lihat[x.id] || !saring(x)) return false; return lihat[x.id] = true; });
      return denganItem(t, lama, modal);
    }
    /* Pindahkan nota lama yang sudah selesai. Disalin dulu baru dihapus; bila terputus di tengah, dijalankan ulang dengan aman. */
    function arsipkan(minimal) {
      var batas = batasArsip(), tua = function (w) { return !w || keDate(w).getTime() < batas; };
      var semua = db.all('Transaksi'), pindah = {}, n = 0;
      semua.forEach(function (t) { if (t.status !== 'proses' && tua(t.waktu) && tua(t.lunasPada) && tua(t.dibatalkanPada) && (t.status === 'batal' || t.metode !== 'Belum' || t.lunasPada)) { pindah[t.id] = true; n++; } });
      if (n < (minimal === undefined ? 200 : minimal) || !n) return 0;
      function geser(tabel, kena) {
        var baris = db.all(tabel), sudah = {}, p = baris.filter(kena); if (!p.length) return;
        db.all('Arsip' + tabel).forEach(function (x) { sudah[x.id] = true; });
        tambahBanyak('Arsip' + tabel, p.filter(function (x) { return !sudah[x.id]; }));
        if (env.pastikan) env.pastikan();
        db.setAll(tabel, baris.filter(function (x) { return !kena(x); }));
      }
      geser('TransaksiItem', function (i) { return pindah[i.transaksiId]; });
      geser('MutasiStok', function (m) { return tua(m.waktu); });
      geser('Transaksi', function (t) { return pindah[t.id]; });
      naikRev(); catatLog('Sistem', 'arsipkan nota lama', { nama: n + ' nota' });
      return n;
    }
    function barisKas(k) {
      return {
        id: k.id, tanggal: String(k.tanggal), tempat: k.tempat, modalAwal: num(k.modalAwal), dibukaOleh: k.dibukaOleh || '', dibukaPada: k.dibukaPada ? iso(k.dibukaPada) : '',
        tunaiSistem: num(k.tunaiSistem), qrisSistem: num(k.qrisSistem), tunaiFisik: num(k.tunaiFisik), selisih: num(k.selisih), setorBri: num(k.setorBri), sisaKas: num(k.sisaKas), setorKe: k.setorKe === 'TUNAI' ? 'TUNAI' : 'BRI',
        status: k.status, catatan: k.catatan || '', ditutupOleh: k.ditutupOleh || '', ditutupPada: k.ditutupPada ? iso(k.ditutupPada) : ''
      };
    }

    /* Mengubah stok sekaligus mencatat mutasinya. perubahan: [{ barangId, jumlah, laku, lewat }]
       lewat = barangnya sudah ikut hitung fisik, jadi stoknya tidak diubah lagi */
    function mutasikan(perubahan, info, patchLain) { mutasikanBanyak([{ perubahan: perubahan, info: info }], patchLain); }
    function mutasikanBanyak(daftar, patchLain) {
      var baris = [], semua = {}, patch = {};
      db.all('Barang').forEach(function (b) { semua[b.id] = b; });
      daftar.forEach(function (d) {
        var per = {}, info = d.info;
        d.perubahan.forEach(function (p) { if (semua[p.barangId]) { var o = per[p.barangId] = per[p.barangId] || { jumlah: 0, laku: 0 }; o.jumlah += p.jumlah; o.laku += p.laku || 0; if (p.lewat) o.lewat = true; } });
        Object.keys(per).forEach(function (id) {
          var b = semua[id], stok = stokDari(b), ubah = patch[id] = patch[id] || {};
          /* Penjualan sebelum hitung fisik terakhir sudah termasuk dalam hasil hitungan */
          var lewat = per[id].lewat || (b.opnamePada && keDate(info.waktu).getTime() < keDate(b.opnamePada).getTime());
          if (stok !== null && !lewat) { stok += per[id].jumlah; b.stok = ubah.stok = stok; }
          if (per[id].laku) b.laku = ubah.laku = Math.max(0, num(b.laku) + per[id].laku);
          baris.push({
            id: info.refId ? info.refId + ':' + info.jenis + ':' + id : env.uid(), waktu: info.waktu, barangId: id, nama: b.nama, jenis: info.jenis, jumlah: per[id].jumlah,
            stokSetelah: stok === null ? '' : stok, refId: info.refId || '', oleh: info.oleh, catatan: lewat ? 'sebelum hitung fisik, stok tidak diubah' : info.catatan || '', modal: b.hargaBeli === undefined ? '' : b.hargaBeli
          });
        });
      });
      Object.keys(patchLain || {}).forEach(function (id) { var p = patch[id] = patch[id] || {}; Object.keys(patchLain[id]).forEach(function (k) { p[k] = patchLain[id][k]; }); });
      ubahBanyak('Barang', Object.keys(patch).filter(function (id) { return Object.keys(patch[id]).length; }).map(function (id) { return { id: id, ubah: patch[id] }; }));
      tambahBanyak('MutasiStok', baris);
    }

    function simpanRincian(trx, items, lanjutan) {
      var sudah = {}, stokSudah = false;
      if (lanjutan) { /* kiriman sebelumnya terputus di tengah jalan */
        db.all('TransaksiItem').forEach(function (i) { if (String(i.transaksiId) === String(trx.id)) sudah[i.id] = true; });
        stokSudah = db.all('MutasiStok').some(function (m) { return String(m.refId) === String(trx.id) && m.jenis === 'jual'; });
      }
      tambahBanyak('TransaksiItem', items.filter(function (i) { return !sudah[i.id]; }));
      if (!stokSudah) mutasikan(itemJual(items), { waktu: trx.waktu, jenis: 'jual', refId: trx.id, oleh: trx.kasirNama });
      db.update('Transaksi', trx.id, { status: 'sah' });
    }

    /* Memeriksa satu nota. Mengembalikan { hasil } bila sudah ada, atau { trx, items, lanjutan } untuk disimpan */
    function siapkanJual(ev, ctx, u) {
      var n = ev.nota || {}, id = String(n.id || ''), now = env.now();
      if (!id || !UNIT_TEMPAT[n.tempat]) gagal('Nota tidak lengkap.');
      if (tempatBoleh(ctx).indexOf(n.tempat) < 0) gagal('Bukan kasir unit ini.');
      if (!n.items || !n.items.length || n.items.length > 200) gagal('Nota tidak berisi barang.');
      if (!METODE[n.metode]) gagal('Cara bayar tidak dikenal.');
      var waktu = keDate(n.waktu);
      if (isNaN(waktu.getTime())) gagal('Waktu nota tidak valid.');
      var ada = cariId('Transaksi', id);
      if ((ada && ada.status !== 'proses') || (!ada && waktu.getTime() < batasArsip() + 86400000 && cariId('ArsipTransaksi', id))) return { hasil: { id: ev.id, ok: true, pesan: 'sudah tercatat' } };

      var barang = {}, layanan = {}, tanda = [], total = 0;
      db.all('Barang').forEach(function (b) { barang[b.id] = b; });
      db.all('Layanan').forEach(function (l) { layanan[l.id] = l; });
      if (waktu.getTime() > now.getTime() + 5 * 60000) tanda.push('jam HP lebih cepat dari server');
      else if (ev.selisihJam) tanda.push('jam HP ' + (ev.selisihJam > 0 ? 'lebih cepat ' : 'lebih lambat ') + Math.abs(ev.selisihJam) + ' menit');
      if (titipan(ev, ctx)) tanda.push('dikirim oleh ' + ctx.user.nama);
      if (!bool(u.aktif)) tanda.push('akun kasir sudah nonaktif saat data diterima');
      var items = n.items.map(function (i, no) {
        var jumlah = Number(i.jumlah), harga = bulatUang(i.harga, 'Harga'), subtotal = bulatUang(i.subtotal, 'Jumlah harga');
        if (!(jumlah > 0) || jumlah !== Math.floor(jumlah) || jumlah > 100000) gagal('Jumlah barang tidak valid.');
        var asal = i.jenis === 'barang' ? barang[i.refId] : i.jenis === 'layanan' ? layanan[i.refId] : null;
        var unit = asal ? asal.unit : i.unit, modal = '', seharusnya = harga * jumlah, diskon = 0;
        if (UNIT_TEMPAT[n.tempat].indexOf(unit) < 0) gagal('Barang bukan milik kasir ini.');
        if (i.jenis === 'barang' && asal) {
          modal = bool(asal.titipan) ? num(asal.hargaSetor) : asal.hargaBeli === '' || asal.hargaBeli === undefined ? '' : num(asal.hargaBeli);
          seharusnya = num(asal.hargaJual) * jumlah;
        } else if (i.jenis === 'layanan' && asal) {
          seharusnya = hargaLayanan(asal, jumlah).subtotal;
          if (unit === 'PRINT' && num(i.diskon) > 0) {
            diskon = Math.min(seharusnya, Math.round(num(i.diskon)));
            tanda.push('diskon ' + asal.nama + ' Rp' + diskon + (diskon > seharusnya * num(pengaturan().diskonMaksPersen) / 100 && u.peran !== 'manajer' ? ', MELEBIHI BATAS' : ''));
            seharusnya -= diskon;
          }
        }
        else tanda.push('harga manual: ' + String(i.nama || '').slice(0, 40));
        /* Uang yang diterima tetap dicatat apa adanya, hanya diberi tanda */
        if (asal && subtotal !== seharusnya) tanda.push('harga ' + asal.nama + ' beda dari daftar (' + subtotal + ' / ' + seharusnya + ')');
        total += subtotal;
        return {
          id: id + '-' + (no + 1), transaksiId: id, waktu: iso(waktu), refId: asal ? asal.id : '', kode: asal ? asal.kode : '', nama: asal ? asal.nama : String(i.nama || 'Lainnya').slice(0, 80),
          jenis: asal ? i.jenis : 'lain', unit: unit, jumlah: jumlah, harga: harga, modal: modal, subtotal: subtotal, diskon: diskon || ''
        };
      });
      var nama = String(n.namaPembeli || '').trim().replace(/\s+/g, ' ').slice(0, 60);
      if (n.metode === 'Belum' && !nama) { nama = 'Tanpa nama'; tanda.push('bon tanpa nama'); }
      if (n.metode === 'Tunai' && num(n.bayar) && num(n.bayar) < total) tanda.push('uang kurang ' + (total - num(n.bayar)));
      var trx = {
        id: id, nomor: nomorNota(n.tempat, waktu, id), waktu: iso(waktu), tempat: n.tempat, kasirId: u.id, kasirNama: u.nama, antrean: n.tempat === 'BK' ? num(n.antrean) || '' : '', antreanSelesai: false,
        metode: n.metode, namaPembeli: nama, hpPembeli: String(n.hpPembeli || '').replace(/[^\d+]/g, '').slice(0, 16), total: total, bayar: n.metode === 'Tunai' ? num(n.bayar) || total : 0,
        kembali: n.metode === 'Tunai' ? Math.max(0, (num(n.bayar) || total) - total) : 0, status: 'proses', lunasPada: '', lunasMetode: '', lunasOleh: '', alasanBatal: '', dibatalkanOleh: '', dibatalkanPada: '',
        perangkat: ev.perangkat || '', versiApp: ev.versi || '', catatan: tanda.join('; '), diterima: iso(now), kembaliMetode: '', diperiksa: ''
      };
      return { trx: trx, items: items, lanjutan: !!ada };
    }
    function galatEv(ev, e) { return e instanceof GalatPengguna ? { id: ev.id, ok: false, tolak: true, pesan: e.pesan } : { id: ev.id, ok: false, pesan: String(e && e.message || e) }; }
    /* Nota yang datang bersamaan ditulis sekaligus. Status 'proses' baru menjadi 'sah' setelah semua rinciannya masuk,
       jadi bila terputus di tengah, kiriman ulang melengkapinya. */
    function prosesJualBanyak(evs, ctx) {
      var baru = [], sudah = {}, hasil = evs.map(function (ev) {
        try {
          var id = String((ev.nota || {}).id || ''); if (sudah[id]) return { id: ev.id, ok: true, pesan: 'sudah tercatat' };
          var s = siapkanJual(ev, ctx, pelaku(ev, ctx)); if (s.hasil) return s.hasil;
          sudah[id] = true;
          if (s.lanjutan) simpanRincian(s.trx, s.items, true); else baru.push(s);
          return { id: ev.id, ok: true };
        } catch (e) { return galatEv(ev, e); }
      });
      if (!baru.length) return hasil;
      try {
        tambahBanyak('Transaksi', baru.map(function (s) { return s.trx; }));
        tambahBanyak('TransaksiItem', baru.reduce(function (a, s) { return a.concat(s.items); }, []));
        mutasikanBanyak(baru.map(function (s) { return { perubahan: itemJual(s.items), info: { waktu: s.trx.waktu, jenis: 'jual', refId: s.trx.id, oleh: s.trx.kasirNama } }; }));
        ubahBanyak('Transaksi', baru.map(function (s) { return { id: s.trx.id, ubah: { status: 'sah' } }; }));
      } catch (e) { var kena = {}; baru.forEach(function (s) { kena[s.trx.id] = true; }); return evs.map(function (ev, n) { return kena[(ev.nota || {}).id] ? galatEv(ev, e) : hasil[n]; }); }
      return hasil;
    }
    function itemJual(items) { return items.filter(function (i) { return i.jenis === 'barang'; }).map(function (i) { return { barangId: i.refId, jumlah: -i.jumlah, laku: i.jumlah }; }); }

    function samaWaktu(a, b) { return !!a && Math.abs(keDate(a).getTime() - keDate(b).getTime()) < 1500; }
    function notaKasir(id, ctx) {
      var t = cariId('Transaksi', id);
      if (!t && cariId('ArsipTransaksi', id)) gagal('Nota ini sudah lebih dari ' + HARI_ARSIP + ' hari dan sudah diarsipkan, jadi tidak bisa diubah lagi.');
      if (!t) throw new Error('Nota belum sampai di server.'); // dicoba lagi: nota mungkin masih dalam antrean HP
      if (tempatBoleh(ctx).indexOf(t.tempat) < 0) gagal('Nota ini milik unit lain.');
      return t;
    }
    function pelaku(ev, ctx) {
      var u = pengguna(ev.userId);
      if (!u) gagal('Pengguna tidak dikenal.');
      if (ctx.peran !== 'perangkat' && String(ctx.user.id) !== String(u.id) && !titipan(ev, ctx)) gagal('Tidak boleh mencatat atas nama orang lain.');
      if (ctx.peran === 'perangkat' && u.peran === 'pegawai' && String(u.unit).split(',').indexOf(ctx.unit) < 0) gagal(u.nama + ' bukan pegawai unit ini.');
      return u;
    }
    function prosesKasir(ev, ctx) {
      var u = pelaku(ev, ctx), now = iso(env.now()), manajer, t;
      /* HP unit tidak membawa bukti login manajer, jadi hak manajer hanya dari akun manajer */
      manajer = ctx.peran === 'manajer' && (!titipan(ev, ctx) || u.peran === 'manajer');
      var waktu = keDate(ev.waktu);
      if (isNaN(waktu.getTime())) gagal('Waktu tidak valid.');

      var bolehUbah = function () { return manajer || (String(t.kasirId) === String(u.id) && tglKey(t.waktu) === tglKey(waktu)); };
      var nota1 = function (x) { return denganItem([x])[0]; };
      var metodeUang = function (m) { if (m !== 'Tunai' && m !== 'QRIS') gagal('Cara bayar tidak dikenal.'); return m; };
      if (ev.tipe === 'batalJual') {
        t = notaKasir(ev.notaId, ctx);
        if (t.status === 'batal') return { id: ev.id, ok: true };
        if (String(ev.alasan || '').trim().length < 3) gagal('Alasan pembatalan wajib diisi.');
        if (!bolehUbah()) gagal('Kasir hanya boleh membatalkan notanya sendiri di hari yang sama.');
        var nt = nota1(t), kembali = uangDiterima(nt);
        /* Uang yang pernah diterima dicatat keluar pada hari pembatalan; stok kembali pada saat itu juga */
        db.update('Transaksi', t.id, { status: 'batal', alasanBatal: String(ev.alasan).trim(), dibatalkanOleh: u.nama, dibatalkanPada: iso(waktu), diperiksa: '',
          kembaliMetode: kembali > 0 ? metodeUang(ev.kembaliMetode || (t.metode === 'Belum' ? (t.lunasMetode === 'QRIS' ? 'QRIS' : 'Tunai') : t.metode)) : '' });
        mutasikan(nt.items.map(function (i, no) { return { jenis: i.jenis, barangId: i.refId, jumlah: i.jumlah - sudahRetur(nt, no) }; }).filter(function (i) { return i.jenis === 'barang' && i.jumlah > 0; })
          .map(function (i) { return { barangId: i.barangId, jumlah: i.jumlah, laku: -i.jumlah }; }), { waktu: iso(waktu), jenis: 'batal', refId: t.id, oleh: u.nama });
        catatLog(u.nama, 'batalkan nota', { nama: t.nomor, total: t.total, dikembalikan: kembali, alasan: ev.alasan });
        return { id: ev.id, ok: true };
      }
      if (ev.tipe === 'retur') {
        t = notaKasir(ev.notaId, ctx);
        var nr = nota1(t);
        if (nr.retur.some(function (x) { return x.id.indexOf(ev.id + ':') === 0; })) return { id: ev.id, ok: true };
        if (t.status === 'batal') gagal('Nota ini sudah dibatalkan.');
        if (String(ev.alasan || '').trim().length < 3) gagal('Alasan pengembalian wajib diisi.');
        if (!bolehUbah()) gagal('Kasir hanya boleh menerima pengembalian notanya sendiri di hari yang sama.');
        if (!ev.items || !ev.items.length) gagal('Pilih barang yang dikembalikan.');
        var nilai = 0, baris = ev.items.map(function (i) {
          var b = nr.items[i.no], q = Number(i.jumlah);
          if (!b || !(q > 0) || q !== Math.floor(q) || q + sudahRetur(nr, i.no) > b.jumlah) gagal('Jumlah yang dikembalikan melebihi isi nota.');
          var v = nilaiRetur(nr, i.no, q); nilai += v;
          return { id: ev.id + ':' + i.no, transaksiId: t.id, no: i.no, refId: b.refId, nama: b.nama, jenis: b.jenis, jumlah: q, nilai: v, metode: '', waktu: iso(waktu), oleh: u.nama, alasan: String(ev.alasan).trim().slice(0, 200) };
        });
        var met = bonTerbuka(nr) ? 'Bon' : metodeUang(ev.metode);
        if (met === 'Bon' && nilai > sisaBon(nr)) gagal('Nilainya lebih besar dari sisa bon. Batalkan notanya saja.');
        baris.forEach(function (x) { x.metode = met; });
        mutasikan(baris.filter(function (x) { return x.jenis === 'barang'; }).map(function (x) { return { barangId: x.refId, jumlah: x.jumlah, laku: -x.jumlah }; }), { waktu: iso(waktu), jenis: 'retur', refId: ev.id, oleh: u.nama });
        tambahBanyak('Retur', baris);
        db.update('Transaksi', t.id, met === 'Bon' && nilai === sisaBon(nr) ? { diperiksa: '', lunasPada: iso(waktu), lunasMetode: 'Retur', lunasOleh: u.nama } : { diperiksa: '' });
        catatLog(u.nama, 'retur barang', { nama: t.nomor, nilai: nilai, metode: met, alasan: ev.alasan });
        return { id: ev.id, ok: true };
      }
      if (ev.tipe === 'lunas') {
        metodeUang(ev.metode);
        (ev.notaIds || []).map(function (id) { return notaKasir(id, ctx); }).forEach(function (x) {
          if (!bonTerbuka(x)) return;
          db.update('Transaksi', x.id, { lunasPada: iso(waktu), lunasMetode: ev.metode, lunasOleh: u.nama });
          catatLog(u.nama, 'bon lunas', { nama: x.namaPembeli, nota: x.nomor, total: x.total, metode: ev.metode });
        });
        return { id: ev.id, ok: true };
      }
      if (ev.tipe === 'cicil') {
        metodeUang(ev.metode);
        var bayar = bulatUang(ev.jumlah, 'Jumlah cicilan'), daftar = (ev.notaIds || []).map(function (id) { return notaKasir(id, ctx); });
        if (!(bayar > 0)) gagal('Isi jumlah cicilan.');
        var sudah = db.all('BayarBon').filter(function (b) { return String(b.id).indexOf(ev.id + ':') === 0; });
        if (!sudah.length) {
          var bagi = bagiCicilan(denganItem(daftar), bayar);
          if (bagi.lebih > 0) gagal('Cicilan lebih besar dari sisa bon.');
          tambahBanyak('BayarBon', bagi.bagian.map(function (x) { return { id: ev.id + ':' + x.nota.id, transaksiId: x.nota.id, waktu: iso(waktu), jumlah: x.jumlah, metode: ev.metode, oleh: u.nama, status: 'sah' }; }));
          catatLog(u.nama, 'cicilan bon', { nama: daftar[0] && daftar[0].namaPembeli, jumlah: bayar, metode: ev.metode });
        }
        denganItem(daftar.map(function (x) { return cariId('Transaksi', x.id); })).forEach(function (x) { if (bonTerbuka(x) && sisaBon(x) === 0) db.update('Transaksi', x.id, { lunasPada: iso(waktu), lunasMetode: ev.metode, lunasOleh: u.nama }); });
        return { id: ev.id, ok: true };
      }
      if (ev.tipe === 'batalLunas') {
        if (!manajer) gagal('Hanya manajer yang boleh membatalkan pelunasan.');
        t = notaKasir(ev.notaId, ctx);
        db.all('BayarBon').forEach(function (b) { if (String(b.transaksiId) === String(t.id) && b.status !== 'batal') db.update('BayarBon', b.id, { status: 'batal' }); });
        db.update('Transaksi', t.id, { lunasPada: '', lunasMetode: '', lunasOleh: '' });
        catatLog(u.nama, 'batalkan pelunasan bon', { nama: t.namaPembeli, nota: t.nomor, total: t.total });
        return { id: ev.id, ok: true };
      }
      if (ev.tipe === 'ajukanMasuk') {
        if (cariId('BarangMasuk', ev.id)) return { id: ev.id, ok: true };
        var bm = cariId('Barang', ev.barangId), jm = Number(ev.jumlah);
        if (!bm) gagal('Barang tidak ditemukan.');
        if (!(jm > 0) || jm !== Math.floor(jm)) gagal('Jumlah harus angka bulat lebih dari 0.');
        db.add('BarangMasuk', { id: ev.id, waktu: iso(waktu), barangId: bm.id, nama: bm.nama, jumlah: jm, catatan: String(ev.catatan || '').slice(0, 200), oleh: u.nama, userId: u.id, status: 'menunggu', diputusOleh: '', diputusPada: '' });
        return { id: ev.id, ok: true };
      }
      if (ev.tipe === 'perluBeli') {
        if (ctx.peran === 'pengawas') gagal('Pengawas hanya melihat.');
        if (cariId('PerluBeli', ev.id)) return { id: ev.id, ok: true };
        var bp = ev.barangId ? cariId('Barang', ev.barangId) : null, unitP = bp ? bp.unit : String(ev.unit || ''), namaP = bp ? bp.nama : String(ev.nama || '').trim().slice(0, 80);
        if (ev.barangId && !bp) gagal('Barang tidak ditemukan.');
        if (namaP.length < 2) gagal('Tulis nama barangnya.');
        if (!ALASAN_BELI[ev.alasan]) gagal('Pilih habis, hampir habis, atau perlu dibeli.');
        if (!tempatBoleh(ctx).some(function (x) { return UNIT_TEMPAT[x].indexOf(unitP) >= 0; })) gagal('Bukan barang unit ini.');
        var pb = { barangId: bp ? String(bp.id) : '', nama: namaP, unit: unitP, alasan: ev.alasan, catatan: String(ev.catatan || '').trim().slice(0, 200) };
        var lamaP = db.all('PerluBeli').filter(function (x) { return x.status === 'menunggu' && samaPerlu(x, pb); })[0];
        if (lamaP) { var ubahP = gabungPerlu(lamaP, pb); if (Object.keys(ubahP).length) db.update('PerluBeli', lamaP.id, ubahP); return { id: ev.id, ok: true, pesan: 'sudah ada di daftar' }; }
        pb.id = ev.id; pb.waktu = iso(waktu); pb.oleh = u.nama; pb.userId = u.id; pb.status = 'menunggu'; pb.diputusOleh = ''; pb.diputusPada = '';
        db.add('PerluBeli', pb);
        return { id: ev.id, ok: true };
      }
      if (ev.tipe === 'tutupBeli') {
        var pt = cariId('PerluBeli', ev.perluId);
        if (!pt || pt.status !== 'menunggu') return { id: ev.id, ok: true };
        if (!manajer && (String(pt.userId) !== String(u.id) || ev.status !== 'batal')) gagal('Hanya pencatatnya atau manajer yang boleh menghapus.');
        db.update('PerluBeli', pt.id, { status: ev.status === 'dibeli' ? 'dibeli' : 'batal', diputusOleh: u.nama, diputusPada: iso(waktu) });
        return { id: ev.id, ok: true };
      }
      if (ev.tipe === 'batalKeluar') {
        var kk = cariId('KasKeluar', ev.keluarId);
        if (!kk) throw new Error('Catatan uang keluar belum sampai di server.');
        if (tempatBoleh(ctx).indexOf(kk.tempat) < 0) gagal('Bukan kas unit ini.');
        if (kk.status === 'batal') return { id: ev.id, ok: true };
        if (kk.refId) gagal('Catatan ini dibuat manajer. Batalkan dari menu Belanja atau Kas.');
        if (!manajer && (String(kk.userId) !== String(u.id) || kk.tanggal !== tglKey(waktu))) gagal('Hanya pencatatnya di hari yang sama, atau manajer.');
        db.update('KasKeluar', kk.id, { status: 'batal', dibatalkanPada: now });
        catatLog(u.nama, 'batalkan uang keluar', { nama: kk.untuk, jumlah: kk.jumlah });
        return { id: ev.id, ok: true };
      }
      if (ev.tipe === 'antrean') {
        t = notaKasir(ev.notaId, ctx);
        db.update('Transaksi', t.id, { antreanSelesai: !!ev.selesai });
        return { id: ev.id, ok: true };
      }
      /* Kas harian */
      if (tempatBoleh(ctx).indexOf(ev.tempat) < 0) gagal('Bukan kas unit ini.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ev.tanggal))) gagal('Tanggal kas tidak valid.');
      var id = ev.tempat + '_' + ev.tanggal, k = cariId('KasHarian', id);
      if (ev.tipe === 'kasKeluar') {
        if (cariId('KasKeluar', ev.id)) return { id: ev.id, ok: true };
        var uk = bulatUang(ev.jumlah, 'Jumlah uang keluar'), untuk = String(ev.untuk || '').trim().slice(0, 120);
        if (!(uk > 0)) gagal('Isi jumlah uang keluar.');
        if (untuk.length < 3) gagal('Tulis uangnya untuk apa.');
        if (k && k.status === 'tutup' && waktu.getTime() > keDate(k.ditutupPada).getTime()) gagal('Kas ' + UNIT_JAGA[ev.tempat] + ' sudah ditutup. Minta manajer membuka lagi kasnya, lalu kirim ulang.');
        db.add('KasKeluar', { diterima: now, id: ev.id, tanggal: ev.tanggal, tempat: ev.tempat, waktu: iso(waktu), jumlah: uk, untuk: untuk, oleh: u.nama, userId: u.id, status: 'sah' });
        catatLog(u.nama, 'uang keluar dari laci', { nama: untuk, tempat: UNIT_JAGA[ev.tempat], jumlah: uk });
        return { id: ev.id, ok: true };
      }
      if (ev.tipe === 'kasBuka') {
        var modal = bulatUang(ev.modalAwal, 'Modal awal');
        if (!k) db.add('KasHarian', { id: id, tanggal: ev.tanggal, tempat: ev.tempat, modalAwal: modal, dibukaOleh: u.nama, dibukaPada: iso(waktu), tunaiSistem: '', qrisSistem: '', tunaiFisik: '', selisih: '', setorBri: '', sisaKas: '', status: 'buka', catatan: '', ditutupOleh: '', ditutupPada: '', diubah: now });
        else if (k.status === 'tutup') { if (samaWaktu(k.dibukaPada, waktu)) return { id: ev.id, ok: true }; gagal('Kas hari itu sudah ditutup.'); }
        else if (num(k.modalAwal) !== modal) {
          db.update('KasHarian', id, { modalAwal: modal, diubah: now });
          catatLog(u.nama, 'ubah modal awal kas', { nama: UNIT_JAGA[ev.tempat] + ' ' + ev.tanggal, sebelum: k.modalAwal, sesudah: modal });
        }
        return { id: ev.id, ok: true };
      }
      if (ev.tipe === 'kasTutup') {
        /* Kiriman yang sama datang lagi karena jawaban pertama tidak sampai di HP */
        if (k && k.status === 'tutup' && samaWaktu(k.ditutupPada, waktu) && k.ditutupOleh === u.nama) return { id: ev.id, ok: true, pesan: 'sudah tercatat' };
        if (k && k.status === 'tutup' && !manajer) gagal('Kas hari itu sudah ditutup oleh ' + k.ditutupOleh + '.');
        var fisik = bulatUang(ev.tunaiFisik, 'Uang fisik'), setor = bulatUang(ev.setorBri || 0, 'Setoran'), sistem = bulatUang(ev.tunaiSistem, 'Uang menurut aplikasi');
        if (setor > fisik) gagal('Setoran lebih besar dari uang di laci.');
        var isi = { tunaiSistem: sistem, qrisSistem: num(ev.qrisSistem), tunaiFisik: fisik, selisih: fisik - sistem, setorBri: setor, setorKe: ev.setorKe === 'TUNAI' ? 'TUNAI' : 'BRI', sisaKas: fisik - setor, status: 'tutup', catatan: String(ev.catatan || '').slice(0, 200), ditutupOleh: u.nama, ditutupPada: iso(waktu), diubah: now };
        if (!k) { isi.id = id; isi.tanggal = ev.tanggal; isi.tempat = ev.tempat; isi.modalAwal = num(ev.modalAwal); isi.dibukaOleh = u.nama; isi.dibukaPada = iso(waktu); db.add('KasHarian', isi); }
        else db.update('KasHarian', id, isi);
        catatLog(u.nama, 'tutup kas', { nama: UNIT_JAGA[ev.tempat] + ' ' + ev.tanggal, fisik: fisik, sistem: sistem, selisih: fisik - sistem, disetor: setor, ke: isi.setorKe === 'TUNAI' ? 'manajer' : 'BRI' });
        return { id: ev.id, ok: true };
      }
      gagal('Jenis data tidak dikenal.');
    }

    /* ---------- Foto produk ---------- */
    /* id foto: B:<id barang> atau L:<id layanan/menu>. HP hanya mengambil foto yang versinya berubah. */
    function taruh(t, o) { if (db.taruh) db.taruh(t, o); else if (cariId(t, o.id)) db.update(t, o.id, o); else db.add(t, o); }
    function petaFoto() { var p = {}; db.all('FotoBarang').forEach(function (f) { if (f.diubah) p[f.id] = String(f.diubah); }); return p; }
    function fotoBarang(req) {
      cekAuth(req);
      var ids = ((req.data || {}).ids || []).slice(0, 40).map(String);
      var baris = db.pilih ? db.pilih('FotoIsi', ids) : db.all('FotoIsi').filter(function (f) { return ids.indexOf(String(f.id)) >= 0; });
      return { foto: baris.filter(function (f) { return f.foto; }).map(function (f) { return { id: String(f.id), foto: String(f.foto) }; }) };
    }
    function fotoBarangSimpan(req) {
      var ctx = cekAuth(req, ['manajer']), d = req.data || {}, foto = String(d.foto || ''), lay = d.jenis === 'layanan';
      var x = cariId(lay ? 'Layanan' : 'Barang', d.id);
      if (!x) gagal('Barang tidak ditemukan.');
      if (foto && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(foto)) gagal('Foto tidak bisa dibaca.');
      if (foto.length > 45000) gagal('Foto terlalu besar.'); // satu sel Google Sheets paling banyak 50.000 huruf
      var id = (lay ? 'L:' : 'B:') + x.id, versi = foto ? 'v' + env.now().getTime().toString(36) : '';
      taruh('FotoIsi', { id: id, foto: foto }); taruh('FotoBarang', { id: id, diubah: versi });
      catatLog(ctx.user.nama, foto ? 'ubah foto produk' : 'hapus foto produk', { nama: x.nama });
      return { id: id, versi: versi };
    }

    /* Tiap HP yang melayani Bakaran mendapat deret nomor antrean sendiri, diberikan saat HP memuat data awal.
       HP yang 7 hari tidak dipakai melepas deretnya. */
    function kunciHp(ctx) { return ctx.peran === 'perangkat' ? 'd' + ctx.perangkat.id : 's' + (ctx.sesi.hp || ctx.sesi.id); }
    function petaDeret() { try { return JSON.parse(env.prop('DERET_ANTREAN') || '{}'); } catch (e) { return {}; } }
    function deretAntrean(ctx) { var x = petaDeret()[kunciHp(ctx)]; return x ? x[0] : 8; }
    function pesanDeret(ctx) {
      if (tempatBoleh(ctx).indexOf('BK') < 0 || ctx.peran === 'pengawas') return;
      var p = petaDeret(), k = kunciHp(ctx), t = tglKey(env.now()), batas = tglKey(env.now().getTime() - 7 * 86400000), pakai = {}, n = 0;
      if (p[k] && p[k][1] === t) return;
      Object.keys(p).forEach(function (x) { if (x !== k && p[x][1] < batas) delete p[x]; else if (x !== k) pakai[p[x][0]] = true; });
      if (p[k] && !pakai[p[k][0]]) n = p[k][0]; else { if (ctx.peran === 'manajer') n = 1; while (pakai[n] && n < 7) n++; }
      p[k] = [n, t]; env.setProp('DERET_ANTREAN', JSON.stringify(p));
    }
    /* Data yang dibutuhkan HP untuk berjualan tanpa internet */
    function kasirData(req) {
      var ctx = cekAuth(req), tempat = tempatBoleh(ctx), lengkap = ctx.peran === 'manajer' || ctx.peran === 'pengawas';
      var tanda = [VERSI, env.prop('REV') || 0, tglKey(env.now()), tempat.join(), ctx.peran].join('|');
      if (req.data && req.data.rev === tanda) return { sama: true };
      var unit = tempat.reduce(function (a, t) { return a.concat(UNIT_TEMPAT[t]); }, []);
      var hariIni = awalHari(env.now()).getTime(), mulai = hariIni, sisa = {}, terakhir = {};
      var kas = db.all('KasHarian').filter(function (k) { return tempat.indexOf(k.tempat) >= 0; });
      kas.forEach(function (k) {
        if (k.status === 'tutup' && (!terakhir[k.tempat] || String(k.tanggal) > String(terakhir[k.tempat].tanggal))) { terakhir[k.tempat] = k; }
        /* Kas lama yang lupa ditutup: ikutkan notanya agar masih bisa ditutup */
        var t = keDate(k.tanggal + 'T00:00:00+07:00').getTime();
        if (k.status === 'buka' && t >= hariIni - 14 * 86400000) mulai = Math.min(mulai, t);
      });
      /* Sisa kas ditambah uang dari nota yang dibuat setelah kas ditutup */
      var semuaTrx = db.all('Transaksi').filter(function (t) { return t.status !== 'proses'; });
      Object.keys(terakhir).forEach(function (x) {
        var k = terakhir[x], w = k.ditutupPada ? keDate(k.ditutupPada).getTime() : 0, hari = String(k.tanggal), kena = function (v) { return v && keDate(v).getTime() > w && tglKey(v) === hari; };
        var susul = w ? semuaTrx.filter(function (t) { return t.tempat === x && (kena(t.waktu) || kena(t.lunasPada) || kena(t.dibatalkanPada)); }) : [];
        sisa[x] = num(k.sisaKas) + (susul.length ? hitungKas(denganItem(susul), x, hari, [], k.ditutupPada).tunaiSesudah : 0);
      });
      /* Nota lama yang hari ini ada uang berpindah (cicilan atau retur) */
      var berubah = {}, mulaiKey = tglKey(mulai);
      db.all('BayarBon').concat(db.all('Retur')).forEach(function (x) { if (keDate(x.waktu).getTime() >= mulai) berubah[x.transaksiId] = true; });
      var batasPeriksa = hariIni - 31 * 86400000, dicek = lengkap && semuaTrx.filter(function (t) { return !t.diperiksa && keDate(t.waktu).getTime() >= batasPeriksa; });
      var adaRetur = {}; if (lengkap) db.all('Retur').forEach(function (x) { adaRetur[x.transaksiId] = [x]; });
      var trx = semuaTrx.filter(function (t) {
        if (tempat.indexOf(t.tempat) < 0) return false;
        return keDate(t.waktu).getTime() >= mulai || (t.metode === 'Belum' && t.status !== 'batal' && (!t.lunasPada || keDate(t.lunasPada).getTime() >= mulai)) || (t.dibatalkanPada && keDate(t.dibatalkanPada).getTime() >= mulai) || berubah[t.id];
      });
      return {
        waktu: iso(env.now()), tempat: tempat,
        barang: db.all('Barang').filter(function (b) { return unit.indexOf(b.unit) >= 0 && (lengkap || bool(b.aktif)); }).map(function (b) { return barisBarang(b, lengkap); }),
        layanan: db.all('Layanan').filter(function (l) { return unit.indexOf(l.unit) >= 0 && (lengkap || bool(l.aktif)); }).map(barisLayanan).sort(function (a, b) { return a.urutan - b.urutan; }),
        rev: tanda, foto: petaFoto(), nota: denganItem(trx),
        perluPeriksa: lengkap ? dicek.filter(function (t) { return perluPeriksa({ status: t.status, catatan: t.catatan, retur: adaRetur[t.id] }); }).length : 0,
        keluar: db.all('KasKeluar').filter(function (k) { return tempat.indexOf(k.tempat) >= 0 && String(k.tanggal) >= mulaiKey; }).map(barisKeluar),
        ajuan: db.all('BarangMasuk').filter(function (x) { return x.status === 'menunggu' && (lengkap || ctx.peran === 'perangkat' || String(x.userId) === String(ctx.user.id)); }).map(function (x) { return { id: String(x.id), waktu: iso(x.waktu), barangId: String(x.barangId), nama: x.nama, jumlah: num(x.jumlah), catatan: x.catatan || '', oleh: x.oleh, userId: String(x.userId), status: x.status }; }), sisaTerakhir: sisa,
        perlu: db.all('PerluBeli').filter(function (x) { return x.status === 'menunggu' && unit.indexOf(x.unit) >= 0; }).map(function (x) { return { id: String(x.id), waktu: iso(x.waktu), barangId: String(x.barangId || ''), nama: String(x.nama), unit: x.unit, alasan: x.alasan, catatan: String(x.catatan || ''), oleh: x.oleh, userId: String(x.userId) }; }),
        kas: kas.filter(function (k) { return keDate(k.tanggal + 'T00:00:00+07:00').getTime() >= mulai; }).map(barisKas), deret: tempat.indexOf('BK') >= 0 ? deretAntrean(ctx) : 0
      };
    }
    function barisKeluar(k) { return { id: String(k.id), tanggal: String(k.tanggal), tempat: k.tempat, waktu: iso(k.waktu), jumlah: num(k.jumlah), untuk: k.untuk, oleh: k.oleh, userId: String(k.userId), status: k.status, refId: String(k.refId || '') }; }
    function notaPeriksa(req) {
      cekAuth(req, ['manajer', 'pengawas']);
      var batas = awalHari(env.now()).getTime() - 31 * 86400000;
      return { nota: notaSejak(batas, function (t) { return !t.diperiksa && keDate(t.waktu).getTime() >= batas; }).filter(perluPeriksa) };
    }
    function notaDiperiksa(req) {
      var ctx = cekAuth(req, ['manajer']), ids = (req.data || {}).ids || [];
      var ada = {}; db.all('Transaksi').forEach(function (t) { ada[t.id] = true; });
      ubahBanyak('Transaksi', ids.slice(0, 200).filter(function (id) { return ada[id]; }).map(function (id) { return { id: id, ubah: { diperiksa: ctx.user.nama } }; }));
      naikRev(); return { ok: true };
    }
    /* Uang QRIS menurut aplikasi dibandingkan dengan yang benar-benar masuk menurut GoPay Merchant atau BRI */
    function qrisDaftar(req) {
      var h = daftarKas(req).hari, per = {}, d = req.data;
      h.forEach(function (x) { per[x.tanggal] = (per[x.tanggal] || 0) + x.hitung.qrisMasuk; });
      var cocok = {}; db.all('CocokQris').forEach(function (c) { if (String(c.id) >= String(d.dari) && String(c.id) <= String(d.sampai)) { cocok[c.id] = c; if (!(c.id in per)) per[c.id] = 0; } });
      return { hari: Object.keys(per).sort().reverse().map(function (t) { var c = cocok[t]; return { tanggal: t, sistem: per[t], masuk: c ? num(c.masuk) : null, catatan: c ? c.catatan || '' : '', oleh: c ? c.oleh : '' }; }) };
    }
    function qrisSimpan(req) {
      var ctx = cekAuth(req, ['manajer']), d = req.data || {};
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.tanggal))) gagal('Tanggal tidak valid.');
      taruh('CocokQris', { id: d.tanggal, masuk: bulatUang(d.masuk, 'Uang masuk'), catatan: String(d.catatan || '').slice(0, 200), oleh: ctx.user.nama, waktu: iso(env.now()) });
      catatLog(ctx.user.nama, 'cocokkan QRIS', { nama: d.tanggal, masuk: d.masuk });
      return { ok: true };
    }
    /* Barang yang sudah dibelanjakan atau diterima hilang sendiri dari daftar belanja */
    function sudahDibeli(barangIds, oleh) {
      var ada = {}; barangIds.forEach(function (x) { if (x) ada[x] = true; });
      ubahBanyak('PerluBeli', db.all('PerluBeli').filter(function (x) { return x.status === 'menunggu' && ada[x.barangId]; }).map(function (x) { return { id: x.id, ubah: { status: 'dibeli', diputusOleh: oleh, diputusPada: iso(env.now()) } }; }));
    }
    function masukPutuskan(req) {
      var ctx = cekAuth(req, ['manajer']), d = req.data || {}, x = cariId('BarangMasuk', d.id), now = iso(env.now());
      if (!x) gagal('Catatan tidak ditemukan.');
      if (x.status !== 'menunggu') return { ok: true };
      if (d.setuju) {
        var b = cariId('Barang', x.barangId), j = Number(d.jumlah || x.jumlah);
        if (!b) gagal('Barang tidak ditemukan.');
        if (!(j > 0) || j !== Math.floor(j)) gagal('Jumlah harus angka bulat lebih dari 0.');
        if (stokDari(b) === null) gagal('Stok barang ini belum pernah dihitung. Lakukan Hitung fisik dulu.');
        if (!db.all('MutasiStok').some(function (m) { return String(m.refId) === String(x.id); })) mutasikan([{ barangId: b.id, jumlah: j }], { waktu: iso(x.waktu), jenis: 'masuk', refId: x.id, oleh: x.oleh, catatan: 'disetujui ' + ctx.user.nama + (x.catatan ? ', ' + x.catatan : '') });
      }
      db.update('BarangMasuk', x.id, { status: d.setuju ? 'setuju' : 'tolak', jumlah: d.setuju ? Number(d.jumlah || x.jumlah) : x.jumlah, diputusOleh: ctx.user.nama, diputusPada: now });
      if (d.setuju) sudahDibeli([String(x.barangId)], ctx.user.nama);
      catatLog(ctx.user.nama, d.setuju ? 'setujui barang masuk' : 'tolak barang masuk', { nama: x.nama, jumlah: d.jumlah || x.jumlah, oleh: x.oleh });
      naikRev(); return { ok: true };
    }
    /* Salinan seluruh data untuk disimpan di luar akun Google. Tanpa PIN, kunci, dan gambar. */
    var TABEL_WAKTU = { Transaksi: 'waktu', TransaksiItem: 'waktu', Retur: 'waktu', BayarBon: 'waktu', KasKeluar: 'waktu', MutasiStok: 'waktu', Absensi: 'masuk', Log: 'waktu', BarangMasuk: 'waktu', PerluBeli: 'waktu' };
    function cadangan(req) {
      var ctx = cekAuth(req, ['manajer']), h = {}, bulan = String((req.data || {}).bulan || '');
      if (bulan && !/^\d{4}-\d{2}$/.test(bulan)) gagal('Bulan tidak valid.');
      ['Pengguna', 'Absensi', 'Jadwal', 'Pengaturan', 'Bisyaroh', 'BisyarohRincian', 'Barang', 'Layanan', 'Transaksi', 'TransaksiItem', 'Retur', 'BayarBon', 'KasHarian', 'KasKeluar', 'MutasiStok', 'BarangMasuk', 'PerluBeli', 'CocokQris', 'Log', 'ArsipTransaksi', 'ArsipTransaksiItem', 'ArsipMutasiStok'].concat(Buku.TABEL_BUKU).forEach(function (t) {
        var k = TABEL_WAKTU[t.replace(/^Arsip/, '')], d = db.all(t); if (bulan && k) d = d.filter(function (x) { return x[k] && tglKey(x[k]).slice(0, 7) === bulan; });
        h[t] = d; if (t === 'Pengguna') d.forEach(function (u) { delete u.pinHash; });
      });
      catatLog(ctx.user.nama, 'unduh cadangan', { nama: bulan || 'semua' });
      return { versi: VERSI, dibuat: iso(env.now()), bulan: bulan, tabel: h };
    }
    function daftarNota(req) {
      cekAuth(req, ['manajer', 'pengawas']);
      var d = req.data || {}, dari = keDate(d.dari).getTime(), sampai = keDate(d.sampai).getTime();
      return { nota: notaSejak(dari, function (t) { var w = keDate(t.waktu).getTime(); return w >= dari && w < sampai; }) };
    }
    /* Riwayat kas per hari. Angka tutup kas dibandingkan dengan nota terbaru, sebab nota offline atau pembatalan bisa menyusul. */
    function daftarKas(req) {
      cekAuth(req, ['manajer', 'pengawas']); var d = req.data || {};
      return { hari: hariKas(String(d.dari), String(d.sampai)).hari };
    }
    function hariKas(dari, sampai) {
      var hari = {};
      var masuk = function (w) { var k = tglKey(w); return k >= dari && k <= sampai; };
      var gerak = {}; db.all('BayarBon').concat(db.all('Retur')).forEach(function (x) { if (masuk(x.waktu)) gerak[x.transaksiId] = true; });
      var nota = notaSejak(keDate(dari + 'T00:00:00+07:00').getTime(), function (t) { return t.status !== 'proses' && (masuk(t.waktu) || (t.lunasPada && masuk(t.lunasPada)) || (t.dibatalkanPada && masuk(t.dibatalkanPada)) || gerak[t.id]); }, true);
      var keluar = db.all('KasKeluar').filter(function (k) { return String(k.tanggal) >= dari && String(k.tanggal) <= sampai; }).map(barisKeluar);
      nota.forEach(function (n) { [n.waktu].concat(uangNota(n).map(function (x) { return x.w; })).forEach(function (w) { if (w && masuk(w)) hari[n.tempat + '_' + tglKey(w)] = null; }); });
      keluar.forEach(function (k) { hari[k.tempat + '_' + k.tanggal] = null; });
      db.all('KasHarian').forEach(function (k) { if (String(k.tanggal) >= dari && String(k.tanggal) <= sampai) hari[k.id] = barisKas(k); });
      return {
        nota: nota, keluar: keluar, hari: Object.keys(hari).map(function (id) {
          var p = id.split('_'), k = hari[id], h = hitungKas(nota, p[0], p[1], keluar, k && k.status === 'tutup' ? k.ditutupPada : '');
          if (k && k.status === 'tutup') { k.selisihCatat = k.selisih; k.selisih = selisihKas(k, h); } // selisih menurut catatan terbaru
          return { id: id, tempat: p[0], tanggal: p[1], kas: k, hitung: h };
        }).sort(function (a, b) { return a.tanggal === b.tanggal ? (a.tempat < b.tempat ? 1 : -1) : a.tanggal < b.tanggal ? 1 : -1; })
      };
    }
    function kasBukaLagi(req) {
      var ctx = cekAuth(req, ['manajer']), k = cariId('KasHarian', req.data.id);
      if (!k) gagal('Kas tidak ditemukan.');
      db.update('KasHarian', k.id, { status: 'buka', diubah: iso(env.now()) });
      catatLog(ctx.user.nama, 'buka lagi kas', { nama: UNIT_JAGA[k.tempat] + ' ' + k.tanggal });
      return { ok: true };
    }

    function teksAngka(v, label, bolehKosong) {
      if (v === '' || v === null || v === undefined) { if (bolehKosong) return ''; gagal(label + ' wajib diisi.'); }
      var n = Number(v);
      if (!isFinite(n) || n < 0 || n > 1e9) gagal(label + ' tidak valid.');
      return n;
    }
    function barangSimpan(req) {
      var ctx = cekAuth(req, ['manajer']), d = req.data || {}, semua = db.all('Barang');
      var nama = String(d.nama || '').trim().replace(/\s+/g, ' ');
      if (nama.length < 2) gagal('Nama barang minimal 2 huruf.');
      if (['MART', 'MERCH', 'PRINT', 'BAKAR'].indexOf(d.unit) < 0) gagal('Pilih unit.');
      var jenis = d.jenis === 'bahan' ? 'bahan' : 'barang';
      if (jenis === 'barang' && d.unit !== 'MART' && d.unit !== 'MERCH') gagal('Barang dagangan hanya untuk Mart atau Merch. Untuk Printing dan Bakaran pilih "Bahan".');
      var barcode = String(d.barcode || '').replace(/\s/g, '');
      if (barcode && !/^\d{6,14}$/.test(barcode)) gagal('Barcode harus berupa 6–14 angka.');
      var lain = semua.filter(function (b) { return String(b.id) !== String(d.id || ''); });
      if (barcode) { var kembar = lain.filter(function (b) { return b.barcode && normBarcode(b.barcode) === normBarcode(barcode); })[0]; if (kembar) gagal('Barcode ini sudah dipakai ' + kembar.nama + '.'); }
      var titipan = !!d.titipan && jenis === 'barang', aktif = d.aktif !== false;
      var baru = {
        nama: nama, barcode: barcode, unit: d.unit, jenis: jenis, kategori: String(d.kategori || '').trim(), satuan: String(d.satuan || 'Pcs').trim(),
        hargaBeli: titipan ? '' : teksAngka(d.hargaBeli, 'Harga beli', true), hargaJual: jenis === 'bahan' ? 0 : teksAngka(d.hargaJual, 'Harga jual', !aktif) || 0,
        stokMin: teksAngka(d.stokMin, 'Stok minimum', true), titipan: titipan, pemilik: titipan ? String(d.pemilik || '').trim() : '', hargaSetor: titipan ? teksAngka(d.hargaSetor, 'Harga setor') : '',
        aktif: aktif, catatan: String(d.catatan || '').trim(), diubah: iso(env.now())
      };
      if (jenis === 'barang' && aktif && !(baru.hargaJual > 0)) gagal('Harga jual wajib diisi agar barang bisa dijual.');
      if (titipan && !baru.pemilik) gagal('Tulis nama pemilik barang titipan.');
      baru.perluCek = jenis === 'barang' && !titipan && baru.hargaBeli === '' ? 'harga beli kosong' : '';
      if (d.id) {
        var lama = semua.filter(function (b) { return String(b.id) === String(d.id); })[0];
        if (!lama) gagal('Barang tidak ditemukan.');
        db.update('Barang', lama.id, baru);
        catatLog(ctx.user.nama, num(lama.hargaJual) !== num(baru.hargaJual) ? 'ubah harga barang' : 'ubah barang', { nama: nama, sebelum: { hargaBeli: lama.hargaBeli, hargaJual: lama.hargaJual, aktif: bool(lama.aktif) }, sesudah: { hargaBeli: baru.hargaBeli, hargaJual: baru.hargaJual, aktif: aktif } });
        return { id: lama.id };
      }
      var awalan = jenis === 'bahan' ? 'BHN' : d.unit === 'MERCH' ? 'MRC' : 'MRT', maks = 0;
      semua.forEach(function (b) { var m = /^([A-Z]+)(\d+)$/.exec(String(b.kode)); if (m && m[1] === awalan) maks = Math.max(maks, Number(m[2])); });
      baru.kode = awalan + ('000' + (maks + 1)).slice(-4); baru.id = d.idBaru && !cariId('Barang', d.idBaru) ? String(d.idBaru) : env.uid(); baru.stok = ''; baru.laku = 0; baru.opnamePada = '';
      db.add('Barang', baru);
      catatLog(ctx.user.nama, 'tambah barang', { nama: nama, kode: baru.kode, hargaBeli: baru.hargaBeli, hargaJual: baru.hargaJual });
      return { id: baru.id };
    }
    /* Mengisi harga yang kosong untuk banyak barang sekaligus */
    function barangLengkapi(req) {
      var ctx = cekAuth(req, ['manajer']), semua = {}, ubah = [], d = ((req.data || {}).baris || []).slice(0, 400), now = iso(env.now()); db.all('Barang').forEach(function (b) { semua[b.id] = b; });
      d.forEach(function (x) {
        var b = semua[x.id], p = {}; if (!b) gagal('Barang tidak ditemukan.');
        if (x.hargaBeli !== undefined && x.hargaBeli !== '') { p.hargaBeli = teksAngka(x.hargaBeli, 'Harga beli ' + b.nama); if (b.perluCek === 'harga beli kosong') p.perluCek = ''; }
        if (x.hargaJual !== undefined && x.hargaJual !== '') { p.hargaJual = teksAngka(x.hargaJual, 'Harga jual ' + b.nama); if (!(p.hargaJual > 0)) gagal('Harga jual ' + b.nama + ' harus lebih dari 0.'); if (!bool(b.aktif) && !(num(b.hargaJual) > 0) && !/^\(TANPA NAMA/.test(b.nama)) p.aktif = true; }
        if (x.benar) p.perluCek = '';
        if (Object.keys(p).length) { p.diubah = now; ubah.push({ id: b.id, ubah: p }); }
      });
      if (!ubah.length) gagal('Belum ada yang diisi.');
      ubahBanyak('Barang', ubah);
      catatLog(ctx.user.nama, 'lengkapi harga barang', { nama: ubah.length + ' barang', barang: ubah.slice(0, 60).map(function (x) { return semua[x.id].nama + ': beli ' + (x.ubah.hargaBeli === undefined ? '-' : x.ubah.hargaBeli) + ', jual ' + (x.ubah.hargaJual === undefined ? '-' : x.ubah.hargaJual); }) });
      return { jumlah: ubah.length };
    }
    function layananSimpan(req) {
      var ctx = cekAuth(req, ['manajer']), d = req.data || {}, semua = db.all('Layanan');
      var nama = String(d.nama || '').trim().replace(/\s+/g, ' ');
      if (nama.length < 2) gagal('Nama minimal 2 huruf.');
      if (d.unit !== 'PRINT' && d.unit !== 'BAKAR') gagal('Pilih Printing atau Bakaran.');
      var harga = teksAngka(d.harga, 'Harga'); if (!(harga > 0)) gagal('Harga wajib diisi.');
      var tingkat = bacaTingkat(d.tingkat);
      if (String(d.tingkat || '').trim() && tingkat.length !== String(d.tingkat).split(/[,;\n]+/).filter(function (x) { return x.trim(); }).length) gagal('Harga job besar tidak valid.');
      var baru = { nama: nama, unit: d.unit, satuan: String(d.satuan || '').trim() || (d.unit === 'BAKAR' ? 'pcs' : 'lembar'), harga: harga, hargaMin: teksAngka(d.hargaMin, 'Harga minimal', true) || 0, tingkat: tingkat.map(function (t) { return t.min + ':' + t.harga; }).join(', '), aktif: d.aktif !== false, diubah: iso(env.now()) };
      if (d.id) {
        var lama = semua.filter(function (l) { return String(l.id) === String(d.id); })[0];
        if (!lama) gagal('Data tidak ditemukan.');
        db.update('Layanan', lama.id, baru);
        catatLog(ctx.user.nama, num(lama.harga) !== harga ? 'ubah harga layanan/menu' : 'ubah layanan/menu', { nama: nama, sebelum: { harga: lama.harga, tingkat: lama.tingkat }, sesudah: { harga: harga, tingkat: baru.tingkat } });
        return { id: lama.id };
      }
      var awalan = d.unit === 'BAKAR' ? 'BK' : 'P', lebar = d.unit === 'BAKAR' ? 2 : 3, maks = 0, urut = 0;
      semua.forEach(function (l) { var m = /^([A-Z]+)(\d+)$/.exec(String(l.kode)); if (m && m[1] === awalan) maks = Math.max(maks, Number(m[2])); urut = Math.max(urut, num(l.urutan)); });
      baru.kode = awalan + ('00' + (maks + 1)).slice(-Math.max(lebar, String(maks + 1).length)); baru.id = baru.kode; baru.urutan = urut + 1;
      db.add('Layanan', baru);
      catatLog(ctx.user.nama, 'tambah layanan/menu', { nama: nama, harga: harga });
      return { id: baru.id };
    }
    function stokCatat(req) {
      var ctx = cekAuth(req, ['manajer']), d = req.data || {}, now = iso(env.now()), b = cariId('Barang', d.barangId);
      if (!b) gagal('Barang tidak ditemukan.');
      if (!(d.jenis in JENIS_MUTASI) || d.jenis === 'opname') gagal('Jenis catatan stok tidak dikenal.');
      var jumlah = Number(d.jumlah);
      if (!(jumlah > 0) || jumlah !== Math.floor(jumlah)) gagal('Jumlah harus angka bulat lebih dari 0.');
      if (stokDari(b) === null) gagal('Stok barang ini belum pernah dihitung. Lakukan Hitung fisik dulu.');
      if (req.rid && db.all('MutasiStok').some(function (m) { return String(m.refId) === String(req.rid); })) return { ok: true };
      mutasikan([{ barangId: b.id, jumlah: JENIS_MUTASI[d.jenis] * jumlah }], { waktu: now, jenis: d.jenis, refId: req.rid || '', oleh: ctx.user.nama, catatan: String(d.catatan || '').trim() });
      catatLog(ctx.user.nama, 'stok ' + d.jenis, { nama: b.nama, jumlah: jumlah, catatan: d.catatan || '' });
      return { ok: true };
    }
    function stokOpname(req) {
      var ctx = cekAuth(req, ['manajer']), now = iso(env.now()), semua = {}, baris = [], daftar = (req.data || {}).baris || [];
      if (!daftar.length) gagal('Belum ada stok yang diisi.');
      db.all('Barang').forEach(function (b) { semua[b.id] = b; });
      daftar.forEach(function (d) {
        var j = Number(d.jumlah);
        if (!semua[d.barangId]) gagal('Barang tidak ditemukan.');
        if (d.jumlah === '' || !(j >= 0) || j !== Math.floor(j)) gagal('Jumlah ' + semua[d.barangId].nama + ' harus angka bulat.');
      });
      var ubah = {}; daftar.forEach(function (d) {
        var b = semua[d.barangId], lama = stokDari(b), j = Number(d.jumlah);
        b.stok = j; ubah[b.id] = { stok: j, opnamePada: now };
        baris.push({ id: env.uid(), waktu: now, barangId: b.id, nama: b.nama, jenis: 'opname', jumlah: lama === null ? j : j - lama, stokSetelah: j, refId: '', oleh: ctx.user.nama, catatan: lama === null ? 'hitungan pertama' : 'menurut aplikasi ' + lama, modal: b.hargaBeli === undefined ? '' : b.hargaBeli });
      });
      ubahBanyak('Barang', Object.keys(ubah).map(function (id) { return { id: id, ubah: ubah[id] }; }));
      tambahBanyak('MutasiStok', baris);
      catatLog(ctx.user.nama, 'hitung fisik stok', { nama: baris.length + ' barang' });
      return { ok: true, jumlah: baris.length };
    }
    function stokRiwayat(req) {
      cekAuth(req, ['manajer', 'pengawas']);
      return {
        mutasi: db.all('MutasiStok').filter(function (m) { return String(m.barangId) === String(req.data.barangId); }).slice(-60).reverse()
          .map(function (m) { return { waktu: iso(m.waktu), jenis: m.jenis, jumlah: num(m.jumlah), stokSetelah: m.stokSetelah === '' ? null : num(m.stokSetelah), oleh: m.oleh, catatan: m.catatan || '' }; })
      };
    }
    aksi.notaPeriksa = notaPeriksa; aksi.notaDiperiksa = notaDiperiksa; aksi.qrisDaftar = qrisDaftar; aksi.qrisSimpan = qrisSimpan; aksi.masukPutuskan = masukPutuskan; aksi.cadangan = cadangan;
    aksi.kasirData = kasirData; aksi.nota = daftarNota; aksi.kasDaftar = daftarKas; aksi.kasBukaLagi = kasBukaLagi;
    aksi.fotoBarang = fotoBarang; aksi.fotoBarangSimpan = fotoBarangSimpan; aksi.barangSimpan = barangSimpan; aksi.barangLengkapi = barangLengkapi; aksi.layananSimpan = layananSimpan; aksi.stokCatat = stokCatat; aksi.stokOpname = stokOpname; aksi.stokRiwayat = stokRiwayat;

    /* Rilis 3: belanja, kas, laba-rugi, laporan, baca nota AI (buku.js) */
    var buku = Buku.pasang({ env: env, gagal: gagal, iso: iso, bool: bool, cekAuth: cekAuth, cariId: cariId, tambahBanyak: tambahBanyak, bulatUang: bulatUang, stokDari: stokDari, mutasikan: mutasikan, ubahBanyak: ubahBanyak, hariKas: hariKas, notaSejak: notaSejak, batasArsip: batasArsip, naikRev: naikRev, catatLog: catatLog, barangSimpan: barangSimpan, pengaturan: pengaturan, sudahDibeli: sudahDibeli });
    Object.keys(buku.aksi).forEach(function (k) { aksi[k] = buku.aksi[k]; });

    function rosterUnit(unit, perangkatId) {
      return db.all('Pengguna').filter(function (u) {
        return bool(u.aktif) && u.peran === 'pegawai' && String(u.unit).split(',').indexOf(unit) >= 0;
      }).map(function (u) { var b = bersihPengguna(u); b.kunci = perasPin(u.pinHash, perangkatId); return b; })
        .sort(function (a, b) { return a.nama.localeCompare(b.nama); });
    }

    var AKSI_KASIR = ['fotoBarangSimpan', 'barangSimpan', 'barangLengkapi', 'layananSimpan', 'stokCatat', 'stokOpname', 'kasBukaLagi'];
    var AKSI_SEKALI = AKSI_KASIR.concat(['koreksiAbsen', 'bisyarohSimpan', 'bisyarohBayar', 'penggunaSimpan', 'masukPutuskan', 'qrisSimpan', 'belanjaSimpan', 'belanjaLunas', 'belanjaBatal', 'kasSimpan', 'kasBatal', 'keluarGolongkan', 'keluarCocokkan']);
    /* Menyimpan foto ke Drive memakan beberapa detik, jadi dikerjakan sebelum masuk antrean server.
       fotoRef hanya boleh diisi di sini: kiriman dari HP dibuang supaya orang tidak bisa menunjuk berkas Drive lain. */
    function siapkanFoto(req) {
      if (!req || typeof req !== 'object') return; delete req.fotoRef;
      var d = req.data || {}, ev = Array.isArray(d.events) ? d.events : []; ev.forEach(function (e) { if (e) delete e.fotoRef; });
      try {
        if (req.action === 'sync' && ev.some(function (e) { return e && e.foto; })) {
          var ctx = cekAuth(req, ['pegawai', 'manajer', 'perangkat']), nama = {}, absen = {}; db.all('Pengguna').forEach(function (u) { nama[u.id] = u.nama; }); db.all('Absensi').forEach(function (a) { absen[a.id] = a; });
          ev.forEach(function (e) {
            if (!e || !e.foto || (e.tipe !== 'masuk' && e.tipe !== 'pulang') || !nama[e.userId]) return;
            if (ctx.peran !== 'perangkat' && String(ctx.user.id) !== String(e.userId) && !titipan(e, ctx)) return;
            var a = absen[e.sesiId], lama = a && (e.tipe === 'masuk' ? a.fotoMasuk : a.fotoPulang); // kiriman ulang: fotonya sudah ada
            e.fotoRef = lama || env.simpanFoto(e.foto, tglKey(e.waktu) + '_' + nama[e.userId] + '_' + e.tipe + '_' + e.sesiId); delete e.foto;
          });
        } else if (req.action === 'belanjaSimpan' && (d.foto || []).length) {
          cekAuth(req, ['manajer']); if (cariId('Pembelian', d.id)) return;
          req.fotoRef = d.foto.slice(0, 8).filter(function (f) { return /^data:image\/(jpeg|png|webp);base64,/.test(f); }).map(function (f, n) { return env.simpanFoto(f, 'Nota ' + String(d.tanggal) + ' ' + String(d.toko || 'belanja').slice(0, 60) + ' ' + (n + 1), 'Foto Nota'); });
        }
      } catch (e) { /* ditangani lagi, dengan pesan yang benar, saat aksinya dijalankan */ }
    }
    return {
      siapkanFoto: siapkanFoto, arsipkan: arsipkan, simpanNeraca: buku.simpanNeraca,
      jalankan: function (req) {
        var fn = aksi[req && req.action];
        if (!fn) return { ok: false, pesan: 'Aksi tidak dikenal: ' + (req && req.action) };
        try {
          /* Tombol ditekan lagi karena jawaban pertama tidak sampai: kirim jawaban yang sama, jangan dikerjakan dua kali */
          var ingat = req.rid && env.ingat && AKSI_SEKALI.indexOf(req.action) >= 0 ? 'r:' + sha256(req.rid + '|' + req.action + '|' + req.token).slice(0, 40) : '', lama = ingat && env.ingat(ingat);
          if (lama) return { ok: true, data: JSON.parse(lama) };
          var hasil = fn(req);
          if (AKSI_KASIR.indexOf(req.action) >= 0) naikRev();
          if (ingat) env.simpanIngat(ingat, JSON.stringify(hasil));
          return { ok: true, data: hasil };
        } catch (e) {
          if (e instanceof GalatPengguna) return { ok: false, pesan: e.pesan };
          return { ok: false, pesan: 'Terjadi kesalahan di server: ' + (e && e.message ? e.message : e) };
        }
      },
      tutupOtomatis: tutupOtomatis
    };
  }

  /* ================= QRIS ================= */
  /* Format EMV: deretan [2 angka tag][2 angka panjang][isi], ditutup CRC16-CCITT di tag 63 */
  function crc16(t) {
    var c = 0xFFFF;
    for (var i = 0; i < t.length; i++) { c ^= t.charCodeAt(i) << 8; for (var j = 0; j < 8; j++) c = c & 0x8000 ? (c << 1 ^ 0x1021) & 0xFFFF : c << 1 & 0xFFFF; }
    return ('000' + c.toString(16).toUpperCase()).slice(-4);
  }
  function bacaQris(isi) {
    isi = String(isi || '').trim();
    var tag = [], i = 0;
    if (isi.length < 20 || crc16(isi.slice(0, -4)) !== isi.slice(-4).toUpperCase()) return null;
    while (i < isi.length) {
      var n = Number(isi.substr(i + 2, 2)); if (isNaN(n) || i + 4 + n > isi.length) return null;
      tag.push([isi.substr(i, 2), isi.substr(i + 4, n)]); i += 4 + n;
    }
    return tag;
  }
  /* QRIS statis -> QRIS berisi nominal, supaya pembeli tidak mengetik jumlahnya */
  function qrisNominal(isi, total) {
    var tag = bacaQris(isi); total = Math.round(Number(total));
    if (!tag || !(total > 0)) return null;
    var tlv = function (t, v) { return t + ('0' + v.length).slice(-2) + v; }, hasil = '', sudah = false;
    tag.forEach(function (x) {
      if (x[0] === '54' || x[0] === '63') return;
      if (!sudah && Number(x[0]) > 54) { hasil += tlv('54', String(total)); sudah = true; }
      hasil += tlv(x[0], x[0] === '01' ? '12' : x[1]);
    });
    hasil += '6304';
    return hasil + crc16(hasil);
  }
  /* Titik lokasi dari "lat, lng" atau tautan Google Maps yang panjang */
  function bacaTitik(teks) {
    teks = String(teks || '').trim(); try { teks = decodeURIComponent(teks); } catch (e) { /* biarkan */ }
    var m = teks.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || teks.match(/[?&](?:q|query|ll|destination)=(-?\d+\.\d+),\s*\+?(-?\d+\.\d+)/) || teks.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || teks.match(/^\(?(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\)?$/);
    if (!m) return null;
    var a = Number(m[1]), b = Number(m[2]);
    return Math.abs(a) <= 90 && Math.abs(b) <= 180 && (a || b) ? { lat: a, lng: b } : null;
  }

  return {
    VERSI: VERSI, ALASAN_BELI: ALASAN_BELI, bacaQris: bacaQris, qrisNominal: qrisNominal, bacaTitik: bacaTitik, HARI: HARI, UNIT_JAGA: UNIT_JAGA, UNIT_LABA: UNIT_LABA,
    JADWAL_AWAL: JADWAL_AWAL, PENGATURAN_AWAL: PENGATURAN_AWAL,
    sha256: sha256, hmac: hmac, hashPin: hashPin, pinValid: pinValid,
    buatToken: buatToken, bacaToken: bacaToken,
    lokal: lokal, dariLokal: dariLokal, awalHari: awalHari, tglKey: tglKey,
    jamKeMenit: jamKeMenit, menitKeJam: menitKeJam, shiftHari: shiftHari, jadwalUnit: jadwalUnit, hitungDiskon: hitungDiskon,
    cariShift: cariShift, shiftBerikut: shiftBerikut, hitungTelat: hitungTelat,
    waktuTutupOtomatis: waktuTutupOtomatis, selisihMenit: selisihMenit, jarakMeter: jarakMeter,
    hitungBisyaroh: hitungBisyaroh, buatApi: buatApi,
    UNIT_TEMPAT: UNIT_TEMPAT, METODE: METODE, LAYANAN_AWAL: LAYANAN_AWAL, bacaTingkat: bacaTingkat, hargaLayanan: hargaLayanan,
    normBarcode: normBarcode, cariKode: cariKode, nomorNota: nomorNota, kunciNama: kunciNama, bonTerbuka: bonTerbuka,
    perasPin: perasPin, batasPulang: batasPulang, menitGabung: menitGabung, sesiTabrakan: sesiTabrakan, sisaBon: sisaBon, nilaiBersih: nilaiBersih, sudahRetur: sudahRetur, nilaiRetur: nilaiRetur, uangDiterima: uangDiterima, uangNota: uangNota, perluPeriksa: perluPeriksa, bagiCicilan: bagiCicilan,
    hitungKas: hitungKas, selisihKas: selisihKas, seharusnyaKas: seharusnyaKas, antreanBerikut: antreanBerikut, terapkanKejadian: terapkanKejadian
  };
})();
