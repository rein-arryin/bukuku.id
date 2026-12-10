import { Prisma, PrismaClient } from '@prisma/client';
import { JournalPreviewLine, PurchaseLineItemInput, SystemCheckItem } from './types';

type PrismaLike = PrismaClient | Prisma.TransactionClient;

export interface ComputedPurchaseTotals {
  items: Array<{
    id_barang: string | null;
    kode_barang: string | null;
    deskripsi_item: string;
    satuan: string;
    kuantitas: number;
    harga_satuan: number;
    diskon: number;
    tarif_pajak: number;
    pajak: number;
    subtotal: number;
  }>;
  subtotal_sebelum_diskon: number;
  total_diskon: number;
  total_pajak: number;
  biaya_tambahan: number;
  total: number;
}

export function computePurchaseTotals(
  rawItems: PurchaseLineItemInput[],
  biayaTambahanInput = 0
): { valid: boolean; error?: string; result?: ComputedPurchaseTotals } {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { valid: false, error: 'Minimal 1 baris barang harus diisi.' };
  }

  const biaya_tambahan = Math.round((Number(biayaTambahanInput) || 0) * 100) / 100;
  if (biaya_tambahan < 0) {
    return { valid: false, error: 'Biaya tambahan tidak boleh bernilai negatif.' };
  }

  const computedItems: ComputedPurchaseTotals['items'] = [];
  let subtotal_sebelum_diskon = 0;
  let total_diskon = 0;
  let total_pajak = 0;

  for (let i = 0; i < rawItems.length; i++) {
    const row = rawItems[i];
    const qty = Number(row.kuantitas);
    const price = Number(row.harga_satuan);
    const discount = Number(row.diskon ?? 0);
    const taxRate = Number(row.tarif_pajak ?? 0);

    if (!row.deskripsi_item || !row.deskripsi_item.trim()) {
      return { valid: false, error: `Nama barang pada baris #${i + 1} wajib diisi.` };
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      return { valid: false, error: `Kuantitas pada baris #${i + 1} harus lebih dari 0.` };
    }
    if (!Number.isFinite(price) || price <= 0) {
      return { valid: false, error: `Harga satuan pada baris #${i + 1} harus lebih dari Rp 0.` };
    }
    if (!Number.isFinite(discount) || discount < 0) {
      return { valid: false, error: `Diskon pada baris #${i + 1} tidak boleh negatif.` };
    }
    const gross = Math.round(qty * price * 100) / 100;
    if (discount > gross) {
      return { valid: false, error: `Diskon pada baris #${i + 1} tidak boleh melebihi subtotal barang.` };
    }
    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
      return { valid: false, error: `Tarif pajak pada baris #${i + 1} tidak valid.` };
    }

    const afterDiscount = Math.round((gross - discount) * 100) / 100;
    const lineTax =
      row.pajak !== undefined && row.tarif_pajak === undefined
        ? Math.max(0, Math.round(Number(row.pajak) * 100) / 100)
        : Math.round(afterDiscount * (taxRate / 100) * 100) / 100;

    const isPph23 = taxRate === 2;
    const lineSubtotal = isPph23
      ? Math.round((afterDiscount - lineTax) * 100) / 100
      : Math.round((afterDiscount + lineTax) * 100) / 100;

    subtotal_sebelum_diskon += gross;
    total_diskon += discount;
    if (!isPph23) {
      total_pajak += lineTax;
    } else {
      total_pajak -= lineTax;
    }

    computedItems.push({
      id_barang: row.id_barang || null,
      kode_barang: row.kode_barang || null,
      deskripsi_item: row.deskripsi_item.trim(),
      satuan: (row.satuan || 'Pcs').trim(),
      kuantitas: qty,
      harga_satuan: price,
      diskon: discount,
      tarif_pajak: taxRate,
      pajak: lineTax,
      subtotal: lineSubtotal,
    });
  }

  subtotal_sebelum_diskon = Math.round(subtotal_sebelum_diskon * 100) / 100;
  total_diskon = Math.round(total_diskon * 100) / 100;
  total_pajak = Math.round(total_pajak * 100) / 100;
  const total =
    Math.round((subtotal_sebelum_diskon - total_diskon + total_pajak + biaya_tambahan) * 100) / 100;

  return {
    valid: true,
    result: {
      items: computedItems,
      subtotal_sebelum_diskon,
      total_diskon,
      total_pajak,
      biaya_tambahan,
      total,
    },
  };
}

export interface PurchaseJournalDraft {
  aturan_jurnal: string;
  lines: JournalPreviewLine[];
  total_debit: number;
  total_kredit: number;
  is_balanced: boolean;
  missing_accounts: string[];
}

export async function generatePurchaseJournalPreview(
  db: PrismaLike,
  id_organisasi: string,
  trx: {
    nomor_transaksi: string;
    nomor_faktur?: string | null;
    jenis_pembelian: string;
    metode_bayar: string;
    status_pembayaran: string;
    subtotal_sebelum_diskon: number;
    total_diskon: number;
    total_pajak: number;
    biaya_tambahan: number;
    total_bayar: number;
    total: number;
    pelanggan?: string | null;
    details?: Array<{ id_barang?: string | null; deskripsi_item: string; tarif_pajak?: number; pajak?: number }>;
  }
): Promise<PurchaseJournalDraft> {
  const coaList = await db.coa.findMany({
    where: { id_organisasi },
    orderBy: { kode_akun: 'asc' },
  });

  const missing_accounts: string[] = [];

  // 1. Identify Inventory / Asset Purchase account
  // Prefer 1-1007 (Persediaan Barang Dagang / Bahan Baku), fallback 1-1004 (Perlengkapan), then HPP 5-1001
  const invAcc =
    coaList.find((c) => c.kode_akun === '1-1007') ||
    coaList.find((c) => c.nama_akun.toLowerCase().includes('persediaan')) ||
    coaList.find((c) => c.kode_akun === '1-1004') ||
    coaList.find((c) => c.kelompok_akun === 'Aset' && c.saldo_normal === 'Debit');

  if (!invAcc) missing_accounts.push('Akun Persediaan / Perlengkapan (Aset)');

  // 2. Identify Tax accounts: PPN Masukan (1-1010) & Utang Pajak PPh 23 (2-1003)
  const pph23Amount =
    Math.round(
      (trx.details || [])
        .filter((d) => Number(d.tarif_pajak) === 2)
        .reduce((s, d) => s + (Number(d.pajak) || 0), 0) * 100
    ) / 100;
  const ppnAmount = Math.max(0, Math.round((trx.total_pajak + pph23Amount) * 100) / 100);

  const taxAcc =
    coaList.find((c) => c.kode_akun === '1-1010') ||
    coaList.find((c) => c.nama_akun.toLowerCase().includes('ppn masukan'));
  const pphAcc =
    coaList.find((c) => c.kode_akun === '2-1003') ||
    coaList.find((c) => c.nama_akun.toLowerCase().includes('utang pajak') || c.nama_akun.toLowerCase().includes('pph'));

  if (ppnAmount > 0 && !taxAcc) {
    missing_accounts.push('Akun PPN Masukan (1-1010)');
  }
  if (pph23Amount > 0 && !pphAcc) {
    missing_accounts.push('Akun Utang Pajak PPh 23 (2-1003)');
  }

  // 3. Identify Additional Cost account (Biaya Angkut 5-1002 or Persediaan)
  const freightAcc =
    coaList.find((c) => c.kode_akun === '5-1002') ||
    coaList.find((c) => c.nama_akun.toLowerCase().includes('angkut')) ||
    invAcc;

  // 4. Identify Cash/Bank & Accounts Payable
  const cashAcc =
    coaList.find((c) => c.kode_akun === '1-1001') ||
    coaList.find((c) => c.nama_akun.toLowerCase().includes('kas'));
  const bankAcc =
    coaList.find((c) => c.kode_akun === '1-1002') ||
    coaList.find((c) => c.nama_akun.toLowerCase().includes('bank')) ||
    cashAcc;
  const apAcc =
    coaList.find((c) => c.kode_akun === '2-1001') ||
    coaList.find((c) => c.nama_akun.toLowerCase().includes('utang usaha'));

  const isCredit =
    trx.jenis_pembelian === 'Kredit' ||
    trx.metode_bayar === 'Kredit' ||
    trx.status_pembayaran === 'Belum Lunas';
  const isPartial = trx.status_pembayaran === 'Sebagian' && trx.total_bayar > 0 && trx.total_bayar < trx.total;

  if (isCredit || isPartial) {
    if (!apAcc) missing_accounts.push('Akun Utang Usaha (2-1001)');
  }
  if (!isCredit) {
    const payAcc = trx.metode_bayar === 'Transfer Bank' || trx.metode_bayar === 'QRIS' ? bankAcc : cashAcc;
    if (!payAcc) missing_accounts.push('Akun Kas / Bank');
  }

  const lines: JournalPreviewLine[] = [];
  const netPurchase = Math.max(
    0,
    Math.round(((trx.subtotal_sebelum_diskon || trx.total) - (trx.total_diskon || 0)) * 100) / 100
  );

  // Build Debit lines
  if (invAcc && netPurchase > 0) {
    lines.push({
      id_coa: invAcc.id,
      kode_akun: invAcc.kode_akun,
      nama_akun: invAcc.nama_akun,
      kelompok_akun: invAcc.kelompok_akun,
      debit: netPurchase,
      kredit: 0,
      keterangan: `Pembelian barang (${trx.nomor_faktur || trx.nomor_transaksi}) - neto setelah diskon`,
    });
  }

  if (trx.biaya_tambahan > 0 && freightAcc) {
    lines.push({
      id_coa: freightAcc.id,
      kode_akun: freightAcc.kode_akun,
      nama_akun: freightAcc.nama_akun,
      kelompok_akun: freightAcc.kelompok_akun,
      debit: trx.biaya_tambahan,
      kredit: 0,
      keterangan: `Biaya tambahan/angkut pembelian (${trx.nomor_transaksi})`,
    });
  }

  if (ppnAmount > 0 && taxAcc) {
    lines.push({
      id_coa: taxAcc.id,
      kode_akun: taxAcc.kode_akun,
      nama_akun: taxAcc.nama_akun,
      kelompok_akun: taxAcc.kelompok_akun,
      debit: ppnAmount,
      kredit: 0,
      keterangan: `PPN Masukan pembelian (${trx.nomor_faktur || trx.nomor_transaksi})`,
    });
  }

  if (pph23Amount > 0 && pphAcc) {
    lines.push({
      id_coa: pphAcc.id,
      kode_akun: pphAcc.kode_akun,
      nama_akun: pphAcc.nama_akun,
      kelompok_akun: pphAcc.kelompok_akun,
      debit: 0,
      kredit: pph23Amount,
      keterangan: `Utang Pemotongan PPh 23 (${trx.nomor_faktur || trx.nomor_transaksi})`,
    });
  }

  // Build Credit lines
  const payAcc = trx.metode_bayar === 'Transfer Bank' || trx.metode_bayar === 'QRIS' ? bankAcc : cashAcc;

  if (isPartial && payAcc && apAcc) {
    const paidAmount = Math.round(trx.total_bayar * 100) / 100;
    const remainingAp = Math.round((trx.total - paidAmount) * 100) / 100;
    if (paidAmount > 0) {
      lines.push({
        id_coa: payAcc.id,
        kode_akun: payAcc.kode_akun,
        nama_akun: payAcc.nama_akun,
        kelompok_akun: payAcc.kelompok_akun,
        debit: 0,
        kredit: paidAmount,
        keterangan: `Pembayaran sebagian (${trx.metode_bayar}) kepada ${trx.pelanggan || 'Pemasok'}`,
      });
    }
    if (remainingAp > 0) {
      lines.push({
        id_coa: apAcc.id,
        kode_akun: apAcc.kode_akun,
        nama_akun: apAcc.nama_akun,
        kelompok_akun: apAcc.kelompok_akun,
        debit: 0,
        kredit: remainingAp,
        keterangan: `Sisa utang pembelian kepada ${trx.pelanggan || 'Pemasok'}`,
      });
    }
  } else if (isCredit && apAcc) {
    lines.push({
      id_coa: apAcc.id,
      kode_akun: apAcc.kode_akun,
      nama_akun: apAcc.nama_akun,
      kelompok_akun: apAcc.kelompok_akun,
      debit: 0,
      kredit: trx.total,
      keterangan: `Utang usaha pembelian kredit kepada ${trx.pelanggan || 'Pemasok'}`,
    });
  } else if (payAcc) {
    lines.push({
      id_coa: payAcc.id,
      kode_akun: payAcc.kode_akun,
      nama_akun: payAcc.nama_akun,
      kelompok_akun: payAcc.kelompok_akun,
      debit: 0,
      kredit: trx.total,
      keterangan: `Pembayaran pembelian (${trx.metode_bayar}) kepada ${trx.pelanggan || 'Pemasok'}`,
    });
  }

  const total_debit = Math.round(lines.reduce((s, l) => s + l.debit, 0) * 100) / 100;
  const total_kredit = Math.round(lines.reduce((s, l) => s + l.kredit, 0) * 100) / 100;
  const is_balanced = total_debit > 0 && Math.abs(total_debit - total_kredit) < 0.01;

  const creditRuleText = isPartial
    ? `Kredit ${payAcc?.nama_akun || 'Kas/Bank'} (uang muka) & Kredit ${apAcc?.nama_akun || 'Utang Usaha'} (sisa)`
    : isCredit
    ? `Kredit ${apAcc?.nama_akun || 'Utang Usaha'}`
    : `Kredit ${payAcc?.nama_akun || 'Kas/Bank'}`;

  const aturan_jurnal = `${isCredit ? 'Pembelian Kredit' : 'Pembelian Tunai'}: Debit ${invAcc?.nama_akun || 'Persediaan'}${
    ppnAmount > 0 ? ' + PPN Masukan' : ''
  }${pph23Amount > 0 ? ' + Kredit Utang PPh 23' : ''}${trx.biaya_tambahan > 0 ? ' + Biaya Tambahan' : ''}, ${creditRuleText}.`;

  return {
    aturan_jurnal,
    lines,
    total_debit,
    total_kredit,
    is_balanced,
    missing_accounts,
  };
}

/**
 * 8 Automated System Checks for Purchase Transaction Validation (Section 4D)
 */
export async function runPurchaseSystemChecks(
  db: PrismaLike,
  id_organisasi: string,
  transactionId: string
): Promise<{
  overallStatus: 'VALID' | 'INVALID';
  allValid: boolean;
  checks: SystemCheckItem[];
  journalPreview: PurchaseJournalDraft | null;
}> {
  const trx = await db.transaksi.findFirst({
    where: { id: transactionId, id_organisasi },
    include: {
      details: true,
      dokumen: true,
      kontak: true,
    },
  });

  if (!trx) {
    return {
      overallStatus: 'INVALID',
      allValid: false,
      checks: [
        {
          key: 'exists',
          label: 'Transaksi ditemukan',
          status: 'Invalid',
          reason: 'Data transaksi tidak ditemukan.',
        },
      ],
      journalPreview: null,
    };
  }

  const checks: SystemCheckItem[] = [];

  // 1. Seluruh data wajib sudah terisi
  const hasRequiredFields = Boolean(
    trx.nomor_transaksi &&
      trx.nomor_faktur &&
      trx.nomor_faktur.trim().length > 0 &&
      trx.tanggal &&
      trx.id_kontak &&
      trx.metode_bayar &&
      trx.deskripsi &&
      trx.details.length > 0
  );
  checks.push({
    key: 'required_fields',
    label: 'Seluruh data wajib sudah terisi',
    status: hasRequiredFields ? 'Valid' : 'Invalid',
    reason: hasRequiredFields
      ? 'Nomor transaksi, nomor faktur, tanggal, pemasok, metode pembayaran, dan detail barang lengkap.'
      : 'Pastikan nomor faktur, pemasok, tanggal, metode pembayaran, dan minimal 1 barang telah terisi.',
  });

  // 2. Perhitungan detail barang dan total transaksi sesuai
  let calcValid = trx.details.length > 0 && trx.total > 0;
  let calcReason = 'Perhitungan kuantitas, harga, diskon, pajak, dan total transaksi sesuai.';
  if (trx.details.length === 0) {
    calcValid = false;
    calcReason = 'Detail barang masih kosong.';
  } else {
    let sumGross = 0;
    let sumDisc = 0;
    let sumTax = 0;
    for (const d of trx.details) {
      if (d.kuantitas <= 0 || d.harga_satuan <= 0 || d.diskon < 0 || d.pajak < 0) {
        calcValid = false;
        calcReason = `Nilai kuantitas/harga/diskon/pajak tidak valid pada item "${d.deskripsi_item}".`;
        break;
      }
      const gross = Math.round(d.kuantitas * d.harga_satuan * 100) / 100;
      const expectedSub = Math.round((gross - d.diskon + d.pajak) * 100) / 100;
      if (Math.abs(expectedSub - d.subtotal) > 1) {
        calcValid = false;
        calcReason = `Subtotal item "${d.deskripsi_item}" tidak sesuai dengan perhitungan sistem.`;
        break;
      }
      sumGross += gross;
      sumDisc += d.diskon;
      sumTax += d.pajak;
    }
    if (calcValid) {
      const expectedTotal =
        Math.round((sumGross - sumDisc + sumTax + (trx.biaya_tambahan || 0)) * 100) / 100;
      if (Math.abs(expectedTotal - trx.total) > 1) {
        calcValid = false;
        calcReason = `Total transaksi (Rp ${trx.total.toLocaleString('id-ID')}) tidak sesuai hasil hitung ulang (Rp ${expectedTotal.toLocaleString('id-ID')}).`;
      }
    }
  }
  checks.push({
    key: 'calculation_match',
    label: 'Perhitungan detail barang dan total transaksi sesuai',
    status: calcValid ? 'Valid' : 'Invalid',
    reason: calcReason,
  });

  // 3. Nomor faktur tidak duplikat
  let invoiceUnique = true;
  let invoiceReason = 'Nomor faktur unik dan belum pernah digunakan.';
  if (!trx.nomor_faktur || !trx.nomor_faktur.trim()) {
    invoiceUnique = false;
    invoiceReason = 'Nomor faktur pembelian belum diisi.';
  } else {
    const duplicate = await db.transaksi.findFirst({
      where: {
        id_organisasi,
        id: { not: trx.id },
        nomor_faktur: { equals: trx.nomor_faktur.trim(), mode: 'insensitive' },
        status_transaksi: { not: 'Ditolak' },
      },
      select: { nomor_transaksi: true },
    });
    if (duplicate) {
      invoiceUnique = false;
      invoiceReason = `Nomor faktur "${trx.nomor_faktur}" sudah dipakai oleh transaksi ${duplicate.nomor_transaksi}.`;
    }
  }
  checks.push({
    key: 'unique_invoice',
    label: 'Nomor faktur tidak duplikat',
    status: invoiceUnique ? 'Valid' : 'Invalid',
    reason: invoiceReason,
  });

  // 4. Barang sudah terdaftar dan berstatus aktif
  const itemIds = trx.details.map((d) => d.id_barang).filter((id): id is string => Boolean(id));
  let itemsValid = trx.details.length > 0 && itemIds.length === trx.details.length;
  let itemsReason = 'Seluruh barang terdaftar dalam master barang dan berstatus aktif.';
  if (!itemsValid) {
    itemsReason = 'Terdapat baris barang yang tidak dipilih dari master barang terdaftar.';
  } else {
    const registeredItems = await db.barang.findMany({
      where: { id_organisasi, id: { in: itemIds } },
    });
    const itemMap = new Map(registeredItems.map((b) => [b.id, b]));
    for (const d of trx.details) {
      const b = d.id_barang ? itemMap.get(d.id_barang) : undefined;
      if (!b) {
        itemsValid = false;
        itemsReason = `Barang "${d.deskripsi_item}" tidak ditemukan di master barang organisasi.`;
        break;
      }
      if (!b.is_active) {
        itemsValid = false;
        itemsReason = `Barang "${b.nama_barang}" berstatus nonaktif.`;
        break;
      }
    }
  }
  checks.push({
    key: 'active_items',
    label: 'Barang sudah terdaftar dan berstatus aktif',
    status: itemsValid ? 'Valid' : 'Invalid',
    reason: itemsReason,
  });

  // 5. Pemasok sudah terdaftar dan berstatus aktif
  let supplierValid = false;
  let supplierReason = 'Pemasok belum dipilih.';
  if (trx.id_kontak) {
    const sup = await db.kontak.findFirst({
      where: { id: trx.id_kontak, id_organisasi, tipe: 'Pemasok' },
    });
    if (!sup) {
      supplierReason = 'Pemasok tidak ditemukan atau bukan bertipe Pemasok.';
    } else if (!sup.is_active) {
      supplierReason = `Pemasok "${sup.nama}" berstatus nonaktif.`;
    } else {
      supplierValid = true;
      supplierReason = `Pemasok "${sup.nama}" terdaftar dan aktif.`;
    }
  }
  checks.push({
    key: 'active_supplier',
    label: 'Pemasok sudah terdaftar dan berstatus aktif',
    status: supplierValid ? 'Valid' : 'Invalid',
    reason: supplierReason,
  });

  // 6. Pemetaan akun akuntansi tersedia
  const journalPreview = await generatePurchaseJournalPreview(db, id_organisasi, trx);
  const coaMappingValid =
    journalPreview.missing_accounts.length === 0 &&
    journalPreview.lines.length >= 2 &&
    journalPreview.is_balanced;
  checks.push({
    key: 'coa_mapping',
    label: 'Pemetaan akun akuntansi tersedia',
    status: coaMappingValid ? 'Valid' : 'Invalid',
    reason: coaMappingValid
      ? `Pemetaan akun lengkap & seimbang (Debit = Kredit = Rp ${journalPreview.total_debit.toLocaleString('id-ID')}).`
      : `Pemetaan akun belum lengkap: ${journalPreview.missing_accounts.join(', ') || 'Jurnal tidak seimbang.'}`,
  });

  // 7. Periode akuntansi masih terbuka
  const trxDate = new Date(trx.tanggal);
  const trxMonth = trxDate.getMonth() + 1;
  const trxYear = trxDate.getFullYear();
  const periode = await db.periodeAkuntansi.findUnique({
    where: {
      id_organisasi_bulan_tahun: {
        id_organisasi,
        bulan: trxMonth,
        tahun: trxYear,
      },
    },
  });
  const periodValid = Boolean(periode && periode.status === 'Terbuka');
  checks.push({
    key: 'open_period',
    label: 'Periode akuntansi masih terbuka',
    status: periodValid ? 'Valid' : 'Invalid',
    reason: periodValid
      ? `Periode ${periode?.nama_periode} berstatus Terbuka.`
      : periode
      ? `Periode ${periode.nama_periode} sudah Ditutup.`
      : `Periode akuntansi untuk bulan ${trxMonth}/${trxYear} belum dibuka.`,
  });

  // 8. Dokumen pendukung tersedia
  const docsValid = trx.dokumen.length > 0;
  checks.push({
    key: 'supporting_docs',
    label: 'Dokumen pendukung tersedia',
    status: docsValid ? 'Valid' : 'Invalid',
    reason: docsValid
      ? `${trx.dokumen.length} dokumen pendukung terlampir.`
      : 'Belum ada dokumen pendukung (faktur/nota/bukti bayar) yang diunggah.',
  });

  const allValid = checks.every((c) => c.status === 'Valid');
  return {
    overallStatus: allValid ? 'VALID' : 'INVALID',
    allValid,
    checks,
    journalPreview,
  };
}

/**
 * 7 Final Pre-Posting Checks (Section 6C)
 */
export async function runPrePostingChecks(
  db: PrismaLike,
  id_organisasi: string,
  jurnalId: string
): Promise<{
  overallStatus: 'VALID' | 'INVALID';
  allValid: boolean;
  checks: SystemCheckItem[];
}> {
  const jurnal = await db.jurnal.findFirst({
    where: { id: jurnalId, id_organisasi },
    include: {
      details: { include: { coa: true } },
      transaksi: {
        include: {
          details: true,
          dokumen: true,
        },
      },
    },
  });

  if (!jurnal) {
    return {
      overallStatus: 'INVALID',
      allValid: false,
      checks: [
        {
          key: 'exists',
          label: 'Jurnal ditemukan',
          status: 'Invalid',
          reason: 'Data jurnal tidak ditemukan.',
        },
      ],
    };
  }

  const trx = jurnal.transaksi;
  const checks: SystemCheckItem[] = [];

  // 1. Transaksi sudah disetujui
  const isApproved = trx ? trx.status_transaksi === 'Disetujui' || trx.status_transaksi === 'Diposting' : true;
  checks.push({
    key: 'approved',
    label: 'Transaksi sudah disetujui',
    status: trx && trx.status_transaksi === 'Disetujui' ? 'Valid' : 'Invalid',
    reason:
      trx?.status_transaksi === 'Disetujui'
        ? 'Transaksi telah disetujui oleh Manager/Pemilik.'
        : trx?.status_transaksi === 'Diposting'
        ? 'Transaksi ini sudah diposting sebelumnya.'
        : `Status transaksi saat ini "${trx?.status_transaksi || '-'}" (harus Disetujui).`,
  });

  // 2. Seluruh detail transaksi lengkap
  const detailsComplete = Boolean(
    trx && trx.nomor_faktur && trx.id_kontak && trx.details.length > 0 && trx.total > 0
  );
  checks.push({
    key: 'complete_details',
    label: 'Seluruh detail transaksi lengkap',
    status: detailsComplete ? 'Valid' : 'Invalid',
    reason: detailsComplete
      ? `Terdapat ${trx?.details.length} item detail transaksi lengkap.`
      : 'Detail transaksi atau data pemasok/faktur belum lengkap.',
  });

  // 3. Dokumen pendukung tersedia
  const docsOk = Boolean(trx && trx.dokumen.length > 0);
  checks.push({
    key: 'supporting_docs',
    label: 'Dokumen pendukung tersedia',
    status: docsOk ? 'Valid' : 'Invalid',
    reason: docsOk
      ? `${trx?.dokumen.length} dokumen pendukung tersedia.`
      : 'Dokumen pendukung tidak ditemukan.',
  });

  // 4. Pemetaan akun tersedia
  const coaOk = jurnal.details.length >= 2 && jurnal.details.every((d) => Boolean(d.coa));
  checks.push({
    key: 'coa_mapping',
    label: 'Pemetaan akun tersedia',
    status: coaOk ? 'Valid' : 'Invalid',
    reason: coaOk
      ? `${jurnal.details.length} baris akun COA terpetakan dengan valid.`
      : 'Pemetaan akun COA pada jurnal belum lengkap.',
  });

  // 5. Periode akuntansi masih terbuka
  const jDate = new Date(jurnal.tanggal);
  const periode = await db.periodeAkuntansi.findUnique({
    where: {
      id_organisasi_bulan_tahun: {
        id_organisasi,
        bulan: jDate.getMonth() + 1,
        tahun: jDate.getFullYear(),
      },
    },
  });
  const periodOk = Boolean(periode && periode.status === 'Terbuka');
  checks.push({
    key: 'open_period',
    label: 'Periode akuntansi masih terbuka',
    status: periodOk ? 'Valid' : 'Invalid',
    reason: periodOk
      ? `Periode ${periode?.nama_periode} berstatus Terbuka.`
      : 'Periode akuntansi sudah ditutup atau belum dibuka.',
  });

  // 6. Total debit dan kredit seimbang
  const totalDebit = Math.round(jurnal.details.reduce((s, d) => s + d.debit, 0) * 100) / 100;
  const totalKredit = Math.round(jurnal.details.reduce((s, d) => s + d.kredit, 0) * 100) / 100;
  const isBalanced = totalDebit > 0 && Math.abs(totalDebit - totalKredit) < 0.01;
  checks.push({
    key: 'balanced',
    label: 'Total debit dan kredit seimbang',
    status: isBalanced ? 'Valid' : 'Invalid',
    reason: isBalanced
      ? `SEIMBANG: Total Debit Rp ${totalDebit.toLocaleString('id-ID')} = Total Kredit Rp ${totalKredit.toLocaleString('id-ID')}.`
      : `TIDAK SEIMBANG: Debit Rp ${totalDebit.toLocaleString('id-ID')} vs Kredit Rp ${totalKredit.toLocaleString('id-ID')}.`,
  });

  // 7. Jurnal belum pernah diposting sebelumnya
  const notPosted = jurnal.status !== 'Posted' && trx?.status_transaksi !== 'Diposting';
  checks.push({
    key: 'not_posted',
    label: 'Jurnal belum pernah diposting sebelumnya',
    status: notPosted ? 'Valid' : 'Invalid',
    reason: notPosted
      ? 'Jurnal berstatus Draft dan siap diposting.'
      : 'Jurnal ini sudah pernah diposting (double posting dicegah).',
  });

  const allValid = isApproved && checks.every((c) => c.status === 'Valid');
  return {
    overallStatus: allValid ? 'VALID' : 'INVALID',
    allValid,
    checks,
  };
}
