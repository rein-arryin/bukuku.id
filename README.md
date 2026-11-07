# BukuKu.id - Aplikasi Pembukuan & Kasir UMKM Praktis

Aplikasi pembukuan digital dan kasir modern yang dirancang khusus untuk kemudahan pemilik usaha, manajer, dan kasir UMKM (Usaha Mikro, Kecil, dan Menengah) di Indonesia.

---

## 🌟 Fitur Utama BukuKu.id

### 1. Peran Pengguna Sesuai Operasional Riil (RBAC)
- **Kasir & Staf (Staff / Cashier):**
  - Akses input transaksi penjualan langsung (*real-time input*) saat menerima pesanan pelanggan.
  - Pilihan metode pembayaran fleksibel: **Tunai**, **QRIS**, dan **Transfer Bank**.
  - Bebas dari kerumitan pengaturan akun akuntansi atau manajemen sistem.
- **Pemilik Usaha (Owner):**
  - Akses penuh memantau omzet penjualan dan rekap transaksi harian.
  - **Ekspor & Cetak Laporan Keuangan:** Tombol 1-klik untuk mengunduh laporan ke format **Excel / CSV** dan **Cetak Ringkasan**.
  - Manajemen tim: Menambah akun kasir dan manajer baru.
- **Manajer (Manager):**
  - Akses memantau laporan analitik dan rekap penjualan (*view-only*).

### 2. Antarmuka Bersih & Bebas Jargon Teknis
- Terminologi akuntansi telah disederhanakan:
  - Menggunakan istilah **Daftar Akun** (bukan *Chart of Accounts / COA*).
  - Menggunakan istilah **Catat Penjualan / Transaksi** (bukan *Input Journal Entry*).
- Menghilangkan seluruh elemen debug, kode SQL, dan jargon teknis pengembang dari antarmuka pengguna.

### 3. Dukungan Karakteristik 3 Jenis Usaha UMKM
- **Jasa (Services):** Pencatatan pendapatan jasa dan biaya operasional langsung.
- **Dagang (Retail):** Kasir penjualan toko, persediaan barang dagang, dan HPP.
- **Manufaktur (Production):** Konversi persediaan bahan baku, tenaga kerja langsung, dan overhead pabrik (BOP).

---

## 🚀 Panduan Menjalankan Aplikasi

```bash
# Masuk ke folder proyek
cd C:\Users\ACER\.gemini\antigravity\scratch\umkm-accounting

# Jalankan server
npm run start -- -p 3000
```
Buka di browser: **`http://localhost:3000`**

### 🧪 Akun Demo Siap Pakai (Password: `password123`)

| Username | Peran | Akses di Dashboard |
| :--- | :--- | :--- |
| `dani_staff` | **Kasir / Staf** | Input transaksi penjualan pelanggan langsung (Real-Time POS) |
| `budi_owner` | **Pemilik Usaha (Owner)** | Akses penuh, Rekap Penjualan, Unduh Laporan (CSV/Excel), Cetak Laporan |
| `citra_manager`| **Manajer** | Pantau rekap penjualan & analisis (View Only) |
