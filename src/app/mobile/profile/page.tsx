'use client';

import React from 'react';
import Link from 'next/link';
import { Monitor, LogOut, Shield, Users } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';

export default function MobileProfilePage() {
  const { user, logout } = useAuth();
  if (!user) return null;

  return (
    <div className="px-4 pt-5 pb-6 space-y-4">
      <h1 className="text-xl font-bold text-[#0F172A]">Profil Akun</h1>

      <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-[#111827] text-white font-bold text-lg flex items-center justify-center">
          {user.fullName
            .split(' ')
            .map((w) => w[0])
            .slice(0, 2)
            .join('')
            .toUpperCase()}
        </div>
        <div>
          <h2 className="text-base font-bold text-[#111827]">{user.fullName}</h2>
          <p className="text-xs text-[#6B7280]">{user.email}</p>
          <span className="inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full bg-[#FFF3EC] text-[#F26B27] text-[11px] font-semibold">
            <Shield className="w-3 h-3" />
            {user.roleLabel}
          </span>
        </div>
      </div>

      {user.role === 'owner' && (
        <div className="space-y-3">
          <Link
            href="/mobile/team"
            className="flex items-center justify-between bg-white border border-[#ECEEF2] rounded-2xl p-4 hover:border-[#F26B27]"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFF3EC] text-[#F26B27] flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-[#111827]">Kelola Tim & Tambah Orang</div>
                <div className="text-xs text-[#6B7280]">Buat akun anggota baru & atur role</div>
              </div>
            </div>
          </Link>
          <Link
            href="/finance"
            className="flex items-center justify-between bg-white border border-[#ECEEF2] rounded-2xl p-4 hover:border-[#F26B27]"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFF3EC] text-[#F26B27] flex items-center justify-center">
                <Monitor className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-[#111827]">Buka Web App Finance</div>
                <div className="text-xs text-[#6B7280]">Dashboard keuangan & laporan lengkap</div>
              </div>
            </div>
          </Link>
        </div>
      )}

      <button
        onClick={logout}
        className="w-full py-3 px-4 rounded-2xl bg-white border border-red-200 text-red-600 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-red-50"
      >
        <LogOut className="w-4 h-4" />
        <span>Keluar dari Akun</span>
      </button>
    </div>
  );
}
