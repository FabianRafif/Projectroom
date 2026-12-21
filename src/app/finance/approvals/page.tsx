'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, Check, X } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { formatDateID, formatRupiah } from '@/lib/format';
import { ExpenseRequest } from '@/lib/types';

export default function FinanceApprovalsPage() {
  const { lastEvent } = useAuth();
  const [requests, setRequests] = useState<Array<ExpenseRequest & { projectName: string }>>([]);
  const [tab, setTab] = useState<'pending' | 'history'>('pending');
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [realizeItem, setRealizeItem] = useState<(ExpenseRequest & { projectName: string }) | null>(null);
  const [realizeAmount, setRealizeAmount] = useState('');
  const [realizeAccount, setRealizeAccount] = useState('acc-1');
  const [errorMsg, setErrorMsg] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/finance/requests', { cache: 'no-store' });
    if (res.ok) {
      const d = await res.json();
      setRequests(d.requests || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (lastEvent) load();
  }, [lastEvent, load]);

  async function decide(requestId: string, decision: 'approved' | 'rejected', reason?: string) {
    setErrorMsg('');
    const res = await fetch('/api/finance/requests', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId, decision, reason }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErrorMsg(d.error || 'Gagal memproses persetujuan.');
      return;
    }
    setRejectId(null);
    setRejectReason('');
    await load();
  }

  async function handleRealize(e: React.FormEvent) {
    e.preventDefault();
    if (!realizeItem) return;
    setErrorMsg('');
    const res = await fetch('/api/finance/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: realizeItem.projectId,
        expenseRequestId: realizeItem.id,
        title: realizeItem.title,
        category: realizeItem.category,
        supplierName: realizeItem.supplierName,
        amount: Number(realizeAmount) || realizeItem.estimatedAmount,
        cashAccountId: realizeAccount,
        idempotencyKey: `realize-${realizeItem.id}`,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErrorMsg(d.error || 'Gagal merealisasikan pengeluaran.');
      return;
    }
    setRealizeItem(null);
    await load();
  }

  const pendingList = requests.filter(
    (r) => r.approvalStatus === 'menunggu_persetujuan' || r.approvalStatus === 'menunggu_owner'
  );
  const historyList = requests.filter(
    (r) => r.approvalStatus !== 'menunggu_persetujuan' && r.approvalStatus !== 'menunggu_owner'
  );
  const shown = tab === 'pending' ? pendingList : historyList;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#111827]">Persetujuan Pengeluaran</h1>
        <p className="text-sm text-[#6B7280]">
          Verifikasi pengajuan dari lapangan, setujui/tolak dengan alasan, lalu realisasikan pembayaran.
        </p>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      <div className="flex items-center gap-2">
        <button
          onClick={() => setTab('pending')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold ${
            tab === 'pending' ? 'bg-[#111827] text-white' : 'bg-white border border-[#ECEEF2]'
          }`}
        >
          Pengajuan Masuk ({pendingList.length})
        </button>
        <button
          onClick={() => setTab('history')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold ${
            tab === 'history' ? 'bg-[#111827] text-white' : 'bg-white border border-[#ECEEF2]'
          }`}
        >
          Riwayat Persetujuan ({historyList.length})
        </button>
      </div>

      <div className="space-y-3">
        {shown.length === 0 ? (
          <div className="bg-white border border-[#ECEEF2] rounded-2xl p-8 text-center text-sm text-[#6B7280]">
            Tidak ada data pengajuan pada kategori ini.
          </div>
        ) : (
          shown.map((r) => (
            <div
              key={r.id}
              className="bg-white border border-[#ECEEF2] rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-semibold text-[#F26B27]">{r.requestNumber}</span>
                  <span className="text-[#6B7280]">·</span>
                  <span className="font-semibold text-[#111827]">{r.projectName}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#F8F9FA] text-[#6B7280]">
                    {r.category}
                  </span>
                </div>
                <h3 className="text-base font-bold text-[#111827]">{r.title}</h3>
                <p className="text-xs text-[#6B7280]">
                  Diajukan oleh <strong className="text-[#111827]">{r.requesterName}</strong> ({r.requesterRole}) pada{' '}
                  {formatDateID(r.createdAt)} {r.supplierName ? `· Supplier: ${r.supplierName}` : ''}
                </p>
                {r.notes && <p className="text-xs text-[#6B7280] italic">&ldquo;{r.notes}&rdquo;</p>}
                {r.rejectionReason && (
                  <p className="text-xs text-red-600 font-medium">Alasan ditolak: {r.rejectionReason}</p>
                )}
              </div>

              <div className="flex flex-col items-end gap-2 shrink-0">
                <div className="text-lg font-bold text-[#111827]">
                  {formatRupiah(r.estimatedAmount)}
                </div>

                {tab === 'pending' ? (
                  rejectId === r.id ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Alasan penolakan..."
                        className="px-3 py-1.5 text-xs rounded-xl border border-[#ECEEF2]"
                      />
                      <button
                        onClick={() => decide(r.id, 'rejected', rejectReason)}
                        className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-semibold"
                      >
                        Tolak
                      </button>
                      <button
                        onClick={() => setRejectId(null)}
                        className="px-2.5 py-1.5 rounded-xl border border-[#ECEEF2] text-xs"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => decide(r.id, 'approved')}
                        className="px-3.5 py-2 rounded-xl bg-[#F26B27] text-white text-xs font-semibold flex items-center gap-1 hover:bg-[#D95B1C]"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Setujui</span>
                      </button>
                      <button
                        onClick={() => setRejectId(r.id)}
                        className="px-3.5 py-2 rounded-xl border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-1 hover:bg-red-50"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Tolak</span>
                      </button>
                    </div>
                  )
                ) : (
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        r.approvalStatus === 'disetujui'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {r.approvalStatus === 'disetujui' ? 'Disetujui' : 'Ditolak'}
                    </span>
                    {r.approvalStatus === 'disetujui' && r.paymentStatus === 'belum_dibayar' && (
                      <button
                        onClick={() => {
                          setRealizeItem(r);
                          setRealizeAmount(String(r.estimatedAmount));
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#F26B27] text-white text-xs font-semibold flex items-center gap-1"
                      >
                        <Banknote className="w-3.5 h-3.5" />
                        <span>Realisasikan Bayar</span>
                      </button>
                    )}
                    {r.paymentStatus === 'sudah_dibayar' && (
                      <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                        Sudah Direalisasikan
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal Realisasi Pembayaran */}
      {realizeItem && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 border border-[#ECEEF2]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#111827]">Realisasi Pengeluaran</h3>
              <button onClick={() => setRealizeItem(null)}>
                <X className="w-5 h-5 text-[#6B7280]" />
              </button>
            </div>
            <p className="text-xs text-[#6B7280] mb-4">
              {realizeItem.requestNumber} — {realizeItem.title}
            </p>
            <form onSubmit={handleRealize} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Nominal Realisasi Aktual (Rp)</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={realizeAmount}
                  onChange={(e) => setRealizeAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Sumber Akun Kas</label>
                <select
                  value={realizeAccount}
                  onChange={(e) => setRealizeAccount(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2] bg-white"
                >
                  <option value="acc-1">BCA Operasional Utama</option>
                  <option value="acc-2">Kas Kecil Lapangan</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#F26B27] text-white font-semibold text-sm"
              >
                Verifikasi & Catat ke Buku Kas
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
