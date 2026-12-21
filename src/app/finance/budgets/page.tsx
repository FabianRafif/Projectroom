'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Edit3, X } from 'lucide-react';
import { formatDateID, formatRupiah } from '@/lib/format';
import { ProjectBudget } from '@/lib/types';

interface EnrichedBudget extends ProjectBudget {
  projectName: string;
  projectCode: string;
  realizedAmount: number;
  pendingAmount: number;
  remainingAmount: number;
  usedPercent: number;
}

export default function FinanceBudgetsPage() {
  const [budgets, setBudgets] = useState<EnrichedBudget[]>([]);
  const [editing, setEditing] = useState<EnrichedBudget | null>(null);
  const [newTotal, setNewTotal] = useState('');
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/finance/budgets', { cache: 'no-store' });
    if (res.ok) {
      const d = await res.json();
      setBudgets(d.budgets || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleRevise(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const res = await fetch('/api/finance/budgets', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: editing.projectId,
        totalAmount: Number(newTotal),
        reason,
      }),
    });
    if (res.ok) {
      setEditing(null);
      setReason('');
      await load();
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#111827]">Manajemen Anggaran Project</h1>
        <p className="text-sm text-[#6B7280]">
          Pantau serapan anggaran per project, revisi dengan histori tercatat, dan peringatan batas anggaran.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {budgets.map((b) => {
          const isExceeded = b.usedPercent >= 100;
          const isNear = b.usedPercent >= b.warningThresholdPercent && !isExceeded;

          return (
            <div
              key={b.id}
              className="bg-white border border-[#ECEEF2] rounded-2xl p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-mono text-[#F26B27]">{b.projectCode}</div>
                  <h2 className="text-base font-bold text-[#111827]">{b.projectName}</h2>
                </div>
                <button
                  onClick={() => {
                    setEditing(b);
                    setNewTotal(String(b.totalAmount));
                  }}
                  className="px-3 py-1.5 rounded-xl border border-[#ECEEF2] text-xs font-semibold flex items-center gap-1 hover:bg-[#F8F9FA]"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Revisi</span>
                </button>
              </div>

              {(isExceeded || isNear) && (
                <div
                  className={`p-2.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
                    isExceeded ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    {isExceeded
                      ? `Anggaran terlampaui (${b.usedPercent}%).`
                      : `Penggunaan anggaran mendekati batas (${b.usedPercent}%).`}
                  </span>
                </div>
              )}

              <div className="w-full h-2.5 bg-[#F8F9FA] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    isExceeded ? 'bg-red-600' : isNear ? 'bg-amber-500' : 'bg-[#F26B27]'
                  }`}
                  style={{ width: `${Math.min(100, b.usedPercent)}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <div className="text-[#6B7280]">Anggaran Aktif</div>
                  <div className="font-bold text-[#111827]">{formatRupiah(b.totalAmount)}</div>
                </div>
                <div>
                  <div className="text-[#6B7280]">Realisasi Pengeluaran</div>
                  <div className="font-bold text-[#111827]">{formatRupiah(b.realizedAmount)}</div>
                </div>
                <div>
                  <div className="text-[#6B7280]">Sisa Anggaran</div>
                  <div
                    className={`font-bold ${
                      b.remainingAmount < 0 ? 'text-red-600' : 'text-[#F26B27]'
                    }`}
                  >
                    {formatRupiah(b.remainingAmount)}
                  </div>
                </div>
                <div>
                  <div className="text-[#6B7280]">Pengajuan Belum Realisasi</div>
                  <div className="font-semibold text-amber-700">
                    {formatRupiah(b.pendingAmount)}
                  </div>
                </div>
              </div>

              {b.revisions.length > 0 && (
                <div className="pt-3 border-t border-[#ECEEF2] space-y-1">
                  <div className="text-[11px] font-semibold text-[#6B7280]">
                    Riwayat Revisi Terakhir:
                  </div>
                  {b.revisions.slice(0, 2).map((rev) => (
                    <div key={rev.id} className="text-[11px] text-[#6B7280]">
                      {formatDateID(rev.createdAt)}: {formatRupiah(rev.previousAmount)} →{' '}
                      <strong className="text-[#111827]">{formatRupiah(rev.newAmount)}</strong> ({rev.reason})
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {editing && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 border border-[#ECEEF2]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#111827]">Revisi Anggaran Project</h3>
              <button onClick={() => setEditing(null)}>
                <X className="w-5 h-5 text-[#6B7280]" />
              </button>
            </div>
            <p className="text-xs text-[#6B7280] mb-3">{editing.projectName}</p>
            <form onSubmit={handleRevise} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Anggaran Baru (Rp)</label>
                <input
                  type="number"
                  required
                  min="0"
                  value={newTotal}
                  onChange={(e) => setNewTotal(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Alasan Revisi (Wajib)</label>
                <textarea
                  required
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Contoh: Penambahan lingkup pekerjaan taman"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#F26B27] text-white font-semibold text-sm"
              >
                Simpan Revisi Anggaran
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
