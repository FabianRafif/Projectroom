'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatDateID, formatRupiah } from '@/lib/format';
import { CashTransaction } from '@/lib/types';

export default function FinanceCashflowPage() {
  const [projectId, setProjectId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [txType, setTxType] = useState<'all' | 'income' | 'expense'>('all');

  const [openingBalance, setOpeningBalance] = useState(0);
  const [projects, setProjects] = useState<Array<{ projectId: string; projectName: string }>>([]);
  const [txs, setTxs] = useState<CashTransaction[]>([]);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (projectId) params.set('projectId', projectId);
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    const res = await fetch(`/api/finance/summary?${params.toString()}`, { cache: 'no-store' });
    if (res.ok) {
      const d = await res.json();
      setOpeningBalance(d.kpis.openingBalanceTotal || 0);
      setProjects(d.projectSummaries || []);
      setTxs(d.cashTransactions || []);
    }
  }, [projectId, startDate, endDate]);

  useEffect(() => {
    load();
  }, [load]);

  const shown = txs.filter((t) => (txType === 'all' ? true : t.txType === txType));
  const totalIn = txs.filter((t) => t.txType === 'income').reduce((s, t) => s + t.amount, 0);
  const totalOut = txs.filter((t) => t.txType === 'expense').reduce((s, t) => s + t.amount, 0);
  const closingBalance = (projectId ? 0 : openingBalance) + totalIn - totalOut;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#111827]">Laporan Arus Kas (Cash Flow)</h1>
        <p className="text-sm text-[#6B7280]">
          Pergerakan kas masuk dan keluar secara kronologis berdasarkan transaksi terverifikasi.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-[#ECEEF2] bg-white"
        >
          <option value="">Semua Project (Keseluruhan)</option>
          {projects.map((p) => (
            <option key={p.projectId} value={p.projectId}>{p.projectName}</option>
          ))}
        </select>
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
        />
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
        />
        <select
          value={txType}
          onChange={(e) => setTxType(e.target.value as typeof txType)}
          className="px-3 py-2 text-sm rounded-xl border border-[#ECEEF2] bg-white"
        >
          <option value="all">Semua Jenis</option>
          <option value="income">Kas Masuk</option>
          <option value="expense">Kas Keluar</option>
        </select>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4">
          <div className="text-xs text-[#6B7280]">Saldo Awal</div>
          <div className="text-lg font-bold text-[#111827] mt-1">
            {formatRupiah(projectId ? 0 : openingBalance)}
          </div>
        </div>
        <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4">
          <div className="text-xs text-[#6B7280]">Total Kas Masuk</div>
          <div className="text-lg font-bold text-emerald-700 mt-1">+{formatRupiah(totalIn)}</div>
        </div>
        <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4">
          <div className="text-xs text-[#6B7280]">Total Kas Keluar</div>
          <div className="text-lg font-bold text-red-600 mt-1">-{formatRupiah(totalOut)}</div>
        </div>
        <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4">
          <div className="text-xs text-[#6B7280]">Saldo Akhir</div>
          <div className="text-lg font-bold text-[#F26B27] mt-1">{formatRupiah(closingBalance)}</div>
        </div>
      </div>

      {/* Cash Ledger Table */}
      <div className="bg-white border border-[#ECEEF2] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8F9FA] text-xs text-[#6B7280] uppercase">
              <tr>
                <th className="px-5 py-3">Tanggal</th>
                <th className="px-5 py-3">No. Transaksi</th>
                <th className="px-5 py-3">Kategori</th>
                <th className="px-5 py-3">Keterangan</th>
                <th className="px-5 py-3 text-right">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF2]">
              {shown.map((t) => (
                <tr key={t.id}>
                  <td className="px-5 py-3 text-xs text-[#6B7280]">{formatDateID(t.txDate)}</td>
                  <td className="px-5 py-3 font-mono text-xs font-semibold">{t.transactionNumber}</td>
                  <td className="px-5 py-3 text-xs">{t.category}</td>
                  <td className="px-5 py-3 text-xs text-[#111827]">{t.description}</td>
                  <td
                    className={`px-5 py-3 text-right font-bold ${
                      t.txType === 'income' ? 'text-[#F26B27]' : 'text-red-600'
                    }`}
                  >
                    {t.txType === 'income' ? '+' : '-'}
                    {formatRupiah(t.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
