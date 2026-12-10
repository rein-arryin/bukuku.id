import { prisma } from './prisma';
import { JenisUsaha } from './types';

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

const DEFAULT_ITEMS_BY_TYPE: Record<
  JenisUsaha,
  Array<{ kode_barang: string; nama_barang: string; satuan: string; harga_beli: number }>
> = {
  Dagang: [
    { kode_barang: 'BRG-001', nama_barang: 'Beras Premium 5kg', satuan: 'Paket', harga_beli: 68000 },
    { kode_barang: 'BRG-002', nama_barang: 'Minyak Goreng Kemasan 2L', satuan: 'Pcs', harga_beli: 34000 },
    { kode_barang: 'BRG-003', nama_barang: 'Gula Pasir Kristal 1kg', satuan: 'Kg', harga_beli: 16500 },
    { kode_barang: 'BRG-004', nama_barang: 'Air Mineral Dus 24x600ml', satuan: 'Box', harga_beli: 42000 },
  ],
  Manufaktur: [
    { kode_barang: 'BHN-001', nama_barang: 'Singkong Segar Kualitas A', satuan: 'Kg', harga_beli: 4500 },
    { kode_barang: 'BHN-002', nama_barang: 'Minyak Goreng Industri 18L', satuan: 'Unit', harga_beli: 295000 },
    { kode_barang: 'BHN-003', nama_barang: 'Kemasan Standing Pouch 250g', satuan: 'Box', harga_beli: 120000 },
    { kode_barang: 'BHN-004', nama_barang: 'Bumbu Tabur Balado Spesial', satuan: 'Kg', harga_beli: 65000 },
  ],
  Jasa: [
    { kode_barang: 'PRL-001', nama_barang: 'Lisensi Cloud Server Bulanan', satuan: 'Bulan', harga_beli: 350000 },
    { kode_barang: 'PRL-002', nama_barang: 'Kertas HVS A4 80gsm (1 Rim)', satuan: 'Box', harga_beli: 52000 },
    { kode_barang: 'PRL-003', nama_barang: 'Tinta Printer Original Set', satuan: 'Paket', harga_beli: 280000 },
    { kode_barang: 'PRL-004', nama_barang: 'Perangkat Router & Kabel LAN', satuan: 'Unit', harga_beli: 450000 },
  ],
};

/**
 * Ensures an organization has essential COA accounts, open accounting periods,
 * active sample goods (Barang), and an active default supplier (Pemasok) if empty.
 * Completely idempotent and safe for existing databases.
 */
export async function ensureOrgMasterDefaults(id_organisasi: string, jenis_usaha: JenisUsaha) {
  // 1. Ensure PPN Masukan (1-1010) and Persediaan/Potongan Pembelian exist
  const existingCoa = await prisma.coa.findMany({
    where: { id_organisasi },
    select: { id: true, kode_akun: true },
  });
  const coaCodes = new Set(existingCoa.map((c) => c.kode_akun));

  const missingAccounts: Array<{
    id_organisasi: string;
    kode_akun: string;
    nama_akun: string;
    kelompok_akun: string;
    saldo_normal: string;
    saldo_awal: number;
    saldo: number;
  }> = [];

  if (!coaCodes.has('1-1010')) {
    missingAccounts.push({
      id_organisasi,
      kode_akun: '1-1010',
      nama_akun: 'PPN Masukan / Pajak Dibayar Dimuka',
      kelompok_akun: 'Aset',
      saldo_normal: 'Debit',
      saldo_awal: 0,
      saldo: 0,
    });
  }

  if (!coaCodes.has('1-1007') && jenis_usaha === 'Dagang') {
    missingAccounts.push({
      id_organisasi,
      kode_akun: '1-1007',
      nama_akun: 'Persediaan Barang Dagang',
      kelompok_akun: 'Aset',
      saldo_normal: 'Debit',
      saldo_awal: 0,
      saldo: 0,
    });
  }

  if (!coaCodes.has('2-1001')) {
    missingAccounts.push({
      id_organisasi,
      kode_akun: '2-1001',
      nama_akun: 'Utang Usaha',
      kelompok_akun: 'Liabilitas',
      saldo_normal: 'Kredit',
      saldo_awal: 0,
      saldo: 0,
    });
  }

  if (!coaCodes.has('2-1003')) {
    missingAccounts.push({
      id_organisasi,
      kode_akun: '2-1003',
      nama_akun: 'Utang Pajak (PPh 23)',
      kelompok_akun: 'Liabilitas',
      saldo_normal: 'Kredit',
      saldo_awal: 0,
      saldo: 0,
    });
  }

  if (missingAccounts.length > 0) {
    await prisma.coa.createMany({
      data: missingAccounts,
      skipDuplicates: true,
    });
  }

  // 2. Ensure accounting periods for current year (including current month) exist and are Terbuka
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const existingPeriodCount = await prisma.periodeAkuntansi.count({
    where: { id_organisasi, tahun: currentYear },
  });

  if (existingPeriodCount === 0) {
    const periods = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const start = new Date(currentYear, idx, 1, 0, 0, 0, 0);
      const end = new Date(currentYear, idx + 1, 0, 23, 59, 59, 999);
      return {
        id_organisasi,
        nama_periode: `${MONTH_NAMES_ID[idx]} ${currentYear}`,
        bulan: m,
        tahun: currentYear,
        tanggal_mulai: start,
        tanggal_selesai: end,
        status: 'Terbuka',
      };
    });
    await prisma.periodeAkuntansi.createMany({
      data: periods,
      skipDuplicates: true,
    });
  } else {
    // Ensure current month exists
    const currentPeriod = await prisma.periodeAkuntansi.findUnique({
      where: {
        id_organisasi_bulan_tahun: {
          id_organisasi,
          bulan: currentMonth,
          tahun: currentYear,
        },
      },
    });
    if (!currentPeriod) {
      await prisma.periodeAkuntansi.create({
        data: {
          id_organisasi,
          nama_periode: `${MONTH_NAMES_ID[currentMonth - 1]} ${currentYear}`,
          bulan: currentMonth,
          tahun: currentYear,
          tanggal_mulai: new Date(currentYear, currentMonth - 1, 1, 0, 0, 0, 0),
          tanggal_selesai: new Date(currentYear, currentMonth, 0, 23, 59, 59, 999),
          status: 'Terbuka',
        },
      });
    }
  }

  // 3. Ensure default Barang master data exists if empty
  const barangCount = await prisma.barang.count({ where: { id_organisasi } });
  if (barangCount === 0) {
    const invAccount = await prisma.coa.findFirst({
      where: {
        id_organisasi,
        kode_akun: { in: ['1-1007', '1-1004'] },
      },
      orderBy: { kode_akun: 'desc' },
    });

    const items = DEFAULT_ITEMS_BY_TYPE[jenis_usaha] || DEFAULT_ITEMS_BY_TYPE.Dagang;
    await prisma.barang.createMany({
      data: items.map((item) => ({
        id_organisasi,
        kode_barang: item.kode_barang,
        nama_barang: item.nama_barang,
        satuan: item.satuan,
        harga_beli: item.harga_beli,
        stok: 0,
        is_active: true,
        id_coa_persediaan: invAccount?.id ?? null,
      })),
      skipDuplicates: true,
    });
  }

  // 4. Ensure at least one Pemasok exists if none
  const supplierCount = await prisma.kontak.count({
    where: { id_organisasi, tipe: 'Pemasok' },
  });
  if (supplierCount === 0) {
    await prisma.kontak.create({
      data: {
        id_organisasi,
        tipe: 'Pemasok',
        nama: 'Pemasok Utama Nusantara',
        kontak: '0812-0000-1111',
        alamat: 'Indonesia',
        is_active: true,
      },
    });
  }
}
