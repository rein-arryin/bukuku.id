-- ====================================================================
-- MULTI-TENANT ACCOUNTING SYSTEM FOR MSMEs (UMKM)
-- PostgreSQL / Supabase DDL Migration Script - Phase 1 & 2
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Custom Enums
DO $$ BEGIN
    CREATE TYPE jenis_usaha_enum AS ENUM ('Jasa', 'Dagang', 'Manufaktur');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE role_enum AS ENUM ('Owner', 'Manager', 'Staff');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE kelompok_akun_enum AS ENUM ('Aset', 'Liabilitas', 'Ekuitas', 'Pendapatan', 'HPP', 'Beban');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE saldo_normal_enum AS ENUM ('Debit', 'Kredit');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE tipe_kontak_enum AS ENUM ('Pelanggan', 'Pemasok');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- 1. Organisasi
CREATE TABLE IF NOT EXISTS organisasi (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    nama_usaha VARCHAR(255) NOT NULL,
    jenis_usaha jenis_usaha_enum NOT NULL,
    alamat TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_satuan_id_organisasi ON satuan(id_organisasi);

-- 7. Transaksi
CREATE TABLE IF NOT EXISTS transaksi (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_organisasi UUID NOT NULL REFERENCES organisasi(id) ON DELETE CASCADE,
    id_pengguna UUID NOT NULL REFERENCES pengguna(id),
    id_kontak UUID REFERENCES kontak(id) ON DELETE SET NULL,
    nomor_transaksi VARCHAR(50) NOT NULL,
    tanggal TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    tipe VARCHAR(50) NOT NULL DEFAULT 'Penjualan',
    deskripsi TEXT NOT NULL,
    catatan TEXT,
    pelanggan VARCHAR(255),
    metode_bayar VARCHAR(50) NOT NULL DEFAULT 'Tunai',
    total_bayar NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    total NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_transaksi_id_organisasi ON transaksi(id_organisasi);

-- 8. Transaksi Detail
CREATE TABLE IF NOT EXISTS transaksi_detail (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_transaksi UUID NOT NULL REFERENCES transaksi(id) ON DELETE CASCADE,
    deskripsi_item VARCHAR(255) NOT NULL,
    kuantitas NUMERIC(10, 2) NOT NULL DEFAULT 1,
    harga_satuan NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    subtotal NUMERIC(15, 2) NOT NULL DEFAULT 0.00
);
CREATE INDEX IF NOT EXISTS idx_transaksi_detail_id_transaksi ON transaksi_detail(id_transaksi);

-- 9. Jurnal (SAK EMKM Double Entry)
CREATE TABLE IF NOT EXISTS jurnal (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_organisasi UUID NOT NULL REFERENCES organisasi(id) ON DELETE CASCADE,
    id_transaksi UUID UNIQUE REFERENCES transaksi(id) ON DELETE SET NULL,
    nomor_jurnal VARCHAR(50) NOT NULL,
    tanggal TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    keterangan TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_jurnal_id_organisasi ON jurnal(id_organisasi);

-- 10. Jurnal Detail
CREATE TABLE IF NOT EXISTS jurnal_detail (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_jurnal UUID NOT NULL REFERENCES jurnal(id) ON DELETE CASCADE,
    id_coa UUID NOT NULL REFERENCES coa(id) ON DELETE CASCADE,
    debit NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    kredit NUMERIC(15, 2) NOT NULL DEFAULT 0.00
);
CREATE INDEX IF NOT EXISTS idx_jurnal_detail_id_jurnal ON jurnal_detail(id_jurnal);
CREATE INDEX IF NOT EXISTS idx_jurnal_detail_id_coa ON jurnal_detail(id_coa);

-- 2. Pengguna
CREATE TABLE IF NOT EXISTS pengguna (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_organisasi UUID NOT NULL REFERENCES organisasi(id) ON DELETE CASCADE,
    username VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    nama_lengkap VARCHAR(255) NOT NULL,
    role role_enum NOT NULL DEFAULT 'Owner',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_satuan_id_organisasi ON satuan(id_organisasi);

-- 7. Transaksi
CREATE TABLE IF NOT EXISTS transaksi (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_organisasi UUID NOT NULL REFERENCES organisasi(id) ON DELETE CASCADE,
    id_pengguna UUID NOT NULL REFERENCES pengguna(id),
    id_kontak UUID REFERENCES kontak(id) ON DELETE SET NULL,
    nomor_transaksi VARCHAR(50) NOT NULL,
    tanggal TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    tipe VARCHAR(50) NOT NULL DEFAULT 'Penjualan',
    deskripsi TEXT NOT NULL,
    catatan TEXT,
    pelanggan VARCHAR(255),
    metode_bayar VARCHAR(50) NOT NULL DEFAULT 'Tunai',
    total_bayar NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    total NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_transaksi_id_organisasi ON transaksi(id_organisasi);

-- 8. Transaksi Detail
CREATE TABLE IF NOT EXISTS transaksi_detail (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_transaksi UUID NOT NULL REFERENCES transaksi(id) ON DELETE CASCADE,
    deskripsi_item VARCHAR(255) NOT NULL,
    kuantitas NUMERIC(10, 2) NOT NULL DEFAULT 1,
    harga_satuan NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    subtotal NUMERIC(15, 2) NOT NULL DEFAULT 0.00
);
CREATE INDEX IF NOT EXISTS idx_transaksi_detail_id_transaksi ON transaksi_detail(id_transaksi);

-- 9. Jurnal (SAK EMKM Double Entry)
CREATE TABLE IF NOT EXISTS jurnal (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_organisasi UUID NOT NULL REFERENCES organisasi(id) ON DELETE CASCADE,
    id_transaksi UUID UNIQUE REFERENCES transaksi(id) ON DELETE SET NULL,
    nomor_jurnal VARCHAR(50) NOT NULL,
    tanggal TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    keterangan TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_jurnal_id_organisasi ON jurnal(id_organisasi);

-- 10. Jurnal Detail
CREATE TABLE IF NOT EXISTS jurnal_detail (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_jurnal UUID NOT NULL REFERENCES jurnal(id) ON DELETE CASCADE,
    id_coa UUID NOT NULL REFERENCES coa(id) ON DELETE CASCADE,
    debit NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    kredit NUMERIC(15, 2) NOT NULL DEFAULT 0.00
);
CREATE INDEX IF NOT EXISTS idx_jurnal_detail_id_jurnal ON jurnal_detail(id_jurnal);
CREATE INDEX IF NOT EXISTS idx_jurnal_detail_id_coa ON jurnal_detail(id_coa);
CREATE INDEX IF NOT EXISTS idx_pengguna_id_organisasi ON pengguna(id_organisasi);
CREATE INDEX IF NOT EXISTS idx_pengguna_username ON pengguna(username);

-- 3. COA (Chart of Accounts)
CREATE TABLE IF NOT EXISTS coa (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_organisasi UUID NOT NULL REFERENCES organisasi(id) ON DELETE CASCADE,
    kode_akun VARCHAR(50) NOT NULL,
    nama_akun VARCHAR(255) NOT NULL,
    kelompok_akun kelompok_akun_enum NOT NULL,
    saldo_normal saldo_normal_enum NOT NULL,
    saldo_awal NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    saldo NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT uq_coa_tenant_kode UNIQUE (id_organisasi, kode_akun)
);
CREATE INDEX IF NOT EXISTS idx_coa_id_organisasi ON coa(id_organisasi);

-- 4. Kontak
CREATE TABLE IF NOT EXISTS kontak (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_organisasi UUID NOT NULL REFERENCES organisasi(id) ON DELETE CASCADE,
    tipe tipe_kontak_enum NOT NULL,
    nama VARCHAR(255) NOT NULL,
    kontak VARCHAR(100),
    alamat TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_satuan_id_organisasi ON satuan(id_organisasi);

-- 7. Transaksi
CREATE TABLE IF NOT EXISTS transaksi (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_organisasi UUID NOT NULL REFERENCES organisasi(id) ON DELETE CASCADE,
    id_pengguna UUID NOT NULL REFERENCES pengguna(id),
    id_kontak UUID REFERENCES kontak(id) ON DELETE SET NULL,
    nomor_transaksi VARCHAR(50) NOT NULL,
    tanggal TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    tipe VARCHAR(50) NOT NULL DEFAULT 'Penjualan',
    deskripsi TEXT NOT NULL,
    catatan TEXT,
    pelanggan VARCHAR(255),
    metode_bayar VARCHAR(50) NOT NULL DEFAULT 'Tunai',
    total_bayar NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    total NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_transaksi_id_organisasi ON transaksi(id_organisasi);

-- 8. Transaksi Detail
CREATE TABLE IF NOT EXISTS transaksi_detail (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_transaksi UUID NOT NULL REFERENCES transaksi(id) ON DELETE CASCADE,
    deskripsi_item VARCHAR(255) NOT NULL,
    kuantitas NUMERIC(10, 2) NOT NULL DEFAULT 1,
    harga_satuan NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    subtotal NUMERIC(15, 2) NOT NULL DEFAULT 0.00
);
CREATE INDEX IF NOT EXISTS idx_transaksi_detail_id_transaksi ON transaksi_detail(id_transaksi);

-- 9. Jurnal (SAK EMKM Double Entry)
CREATE TABLE IF NOT EXISTS jurnal (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_organisasi UUID NOT NULL REFERENCES organisasi(id) ON DELETE CASCADE,
    id_transaksi UUID UNIQUE REFERENCES transaksi(id) ON DELETE SET NULL,
    nomor_jurnal VARCHAR(50) NOT NULL,
    tanggal TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    keterangan TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_jurnal_id_organisasi ON jurnal(id_organisasi);

-- 10. Jurnal Detail
CREATE TABLE IF NOT EXISTS jurnal_detail (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_jurnal UUID NOT NULL REFERENCES jurnal(id) ON DELETE CASCADE,
    id_coa UUID NOT NULL REFERENCES coa(id) ON DELETE CASCADE,
    debit NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    kredit NUMERIC(15, 2) NOT NULL DEFAULT 0.00
);
CREATE INDEX IF NOT EXISTS idx_jurnal_detail_id_jurnal ON jurnal_detail(id_jurnal);
CREATE INDEX IF NOT EXISTS idx_jurnal_detail_id_coa ON jurnal_detail(id_coa);
CREATE INDEX IF NOT EXISTS idx_kontak_id_organisasi ON kontak(id_organisasi);

-- 5. Pajak
CREATE TABLE IF NOT EXISTS pajak (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_organisasi UUID NOT NULL REFERENCES organisasi(id) ON DELETE CASCADE,
    nama_pajak VARCHAR(100) NOT NULL,
    tarif_persen NUMERIC(5, 2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_satuan_id_organisasi ON satuan(id_organisasi);

-- 7. Transaksi
CREATE TABLE IF NOT EXISTS transaksi (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_organisasi UUID NOT NULL REFERENCES organisasi(id) ON DELETE CASCADE,
    id_pengguna UUID NOT NULL REFERENCES pengguna(id),
    id_kontak UUID REFERENCES kontak(id) ON DELETE SET NULL,
    nomor_transaksi VARCHAR(50) NOT NULL,
    tanggal TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    tipe VARCHAR(50) NOT NULL DEFAULT 'Penjualan',
    deskripsi TEXT NOT NULL,
    catatan TEXT,
    pelanggan VARCHAR(255),
    metode_bayar VARCHAR(50) NOT NULL DEFAULT 'Tunai',
    total_bayar NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    total NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_transaksi_id_organisasi ON transaksi(id_organisasi);

-- 8. Transaksi Detail
CREATE TABLE IF NOT EXISTS transaksi_detail (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_transaksi UUID NOT NULL REFERENCES transaksi(id) ON DELETE CASCADE,
    deskripsi_item VARCHAR(255) NOT NULL,
    kuantitas NUMERIC(10, 2) NOT NULL DEFAULT 1,
    harga_satuan NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    subtotal NUMERIC(15, 2) NOT NULL DEFAULT 0.00
);
CREATE INDEX IF NOT EXISTS idx_transaksi_detail_id_transaksi ON transaksi_detail(id_transaksi);

-- 9. Jurnal (SAK EMKM Double Entry)
CREATE TABLE IF NOT EXISTS jurnal (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_organisasi UUID NOT NULL REFERENCES organisasi(id) ON DELETE CASCADE,
    id_transaksi UUID UNIQUE REFERENCES transaksi(id) ON DELETE SET NULL,
    nomor_jurnal VARCHAR(50) NOT NULL,
    tanggal TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    keterangan TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_jurnal_id_organisasi ON jurnal(id_organisasi);

-- 10. Jurnal Detail
CREATE TABLE IF NOT EXISTS jurnal_detail (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_jurnal UUID NOT NULL REFERENCES jurnal(id) ON DELETE CASCADE,
    id_coa UUID NOT NULL REFERENCES coa(id) ON DELETE CASCADE,
    debit NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    kredit NUMERIC(15, 2) NOT NULL DEFAULT 0.00
);
CREATE INDEX IF NOT EXISTS idx_jurnal_detail_id_jurnal ON jurnal_detail(id_jurnal);
CREATE INDEX IF NOT EXISTS idx_jurnal_detail_id_coa ON jurnal_detail(id_coa);
CREATE INDEX IF NOT EXISTS idx_pajak_id_organisasi ON pajak(id_organisasi);

-- 6. Satuan
CREATE TABLE IF NOT EXISTS satuan (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_organisasi UUID NOT NULL REFERENCES organisasi(id) ON DELETE CASCADE,
    nama_satuan VARCHAR(50) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_satuan_id_organisasi ON satuan(id_organisasi);

-- 7. Transaksi
CREATE TABLE IF NOT EXISTS transaksi (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_organisasi UUID NOT NULL REFERENCES organisasi(id) ON DELETE CASCADE,
    id_pengguna UUID NOT NULL REFERENCES pengguna(id),
    id_kontak UUID REFERENCES kontak(id) ON DELETE SET NULL,
    nomor_transaksi VARCHAR(50) NOT NULL,
    tanggal TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    tipe VARCHAR(50) NOT NULL DEFAULT 'Penjualan',
    deskripsi TEXT NOT NULL,
    catatan TEXT,
    pelanggan VARCHAR(255),
    metode_bayar VARCHAR(50) NOT NULL DEFAULT 'Tunai',
    total_bayar NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    total NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_transaksi_id_organisasi ON transaksi(id_organisasi);

-- 8. Transaksi Detail
CREATE TABLE IF NOT EXISTS transaksi_detail (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_transaksi UUID NOT NULL REFERENCES transaksi(id) ON DELETE CASCADE,
    deskripsi_item VARCHAR(255) NOT NULL,
    kuantitas NUMERIC(10, 2) NOT NULL DEFAULT 1,
    harga_satuan NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    subtotal NUMERIC(15, 2) NOT NULL DEFAULT 0.00
);
CREATE INDEX IF NOT EXISTS idx_transaksi_detail_id_transaksi ON transaksi_detail(id_transaksi);

-- 9. Jurnal (SAK EMKM Double Entry)
CREATE TABLE IF NOT EXISTS jurnal (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_organisasi UUID NOT NULL REFERENCES organisasi(id) ON DELETE CASCADE,
    id_transaksi UUID UNIQUE REFERENCES transaksi(id) ON DELETE SET NULL,
    nomor_jurnal VARCHAR(50) NOT NULL,
    tanggal TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    keterangan TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_jurnal_id_organisasi ON jurnal(id_organisasi);

-- 10. Jurnal Detail
CREATE TABLE IF NOT EXISTS jurnal_detail (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_jurnal UUID NOT NULL REFERENCES jurnal(id) ON DELETE CASCADE,
    id_coa UUID NOT NULL REFERENCES coa(id) ON DELETE CASCADE,
    debit NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    kredit NUMERIC(15, 2) NOT NULL DEFAULT 0.00
);
CREATE INDEX IF NOT EXISTS idx_jurnal_detail_id_jurnal ON jurnal_detail(id_jurnal);
CREATE INDEX IF NOT EXISTS idx_jurnal_detail_id_coa ON jurnal_detail(id_coa);
CREATE INDEX IF NOT EXISTS idx_satuan_id_organisasi ON satuan(id_organisasi);
