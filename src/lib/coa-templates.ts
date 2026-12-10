import { JenisUsaha } from './types';

export type KelompokAkun = 'Aset' | 'Liabilitas' | 'Ekuitas' | 'Pendapatan' | 'HPP' | 'Beban';
export type SaldoNormal = 'Debit' | 'Kredit';

export interface CoaTemplateItem {
  kode_akun: string;
  nama_akun: string;
  kelompok_akun: KelompokAkun;
  saldo_normal: SaldoNormal;
  saldo_awal?: number;
  saldo: number;
}

/**
 * Common base accounts shared across all business types
 */
const BASE_ACCOUNTS: CoaTemplateItem[] = [
  // 1. ASET
  { kode_akun: '1-1001', nama_akun: 'Kas Utama', kelompok_akun: 'Aset', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '1-1002', nama_akun: 'Bank Operasional', kelompok_akun: 'Aset', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '1-1003', nama_akun: 'Piutang Usaha', kelompok_akun: 'Aset', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '1-1004', nama_akun: 'Perlengkapan Kantor', kelompok_akun: 'Aset', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '1-1005', nama_akun: 'Peralatan & Inventaris Usaha', kelompok_akun: 'Aset', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '1-1006', nama_akun: 'Akumulasi Penyusutan Peralatan', kelompok_akun: 'Aset', saldo_normal: 'Kredit', saldo: 0 },
  { kode_akun: '1-1010', nama_akun: 'PPN Masukan / Pajak Dibayar Dimuka', kelompok_akun: 'Aset', saldo_normal: 'Debit', saldo: 0 },

  // 2. LIABILITAS
  { kode_akun: '2-1001', nama_akun: 'Utang Usaha', kelompok_akun: 'Liabilitas', saldo_normal: 'Kredit', saldo: 0 },
  { kode_akun: '2-1002', nama_akun: 'Utang Gaji & Upah', kelompok_akun: 'Liabilitas', saldo_normal: 'Kredit', saldo: 0 },
  { kode_akun: '2-1003', nama_akun: 'Utang Pajak', kelompok_akun: 'Liabilitas', saldo_normal: 'Kredit', saldo: 0 },

  // 3. EKUITAS
  { kode_akun: '3-1001', nama_akun: 'Modal Pemilik', kelompok_akun: 'Ekuitas', saldo_normal: 'Kredit', saldo: 0 },
  { kode_akun: '3-1002', nama_akun: 'Prive Pemilik', kelompok_akun: 'Ekuitas', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '3-1003', nama_akun: 'Laba Ditahan', kelompok_akun: 'Ekuitas', saldo_normal: 'Kredit', saldo: 0 },

  // 6. BEBAN OPERASIONAL
  { kode_akun: '6-1001', nama_akun: 'Beban Gaji & Tunjangan Karyawan', kelompok_akun: 'Beban', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '6-1002', nama_akun: 'Beban Sewa Tempat Usaha', kelompok_akun: 'Beban', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '6-1003', nama_akun: 'Beban Listrik, Air & Internet', kelompok_akun: 'Beban', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '6-1004', nama_akun: 'Beban Pemasaran & Promosi', kelompok_akun: 'Beban', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '6-1005', nama_akun: 'Beban Administrasi Bank', kelompok_akun: 'Beban', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '6-1006', nama_akun: 'Beban Operasional Lainnya', kelompok_akun: 'Beban', saldo_normal: 'Debit', saldo: 0 },
];

/**
 * JASA (Services) specific accounts
 */
const JASA_ACCOUNTS: CoaTemplateItem[] = [
  // 4. Pendapatan
  { kode_akun: '4-1001', nama_akun: 'Pendapatan Jasa', kelompok_akun: 'Pendapatan', saldo_normal: 'Kredit', saldo: 0 },
  { kode_akun: '4-1002', nama_akun: 'Pendapatan Jasa Lainnya', kelompok_akun: 'Pendapatan', saldo_normal: 'Kredit', saldo: 0 },

  // 5. HPP / Biaya Langsung
  { kode_akun: '5-1001', nama_akun: 'Biaya Langsung Jasa', kelompok_akun: 'HPP', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '5-1002', nama_akun: 'Biaya Subkontraktor Jasa', kelompok_akun: 'HPP', saldo_normal: 'Debit', saldo: 0 },
];

/**
 * DAGANG (Retail) specific accounts
 */
const DAGANG_ACCOUNTS: CoaTemplateItem[] = [
  // 1. Aset Tambahan
  { kode_akun: '1-1007', nama_akun: 'Persediaan Barang Dagang', kelompok_akun: 'Aset', saldo_normal: 'Debit', saldo: 0 },

  // 4. Pendapatan
  { kode_akun: '4-1001', nama_akun: 'Penjualan Barang Dagang', kelompok_akun: 'Pendapatan', saldo_normal: 'Kredit', saldo: 0 },
  { kode_akun: '4-1002', nama_akun: 'Retur & Potongan Penjualan', kelompok_akun: 'Pendapatan', saldo_normal: 'Debit', saldo: 0 },

  // 5. HPP
  { kode_akun: '5-1001', nama_akun: 'Harga Pokok Penjualan (HPP)', kelompok_akun: 'HPP', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '5-1002', nama_akun: 'Biaya Angkut Pembelian', kelompok_akun: 'HPP', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '5-1003', nama_akun: 'Potongan & Retur Pembelian', kelompok_akun: 'HPP', saldo_normal: 'Kredit', saldo: 0 },
];

/**
 * MANUFAKTUR (Manufacturing) specific accounts
 */
const MANUFAKTUR_ACCOUNTS: CoaTemplateItem[] = [
  // 1. Aset Tambahan (Persediaan 3 Tahap)
  { kode_akun: '1-1007', nama_akun: 'Persediaan Bahan Baku', kelompok_akun: 'Aset', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '1-1008', nama_akun: 'Persediaan Barang Dalam Proses (WIP)', kelompok_akun: 'Aset', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '1-1009', nama_akun: 'Persediaan Barang Jadi', kelompok_akun: 'Aset', saldo_normal: 'Debit', saldo: 0 },

  // 4. Pendapatan
  { kode_akun: '4-1001', nama_akun: 'Penjualan Produk Manufaktur', kelompok_akun: 'Pendapatan', saldo_normal: 'Kredit', saldo: 0 },
  { kode_akun: '4-1002', nama_akun: 'Retur Penjualan Produk', kelompok_akun: 'Pendapatan', saldo_normal: 'Debit', saldo: 0 },

  // 5. Manufacturing Costs & HPP
  { kode_akun: '5-1001', nama_akun: 'Biaya Bahan Baku Langsung', kelompok_akun: 'HPP', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '5-1002', nama_akun: 'Biaya Tenaga Kerja Langsung (BTKL)', kelompok_akun: 'HPP', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '5-1003', nama_akun: 'Biaya Overhead Pabrik (BOP)', kelompok_akun: 'HPP', saldo_normal: 'Debit', saldo: 0 },
  { kode_akun: '5-1004', nama_akun: 'Harga Pokok Produksi Selesai', kelompok_akun: 'HPP', saldo_normal: 'Debit', saldo: 0 },
];

/**
 * Generate standard Chart of Accounts template tailored to the organization's business type
 */
export function getCoaTemplateForBusinessType(jenis_usaha: JenisUsaha): CoaTemplateItem[] {
  let specificAccounts: CoaTemplateItem[] = [];

  switch (jenis_usaha) {
    case 'Jasa':
      specificAccounts = JASA_ACCOUNTS;
      break;
    case 'Dagang':
      specificAccounts = DAGANG_ACCOUNTS;
      break;
    case 'Manufaktur':
      specificAccounts = MANUFAKTUR_ACCOUNTS;
      break;
    default:
      specificAccounts = JASA_ACCOUNTS;
  }

  // Combine base and specific accounts, sorted by kode_akun
  const combined = [...BASE_ACCOUNTS, ...specificAccounts];
  return combined.sort((a, b) => a.kode_akun.localeCompare(b.kode_akun));
}

/**
 * Default tax and unit templates for new organizations
 */
export const DEFAULT_TAXES = [
  { nama_pajak: 'PPN 11%', tarif_persen: 11.0 },
  { nama_pajak: 'PPh 23 (Jasa)', tarif_persen: 2.0 },
  { nama_pajak: 'Bebas Pajak (0%)', tarif_persen: 0.0 },
];

export const DEFAULT_UNITS = [
  { nama_satuan: 'Pcs' },
  { nama_satuan: 'Unit' },
  { nama_satuan: 'Kg' },
  { nama_satuan: 'Gram' },
  { nama_satuan: 'Box' },
  { nama_satuan: 'Paket' },
  { nama_satuan: 'Jam' },
  { nama_satuan: 'Bulan' },
];
