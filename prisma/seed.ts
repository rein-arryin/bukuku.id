import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { getCoaTemplateForBusinessType, DEFAULT_TAXES, DEFAULT_UNITS } from '../src/lib/coa-templates';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database for BukuKu.id (UMKM Accounting & Kasir)...');

  // Clean existing data in reverse order of foreign keys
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

  // Helper to seed complete organization package
  async function seedOrganizationWithMasterData(params: {
    nama_usaha: string;
    jenis_usaha: 'Jasa' | 'Dagang' | 'Manufaktur';
    alamat: string;
    users: Array<{ username: string; nama_lengkap: string; role: 'Owner' | 'Manager' | 'Staff' }>;
    kontakSamples: Array<{ tipe: 'Pelanggan' | 'Pemasok'; nama: string; kontak: string; alamat: string }>;
    sampleTransactions: Array<{
      nomor: string;
      deskripsi: string;
      pelanggan: string;
      metode: string;
      total: number;
      usernameUser: string;
    }>;
  }) {
    const org = await prisma.organisasi.create({
      data: {
        nama_usaha: params.nama_usaha,
        jenis_usaha: params.jenis_usaha,
        alamat: params.alamat,
        pengguna: {
          create: params.users.map((u) => ({
            username: u.username,
            password: defaultPassword,
            nama_lengkap: u.nama_lengkap,
            role: u.role,
          })),
        },
      },
      include: { pengguna: true },
    });

    // 1. Seed COA Template based on business type
    const coaList = getCoaTemplateForBusinessType(params.jenis_usaha);
    await prisma.coa.createMany({
      data: coaList.map((c) => ({
        id_organisasi: org.id,
        kode_akun: c.kode_akun,
        nama_akun: c.nama_akun,
        kelompok_akun: c.kelompok_akun,
        saldo_normal: c.saldo_normal,
        saldo_awal: 0.0,
        saldo: 0.0,
      })),
    });

    // 2. Seed Default Taxes
    await prisma.pajak.createMany({
      data: DEFAULT_TAXES.map((t) => ({
        id_organisasi: org.id,
        nama_pajak: t.nama_pajak,
        tarif_persen: t.tarif_persen,
      })),
    });

    // 3. Seed Default Units
    await prisma.satuan.createMany({
      data: DEFAULT_UNITS.map((u) => ({
        id_organisasi: org.id,
        nama_satuan: u.nama_satuan,
      })),
    });

    // 4. Seed Sample Contacts
    await prisma.kontak.createMany({
      data: params.kontakSamples.map((k) => ({
        id_organisasi: org.id,
        tipe: k.tipe,
        nama: k.nama,
        kontak: k.kontak,
        alamat: k.alamat,
      })),
    });

    // 5. Seed Sample Sales Transactions
    for (const trx of params.sampleTransactions) {
      const user = org.pengguna.find((p) => p.username === trx.usernameUser) || org.pengguna[0];
      await prisma.transaksi.create({
        data: {
          id_organisasi: org.id,
          id_pengguna: user.id,
          nomor_transaksi: trx.nomor,
          tipe: 'Penjualan',
          deskripsi: trx.deskripsi,
          pelanggan: trx.pelanggan,
          metode_bayar: trx.metode,
          total: trx.total,
        },
      });
    }

    return org;
  }

  // 1. MSME 1: Jasa (Service)
  const orgJasa = await seedOrganizationWithMasterData({
    nama_usaha: 'CV Solusi Digital Mandiri',
    jenis_usaha: 'Jasa',
    alamat: 'Jl. Sudirman No. 45, Jakarta Selatan',
    users: [
      { username: 'budi_owner', nama_lengkap: 'Budi Santoso', role: 'Owner' },
      { username: 'citra_manager', nama_lengkap: 'Citra Kirana', role: 'Manager' },
      { username: 'dani_staff', nama_lengkap: 'Dani Ramadhan (Kasir)', role: 'Staff' },
    ],
    kontakSamples: [
      { tipe: 'Pelanggan', nama: 'PT Kreasi Mahakarya', kontak: '081234567890', alamat: 'Jakarta' },
      { tipe: 'Pemasok', nama: 'Cloud Hosting Indonesia', kontak: 'info@cloudhost.id', alamat: 'Bandung' },
    ],
    sampleTransactions: [
      { nomor: 'PJ-202611-001', deskripsi: 'Jasa Pembuatan Landing Page Perusahaan', pelanggan: 'PT Kreasi Mahakarya', metode: 'Transfer Bank', total: 4500000, usernameUser: 'dani_staff' },
      { nomor: 'PJ-202611-002', deskripsi: 'Jasa Maintenance Website Bulanan', pelanggan: 'Klinik Medika Utama', metode: 'QRIS', total: 1250000, usernameUser: 'dani_staff' },
      { nomor: 'PJ-202611-003', deskripsi: 'Jasa Desain Logo & Branding Kit', pelanggan: 'Cafe Kopi Teman', metode: 'Tunai', total: 850000, usernameUser: 'dani_staff' },
    ],
  });

  // 2. MSME 2: Dagang (Retail)
  const orgDagang = await seedOrganizationWithMasterData({
    nama_usaha: 'Toko Berkah Mart',
    jenis_usaha: 'Dagang',
    alamat: 'Jl. Malioboro No. 12, Yogyakarta',
    users: [
      { username: 'eko_owner', nama_lengkap: 'Eko Prasetyo', role: 'Owner' },
      { username: 'fani_staff', nama_lengkap: 'Fani Oktavia (Kasir)', role: 'Staff' },
    ],
    kontakSamples: [
      { tipe: 'Pelanggan', nama: 'Warung Bu Siti', kontak: '085678901234', alamat: 'Sleman' },
      { tipe: 'Pemasok', nama: 'Distributor Sembako Makmur', kontak: '0274-555666', alamat: 'Yogyakarta' },
    ],
    sampleTransactions: [
      { nomor: 'PJ-202611-101', deskripsi: 'Penjualan Sembako & Paket Beras 10kg', pelanggan: 'Ibu Rahmawati', metode: 'Tunai', total: 185000, usernameUser: 'fani_staff' },
      { nomor: 'PJ-202611-102', deskripsi: 'Penjualan Minyak Goreng & Gula Pasir', pelanggan: 'Warung Bu Siti', metode: 'QRIS', total: 320000, usernameUser: 'fani_staff' },
      { nomor: 'PJ-202611-103', deskripsi: 'Penjualan Aneka Snack & Minuman Ringan', pelanggan: 'Pelanggan Walk-in', metode: 'Tunai', total: 75000, usernameUser: 'fani_staff' },
    ],
  });

  // 3. MSME 3: Manufaktur (Manufacturing)
  const orgManufaktur = await seedOrganizationWithMasterData({
    nama_usaha: 'PT Nusantara Agro Pangan',
    jenis_usaha: 'Manufaktur',
    alamat: 'Kawasan Industri Cikarang Blok B-8, Bekasi',
    users: [
      { username: 'hendra_owner', nama_lengkap: 'Hendra Gunawan', role: 'Owner' },
      { username: 'ira_manager', nama_lengkap: 'Ira Wulandari', role: 'Manager' },
      { username: 'bambang_staff', nama_lengkap: 'Bambang Kasir', role: 'Staff' },
    ],
    kontakSamples: [
      { tipe: 'Pelanggan', nama: 'Supermarket Sejahtera', kontak: '021-889977', alamat: 'Jakarta' },
      { tipe: 'Pemasok', nama: 'Koperasi Petani Singkong Mandiri', kontak: '0878112233', alamat: 'Subang' },
    ],
    sampleTransactions: [
      { nomor: 'PJ-202611-201', deskripsi: 'Pengiriman Kripik Singkong Balado 50 Karton', pelanggan: 'Supermarket Sejahtera', metode: 'Transfer Bank', total: 7500000, usernameUser: 'bambang_staff' },
      { nomor: 'PJ-202611-202', deskripsi: 'Penjualan Keripik Pisang Aneka Rasa 20 Karton', pelanggan: 'Toko Oleh-oleh Prima', metode: 'Transfer Bank', total: 3200000, usernameUser: 'bambang_staff' },
    ],
  });

  console.log('✅ Seed completed successfully:');
  console.log(`- Org 1 [Jasa]: ${orgJasa.nama_usaha}`);
  console.log(`- Org 2 [Dagang]: ${orgDagang.nama_usaha}`);
  console.log(`- Org 3 [Manufaktur]: ${orgManufaktur.nama_usaha}`);
}

main()
  .catch((e) => {
    console.error('❌ Error seeding database:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
