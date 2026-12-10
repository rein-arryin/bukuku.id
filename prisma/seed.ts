import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { getCoaTemplateForBusinessType, DEFAULT_TAXES, DEFAULT_UNITS } from '../src/lib/coa-templates';

const prisma = new PrismaClient();

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function safeDateInCurrentYear(daysAgo: number): Date {
  const now = new Date();
  const yearStart = new Date(now.getFullYear(), 0, 1, 9, 0, 0, 0);
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, 10, 30, 0, 0);
  return target < yearStart ? yearStart : target;
}

function formatDateCompact(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

async function main() {
  console.log('🌱 Reset & seeding database BukuKu.id...');

  // 1. Bersihkan seluruh data lama sesuai urutan relasi foreign key
  await prisma.auditTrail.deleteMany();
  await prisma.validasiHistory.deleteMany();
  await prisma.dokumenTransaksi.deleteMany();
  await prisma.jurnalDetail.deleteMany();
  await prisma.jurnal.deleteMany();
  await prisma.transaksiDetail.deleteMany();
  await prisma.transaksi.deleteMany();
  await prisma.barang.deleteMany();
  await prisma.periodeAkuntansi.deleteMany();
  await prisma.satuan.deleteMany();
  await prisma.pajak.deleteMany();
  await prisma.kontak.deleteMany();
  await prisma.coa.deleteMany();
  await prisma.pengguna.deleteMany();
  await prisma.organisasi.deleteMany();

  const defaultPassword = await bcrypt.hash('password123', 10);

  // 2. Buat Organisasi Demo (Dagang) beserta 3 akun: Owner, Manager, Staff
  const org = await prisma.organisasi.create({
    data: {
      nama_usaha: 'UD Berkah Mandiri',
      jenis_usaha: 'Dagang',
      alamat: 'Jl. Sudirman No. 45, Jakarta Selatan',
      pengguna: {
        create: [
          {
            username: 'budi_owner',
            password: defaultPassword,
            nama_lengkap: 'Budi Santoso',
            role: 'Owner',
          },
          {
            username: 'citra_manager',
            password: defaultPassword,
            nama_lengkap: 'Citra Kirana',
            role: 'Manager',
          },
          {
            username: 'dani_staff',
            password: defaultPassword,
            nama_lengkap: 'Dani Ramadhan',
            role: 'Staff',
          },
        ],
      },
    },
    include: { pengguna: true },
  });

  const budi = org.pengguna.find((u) => u.username === 'budi_owner')!;
  const citra = org.pengguna.find((u) => u.username === 'citra_manager')!;
  const dani = org.pengguna.find((u) => u.username === 'dani_staff')!;

  // 3. Seed COA Template (Dagang)
  const coaTemplate = getCoaTemplateForBusinessType('Dagang');
  await prisma.coa.createMany({
    data: coaTemplate.map((c) => ({
      id_organisasi: org.id,
      kode_akun: c.kode_akun,
      nama_akun: c.nama_akun,
      kelompok_akun: c.kelompok_akun,
      saldo_normal: c.saldo_normal,
      saldo_awal: 0,
      saldo: 0,
    })),
  });

  const coaRecords = await prisma.coa.findMany({ where: { id_organisasi: org.id } });
  const coaByCode = new Map(coaRecords.map((c) => [c.kode_akun, c]));
  const getCoa = (kode: string) => {
    const found = coaByCode.get(kode);
    if (!found) throw new Error(`COA ${kode} tidak ditemukan.`);
    return found;
  };

  // 4. Seed Pajak & Satuan Default
  await prisma.pajak.createMany({
    data: DEFAULT_TAXES.map((t) => ({
      id_organisasi: org.id,
      nama_pajak: t.nama_pajak,
      tarif_persen: t.tarif_persen,
    })),
  });

  await prisma.satuan.createMany({
    data: DEFAULT_UNITS.map((u) => ({
      id_organisasi: org.id,
      nama_satuan: u.nama_satuan,
    })),
  });

  // 5. Seed 12 Periode Akuntansi untuk tahun berjalan (semua Terbuka)
  const currentYear = new Date().getFullYear();
  await prisma.periodeAkuntansi.createMany({
    data: Array.from({ length: 12 }, (_, idx) => {
      const monthNum = idx + 1;
      return {
        id_organisasi: org.id,
        nama_periode: `${MONTH_NAMES_ID[idx]} ${currentYear}`,
        bulan: monthNum,
        tahun: currentYear,
        tanggal_mulai: new Date(currentYear, idx, 1, 0, 0, 0, 0),
        tanggal_selesai: new Date(currentYear, idx + 1, 0, 23, 59, 59, 999),
        status: 'Terbuka',
      };
    }),
  });

  const periodRecords = await prisma.periodeAkuntansi.findMany({
    where: { id_organisasi: org.id, tahun: currentYear },
  });
  const periodByMonth = new Map(periodRecords.map((p) => [p.bulan, p]));
  const getPeriodForDate = (d: Date) => periodByMonth.get(d.getMonth() + 1) ?? null;

  // 6. Seed Kontak (Pemasok & Pelanggan)
  const pemasok1 = await prisma.kontak.create({
    data: {
      id_organisasi: org.id,
      tipe: 'Pemasok',
      nama: 'PT Distribusi Sembako Makmur',
      kontak: '021-5551234',
      alamat: 'Jl. Raya Bekasi KM 18, Jakarta Timur',
    },
  });

  const pemasok2 = await prisma.kontak.create({
    data: {
      id_organisasi: org.id,
      tipe: 'Pemasok',
      nama: 'CV Sumber Pangan Nusantara',
      kontak: '021-8890456',
      alamat: 'Kawasan Pergudangan Tangerang Blok C-4',
    },
  });

  const pelanggan1 = await prisma.kontak.create({
    data: {
      id_organisasi: org.id,
      tipe: 'Pelanggan',
      nama: 'Warung Bu Siti',
      kontak: '0812-3456-7890',
      alamat: 'Jl. Kemang Raya No. 14, Jakarta Selatan',
    },
  });

  const pelanggan2 = await prisma.kontak.create({
    data: {
      id_organisasi: org.id,
      tipe: 'Pelanggan',
      nama: 'Restoran Rasa Nusantara',
      kontak: '0813-9876-5432',
      alamat: 'Jl. Senopati No. 22, Jakarta Selatan',
    },
  });

  const pelanggan3 = await prisma.kontak.create({
    data: {
      id_organisasi: org.id,
      tipe: 'Pelanggan',
      nama: 'Toko Kelontong Maju',
      kontak: '0856-1122-3344',
      alamat: 'Jl. Fatmawati No. 88, Jakarta Selatan',
    },
  });

  // 7. Seed Master Barang (terhubung ke COA 1-1007 Persediaan Barang Dagang)
  const coaPersediaan = getCoa('1-1007');
  const barangDefs = [
    { kode_barang: 'BRG-001', nama_barang: 'Beras Premium 5kg', satuan: 'Paket', harga_beli: 68000 },
    { kode_barang: 'BRG-002', nama_barang: 'Minyak Goreng Kemasan 2L', satuan: 'Pcs', harga_beli: 34000 },
    { kode_barang: 'BRG-003', nama_barang: 'Gula Pasir Kristal 1kg', satuan: 'Kg', harga_beli: 16500 },
    { kode_barang: 'BRG-004', nama_barang: 'Air Mineral Dus 24x600ml', satuan: 'Box', harga_beli: 42000 },
    { kode_barang: 'BRG-005', nama_barang: 'Kopi Bubuk Robusta 500g', satuan: 'Pcs', harga_beli: 45000 },
  ];

  const barangByCode = new Map<
    string,
    { id: string; kode_barang: string; nama_barang: string; satuan: string; harga_beli: number }
  >();
  for (const item of barangDefs) {
    const created = await prisma.barang.create({
      data: {
        id_organisasi: org.id,
        kode_barang: item.kode_barang,
        nama_barang: item.nama_barang,
        satuan: item.satuan,
        harga_beli: item.harga_beli,
        stok: 0,
        is_active: true,
        id_coa_persediaan: coaPersediaan.id,
      },
    });
    barangByCode.set(created.kode_barang, created);
  }
  const getBarang = (kode: string) => {
    const found = barangByCode.get(kode);
    if (!found) throw new Error(`Barang ${kode} tidak ditemukan.`);
    return found;
  };

  // Helper: buat jurnal Posted + perbarui saldo COA sesuai saldo_normal
  async function postJournal(params: {
    nomor_jurnal: string;
    tanggal: Date;
    keterangan: string;
    jenis_jurnal: 'Umum' | 'Pembelian' | 'Penjualan';
    posted_by: string;
    id_transaksi?: string;
    aturan_jurnal?: string;
    lines: Array<{ kode_akun: string; debit: number; kredit: number; keterangan: string }>;
  }) {
    const totalDebit = Math.round(params.lines.reduce((s, l) => s + l.debit, 0) * 100) / 100;
    const totalKredit = Math.round(params.lines.reduce((s, l) => s + l.kredit, 0) * 100) / 100;
    if (Math.abs(totalDebit - totalKredit) >= 0.01) {
      throw new Error(`Jurnal ${params.nomor_jurnal} tidak seimbang: D=${totalDebit} vs K=${totalKredit}`);
    }

    const periode = getPeriodForDate(params.tanggal);
    const jurnal = await prisma.jurnal.create({
      data: {
        id_organisasi: org.id,
        id_transaksi: params.id_transaksi ?? null,
        id_periode: periode?.id ?? null,
        nomor_jurnal: params.nomor_jurnal,
        tanggal: params.tanggal,
        keterangan: params.keterangan,
        status: 'Posted',
        jenis_jurnal: params.jenis_jurnal,
        aturan_jurnal: params.aturan_jurnal ?? null,
        posted_by: params.posted_by,
        posted_at: params.tanggal,
        total_debit: totalDebit,
        total_kredit: totalKredit,
      },
    });

    await prisma.jurnalDetail.createMany({
      data: params.lines.map((line) => ({
        id_jurnal: jurnal.id,
        id_coa: getCoa(line.kode_akun).id,
        debit: line.debit,
        kredit: line.kredit,
        keterangan: line.keterangan,
      })),
    });

    for (const line of params.lines) {
      const acc = getCoa(line.kode_akun);
      const delta = acc.saldo_normal === 'Debit' ? line.debit - line.kredit : line.kredit - line.debit;
      await prisma.coa.update({
        where: { id: acc.id },
        data: { saldo: { increment: delta } },
      });
    }

    return jurnal;
  }

  // ------------------------------------------------------------------
  // A. SETORAN MODAL AWAL PEMILIK (oleh budi_owner)
  // ------------------------------------------------------------------
  const tglModal = safeDateInCurrentYear(35);
  const jrnModal = await postJournal({
    nomor_jurnal: `JRN-${formatDateCompact(tglModal)}-0001`,
    tanggal: tglModal,
    keterangan: 'Setoran Modal Awal Usaha UD Berkah Mandiri',
    jenis_jurnal: 'Umum',
    posted_by: budi.nama_lengkap,
    lines: [
      { kode_akun: '1-1001', debit: 25000000, kredit: 0, keterangan: 'Setoran modal awal ke Kas Utama' },
      { kode_akun: '1-1002', debit: 50000000, kredit: 0, keterangan: 'Setoran modal awal ke Bank Operasional' },
      { kode_akun: '3-1001', debit: 0, kredit: 75000000, keterangan: 'Modal Awal Pemilik (Budi Santoso)' },
    ],
  });

  await prisma.auditTrail.create({
    data: {
      id_organisasi: org.id,
      id_pengguna: budi.id,
      nama_pengguna: budi.nama_lengkap,
      role_pengguna: budi.role,
      aktivitas: 'Catat Modal Awal',
      objek: jrnModal.nomor_jurnal,
      id_jurnal: jrnModal.id,
      keterangan: 'Setoran modal awal usaha sebesar Rp 75.000.000 (Kas Rp 25.000.000 & Bank Rp 50.000.000).',
      created_at: tglModal,
    },
  });

  // ------------------------------------------------------------------
  // B. PEMBELIAN STOK BARANG (Diposting — menambah stok & saldo Persediaan)
  // ------------------------------------------------------------------
  async function createPostedPurchase(params: {
    nomor_transaksi: string;
    nomor_faktur: string;
    tanggal: Date;
    pemasok: { id: string; nama: string };
    creator: typeof budi;
    validator: typeof budi;
    poster: typeof budi;
    metode_bayar: 'Transfer Bank' | 'Tunai' | 'Kredit';
    jenis_pembelian: 'Tunai' | 'Kredit';
    status_pembayaran: 'Lunas' | 'Belum Lunas';
    deskripsi: string;
    items: Array<{ kode_barang: string; kuantitas: number }>;
  }) {
    const detailed = params.items.map((row) => {
      const b = getBarang(row.kode_barang);
      const sub = Math.round(row.kuantitas * b.harga_beli * 100) / 100;
      return {
        id_barang: b.id,
        kode_barang: b.kode_barang,
        deskripsi_item: b.nama_barang,
        satuan: b.satuan,
        kuantitas: row.kuantitas,
        harga_satuan: b.harga_beli,
        diskon: 0,
        tarif_pajak: 0,
        pajak: 0,
        subtotal: sub,
      };
    });
    const total = detailed.reduce((s, d) => s + d.subtotal, 0);
    const totalBayar = params.status_pembayaran === 'Lunas' ? total : 0;

    const trx = await prisma.transaksi.create({
      data: {
        id_organisasi: org.id,
        id_pengguna: params.creator.id,
        id_kontak: params.pemasok.id,
        nomor_transaksi: params.nomor_transaksi,
        nomor_faktur: params.nomor_faktur,
        tanggal: params.tanggal,
        tanggal_jatuh_tempo:
          params.jenis_pembelian === 'Kredit'
            ? new Date(params.tanggal.getTime() + 30 * 24 * 60 * 60 * 1000)
            : null,
        tipe: 'Pembelian',
        deskripsi: params.deskripsi,
        pelanggan: params.pemasok.nama,
        metode_bayar: params.metode_bayar,
        status_pembayaran: params.status_pembayaran,
        jenis_pembelian: params.jenis_pembelian,
        subtotal_sebelum_diskon: total,
        total_diskon: 0,
        total_pajak: 0,
        biaya_tambahan: 0,
        total_bayar: totalBayar,
        total,
        status_transaksi: 'Diposting',
        tanggal_pengajuan: params.tanggal,
        id_validator: params.validator.id,
        tanggal_validasi: params.tanggal,
        catatan_validasi: 'Faktur & kelengkapan stok sesuai, disetujui untuk posting.',
        id_poster: params.poster.id,
        tanggal_posting: params.tanggal,
      },
    });

    await prisma.transaksiDetail.createMany({
      data: detailed.map((d) => ({ ...d, id_transaksi: trx.id })),
    });

    // Tambah stok master Barang
    for (const d of detailed) {
      await prisma.barang.update({
        where: { id: d.id_barang },
        data: { stok: { increment: d.kuantitas } },
      });
    }

    const creditCode =
      params.jenis_pembelian === 'Kredit'
        ? '2-1001'
        : params.metode_bayar === 'Transfer Bank'
        ? '1-1002'
        : '1-1001';

    const nomorJurnal = `JRN-PB-${formatDateCompact(params.tanggal)}-${params.nomor_transaksi.slice(-3)}`;
    const jrn = await postJournal({
      nomor_jurnal: nomorJurnal,
      tanggal: params.tanggal,
      keterangan: `Pembelian [${params.nomor_transaksi}]: ${params.deskripsi}`,
      jenis_jurnal: 'Pembelian',
      posted_by: params.poster.nama_lengkap,
      id_transaksi: trx.id,
      aturan_jurnal:
        params.jenis_pembelian === 'Kredit'
          ? 'Pembelian Kredit: Debit Persediaan Barang Dagang, Kredit Utang Usaha'
          : 'Pembelian Tunai/Bank: Debit Persediaan Barang Dagang, Kredit Kas/Bank',
      lines: [
        {
          kode_akun: '1-1007',
          debit: total,
          kredit: 0,
          keterangan: `Persediaan masuk (${params.nomor_faktur})`,
        },
        {
          kode_akun: creditCode,
          debit: 0,
          kredit: total,
          keterangan:
            params.jenis_pembelian === 'Kredit'
              ? `Utang Usaha ke ${params.pemasok.nama}`
              : `Pembayaran ${params.metode_bayar} ke ${params.pemasok.nama}`,
        },
      ],
    });

    await prisma.validasiHistory.createMany({
      data: [
        {
          id_organisasi: org.id,
          id_transaksi: trx.id,
          id_pengguna: params.creator.id,
          nama_pengguna: params.creator.nama_lengkap,
          role_pengguna: params.creator.role,
          tindakan: 'Diajukan',
          catatan: `Pengajuan pembelian ${params.nomor_faktur} dari ${params.pemasok.nama}.`,
          created_at: params.tanggal,
        },
        {
          id_organisasi: org.id,
          id_transaksi: trx.id,
          id_pengguna: params.validator.id,
          nama_pengguna: params.validator.nama_lengkap,
          role_pengguna: params.validator.role,
          tindakan: 'Disetujui',
          catatan: 'Semua pemeriksaan valid, jurnal pembelian dibuat.',
          created_at: params.tanggal,
        },
        {
          id_organisasi: org.id,
          id_transaksi: trx.id,
          id_pengguna: params.poster.id,
          nama_pengguna: params.poster.nama_lengkap,
          role_pengguna: params.poster.role,
          tindakan: 'Diposting',
          catatan: `Jurnal ${jrn.nomor_jurnal} diposting ke Buku Besar & menambah stok persediaan.`,
          created_at: params.tanggal,
        },
      ],
    });

    await prisma.auditTrail.create({
      data: {
        id_organisasi: org.id,
        id_pengguna: params.poster.id,
        nama_pengguna: params.poster.nama_lengkap,
        role_pengguna: params.poster.role,
        aktivitas: 'Posting Jurnal Pembelian',
        objek: jrn.nomor_jurnal,
        id_transaksi: trx.id,
        id_jurnal: jrn.id,
        keterangan: `Posting pembelian ${params.nomor_transaksi} sebesar Rp ${total.toLocaleString('id-ID')} ke Buku Besar & stok barang.`,
        created_at: params.tanggal,
      },
    });
  }

  const tglPb1 = safeDateInCurrentYear(30);
  await createPostedPurchase({
    nomor_transaksi: `PB-${formatDateCompact(tglPb1)}-001`,
    nomor_faktur: 'INV-SM-2026-001',
    tanggal: tglPb1,
    pemasok: pemasok1,
    creator: citra,
    validator: budi,
    poster: budi,
    metode_bayar: 'Transfer Bank',
    jenis_pembelian: 'Tunai',
    status_pembayaran: 'Lunas',
    deskripsi: 'Restok Awal Beras, Minyak Goreng & Gula Pasir',
    items: [
      { kode_barang: 'BRG-001', kuantitas: 60 },
      { kode_barang: 'BRG-002', kuantitas: 80 },
      { kode_barang: 'BRG-003', kuantitas: 100 },
    ],
  });

  const tglPb2 = safeDateInCurrentYear(28);
  await createPostedPurchase({
    nomor_transaksi: `PB-${formatDateCompact(tglPb2)}-002`,
    nomor_faktur: 'INV-SPN-2026-014',
    tanggal: tglPb2,
    pemasok: pemasok2,
    creator: dani,
    validator: citra,
    poster: citra,
    metode_bayar: 'Kredit',
    jenis_pembelian: 'Kredit',
    status_pembayaran: 'Belum Lunas',
    deskripsi: 'Pembelian Kredit Air Mineral & Kopi Bubuk Robusta',
    items: [
      { kode_barang: 'BRG-004', kuantitas: 50 },
      { kode_barang: 'BRG-005', kuantitas: 40 },
    ],
  });

  // Pembelian dalam proses workflow (1 Menunggu Validasi dari Dani, 1 Draft dari Citra)
  const tglPbPending = safeDateInCurrentYear(1);
  const brgKopi = getBarang('BRG-005');
  const pbPendingTotal = 20 * brgKopi.harga_beli;
  const pbPending = await prisma.transaksi.create({
    data: {
      id_organisasi: org.id,
      id_pengguna: dani.id,
      id_kontak: pemasok2.id,
      nomor_transaksi: `PB-${formatDateCompact(tglPbPending)}-003`,
      nomor_faktur: 'INV-SPN-2026-089',
      tanggal: tglPbPending,
      tipe: 'Pembelian',
      deskripsi: 'Restok Kopi Bubuk Robusta 500g (20 Pcs)',
      pelanggan: pemasok2.nama,
      metode_bayar: 'Tunai',
      status_pembayaran: 'Lunas',
      jenis_pembelian: 'Tunai',
      subtotal_sebelum_diskon: pbPendingTotal,
      total_diskon: 0,
      total_pajak: 0,
      biaya_tambahan: 0,
      total_bayar: pbPendingTotal,
      total: pbPendingTotal,
      status_transaksi: 'Menunggu Validasi',
      tanggal_pengajuan: tglPbPending,
    },
  });
  await prisma.transaksiDetail.create({
    data: {
      id_transaksi: pbPending.id,
      id_barang: brgKopi.id,
      kode_barang: brgKopi.kode_barang,
      deskripsi_item: brgKopi.nama_barang,
      satuan: brgKopi.satuan,
      kuantitas: 20,
      harga_satuan: brgKopi.harga_beli,
      subtotal: pbPendingTotal,
    },
  });
  await prisma.validasiHistory.create({
    data: {
      id_organisasi: org.id,
      id_transaksi: pbPending.id,
      id_pengguna: dani.id,
      nama_pengguna: dani.nama_lengkap,
      role_pengguna: dani.role,
      tindakan: 'Diajukan',
      catatan: 'Diajukan untuk validasi Manager/Owner.',
      created_at: tglPbPending,
    },
  });

  const tglPbDraft = safeDateInCurrentYear(0);
  const brgBeras = getBarang('BRG-001');
  const pbDraftTotal = 15 * brgBeras.harga_beli;
  const pbDraft = await prisma.transaksi.create({
    data: {
      id_organisasi: org.id,
      id_pengguna: citra.id,
      id_kontak: pemasok1.id,
      nomor_transaksi: `PB-${formatDateCompact(tglPbDraft)}-004`,
      nomor_faktur: 'INV-SM-2026-102',
      tanggal: tglPbDraft,
      tipe: 'Pembelian',
      deskripsi: 'Rencana Restok Beras Premium 5kg (15 Paket)',
      pelanggan: pemasok1.nama,
      metode_bayar: 'Transfer Bank',
      status_pembayaran: 'Lunas',
      jenis_pembelian: 'Tunai',
      subtotal_sebelum_diskon: pbDraftTotal,
      total_diskon: 0,
      total_pajak: 0,
      biaya_tambahan: 0,
      total_bayar: pbDraftTotal,
      total: pbDraftTotal,
      status_transaksi: 'Draft',
    },
  });
  await prisma.transaksiDetail.create({
    data: {
      id_transaksi: pbDraft.id,
      id_barang: brgBeras.id,
      kode_barang: brgBeras.kode_barang,
      deskripsi_item: brgBeras.nama_barang,
      satuan: brgBeras.satuan,
      kuantitas: 15,
      harga_satuan: brgBeras.harga_beli,
      subtotal: pbDraftTotal,
    },
  });

  // ------------------------------------------------------------------
  // C. PENJUALAN KASIR (Diposting — terhubung Master Barang, HPP & Stok otomatis)
  // ------------------------------------------------------------------
  async function createPostedSale(params: {
    nomor_transaksi: string;
    tanggal: Date;
    kasir: typeof dani;
    pelanggan?: { id: string; nama: string } | null;
    namaPelanggan?: string;
    metode_bayar: 'Tunai' | 'QRIS' | 'Transfer Bank';
    items: Array<{ kode_barang: string; kuantitas: number; harga_jual: number }>;
  }) {
    const detailed = params.items.map((row) => {
      const b = getBarang(row.kode_barang);
      const subtotal = Math.round(row.kuantitas * row.harga_jual * 100) / 100;
      const hpp = Math.round(row.kuantitas * b.harga_beli * 100) / 100;
      return {
        id_barang: b.id,
        kode_barang: b.kode_barang,
        deskripsi_item: b.nama_barang,
        satuan: b.satuan,
        kuantitas: row.kuantitas,
        harga_satuan: row.harga_jual,
        subtotal,
        hpp,
      };
    });

    const totalJual = detailed.reduce((s, d) => s + d.subtotal, 0);
    const totalHpp = detailed.reduce((s, d) => s + d.hpp, 0);
    const mainDesc =
      detailed.length === 1
        ? detailed[0].deskripsi_item
        : `${detailed[0].deskripsi_item} (+${detailed.length - 1} item lainnya)`;
    const customerName = params.pelanggan?.nama || params.namaPelanggan || 'Pelanggan Umum';

    const trx = await prisma.transaksi.create({
      data: {
        id_organisasi: org.id,
        id_pengguna: params.kasir.id,
        id_kontak: params.pelanggan?.id ?? null,
        nomor_transaksi: params.nomor_transaksi,
        tanggal: params.tanggal,
        tipe: 'Penjualan',
        deskripsi: mainDesc,
        pelanggan: customerName,
        metode_bayar: params.metode_bayar,
        status_pembayaran: 'Lunas',
        total_bayar: totalJual,
        total: totalJual,
        status_transaksi: 'Diposting',
        id_poster: params.kasir.id,
        tanggal_posting: params.tanggal,
      },
    });

    await prisma.transaksiDetail.createMany({
      data: detailed.map((d) => ({
        id_transaksi: trx.id,
        id_barang: d.id_barang,
        kode_barang: d.kode_barang,
        deskripsi_item: d.deskripsi_item,
        satuan: d.satuan,
        kuantitas: d.kuantitas,
        harga_satuan: d.harga_satuan,
        subtotal: d.subtotal,
      })),
    });

    // Kurangi stok master Barang
    for (const d of detailed) {
      await prisma.barang.update({
        where: { id: d.id_barang },
        data: { stok: { decrement: d.kuantitas } },
      });
    }

    const kasBankCode = params.metode_bayar === 'Transfer Bank' ? '1-1002' : '1-1001';
    const nomorJurnal = `JRN-PJ-${formatDateCompact(params.tanggal)}-${params.nomor_transaksi.slice(-3)}`;

    const jrn = await postJournal({
      nomor_jurnal: nomorJurnal,
      tanggal: params.tanggal,
      keterangan: `Penjualan [${params.nomor_transaksi}]: ${mainDesc}`,
      jenis_jurnal: 'Penjualan',
      posted_by: params.kasir.nama_lengkap,
      id_transaksi: trx.id,
      lines: [
        {
          kode_akun: kasBankCode,
          debit: totalJual,
          kredit: 0,
          keterangan: `Penjualan (${params.metode_bayar})`,
        },
        {
          kode_akun: '4-1001',
          debit: 0,
          kredit: totalJual,
          keterangan: `Penjualan: ${mainDesc}`,
        },
        {
          kode_akun: '5-1001',
          debit: totalHpp,
          kredit: 0,
          keterangan: `HPP Penjualan (${params.nomor_transaksi})`,
        },
        {
          kode_akun: '1-1007',
          debit: 0,
          kredit: totalHpp,
          keterangan: `Pengurangan Persediaan (${params.nomor_transaksi})`,
        },
      ],
    });

    await prisma.auditTrail.create({
      data: {
        id_organisasi: org.id,
        id_pengguna: params.kasir.id,
        nama_pengguna: params.kasir.nama_lengkap,
        role_pengguna: params.kasir.role,
        aktivitas: 'Catat Penjualan',
        objek: params.nomor_transaksi,
        id_transaksi: trx.id,
        id_jurnal: jrn.id,
        keterangan: `Penjualan sebesar Rp ${totalJual.toLocaleString('id-ID')} (HPP Rp ${totalHpp.toLocaleString('id-ID')}) dicatat & diposting ke jurnal ${jrn.nomor_jurnal}.`,
        created_at: params.tanggal,
      },
    });
  }

  const tglJual1 = safeDateInCurrentYear(25);
  await createPostedSale({
    nomor_transaksi: `TRX-${formatDateCompact(tglJual1)}-101`,
    tanggal: tglJual1,
    kasir: dani,
    pelanggan: pelanggan1,
    metode_bayar: 'Transfer Bank',
    items: [
      { kode_barang: 'BRG-001', kuantitas: 15, harga_jual: 82000 },
      { kode_barang: 'BRG-002', kuantitas: 20, harga_jual: 42000 },
    ],
  });

  const tglJual2 = safeDateInCurrentYear(10);
  await createPostedSale({
    nomor_transaksi: `TRX-${formatDateCompact(tglJual2)}-102`,
    tanggal: tglJual2,
    kasir: dani,
    pelanggan: pelanggan2,
    metode_bayar: 'QRIS',
    items: [
      { kode_barang: 'BRG-003', kuantitas: 30, harga_jual: 21000 },
      { kode_barang: 'BRG-004', kuantitas: 15, harga_jual: 54000 },
    ],
  });

  const tglJual3 = safeDateInCurrentYear(5);
  await createPostedSale({
    nomor_transaksi: `TRX-${formatDateCompact(tglJual3)}-103`,
    tanggal: tglJual3,
    kasir: citra,
    pelanggan: pelanggan3,
    metode_bayar: 'Transfer Bank',
    items: [
      { kode_barang: 'BRG-001', kuantitas: 12, harga_jual: 82000 },
      { kode_barang: 'BRG-005', kuantitas: 10, harga_jual: 60000 },
    ],
  });

  const tglJual4 = safeDateInCurrentYear(1);
  await createPostedSale({
    nomor_transaksi: `TRX-${formatDateCompact(tglJual4)}-104`,
    tanggal: tglJual4,
    kasir: dani,
    pelanggan: pelanggan1,
    metode_bayar: 'Tunai',
    items: [
      { kode_barang: 'BRG-002', kuantitas: 15, harga_jual: 42000 },
      { kode_barang: 'BRG-003', kuantitas: 20, harga_jual: 21000 },
    ],
  });

  const tglJual5 = safeDateInCurrentYear(0);
  await createPostedSale({
    nomor_transaksi: `TRX-${formatDateCompact(tglJual5)}-105`,
    tanggal: tglJual5,
    kasir: dani,
    namaPelanggan: 'Ibu Rahmawati',
    metode_bayar: 'Tunai',
    items: [
      { kode_barang: 'BRG-001', kuantitas: 5, harga_jual: 85000 },
      { kode_barang: 'BRG-004', kuantitas: 6, harga_jual: 55000 },
    ],
  });

  const tglJual6 = safeDateInCurrentYear(0);
  await createPostedSale({
    nomor_transaksi: `TRX-${formatDateCompact(tglJual6)}-106`,
    tanggal: tglJual6,
    kasir: budi,
    pelanggan: pelanggan2,
    metode_bayar: 'QRIS',
    items: [
      { kode_barang: 'BRG-005', kuantitas: 8, harga_jual: 62000 },
      { kode_barang: 'BRG-002', kuantitas: 10, harga_jual: 42500 },
    ],
  });

  // ------------------------------------------------------------------
  // D. BEBAN OPERASIONAL (Diposting — oleh citra_manager & budi_owner)
  // ------------------------------------------------------------------
  async function createPostedExpense(params: {
    nomor_transaksi: string;
    tanggal: Date;
    actor: typeof citra;
    kode_beban: string;
    deskripsi: string;
    penerima: string;
    metode_bayar: 'Tunai' | 'Transfer Bank';
    total: number;
  }) {
    const trx = await prisma.transaksi.create({
      data: {
        id_organisasi: org.id,
        id_pengguna: params.actor.id,
        nomor_transaksi: params.nomor_transaksi,
        tanggal: params.tanggal,
        tipe: 'Beban',
        deskripsi: params.deskripsi,
        pelanggan: params.penerima,
        metode_bayar: params.metode_bayar,
        status_pembayaran: 'Lunas',
        total_bayar: params.total,
        total: params.total,
        status_transaksi: 'Diposting',
        id_poster: params.actor.id,
        tanggal_posting: params.tanggal,
      },
    });

    const kasBankCode = params.metode_bayar === 'Transfer Bank' ? '1-1002' : '1-1001';
    const nomorJurnal = `JRN-BB-${formatDateCompact(params.tanggal)}-${params.nomor_transaksi.slice(-3)}`;

    const jrn = await postJournal({
      nomor_jurnal: nomorJurnal,
      tanggal: params.tanggal,
      keterangan: `Beban [${params.nomor_transaksi}]: ${params.deskripsi}`,
      jenis_jurnal: 'Umum',
      posted_by: params.actor.nama_lengkap,
      id_transaksi: trx.id,
      lines: [
        {
          kode_akun: params.kode_beban,
          debit: params.total,
          kredit: 0,
          keterangan: params.deskripsi,
        },
        {
          kode_akun: kasBankCode,
          debit: 0,
          kredit: params.total,
          keterangan: `Pembayaran ${params.metode_bayar} — ${params.penerima}`,
        },
      ],
    });

    await prisma.auditTrail.create({
      data: {
        id_organisasi: org.id,
        id_pengguna: params.actor.id,
        nama_pengguna: params.actor.nama_lengkap,
        role_pengguna: params.actor.role,
        aktivitas: 'Catat Beban',
        objek: params.nomor_transaksi,
        id_transaksi: trx.id,
        id_jurnal: jrn.id,
        keterangan: `Beban operasional "${params.deskripsi}" sebesar Rp ${params.total.toLocaleString('id-ID')} dicatat & diposting ke jurnal ${jrn.nomor_jurnal}.`,
        created_at: params.tanggal,
      },
    });
  }

  const tglBeban1 = safeDateInCurrentYear(7);
  await createPostedExpense({
    nomor_transaksi: `BB-${formatDateCompact(tglBeban1)}-201`,
    tanggal: tglBeban1,
    actor: citra,
    kode_beban: '6-1003',
    deskripsi: 'Pembayaran Listrik, Air & Internet Toko',
    penerima: 'PLN & IndiHome',
    metode_bayar: 'Tunai',
    total: 350000,
  });

  const tglBeban2 = safeDateInCurrentYear(3);
  await createPostedExpense({
    nomor_transaksi: `BB-${formatDateCompact(tglBeban2)}-202`,
    tanggal: tglBeban2,
    actor: budi,
    kode_beban: '6-1002',
    deskripsi: 'Biaya Sewa Ruko & Gudang Bulanan (Cicilan)',
    penerima: 'Pengelola Ruko Sudirman',
    metode_bayar: 'Transfer Bank',
    total: 600000,
  });

  const tglBeban3 = safeDateInCurrentYear(1);
  await createPostedExpense({
    nomor_transaksi: `BB-${formatDateCompact(tglBeban3)}-203`,
    tanggal: tglBeban3,
    actor: citra,
    kode_beban: '6-1004',
    deskripsi: 'Biaya Promosi & Banner Diskon Akhir Bulan',
    penerima: 'Percetakan Cepat Jakarta',
    metode_bayar: 'Tunai',
    total: 250000,
  });

  console.log('✅ Reset & Seed selesai!');
  console.log(`- Organisasi : ${org.nama_usaha} (${org.jenis_usaha})`);
  console.log('- Akun Demo  : budi_owner (Owner), citra_manager (Manager), dani_staff (Staff) — password: password123');
}

main()
  .catch((e) => {
    console.error('❌ Error seeding database:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
