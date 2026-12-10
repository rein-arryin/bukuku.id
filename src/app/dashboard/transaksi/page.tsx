'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ShoppingBag,
  Plus,
  Trash2,
  Upload,
  FileText,
  Eye,
  Save,
  Send,
  XCircle,
  CheckCircle2,
  AlertCircle,
  X,
  Loader2,
  Edit2,
  Search,
  RefreshCw,
  ShoppingCart,
  Building2,
  PackagePlus,
} from 'lucide-react';
import { useDashboardAuth } from '@/lib/useDashboardAuth';
import DashboardShell from '@/components/DashboardShell';
import { LoadingScreen, AuthErrorScreen } from '@/components/AuthStateCard';
import { StatusBadge } from '@/components/StatusBadge';
import DocumentPreviewModal, { PreviewDocTarget } from '@/components/DocumentPreviewModal';
import FeedbackModal, { FeedbackModalDetail } from '@/components/FeedbackModal';

interface MasterBarang {
  id: string;
  kode_barang: string;
  nama_barang: string;
  satuan: string;
  harga_beli: number;
  is_active: boolean;
}

interface MasterKontak {
  id: string;
  tipe: string;
  nama: string;
  kontak?: string;
  is_active: boolean;
}

interface MasterPajak {
  id: string;
  nama_pajak: string;
  tarif_persen: number;
}

interface MasterSatuan {
  id: string;
  nama_satuan: string;
}

interface LineItemRow {
  localId: string;
  id_barang: string;
  kode_barang: string;
  deskripsi_item: string;
  satuan: string;
  kuantitas: number;
  harga_satuan: number;
  diskon: number;
  tarif_pajak: number;
}

interface UploadedDoc {
  id: string;
  jenis_dokumen: string;
  nama_file: string;
  mime_type: string;
  ukuran_file: number;
}

interface QueuedDoc {
  localId: string;
  file: File;
  jenis_dokumen: string;
  previewUrl: string;
}

interface PurchaseTx {
  id: string;
  nomor_transaksi: string;
  nomor_faktur?: string;
  tanggal: string;
  tanggal_jatuh_tempo?: string | null;
  id_kontak?: string | null;
  pelanggan?: string | null;
  deskripsi: string;
  catatan?: string | null;
  metode_bayar: string;
  status_pembayaran: string;
  jenis_pembelian: string;
  subtotal_sebelum_diskon: number;
  total_diskon: number;
  total_pajak: number;
  biaya_tambahan: number;
  total_bayar: number;
  total: number;
  status_transaksi: string;
  catatan_validasi?: string | null;
  created_at: string;
  pengguna?: { nama_lengkap: string; username: string };
  kontak?: { id: string; nama: string };
  details: Array<{
    id: string;
    id_barang?: string | null;
    kode_barang?: string | null;
    deskripsi_item: string;
    satuan?: string;
    kuantitas: number;
    harga_satuan: number;
    diskon: number;
    tarif_pajak: number;
    pajak: number;
    subtotal: number;
  }>;
  dokumen: UploadedDoc[];
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

export default function TransaksiPembelianPage() {
  const { loading, authError, user, organisasi } = useDashboardAuth();

  // Master data
  const [barangList, setBarangList] = useState<MasterBarang[]>([]);
  const [supplierList, setSupplierList] = useState<MasterKontak[]>([]);
  const [pajakList, setPajakList] = useState<MasterPajak[]>([]);
  const [satuanList, setSatuanList] = useState<MasterSatuan[]>([]);

  // Purchase history list
  const [transactions, setTransactions] = useState<PurchaseTx[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingStatus, setEditingStatus] = useState<string | null>(null);
  const [editingValidationNote, setEditingValidationNote] = useState<string | null>(null);
  const [nomorTransaksi, setNomorTransaksi] = useState('PB-OTOMATIS');
  const [nomorFaktur, setNomorFaktur] = useState('');
  const [tanggal, setTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [tanggalJatuhTempo, setTanggalJatuhTempo] = useState('');
  const [idKontak, setIdKontak] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [catatan, setCatatan] = useState('');
  const [metodeBayar, setMetodeBayar] = useState('Tunai');
  const [statusPembayaran, setStatusPembayaran] = useState('Lunas');
  const [totalBayarSebagian, setTotalBayarSebagian] = useState('0');
  const [biayaTambahan, setBiayaTambahan] = useState('0');

  const [items, setItems] = useState<LineItemRow[]>([
    {
      localId: 'row-1',
      id_barang: '',
      kode_barang: '',
      deskripsi_item: '',
      satuan: 'Pcs',
      kuantitas: 1,
      harga_satuan: 0,
      diskon: 0,
      tarif_pajak: 0,
    },
  ]);

  // Documents
  const [uploadedDocs, setUploadedDocs] = useState<UploadedDoc[]>([]);
  const [queuedDocs, setQueuedDocs] = useState<QueuedDoc[]>([]);
  const [docType, setDocType] = useState('Faktur Pembelian');
  const [docUploading, setDocUploading] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<PreviewDocTarget | null>(null);

  // Submission & Feedback
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [purchaseResult, setPurchaseResult] = useState<{
    type: 'success' | 'error';
    title: string;
    message: string;
    details?: FeedbackModalDetail[];
  } | null>(null);

  // Quick Add Supplier / Item Modals
  const [showAddSupplier, setShowAddSupplier] = useState(false);
  const [newSupplier, setNewSupplier] = useState({ nama: '', kontak: '', alamat: '' });
  const [showAddItem, setShowAddItem] = useState(false);
  const [newItemForm, setNewItemForm] = useState({
    kode_barang: '',
    nama_barang: '',
    satuan: 'Pcs',
    harga_beli: '0',
  });

  // View-only modal for submitted/approved/posted transaction
  const [viewTx, setViewTx] = useState<PurchaseTx | null>(null);

  const loadMasterData = async () => {
    try {
      const [barangRes, kontakRes] = await Promise.all([
        fetch('/api/master/barang?activeOnly=true'),
        fetch('/api/kontak?tipe=Pemasok&activeOnly=true'),
      ]);
      const barangData = await barangRes.json();
      const kontakData = await kontakRes.json();

      if (barangRes.ok) {
        setBarangList(barangData.items || []);
        setSatuanList(barangData.units || []);
        setPajakList(barangData.taxes || []);
      }
      if (kontakRes.ok) {
        setSupplierList(kontakData.contacts || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadNextNumber = async () => {
    try {
      const res = await fetch('/api/pembelian?nextNumber=true');
      const data = await res.json();
      if (res.ok && data.nomor_transaksi) {
        setNomorTransaksi(data.nomor_transaksi);
      }
    } catch {
      // fallback handled by server
    }
  };

  const loadTransactions = async () => {
    setListLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      const res = await fetch(`/api/pembelian?${params.toString()}`);
      const data = await res.json();
      if (res.ok && data.transactions) {
        setTransactions(data.transactions);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setListLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadMasterData();
      loadNextNumber();
      loadTransactions();
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      loadTransactions();
    }
  }, [statusFilter]);

  // Line calculations
  const calcRow = (row: LineItemRow) => {
    const gross = Math.round((Number(row.kuantitas) || 0) * (Number(row.harga_satuan) || 0) * 100) / 100;
    const disc = Math.min(gross, Math.max(0, Number(row.diskon) || 0));
    const afterDisc = gross - disc;
    const tax = Math.round(afterDisc * ((Number(row.tarif_pajak) || 0) / 100) * 100) / 100;
    const subtotal = Math.round((afterDisc + tax) * 100) / 100;
    return { gross, disc, tax, subtotal };
  };

  const summary = useMemo(() => {
    let totalQty = 0;
    let subtotalSebelumDiskon = 0;
    let totalDiskon = 0;
    let totalPajak = 0;
    let validLineCount = 0;

    for (const r of items) {
      if (r.id_barang) validLineCount++;
      const c = calcRow(r);
      totalQty += Number(r.kuantitas) || 0;
      subtotalSebelumDiskon += c.gross;
      totalDiskon += c.disc;
      totalPajak += c.tax;
    }

    const extra = Math.max(0, Number(biayaTambahan) || 0);
    const grandTotal =
      Math.round((subtotalSebelumDiskon - totalDiskon + totalPajak + extra) * 100) / 100;

    return {
      jenisCount: validLineCount,
      totalQty,
      subtotalSebelumDiskon,
      totalDiskon,
      totalPajak,
      extra,
      grandTotal,
    };
  }, [items, biayaTambahan]);

  const selectedSupplier = useMemo(
    () => supplierList.find((s) => s.id === idKontak) || null,
    [supplierList, idKontak]
  );

  // Item row handlers
  const handleSelectBarang = (localId: string, barangId: string) => {
    const found = barangList.find((b) => b.id === barangId);
    setItems((prev) =>
      prev.map((row) =>
        row.localId === localId
          ? {
              ...row,
              id_barang: barangId,
              kode_barang: found?.kode_barang || '',
              deskripsi_item: found?.nama_barang || '',
              satuan: found?.satuan || 'Pcs',
              harga_satuan: found ? found.harga_beli : 0,
            }
          : row
      )
    );
  };

  const handleRowChange = (localId: string, field: keyof LineItemRow, value: string | number) => {
    setItems((prev) =>
      prev.map((row) => {
        if (row.localId !== localId) return row;
        return { ...row, [field]: value };
      })
    );
  };

  const handleAddRow = () => {
    setItems((prev) => [
      ...prev,
      {
        localId: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        id_barang: '',
        kode_barang: '',
        deskripsi_item: '',
        satuan: 'Pcs',
        kuantitas: 1,
        harga_satuan: 0,
        diskon: 0,
        tarif_pajak: 0,
      },
    ]);
  };

  const handleRemoveRow = (localId: string) => {
    if (items.length <= 1) {
      setItems([
        {
          localId: `row-${Date.now()}`,
          id_barang: '',
          kode_barang: '',
          deskripsi_item: '',
          satuan: 'Pcs',
          kuantitas: 1,
          harga_satuan: 0,
          diskon: 0,
          tarif_pajak: 0,
        },
      ]);
      return;
    }
    setItems((prev) => prev.filter((r) => r.localId !== localId));
  };

  // Document file handling
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setFeedback(null);

    const file = files[0];
    e.target.value = '';

    if (!ALLOWED_TYPES.includes(file.type)) {
      setFeedback({
        type: 'error',
        text: 'Format file tidak didukung. Hanya menerima file PDF, JPG, JPEG, atau PNG.',
      });
      return;
    }

    if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
      setFeedback({
        type: 'error',
        text: 'Ukuran file tidak boleh melebihi 5 MB.',
      });
      return;
    }

    // If editing an existing Draft / Returned transaction, upload directly to server
    if (editingId) {
      setDocUploading(true);
      try {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('id_transaksi', editingId);
        fd.append('jenis_dokumen', docType);

        const res = await fetch('/api/dokumen', { method: 'POST', body: fd });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Gagal mengunggah dokumen.');

        setUploadedDocs((prev) => [data.dokumen, ...prev]);
        setFeedback({ type: 'success', text: data.message });
        loadTransactions();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal mengunggah dokumen.';
        setFeedback({ type: 'error', text: msg });
      } finally {
        setDocUploading(false);
      }
      return;
    }

    // Otherwise queue locally until transaction is saved
    const previewUrl = URL.createObjectURL(file);
    setQueuedDocs((prev) => [
      ...prev,
      {
        localId: `qdoc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        jenis_dokumen: docType,
        previewUrl,
      },
    ]);
  };

  const handleRemoveQueuedDoc = (localId: string) => {
    setQueuedDocs((prev) => {
      const target = prev.find((d) => d.localId === localId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((d) => d.localId !== localId);
    });
  };

  const handleDeleteUploadedDoc = async (docId: string) => {
    try {
      const res = await fetch(`/api/dokumen?id=${docId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus dokumen.');
      setUploadedDocs((prev) => prev.filter((d) => d.id !== docId));
      setFeedback({ type: 'success', text: data.message });
      loadTransactions();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus dokumen.';
      setFeedback({ type: 'error', text: msg });
    }
  };

  const handleReplaceUploadedDoc = async (
    oldDocId: string,
    jenisDokumen: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editingId) return;
    if (!ALLOWED_TYPES.includes(file.type) || file.size > MAX_FILE_BYTES) {
      setFeedback({
        type: 'error',
        text: 'File pengganti harus berformat PDF/JPG/JPEG/PNG dan maksimal 5 MB.',
      });
      return;
    }
    setDocUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('id_transaksi', editingId);
      fd.append('jenis_dokumen', jenisDokumen);
      fd.append('replace_id', oldDocId);
      const res = await fetch('/api/dokumen', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengganti dokumen.');
      setUploadedDocs((prev) => [data.dokumen, ...prev.filter((d) => d.id !== oldDocId)]);
      setFeedback({ type: 'success', text: `Dokumen berhasil diganti menjadi "${file.name}".` });
      loadTransactions();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengganti dokumen.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setDocUploading(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setEditingStatus(null);
    setEditingValidationNote(null);
    setNomorFaktur('');
    setTanggal(new Date().toISOString().slice(0, 10));
    setTanggalJatuhTempo('');
    setIdKontak('');
    setDeskripsi('');
    setCatatan('');
    setMetodeBayar('Tunai');
    setStatusPembayaran('Lunas');
    setTotalBayarSebagian('0');
    setBiayaTambahan('0');
    setItems([
      {
        localId: `row-${Date.now()}`,
        id_barang: '',
        kode_barang: '',
        deskripsi_item: '',
        satuan: 'Pcs',
        kuantitas: 1,
        harga_satuan: 0,
        diskon: 0,
        tarif_pajak: 0,
      },
    ]);
    setUploadedDocs([]);
    queuedDocs.forEach((d) => URL.revokeObjectURL(d.previewUrl));
    setQueuedDocs([]);
    loadNextNumber();
  };

  const handleEditTransaction = (trx: PurchaseTx) => {
    if (!['Draft', 'Dikembalikan untuk Perbaikan'].includes(trx.status_transaksi)) {
      setFeedback({
        type: 'error',
        text: `Transaksi berstatus "${trx.status_transaksi}" tidak dapat diubah.`,
      });
      return;
    }

    setEditingId(trx.id);
    setEditingStatus(trx.status_transaksi);
    setEditingValidationNote(trx.catatan_validasi || null);
    setNomorTransaksi(trx.nomor_transaksi);
    setNomorFaktur(trx.nomor_faktur || '');
    setTanggal(new Date(trx.tanggal).toISOString().slice(0, 10));
    setTanggalJatuhTempo(
      trx.tanggal_jatuh_tempo ? new Date(trx.tanggal_jatuh_tempo).toISOString().slice(0, 10) : ''
    );
    setIdKontak(trx.id_kontak || '');
    setDeskripsi(trx.deskripsi || '');
    setCatatan(trx.catatan || '');
    setMetodeBayar(trx.metode_bayar || 'Tunai');
    setStatusPembayaran(trx.status_pembayaran || 'Lunas');
    setTotalBayarSebagian(String(trx.total_bayar || 0));
    setBiayaTambahan(String(trx.biaya_tambahan || 0));
    setItems(
      trx.details.length > 0
        ? trx.details.map((d, i) => ({
            localId: `edit-${i}-${d.id}`,
            id_barang: d.id_barang || '',
            kode_barang: d.kode_barang || '',
            deskripsi_item: d.deskripsi_item,
            satuan: d.satuan || 'Pcs',
            kuantitas: d.kuantitas,
            harga_satuan: d.harga_satuan,
            diskon: d.diskon || 0,
            tarif_pajak: d.tarif_pajak || 0,
          }))
        : [
            {
              localId: `edit-0`,
              id_barang: '',
              kode_barang: '',
              deskripsi_item: '',
              satuan: 'Pcs',
              kuantitas: 1,
              harga_satuan: 0,
              diskon: 0,
              tarif_pajak: 0,
            },
          ]
    );
    setUploadedDocs(trx.dokumen || []);
    setQueuedDocs([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Validate client form before submitting
  const validateBeforeSave = (action: 'draft' | 'submit'): string | null => {
    if (!nomorFaktur.trim()) return 'Nomor faktur pembelian wajib diisi.';
    if (!idKontak) return 'Nama pemasok wajib dipilih.';
    if (!tanggal) return 'Tanggal pembelian wajib diisi.';
    if (items.length === 0) return 'Minimal 1 barang harus ditambahkan.';

    for (let i = 0; i < items.length; i++) {
      const r = items[i];
      if (!r.id_barang) return `Silakan pilih barang terdaftar pada baris #${i + 1}.`;
      if (!Number.isFinite(Number(r.kuantitas)) || Number(r.kuantitas) <= 0) {
        return `Kuantitas pada baris #${i + 1} harus lebih dari 0.`;
      }
      if (!Number.isFinite(Number(r.harga_satuan)) || Number(r.harga_satuan) <= 0) {
        return `Harga satuan pada baris #${i + 1} harus lebih dari Rp 0.`;
      }
      if (Number(r.diskon) < 0) return `Diskon pada baris #${i + 1} tidak boleh negatif.`;
      const gross = Number(r.kuantitas) * Number(r.harga_satuan);
      if (Number(r.diskon) > gross) {
        return `Diskon pada baris #${i + 1} melebihi harga barang.`;
      }
    }

    if (action === 'submit' && uploadedDocs.length + queuedDocs.length === 0) {
      return 'Minimal 1 dokumen pendukung (faktur/nota/bukti bayar) wajib dilampirkan sebelum diajukan untuk validasi.';
    }

    return null;
  };

  // Save Draft OR Submit for Validation
  const handleSubmitPurchase = async (action: 'draft' | 'submit') => {
    if (submitting) return; // double-submit prevention
    setFeedback(null);
    const nomorTransaksiTersimpan = nomorTransaksi;

    const validationErr = validateBeforeSave(action);
    if (validationErr) {
      setPurchaseResult({
        type: 'error',
        title: 'Pesanan Belum Bisa Diproses',
        message: validationErr,
      });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...(editingId ? { id: editingId } : {}),
        nomor_transaksi: nomorTransaksi,
        nomor_faktur: nomorFaktur.trim(),
        tanggal,
        tanggal_jatuh_tempo: tanggalJatuhTempo || null,
        id_kontak: idKontak,
        deskripsi: deskripsi.trim(),
        catatan: catatan.trim(),
        metode_bayar: metodeBayar,
        status_pembayaran: statusPembayaran,
        jenis_pembelian:
          metodeBayar === 'Kredit' || statusPembayaran === 'Belum Lunas' ? 'Kredit' : 'Tunai',
        biaya_tambahan: Math.max(0, Number(biayaTambahan) || 0),
        total_bayar:
          statusPembayaran === 'Sebagian' ? Math.max(0, Number(totalBayarSebagian) || 0) : undefined,
        items: items.map((r) => ({
          id_barang: r.id_barang,
          kode_barang: r.kode_barang,
          deskripsi_item: r.deskripsi_item,
          satuan: r.satuan,
          kuantitas: Number(r.kuantitas),
          harga_satuan: Number(r.harga_satuan),
          diskon: Math.max(0, Number(r.diskon) || 0),
          tarif_pajak: Math.max(0, Number(r.tarif_pajak) || 0),
        })),
        // If there are queued documents and user clicked 'submit', save as draft first, upload docs, then submit!
        action: queuedDocs.length > 0 && action === 'submit' ? 'draft' : action,
      };

      const res = await fetch('/api/pembelian', {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan transaksi pembelian.');

      const savedId = data.transaksi.id as string;

      // Upload queued documents if any
      if (queuedDocs.length > 0) {
        for (const qd of queuedDocs) {
          const fd = new FormData();
          fd.append('file', qd.file);
          fd.append('id_transaksi', savedId);
          fd.append('jenis_dokumen', qd.jenis_dokumen);
          const docRes = await fetch('/api/dokumen', { method: 'POST', body: fd });
          if (!docRes.ok) {
            const docErr = await docRes.json();
            throw new Error(docErr.error || `Gagal mengunggah dokumen ${qd.file.name}.`);
          }
        }

        // Now promote to 'Menunggu Validasi' if user wanted to submit
        if (action === 'submit') {
          const submitRes = await fetch('/api/pembelian', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, id: savedId, action: 'submit' }),
          });
          const submitData = await submitRes.json();
          if (!submitRes.ok) throw new Error(submitData.error || 'Gagal mengajukan validasi.');
          setPurchaseResult({
            type: 'success',
            title: 'Pesanan Berhasil Diajukan',
            message: submitData.message,
            details: [
              { label: 'Nomor Transaksi', value: nomorTransaksiTersimpan },
              { label: 'Status', value: 'Menunggu Validasi' },
            ],
          });
        } else {
          setPurchaseResult({
            type: 'success',
            title: 'Draft Pesanan Berhasil Disimpan',
            message: data.message,
            details: [
              { label: 'Nomor Transaksi', value: nomorTransaksiTersimpan },
              { label: 'Status', value: 'Draft' },
            ],
          });
        }
      } else {
        setPurchaseResult({
          type: 'success',
          title:
            action === 'submit'
              ? 'Pesanan Berhasil Diajukan'
              : 'Draft Pesanan Berhasil Disimpan',
          message: data.message,
          details: [
            { label: 'Nomor Transaksi', value: nomorTransaksiTersimpan },
            { label: 'Status', value: action === 'submit' ? 'Menunggu Validasi' : 'Draft' },
          ],
        });
      }

      resetForm();
      loadTransactions();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan transaksi.';
      setPurchaseResult({
        type: 'error',
        title: 'Pesanan Gagal Diproses',
        message: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupplier.nama.trim()) return;
    try {
      const res = await fetch('/api/kontak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipe: 'Pemasok', ...newSupplier }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menambah pemasok.');
      setSupplierList((prev) => [...prev, data.contact]);
      setIdKontak(data.contact.id);
      setNewSupplier({ nama: '', kontak: '', alamat: '' });
      setShowAddSupplier(false);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menambah pemasok.',
      });
    }
  };

  const handleQuickCreateBarang = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/master/barang', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kode_barang: newItemForm.kode_barang,
          nama_barang: newItemForm.nama_barang,
          satuan: newItemForm.satuan,
          harga_beli: Number(newItemForm.harga_beli) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menambah barang.');
      setBarangList((prev) => [...prev, data.item]);
      setNewItemForm({ kode_barang: '', nama_barang: '', satuan: 'Pcs', harga_beli: '0' });
      setShowAddItem(false);
      setFeedback({ type: 'success', text: data.message });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menambah barang.',
      });
    }
  };

  const handleDeleteDraft = async (trx: PurchaseTx) => {
    try {
      const res = await fetch(`/api/pembelian?id=${trx.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus draft.');
      setFeedback({ type: 'success', text: data.message });
      if (editingId === trx.id) resetForm();
      loadTransactions();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus draft.',
      });
    }
  };

  if (loading) return <LoadingScreen title="Menyiapkan Halaman Transaksi Pembelian..." />;
  if (authError) return <AuthErrorScreen message={authError} />;
  if (!user || !organisasi) return <AuthErrorScreen message="Data sesi tidak ditemukan." />;

  return (
    <DashboardShell
      user={user}
      organisasi={organisasi}
      breadcrumbs={[{ label: 'Transaksi Pembelian' }]}
    >
      <div className="space-y-6">
        {/* Page Header */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="p-3 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <ShoppingBag className="w-7 h-7" />
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                  {editingId ? `Ubah Transaksi: ${nomorTransaksi}` : 'Input Transaksi Pembelian'}
                </h1>
                {editingStatus && <StatusBadge status={editingStatus} />}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Catat pembelian barang, lampirkan bukti dokumen, dan ajukan untuk validasi manajer/pemilik.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/kasir"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition"
            >
              <ShoppingCart className="w-4 h-4 text-emerald-600" />
              <span>Buka Kasir Penjualan (POS)</span>
            </Link>
          </div>
        </div>

        {/* Validation Return Alert if editing a returned transaction */}
        {editingId && editingStatus === 'Dikembalikan untuk Perbaikan' && editingValidationNote && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold">Catatan Perbaikan dari Validator:</p>
              <p className="mt-0.5 leading-relaxed">{editingValidationNote}</p>
            </div>
          </div>
        )}

        {/* Toast / Feedback */}
        {feedback && (
          <div
            className={`p-4 rounded-2xl border flex items-center justify-between text-xs font-semibold ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button onClick={() => setFeedback(null)}>
              <X className="w-4 h-4 opacity-60 hover:opacity-100" />
            </button>
          </div>
        )}

        {/* MAIN GRID: Form Sections A, B, C (Left 8 cols) & Section D Summary (Right 4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-6">
            {/* A. INFORMASI PEMBELIAN */}
            <section className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-extrabold text-slate-900">Informasi Pembelian</h2>
                <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                  {nomorTransaksi}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nomor Transaksi (Otomatis)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={nomorTransaksi}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono font-bold text-slate-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nomor Faktur Pembelian <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: INV/SUP/2026/001"
                    value={nomorFaktur}
                    onChange={(e) => setNomorFaktur(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tanggal Pembelian <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tanggal Jatuh Tempo (Jika Kredit / Tempo)
                  </label>
                  <input
                    type="date"
                    value={tanggalJatuhTempo}
                    onChange={(e) => setTanggalJatuhTempo(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700">
                      Nama Pemasok <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowAddSupplier(true)}
                      className="text-[11px] font-bold text-emerald-700 hover:underline inline-flex items-center gap-1"
                    >
                      <Building2 className="w-3 h-3" /> + Pemasok Baru
                    </button>
                  </div>
                  <select
                    value={idKontak}
                    onChange={(e) => setIdKontak(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  >
                    <option value="">-- Pilih Pemasok Aktif --</option>
                    {supplierList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nama} {s.kontak ? `(${s.kontak})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Metode Pembayaran
                  </label>
                  <select
                    value={metodeBayar}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMetodeBayar(val);
                      if (val === 'Kredit') {
                        setStatusPembayaran('Belum Lunas');
                      }
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  >
                    <option value="Tunai">Tunai (Kas)</option>
                    <option value="Transfer Bank">Transfer Bank</option>
                    <option value="QRIS">QRIS</option>
                    <option value="Kredit">Kredit / Tempo (Utang Usaha)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Status Pembayaran
                  </label>
                  <select
                    value={statusPembayaran}
                    onChange={(e) => setStatusPembayaran(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  >
                    <option value="Lunas">Lunas</option>
                    <option value="Belum Lunas">Belum Lunas (Utang Usaha)</option>
                    <option value="Sebagian">Sebagian (Uang Muka + Utang)</option>
                  </select>
                </div>

                {statusPembayaran === 'Sebagian' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nominal Dibayar Sekarang (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={totalBayarSebagian}
                      onChange={(e) => setTotalBayarSebagian(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Keterangan Transaksi
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Pembelian stok barang dagang bulan Desember"
                    value={deskripsi}
                    onChange={(e) => setDeskripsi(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* B. DETAIL BARANG */}
            <section className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">Detail Barang</h2>
                  <p className="text-[11px] text-slate-500">
                    Pilih barang dari daftar barang terdaftar. Subtotal dan total dihitung otomatis.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {(user.role === 'Owner' || user.role === 'Manager') && (
                    <button
                      type="button"
                      onClick={() => setShowAddItem(true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition"
                    >
                      <PackagePlus className="w-3.5 h-3.5 text-emerald-600" />
                      Barang Baru
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Baris Barang
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                <table className="w-full text-left text-xs min-w-[820px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                    <tr>
                      <th className="py-2.5 px-2.5 text-center w-10">No</th>
                      <th className="py-2.5 px-2.5 min-w-[190px]">Nama Barang</th>
                      <th className="py-2.5 px-2.5 w-24">Kode</th>
                      <th className="py-2.5 px-2 w-20 text-center">Qty</th>
                      <th className="py-2.5 px-2 w-24">Satuan</th>
                      <th className="py-2.5 px-2.5 w-28 text-right">Harga Satuan</th>
                      <th className="py-2.5 px-2.5 w-24 text-right">Diskon (Rp)</th>
                      <th className="py-2.5 px-2.5 w-28">Pajak</th>
                      <th className="py-2.5 px-2.5 w-32 text-right">Subtotal</th>
                      <th className="py-2.5 px-2 w-10 text-center">Hapus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((row, idx) => {
                      const c = calcRow(row);
                      return (
                        <tr key={row.localId} className="hover:bg-slate-50/50">
                          <td className="py-2.5 px-2.5 text-center font-bold text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-2.5">
                            <select
                              value={row.id_barang}
                              onChange={(e) => handleSelectBarang(row.localId, e.target.value)}
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                            >
                              <option value="">-- Pilih Barang --</option>
                              {barangList.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.nama_barang}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-2.5 font-mono text-[11px] text-slate-600">
                            {row.kode_barang || '-'}
                          </td>
                          <td className="py-2.5 px-2">
                            <input
                              type="number"
                              inputMode="decimal"
                              min={1}
                              step="any"
                              value={row.kuantitas}
                              onChange={(e) =>
                                handleRowChange(
                                  row.localId,
                                  'kuantitas',
                                  Math.max(0, parseFloat(e.target.value) || 0)
                                )
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs text-center font-mono font-bold focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                            />
                          </td>
                          <td className="py-2.5 px-2">
                            <select
                              value={row.satuan}
                              onChange={(e) => handleRowChange(row.localId, 'satuan', e.target.value)}
                              className="w-full px-1.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                            >
                              <option value={row.satuan}>{row.satuan}</option>
                              {satuanList
                                .filter((s) => s.nama_satuan !== row.satuan)
                                .map((s) => (
                                  <option key={s.id} value={s.nama_satuan}>
                                    {s.nama_satuan}
                                  </option>
                                ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-2.5">
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              value={row.harga_satuan}
                              onChange={(e) =>
                                handleRowChange(
                                  row.localId,
                                  'harga_satuan',
                                  Math.max(0, parseFloat(e.target.value) || 0)
                                )
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs text-right font-mono focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                            />
                          </td>
                          <td className="py-2.5 px-2.5">
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              value={row.diskon}
                              onChange={(e) =>
                                handleRowChange(
                                  row.localId,
                                  'diskon',
                                  Math.max(0, parseFloat(e.target.value) || 0)
                                )
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs text-right font-mono focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                            />
                          </td>
                          <td className="py-2.5 px-2.5">
                            <select
                              value={row.tarif_pajak}
                              onChange={(e) =>
                                handleRowChange(
                                  row.localId,
                                  'tarif_pajak',
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              className="w-full px-1.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                            >
                              <option value={0}>0% (Tanpa Pajak)</option>
                              {pajakList
                                .filter((p) => p.tarif_persen > 0)
                                .map((p) => (
                                  <option key={p.id} value={p.tarif_persen}>
                                    {p.nama_pajak} ({p.tarif_persen}%)
                                  </option>
                                ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono font-bold text-slate-900">
                            Rp {c.subtotal.toLocaleString('id-ID')}
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(row.localId)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                              title="Hapus baris barang"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Biaya Tambahan / Ongkos Kirim (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={biayaTambahan}
                    onChange={(e) => setBiayaTambahan(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Catatan Tambahan
                  </label>
                  <input
                    type="text"
                    placeholder="Catatan internal pembelian (opsional)"
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* C. DOKUMEN PENDUKUNG */}
            <section className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-sm font-extrabold text-slate-900">Dokumen Pendukung</h2>
                <p className="text-[11px] text-slate-500">
                  Unggah faktur pembelian, nota, bukti pembayaran, atau surat jalan (Format: PDF, JPG, JPEG, PNG; Maks: 5 MB).
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white font-semibold"
                >
                  <option value="Faktur Pembelian">Faktur Pembelian</option>
                  <option value="Nota Pembelian">Nota Pembelian</option>
                  <option value="Bukti Pembayaran">Bukti Pembayaran</option>
                  <option value="Surat Jalan">Surat Jalan</option>
                  <option value="Dokumen Lainnya">Dokumen Pendukung Lainnya</option>
                </select>

                <label className="flex-1 cursor-pointer inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50 text-emerald-800 text-xs font-bold transition">
                  {docUploading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>Pilih File Dokumen (PDF / JPG / PNG)</span>
                  <input
                    type="file"
                    disabled={docUploading}
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Uploaded / Queued Docs List */}
              {uploadedDocs.length === 0 && queuedDocs.length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200/70 text-center text-xs text-slate-400">
                  Belum ada dokumen pendukung dilampirkan.
                </div>
              ) : (
                <div className="space-y-2">
                  {uploadedDocs.map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <FileText className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 truncate">{d.nama_file}</p>
                          <p className="text-[11px] text-slate-500">
                            {d.jenis_dokumen} &bull; {(d.ukuran_file / 1024).toFixed(1)} KB
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDoc({
                              url: `/api/dokumen/${d.id}`,
                              nama_file: d.nama_file,
                              mime_type: d.mime_type,
                              jenis_dokumen: d.jenis_dokumen,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-[11px]"
                        >
                          <Eye className="w-3.5 h-3.5" /> Preview
                        </button>
                        <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-[11px]">
                          <RefreshCw className="w-3.5 h-3.5" /> Ganti
                          <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            onChange={(e) => handleReplaceUploadedDoc(d.id, d.jenis_dokumen, e)}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => handleDeleteUploadedDoc(d.id)}
                          className="p-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600"
                          title="Hapus dokumen"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {queuedDocs.map((qd) => (
                    <div
                      key={qd.localId}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-2xl bg-emerald-50/50 border border-emerald-200 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <FileText className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 truncate">{qd.file.name}</p>
                          <p className="text-[11px] text-emerald-700">
                            {qd.jenis_dokumen} &bull; {(qd.file.size / 1024).toFixed(1)} KB (Siap diunggah)
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDoc({
                              url: qd.previewUrl,
                              nama_file: qd.file.name,
                              mime_type: qd.file.type,
                              jenis_dokumen: qd.jenis_dokumen,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-[11px]"
                        >
                          <Eye className="w-3.5 h-3.5" /> Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveQueuedDoc(qd.localId)}
                          className="p-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600"
                          title="Hapus dokumen"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* D. RINGKASAN TRANSAKSI (Right Sticky Column) */}
          <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
            <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-sm font-extrabold text-slate-900">Ringkasan Transaksi</h2>
                <p className="text-[11px] text-slate-500">Periksa kembali sebelum menyimpan atau mengajukan</p>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Nomor Transaksi</span>
                  <span className="font-mono font-bold text-slate-900">{nomorTransaksi}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Nomor Faktur</span>
                  <span className="font-bold text-slate-900">{nomorFaktur || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Tanggal Pembelian</span>
                  <span className="font-semibold text-slate-800">{tanggal}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Pemasok</span>
                  <span className="font-bold text-slate-900 truncate max-w-[160px]">
                    {selectedSupplier?.nama || '-'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Pembayaran</span>
                  <span className="font-semibold text-slate-800">
                    {metodeBayar} ({statusPembayaran})
                  </span>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Jumlah Jenis Barang</span>
                  <span className="font-bold text-slate-900">{summary.jenisCount} jenis</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Kuantitas</span>
                  <span className="font-bold text-slate-900">{summary.totalQty}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal</span>
                  <span className="font-mono font-semibold text-slate-800">
                    Rp {summary.subtotalSebelumDiskon.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Diskon</span>
                  <span className="font-mono font-semibold text-rose-600">
                    - Rp {summary.totalDiskon.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Pajak</span>
                  <span className="font-mono font-semibold text-slate-800">
                    Rp {summary.totalPajak.toLocaleString('id-ID')}
                  </span>
                </div>
                {summary.extra > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Biaya Tambahan</span>
                    <span className="font-mono font-semibold text-slate-800">
                      Rp {summary.extra.toLocaleString('id-ID')}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Dokumen Terlampir</span>
                  <span className="font-bold text-emerald-700">
                    {uploadedDocs.length + queuedDocs.length} file
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-emerald-600 border border-emerald-700 text-white flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-100">Total Transaksi</span>
                <span className="text-lg font-extrabold font-mono text-white">
                  Rp {summary.grandTotal.toLocaleString('id-ID')}
                </span>
              </div>

              {/* 3 Required Action Buttons */}
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmitPurchase('submit')}
                  className="w-full py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Ajukan Validasi</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmitPurchase('draft')}
                  className="w-full py-2.5 px-4 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold text-xs transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>Simpan Draft</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={resetForm}
                  className="w-full py-2.5 px-4 rounded-2xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition flex items-center justify-center gap-2"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Batal</span>
                </button>
              </div>
            </div>
          </aside>
        </div>

        {/* RIWAYAT & STATUS TRANSAKSI PEMBELIAN */}
        <section className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Riwayat & Status Transaksi Pembelian
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Hanya transaksi berstatus <strong>Draft</strong> atau <strong>Dikembalikan untuk Perbaikan</strong> yang dapat diubah.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari no. transaksi / faktur..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') loadTransactions();
                  }}
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-white font-medium"
              >
                <option value="all">Semua Status</option>
                <option value="Draft">Draft</option>
                <option value="Menunggu Validasi">Menunggu Validasi</option>
                <option value="Dikembalikan untuk Perbaikan">Dikembalikan untuk Perbaikan</option>
                <option value="Ditolak">Ditolak</option>
                <option value="Disetujui">Disetujui</option>
                <option value="Diposting">Diposting</option>
              </select>

              <button
                type="button"
                onClick={loadTransactions}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
              >
                Cari
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                  <th className="py-3.5 px-5">No. Transaksi / Faktur</th>
                  <th className="py-3.5 px-4">Tanggal</th>
                  <th className="py-3.5 px-4">Pemasok</th>
                  <th className="py-3.5 px-4">Item & Dokumen</th>
                  <th className="py-3.5 px-4 text-right">Total</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {listLoading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                      Memuat riwayat transaksi pembelian...
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <ShoppingBag className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      Belum ada transaksi pembelian tercatat.
                    </td>
                  </tr>
                ) : (
                  transactions.map((t) => {
                    const editable = ['Draft', 'Dikembalikan untuk Perbaikan'].includes(
                      t.status_transaksi
                    );
                    return (
                      <tr key={t.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3.5 px-5">
                          <div className="font-mono font-bold text-slate-900">{t.nomor_transaksi}</div>
                          <div className="text-[11px] text-slate-500">Faktur: {t.nomor_faktur || '-'}</div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                          {new Date(t.tanggal).toLocaleDateString('id-ID')}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-800">
                          {t.kontak?.nama || t.pelanggan || '-'}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">
                          <div>{t.details.length} jenis barang</div>
                          <div className="text-[11px] text-slate-400">{t.dokumen.length} dokumen</div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900">
                          Rp {t.total.toLocaleString('id-ID')}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusBadge status={t.status_transaksi} size="xs" />
                          {t.catatan_validasi &&
                            ['Dikembalikan untuk Perbaikan', 'Ditolak'].includes(t.status_transaksi) && (
                              <p className="text-[10px] text-rose-600 mt-1 max-w-[200px] truncate" title={t.catatan_validasi}>
                                Catatan: {t.catatan_validasi}
                              </p>
                            )}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewTx(t)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-[11px]"
                            >
                              Detail
                            </button>
                            {editable && (
                              <button
                                type="button"
                                onClick={() => handleEditTransaction(t)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[11px]"
                              >
                                <Edit2 className="w-3 h-3" /> Edit
                              </button>
                            )}
                            {t.status_transaksi === 'Draft' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteDraft(t)}
                                className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600"
                                title="Hapus Draft"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Modal: Preview Dokumen */}
      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />

      {/* Modal: Hasil Simpan/Ajukan Pesanan */}
      <FeedbackModal
        open={purchaseResult !== null}
        type={purchaseResult?.type ?? 'success'}
        title={purchaseResult?.title ?? ''}
        message={purchaseResult?.message ?? ''}
        details={purchaseResult?.details}
        onClose={() => setPurchaseResult(null)}
      />

      {/* Modal: Tambah Pemasok Cepat */}
      {showAddSupplier && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900">Tambah Pemasok Baru</h3>
              <button onClick={() => setShowAddSupplier(false)} className="p-1.5 rounded-xl hover:bg-slate-100">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleQuickCreateSupplier} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Pemasok *</label>
                <input
                  type="text"
                  required
                  value={newSupplier.nama}
                  onChange={(e) => setNewSupplier({ ...newSupplier, nama: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kontak / Telepon</label>
                <input
                  type="text"
                  value={newSupplier.kontak}
                  onChange={(e) => setNewSupplier({ ...newSupplier, kontak: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat</label>
                <input
                  type="text"
                  value={newSupplier.alamat}
                  onChange={(e) => setNewSupplier({ ...newSupplier, alamat: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddSupplier(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                >
                  Simpan Pemasok
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Tambah Barang Cepat (Manager/Owner) */}
      {showAddItem && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900">Daftarkan Barang Baru</h3>
              <button onClick={() => setShowAddItem(false)} className="p-1.5 rounded-xl hover:bg-slate-100">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleQuickCreateBarang} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Barang *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: BRG-005"
                  value={newItemForm.kode_barang}
                  onChange={(e) => setNewItemForm({ ...newItemForm, kode_barang: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Barang *</label>
                <input
                  type="text"
                  required
                  value={newItemForm.nama_barang}
                  onChange={(e) => setNewItemForm({ ...newItemForm, nama_barang: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Satuan</label>
                  <select
                    value={newItemForm.satuan}
                    onChange={(e) => setNewItemForm({ ...newItemForm, satuan: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  >
                    {satuanList.map((s) => (
                      <option key={s.id} value={s.nama_satuan}>
                        {s.nama_satuan}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Harga Beli Acuan (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={newItemForm.harga_beli}
                    onChange={(e) => setNewItemForm({ ...newItemForm, harga_beli: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddItem(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                >
                  Simpan Barang
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: View Purchase Details */}
      {viewTx && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-base text-slate-900">{viewTx.nomor_transaksi}</h3>
                  <StatusBadge status={viewTx.status_transaksi} size="xs" />
                </div>
                <p className="text-[11px] text-slate-500">Faktur: {viewTx.nomor_faktur || '-'}</p>
              </div>
              <button onClick={() => setViewTx(null)} className="p-1.5 rounded-xl hover:bg-slate-100">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {viewTx.catatan_validasi && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <strong>Catatan Validasi:</strong> {viewTx.catatan_validasi}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <div>
                <span className="text-slate-500">Pemasok:</span>{' '}
                <strong className="text-slate-900">{viewTx.kontak?.nama || viewTx.pelanggan}</strong>
              </div>
              <div>
                <span className="text-slate-500">Tanggal:</span>{' '}
                <strong>{new Date(viewTx.tanggal).toLocaleDateString('id-ID')}</strong>
              </div>
              <div>
                <span className="text-slate-500">Metode Bayar:</span>{' '}
                <strong>{viewTx.metode_bayar} ({viewTx.status_pembayaran})</strong>
              </div>
              <div>
                <span className="text-slate-500">Total:</span>{' '}
                <strong className="font-mono text-emerald-700">Rp {viewTx.total.toLocaleString('id-ID')}</strong>
              </div>
            </div>

            <div className="border border-slate-200 rounded-2xl overflow-x-auto">
              <table className="w-full min-w-[460px] text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                  <tr>
                    <th className="py-2 px-3">Barang</th>
                    <th className="py-2 px-3 text-center">Qty</th>
                    <th className="py-2 px-3 text-right">Harga</th>
                    <th className="py-2 px-3 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewTx.details.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2 px-3 font-medium">
                        {d.kode_barang ? `[${d.kode_barang}] ` : ''}
                        {d.deskripsi_item}
                      </td>
                      <td className="py-2 px-3 text-center">
                        {d.kuantitas} {d.satuan}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        Rp {d.harga_satuan.toLocaleString('id-ID')}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold">
                        Rp {d.subtotal.toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {viewTx.dokumen.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700">Dokumen Pendukung ({viewTx.dokumen.length})</p>
                <div className="flex flex-wrap gap-2">
                  {viewTx.dokumen.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() =>
                        setPreviewDoc({
                          url: `/api/dokumen/${d.id}`,
                          nama_file: d.nama_file,
                          mime_type: d.mime_type,
                          jenis_dokumen: d.jenis_dokumen,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold"
                    >
                      <Eye className="w-3.5 h-3.5 text-emerald-600" />
                      {d.nama_file}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
