'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Shield, UserCheck, UserX, X } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { RoleCode, SafeUser } from '@/lib/types';

export default function MobileTeamPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('projekroom123');
  const [role, setRole] = useState<RoleCode>('staff');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/users', { cache: 'no-store' });
    if (res.ok) {
      const d = await res.json();
      setUsers(d.users || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (user?.role !== 'owner') {
    return (
      <div className="p-6 text-center text-sm text-[#6B7280]">
        Hanya Owner yang dapat mengelola daftar pengguna dan role.
      </div>
    );
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const res = await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName, email, password, role }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || 'Gagal menambahkan pengguna.');
      return;
    }
    setFullName('');
    setEmail('');
    setPassword('projekroom123');
    setShowAdd(false);
    await load();
  }

  async function handleRoleChange(userId: string, newRole: RoleCode) {
    await fetch('/api/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, role: newRole }),
    });
    await load();
  }

  async function handleToggleActive(target: SafeUser) {
    await fetch('/api/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: target.id, isActive: !target.isActive }),
    });
    await load();
  }

  return (
    <div className="px-4 md:px-6 pt-5 pb-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#111827]">Kelola Tim & Akun</h1>
          <p className="text-xs text-[#6B7280]">
            Tambah anggota baru dan atur role akses ({users.length} akun terdaftar)
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="px-4 py-2 rounded-full bg-[#F26B27] hover:bg-[#D95B1C] text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Orang</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {users.map((u) => (
          <div
            key={u.id}
            className="bg-white border border-[#ECEEF2] rounded-2xl p-4 flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#111827] truncate">{u.fullName}</div>
                <div className="text-xs text-[#6B7280] truncate">{u.email}</div>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                  u.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                }`}
              >
                {u.isActive ? 'Aktif' : 'Nonaktif'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#ECEEF2]">
              <div className="flex items-center gap-1.5 flex-1">
                <Shield className="w-3.5 h-3.5 text-[#F26B27] shrink-0" />
                <select
                  value={u.role}
                  disabled={u.id === user.id}
                  onChange={(e) => handleRoleChange(u.id, e.target.value as RoleCode)}
                  className="w-full px-2 py-1 text-xs rounded-lg border border-[#ECEEF2] bg-[#F8F9FA] disabled:opacity-60"
                >
                  <option value="owner">Owner / Super Admin</option>
                  <option value="finance">Finance</option>
                  <option value="pm">Project Manager</option>
                  <option value="supervisor">Supervisor / Mandor</option>
                  <option value="procurement">Procurement / Logistik</option>
                  <option value="staff">Staff / Worker</option>
                </select>
              </div>
              {u.id !== user.id && (
                <button
                  onClick={() => handleToggleActive(u)}
                  className="p-1.5 rounded-lg border border-[#ECEEF2] text-[#6B7280] hover:text-[#111827]"
                  title={u.isActive ? 'Nonaktifkan Akun' : 'Aktifkan Akun'}
                >
                  {u.isActive ? <UserX className="w-4 h-4 text-red-600" /> : <UserCheck className="w-4 h-4 text-emerald-600" />}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 border border-[#ECEEF2]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#111827]">Tambah Akun Anggota Baru</h3>
              <button onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5 text-[#6B7280]" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Contoh: Joko Susilo"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="joko@projekroom.id"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Kata Sandi</label>
                  <input
                    type="text"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as RoleCode)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2] bg-white"
                  >
                    <option value="pm">Project Manager</option>
                    <option value="supervisor">Supervisor / Mandor</option>
                    <option value="procurement">Procurement / Logistik</option>
                    <option value="staff">Staff / Worker</option>
                    <option value="finance">Finance</option>
                  </select>
                </div>
              </div>
              {error && (
                <div className="p-2.5 rounded-xl bg-red-50 text-xs text-red-700">{error}</div>
              )}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#F26B27] hover:bg-[#D95B1C] text-white font-semibold text-sm"
              >
                Simpan Akun Baru
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
