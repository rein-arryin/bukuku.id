export type JenisUsaha = 'Jasa' | 'Dagang' | 'Manufaktur';

export type UserRole = 'Owner' | 'Manager' | 'Staff';

export type KelompokAkun = 'Aset' | 'Liabilitas' | 'Ekuitas' | 'Pendapatan' | 'HPP' | 'Beban';
export type SaldoNormal = 'Debit' | 'Kredit';
export type TipeKontak = 'Pelanggan' | 'Pemasok';

export interface TenantSessionPayload {
  userId: string;
  id_organisasi: string;
  username: string;
  nama_lengkap: string;
  role: UserRole;
  nama_usaha: string;
  jenis_usaha: JenisUsaha;
  iat?: number;
  exp?: number;
}

export interface RegisterDTO {
  nama_usaha: string;
  jenis_usaha: JenisUsaha;
  alamat?: string;
  nama_lengkap: string;
  username: string;
  password: string;
}

export interface LoginDTO {
  username: string;
  password: string;
}

export interface CreateMemberDTO {
  username: string;
  password: string;
  nama_lengkap: string;
  role: 'Manager' | 'Staff';
}

export interface CoaDTO {
  kode_akun: string;
  nama_akun: string;
  kelompok_akun: KelompokAkun;
  saldo_normal: SaldoNormal;
  saldo_awal?: number;
  saldo?: number;
}

export interface KontakDTO {
  tipe: TipeKontak;
  nama: string;
  kontak?: string;
  alamat?: string;
}

export interface PajakDTO {
  nama_pajak: string;
  tarif_persen: number;
}

export interface SatuanDTO {
  nama_satuan: string;
}
