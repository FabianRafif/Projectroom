'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Mail, ArrowRight, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';

const DEMO_ACCOUNTS = [
  { label: 'Owner', name: 'Adi Pratama', email: 'adi@projekroom.id', target: 'Project + Finance Web' },
  { label: 'Finance', name: 'Siti Rahma', email: 'siti@projekroom.id', target: 'Finance Web' },
  { label: 'PM', name: 'Rizky Maulana', email: 'rizky@projekroom.id', target: 'Project Web' },
  { label: 'Supervisor', name: 'Andi Wijaya', email: 'andi@projekroom.id', target: 'Project Web' },
  { label: 'Procurement', name: 'Budi Santoso', email: 'budi@projekroom.id', target: 'Project Web' },
  { label: 'Staff', name: 'Deni Kurniawan', email: 'deni@projekroom.id', target: 'Project Web' },
];

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, refreshUser } = useAuth();
  const [email, setEmail] = useState('adi@projekroom.id');
  const [password, setPassword] = useState('projekroom123');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      router.replace(user.role === 'finance' ? '/finance' : '/mobile');
    }
  }, [loading, user, router]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Login gagal.');
        return;
      }

      await refreshUser();
      if (data.user.role === 'finance') {
        router.replace('/finance');
      } else {
        router.replace('/mobile');
      }
    } catch {
      setError('Tidak dapat terhubung ke server.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#ECEEF2] p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-2xl bg-[#111827] text-white font-bold text-lg flex items-center justify-center relative">
            PR
            <span className="w-2.5 h-2.5 rounded-full bg-[#F26B27] absolute -top-0.5 -right-0.5 ring-2 ring-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#111827] tracking-tight">ProjekRoom</h1>
            <p className="text-xs text-[#6B7280]">Manajemen Project & Keuangan Terpadu</p>
          </div>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#111827] mb-1.5">
              Email Akun
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="nama@projekroom.id"
                className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#ECEEF2] bg-[#F8F9FA] focus:bg-white focus:outline-none focus:border-[#F26B27]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#111827] mb-1.5">
              Kata Sandi
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#ECEEF2] bg-[#F8F9FA] focus:bg-white focus:outline-none focus:border-[#F26B27]"
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-[#F26B27] hover:bg-[#D95B1C] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 shadow-sm"
          >
            {submitting ? 'Memproses...' : 'Masuk ke ProjekRoom'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#ECEEF2]">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#6B7280] mb-2.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#F26B27]" />
            <span>Akun Demo (Kata sandi: projekroom123)</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword('projekroom123');
                }}
                className={`text-left p-2.5 rounded-xl border text-xs transition-colors ${
                  email === acc.email
                    ? 'border-[#F26B27] bg-[#FFF3EC]'
                    : 'border-[#ECEEF2] hover:bg-[#F8F9FA]'
                }`}
              >
                <div className="font-semibold text-[#111827]">{acc.label}</div>
                <div className="text-[11px] text-[#6B7280] truncate">{acc.name}</div>
                <div className="text-[10px] text-[#F26B27] font-medium mt-0.5">{acc.target}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
