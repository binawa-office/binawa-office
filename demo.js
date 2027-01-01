/* =====================================================================
 * BINAWA OFFICE — MODE DEMO
 * Dipakai bila API_URL di config.js kosong. Server tiruan berjalan di HP,
 * memakai logika yang sama (core.js), dan menyimpan data di browser.
 * PIN demo: pegawai 111111 · manajer 246810 · pengawas 135790
 * ===================================================================== */
var Demo = (function () {
  'use strict';
  var KUNCI = 'bo_demo_db_v4';
  var data;

  function simpan() {
    try { localStorage.setItem(KUNCI, JSON.stringify(data)); }
    catch (e) { /* penyimpanan penuh: buang foto lama */
      (data.tabel.Absensi || []).forEach(function (a) { a.fotoMasuk = ''; a.fotoPulang = ''; });
      data.foto = {};
      try { localStorage.setItem(KUNCI, JSON.stringify(data)); } catch (e2) { /* biarkan */ }
    }
  }
  function uid() { return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  /* Contoh barang: [kode, barcode, nama, unit, kategori, satuan, harga jual]. Harga beli dan stoknya karangan. */
  var CONTOH_BARANG = [
    ["MRT0093","","YOGURT PAKSI ALL VAR","MART","Minuman","Pcs",1500],
    ["ATK0001","8998838360781","HI TECH - H HITAM","MART","Alat Tulis","Pcs",5000],
    ["MRT0232","8993200668908","CIMORY YOGURT STIK ORI","MART","Minuman","Pcs",3000],
    ["MRT0233","8993200669462","CIMORY YOGURT STIK BROWN S","MART","Minuman","Pcs",3000],
    ["MRT0218","8993200668922","CIMORY YOUGURT STIK BLUEB","MART","Minuman","Pcs",3000],
    ["MRT0241","8996001354124","BENG BENG","MART","Jajanan","Pcs",3000],
    ["MRT0275","8996001317020","BETTER WAFER","MART","Jajanan","Pcs",2500],
    ["MRT0204","8998866202725","MILKU COKLAT","MART","Minuman","Pcs",4000],
    ["MRT0070","8992772911016","SOFFEL KOREAN SUMMER","MART","Mandi & Cuci","Pcs",500],
    ["MRT0203","8998866202732","MILKU STROBERI","MART","Minuman","Pcs",4000],
    ["MRT0219","8993200669363","CIMORY YOUGURT STIK MANGG","MART","Minuman","Pcs",3000],
    ["MRT0284","8996001375372","CHOKI CHOKI","MART","Jajanan","Pcs",1500],
    ["ATK0202","","KERTAS FOLIO (3 LEMBAR)","MART","Kertas","Pcs",1000],
    ["ATK0002","8998838360798","HI TECH - H BIRU","MART","Alat Tulis","Pcs",5000],
    ["MRT0290","8994464330136","KHQ 600ML","MART","Minuman","Pcs",3000],
    ["MRT0263","8993175531719","SIIP JAGUNG","MART","Jajanan","Pcs",500],
    ["MRT0272","7622300335809","OREO SOFT CAKE COKLAT","MART","Jajanan","Pcs",2500],
    ["MRT0071","8992772311014","SOFFEL JERUK","MART","Mandi & Cuci","Pcs",500],
    ["MRT0206","8996001600849","NIPIS MADU","MART","Minuman","Pcs",6000],
    ["MRT0268","8993200668939","CIMORY YOGURT STICK PEACH","MART","Minuman","Pcs",3000],
    ["MRT0273","8992775311608","CHOCOLATOS COKLAT","MART","Jajanan","Pcs",500],
    ["MRT0262","8993175531696","SIIP COKLAT","MART","Jajanan","Pcs",500],
    ["MRT0231","8993200345717","KANZLER S HOT","MART","Makanan Beku & Sosis","Pcs",9000],
    ["MRT0274","8992775311479","CHOCOLATOS DARK COKLAT","MART","Jajanan","Pcs",1000],
    ["MRT0295","8992775311776","DILAN WAFFLE COKLAT","MART","Jajanan","Pcs",2500],
    ["MRT0264","8993175531702","SIIP KEJU","MART","Jajanan","Pcs",500],
    ["MRT0265","8886013700104","ENAAK ORI","MART","Jajanan","Pcs",1500],
    ["MRT0260","8993175535885","NABATI WAFER COKLAT","MART","Jajanan","Pcs",2500],
    ["MRT0215","8998866203104","SEDAP LAKSA","MART","Mie & Bubur","Pcs",3600],
    ["MRT0258","089686605037","JETZ COKLAT","MART","Jajanan","Pcs",2000],
    ["MRT0259","8993172995477","SIMBA CHOCOCIPS COKLAT","MART","Jajanan","Pcs",3000],
    ["MRT0261","8993175535878","NABATI WAFER KEJU","MART","Jajanan","Pcs",2500],
    ["MRT0271","7622300405588","KEJUCAKE","MART","Jajanan","Pcs",2500],
    ["MRT0046","089686910704","INDOMIE RENDANG","MART","Mie & Bubur","Pcs",3600],
    ["MRT0270","8996001302255","ROMA SARI GANDUM ORI","MART","Jajanan","Pcs",2500],
    ["MRT0020","8991818080112","SAMBAL TRASI U","MART","Bumbu","Pcs",2000],
    ["MRT0047","089686043204","INDOMIE ACEH","MART","Mie & Bubur","Pcs",3600],
    ["MRT0226","8995227500247","CAP KAKI TIGA KLG ORI","MART","Minuman","Pcs",6500],
    ["MRT0083","8996001401286","GENTLE GEN BIRU 80G","MART","Mandi & Cuci","Pcs",1000],
    ["MART92","","KALPA WAFER KCL","MART","Jajanan","Pcs",1000],
    ["MRT0293","8992775311981","CHOCOLATOS 1000","MART","Jajanan","Pcs",1000],
    ["MRT0267","089686010718","INDOMIE GORENG CABE IJO","MART","Mie & Bubur","Pcs",3500],
    ["ATK0201","","MATERAI","MART","Alat Tulis","Pcs",12000],
    ["MRT0029","8995899250150","BONCABE LV 30","MART","Bumbu","Pcs",1500],
    ["MRT0061","8992775913000","CHOCOLATOS COKLAT SACH","MART","Minuman","Pcs",2500],
    ["MRT0294","089686737011","JETZ CROISSANT","MART","Jajanan","Pcs",2000],
    ["MRT0018","8991818801519","SAMBAL GEPREK U","MART","Bumbu","Pcs",2000],
    ["MRT0216","089686043433","INDOMIE GEPREK","MART","Mie & Bubur","Pcs",3600],
    ["MRT0240","8997035601017","POCARI ION WATER 350ML","MART","Minuman","Pcs",6500],
    ["MRT0205","8998866201841","GOLDA LATTE","MART","Minuman","Pcs",4000],
    ["MRT0060","8991002143050","GOODDAY LATTE BTRSC SACH","MART","Minuman","Pcs",2000],
    ["MRT0214","8998866626842","SEDAP KUAH AYM JERIT","MART","Mie & Bubur","Pcs",3500],
    ["MRT0253","8992753102006","FRISEN F COKLAT SACH","MART","Minuman","Pcs",2000],
    ["MRT0291","8994464330129","KHQ 330ML","MART","Minuman","Pcs",2000],
    ["MRT0075","8991038110354","SELECTION KAPAS 35G","MART","Pembalut & Tisu","Pcs",6500],
    ["MRT0209","8993351132709","REALGOOD COKLAT","MART","Minuman","Pcs",4000],
    ["MRT0298","6953571244493","BOLPOIN JELL APPLE","MART","Alat Tulis","Pcs",2500],
    ["MRT0084","8999999611743","RINSO PARFUM 40G","MART","Mandi & Cuci","Pcs",1000],
    ["MRT0250","8992753031894","FRISEN F KENTAL MANIS SACH","MART","Minuman","Pcs",2000],
    ["MRT0076","8999999706081","PEPSODENT P GIGI 72G","MART","Mandi & Cuci","Pcs",5500],
    ["MRT0221","4902430566988","H&S CLEAN ACTIV","MART","Mandi & Cuci","Pcs",1500],
    ["MRT0243","8998866203258","SEDAAP CUP BASO BLEDUK","MART","Mie & Bubur","Pcs",5500],
    ["MRT0266","8994834005619","ENAAK SPICIY","MART","Jajanan","Pcs",1500],
    ["ATK0078","8991389220016","BUKU TULIS ISI 38","MART","Kertas","Pcs",3500],
    ["MRT0052","8998866203401","SEDAAP SOTO","MART","Mie & Bubur","Pcs",3500],
    ["MRT0301","8993200000036","KANZLER SOSIS TOMYUM","MART","Makanan Beku & Sosis","Pcs",9000],
    ["MRT0300","8993200000005","KANZLER BAKSO GOCHUJANG","MART","Makanan Beku & Sosis","Pcs",9000],
    ["MRT0017","8997225860002","SAMBAL RAWIT U","MART","Bumbu","Pcs",2000],
    ["MRT0058","8991002113886","GOODDAY FRZ COOKIES N C SACH","MART","Minuman","Pcs",3000],
    ["MRT0229","8995227500278","CAP KAKI TIGA KLG LECI","MART","Minuman","Pcs",6500],
    ["MRC900","","SERAGAM BATIK M","MERCH","MERCH","Pcs",95000],
    ["MRC901","","PECI BINAWA","MERCH","MERCH","Pcs",35000],
    ["MRC902","","TOTEBAG BINAWA","MERCH","MERCH","Pcs",30000],
    ["ATK0059","","KERTAS COVER","PRINT","Bahan Printing","Lembar",0],
    ["ATK0060","","MIKA COVER IJO","PRINT","Bahan Printing","Lembar",0],
    ["ATK0061","","MIKA COVER IJO MUDA","PRINT","Bahan Printing","Lembar",0],
    ["ATK0062","","MIKA COVER BIRU","PRINT","Bahan Printing","Lembar",0],
    ["ATK0063","","MIKA COVER BIRU MUDA","PRINT","Bahan Printing","Lembar",0],
    ["ATK0064","","MIKA COVER MERAH","PRINT","Bahan Printing","Lembar",0],
    ["ATK0065","","MIKA COVER OREN","PRINT","Bahan Printing","Lembar",0],
    ["ATK0066","","MIKA COVER PUTIH","PRINT","Bahan Printing","Lembar",0]
  ];

  /* Mode demo tidak menghubungi AI: jawabannya selalu nota contoh ini */
  var NOTA_DEMO = { terbaca: true, toko: 'Grosir Contoh', tanggal: '', total: 166000, potongan: 0, jumlahBaris: 5, jumlahPcs: 0, caraBayar: 'tunai', catatan: 'Mode demo: isi nota ini contoh, bukan hasil membaca foto Anda.', baris: [
    { nama: 'INDOMIE GEPREK', jumlah: 1, satuan: 'DUS', harga: 118000, subtotal: 118000, kode: 'MRT0216', isi: 40, jenis: 'stok', unit: 'MART' }, { nama: 'GOLDA LATTE', jumlah: 6, satuan: 'PCS', harga: 3000, subtotal: 18000, kode: '', isi: 1, jenis: 'stok', unit: 'MART' },
    { nama: 'KERIPIK PEDAS 10RB', jumlah: 1, satuan: 'RTG', harga: 8000, subtotal: 8000, kode: '', isi: 10, jenis: 'stok', unit: 'MART' }, { nama: 'SOSIS BAKAR JUMBO', jumlah: 1, satuan: 'PAK', harga: 17000, subtotal: 17000, kode: '', isi: 1, jenis: 'bahan', unit: 'BAKAR' }, { nama: 'PLASTIK KRESEK', jumlah: 1, satuan: 'PAK', harga: 5000, subtotal: 5000, kode: '', isi: 1, jenis: 'biaya', unit: 'BERSAMA', kategori: 'Kemasan' }] };

  function benih() {
    var salt = 'demo-garam';
    data = { tabel: {}, props: {}, foto: {}, gagal: {}, salt: salt, secret: 'demo-rahasia' };
    data.props.PIN_manajer = Core.hashPin(salt, 'manajer', '246810');
    data.props.PIN_pengawas = Core.hashPin(salt, 'pengawas', '135790');
    var t = data.tabel, now = new Date();
    t.Pengguna = [
      { id: 'mgr1', nama: 'Manajer A', peran: 'manajer', unit: '', pinHash: Core.hashPin(salt, 'mgr1', '246810'), aktif: true },
      { id: 'mgr2', nama: 'Manajer B', peran: 'manajer', unit: '', pinHash: Core.hashPin(salt, 'mgr2', '246810'), aktif: true },
      { id: 'pgw1', nama: 'Pengawas', peran: 'pengawas', unit: '', pinHash: '', aktif: true }
    ];
    var pegawai = [['p1', 'Ahmad', 'MP'], ['p2', 'Fatimah', 'MP'], ['p3', 'Zahra', 'MP'], ['p4', 'Rizki', 'MP,BK'],
      ['p5', 'Hasan', 'BK'], ['p6', 'Aisyah', 'BK'], ['p7', 'Salma', 'MP']];
    pegawai.forEach(function (p) {
      t.Pengguna.push({ id: p[0], nama: p[1], peran: 'pegawai', unit: p[2], pinHash: Core.hashPin(salt, p[0], '111111'), aktif: true });
    });
    t.Jadwal = Core.JADWAL_AWAL.slice();
    t.Pengaturan = Object.keys(Core.PENGATURAN_AWAL).map(function (k) { return { kunci: k, nilai: Core.PENGATURAN_AWAL[k] }; });
    t.Absensi = []; t.Perangkat = []; t.Bisyaroh = []; t.BisyarohRincian = []; t.Log = [];
    /* Riwayat absensi contoh 40 hari terakhir */
    var acak = 7;
    function rnd() { acak = (acak * 9301 + 49297) % 233280; return acak / 233280; }
    for (var hari = 40; hari >= 1; hari--) {
      var tgl = new Date(now.getTime() - hari * 86400000);
      Core.shiftHari(Core.JADWAL_AWAL, Core.lokal(tgl).hari).forEach(function (s) {
        pegawai.forEach(function (p) {
          if (rnd() > 0.3) return;
          var units = p[2].split(',');
          var telat = rnd() < 0.2 ? Math.round(rnd() * 25) + 11 : Math.round(rnd() * 8);
          var masuk = Core.dariLokal(tgl, s.buka - 5 + telat);
          var lupa = rnd() < 0.06;
          var pulang = lupa ? Core.dariLokal(tgl, s.tutup) : Core.dariLokal(tgl, s.tutup - Math.round(rnd() * 10));
          t.Absensi.push({
            id: uid() + hari, userId: p[0], nama: p[1], unit: units[Math.floor(rnd() * units.length)],
            masuk: masuk.toISOString(), pulang: pulang.toISOString(), menit: Core.selisihMenit(masuk, pulang),
            telatMenit: Core.hitungTelat(Core.JADWAL_AWAL, masuk, 10), otomatis: lupa, status: 'aktif',
            latMasuk: '', lngMasuk: '', fotoMasuk: '', latPulang: '', lngPulang: '', fotoPulang: '',
            perangkat: 'demo', catatan: '', dikoreksiOleh: '', alasanKoreksi: '', diubah: pulang.toISOString()
          });
        });
      });
    }
    benihKasir(now, rnd); benihBuku(now);
    simpan();
  }

  /* Belanja dan pengeluaran contoh */
  function benihBuku(now) {
    var t = data.tabel, tgl = function (h) { return Core.tglKey(new Date(now.getTime() - h * 86400000)); }, w = function (h) { return new Date(tgl(h) + 'T12:00:00+07:00').toISOString(); };
    data.props.GEMINI_API_KEY = 'demo-demo-demo-demo-demo'; t.Pembelian = []; t.PembelianItem = []; t.AliasNota = []; t.NeracaBulan = []; t.Kas = [];
    [['Agen Sosis Contoh', 9, 'BAKAR', 'bahan', 'Sosis dan bumbu', 42000, 'TUNAI'], ['Toko Kertas Contoh', 6, 'PRINT', 'bahan', 'Kertas HVS A4', 98000, 'BRI'], ['Agen Sosis Contoh', 2, 'BAKAR', 'bahan', 'Sosis bakar', 38000, 'UTANG']].forEach(function (x, n) {
      var id = 'demo-beli' + n, u = x[6] === 'UTANG';
      t.Pembelian.push({ id: id, tanggal: tgl(x[1]), waktu: w(x[1]), toko: x[0], total: x[5], potongan: 0, akun: x[6], foto: '', sumber: 'manual', catatan: '', oleh: 'Manajer A', status: 'sah', lunasPada: u ? '' : w(x[1]), lunasAkun: u ? '' : x[6], alasanBatal: '', dibatalkanOleh: '', dibuat: w(x[1]) });
      t.PembelianItem.push({ id: id + '-1', pembelianId: id, tanggal: tgl(x[1]), namaNota: x[4], barangId: '', nama: x[4], unit: x[2], jenis: x[3], kategori: '', jumlah: 1, isi: 1, satuan: '', subtotal: x[5], nilai: x[5], masuk: 1, modal: x[5], hargaBeliLama: '', hargaJualLama: 0, hargaJualBaru: 0 });
    });
    [['sesuai', 13, '', '', 'BRI', '', 2400000, 'Saldo awal Rekening BRI'], ['sesuai', 13, '', '', 'TUNAI', '', 600000, 'Saldo awal Tunai manajer'], ['biaya', 8, 'BERSAMA', '', 'BRI', 'Listrik', 50000, 'Token listrik'], ['biaya', 4, 'MART', '', 'TUNAI', 'Kemasan', 18000, 'Plastik kresek'], ['pinjam', 5, 'BAKAR', 'MART', '', '', 50000, 'Bakaran pinjam Mart']].forEach(function (x, n) {
      t.Kas.push({ id: 'demo-kas' + n, tanggal: tgl(x[1]), waktu: w(x[1]), jenis: x[0], unit: x[2], unitLawan: x[3], akun: x[4], akunLawan: '', kategori: x[5], jumlah: x[6], keterangan: x[7], refId: '', oleh: 'Manajer A', userId: 'mgr1', status: 'sah', dibatalkanOleh: '' });
    });
  }
  /* Transaksi, bon, dan kas contoh 14 hari terakhir */
  function benihKasir(now, rnd) {
    var t = data.tabel;
    t.PerluBeli = [['INDOMIE GEPREK', 'MART', 'habis', '2 dus', 'p1', 'Ahmad'], ['POCARI ION WATER 350ML', 'MART', 'hampir', '', 'p3', 'Zahra'], ['Arang batok', 'BAKAR', 'habis', '2 karung', 'p5', 'Hasan']].map(function (x, i) { var b = CONTOH_BARANG.filter(function (c) { return c[2] === x[0]; })[0]; return { id: 'pb' + i, waktu: new Date(now - (i + 1) * 5400000).toISOString(), barangId: b ? 'b' + CONTOH_BARANG.indexOf(b) : '', nama: x[0], unit: x[1], alasan: x[2], catatan: x[3], oleh: x[5], userId: x[4], status: 'menunggu', diputusOleh: '', diputusPada: '' }; });
    t.Transaksi = []; t.TransaksiItem = []; t.KasHarian = []; t.MutasiStok = [];
    t.Layanan = Core.LAYANAN_AWAL.map(function (l) { return JSON.parse(JSON.stringify(l)); });
    t.Barang = CONTOH_BARANG.map(function (c, i) {
      var bahan = c[3] === 'PRINT' || c[3] === 'BAKAR', titipan = i === 9 || i === 21, stok = i % 9 === 4 ? '' : i % 11 === 3 ? 2 : 12 + Math.floor(rnd() * 40);
      return {
        id: 'b' + i, kode: c[0], barcode: c[1], nama: c[2], unit: c[3], jenis: bahan ? 'bahan' : 'barang', kategori: c[4], satuan: c[5], hargaBeli: bahan || titipan || i % 13 === 6 ? '' : Math.round(c[6] * 0.8), hargaJual: c[6],
        stok: stok, stokMin: '', titipan: titipan, pemilik: titipan ? 'Santri contoh' : '', hargaSetor: titipan ? Math.round(c[6] * 0.85) : '', aktif: true, laku: bahan ? 0 : 80 - i, perluCek: !bahan && !titipan && i % 13 === 6 ? 'harga beli kosong' : '', catatan: '', opnamePada: '', diubah: now.toISOString()
      };
    });
    var kasir = { MP: [['p1', 'Ahmad'], ['p2', 'Fatimah'], ['p3', 'Zahra']], BK: [['p5', 'Hasan'], ['p6', 'Aisyah']] }, pembeli = ['Ustadz Contoh', 'Diza kelas 4', 'Bu Contoh', 'Kelas 5A'];
    var dagang = t.Barang.filter(function (b) { return b.unit === 'MART'; }), k = 0;
    for (var hari = 14; hari >= 0; hari--) {
      var tgl = new Date(now.getTime() - hari * 86400000), shift = Core.shiftHari(Core.JADWAL_AWAL, Core.lokal(tgl).hari);
      ['MP', 'BK'].forEach(function (tempat) {
        var antre = 0, tunai = 0, qris = 0, ada = false;
        shift.forEach(function (s) {
          for (var n = 0; n < (tempat === 'MP' ? 7 : 4); n++) {
            var waktu = Core.dariLokal(tgl, s.buka + 5 + Math.floor((s.tutup - s.buka - 8) * (n + rnd()) / 7)), id = 'n' + (k++), total = 0, items = [], org = kasir[tempat][Math.floor(rnd() * kasir[tempat].length)];
            if (waktu > now) continue;
            var banyak = 1 + Math.floor(rnd() * 3), pakai = {};
            for (var j = 0; j < banyak; j++) {
              var lay = tempat === 'BK' || rnd() < 0.25, daftar = lay ? t.Layanan.filter(function (l) { return l.unit === (tempat === 'BK' ? 'BAKAR' : 'PRINT'); }) : dagang;
              var x = daftar[Math.floor(rnd() * rnd() * daftar.length)]; if (pakai[x.id]) continue; pakai[x.id] = 1;
              var jml = lay ? 1 + Math.floor(rnd() * (tempat === 'BK' ? 4 : 12)) : 1 + Math.floor(rnd() * 2), h = lay ? Core.hargaLayanan(x, jml) : { harga: x.hargaJual, subtotal: x.hargaJual * jml };
              items.push({ id: id + '-' + (j + 1), transaksiId: id, waktu: waktu.toISOString(), refId: x.id, kode: x.kode, nama: x.nama, jenis: lay ? 'layanan' : 'barang', unit: x.unit, jumlah: jml, harga: h.harga, modal: lay ? '' : x.titipan ? x.hargaSetor : x.hargaBeli, subtotal: h.subtotal }); total += h.subtotal;
            }
            var u = rnd(), metode = u < 0.7 ? 'Tunai' : u < 0.93 ? 'QRIS' : 'Belum', bayar = metode === 'Tunai' ? Math.ceil(total / 5000) * 5000 : 0;
            t.Transaksi.push({
              id: id, nomor: Core.nomorNota(tempat, waktu, id), waktu: waktu.toISOString(), tempat: tempat, kasirId: org[0], kasirNama: org[1], antrean: tempat === 'BK' ? ++antre : '', antreanSelesai: hari > 0 || (now - waktu) > 1200000, metode: metode,
              namaPembeli: metode === 'Belum' ? pembeli[Math.floor(rnd() * pembeli.length)] : '', hpPembeli: '', total: total, bayar: bayar, kembali: bayar ? bayar - total : 0, status: 'sah', lunasPada: '', lunasMetode: '', lunasOleh: '', alasanBatal: '', dibatalkanOleh: '', dibatalkanPada: '', perangkat: 'demo', versiApp: Core.VERSI, catatan: '', diterima: waktu.toISOString()
            });
            t.TransaksiItem = t.TransaksiItem.concat(items); ada = true;
            if (metode === 'Tunai') tunai += total; if (metode === 'QRIS') qris += total;
          }
        });
        if (!ada) return;
        var tk = Core.tglKey(tgl), selisih = rnd() < 0.15 ? -1000 : 0, fisik = 100000 + tunai + selisih, buka = Core.dariLokal(tgl, shift[0].buka).toISOString(), akhir = Core.dariLokal(tgl, shift[shift.length - 1].tutup).toISOString(), nama = kasir[tempat][0][1];
        var kas = { id: tempat + '_' + tk, tanggal: tk, tempat: tempat, modalAwal: 100000, dibukaOleh: nama, dibukaPada: buka, tunaiSistem: '', qrisSistem: '', tunaiFisik: '', selisih: '', setorBri: '', sisaKas: '', status: 'buka', catatan: '', ditutupOleh: '', ditutupPada: '', diubah: buka };
        if (hari) { kas.tunaiSistem = 100000 + tunai; kas.qrisSistem = qris; kas.tunaiFisik = fisik; kas.selisih = selisih; kas.setorBri = fisik - 100000; kas.sisaKas = 100000; kas.status = 'tutup'; kas.catatan = selisih ? 'kembalian kurang' : ''; kas.ditutupOleh = nama; kas.ditutupPada = akhir; }
        t.KasHarian.push(kas);
      });
    }
  }

  function muat() {
    if (data) return;
    try { data = JSON.parse(localStorage.getItem(KUNCI) || 'null'); } catch (e) { data = null; }
    if (!data || !data.tabel) benih();
  }

  function env() {
    return {
      db: {
        all: function (t) { return JSON.parse(JSON.stringify(data.tabel[t] || [])); },
        add: function (t, o) { (data.tabel[t] = data.tabel[t] || []).push(JSON.parse(JSON.stringify(o))); },
        update: function (t, id, patch) {
          var r = (data.tabel[t] || []).filter(function (x) { return String(x.id) === String(id); })[0];
          if (!r) throw new Error('Baris tidak ditemukan');
          Object.keys(patch).forEach(function (k) { r[k] = patch[k]; });
        },
        setAll: function (t, rows) { data.tabel[t] = JSON.parse(JSON.stringify(rows)); }
      },
      now: function () { return new Date(); },
      secret: data.secret, salt: data.salt, uid: uid,
      simpanFoto: function (dataUrl) { var id = uid(); data.foto[id] = dataUrl; return id; },
      ambilFoto: function (ref) { return data.foto[ref] || ''; },
      batasCoba: function (k) { var g = data.gagal[k]; return g && g.sampai > Date.now() ? g.n : 0; },
      catatGagal: function (k) {
        var g = data.gagal[k];
        if (!g || g.sampai < Date.now()) g = { n: 0 };
        g.n++; g.sampai = Date.now() + 300000; data.gagal[k] = g;
      },
      resetGagal: function (k) { delete data.gagal[k]; },
      ai: function () { return { kode: 200, teks: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(NOTA_DEMO) }] } }] }) }; },
      prop: function (k) { return data.props[k]; },
      setProp: function (k, v) { data.props[k] = v; }
    };
  }

  return {
    panggil: function (req) {
      muat();
      var hasil = Core.buatApi(env()).jalankan(req);
      simpan();
      return hasil;
    },
    reset: function () { localStorage.removeItem(KUNCI); data = null; }
  };
})();
