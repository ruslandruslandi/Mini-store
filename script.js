/* ============================================================================
   MINI STORE POS (DSE CIDAUN) — SCRIPT.JS LENGKAP & TERVERIFIKASI
   Arsitektur: Vanilla JS + localStorage (offline-first untuk Acode & GitHub Pages)

   PATOKAN NAVIGASI & BLOK KODE:
   - [DB]        : Helper format angka & akses localStorage
   - [NAV]       : Navigasi halaman, active state bottom-nav, & menu sidebar
   - [KATALOG]   : Kategori, pencarian produk, & List View ala Kasir Pintar + Manual Input
   - [KERANJANG] : Direct Counter, Input Manual Qty, Floating Quick-Cart Bar, & checkout
   - [KALKULATOR]: Hitung manual & tambah manual ke keranjang
   - [DIGITAL]   : Transaksi Pulsa/Data, PLN, Tarik/Setor Tunai, E-Wallet
   - [UTANG]     : Pengelolaan utang pelanggan di Dasbor & halaman Utang + pelunasan
   - [LAPORAN]   : FILTER TANGGAL GLOBAL, Dasbor, Kasir Pintar Riwayat, Laba Rugi
   - [STRUK]     : Cetak thermal 58mm, Share WA, Modal Aksi, Detail, Edit, & Edit Harga Item
   - [BACKUP]    : Profil toko, Backup/Restore JSON, Reset Pabrik
   - [BOOT]      : Inisialisasi awal saat dimuat
============================================================================ */

/* --- [DB] HELPER FORMAT & STORAGE --- */
function formatRupiah(angka) {
  const n = parseInt(angka, 10);
  return isNaN(n) ? '0' : n.toLocaleString('id-ID');
}

function elById(id) {
  return document.getElementById(id);
}

// Migrasi aman data produk dari localStorage
let daftarProduk = JSON.parse(localStorage.getItem('dataProduk')) || [];
daftarProduk = daftarProduk.map(p => ({ ...p, stok: p.stok !== undefined ? p.stok : 10 }));
localStorage.setItem('dataProduk', JSON.stringify(daftarProduk));

// State runtime aplikasi
let keranjangBelanja = [];
let transaksiTerakhir = null;
let editIndex = -1;
let produkBarcodeAktif = null;
let modeTambahKilat = 'permanen';
let kataKunciKasir = '';
let kategoriAktifKasir = 'Semua';
let metodeRiwayatAktif = 'SEMUA';

// State Filter Waktu Global
let waktuFilterAktif = 'HARI_INI'; // HARI_INI, KEMARIN, MINGGU_INI, BULAN_INI, PILIH_TANGGAL, SEMUA_WAKTU
let tanggalMulaiFilter = new Date().toISOString().split('T')[0]; // Default hari ini (YYYY-MM-DD)
let tanggalSelesaiFilter = new Date().toISOString().split('T')[0];

function simpanProdukDb() { localStorage.setItem('dataProduk', JSON.stringify(daftarProduk)); }
function ambilRiwayat() { return JSON.parse(localStorage.getItem('dataRiwayat')) || []; }
function simpanRiwayat(list) { localStorage.setItem('dataRiwayat', JSON.stringify(list)); }
function ambilUtang() { return JSON.parse(localStorage.getItem('dataUtang')) || []; }
function simpanUtang(list) { localStorage.setItem('dataUtang', JSON.stringify(list)); }
function waktuSekarangLabel() {
  return new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

/* --- [NAV] NAVIGASI HALAMAN & SIDEBAR --- */
function bukaHalaman(targetId, navDipilih = null) {
  document.querySelectorAll('.halaman').forEach(h => h.classList.remove('active'));
  document.querySelectorAll('.bottom-nav .nav-item').forEach(n => n.classList.remove('active'));

  const targetEl = elById(targetId);
  if (targetEl) targetEl.classList.add('active');

  if (navDipilih) {
    navDipilih.classList.add('active');
  } else {
    const defaultNav = document.querySelector(`.bottom-nav .nav-item[data-target="${targetId}"]`);
    if (defaultNav) defaultNav.classList.add('active');
  }

  // Update visibilitas Floating Quick-Cart Bar sesuai halaman aktif
  updateVisibilitasFloatingCart();

  // Render & sinkron data saat halaman dibuka
  if (targetId === 'halaman-riwayat') {
    pastikanElemenFilterTanggal('filter-waktu-riwayat');
    renderRiwayatTransaksi();
  } else if (targetId === 'halaman-dasbor') {
    pastikanElemenFilterTanggal('dasbor-section-filter');
    renderDasbor();
    renderDaftarUtang();
  } else if (targetId === 'halaman-utang') {
    renderDaftarUtang();
  } else if (targetId === 'halaman-laba-rugi') {
    pastikanElemenFilterTanggal('lr-section-filter');
    hitungLaporanLabaRugi();
  } else if (targetId === 'halaman-produk' || targetId === 'halaman-kasir') {
    renderDaftarProduk();
  }
}

window.bukaMenuSidebar = function(targetId) {
  const toggle = elById('sidebar-toggle');
  if (toggle) toggle.checked = false;
  bukaHalaman(targetId);

  if (targetId === 'halaman-laba-rugi') hitungLaporanLabaRugi();
  else if (targetId === 'halaman-stok-masuk') renderManajemenStok();
  else if (targetId === 'halaman-laporan-penjualan') renderLaporanPenjualan();
  else if (targetId === 'halaman-utang') renderDaftarUtang();
};

/* --- [KATALOG] FILTER, PENCARIAN, & LIST VIEW ALA KASIR PINTAR --- */
function renderFilterKategoriKasir() {
  const wadah = elById('filter-kategori-kasir');
  if (!wadah) return;

  const setKat = new Set(['Semua']);
  daftarProduk.forEach(p => setKat.add((p.kategori || 'Umum').trim()));
  if (!setKat.has(kategoriAktifKasir)) kategoriAktifKasir = 'Semua';

  wadah.innerHTML = Array.from(setKat).map(kat => {
    const aktif = kat === kategoriAktifKasir ? 'active' : '';
    const aman = kat.replace(/'/g, "\\'");
    return `<button type="button" class="chip-kategori ${aktif}" data-kategori="${aman}">${kat}</button>`;
  }).join('');
}

function renderDaftarProduk() {
  const wadahList = elById('daftar-produk-container');
  const wadahKatalog = elById('grid-katalog-kasir');
  renderFilterKategoriKasir();

  if (daftarProduk.length === 0) {
    if (wadahList) wadahList.innerHTML = '<p style="text-align:center; color:#888;">Inventaris kosong.</p>';
    if (wadahKatalog) wadahKatalog.innerHTML = '<p style="text-align:center; color:#888; padding:20px 0;">Katalog Kosong</p>';
    return;
  }

  let htmlList = '';
  let htmlKatalog = '';
  const q = kataKunciKasir.trim().toLowerCase();

  daftarProduk.forEach((p, i) => {
    const kat = (p.kategori || 'Umum').trim();

    if (wadahList) {
      htmlList += `
        <div class="item-produk-list">
          <div>
            <span class="badge-kategori">${kat}</span>
            <h4 style="margin:4px 0;">${p.nama}</h4>
            <p style="margin:0; font-size:0.85rem;">SKU: ${p.kode} | Stok: <b>${p.stok}</b></p>
            <p style="margin:4px 0 0; color:#27ae60; font-weight:700;">Rp ${formatRupiah(p.jual)}</p>
          </div>
          <div class="grup-tombol-aksi">
            <button type="button" class="btn-cetak-produk" data-aksi="barcode" data-index="${i}"><i class="fa-solid fa-print"></i></button>
            <button type="button" class="btn-edit-produk" data-aksi="edit" data-index="${i}"><i class="fa-solid fa-pen"></i></button>
            <button type="button" class="btn-hapus-produk" data-aksi="hapus" data-index="${i}"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>`;
    }

    const cocokKat = kategoriAktifKasir === 'Semua' || kat === kategoriAktifKasir;
    const cocokQ = !q || String(p.nama).toLowerCase().includes(q) || String(p.kode).toLowerCase().includes(q);
    
    if (wadahKatalog && cocokKat && cocokQ) {
      const itemDiKeranjang = keranjangBelanja.find(x => x.kode === p.kode);
      const qty = itemDiKeranjang ? itemDiKeranjang.qty : 0;
      const isSelected = qty > 0 ? 'selected' : '';

      htmlKatalog += `
        <div class="product-list-item ${isSelected}" data-index="${i}">
          <div class="product-item-info">
            <div class="product-item-meta">
              <span class="badge-kategori-mini">${kat}</span>
              <span class="badge-sku-mini">${p.kode}</span>
            </div>
            <h4 class="product-item-title">${p.nama}</h4>
            <div class="product-item-price-row">
              <span class="product-item-price">Rp ${formatRupiah(p.jual)}</span>
              <span class="product-item-stock">• Stok: ${p.stok}</span>
            </div>
          </div>
          <div class="product-item-action">
            ${qty > 0 ? `
              <div class="list-direct-counter">
                <button type="button" class="list-counter-btn" data-counter-min="${i}"><i class="fa-solid fa-minus"></i></button>
                <input type="number" class="list-counter-input" data-counter-input="${i}" value="${qty}" min="0" max="${p.stok}">
                <button type="button" class="list-counter-btn" data-counter-plus="${i}"><i class="fa-solid fa-plus"></i></button>
              </div>
            ` : `
              <button type="button" class="btn-add-list" data-add-first="${i}">
                <i class="fa-solid fa-plus"></i> Tambah
              </button>
            `}
          </div>
        </div>`;
    }
  });

  if (wadahList) wadahList.innerHTML = htmlList;
  if (wadahKatalog) wadahKatalog.innerHTML = htmlKatalog || '<p style="text-align:center; color:#888; padding:20px 0;">Produk tidak ditemukan.</p>';
}

elById('form-produk')?.addEventListener('submit', e => {
  e.preventDefault();
  const data = {
    nama: elById('input-nama').value.trim(),
    kategori: elById('input-kategori').value.trim() || 'Umum',
    beli: parseInt(elById('input-beli').value, 10) || 0,
    jual: parseInt(elById('input-jual').value, 10) || 0,
    stok: parseInt(elById('input-stok').value, 10) || 0,
    kode: elById('input-barcode').value.trim()
  };
  if (editIndex > -1) daftarProduk[editIndex] = data;
  else daftarProduk.push(data);
  simpanProdukDb();
  bukaHalaman('halaman-produk');
  renderDaftarProduk();
});

elById('btn-buat-barcode')?.addEventListener('click', () => {
  elById('input-barcode').value = 'SKU-' + Math.floor(1000000000 + Math.random() * 9000000000);
});

/* --- [KERANJANG] DIRECT COUNTER, INPUT MANUAL QTY, FLOATING QUICK-CART BAR, & CHECKOUT --- */
function tambahKeKeranjangByIndeks(idx) {
  const p = daftarProduk[idx];
  if (!p) return;
  if (p.stok <= 0) return alert('❌ Stok barang ini sudah habis!');
  const ada = keranjangBelanja.find(x => x.kode === p.kode);
  if (ada) {
    if (ada.qty + 1 > p.stok) return alert('❌ Stok maksimal di keranjang tercapai!');
    ada.qty += 1;
  } else {
    keranjangBelanja.push({ nama: p.nama, kode: p.kode, harga: p.jual, beli: p.beli || 0, qty: 1 });
  }
  perbaruiTampilanKeranjang();
  renderDaftarProduk();
}

function ubahQty(idx, delta) {
  const item = keranjangBelanja[idx];
  if (!item) return;
  const db = daftarProduk.find(p => p.kode === item.kode);
  if (delta > 0 && db && item.qty + 1 > db.stok) return alert('❌ Stok maksimum tercapai!');
  item.qty += delta;
  if (item.qty <= 0) keranjangBelanja.splice(idx, 1);
  perbaruiTampilanKeranjang();
  renderDaftarProduk();
}

function updateVisibilitasFloatingCart() {
  const cartBar = elById('floating-quick-cart');
  const halKasir = elById('halaman-kasir');
  if (!cartBar) return;

  const totalItem = keranjangBelanja.reduce((s, x) => s + x.qty, 0);
  const isHalamanKasirActive = halKasir?.classList.contains('active');

  if (totalItem > 0 && isHalamanKasirActive) {
    cartBar.classList.add('show');
    halKasir.classList.add('has-quick-cart');
  } else {
    cartBar.classList.remove('show');
    halKasir?.classList.remove('has-quick-cart');
  }
}

function perbaruiTampilanKeranjang() {
  let totalItem = 0, totalHarga = 0, html = '';
  keranjangBelanja.forEach((item, i) => {
    totalItem += item.qty;
    totalHarga += item.harga * item.qty;
    html += `
      <div class="item-keranjang">
        <div><h4 style="margin:0;">${item.nama}</h4><small>Rp ${formatRupiah(item.harga)}</small></div>
        <div class="item-kontrol">
          <button type="button" class="btn-qty" data-aksi="qty" data-index="${i}" data-delta="-1">-</button>
          <b>${item.qty}</b>
          <button type="button" class="btn-qty" data-aksi="qty" data-index="${i}" data-delta="1">+</button>
        </div>
      </div>`;
  });

  // Sinkronisasi data ke Floating Quick-Cart Bar
  if (elById('quick-cart-count')) elById('quick-cart-count').innerText = totalItem;
  if (elById('quick-cart-total-rp')) elById('quick-cart-total-rp').innerText = 'Rp ' + formatRupiah(totalHarga);

  // Sinkronisasi data ke Modal Keranjang
  if (elById('total-harga-keranjang')) elById('total-harga-keranjang').innerText = 'Rp ' + formatRupiah(totalHarga);
  if (elById('isi-keranjang')) elById('isi-keranjang').innerHTML = html || '<p style="text-align:center; color:#888;">Keranjang kosong.</p>';

  updateVisibilitasFloatingCart();
}

// Event handler untuk input angka manual langsung di list produk
document.addEventListener('change', function(e) {
  const inp = e.target.closest('[data-counter-input]');
  if (inp) {
    const idx = parseInt(inp.dataset.counterInput, 10);
    const p = daftarProduk[idx];
    if (!p) return;

    let val = parseInt(inp.value, 10);

    if (isNaN(val) || val <= 0) {
      const kIdx = keranjangBelanja.findIndex(x => x.kode === p.kode);
      if (kIdx > -1) keranjangBelanja.splice(kIdx, 1);
    } else {
      if (val > p.stok) {
        alert(`❌ Stok maksimal hanya ${p.stok}!`);
        val = p.stok;
      }
      const kIdx = keranjangBelanja.findIndex(x => x.kode === p.kode);
      if (kIdx > -1) {
        keranjangBelanja[kIdx].qty = val;
      } else {
        keranjangBelanja.push({ nama: p.nama, kode: p.kode, harga: p.jual, beli: p.beli || 0, qty: val });
      }
    }
    perbaruiTampilanKeranjang();
    renderDaftarProduk();
  }
});

// Auto-select text saat input diklik agar langsung siap diketik tanpa backspace
document.addEventListener('focusin', function(e) {
  const inp = e.target.closest('[data-counter-input]');
  if (inp) inp.select();
});

document.addEventListener('keydown', function(e) {
  const inp = e.target.closest('[data-counter-input]');
  if (inp && e.key === 'Enter') {
    inp.blur();
  }
});

// Scanner barcode produk & kasir
let scannerProduk = null, scannerKasir = null;
elById('btn-scan-kamera')?.addEventListener('click', () => {
  elById('modal-scanner')?.classList.add('show');
  if (!scannerProduk && typeof Html5QrcodeScanner === 'function') {
    scannerProduk = new Html5QrcodeScanner('reader', { fps: 10, qrbox: 240 }, false);
    scannerProduk.render(txt => {
      elById('input-barcode').value = txt;
      scannerProduk.clear().catch(() => {}); scannerProduk = null;
      elById('modal-scanner')?.classList.remove('show');
    }, () => {});
  }
});
elById('btn-tutup-scanner')?.addEventListener('click', () => {
  scannerProduk?.clear().catch(() => {}); scannerProduk = null;
  elById('modal-scanner')?.classList.remove('show');
});
elById('btn-buka-scanner-kasir')?.addEventListener('click', () => {
  elById('modal-scanner-kasir')?.classList.add('show');
  if (!scannerKasir && typeof Html5QrcodeScanner === 'function') {
    scannerKasir = new Html5QrcodeScanner('reader-kasir', { fps: 10, qrbox: 240 }, false);
    scannerKasir.render(txt => {
      const idx = daftarProduk.findIndex(p => p.kode === txt);
      if (idx > -1) tambahKeKeranjangByIndeks(idx);
      else alert('❌ Barcode tidak ditemukan: ' + txt);
      scannerKasir.clear().catch(() => {}); scannerKasir = null;
      elById('modal-scanner-kasir')?.classList.remove('show');
    }, () => {});
  }
});
elById('btn-tutup-scanner-kasir')?.addEventListener('click', () => {
  scannerKasir?.clear().catch(() => {}); scannerKasir = null;
  elById('modal-scanner-kasir')?.classList.remove('show');
});

// Tambah produk kilat (permanen / sementara)
function bukaFormKilat(mode) {
  modeTambahKilat = mode;
  elById('modal-pilihan-kilat')?.classList.remove('show');
  const isPerm = mode === 'permanen';
  elById('judul-modal-kilat').innerText = isPerm ? 'Tambah Produk Permanen' : 'Tambah Produk Sementara';
  elById('grup-kilat-beli').style.display = isPerm ? 'block' : 'none';
  elById('grup-kilat-stok').style.display = isPerm ? 'block' : 'none';
  elById('form-kilat-input').reset();
  elById('kilat-stok').value = '10';
  elById('modal-form-kilat')?.classList.add('show');
}

elById('form-kilat-input')?.addEventListener('submit', e => {
  e.preventDefault();
  const nama = elById('kilat-nama').value.trim();
  const jual = parseInt(elById('kilat-jual').value, 10) || 0;
  if (modeTambahKilat === 'permanen') {
    daftarProduk.push({
      nama, kategori: 'Umum',
      beli: parseInt(elById('kilat-beli').value, 10) || 0,
      jual,
      stok: parseInt(elById('kilat-stok').value, 10) || 0,
      kode: 'SKU-' + Math.floor(1000000000 + Math.random() * 9000000000)
    });
    simpanProdukDb();
    renderDaftarProduk();
  } else {
    keranjangBelanja.push({ nama, kode: 'TMP-' + Date.now(), harga: jual, beli: 0, qty: 1 });
    perbaruiTampilanKeranjang();
  }
  elById('modal-form-kilat')?.classList.remove('show');
});

// Metode Bayar: TUNAI | QRIS | TRANSFER | KREDIT
const selMetode = elById('select-metode-bayar');
const grupKredit = elById('grup-pelanggan-kredit');
const inpNamaKredit = elById('input-nama-pelanggan-kredit');
const inpDpKredit = elById('input-dp-kredit');

function sinkronFormKredit() {
  if (!grupKredit || !selMetode) return;
  grupKredit.style.display = selMetode.value === 'KREDIT' ? 'block' : 'none';
}
selMetode?.addEventListener('change', sinkronFormKredit);

elById('btn-bayar-sekarang')?.addEventListener('click', () => {
  if (!keranjangBelanja.length) return alert('Keranjang kosong!');
  const metode = selMetode?.value || 'TUNAI';
  let namaPelanggan = '', dp = 0, sisaUtang = 0;

  if (metode === 'KREDIT') {
    namaPelanggan = (inpNamaKredit?.value || '').trim();
    if (!namaPelanggan) return alert('Isi nama pelanggan untuk transaksi Kredit / Utang!');
  }

  for (const item of keranjangBelanja) {
    if (String(item.kode).startsWith('TMP-') || String(item.kode).startsWith('MANUAL-')) continue;
    const db = daftarProduk.find(p => p.kode === item.kode);
    if (!db || db.stok < item.qty) return alert(`❌ Stok "${item.nama}" tidak cukup.`);
  }

  const totalHarga = keranjangBelanja.reduce((s, x) => s + x.harga * x.qty, 0);
  const totalModal = keranjangBelanja.reduce((s, x) => s + (x.beli || 0) * x.qty, 0);
  const totalItem = keranjangBelanja.reduce((s, x) => s + x.qty, 0);

  keranjangBelanja.forEach(item => {
    const db = daftarProduk.find(p => p.kode === item.kode);
    if (db) db.stok = Math.max(0, db.stok - item.qty);
  });
  simpanProdukDb();
  renderDaftarProduk();

  const tanggal = waktuSekarangLabel();
  const isoTanggal = new Date().toISOString();

  if (metode === 'KREDIT') {
    dp = Math.max(0, Math.min(totalHarga, parseInt(inpDpKredit?.value, 10) || 0));
    sisaUtang = totalHarga - dp;
    if (sisaUtang > 0) {
      const uList = ambilUtang();
      uList.unshift({
        id: 'UTG-' + Date.now(), tanggal, isoTanggal, pelanggan: namaPelanggan,
        totalHarga, dp, sisa: sisaUtang, lunas: false,
        ringkasan: keranjangBelanja.map(x => `${x.nama} (${x.qty}x)`).join(', ')
      });
      simpanUtang(uList);
    }
  }

  transaksiTerakhir = {
    tanggal, isoTanggal, metodeBayar: metode,
    pelanggan: namaPelanggan || undefined,
    dp: metode === 'KREDIT' ? dp : totalHarga,
    sisaUtang: metode === 'KREDIT' ? sisaUtang : 0,
    status: metode === 'KREDIT' && sisaUtang > 0 ? 'Belum Lunas' : 'Lunas',
    items: [...keranjangBelanja], totalItem, totalHarga, totalModal
  };

  const rList = ambilRiwayat();
  rList.unshift(transaksiTerakhir);
  simpanRiwayat(rList);

  keranjangBelanja = [];
  if (inpNamaKredit) inpNamaKredit.value = '';
  if (inpDpKredit) inpDpKredit.value = '0';
  if (selMetode) selMetode.value = 'TUNAI';
  sinkronFormKredit();

  perbaruiTampilanKeranjang();
  elById('modal-keranjang')?.classList.remove('show');
  renderDasbor();
  renderDaftarUtang();
  elById('teks-sukses-total').innerText = metode === 'KREDIT'
    ? `Kredit (${namaPelanggan}) | Sisa: Rp ${formatRupiah(sisaUtang)}`
    : `Total (${metode}): Rp ${formatRupiah(totalHarga)}`;
  elById('modal-sukses')?.classList.add('show');
});

/* --- [KALKULATOR] HITUNG MANUAL --- */
let angkaSekarang = '0', angkaSebelumnya = '', operatorAktif = null, tungguAngkaBaru = false;
window.tekanKalkulator = function(btn) {
  const layar = document.querySelector('.angka-total');
  const label = document.querySelector('.label-total');
  if (!layar || !label) return;
  if (!isNaN(btn) && btn !== '') {
    angkaSekarang = (angkaSekarang === '0' || tungguAngkaBaru) ? btn : angkaSekarang + btn;
    tungguAngkaBaru = false;
  } else if (btn === 'AC') { angkaSekarang = '0'; angkaSebelumnya = ''; operatorAktif = null; label.innerText = 'Hitung Manual (Rp)'; }
  else if (btn === 'BACK') { angkaSekarang = angkaSekarang.length === 1 ? '0' : angkaSekarang.slice(0, -1); }
  else if (btn === '.') { if (!angkaSekarang.includes('.')) angkaSekarang += '.'; }
  else if (btn === '%') { angkaSekarang = (parseFloat(angkaSekarang) / 100).toString(); }
  else if (['+', '−', '-', '×', '*', '÷', '/'].includes(btn)) {
    angkaSebelumnya = angkaSekarang; operatorAktif = btn; tungguAngkaBaru = true;
    label.innerText = formatRupiah(angkaSebelumnya) + ' ' + btn;
  } else if (btn === '=' && operatorAktif) {
    const a = parseFloat(angkaSebelumnya), b = parseFloat(angkaSekarang);
    if (operatorAktif === '+') angkaSekarang = String(a + b);
    else if (operatorAktif === '−' || operatorAktif === '-') angkaSekarang = String(a - b);
    else if (operatorAktif === '×' || operatorAktif === '*') angkaSekarang = String(a * b);
    else if (operatorAktif === '÷' || operatorAktif === '/') angkaSekarang = String(b === 0 ? 0 : a / b);
    operatorAktif = null; tungguAngkaBaru = true; label.innerText = 'Hitung Manual (Rp)';
  }
  layar.innerText = formatRupiah(angkaSekarang);
};

elById('btn-tambah-manual-keranjang')?.addEventListener('click', () => {
  const nama = elById('input-nama-manual').value.trim();
  const harga = parseFloat(angkaSekarang);
  if (!nama || isNaN(harga) || harga <= 0) return alert('Isi nama dan harga manual!');
  keranjangBelanja.push({ nama, kode: 'MANUAL-' + Date.now(), harga, beli: 0, qty: 1 });
  perbaruiTampilanKeranjang();
  elById('input-nama-manual').value = '';
  tekanKalkulator('AC');
});

/* --- [DIGITAL] PULSA, PLN, TARIK/SETOR TUNAI, EWALET --- */
const selJenis = elById('digital-jenis');
const inpTujuan = elById('digital-tujuan');
const inpNominal = elById('digital-nominal');
const inpModal = elById('digital-modal');
const inpBayar = elById('digital-bayar');
const selStatus = elById('digital-status');
const inpCatatan = elById('digital-catatan');

function deteksiOperator(no) {
  const b = String(no || '').replace(/\D/g, '');
  if (!b) return 'Deteksi otomatis aktif untuk nomor HP.';
  if (/^(0814|0815|0816|0855|0856|0857|0858)/.test(b)) return 'Operator: Indosat / IM3';
  if (/^(0811|0812|0813|0821|0822|0823|0851|0852|0853)/.test(b)) return 'Operator: Telkomsel / by.U';
  if (/^(0817|0818|0819|0859|0877|0878)/.test(b)) return 'Operator: XL';
  if (/^(0831|0832|0833|0838)/.test(b)) return 'Operator: Axis';
  if (/^(0895|0896|0897|0898|0899)/.test(b)) return 'Operator: Tri';
  if (/^(0881|0882|0883|0884|0885|0886|0887|0888|0889)/.test(b)) return 'Operator: Smartfren';
  return 'Cek kembali awalan nomor.';
}

function sinkronDigital() {
  const j = selJenis?.value || 'PULSA';
  const isTunai = j === 'TARIK_TUNAI' || j === 'SETOR_TUNAI';
  elById('label-digital-tujuan').innerText = j === 'PLN' ? 'ID Pelanggan / Meter PLN' : isTunai ? 'No. Rekening / HP / Nasabah' : 'Nomor HP Tujuan';
  elById('label-digital-bayar').innerText = isTunai ? 'Biaya Admin Diterima (Rp)' : 'Harga Jual (Rp)';
  elById('hint-digital-operator').innerText = j === 'PLN' ? 'Masukkan 11–12 digit ID PLN.' : isTunai ? 'Omset laporan fokus ke biaya admin.' : deteksiOperator(inpTujuan?.value);
  const bayar = parseInt(inpBayar?.value, 10) || 0;
  const modal = parseInt(inpModal?.value, 10) || 0;
  elById('digital-estimasi-untung').innerText = 'Rp ' + formatRupiah(isTunai ? bayar : bayar - modal);
}

selJenis?.addEventListener('change', sinkronDigital);
inpTujuan?.addEventListener('input', sinkronDigital);
[inpNominal, inpModal, inpBayar].forEach(el => el?.addEventListener('input', sinkronDigital));

elById('form-digital')?.addEventListener('submit', e => {
  e.preventDefault();
  const j = selJenis.value;
  const tujuan = inpTujuan.value.trim();
  const bayar = parseInt(inpBayar.value, 10) || 0;
  const modal = parseInt(inpModal.value, 10) || 0;
  const status = selStatus.value || 'Sukses';
  const catatan = inpCatatan.value.trim();
  const isTunai = j === 'TARIK_TUNAI' || j === 'SETOR_TUNAI';
  const mapLabel = { PULSA: 'Pulsa/Data', PLN: 'Token PLN', TARIK_TUNAI: 'Tarik Tunai', SETOR_TUNAI: 'Setor Tunai', EWALET: 'Top Up E-Wallet' };

  const trx = {
    tanggal: waktuSekarangLabel(),
    isoTanggal: new Date().toISOString(),
    metodeBayar: 'DIGITAL',
    status,
    items: [{ nama: `${mapLabel[j]} - ${tujuan}${catatan ? ' (' + catatan + ')' : ''} [${status}]`, kode: 'DIG-' + Date.now(), harga: bayar, beli: isTunai ? 0 : modal, qty: 1 }],
    totalItem: status === 'Gagal' ? 0 : 1,
    totalHarga: status === 'Gagal' ? 0 : bayar,
    totalModal: status === 'Gagal' ? 0 : (isTunai ? 0 : modal)
  };
  const rList = ambilRiwayat();
  rList.unshift(trx);
  simpanRiwayat(rList);

  transaksiTerakhir = trx;
  renderDasbor();
  elById('form-digital').reset();
  inpModal.value = '0';
  sinkronDigital();
  elById('teks-sukses-total').innerText = `Status: ${status} | Total: Rp ${formatRupiah(trx.totalHarga)}`;
  elById('modal-sukses')?.classList.add('show');
});

/* --- [UTANG] RENDER DASBOR & HALAMAN UTANG + PELUNASAN --- */
function renderDaftarUtang() {
  const uList = ambilUtang();
  const totalSisa = uList.filter(u => !u.lunas).reduce((s, u) => s + (u.sisa || 0), 0);

  const halUtang = elById('halaman-utang');
  const wadahPenuh = halUtang?.querySelector('#daftar-utang-container');
  const totalPenuh = halUtang?.querySelector('#total-sisa-utang');

  const halDasbor = elById('halaman-dasbor');
  const wadahDasbor = halDasbor?.querySelector('#dasbor-utang-container');
  const totalDasbor = halDasbor?.querySelector('#dasbor-sisa-utang');

  if (totalPenuh) totalPenuh.innerText = 'Sisa: Rp ' + formatRupiah(totalSisa);
  if (totalDasbor) totalDasbor.innerText = 'Sisa: Rp ' + formatRupiah(totalSisa);

  const buatCard = (u, idx) => `
    <div class="item-utang-card">
      <div>
        <b>${u.pelanggan}</b> <span class="${u.lunas ? 'badge-lunas' : 'badge-utang'}">${u.lunas ? 'Lunas' : 'Belum Lunas'}</span><br>
        <small style="color:#64748b;">${u.tanggal} • ${u.ringkasan}</small><br>
        <span style="font-size:0.85rem;">Sisa: <b style="color:${u.lunas ? '#16a34a' : '#d63031'};">Rp ${formatRupiah(u.sisa)}</b></span>
      </div>
      ${u.lunas ? '' : `<button type="button" class="btn-lunasi-utang" data-aksi-utang="bayar" data-idx="${idx}">Bayar</button>`}
    </div>`;

  if (wadahPenuh) {
    wadahPenuh.innerHTML = uList.length
      ? uList.map((u, idx) => buatCard(u, idx)).join('')
      : '<p style="text-align:center; color:#888;">Belum ada catatan utang/kredit.</p>';
  }
  if (wadahDasbor) {
    const aktif = uList.filter(u => !u.lunas).slice(0, 3);
    wadahDasbor.innerHTML = aktif.length
      ? aktif.map(u => buatCard(u, uList.findIndex(item => item.id === u.id))).join('')
      : '<p style="text-align:center; color:#888;">Tidak ada utang aktif.</p>';
  }
}

/* --- [LAPORAN] FILTER TANGGAL GLOBAL, DASBOR, KASIR PINTAR RIWAYAT, LABA RUGI --- */
function ambilDateTransaksi(trx) {
  if (trx?.isoTanggal) {
    const d = new Date(trx.isoTanggal);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

function cocokFilterWaktu(trx, mode) {
  if (mode === 'SEMUA_WAKTU') return true;
  const d = ambilDateTransaksi(trx);
  if (!d) return true;

  const now = new Date();
  const awalHari = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const awalBesok = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const awalKemarin = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);

  if (mode === 'HARI_INI') return d >= awalHari && d < awalBesok;
  if (mode === 'KEMARIN') return d >= awalKemarin && d < awalHari;
  if (mode === 'MINGGU_INI') {
    const offsetSenin = (now.getDay() + 6) % 7;
    const awalMinggu = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offsetSenin);
    return d >= awalMinggu && d < awalBesok;
  }
  if (mode === 'BULAN_INI') {
    const awalBulan = new Date(now.getFullYear(), now.getMonth(), 1);
    return d >= awalBulan && d < awalBesok;
  }
  if (mode === 'PILIH_TANGGAL') {
    const start = new Date(tanggalMulaiFilter + 'T00:00:00');
    const end = new Date(tanggalSelesaiFilter + 'T23:59:59');
    return d >= start && d <= end;
  }
  return true;
}

function formatKolomWaktuKP(trx) {
  const d = ambilDateTransaksi(trx);
  if (!d) return { jam: '--:--:--', hari: '--', bulan: '', tahun: trx?.tanggal || '-' };
  const pad = n => String(n).padStart(2, '0');
  const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
  return {
    jam: `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
    hari: String(d.getDate()),
    bulan: bln[d.getMonth()],
    tahun: String(d.getFullYear())
  };
}

function pastikanElemenFilterTanggal(containerId) {
  const target = elById(containerId);
  if (!target) return;

  let listFilter = target.querySelector('.filter-kategori-list-waktu');
  if (!listFilter) {
    listFilter = document.createElement('div');
    listFilter.className = 'filter-kategori-list filter-kategori-list-waktu';
    listFilter.style.cssText = 'display:flex; gap:8px; overflow-x:auto; padding-bottom:8px; margin-bottom:8px; scrollbar-width:none;';
    target.prepend(listFilter);
  }

  const modes = [
    { id: 'HARI_INI', label: 'Hari Ini', icon: '<i class="fa-solid fa-calendar-day"></i>' },
    { id: 'KEMARIN', label: 'Kemarin', icon: '<i class="fa-solid fa-calendar-minus"></i>' },
    { id: 'MINGGU_INI', label: 'Minggu Ini', icon: '<i class="fa-solid fa-calendar-week"></i>' },
    { id: 'BULAN_INI', label: 'Bulan Ini', icon: '<i class="fa-solid fa-calendar-days"></i>' },
    { id: 'PILIH_TANGGAL', label: 'Pilih Tanggal', icon: '<i class="fa-regular fa-calendar-check"></i>' },
    { id: 'SEMUA_WAKTU', label: 'Semua Waktu', icon: '<i class="fa-solid fa-infinity"></i>' }
  ];

  listFilter.innerHTML = modes.map(m => {
    const aktif = m.id === waktuFilterAktif ? 'active' : '';
    return `<button type="button" class="chip-kategori ${aktif}" data-global-waktu="${m.id}">${m.icon} ${m.label}</button>`;
  }).join('');

  let rangeBox = target.querySelector('.date-picker-range-box');
  if (!rangeBox) {
    rangeBox = document.createElement('div');
    rangeBox.className = 'date-picker-range-box';
    rangeBox.style.cssText = 'background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:10px 12px; margin-bottom:12px; display:none; flex-wrap:wrap; gap:10px; align-items:center;';
    rangeBox.innerHTML = `
      <div style="display:flex; align-items:center; gap:6px; flex:1; min-width:130px;">
        <small style="font-weight:700; color:#475569;">Mulai:</small>
        <input type="date" class="input-tgl-mulai" style="padding:6px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem; flex:1;" value="${tanggalMulaiFilter}">
      </div>
      <div style="display:flex; align-items:center; gap:6px; flex:1; min-width:130px;">
        <small style="font-weight:700; color:#475569;">Sampai:</small>
        <input type="date" class="input-tgl-selesai" style="padding:6px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem; flex:1;" value="${tanggalSelesaiFilter}">
      </div>
      <button type="button" class="btn-terapkan-tgl" style="background:#007bff; color:#fff; border:0; border-radius:8px; padding:7px 12px; font-size:0.82rem; font-weight:700; cursor:pointer;">Terapkan</button>
    `;
    listFilter.after(rangeBox);
  }

  rangeBox.style.display = waktuFilterAktif === 'PILIH_TANGGAL' ? 'flex' : 'none';

  const inpMulai = rangeBox.querySelector('.input-tgl-mulai');
  const inpSelesai = rangeBox.querySelector('.input-tgl-selesai');
  if (inpMulai) inpMulai.value = tanggalMulaiFilter;
  if (inpSelesai) inpSelesai.value = tanggalSelesaiFilter;
}

function perbaruiSemuaModulFilter() {
  pastikanElemenFilterTanggal('dasbor-section-filter');
  pastikanElemenFilterTanggal('filter-waktu-riwayat');
  pastikanElemenFilterTanggal('lr-section-filter');

  renderDasbor();
  renderRiwayatTransaksi();
  hitungLaporanLabaRugi();
}

function hitungRekapMetode(rList) {
  const map = { TUNAI: 0, QRIS: 0, TRANSFER: 0, KREDIT_DP: 0, DIGITAL: 0, PELUNASAN_KREDIT: 0 };
  rList.forEach(t => {
    if (t.status === 'Gagal') return;
    const m = t.metodeBayar || 'TUNAI';
    if (m === 'KREDIT') map.KREDIT_DP += (t.dp || 0);
    else if (map[m] !== undefined) map[m] += (t.totalHarga || 0);
  });
  return map;
}

function renderDasbor() {
  const rList = ambilRiwayat().filter(t => cocokFilterWaktu(t, waktuFilterAktif));
  let omset = 0, qty = 0;
  rList.forEach(t => {
    if (t.status === 'Gagal') return;
    omset += t.metodeBayar === 'KREDIT' ? (t.dp || 0) : (t.totalHarga || 0);
    qty += (t.totalItem || 0);
  });
  if (elById('dasbor-pendapatan')) elById('dasbor-pendapatan').innerText = 'Rp ' + formatRupiah(omset);
  if (elById('dasbor-transaksi')) elById('dasbor-transaksi').innerText = rList.length;
  if (elById('dasbor-terjual')) elById('dasbor-terjual').innerText = qty + ' Pcs';

  const wr = elById('dasbor-riwayat-container');
  if (!wr) return;
  const utama = rList.filter(t => t.metodeBayar !== 'PELUNASAN_KREDIT').slice(0, 3);
  wr.innerHTML = utama.length ? utama.map(t => `
    <div class="item-riwayat-mini">
      <div><b>${t.tanggal}</b><br><small>${t.totalItem} Item${t.metodeBayar ? ' • ' + t.metodeBayar : ''}</small></div>
      <b style="color:#27ae60;">Rp ${formatRupiah(t.totalHarga)}</b>
    </div>`).join('') : '<p style="text-align:center; color:#888;">Tidak ada transaksi pada periode ini.</p>';
}

function renderRiwayatTransaksi() {
  const wr = elById('daftar-riwayat-container');
  if (!wr) return;
  const rList = ambilRiwayat();

  const listWaktu = rList.filter(t => cocokFilterWaktu(t, waktuFilterAktif));
  const ringkas = elById('ringkasan-metode-riwayat');
  if (ringkas) {
    const rekap = hitungRekapMetode(listWaktu);
    ringkas.innerHTML = `
      <div class="pill-metode">Tunai: <b>Rp ${formatRupiah(rekap.TUNAI)}</b></div>
      <div class="pill-metode">QRIS: <b>Rp ${formatRupiah(rekap.QRIS)}</b></div>
      <div class="pill-metode">Transfer: <b>Rp ${formatRupiah(rekap.TRANSFER)}</b></div>
      <div class="pill-metode">DP Kredit: <b>Rp ${formatRupiah(rekap.KREDIT_DP)}</b></div>
      <div class="pill-metode">Digital: <b>Rp ${formatRupiah(rekap.DIGITAL)}</b></div>
      <div class="pill-metode">Pelunasan: <b>Rp ${formatRupiah(rekap.PELUNASAN_KREDIT)}</b></div>
    `;
  }

  const hasil = rList
    .map((t, idxAsli) => ({ t, idxAsli }))
    .filter(({ t }) =>
      cocokFilterWaktu(t, waktuFilterAktif) &&
      (metodeRiwayatAktif === 'SEMUA' || (t.metodeBayar || 'TUNAI') === metodeRiwayatAktif)
    );

  wr.innerHTML = hasil.length
    ? `<div class="riwayat-kp-list">${hasil.map(({ t, idxAsli }) => {
        const w = formatKolomWaktuKP(t);
        const pendapatan = t.status === 'Gagal' ? 0 : (t.totalHarga || 0);
        const keuntungan = t.status === 'Gagal' ? 0 : Math.max(0, (t.totalHarga || 0) - (t.totalModal || 0));
        const infoTambahan = [
          t.metodeBayar || 'TUNAI',
          t.pelanggan ? `${t.pelanggan} (Sisa Rp ${formatRupiah(t.sisaUtang || 0)})` : '',
          (t.items || []).map(x => `${x.nama} ${x.qty}x`).join(', ')
        ].filter(Boolean).join(' • ');

        return `
          <div class="item-riwayat-card kp-row" data-index="${idxAsli}">
            <div class="kp-waktu-col">
              <span class="kp-jam">${w.jam}</span>
              <div class="kp-tgl-wrap">
                <span class="kp-tgl-hari">${w.hari}</span>
                <span class="kp-tgl-meta"><b>${w.bulan}</b><span>${w.tahun}</span></span>
              </div>
            </div>
            <div class="kp-nilai-col">
              <div class="kp-label">Pendapatan</div>
              <div class="kp-nominal">Rp ${formatRupiah(pendapatan)}</div>
              <div class="kp-label">Keuntungan</div>
              <div class="kp-nominal laba">Rp ${formatRupiah(keuntungan)}</div>
              <div class="kp-sub-info">${infoTambahan}</div>
            </div>
            <div class="kp-aksi-col">
              <button type="button" class="kp-btn-hapus" data-hapus-riwayat="${idxAsli}" title="Hapus" aria-label="Hapus transaksi">
                <i class="fa-regular fa-trash-can"></i>
              </button>
              <i class="fa-solid fa-arrow-right kp-panah"></i>
            </div>
          </div>`;
      }).join('')}</div>`
    : '<p style="text-align:center; color:#888;">Tidak ada transaksi pada periode/filter ini.</p>';
}

elById('btn-hapus-riwayat')?.addEventListener('click', () => {
  if (confirm('Hapus seluruh riwayat?')) {
    localStorage.removeItem('dataRiwayat');
    renderRiwayatTransaksi();
    renderDasbor();
  }
});

function renderLaporanPenjualan() {
  const rList = ambilRiwayat().filter(t => cocokFilterWaktu(t, waktuFilterAktif));
  let qty = 0; const map = {};
  rList.forEach(t => {
    if (t.status === 'Gagal') return;
    qty += t.totalItem || 0;
    (t.items || []).forEach(i => {
      if (!map[i.nama]) map[i.nama] = { qty: 0, omset: 0 };
      map[i.nama].qty += i.qty; map[i.nama].omset += i.harga * i.qty;
    });
  });
  if (elById('rep-total-trx')) elById('rep-total-trx').innerText = rList.length;
  if (elById('rep-total-qty')) elById('rep-total-qty').innerText = qty + ' Pcs';
  if (elById('ringkasan-produk-terjual')) {
    elById('ringkasan-produk-terjual').innerHTML = Object.keys(map).map(k => `
      <div class="item-stok-card"><div><b>${k}</b><br><small>Terjual: ${map[k].qty} pcs</small></div><b style="color:#27ae60;">Rp ${formatRupiah(map[k].omset)}</b></div>`).join('') || '<p style="text-align:center; color:#888;">Belum ada data.</p>';
  }
}

function hitungLaporanLabaRugi() {
  const rList = ambilRiwayat().filter(t => cocokFilterWaktu(t, waktuFilterAktif));
  let omset = 0, modal = 0;
  rList.forEach(t => {
    if (t.status === 'Gagal') return;
    omset += t.totalHarga || 0;
    modal += t.totalModal || 0;
  });
  if (elById('lr-omset')) elById('lr-omset').innerText = 'Rp ' + formatRupiah(omset);
  if (elById('lr-modal')) elById('lr-modal').innerText = 'Rp ' + formatRupiah(modal);
  if (elById('lr-laba')) elById('lr-laba').innerText = 'Rp ' + formatRupiah(omset - modal);
}

function renderManajemenStok() {
  const wr = elById('daftar-stok-container');
  if (!wr) return;
  wr.innerHTML = daftarProduk.map((p, i) => `
    <div class="item-stok-card">
      <div><b>${p.nama}</b><br><small>SKU: ${p.kode} | Stok: <b>${p.stok}</b></small></div>
      <button type="button" class="btn-tambah-stok" data-aksi="tambah-stok" data-index="${i}">+ Stok</button>
    </div>`).join('') || '<p style="text-align:center; color:#888;">Belum ada produk.</p>';
}

/* --- [STRUK] CETAK, SHARE, POPUP AKSI, DETAIL, EDIT, & EDIT HARGA --- */
let aktifRiwayatIdx = -1;

function prosesCetakStrukObj(trx) {
  if (!trx) return;
  elById('struk-tanggal').innerText = trx.tanggal;
  elById('struk-total').innerText = 'Rp ' + formatRupiah(trx.totalHarga);
  elById('struk-items-container').innerHTML = (trx.items || []).map(i => `
    <div><b>${i.nama}</b><br>${i.qty} x Rp ${formatRupiah(i.harga || 0)} = Rp ${formatRupiah((i.harga || 0) * (i.qty || 1))}</div>
  `).join('');
  window.print();
}

function prosesBagikanStrukShare(trx) {
  if (!trx) return;
  const p = JSON.parse(localStorage.getItem('profilToko')) || { nama: 'MINI STORE', footer: 'Terima kasih!' };
  let t = `🧾 *STRUK - ${p.nama}*\n📅 ${trx.tanggal}\n`;
  if (trx.metodeBayar) t += `💳 Metode: ${trx.metodeBayar}\n`;
  if (trx.pelanggan) {
    t += `👤 Pelanggan: ${trx.pelanggan}\n`;
    if (trx.metodeBayar === 'KREDIT') {
      t += `💵 DP: Rp ${formatRupiah(trx.dp || 0)} | Sisa: Rp ${formatRupiah(trx.sisaUtang || 0)}\n`;
    }
  }
  (trx.items || []).forEach(i => {
    const qty = i.qty || 1, harga = i.harga || 0;
    t += `▪️ ${i.nama} (${qty}x @ Rp ${formatRupiah(harga)}) = Rp ${formatRupiah(qty * harga)}\n`;
  });
  t += `*TOTAL: Rp ${formatRupiah(trx.totalHarga || 0)}*\n${p.footer}`;
  if (navigator.share) navigator.share({ title: 'Struk', text: t }).catch(() => {});
  else window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank');
}

function hitungUlangTotalTransaksi(trx) {
  const items = Array.isArray(trx.items) ? trx.items : [];
  trx.totalHarga = items.reduce((s, x) => s + ((x.harga || 0) * (x.qty || 1)), 0);
  trx.totalItem = items.reduce((s, x) => s + (x.qty || 1), 0);
  if (trx.metodeBayar === 'KREDIT') {
    const dp = Math.max(0, trx.dp || 0);
    trx.sisaUtang = Math.max(0, trx.totalHarga - dp);
    trx.status = trx.sisaUtang === 0 ? 'Lunas' : 'Belum Lunas';
  }
}

function refreshSemuaLaporan() {
  renderRiwayatTransaksi();
  renderDasbor();
  renderLaporanPenjualan();
  hitungLaporanLabaRugi();
}

function renderPreviewStruk() {
  const trx = ambilRiwayat()[aktifRiwayatIdx];
  const box = elById('isi-preview-struk');
  if (!trx || !box) return;

  const profil = JSON.parse(localStorage.getItem('profilToko')) || {
    nama: 'MINI STORE', alamat: 'Jl. Raya Perdagangan No. 88', footer: 'Terima Kasih Atas Kunjungan Anda!'
  };
  const items = Array.isArray(trx.items) ? trx.items : [];
  const metode = trx.metodeBayar || 'TUNAI';

  box.innerHTML = `
    <div class="struk-ui-header">
      <h4>${profil.nama}</h4>
      <small style="color:#64748b;">${profil.alamat || ''}</small><br>
      <small style="color:#64748b;">${trx.tanggal || '-'} • Metode: <b>${metode}</b></small>
      ${trx.pelanggan ? `<br><small style="color:#334155;">Pelanggan: <b>${trx.pelanggan}</b></small>` : ''}
    </div>
    <div>
      ${items.map((it, i) => {
        const qty = it.qty || 1, harga = it.harga || 0;
        return `
          <div class="struk-item-row">
            <div>
              <b>${it.nama}</b><br>
              <small style="color:#64748b;">${qty} x Rp ${formatRupiah(harga)} = <b>Rp ${formatRupiah(qty * harga)}</b></small>
            </div>
            <div class="struk-edit-harga-grup">
              <input type="number" min="0" class="struk-input-harga" id="struk-harga-${i}" value="${harga}">
              <button type="button" class="btn-simpan-harga-struk" data-save-harga="${i}">Simpan</button>
            </div>
          </div>`;
      }).join('') || '<p style="text-align:center; color:#888;">Tidak ada item.</p>'}
    </div>
    <div class="struk-ui-total">
      <span>TOTAL</span>
      <span style="color:#16a34a;">Rp ${formatRupiah(trx.totalHarga || 0)}</span>
    </div>
    ${metode === 'KREDIT' ? `
      <div class="struk-kredit-meta">
        <span>DP: <b>Rp ${formatRupiah(trx.dp || 0)}</b></span>
        <span style="color:#dc2626;">Sisa Utang: <b>Rp ${formatRupiah(trx.sisaUtang || 0)}</b></span>
      </div>` : ''}
    <p style="text-align:center; margin:10px 0 0; font-size:0.8rem; color:#64748b;">${profil.footer || ''}</p>
  `;
}

// Pencarian katalog kasir
const inpCari = elById('cari-produk-kasir');
const btnClearCari = elById('btn-clear-cari-kasir');
inpCari?.addEventListener('input', function() {
  kataKunciKasir = this.value;
  btnClearCari?.classList.toggle('show', kataKunciKasir.trim().length > 0);
  renderDaftarProduk();
});
btnClearCari?.addEventListener('click', () => {
  if (!inpCari) return;
  inpCari.value = ''; kataKunciKasir = '';
  btnClearCari.classList.remove('show');
  renderDaftarProduk();
});

// Event delegation terpusat
document.addEventListener('click', function(e) {
  // === LOGIC DIRECT COUNTER & QUICK-CART BAR ===
  // 1. Klik "+ Tambah" pertama kali di kartu produk
  const btnAddFirst = e.target.closest('[data-add-first]');
  if (btnAddFirst) {
    const idx = parseInt(btnAddFirst.dataset.addFirst, 10);
    tambahKeKeranjangByIndeks(idx);
    return;
  }

  // 2. Tombol "-" (minus) di counter kartu produk
  const btnMin = e.target.closest('[data-counter-min]');
  if (btnMin) {
    const idx = parseInt(btnMin.dataset.counterMin, 10);
    const p = daftarProduk[idx];
    if (p) {
      const kIdx = keranjangBelanja.findIndex(x => x.kode === p.kode);
      if (kIdx > -1) ubahQty(kIdx, -1);
    }
    return;
  }

  // 3. Tombol "+" (plus) di counter kartu produk
  const btnPlus = e.target.closest('[data-counter-plus]');
  if (btnPlus) {
    const idx = parseInt(btnPlus.dataset.counterPlus, 10);
    tambahKeKeranjangByIndeks(idx);
    return;
  }

  // 4. Klik Floating Quick-Cart Bar untuk membuka keranjang
  const clickQuickCart = e.target.closest('#floating-quick-cart') || e.target.closest('#btn-quick-cart-buka');
  if (clickQuickCart) {
    elById('modal-keranjang')?.classList.add('show');
    return;
  }

  // Tangkap klik Chip Filter Waktu Global
  const chipWaktu = e.target.closest('[data-global-waktu]');
  if (chipWaktu) {
    waktuFilterAktif = chipWaktu.dataset.globalWaktu || 'HARI_INI';
    perbaruiSemuaModulFilter();
    return;
  }

  // Tangkap klik tombol "Terapkan" pada custom date picker range
  const btnTerapkanTgl = e.target.closest('.btn-terapkan-tgl');
  if (btnTerapkanTgl) {
    const parent = btnTerapkanTgl.parentElement;
    const inpM = parent.querySelector('.input-tgl-mulai');
    const inpS = parent.querySelector('.input-tgl-selesai');
    if (inpM && inpS) {
      tanggalMulaiFilter = inpM.value;
      tanggalSelesaiFilter = inpS.value;
      perbaruiSemuaModulFilter();
      alert(`Rentang tanggal diterapkan: ${tanggalMulaiFilter} s/d ${tanggalSelesaiFilter}`);
    }
    return;
  }

  // Filter metode bayar Riwayat
  const chipMetode = e.target.closest('#filter-metode-riwayat [data-filter-metode]');
  if (chipMetode) {
    metodeRiwayatAktif = chipMetode.dataset.filterMetode || 'SEMUA';
    document.querySelectorAll('#filter-metode-riwayat .chip-kategori').forEach(c => c.classList.remove('active'));
    chipMetode.classList.add('active');
    return renderRiwayatTransaksi();
  }

  // Hapus langsung dari ikon tong sampah kanan baris Riwayat
  const btnHapusRow = e.target.closest('[data-hapus-riwayat]');
  if (btnHapusRow) {
    e.stopPropagation();
    const idx = parseInt(btnHapusRow.dataset.hapusRiwayat, 10);
    const rList = ambilRiwayat();
    const trx = rList[idx];
    if (!trx || !confirm(`Hapus transaksi "${trx.tanggal}"?`)) return;
    rList.splice(idx, 1);
    simpanRiwayat(rList);
    refreshSemuaLaporan();
    return;
  }

  // Simpan edit harga per item di dalam preview struk
  const saveHargaBtn = e.target.closest('[data-save-harga]');
  if (saveHargaBtn) {
    const itemIdx = parseInt(saveHargaBtn.dataset.saveHarga, 10);
    const inp = elById(`struk-harga-${itemIdx}`);
    const rList = ambilRiwayat();
    const trx = rList[aktifRiwayatIdx];
    if (!trx || !trx.items?.[itemIdx]) return;
    trx.items[itemIdx].harga = Math.max(0, parseInt(inp?.value, 10) || 0);
    hitungUlangTotalTransaksi(trx);
    rList[aktifRiwayatIdx] = trx;
    simpanRiwayat(rList);
    renderPreviewStruk();
    refreshSemuaLaporan();
    return alert('✔️ Harga produk di struk & laporan diperbarui.');
  }

  // Klik kartu riwayat -> buka popup aksi
  const cardRiwayat = e.target.closest('#daftar-riwayat-container .item-riwayat-card');
  if (cardRiwayat) {
    const idx = parseInt(cardRiwayat.dataset.index, 10);
    const trx = ambilRiwayat()[idx];
    if (!trx) return;
    aktifRiwayatIdx = idx;
    elById('aksi-riwayat-judul').innerText = `Rp ${formatRupiah(trx.totalHarga || 0)}`;
    elById('aksi-riwayat-sub').innerText = `${trx.tanggal || '-'} • ${trx.metodeBayar || 'TUNAI'}`;
    return elById('modal-aksi-riwayat')?.classList.add('show');
  }

  // Pelunasan utang pelanggan
  const btnUtang = e.target.closest('[data-aksi-utang="bayar"]');
  if (btnUtang) {
    const idx = parseInt(btnUtang.dataset.idx, 10);
    const uList = ambilUtang();
    const u = uList[idx];
    if (!u || u.lunas) return;
    const input = prompt(`Nominal pembayaran utang ${u.pelanggan} (Sisa Rp ${formatRupiah(u.sisa)}):`, String(u.sisa));
    if (input === null) return;
    const bayar = parseInt(input, 10);
    if (isNaN(bayar) || bayar <= 0) return alert('Nominal tidak valid.');
    const dibayar = Math.min(u.sisa, bayar);
    u.sisa -= dibayar;
    if (u.sisa <= 0) { u.sisa = 0; u.lunas = true; }
    simpanUtang(uList);

    const rList = ambilRiwayat();
    rList.unshift({
      tanggal: waktuSekarangLabel(),
      isoTanggal: new Date().toISOString(),
      metodeBayar: 'PELUNASAN_KREDIT',
      status: 'Lunas',
      items: [{ nama: `Pelunasan Utang - ${u.pelanggan}`, kode: u.id, harga: dibayar, beli: 0, qty: 1 }],
      totalItem: 1, totalHarga: dibayar, totalModal: 0
    });
    simpanRiwayat(rList);
    renderDaftarUtang();
    refreshSemuaLaporan();
    return alert(`✔️ Pembayaran Rp ${formatRupiah(dibayar)} tercatat.`);
  }

  // Tab Kasir
  const tabBtn = e.target.closest('#btn-katalog, #btn-kalkulator, #btn-digital');
  if (tabBtn) {
    const map = { 'btn-katalog': 'konten-katalog', 'btn-kalkulator': 'konten-kalkulator', 'btn-digital': 'konten-digital' };
    document.querySelectorAll('#halaman-kasir .tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('#halaman-kasir .content-section').forEach(k => k.classList.remove('active'));
    tabBtn.classList.add('active');
    elById(map[tabBtn.id])?.classList.add('active');
    return;
  }

  // Bottom Nav
  const navBtn = e.target.closest('.bottom-nav .nav-item');
  if (navBtn) { e.preventDefault(); bukaHalaman(navBtn.dataset.target, navBtn); return; }

  // Triggers modal
  if (e.target.closest('#btn-buka-pilihan-kilat')) return elById('modal-pilihan-kilat')?.classList.add('show');
  if (e.target.closest('#btn-opsi-permanen')) { e.preventDefault(); return bukaFormKilat('permanen'); }
  if (e.target.closest('#btn-opsi-sementara')) { e.preventDefault(); return bukaFormKilat('sementara'); }
  if (e.target.closest('#btn-buka-tambah')) {
    editIndex = -1; elById('form-produk')?.reset();
    elById('judul-form-produk').innerText = 'Tambah Produk Baru';
    elById('btn-simpan-form').innerText = 'Simpan Produk';
    return bukaHalaman('halaman-tambah-produk');
  }
  if (e.target.closest('#btn-kembali-produk')) return bukaHalaman('halaman-produk');

  // Tutup modal umum
  const closeBtn = e.target.closest(
    '#btn-tutup-keranjang, #btn-tutup-pilihan-kilat, #btn-tutup-form-kilat, #btn-tutup-modal-sukses, ' +
    '#btn-modal-tutup-saja, #btn-tutup-stiker, #btn-tutup-aksi-riwayat, #btn-tutup-preview-struk, ' +
    '#btn-tutup-detail-riwayat, #btn-tutup-edit-riwayat'
  );
  if (closeBtn) return closeBtn.closest('.modal-overlay')?.classList.remove('show');

  // Chip kategori katalog
  const chip = e.target.closest('.chip-kategori:not([data-filter-metode]):not([data-global-waktu])');
  if (chip) { kategoriAktifKasir = chip.dataset.kategori || 'Semua'; return renderDaftarProduk(); }

  // Aksi produk / stok / qty
  const aksiEl = e.target.closest('[data-aksi]');
  if (!aksiEl) return;
  const aksi = aksiEl.dataset.aksi, idx = parseInt(aksiEl.dataset.index, 10);

  if (aksi === 'hapus' && confirm('Hapus produk?')) { daftarProduk.splice(idx, 1); simpanProdukDb(); renderDaftarProduk(); }
  else if (aksi === 'edit') {
    const p = daftarProduk[idx]; if (!p) return;
    editIndex = idx;
    elById('input-nama').value = p.nama; elById('input-kategori').value = p.kategori || 'Umum';
    elById('input-beli').value = p.beli; elById('input-jual').value = p.jual;
    elById('input-stok').value = p.stok; elById('input-barcode').value = p.kode;
    elById('judul-form-produk').innerText = 'Edit Produk'; elById('btn-simpan-form').innerText = 'Update Produk';
    bukaHalaman('halaman-tambah-produk');
  } else if (aksi === 'barcode') {
    const p = daftarProduk[idx]; if (!p) return;
    produkBarcodeAktif = p;
    elById('stiker-nama').innerText = p.nama;
    elById('stiker-harga').innerText = 'Rp ' + formatRupiah(p.jual);
    if (typeof JsBarcode === 'function') JsBarcode('#stiker-barcode', p.kode, { format: 'CODE128', width: 1.4, height: 38, displayValue: true });
    elById('modal-stiker')?.classList.add('show');
  } else if (aksi === 'qty') ubahQty(idx, parseInt(aksiEl.dataset.delta, 10));
  else if (aksi === 'tambah-stok') {
    const t = parseInt(prompt('Jumlah stok masuk:', '10'), 10);
    if (!isNaN(t) && t > 0) { daftarProduk[idx].stok += t; simpanProdukDb(); renderManajemenStok(); renderDaftarProduk(); }
  }
});

// Tombol aksi di dalam Popup Riwayat
elById('btn-aksi-print')?.addEventListener('click', () => {
  const trx = ambilRiwayat()[aktifRiwayatIdx];
  elById('modal-aksi-riwayat')?.classList.remove('show');
  prosesCetakStrukObj(trx);
});

elById('btn-aksi-tampil-struk')?.addEventListener('click', () => {
  elById('modal-aksi-riwayat')?.classList.remove('show');
  renderPreviewStruk();
  elById('modal-preview-struk')?.classList.add('show');
});

elById('btn-aksi-detail')?.addEventListener('click', () => {
  const trx = ambilRiwayat()[aktifRiwayatIdx];
  elById('modal-aksi-riwayat')?.classList.remove('show');
  if (!trx) return;
  const laba = (trx.totalHarga || 0) - (trx.totalModal || 0);
  elById('isi-detail-riwayat').innerHTML = `
    <div class="detail-riwayat-row"><span>Tanggal</span><b>${trx.tanggal || '-'}</b></div>
    <div class="detail-riwayat-row"><span>Metode Bayar</span><b>${trx.metodeBayar || 'TUNAI'}</b></div>
    <div class="detail-riwayat-row"><span>Status</span><b>${trx.status || 'Lunas'}</b></div>
    ${trx.pelanggan ? `<div class="detail-riwayat-row"><span>Pelanggan</span><b>${trx.pelanggan}</b></div>` : ''}
    ${trx.metodeBayar === 'KREDIT' ? `
      <div class="detail-riwayat-row"><span>DP</span><b>Rp ${formatRupiah(trx.dp || 0)}</b></div>
      <div class="detail-riwayat-row"><span>Sisa Utang</span><b style="color:#dc2626;">Rp ${formatRupiah(trx.sisaUtang || 0)}</b></div>` : ''}
    ${(trx.items || []).map(x => `<div class="detail-riwayat-row"><span>${x.nama} (${x.qty || 1}x @ Rp ${formatRupiah(x.harga || 0)})</span><b>Rp ${formatRupiah((x.harga || 0) * (x.qty || 1))}</b></div>`).join('')}
    <div class="detail-riwayat-row"><span>Modal</span><b>Rp ${formatRupiah(trx.totalModal || 0)}</b></div>
    <div class="detail-riwayat-row"><span>Estimasi Laba</span><b style="color:#16a34a;">Rp ${formatRupiah(laba)}</b></div>
    <div class="detail-riwayat-row"><span>Total</span><b style="color:#007bff;">Rp ${formatRupiah(trx.totalHarga || 0)}</b></div>
  `;
  elById('modal-detail-riwayat')?.classList.add('show');
});

elById('btn-aksi-edit')?.addEventListener('click', () => {
  const trx = ambilRiwayat()[aktifRiwayatIdx];
  elById('modal-aksi-riwayat')?.classList.remove('show');
  if (!trx) return;
  elById('edit-trx-metode').value = trx.metodeBayar || 'TUNAI';
  elById('edit-trx-status').value = trx.status || 'Lunas';
  elById('edit-trx-pelanggan').value = trx.pelanggan || '';
  elById('edit-trx-dp').value = trx.dp ?? 0;
  elById('edit-trx-sisa').value = trx.sisaUtang ?? 0;
  elById('edit-trx-total').value = trx.totalHarga ?? 0;
  elById('modal-edit-riwayat')?.classList.add('show');
});

elById('form-edit-riwayat')?.addEventListener('submit', e => {
  e.preventDefault();
  const rList = ambilRiwayat();
  const trx = rList[aktifRiwayatIdx];
  if (!trx) return;
  trx.metodeBayar = elById('edit-trx-metode').value;
  trx.status = elById('edit-trx-status').value;
  const plg = (elById('edit-trx-pelanggan').value || '').trim();
  if (plg) trx.pelanggan = plg; else delete trx.pelanggan;
  trx.dp = Math.max(0, parseInt(elById('edit-trx-dp').value, 10) || 0);
  trx.sisaUtang = Math.max(0, parseInt(elById('edit-trx-sisa').value, 10) || 0);
  trx.totalHarga = Math.max(0, parseInt(elById('edit-trx-total').value, 10) || 0);
  rList[aktifRiwayatIdx] = trx;
  simpanRiwayat(rList);
  elById('modal-edit-riwayat')?.classList.remove('show');
  refreshSemuaLaporan();
  alert('✔️ Transaksi diperbarui.');
});

elById('btn-aksi-share')?.addEventListener('click', () => {
  const trx = ambilRiwayat()[aktifRiwayatIdx];
  elById('modal-aksi-riwayat')?.classList.remove('show');
  prosesBagikanStrukShare(trx);
});

elById('btn-aksi-hapus')?.addEventListener('click', () => {
  const rList = ambilRiwayat();
  const trx = rList[aktifRiwayatIdx];
  if (!trx || !confirm(`Hapus transaksi "${trx.tanggal}"?`)) return;
  rList.splice(aktifRiwayatIdx, 1);
  simpanRiwayat(rList);
  aktifRiwayatIdx = -1;
  elById('modal-aksi-riwayat')?.classList.remove('show');
  refreshSemuaLaporan();
});

// Tombol Print & Share di modal struk & modal sukses
elById('btn-print-action')?.addEventListener('click', () => window.print());
elById('btn-modal-cetak-struk')?.addEventListener('click', () => prosesCetakStrukObj(transaksiTerakhir));
elById('btn-modal-bagikan-struk')?.addEventListener('click', () => prosesBagikanStrukShare(transaksiTerakhir));
elById('btn-preview-cetak')?.addEventListener('click', () => prosesCetakStrukObj(ambilRiwayat()[aktifRiwayatIdx]));
elById('btn-preview-share')?.addEventListener('click', () => prosesBagikanStrukShare(ambilRiwayat()[aktifRiwayatIdx]));

// Bagikan stiker barcode CSV
elById('btn-share-action')?.addEventListener('click', () => {
  if (!produkBarcodeAktif) return;
  const p = produkBarcodeAktif;
  const csvContent = "data:text/csv;charset=utf-8,Nama,SKU,Harga\n" 
    + `"${p.nama}","${p.kode}","${p.jual}"`;
  const encodedUri = encodeURI(csvContent);
  const a = document.createElement("a");
  a.setAttribute("href", encodedUri);
  a.setAttribute("download", `barcode-${p.nama.replace(/\s+/g, '_')}.csv`);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
});

/* --- [BACKUP] PROFIL TOKO, JSON BACKUP/RESTORE, & RESET --- */
function muatProfilToko() {
  const p = JSON.parse(localStorage.getItem('profilToko')) || {
    nama: 'MINI STORE', alamat: 'Jl. Raya Perdagangan No. 88', footer: 'Terima Kasih Atas Kunjungan Anda!'
  };
  if (elById('set-nama-toko')) elById('set-nama-toko').value = p.nama;
  if (elById('set-alamat-toko')) elById('set-alamat-toko').value = p.alamat;
  if (elById('set-footer-struk')) elById('set-footer-struk').value = p.footer;
  const h = document.querySelector('.nama-toko h2');
  if (h) h.innerText = p.nama;
}

elById('form-pengaturan-toko')?.addEventListener('submit', e => {
  e.preventDefault();
  localStorage.setItem('profilToko', JSON.stringify({
    nama: elById('set-nama-toko').value,
    alamat: elById('set-alamat-toko').value,
    footer: elById('set-footer-struk').value
  }));
  muatProfilToko();
  alert('✔️ Profil toko tersimpan!');
});

elById('btn-backup-json')?.addEventListener('click', () => {
  const payload = {
    app: 'MINI_STORE_POS',
    waktuBackup: new Date().toISOString(),
    dataProduk: daftarProduk,
    dataRiwayat: ambilRiwayat(),
    dataUtang: ambilUtang(),
    profilToko: JSON.parse(localStorage.getItem('profilToko')) || null
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `backup-mini-store-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
});

const inpRestore = elById('input-restore-json');
elById('btn-restore-json')?.addEventListener('click', () => { if (inpRestore) { inpRestore.value = ''; inpRestore.click(); } });
inpRestore?.addEventListener('change', function() {
  const f = this.files && this.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = ev => {
    try {
      const d = JSON.parse(ev.target.result);
      if (!Array.isArray(d.dataProduk) && !Array.isArray(d.dataRiwayat) && !Array.isArray(d.dataUtang)) {
        return alert('❌ Format JSON tidak sesuai.');
      }
      if (!confirm('Pulihkan data dari file JSON? Data saat ini akan diganti.')) return;
      if (Array.isArray(d.dataProduk)) localStorage.setItem('dataProduk', JSON.stringify(d.dataProduk));
      if (Array.isArray(d.dataRiwayat)) localStorage.setItem('dataRiwayat', JSON.stringify(d.dataRiwayat));
      if (Array.isArray(d.dataUtang)) localStorage.setItem('dataUtang', JSON.stringify(d.dataUtang));
      if (d.profilToko) localStorage.setItem('profilToko', JSON.stringify(d.profilToko));
      alert('✔️ Data berhasil dipulihkan!'); location.reload();
    } catch (_) { alert('❌ File JSON rusak.'); }
  };
  r.readAsText(f);
});

elById('btn-reset-pabrik')?.addEventListener('click', () => {
  if (confirm('HAPUS SEMUA DATA?') && prompt('Ketik "HAPUS":') === 'HAPUS') {
    localStorage.clear();
    location.reload();
  }
});

/* --- [BOOT] INISIALISASI AWAL --- */
muatProfilToko();
renderDaftarProduk();
perbaruiTampilanKeranjang();

pastikanElemenFilterTanggal('dasbor-section-filter');
renderDasbor();
renderDaftarUtang();
sinkronFormKredit();
sinkronDigital();