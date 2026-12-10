import { UserRole } from './types';

export type MenuKey =
  | 'ringkasan'
  | 'coa'
  | 'transaksi'
  | 'validasi'
  | 'jurnal_pembelian'
  | 'posting_jurnal'
  | 'buku_besar'
  | 'laporan'
  | 'audit_trail'
  | 'beban'
  | 'karyawan';

const ROLE_MENU_ACCESS: Record<UserRole, MenuKey[]> = {
  Staff: ['ringkasan', 'transaksi'],
  Manager: [
    'ringkasan',
    'coa',
    'transaksi',
    'validasi',
    'jurnal_pembelian',
    'posting_jurnal',
    'buku_besar',
    'laporan',
    'audit_trail',
    'beban',
  ],
  Owner: [
    'ringkasan',
    'coa',
    'transaksi',
    'validasi',
    'jurnal_pembelian',
    'posting_jurnal',
    'buku_besar',
    'laporan',
    'audit_trail',
    'beban',
    'karyawan',
  ],
};

export function hasMenuAccess(role: UserRole, menu: MenuKey): boolean {
  return ROLE_MENU_ACCESS[role]?.includes(menu) ?? false;
}

export function getRoleDisplayLabel(role: UserRole): string {
  switch (role) {
    case 'Owner':
      return 'Pemilik (Owner)';
    case 'Manager':
      return 'Manajer';
    case 'Staff':
      return 'Kasir / Staf';
    default:
      return role;
  }
}
