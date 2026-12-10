'use client';

import React, { useEffect, useState } from 'react';
import {
  PlusCircle,
  CheckCircle2,
  AlertCircle,
  Edit2,
  Trash2,
  X,
  Loader2,
  ShieldAlert,
  UserCheck,
  UserX,
} from 'lucide-react';
import { UserRole } from '@/lib/types';
import { StatusBadge } from './StatusBadge';

export interface MemberItem {
  id: string;
  id_organisasi: string;
  username: string;
  nama_lengkap: string;
  role: UserRole;
  is_active: boolean;
  deleted_at?: string | null;
  created_at: string;
  activity_count?: number;
}

interface EmployeeManagerSectionProps {
  currentUserId: string;
  namaUsaha: string;
}

export default function EmployeeManagerSection({
  currentUserId,
  namaUsaha,
}: EmployeeManagerSectionProps) {
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);

  const [newMember, setNewMember] = useState({
    username: '',
    password: '',
    nama_lengkap: '',
    role: 'Staff' as 'Manager' | 'Staff',
  });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Edit modal
  const [editTarget, setEditTarget] = useState<MemberItem | null>(null);
  const [editForm, setEditForm] = useState({
    nama_lengkap: '',
    username: '',
    role: 'Staff' as UserRole,
    password: '',
    is_active: true,
  });
  const [editSubmitting, setEditSubmitting] = useState(false);

  // Delete confirmation modal (Section 9A)
  const [deleteTarget, setDeleteTarget] = useState<MemberItem | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  const loadMembers = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/organization/members');
      const data = await res.json();
      if (res.ok && data.members) {
        setMembers(data.members);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMembers();
  }, []);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/organization/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newMember),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menambahkan karyawan.');

      setFeedback({ type: 'success', text: data.message || 'Karyawan berhasil ditambahkan.' });
      setNewMember({ username: '', password: '', nama_lengkap: '', role: 'Staff' });
      setShowAddForm(false);
      loadMembers();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menambahkan karyawan.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (m: MemberItem) => {
    setEditTarget(m);
    setEditForm({
      nama_lengkap: m.nama_lengkap,
      username: m.username,
      role: m.role,
      password: '',
      is_active: m.is_active,
    });
  };

  const handleUpdateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditSubmitting(true);
    setFeedback(null);

    try {
      const res = await fetch('/api/organization/members', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editTarget.id,
          nama_lengkap: editForm.nama_lengkap,
          username: editForm.username,
          role: editForm.role,
          password: editForm.password || undefined,
          is_active: editForm.is_active,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memperbarui data karyawan.');

      setFeedback({ type: 'success', text: data.message });
      setEditTarget(null);
      loadMembers();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui data karyawan.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteSubmitting(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/organization/members?id=${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus karyawan.');

      setFeedback({ type: 'success', text: data.message });
      setDeleteTarget(null);
      loadMembers();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus karyawan.';
      setFeedback({ type: 'error', text: msg });
      setDeleteTarget(null);
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const roleDisplay = (r: UserRole) =>
    r === 'Owner' ? 'Pemilik (Owner)' : r === 'Manager' ? 'Manajer' : 'Kasir / Staf';

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">
            Pengelolaan Karyawan & Hak Akses
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Tambah, ubah role, nonaktifkan, atau hapus akun staf kasir & manajer untuk{' '}
            <strong>{namaUsaha}</strong>.
          </p>
        </div>

        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition"
        >
          <PlusCircle className="w-4 h-4" />
          {showAddForm ? 'Tutup Formulir' : 'Tambah Karyawan Baru'}
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border flex items-center justify-between text-xs font-semibold ${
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

      {/* Add Member Form */}
      {showAddForm && (
        <form onSubmit={handleAddMember} className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Formulir Karyawan Baru
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap</label>
              <input
                type="text"
                required
                placeholder="Contoh: Rina Kasir"
                value={newMember.nama_lengkap}
                onChange={(e) => setNewMember({ ...newMember, nama_lengkap: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
              <input
                type="text"
                required
                placeholder="rina_kasir"
                value={newMember.username}
                onChange={(e) => setNewMember({ ...newMember, username: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                placeholder="Min. 6 karakter"
                value={newMember.password}
                onChange={(e) => setNewMember({ ...newMember, password: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Peran (Role)</label>
              <select
                value={newMember.role}
                onChange={(e) =>
                  setNewMember({ ...newMember, role: e.target.value as 'Manager' | 'Staff' })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
              >
                <option value="Staff">Kasir / Staf</option>
                <option value="Manager">Manajer</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition inline-flex items-center gap-1.5"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Simpan Karyawan
            </button>
          </div>
        </form>
      )}

      {/* Employee List */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
              <th className="py-3 px-4">Nama Karyawan</th>
              <th className="py-3 px-4">Username</th>
              <th className="py-3 px-4">Role</th>
              <th className="py-3 px-4">Riwayat Aktivitas</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                  Memuat daftar karyawan...
                </td>
              </tr>
            ) : members.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400">
                  Belum ada data karyawan terdaftar.
                </td>
              </tr>
            ) : (
              members.map((m) => {
                const isSelf = m.id === currentUserId;
                return (
                  <tr key={m.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4 font-bold text-slate-900">
                      <div className="flex items-center gap-2">
                        <span>{m.nama_lengkap}</span>
                        {isSelf && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Akun Anda
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-mono">@{m.username}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          m.role === 'Owner'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : m.role === 'Manager'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {roleDisplay(m.role)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {m.activity_count ?? 0} aktivitas tercatat
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={m.is_active ? 'Aktif' : 'Nonaktif'} size="xs" />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => openEditModal(m)}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition"
                          title="Ubah informasi / role karyawan"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {!isSelf && (
                          <button
                            onClick={() => setDeleteTarget(m)}
                            className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 transition"
                            title="Hapus atau nonaktifkan karyawan"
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

      {/* Edit Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h4 className="font-extrabold text-base text-slate-900">Ubah Informasi Karyawan</h4>
                <p className="text-[11px] text-slate-500">@{editTarget.username}</p>
              </div>
              <button
                onClick={() => setEditTarget(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateMember} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={editForm.nama_lengkap}
                  onChange={(e) => setEditForm({ ...editForm, nama_lengkap: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
                <input
                  type="text"
                  required
                  value={editForm.username}
                  onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Role Karyawan</label>
                <select
                  value={editForm.role}
                  disabled={editTarget.id === currentUserId}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value as UserRole })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white disabled:bg-slate-100"
                >
                  <option value="Staff">Kasir / Staf</option>
                  <option value="Manager">Manajer</option>
                  <option value="Owner">Pemilik (Owner)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password Baru (Opsional)
                </label>
                <input
                  type="password"
                  minLength={6}
                  placeholder="Kosongkan jika tidak ingin mengganti password"
                  value={editForm.password}
                  onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              {editTarget.id !== currentUserId && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-xs font-semibold text-slate-700">Status Akses Akun</span>
                  <button
                    type="button"
                    onClick={() => setEditForm({ ...editForm, is_active: !editForm.is_active })}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold border transition ${
                      editForm.is_active
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    {editForm.is_active ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" /> Aktif
                      </>
                    ) : (
                      <>
                        <UserX className="w-3.5 h-3.5" /> Nonaktif
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  {editSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Popup (Section 9A) */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center flex-shrink-0">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-extrabold text-base text-slate-900">
                  Konfirmasi Penghapusan Karyawan
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tinjau detail akun berikut sebelum mencabut akses sistem.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Nama Karyawan:</span>
                <span className="font-bold text-slate-900">{deleteTarget.nama_lengkap}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Username / Identitas:</span>
                <span className="font-mono font-bold text-slate-800">@{deleteTarget.username}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Role Karyawan:</span>
                <span className="font-bold text-slate-800">{roleDisplay(deleteTarget.role)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Riwayat Transaksi/Aktivitas:</span>
                <span className="font-bold text-slate-800">
                  {deleteTarget.activity_count ?? 0} catatan
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs leading-relaxed">
              <strong>Peringatan:</strong> Akses login dan seluruh hak akses karyawan ini akan dicabut segera.
              {(deleteTarget.activity_count ?? 0) > 0
                ? ' Karena karyawan memiliki riwayat transaksi/validasi, sistem akan melakukan penonaktifan (soft delete) agar riwayat transaksi dan jejak Audit Trail tetap terjaga.'
                : ' Karena belum memiliki riwayat transaksi, akun ini dapat dihapus secara permanen tanpa menghilangkan audit log sistem.'}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleteSubmitting}
                onClick={handleConfirmDelete}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-600/20 inline-flex items-center gap-1.5"
              >
                {deleteSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Konfirmasi Penghapusan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
