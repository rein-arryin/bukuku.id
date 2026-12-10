# BukuKu.id — Aplikasi Pembukuan SAK EMKM & Kasir UMKM

**BukuKu.id** adalah aplikasi web pembukuan akuntansi (*double-entry* berbasis **SAK EMKM**) dan kasir (POS) multi-tenant yang dirancang untuk **UMKM** di Indonesia (bidang **Jasa**, **Dagang**, dan **Manufaktur**).

Dibangun dengan **Next.js 16 (App Router)**, **TypeScript**, **Tailwind CSS**, dan **Prisma + PostgreSQL**.

---

## Fitur Utama

### 1. Multi-Tenant & Auto-COA Sesuai Jenis Usaha
- Isolasi data penuh per organisasi (`id_organisasi`).
- Registrasi usaha baru otomatis menyiapkan **Daftar Akun (COA)** sesuai karakteristik usaha:
  - **Jasa:** Pendapatan Jasa & Biaya Langsung Jasa.
  - **Dagang:** Persediaan Barang Dagang (`1-1007`), Penjualan Barang Dagang, dan HPP (`5-1001`).
  - **Manufaktur:** Persediaan 3 tahap (Bahan Baku, WIP, Barang Jadi), BTKL, BOP, dan HPP.
- Otomatis mengisi master Pajak (`PPN 11%`, `PPh 23`, `0%`), Satuan, 12 Periode Akuntansi tahun berjalan (`Terbuka`), master Barang awal, dan Pemasok default.

### 2. Kontrol Akses Berbasis Peran (RBAC)
| Peran | Hak Akses |
| :--- | :--- |
| **Pemilik (`Owner`)** | Akses penuh seluruh modul: Ringkasan & Grafik Laba Rugi, Kasir, Pembelian, Validasi, Jurnal Pembelian, Posting Jurnal, Catat Beban, Daftar Akun (COA), Buku Besar, Laporan Keuangan, Audit Trail, dan **Kelola Karyawan**. |
| **Manajer (`Manager`)** | Akses penuh operasional akuntansi: Ringkasan, Kasir, Pembelian, Validasi Transaksi, Jurnal Pembelian & Jurnal Pembalik, Posting Jurnal, Catat Beban, Daftar Akun (COA), Buku Besar, Laporan Keuangan, dan Audit Trail. |
| **Kasir / Staf (`Staff`)** | Akses **Kasir Penjualan (POS)** real-time, input/ajukan transaksi pembelian, serta melihat ringkasan transaksinya sendiri. |

### 3. Kasir Penjualan Real-Time (POS) & HPP Otomatis
- Mendukung metode pembayaran **Tunai**, **QRIS**, dan **Transfer Bank**, lengkap dengan struk siap cetak.
- **Dagang & Manufaktur:** Baris item menggunakan pemilih produk dari **Master Barang** (menampilkan kode barang, stok terkini, HPP/modal, serta peringatan stok/margin). Saat penjualan disimpan, sistem otomatis:
  - Membentuk jurnal **Penjualan** (`Debit Kas/Bank`, `Kredit Pendapatan`).
  - Membentuk jurnal **HPP & Persediaan** (`Debit HPP 5-1001`, `Kredit Persediaan`) sebesar `qty × harga_beli`.
  - Mengurangi stok barang di master secara atomik.
- **Jasa:** Mendukung input item layanan bebas beserta tombol item cepat.

### 4. Alur Pembelian ke Buku Besar (*Purchase-to-Ledger*)
1. **Input Pembelian (`/dashboard/transaksi`):** Simpan sebagai `Draft` atau ajukan validasi, lengkap dengan unggah dokumen pendukung (PDF/JPG/PNG maks. 5 MB dengan verifikasi *magic bytes*).
2. **Validasi Transaksi (`/dashboard/validasi`):** Pemeriksaan **8 cek sistem otomatis** sebelum `Manager`/`Owner` menyetujui (`Disetujui` → membentuk jurnal `Draft`), mengembalikan untuk perbaikan, atau menolak transaksi.
3. **Jurnal Otomatis & Jurnal Pembalik (`/dashboard/jurnal-pembelian`):** Tinjau jurnal draft pembelian; koreksi jurnal yang sudah `Posted` dilakukan aman melalui **Jurnal Pembalik**.
4. **Posting Jurnal (`/dashboard/posting-jurnal`):** Pemeriksaan **7 cek akhir** (anti *double-posting*, keseimbangan Debit = Kredit, periode terbuka), lalu posting atomik ke Buku Besar, saldo COA, dan penambahan stok master Barang.

### 5. Beban Operasional, Buku Besar, Laporan Keuangan & Audit Trail
- **Catat Beban Operasional (`/dashboard/beban`):** Langsung membentuk dan memposting jurnal beban SAK EMKM.
- **Buku Besar (`/dashboard/buku-besar`):** Mutasi debit/kredit dan saldo berjalan per akun COA yang dihitung hanya dari jurnal berstatus `Posted`.
- **Laporan Keuangan (`/dashboard/laporan`):** **Laba Rugi**, **Posisi Keuangan (Neraca)**, dan **Catatan atas Laporan Keuangan (CALK)** siap cetak/ekspor.
- **Grafik Laba Rugi Owner (`/dashboard`):** Visualisasi pendapatan, HPP & beban, serta laba bersih (Harian, Mingguan, Bulanan).
- **Audit Trail (`/dashboard/audit-trail`):** Log aktivitas *immutable* (*read-only*) untuk seluruh aktivitas pengguna dan riwayat validasi transaksi.

---

## Cara Menjalankan di Lokal

### Prasyarat
- **Node.js** versi `>= 20.9` (disarankan **Node.js 22**)
- **PostgreSQL** versi `16+`

### Langkah-Langkah

1. **Masuk ke folder proyek & instal dependensi**
   ```bash
   cd BukuKu-ID-main
   npm install
   ```

2. **Siapkan file `.env`**
   Salin dari `.env.example`:
   ```bash
   cp .env.example .env
   ```
   Sesuaikan isi `.env` dengan koneksi PostgreSQL lokal Anda:
   ```env
   DATABASE_URL="postgresql://USER:PASSWORD@127.0.0.1:5432/bukuku?schema=public"
   DIRECT_URL="postgresql://USER:PASSWORD@127.0.0.1:5432/bukuku?schema=public"
   JWT_SECRET="ganti-dengan-secret-acak-minimal-32-karakter"
   COOKIE_SECURE="false"
   ```
   > Pastikan database `bukuku` sudah dibuat di PostgreSQL lokal Anda (mis. `createdb bukuku`).

3. **Sinkronkan skema database & isi data demo**
   ```bash
   npx prisma generate
   npm run db:push
   npm run db:seed
   ```

4. **Jalankan server development**
   ```bash
   npm run dev
   ```
   Buka aplikasi di browser: **[http://localhost:3000](http://localhost:3000)**

---

### Daftar Script npm

| Perintah | Fungsi |
| :--- | :--- |
| `npm run dev` | Menjalankan Next.js development server di `http://localhost:3000` |
| `npm run build` | Membangun aplikasi untuk produksi |
| `npm run start` | Menjalankan hasil build produksi |
| `npm run db:push` | Menyinkronkan `prisma/schema.prisma` ke PostgreSQL |
| `npm run db:seed` | Mereset seluruh data database dan mengisi ulang akun & data demo |
| `npm run db:studio` | Membuka Prisma Studio untuk inspeksi database |

---

## Akun Testing (Data Demo)

Setelah menjalankan `npm run db:seed`, database berisi organisasi demo **UD Berkah Mandiri** (Jenis Usaha: **Dagang**) dengan **3 akun testing** berikut:

> **Password untuk semua akun testing:** `password123`

| Username | Nama Lengkap | Peran (`Role`) | Fokus Pengujian |
| :--- | :--- | :--- | :--- |
| `budi_owner` | Budi Santoso | **Owner** | Akses penuh, Grafik Laba Rugi, Kelola Karyawan, Laporan Keuangan, COA, Posting & Audit Trail |
| `citra_manager` | Citra Kirana | **Manager** | Validasi Pembelian, Jurnal Pembelian/Pembalik, Posting Jurnal, Catat Beban, Buku Besar & Laporan |
| `dani_staff` | Dani Ramadhan | **Staff (Kasir)** | Kasir Penjualan (pilih produk master Barang → HPP & stok otomatis), input & ajukan Pembelian |

### Ringkasan Data Demo yang Sudah Terisi
Agar tampilan dashboard, grafik, buku besar, dan laporan tidak kosong saat pertama kali login, seeder sudah mengisi data realistis yang seimbang sesuai SAK EMKM:
- **Modal Awal:** Rp 75.000.000 (Kas Utama Rp 25.000.000 & Bank Operasional Rp 50.000.000).
- **Master Barang (5 produk aktif):** `BRG-001` s.d. `BRG-005` dengan stok siap pakai di Kasir.
- **Pembelian:** 2 pembelian `Diposting` (1 Transfer Bank lunas, 1 Kredit/Utang Usaha Rp 3.900.000), 1 pembelian `Menunggu Validasi`, dan 1 `Draft`.
- **Penjualan Kasir:** 6 transaksi penjualan `Diposting` (oleh `dani_staff`, `citra_manager`, dan `budi_owner`) lengkap dengan jurnal HPP & pengurangan stok otomatis.
- **Beban Operasional:** 3 transaksi beban `Diposting` (Listrik/Air/Internet, Sewa, Promosi — total Rp 1.200.000).
- **Laporan Keuangan:** Laba Rugi terisi (Pendapatan Rp 7.820.000, HPP Rp 6.223.000, Beban Rp 1.200.000, Laba Bersih Rp 397.000) dan Neraca seimbang (Total Aset = Liabilitas + Ekuitas = Rp 79.297.000).

> Ingin mengembalikan database ke kondisi awal demo kapan saja? Jalankan ulang `npm run db:seed`.
