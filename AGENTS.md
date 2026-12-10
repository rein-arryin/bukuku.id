# AGENTS.md — Panduan untuk AI Agent

> File ini adalah PINTU MASUK utama. AI agent WAJIB membaca file ini paling awal
> sebelum membaca atau mengubah apa pun di folder ini.

## 1. Tujuan Folder

Folder `bukuku.id-main` berisi source code **BukuKu.id** (`umkm-accounting`), aplikasi web pembukuan akuntansi (double-entry SAK EMKM) dan kasir UMKM multi-tenant berbasis Next.js 14, TypeScript, dan Prisma (PostgreSQL). Aplikasi ini menghasilkan pencatatan kasir real-time, workflow transaksi pembelian (validasi bertahap hingga posting jurnal), buku besar, laporan keuangan (Laba Rugi, Posisi Keuangan/Neraca, dan Catatan atas Laporan Keuangan/CALK), serta audit trail yang terisolasi per organisasi (`id_organisasi`). Target penggunanya adalah pemilik usaha (`Owner`), manajer (`Manager`), dan kasir/staf (`Staff`) UMKM di bidang **Jasa**, **Dagang**, dan **Manufaktur**.

## 2. Peta Folder

```text
/
├── AGENTS.md                        # Pintu masuk & panduan utama AI agent untuk repo ini
├── README.md                        # Ringkasan produk BukuKu.id, role awal, dan akun demo seed
├── package.json                     # Konfigurasi npm scripts (dev/build/lint/db:push/db:seed) & dependensi
├── package-lock.json                # Lockfile dependensi npm
├── next.config.mjs                  # Konfigurasi Next.js (saat ini konfigurasi default kosong)
├── next-env.d.ts                    # Deklarasi tipe bawaan Next.js untuk TypeScript
├── tsconfig.json                    # Konfigurasi TypeScript (strict mode, path alias `@/*` -> `./src/*`)
├── tsconfig.tsbuildinfo             # Cache kompilasi incremental TypeScript
├── tailwind.config.ts               # Konfigurasi Tailwind CSS
├── postcss.config.mjs               # Konfigurasi PostCSS untuk Tailwind CSS
├── .eslintrc.json                   # Konfigurasi ESLint (`next/core-web-vitals`, `next/typescript`)
├── .gitignore                       # Daftar file/folder yang diabaikan Git (.next, node_modules, .env*, subfolder `uploads/3c31372a-08c6-4154-8bdd-fcb3f589b436/*`)
├── test-flow.js                     # Script uji integrasi Fase 1: register, login cookie JWT, /me, tambah anggota, isolasi tenant
├── test-phase2.js                   # Script uji integrasi Fase 2: auto-COA Jasa/Manufaktur, CRUD COA, dan proteksi RBAC Staff
├── .next/                           # Output build & cache runtime Next.js (auto-generated, JANGAN baca/edit manual)
├── node_modules/                    # Dependensi npm terinstal (auto-generated, JANGAN baca/edit manual)
├── .postgres/                       # Direktori runtime/data PostgreSQL lokal (sensitif, JANGAN sentuh isinya)
├── prisma/
│   ├── schema.prisma                # Skema database PostgreSQL utama (15 model multi-tenant SAK EMKM & workflow pembelian)
│   ├── schema.postgresql.sql        # Skrip DDL PostgreSQL/Supabase awal (Fase 1 & 2) untuk referensi/migrasi manual
│   ├── seed.ts                      # Seeder 3 UMKM contoh (Jasa, Dagang, Manufaktur), akun demo, COA, pajak, satuan, kontak
│   └── dev.db                       # File SQLite lokal peninggalan setup awal (tidak dipakai datasource `postgresql` aktif)
└── src/
    ├── middleware.ts                # Guard rute `/dashboard/:path*`, `/login`, `/register` via JWT cookie & pembatasan role
    ├── lib/
    │   ├── prisma.ts                # Singleton `PrismaClient`
    │   ├── types.ts                 # DTO & tipe domain (`JenisUsaha`, `UserRole`, `StatusTransaksi`, `StatusJurnal`, dll.)
    │   ├── jwt.ts                   # Sign/verify JWT HS256 (`umkm_tenant_session`), helper `isRequestSecure`
    │   ├── auth.ts                  # Hash/verify password bcryptjs, `getCurrentSession`, `requireTenantSession`
    │   ├── rbac.ts                  # `requireActiveSession` (cek JWT + status `is_active`/`deleted_at` user di DB + role)
    │   ├── rbac-access.ts           # Matriks akses menu per role (`hasMenuAccess`) dan label tampilan role
    │   ├── useDashboardAuth.ts      # Client hook sesi dashboard untuk halaman UI
    │   ├── coa-templates.ts         # Generator template COA per jenis usaha + `DEFAULT_TAXES` & `DEFAULT_UNITS`
    │   ├── master-defaults.ts       # `ensureOrgMasterDefaults` (idempoten: isi akun COA kunci, periode 12 bulan, barang & pemasok default)
    │   ├── purchase-engine.ts       # Kalkulasi pembelian, generator preview jurnal pembelian, 8 cek validasi & 7 cek pre-posting
    │   └── audit.ts                 # Helper `recordAuditTrail` untuk mencatat log aktivitas immutable ke tabel `audit_trail`
    ├── components/
    │   ├── DashboardShell.tsx       # Layout utama dashboard (sidebar berbasis RBAC, breadcrumb, tombol bantuan)
    │   ├── DashboardNavbar.tsx      # Komponen navbar dashboard alternatif/legacy
    │   ├── AuthStateCard.tsx        # Komponen tampilan loading dan error autentikasi
    │   ├── ConfirmModal.tsx         # Modal konfirmasi aksi (ringkasan data + tombol lanjut/batal)
    │   ├── FeedbackModal.tsx        # Modal umpan balik hasil aksi (sukses/gagal/peringatan)
    │   ├── StatusBadge.tsx          # Badge status transaksi/jurnal
    │   ├── DocumentPreviewModal.tsx # Modal pratinjau dokumen pendukung (PDF/gambar)
    │   ├── EmployeeManagerSection.tsx # Komponen kelola anggota/karyawan organisasi
    │   ├── ProfitLossChart.tsx      # Grafik ringkasan pendapatan vs biaya/laba rugi
    │   ├── TransactionRoadmap.tsx   # Visualisasi alur/status siklus transaksi
    │   ├── FaqContactSection.tsx    # Bagian QnA dan kontak di halaman landing
    │   └── SupportHelpModal.tsx     # Modal bantuan di dalam dashboard
    └── app/
        ├── layout.tsx               # Root layout HTML, global CSS, dan metadata aplikasi
        ├── globals.css              # Stylesheet global & directive Tailwind
        ├── page.tsx                 # Landing page publik BukuKu.id
        ├── login/page.tsx           # Halaman login pengguna
        ├── register/page.tsx        # Halaman registrasi usaha baru (otomatis buat Organisasi + Owner + COA)
        ├── dashboard/
        │   ├── page.tsx             # Ringkasan usaha (filter periode, metrik, grafik laba rugi, daftar transaksi)
        │   ├── kasir/page.tsx       # Antarmuka Kasir Penjualan (POS) real-time untuk input penjualan cepat
        │   ├── beban/page.tsx       # Catat Beban Operasional (langsung membentuk & memposting jurnal SAK EMKM)
        │   ├── transaksi/page.tsx   # Modul Transaksi Pembelian (Draft, upload dokumen pendukung, ajukan validasi)
        │   ├── validasi/page.tsx    # Antrean Validasi Transaksi untuk Manager/Owner (8 cek sistem, setujui/kembalikan/tolak)
        │   ├── jurnal-pembelian/page.tsx # Daftar Jurnal Otomatis Pembelian (Draft/Posted) & fitur Jurnal Pembalik
        │   ├── posting-jurnal/page.tsx # Posting Jurnal Pembelian ke Buku Besar (7 cek akhir & update saldo/stok)
        │   ├── buku-besar/page.tsx  # Buku Besar (mutasi debit/kredit per akun COA & saldo berjalan dari jurnal Posted)
        │   ├── laporan/page.tsx     # Laporan Keuangan (Laba Rugi, Posisi Keuangan/Neraca, CALK) + ekspor/cetak
        │   ├── coa/page.tsx         # Kelola Daftar Akun (COA) per organisasi
        │   ├── audit-trail/page.tsx # Riwayat log aktivitas immutable & timeline transaksi pembelian
        │   └── karyawan/page.tsx    # Kelola akun Manager & Staff (khusus Owner)
        └── api/
            ├── auth/login/route.ts          # POST login -> set cookie JWT `umkm_tenant_session`
            ├── auth/register/route.ts       # POST registrasi -> buat Organisasi, Owner, COA, pajak, satuan & defaults
            ├── auth/logout/route.ts         # POST logout -> hapus cookie sesi
            ├── auth/me/route.ts             # GET profil pengguna & organisasi dari sesi aktif
            ├── organization/members/route.ts # CRUD anggota tim organisasi (khusus Owner)
            ├── coa/route.ts                 # CRUD Daftar Akun (COA) & hitung saldo periode dari jurnal Posted
            ├── kontak/route.ts              # CRUD kontak Pelanggan & Pemasok
            ├── master/barang/route.ts       # CRUD master Barang, plus daftar Satuan & Pajak
            ├── master/periode/route.ts      # GET & ubah status PeriodeAkuntansi (`Terbuka` / `Ditutup`)
            ├── transaksi/route.ts           # Input & list transaksi langsung (POS Penjualan/Beban -> langsung Posted)
            ├── pembelian/route.ts           # CRUD transaksi Pembelian (Draft, Ajukan Validasi, edit saat dikembalikan)
            ├── dokumen/route.ts             # POST upload (PDF/JPG/PNG max 5MB + magic bytes) & DELETE dokumen transaksi
            ├── dokumen/[id]/route.ts        # GET stream file dokumen pendukung terproteksi tenant & role
            ├── validasi/[id]/route.ts       # GET detail + 8 cek sistem; POST keputusan (`approve`/`return`/`reject`)
            ├── jurnal-pembelian/route.ts    # GET jurnal pembelian; PUT catatan Draft atau buat Jurnal Pembalik (`reverse`)
            ├── posting-jurnal/route.ts      # GET antrean posting + 7 cek akhir; POST posting atomik ke Buku Besar & stok
            ├── buku-besar/route.ts          # GET mutasi & saldo awal/akhir Buku Besar per akun COA dari jurnal Posted
            ├── laporan/route.ts             # GET Laporan Laba Rugi, Posisi Keuangan (Neraca), dan CALK dari jurnal Posted
            ├── laporan/laba-rugi-chart/route.ts # GET data grafik laba rugi harian/mingguan/bulanan (khusus Owner)
            └── audit-trail/route.ts         # GET log `audit_trail` & timeline validasi pembelian (read-only)
```

## 3. Urutan Membaca Dokumentasi

1. `AGENTS.md` (file ini) — Peta proyek, aturan kerja, alur inti, dan catatan ketidaksesuaian dokumentasi.
2. `README.md` — Gambaran umum fitur awal BukuKu.id dan kredensial akun demo hasil seed.
3. `package.json` — Daftar script npm, versi Next.js/Prisma, dan dependensi proyek.
4. `prisma/schema.prisma` — Sumber kebenaran struktur database (15 model, relasi multi-tenant, status transaksi & jurnal).
5. `src/lib/types.ts` & `src/lib/rbac-access.ts` — Definisi tipe domain, status lifecycle, dan matriks akses menu per role.
6. `src/middleware.ts` & `src/lib/rbac.ts` — Mekanisme proteksi rute UI dan validasi sesi aktif di API.
7. `src/lib/coa-templates.ts` & `src/lib/master-defaults.ts` — Aturan inisialisasi otomatis COA, pajak, satuan, periode akuntansi, dan master barang/pemasok.
8. `src/lib/purchase-engine.ts` — Logika inti perhitungan pembelian, pembentukan jurnal pembelian otomatis, 8 cek validasi, dan 7 cek pre-posting.
9. `prisma/seed.ts`, `test-flow.js`, dan `test-phase2.js` — Data awal demo dan skenario verifikasi end-to-end API.

## 4. Glosarium (Istilah Khusus)

| Istilah | Arti di proyek ini |
| :--- | :--- |
| `Organisasi` | Entitas root multi-tenant (`organisasi`). Setiap data pengguna, COA, transaksi, jurnal, dan audit diisolasi berdasarkan `id_organisasi`. |
| `JenisUsaha` | Kategori usaha UMKM: `'Jasa'`, `'Dagang'`, atau `'Manufaktur'`. Menentukan template COA (`coa-templates.ts`) dan barang default (`master-defaults.ts`). |
| `RBAC` | Role-Based Access Control dengan 3 peran pada `Pengguna`: `Owner` (akses penuh + kelola karyawan & grafik owner), `Manager` (akses akuntansi, validasi, posting, laporan, audit trail), dan `Staff` (Kasir/Staf, hanya input & lihat transaksinya sendiri). |
| `Daftar Akun` / `Coa` | Chart of Accounts (`coa`) berisi `kode_akun`, `nama_akun`, `kelompok_akun` (`Aset`, `Liabilitas`, `Ekuitas`, `Pendapatan`, `HPP`, `Beban`), `saldo_normal` (`Debit`/`Kredit`), `saldo_awal`, dan `saldo`. |
| `SAK EMKM` | Standar Akuntansi Keuangan Entitas Mikro, Kecil, dan Menengah yang menjadi acuan pembukuan double-entry (Debit = Kredit) pada modul `Jurnal` dan `JurnalDetail`. |
| `StatusTransaksi` | Siklus hidup transaksi pembelian: `'Draft'` -> `'Menunggu Validasi'` -> (`'Dikembalikan untuk Perbaikan'` / `'Ditolak'` / `'Disetujui'`) -> `'Diposting'`. |
| `StatusJurnal` | Status header jurnal: `'Draft'` (dibentuk saat pembelian disetujui, belum memengaruhi Buku Besar) dan `'Posted'` (sudah diposting final, memengaruhi saldo COA, Buku Besar, dan Laporan). |
| `Jurnal Pembalik` | Mekanisme koreksi (`jenis_jurnal: 'Pembalik'`, nomor `JRN-REV-...`) untuk jurnal yang sudah `Posted` lewat `PUT /api/jurnal-pembelian` (`action: 'reverse'`), karena jurnal `Posted` dilarang diedit langsung. |
| `DokumenTransaksi` | Lampiran pendukung transaksi pembelian (PDF/JPG/PNG maks 5 MB dengan verifikasi magic bytes) yang disimpan di `uploads/<id_organisasi>/` dan metadata-nya di tabel `dokumen_transaksi`. |
| `PeriodeAkuntansi` | Pengelompokan bulan & tahun pembukuan per organisasi dengan status `'Terbuka'` atau `'Ditutup'`. Transaksi/jurnal tidak lolos cek jika periode ditutup. |
| `ValidasiHistory` | Catatan setiap langkah persetujuan/pengembalian/penolakan transaksi beserta snapshot JSON `hasil_cek_sistem`. |
| `AuditTrail` | Log aktivitas immutable (`audit_trail`) yang merekam pelaku, peran, aktivitas, objek, dan keterangan tanpa fitur edit/hapus di aplikasi. |
| `umkm_tenant_session` | Nama HTTP cookie penyimpan token JWT HS256 yang memuat identitas user, role, dan `id_organisasi`. |

## 5. Alur Kerja Utama

### A. Registrasi Organisasi & Inisialisasi Master Data
1. Pengguna mendaftar via `/register` -> `POST /api/auth/register`.
2. Sistem membuat `Organisasi` dan `Pengguna` pertama ber-role `Owner` dalam transaksi Prisma atomik.
3. Sistem otomatis mengisi `Coa` dari `getCoaTemplateForBusinessType(jenis_usaha)` dengan saldo awal `0`, `Pajak` default (`PPN 11%`, `PPh 23`, `0%`), dan `Satuan` default (`Pcs`, `Unit`, `Kg`, dll.).
4. `ensureOrgMasterDefaults()` memastikan akun kunci (`1-1010`, `1-1007` untuk Dagang, `2-1001`), 12 `PeriodeAkuntansi` tahun berjalan berstatus `'Terbuka'`, `Barang` contoh, dan minimal satu `Kontak` bertipe `'Pemasok'`.
5. Cookie JWT `umkm_tenant_session` diterbitkan agar pengguna langsung masuk ke `/dashboard`.

### B. Alur Penjualan Real-Time (Kasir / POS)
1. Pengguna (khususnya `Staff` di `/dashboard/kasir`, atau via `POST /api/transaksi`) mengisi pelanggan, item, metode bayar (`Tunai`, `QRIS`, `Transfer Bank`), dan nominal.
2. Backend memetakan akun debit/kredit otomatis (mis. `Penjualan`: Debit Kas/Bank `1-1001`/`1-1002`, Kredit Pendapatan `4-1001`).
3. Dalam satu transaksi DB, sistem langsung membuat `Transaksi` (`status_transaksi: 'Diposting'`), `Jurnal` (`status: 'Posted'`), `JurnalDetail`, memperbarui `Coa.saldo`, dan mencatat `AuditTrail`.

### C. Alur Pembelian ke Buku Besar (Purchase-to-Ledger Workflow)
1. **Input & Dokumen (`/dashboard/transaksi`)**: Pengguna (`Staff`/`Manager`/`Owner`) membuat transaksi pembelian (`POST /api/pembelian`) dengan memilih pemasok aktif dan barang aktif dari master `Barang`, mengunggah dokumen pendukung (`POST /api/dokumen`), lalu menyimpan sebagai `Draft` atau langsung mengajukan (`action: 'submit'` -> status `'Menunggu Validasi'`).
2. **Validasi 8 Cek Sistem (`/dashboard/validasi` & `/api/validasi/[id]`)**: `Owner` atau `Manager` memeriksa transaksi. Backend menjalankan `runPurchaseSystemChecks()` (8 cek: kelengkapan data wajib, akurasi hitung detail/diskon/pajak/total, nomor faktur tidak duplikat, barang aktif terdaftar, pemasok aktif terdaftar, pemetaan akun COA seimbang, periode akuntansi `'Terbuka'`, dan adanya dokumen pendukung).
   - **Kembalikan (`return`)**: Status menjadi `'Dikembalikan untuk Perbaikan'` agar pembuat dapat merevisi via `PUT /api/pembelian`.
   - **Tolak (`reject`)**: Status menjadi `'Ditolak'` secara permanen.
   - **Setujui (`approve`)**: Hanya diizinkan jika seluruh 8 cek `Valid`. Status transaksi menjadi `'Disetujui'` dan sistem membentuk `Jurnal` berstatus `'Draft'` (`jenis_jurnal: 'Pembelian'`).
3. **Review Jurnal Otomatis (`/dashboard/jurnal-pembelian` & `/api/jurnal-pembelian`)**: `Owner`/`Manager` dapat meninjau draft jurnal atau mengubah catatan draft. Untuk jurnal yang sudah `'Posted'`, koreksi hanya bisa dilakukan dengan membuat **Jurnal Pembalik** (`action: 'reverse'`).
4. **Posting ke Buku Besar (`/dashboard/posting-jurnal` & `/api/posting-jurnal`)**: `Owner`/`Manager` mengeksekusi `POST /api/posting-jurnal`. Backend menjalankan `runPrePostingChecks()` (7 cek akhir termasuk anti double-posting dan keseimbangan Debit = Kredit), lalu secara atomik mengubah jurnal menjadi `'Posted'`, transaksi menjadi `'Diposting'`, menambah `Barang.stok`, memperbarui `Coa.saldo`, serta mencatat `ValidasiHistory` dan `AuditTrail`.
5. **Pelaporan (`/dashboard/buku-besar`, `/dashboard/laporan`, `/dashboard/audit-trail`)**: Buku Besar dan Laporan Keuangan menghitung saldo dan mutasi **hanya dari jurnal berstatus `'Posted'`**.

## 6. Cara Menjalankan

> **Catatan Environment:** Saat ini tidak ada file `.env` maupun `.env.example` di root repo. Variabel environment yang dibaca oleh kode adalah `DATABASE_URL` dan `DIRECT_URL` (`prisma/schema.prisma`), serta opsional `JWT_SECRET` (fallback `'umkm-accounting-secure-secret-2026'`), `COOKIE_SECURE` (`'true'`/`'false'`), dan `NODE_ENV`.

```powershell
# 1. Instal dependensi (bila node_modules belum siap)
npm install

# 2. Pastikan PostgreSQL berjalan & .env berisi DATABASE_URL serta DIRECT_URL yang valid, lalu sinkronkan skema Prisma
npm run db:push

# 3. Isi data demo awal (3 organisasi: Jasa, Dagang, Manufaktur; password demo: password123)
npm run db:seed

# 4. Jalankan server pengembangan di http://localhost:3000
npm run dev

# Atau build & jalankan mode produksi
npm run build
npm run start

# Linter & Prisma Studio
npm run lint
npm run db:studio
```

```powershell
# Menjalankan script pengujian API integrasi (pastikan server berjalan di http://localhost:3000)
node test-flow.js
node test-phase2.js
```

## 7. Aturan untuk Agent

- **Jangan mengubah/menghapus/membaca internal folder/file sensitif** tanpa izin eksplisit: `.postgres/`, `.next/`, `node_modules/`, `prisma/dev.db`, `uploads/` (bila terbentuk saat runtime), serta `.env` / `.env*.local` (jangan pernah membocorkan isi secret/password).
- **Skema & database aktif**: Gunakan `prisma/schema.prisma` (PostgreSQL) sebagai acuan utama. Jangan mengubah `prisma/schema.postgresql.sql` atau `prisma/dev.db` secara sepihak tanpa instruksi migrasi.
- **Ketidaksesuaian dokumentasi vs kode**: Bila menemukan dokumentasi (seperti `README.md`) yang bertentangan dengan implementasi di `src/` atau `prisma/`, **LAPORKAN dulu** sebelum mengubah perilaku kode, jangan menebak.
- **Istilah di luar glosarium**: Bila menemukan istilah bisnis/akuntansi baru yang belum ada di Bagian 4, tanyakan atau verifikasi langsung di kode sebelum menyimpulkan artinya.
- **Isolasi tenant & RBAC**: Setiap query Prisma pada data tenant WAJIB menyertakan filter `id_organisasi` dari sesi aktif (`requireActiveSession`), dan tidak boleh membocorkan data antar organisasi.
- **Bahasa komunikasi**: Gunakan Bahasa Indonesia yang santai tetapi jelas dan presisi secara teknis.
- **Pemeliharaan peta**: Setelah menambah, memindah, atau menghapus folder/file penting, perbarui Bagian 2 ("Peta Folder") di file ini.

## 8. Status & Catatan Terbaru

- **2026-12-09**: File `AGENTS.md` dibuat berdasarkan audit menyeluruh seluruh struktur repo `bukuku.id-main` (`package.json`, `prisma/schema.prisma`, `prisma/seed.ts`, `src/`, `test-flow.js`, `test-phase2.js`, dan `README.md`).
- **Status Implementasi Fitur**:
  - **Fase 1 & 2 (Auth, Multi-Tenant, RBAC, Auto-COA, Kasir/POS, Laporan)**: Terimplementasi lengkap dan memiliki script verifikasi `test-flow.js` (auth, isolasi tenant, tambah anggota) serta `test-phase2.js` (auto-COA Jasa/Manufaktur, CRUD COA, proteksi RBAC Staff).
  - **Modul Lanjutan (Purchase-to-Ledger, Buku Besar, Audit Trail)**: Sudah terimplementasi penuh di `src/` (CRUD pembelian, upload dokumen pendukung dengan magic byte check, 8 cek validasi pembelian, jurnal otomatis Draft & Jurnal Pembalik, 7 cek pre-posting & posting atomik ke Buku Besar + stok barang, pengelolaan periode akuntansi, dan audit trail immutable). Belum ada script test otomatis khusus untuk alur pembelian/posting di root repo.
- **Ketidaksesuaian `README.md` vs Kode Aktual**:
  - `README.md` masih mencantumkan path lama (`C:\Users\ACER\.gemini\antigravity\scratch\umkm-accounting`) dan hanya mendeskripsikan fitur kasir/penjualan, COA, serta laporan awal.
  - `README.md` menyebut `Manager` bersifat *view-only*, padahal di kode aktual (`src/middleware.ts`, `src/lib/rbac-access.ts`, dan route API) `Manager` memiliki akses operasional penuh ke COA, Validasi Transaksi, Jurnal Pembelian, Posting Jurnal, Master Barang/Periode, Buku Besar, Laporan, dan Audit Trail (yang dibatasi khusus `Owner` hanya manajemen karyawan `/dashboard/karyawan` & `/api/organization/members` serta endpoint grafik `/api/laporan/laba-rugi-chart`).
- **Catatan Konfigurasi**: Tidak ditemukan `.env` maupun `.env.example` di root folder; variabel `DATABASE_URL`, `DIRECT_URL`, dan `JWT_SECRET` perlu disiapkan saat menjalankan aplikasi/Prisma di environment baru. Selain itu, `.gitignore` saat ini hanya mengabaikan satu subfolder spesifik `uploads/3c31372a-08c6-4154-8bdd-fcb3f589b436/*` (bukan seluruh direktori `uploads/` secara umum).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
