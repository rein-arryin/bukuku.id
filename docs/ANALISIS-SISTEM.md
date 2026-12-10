# Analisis Sistem Web Akuntansi

## 1. Ringkasan Eksekutif

**BukuKu.id** (`umkm-accounting` dalam `package.json:2`) adalah aplikasi web kasir (*Point of Sale* / POS) dan pembukuan akuntansi berbasis *cloud/multi-tenant* yang dirancang untuk Usaha Mikro, Kecil, dan Menengah (UMKM) Indonesia pada sektor **Jasa**, **Dagang**, dan **Manufaktur** (`prisma/schema.prisma:17-22`, `src/app/page.tsx:83-136`). Sistem ini melayani tiga peran pengguna dalam satu organisasi usaha—**Pemilik (`Owner`)**, **Manajer (`Manager`)**, dan **Kasir/Staf (`Staff`)** (`prisma/schema.prisma:45-53`)—agar staf operasional cukup mencatat transaksi harian tanpa perlu memahami istilah debit-kredit, sementara manajer dan pemilik tetap memperoleh kendali persetujuan serta laporan keuangan berstandar **SAK EMKM** (`src/app/api/laporan/route.ts:108-216`). Secara teknis, aplikasi dibangun dengan pola monolitik *full-stack* berbasis **Next.js 14 App Router**, **React 18**, **TypeScript**, **Prisma ORM**, dan **PostgreSQL** (`package.json:17-38`, `prisma/schema.prisma:8-12`). Fitur utamanya mencakup inisialisasi otomatis Daftar Akun (*Chart of Accounts* / COA) sesuai jenis usaha, pencatatan penjualan kasir instan, alur pembelian terstruktur empat tahap (*input draft & lampiran bukti → validasi 8 cek otomatis → jurnal otomatis draft → pre-posting 7 cek & posting buku besar*), Buku Besar (*General Ledger*), serta jejak audit permanen (*Audit Trail*). Di balik kemudahan antarmukanya, sistem menerapkan dua kecepatan kontrol yang kontras—sangat ketat pada siklus pembelian (`src/lib/purchase-engine.ts:323-709`), namun sangat longgar pada siklus penjualan POS (`src/app/api/transaksi/route.ts:86-406`). Audit kode secara menyeluruh juga menemukan sejumlah cacat integritas akuntansi kritis—seperti penghapusan akun COA yang ikut menghapus rincian jurnal historis secara *cascade*, Neraca yang menjadi tidak seimbang saat dilihat lintas bulan, salah tanda pada akun kontra, serta belum adanya penjurnalan HPP/pengurangan stok saat penjualan—yang wajib diperbaiki sebelum sistem digunakan untuk pelaporan keuangan riil.

---

## 2. Teknologi

### 2.1 Daftar Teknologi & Pustaka per Lapisan

Seluruh dependensi dan perangkat kerja sistem didefinisikan dalam `package.json:1-39`, `tsconfig.json:1-26`, `prisma/schema.prisma:1-12`, dan modul utilitas `src/lib/*`:

| Lapisan | Teknologi | Versi | File Sumber & Peran |
| :--- | :--- | :--- | :--- |
| **Framework Full-Stack** | Next.js (App Router) | `14.2.15` | `package.json:22`, `next.config.mjs:1-4`. Menyediakan routing halaman UI (`src/app/**/page.tsx`), Edge Middleware (`src/middleware.ts`), dan REST API Route Handlers (`src/app/api/**/route.ts`) dalam satu proyek monolitik. |
| **Library UI** | React & React DOM | `^18` | `package.json:23-24`. Merender seluruh komponen antarmuka interaktif berbasis *Client Components* (`'use client'`). |
| **Bahasa Pemrograman** | TypeScript | `^5` | `package.json:37`, `tsconfig.json:1-26`. Mengaktifkan `strict: true` (`tsconfig.json:7`) dan alias path `@/* -> ./src/*` (`tsconfig.json:20-22`), dilengkapi kontrak tipe DTO di `src/lib/types.ts:1-114`. |
| **Styling & UI Utility** | Tailwind CSS & PostCSS | `^3.4.1` / `^8` | `package.json:33, 35`, `tailwind.config.ts:1-19`, `postcss.config.mjs:1-8`, `src/app/globals.css`. Mengatur tata letak responsif, skema warna hijau zamrud (*emerald*), serta mode cetak (`print:hidden`). |
| **Ikonografi** | Lucide React | `^1.70.0` | `package.json:21`. Menyediakan ikon vektor antarmuka pada sidebar, kartu KPI, tombol aksi, dan indikator status. |
| **ORM & Akses Data** | Prisma Client & Prisma CLI | `6.19.3` | `package.json:18, 34`, `prisma/schema.prisma:4-6`, `src/lib/prisma.ts:1-13`. Mengelola skema 15 model database, query bertipe aman, serta transaksi atomik `prisma.$transaction`. |
| **Database Aktif** | PostgreSQL | `[DISIMPULKAN]` (via `DATABASE_URL`) | `prisma/schema.prisma:8-12`. Menggunakan `provider = "postgresql"` dengan `url = env("DATABASE_URL")` dan `directUrl = env("DIRECT_URL")` (pola umum koneksi pooled + direct seperti Supabase/Neon `[DISIMPULKAN]`). |
| **Autentikasi Token (JWT)** | `jose` | `^6.2.15` | `package.json:20`, `src/lib/jwt.ts:1-42`. Menandatangani (`SignJWT`) dan memverifikasi (`jwtVerify`) token sesi JWT algoritma `HS256` yang kompatibel di Edge Runtime maupun Node.js Runtime. |
| **Kriptografi Password** | `bcryptjs` | `^3.0.3` | `package.json:19, 27`, `src/lib/auth.ts:1, 12-22`, `prisma/seed.ts:2, 27`. Melakukan *hashing* password pengguna dengan *salt rounds* `10` dan memverifikasi kecocokan saat login. |
| **Penyimpanan File Bukti** | Node.js `fs/promises` + `crypto` | Built-in Node (`@types/node ^20`) | `package.json:28`, `src/app/api/dokumen/route.ts:5-7, 109-116`, `src/app/api/dokumen/[id]/route.ts:4-5, 35-41`. Menyimpan dan membaca berkas lampiran PDF/JPG/PNG secara lokal di folder `uploads/<id_organisasi>/`. |
| **Eksekutor Seed TypeScript** | `tsx` | `^4.23.15` | `package.json:10, 15, 36`, `prisma/seed.ts:1-198`. Menjalankan skrip *seeding* awal 3 organisasi contoh UMKM beserta akun demo. |
| **Linter Kualitas Kode** | ESLint & `eslint-config-next` | `^8` / `14.2.15` | `package.json:9, 31-32`, `.eslintrc.json:1-3`. Memeriksa aturan `next/core-web-vitals` dan `next/typescript`. |

### 2.2 Peta Struktur Folder Proyek (3 Level)

Berikut adalah peta struktur direktori aktual proyek pada `bukuku.id-main` (mengabaikan isi internal folder hasil *build*/runtime `node_modules/`, `.next/`, dan `.postgres/`):

```text
bukuku.id-main/
├── .eslintrc.json                     # Konfigurasi ESLint Next.js & TypeScript
├── .gitignore                         # Daftar pengecualian Git (termasuk anomali path uploads)
├── AGENTS.md                          # Instruksi agen AI lokal di repositori
├── README.md                          # Dokumentasi ringkas produk & akun demo
├── next-env.d.ts                      # Deklarasi tipe otomatis Next.js
├── next.config.mjs                    # Konfigurasi Next.js (objek kosong default)
├── package.json                       # Definisi skrip npm & dependensi proyek
├── package-lock.json                  # Pengunci pohon versi dependensi npm
├── postcss.config.mjs                 # Konfigurasi plugin Tailwind pada PostCSS
├── tailwind.config.ts                 # Konfigurasi path konten & tema Tailwind CSS
├── test-flow.js                       # Skrip pengujian alur HTTP manual (Node.js)
├── test-phase2.js                     # Skrip pengujian fase 2 manual (Node.js)
├── tsconfig.json                      # Konfigurasi kompilator TypeScript
├── docs/
│   └── ANALISIS-SISTEM.md             # Dokumen analisis komprehensif sistem ini
├── prisma/
│   ├── dev.db                         # File SQLite peninggalan lama (tidak dipakai provider aktif)
│   ├── schema.postgresql.sql          # Skrip DDL SQL manual Fase 1-2 (legacy & punya duplikasi)
│   ├── schema.prisma                  # Skema sumber kebenaran utama Prisma (15 model PostgreSQL)
│   └── seed.ts                        # Skrip pengisian data awal 3 organisasi UMKM demo
├── uploads/                           # [Dibuat saat runtime] Penyimpanan bukti dokumen per organisasi
│   └── <id_organisasi>/<uuid>.<ext>   # File PDF/JPG/PNG hasil unggahan transaksi pembelian
└── src/
    ├── middleware.ts                  # Edge Middleware penjaga sesi JWT & role halaman /dashboard
    ├── app/                           # App Router Next.js (14 halaman UI + 20 route API)
    │   ├── favicon.ico                # Ikon tab peramban
    │   ├── globals.css                # Stylesheet global Tailwind
    │   ├── layout.tsx                 # RootLayout HTML bahasa Indonesia ('id')
    │   ├── page.tsx                   # Halaman publik utama (Landing Page BukuKu.id)
    │   ├── fonts/                     # Aset huruf lokal GeistVF.woff & GeistMonoVF.woff
    │   ├── login/                     # Halaman masuk pengguna (/login)
    │   ├── register/                  # Halaman pendaftaran usaha baru (/register)
    │   ├── dashboard/                 # 11 halaman aplikasi internal setelah login
    │   └── api/                       # 20 file REST API Route Handlers (40 HTTP handlers)
    ├── components/                    # 10 komponen UI React bersama (shell, chart, modal, tabel)
    │   ├── AuthStateCard.tsx          # Kartu status Loading, AuthError, dan AccessDenied
    │   ├── DashboardNavbar.tsx        # [LEGACY / TIDAK DIPAKAI] Navbar horizontal versi lama
    │   ├── DashboardShell.tsx         # Kerangka utama sidebar kolapsibel + header breadcrumb
    │   ├── DocumentPreviewModal.tsx   # Modal pratinjau PDF (iframe) dan Gambar (img)
    │   ├── EmployeeManagerSection.tsx # Tabel & modal CRUD karyawan khusus Owner
    │   ├── FaqContactSection.tsx      # Seksi QnA & tombol kontak WhatsApp/Email di Landing Page
    │   ├── ProfitLossChart.tsx        # Grafik batang interaktif Laba Rugi (Harian/Mingguan/Bulanan)
    │   ├── StatusBadge.tsx            # Lencana warna status transaksi, validasi, jurnal, & periode
    │   ├── SupportHelpModal.tsx       # Modal bantuan cepat QnA & kontak di dalam Dashboard
    │   └── TransactionRoadmap.tsx     # Visualisasi progres 4 tahap alur pembelian
    └── lib/                           # 11 modul pustaka logika bisnis, keamanan, & database
        ├── audit.ts                   # Helper pencatat log aktivitas permanen (recordAuditTrail)
        ├── auth.ts                    # Hashing bcrypt & pembaca cookie sesi (getCurrentSession)
        ├── coa-templates.ts           # Template akun COA (Jasa/Dagang/Manufaktur), pajak, & satuan
        ├── jwt.ts                     # Penandatangan & verifikator JWT HS256 (jose)
        ├── master-defaults.ts         # Auto-seeder idempoten periode, barang, pemasok, & akun inti
        ├── prisma.ts                  # Instansiasi singleton PrismaClient
        ├── purchase-engine.ts         # Mesin kalkulasi, jurnal otomatis, 8 cek validasi, & 7 cek posting
        ├── rbac-access.ts             # Matriks hak akses menu sidebar per role
        ├── rbac.ts                    # Guard API backend terhadap sesi JWT & status live DB
        ├── types.ts                   # Definisi tipe domain akuntansi & DTO TypeScript
        └── useDashboardAuth.ts        # Custom React Hook verifikasi sesi halaman dashboard
```

### 2.3 Catatan File Standar yang `[TIDAK DITEMUKAN]`, Artefak Legacy, & Perbedaan `README.md` vs Kode

Sebagai hasil pemeriksaan forensik repositori, beberapa berkas standar industri tidak tersedia atau berbeda dengan dokumentasi pengantar:

1. **File Standar Proyek yang `[TIDAK DITEMUKAN]`**:
   - **`.env` dan `.env.example` `[TIDAK DITEMUKAN]`**: Tidak ada contoh berkas variabel lingkungan untuk memberi tahu pengembang baru bahwa aplikasi membutuhkan `DATABASE_URL`, `DIRECT_URL` (`prisma/schema.prisma:10-11`), `JWT_SECRET`, dan opsional `COOKIE_SECURE` (`src/lib/jwt.ts:5, 13-14`).
   - **`docker-compose.yml` / `Dockerfile` `[TIDAK DITEMUKAN]`**: Walaupun terdapat direktori `.postgres/` lokal di ruang kerja, tidak ada definisi kontainer infrastruktur terstandar.
   - **`prisma/migrations/` `[TIDAK DITEMUKAN]`**: Proyek tidak memakai riwayat migrasi versi skema (`prisma migrate`), melainkan langsung mendorong skema melalui skrip `"db:push": "prisma db push"` (`package.json:11`).
   - **Folder `public/` di akar proyek `[TIDAK DITEMUKAN]`**: Seluruh aset publik diletakkan langsung di `src/app/favicon.ico` dan `src/app/fonts/`.
   - **Endpoint Jurnal Umum Manual (`src/app/api/jurnal/route.ts`) & Halaman Manajemen Periode (`src/app/dashboard/periode/page.tsx`) `[TIDAK DITEMUKAN]`**: Tidak ada antarmuka untuk membuat jurnal penyesuaian/penutup manual ataupun tombol untuk membuka/menutup periode akuntansi, meskipun API `src/app/api/master/periode/route.ts` sudah tersedia.
   - **Framework Pengujian Otomatis (`jest` / `vitest` / `playwright`) `[TIDAK DITEMUKAN]`**: Di `package.json:5-13` tidak terdapat skrip `npm test`; hanya terdapat dua skrip Node.js pengujian alur secara manual di akar proyek (`test-flow.js` dan `test-phase2.js`).

2. **Artefak Peninggalan (*Legacy*) & Celah Konfigurasi `.gitignore`**:
   - **`prisma/dev.db`**: Berkas database SQLite yang tertinggal dari tahap prototipe awal `[DISIMPULKAN]`, sebab `prisma/schema.prisma:8-12` saat ini sudah beralih penuh ke `provider = "postgresql"`.
   - **`prisma/schema.postgresql.sql`**: Skrip SQL manual Fase 1–2 (381 baris) yang sudah tidak sinkron dengan `prisma/schema.prisma` (hanya memuat 10 dari 15 tabel dan memiliki blok SQL terduplikasi berulang; dibedah di Bab 5.2).
   - **`.gitignore:40`**: Baris terakhir menulis `uploads/3c31372a-08c6-4154-8bdd-fcb3f589b436/*` (hanya mengecualikan satu UUID organisasi tertentu). Akibatnya, jika organisasi lain mengunggah faktur pembelian ke `uploads/<id_organisasi_lain>/`, dokumen rahasia perusahaan berisiko ikut ter-*commit* ke repositori Git.

3. **Ketidaksesuaian `README.md` vs Implementasi Kode Aktual**:
   - **Peran Manajer (`Manager`)**: `README.md:18-20, 51` menyatakan Manajer hanya memiliki akses pantau laporan & rekap penjualan (*View Only*). Faktanya di dalam kode, `Manager` memegang kewenangan eksekusi yang sangat luas: menambah/mengubah/menghapus COA (`src/app/api/coa/route.ts:11, 134, 212, 304`), menyetujui/mengembalikan/menolak pembelian (`src/app/api/validasi/[id]/route.ts:66`), memposting jurnal ke Buku Besar (`src/app/api/posting-jurnal/route.ts:70`), membuat jurnal pembalik (`src/app/api/jurnal-pembelian/route.ts:69`), mengubah status periode akuntansi (`src/app/api/master/periode/route.ts:29`), hingga menghapus transaksi kasir milik pengguna lain (`src/app/api/transaksi/route.ts:321, 360`).
   - **Fitur Baru Belum Tercatat**: `README.md:1-51` belum mendokumentasikan alur pembelian 4 tahap, unggah bukti dokumen, Buku Besar, Grafik Laba Rugi Periodik, maupun Audit Trail.
   - **Path Lokal Spesifik Mesin**: `README.md:38` menulis perintah `cd C:\Users\ACER\.gemini\antigravity\scratch\umkm-accounting` yang merujuk pada komputer pengembang awal.

---

## 3. Arsitektur Sistem

### 3.1 Pola Arsitektur Tingkat Tinggi

BukuKu.id mengusung arsitektur **Monolitik Modular berbasis Next.js 14 App Router** dengan pemisahan tegas antara lapisan presentasi (*SPA-style Client Pages*) dan lapisan pemrosesan transaksi (*Backend REST Route Handlers*):

- **Lapisan Presentasi (Client-Side Dashboard)**: Kecuali halaman pemasaran publik `/` (`src/app/page.tsx:5`, sebuah *Server Component* statis) dan pembungkus HTML `RootLayout` (`src/app/layout.tsx:9`), ke-13 halaman interaktif lainnya (`/login`, `/register`, dan 11 halaman `/dashboard/*`) mendeklarasikan `'use client'` di baris pertama. Artinya, setelah berkas JavaScript dimuat oleh peramban, aplikasi bekerja layaknya *Single-Page Application* (SPA) yang mengambil dan mengirim data JSON melalui `fetch()` ke endpoint `/api/*`.
- **Lapisan API & Mesin Akuntansi (Server-Side Node.js)**: Seluruh 20 file `route.ts` di bawah `src/app/api/` berjalan di sisi server, mengekspor `export const dynamic = 'force-dynamic'` pada rute pembacaan data agar respons tidak di-*cache* secara statis oleh Next.js, serta memusatkan aturan akuntansi pembelian pada `src/lib/purchase-engine.ts` dan pencatatan jejak audit pada `src/lib/audit.ts`.
- **Lapisan Data Multi-Tenant (*Shared Database, Shared Schema*)**: Seluruh UMKM berbagi satu database PostgreSQL dan 15 tabel yang sama, namun dipisahkan secara logis menggunakan kunci asing **`id_organisasi`** pada setiap tabel bisnis (`prisma/schema.prisma:17-407`). Koneksi database dikelola melalui pola *singleton* pada `globalThis.prisma` di `src/lib/prisma.ts:3-13` untuk mencegah habisnya koneksi (*connection exhaustion*) saat *hot-reload* di mode pengembangan.

### 3.2 Urutan Alur Request End-to-End (5 Langkah)

Bayangkan seorang Manajer membuka halaman Validasi Transaksi dan menekan tombol **"Setujui"**. Permintaan tersebut melewati 5 gerbang berurutan:

1. **Langkah 1 — Peramban Mengirim Request + Cookie Sesi**:
   Peramban mengirimkan permintaan navigasi halaman atau panggilan `fetch('/api/validasi/<id>', { method: 'POST', ... })` dengan menyertakan cookie HTTP-Only bernama `umkm_tenant_session` secara otomatis (`src/lib/jwt.ts:4`, `src/app/api/auth/login/route.ts:82-90`).
2. **Langkah 2 — Pencegatan Awal di Edge Middleware (`src/middleware.ts:4-52`)**:
   Untuk navigasi halaman yang cocok dengan `matcher: ['/dashboard/:path*', '/login', '/register']` (`src/middleware.ts:50-52`), middleware berjalan di Edge Runtime sebelum halaman dirender. Middleware memverifikasi keaslian tanda tangan kriptografi JWT menggunakan `verifyTenantToken` (`src/lib/jwt.ts:33-42`). Bila belum login saat mengakses `/dashboard/*`, pengguna dialihkan ke `/login?redirect=<pathname>` (`:17-21`); bila sudah login tetapi membuka `/login` atau `/register`, dialihkan ke `/dashboard` (`:24-26`); bila role di dalam token tidak berhak membuka rute tersebut, langsung dialihkan kembali ke `/dashboard` (`:29-45`). *(Catatan penting: Permintaan ke `/api/*` sengaja tidak melewati middleware ini dan langsung ditangani oleh Langkah 4).*
3. **Langkah 3 — Verifikasi Sesi Klien & Pembentukan Kerangka UI (`src/lib/useDashboardAuth.ts:21-75` & `src/components/DashboardShell.tsx:79-404`)**:
   Saat komponen halaman dimuat di peramban, halaman memanggil `GET /api/auth/me` (baik melalui hook `useDashboardAuth` pada halaman modul baru maupun `useEffect` lokal pada halaman generasi awal `/dashboard`, `/dashboard/coa`, `/dashboard/kasir`, `/dashboard/laporan`) dilengkapi pengaman `AbortController` 6–8 detik (`src/lib/useDashboardAuth.ts:30-31`, `src/app/dashboard/page.tsx:114-115`). Endpoint `/api/auth/me` mengecek keaktifan akun di database, menghapus cookie basi jika database baru saja di-*reset* agar tidak terjadi *redirect loop* (`src/app/api/auth/me/route.ts:47-61`), serta memanggil `ensureOrgMasterDefaults` (`:63`) untuk memastikan periode akuntansi dan data master tahun berjalan siap dipakai. Setelah lolos, halaman dirender di dalam `DashboardShell` yang menyaring menu sidebar berdasarkan role melalui `hasMenuAccess` (`src/components/DashboardShell.tsx:116`, `src/lib/rbac-access.ts:42-44`).
4. **Langkah 4 — Otorisasi Live Database & Eksekusi Mesin Bisnis di API Route (`src/lib/rbac.ts:19-70`)**:
   Setiap API Route Handler memanggil `requireActiveSession(req, allowedRoles)` sebagai penjaga gerbang utama. Berbeda dengan middleware yang hanya percaya pada isi token JWT, `requireActiveSession` melakukan query langsung ke tabel `pengguna` beserta `organisasi` (`src/lib/rbac.ts:33-36`). Jika karyawan baru saja dinonaktifkan (`is_active === false` atau `deleted_at !== null`) atau perannya diturunkan oleh Pemilik detik itu juga, API seketika menolak permintaan dengan HTTP `401` atau `403` (`:38-57`). Setelah lolos, handler menjalankan validasi bisnis (mis. `runPurchaseSystemChecks` atau `runPrePostingChecks` di `src/lib/purchase-engine.ts:323, 569`).
5. **Langkah 5 — Transaksi Atomik Prisma ke PostgreSQL & Penyimpanan File Lokal**:
   Perubahan data yang menyentuh banyak tabel sekaligus (misalnya membuat transaksi + rincian barang + jurnal + rincian debit/kredit + mutasi saldo COA + mutasi stok barang + riwayat validasi + log audit) dibungkus dalam satu blok `prisma.$transaction(async (tx) => { ... })` (`src/app/api/transaksi/route.ts:193`, `src/app/api/validasi/[id]/route.ts:162`, `src/app/api/posting-jurnal/route.ts:123`). Apabila salah satu langkah gagal di tengah jalan, PostgreSQL membatalkan (*rollback*) seluruh perubahan sehingga tidak ada jurnal separuh jadi. Khusus untuk berkas lampiran bukti pembelian, biner file ditulis ke sistem berkas lokal `uploads/<id_organisasi>/<uuid>.<ext>` sedangkan metadatanya dicatat ke tabel `dokumen_transaksi` (`src/app/api/dokumen/route.ts:109-142`).

### 3.3 Status Komponen UI Bersama (`src/components/*`) & Endpoint Tanpa UI

Terdapat **10 komponen React** di `src/components/` serta satu endpoint backend yatim (*headless*) yang perlu dipahami status pemakaiannya:

| No | File Komponen / Modul | Status | Peran & Pemakai Aktual |
| :--- | :--- | :--- | :--- |
| 1 | `src/components/DashboardShell.tsx` | **Aktif (Inti)** | Kerangka tata letak seluruh 11 halaman `/dashboard/*`: sidebar kolapsibel (menyimpan status di `localStorage` kunci `bukuku_sidebar_collapsed` pada `:92-108`), *drawer* layar ponsel, *breadcrumb*, indikator jenis usaha & role, tombol keluar, dan pemicu modal bantuan. |
| 2 | `src/components/AuthStateCard.tsx` | **Aktif** | Menyediakan 3 layar status (`LoadingScreen`, `AuthErrorScreen`, `AccessDeniedScreen`) yang dipakai oleh halaman berbasis `useDashboardAuth` (`validasi`, `jurnal-pembelian`, `posting-jurnal`, `buku-besar`, `audit-trail`, `karyawan`, dan sebagian `transaksi`). |
| 3 | `src/components/StatusBadge.tsx` | **Aktif** | Menampilkan lencana warna semantik (hijau = valid/lunas/seimbang/terbuka, kuning = draft/menunggu/sebagian, merah = invalid/ditolak/ditutup/belum lunas, biru = sedang diproses) di hampir seluruh tabel operasional (`:5-61`). |
| 4 | `src/components/TransactionRoadmap.tsx` | **Aktif** | Menampilkan kartu progres 4 tahap pembelian (*Input Transaksi → Validasi → Jurnal Otomatis → Posting Jurnal*) beserta fungsi murni `computeRoadmapStates` (`:15-70`), dipakai di `/dashboard/validasi`, `/dashboard/jurnal-pembelian`, dan `/dashboard/posting-jurnal`. |
| 5 | `src/components/DocumentPreviewModal.tsx` | **Aktif** | Menampilkan pratinjau berkas bukti transaksi (`<iframe>` untuk PDF dan `<img>` untuk gambar) beserta tombol unduh (`:13-83`), dipakai di `/dashboard/transaksi`, `/dashboard/validasi`, dan `/dashboard/posting-jurnal`. |
| 6 | `src/components/ProfitLossChart.tsx` | **Aktif (Khusus Owner)** | Memanggil `/api/laporan/laba-rugi-chart` dan menggambar diagram batang CSS interaktif (Pendapatan, HPP+Beban, Laba/Rugi Bersih) dengan mode `harian`, `mingguan`, `bulanan` (`:54-426`). Dipakai di `/dashboard` (`:584`) dan `/dashboard/laporan` (`:452`) hanya jika `user.role === 'Owner'`. |
| 7 | `src/components/EmployeeManagerSection.tsx` | **Aktif (Khusus Owner)** | Mengelola daftar, formulir tambah, modal edit role/status/password, dan popup konfirmasi hapus/*soft-delete* karyawan (`:36-582`), dirender di `/dashboard/karyawan` (`:39`). |
| 8 | `src/components/FaqContactSection.tsx` | **Aktif (Publik)** | Menampilkan akordeon 5 FAQ dan kartu kontak WhatsApp (`6281234567890`) serta email (`support@bukuku.id`) di halaman depan `/` (`src/app/page.tsx:183`). |
| 9 | `src/components/SupportHelpModal.tsx` | **Aktif** | Modal bantuan cepat di dalam dashboard yang dibuka dari tombol sidebar `"QnA & Hubungi Kami"` pada `DashboardShell.tsx:262-275, 401`. |
| 10 | `src/components/DashboardNavbar.tsx` | **Legacy / Orphan (Tidak Terpakai)** | Bilah navigasi horizontal generasi awal yang hanya menampilkan 4 menu dan mengunci menu Kasir eksklusif untuk `Staff` (`:46-51`). `[TIDAK DITEMUKAN]` satu pun `import` ke file ini di seluruh `src/`; fungsinya telah digantikan sepenuhnya oleh `DashboardShell.tsx`. |
| — | `src/app/api/master/periode/route.ts` | **API Tanpa Halaman UI** | Menyediakan `GET` daftar periode dan `PUT` buka/tutup `PeriodeAkuntansi` (`Terbuka` / `Ditutup` di `:27-58`). Namun `[TIDAK DITEMUKAN]` satu pun panggilan `fetch('/api/master/periode')` di seluruh komponen/halaman UI frontend (`src/app/` maupun `src/components/`). |

### 3.4 Diagram Arsitektur Sistem

```mermaid
flowchart TD
    Browser["Browser Pengguna (Owner / Manager / Staff)"]
    Cookie["Cookie HTTP-Only (umkm_tenant_session JWT HS256)"]
    Middleware["Edge Middleware (src/middleware.ts)"]
    PublicUI["Halaman Publik & Auth (/, /login, /register)"]
    DashUI["11 Halaman Dashboard Client ('use client' + DashboardShell)"]
    AuthHook["Verifikasi Sesi Klien (useDashboardAuth -> GET /api/auth/me)"]
    APIRoutes["20 REST API Route Handlers (src/app/api/**/route.ts)"]
    RBACGuard["Guard Backend Live DB (requireActiveSession di src/lib/rbac.ts)"]
    BizEngine["Service & Engine Layer (purchase-engine.ts, master-defaults.ts, coa-templates.ts, audit.ts)"]
    PrismaORM["Prisma Client Singleton (src/lib/prisma.ts + $transaction)"]
    PostgresDB[("PostgreSQL Multi-Tenant DB (15 Tabel berfilter id_organisasi)")]
    LocalFS[("Local Filesystem (uploads/id_organisasi/uuid.ext)")]

    Browser -->|"Kirim HTTP Request"| Cookie
    Cookie -->|"Navigasi Halaman"| Middleware
    Middleware -->|"Belum Login / Publik"| PublicUI
    Middleware -->|"JWT Valid & Role Sesuai"| DashUI
    DashUI -->|"Mount Hook"| AuthHook
    AuthHook -->|"Validasi User & Auto-Seed Master"| APIRoutes
    PublicUI -->|"POST Login / Register"| APIRoutes
    DashUI -->|"Fetch JSON / FormData"| APIRoutes
    APIRoutes -->|"Cek JWT + is_active + deleted_at + Role"| RBACGuard
    RBACGuard -->|"Panggil Aturan Akuntansi"| BizEngine
    RBACGuard -->|"Query / Mutasi"| PrismaORM
    BizEngine -->|"Baca & Tulis Atomik"| PrismaORM
    PrismaORM -->|"SQL Query"| PostgresDB
    APIRoutes -->|"Tulis / Stream PDF, JPG, PNG"| LocalFS
```

---

## 4. Daftar Fitur per Modul

Secara keseluruhan, sistem memiliki tepat **14 halaman antarmuka (UI)** dan **20 file API Route** yang mengimplementasikan **40 HTTP Method Handlers** (`GET`, `POST`, `PUT`, `DELETE`). Tabel berikut memetakan seluruh halaman dan endpoint tersebut ke dalam **9 modul fungsional**, termasuk perbandingan izin akses pada tiga lapisan (**UI**, **Edge Middleware**, dan **API Backend**):

| Modul | Fitur | Fungsi | Role (UI / Middleware / API) | Halaman / Endpoint | Input & Output Utama | File Sumber |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Publik & Bantuan** | Landing Page & Pusat Bantuan | Menampilkan profil produk, dukungan 3 jenis usaha, penjelasan 3 role, FAQ, serta tautan kontak WhatsApp/Email (juga tersedia via modal di sidebar dashboard). | **UI**: Publik (Landing) & Semua Role (Modal Sidebar) / **MW**: Bebas (`/`) / **API**: — | `GET /` (UI) | **In**: Interaksi akordeon FAQ. **Out**: Halaman pemasaran & modal bantuan. | `src/app/page.tsx:5-194`, `src/components/FaqContactSection.tsx:53-177`, `src/components/SupportHelpModal.tsx:33-148` |
| **2. Autentikasi & Sesi** | Halaman & API Registrasi Usaha Baru | Mendaftarkan tenant `Organisasi` baru, membuat akun `Owner` pertama, men-*seed* template COA (23/25/28 akun), pajak, satuan, 12 periode, 4 barang, & 1 pemasok default, lalu menerbitkan cookie JWT 7 hari. | **UI**: Publik (Tamu) / **MW**: Redirect ke `/dashboard` jika sudah login / **API**: Publik | `/register` (UI), `POST /api/auth/register` | **In**: `nama_usaha`, `jenis_usaha`, `alamat?`, `nama_lengkap`, `username`, `password`. **Out**: JSON profil usaha + cookie `umkm_tenant_session` (`201`). | `src/app/register/page.tsx:8-255`, `src/app/api/auth/register/route.ts:8-171` |
| **2. Autentikasi & Sesi** | Halaman & API Login Pengguna | Memverifikasi `username`, keaktifan akun (`is_active` & `!deleted_at`), dan kecocokan hash password `bcrypt`, lalu menyetel cookie sesi JWT. | **UI**: Publik (Tamu) / **MW**: Redirect ke `/dashboard` jika sudah login / **API**: Publik | `/login` (UI), `POST /api/auth/login` | **In**: `username`, `password`. **Out**: JSON `organisasi` & `pengguna` + cookie HTTP-Only (`200`). | `src/app/login/page.tsx:7-145`, `src/app/api/auth/login/route.ts:6-101` |
| **2. Autentikasi & Sesi** | API Logout Sesi | Menghapus cookie `umkm_tenant_session` dengan mengatur nilai kosong dan `expires: new Date(0)`. | **UI**: Tombol Keluar di semua role / **MW**: — / **API**: Publik (Tanpa cek sesi) | `POST /api/auth/logout` | **In**: Kosong. **Out**: Pesan logout berhasil + pembersihan cookie (`200`). | `src/app/api/auth/logout/route.ts:4-19` |
| **2. Autentikasi & Sesi** | API Verifikasi Sesi Aktif & Auto-Seed Master | Memvalidasi cookie JWT terhadap record `Pengguna` live di DB, membersihkan cookie basi bila akun sudah tidak valid, dan memanggil `ensureOrgMasterDefaults`. | **UI**: Dipanggil otomatis semua halaman `/dashboard/*` / **MW**: — / **API**: Semua Role Aktif | `GET /api/auth/me` | **In**: Cookie `umkm_tenant_session`. **Out**: `{ authenticated, user, organisasi }` atau `401`/`503`. | `src/app/api/auth/me/route.ts:10-89` |
| **3. Dashboard & Ringkasan** | Ringkasan Usaha, Modal Penjualan Cepat, Filter & Ekspor CSV | Menampilkan kartu ringkasan (tampilan eksekutif + grafik laba rugi untuk `Owner`; tampilan tabel filter bulan/tahun, modal penjualan cepat untuk `Staff`, tombol hapus transaksi, dan ekspor CSV/cetak untuk `Manager`). *(Catatan: state `showAddMemberModal` di `:101` adalah dead code yang tidak dirender).* | **UI**: `Owner`, `Manager`, `Staff` (beda tampilan per role) / **MW**: Semua Role Login / **API**: Memanggil `/api/auth/me`, `/api/transaksi`, `/api/coa`, `/api/laporan/laba-rugi-chart` | `/dashboard` (UI) | **In**: Filter bulan/tahun, form penjualan cepat (`Staff`), aksi hapus transaksi. **Out**: Kartu KPI, grafik (`Owner`), tabel riwayat, file CSV. | `src/app/dashboard/page.tsx:68-1186` |
| **4. Organisasi & Karyawan** | Manajemen Karyawan & Hak Akses (CRUD + Soft Delete) | Melihat daftar anggota organisasi beserta jumlah aktivitasnya, menambah akun `Manager`/`Staff`, mengubah profil/role/password/status aktif, serta menghapus karyawan (otomatis *soft-delete* bila punya riwayat aktivitas, *hard-delete* bila belum punya riwayat) dengan proteksi `Owner` aktif terakhir. | **UI**: Khusus `Owner` / **MW**: Khusus `Owner` / **API**: Khusus `Owner` (`GET`, `POST`, `PUT`, `DELETE`) | `/dashboard/karyawan` (UI), `GET, POST, PUT, DELETE /api/organization/members` | **In**: Data pengguna (`username`, `password`, `nama_lengkap`, `role`, `is_active`) atau `?id=&mode=`. **Out**: Daftar `members` + `activity_count`, status `soft_deleted`/`hard_deleted`, log `AuditTrail`. | `src/app/dashboard/karyawan/page.tsx:10-43`, `src/components/EmployeeManagerSection.tsx:36-582`, `src/app/api/organization/members/route.ts:11-425` |
| **5. Master Data & COA** | Daftar Akun (COA), Saldo Awal, Penyeimbang Modal 1-Klik & Ekspor CSV | Menampilkan daftar akun COA dengan perhitungan saldo berjalan dari jurnal `Posted`, mengecek persamaan saldo awal `Aset = Liabilitas + Ekuitas`, menyediakan tombol *"Seimbangkan Otomatis (1-Klik)"* ke akun `3-1001`, CRUD akun COA, dan unduh CSV ber-UTF-8 BOM. | **UI**: `Owner`, `Manager` / **MW**: `Owner`, `Manager` / **API**: `Owner`, `Manager` (`GET`, `POST`, `PUT`, `DELETE`) | `/dashboard/coa` (UI), `GET, POST, PUT, DELETE /api/coa` | **In**: Filter `kelompok`, `search`, `month`, `year`; body COA (`kode_akun`, `nama_akun`, `kelompok_akun`, `saldo_normal`, `saldo_awal`). **Out**: Array `accounts` bersaldo dinamis, file CSV. | `src/app/dashboard/coa/page.tsx:56-1147`, `src/app/api/coa/route.ts:9-338` |
| **5. Master Data & COA** | API Master Kontak (Pelanggan & Pemasok) | Mengambil daftar kontak per tipe/status aktif, menambah kontak pemasok/pelanggan baru (dipakai modal cepat *"+ Pemasok Baru"* di halaman pembelian), dan memperbarui data/status aktif kontak. | **UI**: Modal tambah pemasok di semua role / **MW**: — / **API**: `GET` & `POST` Semua Role; `PUT` khusus `Owner`, `Manager` | `GET, POST, PUT /api/kontak` | **In**: Query `tipe`, `activeOnly`; body `{ tipe, nama, kontak, alamat, is_active }`. **Out**: `{ contacts }` atau `{ contact }`. | `src/app/api/kontak/route.ts:7-98`, `src/app/dashboard/transaksi/page.tsx:715-734, 921-927` |
| **5. Master Data & COA** | API Master Barang, Satuan & Pajak | Mengambil daftar master `Barang`, `Satuan`, dan `Pajak` organisasi (sekaligus memicu `ensureOrgMasterDefaults`), menambah barang baru (dipakai modal cepat *"Barang Baru"* khusus `Owner`/`Manager`), dan memperbarui data barang. | **UI**: Dropdown barang semua role; modal tambah barang `Owner`, `Manager` / **MW**: — / **API**: `GET` Semua Role; `POST` & `PUT` khusus `Owner`, `Manager` | `GET, POST, PUT /api/master/barang` | **In**: Query `activeOnly`; body `{ kode_barang, nama_barang, satuan, harga_beli, is_active }`. **Out**: `{ items, units, taxes }` atau `{ item }`. | `src/app/api/master/barang/route.ts:8-115`, `src/app/dashboard/transaksi/page.tsx:736-761, 1020-1029` |
| **5. Master Data & COA** | API Master Periode Akuntansi (Tanpa UI) | Mengambil daftar `PeriodeAkuntansi` bulanan organisasi dan mengubah status periode antara `'Terbuka'` dan `'Ditutup'`. *(Belum memiliki halaman/tombol di UI)*. | **UI**: `[TIDAK DITEMUKAN]` / **MW**: — / **API**: `GET` Semua Role; `PUT` khusus `Owner`, `Manager` | `GET, PUT /api/master/periode` | **In**: Body `PUT` `{ id, status: 'Terbuka' \| 'Ditutup' }`. **Out**: `{ periods }` atau `{ period }`. | `src/app/api/master/periode/route.ts:8-58` |
| **6. Kasir POS & Transaksi Instan** | Mesin Kasir Penjualan (POS) & API Transaksi Langsung | Mencatat penjualan pelanggan secara *real-time* (`Tunai`, `Transfer Bank`, `QRIS`) beserta rincian baris item bebas dan preset cepat, langsung membentuk `Jurnal` `Posted` dan menambah `Coa.saldo`, menampilkan struk siap cetak, serta mendukung baca/hapus transaksi. *(Di level API, `Owner`/`Manager` juga dapat mengirim `tipe: 'Pembelian'` atau `'Beban'` serta override `id_coa_debit`/`id_coa_kredit` tanpa UI)*. | **UI**: `Owner`, `Manager`, `Staff` (semua role melihat link di sidebar `DashboardShell.tsx:216-236`) / **MW**: Semua Role Login / **API**: Semua Role (`Staff` dibatasi hanya `Penjualan` & hanya melihat/menghapus data miliknya sendiri) | `/dashboard/kasir` (UI), `GET, POST, DELETE /api/transaksi` | **In**: `deskripsi`, `pelanggan`, `metode_bayar`, `total`, `items[]`, opsional `tipe`, `id_coa_debit`, `id_coa_kredit`. **Out**: `transaksi` (`Diposting`) + `jurnal` (`Posted`), pembalikan & *hard-delete* saat `DELETE`. | `src/app/dashboard/kasir/page.tsx:62-799`, `src/app/api/transaksi/route.ts:9-406` |
| **7. Pembelian, Dokumen & Validasi** | Input & Kelola Pengajuan Transaksi Pembelian | Menyusun transaksi pembelian multi-barang dari master `Barang` dan `Pemasok` dengan perhitungan diskon baris, pajak baris, biaya tambahan/ongkir, pilihan bayar (`Lunas`, `Belum Lunas`, `Sebagian`), simpan sebagai `Draft`, edit draft/transaksi yang dikembalikan, hapus `Draft`, atau ajukan ke antrean `Menunggu Validasi`. | **UI**: `Owner`, `Manager`, `Staff` / **MW**: Semua Role Login / **API**: Semua Role (`Staff` hanya melihat, mengedit, & menghapus pembelian miliknya sendiri) | `/dashboard/transaksi` (UI), `GET, POST, PUT, DELETE /api/pembelian` | **In**: `?nextNumber=true` atau filter daftar; payload faktur, pemasok, metode/status bayar, `items[]`, `action: 'draft' \| 'submit'`. **Out**: Record `Transaksi` + `TransaksiDetail` + `ValidasiHistory` + `AuditTrail`. | `src/app/dashboard/transaksi/page.tsx:130-1871`, `src/app/api/pembelian/route.ts:26-576` |
| **7. Pembelian, Dokumen & Validasi** | Unggah, Ganti, Pratinjau & Hapus Dokumen Bukti | Mengunggah atau mengganti lampiran bukti faktur/nota/bukti bayar (PDF/JPG/PNG maks 5 MB dengan verifikasi *magic bytes*) ke disk lokal saat status `Draft` atau `Dikembalikan untuk Perbaikan`, menghapus lampiran sebelum diajukan, serta men-*stream* file untuk pratinjau/unduh aman. | **UI**: Unggah/hapus di `/dashboard/transaksi`; pratinjau di `transaksi`, `validasi`, `posting-jurnal` / **MW**: — / **API**: Semua Role (`Staff` hanya untuk dokumen pada transaksi miliknya sendiri) | `POST, DELETE /api/dokumen`, `GET /api/dokumen/[id]` | **In**: `FormData(file, id_transaksi, jenis_dokumen, replace_id?)` atau `?id=` / param `[id]`. **Out**: Metadata `DokumenTransaksi` atau stream biner dengan header `Content-Disposition: inline`. | `src/app/api/dokumen/route.ts:45-226`, `src/app/api/dokumen/[id]/route.ts:9-56`, `src/components/DocumentPreviewModal.tsx:13-83` |
| **7. Pembelian, Dokumen & Validasi** | Pemeriksaan 8 Cek Sistem & Keputusan Validasi Pembelian | Menjalankan 8 pemeriksaan otomatis backend atas pengajuan pembelian, menampilkan pratinjau jurnal otomatis, dan mengeksekusi keputusan validator: **Kembalikan (`return`)**, **Tolak Permanen (`reject`)**, atau **Setujui (`approve`)** yang otomatis membentuk `Jurnal` pembelian berstatus `Draft`. | **UI**: `Owner`, `Manager` / **MW**: `Owner`, `Manager` / **API**: `Owner`, `Manager` (`GET`, `POST`) | `/dashboard/validasi` (UI), `GET, POST /api/validasi/[id]` | **In**: Param `[id]`; body `POST` `{ tindakan: 'return' \| 'reject' \| 'approve', catatan }`. **Out**: Hasil 8 cek (`VALID`/`INVALID`), `journalPreview`, update status transaksi, pembentukan `Jurnal` `Draft` (saat `approve`). | `src/app/dashboard/validasi/page.tsx:80-832`, `src/app/api/validasi/[id]/route.ts:11-328`, `src/lib/purchase-engine.ts:323-564` |
| **8. Jurnal, Posting & Buku Besar** | Tinjau Jurnal Otomatis Pembelian, Catatan Draft & Jurnal Pembalik | Menampilkan daftar jurnal otomatis pembelian (`Draft` & `Posted`) beserta jurnal `Pembalik`, memperbarui catatan pada jurnal `Draft`, mencetak bukti jurnal, serta membuat **Jurnal Pembalik (*Reversing Entry*)** atas jurnal `Posted` (membalik Debit/Kredit dan saldo COA tanpa mengedit jurnal asli). | **UI**: `Owner`, `Manager` / **MW**: `Owner`, `Manager` / **API**: `Owner`, `Manager` (`GET`, `PUT`) | `/dashboard/jurnal-pembelian` (UI), `GET, PUT /api/jurnal-pembelian` | **In**: Body `PUT` `{ id, action: 'update_note', catatan }` atau `{ id, action: 'reverse', alasan_pembalik }`. **Out**: Daftar `journals` atau jurnal pembalik baru `JRN-REV-...` (`Posted`). | `src/app/dashboard/jurnal-pembelian/page.tsx:72-636`, `src/app/api/jurnal-pembelian/route.ts:9-211` |
| **8. Jurnal, Posting & Buku Besar** | Pemeriksaan Pra-Posting (7 Cek) & Posting Final ke Buku Besar | Mengevaluasi 7 syarat akhir pra-posting atas jurnal `Draft`, lalu memposting jurnal secara atomik: mengubah status `Jurnal -> Posted` dan `Transaksi -> Diposting`, menambah `Barang.stok`, meng-*increment* `Coa.saldo`, serta mencatat `ValidasiHistory` dan `AuditTrail`. | **UI**: `Owner`, `Manager` / **MW**: `Owner`, `Manager` / **API**: `Owner`, `Manager` (`GET`, `POST`) | `/dashboard/posting-jurnal` (UI), `GET, POST /api/posting-jurnal` | **In**: Query `?id=`; body `POST` `{ id_jurnal, catatan? }`. **Out**: Hasil 7 cek `preCheck`, konfirmasi `jurnal` `Posted`, pembaruan stok & saldo akun. | `src/app/dashboard/posting-jurnal/page.tsx:66-657`, `src/app/api/posting-jurnal/route.ts:10-220`, `src/lib/purchase-engine.ts:569-709` |
| **8. Jurnal, Posting & Buku Besar** | Buku Besar (*General Ledger*) & Grafik Pergerakan Saldo Akun | Menyajikan mutasi kronologis per akun COA yang murni ditarik dari jurnal berstatus `Posted`, lengkap dengan perhitungan Saldo Awal Periode, Total Debit, Total Kredit, Saldo Akhir berjalan per baris (*running balance*), serta grafik garis SVG (`BalanceSparkChart`). | **UI**: `Owner`, `Manager` / **MW**: `Owner`, `Manager` / **API**: `Owner`, `Manager` (`GET`) | `/dashboard/buku-besar` (UI), `GET /api/buku-besar` | **In**: Query `id_coa`, `kelompok`, `month`, `year`. **Out**: `selectedAccount`, `rekap`, `mutasi[]` dengan saldo berjalan, dan titik `chartData[]`. | `src/app/dashboard/buku-besar/page.tsx:58-477`, `src/app/api/buku-besar/route.ts:9-169` |
| **9. Laporan & Audit Trail** | Paket Laporan Keuangan SAK EMKM (Laba Rugi, Neraca, CALK) | Menyusun 3 laporan keuangan resmi berbasis jurnal `Posted` sesuai filter bulan/tahun—(1) Laporan Laba Rugi, (2) Laporan Posisi Keuangan/Neraca beserta cek keseimbangan Aktiva vs Pasiva, dan (3) Catatan atas Laporan Keuangan (CALK)—dilengkapi ekspor CSV dan tata letak tanda tangan cetak/PDF. | **UI**: `Owner`, `Manager` / **MW**: `Owner`, `Manager` / **API**: `Owner`, `Manager` (`GET`) | `/dashboard/laporan` (UI), `GET /api/laporan` | **In**: Query `month` (`1..12` / `all`), `year` (`2024..2026` / `all`). **Out**: Objek JSON `{ organisasi, periode, laba_rugi, posisi_keuangan, calk }` & unduhan CSV. | `src/app/dashboard/laporan/page.tsx:87-804`, `src/app/api/laporan/route.ts:7-252` |
| **9. Laporan & Audit Trail** | API Grafik Laba Rugi Periodik | Mengagregasi jurnal `Posted` ke dalam deret waktu **Harian** (14 hari terakhir), **Mingguan** (8 minggu terakhir dimulai Senin), atau **Bulanan** (Jan–Des tahun terpilih) untuk komponen `ProfitLossChart`. | **UI**: Hanya dirender bila `role === 'Owner'` / **MW**: — / **API**: Khusus `Owner` (`GET`) | `GET /api/laporan/laba-rugi-chart` | **In**: Query `period` (`harian` \| `mingguan` \| `bulanan`), `year`. **Out**: `{ period, year, series[], summary }`. | `src/app/api/laporan/laba-rugi-chart/route.ts:39-216`, `src/components/ProfitLossChart.tsx:54-426` |
| **9. Laporan & Audit Trail** | Jejak Audit (*Audit Trail*) & Linimasa 6 Tahap Pembelian | Menampilkan log aktivitas sistem secara *read-only* (maksimal 300 entri terbaru) dengan filter preset waktu/pencarian, ditambah pelacak visual 6 tahap siklus hidup untuk 100 transaksi pembelian terakhir. | **UI**: `Owner`, `Manager` / **MW**: `Owner`, `Manager` / **API**: `Owner`, `Manager` (`GET`, tanpa endpoint edit/hapus) | `/dashboard/audit-trail` (UI), `GET /api/audit-trail` | **In**: Query `preset` (`today` \| `week` \| `month` \| `year` \| `custom` \| `all`), `startDate`, `endDate`, `search`, `aktivitas`. **Out**: `{ logs[], timelines[] }`. | `src/app/dashboard/audit-trail/page.tsx:62-532`, `src/app/api/audit-trail/route.ts:8-123` |

---

## 5. Desain Database

### 5.1 Klasifikasi 15 Tabel & Daftar Tabel Akuntansi Standar yang `[TIDAK DITEMUKAN]`

Skema aktif pada `prisma/schema.prisma:14-407` terdiri atas **15 model/tabel** yang seluruhnya memiliki kunci isolasi tenant `id_organisasi` (kecuali dua tabel anak tingkat detail—`transaksi_detail` dan `jurnal_detail`—yang mewarisi isolasi tenant dari tabel induknya `transaksi` dan `jurnal`). Untuk memudahkan pemahaman awam maupun akuntan, ke-15 tabel tersebut dikelompokkan menjadi empat domain:

1. **Tabel Inti Akuntansi / Buku Besar (4 Tabel)**:
   - `coa` (Daftar Akun / Bagan Akun)
   - `periode_akuntansi` (Kalender Buka/Tutup Buku Bulanan)
   - `jurnal` (Header Jurnal Umum *Double-Entry*)
   - `jurnal_detail` (Baris Debit & Kredit Jurnal)
2. **Tabel Operasional Transaksi & Bukti Dokumen (3 Tabel)**:
   - `transaksi` (Header Penjualan POS, Pembelian Terstruktur, maupun Beban)
   - `transaksi_detail` (Rincian Item Barang/Jasa per Transaksi)
   - `dokumen_transaksi` (Metadata Berkas Lampiran Faktur/Nota/Bukti Bayar)
3. **Tabel Master Usaha, Multi-Tenant & Pengguna (6 Tabel)**:
   - `organisasi` (Akar Tenant UMKM: Nama & Jenis Usaha)
   - `pengguna` (Akun Login & Role RBAC Karyawan/Pemilik)
   - `kontak` (Buku Alamat Pelanggan & Pemasok)
   - `barang` (Katalog Master Barang, Harga Beli Acuan, & Saldo Stok)
   - `pajak` (Master Tarif Pajak PPN / PPh)
   - `satuan` (Master Satuan Kuantitas Barang/Jasa)
4. **Tabel Pengendalian Internal & Jejak Audit (2 Tabel)**:
   - `validasi_history` (Riwayat Pengajuan, Pemeriksaan 8 Cek/7 Cek JSON, Persetujuan/Penolakan)
   - `audit_trail` (Catatan Log Aktivitas Permanen / *Immutable Activity Log*)

Sebaliknya, berikut adalah **tabel-tabel yang lazim ada pada perangkat lunak akuntansi lengkap namun `[TIDAK DITEMUKAN]` sebagai tabel terpisah** di skema saat ini:
- **Tabel Pelunasan Utang / Piutang (`pembayaran` / `payment_allocations`) `[TIDAK DITEMUKAN]`**: Sistem mencatat munculnya `Utang Usaha` pada pembelian kredit/sebagian, tetapi tidak memiliki tabel pembayaran cicilan/pelunasan faktur di kemudian hari.
- **Tabel Kartu Persediaan / Mutasi Stok & Layer HPP (`kartu_stok` / `inventory_movements`) `[TIDAK DITEMUKAN]`**: Tabel `barang` hanya menyimpan satu angka agregat `stok` (`Float`) dan `harga_beli` terakhir tanpa tabel riwayat keluar-masuk barang per tanggal maupun perhitungan FIFO/Average.
- **Tabel Aset Tetap & Jadwal Penyusutan (`aset_tetap` / `depreciation_schedules`) `[TIDAK DITEMUKAN]`**: Meskipun terdapat akun `1-1005 Peralatan & Inventaris Usaha` dan `1-1006 Akumulasi Penyusutan Peralatan`, tidak ada tabel daftar aset tetap, umur ekonomis, dan penyusutan bulanan.
- **Tabel Rekonsiliasi & Mutasi Rekening Bank (`rekening_bank` / `mutasi_bank`) `[TIDAK DITEMUKAN]`**: Semua transaksi non-tunai bermuara langsung ke satu akun `1-1002 Bank Operasional`.
- **Tabel Produksi / *Bill of Materials* (`bom` / `perintah_produksi`) `[TIDAK DITEMUKAN]`**: Walaupun mendukung jenis usaha `Manufaktur`, tidak ada tabel resep konversi bahan baku menjadi WIP dan barang jadi.
- **Tabel Cabang/Gudang (`cabang` / `gudang`) & Multi-Mata Uang (`mata_uang` / `kurs`) `[TIDAK DITEMUKAN]`**: Setiap organisasi diasumsikan satu lokasi tunggal dan satu mata uang Rupiah (IDR).

### 5.2 Perbandingan `prisma/schema.prisma` vs `prisma/schema.postgresql.sql` & Anomali DDL

Di dalam folder `prisma/` terdapat dua definisi skema yang **sangat berbeda** dan wajib dipahami agar tim pengembang tidak salah menjalankan skrip di server produksi:

| Aspek Perbandingan | `prisma/schema.prisma` (Sumber Aktif ORM) | `prisma/schema.postgresql.sql` (Skrip Legacy Fase 1–2) | Dampak Teknis & Akuntansi |
| :--- | :--- | :--- | :--- |
| **Jumlah Tabel** | **15 Model/Tabel** lengkap (`:17-407`). | Hanya **10 Tabel** awal (tanpa `barang`, `periode_akuntansi`, `dokumen_transaksi`, `validasi_history`, `audit_trail`). | Menjalankan file `.sql` saja akan membuat seluruh fitur pembelian, buku besar, periode, dan audit gagal (`500` table not found). |
| **Tipe Data Nominal Uang & Kuantitas** | Seluruh kolom uang, tarif, dan stok memakai **`Float`** (`DOUBLE PRECISION` IEEE-754 biner 64-bit), mis. `Coa.saldo` (`:81`), `Transaksi.total` (`:121`), `JurnalDetail.debit/kredit` (`:218-219`), `Barang.stok` (`:295`). | Memakai tipe desimal eksak **`NUMERIC(15, 2)`** untuk nominal uang, **`NUMERIC(10, 2)`** untuk kuantitas, dan **`NUMERIC(5, 2)`** untuk tarif pajak (`:53-54, 65-67, 89-90, 255`). | `NUMERIC(15,2)` pada `.sql` sebenarnya adalah praktik akuntansi yang benar. Penggunaan `Float` di `schema.prisma` membuka risiko selisih pembulatan pecahan biner (`0.1 + 0.2 = 0.30000000000000004`) pada akumulasi ribuan jurnal. |
| **Tipe Kolom Enumerasi** | Memakai **`String`** bebas tanpa enum database (hanya komentar di skema, mis. `// Role: 'Owner' \| 'Manager' \| 'Staff'` di `:51`). | Mendefinisikan 5 PostgreSQL `ENUM` ketat: `jenis_usaha_enum`, `role_enum`, `kelompok_akun_enum`, `saldo_normal_enum`, `tipe_kontak_enum` (`:9-27`). | Dengan `String` bebas di Prisma, kesalahan ketik pada skrip eksternal/query manual tidak akan ditolak oleh level database. |
| **Aturan FK `Transaksi.id_kontak`** | `onDelete` tidak ditulis eksplisit (`:137`), sehingga Prisma menerapkan default **`ON DELETE RESTRICT`** saat `id_kontak` terisi. | Menulis eksplisit **`ON DELETE SET NULL`** (`:45`). | Pada skema Prisma aktif, kontak pemasok/pelanggan yang pernah dipakai di transaksi tidak bisa dihapus keras dari DB. |
| **Anomali Struktur Skrip** | Bersih, terurut, dan sinkron dengan seluruh kode TypeScript `src/`. | **Rusak karena duplikasi *copy-paste* 5 kali**: blok DDL `CREATE INDEX idx_satuan_id_organisasi` diikuti tabel `7. transaksi`, `8. transaksi_detail`, `9. jurnal`, dan `10. jurnal_detail` tercetak berulang-ulang di baris `38-94`, `106-161`, `192-247`, `259-314`, dan `325-381`. | Lebih fatal lagi, pada eksekusi pertama di DB kosong, baris `38` membuat indeks pada tabel `satuan` (padahal `satuan` baru dibuat di baris `318`), baris `44-45` merujuk `pengguna` & `kontak` (baru dibuat di `:96` & `:182`), dan baris `88` merujuk `coa` (baru dibuat di `:166`). Skrip `.sql` ini **pasti gagal dieksekusi dari nol** di PostgreSQL murni. |

### 5.3 Spesifikasi Lengkap 15 Entitas Database (`prisma/schema.prisma`)

Tabel berikut merinci ke-15 model database aktif beserta Primary Key (PK), Foreign Key (FK) & perilaku `onDelete`, batasan unik (`@@unique`), indeks (`@@index`), serta kolom-kolom kuncinya:

| No | Model Prisma (`@@map`) & Baris | PK & Batasan Unik (`@@unique`) | Relasi FK & Aturan `onDelete` | Indeks (`@@index`) | Kolom Penting & Peran Bisnis |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **`Organisasi`** (`organisasi`) `schema.prisma:17-40` | `id` (UUID PK) | Root tenant (induk dari 12 tabel). | — | `nama_usaha`, `jenis_usaha` (`'Jasa'` \| `'Dagang'` \| `'Manufaktur'`), `alamat?`, `created_at`, `updated_at`. Menentukan template COA & barang awal usaha. |
| 2 | **`Pengguna`** (`pengguna`) `schema.prisma:45-67` | `id` (UUID PK); `username` (`@unique` global lintas seluruh organisasi!) | `id_organisasi -> organisasi.id` (`Cascade`) | `[id_organisasi]` | `password` (hash bcrypt), `nama_lengkap`, `role` (`@default("Owner")`), `is_active` (`@default(true)`), `deleted_at?` (penanda *soft-delete*). Catatan: karena `username` unik secara global (`:48`), dua UMKM berbeda tidak bisa sama-sama memakai username `kasir1`. |
| 3 | **`Coa`** (`coa`) `schema.prisma:72-93` | `id` (UUID PK); `@@unique([id_organisasi, kode_akun])` | `id_organisasi -> organisasi.id` (`Cascade`) | `[id_organisasi]` | `kode_akun` (mis. `1-1001`), `nama_akun`, `kelompok_akun` (`Aset` \| `Liabilitas` \| `Ekuitas` \| `Pendapatan` \| `HPP` \| `Beban`), `saldo_normal` (`Debit` \| `Kredit`), `saldo_awal` (`Float`, default `0`), `saldo` (`Float`, cache saldo berjalan). |
| 4 | **`Transaksi`** (`transaksi`) `schema.prisma:98-148` | `id` (UUID PK). *(Catatan: `nomor_transaksi` dan `nomor_faktur` tidak diberi `@unique` di level DB, hanya dicek di level aplikasi)*. | `id_organisasi -> organisasi.id` (`Cascade`); `id_pengguna -> pengguna.id` (`Restrict`); `id_kontak? -> kontak.id` (`Restrict`); `id_validator? -> pengguna.id` (`SetNull`); `id_poster? -> pengguna.id` (`SetNull`) | `[id_organisasi]`, `[id_organisasi, status_transaksi]`, `[id_organisasi, nomor_faktur]` | Menyimpan baik transaksi POS maupun pembelian: `nomor_transaksi`, `nomor_faktur?`, `tanggal`, `tanggal_jatuh_tempo?`, `tipe` (`Penjualan` \| `Pembelian` \| `Beban`), `pelanggan?` (diisi nama pelanggan pada POS, tetapi diisi **nama pemasok** pada pembelian di `pembelian/route.ts:248`), `metode_bayar`, `status_pembayaran` (`Lunas` \| `Belum Lunas` \| `Sebagian`), `jenis_pembelian` (`Tunai` \| `Kredit`), `subtotal_sebelum_diskon`, `total_diskon`, `total_pajak`, `biaya_tambahan`, `total_bayar`, `total`, `status_transaksi` (`Draft` \| `Menunggu Validasi` \| `Dikembalikan untuk Perbaikan` \| `Ditolak` \| `Disetujui` \| `Diposting`, default `"Diposting"`), serta jejak waktu/aktor pengajuan, validasi, dan posting. |
| 5 | **`TransaksiDetail`** (`transaksi_detail`) `schema.prisma:153-173` | `id` (UUID PK) | `id_transaksi -> transaksi.id` (`Cascade`); `id_barang? -> barang.id` (`SetNull`) | `[id_transaksi]`, `[id_barang]` | `kode_barang?`, `deskripsi_item`, `satuan?` (`"Pcs"`), `kuantitas` (`Float`), `harga_satuan` (`Float`), `diskon` (`Float`), `tarif_pajak` (`Float`), `pajak` (`Float`), `subtotal` (`Float`). Pada POS `id_barang` selalu `null`; pada Pembelian `id_barang` wajib terisi. |
| 6 | **`Jurnal`** (`jurnal`) `schema.prisma:178-209` | `id` (UUID PK); `id_transaksi?` (`@unique` — relasi 1-ke-1 dengan `Transaksi`) | `id_organisasi -> organisasi.id` (`Cascade`); `id_transaksi? -> transaksi.id` (`SetNull`); `id_periode? -> periode_akuntansi.id` (`SetNull`) | `[id_organisasi]`, `[id_organisasi, status]` | `nomor_jurnal`, `tanggal`, `keterangan`, `status` (`Draft` \| `Posted`, default `"Posted"`), `jenis_jurnal` (`Umum` \| `Pembelian` \| `Penjualan` \| `Penyesuaian` \| `Pembalik`), `jurnal_asal_id?` (**String biasa tanpa relasi FK dan tanpa `@unique`** untuk menunjuk jurnal yang dibalik), `aturan_jurnal?`, `catatan?`, `posted_by?` (menyimpan string `nama_lengkap`, bukan FK UUID pengguna), `posted_at?`, `total_debit` (`Float`), `total_kredit` (`Float`). |
| 7 | **`JurnalDetail`** (`jurnal_detail`) `schema.prisma:214-228` | `id` (UUID PK) | `id_jurnal -> jurnal.id` (`Cascade`); **`id_coa -> coa.id` (`onDelete: Cascade` — RISIKO KRITIS!)** | `[id_jurnal]`, `[id_coa]` | `debit` (`Float`, default `0`), `kredit` (`Float`, default `0`), `keterangan?`. Aturan `onDelete: Cascade` ke `coa` menyebabkan penghapusan satu akun COA langsung melenyapkan baris debit/kreditnya di seluruh jurnal historis tanpa menghapus pasangan lawannya! |
| 8 | **`Kontak`** (`kontak`) `schema.prisma:233-250` | `id` (UUID PK) | `id_organisasi -> organisasi.id` (`Cascade`) | `[id_organisasi]` | `tipe` (`'Pelanggan'` \| `'Pemasok'`), `nama`, `kontak?` (telepon/email), `alamat?`, `is_active` (`Boolean`, default `true`). |
| 9 | **`Pajak`** (`pajak`) `schema.prisma:255-267` | `id` (UUID PK) | `id_organisasi -> organisasi.id` (`Cascade`) | `[id_organisasi]` | `nama_pajak` (mis. `'PPN 11%'`, `'PPh 23 (Jasa)'`), `tarif_persen` (`Float`). Tidak memiliki kolom pembeda sifat pajak (pemungutan PPN vs pemotongan PPh). |
| 10 | **`Satuan`** (`satuan`) `schema.prisma:272-283` | `id` (UUID PK) | `id_organisasi -> organisasi.id` (`Cascade`) | `[id_organisasi]` | `nama_satuan` (mis. `'Pcs'`, `'Kg'`, `'Box'`, `'Jam'`). |
| 11 | **`Barang`** (`barang`) `schema.prisma:288-308` | `id` (UUID PK); `@@unique([id_organisasi, kode_barang])` | `id_organisasi -> organisasi.id` (`Cascade`); `id_coa_persediaan? -> coa.id` (`SetNull`) | `[id_organisasi]` | `kode_barang`, `nama_barang`, `satuan` (`"Pcs"`), `harga_beli` (`Float`), `stok` (`Float`, default `0`), `is_active` (`true`), `id_coa_persediaan?` (diisi saat seed default, tetapi saat ini diabaikan oleh mesin jurnal pembelian!). |
| 12 | **`PeriodeAkuntansi`** (`periode_akuntansi`) `schema.prisma:313-332` | `id` (UUID PK); `@@unique([id_organisasi, bulan, tahun])` | `id_organisasi -> organisasi.id` (`Cascade`) | `[id_organisasi]` | `nama_periode` (mis. `'Desember 2026'`), `bulan` (`Int` 1–12), `tahun` (`Int`), `tanggal_mulai`, `tanggal_selesai`, `status` (`'Terbuka'` \| `'Ditutup'`, default `'Terbuka'`). |
| 13 | **`DokumenTransaksi`** (`dokumen_transaksi`) `schema.prisma:337-355` | `id` (UUID PK) | `id_organisasi -> organisasi.id` (`Cascade`); `id_transaksi -> transaksi.id` (`Cascade`) | `[id_organisasi]`, `[id_transaksi]` | `jenis_dokumen` (default `"Faktur Pembelian"`), `nama_file`, `mime_type`, `ukuran_file` (`Int` byte), `file_path` (path relatif di dalam `uploads/`), `uploaded_by?` (string nama pengunggah), `created_at`. |
| 14 | **`ValidasiHistory`** (`validasi_history`) `schema.prisma:360-379` | `id` (UUID PK) | `id_organisasi -> organisasi.id` (`Cascade`); `id_transaksi -> transaksi.id` (`Cascade`); `id_pengguna -> pengguna.id` (`Cascade`) | `[id_organisasi]`, `[id_transaksi]` | `nama_pengguna`, `role_pengguna` (snapshot teks saat aksi dilakukan), `tindakan` (`Dibuat` \| `Diajukan` \| `Diperbarui` \| `Disetujui` \| `Dikembalikan untuk Perbaikan` \| `Ditolak` \| `Diposting`), `catatan?`, `hasil_cek_sistem?` (`Json` snapshot 8 cek atau 7 cek), `created_at`. |
| 15 | **`AuditTrail`** (`audit_trail`) `schema.prisma:384-407` | `id` (UUID PK) | `id_organisasi -> organisasi.id` (`Cascade`); `id_pengguna? -> pengguna.id` (`SetNull`); `id_transaksi? -> transaksi.id` (`SetNull`); `id_jurnal? -> jurnal.id` (`SetNull`) | `[id_organisasi]`, `[id_transaksi]`, `[created_at]` | `nama_pengguna`, `role_pengguna` (snapshot permanen sehingga tetap terbaca meski `Pengguna` dihapus keras dan `id_pengguna` menjadi `NULL`), `aktivitas`, `objek`, `keterangan`, `metadata?` (`Json`), `created_at`. |

### 5.4 Diagram Entity-Relationship (ERD) Lengkap 15 Entitas

```mermaid
erDiagram
    ORGANISASI ||--o{ PENGGUNA : "memiliki_anggota"
    ORGANISASI ||--o{ COA : "memiliki_akun"
    ORGANISASI ||--o{ KONTAK : "memiliki_kontak"
    ORGANISASI ||--o{ PAJAK : "memiliki_pajak"
    ORGANISASI ||--o{ SATUAN : "memiliki_satuan"
    ORGANISASI ||--o{ BARANG : "memiliki_barang"
    ORGANISASI ||--o{ PERIODE_AKUNTANSI : "memiliki_periode"
    ORGANISASI ||--o{ TRANSAKSI : "mencatat_transaksi"
    ORGANISASI ||--o{ DOKUMEN_TRANSAKSI : "menyimpan_dokumen"
    ORGANISASI ||--o{ JURNAL : "membukukan_jurnal"
    ORGANISASI ||--o{ VALIDASI_HISTORY : "merekam_validasi"
    ORGANISASI ||--o{ AUDIT_TRAIL : "merekam_audit"

    PENGGUNA ||--o{ TRANSAKSI : "menginput_id_pengguna"
    PENGGUNA ||--o{ TRANSAKSI : "memvalidasi_id_validator"
    PENGGUNA ||--o{ TRANSAKSI : "memposting_id_poster"
    PENGGUNA ||--o{ VALIDASI_HISTORY : "mengeksekusi_validasi"
    PENGGUNA ||--o{ AUDIT_TRAIL : "pelaku_aktivitas"

    KONTAK ||--o{ TRANSAKSI : "mitra_transaksi"
    COA ||--o{ BARANG : "akun_persediaan"
    COA ||--o{ JURNAL_DETAIL : "mutasi_debit_kredit"
    BARANG ||--o{ TRANSAKSI_DETAIL : "referensi_item"
    PERIODE_AKUNTANSI ||--o{ JURNAL : "periode_pembukuan"

    TRANSAKSI ||--o{ TRANSAKSI_DETAIL : "rincian_baris"
    TRANSAKSI ||--o{ DOKUMEN_TRANSAKSI : "lampiran_bukti"
    TRANSAKSI ||--o| JURNAL : "menghasilkan_1_jurnal"
    TRANSAKSI ||--o{ VALIDASI_HISTORY : "riwayat_keputusan"
    TRANSAKSI ||--o{ AUDIT_TRAIL : "jejak_transaksi"

    JURNAL ||--o{ JURNAL_DETAIL : "baris_jurnal"
    JURNAL ||--o{ AUDIT_TRAIL : "jejak_jurnal"

    ORGANISASI {
        string id PK "UUID"
        string nama_usaha
        string jenis_usaha "Jasa atau Dagang atau Manufaktur"
        string alamat
        datetime created_at
        datetime updated_at
    }

    PENGGUNA {
        string id PK "UUID"
        string id_organisasi FK
        string username UK "Unik global"
        string password "Hash bcrypt"
        string nama_lengkap
        string role "Owner atau Manager atau Staff"
        boolean is_active
        datetime deleted_at
        datetime created_at
        datetime updated_at
    }

    COA {
        string id PK "UUID"
        string id_organisasi FK
        string kode_akun "Unik per organisasi"
        string nama_akun
        string kelompok_akun "Aset Liabilitas Ekuitas Pendapatan HPP Beban"
        string saldo_normal "Debit atau Kredit"
        float saldo_awal
        float saldo
        datetime created_at
        datetime updated_at
    }

    TRANSAKSI {
        string id PK "UUID"
        string id_organisasi FK
        string id_pengguna FK
        string id_kontak FK
        string nomor_transaksi
        string nomor_faktur
        datetime tanggal
        datetime tanggal_jatuh_tempo
        string tipe "Penjualan Pembelian Beban"
        string deskripsi
        string pelanggan
        string metode_bayar "Tunai QRIS Transfer_Bank Kredit"
        string status_pembayaran "Lunas Belum_Lunas Sebagian"
        string jenis_pembelian "Tunai atau Kredit"
        float subtotal_sebelum_diskon
        float total_diskon
        float total_pajak
        float biaya_tambahan
        float total_bayar
        float total
        string status_transaksi "Draft Menunggu_Validasi Disetujui Diposting dll"
        string id_validator FK
        string id_poster FK
        datetime created_at
        datetime updated_at
    }

    TRANSAKSI_DETAIL {
        string id PK "UUID"
        string id_transaksi FK
        string id_barang FK
        string kode_barang
        string deskripsi_item
        string satuan
        float kuantitas
        float harga_satuan
        float diskon
        float tarif_pajak
        float pajak
        float subtotal
    }

    JURNAL {
        string id PK "UUID"
        string id_organisasi FK
        string id_transaksi FK "Unik 1-ke-1 opsional"
        string id_periode FK
        string nomor_jurnal
        datetime tanggal
        string keterangan
        string status "Draft atau Posted"
        string jenis_jurnal "Umum Pembelian Penjualan Penyesuaian Pembalik"
        string jurnal_asal_id "Referensi longgar tanpa FK"
        string aturan_jurnal
        string catatan
        string posted_by
        datetime posted_at
        float total_debit
        float total_kredit
        datetime created_at
        datetime updated_at
    }

    JURNAL_DETAIL {
        string id PK "UUID"
        string id_jurnal FK
        string id_coa FK "onDelete Cascade"
        float debit
        float kredit
        string keterangan
    }

    KONTAK {
        string id PK "UUID"
        string id_organisasi FK
        string tipe "Pelanggan atau Pemasok"
        string nama
        string kontak
        string alamat
        boolean is_active
        datetime created_at
        datetime updated_at
    }

    PAJAK {
        string id PK "UUID"
        string id_organisasi FK
        string nama_pajak
        float tarif_persen
        datetime created_at
        datetime updated_at
    }

    SATUAN {
        string id PK "UUID"
        string id_organisasi FK
        string nama_satuan
        datetime created_at
        datetime updated_at
    }

    BARANG {
        string id PK "UUID"
        string id_organisasi FK
        string kode_barang "Unik per organisasi"
        string nama_barang
        string satuan
        float harga_beli
        float stok
        boolean is_active
        string id_coa_persediaan FK
        datetime created_at
        datetime updated_at
    }

    PERIODE_AKUNTANSI {
        string id PK "UUID"
        string id_organisasi FK
        string nama_periode
        int bulan "Unik per org bulan tahun"
        int tahun
        datetime tanggal_mulai
        datetime tanggal_selesai
        string status "Terbuka atau Ditutup"
        datetime created_at
        datetime updated_at
    }

    DOKUMEN_TRANSAKSI {
        string id PK "UUID"
        string id_organisasi FK
        string id_transaksi FK
        string jenis_dokumen
        string nama_file
        string mime_type
        int ukuran_file
        string file_path
        string uploaded_by
        datetime created_at
    }

    VALIDASI_HISTORY {
        string id PK "UUID"
        string id_organisasi FK
        string id_transaksi FK
        string id_pengguna FK
        string nama_pengguna
        string role_pengguna
        string tindakan
        string catatan
        json hasil_cek_sistem
        datetime created_at
    }

    AUDIT_TRAIL {
        string id PK "UUID"
        string id_organisasi FK
        string id_pengguna FK
        string nama_pengguna
        string role_pengguna
        string aktivitas
        string objek
        string id_transaksi FK
        string id_jurnal FK
        string keterangan
        json metadata
        datetime created_at
    }
```

---

## 6. Chart of Accounts

### 6.1 Struktur Pengkodean, 6 Kelompok Akun, Saldo Normal, & Akun Kontra

Bagi orang awam, **Daftar Akun (*Chart of Accounts* / COA)** dapat dibayangkan sebagai "lemari laci bernomor" tempat setiap rupiah dikelompokkan agar sistem tahu mana uang tunai, mana utang ke pemasok, mana omzet penjualan, dan mana biaya listrik. Pada BukuKu.id (`src/lib/coa-templates.ts:3-4, 18-95`), setiap akun mengikuti format kode **`X-XXXX`** (1 digit kepala kelompok diikuti tanda hubung dan 4 digit nomor urut):

| Kepala Kode | `kelompok_akun` | Arti Ramah-Awam | `saldo_normal` Standar | Posisi Laporan SAK EMKM |
| :--- | :--- | :--- | :--- | :--- |
| **`1-xxxx`** | **`Aset`** | Harta yang dimiliki usaha (uang kas, saldo bank, piutang pelanggan, stok barang, peralatan). | **Debit** (bertambah di Debit) | Laporan Posisi Keuangan (Neraca — Aktiva) |
| **`2-xxxx`** | **`Liabilitas`** | Kewajiban atau utang usaha kepada pihak lain (utang pemasok, utang gaji, utang pajak). | **Kredit** (bertambah di Kredit) | Laporan Posisi Keuangan (Neraca — Pasiva) |
| **`3-xxxx`** | **`Ekuitas`** | Hak bersih pemilik di dalam usaha (setoran modal awal, laba ditahan, dikurangi prive). | **Kredit** (bertambah di Kredit) | Laporan Posisi Keuangan (Neraca — Pasiva) |
| **`4-xxxx`** | **`Pendapatan`** | Omzet/penghasilan kotor dari penjualan barang atau jasa ke pelanggan. | **Kredit** (bertambah di Kredit) | Laporan Laba Rugi (Penambah Laba) |
| **`5-xxxx`** | **`HPP`** | Harga Pokok Penjualan / biaya produksi langsung untuk barang atau jasa yang dijual. | **Debit** (bertambah di Debit) | Laporan Laba Rugi (Pengurang Pendapatan menjadi Laba Kotor) |
| **`6-xxxx`** | **`Beban`** | Biaya rutin operasional kantor/toko sehari-hari (gaji staf, sewa ruko, listrik/internet, iklan). | **Debit** (bertambah di Debit) | Laporan Laba Rugi (Pengurang Laba Kotor menjadi Laba Bersih) |

**Konsep Akun Kontra (*Contra Accounts*) di Dalam Template**:
Dalam ilmu akuntansi, tidak semua akun di dalam satu kelompok memiliki arah saldo yang sama dengan kelompok induknya. Ada akun pengurang (*akun kontra*) yang sengaja diberi **`saldo_normal` berlawanan** agar mengurangi nilai kelompoknya:
1. **`1-1006 Akumulasi Penyusutan Peralatan`** (`kelompok_akun: 'Aset'`, **`saldo_normal: 'Kredit'`** di `src/lib/coa-templates.ts:25`) — berfungsi mengurangi nilai buku peralatan karena aus dimakan usia.
2. **`3-1002 Prive Pemilik`** (`kelompok_akun: 'Ekuitas'`, **`saldo_normal: 'Debit'`** di `src/lib/coa-templates.ts:35`) — mencatat penarikan uang usaha untuk keperluan pribadi pemilik yang mengurangi modal.
3. **`4-1002 Retur & Potongan Penjualan`** pada Dagang (`:69`) dan **`4-1002 Retur Penjualan Produk`** pada Manufaktur (`:88`) (`kelompok_akun: 'Pendapatan'`, **`saldo_normal: 'Debit'`**) — mengurangi omzet kotor penjualan.
4. **`5-1003 Potongan & Retur Pembelian`** pada Dagang (`:74`) (`kelompok_akun: 'HPP'`, **`saldo_normal: 'Kredit'`**) — mengurangi beban pokok pembelian barang.

> **Catatan Temuan Penting pada Form UI COA**: Meskipun `src/lib/coa-templates.ts` dan API `POST/PUT /api/coa` (`src/app/api/coa/route.ts:154-155, 257-258`) mengizinkan `saldo_normal` kustom, formulir UI di `src/app/dashboard/coa/page.tsx:338-354` (`handleFormSubmit`) mengunci `autoSaldoNormal` semata-mata dari kelompok akun (`Aset/Beban/HPP -> Debit`, lainnya `Kredit`). Akibatnya, jika seorang Manajer mengedit nama akun `1-1006 Akumulasi Penyusutan Peralatan` lewat UI lalu menyimpannya, saldo normalnya tanpa sengaja berubah dari `Kredit` menjadi `Debit`! Selain itu, sebagaimana dibedah pada Bab 9 dan Bab 12, rumus Neraca di `/api/laporan` salah menjumlahkan akun kontra `1-1006` dan `3-1002` sebagai penambah aset dan modal.

### 6.2 Daftar Lengkap Akun Standar (`BASE_ACCOUNTS` + Spesifik Jenis Usaha)

Fungsi `getCoaTemplateForBusinessType(jenis_usaha)` di `src/lib/coa-templates.ts:100-120` menggabungkan **19 akun dasar (`BASE_ACCOUNTS`)** yang dimiliki semua UMKM dengan akun spesifik per sektor usaha, lalu mengurutkannya berdasarkan `kode_akun`:

#### A. 19 Akun Dasar Bersama (`BASE_ACCOUNTS` — `src/lib/coa-templates.ts:18-45`)

| Kode Akun | Nama Akun | Kelompok | Saldo Normal | Keterangan Peran di Sistem |
| :--- | :--- | :--- | :--- | :--- |
| `1-1001` | Kas Utama | `Aset` | `Debit` | Akun kas tunai default untuk penjualan POS (`Tunai` & `QRIS`!) dan pembelian `Tunai`. |
| `1-1002` | Bank Operasional | `Aset` | `Debit` | Akun bank default untuk penjualan POS `Transfer Bank` serta pembelian `Transfer Bank` & `QRIS`. |
| `1-1003` | Piutang Usaha | `Aset` | `Debit` | Disediakan di COA, namun belum dipakai oleh alur otomatis mana pun (penjualan kredit `[TIDAK DITEMUKAN]`). |
| `1-1004` | Perlengkapan Kantor | `Aset` | `Debit` | Akun debit fallback pembelian barang untuk usaha `Jasa` (karena `Jasa` tidak punya `1-1007`). |
| `1-1005` | Peralatan & Inventaris Usaha | `Aset` | `Debit` | Aset tetap peralatan usaha (hanya dapat diisi via Saldo Awal COA). |
| `1-1006` | Akumulasi Penyusutan Peralatan | `Aset` | **`Kredit`** | **Akun Kontra Aset** (penyusutan peralatan). |
| `1-1010` | PPN Masukan / Pajak Dibayar Dimuka | `Aset` | `Debit` | Menampung debit `total_pajak` pada jurnal otomatis pembelian (`purchase-engine.ts:163, 234`). |
| `2-1001` | Utang Usaha | `Liabilitas` | `Kredit` | Menampung kredit kewajiban ke pemasok pada pembelian `Kredit`/`Belum Lunas`/`Sebagian` (`:186, 263, 275`). |
| `2-1002` | Utang Gaji & Upah | `Liabilitas` | `Kredit` | Akun utang gaji (belum ada alur jurnal otomatis). |
| `2-1003` | Utang Pajak | `Liabilitas` | `Kredit` | Fallback jika `1-1010` dihapus (`:165`); seharusnya dipakai untuk pemotongan PPh 23. |
| `3-1001` | Modal Pemilik | `Ekuitas` | `Kredit` | Sasaran utama fitur *"Seimbangkan Otomatis (1-Klik)"* saldo awal di `/dashboard/coa` (`coa/page.tsx:280`). |
| `3-1002` | Prive Pemilik | `Ekuitas` | **`Debit`** | **Akun Kontra Ekuitas** (penarikan pribadi pemilik). |
| `3-1003` | Laba Ditahan | `Ekuitas` | `Kredit` | Akun akumulasi laba tahun-tahun lalu (belum terisi otomatis karena Jurnal Penutup `[TIDAK DITEMUKAN]`). |
| `6-1001` | Beban Gaji & Tunjangan Karyawan | `Beban` | `Debit` | Beban SDM (belum ada form UI beban). |
| `6-1002` | Beban Sewa Tempat Usaha | `Beban` | `Debit` | Beban sewa ruko/kantor. |
| `6-1003` | Beban Listrik, Air & Internet | `Beban` | `Debit` | Beban utilitas bulanan. |
| `6-1004` | Beban Pemasaran & Promosi | `Beban` | `Debit` | Beban iklan/promosi. |
| `6-1005` | Beban Administrasi Bank | `Beban` | `Debit` | Biaya potongan admin bank. |
| `6-1006` | Beban Operasional Lainnya | `Beban` | `Debit` | Akun debit default apabila API `POST /api/transaksi` dipanggil dengan `tipe: 'Beban'` (`transaksi/route.ts:184`). |

#### B. Akun Tambahan Spesifik per Jenis Usaha (`src/lib/coa-templates.ts:50-95`)

| Jenis Usaha (Total Akun) | Kode Akun | Nama Akun | Kelompok | Saldo Normal | Catatan Perilaku di Mesin Jurnal |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`Jasa`** (19 + 4 = **23 Akun**) | `4-1001` | Pendapatan Jasa | `Pendapatan` | `Kredit` | Akun kredit otomatis setiap penjualan Kasir POS (`transaksi/route.ts:160`). |
| **`Jasa`** | `4-1002` | Pendapatan Jasa Lainnya | `Pendapatan` | `Kredit` | Pendapatan non-utama (berbeda dengan Dagang/Manufaktur, `4-1002` di Jasa **bukan** akun kontra!). |
| **`Jasa`** | `5-1001` | Biaya Langsung Jasa | `HPP` | `Debit` | Dipakai bila `POST /api/transaksi` dipanggil dengan `tipe: 'Pembelian'` (`:171`). |
| **`Jasa`** | `5-1002` | Biaya Subkontraktor Jasa | `HPP` | `Debit` | **Perhatian Bug**: Karena berkode `5-1002`, ongkir pembelian (`biaya_tambahan`) pada usaha Jasa salah didebit ke akun ini (`purchase-engine.ts:173`)! |
| **`Dagang`** (19 + 6 = **25 Akun**) | `1-1007` | Persediaan Barang Dagang | `Aset` | `Debit` | Akun debit utama pembelian barang usaha Dagang (`purchase-engine.ts:154`). |
| **`Dagang`** | `4-1001` | Penjualan Barang Dagang | `Pendapatan` | `Kredit` | Akun kredit otomatis penjualan Kasir POS. |
| **`Dagang`** | `4-1002` | Retur & Potongan Penjualan | `Pendapatan` | **`Debit`** | **Akun Kontra Pendapatan**. |
| **`Dagang`** | `5-1001` | Harga Pokok Penjualan (HPP) | `HPP` | `Debit` | Belum terjurnal otomatis saat penjualan POS! |
| **`Dagang`** | `5-1002` | Biaya Angkut Pembelian | `HPP` | `Debit` | Akun debit untuk `biaya_tambahan` (ongkos kirim) pembelian (`purchase-engine.ts:173`). |
| **`Dagang`** | `5-1003` | Potongan & Retur Pembelian | `HPP` | **`Kredit`** | **Akun Kontra HPP** (diskon faktur pembelian saat ini langsung dipotong neto dari `1-1007`, belum memakai `5-1003`). |
| **`Manufaktur`** (19 + 9 = **28 Akun**) | `1-1007` | Persediaan Bahan Baku | `Aset` | `Debit` | Akun debit utama pembelian barang usaha Manufaktur (`purchase-engine.ts:154`). |
| **`Manufaktur`** | `1-1008` | Persediaan Barang Dalam Proses (WIP) | `Aset` | `Debit` | Belum ada fitur konversi produksi yang memutasi akun ini. |
| **`Manufaktur`** | `1-1009` | Persediaan Barang Jadi | `Aset` | `Debit` | Belum ada fitur penyelesaian produksi maupun pengurangan barang jadi saat penjualan. |
| **`Manufaktur`** | `4-1001` | Penjualan Produk Manufaktur | `Pendapatan` | `Kredit` | Akun kredit otomatis penjualan Kasir POS. |
| **`Manufaktur`** | `4-1002` | Retur Penjualan Produk | `Pendapatan` | **`Debit`** | **Akun Kontra Pendapatan**. |
| **`Manufaktur`** | `5-1001` | Biaya Bahan Baku Langsung | `HPP` | `Debit` | Biaya pemakaian bahan baku produksi. |
| **`Manufaktur`** | `5-1002` | Biaya Tenaga Kerja Langsung (BTKL) | `HPP` | `Debit` | **Perhatian Bug**: Ongkir pembelian (`biaya_tambahan`) pada usaha Manufaktur salah masuk ke akun upah buruh pabrik `BTKL` ini karena pencocokan kode `5-1002` (`purchase-engine.ts:173`)! |
| **`Manufaktur`** | `5-1003` | Biaya Overhead Pabrik (BOP) | `HPP` | `Debit` | Biaya tidak langsung pabrik. |
| **`Manufaktur`** | `5-1004` | Harga Pokok Produksi Selesai | `HPP` | `Debit` | Akun akumulasi HPP manufaktur. |

### 6.3 Mekanisme Auto-Seed Master Data (`register`, `seed.ts`, & `ensureOrgMasterDefaults`)

Sistem memastikan setiap organisasi UMKM langsung siap beroperasi tanpa harus membuat ratusan data master dari nol melalui dua lapis *seeding*:

1. **Inisialisasi Awal Saat Registrasi (`POST /api/auth/register`, `src/app/api/auth/register/route.ts:64-119`) & Skrip Demo (`prisma/seed.ts:62-92`)**:
   - Menanam seluruh template COA (`23`, `25`, atau `28` akun) dengan `saldo_awal = 0` dan `saldo = 0`.
   - Menanam **`DEFAULT_TAXES`** (`src/lib/coa-templates.ts:125-129`): `PPN 11%` (`11.0%`), `PPh 23 (Jasa)` (`2.0%`), dan `Bebas Pajak (0%)` (`0.0%`).
   - Menanam **`DEFAULT_UNITS`** (`src/lib/coa-templates.ts:131-140`): `Pcs`, `Unit`, `Kg`, `Gram`, `Box`, `Paket`, `Jam`, dan `Bulan`.

2. **Penambal Otomatis Idempoten `ensureOrgMasterDefaults(id_organisasi, jenis_usaha)` (`src/lib/master-defaults.ts:48-206`)**:
   Dipanggil secara otomatis setelah registrasi (`register/route.ts:118`), setiap kali pengguna membuka aplikasi via `GET /api/auth/me` (`me/route.ts:63`), serta pada `GET /api/master/barang:13`, `GET /api/master/periode:13`, `GET /api/pembelian:31`, `GET /api/validasi/[id]:19`, dan `GET /api/buku-besar:14`. *(Catatan: `prisma/seed.ts` **tidak** memanggil `ensureOrgMasterDefaults`, sehingga 3 organisasi demo hasil `npm run db:seed` baru memperoleh periode akuntansi dan master barang saat pengguna pertama kali login!)* Fungsi ini memeriksa 4 hal secara aman (*idempotent*):
   - **Akun COA Esensial Pembelian (`:49-107`)**: Menambahkan `1-1010` (PPN Masukan), `1-1007` (khusus `Dagang`), dan `2-1001` (Utang Usaha) bila belum ada. *(Celah kecil: pengecekan `:78` hanya memeriksa `jenis_usaha === 'Dagang'`, sehingga bila akun `1-1007` terhapus pada usaha `Manufaktur`, fungsi ini tidak menanamnya kembali).*
   - **12 Periode Akuntansi Tahun Berjalan (`:109-161`)**: Jika belum ada periode untuk `currentYear`, sistem otomatis membuat 12 baris `Januari <Tahun>` s.d. `Desember <Tahun>` yang semuanya berstatus **`'Terbuka'`**. Jika tahun tersebut sudah ada sebagian, sistem memastikan minimal bulan berjalan (`currentMonth`) terbuat dengan status `'Terbuka'`.
   - **4 Master Barang Contoh per Jenis Usaha (`:19-41, 163-188`)**: Bila organisasi belum memiliki satu pun `Barang`, sistem mengisi 4 barang aktif dengan `stok: 0` dan menautkan `id_coa_persediaan` ke akun `1-1007` (jika ada) atau `1-1004`:
     - **`Dagang`**: `BRG-001` Beras Premium 5kg (Rp 68.000/Paket), `BRG-002` Minyak Goreng Kemasan 2L (Rp 34.000/Pcs), `BRG-003` Gula Pasir Kristal 1kg (Rp 16.500/Kg), `BRG-004` Air Mineral Dus 24x600ml (Rp 42.000/Box).
     - **`Manufaktur`**: `BHN-001` Singkong Segar Kualitas A (Rp 4.500/Kg), `BHN-002` Minyak Goreng Industri 18L (Rp 295.000/Unit), `BHN-003` Kemasan Standing Pouch 250g (Rp 120.000/Box), `BHN-004` Bumbu Tabur Balado Spesial (Rp 65.000/Kg).
     - **`Jasa`**: `PRL-001` Lisensi Cloud Server Bulanan (Rp 350.000/Bulan), `PRL-002` Kertas HVS A4 80gsm 1 Rim (Rp 52.000/Box), `PRL-003` Tinta Printer Original Set (Rp 280.000/Paket), `PRL-004` Perangkat Router & Kabel LAN (Rp 450.000/Unit).
   - **1 Kontak Pemasok Default (`:190-205`)**: Bila belum ada kontak bertipe `'Pemasok'`, sistem membuat `Pemasok Utama Nusantara` (`0812-0000-1111`, `is_active: true`).

---

## 7. Alur Transaksi

Bagian ini membedah secara menyeluruh setiap alur transaksi finansial yang tersedia di kode sumber—mulai dari tombol UI, validasi backend, aturan debit-kredit, diagram urutan (*sequence diagram*), contoh angka Rupiah nyata, hingga dampaknya pada saldo akun, stok, Buku Besar, dan Laporan Keuangan.

### 7.1 Penjualan Tunai / Transfer / QRIS di Kasir POS & Modal Cepat (`/dashboard/kasir`, `/dashboard`, `POST & DELETE /api/transaksi`)

#### Penjelasan Alur Bisnis & Teknis
Transaksi penjualan pelanggan dirancang sebagai jalur **satu langkah instan (*one-step real-time posting*)** tanpa antrean persetujuan manajer, agar antrean kasir toko/restoran tidak terhambat:
1. **Dua Pintu Input UI**:
   - **Halaman Mesin Kasir POS (`/dashboard/kasir`, `src/app/dashboard/kasir/page.tsx:62-799`)**: Dapat diakses oleh seluruh role (`Staff`, `Manager`, `Owner`). Pengguna mengisi nama pelanggan (opsional, default `'Pelanggan Umum'`), memilih metode bayar (`Tunai`, `Transfer Bank`, atau `QRIS` di `:528-551`), menambahkan satu atau banyak baris pesanan bebas (`deskripsi_item`, `kuantitas`, `harga_satuan` — teks bebas, **tidak** mengambil dari tabel master `Barang`!) atau menekan tombol *Item Cepat* (`:242-268`), lalu menekan **"Simpan Pesanan Kasir"** (`:271-351`).
   - **Modal Penjualan Cepat di Ringkasan Usaha (`/dashboard`, `src/app/dashboard/page.tsx:205-258, 1009-1146`)**: Tombol pemicunya hanya ditampilkan untuk role **`Staff`** (`:806-828, 854-862`), mengirim nominal tunggal tanpa rincian array `items`.
2. **Pemrosesan Atomik Backend (`POST /api/transaksi`, `src/app/api/transaksi/route.ts:86-316`)**:
   - Menetapkan nomor otomatis berbasis tanggal hari ini + 4 digit acak: `TRX-YYYYMMDD-XXXX` dan `JRN-YYYYMMDD-XXXX` (`:122-126`).
   - Memetakan akun Kas/Bank (`:142-149`): jika `metode_bayar === 'Transfer Bank'` memilih **`1-1002 Bank Operasional`**; sedangkan jika `Tunai` **maupun `QRIS`** sama-sama jatuh ke cabang `else` yaitu **`1-1001 Kas Utama`**! *(Inkonsistensi penting: pada modul Pembelian di `purchase-engine.ts:199`, `QRIS` justru dipetakan ke `1-1002 Bank Operasional`)*.
   - Memetakan akun Kredit ke **`4-1001`** (`Pendapatan Jasa` / `Penjualan Barang Dagang` / `Penjualan Produk Manufaktur`) (`:159-162`).
   - Dalam satu `prisma.$transaction` (`:193-301`): menyimpan `Transaksi` langsung berstatus **`'Diposting'`**, menyimpan `TransaksiDetail` (bila ada `items`), membuat `Jurnal` langsung berstatus **`'Posted'`** (`jenis_jurnal: 'Penjualan'`), membuat 2 baris `JurnalDetail`, mencatat `AuditTrail` (`aktivitas: 'Catat Penjualan'`), dan meng-*increment* kolom cache `Coa.saldo` pada kedua akun.
3. **Penghapusan Transaksi Penjualan (`DELETE /api/transaksi?id=...`, `src/app/api/transaksi/route.ts:319-406`)**:
   - Dipicu dari ikon tempat sampah pada tabel riwayat `/dashboard` (hanya tampil bagi tampilan non-`Owner`, yakni `Manager` dan `Staff` di `src/app/dashboard/page.tsx:989-996`).
   - `Staff` hanya boleh menghapus transaksinya sendiri (`:360-365`), sedangkan `Manager`/`Owner` dapat menghapus transaksi siapa saja dalam organisasinya.
   - Dalam `$transaction` (`:367-396`): sistem mengurangi kembali `Coa.saldo`, lalu melakukan **penghapusan fisik permanen (`tx.jurnal.delete` dan `tx.transaksi.delete`)** atas jurnal yang sudah `Posted`, **tanpa** membuat jurnal pembalik dan **tanpa** menulis log ke `AuditTrail`!

#### Diagram Urutan (*Sequence Diagram*) Penjualan POS
```mermaid
sequenceDiagram
    actor Kasir as Kasir atau Staf
    participant UI as Halaman Kasir POS (/dashboard/kasir)
    participant API as POST /api/transaksi
    participant DB as PostgreSQL (Prisma $transaction)

    Kasir->>UI: Isi pelanggan, pilih QRIS/Tunai/Transfer, input baris item & harga
    UI->>UI: Hitung grandTotal = sum(kuantitas * harga_satuan)
    Kasir->>UI: Klik Simpan Pesanan Kasir
    UI->>API: POST JSON (tipe Penjualan, deskripsi, metode_bayar, total, items)
    API->>DB: requireActiveSession() & ambil daftar COA organisasi
    API->>API: Petakan Debit (Transfer->1-1002, Tunai/QRIS->1-1001) & Kredit (4-1001)
    API->>DB: Buat Transaksi (status_transaksi = Diposting) + TransaksiDetail
    API->>DB: Buat Jurnal (status = Posted, jenis_jurnal = Penjualan) + 2 JurnalDetail
    API->>DB: Catat AuditTrail (Catat Penjualan) & increment Coa.saldo kedua akun
    DB-->>API: Commit sukses (newTx, newJurnal)
    API-->>UI: HTTP 201 Created (nomor_transaksi, nomor_jurnal)
    UI-->>Kasir: Tampilkan Banner Struk Siap Cetak & perbarui Omzet Hari Ini
```

#### Contoh Jurnal Akuntansi (Nominal Rupiah)
Misalkan Kasir pada **Toko Berkah Mart (`Dagang`)** mencatat dua penjualan: (A) Penjualan sembako **Rp 350.000** dibayar menggunakan **QRIS**, dan (B) Penjualan grosir **Rp 1.500.000** dibayar via **Transfer Bank**:

| Transaksi | Kode & Nama Akun COA | Posisi | Debit (Rp) | Kredit (Rp) | Catatan Perilaku Sistem |
| :--- | :--- | :--- | ---: | ---: | :--- |
| **(A) POS via QRIS** | `1-1001` Kas Utama | Debit | 350.000 | 0 | Masuk ke **Kas Tunai**, padahal dana QRIS nyata masuk ke rekening bank/merchant! |
| | `4-1001` Penjualan Barang Dagang | Kredit | 0 | 350.000 | Mengakui pendapatan penjualan penuh (tanpa PPN Keluaran). |
| **(B) POS via Transfer** | `1-1002` Bank Operasional | Debit | 1.500.000 | 0 | Masuk dengan tepat ke rekening Bank Operasional. |
| | `4-1001` Penjualan Barang Dagang | Kredit | 0 | 1.500.000 | Mengakui pendapatan penjualan. |

#### Dampak Sistem & Celah Akuntansi
- **`Coa.saldo`, Buku Besar, & Laporan SAK EMKM**: Seketika bertambah detik itu juga karena `Jurnal.status = 'Posted'`. Aset (`1-1001`/`1-1002`) naik, Pendapatan (`4-1001`) di Laba Rugi naik, Laba Bersih naik.
- **`Barang.stok` & HPP (`5-1001` / `1-1007`)**: **SAMA SEKALI TIDAK BERUBAH**! Karena form kasir tidak memilih master `Barang` (`id_barang: null`), stok barang di gudang tidak berkurang dan jurnal HPP (`Debit 5-1001 HPP / Kredit 1-1007 Persediaan`) tidak terbentuk. Akibatnya, Laba Kotor usaha Dagang di Laporan Laba Rugi tampak 100% dari harga jual (terlalu tinggi/*overstated*) dan nilai Persediaan di Neraca tidak pernah turun saat barang terjual.
- **Kontrol `PeriodeAkuntansi`**: **Diabaikan** (`id_periode: null`, tidak mengecek apakah bulan berjalan sudah `'Ditutup'`).

---

### 7.2 Pencatatan Beban & Pembelian Sederhana via API Langsung (Tanpa UI) (`POST /api/transaksi`)

Walaupun antarmuka `/dashboard/kasir` dan `/dashboard` selalu mengirim `tipe: 'Penjualan'`, kode backend `POST /api/transaksi` (`src/app/api/transaksi/route.ts:93, 102-107, 166-190`) ternyata menyimpan fitur tersembunyi (*headless capability*) bagi role **`Owner`** dan **`Manager`** (sedangkan `Staff` dikunci paksa `effectiveTipe = 'Penjualan'` di `:107`):
- Jika `Owner`/`Manager` mengirim `POST /api/transaksi` dengan **`tipe: 'Beban'`**, sistem otomatis membuat jurnal `Posted` (`jenis_jurnal: 'Umum'`):
  - **Debit**: `6-1006 Beban Operasional Lainnya` (atau akun spesifik bila parameter `id_coa_debit` dikirim di body JSON `:188`) — misalnya bayar listrik tunai Rp 450.000 → **Debit `6-1003` (via override) atau `6-1006` Rp 450.000 / Kredit `1-1001 Kas Utama` Rp 450.000**.
- Jika `Owner`/`Manager` mengirim **`tipe: 'Pembelian'`**, sistem langsung memposting jurnal `Posted` ke **Debit `5-1001` (HPP / Biaya Langsung) / Kredit `1-1001` atau `1-1002`** (`:166-179`), memotong kompas seluruh 8 cek validasi pembelian, tanpa nomor faktur, tanpa bukti dokumen, dan tanpa menambah `Barang.stok`!
- **Dampak**: Saldo Kas/Bank berkurang dan Beban/HPP di Laba Rugi langsung bertambah. Fitur beban ini belum memiliki formulir UI di halaman mana pun (`[TIDAK DITEMUKAN]` UI input beban), sementara cabang `tipe: 'Pembelian'` di `/api/transaksi` berpotensi menjadi celah *bypass* pengendalian internal pembelian.

---

### 7.3 Pembelian Terstruktur (*Purchase-to-Ledger*): Draft → Dokumen → Validasi 8 Cek → Jurnal Draft → Pre-Posting 7 Cek → Posting Buku Besar & Stok

Berbeda drastis dari Kasir POS, siklus pembelian barang dibangun dengan pengendalian internal berlapis (*maker-checker-poster*) yang tersebar pada 4 halaman UI, 5 endpoint API, dan mesin `src/lib/purchase-engine.ts`.

#### A. Rumus Perhitungan Baris & Total Pembelian (`computePurchaseTotals`, `src/lib/purchase-engine.ts:26-114`)
Setiap kali transaksi dibuat (`POST /api/pembelian`) atau diperbarui (`PUT /api/pembelian`), server tidak mempercayai angka total kiriman browser, melainkan menghitung ulang setiap baris barang ke-$i$:
- $\text{Gross}_i = \text{round}(\text{kuantitas}_i \times \text{harga\_satuan}_i, 2)$, dengan syarat $\text{kuantitas}_i > 0$, $\text{harga\_satuan}_i > 0$, dan $0 \le \text{diskon}_i \le \text{Gross}_i$.
- $\text{AfterDiscount}_i = \text{round}(\text{Gross}_i - \text{diskon}_i, 2)$.
- $\text{Pajak}_i = \text{round}\left(\text{AfterDiscount}_i \times \frac{\text{tarif\_pajak}_i}{100}, 2\right)$, untuk $0 \le \text{tarif\_pajak}_i \le 100$.
- $\text{SubtotalBaris}_i = \text{round}(\text{AfterDiscount}_i + \text{Pajak}_i, 2)$.
- **Total Faktur**:
  $$\text{Total} = \sum \text{Gross}_i - \sum \text{Diskon}_i + \sum \text{Pajak}_i + \text{BiayaTambahan}$$

#### B. Rincian 8 Pemeriksaan Otomatis Tahap Validasi (`runPurchaseSystemChecks`, `src/lib/purchase-engine.ts:323-564`)
Saat `Owner`/`Manager` membuka `/dashboard/validasi` atau menekan tombol **Setujui**, backend mengevaluasi 8 syarat mutlak. Jika **satu saja** bernilai `Invalid`, API `POST /api/validasi/[id]` menolak persetujuan dengan HTTP **`422 Unprocessable Entity`** (`src/app/api/validasi/[id]/route.ts:135-148`):

| No | Kunci Cek (`key`) | Pemeriksaan Sistem | Kriteria Lulus (`Valid`) di Kode Sumber |
| :--- | :--- | :--- | :--- |
| 1 | `required_fields` | Kelengkapan kolom wajib (`:360-378`) | `nomor_transaksi`, `nomor_faktur` (tidak kosong), `tanggal`, `id_kontak`, `metode_bayar`, `deskripsi`, dan `details.length > 0` semuanya terisi. |
| 2 | `calculation_match` | Kecocokan matematika item & total (`:380-421`) | Setiap baris memiliki `qty > 0`, `harga > 0`, selisih hitung ulang `subtotal` baris $\le \text{Rp } 1$, dan selisih hitung ulang `total` header $\le \text{Rp } 1$. |
| 3 | `unique_invoice` | Keunikan nomor faktur pemasok (`:423-449`) | Tidak ada transaksi lain di organisasi yang sama dengan `nomor_faktur` identik (*case-insensitive*) yang statusnya **bukan** `'Ditolak'`. |
| 4 | `active_items` | Barang terdaftar & aktif (`:451-481`) | Seluruh baris `TransaksiDetail` memiliki `id_barang` yang ditemukan di tabel `Barang` organisasi tersebut dan `is_active === true`. |
| 5 | `active_supplier` | Pemasok terdaftar & aktif (`:483-504`) | `id_kontak` menunjuk ke `Kontak` bertipe `'Pemasok'` milik organisasi tersebut dengan `is_active === true`. |
| 6 | `coa_mapping` | Ketersediaan & keseimbangan akun COA (`:506-519`) | `generatePurchaseJournalPreview` menghasilkan `missing_accounts.length === 0`, minimal 2 baris jurnal, dan `|total_debit - total_kredit| < 0.01`. |
| 7 | `open_period` | Periode akuntansi terbuka (`:521-544`) | Bulan & tahun dari `trx.tanggal` ditemukan di `PeriodeAkuntansi` organisasi dengan `status === 'Terbuka'`. |
| 8 | `supporting_docs` | Ketersediaan dokumen bukti (`:546-555`) | `trx.dokumen.length > 0` (minimal 1 file PDF/JPG/PNG telah terunggah ke `DokumenTransaksi`). |

#### C. Rincian 7 Pemeriksaan Akhir Pra-Posting (`runPrePostingChecks`, `src/lib/purchase-engine.ts:569-709`)
Setelah transaksi disetujui dan `Jurnal` berstatus **`Draft`** terbentuk, jurnal masih harus melewati 7 gerbang pra-posting di `/dashboard/posting-jurnal` (`POST /api/posting-jurnal`, `src/app/api/posting-jurnal/route.ts:99-119`) sebelum boleh menyentuh Buku Besar:
1. **`approved`** (`:609-621`): Transaksi sumber wajib berstatus `'Disetujui'`.
2. **`complete_details`** (`:623-634`): `nomor_faktur`, `id_kontak`, `details.length > 0`, dan `total > 0` masih utuh.
3. **`supporting_docs`** (`:636-645`): Lampiran `dokumen.length > 0` masih tersedia.
4. **`coa_mapping`** (`:647-656`): Minimal 2 baris `JurnalDetail` dan setiap baris masih terhubung ke record `Coa` yang valid.
5. **`open_period`** (`:658-677`): Periode akuntansi bulan & tahun `jurnal.tanggal` masih berstatus `'Terbuka'`.
6. **`balanced`** (`:679-690`): Total Debit $> 0$ dan $|\text{Total Debit} - \text{Total Kredit}| < 0.01$.
7. **`not_posted`** (`:692-701`): `jurnal.status !== 'Posted'` dan `trx.status_transaksi !== 'Diposting'` (diperkuat lagi dengan pengecekan kunci di dalam `$transaction` pada `posting-jurnal/route.ts:125-128` untuk mencegah *double-posting* akibat klik ganda bersamaan).

#### D. Diagram Urutan End-to-End (*Purchase-to-Ledger*)
```mermaid
sequenceDiagram
    actor Staf as Kasir atau Staf
    actor Mgr as Manajer atau Owner
    participant UI1 as UI Pembelian (/dashboard/transaksi)
    participant APIP as API /api/pembelian & /api/dokumen
    participant APIV as API /api/validasi/[id]
    participant APIPost as API /api/posting-jurnal
    participant DB as PostgreSQL & Folder uploads/

    Staf->>UI1: Pilih Pemasok, Barang, Pajak, Metode Bayar & lampirkan PDF/Foto Faktur
    UI1->>APIP: POST /api/pembelian (action = draft)
    APIP->>DB: Simpan Transaksi (status = Draft) + Detail + ValidasiHistory + AuditTrail
    UI1->>APIP: POST /api/dokumen (FormData file bukti <= 5MB)
    APIP->>DB: Verifikasi magic bytes, simpan ke uploads/org/uuid.ext & DokumenTransaksi
    UI1->>APIP: PUT /api/pembelian (action = submit)
    APIP->>DB: Ubah status_transaksi = Menunggu Validasi + AuditTrail

    Mgr->>APIV: GET /api/validasi/[id] (Buka di /dashboard/validasi)
    APIV->>DB: Jalankan runPurchaseSystemChecks (8 Cek) + generatePurchaseJournalPreview
    APIV-->>Mgr: Tampilkan status VALID/INVALID & pratinjau Debit/Kredit

    Mgr->>APIV: POST /api/validasi/[id] (tindakan = approve, catatan)
    APIV->>DB: Re-verifikasi 8 Cek == VALID dalam $transaction
    APIV->>DB: Ubah Transaksi = Disetujui & buat Jurnal (status = Draft, jenis = Pembelian)

    Mgr->>APIPost: POST /api/posting-jurnal (id_jurnal, catatan)
    APIPost->>DB: Jalankan runPrePostingChecks (7 Cek) & cek freshJurnal != Posted
    APIPost->>DB: Ubah Jurnal = Posted & Transaksi = Diposting
    APIPost->>DB: Increment Barang.stok (+kuantitas) & increment Coa.saldo tiap akun
    APIPost->>DB: Simpan ValidasiHistory (Diposting) & AuditTrail
    DB-->>Mgr: Buku Besar, Stok Barang, & Laporan Keuangan SAK EMKM resmi terbarui
```

#### E. Tiga Skenario Contoh Jurnal Pembelian Lengkap (Nominal Rupiah)
Berdasarkan logika `generatePurchaseJournalPreview` (`src/lib/purchase-engine.ts:144-295`), berikut adalah 3 skenario jurnal otomatis pada usaha **Dagang**:

**Skenario 1 — Pembelian Lunas (`Transfer Bank` / `QRIS`) dengan Diskon + PPN 11% + Ongkos Kirim**:
Membeli 100 Paket Beras @ Rp 20.000 (Bruto = Rp 2.000.000), Diskon pemasok = Rp 200.000 (Neto barang = **Rp 1.800.000**), PPN 11% atas harga setelah diskon = **Rp 198.000**, Biaya angkut ekspedisi = **Rp 100.000**. Total tagihan dibayar lunas via **QRIS** (atau **Transfer Bank**) = **Rp 2.098.000**:

| Kode & Nama Akun COA | Posisi | Debit (Rp) | Kredit (Rp) | Penjelasan Akuntansi & Kode (`purchase-engine.ts`) |
| :--- | :--- | ---: | ---: | :--- |
| `1-1007` Persediaan Barang Dagang | Debit | 1.800.000 | 0 | Dicatat sebesar harga beli **neto setelah diskon** (`subtotal_sebelum_diskon - total_diskon` di `:204-220`). *(Pada usaha `Jasa`, didebit ke `1-1004 Perlengkapan Kantor`)*. |
| `5-1002` Biaya Angkut Pembelian | Debit | 100.000 | 0 | Mencatat `biaya_tambahan` (`:172-175, 222-232`). *(Bug lintas jenis usaha: di `Manufaktur` ini mendebit `5-1002 BTKL`, di `Jasa` mendebit `5-1002 Biaya Subkontraktor`!)*. |
| `1-1010` PPN Masukan / Pajak Dibayar Dimuka | Debit | 198.000 | 0 | Mencatat `total_pajak` sebagai aset pajak masukan (`:162-166, 234-244`). |
| `1-1002` Bank Operasional | Kredit | 0 | 2.098.000 | Pada pembelian, `Transfer Bank` **dan `QRIS`** sama-sama mengkredit `1-1002` (`:199, 247`), sedangkan `Tunai` mengkredit `1-1001 Kas Utama`. |

**Skenario 2 — Pembelian Kredit Tempo (`status_pembayaran: 'Belum Lunas'` atau `metode_bayar: 'Kredit'`)**:
Membeli stok barang senilai Rp 5.000.000 + PPN 11% Rp 550.000 = **Rp 5.550.000** secara tempo 30 hari:

| Kode & Nama Akun COA | Posisi | Debit (Rp) | Kredit (Rp) | Penjelasan |
| :--- | :--- | ---: | ---: | :--- |
| `1-1007` Persediaan Barang Dagang | Debit | 5.000.000 | 0 | Persediaan bertambah penuh saat faktur diposting. |
| `1-1010` PPN Masukan / Pajak Dibayar Dimuka | Debit | 550.000 | 0 | PPN Masukan diakui penuh. |
| `2-1001` Utang Usaha | Kredit | 0 | 5.550.000 | Muncul kewajiban utang di Neraca (`:189-192, 274-283`). *(Catatan: belum ada fitur untuk mencatat pelunasan utang ini di kemudian hari)*. |

**Skenario 3 — Pembayaran Sebagian / Uang Muka (`status_pembayaran: 'Sebagian'`, `0 < total_bayar < total`)**:
Total faktur Rp 3.000.000 + PPN 11% Rp 330.000 = **Rp 3.330.000**, dibayar DP **Tunai** sekarang sebesar **Rp 1.000.000**, sisanya utang **Rp 2.330.000**:

| Kode & Nama Akun COA | Posisi | Debit (Rp) | Kredit (Rp) | Penjelasan |
| :--- | :--- | ---: | ---: | :--- |
| `1-1007` Persediaan Barang Dagang | Debit | 3.000.000 | 0 | Nilai neto barang masuk persediaan. |
| `1-1010` PPN Masukan / Pajak Dibayar Dimuka | Debit | 330.000 | 0 | Nilai PPN masukan. |
| `1-1001` Kas Utama | Kredit | 0 | 1.000.000 | Sejumlah uang muka `total_bayar` yang dibayarkan saat ini (`:249-262`). |
| `2-1001` Utang Usaha | Kredit | 0 | 2.330.000 | Sisa kewajiban `total - total_bayar` (`:251, 263-273`). *(Bug: jika pengguna memilih `Sebagian` tetapi mengisi `total_bayar = 0`, syarat `isPartial` di `:193` bernilai `false` dan sistem malah menjurnalnya sebagai pembelian Tunai Lunas 100% dari Kas!)* |

#### F. Ringkasan Dampak per Status Siklus Pembelian
- Saat berstatus **`Draft`**, **`Menunggu Validasi`**, maupun **`Disetujui`** (Jurnal `Draft`): **`Coa.saldo` = tetap**, **`Barang.stok` = tetap**, **Buku Besar = belum muncul**, **Laporan SAK EMKM = belum terpengaruh**.
- Tepat saat **`POST /api/posting-jurnal`** berhasil (`Diposting` / Jurnal `Posted`): **`Barang.stok` bertambah** sebesar `kuantitas` tiap item (`posting-jurnal/route.ts:153-160`), **`Coa.saldo` terbarui** (`:177-186`), serta mutasi resmi masuk ke **Buku Besar** dan **Laporan Keuangan SAK EMKM**.

---

### 7.4 Pengembalian untuk Perbaikan (*Return*) & Penolakan Permanen (*Reject*) Pembelian

Apabila Manajer/Pemilik menemukan ketidakcocokan harga atau foto nota yang buram di `/dashboard/validasi`, tersedia dua keputusan korektif pada `POST /api/validasi/[id]` (`src/app/api/validasi/[id]/route.ts:81-91, 265-316`):
1. **Kembalikan untuk Perbaikan (`tindakan: 'return'`)**:
   - Validator **wajib** mengisi `catatan` alasan perbaikan (`:81-91`).
   - Status transaksi berubah menjadi **`'Dikembalikan untuk Perbaikan'`** (`:266`).
   - Kasir melihat kotak peringatan kuning berisi catatan validator di `/dashboard/transaksi` (`src/app/dashboard/transaksi/page.tsx:821-829`), dapat mengedit item/harga (`PUT /api/pembelian:366`) serta mengganti/menambah lampiran dokumen (`POST /api/dokumen:75`), lalu menekan **Ajukan Validasi** kembali (`status_transaksi -> 'Menunggu Validasi'`).
2. **Tolak Permanen (`tindakan: 'reject'`)**:
   - Validator **wajib** mengisi alasan penolakan.
   - Status transaksi dikunci permanen menjadi **`'Ditolak'`**: tidak bisa diedit lagi oleh kasir (`PUT /api/pembelian:366`), tidak bisa dihapus (`DELETE /api/pembelian:551`), dan tidak bisa divalidasi ulang (`POST /api/validasi/[id]:115-120`).
   - Nomor faktur pada transaksi yang `'Ditolak'` otomatis **dibebaskan** oleh pengecekan `status_transaksi: { not: 'Ditolak' }` (`pembelian/route.ts:164`, `purchase-engine.ts:435`), sehingga kasir bisa menginput transaksi baru dengan nomor faktur yang benar.

```mermaid
sequenceDiagram
    actor Validator as Manajer atau Owner
    actor Kasir as Kasir Pembuat
    participant APIV as POST /api/validasi/[id]
    participant APIP as PUT /api/pembelian & POST /api/dokumen
    participant DB as PostgreSQL

    alt Keputusan Return (Kembalikan ke Kasir)
        Validator->>APIV: POST { tindakan: "return", catatan: "Foto faktur buram" }
        APIV->>DB: Update status_transaksi = Dikembalikan untuk Perbaikan + ValidasiHistory + AuditTrail
        Kasir->>APIP: Ganti dokumen bukti & PUT /api/pembelian (action = submit)
        APIP->>DB: Update status_transaksi = Menunggu Validasi + ValidasiHistory + AuditTrail
    else Keputusan Reject (Tolak Permanen)
        Validator->>APIV: POST { tindakan: "reject", catatan: "Faktur fiktif / ganda" }
        APIV->>DB: Update status_transaksi = Ditolak (terkunci permanen & bebaskan nomor_faktur)
    end
```

- **Dampak & Celah Teknis (*Orphan Draft Journal*)**: Baris `validasi/[id]/route.ts:122` mengizinkan validator melakukan `return` atau `reject` atas transaksi yang sebelumnya sudah terlanjur `'Disetujui'`, namun blok `RETURN or REJECT` (`:270-308`) **lupa menghapus `Jurnal` `Draft`** yang sudah terbentuk saat `approve` sebelumnya! Akibatnya, jika transaksi `'Disetujui'` ditolak (`'Ditolak'`), jurnal `Draft`-nya tetap tertinggal menggantung di halaman `/dashboard/jurnal-pembelian` dan `/dashboard/posting-jurnal` (meski tidak bisa diposting karena terhalang cek #1 `approved`).

---

### 7.5 Jurnal Pembalik (*Reversal*) atas Jurnal Pembelian Posted & Edit Catatan Draft (`PUT /api/jurnal-pembelian`)

Sesuai prinsip akuntansi yang benar, jurnal pembelian yang sudah berstatus **`Posted`** dilarang keras untuk diedit atau dihapus langsung (`src/app/api/jurnal-pembelian/route.ts:186-193`, `DELETE /api/transaksi:353-358`). Endpoint `PUT /api/jurnal-pembelian` menyediakan dua aksi berdasarkan status jurnal:
1. **Simpan Catatan Draft (`action: 'update_note'`, `:185-206`)**: Hanya berlaku selama `jurnal.status === 'Draft'`; memperbarui kolom `catatan` tanpa mengubah akun/nominal (dan tanpa menulis `AuditTrail`).
2. **Buat Jurnal Pembalik (`action: 'reverse'`, `:92-183`)**: Berlaku untuk jurnal berstatus `'Posted'`, wajib menyertakan `alasan_pembalik`, memeriksa belum pernah dibalik sebelumnya (`jurnal_asal_id: jurnal.id` di `:106-114`), lalu dalam `$transaction` membuat jurnal baru `JRN-REV-YYYYMMDD-XXXX` berstatus langsung **`'Posted'`** (`jenis_jurnal: 'Pembalik'`) yang menukar posisi seluruh baris (`debitBaru = kreditLama`, `kreditBaru = debitLama`), membalik `Coa.saldo`, dan mencatat `AuditTrail`.

```mermaid
sequenceDiagram
    actor Mgr as Manajer atau Owner
    participant UI as UI Jurnal Pembelian (/dashboard/jurnal-pembelian)
    participant API as PUT /api/jurnal-pembelian
    participant DB as PostgreSQL ($transaction)

    Mgr->>UI: Pilih Jurnal Posted & klik Buat Jurnal Pembalik
    Mgr->>UI: Isi alasan_pembalik wajib
    UI->>API: PUT { id, action: "reverse", alasan_pembalik }
    API->>DB: Cek jurnal.status == Posted & belum ada jurnal dengan jurnal_asal_id == id
    API->>DB: Buat Jurnal baru JRN-REV-... (status = Posted, jenis_jurnal = Pembalik, tanggal = now)
    API->>DB: Buat JurnalDetail dengan menukar Debit <-> Kredit dari jurnal asal
    API->>DB: Update Coa.saldo dengan arah kebalikan & simpan AuditTrail
    DB-->>UI: HTTP 200 OK (Saldo akun di Buku Besar & Laporan kembali netral Rp 0)
```

#### Contoh Jurnal Pembalik (Nominal Rupiah)
Jika jurnal asal Skenario 2 (Pembelian Kredit Rp 5.550.000) dibalik karena salah input pemasok, sistem membentuk `JRN-REV-...`:
- **Debit** `2-1001 Utang Usaha`: **Rp 5.550.000**
- **Kredit** `1-1007 Persediaan Barang Dagang`: **Rp 5.000.000**
- **Kredit** `1-1010 PPN Masukan / Pajak Dibayar Dimuka`: **Rp 550.000**

#### Dampak & 4 Celah Serius pada Implementasi Reversal Saat Ini
1. **Stok Barang (`Barang.stok`) TIDAK Dikurangi Kembali**: Saat posting (`posting-jurnal/route.ts:153-160`), `Barang.stok` ditambah `+kuantitas`. Namun saat dibalik di `jurnal-pembelian/route.ts:120-177`, **tidak ada kode pengurangan `Barang.stok`**! Nilai rupiah persediaan di Neraca sudah kembali Rp 0, tetapi kuantitas stok fisik di master barang tetap menggelembung.
2. **Status Transaksi & Nomor Faktur Tetap Terkunci**: `id_transaksi` pada jurnal pembalik dibiarkan `null` dan `Transaksi.status_transaksi` asal tetap `'Diposting'`. Karena `unique_invoice` memblokir semua nomor faktur yang statusnya bukan `'Ditolak'`, kasir **tidak dapat menginput ulang nomor faktur yang benar** setelah jurnalnya dibatalkan dengan jurnal pembalik!
3. **Bypass Periode Tutup & Ketidaksinkronan Tanggal vs `id_periode`**: Pembuatan jurnal pembalik tidak memeriksa apakah periode saat ini terbuka, serta mengisi `tanggal: now` (hari ini) tetapi menyalin `id_periode: jurnal.id_periode` (periode bulan jurnal lama) (`:124-126`).
4. **Jurnal Pembalik Bisa Dibalik Lagi**: Daftar di UI memuat jurnal bertipe `'Pembalik'` (`:20`), dan syarat `reverse` (`:93`) hanya memeriksa `jurnal.status === 'Posted'` tanpa melarang `jurnal.jenis_jurnal === 'Pembalik'`.

---

### 7.6 Pengaturan Saldo Awal COA & Penyeimbang Modal Otomatis 1-Klik (`/dashboard/coa` & `POST/PUT /api/coa`)

Ketika UMKM yang sudah berjalan pertama kali bermigrasi ke BukuKu.id, pemilik/manajer memasukkan posisi kas, bank, persediaan, dan utang awal melalui halaman **`/dashboard/coa`**:
1. **Mekanisme Tanpa Jurnal**: Mengubah `saldo_awal` melalui `POST /api/coa` (`src/app/api/coa/route.ts:158-193`) atau `PUT /api/coa` (`:274-288`) menyimpan angka positif (`Math.abs`) langsung ke kolom `Coa.saldo_awal` (dan menyalinnya ke `Coa.saldo` apabila `target.saldo === target.saldo_awal || target.saldo === 0`), **tanpa membuat baris `Jurnal` Saldo Awal** dan **tanpa mencatat `AuditTrail`**.
2. **Tombol *"Seimbangkan Otomatis (1-Klik)"* (`handleAutoBalance`, `src/app/dashboard/coa/page.tsx:179-210, 275-321`)**:
   - UI menjumlahkan `totalHartaAset` (semua `saldo_awal` kelompok `Aset`), `totalUtangLiabilitas` (`Liabilitas`), dan `totalModalEkuitas` (`Ekuitas`).
   - Jika $|\text{Aset} - (\text{Liabilitas} + \text{Ekuitas})| \ge 0.01$, muncul banner kuning dengan tombol 1-klik yang menghitung `targetSaldoAwal = Math.max(0, totalHartaAset - totalUtangLiabilitas)` lalu menimpa `saldo_awal` akun **`3-1001 Modal Pemilik`** lewat `PUT /api/coa`.
3. **Dampak & Celah**:
   - Nilai `saldo_awal` langsung menjadi titik berangkat perhitungan Buku Besar (`/api/buku-besar:66`), halaman COA (`/api/coa:103-105`), dan Neraca (`/api/laporan:160-186`).
   - **Celah Rumus Auto-Balance**: (a) Jika perusahaan sudah mengisi `saldo_awal` pada akun Ekuitas lain (misal `3-1003 Laba Ditahan` = Rp 10.000.000), tombol 1-klik tetap mengisi `3-1001 Modal Pemilik` sebesar `Total Aset - Total Liabilitas` penuh tanpa mengurangi saldo akun Ekuitas lainnya, sehingga setelah diklik pun total modal justru kelebihan Rp 10.000.000! (b) Akun kontra `1-1006 Akumulasi Penyusutan` dan `3-1002 Prive` ikut dijumlahkan positif (`+`) pada kartu keseimbangan saldo awal (`:180-195`). (c) Jika `Total Utang > Total Aset` (defisit modal), `Math.max(0, ...)` mematok modal = `0` sehingga Neraca awal tetap tidak seimbang tetapi pengguna diberi pesan *"Pembukuan Anda kini 100% seimbang!"* (`:312`).

---

### 7.7 Jenis Transaksi Akuntansi Lazim yang `[TIDAK DITEMUKAN]` di Sistem

Sebagai panduan ekspektasi bagi pemilik UMKM maupun tim pengembang, berikut adalah transaksi operasional lazim yang **belum tersedia (`[TIDAK DITEMUKAN]`)** di BukuKu.id:
1. **Penjualan Kredit / Tempo (Timbulnya `1-1003 Piutang Usaha`)** `[TIDAK DITEMUKAN]` — Kasir POS hanya menerima `Tunai`, `Transfer Bank`, dan `QRIS` (selalu dianggap kas masuk lunas).
2. **Pelunasan Utang Usaha (`2-1001`) & Penerimaan Pelunasan Piutang (`1-1003`)** `[TIDAK DITEMUKAN]` — Tidak ada menu pembayaran tagihan faktur pembelian kredit/DP yang sudah jatuh tempo.
3. **Penjurnalan HPP Otomatis & Pengurangan Stok Barang saat Penjualan** `[TIDAK DITEMUKAN]` — Penjualan POS tidak terhubung ke master `Barang`.
4. **Retur Penjualan (`4-1002`) & Retur Pembelian (`5-1003`)** `[TIDAK DITEMUKAN]` — Akun COA-nya tersedia, namun alur transaksinya belum ada.
5. **Formulir UI Pencatatan Beban Operasional (Gaji, Sewa, Listrik, Iklan)** `[TIDAK DITEMUKAN]` — Hanya ada cabang kode tersembunyi di API `POST /api/transaksi` tanpa halaman UI.
6. **Jurnal Konversi Produksi Manufaktur (Bahan Baku `1-1007` + BTKL `5-1002` + BOP `5-1003` → WIP `1-1008` → Barang Jadi `1-1009`)** `[TIDAK DITEMUKAN]`.
7. **Formulir Jurnal Umum Manual & Jurnal Penyesuaian Akhir Periode (Penyusutan Aset Tetap, Beban Akrual)** `[TIDAK DITEMUKAN]`.
8. **Mutasi Kas Kecil / Transfer Antar Kas (`1-1001`) dan Bank (`1-1002`) serta Pencatatan Prive (`3-1002`) / Setoran Modal Tambahan via Jurnal** `[TIDAK DITEMUKAN]`.
9. **Jurnal Penutup Akhir Tahun (*Closing Entries* ke `3-1003 Laba Ditahan`)** `[TIDAK DITEMUKAN]`.

---

## 8. Siklus Akuntansi di Sistem

### 8.1 Diagram Alur Siklus Akuntansi BukuKu.id

Dalam ilmu akuntansi standar, pembukuan bergerak melingkar dari bukti transaksi hingga penutupan buku akhir periode. Diagram berikut memvisualisasikan bagaimana siklus tersebut berjalan di BukuKu.id saat ini:

```mermaid
flowchart LR
    S0["0. Saldo Awal COA (/dashboard/coa - Langsung ke Tabel coa tanpa Jurnal)"]
    S1A["1A. Bukti & Input Pembelian (/dashboard/transaksi + Upload PDF/JPG/PNG)"]
    S1B["1B. Input Kasir POS (/dashboard/kasir - Tanpa Bukti & Tanpa Master Barang)"]
    S2["2. Validasi 8 Cek & Approval (/dashboard/validasi -> Jurnal Draft)"]
    S3["3. Pre-Posting 7 Cek & Posting (/dashboard/posting-jurnal -> Jurnal Posted + Stok)"]
    S4["4. Buku Besar Kronologis (/dashboard/buku-besar dari Jurnal Posted)"]
    S5["5. Jurnal Penyesuaian & Neraca Saldo Disesuaikan (TIDAK DITEMUKAN)"]
    S6["6. Laporan Keuangan SAK EMKM (/dashboard/laporan: Laba Rugi, Neraca, CALK)"]
    S7["7. Jurnal Penutup & Tutup Buku Periode (UI TIDAK DITEMUKAN)"]

    S0 --> S4
    S1A -->|"Ajukan Validasi"| S2
    S2 -->|"Approve"| S3
    S3 -->|"Status = Posted"| S4
    S1B -->|"Auto-Post Instan"| S4
    S4 --> S5
    S4 -->|"Agregasi Langsung"| S6
    S6 -.->|"Belum Ada Closing"| S7
```

### 8.2 Pemetaan 7 Tahap Siklus Akuntansi Standar terhadap Implementasi Kode

| Tahap Siklus Akuntansi | Status di Sistem | Implementasi Aktual & File Sumber |
| :--- | :--- | :--- |
| **1. Identifikasi & Bukti Transaksi** | **Ada Sebagian** | **Pembelian**: Sangat lengkap—wajib nomor faktur unik, pemasok aktif, rincian barang terdaftar, dan unggah file bukti yang diverifikasi *magic bytes* (`src/app/api/pembelian/route.ts:139-203`, `src/app/api/dokumen/route.ts:99-106`). **Penjualan POS**: Tanpa unggah bukti, tanpa pajak, tanpa tautan master `Barang` (`src/app/api/transaksi/route.ts:91-126`). |
| **2. Pencatatan Jurnal (*Journalizing*)** | **Ada Sebagian** | Dijurnal secara **otomatis** oleh sistem untuk Penjualan POS (`src/app/api/transaksi/route.ts:140-271`), Pembelian (`src/lib/purchase-engine.ts:125-318`), dan Jurnal Pembalik Pembelian (`src/app/api/jurnal-pembelian/route.ts:120-149`). Namun **Jurnal Umum Manual `[TIDAK DITEMUKAN]`**. |
| **3. Posting ke Buku Besar (*General Ledger*)** | **Ada** | **Penjualan POS**: Langsung `Posted` saat input. **Pembelian**: Melewati status `Draft` saat disetujui validator (`validasi/[id]/route.ts:193, 210`), lalu diubah menjadi `Posted` setelah lulus 7 cek pra-posting (`posting-jurnal/route.ts:99-203`). Mutasi `Posted` disajikan per akun di `/dashboard/buku-besar` (`src/app/api/buku-besar/route.ts:66-145`). |
| **4. Neraca Saldo (*Trial Balance*)** | **Ada Sebagian (Implisit)** | Halaman Neraca Saldo tersendiri yang menyandingkan kolom Total Debit vs Total Kredit seluruh akun **`[TIDAK DITEMUKAN]`**. Fungsi serupa sebagian terwakili oleh daftar saldo berjalan seluruh akun di `/dashboard/coa` (`src/app/api/coa/route.ts:59-115`), namun tidak menampilkan baris penjumlahan keseimbangan Debit = Kredit seluruh akun. |
| **5. Jurnal Penyesuaian (*Adjusting Entries*)** | **`[TIDAK DITEMUKAN]`** | Walaupun komentar `prisma/schema.prisma:188` menyebut jenis jurnal `'Penyesuaian'` dan COA memiliki `1-1006 Akumulasi Penyusutan Peralatan`, tidak ada API maupun halaman UI untuk mencatat jurnal penyesuaian penyusutan, perlengkapan terpakai, atau beban masih harus dibayar. |
| **6. Penyusunan Laporan Keuangan** | **Ada Sebagian** | Menyusun **Laporan Laba Rugi**, **Laporan Posisi Keuangan (Neraca)**, dan **CALK** sesuai kerangka **SAK EMKM** (`src/app/api/laporan/route.ts:108-246`), ditambah **Grafik Laba Rugi** (`src/app/api/laporan/laba-rugi-chart/route.ts:39-207`). Laporan Arus Kas & Laporan Perubahan Ekuitas tersendiri `[TIDAK DITEMUKAN]` (memang tidak diwajibkan oleh SAK EMKM, yang hanya mensyaratkan 3 laporan utama tersebut). Terdapat bug rumus Neraca lintas bulan & akun kontra (dibedah di Bab 9). |
| **7. Jurnal Penutup & Neraca Saldo Setelah Penutupan (*Closing*)** | **`[TIDAK DITEMUKAN]`** (API Buka/Tutup Periode Ada Sebagian tanpa UI) | Endpoint `PUT /api/master/periode` (`src/app/api/master/periode/route.ts:27-57`) hanya mengubah kolom string `status` menjadi `'Ditutup'` (dan belum punya tombol UI), **tanpa** menolkan akun nominal (`Pendapatan`, `HPP`, `Beban`) ke `3-1003 Laba Ditahan`. |

### 8.3 Pembedahan Mendalam Logika & Aturan Akuntansi di Kode

#### 1. Penegakan *Double-Entry Bookkeeping* & Risiko Tipe `Float` + `Cascade`
- **Validasi Keseimbangan Debit = Kredit**: Pada siklus pembelian, keseimbangan ditegakkan tiga kali—saat pratinjau/cek #6 validasi (`purchase-engine.ts:298, 511`), cek #6 pra-posting (`:680-682`), dan tepat sebelum commit posting (`posting-jurnal/route.ts:112-119`) dengan toleransi selisih `< 0.01`. Pada siklus POS (`transaksi/route.ts:254-271`), sistem selalu membuat tepat 1 baris Debit sebesar `parsedTotal` dan 1 baris Kredit sebesar `parsedTotal`, sehingga pasti seimbang saat dibuat.
- **Risiko Presisi `Float` (`DOUBLE PRECISION`)**: Karena seluruh kolom moneter memakai `Float` (`prisma/schema.prisma:81-82, 116-121, 160-165, 195-196, 218-219`), kode berusaha meredam galat pecahan biner menggunakan `Math.round(x * 100) / 100` di `purchase-engine.ts` dan `buku-besar/route.ts:123`. Namun pada penjumlahan agregat laporan di `src/app/api/laporan/route.ts:69-70, 103-104` dan `src/app/api/coa/route.ts:91-92`, angka `Float` dijumlahkan mentah tanpa pembulatan sen, yang pada volume transaksi besar atau diskon/pajak desimal dapat memicu residu pecahan seperti `Rp 1.000.000,0000000002`.
- **Ancaman Runtuhnya *Double-Entry* Akibat `DELETE /api/coa`**: Sebagaimana ditemukan pada `prisma/schema.prisma:223` (`coa Coa @relation(..., onDelete: Cascade)`) dan `src/app/api/coa/route.ts:326-328`, sistem mengizinkan penghapusan akun COA tanpa memeriksa apakah akun tersebut sudah memiliki baris `JurnalDetail`! Jika sebuah akun dihapus, PostgreSQL otomatis menghapus hanya sisi baris akun tersebut dari `jurnal_detail`, meninggalkan sisi pasangan lawannya berdiri pincang sendirian—merusak hukum dasar akuntansi $\sum \text{Debit} = \sum \text{Kredit}$ secara permanen.

#### 2. Dua Standar Berbeda untuk Edit, Hapus, & Koreksi Jurnal
Sistem memperlihatkan kontradiksi filosofi kontrol internal antara dua modulnya:
- **Modul Pembelian (Sesuai Standar Audit Akuntansi)**: Transaksi yang sudah diajukan tidak boleh diedit/dihapus; jurnal yang sudah `Posted` bersifat *immutable* (kekal) dan hanya bisa dikoreksi menggunakan **Jurnal Pembalik** (`jurnal-pembelian/route.ts:185-193`) sehingga jejak kesalahan awal dan koreksinya sama-sama terekam di Buku Besar serta Audit Trail.
- **Modul Penjualan POS (Melanggar Standar Audit Akuntansi)**: Endpoint `DELETE /api/transaksi` (`transaksi/route.ts:319-406`) mengizinkan penghapusan fisik (*hard-delete*) atas transaksi penjualan dan jurnal `Posted` miliknya kapan saja, bahkan tanpa meninggalkan satu baris catatan pun di tabel `AuditTrail`. Dalam praktik ritel, celah ini sangat rawan disalahgunakan untuk kecurangan kasir (*cash skimming*: mencetak struk untuk pembeli, lalu menghapus transaksinya dari sistem setelah pembeli pulang).

#### 3. Penguncian `PeriodeAkuntansi` yang Tidak Merata
- Tabel `PeriodeAkuntansi` (`Terbuka` vs `Ditutup`) diperiksa secara disiplin pada Cek #7 Validasi Pembelian (`purchase-engine.ts:521-544`) dan Cek #5 Posting Pembelian (`:658-677`).
- Namun penguncian periode tersebut **sama sekali tidak diperiksa** pada: (a) Input penjualan/beban `POST /api/transaksi`, (b) Hapus transaksi `DELETE /api/transaksi`, (c) Pembuatan jurnal pembalik `PUT /api/jurnal-pembelian`, dan (d) Pengubahan `saldo_awal` `PUT /api/coa`. Lebih jauh lagi, karena belum ada halaman UI untuk memanggil `PUT /api/master/periode`, seluruh 12 periode di database praktis selalu berstatus `'Terbuka'` kecuali diubah lewat panggilan API langsung.

#### 4. Perlakuan Pajak: `PPN 11%` vs Bug Kritis Akuntansi Pajak `PPh 23 (Jasa) 2%`
Dari tiga tarif pajak default di `src/lib/coa-templates.ts:125-129` (`PPN 11%`, `PPh 23 (Jasa) 2%`, `Bebas Pajak 0%`):
- **Penjualan POS**: Belum memiliki fitur pemungutan **PPN Keluaran** (`2-1003 Utang Pajak`) sama sekali.
- **Pembelian dengan `PPN 11%`**: Bekerja **benar** bagi Pengusaha Kena Pajak (PKP)—nilai pajak menambah kas/utang yang harus dibayar ke pemasok dan didebit sebagai aset pajak **`1-1010 PPN Masukan / Pajak Dibayar Dimuka`**.
- **Pembelian dengan `PPh 23 (Jasa) 2%` — BUG AKUNTANSI KRITIS**: Dalam perpajakan Indonesia (UU PPh Pasal 23), ketika perusahaan membeli jasa (mis. jasa perawatan server Rp 1.000.000) yang dikenai PPh 23 sebesar 2% (Rp 20.000), pembeli adalah **pemotong pajak (*withholding agent*)**: beban jasa tetap Rp 1.000.000, uang kas yang dibayarkan ke vendor **berkurang** menjadi **Rp 980.000**, dan potongan Rp 20.000 dicatat di sisi **Kredit `2-1003 Utang Pajak`** untuk disetorkan ke negara. Namun karena tabel `Pajak` (`prisma/schema.prisma:255-267`) tidak memiliki kolom jenis pajak (PPN penambah vs PPh pemotong), `computePurchaseTotals` (`purchase-engine.ts:75-101`) dan `generatePurchaseJournalPreview` (`:234-244`) memperlakukan PPh 23 persis seperti PPN: **menambah** kas yang dibayarkan ke vendor menjadi **Rp 1.020.000** dan mendebit Rp 20.000 ke **`1-1010 PPN Masukan`**! Ini menyebabkan kelebihan bayar kas ke vendor sekaligus salah saji pajak.

#### 5. Verifikasi Lampiran Bukti Transaksi (*Magic Bytes*)
Pada siklus pembelian, setiap lampiran dokumen bukti wajib berformat PDF, JPG/JPEG, atau PNG dengan ukuran maksimal 5 MB (`src/app/api/dokumen/route.ts:11-12, 82-94`). Keunggulan teknis yang patut diapresiasi adalah server tidak sekadar percaya pada ekstensi nama file atau header MIME dari browser, melainkan memeriksa **tanda tangan heksadesimal (*magic bytes*)** pada isi biner file (`detectFileSignature` di `:14-29`): `%PDF` (`25 50 44 46`), JPEG (`FF D8 FF`), dan PNG (`89 50 4E 47`), lalu menyimpannya dengan nama acak `crypto.randomUUID()` agar aman dari injeksi nama file berbahaya (`:112`).

#### 6. Multi-Cabang & Multi-Mata Uang
Baik dukungan **Multi-Cabang / Multi-Gudang** maupun **Multi-Mata Uang Asing & Selisih Kurs** **`[TIDAK DITEMUKAN]`** di seluruh basis kode. Setiap `Organisasi` merepresentasikan satu entitas pembukuan tunggal dalam mata uang **Rupiah (`Rp` / lokal `id-ID`)**.

---

## 9. Laporan Keuangan

Seluruh laporan keuangan resmi BukuKu.id dirancang dengan satu prinsip dasar yang sehat: **hanya menghitung mutasi dari `Jurnal` yang berstatus `'Posted'`** (`Jurnal` berstatus `'Draft'` maupun `Transaksi` yang belum diposting diabaikan sepenuhnya). Namun, pembedahan terhadap rumus matematis di balik setiap endpoint mengungkap beberapa perbedaan sumber data dan cacat perhitungan yang krusial.

### 9.1 Buku Besar (*General Ledger* — `GET /api/buku-besar`)

- **Lokasi Sumber**: `src/app/api/buku-besar/route.ts:9-169` dan `src/app/dashboard/buku-besar/page.tsx:58-477`.
- **Filter Tanggal**: Jika pengguna memilih `year` tertentu dan `month` (`1..12`), batas waktu ditetapkan pada `dateStart = 1 <Bulan> <Tahun> 00:00:00.000` hingga `dateEnd = Akhir <Bulan> <Tahun> 23:59:59.999` (`buku-besar/route.ts:51-63`). Jika `month === 'all'`, rentang mencakup `1 Jan 00:00:00` s.d. `31 Des 23:59:59` tahun tersebut.
- **Rumus Matematis**:
  1. **Saldo Awal Periode (`saldoAwalPeriode`, `:66-85`)**: Mengambil `selectedAccount.saldo_awal` dari tabel `coa`, lalu menambahkan seluruh baris `JurnalDetail` (`status = 'Posted'`) yang tanggal jurnalnya **sebelum `dateStart` (`tanggal < dateStart`)**:
     $$\Delta = \begin{cases} \text{debit} - \text{kredit}, & \text{jika } \text{saldo\_normal} = \text{'Debit'} \\ \text{kredit} - \text{debit}, & \text{jika } \text{saldo\_normal} = \text{'Kredit'} \end{cases}$$
     $$\text{SaldoAwalPeriode} = \text{COA.saldo\_awal} + \sum_{t < \text{dateStart}} \Delta_t$$
  2. **Saldo Berjalan per Baris (`runningBalance`, `:88-136`)**: Mutasi di dalam rentang `dateStart..dateEnd` diurutkan secara kronologis (`jurnal.tanggal ASC`, `jurnal.created_at ASC`, `id ASC`) dan setiap baris memperbarui `runningBalance = Math.round((runningBalance + delta) * 100) / 100`, yang kemudian divisualisasikan menjadi grafik garis area SVG oleh `BalanceSparkChart` (`buku-besar/page.tsx:58-137`).
- **Catatan Akuntansi Penting**: Karena sistem belum memiliki **Jurnal Penutup Akhir Tahun**, akun-akun laba rugi/nominal (`4-xxxx Pendapatan`, `5-xxxx HPP`, `6-xxxx Beban`) ikut menghitung `priorMutations` lintas tahun! Artinya, jika tahun 2025 ada pendapatan Rp 50.000.000, saat pengguna membuka Buku Besar akun `4-1001 Pendapatan` untuk bulan Januari 2026, Saldo Awalnya tidak mulai dari Rp 0 melainkan membawa saldo Rp 50.000.000 dari tahun lalu.

### 9.2 Laporan Laba Rugi SAK EMKM (`GET /api/laporan`)

- **Lokasi Sumber**: `src/app/api/laporan/route.ts:43-72, 108-147` dan `src/app/dashboard/laporan/page.tsx:448-576`.
- **Sumber Data & Filter**: Hanya mengambil `Jurnal` (`status: 'Posted'`) yang berada **di dalam periode terpilih (`dateStart <= tanggal <= dateEnd`)** (`:52-61`), lalu mengakumulasi `periodDebitMap[id_coa]` dan `periodCreditMap[id_coa]`.
- **Rumus Matematis**:
  - **I. Pendapatan Usaha (`kelompok_akun === 'Pendapatan'`, `:111-119`)**:
    $$\text{NilaiAkun} = \sum \text{Kredit}_{\text{periode}} - \sum \text{Debit}_{\text{periode}}, \quad \text{TotalPendapatan} = \sum \text{NilaiAkun}$$
  - **II. Beban Pokok Penjualan / HPP (`kelompok_akun === 'HPP'`, `:122-130`)**:
    $$\text{NilaiAkun} = \sum \text{Debit}_{\text{periode}} - \sum \text{Kredit}_{\text{periode}}, \quad \text{TotalHPP} = \sum \text{NilaiAkun}$$
  - **Laba Kotor (`:132`)**:
    $$\text{LabaKotor} = \text{TotalPendapatan} - \text{TotalHPP}$$
  - **III. Beban Operasional (`kelompok_akun === 'Beban'`, `:135-143`)**:
    $$\text{NilaiAkun} = \sum \text{Debit}_{\text{periode}} - \sum \text{Kredit}_{\text{periode}}, \quad \text{TotalBeban} = \sum \text{NilaiAkun}$$
  - **Laba / (Rugi) Bersih Periode Berjalan (`:146`)**:
    $$\text{LabaBersih} = \text{LabaKotor} - \text{TotalBeban}$$
- **Evaluasi Akuntansi**:
  - **Sudah Benar Menangani Akun Kontra Laba Rugi**: Karena rumus Pendapatan selalu `Kredit - Debit` tanpa memandang `saldo_normal`, apabila kelak ada mutasi Debit pada akun kontra `4-1002 Retur & Potongan Penjualan`, nilainya otomatis menjadi **negatif** dan mengurangi `TotalPendapatan`. Demikian pula mutasi Kredit pada `5-1003 Potongan & Retur Pembelian` otomatis menjadi negatif dan mengurangi `TotalHPP`.
  - **Mengabaikan `Coa.saldo_awal` pada Akun Nominal**: Jika pengguna mengisi `saldo_awal` pada akun Pendapatan/HPP/Beban di halaman `/dashboard/coa` saat migrasi pertengahan tahun, angka `saldo_awal` tersebut tidak pernah masuk ke Laporan Laba Rugi.

### 9.3 Laporan Posisi Keuangan / Neraca SAK EMKM (`GET /api/laporan`) & Dua Bug Kritis Keseimbangan

- **Lokasi Sumber**: `src/app/api/laporan/route.ts:74-105, 149-194` dan `src/app/dashboard/laporan/page.tsx:578-719`.
- **Sumber Data & Filter**: Berbeda dengan Laba Rugi yang hanya melihat satu jendela periode, Neraca mengambil seluruh `JurnalDetail` (`status: 'Posted'`) secara **kumulatif sejak awal berdiri hingga batas akhir periode (`tanggal <= dateEnd`)** (`:75-97`).
- **Rumus yang Tertulis di Kode Saat Ini (`:152-193`)**:
  - `asetAccounts`: jika `saldo_normal === 'Debit'` maka `saldo_awal + d - k`, selain itu `saldo_awal + k - d`; lalu `totalAset = sum(saldoAkhir)`.
  - `liabilitasAccounts`: `saldo_awal + k - d`; lalu `totalLiabilitas = sum(saldoAkhir)`.
  - `ekuitasAccounts`: jika `saldo_normal === 'Kredit'` maka `saldo_awal + k - d`, selain itu `saldo_awal + d - k`; lalu `totalModalPokok = sum(saldoAkhir)`.
  - `totalEkuitas = totalModalPokok + labaBersih` (`:190`), dan `isSeimbang = |totalAset - (totalLiabilitas + totalEkuitas)| < 1` (`:193`).

#### Mengapa Rumus Neraca di Atas Mengandung 2 Cacat Matematis Kritis?

1. **Cacat #1 — Neraca Pasti Tidak Seimbang Saat Melihat Bulan ke-2 dan Seterusnya (`laporan/route.ts:190`)**:
   - **Penjelasan Ramah-Awam**: Bayangkan toko Anda baru buka dengan Modal Rp 0. Pada bulan **Januari**, Anda menjual barang tunai Rp 2.000.000 (Laba Januari = Rp 2.000.000). Pada bulan **Februari**, Anda menjual lagi tunai Rp 1.000.000 (Laba Februari = Rp 1.000.000). Berapa uang tunai di laci Kas Anda pada akhir Februari? Tentu **Rp 3.000.000** (gabungan Januari + Februari).
   - **Apa yang Dilakukan Kode**: Saat Anda memfilter laporan pada **`Bulan = Februari, Tahun = 2026`**, sisi **Aset** menghitung uang Kas secara kumulatif `<= 28 Februari` = **Rp 3.000.000**. Namun sisi **Ekuitas** (`totalEkuitas = totalModalPokok + labaBersih`) hanya menambahkan `labaBersih` milik bulan Februari saja (**Rp 1.000.000**), sementara laba bulan Januari sebesar Rp 2.000.000 hilang ditelan bumi karena belum pernah ditutup ke `Laba Ditahan` dan tidak ikut dihitung! Akibatnya, Neraca bulan Februari menampilkan **Aset Rp 3.000.000 vs Pasiva Rp 1.000.000** (muncul banner peringatan kuning *"Terdapat selisih pada posisi keuangan pembukuan"*!). Neraca hanya kebetulan seimbang jika filter disetel ke `Semua Bulan` & `Semua Tahun`, atau pada bulan pertama usaha beroperasi.
2. **Cacat #2 — Akun Kontra `Akumulasi Penyusutan` & `Prive Pemilik` Salah Tanda Menambah Harta dan Modal (`laporan/route.ts:158-164, 183-189`)**:
   - **Penjelasan Ramah-Awam**: Jika Anda membeli laptop kantor Rp 10.000.000 (`1-1005 Peralatan`) dan laptop tersebut sudah menyusut nilainya Rp 2.000.000 (`1-1006 Akumulasi Penyusutan`, bersaldo Kredit Rp 2.000.000), nilai bersih laptop Anda seharusnya tinggal **Rp 8.000.000**. Demikian pula jika Modal awal Anda Rp 20.000.000 (`3-1001`) dan Anda mengambil uang pribadi `3-1002 Prive Pemilik` sebesar Rp 3.000.000 (bersaldo Debit), sisa modal Anda di usaha seharusnya tinggal **Rp 17.000.000**.
   - **Apa yang Dilakukan Kode**: Karena baris `:161` menghitung akun Aset bersaldo normal Kredit dengan rumus positif `+ k - d` (= `+Rp 2.000.000`) lalu baris `:164` **menjumlahkannya (`+`)** ke `totalAset`, nilai peralatan di Neraca justru membengkak menjadi **Rp 12.000.000**! Hal yang persis sama terjadi di baris `:186` & `:189`: penarikan `Prive Pemilik` Rp 3.000.000 dihitung `+Rp 3.000.000` lalu **dijumlahkan (`+`)** sehingga Modal membengkak menjadi **Rp 23.000.000**!

### 9.4 Catatan atas Laporan Keuangan / CALK (`GET /api/laporan`) & Bug `ringkasan_kas`

- **Lokasi Sumber**: `src/app/api/laporan/route.ts:198-216` dan `src/app/dashboard/laporan/page.tsx:722-780`.
- **Isi Laporan**: Menyajikan 4 bagian sesuai SAK EMKM: (1) Informasi Umum Entitas, (2) Dasar Penyusunan & Kepatuhan SAK EMKM (*going concern* & *historical cost*), (3) Kebijakan Akuntansi Signifikan, serta (4) Rincian Saldo Kas & Aktivitas Transaksi Jurnal Periode Ini (`journals.length`).
- **Bug Tinggi pada Rumus `ringkasan_kas` (`laporan/route.ts:205-214`)**:
  Kode memfilter akun aset likuid dengan syarat:
  ```ts
  a.nama_akun.toLowerCase().includes('kas') ||
  a.nama_akun.toLowerCase().includes('bank') ||
  a.nama_akun.toLowerCase().includes('dana') ||
  a.kode_akun.startsWith('1-100') ||
  a.kode_akun === '1'
  ```
  Perhatikan syarat **`a.kode_akun.startsWith('1-100')`**! Dalam skema penomoran COA BukuKu.id (`Bab 6.2`), awalan `'1-100'` cocok dengan **`1-1001` sampai `1-1009`**! Akibatnya, `1-1003 Piutang Usaha`, `1-1004 Perlengkapan Kantor`, `1-1005 Peralatan & Inventaris Usaha`, `1-1006 Akumulasi Penyusutan Peralatan`, serta `1-1007 / 1-1008 / 1-1009 Persediaan Barang/Bahan Baku/WIP/Barang Jadi` semuanya ikut dijumlahkan dan diklaim di CALK sebagai **"Total Kas & Setara Kas (Likuid)"**! Hanya `1-1010 PPN Masukan` yang tidak ikut terjaring.

### 9.5 Grafik Laba Rugi Periodik (`GET /api/laporan/laba-rugi-chart`)

- **Lokasi Sumber**: `src/app/api/laporan/laba-rugi-chart/route.ts:39-216` dan `src/components/ProfitLossChart.tsx:54-426`.
- **Rumus Bucket Waktu**: Mengambil seluruh jurnal `Posted` dalam rentang `rangeStart..rangeEnd` lalu mengelompokkan baris `JurnalDetail` berdasarkan tanggal jurnal (`j.tanggal`) ke dalam:
  - **`harian`** (`:60-81`): 14 hari kalender terakhir termasuk hari ini (`now - 13 hari` s.d. `now`).
  - **`mingguan`** (`:82-115`): 8 minggu kalender terakhir, setiap minggu dimulai hari **Senin** (`getMonday` di `:31-37`).
  - **`bulanan`** (`:116-134`): 12 bulan (`Jan`–`Des`) pada `targetYear` terpilih.
- Setiap bucket menghitung `pendapatan = sum(k - d)`, `hpp = sum(d - k)`, `beban = sum(d - k)`, `total_biaya = hpp + beban`, dan `laba_bersih = pendapatan - total_biaya` (`:172-194`). Rumus ini konsisten 100% dengan Laporan Laba Rugi SAK EMKM.

### 9.6 Rekonsiliasi Silang Angka: Dashboard (`/dashboard`) vs Daftar Akun (`/api/coa`) vs Laporan SAK EMKM (`/api/laporan`)

Pengguna awam hampir pasti akan bingung ketika melihat angka omzet di halaman **Ringkasan Usaha (`/dashboard`)** berbeda jauh dengan angka pendapatan di **Laporan Keuangan (`/dashboard/laporan`)**. Tabel berikut menjelaskan penyebab ketidaksinkronan tiga layar tersebut:

| Layar / Endpoint | Tabel Sumber yang Dibaca | Filter Status & Tanggal | Mengapa Angkanya Bisa Berbeda Drastis? |
| :--- | :--- | :--- | :--- |
| **Ringkasan Usaha** (`/dashboard`, `src/app/dashboard/page.tsx:172, 315-327, 543, 705`) | **`Transaksi`** (via `GET /api/transaksi`) | **TIDAK memfilter `tipe`** dan **TIDAK memfilter `status_transaksi`**! Filter bulan di UI memakai **`created_at`** (`:317`), bukan `tanggal` transaksi! | 1) Kartu bernama **"Total Penjualan Keseluruhan"**, padahal menjumlahkan `t.total` dari **semua transaksi** termasuk **`Pembelian`** (bahkan pembelian yang masih **`Draft`** atau sudah **`Ditolak`**!) serta `Beban`! 2) Data demo `prisma/seed.ts:105-119` membuat baris `Transaksi` penjualan jutaan Rupiah **tanpa membuat `Jurnal`**, sehingga Dashboard menampilkan omzet jutaan Rupiah sedangkan Laba Rugi SAK EMKM menampilkan **Rp 0**! |
| **Daftar Akun COA** (`/dashboard/coa`, `src/app/api/coa/route.ts:59-115`) | **`Coa.saldo_awal` + `JurnalDetail` (`Posted`)**, fallback ke `Coa.saldo` | Kumulatif `jurnal.tanggal <= dateEnd` (tanpa batas bawah `dateStart`). | Menghitung saldo kumulatif s.d. akhir bulan terpilih (mirip Neraca, termasuk untuk akun Pendapatan/Beban). **Anomali baris `:101`**: jika pada bulan yang difilter belum ada satu pun jurnal `Posted` (`journalDetails.length === 0`) dan `dateEnd` bernilai `null` (`year=all`), kode fallback ke kolom `acc.saldo`; namun jika `dateEnd` terisi, ia menghitung dari `saldo_awal + 0`. |
| **Laporan SAK EMKM** (`/dashboard/laporan`, `src/app/api/laporan/route.ts:43-194`) | **`Coa.saldo_awal` + `Jurnal` / `JurnalDetail` (`Posted`)** | Laba Rugi: `dateStart..dateEnd` (`jurnal.tanggal`). Neraca: `<= dateEnd`. | Sama sekali tidak membaca tabel `Transaksi`. Hanya transaksi yang sudah membentuk `Jurnal` berstatus `'Posted'` yang masuk ke sini. |

### 9.7 Laporan Akuntansi Standar yang `[TIDAK DITEMUKAN]`

1. **Laporan Arus Kas (*Statement of Cash Flows* — Operasi, Investasi, Pendanaan)** `[TIDAK DITEMUKAN]`. *(Sebagai konteks standar: SAK EMKM memang tidak mewajibkan Laporan Arus Kas, namun bagi pemilik UMKM laporan kas masuk vs kas keluar sangat dibutuhkan).*
2. **Laporan Perubahan Ekuitas / Modal Tersendiri** `[TIDAK DITEMUKAN]`.
3. **Neraca Saldo (*Trial Balance*) 2 Kolom Debit-Kredit Tersendiri** `[TIDAK DITEMUKAN]`.
4. **Laporan Umur Utang & Piutang (*AP / AR Aging Schedule*)** `[TIDAK DITEMUKAN]` (walaupun kolom `tanggal_jatuh_tempo` sudah ada di `prisma/schema.prisma:106`).
5. **Laporan Kartu Stok & Valuasi Persediaan Barang** `[TIDAK DITEMUKAN]`.

---

## 10. Peran Pengguna & Hak Akses

### 10.1 Desain Tiga Peran Pengguna (*Role-Based Access Control* / RBAC)

Sistem membagi pengguna dalam setiap organisasi menjadi tiga peran di `src/lib/types.ts:3` dan `src/lib/rbac-access.ts:15-56`:
1. **`Owner` (Pemilik Usaha)** — Penguasa tertinggi tenant yang otomatis dibuat saat registrasi usaha (`register/route.ts:81`). Satu-satunya peran yang dapat mengelola akun karyawan (`Manager` & `Staff`) dan melihat Grafik Laba Rugi Periodik.
2. **`Manager` (Manajer Operasional/Keuangan)** — Pengawas dan penyetuju pembukuan harian: mengelola COA & barang, memeriksa 8 cek validasi pembelian, mengedit catatan/membalik jurnal pembelian, memposting jurnal ke Buku Besar, serta mengakses Buku Besar, Laporan SAK EMKM, dan Audit Trail.
3. **`Staff` (Kasir / Staf Operasional)** — Pelaksana garda depan yang hanya fokus menginput transaksi penjualan POS serta membuat draft/pengajuan pembelian barang miliknya sendiri, tanpa akses melihat COA, saldo kas perusahaan, laporan laba rugi, maupun transaksi staf lain.

### 10.2 Matriks Perbandingan Hak Akses 3 Lapisan (UI vs Middleware vs API)

Keterangan simbol: **✅ = Diizinkan penuh**, **🔶 = Diizinkan terbatas (hanya data milik sendiri / hanya tipe tertentu)**, **❌ = Ditolak / Disembunyikan**, **➖ = Tidak melewati lapisan ini**.

| Fitur / Rute | Lapisan 1: UI Sidebar & Page Guard | Lapisan 2: Edge Middleware (`src/middleware.ts`) | Lapisan 3: API Backend (`requireActiveSession`) |
| :--- | :--- | :--- | :--- |
| **Ringkasan Usaha (`/dashboard`)** | Owner ✅, Manager ✅, Staff ✅ (beda layout) | Owner ✅, Manager ✅, Staff ✅ | Memanggil `/api/auth/me` (Semua ✅) |
| **Kasir Penjualan POS (`/dashboard/kasir` & `/api/transaksi`)** | Owner ✅, Manager ✅, Staff ✅ (semua tampil di sidebar `DashboardShell.tsx:216`) | Owner ✅, Manager ✅, Staff ✅ | `GET/POST/DELETE`: Owner ✅, Manager ✅, Staff 🔶 (paksa `Penjualan` & hanya milik sendiri) |
| **Input Pembelian (`/dashboard/transaksi` & `/api/pembelian`, `/api/dokumen`)** | Owner ✅, Manager ✅, Staff ✅ | Owner ✅, Manager ✅, Staff ✅ | Owner ✅, Manager ✅, Staff 🔶 (hanya melihat/mengedit/menghapus transaksi miliknya sendiri) |
| **Master Kontak (`/api/kontak`)** | Modal *"+ Pemasok Baru"*: Owner ✅, Manager ✅, Staff ✅ | ➖ | `GET` & `POST`: Owner ✅, Manager ✅, Staff ✅; `PUT`: Owner ✅, Manager ✅, Staff ❌ (`403`) |
| **Master Barang (`/api/master/barang`)** | Tombol *"Barang Baru"*: Owner ✅, Manager ✅, Staff ❌ (`transaksi/page.tsx:1020`) | ➖ | `GET`: Semua ✅; `POST` & `PUT`: Owner ✅, Manager ✅, Staff ❌ (`403`) |
| **Master Periode (`/api/master/periode`)** | ❌ `[TIDAK DITEMUKAN]` UI | ➖ | `GET`: Semua ✅; `PUT`: Owner ✅, Manager ✅, Staff ❌ (`403`) |
| **Daftar Akun (`/dashboard/coa` & `/api/coa`)** | Owner ✅, Manager ✅, Staff ❌ | Owner ✅, Manager ✅, Staff ❌ (Redirect) | `GET/POST/PUT/DELETE`: Owner ✅, Manager ✅, Staff ❌ (`403`) |
| **Validasi Pembelian (`/dashboard/validasi` & `/api/validasi/[id]`)** | Owner ✅, Manager ✅, Staff ❌ | Owner ✅, Manager ✅, Staff ❌ (Redirect) | `GET` & `POST`: Owner ✅, Manager ✅, Staff ❌ (`403`) |
| **Jurnal Pembelian (`/dashboard/jurnal-pembelian` & `/api/jurnal-pembelian`)** | Owner ✅, Manager ✅, Staff ❌ | Owner ✅, Manager ✅, Staff ❌ (Redirect) | `GET` & `PUT`: Owner ✅, Manager ✅, Staff ❌ (`403`) |
| **Posting Jurnal (`/dashboard/posting-jurnal` & `/api/posting-jurnal`)** | Owner ✅, Manager ✅, Staff ❌ | Owner ✅, Manager ✅, Staff ❌ (Redirect) | `GET` & `POST`: Owner ✅, Manager ✅, Staff ❌ (`403`) |
| **Buku Besar (`/dashboard/buku-besar` & `/api/buku-besar`)** | Owner ✅, Manager ✅, Staff ❌ | Owner ✅, Manager ✅, Staff ❌ (Redirect) | `GET`: Owner ✅, Manager ✅, Staff ❌ (`403`) |
| **Laporan SAK EMKM (`/dashboard/laporan` & `/api/laporan`)** | Owner ✅, Manager ✅, Staff ❌ | Owner ✅, Manager ✅, Staff ❌ (Redirect) | `GET`: Owner ✅, Manager ✅, Staff ❌ (`403`) |
| **Grafik Laba Rugi (`ProfitLossChart` & `/api/laporan/laba-rugi-chart`)** | Owner ✅, Manager ❌, Staff ❌ | ➖ | `GET`: **Khusus Owner ✅**, Manager ❌ (`403`), Staff ❌ (`403`) |
| **Audit Trail (`/dashboard/audit-trail` & `/api/audit-trail`)** | Owner ✅, Manager ✅, Staff ❌ | Owner ✅, Manager ✅, Staff ❌ (Redirect) | `GET`: Owner ✅, Manager ✅, Staff ❌ (`403`) |
| **Kelola Karyawan (`/dashboard/karyawan` & `/api/organization/members`)** | **Khusus Owner ✅**, Manager ❌, Staff ❌ | **Khusus Owner ✅**, Manager ❌, Staff ❌ | `GET/POST/PUT/DELETE`: **Khusus Owner ✅**, Manager ❌ (`403`), Staff ❌ (`403`) |

### 10.3 Enam Temuan Inkonsistensi RBAC Antardokumen & Antarlapisan

1. **Kontradiksi Kewenangan `Manager` antara `README.md` / Landing Page vs Kode Aktual**:
   `README.md:18-20, 51` menulis Manajer bersifat *View Only*, dan Landing Page (`src/app/page.tsx:165-167`) menulis *"melihat rekap transaksi dan analisis keuangan tanpa mengubah pengaturan bisnis"*. Kenyataannya, `Manager` di backend diberi hak penuh menghapus akun COA (`DELETE /api/coa`), mengubah saldo awal usaha, menyetujui/menolak faktur pembelian, memposting dan membalik jurnal, menutup periode akuntansi via API, hingga menghapus transaksi kasir milik siapa pun. Selain itu, tidak ada pemisahan antara pembuat dan penyetuju bagi `Manager`/`Owner` (*self-approval allowed*: seorang `Manager` dapat menginput pembelian sendiri di `/dashboard/transaksi`, lalu menyetujui dan mempostingnya sendiri di `/dashboard/validasi` dan `/dashboard/posting-jurnal`!).
2. **Pembatasan Ganjil pada Grafik Laba Rugi (`laba-rugi-chart`)**:
   `Manager` diizinkan membuka Laporan Laba Rugi lengkap beserta ekspor CSV-nya di `GET /api/laporan` (`laporan/route.ts:9`), tetapi dilarang mengakses visualisasi grafik atas angka yang sama persis di `GET /api/laporan/laba-rugi-chart` (`laba-rugi-chart/route.ts:41` mengunci `['Owner']`).
3. **Identitas Ganda Halaman Kasir POS (`/dashboard/kasir`)**:
   Pada komponen lama `DashboardNavbar.tsx:48` dan tombol aksi cepat di `/dashboard` (`dashboard/page.tsx:459, 806`), fitur Kasir dirancang eksklusif untuk `Staff`. Namun pada `DashboardShell.tsx:216-236` dan `/api/transaksi`, menu Kasir dibuka untuk `Owner` dan `Manager` juga. Sisa desain lama terlihat pada header `src/app/dashboard/kasir/page.tsx:421` yang mencetak teks statis `"{user.nama_lengkap} (Staf / Kasir)"` sekalipun yang sedang membuka halaman adalah `Owner`!
4. **Asimetri Izin Tambah Pemasok vs Tambah Barang bagi `Staff`**:
   Di halaman input pembelian, `Staff` diizinkan menambah master `Kontak` baru tanpa batas lewat `POST /api/kontak` (`kontak/route.ts:41`, bahkan bisa mengirim `tipe: 'Pelanggan'` lewat API), tetapi dilarang menambah master `Barang` baru (`master/barang/route.ts:45` menolak `Staff` dengan `403`).
5. **`Owner` Kehilangan Fitur Unduh CSV Rekap Transaksi & Hapus Transaksi di `/dashboard`**:
   `README.md:16, 50` menonjolkan fitur `Owner` untuk mengunduh rekap penjualan CSV di dashboard. Namun sejak halaman `/dashboard` dirombak menjadi *"Owner Simplified Executive Dashboard"* (`src/app/dashboard/page.tsx:531-691`), tabel filter bulan/tahun beserta tombol `handleExportCSV` dan tombol hapus transaksi hanya dirender di cabang `else` (untuk `Manager` dan `Staff` di `:499-525, 693-1004`), sehingga fungsi `loadMembers`, `showAddMemberModal`, dan `handleExportCSV` pada sesi `Owner` di `/dashboard` tidak pernah terjangkau!
6. **Potensi *Stale Role* di Edge Middleware vs Live Role di API**:
   `src/middleware.ts:13, 39-44` membaca `session.role` dari token JWT yang berlaku 7 hari tanpa mengecek database, sedangkan `requireActiveSession` di API membaca `dbUser.role` secara *real-time* (`src/lib/rbac.ts:47`). Jika seorang `Staff` dipromosikan oleh `Owner` menjadi `Manager`, ia tetap ditendang balik oleh Middleware saat mencoba membuka `/dashboard/validasi` sampai ia melakukan logout dan login ulang untuk memperbarui cookie JWT-nya.

---

## 11. Keamanan & Validasi

### 11.1 Mekanisme Autentikasi, JWT, & Cookie Sesi

1. **Hashing Password (`src/lib/auth.ts:12-22`)**: Password disimpan menggunakan algoritma **`bcryptjs`** dengan *cost factor / salt rounds* = **`10`** (`bcrypt.genSalt(10)`). Batas panjang password minimal **6 karakter** diterapkan saat registrasi dan tambah/ubah karyawan (`register/route.ts:37`, `members/route.ts:88, 236`), tanpa aturan kompleksitas huruf besar/angka/simbol.
2. **Token Sesi JWT (`src/lib/jwt.ts:4-42`)**: Menggunakan pustaka **`jose`** dengan algoritma simetris **`HS256`** dan masa berlaku (**TTL**) **7 hari (`'7d'`)**. Payload token memuat `{ userId, id_organisasi, username, nama_lengkap, role, nama_usaha, jenis_usaha }`.
   - **Risiko Keamanan Tinggi — Fallback Rahasia Hardcoded (`src/lib/jwt.ts:5`)**:
     ```ts
     const SECRET_KEY = process.env.JWT_SECRET || 'umkm-accounting-secure-secret-2026';
     ```
     Apabila administrator lupa menyetel variabel `JWT_SECRET` di server produksi, aplikasi **tidak menolak berjalan**, melainkan diam-diam memakai kunci publik `'umkm-accounting-secure-secret-2026'` yang tertulis di kode sumber. Siapa pun yang mengetahui string tersebut dapat memalsukan (*forge*) token JWT dengan `role: 'Owner'` untuk organisasi mana pun jika mengetahui UUID-nya.
3. **Atribut Keamanan Cookie (`login/route.ts:82-90`, `register/route.ts:152-160`, `src/lib/jwt.ts:12-17`)**:
   - Disetel dengan `httpOnly: true` (melindungi token dari pencurian via XSS `document.cookie`), `sameSite: 'lax'`, `path: '/'`, dan `maxAge: 604800` (7 hari).
   - Flag `secure` ditentukan secara dinamis oleh `isRequestSecure(req)`: bernilai `true` jika `process.env.COOKIE_SECURE === 'true'` atau jika header `x-forwarded-proto === 'https'`. Desain ini memudahkan pengujian `http://localhost:3000`, namun di produksi sebaiknya `COOKIE_SECURE=true` dikunci eksplisit agar tidak bergantung pada header proxy.

### 11.2 Pencabutan Sesi Instan (*Live DB Check*) & *Soft-Delete* Karyawan

Keunggulan keamanan menonjol BukuKu.id terletak pada `requireActiveSession` (`src/lib/rbac.ts:19-70`). Kelemahan klasik JWT *stateless* (pengguna yang dipecat masih bisa mengakses API selama 7 hari sebelum token kedaluwarsa) telah dimitigasi dengan pemeriksaan database pada setiap request API:
- Baris `:38` memastikan `!dbUser || !dbUser.organisasi || !dbUser.is_active || dbUser.deleted_at` langsung ditolak dengan HTTP `401`.
- Saat `Owner` menghapus karyawan di `DELETE /api/organization/members` (`members/route.ts:353-398`), sistem menghitung seluruh keterkaitan historis karyawan (`transaksi` + `transaksi_validasi` + `transaksi_posting` + `validasi_history` + `audit_trail`). Jika jumlahnya `> 0`, sistem otomatis melakukan ***soft-delete*** (`is_active: false`, `deleted_at: new Date()`) agar akses login terputus seketika tanpa merusak integritas nama operator pada faktur lama. Sistem juga mencegah penonaktifan/penghapusan diri sendiri maupun satu-satunya `Owner` aktif terakhir (`:187-220, 308-351`).

### 11.3 Isolasi Multi-Tenant (`id_organisasi`)

Seluruh 16 API route yang berinteraksi dengan data bisnis mengambil `session.id_organisasi` hasil verifikasi `requireActiveSession` dan menyertakannya secara ketat di klausa `where` maupun `data` pada Prisma—tidak ada satu pun endpoint yang menerima `id_organisasi` dari body JSON atau query parameter klien.
- **Catatan Kebocoran Kecil Antar-Tenant**: Karena `Pengguna.username` bersifat `@unique` secara global di seluruh tabel (`prisma/schema.prisma:48`), pesan galat `409 Conflict` saat registrasi atau tambah karyawan (`"Username 'budi' sudah digunakan"`, `register/route.ts:51`, `members/route.ts:109`) memungkinkan seseorang mengetahui apakah username tertentu sudah dipakai oleh UMKM lain di platform yang sama.

### 11.4 Keamanan Unggah & Unduh Dokumen Bukti

Modul dokumen (`src/app/api/dokumen/route.ts` & `src/app/api/dokumen/[id]/route.ts`) telah menerapkan praktik keamanan file yang baik:
1. **Validasi Ukuran & Tipe Ganda**: Membatasi ukuran `0 < file.size <= 5 MB` (`:82`), memfilter `file.type`, dan memverifikasi **isi byte awal (*magic bytes*)** (`%PDF`, `FF D8 FF`, `89 50 4E 47` di `:14-29, 100-106`) sehingga penyerang tidak dapat menyelundupkan skrip `.html`/`.exe`/`.svg` berbahaya yang diganti ekstensi menjadi `.jpg` atau `.pdf`.
2. **Isolasi Path & Anti *Path Traversal***: File disimpan dengan nama `crypto.randomUUID()` di `uploads/<id_organisasi>/` (`:109-114`). Saat diunduh via `GET /api/dokumen/[id]`, sistem memverifikasi kepemilikan `id_organisasi` (serta kepemilikan `id_pengguna` bila diakses oleh `Staff` `:31-33`), menormalisasi path dengan `path.resolve`, memvalidasi `absPath.startsWith(uploadsRoot)` (`:35-39`) untuk mencegah *directory traversal* (`../../`), dan menyanitasi karakter kutip/baris baru pada header `Content-Disposition` (`:42, 48`).
3. **Risiko Operasional Penyimpanan Lokal**: Menyimpan bukti transaksi di `process.cwd()/uploads` tidak kompatibel dengan platform *serverless/ephemeral container* (seperti Vercel atau Cloud Run tanpa *persistent volume*) karena file akan hilang setiap kali container di-*redeploy*, serta berisiko bocor ke Git akibat `.gitignore:40` yang hanya meng-ignore satu folder UUID.

### 11.5 Cakupan & Celah *Audit Trail* (`src/lib/audit.ts`)

Meskipun `AuditTrail` dirancang *immutable* (hanya ada `GET /api/audit-trail`, tanpa endpoint `PUT`/`DELETE`), cakupannya belum menyeluruh:
- **Aktivitas yang SUDAH Tercatat**: Tambah/ubah/nonaktifkan/hapus karyawan (`members/route.ts`), catat penjualan/transaksi instan (`POST /api/transaksi`), buat/perbarui/ajukan/hapus draft pembelian (`pembelian/route.ts`), unggah/ganti/hapus dokumen bukti (`dokumen/route.ts`), setujui/kembalikan/tolak validasi (`validasi/[id]/route.ts`), posting jurnal pembelian (`posting-jurnal/route.ts`), dan buat jurnal pembalik (`jurnal-pembelian/route.ts`).
- **Aktivitas Krusial yang TIDAK Tercatat (Celah Audit)**:
  1. **Penghapusan transaksi & jurnal `Posted` lewat `DELETE /api/transaksi`** (`transaksi/route.ts:367-396`) — jejak penghapusan hilang tanpa bekas!
  2. **Penambahan, pengubahan `saldo_awal`, dan penghapusan akun COA** (`/api/coa`).
  3. **Pembukaan & penutupan `PeriodeAkuntansi`** (`PUT /api/master/periode`).
  4. **Penambahan & pengubahan Master Barang dan Kontak** (`/api/master/barang`, `/api/kontak`).
  5. **Peristiwa Keamanan Autentikasi**: Login berhasil, login gagal berulang, logout, dan registrasi organisasi baru (`/api/auth/*`).

### 11.6 Kontrol Keamanan Standar yang `[TIDAK DITEMUKAN]`

1. **Rate Limiting / Proteksi *Brute-Force* Login** `[TIDAK DITEMUKAN]` — `POST /api/auth/login` dapat ditembak ribuan tebakan password per menit tanpa *throttling* atau penguncian akun sementara.
2. **Validasi Skema Input Terpusat (`Zod` / `Joi` / `Valibot`)** `[TIDAK DITEMUKAN]` — Seluruh validasi input dilakukan dengan `if (!field)` dan `Number()` manual di masing-masing route handler.
3. **Token Anti-CSRF Eksplisit / Pengecekan Header `Origin`** `[TIDAK DITEMUKAN]` — Hanya mengandalkan atribut cookie `SameSite=Lax` (cukup melindungi `POST`/`PUT`/`DELETE` JSON lintas situs pada peramban modern, tetapi belum memiliki proteksi lapis kedua pada endpoint `FormData` seperti `POST /api/dokumen` atau `POST /api/auth/logout`).
4. **HTTP Security Headers (`Content-Security-Policy`, `X-Frame-Options`, `Strict-Transport-Security`, `X-Content-Type-Options`)** `[TIDAK DITEMUKAN]` — `next.config.mjs:1-4` masih kosong.
5. **Autentikasi Dua Faktor (2FA/MFA), Reset Password Mandiri, & Rotasi Versi Sesi saat Ganti Password** `[TIDAK DITEMUKAN]`.

---

## 12. Temuan Masalah & Risiko

### 12.1 Kelebihan Desain Saat Ini

Sebelum merinci daftar temuan bug, secara adil perlu dicatat tujuh fondasi arsitektur BukuKu.id yang sudah dirancang dengan sangat baik:
1. **Pengendalian Internal Pembelian (*Purchase-to-Ledger*) Sekelas Sistem Enterprise**: Pemisahan 4 tahap (*Input & Bukti → Validasi 8 Cek → Jurnal Draft → Pre-Posting 7 Cek & Posting Atomik*) di `src/lib/purchase-engine.ts` adalah fondasi akuntansi yang sangat rapi dan transparan.
2. **Isolasi Multi-Tenant Disiplin Tinggi**: Penggunaan `session.id_organisasi` secara konsisten di seluruh query Prisma mencegah kebocoran data lintas UMKM.
3. **Pencabutan Akses *Real-Time* & *Soft-Delete* Cerdas**: Kombinasi `requireActiveSession` (`src/lib/rbac.ts:19-70`) dengan *soft-delete* berbasis hitungan riwayat aktivitas (`members/route.ts:353-398`) menjaga keseimbangan sempurna antara keamanan SDM dan keutuhan rekaman akuntansi historis.
4. **Keamanan Bukti Dokumen Berlapis**: Verifikasi *magic bytes* biner (`dokumen/route.ts:14-29`) ditambah pencegahan *path traversal* (`dokumen/[id]/route.ts:35-39`) melampaui rata-rata aplikasi skala UMKM.
5. **Kesiapan Pakai Instan (*Zero-Config Onboarding*)**: Template COA spesifik 3 jenis usaha (`coa-templates.ts`) dan `ensureOrgMasterDefaults` (`master-defaults.ts`) membuat pemilik usaha awam langsung bisa bertransaksi dalam hitungan detik setelah mendaftar.
6. **Prinsip Laporan Murni Berbasis Jurnal `Posted`**: Buku Besar dan Laporan SAK EMKM tidak tercemar oleh transaksi `Draft` atau `Menunggu Validasi`.
7. **Pencegahan *Double-Approval* & *Double-Posting* di Dalam Transaksi DB**: Pengecekan ulang status di dalam `prisma.$transaction` (`validasi/[id]/route.ts:164-167`, `posting-jurnal/route.ts:125-128`) efektif mencegah *race condition* akibat klik ganda.

---

### 12.2 Daftar Lengkap Temuan Bug & Risiko Logika Akuntansi/Sistem (Urut Prioritas Keparahan)

| ID | Tingkat | Temuan Masalah & Lokasi Sumber (`file:baris`) | Penjelasan Ramah-Awam & Mengapa Berbahaya dalam Akuntansi | Dampak Nyata pada Sistem / Laporan |
| :--- | :--- | :--- | :--- | :--- |
| **T-01** | **KRITIS** | **Hapus Akun COA Menghapus Baris `JurnalDetail` Historis Secara *Cascade*** (`prisma/schema.prisma:223`, `src/app/api/coa/route.ts:302-338`) | Dalam pembukuan berpasangan, setiap jurnal wajib punya sisi kiri (Debit) dan sisi kanan (Kredit) yang sama besar. Saat ini, jika Manajer menghapus 1 akun di Daftar Akun, database otomatis menghapus **hanya baris milik akun tersebut** dari seluruh jurnal masa lalu, sedangkan baris pasangannya dibiarkan hidup sendirian. | Buku Besar menjadi pincang permanen ($\sum \text{Debit} \neq \sum \text{Kredit}$), angka Laporan Laba Rugi atau Neraca langsung rusak tanpa jejak di Audit Trail. |
| **T-02** | **KRITIS** | **Neraca SAK EMKM Tidak Seimbang Saat Difilter per Bulan / Tahun ke-2 dst.** (`src/app/api/laporan/route.ts:152-193`) | Harta (Kas/Persediaan) dan Utang di Neraca dihitung menumpuk sejak hari pertama usaha buka s.d. akhir bulan terpilih, tetapi Modal (`totalEkuitas` di `:190`) hanya ditambah **Laba Bersih 1 bulan terpilih** saja (laba bulan-bulan sebelumnya tidak ikut dijumlahkan dan belum ada Jurnal Penutup ke Laba Ditahan). | Begitu usaha berjalan melewati bulan pertama dan memiliki laba/rugi di bulan lalu, Neraca pada filter bulan berikutnya **pasti tidak seimbang (selisih sebesar akumulasi laba bulan-bulan sebelumnya)**. |
| **T-03** | **KRITIS** | **Akun Kontra `Akumulasi Penyusutan` (`1-1006`) & `Prive Pemilik` (`3-1002`) Salah Tanda Menambah Aset dan Modal** (`src/app/api/laporan/route.ts:158-164, 183-189`, `src/app/dashboard/coa/page.tsx:180-195`) | Penyusutan alat dan pengambilan uang pribadi pemilik (*Prive*) seharusnya **mengurangi** nilai harta dan modal usaha. Kode saat ini menghitung saldo keduanya sebagai angka positif lalu **menjumlahkannya (`+`)** ke Total Aset dan Total Ekuitas. Selain itu, mengedit akun kontra di UI `/dashboard/coa` (`:338-354`) mereset `saldo_normal`-nya! | Nilai Aset dan Ekuitas di Neraca menggelembung keliru ($+2\times$ nilai akun kontra), serta Neraca menjadi tidak seimbang jika akun kontra tersebut dimutasi lewat jurnal. |
| **T-04** | **KRITIS** | **Perlakuan Pajak `PPh 23 (Jasa) 2%` Terbalik Menjadi Penambah Tagihan ke `PPN Masukan`** (`src/lib/coa-templates.ts:127`, `src/lib/purchase-engine.ts:75-101, 162-166, 234-244`) | Menurut aturan pajak Indonesia, PPh 23 atas jasa **dipotong** dari pembayaran ke vendor (kas keluar berkurang 2%, muncul kewajiban `2-1003 Utang Pajak` 2%). Mesin pembelian saat ini memperlakukan semua pajak sama seperti PPN: menambah pembayaran ke vendor +2% dan mencatatnya sebagai harta `1-1010 PPN Masukan`. | Kas/Utang Usaha keluar terlalu besar 4% dari seharusnya (+2% bukan -2%), Aset PPN Masukan lebih saji, dan kewajiban Utang Pajak PPh 23 tidak tercatat. |
| **T-05** | **KRITIS** | **Penjualan Kasir POS Tidak Mengurangi `Barang.stok` dan Tidak Menjurnal HPP** (`src/app/dashboard/kasir/page.tsx:72-74, 301-310`, `src/app/api/transaksi/route.ts:155-166, 216-271`) | Saat barang dagangan dibeli, stok di gudang dan nilai `1-1007 Persediaan` bertambah. Namun saat barang dijual di Kasir POS, kasir hanya mengetik teks bebas tanpa memilih master `Barang`: stok tidak dikurangi dan beban modal barang (`5-1001 HPP`) tidak dicatat. | Stok barang di sistem naik terus tanpa pernah berkurang, nilai Persediaan di Neraca menggelembung, dan Laba Bersih usaha Dagang/Manufaktur tampak jauh lebih besar dari keuntungan sebenarnya. |
| **T-06** | **KRITIS** | **Kartu *"Total Penjualan Keseluruhan"* di `/dashboard` Menjumlahkan Pembelian (`Draft` & `Ditolak`) serta Data `seed.ts` Tanpa Jurnal** (`src/app/dashboard/page.tsx:172, 315-327, 543, 705`, `prisma/seed.ts:105-119`) | Dashboard mengambil seluruh isi tabel `Transaksi` tanpa memfilter `tipe === 'Penjualan'` maupun `status_transaksi === 'Diposting'`, lalu melabeli totalnya sebagai *"Total Penjualan Keseluruhan"*. Ditambah lagi, filter bulan memakai `created_at` (bukan `tanggal` transaksi), dan data awal `seed.ts` membuat transaksi tanpa jurnal. | Setiap kali staf menginput faktur **pembelian** barang Rp 10 juta (bahkan yang masih *Draft* atau *Ditolak*), kartu **Total Penjualan** pemilik justru melonjak Rp 10 juta! Angka omzet Dashboard bertolak belakang total dengan Laporan Laba Rugi. |
| **T-07** | **TINGGI** | **Jurnal Pembalik Pembelian TIDAK Mengurangi Kembali `Barang.stok` & Mengunci `nomor_faktur` Selamanya** (`src/app/api/jurnal-pembelian/route.ts:92-183`, `src/lib/purchase-engine.ts:430-438`) | Ketika jurnal pembelian yang terlanjur diposting dibatalkan dengan Jurnal Pembalik, saldo uangnya kembali ke Rp 0, tetapi stok barang yang tadi ditambahkan saat posting **tidak ikut dikurangi**, dan status transaksi asal tetap `'Diposting'` sehingga nomor fakturnya dianggap duplikat jika ingin diinput ulang dengan benar. | Ketidakcocokan permanen antara nilai rupiah persediaan di Neraca vs jumlah fisik `Barang.stok`, serta kebuntuan operasional saat menginput ulang faktur revisi. |
| **T-08** | **TINGGI** | **`DELETE /api/transaksi` Menghapus Fisik Jurnal `Posted` Tanpa Jurnal Pembalik, Tanpa Cek Periode Tutup, & Tanpa `AuditTrail`** (`src/app/api/transaksi/route.ts:319-406`) | Dalam akuntansi yang sehat, transaksi penjualan yang sudah masuk Buku Besar tidak boleh dihapus dengan penghapus karet tanpa bekas. Saat ini kasir/manajer dapat menghapus transaksi penjualan secara permanen dari database tanpa meninggalkan satu baris pun di Audit Trail. | Rawan kecurangan kasir (*fraud/skimming* uang tunai penjualan) dan melanggar jejak audit pembukuan, bahkan dapat mengubah angka laporan bulan lalu yang seharusnya sudah tutup buku. |
| **T-09** | **TINGGI** | **CALK `"Total Kas & Setara Kas (Likuid)"` Salah Menghitung Piutang, Peralatan, & Persediaan** (`src/app/api/laporan/route.ts:205-214`) | Filter `a.kode_akun.startsWith('1-100')` mencocokkan semua akun `1-1001` sampai `1-1009`. Akibatnya stok beras di gudang, piutang belum tertagih, hingga meja/komputer kantor ikut diakui sebagai uang tunai likuid siap pakai di CALK. | Menyesatkan pemilik usaha atau kreditur/bank yang membaca CALK mengenai posisi likuiditas kas riil perusahaan. |
| **T-10** | **TINGGI** | **Fallback `JWT_SECRET` Hardcoded di Kode Sumber & `.gitignore` Hanya Mengabaikan 1 Folder Tenant `uploads/`** (`src/lib/jwt.ts:5`, `.gitignore:40`) | Jika `JWT_SECRET` lupa diisi di server produksi, sistem memakai string rahasia default yang terbuka di kode, membuka celah pemalsuan token `Owner`. Sementara `.gitignore:40` hanya mengecualikan satu UUID organisasi sehingga bukti faktur organisasi lain berisiko terunggah ke Git. | Risiko pengambilalihan akun lintas peran/organisasi (*authentication bypass*) dan kebocoran dokumen keuangan sensitif UMKM. |
| **T-11** | **TINGGI** | **Inkonsistensi Pemetaan Akun `QRIS` (POS → `1-1001 Kas Utama` vs Pembelian → `1-1002 Bank Operasional`)** (`src/app/api/transaksi/route.ts:142-145` vs `src/lib/purchase-engine.ts:199, 247`) | Uang pembayaran pelanggan via QRIS masuk ke rekening bank/settlement non-tunai, tetapi Kasir POS mencatatnya masuk ke laci uang kertas `1-1001 Kas Utama`, sedangkan saat belanja memakai QRIS uangnya dipotong dari `1-1002 Bank Operasional`. | Saldo uang fisik di laci kasir (`1-1001`) pada sistem selalu lebih besar dari uang kertas nyata (selisih kas harian), sedangkan saldo `1-1002 Bank` lebih kecil dari rekening koran. |
| **T-12** | **TINGGI** | **Biaya Tambahan / Ongkir Pembelian Salah Masuk ke Akun `5-1002 BTKL` (Manufaktur) atau `Biaya Subkontraktor` (Jasa)** (`src/lib/purchase-engine.ts:172-175`, `src/lib/coa-templates.ts:57, 73, 92`) | Mesin pembelian mencari akun ongkir dengan mencocokkan `kode_akun === '5-1002'` terlebih dahulu sebelum mengecek kata `'angkut'`. Kode `5-1002` memang `Biaya Angkut Pembelian` di usaha Dagang, tetapi di Manufaktur `5-1002` adalah upah buruh pabrik (`BTKL`) dan di Jasa adalah `Biaya Subkontraktor Jasa`! | Salah klasifikasi biaya produksi/jasa di Laporan Laba Rugi untuk seluruh tenant berjenis usaha `Manufaktur` dan `Jasa`. |
| **T-13** | **SEDANG** | **Penguncian `PeriodeAkuntansi` Tidak Memiliki UI & Dibypass oleh POS, Reversal, serta Saldo Awal COA** (`src/app/api/master/periode/route.ts:27-58`, `transaksi/route.ts:86`, `jurnal-pembelian/route.ts:116`) | Fitur buka/tutup buku bulanan sudah punya tabel dan API, tetapi belum punya halaman UI, dan sama sekali tidak dicek saat mencatat/menghapus penjualan POS maupun saat membuat jurnal pembalik (yang juga memasangkan `tanggal: now` dengan `id_periode` bulan lama). | Periode laporan yang dianggap sudah final masih bisa berubah angkanya, dan tidak ada mekanisme tutup buku akhir tahun ke `Laba Ditahan`. |
| **T-14** | **SEDANG** | **Penggunaan Tipe `Float` untuk Seluruh Nilai Uang & Kuantitas di `prisma/schema.prisma`** (`prisma/schema.prisma:81-82, 116-121, 160-165, 195-196, 218-219, 294-295`) | Berbeda dengan draf awal `.sql` yang memakai `NUMERIC(15,2)`, skema Prisma aktif memakai `Float` biner yang rawan selisih pembulatan seperseratus sen saat menjumlahkan ribuan baris jurnal tanpa pembulatan di `/api/laporan` dan `/api/coa`. | Potensi tampilan angka desimal panjang atau kegagalan cek keseimbangan ketat pada akumulasi jangka panjang. |
| **T-15** | **SEDANG** | **Edge Case Pembayaran `Sebagian` dengan `total_bayar = 0`, *Orphan Draft Journal* saat `Disetujui -> Reject/Return`, & Reversal Ganda** (`purchase-engine.ts:193, 284`, `validasi/[id]/route.ts:122, 270`, `jurnal-pembelian/route.ts:93, 106`) | (a) Status bayar `'Sebagian'` dengan DP `0` malah dijurnal sebagai **Tunai Lunas 100% Kas**; (b) menolak transaksi yang sudah `'Disetujui'` menyisakan jurnal `Draft` yatim; (c) jurnal `'Pembalik'` tidak diblokir dari aksi `reverse` lagi dan `jurnal_asal_id` tidak diberi `@unique` di DB. | Kesalahan pengakuan kas keluar vs utang usaha, daftar jurnal draft terkotori entri yatim, atau risiko pembalikan berganda pada klik konkuren. |
| **T-16** | **SEDANG** | **Tombol *"Seimbangkan Otomatis (1-Klik)"* Mengabaikan Akun Ekuitas Lain & Defisit Modal, serta `Barang.id_coa_persediaan` Diabaikan** (`src/app/dashboard/coa/page.tsx:198-200, 289`, `purchase-engine.ts:153-157`) | Rumus 1-klik menimpa `3-1001 Modal Pemilik = max(0, Aset - Liabilitas)` tanpa memperhitungkan saldo awal yang mungkin sudah ada di `3-1003 Laba Ditahan`. Sementara itu, kolom `Barang.id_coa_persediaan` sudah disediakan di DB namun mesin jurnal selalu memukul rata ke `1-1007`/`1-1004`. | Saldo awal tetap selisih bila ada lebih dari satu akun ekuitas bersaldo, dan usaha Manufaktur tidak bisa memisahkan pembelian Bahan Baku (`1-1007`) vs Barang Jadi/Penolong per item barang. |
| **T-17** | **SEDANG** | **Ketidaksesuaian Kewenangan RBAC (`Manager` Terlalu Kuasa vs `README`, `Owner` Tanpa Ekspor CSV di `/dashboard`, `username` Unik Global)** (`README.md:19`, `dashboard/page.tsx:531`, `schema.prisma:48`) | `Manager` tidak dibatasi *maker-checker* (bisa menyetujui & memposting pengajuannya sendiri) dan bisa menghapus COA; `Owner` justru tidak melihat tabel filter/unduh CSV transaksi di `/dashboard`; keunikan `username` global membatasi pemilihan nama login antar-UMKM. | Risiko *self-approval fraud* oleh Manajer, pengalaman `Owner` tidak sesuai janji dokumentasi, dan benturan username antar-perusahaan. |
| **T-18** | **RENDAH** | **Artefak Legacy (`prisma/dev.db`, `prisma/schema.postgresql.sql` berduplikasi 5x, `DashboardNavbar.tsx`), Tanpa Rate Limit Login & Tanpa Test Otomatis** (`prisma/`, `src/components/DashboardNavbar.tsx`, `package.json`) | File SQL lama rusak bila dijalankan langsung, komponen mati membingungkan pemeliharaan, endpoint login belum dibatasi dari serangan tebak password, dan belum ada unit test otomatis untuk mengawal rumus akuntansi. | Risiko kesalahan operasional tim developer saat *deployment* dan risiko regresi bug saat kode dikembangkan lebih lanjut. |

---

### 12.3 Ringkasan Fitur Lazim Sistem Akuntansi yang Belum Tersedia

Selain perbaikan bug pada fitur yang sudah ada, suatu sistem akuntansi UMKM yang utuh lazimnya memerlukan modul-modul berikut yang saat ini masih **`[TIDAK DITEMUKAN]`**:
- **Siklus Piutang & Utang (*AR / AP Settlement*)**: Penjualan kredit/tempo (`1-1003`), pembayaran cicilan/pelunasan `2-1001 Utang Usaha` per faktur, serta peringatan jatuh tempo.
- **Akuntansi Persediaan Perpetual & Produksi**: Pengurangan stok & HPP otomatis saat penjualan POS (FIFO / Rata-Rata Tertimbang), kartu stok barang, penyesuaian *stock opname*, dan konversi produksi Manufaktur (`Bahan Baku -> WIP -> Barang Jadi`).
- **Modul Kas/Bank & Beban Operasional**: Formulir UI pengeluaran beban harian (gaji, listrik, sewa, admin bank), mutasi transfer Kas ↔ Bank, pencatatan Prive/Modal tambahan via jurnal, dan rekonsiliasi bank.
- **Siklus Akhir Periode**: Formulir Jurnal Umum & Jurnal Penyesuaian (penyusutan aset tetap otomatis), Neraca Saldo 2 kolom, UI Tutup Buku Bulanan/Tahunan, Jurnal Penutup ke `3-1003 Laba Ditahan`, serta Laporan Arus Kas.

---

## 13. Rekomendasi Pengembangan

Rekomendasi berikut disusun berurutan berdasarkan tingkat kedaruratan agar integritas angka laporan keuangan diamankan terlebih dahulu sebelum menambah fitur baru:

### Prioritas 0 — Darurat Integritas Akuntansi, Neraca, & Keamanan Rahasia (Wajib Segera)

1. **Lindungi Keutuhan *Double-Entry* dari Penghapusan COA (`T-01`)**:
   - Ubah `prisma/schema.prisma:223` pada `JurnalDetail.coa` dari `onDelete: Cascade` menjadi **`onDelete: Restrict`** (default Prisma tanpa cascade), dan tambahkan kolom `is_active Boolean @default(true)` serta `is_system Boolean @default(false)` pada model `Coa`.
   - Pada `DELETE /api/coa` (`src/app/api/coa/route.ts:314-329`), cek `prisma.jurnalDetail.count({ where: { id_coa: target.id } })` dan blokir penghapusan akun yang sudah memiliki mutasi atau merupakan akun kunci sistem (`1-1001`, `1-1002`, `1-1007`, `1-1010`, `2-1001`, `3-1001`, `3-1003`, `4-1001`, `5-1001`); arahkan ke penonaktifan (`is_active: false`) dan catat ke `AuditTrail`.
2. **Perbaiki Rumus Neraca Lintas Bulan & Tanda Akun Kontra (`T-02`, `T-03`)**:
   - Pada `src/app/api/laporan/route.ts:152-194`:
     - Untuk kelompok **`Aset`** (arah normal kelompok = Debit): hitung setiap akun sebagai `nilaiBersih = a.saldo_normal === 'Debit' ? (a.saldo_awal + d - k) : -(a.saldo_awal + k - d)` sehingga `1-1006 Akumulasi Penyusutan` otomatis **mengurangi** `totalAset` (tampilkan dengan tanda kurung `(Rp ...)` di UI).
     - Untuk kelompok **`Ekuitas`** (arah normal kelompok = Kredit): hitung setiap akun sebagai `nilaiBersih = a.saldo_normal === 'Kredit' ? (a.saldo_awal + k - d) : -(a.saldo_awal + d - k)` sehingga `3-1002 Prive Pemilik` otomatis **mengurangi** modal. Terapkan aturan tanda yang sama pada halaman `/dashboard/coa` (`src/app/dashboard/coa/page.tsx:179-205, 288-290`) dan izinkan dropdown `saldo_normal` untuk akun kontra di modal COA.
     - Hitung **`labaDitahanSebelumPeriode`** dari seluruh mutasi `Posted` akun `Pendapatan - HPP - Beban` dengan `tanggal < dateStart`, lalu tampilkan di Ekuitas Neraca sebagai baris *"Akumulasi Laba/(Rugi) Periode Sebelumnya"* di samping *"Laba/(Rugi) Periode Berjalan"* (`dateStart..dateEnd`). Dengan demikian `Total Aset = Total Liabilitas + Total Ekuitas` dijamin **seimbang 100% pada filter bulan mana pun**!
3. **Pisahkan Perlakuan Pajak Pemungutan (`PPN`) vs Pemotongan (`PPh 23`) (`T-04`)**:
   - Tambahkan kolom `jenis_pajak String @default("PPN_MASUKAN")` (`'PPN_MASUKAN'` | `'PPH_POTONG'` | `'BEBAS'`) pada model `Pajak` (`prisma/schema.prisma:255`).
   - Di `computePurchaseTotals` dan `generatePurchaseJournalPreview` (`src/lib/purchase-engine.ts:72-101, 234-295`): untuk `PPN_MASUKAN`, tambahkan ke tagihan dan debit `1-1010`; untuk `PPH_POTONG` (`PPh 23`), **kurangi** kas/utang usaha yang dibayar ke vendor dan **kreditkan** nilai potongan pajak ke **`2-1003 Utang Pajak`**.
4. **Sempurnakan Jurnal Pembalik Pembelian & Ganti *Hard-Delete* POS dengan Void/Reversal (`T-07`, `T-08`)**:
   - Pada `PUT /api/jurnal-pembelian` (`action: 'reverse'`, `src/app/api/jurnal-pembelian/route.ts:92-183`): blokir jika `jurnal.jenis_jurnal === 'Pembalik'`, cek `PeriodeAkuntansi` tanggal hari ini berstatus `'Terbuka'`, tautkan `id_periode` ke periode hari ini, **kurangi kembali `Barang.stok`** (`decrement: item.kuantitas`), ubah `Transaksi.status_transaksi` menjadi `'Dibatalkan'` (dan bebaskan `nomor_faktur` untuk status `'Dibatalkan'` di `unique_invoice`), serta tambahkan `@unique` pada `Jurnal.jurnal_asal_id`.
   - Pada `DELETE /api/transaksi` (`src/app/api/transaksi/route.ts:319-406`): larang `tx.jurnal.delete` atas jurnal `Posted`; ubah menjadi aksi **Pembatalan (*Void*)** yang membentuk Jurnal Pembalik otomatis, mengecek periode terbuka, dan wajib mencatat `recordAuditTrail`.
5. **Tutup Celah Rahasia `JWT_SECRET` & `.gitignore` (`T-10`)**:
   - Di `src/lib/jwt.ts:5`, wajibkan `process.env.JWT_SECRET` minimal 32 karakter saat `process.env.NODE_ENV === 'production'` (*fail-fast* `throw new Error(...)` jika kosong) dan buat berkas `.env.example`.
   - Ubah `.gitignore:40` menjadi `/uploads/*` (dengan `!/uploads/.gitkeep` bila perlu) serta bersihkan file legacy `prisma/dev.db`, `prisma/schema.postgresql.sql` yang rusak, dan `src/components/DashboardNavbar.tsx`.

### Prioritas 1 — Penyempurnaan Siklus Akuntansi Inti & Konsistensi Operasional

1. **Integrasikan Kasir POS dengan Master `Barang`, Stok, HPP, & Akun `QRIS` (`T-05`, `T-11`)**:
   - Pada `/dashboard/kasir`, sediakan pilihan item dari katalog master `Barang` (untuk usaha `Dagang` & `Manufaktur`) di samping mode jasa bebas. Saat transaksi penjualan diposting di `POST /api/transaksi`, kurangi `Barang.stok` dan bentuk pasangan baris jurnal HPP secara atomik (`Debit 5-1001 HPP / Kredit 1-1007 atau 1-1009 Persediaan` menggunakan harga pokok rata-rata tertimbang/`harga_beli`).
   - Selaraskan pemetaan `metode_bayar === 'QRIS'` di `src/app/api/transaksi/route.ts:143` agar mendebit **`1-1002 Bank Operasional`** (atau akun khusus *Piutang Settlement QRIS*), sama seperti di `purchase-engine.ts:199`.
2. **Perbaiki Kebenaran Angka Dashboard, `seed.ts`, CALK, & Ongkir Lintas Usaha (`T-06`, `T-09`, `T-12`)**:
   - Di `src/app/dashboard/page.tsx:315-327, 543, 705`, filter KPI penjualan khusus `t.tipe === 'Penjualan' && t.status_transaksi === 'Diposting'` dan gunakan `new Date(t.tanggal)` (bukan `created_at`); kembalikan fitur unduh CSV bagi `Owner`; serta perbarui `prisma/seed.ts:105-119` agar transaksi contoh ikut membuat `Jurnal` `Posted` dan memanggil `ensureOrgMasterDefaults`.
   - Di `src/app/api/laporan/route.ts:206-213`, ganti `a.kode_akun.startsWith('1-100')` dengan daftar eksplisit `['1-1001', '1-1002'].includes(a.kode_akun)` (atau flag `is_kas_bank` pada COA).
   - Di `src/lib/purchase-engine.ts:153-175`, hormati `Barang.id_coa_persediaan` per baris barang, dan untuk `freightAcc` cari berdasarkan nama `'angkut'` terlebih dahulu (atau kode `5-1002` **hanya jika** nama akun mengandung `'angkut'`), fallback ke akun Persediaan/Beban Operasional agar tidak menyasar ke `BTKL` di Manufaktur.
3. **Lengkapi Modul Beban Operasional, Pelunasan Utang/Piutang, & Penutupan Periode (`T-13`, `T-15`)**:
   - Bangun halaman UI **Pengeluaran & Beban Operasional** (memilih akun `6-1001..6-1006`, bukti nota, kas/bank keluar), modul **Pelunasan Utang Usaha (`2-1001`)**, serta halaman **Manajemen Periode & Tutup Buku** yang memanggil `/api/master/periode`, menegakkan cek periode terbuka di seluruh endpoint mutasi, dan menghasilkan **Jurnal Penutup Akhir Tahun** ke `3-1003 Laba Ditahan`.
   - Selaraskan kebijakan RBAC `Manager` (terapkan *four-eyes principle* agar pembuat pembelian tidak bisa memvalidasi pengajuannya sendiri, atau batasi penghapusan COA hanya untuk `Owner`).

### Prioritas 2 — Pengerasan Presisi Moneter, Skalabilitas, & Pengujian Otomatis

1. **Migrasi Tipe `Float` ke `Decimal` (`NUMERIC(15, 2)`) & Riwayat Migrasi Prisma (`T-14`)**:
   - Ubah seluruh kolom uang di `prisma/schema.prisma` dari `Float` menjadi `Decimal @db.Decimal(15, 2)` (dan kuantitas `Decimal @db.Decimal(12, 3)`), gunakan `Prisma.Decimal` / `decimal.js` untuk aritmetika eksak bebas galat biner, serta inisialisasi folder `prisma/migrations/` menggunakan `prisma migrate`.
2. **Keamanan & Infrastruktur Produksi (`T-17`, `T-18`)**:
   - Ubah constraint `Pengguna.username` menjadi unik per-organisasi (`@@unique([id_organisasi, username])`) dengan menyertakan kode/slug usaha saat login (atau tambahkan login berbasis email), tambahkan *rate limiting* pada `/api/auth/login`, validasi DTO berbasis **`Zod`**, *security headers* di `next.config.mjs`, abstraksi penyimpanan dokumen ke Object Storage (S3 / Cloudflare R2 / Supabase Storage), serta bangun *unit & integration test suite* otomatis (**Vitest**) untuk menguji rumus Laba Rugi, Neraca lintas bulan, PPN/PPh 23, dan Jurnal Pembalik.

---

## 14. Glosarium

Tabel berikut menerjemahkan istilah akuntansi dan istilah teknis di proyek BukuKu.id ke dalam bahasa sehari-hari yang mudah dipahami oleh pemilik usaha non-akuntan:

| Istilah | Kategori | Penjelasan Bahasa Sehari-hari yang Akurat |
| :--- | :--- | :--- |
| **COA (*Chart of Accounts* / Daftar Akun)** | Akuntansi | Daftar "pos atau laci kategori" bernomor (mis. `1-1001 Kas Utama`, `4-1001 Penjualan`) untuk mengelompokkan setiap rupiah uang, harta, utang, modal, pendapatan, dan biaya usaha. |
| ***Double-Entry Bookkeeping* (Pembukuan Berpasangan)** | Akuntansi | Aturan emas akuntansi di mana setiap transaksi minimal menyentuh dua laci sekaligus dengan nilai seimbang: ada sumbernya dan ada tujuannya (**Total Debit wajib sama persis dengan Total Kredit**). |
| **Debit & Kredit** | Akuntansi | Bukan berarti "uang masuk" atau "utang kartu kredit", melainkan sekadar **sisi kiri (Debit)** dan **sisi kanan (Kredit)** pada buku jurnal. Harta & Biaya bertambah di sisi Debit, sedangkan Utang, Modal, & Pendapatan bertambah di sisi Kredit. |
| **Saldo Normal (`saldo_normal`)** | Akuntansi | Sisi alami tempat suatu akun bertambah nilainya (contoh: Kas bersaldo normal `Debit`, sehingga jika didebit uang kas bertambah; jika dikredit uang kas berkurang). |
| **Akun Kontra (*Contra Account*)** | Akuntansi | Akun pengurang yang diletakkan di dalam suatu kelompok tetapi memiliki arah saldo berlawanan untuk mengurangi nilai kelompoknya, misalnya `Akumulasi Penyusutan` (mengurangi nilai Peralatan) dan `Prive Pemilik` (mengurangi Modal). |
| **SAK EMKM** | Akuntansi | *Standar Akuntansi Keuangan Entitas Mikro, Kecil, dan Menengah* yang diterbitkan Ikatan Akuntan Indonesia (IAI)—aturan resmi penyusunan laporan keuangan UMKM yang mensyaratkan minimal Laba Rugi, Posisi Keuangan (Neraca), dan CALK. |
| **HPP (*Harga Pokok Penjualan*)** | Akuntansi | Modal langsung dari barang atau jasa yang terjual (misalnya harga beli beras yang laku terjual hari ini). Omzet penjualan dikurangi HPP menghasilkan **Laba Kotor**. |
| **PPN Masukan (`1-1010`)** | Pajak | Pajak Pertambahan Nilai (11%) yang kita bayar kepada pemasok saat membeli barang/jasa; bagi usaha PKP dicatat sebagai harta/uang muka pajak yang kelak bisa dikreditkan terhadap PPN penjualan. |
| **PPh Pasal 23 (`PPh 23`)** | Pajak | Pajak penghasilan (umumnya 2% atas jasa) yang wajib **dipotong** oleh pembeli jasa dari tagihan vendor, lalu disetorkan oleh pembeli ke kas negara atas nama vendor tersebut. |
| **Jurnal `Draft` vs Jurnal `Posted`** | Akuntansi | `Draft` berarti konsep catatan jurnal yang masih menunggu pengecekan akhir dan **belum** mengubah saldo buku besar/laporan; `Posted` berarti jurnal sudah sah dibukukan secara permanen ke Buku Besar. |
| **Jurnal Pembalik (*Reversing Entry*)** | Akuntansi | Cara resmi membatalkan jurnal yang sudah terlanjur `Posted` tanpa menghapus catatan aslinya, yaitu dengan membuat jurnal baru yang menukar posisi angka Debit dan Kredit sehingga efek saldonya kembali nol. |
| **Buku Besar (*General Ledger*)** | Akuntansi | Buku riwayat mutasi lengkap per satu akun (mirip mutasi rekening tabungan di buku bank: menampilkan saldo awal, uang masuk/keluar per tanggal, dan sisa saldo akhirnya). |
| **Laporan Laba Rugi (*Income Statement*)** | Akuntansi | Laporan "video kinerja" selama satu periode tertentu (mis. 1–31 Maret): menghitung `Pendapatan - HPP - Beban Operasional` untuk menjawab apakah usaha sedang **Untung (Laba)** atau **Rugi**. |
| **Laporan Posisi Keuangan (Neraca / *Balance Sheet*)** | Akuntansi | Laporan "foto potret kekayaan" pada satu titik tanggal akhir periode: sisi kiri menunjukkan total **Aset (Harta)** dan sisi kanan menunjukkan dari mana harta itu dibiayai (**Liabilitas/Utang + Ekuitas/Modal**). Keduanya wajib seimbang. |
| **CALK (*Catatan atas Laporan Keuangan*)** | Akuntansi | Penjelasan tertulis yang melengkapi angka Laba Rugi dan Neraca agar pembaca tahu profil usaha, aturan akuntansi yang dipakai, dan rincian pos penting. |
| **Periode Akuntansi & Jurnal Penutup** | Akuntansi | Pembagian kalender pembukuan per bulan/tahun. Saat periode "Ditutup" di akhir tahun, akun Pendapatan dan Beban seharusnya dinolkan lewat *Jurnal Penutup* dan selisih labanya dipindahkan ke `Laba Ditahan` agar tahun baru mulai dari nol. |
| **Multi-Tenant (`id_organisasi`)** | Teknis | Arsitektur satu aplikasi dan satu database yang dipakai bersama oleh banyak UMKM sekaligus, namun data tiap UMKM dikunci di "ruangan terpisah" menggunakan tanda pengenal `id_organisasi`. |
| **RBAC (*Role-Based Access Control*)** | Teknis | Pengaturan pembagian wewenang fitur berdasarkan jabatan pengguna di dalam aplikasi (`Owner`, `Manager`, atau `Staff`). |
| ***Soft-Delete*** | Teknis | Menonaktifkan data (mis. menandai karyawan `is_active = false` dan mengisi tanggal `deleted_at`) tanpa menghapus barisnya dari database agar riwayat faktur lama yang pernah ia buat tidak ikut rusak. |
| **Transaksi Atomik (`prisma.$transaction`)** | Teknis | Prinsip eksekusi database *"semua berhasil atau batal sama sekali"*: jika sistem gagal memperbarui saldo akun di langkah terakhir, maka pembuatan faktur dan jurnal di langkah awal otomatis dibatalkan agar data tidak setengah jadi. |
| **JWT & Cookie `HttpOnly`** | Teknis | "Kartu akses digital" bertanda tangan kriptografi yang disimpan di peramban setelah login; label `HttpOnly` membuat kartu tersebut tidak bisa dicuri oleh skrip berbahaya di halaman web. |
| ***Magic Bytes*** | Teknis | Beberapa byte kode rahasia paling depan di dalam isi biner suatu file (mis. `%PDF` untuk file PDF asli) yang diperiksa server untuk memastikan file unggahan benar-benar dokumen/foto asli, bukan virus yang menyamar. |

---

## 15. Pertanyaan untuk Pemilik Project

Karena sejumlah kebijakan bisnis dan perlakuan akuntansi tidak dapat dipastikan semata-mata dari kode sumber tanpa mengira-ngira niat bisnis aslinya, berikut adalah **12 pertanyaan strategis** yang perlu dikonfirmasi kepada Pemilik Proyek (*Product Owner* / *Stakeholder* BukuKu.id):

1. **Batas Wewenang Sebenarnya Peran Manajer (`Manager`)**:
   Di `README.md` dan halaman depan, Manajer tertulis hanya *view-only* (memantau laporan tanpa mengubah pengaturan), tetapi di kode aktual Manajer bisa menghapus COA, menyetujui pengajuannya sendiri, memposting/membalik jurnal, menutup periode, hingga menghapus transaksi kasir. Apakah Manajer memang diinginkan sebagai **"Kepala Akuntansi Eksekutif"** (seperti di kode saat ini, namun perlu ditambah larangan menyetujui inputannya sendiri), atau seharusnya benar-benar dibatasi *view-only*?
2. **Metode Pencatatan Persediaan & Perhitungan HPP saat Penjualan POS**:
   Untuk UMKM `Dagang` dan `Manufaktur`, apakah pencatatan persediaan ingin menggunakan **sistem perpetual** (setiap penjualan di Kasir POS wajib memilih master `Barang`, otomatis mengurangi stok, dan otomatis menjurnal HPP dengan metode *Rata-Rata Tertimbang / Moving Average* atau *FIFO*), ataukah menggunakan **sistem periodik** (kasir bebas mengetik item tanpa stok, lalu HPP dihitung lewat *stock opname* akhir bulan)?
3. **Perlakuan Penampungan Dana `QRIS` dan Biaya Potongan MDR (*Merchant Discount Rate*)**:
   Ketika pelanggan membayar lewat QRIS di Kasir POS, apakah uangnya ingin langsung diakui masuk ke `1-1002 Bank Operasional`, atau ditampung dulu ke akun khusus `Piutang Settlement QRIS` sampai dana cair ke rekening bank (mengingat penyedia QRIS biasanya mencairkan H+1 dan memotong biaya MDR 0,7%)?
4. **Status Perpajakan Target Pengguna UMKM (PKP vs Non-PKP)**:
   Sebagian besar UMKM skala mikro/kecil di Indonesia belum dikukuhkan sebagai Pengusaha Kena Pajak (Non-PKP), sehingga PPN pembelian 11% tidak bisa dikreditkan sebagai aset `1-1010 PPN Masukan` melainkan langsung melebur menambah harga pokok barang/beban. Apakah BukuKu.id ingin menyediakan pengaturan profil **"Status PKP / Non-PKP"** per organisasi, serta apakah pemotongan **PPh 23 (2%)** dan pemungutan **PPN Keluaran** di Kasir POS memang menjadi kebutuhan target pasar?
5. **Kebijakan Pembatalan / Koreksi Struk Kasir POS di Lapangan**:
   Jika kasir salah mengetik nominal penjualan yang sudah tersimpan, apakah kasir (`Staff`) boleh membatalkan (*void*) struknya sendiri, ataukah pembatalan penjualan wajib meminta persetujuan/PIN `Manager` atau `Owner` untuk mencegah kecurangan penggelapan uang tunai?
6. **Perlakuan Biaya Angkut Pembelian (`biaya_tambahan`) pada Usaha Jasa & Manufaktur**:
   Ketika terdapat ongkos kirim pada faktur pembelian, apakah kebijakan akuntansi BukuKu.id ingin membebankannya ke akun beban angkut tersendiri (perlu menambah akun `Biaya Angkut Pembelian` ke template `Manufaktur` dan `Jasa`), atau mengkapitalisasinya langsung menambah nilai perolehan `Persediaan` / `Perlengkapan` sesuai paragraf persediaan SAK EMKM?
7. **Kedalaman Siklus Produksi untuk Tenant `Manufaktur`**:
   Saat ini usaha `Manufaktur` baru berbeda pada daftar nama akun COA-nya saja. Apakah ke depan direncanakan fitur konversi produksi sederhana (pemakaian Bahan Baku `1-1007` + input BTKL/BOP menjadi Barang Jadi `1-1009`), ataukah konversi tersebut cukup dicatat melalui fitur **Jurnal Umum Manual**?
8. **Kebutuhan Penjualan Tempo (Piutang Usaha) & Pelunasan Utang Bertahap**:
   Mengingat pembelian sudah mendukung status `Belum Lunas` dan `Sebagian (DP)` beserta `tanggal_jatuh_tempo`, apakah tahap pengembangan berikutnya memprioritaskan menu **Pembayaran Utang ke Pemasok** (cicilan/pelunasan per nomor faktur) serta fitur **Penjualan Kredit/Piutang Pelanggan** di Kasir?
9. **Mekanisme Tutup Buku Bulanan & Tahunan**:
   Apakah penguncian `PeriodeAkuntansi` diinginkan bersifat *soft-close* (masih bisa dibuka kembali oleh `Owner` jika ada koreksi) atau *hard-close* permanen di akhir tahun fiskal yang otomatis membentuk Jurnal Penutup ke `3-1003 Laba Ditahan`?
10. **Aturan Login Multi-Organisasi (`username` Unik Global vs Per-Organisasi)**:
    Apakah satu orang (misalnya konsultan akuntansi atau pemilik yang punya 3 cabang usaha berbeda) direncanakan bisa memiliki akun di beberapa `Organisasi` sekaligus dengan email/username yang sama, ataukah setiap `Organisasi` tetap berdiri terpisah penuh?
11. **Target Infrastruktur Hosting & Penyimpanan File Bukti Dokumen**:
    Ke mana aplikasi ini akan di-*deploy* secara produksi (VPS tradisional dengan disk persisten, Docker container, atau platform *serverless* seperti Vercel)? Jawaban ini menentukan apakah folder lokal `uploads/` masih memadai atau wajib segera dipindahkan ke penyimpanan objek (*S3 / Supabase Storage / Cloudflare R2*).
12. **Standar Kelengkapan Laporan untuk Kebutuhan Pinjaman Bank / Pajak UMKM**:
    Selain 3 laporan wajib SAK EMKM yang sudah ada (Laba Rugi, Neraca, CALK), apakah pengguna BukuKu.id membutuhkan **Laporan Arus Kas** dan rekap **Omzet Bruto Bulanan untuk PPh Final UMKM 0,5% (PP 55/2022)**?
