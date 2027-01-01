/* =====================================================================
 * BINAWA OFFICE — BELANJA, KAS & LAPORAN (Rilis 3)
 * Dipasang oleh app.js lewat pasangKeuangan(A), setelah pasangKasir(A).
 * Foto nota dan isian yang belum disimpan tetap ada di HP (IndexedDB),
 * jadi tidak hilang bila sinyal putus atau aplikasi tertutup.
 * ===================================================================== */
function pasangKeuangan(A) {
  'use strict';
  var S = A.S, LAYAR = A.LAYAR, K = A.kasirAlat, esc = A.esc, rp = A.rp, ik = A.ik, ik3 = A.ik3, act = A.act, go = A.go, toast = A.toast, lembar = A.lembar, angka = A.angka, formatRibuan = A.formatRibuan;
  var UNIT = Buku.UNIT, UNIT_B = { MART: 'Mart', PRINT: 'Printing', BAKAR: 'Bakaran', MERCH: 'Merch', BERSAMA: 'Bersama' }, AKUN = Buku.AKUN, barisUang = K.barisUang, galat = K.galat, hariIni = K.hariIni, tglTeks = K.tglTeks;
  function manajer() { return A.peran() === 'manajer'; }
  function el(id) { return document.getElementById(id); }
  function jml(d, f) { return d.reduce(function (s, x) { return s + (Number(f(x)) || 0); }, 0); }
  function chips(nama, daftar, nilai, fn) { return '<div class="chips">' + daftar.map(function (c) { return '<button class="chip ' + (nilai === c[0] ? 'aktif' : '') + '" ' + act(nama + '_' + c[0], function () { fn(c[0]); }) + '>' + c[1] + '</button>'; }).join('') + '</div>'; }
  /* Pilihan di dalam lembar: satu baris chip yang mengubah satu nilai */
  function pilihan(id, daftar, nilai) { return '<div class="chips lipat" id="' + id + '">' + daftar.map(function (c) { return '<button class="chip ' + (c[0] === nilai ? 'aktif' : '') + '" data-v="' + esc(c[0]) + '">' + esc(c[1]) + '</button>'; }).join('') + '</div>'; }
  function pasangPilihan(w, fn) { w.onclick = function (e) { var b = e.target.closest('[data-v]'); if (!b) return; w.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('aktif', x === b); }); fn(b.getAttribute('data-v')); }; }
  function pasangan(o) { return Object.keys(o).map(function (k) { return [k, o[k]]; }); }
  function kosong(ikon, teks) { return '<div class="kosong">' + ik3(ikon) + '<div>' + teks + '</div></div>'; }
  function lblUnit(u) { return u === 'BERSAMA' ? '<span class="label abu">Bersama</span>' : K.lblUnit(u); }
  function rentangKey(p) { var r = A.rentang(p.periode || 'bulan', p.dari, p.sampai), s = Core.tglKey(new Date(r[1].getTime() - 1)); return { dari: Core.tglKey(r[0]), sampai: s > hariIni() && p.periode !== 'pilih' ? hariIni() : s, label: r[2] }; }
  var PERIODE = [['hari', 'Hari ini'], ['minggu', '7 hari'], ['bulan', 'Bulan ini'], ['bulanLalu', 'Bulan lalu']];
  function pilihRentang(fn) {
    lembar('<h3>Pilih tanggal</h3><div class="grid2"><div class="medan"><label>Dari</label><input type="date" class="input" id="tDari" max="' + hariIni() + '" value="' + hariIni().slice(0, 8) + '01"></div><div class="medan"><label>Sampai</label><input type="date" class="input" id="tSampai" max="' + hariIni() + '" value="' + hariIni() + '"></div></div><button class="tombol penuh" id="tOk">Tampilkan</button>', function (l) {
      l.querySelector('#tOk').onclick = function () {
        var d = l.querySelector('#tDari').value, s = l.querySelector('#tSampai').value; if (!d || !s || s < d) return toast('Tanggal tidak valid.', true);
        A.tutupLembar(); fn({ periode: 'pilih', dari: d + 'T00:00:00+07:00', sampai: new Date(new Date(s + 'T00:00:00+07:00').getTime() + 86400000).toISOString() });
      };
    });
  }
  function chipPeriode(p, fn) { return chips('pd', PERIODE.concat([['pilih', 'Pilih tanggal']]), p.periode || 'bulan', function (x) { if (x === 'pilih') pilihRentang(fn); else fn({ periode: x }); }); }

  /* ================= DRAF BELANJA DI HP ================= */
  var dbDraf = null;
  function buka() {
    if (dbDraf) return dbDraf;
    dbDraf = new Promise(function (ok, gagal) { var q = indexedDB.open('binawa-belanja', 1); q.onupgradeneeded = function () { q.result.createObjectStore('draf', { keyPath: 'id' }); }; q.onsuccess = function () { ok(q.result); }; q.onerror = function () { dbDraf = null; gagal(q.error); }; });
    return dbDraf;
  }
  function op(mode, fn) { return buka().then(function (db) { return new Promise(function (ok, gagal) { var tx = db.transaction('draf', mode), r = fn(tx.objectStore('draf')); tx.oncomplete = function () { ok(r && r.result); }; tx.onerror = tx.onabort = function () { gagal({ pesan: 'Penyimpanan HP penuh. Hapus draf lama dulu.' }); }; }); }); }
  function saya() { return S.sesi && S.sesi.user ? String(S.sesi.user.id) : ''; }
  function simpanDraf(d) { d.diubah = Date.now(); return op('readwrite', function (s) { return s.put(d); }).then(function () { return d; }); }
  function semuaDraf() { return op('readonly', function (s) { return s.getAll(); }).then(function (a) { return (a || []).filter(function (d) { return d.userId === saya(); }).sort(function (x, y) { return y.dibuat - x.dibuat; }); }, function () { return []; }); }
  function ambilDraf(id) { return op('readonly', function (s) { return s.get(id); }); }
  function hapusDraf(id) { return op('readwrite', function (s) { return s.delete(id); }); }
  function drafBaru(foto) { return { id: 'b' + A.uid(), userId: saya(), dibuat: Date.now(), foto: foto || [], status: foto && foto.length ? 'foto' : 'isi', pesan: '', sumber: 'manual', toko: '', tanggal: hariIni(), akun: '', potongan: 0, totalNota: 0, jumlahBaris: 0, catatan: '', items: [] }; }

  /* Diperkecil secukupnya: tulisan struk harus tetap terbaca AI, tetapi ringan dikirim */
  function siapkanNota(file) {
    return new Promise(function (ok, gagal) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onerror = function () { URL.revokeObjectURL(url); gagal({ pesan: 'Gambar tidak bisa dibuka. Pakai foto JPG atau PNG.' }); };
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, s = Math.min(1, 2600 / Math.max(w, h), Math.sqrt(3.2e6 / (w * h))), c = document.createElement('canvas'), g = c.getContext('2d'), q = 0.82, hasil;
        c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s)); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
        do { hasil = c.toDataURL('image/jpeg', q); q -= 0.12; } while (hasil.length > 1300000 && q > 0.4);
        URL.revokeObjectURL(url); ok(hasil);
      };
      img.src = url;
    });
  }
  function tambahFoto(files, draf) {
    var daftar = Array.prototype.slice.call(files || []).filter(function (f) { return /^image\//.test(f.type) || !f.type; }); if (!daftar.length) return Promise.resolve(null);
    var d = draf || drafBaru([]), ruang = 8 - d.foto.length; if (daftar.length > ruang) { toast('Paling banyak 8 foto untuk satu nota.', true); daftar = daftar.slice(0, ruang); }
    return Promise.all(daftar.map(siapkanNota)).then(function (f) { d.foto = d.foto.concat(f); if (!d.items.length) { d.status = 'foto'; if (!A.onlineSekarang()) d.otomatis = true; } return simpanDraf(d); });
  }
  /* Begitu ada internet: belanja yang sudah selesai diisi dikirim, foto yang diambil tanpa sinyal dibaca AI sekali. Satu per satu. */
  var sedangDraf = false;
  function jalankanDraf() {
    if (sedangDraf || !A.onlineSekarang() || S.perangkat || !manajer()) return Promise.resolve(); sedangDraf = true;
    var siapa = saya(), hasil = { kirim: 0, tahan: 0 };
    return semuaDraf().then(function (a) {
      var antre = a.filter(function (d) { return d.status === 'kirim' || (d.status === 'foto' && d.otomatis); }).reverse(); if (!antre.length) return;
      return antre.reduce(function (j, x) {
        return j.then(function () { return ambilDraf(x.id); }).then(function (d) {
          if (!d || siapa !== saya()) return;
          if (d.status === 'kirim') return kirimDraf(d).then(function (ok) { hasil[ok ? 'kirim' : 'tahan']++; });
          if (d.status === 'foto' && d.otomatis) return bacaDraf(d);
        });
      }, Promise.resolve());
    }).catch(function () { }).then(function () {
      sedangDraf = false;
      if (hasil.kirim) { toast(hasil.kirim + ' belanja yang dicatat tanpa internet sudah terkirim.'); K.muat().catch(function () { }); }
      if (hasil.tahan) toast(hasil.tahan + ' belanja perlu dijawab dulu sebelum tersimpan. Buka menu Belanja.', true);
      if ((hasil.kirim || hasil.tahan) && S.layar === 'belanja' && !document.getElementById('latar')) A.render();
    });
  }
  function idBarang(d) { return d.items.map(function (i) { return i.barangId; }).filter(Boolean); }
  function dataBelanja(d) { return { id: d.id, tanggal: d.tanggal, toko: d.toko, akun: d.akun, potongan: d.potongan, foto: d.foto, sumber: d.sumber, catatan: '', waktu: d.waktu || '', keluarId: d.keluarId || '', sudahDihitung: d.sudahDihitung || [], items: d.items.map(function (i) { return { nama: i.nama, jumlah: i.jumlah, isi: i.isi, satuan: i.satuan, subtotal: i.subtotal, jenis: i.jenis, unit: i.unit, kategori: i.kategori, barangId: i.barangId, baru: i.baru, hargaJualBaru: i.hargaJualBaru }; }) }; }
  /* Pertanyaan yang harus dijawab manusia: uangnya sudah dicatat kasir? barangnya sudah ikut hitung fisik? */
  function perluTanya(d, c) { return { keluar: c.keluar, dihitung: c.dihitung.filter(function (b) { return !d.waktu || b.pada <= d.waktu; }) }; }
  function kirimDraf(d) { /* true = tersimpan, false = ditahan untuk dijawab */
    var tahan = function (pesan) { d.status = 'isi'; d.pesan = pesan; d.waktu = d.waktu || ''; return simpanDraf(d).then(function () { return false; }); };
    return A.apiU('belanjaCek', { tanggal: d.tanggal, total: hitungDraf(d).total, barangIds: idBarang(d) }).then(function (c) {
      var t = perluTanya(d, c); if (t.keluar.length || t.dihitung.length) return tahan('Ada yang perlu dijawab sebelum belanja ini disimpan. Ketuk Simpan belanja.');
      return A.apiU('belanjaSimpan', dataBelanja(d)).then(function () { return hapusDraf(d.id).then(function () { return true; }); });
    }).catch(function (e) { if (e.offline || e.ragu) throw e; return tahan(e.pesan || 'Ditolak server.'); });
  }
  window.addEventListener('online', function () { setTimeout(jalankanDraf, 1500); });
  function inputFoto(id, kamera) { return '<input type="file" accept="image/*" ' + (kamera ? 'capture="environment"' : 'multiple') + ' id="' + id + '">'; }

  /* ================= LAYAR BELANJA ================= */
  LAYAR.belanja = function (p) {
    var r = rentangKey(p), man = manajer();
    kirimTunda(); jalankanDraf();
    return Promise.all([A.apiU('belanjaDaftar', { dari: r.dari, sampai: r.sampai }).catch(function (e) { if (e.offline) return null; throw e; }), man ? semuaDraf() : [], K.siap()]).then(function (h) {
      var d = h[0], draf = h[1], sah = d ? d.belanja.filter(function (b) { return b.status === 'sah'; }) : [], utang = d ? d.utang : [];
      return {
        judul: 'Belanja', nav: 'belanja', kembali: !man,
        html: (man ? '<div class="aksi-belanja"><label class="tombol besar">' + ik3('kamera') + '<span>Foto nota</span>' + inputFoto('bKamera', true) + '</label><label class="tombol besar kedua">' + ik('gambar') + '<span>Dari galeri</span>' + inputFoto('bGaleri') + '</label></div>' +
          '<div class="grid2"><button class="tombol garis" ' + act('bManual', function () { simpanDraf(drafBaru()).then(function (x) { go('belanjaIsi', { id: x.id }); }).catch(galat); }) + '>' + ik('edit') + 'Catat manual</button><button class="tombol garis" ' + act('bCepat', function () { catatCepat(''); }) + '>' + ik('kilau') + 'Catat cepat</button></div>' + ((S.kasir && S.kasir.perlu || []).length ? '<div class="kartu rapat">' + A.itemMenu('zBeli', 'catat', 'Daftar belanja', S.kasir.perlu.length + ' barang dicatat pegawai', function () { go('daftarBeli'); }) + '</div>' : '') : '') +
          (draf.length ? '<div class="judul-bagian">Belum disimpan (' + draf.length + ')</div><div class="kartu rapat">' + draf.map(function (x) {
            return '<button class="item" ' + act('dr_' + x.id, function () { go('belanjaIsi', { id: x.id }); }) + '>' + (x.foto[0] ? '<img class="foto-nota-kecil" src="' + x.foto[0] + '" alt="">' : '<div class="ikon-bulat">' + ik3('struk') + '</div>') + '<div class="isi"><div class="t1">' + esc(x.toko || 'Nota belum diberi nama') + '</div><div class="t2">' + (x.status === 'kirim' ? '<b style="color:var(--emas-teks)">menunggu internet</b> · ' + rp(hitungDraf(x).total) : x.status === 'foto' ? x.foto.length + ' foto, ' + (x.otomatis ? 'dibaca sendiri saat ada internet' : 'belum dibaca') : x.pesan ? '<b style="color:var(--merah)">perlu dijawab</b> · ' + rp(hitungDraf(x).total) : x.items.length + ' baris · ' + rp(hitungDraf(x).total)) + '</div></div>' + ik('kanan', 'panah') + '</button>';
          }).join('') + '</div>' : '') +
          (utang.length ? '<div class="judul-bagian">Utang ke toko · ' + rp(jml(utang, function (b) { return b.total; })) + '</div><div class="kartu rapat">' + utang.map(barisBelanja).join('') + '</div>' : '') +
          '<div class="judul-bagian">Riwayat belanja</div>' + chipPeriode(p, function (x) { go('belanja', x, { ganti: true }); }) + (d && d.belanja.length > 5 ? '<div class="cari-layar">' + A.kotakCari('cariBelanja', 'Cari toko, tanggal, atau jumlah') + '</div>' : '') +
          (d ? '<div class="kartu baris antara"><div><div class="redup kecil">' + esc(r.label) + '</div><div class="total-besar angka">' + rp(jml(sah, function (b) { return b.total; })) + '</div></div><div class="redup kecil" style="text-align:right">' + sah.length + ' belanja</div></div><div class="kartu rapat">' + (d.belanja.length ? d.belanja.map(barisBelanja).join('') : kosong('belanja', 'Belum ada belanja pada periode ini.')) + '</div>' : '<div class="kartu kosong">' + ik3('offline') + '<div>Riwayat belanja butuh internet. Foto nota tetap bisa diambil sekarang dan dibaca nanti.</div></div>'),
        setelah: function () {
          A.saringBaris('cariBelanja');
          ['bKamera', 'bGaleri'].forEach(function (i) { if (el(i)) el(i).onchange = function () { var x = this; tambahFoto(x.files).then(function (d) { x.value = ''; if (d) go('belanjaIsi', { id: d.id }); }).catch(galat); }; });
        }
      };
    });
  };
  function barisBelanja(b) {
    return '<button class="item" ' + act('bl_' + b.id, function () { go('belanjaDetail', { id: b.id }); }) + '><div class="ikon-bulat">' + ik3(b.sumber === 'AI' ? 'kamera' : 'belanja') + '</div><div class="isi"><div class="t1" style="' + (b.status === 'batal' ? 'text-decoration:line-through;opacity:.6' : '') + '">' + esc(b.toko || 'Belanja') + '</div><div class="t2">' + tglTeks(b.tanggal) + ' · ' + b.jumlahItem + ' baris · ' + (b.status === 'batal' ? 'dibatalkan' : b.lunasPada ? esc(AKUN[b.lunasAkun]) : '<b style="color:var(--merah)">belum dibayar</b>') + '</div></div><div class="kanan angka">' + rp(b.total) + '</div></button>';
  }

  /* ================= ISI / PERIKSA NOTA ================= */
  function barangOleh(id) { return S.kasir ? S.kasir.barang.filter(function (b) { return String(b.id) === String(id); })[0] : null; }
  function hitungDraf(d) { return Buku.hitungBelanja(d.items.map(function (i) { return { jumlah: i.jumlah, isi: i.jenis === 'stok' || i.jenis === 'bahan' ? i.isi : 1, subtotal: i.subtotal }; }), d.potongan); }
  /* Alasan satu baris belum boleh disimpan, atau sebaiknya dilihat dulu */
  function masalah(i) {
    if (!(i.subtotal > 0)) return { berat: true, t: 'Harganya belum terbaca. Ketuk untuk mengisi.' };
    if (i.jenis === 'stok' && !i.barangId && !i.baru) return { berat: true, t: 'Belum dipasangkan ke barang. Ketuk untuk memilih.' };
    if ((i.jenis === 'stok' || i.jenis === 'bahan') && i.barangId && !barangOleh(i.barangId)) return { berat: true, t: 'Barangnya sudah tidak ada. Pilih lagi.' };
    if (i.dilihat) return null;
    if (i.cek) return { t: i.cek }; if (i.yakin === 'ragu') return { t: 'Pasangannya mungkin salah. Ketuk untuk memeriksa.' };
    var b = i.barangId && barangOleh(i.barangId); if (b && b.jenis === 'barang' && b.hargaJual && i.subtotal / (i.jumlah * (i.isi || 1)) > b.hargaJual) return { t: 'Modal per ' + b.satuan + ' lebih tinggi dari harga jual. Periksa isi per kemasan.' };
    return null;
  }
  LAYAR.belanjaIsi = function (p) {
    return Promise.all([ambilDraf(p.id), K.siap(), S.data.ai ? S.data.ai : A.apiU('aiStatus').then(function (x) { return S.data.ai = x; }, function () { return { ada: null }; })]).then(function (h) {
      var d = h[0], ai = h[2]; if (!d) { toast('Draf ini sudah disimpan atau dihapus.'); go('belanja', {}, { akar: true }); return null; }
      if (d.status === 'foto') return layarFoto(d, ai);
      return { judul: d.sumber === 'AI' ? 'Periksa nota' : 'Catat belanja', kembali: true, html: '<div id="isiNota"></div>', setelah: function () { segarIsi(d); } };
    });
  };
  function thumb(d) { return '<div class="deret-foto">' + d.foto.map(function (f, n) { return '<button ' + act('ft_' + n, function () { lihatFoto(f); }) + ' aria-label="Lihat foto ' + (n + 1) + '"><img src="' + f + '" alt=""></button>'; }).join('') + '</div>'; }
  function lihatFoto(f) { lembar('<img src="' + f + '" alt="Foto nota" style="width:100%;border-radius:14px">'); }
  function layarFoto(d, ai) {
    return {
      judul: 'Foto nota', kembali: true,
      html: '<div class="kartu">' + thumb(d) + '<p class="redup kecil">Struk panjang boleh difoto beberapa bagian. Satu catatan hanya untuk satu nota.</p><div class="grid2"><label class="tombol garis kecil">' + ik('kamera') + 'Tambah foto' + inputFoto('tKamera', true) + '</label><label class="tombol garis kecil">' + ik('gambar') + 'Dari galeri' + inputFoto('tGaleri') + '</label></div></div>' +
        (d.pesan ? '<div class="kartu perhatian"><div class="status-baris" style="padding:0">' + ik('awas') + '<span class="kecil">' + esc(d.pesan) + '</span></div></div>' : '') +
        (d.otomatis ? '<div class="kartu perhatian"><div class="status-baris" style="padding:0">' + ik('unggah') + '<span class="kecil">Belum ada internet. Nota ini dibaca sendiri begitu tersambung.</span></div></div>' : '') +
        (ai.ada === false && !A.demo ? '<div class="kartu perhatian"><div class="tebal">Kunci AI belum dipasang</div><p class="redup kecil">Gratis dan hanya sekali. Sementara itu nota tetap bisa dicatat manual.</p><button class="tombol penuh kecil" ' + act('keAi', function () { go('aiAtur'); }) + '>Pasang sekarang</button></div>' : '') +
        '<button class="tombol penuh besar" id="bacaAi">' + ik('kilau') + 'Baca dengan AI</button><button class="tombol kedua penuh" style="margin-top:8px" ' + act('tanpaAi', function () { d.status = 'isi'; d.pesan = ''; simpanDraf(d).then(A.render); }) + '>' + ik('edit') + 'Isi sendiri dari foto</button>' +
        '<button class="tombol garis penuh" style="margin-top:8px;color:var(--merah)" ' + act('buangDraf', function () { buang(d); }) + '>' + ik('hapus') + 'Hapus foto ini</button>',
      setelah: function () {
        ['tKamera', 'tGaleri'].forEach(function (i) { el(i).onchange = function () { tambahFoto(this.files, d).then(function (x) { if (x) A.render(); }).catch(galat); }; });
        el('bacaAi').onclick = function () { baca(d, this); };
      }
    };
  }
  function buang(d) { A.konfirmasi('Hapus draf ini?', 'Foto dan isian yang belum disimpan akan hilang dari HP ini.', 'Hapus', true).then(function (y) { if (y) hapusDraf(d.id).then(function () { go('belanja', {}, { akar: true }); }); }); }
  function baca(d, tombol) {
    if (!A.onlineSekarang()) { d.otomatis = true; return simpanDraf(d).then(function () { toast('Foto tersimpan. Notanya dibaca sendiri begitu ada internet, asal aplikasi dibuka.'); go('belanja', {}, { akar: true }); }).catch(galat); }
    tombol.disabled = true; tombol.innerHTML = '<div class="putar kecil-putar"></div>Membaca nota, biasanya kurang dari satu menit…';
    bacaDraf(d);
  }
  function bacaDraf(d) {
    d.otomatis = false; /* dicoba sekali saja, supaya jatah AI gratis tidak habis untuk foto yang sama */
    return simpanDraf(d).then(function () { return A.apiU('bacaNota', { foto: d.foto }); }).then(function (r) {
      var n = r.nota; d.status = 'isi'; d.sumber = 'AI'; d.pesan = ''; d.toko = n.toko; d.tanggal = n.tanggal || hariIni(); d.tanpaTanggal = !n.tanggal; d.potongan = n.potongan; d.totalNota = n.total; d.jumlahBaris = n.jumlahBaris; d.jumlahPcs = n.jumlahPcs; d.catatanAi = n.catatan;
      d.akun = n.caraBayar === 'tunai' ? 'TUNAI' : n.caraBayar === 'transfer' ? 'BRI' : n.caraBayar === 'belum' ? 'UTANG' : ''; d.items = n.baris.map(function (b) { b.id = A.uid(); return b; });
      return simpanDraf(d).then(function () { if (S.layar === 'belanjaIsi' && S.param.id === d.id) A.render(); else toast('Nota ' + (d.toko || '') + ' selesai dibaca.'); });
    }).catch(function (e) { d.otomatis = !!e.offline; d.pesan = e.offline ? 'Sinyal terputus saat membaca. Coba lagi.' : e.pesan || 'Gagal membaca nota.'; if (/Kunci AI/.test(d.pesan)) S.data.ai = null; return simpanDraf(d).then(function () { if (S.layar === 'belanjaIsi' && S.param.id === d.id) A.render(); }); });
  }
  function segarIsi(d) {
    var w = el('isiNota'); if (!w) return;
    var h = hitungDraf(d), berat = 0, lihat = 0, beda = d.totalNota ? h.total - d.totalNota : 0, pcs = jml(d.items, function (i) { return i.jumlah; });
    var baris = d.items.map(function (i, n) {
      var m = masalah(i), b = i.barangId && barangOleh(i.barangId), x = h.baris[n], stok = i.jenis === 'stok' || i.jenis === 'bahan'; if (m) { if (m.berat) berat++; else lihat++; }
      var usul = b && b.jenis === 'barang' && b.hargaBeli && x.modal > b.hargaBeli * 1.005 ? Buku.usulHargaJual(b.hargaBeli, b.hargaJual, x.modal) : 0; if (usul <= (b ? b.hargaJual : 0)) usul = 0;
      return '<div class="baris-nota ' + (m ? m.berat ? 'salah' : 'ragu' : '') + '"><button class="utama" ' + act('bn_' + i.id, function () { ubahBaris(d, i); }) + '><div class="baris antara" style="align-items:flex-start"><div style="min-width:0"><div class="tebal">' + esc(b ? b.nama : i.baru ? i.baru.nama || i.nama : i.nama) + (i.baru ? ' <span class="label kuning">Baru</span>' : '') + '</div>' + ((b ? b.nama : i.baru ? i.baru.nama : i.nama).toLowerCase() !== i.nama.toLowerCase() ? '<div class="redup kecil">di nota: ' + esc(i.nama) + '</div>' : '') + '</div><b class="angka">' + rp(i.subtotal) + '</b></div>' +
        '<div class="baris kecil" style="margin-top:6px;flex-wrap:wrap;gap:6px">' + (i.jenis === 'biaya' ? '<span class="label abu">' + esc(i.kategori || 'Biaya') + '</span>' : i.jenis === 'alat' ? '<span class="label abu">Alat</span>' : '') + lblUnit(b ? b.unit : i.unit) + '<span class="redup angka">' + (stok ? i.jumlah.toLocaleString('id-ID') + (i.isi > 1 ? ' × isi ' + i.isi + ' = ' + x.masuk.toLocaleString('id-ID') : '') + ' ' + esc(b ? b.satuan : 'pcs') + ' · modal ' + rp(x.modal) + (b && b.hargaBeli && Math.abs(b.hargaBeli - x.modal) >= 1 ? ' (dulu ' + rp(b.hargaBeli) + ')' : '') : i.jumlah.toLocaleString('id-ID') + ' ' + esc(i.satuan || '')) + '</span></div>' +
        (m ? '<div class="kecil pesan">' + ik('awas') + esc(m.t) + '</div>' : '') + '</button>' +
        (usul ? '<label class="cek usul"><input type="checkbox" data-usul="' + i.id + '" data-h="' + usul + '" ' + (i.hargaJualBaru ? 'checked' : '') + '>Naikkan harga jual ' + rp(b.hargaJual) + ' jadi ' + rp(i.hargaJualBaru || usul) + '</label>' : i.hargaJualBaru && b ? '<div class="usul kecil">Harga jual ' + rp(b.hargaJual) + ' menjadi ' + rp(i.hargaJualBaru) + '</div>' : '') + '</div>';
    }).join('');
    w.innerHTML = (d.status === 'kirim' ? '<div class="kartu perhatian"><div class="status-baris" style="padding:0">' + ik('unggah') + '<span class="kecil">Sudah selesai diisi. Dikirim sendiri begitu ada internet dan aplikasi dibuka.</span></div></div>' : d.pesan ? '<div class="kartu perhatian"><div class="status-baris" style="padding:0">' + ik('awas') + '<span class="kecil">' + esc(d.pesan) + '</span></div></div>' : '') + (d.foto.length ? '<div class="kartu">' + thumb(d) + '</div>' : '') +
      '<div class="kartu"><div class="medan" style="margin-top:0"><label>Nama toko</label><input class="input" id="nToko" value="' + esc(d.toko) + '" placeholder="mis. Toko Glory"></div><div class="medan"><label>Tanggal nota' + (d.tanpaTanggal ? ' <span style="color:var(--merah)">(tidak terbaca, periksa)</span>' : '') + '</label><input type="date" class="input" id="nTgl" max="' + hariIni() + '" value="' + esc(d.tanggal) + '"></div><div class="medan" style="margin-bottom:0"><label>Dibayar dari</label>' + pilihan('nAkun', pasangan(AKUN).concat([['UTANG', 'Belum dibayar']]), d.akun) + '</div></div>' +
      (d.catatanAi ? '<div class="kartu perhatian kecil"><b>Catatan dari AI:</b> ' + esc(d.catatanAi) + '</div>' : '') +
      '<div class="baris antara"><div class="judul-bagian">Isi nota (' + d.items.length + ')</div>' + (berat || lihat ? '<span class="label ' + (berat ? 'merah' : 'kuning') + '">' + (berat + lihat) + ' perlu dilihat</span>' : d.items.length ? '<span class="label">Siap disimpan</span>' : '') + '</div>' + baris +
      '<button class="tombol garis penuh" id="nTambah">' + ik('plus') + 'Tambah baris</button>' +
      '<div class="kartu">' + barisUang('Jumlah baris', h.kotor) + '<div class="baris antara baris-uang"><span>Potongan seluruh nota</span><div class="input-rp" style="width:150px"><input class="input angka" id="nPot" inputmode="numeric" placeholder="0" value="' + (formatRibuan(d.potongan || '') === '0' ? '' : formatRibuan(d.potongan || '')) + '"></div></div>' + barisUang('Total belanja', h.total, 'jumlah') +
      (d.totalNota ? '<div class="status-baris kecil" style="padding-bottom:0;color:' + (beda ? 'var(--merah)' : 'var(--hijau-teks)') + '">' + ik(beda ? 'awas' : 'cek') + '<span>' + (beda ? 'Di nota tertulis ' + rp(d.totalNota) + ', ' + (beda > 0 ? 'lebih ' : 'kurang ') + rp(Math.abs(beda)) + '. Ada baris yang salah baca atau terlewat.' : 'Cocok dengan total di nota.') + (d.jumlahBaris && d.jumlahBaris !== d.items.length ? ' Di nota ada ' + d.jumlahBaris + ' baris, di sini ' + d.items.length + '.' : d.jumlahPcs && d.jumlahPcs !== pcs ? ' Di nota ' + d.jumlahPcs + ' pcs, di sini ' + pcs + '.' : '') + '</span></div>' : '') + '</div>' +
      '<button class="tombol penuh besar" id="nSimpan">' + ik('cek') + 'Simpan belanja</button><button class="tombol garis penuh" style="margin-top:8px;color:var(--merah)" ' + act('buangDraf', function () { buang(d); }) + '>' + ik('hapus') + 'Hapus draf</button>';
    var tulis = function () { simpanDraf(d).catch(galat); };
    el('nToko').onchange = function () { d.toko = this.value.trim(); tulis(); }; el('nTgl').onchange = function () { d.tanggal = this.value; d.tanpaTanggal = false; tulis(); };
    pasangPilihan(el('nAkun'), function (v) { d.akun = v; tulis(); });
    el('nPot').oninput = function () { this.value = formatRibuan(this.value.replace('-', '')); }; el('nPot').onchange = function () { d.potongan = angka(this.value); tulis(); segarIsi(d); };
    w.querySelectorAll('[data-usul]').forEach(function (c) { c.onchange = function () { var i = d.items.filter(function (x) { return x.id === c.getAttribute('data-usul'); })[0]; i.hargaJualBaru = c.checked ? Number(c.getAttribute('data-h')) : 0; tulis(); }; });
    el('nTambah').onclick = function () { ubahBaris(d, null); };
    el('nSimpan').onclick = function () { simpanBelanja(d, h, berat, beda, this); };
  }
  function simpanBelanja(d, h, berat, beda, tombol) {
    d.toko = el('nToko').value.trim(); d.tanggal = el('nTgl').value; d.potongan = angka(el('nPot').value);
    if (!d.items.length) return toast('Tambahkan isi notanya dulu.', true); if (!d.tanggal) return toast('Isi tanggal nota.', true); if (berat) return toast('Masih ada ' + berat + ' baris bertanda merah. Ketuk untuk melengkapi.', true);
    if (!d.akun) return toast('Pilih uangnya dari mana, atau "Belum dibayar".', true); if (d.akun === 'UTANG' && !d.toko) return toast('Tulis nama tokonya.', true);
    var ajuan = (S.kasir.ajuan || []).filter(function (x) { return d.items.some(function (i) { return i.jenis === 'stok' && String(i.barangId) === String(x.barangId); }); }), tanya = [], label = ik('cek') + 'Simpan belanja';
    if (beda) tanya.push('Total di sini berbeda ' + rp(Math.abs(beda)) + ' dari yang tertulis di nota.');
    if (ajuan.length) tanya.push('Pegawai juga mencatat barang masuk untuk ' + ajuan.map(function (x) { return x.nama; }).slice(0, 3).join(', ') + '. Tolak catatan itu di menu Stok supaya stoknya tidak dobel.');
    var gagal = function (e) { tombol.disabled = false; tombol.innerHTML = label; galat(e); };
    var tunggu = function () { d.status = 'kirim'; d.pesan = ''; d.waktu = d.waktu || new Date().toISOString(); return simpanDraf(d).then(function () { toast('Tersimpan di HP. Dikirim sendiri begitu ada internet.'); go('belanja', {}, { akar: true }); }).catch(gagal); };
    (tanya.length ? A.konfirmasi('Simpan belanja ' + rp(h.total) + '?', tanya.join(' '), 'Tetap simpan') : Promise.resolve(true)).then(function (y) {
      if (!y) return; if (!A.onlineSekarang()) return tunggu();
      tombol.disabled = true; tombol.innerHTML = '<div class="putar kecil-putar"></div>Memeriksa…';
      /* Hitung fisik yang masih tertahan di HP dikirim dulu, supaya server bisa menanyakan hal yang benar */
      return A.sinkron().then(function () { return A.apiU('belanjaCek', { tanggal: d.tanggal, total: h.total, barangIds: idBarang(d) }); }).then(function (c) { return tanyaDobel(d, perluTanya(d, c)); }).then(function (jawab) {
        if (!jawab) { tombol.disabled = false; tombol.innerHTML = label; return; }
        d.keluarId = jawab.keluarId; d.sudahDihitung = jawab.sudahDihitung; tombol.innerHTML = '<div class="putar kecil-putar"></div>Menyimpan…';
        return A.apiU('belanjaSimpan', dataBelanja(d)).then(function (r) {
          return hapusDraf(d.id).then(function () { toast('Belanja tersimpan.' + teksAlih(r.alih) + (r.belumDihitung ? ' ' + r.belumDihitung + ' barang belum pernah dihitung, stoknya tetap kosong sampai dihitung fisik.' : '')); K.muat().catch(function () { }); go('belanjaDetail', { id: d.id }, { ganti: true }); });
        });
      }).catch(function (e) { if (e.offline) return tunggu(); gagal(e); });
    });
  }
  function teksAlih(alih) { return alih ? ' Bisyaroh untuk tanggal itu sudah disimpan, jadi labanya dihitung di bulan berjalan.' : ''; }
  /* Dua hal yang dulu membuat laba dan stok salah: uang yang sama dicatat dua kali, barang yang sama ditambah dua kali */
  function tanyaDobel(d, t) {
    if (!t.keluar.length && !t.dihitung.length) return Promise.resolve({ keluarId: '', sudahDihitung: [] });
    return new Promise(function (ok) {
      var keluar = t.keluar.length ? null : '', hitung = t.dihitung.length ? null : 'belum', selesai = false;
      lembar('<h3>Sebelum disimpan</h3>' +
        (t.keluar.length ? '<div class="kartu"><h2>Uangnya sudah dicatat kasir?</h2><p class="redup kecil" style="margin-top:-6px">Ada uang keluar dari laci yang jumlahnya sama. Kalau itu untuk nota ini, cukup dihitung sekali.</p><div id="tK">' + t.keluar.map(function (x) { return '<label class="cek"><input type="radio" name="tK" value="' + esc(x.id) + '" ' + (x.terkunci ? 'disabled' : '') + '><span>Ya, yang ini: <b>' + esc(x.untuk) + '</b><br><span class="redup kecil">' + tglTeks(x.tanggal) + ' · ' + esc(x.oleh) + ' · ' + AKUN[x.akun] + ' · ' + rp(x.jumlah) + (x.terkunci ? ' · bisyarohnya sudah disimpan, tidak bisa disatukan' : '') + '</span></span></label>'; }).join('') + '<label class="cek"><input type="radio" name="tK" value="-"><span>Bukan, ini pengeluaran lain</span></label></div></div>' : '') +
        (t.dihitung.length ? '<div class="kartu"><h2>Barangnya sudah ikut dihitung?</h2><p class="redup kecil" style="margin-top:-6px">' + t.dihitung.length + ' barang di nota ini dihitung fisik pada tanggal yang sama: ' + esc(t.dihitung.slice(0, 4).map(function (b) { return b.nama + ' (' + A.fmtJam(b.pada) + ')'; }).join(', ')) + (t.dihitung.length > 4 ? ', dan lainnya' : '') + '.</p>' + pilihan('tH', [['sudah', 'Sudah ada di rak saat dihitung'], ['belum', 'Datang setelah dihitung']].concat(t.dihitung.length > 1 ? [['sebagian', 'Sebagian']] : []), '') + '<div id="tB" style="display:none"><p class="redup kecil">Centang yang sudah ada di rak saat dihitung.</p>' + t.dihitung.map(function (b) { return '<label class="cek"><input type="checkbox" data-b="' + esc(b.id) + '">' + esc(b.nama) + '</label>'; }).join('') + '</div></div>' : '') +
        '<button class="tombol penuh besar" id="tOk">' + ik('cek') + 'Simpan belanja</button>', function (l) {
        var q = function (s) { return l.querySelector(s); };
        if (q('#tK')) q('#tK').onchange = function (e) { keluar = e.target.value === '-' ? '' : e.target.value; };
        if (q('#tH')) pasangPilihan(q('#tH'), function (v) { hitung = v; q('#tB').style.display = v === 'sebagian' ? '' : 'none'; });
        q('#tOk').onclick = function () {
          if (keluar === null) return toast('Pilih dulu: uangnya sudah dicatat kasir atau belum.', true); if (hitung === null) return toast('Pilih dulu: barangnya sudah ikut dihitung atau belum.', true);
          var ids = hitung === 'sudah' ? t.dihitung.map(function (b) { return b.id; }) : hitung === 'sebagian' ? Array.prototype.map.call(l.querySelectorAll('[data-b]:checked'), function (c) { return c.getAttribute('data-b'); }) : [];
          selesai = true; A.tutupLembar(); ok({ keluarId: keluar, sudahDihitung: ids });
        };
        /* Lembar ditutup tanpa menjawab berarti batal menyimpan */
        var pantau = setInterval(function () { if (selesai) return clearInterval(pantau); if (!document.body.contains(l)) { clearInterval(pantau); ok(null); } }, 300);
      });
    });
  }
  /* Satu baris nota: jenis, barang, jumlah, isi per kemasan, harga */
  function ubahBaris(d, asal) {
    var i = asal ? JSON.parse(JSON.stringify(asal)) : { id: A.uid(), nama: '', jumlah: 1, isi: 1, satuan: '', subtotal: 0, jenis: 'stok', unit: 'MART', kategori: '', barangId: '', yakin: '' };
    lembar('<h3>' + (asal ? 'Periksa baris' : 'Tambah baris') + '</h3>' + (asal && d.sumber === 'AI' ? '<p class="redup kecil">Di nota tertulis: <b>' + esc(i.nama) + '</b></p>' : '') + '<div class="medan"><label>Ini apa?</label>' + pilihan('rJenis', pasangan(Buku.JENIS_ITEM), i.jenis) + '</div><div id="rIsi"></div><button class="tombol penuh besar" id="rOk">' + ik('cek') + 'Simpan baris</button>' + (asal ? '<button class="tombol garis penuh" style="margin-top:8px;color:var(--merah)" id="rHapus">' + ik('hapus') + 'Hapus baris</button>' : ''), function (l) {
      var q = function (s) { return l.querySelector(s); };
      pasangPilihan(q('#rJenis'), function (v) { ambil(); i.jenis = v; if (v === 'biaya' || v === 'alat') { i.barangId = ''; i.baru = null; if (!UNIT_B[i.unit]) i.unit = 'BERSAMA'; } else { var b = barangOleh(i.barangId); if (b && (b.jenis === 'bahan') !== (v === 'bahan')) i.barangId = ''; if (v === 'bahan') { i.baru = null; if (i.unit !== 'BAKAR') i.unit = 'PRINT'; } else if (i.unit !== 'MERCH') i.unit = 'MART'; } gambar(); });
      function ambil() {
        if (q('#rNama')) i.nama = q('#rNama').value.trim() || i.nama; i.jumlah = K.uang(q('#rJml').value) || 0; if (q('#rIsiK')) i.isi = Math.max(1, angka(q('#rIsiK').value)); i.subtotal = angka(q('#rSub').value);
        if (q('#rKat')) i.kategori = q('#rKat').value; if (q('#rJual')) i.hargaJualBaru = angka(q('#rJual').value) === (barangOleh(i.barangId) || {}).hargaJual ? 0 : angka(q('#rJual').value);
        if (i.baru && q('#rbNama')) i.baru = { nama: q('#rbNama').value.trim(), hargaJual: angka(q('#rbJual').value), kategori: q('#rbKat').value.trim(), satuan: 'Pcs' };
      }
      function gambar() {
        var b = i.barangId && barangOleh(i.barangId), stok = i.jenis === 'stok' || i.jenis === 'bahan', unit = i.jenis === 'stok' ? { MART: 'Mart', MERCH: 'Merch' } : i.jenis === 'bahan' ? { PRINT: 'Printing', BAKAR: 'Bakaran' } : UNIT_B;
        q('#rIsi').innerHTML = (!asal || d.sumber !== 'AI' ? '<div class="medan"><label>Nama di nota</label><input class="input" id="rNama" value="' + esc(i.nama) + '" placeholder="' + (i.jenis === 'biaya' ? 'mis. Kantong plastik' : 'mis. Beng Beng 22gr') + '"></div>' : '') +
          (stok ? '<div class="medan"><label>' + (i.jenis === 'stok' ? 'Barang di aplikasi' : 'Bahan di aplikasi (boleh kosong)') + '</label>' + (b ? '<div class="terpilih"><div><div class="tebal">' + esc(b.nama) + '</div><div class="redup kecil">' + esc(b.kode) + (b.stok === null ? ' · stok belum dihitung' : ' · stok ' + b.stok) + (b.jenis === 'barang' ? ' · jual ' + rp(b.hargaJual) : '') + '</div></div><button class="tombol kecil garis" id="rGanti">Ganti</button></div>' : i.baru ? '' : '<input class="input" id="rCari" placeholder="Ketik nama, kode, atau barcode" autocomplete="off"><div id="rHasil"></div>') + '</div>' : '') +
          (i.baru ? '<div class="kotak-baru"><div class="baris antara"><b>Barang baru</b><button class="tautan" id="rBatalBaru">Pilih yang sudah ada</button></div><div class="medan"><label>Nama di kasir</label><input class="input" id="rbNama" value="' + esc(i.baru.nama) + '"></div><div class="grid2"><div class="medan"><label>Harga jual</label><div class="input-rp"><input class="input angka" id="rbJual" inputmode="numeric" value="' + formatRibuan(i.baru.hargaJual || '') + '" placeholder="0"></div></div><div class="medan"><label>Kategori</label><input class="input" id="rbKat" list="katB" value="' + esc(i.baru.kategori || '') + '" placeholder="mis. Jajanan"><datalist id="katB">' + kategoriBarang(i.unit).map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist></div></div></div>' : '') +
          (!b ? '<div class="medan"><label>Unit</label>' + pilihan('rUnit', pasangan(unit), i.unit) + '</div>' : '') +
          (i.jenis === 'biaya' ? '<div class="medan"><label>Kategori</label><select class="input" id="rKat">' + Buku.KATEGORI.filter(function (x) { return x !== 'Belanja bahan'; }).map(function (x) { return '<option ' + (x === i.kategori ? 'selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div>' : '') +
          '<div class="' + (stok ? 'grid2' : '') + '"><div class="medan"><label>Jumlah di nota</label><input class="input angka" id="rJml" inputmode="decimal" value="' + String(i.jumlah).replace('.', ',') + '"></div>' + (stok ? '<div class="medan"><label>Isi per kemasan</label><input class="input angka" id="rIsiK" inputmode="numeric" value="' + i.isi + '"></div>' : '') + '</div>' +
          '<div class="medan"><label>Total harga baris ini</label><div class="input-rp"><input class="input angka" id="rSub" inputmode="numeric" value="' + formatRibuan(i.subtotal || '') + '" placeholder="0"></div></div><div class="kembalian" id="rHitung" style="display:block"></div>' +
          (b && b.jenis === 'barang' ? '<div class="medan"><label>Harga jual mulai sekarang</label><div class="input-rp"><input class="input angka" id="rJual" inputmode="numeric" value="' + formatRibuan(i.hargaJualBaru || b.hargaJual) + '"></div><div id="rUsul"></div></div>' : '');
        if (q('#rUnit')) pasangPilihan(q('#rUnit'), function (v) { i.unit = v; });
        if (q('#rGanti')) q('#rGanti').onclick = function () { ambil(); i.barangId = ''; i.hargaJualBaru = 0; gambar(); q('#rCari').focus(); };
        if (q('#rBatalBaru')) q('#rBatalBaru').onclick = function () { ambil(); i.baru = null; gambar(); };
        if (q('#rCari')) { var c = q('#rCari'); c.oninput = function () { cari(c.value); }; cari(''); }
        ['#rJml', '#rIsiK'].forEach(function (s) { if (q(s)) q(s).oninput = hitung; }); ['#rSub', '#rJual', '#rbJual'].forEach(function (s) { if (q(s)) q(s).oninput = function () { this.value = formatRibuan(this.value.replace('-', '')); hitung(); }; }); hitung();
      }
      function hitung() {
        var j = K.uang(q('#rJml').value) || 0, n = q('#rIsiK') ? Math.max(1, angka(q('#rIsiK').value)) : 1, s = angka(q('#rSub').value), m = j * n ? s / (j * n) : 0, b = barangOleh(i.barangId), h = q('#rHitung');
        if (!q('#rIsiK')) { h.style.display = 'none'; return; }
        h.innerHTML = '<div class="baris antara"><span>Masuk</span><b>' + (j * n).toLocaleString('id-ID') + ' ' + esc(b ? b.satuan : 'pcs') + '</b></div><div class="baris antara"><span>Modal per ' + esc(b ? b.satuan : 'pcs') + '</span><b>' + rp(m) + '</b></div>' + (b && b.hargaBeli ? '<div class="redup kecil">Kulakan terakhir ' + rp(b.hargaBeli) + '</div>' : '') + (i.baru && q('#rbJual') && m && angka(q('#rbJual').value) <= m ? '<div class="kecil" style="color:var(--merah)">Harga jual ' + (q('#rbJual').value ? 'ini tidak untung' : 'belum diisi') + '. Usulan: ' + rp(Buku.usulHargaJual(0, 0, m)) + '.</div>' : '');
        var u = q('#rUsul'); if (u) { var x = Buku.usulHargaJual(b.hargaBeli, b.hargaJual, m), kini = angka(q('#rJual').value); u.innerHTML = m && kini <= m ? '<div class="kecil" style="color:var(--merah)">Harga jual ini tidak untung.</div>' : ''; if (m && x > kini) { u.innerHTML += '<button class="tombol kecil kedua" id="rPakai">Pakai usulan ' + rp(x) + '</button>'; q('#rPakai').onclick = function () { q('#rJual').value = formatRibuan(x); hitung(); }; } }
      }
      function cari(t) {
        var k = t.toLowerCase().trim(), bahan = i.jenis === 'bahan', daftar = S.kasir.barang.filter(function (b) { return b.aktif && !b.titipan && (b.jenis === 'bahan') === bahan; }), hasil;
        if (k) hasil = daftar.filter(function (b) { var s = (b.nama + ' ' + b.kode + ' ' + b.barcode).toLowerCase(); return k.split(/\s+/).every(function (w) { return s.indexOf(w) >= 0; }); });
        else hasil = i.nama ? daftar.map(function (b) { return { b: b, s: Buku.mirip(i.nama, b.nama) }; }).filter(function (x) { return x.s > 0.25; }).sort(function (x, y) { return y.s - x.s; }).map(function (x) { return x.b; }) : [];
        q('#rHasil').innerHTML = hasil.slice(0, 7).map(function (b) { return '<button class="hasil-cari" data-id="' + esc(b.id) + '"><span>' + esc(b.nama) + '</span><small class="redup angka">' + (bahan ? esc(UNIT[b.unit]) : rp(b.hargaJual)) + '</small></button>'; }).join('') + (k && !hasil.length ? '<div class="redup kecil" style="padding:8px 4px">Tidak ada yang cocok.</div>' : '') + (bahan ? '' : '<button class="tautan" id="rBaru" style="padding:10px 4px">+ Ini barang baru</button>');
        q('#rHasil').onclick = function (e) { var x = e.target.closest('[data-id]'); ambil(); if (x) { i.barangId = x.getAttribute('data-id'); i.unit = barangOleh(i.barangId).unit; i.baru = null; gambar(); } else if (e.target.closest('#rBaru')) { i.baru = { nama: judulKata(t || i.nama), hargaJual: '', kategori: '' }; gambar(); } };
      }
      q('#rOk').onclick = function () {
        ambil(); if (!i.nama) i.nama = i.barangId ? barangOleh(i.barangId).nama : i.baru ? i.baru.nama : '';
        if (i.nama.length < 2) return toast('Isi namanya.', true); if (!(i.jumlah > 0)) return toast('Isi jumlahnya.', true); if (!(i.subtotal > 0)) return toast('Isi total harganya.', true);
        if (i.jenis === 'stok' && !i.barangId && !i.baru) return toast('Pilih barangnya, atau tandai sebagai barang baru.', true); if (i.baru && !(i.baru.hargaJual > 0)) return toast('Isi harga jual barang baru.', true);
        if (i.jenis === 'biaya' && !i.kategori) i.kategori = 'Lain-lain'; i.dilihat = true; i.cek = ''; var n = d.items.map(function (x) { return x.id; }).indexOf(i.id); if (n >= 0) d.items[n] = i; else d.items.push(i);
        simpanDraf(d).catch(galat); A.tutupLembar(); segarIsi(d);
      };
      if (q('#rHapus')) q('#rHapus').onclick = function () { d.items = d.items.filter(function (x) { return x.id !== i.id; }); simpanDraf(d).catch(galat); A.tutupLembar(); segarIsi(d); };
      gambar();
    });
  }
  function judulKata(s) { return String(s || '').toLowerCase().replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); }); }
  function kategoriBarang(u) { var h = {}; S.kasir.barang.forEach(function (b) { if (b.kategori && b.unit === u) h[b.kategori] = 1; }); return Object.keys(h).sort(); }

  LAYAR.belanjaDetail = function (p) {
    return A.apiU('belanjaDetail', { id: p.id }).then(function (r) {
      var b = r.belanja, man = manajer(), sah = b.status === 'sah';
      return {
        judul: b.toko || 'Belanja', kembali: true,
        html: '<div class="kartu">' + ik3('struk', 'sudut') + '<div class="redup kecil">' + tglTeks(b.tanggal) + ' · dicatat ' + esc(b.oleh) + (b.sumber === 'AI' ? ' · dibaca AI' : '') + '</div><div class="total-besar angka">' + rp(b.total) + '</div>' + (sah ? b.lunasPada ? '<span class="label">Dibayar dari ' + esc(AKUN[b.lunasAkun]) + '</span>' : '<span class="label merah">Belum dibayar</span>' : '<span class="label merah">Dibatalkan ' + esc(b.dibatalkanOleh) + '</span><div class="redup kecil" style="margin-top:6px">' + esc(b.alasanBatal) + '</div>') + (b.catatan ? '<div class="redup kecil" style="margin-top:6px">' + esc(b.catatan) + '</div>' : '') +
          (b.foto.length ? '<div class="chips" style="margin-top:12px">' + b.foto.map(function (f, n) { return '<button class="chip" ' + act('bf_' + n, function () { lembar('<div class="muat"><div class="putar"></div></div>', function (l) { A.apiU('belanjaFoto', { id: b.id, no: n }).then(function (x) { l.innerHTML = '<div class="pegangan"></div><img src="' + esc(x.dataUrl) + '" alt="Foto nota" style="width:100%;border-radius:14px">'; }).catch(function (e) { A.tutupLembar(); galat(e); }); }); }) + '>Foto nota ' + (n + 1) + '</button>'; }).join('') + '</div>' : '') + '</div>' +
          (man && sah && !b.lunasPada ? '<button class="tombol penuh besar" ' + act('bLunas', function () { bayarUtang(b); }) + '>' + ik('cek') + 'Bayar utang ini</button>' : '') +
          '<div class="kartu rapat">' + r.items.map(function (i) { return '<div class="item"><div class="isi"><div class="t1 lipat">' + esc(i.nama) + '</div><div class="t2">' + (i.jenis === 'biaya' ? esc(i.kategori) : i.jenis === 'alat' ? 'Alat' : i.masuk.toLocaleString('id-ID') + ' masuk · modal ' + rp(i.modal) + (i.hargaBeliLama ? ' · dulu ' + rp(i.hargaBeliLama) : '')) + (i.hargaJualBaru ? ' · jual jadi ' + rp(i.hargaJualBaru) : '') + '</div></div><div class="kolom" style="align-items:flex-end"><b class="angka">' + rp(i.subtotal) + '</b>' + lblUnit(i.unit) + '</div></div>'; }).join('') + (b.potongan ? '<div class="item"><div class="isi t1">Potongan nota</div><b class="angka">-' + rp(b.potongan) + '</b></div>' : '') + '</div>' +
          (man && sah ? '<button class="tombol garis penuh" style="color:var(--merah)" ' + act('bBatal', function () { batalkan(b, r.items); }) + '>' + ik('hapus') + 'Batalkan belanja ini</button>' : '')
      };
    });
  };
  function bayarUtang(b) {
    lembar('<h3>Bayar ' + esc(b.toko) + '</h3><div class="total-besar angka">' + rp(b.total) + '</div><div class="medan"><label>Uangnya dari mana</label>' + pilihan('uAkun', pasangan(AKUN), '') + '</div>', function (l) {
      pasangPilihan(l.querySelector('#uAkun'), function (v) { A.tutupLembar(); A.apiU('belanjaLunas', { id: b.id, akun: v, tanggal: hariIni() }).then(function () { toast('Utang dibayar.'); A.render(); }).catch(galat); });
    });
  }
  function batalkan(b, items) {
    lembar('<h3>Batalkan belanja?</h3><p class="redup kecil">Stok, harga beli, dan uangnya dikembalikan seperti sebelum belanja ini dicatat. Barang yang sudah dihitung fisik setelahnya tidak diubah.</p><div class="medan"><label>Alasan (wajib)</label><input class="input" id="aAl" placeholder="mis. salah jumlah"></div><button class="tombol penuh bahaya" id="aB">Batalkan saja</button><button class="tombol kedua penuh" style="margin-top:8px" id="aP">Batalkan, lalu perbaiki dan simpan lagi</button>', function (l) {
      var jalan = function (ulang) {
        var a = l.querySelector('#aAl').value.trim(); if (a.length < 3) return toast('Tulis alasannya.', true); l.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
        var foto = ulang ? b.foto.reduce(function (j, f, n) { return j.then(function (h) { return A.apiU('belanjaFoto', { id: b.id, no: n }).then(function (x) { return h.concat(x.dataUrl); }, function () { return h; }); }); }, Promise.resolve([])) : Promise.resolve([]);
        foto.then(function (f) { return A.apiU('belanjaBatal', { id: b.id, alasan: a }).then(function () { K.muat().catch(function () { }); A.tutupLembar(); if (!ulang) { toast('Belanja dibatalkan.'); return A.render(); }
          var d = drafBaru(); d.foto = f; d.toko = b.toko; d.tanggal = b.tanggal; d.akun = b.lunasAkun || 'UTANG'; d.potongan = b.potongan; d.sumber = b.sumber; d.items = items.map(function (i) { return { id: A.uid(), nama: i.namaNota, jumlah: i.jumlah, isi: i.isi, satuan: i.satuan, subtotal: i.subtotal, jenis: i.jenis, unit: i.unit, kategori: i.kategori, barangId: i.barangId, hargaJualBaru: i.hargaJualBaru, yakin: 'ingat', dilihat: true }; });
          return simpanDraf(d).then(function () { go('belanjaIsi', { id: d.id }, { ganti: true }); }); }); }).catch(function (e) { A.tutupLembar(); galat(e); });
      };
      l.querySelector('#aB').onclick = function () { jalan(false); }; l.querySelector('#aP').onclick = function () { jalan(true); };
    });
  }

  /* ================= CATAT CEPAT & KAS ================= */
  function catatCepat(teks) {
    var Dengar = window.SpeechRecognition || window.webkitSpeechRecognition;
    lembar('<h3>Catat cepat</h3><p class="redup kecil">Tulis seperti mengirim pesan, lalu periksa hasilnya sebelum disimpan.</p><div class="baris" style="gap:8px"><input class="input" id="cT" placeholder="beli gas 22 ribu bakaran" value="' + esc(teks) + '" style="flex:1" autocomplete="off">' + (Dengar ? '<button class="tombol kedua" id="cMik" aria-label="Ucapkan" style="width:54px;padding:0;flex:none">' + ik('mik') + '</button>' : '') + '</div><div class="chips lipat" id="cC" style="margin-top:8px">' + ['bayar listrik 100rb bri', 'setor laci mart ke bri 200rb', 'bakaran pinjam mart 50rb'].map(function (x) { return '<button class="chip">' + x + '</button>'; }).join('') + '</div><button class="tombol penuh besar" id="cOk">Lanjut periksa</button>', function (l) {
      var i = l.querySelector('#cT'), lanjut = function () { var h = Buku.bacaCatatan(i.value); if (!h) return toast('Tulis catatannya dulu.', true); formKas(h); };
      l.querySelector('#cC').onclick = function (e) { var b = e.target.closest('.chip'); if (b) i.value = b.textContent; }; l.querySelector('#cOk').onclick = lanjut; i.onkeydown = function (e) { if (e.key === 'Enter') lanjut(); }; if (!teks) i.focus();
      var m = l.querySelector('#cMik'); if (m) m.onclick = function () {
        var d = new Dengar(); d.lang = 'id-ID'; d.interimResults = true; m.classList.add('aktif-rekam');
        d.onresult = function (e) { i.value = Array.prototype.map.call(e.results, function (x) { return x[0].transcript; }).join(' '); }; d.onend = function () { m.classList.remove('aktif-rekam'); }; d.onerror = function (e) { m.classList.remove('aktif-rekam'); toast(e.error === 'not-allowed' ? 'Izinkan mikrofon untuk memakai suara.' : 'Suara tidak terdengar. Ketik saja.', true); }; d.start();
      };
    });
  }
  var JENIS = { biaya: 'Pengeluaran', pindah: 'Pindah uang', pinjam: 'Pinjam antarunit', kembali: 'Kembalikan pinjaman', masuk: 'Pemasukan lain', modal: 'Tambah modal', prive: 'Diambil pemilik' };
  function formKas(h) {
    var o = { id: 'k' + A.uid(), jenis: 'biaya', jumlah: 0, unit: 'BERSAMA', unitLawan: '', akun: '', akunLawan: '', kategori: '', keterangan: '', pos: '', tanggal: hariIni() }; Object.keys(h || {}).forEach(function (k) { o[k] = h[k]; });
    lembar('<h3>Catat uang</h3>' + pilihan('kJ', pasangan(JENIS), o.jenis) + '<div class="medan"><label>Jumlah</label><div class="input-rp"><input class="input angka besar" id="kN" inputmode="numeric" placeholder="0" value="' + formatRibuan(o.jumlah || '') + '"></div></div><div id="kI"></div><div class="medan"><label>Tanggal</label><input type="date" class="input" id="kT" max="' + hariIni() + '" value="' + o.tanggal + '"></div><button class="tombol penuh besar" id="kOk">' + ik('cek') + 'Simpan</button>', function (l) {
      var q = function (s) { return l.querySelector(s); }; K.isianUang(q('#kN')); pasangPilihan(q('#kJ'), function (v) { ambil(); o.jenis = v; gambar(); });
      function ambil() { if (q('#kK')) o.keterangan = q('#kK').value.trim(); if (q('#kKat')) o.kategori = q('#kKat').value; }
      function gambar() {
        var j = o.jenis, unit2 = j === 'pinjam' || j === 'kembali', pu = pasangan(UNIT); if (unit2 && o.unit === 'BERSAMA') o.unit = '';
        q('#kI').innerHTML = (unit2 ? '<div class="medan"><label>' + (j === 'pinjam' ? 'Yang meminjam' : 'Yang mengembalikan') + '</label>' + pilihan('kU', pu, o.unit) + '</div><div class="medan"><label>' + (j === 'pinjam' ? 'Uang milik' : 'Kembali ke') + '</label>' + pilihan('kL', pu, o.unitLawan) + '</div><p class="redup kecil">Hanya mencatat siapa berutang ke siapa. Laba dan saldo kas tidak berubah.</p>' : '') +
          (!unit2 ? '<div class="medan"><label>' + (j === 'pindah' ? 'Dari' : j === 'masuk' || j === 'modal' ? 'Masuk ke' : 'Uang dari') + '</label>' + pilihan('kA', pasangan(AKUN), o.akun) + '</div>' : '') + (j === 'pindah' ? '<div class="medan"><label>Ke</label>' + pilihan('kB', pasangan(AKUN), o.akunLawan) + '</div>' : '') +
          (j === 'biaya' || j === 'masuk' ? '<div class="medan"><label>Untuk unit</label>' + pilihan('kU', pasangan(UNIT_B), o.unit) + '</div>' : '') + (j === 'biaya' ? '<div class="medan"><label>Kategori</label><select class="input" id="kKat"><option value="">Pilih…</option>' + Buku.KATEGORI.map(function (x) { return '<option ' + (x === o.kategori ? 'selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div>' + (o.unit === 'BERSAMA' ? '<div class="medan"><label>Dibayar dari pos</label>' + pilihan('kP', [['', 'Operasional'], ['SAVING', 'Saving']], o.pos) + '</div>' : '') : '') +
          '<div class="medan"><label>Keterangan' + (j === 'biaya' || j === 'masuk' ? '' : ' (boleh kosong)') + '</label><input class="input" id="kK" value="' + esc(o.keterangan) + '" placeholder="mis. token listrik"></div>';
        [['#kU', 'unit'], ['#kL', 'unitLawan'], ['#kA', 'akun'], ['#kB', 'akunLawan']].forEach(function (x) { if (q(x[0])) pasangPilihan(q(x[0]), function (v) { o[x[1]] = v; if (x[1] === 'unit' && j === 'biaya') { ambil(); gambar(); } }); });
        if (q('#kP')) pasangPilihan(q('#kP'), function (v) { o.pos = v; });
      }
      gambar();
      q('#kOk').onclick = function () {
        ambil(); o.jumlah = angka(q('#kN').value); o.tanggal = q('#kT').value; var j = o.jenis;
        if (!(o.jumlah > 0)) return toast('Isi jumlahnya.', true); if (!o.tanggal) return toast('Isi tanggalnya.', true);
        if (j === 'pinjam' || j === 'kembali') { if (!o.unit || !o.unitLawan || o.unit === o.unitLawan) return toast('Pilih dua unit yang berbeda.', true); }
        else if (!o.akun) return toast('Pilih uangnya di mana.', true); if (j === 'pindah' && (!o.akunLawan || o.akun === o.akunLawan)) return toast('Pilih tujuan yang berbeda.', true);
        if (j === 'biaya' && !o.kategori) return toast('Pilih kategorinya.', true); if ((j === 'biaya' || j === 'masuk') && o.keterangan.length < 3) return toast('Tulis keterangannya.', true);
        if (j !== 'biaya' || o.unit !== 'BERSAMA') o.pos = '';
        this.disabled = true; var b = this; kirimKas(o).then(function (t) { A.tutupLembar(); toast(t === true ? 'Tersimpan di HP, dikirim saat ada internet.' : JENIS[j] + ' ' + rp(o.jumlah) + ' tercatat.' + teksAlih(t && t.alih)); if (S.layar === 'kas' || S.layar === 'mBeranda') A.render(); }).catch(function (e) { b.disabled = false; galat(e); });
      };
    });
  }
  /* Catatan kas saat offline ditahan di HP. Nomornya tetap, jadi tidak tercatat dua kali. */
  function tunda() { return (A.muat('bo_kas_tunda') || []); }
  function kirimKas(o) {
    var data = {}; Object.keys(o).forEach(function (k) { data[k] = o[k]; });
    return A.apiU('kasSimpan', data).then(function (r) { return r || {}; }, function (e) { if (!e.offline) throw e; A.simpan('bo_kas_tunda', tunda().concat([{ u: saya(), d: data }])); return true; });
  }
  var sedangTunda = false;
  function kirimTunda() {
    var d = tunda().filter(function (x) { return x.u === saya(); }); if (!d.length || sedangTunda || !A.onlineSekarang() || !manajer()) return; sedangTunda = true;
    var lepas = function (x) { var s = tunda().filter(function (y) { return y.d.id !== x.d.id; }); A.simpan('bo_kas_tunda', s.length ? s : null); };
    d.reduce(function (j, x) { return j.then(function () { return A.apiU('kasSimpan', x.d).then(function () { lepas(x); }, function (e) { if (e.offline || e.ragu) throw e; lepas(x); toast('Catatan ' + rp(x.d.jumlah) + ' (' + (x.d.keterangan || '') + ') ditolak: ' + e.pesan, true); }); }); }, Promise.resolve()).then(function () { toast('Catatan kas terkirim.'); if (S.layar === 'kas') A.render(); }, function () { }).then(function () { sedangTunda = false; });
  }
  window.addEventListener('online', kirimTunda);

  LAYAR.kas = function (p) {
    var r = rentangKey(p); kirimTunda();
    return Promise.all([A.apiU('kasData', { dari: r.dari, sampai: r.sampai }), A.apiU('titipanDaftar')]).then(function (h) {
      var d = h[0], man = manajer(), titip = h[1].titipan.filter(function (t) { return t.sisa; }), t = tunda().filter(function (x) { return x.u === saya(); }), total = jml(Object.keys(AKUN), function (k) { return d.saldo[k]; });
      return {
        judul: 'Buku kas', kembali: true,
        html: '<div class="kartu"><div class="redup kecil">Semua uang usaha</div><div class="total-besar angka">' + rp(total) + '</div><div class="saldo-kotak">' + Object.keys(AKUN).map(function (k) { var v = d.saldo[k], bisa = man && (k === 'TUNAI' || k === 'BRI'), isi = '<small>' + AKUN[k] + '</small><b class="angka">' + (v === null ? 'Belum diisi' : rp(v)) + '</b>' + (bisa ? '<em>' + (v === null ? 'Isi saldo awal' : 'Cocokkan') + '</em>' : ''); return bisa ? '<button ' + act('sl_' + k, function () { cocokkan(k, v); }) + '>' + isi + '</button>' : '<div>' + isi + '</div>'; }).join('') + '</div>' + (d.saldo.BRI === null || d.saldo.TUNAI === null ? '<p class="redup kecil" style="margin:10px 0 0">Isi saldo awal sekali saja. Setelah itu aplikasi menghitung sendiri dari penjualan, belanja, dan catatan kas.</p>' : '') + '</div>' +
          (man ? '<div class="grid2"><button class="tombol" ' + act('kCepat', function () { catatCepat(''); }) + '>' + ik('kilau') + 'Catat cepat</button><button class="tombol kedua" ' + act('kForm', function () { formKas({ jenis: 'biaya' }); }) + '>' + ik('plus') + 'Catat uang</button></div>' : '') +
          (t.length ? '<div class="kartu perhatian kecil">' + t.length + ' catatan menunggu internet.</div>' : '') +
          ((d.dobel || []).length && man ? '<div class="judul-bagian">Mungkin tercatat dua kali (' + d.dobel.length + ')</div>' + d.dobel.slice(0, 20).map(function (x) { var k = x.keluar, g = x.dengan; return '<div class="kartu"><div class="baris antara"><b>' + rp(k.jumlah) + '</b><span class="label kuning">Periksa</span></div><p class="kecil" style="margin:8px 0">Kasir mencatat <b>' + esc(k.untuk) + '</b> (' + tglTeks(k.tanggal) + ', ' + esc(k.oleh) + ', ' + AKUN[k.akun] + '). Ada juga ' + (g.jenis === 'belanja' ? 'nota belanja' : 'catatan') + ' <b>' + esc(g.nama) + '</b> (' + tglTeks(g.tanggal) + ') dengan jumlah yang sama.</p><div class="grid2"><button class="tombol kecil garis" ' + act('dbB_' + k.id, function () { cocokkanKeluar({ id: k.id, beda: true }, 'Dicatat sebagai dua pengeluaran.'); }) + '>Memang dua</button><button class="tombol kecil" ' + act('dbS_' + k.id, function () { cocokkanKeluar({ id: k.id, dengan: g.id, jenis: g.jenis }, 'Disatukan, sekarang dihitung sekali.'); }) + '>Satukan</button></div></div>'; }).join('') : '') +
          (d.belumGolong.length && man ? '<div class="judul-bagian">Uang keluar dari kasir, perlu digolongkan</div><div class="kartu rapat">' + d.belumGolong.slice(0, 20).map(function (k) { return '<button class="item" ' + act('gl_' + k.id, function () { golongkan(k); }) + '><div class="ikon-bulat">' + ik3('dompet') + '</div><div class="isi"><div class="t1">' + esc(k.keterangan) + '</div><div class="t2">' + tglTeks(k.tanggal) + ' · ' + esc(k.oleh) + ' · ' + AKUN[k.akun] + '</div></div><div class="kanan angka">' + rp(k.jumlah) + '</div></button>'; }).join('') + '</div>' : '') +
          (d.pinjaman.length ? '<div class="judul-bagian">Pinjaman antarunit</div><div class="kartu rapat">' + d.pinjaman.map(function (x) { return '<div class="item"><div class="isi"><div class="t1 lipat">' + UNIT[x.unit] + ' berutang ke ' + UNIT[x.kepada] + '</div><div class="t2 angka">' + rp(x.jumlah) + '</div></div>' + (man ? '<button class="tombol kecil kedua" ' + act('pj_' + x.unit + x.kepada, function () { formKas({ jenis: 'kembali', unit: x.unit, unitLawan: x.kepada, jumlah: x.jumlah }); }) + '>Kembalikan</button>' : '') + '</div>'; }).join('') + '</div>' : '') +
          (titip.length ? '<div class="judul-bagian">Hak pemilik titipan</div><div class="kartu rapat">' + titip.map(function (x) { return '<div class="item">' + A.avatar(x.pemilik) + '<div class="isi"><div class="t1">' + esc(x.pemilik) + '</div><div class="t2">' + x.pcs + ' terjual · sudah disetor ' + rp(x.setor) + '</div></div><div class="kolom" style="align-items:flex-end"><b class="angka">' + rp(x.sisa) + '</b>' + (man && x.sisa > 0 ? '<button class="tombol kecil kedua" ' + act('tt_' + esc(x.pemilik), function () { setorTitipan(x); }) + '>Setor</button>' : '') + '</div></div>'; }).join('') + '</div>' : '') +
          (d.utang ? '<button class="kartu tombol-kartu baris antara" style="display:flex;width:100%" ' + act('kUtang', function () { go('belanja'); }) + '><span class="tebal">Utang ke toko</span><b class="angka" style="color:var(--merah)">' + rp(d.utang) + '</b></button>' : '') +
          '<div class="judul-bagian">Catatan kas</div>' + chipPeriode(p, function (x) { go('kas', x, { ganti: true }); }) + (d.catatan.length > 5 ? '<div class="cari-layar">' + A.kotakCari('cariKas', 'Cari catatan, unit, atau jumlah') + '</div>' : '') + '<div class="kartu rapat">' + (d.catatan.length ? d.catatan.map(barisKas).join('') : kosong('dompet', 'Belum ada catatan pada periode ini.')) + '</div>',
        setelah: function () { A.saringBaris('cariKas'); }
      };
    });
  };
  function cocokkanKeluar(d, pesan) { A.apiU('keluarCocokkan', d).then(function () { S.data.laporan = null; toast(pesan); return K.muat().catch(function () { }); }).then(A.render).catch(galat); }
  function barisKas(k) {
    var batal = k.status === 'batal', masuk = k.jenis === 'masuk' || k.jenis === 'modal', lintas = k.jenis === 'pinjam' || k.jenis === 'kembali', ket = k.jenis === 'pindah' ? AKUN[k.akun] + ' ke ' + AKUN[k.akunLawan] : lintas ? UNIT[k.unit] + (k.jenis === 'pinjam' ? ' dari ' : ' ke ') + UNIT[k.unitLawan] : k.jenis === 'titipan' ? k.kategori : (k.kategori ? k.kategori + ' · ' : '') + (AKUN[k.akun] || '') + (k.pos === 'SAVING' ? ' · pos saving' : '');
    return '<button class="item" ' + act('kb_' + k.id, function () { lihatKas(k, ket); }) + '><div class="ikon-bulat">' + ik3({ pindah: 'dompet', pinjam: 'users', kembali: 'users', sesuai: 'cek', titipan: 'label', masuk: 'uang', modal: 'uang' }[k.jenis] || 'koin') + '</div><div class="isi"><div class="t1" style="' + (batal ? 'text-decoration:line-through;opacity:.6;' : '') + 'white-space:normal;line-height:1.3">' + esc(k.keterangan || Buku.JENIS_KAS[k.jenis]) + '</div><div class="t2">' + tglTeks(k.tanggal) + ' · ' + esc(ket) + '</div></div><div class="kanan angka" style="' + (masuk ? 'color:var(--hijau-teks)' : '') + '">' + (masuk ? '+' : k.jenis === 'biaya' || k.jenis === 'prive' || k.jenis === 'titipan' ? '-' : '') + rp(k.jumlah) + '</div></button>';
  }
  function lihatKas(k, ket) {
    var man = manajer() && k.status !== 'batal';
    lembar('<h3>' + esc(k.keterangan || Buku.JENIS_KAS[k.jenis]) + '</h3><div class="total-besar angka">' + rp(k.jumlah) + '</div><p class="redup">' + Buku.JENIS_KAS[k.jenis] + ' · ' + esc(ket) + (k.unit && k.jenis !== 'pinjam' && k.jenis !== 'kembali' ? ' · ' + UNIT_B[k.unit] : '') + '<br>' + tglTeks(k.tanggal) + ', dicatat ' + esc(k.oleh) + '</p>' + (man ? k.sumber === 'KasKeluar' ? '<button class="tombol penuh kedua" id="lG">Ubah golongan</button><p class="redup kecil">Dicatat dari layar kasir. Pembatalannya di menu Laci kasir.</p>' : '<button class="tombol penuh garis" id="lB" style="color:var(--merah)">' + ik('hapus') + 'Batalkan catatan</button>' : ''), function (l) {
      if (l.querySelector('#lG')) l.querySelector('#lG').onclick = function () { golongkan(k); };
      if (l.querySelector('#lB')) l.querySelector('#lB').onclick = function () { A.konfirmasi('Batalkan catatan ini?', 'Saldo dihitung lagi tanpa catatan ini.', 'Batalkan catatan', true).then(function (y) { if (y) A.apiU('kasBatal', { id: k.id }).then(function () { toast('Dibatalkan.'); A.render(); }).catch(galat); }); };
    });
  }
  function golongkan(k) {
    var tebak = Buku.bacaCatatan(k.keterangan + ' ' + k.jumlah) || {}, u = k.golong && k.unit || (UNIT[tebak.unit] ? tebak.unit : k.unit || (k.akun === 'LACI_BK' ? 'BAKAR' : 'MART')), kat = k.golong && k.kategori || tebak.kategori || 'Lain-lain'; if (kat === 'Belanja bahan' && u !== 'BAKAR' && u !== 'PRINT') kat = 'Lain-lain';
    lembar('<h3>' + esc(k.keterangan) + '</h3><div class="total-besar angka">' + rp(k.jumlah) + '</div><p class="redup kecil">' + tglTeks(k.tanggal) + ' · ' + esc(k.oleh) + '</p><div class="medan"><label>Biaya unit</label>' + pilihan('gU', pasangan(UNIT_B), u) + '</div><div class="medan"><label>Kategori</label><select class="input" id="gK">' + Buku.KATEGORI.map(function (x) { return '<option ' + (x === kat ? 'selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div><button class="tombol penuh" id="gOk">' + ik('cek') + 'Simpan</button><button class="tombol garis penuh" style="margin-top:8px" id="gA">Bukan biaya, uangnya saya ambil</button>', function (l) {
      pasangPilihan(l.querySelector('#gU'), function (v) { u = v; }); var kirim = function (d) { A.apiU('keluarGolongkan', d).then(function () { A.tutupLembar(); toast('Tersimpan.'); A.render(); }).catch(galat); };
      l.querySelector('#gOk').onclick = function () { kirim({ id: k.id, jenis: 'biaya', unit: u, kategori: l.querySelector('#gK').value }); }; l.querySelector('#gA').onclick = function () { kirim({ id: k.id, jenis: 'ambil' }); };
    });
  }
  function cocokkan(akun, kini) {
    lembar('<h3>' + AKUN[akun] + '</h3><p class="redup kecil">' + (kini === null ? 'Tulis jumlah uangnya sekarang. Mulai dari angka ini aplikasi menghitung sendiri.' : 'Menurut aplikasi ' + rp(kini) + '. Tulis yang sebenarnya' + (akun === 'BRI' ? ' menurut BRImo' : '') + ', lalu hitungan berikutnya mengikuti angka itu.') + '</p><div class="medan"><label>Saldo sebenarnya sekarang</label><div class="input-rp"><input class="input angka besar" id="sN" inputmode="numeric" placeholder="0"></div></div><div class="kembalian"><span>Selisih</span><b id="sS">–</b></div><button class="tombol penuh besar" id="sOk" style="margin-top:12px">' + ik('cek') + 'Simpan saldo</button>', function (l) {
      var i = l.querySelector('#sN'); i.oninput = function () { i.value = formatRibuan(i.value.replace('-', '')); l.querySelector('#sS').innerHTML = i.value === '' || kini === null ? '–' : K.lblSelisih(angka(i.value) - kini); };
      l.querySelector('#sOk').onclick = function () { if (i.value === '') return toast('Isi saldonya, 0 bila kosong.', true); var b = this; b.disabled = true; A.apiU('kasSimpan', { id: 's' + A.uid(), jenis: 'sesuai', akun: akun, jumlah: angka(i.value), tanggal: hariIni(), keterangan: kini === null ? 'Saldo awal ' + AKUN[akun] : 'Saldo dicocokkan, selisih ' + rp(angka(i.value) - kini) }).then(function () { A.tutupLembar(); toast('Saldo tersimpan.'); A.render(); }).catch(function (e) { b.disabled = false; galat(e); }); };
    });
  }
  function setorTitipan(x) {
    lembar('<h3>Setor ke ' + esc(x.pemilik) + '</h3><div class="medan"><label>Jumlah</label><div class="input-rp"><input class="input angka besar" id="hN" inputmode="numeric" value="' + formatRibuan(x.sisa) + '"></div></div><div class="medan"><label>Uang dari</label>' + pilihan('hA', pasangan(AKUN), 'TUNAI') + '</div><button class="tombol penuh besar" id="hOk">' + ik('cek') + 'Catat setoran</button>', function (l) {
      var a = 'TUNAI', id = 't' + A.uid(); K.isianUang(l.querySelector('#hN')); pasangPilihan(l.querySelector('#hA'), function (v) { a = v; });
      l.querySelector('#hOk').onclick = function () { var j = angka(l.querySelector('#hN').value), b = this; if (!(j > 0)) return toast('Isi jumlahnya.', true); if (j > x.sisa) return toast('Lebih besar dari haknya, ' + rp(x.sisa) + '.', true); b.disabled = true; A.apiU('kasSimpan', { id: id, jenis: 'titipan', akun: a, pemilik: x.pemilik, jumlah: j, tanggal: hariIni(), keterangan: 'Setor titipan ' + x.pemilik }).then(function () { A.tutupLembar(); toast('Setoran tercatat.'); A.render(); }).catch(function (e) { b.disabled = false; galat(e); }); };
    });
  }

  /* ================= LAPORAN ================= */
  LAYAR.laporan = function (p) {
    var r = rentangKey(p), tab = p.tab || 'laba', ke = function (x) { var y = { periode: p.periode, dari: p.dari, sampai: p.sampai, tab: tab }; Object.keys(x).forEach(function (k) { y[k] = x[k]; }); go('laporan', y, { ganti: true }); };
    var simpan = S.data.laporan && S.data.laporan.kunci === r.dari + r.sampai && Date.now() - S.data.laporan.t < 60000 ? S.data.laporan : null;
    var ambil = (simpan ? Promise.resolve([simpan.l, simpan.n]) : Promise.all([A.apiU('laporan', { dari: r.dari, sampai: r.sampai }), A.apiU('neraca')]));
    return Promise.all([ambil, tab === 'stok' ? A.apiU('laporanStok', { dari: r.dari, sampai: r.sampai }) : null]).then(function (g) {
      var h = g[0].concat([g[1]]), l = h[0], n = h[1]; S.data.laporan = { kunci: r.dari + r.sampai, t: simpan ? simpan.t : Date.now(), l: l, n: n }; l.label = r.label;
      return {
        judul: 'Laporan', nav: 'laporan',
        html: chips('tb', [['laba', 'Laba-rugi'], ['jual', 'Penjualan'], ['stok', 'Stok'], ['arus', 'Arus kas'], ['neraca', 'Neraca']], tab, function (x) { ke({ tab: x }); }) +
          (tab === 'neraca' ? '' : chipPeriode(p, ke) + '<div class="baris antara" style="margin:2px 4px"><span class="redup kecil">' + esc(r.label) + (r.dari !== r.sampai ? ', ' + tglTeks(r.dari) + ' sampai ' + tglTeks(r.sampai) : '') + '</span></div>') + { laba: tabLaba, jual: tabJual, stok: tabStok, arus: tabArus, neraca: tabNeraca }[tab](l, n, h[2]) +
          '<div class="judul-bagian">Bagikan laporan</div><div class="grid3 ekspor"><button class="tombol kedua" ' + act('exXls', function () { ekspor(l, n); }) + '>' + ik('unduh') + 'Excel</button><button class="tombol kedua" ' + act('exPdf', function () { cetak(l, n); }) + '>' + ik('cetak') + 'PDF</button><button class="tombol kedua" ' + act('exWa', function () { kirimWa(l); }) + '>' + ik('kirim') + 'WA</button></div>',
        setelah: function () { pasangGrafik(); }
      };
    });
  };
  function peringatan(d) { return d.length ? '<div class="kartu perhatian">' + d.map(function (w) { return '<div class="status-baris kecil" style="padding:4px 0">' + ik('awas') + '<span>' + esc(w) + '</span></div>'; }).join('') + '</div>' : ''; }
  function batangUnit(d, label) { /* satu ukuran, empat unit. Bila ada yang rugi, garis nol bergeser ke kanan dan batang rugi memanjang ke kiri */
    var v = d.map(function (x) { return x.v; }), atas = Math.max.apply(null, v.concat([0])), bawah = -Math.min.apply(null, v.concat([0])), semua = atas + bawah || 1, nol = bawah / semua * 100;
    return '<div class="batang-unit" role="img" aria-label="' + esc(label) + '">' + d.map(function (x) { var p = Math.max(x.v ? 1.5 : 0, Math.abs(x.v) / semua * 100); return '<div><span>' + esc(x.n) + '</span><div class="jalur">' + (bawah ? '<u style="left:' + nol + '%"></u>' : '') + '<i class="' + (x.v < 0 ? 'rugi' : 'w-' + x.u) + '" style="width:' + p + '%;margin-left:' + (x.v < 0 ? Math.max(0, nol - p) : nol) + '%"></i></div><b class="angka"' + (x.v < 0 ? ' style="color:var(--merah)"' : '') + '>' + rp(x.v) + '</b></div>'; }).join('') + '</div>';
  }
  function tabLaba(l) {
    var b = l.laba, u = Object.keys(UNIT);
    return '<div class="kartu">' + ik3('grafik', 'sudut') + '<div class="redup kecil">Laba usaha</div><div class="total-besar angka"' + (b.labaUnit < 0 ? ' style="color:var(--merah)"' : '') + '>' + rp(b.labaUnit) + '</div><div class="redup kecil">dari penjualan ' + rp(b.omzet) + '</div>' + batangUnit(u.map(function (k) { return { u: k, n: UNIT[k], v: b.unit[k].laba }; }), 'Laba per unit') + '</div>' + peringatan(b.peringatan) +
      u.filter(function (k) { var x = b.unit[k]; return x.omzet || x.biaya || x.hpp || x.lain || x.susut; }).map(function (k) {
        var x = b.unit[k], toko = k === 'MART' || k === 'MERCH';
        return '<details class="kartu rinci"><summary class="baris antara"><span class="baris">' + lblUnit(k) + '</span><span class="baris"><b class="angka">' + rp(x.laba) + '</b>' + ik('kanan', 'panah') + '</span></summary>' + barisUang('Penjualan', x.omzet) + (x.diskon ? '<div class="redup kecil">sudah dipotong diskon ' + rp(x.diskon) + '</div>' : '') + barisUang(toko ? 'Modal barang terjual' : 'Belanja bahan', -x.hpp) + (x.susut ? barisUang('Barang rusak, hilang, selisih hitung', -x.susut) : '') + barisUang('Laba kotor', x.kotor, 'jumlah') + (x.lain ? barisUang('Pemasukan lain', x.lain) : '') + Object.keys(x.rincian).map(function (y) { return barisUang(esc(y), -x.rincian[y]); }).join('') + barisUang('Laba ' + UNIT[k], x.laba, 'jumlah') + '</details>';
      }).join('') +
      '<div class="kartu"><h2>Setelah biaya bersama</h2>' + barisUang('Laba usaha semua unit', b.labaUnit) + Object.keys(b.bersama).map(function (k) { return barisUang(esc(k), -b.bersama[k]); }).join('') + (b.lainBersama ? barisUang('Pemasukan lain', b.lainBersama) : '') + (b.selisihLaci ? barisUang('Selisih uang laci', b.selisihLaci) : '') + barisUang('Laba bersih', b.bersih, 'jumlah') + barisUang('Bisyaroh pegawai dan manajer', -b.bisyaroh) + barisUang('Laba akhir', b.akhir, 'jumlah') + '<p class="redup kecil" style="margin-bottom:0">' + (b.adaBisyaroh ? '' : 'Bisyaroh periode ini belum disimpan, jadi laba akhirnya masih bisa turun. ') + 'Modal Mart dan Merch dihitung saat barang terjual; Printing dan Bakaran dihitung dari belanja bahan pada periode ini.</p></div>' + kartuPos(l.pos);
  }
  /* Uang yang disisihkan dari setiap bisyaroh, dikurangi biaya bersama yang dibayar darinya */
  function kartuPos(p) {
    if (!p) return '<div class="kartu"><h2>Pos dana</h2><p class="redup kecil" style="margin:-4px 0 0">Saldo pos operasional dan saving mulai dihitung sejak bisyaroh pertama disimpan.</p></div>';
    var b = function (n, x) { return '<div class="tebal" style="margin-top:10px">' + n + '</div>' + barisUang('Terkumpul dari bisyaroh', x.terkumpul) + barisUang('Sudah terpakai', -x.terpakai) + barisUang('Sisa', x.sisa, 'jumlah'); };
    return '<div class="kartu"><h2>Pos dana</h2><p class="redup kecil" style="margin:-4px 0 0">Dihitung sejak ' + tglTeks(p.sejak) + ', tidak mengikuti pilihan periode di atas.</p>' + b('Operasional', p.operasional) + b('Saving', p.saving) + '<p class="redup kecil" style="margin-bottom:0">Biaya bersama mengurangi pos operasional. Untuk memakai saving, pilih pos Saving saat mencatat pengeluaran bersama di Buku kas.</p></div>';
  }
  var JENIS_RUGI = { rusak: 'Rusak', hilang: 'Hilang', pakai: 'Dipakai sendiri', opname: 'Selisih hitung fisik' };
  function tabStok(l, n, s) {
    var rugi = jml(s.rugi, function (x) { return x.nilai; });
    return '<div class="kartu">' + ik3('kotak', 'sudut') + '<div class="redup kecil">Nilai stok sekarang (harga beli)</div><div class="total-besar angka">' + rp(s.total) + '</div>' + s.nilai.filter(function (x) { return x.nilai || x.pcs; }).map(function (x) { return barisUang(esc(x.kategori) + ' <span class="redup kecil">' + esc(UNIT[x.unit] || x.unit) + ' · ' + x.pcs.toLocaleString('id-ID') + ' pcs</span>', x.nilai); }).join('') + (s.tanpaStok || s.tanpaHarga ? '<div class="status-baris kecil">' + ik('awas') + '<span>' + (s.tanpaStok ? s.tanpaStok + ' barang belum pernah dihitung. ' : '') + (s.tanpaHarga ? s.tanpaHarga + ' barang berstok belum punya harga beli, jadi belum ikut dinilai.' : '') + '</span></div>' : '') + '</div>' +
      '<div class="kartu"><h2>Barang berkurang tanpa terjual</h2>' + (s.rugi.length ? Object.keys(JENIS_RUGI).filter(function (k) { return s.rugiJenis[k]; }).map(function (k) { return barisUang(JENIS_RUGI[k], -s.rugiJenis[k]); }).join('') + barisUang('Jumlah pada periode ini', -rugi, 'jumlah') + '<details class="kecil"><summary class="redup">Lihat per barang (' + s.rugi.length + ')</summary>' + s.rugi.slice(0, 100).map(function (x) { return barisUang(esc(x.nama) + ' <span class="redup">' + JENIS_RUGI[x.jenis] + ' · ' + x.jumlah.toLocaleString('id-ID') + '</span>', -x.nilai); }).join('') + '</details>' : '<p class="redup kecil" style="margin:-4px 0 0">Tidak ada yang rusak, hilang, dipakai, atau selisih pada periode ini.</p>') + '</div>' +
      '<div class="kartu rapat"><h2 style="padding:14px 14px 0">Menipis (' + s.tipis.length + ')</h2>' + (s.tipis.length ? s.tipis.slice(0, 50).map(function (x) { return '<div class="item"><div class="isi"><div class="t1 lipat">' + esc(x.nama) + '</div><div class="t2">' + esc(x.kategori) + ' · batas ' + x.min + '</div></div><b class="angka" style="' + (x.stok <= 0 ? 'color:var(--merah)' : '') + '">' + (x.stok <= 0 ? 'Habis' : 'sisa ' + x.stok) + '</b></div>'; }).join('') + (s.tipis.length > 50 ? '<p class="redup kecil" style="padding:0 14px">Selebihnya ada di berkas Excel.</p>' : '') : kosong('cek', 'Tidak ada stok menipis.')) + '</div>';
  }
  function tabJual(l) {
    var j = l.jual, hari = Object.keys(l.laba.perHari).sort(), deret = hari.map(function (t) { var u = l.laba.perHari[t]; return { tgl: t, unit: u, total: jml(Object.keys(u), function (k) { return u[k]; }) }; });
    return '<div class="kartu">' + ik3('uang', 'sudut') + '<div class="redup kecil">Penjualan</div><div class="total-besar angka">' + rp(l.laba.omzet) + '</div><div class="redup kecil">' + j.nota + ' nota' + (j.nota ? ' · rata-rata ' + rp(l.laba.omzet / j.nota) : '') + '</div><div class="grid3"><div><small>Tunai</small><b class="angka">' + rp(j.metode.Tunai) + '</b></div><div><small>QRIS</small><b class="angka">' + rp(j.metode.QRIS) + '</b></div><div><small>Bon</small><b class="angka">' + rp(j.metode.Belum) + '</b></div></div></div>' +
      (deret.length > 1 ? '<div class="kartu"><h2>Per hari</h2>' + grafikHari(deret.slice(-31), 'gJual') + '<details class="kecil"><summary class="redup">Lihat sebagai tabel</summary><table class="tabel"><tbody>' + deret.slice().reverse().map(function (x) { return '<tr><td>' + tglTeks(x.tgl) + '</td><td class="r angka">' + rp(x.total) + '</td></tr>'; }).join('') + '</tbody></table></details></div>' : '') +
      '<div class="kartu rapat"><h2 style="padding:14px 14px 0">Terlaris</h2>' + (j.laris.length ? j.laris.slice(0, 15).map(function (x, n) { return '<div class="item"><b class="redup" style="width:22px">' + (n + 1) + '</b><div class="isi"><div class="t1 lipat">' + esc(x.nama) + '</div><div class="t2">' + x.jumlah.toLocaleString('id-ID') + ' terjual</div></div><div class="kolom" style="align-items:flex-end"><b class="angka">' + rp(x.nilai) + '</b>' + lblUnit(x.unit) + '</div></div>'; }).join('') : kosong('keranjang', 'Belum ada penjualan.')) + '</div>' +
      (j.kasir.length ? '<div class="kartu rapat"><h2 style="padding:14px 14px 0">Per kasir</h2>' + j.kasir.map(function (x) { return '<div class="item">' + A.avatar(x.nama) + '<div class="isi"><div class="t1">' + esc(x.nama) + '</div><div class="t2">' + x.nota + ' nota</div></div><div class="kanan angka">' + rp(x.nilai) + '</div></div>'; }).join('') + '</div>' : '');
  }
  function polos(n) { return n === null ? '–' : (Math.round(n) + 0).toLocaleString('id-ID'); }
  var KELOMPOK = [['operasi', 'Kegiatan usaha'], ['investasi', 'Alat'], ['dana', 'Modal & pemilik'], ['selisih', 'Selisih']];
  function tabArus(l) {
    return KELOMPOK.map(function (k) { var d = l.arus.baris.filter(function (x) { return x.kelompok === k[0]; }); return d.length ? '<div class="kartu"><h2>' + k[1] + '</h2>' + d.map(function (x) { return barisUang(esc(x.nama), x.jumlah); }).join('') + barisUang('Jumlah', jml(d, function (x) { return x.jumlah; }), 'jumlah') + '</div>' : ''; }).join('') +
      '<div class="kartu"><h2>Saldo tiap tempat uang</h2><div class="geser"><table class="tabel rapat-angka"><thead><tr><th></th><th class="r">Awal</th><th class="r">Gerak</th><th class="r">Akhir</th></tr></thead><tbody>' + l.arus.akun.map(function (a) { return '<tr><td>' + AKUN[a.akun] + (a.sesuai ? '<div class="redup kecil">termasuk penyesuaian ' + rp(a.sesuai) + '</div>' : '') + '</td><td class="r angka">' + polos(a.awal) + '</td><td class="r angka">' + polos(a.gerak) + '</td><td class="r angka tebal">' + polos(a.akhir) + '</td></tr>'; }).join('') + '</tbody></table></div><p class="redup kecil" style="margin-bottom:0">Pindah uang antar tempat tidak dihitung sebagai masuk atau keluar. Tanda – berarti saldonya belum pernah diisi di menu Buku kas.</p></div>';
  }
  function isiNeraca(x) {
    return '<div class="kartu"><h2>Harta usaha</h2>' + Object.keys(AKUN).map(function (k) { return barisUang(AKUN[k], x.saldo[k] || 0); }).join('') + barisUang('Bon belum dibayar', x.piutang) + barisUang('Stok barang (harga beli)', x.persediaan) + (x.alat ? barisUang('Alat yang dibeli', x.alat) : '') + barisUang('Jumlah harta', x.aset, 'jumlah') + '</div><div class="kartu"><h2>Kewajiban</h2>' + barisUang('Utang ke toko', x.utangToko) + barisUang('Bisyaroh belum dibayar', x.bisyaroh) + barisUang('Hak pemilik titipan', x.titipan) + barisUang('Jumlah kewajiban', x.kewajiban, 'jumlah') + '</div><div class="kartu">' + barisUang('Modal usaha', x.modal, 'jumlah') + '<p class="redup kecil" style="margin-bottom:0">Harta dikurangi kewajiban.</p></div>';
  }
  function tabNeraca(l, n) {
    var b = n.bulan.filter(function (x) { return x.bulan === l.sampai.slice(0, 7) && l.sampai < hariIni(); })[0];
    return (b ? '<div class="redup kecil" style="margin:8px 4px">Posisi akhir ' + esc(l.label) + '.</div>' + isiNeraca(b) : '<div class="redup kecil" style="margin:8px 4px">Posisi saat ini, ' + tglTeks(n.kini.tanggal) + '.' + (l.sampai < hariIni() ? ' Posisi bulan lalu hanya ada bila server versi ini sudah berjalan waktu itu.' : '') + '</div>' + peringatan(n.kini.catatan) + isiNeraca(n.kini)) +
      (n.bulan.length ? '<div class="kartu"><h2>Modal akhir bulan</h2>' + n.bulan.slice(0, 12).map(function (x) { return barisUang(A.FMT.bulan.format(new Date(x.bulan + '-15T12:00:00+07:00')), x.modal); }).join('') + '</div>' : '');
  }

  /* ================= GRAFIK ================= */
  /* Batang bertumpuk per unit. Ketuk satu hari untuk melihat angkanya. */
  function ringkasUang(n) { return n >= 1e6 ? (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt' : n >= 1000 ? Math.round(n / 1000) + ' rb' : String(Math.round(n)); }
  var DERET = {};
  function grafikHari(deret, id) {
    var maks = Math.max.apply(null, deret.map(function (d) { return d.total; }).concat([1])), b = Math.pow(10, Math.floor(Math.log(maks) / Math.LN10)), atas = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10].map(function (x) { return x * b; }).filter(function (x) { return x >= maks; })[0], ada = Object.keys(UNIT).filter(function (u) { return deret.some(function (d) { return d.unit[u]; }); }); DERET[id] = deret;
    return '<div class="grafik" id="' + id + '"><div class="info angka" aria-live="polite"></div><div class="bidang"><span class="skala" style="bottom:100%">' + ringkasUang(atas) + '</span><span class="skala" style="bottom:50%">' + ringkasUang(atas / 2) + '</span>' + deret.map(function (d, n) {
      return '<button data-g="' + n + '" aria-label="' + tglTeks(d.tgl) + ' ' + rp(d.total) + '"><span class="tumpuk">' + Object.keys(UNIT).filter(function (u) { return d.unit[u] > 0; }).reverse().map(function (u) { return '<i class="w-' + u + '" style="height:' + d.unit[u] / atas * 100 + '%"></i>'; }).join('') + '</span></button>';
    }).join('') + '</div><div class="sumbu"><span>' + A.FMT.tglPendek.format(new Date(deret[0].tgl + 'T12:00:00+07:00')) + '</span><span>' + A.FMT.tglPendek.format(new Date(deret[deret.length - 1].tgl + 'T12:00:00+07:00')) + '</span></div>' + (ada.length > 1 ? '<div class="legenda">' + ada.map(function (u) { return '<span><i class="w-' + u + '"></i>' + UNIT[u] + '</span>'; }).join('') + '</div>' : '') + '</div>';
  }
  function pasangGrafik() {
    document.querySelectorAll('.grafik').forEach(function (g) {
      var d = DERET[g.id]; if (!d) return;
      var pilih = function (n) { var x = d[n]; g.querySelectorAll('[data-g]').forEach(function (b, i) { b.classList.toggle('dipilih', i === n); }); g.querySelector('.info').innerHTML = '<span>' + A.FMT.hariPendek.format(new Date(x.tgl + 'T12:00:00+07:00')) + '</span><b>' + rp(x.total) + '</b><small>' + Object.keys(UNIT).filter(function (u) { return x.unit[u]; }).map(function (u) { return UNIT[u] + ' ' + rp(x.unit[u]); }).join(' · ') + '</small>'; };
      g.querySelector('.bidang').onclick = function (e) { var b = e.target.closest('[data-g]'); if (b) pilih(Number(b.getAttribute('data-g'))); };
      g.querySelector('.bidang').onmouseover = function (e) { var b = e.target.closest('[data-g]'); if (b) pilih(Number(b.getAttribute('data-g'))); }; pilih(d.length - 1);
    });
  }

  /* ================= BERANDA ================= */
  function isiRingkas(r) {
    var u = Object.keys(UNIT), man = manajer();
    return '<div class="judul-bagian">Untung usaha</div><button class="kartu tombol-kartu" ' + act('keLap', function () { go('laporan', {}, { akar: true }); }) + '>' + ik3('grafik', 'sudut') + '<div class="redup kecil">Laba usaha bulan ini</div><div class="total-besar angka"' + (r.bulan.laba < 0 ? ' style="color:var(--merah)"' : '') + '>' + rp(r.bulan.laba) + '</div><div class="redup kecil">penjualan ' + rp(r.bulan.omzet) + ' · hari ini ' + (r.hari.laba < 0 ? 'rugi ' : 'untung ') + rp(Math.abs(r.hari.laba)) + '</div>' + batangUnit(u.map(function (k) { return { u: k, n: UNIT[k], v: r.bulan.unit[k].laba }; }), 'Laba per unit bulan ini') + (r.bulan.bersih === undefined ? '' : '<div style="margin-top:12px">' + barisUang('Laba bersih', r.bulan.bersih, 'jumlah') + '<div class="redup kecil">Laba usaha dikurangi biaya bersama seperti listrik dan internet. Belum dikurangi bisyaroh.</div></div>') + '</button>' +
      '<div class="kartu"><h2>Penjualan 14 hari</h2>' + grafikHari(r.deret, 'gBeranda') + '</div>' +
      (man && (r.dobel || r.belumGolong || r.tanpaModal || r.utang) ? '<div class="kartu rapat">' + (r.dobel ? A.itemMenu('rkD', 'awas', r.dobel + ' pengeluaran mungkin tercatat dua kali', 'Laba jadi terlalu kecil. Ketuk untuk memeriksa', function () { go('kas'); }) : '') + (r.belumGolong ? A.itemMenu('rkG', 'dompet', r.belumGolong + ' uang keluar belum digolongkan', 'Supaya laba per unit tepat', function () { go('kas'); }) : '') + (r.tanpaModal ? A.itemMenu('rkM', 'label', r.tanpaModal + ' barang tanpa harga beli', 'Sudah terjual, jadi labanya terlalu besar', function () { go('lengkapi'); }) : '') + (r.utang ? A.itemMenu('rkU', 'buku', 'Utang ke toko ' + rp(r.utang), 'Ketuk untuk membayar', function () { go('belanja', {}, { akar: true }); }) : '') + '</div>' : '');
  }
  A.kartuRingkas = function () { var r = S.data.ringkas; return '<div id="ringkas">' + (r ? isiRingkas(r) : A.onlineSekarang() ? '<div class="kartu"><div class="muat" style="min-height:90px"><div class="putar"></div></div></div>' : '') + '</div>'; };
  A.muatRingkas = function () {
    pasangGrafik(); kirimTunda(); jalankanDraf();
    var untuk = saya(); A.apiU('ringkasan').then(function (r) { if (untuk !== saya()) return; S.data.ringkas = r; var w = el('ringkas'); if (w && S.layar === 'mBeranda') { w.innerHTML = isiRingkas(r); pasangGrafik(); } }, function () { var w = el('ringkas'); if (w && !S.data.ringkas) w.innerHTML = ''; });
  };
  A.menuUang = function () { var m = A.itemMenu; return (manajer() ? '' : m('uBelanja', 'belanja', 'Belanja', 'Nota belanja dan utang toko', function () { go('belanja'); })) + m('uKas', 'tunai', 'Buku kas', 'Saldo semua uang, pengeluaran, pinjaman, titipan', function () { go('kas'); }); };

  /* ================= BACA NOTA DENGAN AI: PENGATURAN ================= */
  LAYAR.aiAtur = function () {
    return A.apiU('aiStatus').then(function (s) {
      S.data.ai = s;
      return {
        judul: 'Baca nota dengan AI', kembali: true,
        html: '<div class="kartu baris"><div class="ikon-bulat">' + ik3('kamera') + '</div><div style="flex:1"><div class="tebal">' + (s.ada ? 'Aktif' : 'Belum aktif') + '</div><div class="redup kecil">' + (s.ada ? 'Kunci berakhiran ' + esc(s.akhir) : 'Butuh kunci gratis dari Google') + '</div></div>' + (s.ada ? '<span class="label">Siap</span>' : '') + '</div>' +
          '<div class="kartu"><h2>' + (s.ada ? 'Ganti kunci' : 'Cara memasang') + '</h2><ol class="langkah-ai"><li>Buka <a class="tautan" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> dengan akun Google BINAWA.</li><li>Ketuk <b>Create API key</b>, lalu salin kuncinya. Jangan aktifkan penagihan (billing), supaya tetap gratis.</li><li>Tempel di bawah ini.</li></ol><div class="medan"><label>Kunci API</label><input class="input" id="aK" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Tempel di sini"></div><button class="tombol penuh" id="aS">' + ik('cek') + 'Simpan dan coba</button>' + (s.ada ? '<button class="tombol garis penuh" id="aH" style="margin-top:8px;color:var(--merah)">Matikan AI</button>' : '') + '</div>' +
          '<div class="kartu kecil"><div class="tebal">Yang perlu diketahui</div><p class="redup" style="margin-bottom:0">Kunci disimpan di server, tidak di HP. Yang dikirim ke Google hanya foto nota dan daftar nama barang, tanpa harga beli dan tanpa data pembeli. Pada paket gratis, Google boleh memakai kiriman itu untuk mengembangkan layanannya, jadi jangan memfoto nota yang memuat nomor rekening atau data pribadi. Jatah gratis terbatas per hari; bila habis, catat manual.</p></div>',
        setelah: function () {
          var kirim = function (k, b) { b.disabled = true; A.apiU('aiKunci', { kunci: k }).then(function (x) { S.data.ai = x; toast(x.ada ? 'AI siap dipakai.' : 'AI dimatikan.'); A.render(); }).catch(function (e) { b.disabled = false; galat(e); }); };
          el('aS').onclick = function () { var k = el('aK').value.trim(); if (k.length < 20) return toast('Tempel kuncinya dulu.', true); kirim(k, this); }; if (el('aH')) el('aH').onclick = function () { kirim('', this); };
        }
      };
    });
  };

  /* ================= DIBAGIKAN DARI WHATSAPP ================= */
  A.terimaBagikan = function () {
    if (!/[?&]bagikan=1/.test(location.search) || !window.caches) return Promise.resolve();
    history.replaceState(history.state, '', location.pathname);
    return caches.open('binawa-bagikan').then(function (c) {
      return c.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return c.match(k).then(function (r) { return /teks$/.test(k.url) ? r.text() : r.blob(); }); })).then(function (isi) { return caches.delete('binawa-bagikan').then(function () { return isi; }); }); });
    }).then(function (isi) {
      var foto = isi.filter(function (x) { return typeof x !== 'string'; }), teks = isi.filter(function (x) { return typeof x === 'string'; })[0] || '';
      if (!foto.length && !teks) return; if (!manajer() || S.perangkat) return toast('Nota hanya bisa dicatat oleh manajer. Masuk sebagai manajer, lalu bagikan lagi.', true);
      if (foto.length) return tambahFoto(foto).then(function (d) { if (d) go('belanjaIsi', { id: d.id }); }).catch(galat);
      catatCepat(teks.slice(0, 200));
    });
  };

  /* ================= EKSPOR ================= */
  function namaFile(l) { return 'laporan-binawa-' + l.dari + (l.dari === l.sampai ? '' : '_' + l.sampai); }
  function judulPeriode(l) { return l.dari === l.sampai ? tglTeks(l.dari) : tglTeks(l.dari) + ' sampai ' + tglTeks(l.sampai); }
  function kirimWa(l) {
    var t = Buku.teksRingkasan(l, judulPeriode(l));
    lembar('<h3>Ringkasan untuk WhatsApp</h3><pre class="teks-wa">' + esc(t) + '</pre><button class="tombol penuh" id="wK">' + ik('kirim') + (A.setel().waLaporan ? 'Kirim ke ' + esc(A.setel().waLaporan) : 'Kirim lewat WhatsApp') + '</button><button class="tombol kedua penuh" style="margin-top:8px" id="wS">' + ik('salin') + 'Salin teks</button>' + (manajer() && !A.setel().waLaporan ? '<p class="redup kecil">Supaya langsung terbuka ke satu nomor, isi Nomor WhatsApp laporan di Lainnya, Pengaturan, Aturan & struk.</p>' : ''), function (x) { x.querySelector('#wK').onclick = function () { K.bukaWa(A.setel().waLaporan || '', t); }; x.querySelector('#wS').onclick = function () { K.salin(t); }; });
  }
  function tabelLaba(l) {
    var u = Object.keys(UNIT), b = l.laba, kat = {}, r; u.forEach(function (k) { Object.keys(b.unit[k].rincian).forEach(function (x) { kat[x] = 1; }); });
    var baris = function (n, f, tebal) { var v = u.map(function (k) { return f(b.unit[k]); }); return { n: n, v: v.concat(jml(v, function (x) { return x; })), tebal: tebal }; };
    r = [baris('Penjualan', function (x) { return x.omzet; }), baris('Modal barang / belanja bahan', function (x) { return -x.hpp; }), baris('Rusak, hilang, selisih hitung', function (x) { return -x.susut; }), baris('Laba kotor', function (x) { return x.kotor; }, 1), baris('Pemasukan lain', function (x) { return x.lain; })].concat(Object.keys(kat).map(function (k) { return baris('Biaya ' + k, function (x) { return -(x.rincian[k] || 0); }); }), [baris('Laba usaha', function (x) { return x.laba; }, 1)]);
    var total = function (n, v, t) { return { n: n, v: ['', '', '', '', v], tebal: t }; }; Object.keys(b.bersama).forEach(function (k) { r.push(total('Biaya bersama ' + k, -b.bersama[k])); }); if (b.lainBersama) r.push(total('Pemasukan lain bersama', b.lainBersama)); if (b.selisihLaci) r.push(total('Selisih uang laci', b.selisihLaci)); r.push(total('Laba bersih', b.bersih, 1)); r.push(total('Bisyaroh pegawai dan manajer' + (b.adaBisyaroh ? '' : ' (belum disimpan)'), -b.bisyaroh)); r.push(total('Laba akhir', b.akhir, 1));
    return r;
  }
  function neracaUntuk(l, n) { var b = n.bulan.filter(function (x) { return x.bulan === l.sampai.slice(0, 7) && l.sampai < hariIni(); })[0]; return b || n.kini; }
  function barisNeraca(x) { return [['HARTA'], ].concat(Object.keys(AKUN).map(function (k) { return [AKUN[k], x.saldo[k] || 0]; }), [['Bon belum dibayar', x.piutang], ['Stok barang', x.persediaan], ['Alat', x.alat], ['Jumlah harta', x.aset, 1], ['KEWAJIBAN'], ['Utang ke toko', x.utangToko], ['Bisyaroh belum dibayar', x.bisyaroh], ['Hak pemilik titipan', x.titipan], ['Jumlah kewajiban', x.kewajiban, 1], ['Modal usaha', x.modal, 1]]); }
  function cetak(l, n) {
    var tab = function (kepala, isi) { return '<table><thead><tr>' + kepala.map(function (k, i) { return '<th' + (i ? ' class="r"' : '') + '>' + k + '</th>'; }).join('') + '</tr></thead><tbody>' + isi.join('') + '</tbody></table>'; }, tr = function (n, v, t) { return '<tr' + (t ? ' class="t"' : '') + '><td>' + esc(n) + '</td>' + v.map(function (x) { return '<td class="r">' + (x === '' ? '' : typeof x === 'number' ? polos(x) : esc(x)) + '</td>'; }).join('') + '</tr>'; };
    var nr = neracaUntuk(l, n), w = document.createElement('div'); w.id = 'cetak';
    w.innerHTML = '<h1>Laporan Keuangan ' + esc(l.usaha) + '</h1><p>' + judulPeriode(l) + '. Dibuat ' + A.fmtTgl(l.dibuat) + ' ' + A.fmtJam(l.dibuat) + '. Angka dalam rupiah.</p><h2>Laba-rugi</h2>' + tab([''].concat(Object.keys(UNIT).map(function (k) { return UNIT[k]; }), ['Jumlah']), tabelLaba(l).map(function (x) { return tr(x.n, x.v, x.tebal); })) + (l.laba.peringatan.length ? '<p class="c">Catatan: ' + l.laba.peringatan.map(esc).join(' ') + '</p>' : '') +
      '<h2>Arus kas</h2>' + tab(['', 'Jumlah'], KELOMPOK.reduce(function (h, k) { var d = l.arus.baris.filter(function (x) { return x.kelompok === k[0]; }); return d.length ? h.concat(d.map(function (x) { return tr(x.nama, [x.jumlah]); }), [tr('Jumlah ' + k[1].toLowerCase(), [jml(d, function (x) { return x.jumlah; })], 1)]) : h; }, [])) + tab(['Tempat uang', 'Saldo awal', 'Gerak', 'Saldo akhir'], l.arus.akun.map(function (a) { return tr(AKUN[a.akun], [a.awal === null ? '–' : a.awal, a.gerak + a.sesuai, a.akhir === null ? '–' : a.akhir]); })) +
      '<h2>Neraca per ' + tglTeks(nr.tanggal) + '</h2>' + tab(['', 'Jumlah'], barisNeraca(nr).map(function (x) { return x.length === 1 ? tr(x[0], [''], 1) : tr(x[0], [x[1]], x[2]); })) + '<h2>Penjualan terlaris</h2>' + tab(['Nama', 'Terjual', 'Nilai'], l.jual.laris.slice(0, 20).map(function (x) { return tr(x.nama, [x.jumlah, x.nilai]); }));
    var lama = el('cetak'); if (lama) lama.remove(); document.body.appendChild(w); var judul = document.title; document.title = namaFile(l); toast('Pilih "Simpan sebagai PDF" di layar cetak.');
    setTimeout(function () { window.print(); document.title = judul; }, 250);
  }
  function ekspor(l, n) {
    var nr = neracaUntuk(l, n), jd = function (t) { return [[{ v: t, g: 1 }], [judulPeriode(l)], []]; }, kepala = function (a) { return a.map(function (x) { return { v: x, g: 2 }; }); }, T = function (v, t) { return t ? { v: v, g: 3 } : v; };
    Promise.all([A.apiU('belanjaDaftar', { dari: l.dari, sampai: l.sampai }), A.apiU('kasData', { dari: l.dari, sampai: l.sampai }), A.apiU('laporanStok', { dari: l.dari, sampai: l.sampai })]).then(function (h) {
      var st = h[2], hari = Object.keys(l.laba.perHari).sort(), u = Object.keys(UNIT), lembarX = [
        { nama: 'Laba-Rugi', lebar: [34, 15, 15, 15, 15, 16], baris: jd('Laba-Rugi ' + l.usaha).concat([kepala([''].concat(u.map(function (k) { return UNIT[k]; }), ['Jumlah']))], tabelLaba(l).map(function (x) { return [T(x.n, x.tebal)].concat(x.v.map(function (v) { return T(v, x.tebal); })); }), l.laba.peringatan.length ? [[], ['Catatan: ' + l.laba.peringatan.join(' ')]] : []) },
        { nama: 'Arus Kas', lebar: [36, 16, 16, 16, 16], baris: jd('Arus Kas').concat(KELOMPOK.reduce(function (r, k) { var d = l.arus.baris.filter(function (x) { return x.kelompok === k[0]; }); return d.length ? r.concat([kepala([k[1], 'Jumlah'])], d.map(function (x) { return [x.nama, x.jumlah]; }), [[T('Jumlah', 1), T(jml(d, function (x) { return x.jumlah; }), 1)], []]) : r; }, []), [kepala(['Tempat uang', 'Saldo awal', 'Gerak', 'Penyesuaian', 'Saldo akhir'])], l.arus.akun.map(function (a) { return [AKUN[a.akun], a.awal === null ? '' : a.awal, a.gerak, a.sesuai, a.akhir === null ? '' : a.akhir]; })) },
        { nama: 'Neraca', lebar: [36, 18], baris: [[{ v: 'Neraca per ' + tglTeks(nr.tanggal), g: 1 }], []].concat(barisNeraca(nr).map(function (x) { return x.length === 1 ? kepala([x[0], '']) : [T(x[0], x[2]), T(x[1], x[2])]; })) },
        { nama: 'Penjualan Harian', lebar: [16, 14, 14, 14, 14, 16], baris: jd('Penjualan per Hari').concat([kepala(['Tanggal'].concat(u.map(function (k) { return UNIT[k]; }), ['Jumlah']))], hari.map(function (t) { var x = l.laba.perHari[t]; return [t].concat(u.map(function (k) { return x[k] || 0; }), [jml(u, function (k) { return x[k]; })]); })) },
        { nama: 'Terlaris', lebar: [40, 12, 12, 16], baris: jd('Barang & Layanan Terlaris').concat([kepala(['Nama', 'Unit', 'Terjual', 'Nilai'])], l.jual.laris.map(function (x) { return [x.nama, UNIT[x.unit] || x.unit, x.jumlah, x.nilai]; })) },
        { nama: 'Stok', lebar: [10, 40, 12, 20, 10, 10, 13, 13, 15], baris: [[{ v: 'Stok per ' + tglTeks(hariIni()), g: 1 }], []].concat([kepala(['Kode', 'Nama', 'Unit', 'Kategori', 'Stok', 'Batas', 'Harga beli', 'Harga jual', 'Nilai'])], st.barang.map(function (x) { return [x.kode, x.nama, UNIT[x.unit] || x.unit, x.kategori, x.stok === null ? 'belum dihitung' : x.stok, x.min, x.titipan ? 'titipan' : x.hargaBeli === null ? 'kosong' : x.hargaBeli, x.hargaJual, x.nilai]; }), [[T('Jumlah', 1), T('', 1), T('', 1), T('', 1), T('', 1), T('', 1), T('', 1), T('', 1), T(st.total, 1)], [], [{ v: 'Rusak, hilang, dipakai, selisih hitung', g: 1 }], [judulPeriode(l)]], [kepala(['', 'Nama', 'Unit', 'Sebab', 'Jumlah', 'Nilai'])], st.rugi.map(function (x) { return ['', x.nama, UNIT[x.unit] || x.unit, JENIS_RUGI[x.jenis], x.jumlah, Math.round(x.nilai)]; })) },
        { nama: 'Belanja', lebar: [13, 30, 16, 22, 14, 14], baris: jd('Belanja').concat([kepala(['Tanggal', 'Toko', 'Total', 'Dibayar dari', 'Status', 'Dicatat'])], h[0].belanja.map(function (b) { return [b.tanggal, b.toko, b.total, b.lunasPada ? AKUN[b.lunasAkun] : 'Belum dibayar', b.status, b.oleh]; })) },
        { nama: 'Kas & Biaya', lebar: [13, 20, 34, 14, 20, 20, 16, 12], baris: jd('Catatan Kas & Biaya').concat([kepala(['Tanggal', 'Jenis', 'Keterangan', 'Unit', 'Kategori', 'Tempat uang', 'Jumlah', 'Status'])], h[1].catatan.map(function (k) { return [k.tanggal, Buku.JENIS_KAS[k.jenis], k.keterangan, UNIT_B[k.unit] || '', k.kategori, AKUN[k.akun] || '', k.jumlah, k.status]; })) }];
      K.unduh(buatXlsx(lembarX), namaFile(l) + '.xlsx'); toast('Laporan Excel diunduh.');
    }).catch(galat);
  }
  /* Berkas .xlsx = beberapa XML di dalam zip. Ditulis tanpa kompresi, jadi tidak butuh pustaka tambahan. */
  function buatXlsx(lembarX) {
    var X = function (s) { return String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }, kol = function (n) { return String.fromCharCode(65 + n); }, H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', f = [];
    f.push(['[Content_Types].xml', H + '<Types xmlns="' + NS + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + lembarX.map(function (_, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>']);
    f.push(['_rels/.rels', H + '<Relationships xmlns="' + NS + 'package/2006/relationships"><Relationship Id="rId1" Type="' + NS + 'officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>']);
    f.push(['xl/workbook.xml', H + '<workbook xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + NS + 'officeDocument/2006/relationships"><sheets>' + lembarX.map(function (l, i) { return '<sheet name="' + X(l.nama) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>']);
    f.push(['xl/_rels/workbook.xml.rels', H + '<Relationships xmlns="' + NS + 'package/2006/relationships">' + lembarX.map(function (_, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="' + NS + 'officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '<Relationship Id="rId' + (lembarX.length + 1) + '" Type="' + NS + 'officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>']);
    /* gaya: 0 biasa, 1 judul, 2 kepala tabel, 3 jumlah (tebal), 4 angka, 5 angka tebal */
    f.push(['xl/styles.xml', H + '<styleSheet xmlns="' + NS + 'spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0;[Red]-#,##0"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF166534"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF166534"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="6"><xf/><xf fontId="1" applyFont="1"/><xf fontId="2" fillId="2" applyFont="1" applyFill="1"/><xf fontId="3" fillId="3" applyFont="1" applyFill="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="164" fontId="3" fillId="3" applyNumberFormat="1" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>']);
    lembarX.forEach(function (l, i) {
      f.push(['xl/worksheets/sheet' + (i + 1) + '.xml', H + '<worksheet xmlns="' + NS + 'spreadsheetml/2006/main"><cols>' + l.lebar.map(function (w, n) { return '<col min="' + (n + 1) + '" max="' + (n + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols><sheetData>' + l.baris.map(function (b, r) {
        return '<row r="' + (r + 1) + '">' + b.map(function (c, n) { var o = c && typeof c === 'object' ? c : { v: c, g: 0 }, a = kol(n) + (r + 1); if (o.v === '' || o.v === null || o.v === undefined) return o.g ? '<c r="' + a + '" s="' + o.g + '"/>' : ''; return typeof o.v === 'number' ? '<c r="' + a + '" s="' + (o.g === 3 ? 5 : 4) + '"><v>' + Math.round(o.v * 100) / 100 + '</v></c>' : '<c r="' + a + '" s="' + o.g + '" t="inlineStr"><is><t xml:space="preserve">' + X(o.v) + '</t></is></c>'; }).join('') + '</row>';
      }).join('') + '</sheetData></worksheet>']);
    });
    return new Blob([zip(f)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function zip(berkas) {
    var tabel = [], enc = new TextEncoder(), bagian = [], pusat = [], pos = 0, n, k; for (n = 0; n < 256; n++) { var c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; tabel[n] = c >>> 0; }
    function crc(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = tabel[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
    function kepala(ukuran, isi) { var v = new DataView(new ArrayBuffer(ukuran)), p = 0; isi.forEach(function (x) { if (x[0] === 4) v.setUint32(p, x[1], true); else v.setUint16(p, x[1], true); p += x[0]; }); return new Uint8Array(v.buffer); }
    berkas.forEach(function (f) {
      var nama = enc.encode(f[0]), isi = enc.encode(f[1]), c = crc(isi), sama = [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 33], [4, c], [4, isi.length], [4, isi.length], [2, nama.length], [2, 0]];
      bagian.push(kepala(30, [[4, 0x04034b50]].concat(sama)), nama, isi); pusat.push(kepala(46, [[4, 0x02014b50], [2, 20]].concat(sama, [[2, 0], [2, 0], [2, 0], [4, 0], [4, pos]])), nama); pos += 30 + nama.length + isi.length;
    });
    var besar = pusat.reduce(function (s, x) { return s + x.length; }, 0), semua = bagian.concat(pusat, [kepala(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, berkas.length], [2, berkas.length], [4, besar], [4, pos], [2, 0]])]), hasil = new Uint8Array(semua.reduce(function (s, x) { return s + x.length; }, 0)), p = 0;
    semua.forEach(function (x) { hasil.set(x, p); p += x.length; }); return hasil;
  }

  /* ================= LABA OTOMATIS UNTUK BISYAROH ================= */
  A.labaBulan = function (r) { var d = Core.tglKey(r[0]), s = Core.tglKey(new Date(r[1].getTime() - 1)); if (d > hariIni()) return Promise.resolve(null); return A.apiU('laporan', { dari: d, sampai: s }).then(function (l) { return l.laba; }, function () { return null; }); };
}
