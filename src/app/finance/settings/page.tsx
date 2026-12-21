'use client';

import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { formatRupiah } from '@/lib/format';

export default function FinanceSettingsPage() {
  const { user } = useAuth();
  const [threshold, setThreshold] = useState('10000000');
  const [warningPercent, setWarningPercent] = useState('80');
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/finance/settings', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.settings) {
          setThreshold(String(d.settings.ownerApprovalThreshold));
          setWarningPercent(String(d.settings.budgetWarningPercent));
        }
      });
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaved('');
    setError('');

    const payload: Record<string, number> = {
      budgetWarningPercent: Number(warningPercent),
    };
    if (user?.role === 'owner') {
      payload.ownerApprovalThreshold = Number(threshold);
    }

    const res = await fetch('/api/finance/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || 'Gagal menyimpan pengaturan.');
      return;
    }
    setSaved('Pengaturan keuangan berhasil disimpan.');
  }

  return (
    <div className="max-w-xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#111827]">Pengaturan Keuangan</h1>
        <p className="text-sm text-[#6B7280]">
          Konfigurasi batas otorisasi persetujuan pengeluaran dan ambang peringatan anggaran.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white border border-[#ECEEF2] rounded-2xl p-6 space-y-4"
      >
        <div>
          <label className="block text-xs font-semibold text-[#111827] mb-1">
            Batas Nominal Approval Finance (Rp)
          </label>
          <input
            type="number"
            min="0"
            disabled={user?.role !== 'owner'}
            value={threshold}
            onChange={(e) => setThreshold(e.target.value)}
            className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#ECEEF2] disabled:bg-[#F8F9FA]"
          />
          <p className="text-xs text-[#6B7280] mt-1">
            Pengajuan di atas {formatRupiah(Number(threshold) || 0)} otomatis memerlukan persetujuan Owner.
            {user?.role !== 'owner' && ' (Hanya dapat diubah oleh Owner)'}
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#111827] mb-1">
            Peringatan Penggunaan Anggaran (%)
          </label>
          <input
            type="number"
            min="10"
            max="100"
            value={warningPercent}
            onChange={(e) => setWarningPercent(e.target.value)}
            className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#ECEEF2]"
          />
          <p className="text-xs text-[#6B7280] mt-1">
            Sistem mengirim notifikasi peringatan saat realisasi mencapai persentase ini.
          </p>
        </div>

        {saved && (
          <div className="p-3 rounded-xl bg-emerald-50 text-xs text-emerald-700 font-medium">
            {saved}
          </div>
        )}
        {error && (
          <div className="p-3 rounded-xl bg-red-50 text-xs text-red-700 font-medium">{error}</div>
        )}

        <button
          type="submit"
          className="px-4 py-2.5 rounded-xl bg-[#F26B27] text-white text-sm font-semibold flex items-center gap-2 hover:bg-[#D95B1C]"
        >
          <Save className="w-4 h-4" />
          <span>Simpan Pengaturan</span>
        </button>
      </form>
    </div>
  );
}
