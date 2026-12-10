import { Prisma, PrismaClient } from '@prisma/client';

type PrismaLike = PrismaClient | Prisma.TransactionClient;

export interface RecordAuditParams {
  id_organisasi: string;
  id_pengguna?: string | null;
  nama_pengguna: string;
  role_pengguna: string;
  aktivitas: string;
  objek: string;
  id_transaksi?: string | null;
  id_jurnal?: string | null;
  keterangan: string;
  metadata?: Prisma.InputJsonValue;
}

/**
 * Append an immutable audit log entry.
 * Never allows editing or deleting through application flows.
 */
export async function recordAuditTrail(db: PrismaLike, params: RecordAuditParams) {
  return db.auditTrail.create({
    data: {
      id_organisasi: params.id_organisasi,
      id_pengguna: params.id_pengguna ?? null,
      nama_pengguna: params.nama_pengguna,
      role_pengguna: params.role_pengguna,
      aktivitas: params.aktivitas,
      objek: params.objek,
      id_transaksi: params.id_transaksi ?? null,
      id_jurnal: params.id_jurnal ?? null,
      keterangan: params.keterangan,
      metadata: params.metadata ?? undefined,
    },
  });
}
