'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, X } from 'lucide-react';
import { formatDateID, formatRupiah } from '@/lib/format';

interface PayableRow {
  id: string;
  transactionNumber: string;
  projectName: string;
  supplierName: string;
  title: string;
  amount: number;
  paidAmount: number;
  remainingPayable: number;
  dueDate?: string;
}

export default function FinancePayablesPage() {
  const [payables, setPayables] = useState<PayableRow[]>([]);
  const [selected, setSelected] = useState<PayableRow | null>(null);
  const [payAmount, setPayAmount] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/finance/summary', { cache: 'no-store' });
    if (res.ok) {
      const d = await res.json();
      setPayables(d.payables || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handlePay(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    const res = await fetch('/api/finance/expenses', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        expenseId: selected.id,
        action: 'pay_payable',
        payAmount: Number(payAmount),
      }),
    });
    if (res.ok) {
      setSelected(null);
      await load();
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#111827]">Manajemen Hutang Supplier</h1>
        <p className="text-sm text-[#6B7280]">
          Pantau sisa kewajiban pembayaran ke supplier dan catat pelunasan bertahap.
        </p>
      </div>

      <div className="bg-white border border-[#ECEEF2] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8F9FA] text-xs text-[#6B7280] uppercase">
              <tr>
                <th className="px-5 py-3">No. Transaksi</th>
                <th className="px-5 py-3">Supplier & Project</th>
                <th className="px-5 py-3">Jatuh Tempo</th>
                <th className="px-5 py-3 text-right">Total Hutang</th>
                <th className="px-5 py-3 text-right">Sudah Dibayar</th>
                <th className="px-5 py-3 text-right">Sisa Hutang</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF2]">
              {payables.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-xs text-[#6B7280]">
                    Tidak ada hutang supplier yang belum lunas.
                  </td>
                </tr>
              ) : (
                payables.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-3 font-mono text-xs font-bold">{p.transactionNumber}</td>
                    <td className="px-5 py-3">
                      <div className="font-semibold text-[#111827]">{p.supplierName || '-'}</div>
                      <div className="text-xs text-[#6B7280]">
                        {p.projectName} · {p.title}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-xs text-[#6B7280]">
                      {p.dueDate ? formatDateID(p.dueDate) : '-'}
                    </td>
                    <td className="px-5 py-3 text-right">{formatRupiah(p.amount)}</td>
                    <td className="px-5 py-3 text-right text-emerald-700">
                      {formatRupiah(p.paidAmount)}
                    </td>
                    <td className="px-5 py-3 text-right font-bold text-red-600">
                      {formatRupiah(p.remainingPayable)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => {
                          setSelected(p);
                          setPayAmount(String(p.remainingPayable));
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#F26B27] text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Banknote className="w-3.5 h-3.5" />
                        <span>Bayar</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl p-6 border border-[#ECEEF2]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#111827]">Pembayaran Hutang</h3>
              <button onClick={() => setSelected(null)}>
                <X className="w-5 h-5 text-[#6B7280]" />
              </button>
            </div>
            <p className="text-xs text-[#6B7280] mb-3">
              {selected.supplierName} — Sisa: {formatRupiah(selected.remainingPayable)}
            </p>
            <form onSubmit={handlePay} className="space-y-3">
              <input
                type="number"
                required
                min="1"
                max={selected.remainingPayable}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#F26B27] text-white font-semibold text-sm"
              >
                Catat Pembayaran Hutang
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
