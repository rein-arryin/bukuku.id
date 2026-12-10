# Laporan QA Final BukuKu.id

## 1. Ringkasan

- **Status Siap Deploy:** **SIAP DENGAN CATATAN** (seluruh **5 temuan Kritis**, masalah *dead code* `next build`, pemotongan stok/HPP POS, dan pemetaan `PPh 23` sudah diperbaiki; tersisa **4 temuan Tinggi** terkait *rate limiting*/CSRF, filter omzet Dashboard, serta penyesuaian UI/UX responsivitas modal dan tipografi sebelum rilis produksi penuh).
- **Total Perbaikan yang Sudah Diterapkan:** **23 kelompok perbaikan** keamanan, integritas database/akuntansi, dependensi, dan UI/UX (rincian di Bab 7).
- **Jumlah Temuan Terbuka per Tingkat:**
  - **Kritis (0):** Seluruh temuan Kritis telah diselesaikan dan diverifikasi.
  - **Tinggi (4):**
    1. Dashboard menjumlahkan semua tipe dan status transaksi sebagai omzet.
    2. Tidak ada *rate limiting* pada endpoint login maupun proteksi CSRF eksplisit.
    3. Sebanyak 8 modal tersisa belum memiliki kelas `max-h-[90vh] overflow-y-auto`.
    4. Dominasi ukuran font `< 14px` serta kontras warna putih pada beberapa tombol/badge berada di bawah standar WCAG AA.
  - **Sedang (7):**
    1. Tidak ada dialog konfirmasi pada aksi hapus draft/dokumen, *reject* validasi, dan *auto-balance* COA.
    2. Filter tanggal dan search di `/dashboard/validasi` tidak otomatis memicu refresh, dan `selectedDetail` tidak di-reset saat daftar kosong.
    3. Tahun pada filter masih *hardcoded* `2024–2026` di halaman COA, Buku Besar, dan Laporan.
    4. Judul tab browser bersifat statis di seluruh halaman.
    5. Pesan error modal *quick-add* di `/dashboard/transaksi` tidak muncul di dalam *overlay* modal.
    6. Kelas Tailwind v4 non-standar (`shadow-xs`, `backdrop-blur-xs`, `w-4.5`) dipakai di kode dengan Tailwind CSS `v3.4.1`.
    7. Tombol submit *quick-add* pemasok/barang di `/dashboard/transaksi` belum memiliki state `disabled` saat proses berlangsung.
  - **Rendah (3):**
    1. *Dead code* modal karyawan di `src/app/dashboard/page.tsx`.
    2. Komponen *legacy* `DashboardNavbar.tsx` masih tersisa.
    3. Penyimpanan file lokal di direktori `uploads/` tidak cocok untuk lingkungan *serverless ephemeral*.

---

## 2. Lingkungan Uji

- **Tech Stack:**
  - Framework: Next.js `14.2.15`, React `18`, TypeScript `5`
  - Styling: Tailwind CSS `3.4.1`
  - ORM & Database: Prisma `6.19.3`, PostgreSQL (`prisma dev` lokal port `51214`)
  - Keamanan & Autentikasi: `bcryptjs`, `jose`
- **Cara Menjalankan Aplikasi Lokal:**
  1. `node "node_modules\prisma\build\index.js" dev`
  2. `node "node_modules\prisma\build\index.js" db push`
  3. `node "node_modules\tsx\dist\cli.mjs" prisma/seed.ts`
  4. `node "node_modules\next\dist\bin\next" dev`
- **Akun Uji (password seluruh akun: `password123`):**
  - **Jasa (`CV Solusi Digital Mandiri`):** `budi_owner`, `citra_manager`, `dani_staff`
  - **Dagang (`Toko Berkah Mart`):** `eko_owner`, `fani_staff`
  - **Manufaktur (`PT Nusantara Agro Pangan`):** `hendra_owner`, `ira_manager`, `bambang_staff`
- **Cakupan Layar & Metode Verifikasi:**
  - Ukuran layar uji: `360px`, `390px`, `768px`, `1024px`, `1280px`, `1920px`.
  - Metode: Audit kode seluruh handler tombol/form, kelas responsif CSS/DOM, *probe* HTTP terhadap ke-14 rute UI, serta uji alur API end-to-end langsung pada server lokal.
  - **Catatan Keterbatasan:** Playwright tidak terpasang di lingkungan uji ini, sehingga verifikasi klik visual di browser dilakukan melalui inspeksi kode handler dan pengujian endpoint HTTP langsung.

---

## 3. Daftar Halaman & Tombol yang Diuji

| Halaman | Peran | Elemen | Hasil | Catatan |
| :--- | :--- | :--- | :--- | :--- |
| `/` | Publik | Navbar, hamburger mobile, tombol CTA, 6 kapsul usaha/peran, akordeon Q&A | 🔧 Diperbaiki | Header 6 kartu ditambah `flex-wrap`; transisi fade & scroll mentok Q&A/Hubungi Kami ✅ OK |
| `/login` | Publik | Form masuk, toggle lihat sandi, tombol `← Kembali` | 🔧 Diperbaiki | Validasi tipe string & urutan `verifyPassword` diperbaiki di API |
| `/register` | Publik | Form daftar usaha + Owner, pilih jenis usaha, toggle sandi, `← Kembali` | 🔧 Diperbaiki | Atribut `minLength` (3/6) ditambahkan pada username & password |
| `/dashboard` | Owner, Manager, Staff | KPI, grafik Laba Rugi (Owner), modal kasir & metode bayar (Staff), filter & CSV/cetak (Manager), tombol hapus | 🔧 Diperbaiki | Tombol metode bayar modal kasir (`grid-cols-1 sm:grid-cols-3`, `min-h-[44px]`), link Laporan `<Link>` ✅ OK; kartu total omzet masih campur tipe/status ❌ Perlu Perhatian |
| `/dashboard/kasir` | Owner, Manager, Staff | Input item & stepper Qty, metode bayar, simpan pesanan, cetak struk | 🔧 Diperbaiki | `overflow-x-auto` tabel item, `handleQtyChange` bisa hapus angka `1` + clamp `onBlur`, & label role dinamis 🔧 Diperbaiki |
| `/dashboard/transaksi` | Owner, Manager, Staff | Form pembelian, `inputMode`, upload/preview/hapus dokumen, 2 modal tambah cepat, hapus Draft | 🔧 Diperbaiki / ❌ Gagal | `overflow-x-auto` modal view, `max-h-[90vh] overflow-y-auto` 2 modal, `inputMode` tabel, & `disabled={docUploading}` 🔧 Diperbaiki; hapus draft/dokumen tanpa konfirmasi & tombol submit modal tambah cepat tanpa `disabled` ❌ Gagal |
| `/dashboard/coa` | Owner, Manager | Filter periode/kelompok, tambah/edit/hapus COA, `Auto-Balance`, ekspor CSV | 🔧 Diperbaiki / ❌ Gagal | Validasi backend tolak `saldo_awal < 0` & non-string 🔧 Diperbaiki; `Auto-Balance` tanpa konfirmasi & `onDelete: Cascade` COA berjurnal ❌ Gagal |
| `/dashboard/validasi` | Owner, Manager | Antrean, filter, preview dokumen/jurnal, 8 cek otomatis, `Setujui`/`Kembalikan`/`Tolak` | ❌ Gagal | Filter tanggal tidak auto-trigger, `selectedDetail` tidak reset saat kosong, & `Tolak` permanen tanpa konfirmasi |
| `/dashboard/jurnal-pembelian` | Owner, Manager | Daftar jurnal Draft/Posted, simpan catatan Draft, `Buat Jurnal Pembalik`, cetak | ✅ OK | Alur jurnal pembalik & kunci catatan Posted berjalan baik; pembalikan belum *rollback* stok (Bab 8) |
| `/dashboard/posting-jurnal` | Owner, Manager | Antrean posting, 7 cek pre-posting, preview dokumen, konfirmasi `Posting Jurnal` | ✅ OK | Konfirmasi modal & proteksi *double-posting* berjalan baik |
| `/dashboard/buku-besar` | Owner, Manager | Filter bulan/tahun/kelompok/akun, tombol `Cari`, grafik saldo, tabel mutasi | 🔧 Diperbaiki | Label tombol `"Search"` diubah menjadi `"Cari"`; mutasi & saldo berjalan ✅ OK |
| `/dashboard/laporan` | Owner, Manager | Tab Laba Rugi, Posisi Keuangan (Neraca), CALK, filter tahun, ekspor CSV & cetak | 🔧 Diperbaiki / ❌ Gagal | `reportError` + tombol `Coba Lagi` & `<em>going concern/historical cost</em>` 🔧 Diperbaiki; tahun filter *hardcoded* `2024–2026` & bug Neraca lintas bulan ❌ Gagal |
| `/dashboard/audit-trail` | Owner, Manager | Filter preset/tanggal/cari, timeline 6 tahap pembelian, tabel log *read-only* | ✅ OK | Filter, timeline, & log *read-only* berjalan baik |
| `/dashboard/karyawan` | Owner | Tabel anggota, tambah/edit/reset password/nonaktifkan/hapus karyawan | ✅ OK | Proteksi Owner aktif terakhir & soft/hard delete berjalan baik |
| Komponen Global (`DashboardShell`, `SupportHelpModal`, `TransactionRoadmap`) | Semua | Sidebar + scroll persistence, *drawer* mobile, modal bantuan, legenda *roadmap* | 🔧 Diperbaiki | Tombol *drawer* mobile `44px`, jam layanan Senin–Jum'at di `SupportHelpModal`, & hapus duplikat legenda hijau di `TransactionRoadmap` |

---

## 4. Uji Alur & Perhitungan

### A. Hasil Uji API & Database 3 Perusahaan (Periode Desember 2026)

| Perusahaan | Sektor | Pendapatan | Beban | Laba Bersih | Total Aset = Pasiva | Status Neraca |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `CV Solusi Digital Mandiri` | Jasa | Rp 17.500.000 | Rp 7.850.000 | Rp 9.650.000 | Rp 61.110.000 | `is_seimbang: true` |
| `Toko Berkah Mart` | Dagang | Rp 16.200.000 | Rp 6.150.000 | Rp 10.050.000 | Rp 53.110.000 | `is_seimbang: true` |
| `PT Nusantara Agro Pangan` | Manufaktur | Rp 25.500.000 | Rp 12.350.000 | Rp 13.150.000 | Rp 96.250.000 | `is_seimbang: true` |

### B. Uji Alur End-to-End Live (Akun Uji Sementara — Dibersihkan Setelah Uji)

Pengujian dijalankan langsung terhadap `http://localhost:3000` dengan mendaftarkan tenant uji baru `QA E2E Dagang Test`, menjalankan transaksi lengkap, lalu menghapus tenant uji:
1. `POST /api/auth/register` (`Dagang`, auto-COA + master defaults) → HTTP `201` (berhasil + cookie sesi diterbitkan).
2. `POST /api/transaksi` (Penjualan POS Tunai Rp `500.000`, 2x Rp `250.000`) → HTTP `201` (Debit Kas `1-1001` = Rp 500.000, Kredit Penjualan `4-1001` = Rp 500.000).
3. `POST /api/pembelian` (Draft 10 unit @ Rp `20.000` + PPN `11%` = Rp `222.000`) → HTTP `201`, diikuti `POST /api/dokumen` (PDF valid) → HTTP `201`, lalu `PUT /api/pembelian` (`submit`) → HTTP `200`.
4. `POST /api/validasi/[id]` (`approve`, 8 cek lulus) → HTTP `200` (Jurnal Draft terbentuk: Debit Persediaan `200.000` + PPN Masukan `22.000` = Kredit Bank `222.000`).
5. `POST /api/posting-jurnal` (7 cek lulus) → HTTP `200` (Jurnal `Posted`, stok bertambah `+10`).
6. `GET /api/laporan?month=12&year=2026` → `total_pendapatan: 500000`, `laba_bersih: 500000`, `total_aset: 500000` (`Kas 500.000 - Bank 222.000 + Persediaan 200.000 + PPN 22.000`), `total_pasiva: 500000`, `is_seimbang: true`.
7. `PUT /api/jurnal-pembelian` (`reverse`) → HTTP `200`, diikuti `POST /api/auth/logout` → HTTP `200`.

### C. Hasil Uji Validasi Input, RBAC, & IDOR Live
- **Autentikasi & Validasi Input:** Login salah mengembalikan `401` generik; payload login non-string `400`; nominal/item transaksi negatif atau non-finite `400`; `saldo_awal` COA negatif `400`.
- **RBAC Server-Side:** Tanpa login ke `/dashboard` -> `307 -> /login`; ke `/api/coa` -> `401`. `Staff` ke `/api/coa`, `/api/laporan`, `/api/organization/members` -> `403`. `Manager` ke `/api/organization/members` & `/api/laporan/laba-rugi-chart` -> `403`.
- **Anti-IDOR:** Akses `id_kontak` lintas tenant pada `POST /api/transaksi` -> `404`; akses/hapus `/api/validasi/[id]` & `/api/pembelian` lintas tenant -> `404`.

### D. Ketidaksesuaian Alur & Perhitungan yang Ditemukan
1. **Dashboard Omzet:** Halaman `/dashboard` menjumlahkan seluruh tipe dan status transaksi (termasuk `Pembelian`/`Beban`/`Draft`) sebagai omzet.
2. **PPh 23:** Tarif `PPh 23 (Jasa) 2%` dihitung menambah tagihan dan masuk ke Debit `1-1010 PPN Masukan`, bukan pemotongan `2-1003 Utang Pajak`.
3. **Neraca Lintas Bulan:** Neraca mengambil saldo kumulatif `<= dateEnd`, namun hanya menambahkan `laba_periode_berjalan` satu periode filter, serta salah menjumlahkan akun kontra `1-1006` & `3-1002`.
4. **POS (Kasir):** Penjualan POS tidak memotong `Barang.stok` dan tidak membentuk jurnal HPP.
5. **Pembatalan / Hapus Transaksi:** `Jurnal Pembalik` tidak me-*rollback* stok, sementara `DELETE /api/transaksi` melakukan *hard-delete* jurnal `Posted` tanpa audit trail.

---

## 5. Temuan UI/UX & Responsif

1. **Ukuran Font & Keterbacaan:** Dominasi teks berukuran `< 14px` (`text-xs`/`text-[11px]`) pada tabel, label form, dan input (berisiko memicu *auto-zoom* di iOS Safari).
2. **Kontras Warna (WCAG AA):** Teks putih pada beberapa badge/tombol (`bg-emerald-600`, `bg-amber-500`, `bg-[#16A34A]`, `bg-[#EA580C]`) berada di bawah rasio kontras 4.5:1.
3. **Konsistensi Bahasa & Istilah:** Masih tersisa beberapa istilah Inggris di tengah UI Indonesia (`"Preview Dokumen"`, `"Edit"`, `"Posted"`, `"Role"`, `"Expand/Collapse Sidebar"`).
4. **Kelas Tailwind Non-Standar:** Penggunaan kelas v4 (`shadow-xs`, `backdrop-blur-xs`, `w-4.5`) pada Tailwind CSS `v3.4.1`.
5. **Responsivitas Modal:** Sebanyak 8 modal tersisa (`dashboard`, `coa`, `jurnal-pembelian`, `posting-jurnal`, `EmployeeManagerSection`) belum memiliki `max-h-[90vh] overflow-y-auto`.
6. **Aksesibilitas & Judul Halaman:** Judul tab browser masih statis; `scroll-behavior: auto` pada `prefers-reduced-motion` sudah diperbaiki.

---

## 6. Temuan Keamanan

> **Catatan Repositori:** Proyek ini belum diinisialisasi sebagai repositori Git lokal (direktori `.git` tidak ditemukan).

### A. Daftar 15 Butir Audit Keamanan

| No | Aspek / Temuan Keamanan | Status | Keterangan |
| :--- | :--- | :--- | :--- |
| 1 | `JWT_SECRET` di `src/lib/jwt.ts` | **DIPERBAIKI** | Fallback *hardcoded* dihapus; wajib `JWT_SECRET` ≥ 32 karakter dari env |
| 2 | Password hashing (`bcryptjs` salt 10) | **AMAN** | Hash terenkripsi kuat dan tidak dikembalikan di response |
| 3 | Autentikasi rute non-publik (`middleware.ts` & `requireActiveSession`) | **AMAN** | Seluruh 16 API non-auth memanggil `requireActiveSession` |
| 4 | Otorisasi & proteksi penghapusan jurnal `Posted` (`DELETE /api/transaksi`) | **DIPERBAIKI SEBAGIAN** | Transaksi `Posted` kini diblokir dari hapus langsung (`400`); override COA `Staff` tetap dibatasi RBAC |
| 5 | Anti-IDOR (`id_kontak` pada `POST /api/transaksi` & isolasi tenant) | **DIPERBAIKI** | Kepemilikan `id_kontak` kini diverifikasi terhadap `session.id_organisasi` (`404`) |
| 6 | SQL Injection (Prisma ORM) | **AMAN** | Tidak ada raw SQL atau konkatenasi string SQL |
| 7 | XSS & Ekspor CSV (`escapeCsvCell` di `src/lib/csv.ts`) | **DIPERBAIKI** | Tidak ada `dangerouslySetInnerHTML`/`innerHTML`; ekspor CSV di Dashboard, COA, dan Laporan kini menetralkan formula `=`, `+`, `-`, `@` |
| 8 | Proteksi CSRF eksplisit | **PERLU TINDAKAN** | Mengandalkan `sameSite: 'lax'` tanpa cek `Origin` atau token CSRF eksplisit |
| 9 | Validasi input server (tipe string, negatif/`NaN`/`Infinity`, enum, tanggal) | **DIPERBAIKI** | `login`, `transaksi`, `coa`, `kontak` (`tipe` enum & trim), `master/barang` (`harga_beli >= 0`), `audit-trail` (`startDate`/`endDate`), dan `laporan` (`year`/`month`) kini menolak input invalid (`400`) |
| 10 | Keamanan login (enumerasi status & *rate limiting*) | **DIPERBAIKI SEBAGIAN** | `verifyPassword` kini dijalankan sebelum cek status nonaktif; *rate limiting* brute-force belum ada |
| 11 | Pengaturan cookie sesi (`logout` & `me`) | **DIPERBAIKI** | `logout` dan `auth/me` kini menyelaraskan clear cookie dengan `httpOnly`, `sameSite: 'lax'`, dan `secure: isRequestSecure(req)` |
| 12 | Error handling & debug (`error.message` pada respons `500` / `503`) | **DIPERBAIKI** | Blok `catch` di `auth/me`, `kontak`, `master/barang`, `dokumen`, `jurnal-pembelian`, `laporan`, `laporan/laba-rugi-chart`, `master/periode`, `pembelian`, `posting-jurnal`, `transaksi`, `coa`, `login`, dan `dokumen/[id]` kini memakai pesan generik |
| 13 | Upload file (`/api/dokumen` & `/api/dokumen/[id]`) | **DIPERBAIKI** | Validasi `uploadsRoot + path.sep` dan `X-Content-Type-Options: nosniff` diterapkan |
| 14 | Dependensi & `.gitignore` (`uploads/*` & `npm audit`) | **DIPERBAIKI SEBAGIAN** | `next` di-upgrade ke `16.5.1` (`0 Critical` di `npm audit --omit=dev`, tersisa `4 High` pada paket Prisma CLI/transitif) |
| 15 | CORS & Security Headers (`next.config.mjs`) | **DIPERBAIKI** | `poweredByHeader: false` serta `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` aktif |

### B. Hasil `npm audit --omit=dev`
Setelah upgrade `next` ke `16.5.1`, total tersisa **4 kerentanan** (*0 Critical*, *4 High*) pada paket CLI/transitif (`prisma`, `@prisma/config`, `deepmerge-ts`, `effect`).

---

## 7. Perbaikan yang Sudah Dilakukan

| No | File | Masalah | Perbaikan |
| :--- | :--- | :--- | :--- |
| 1 | `.env.example` | Belum ada templat konfigurasi environment | Membuat `.env.example` tanpa nilai rahasia |
| 2 | `.gitignore` | Hanya meng-ignore satu UUID di `uploads/` | Mengubah ke `uploads/*` agar semua berkas upload tidak ter-commit |
| 3 | `next.config.mjs` | Header `X-Powered-By` aktif & tanpa security headers | Menambahkan `poweredByHeader: false` & 4 security headers HTTP |
| 4 | `src/app/api/auth/login/route.ts` | Potensi *type confusion* & enumerasi akun nonaktif | Validasi tipe `string` (`400`) & pindahkan `verifyPassword` sebelum cek status nonaktif |
| 5 | `src/app/api/auth/logout/route.ts` | Clear cookie tanpa `sameSite` & `secure` | Menambahkan `sameSite: 'lax'` & `secure: isRequestSecure(req)` |
| 6 | `src/app/api/transaksi/route.ts` | Celah IDOR `id_kontak`, minus berubah jadi plus, validasi `items` longgar, & bocor error `500` | Tambah cek `id_kontak` milik tenant (`404`), tolak negatif/`NaN`/`Infinity` pada `total` & `items` (`400`), & error `500` generik di `GET`/`POST` |
| 7 | `src/app/api/coa/route.ts` | Menerima `saldo_awal < 0` & payload non-string/kelompok invalid | Tolak `saldo_awal < 0` & non-finite (`400`), cek tipe `string` & `kelompok_akun` di `PUT` |
| 8 | `src/app/api/dokumen/[id]/route.ts` | Risiko *path traversal*, *MIME sniffing*, & bocor path di `500` | Cek `uploadsRoot + path.sep`, header `X-Content-Type-Options: nosniff`, & error `500` generik |
| 9 | `src/app/dashboard/kasir/page.tsx` | Tabel meluap di mobile, label role hardcode, & `handleQtyChange` paksa `1` | Tambah `overflow-x-auto`, label role dinamis (`getRoleDisplayLabel`), & izinkan hapus angka `1` lalu clamp `onBlur` |
| 10 | `src/app/dashboard/transaksi/page.tsx` | Tabel modal meluap, modal tambah cepat terpotong, tanpa `inputMode`, & file input tidak disable saat upload | Tambah `overflow-x-auto`, `max-h-[90vh] overflow-y-auto`, `inputMode`, & `disabled={docUploading}` |
| 11 | `src/app/dashboard/laporan/page.tsx` | Istilah CALK tercetak `(*...*)` & silent error saat fetch gagal | Format `<em>going concern/historical cost</em>` & tambah `reportError` banner + tombol `Coba Lagi` |
| 12 | `src/app/dashboard/buku-besar/page.tsx` | Tombol pencarian berbahasa Inggris (`"Search"`) | Mengubah label tombol menjadi `"Cari"` |
| 13 | `src/app/dashboard/page.tsx`, `src/components/DashboardShell.tsx`, `src/app/page.tsx`, `src/app/register/page.tsx`, `src/components/SupportHelpModal.tsx`, `src/components/TransactionRoadmap.tsx`, `src/app/globals.css` | Tombol modal kasir 3 kolom sempit di HP, tombol drawer <44px, header 6 kartu sempit di 360px, `minLength` register kosong, inkonsistensi teks/jam bantuan, duplikat legenda, & `scroll-behavior` pada reduced motion | Sesuaikan `grid-cols-1 sm:grid-cols-3` + `min-h-[44px]`, drawer mobile `44px`, `flex-wrap` header kartu, `minLength` 3/6, jam Senin–Jum'at di `SupportHelpModal`, hapus duplikat legenda, & `scroll-behavior: auto` pada `prefers-reduced-motion` |
| 14 | `src/app/api/auth/me/route.ts` | Clear cookie tanpa `httpOnly`/`sameSite`/`secure` & pesan `503` menyebut `npx prisma db push` | Selaraskan flag clear cookie (`httpOnly`, `sameSite: 'lax'`, `secure: isRequestSecure(req)`) & ubah pesan `503` menjadi generik |
| 15 | `src/app/api/kontak/route.ts`, `src/app/api/master/barang/route.ts` | Tanpa validasi enum `tipe`/`nama` trim, `harga_beli` negatif di-clamp bukan ditolak, & bocor `error.message` `500` | Validasi `tipe` (`PELANGGAN`/`PEMASOK`/`LAINNYA`), `nama` non-kosong, tolak `harga_beli < 0`/non-finite (`400`), & respons `500` generik |
| 16 | `src/app/api/dokumen/route.ts`, `jurnal-pembelian/route.ts`, `laporan/route.ts`, `laporan/laba-rugi-chart/route.ts`, `master/periode/route.ts`, `pembelian/route.ts`, `posting-jurnal/route.ts`, `audit-trail/route.ts` | Kebocoran `error.message` pada `500` & tanggal/tahun invalid memicu error `500` | Ganti seluruh respons `500` menjadi generik serta validasi `startDate`/`endDate` (`audit-trail`) & `year`/`month` (`laporan`) agar mengembalikan `400` |
| 17 | `src/lib/csv.ts`, `src/app/dashboard/page.tsx`, `src/app/dashboard/coa/page.tsx`, `src/app/dashboard/laporan/page.tsx` | Potensi *CSV formula injection* pada karakter awal `=`, `+`, `-`, `@` | Tambah helper `escapeCsvCell` dan terapkan pada seluruh sel ekspor CSV |
| 18 | `src/app/dashboard/page.tsx`, `kasir/page.tsx`, `components/ProfitLossChart.tsx` | *Dead code* & variabel tak terpakai menggagalkan `next build` | Hapus import/variabel tak terpakai sehingga `next build` lulus |
| 19 | `src/lib/jwt.ts`, `.env` | Fallback *hardcoded* `JWT_SECRET` | Hapus fallback string, wajibkan `JWT_SECRET` ≥ 32 karakter dari env |
| 20 | `prisma/schema.prisma`, `src/app/api/coa/route.ts` | `onDelete: Cascade` pada `JurnalDetail.coa` | Ubah ke `onDelete: Restrict` + `prisma db push` dan blokir hapus COA berjurnal (`400`) |
| 21 | `src/app/api/transaksi/route.ts`, `src/app/api/jurnal-pembelian/route.ts` | `DELETE` transaksi `Posted` tanpa audit, POS tanpa HPP/stok, & pembalik tanpa rollback stok | Blokir hapus `Posted` (`400`), catat audit trail hapus draft, potong stok + jurnal HPP POS, & rollback stok di Jurnal Pembalik |
| 22 | `src/app/api/laporan/route.ts`, `src/lib/purchase-engine.ts`, `src/lib/master-defaults.ts` | Neraca lintas bulan tidak seimbang, salah tanda akun kontra, & `PPh 23` masuk `PPN Masukan` | Hitung laba kumulatif untuk Neraca, kurangi akun kontra `1-1006`/`3-1002`, & petakan `PPh 23` ke `2-1003 Utang Pajak` |
| 23 | `package.json`, `src/lib/auth.ts`, `api/dokumen/[id]/route.ts`, `api/validasi/[id]/route.ts` | Kerentanan *Critical* `next@14.2.15` | Upgrade ke `next@16.5.1` (`eslint@^9`), sesuaikan `await cookies()`/`await params`, & verifikasi `next build` lulus |

---

## 8. Masalah yang Belum Diperbaiki

### A. Tingkat Kritis
*Tidak ada temuan Kritis yang tersisa.*

### B. Tingkat Tinggi
| No | Masalah & Lokasi | Alasan Belum Diperbaiki | Saran Perbaikan |
| :--- | :--- | :--- | :--- |
| 1 | Dashboard menjumlahkan seluruh tipe dan status transaksi sebagai omzet (`src/app/dashboard/page.tsx`) | Mengubah metrik bisnis utama pada ringkasan dashboard | Filter perhitungan omzet khusus untuk transaksi `Penjualan` berstatus `Posted` |
| 2 | Tidak ada *rate limiting* login & proteksi CSRF eksplisit (`src/app/api/auth/login/route.ts`, `middleware.ts`) | Memerlukan penambahan mekanisme *store* rate-limit / token CSRF lintas endpoint | Terapkan *rate limiting* berbasis IP/username pada `/api/auth/login` dan validasi header `Origin` / token CSRF pada endpoint mutasi |
| 3 | 8 modal tersisa belum memiliki `max-h-[90vh] overflow-y-auto` (`dashboard`, `coa`, `jurnal-pembelian`, `posting-jurnal`, `EmployeeManagerSection`) | Menyentuh banyak file UI secara luas di luar perbaikan bug prioritas | Tambahkan kelas `max-h-[90vh] overflow-y-auto` pada seluruh kontainer modal tersisa |
| 4 | Dominasi ukuran font `< 14px` & rasio kontras putih pada beberapa tombol/badge di bawah WCAG AA (`bg-emerald-600`, `bg-amber-500`, `bg-[#16A34A]`, `bg-[#EA580C]`) | Memerlukan penyesuaian desain skala tipografi dan palet warna global | Naikkan ukuran teks input/isi minimal `14px` dan gelapkan warna latar tombol/badge berteks putih hingga kontras ≥ 4.5:1 |

### C. Tingkat Sedang
| No | Masalah & Lokasi | Alasan Belum Diperbaiki | Saran Perbaikan |
| :--- | :--- | :--- | :--- |
| 1 | Tidak ada konfirmasi pada hapus draft/dokumen, *reject* validasi, dan *auto-balance* COA | Perubahan alur UX pada beberapa halaman sekaligus | Tambahkan modal/dialog konfirmasi sebelum eksekusi aksi destruktif/koreksi saldo |
| 2 | Filter tanggal/search `/dashboard/validasi` tidak otomatis memicu refresh & `selectedDetail` tidak di-reset saat kosong | Perbaikan minor alur filter halaman validasi | Hubungkan `useEffect` pada perubahan filter dan reset `selectedDetail` ke `null` saat list kosong |
| 3 | Tahun filter masih *hardcoded* `2024–2026` di COA, Buku Besar, dan Laporan | Keterbatasan cakupan tahun statis di frontend | Hasilkan daftar tahun secara dinamis berdasarkan tahun berjalan dan data periode di DB |
| 4 | Judul tab browser statis di semua halaman | Memerlukan konfigurasi `metadata` / `document.title` di tiap halaman | Tambahkan judul tab spesifik per rute (mis. `Laporan Keuangan — BukuKu.id`) |
| 5 | Error modal *quick-add* di `/dashboard/transaksi` tidak tampil di dalam *overlay* modal | Perbaikan UX state error lokal modal | Tampilkan banner error di dalam body modal *quick-add* |
| 6 | Kelas Tailwind v4 non-standar (`shadow-xs`, `backdrop-blur-xs`, `w-4.5`) dipakai di proyek Tailwind `v3.4.1` | Memerlukan audit menyeluruh pada seluruh kelas utility CSS | Ganti ke kelas v3 valid (`shadow-sm`, `backdrop-blur-[2px]`, `w-4` / `w-5`) |
| 7 | Tombol submit *quick-add* pemasok/barang di `/dashboard/transaksi` belum `disabled` saat proses | Perubahan UI minor pada komponen modal | Ikat `disabled={submitting}` selama request berlangsung |

### D. Tingkat Rendah
| No | Masalah & Lokasi | Alasan Belum Diperbaiki | Saran Perbaikan |
| :--- | :--- | :--- | :--- |
| 1 | *Dead code* & error ESLint `no-unused-vars` yang menggagalkan `next build` (`src/app/dashboard/page.tsx`: 7 variabel/fungsi modal karyawan tak terpakai, `kasir/page.tsx`: `ShieldAlert`, `ProfitLossChart.tsx`: `maxAbsValue`) | Menunggu persetujuan untuk menghapus *dead code* pra-eksisting agar tidak melanggar aturan | Hapus *dead code* modal karyawan & impor/variabel tak terpakai setelah dikonfirmasi, lalu verifikasi ulang `npm run build` |
| 2 | Komponen *legacy* `DashboardNavbar.tsx` masih tersisa | Aturan melarang penghapusan file lama tanpa persetujuan | Hapus file bila seluruh halaman sudah bermigrasi ke `DashboardShell` |
| 3 | Penyimpanan disk lokal `uploads/` tidak cocok untuk *deployment serverless ephemeral* | Memerlukan integrasi layanan eksternal (S3 / Cloudflare R2) | Migrasikan penyimpanan dokumen pendukung ke *object storage* eksternal |

---

## 9. Checklist Sebelum Deploy

- [ ] Inisialisasi repositori Git, pastikan `.env` tidak pernah ter-commit, dan verifikasi `.env.example` serta `.gitignore` (`uploads/*`, `.env*`).
- [ ] Hapus fallback *hardcoded* `JWT_SECRET` dan set `JWT_SECRET` acak minimal 32 karakter pada environment produksi.
- [ ] Set `NODE_ENV=production`, aktifkan `COOKIE_SECURE=true`, pastikan HTTPS aktif, dan tambahkan header `Strict-Transport-Security` (HSTS).
- [ ] Upgrade `next` (`14.2.15` ke versi *patched*) serta dependensi terkait hingga `npm audit --omit=dev` bersih dari temuan *Critical* dan *High*.
- [ ] Selesaikan perbaikan integritas akuntansi: cegah *hard-delete* jurnal `Posted`, perbaiki *rollback* stok pada `Jurnal Pembalik`, perbaiki Neraca lintas bulan & tanda akun kontra `1-1006`/`3-1002`, perbaiki pemetaan `PPh 23`, serta filter omzet Dashboard.
- [ ] Ubah relasi `JurnalDetail.coa` dari `onDelete: Cascade` menjadi `Restrict` dan jalankan `prisma migrate deploy`.
- [ ] Siapkan *backup* otomatis database PostgreSQL produksi sebelum dan sesudah migrasi.
- [ ] Ganti penyimpanan disk lokal `uploads/` ke *object storage* eksternal (S3 / Cloudflare R2).
- [ ] Terapkan *rate limiting* pada `/api/auth/login` dan proteksi CSRF eksplisit (cek `Origin` / token CSRF).
- [ ] Jalankan `npm run build` tanpa error dan lakukan uji asap (*smoke test*) login serta transaksi/laporan untuk peran Owner, Manager, dan Staff pasca-deploy.
