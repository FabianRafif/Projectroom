'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { formatDateID, formatRupiah } from '@/lib/format';
import { ExpenseRequest } from '@/lib/types';

export default function MobileApprovalsPage() {
  const { lastEvent } = useAuth();
  const [requests, setRequests] = useState<Array<ExpenseRequest & { projectName: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadRequests = useCallback(async () => {
    try {
      const res = await fetch('/api/finance/requests', { cache: 'no-store' });
      if (res.ok) {
        const d = await res.json();
        setRequests(d.requests || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  useEffect(() => {
    if (lastEvent) loadRequests();
  }, [lastEvent, loadRequests]);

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
    await loadRequests();
  }

  const pending = requests.filter(
    (r) => r.approvalStatus === 'menunggu_persetujuan' || r.approvalStatus === 'menunggu_owner'
  );

  return (
    <div className="px-4 pt-5 pb-6 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[#0F172A]">Persetujuan Pengeluaran</h1>
        <p className="text-xs text-[#64748B]">
          {pending.length} pengajuan menunggu keputusan
        </p>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="text-xs text-[#64748B]">Memuat pengajuan...</div>
      ) : pending.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 text-center text-xs text-[#64748B]">
          Tidak ada pengajuan yang menunggu persetujuan.
        </div>
      ) : (
        <div className="space-y-3">
          {pending.map((r) => (
            <div
              key={r.id}
              className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-medium text-[#F26B27]">
                    {r.projectName} · {r.requestNumber}
                  </div>
                  <h2 className="text-sm font-bold text-[#0F172A]">{r.title}</h2>
                  <p className="text-[11px] text-[#64748B]">
                    Oleh {r.requesterName} · {formatDateID(r.createdAt)}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold text-[#0F172A]">
                    {formatRupiah(r.estimatedAmount)}
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium">
                    {r.approvalStatus === 'menunggu_owner' ? 'Perlu Owner' : 'Menunggu'}
                  </span>
                </div>
              </div>

              {rejectId === r.id ? (
                <div className="space-y-2 pt-2 border-t border-[#E5E7EB]">
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Wajib isi alasan penolakan..."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#E5E7EB]"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => decide(r.id, 'rejected', rejectReason)}
                      className="flex-1 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold"
                    >
                      Konfirmasi Tolak
                    </button>
                    <button
                      onClick={() => setRejectId(null)}
                      className="px-3 py-2 rounded-xl border border-[#E5E7EB] text-xs"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2 pt-2 border-t border-[#E5E7EB]">
                  <button
                    onClick={() => decide(r.id, 'approved')}
                    className="flex-1 py-2 rounded-xl bg-[#F26B27] text-white text-xs font-semibold flex items-center justify-center gap-1 hover:bg-[#D95B1C]"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Setujui</span>
                  </button>
                  <button
                    onClick={() => setRejectId(r.id)}
                    className="flex-1 py-2 rounded-xl border border-red-200 text-red-700 text-xs font-semibold flex items-center justify-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Tolak</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
