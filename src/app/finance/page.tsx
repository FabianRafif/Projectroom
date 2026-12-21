'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Plus } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { formatCompactRupiah, formatRupiah } from '@/lib/format';

interface FinanceSummaryData {
  kpis: {
    totalIncome: number;
    totalExpense: number;
    overallBalance: number;
    totalReceivables: number;
    totalPayables: number;
    unpaidInvoicesCount: number;
    overdueInvoicesCount: number;
    pendingApprovalCount: number;
    pendingApprovalAmount: number;
    budgetUsagePercent: number;
    totalBudgetAll: number;
    topExpenseProject: {
      projectId: string;
      projectName: string;
      realizedExpense: number;
    } | null;
  };
  projectSummaries: Array<{
    projectId: string;
    projectName: string;
    code: string;
    status: string;
    activeBudget: number;
    realizedExpense: number;
    remainingBudget: number;
    pendingRequestsAmount: number;
    budgetUsedPercent: number;
    totalIncome: number;
    netCashflow: number;
  }>;
  expenseByCategory: Array<{ category: string; amount: number }>;
}

export default function FinanceDashboardPage() {
  const { lastEvent } = useAuth();
  const [data, setData] = useState<FinanceSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [projectId, setProjectId] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'berjalan' | 'selesai'>('berjalan');

  const load = useCallback(async () => {
    try {
      const url = projectId
        ? `/api/finance/summary?projectId=${projectId}`
        : '/api/finance/summary';
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (lastEvent) load();
  }, [lastEvent, load]);

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-64 bg-white rounded-xl animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 bg-white rounded-2xl border border-[#ECEEF2] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const { kpis, projectSummaries, expenseByCategory } = data;
  const maxDotBase = Math.max(1, ...projectSummaries.map((p) => Math.max(p.totalIncome, p.activeBudget)));

  const filteredHistory = projectSummaries.filter((p) =>
    historyFilter === 'berjalan' ? p.status === 'berjalan' : p.status === 'selesai'
  );

  return (
    <div className="space-y-6">
      {/* Hero Header matching reference */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#111827] tracking-tight">
            Ringkasan Keuangan Project
          </h1>
          <p className="text-sm text-[#6B7280] mt-0.5">
            Pantau arus kas, realisasi anggaran, piutang klien, dan persetujuan pengeluaran secara realtime.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 mt-3.5">
            <Link
              href="/finance/transactions"
              className="px-4 py-2 rounded-full bg-[#111827] hover:bg-black text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Catat Transaksi</span>
            </Link>
            <Link
              href="/finance/invoices"
              className="px-4 py-2 rounded-full bg-white border border-[#ECEEF2] hover:bg-[#F8F9FA] text-[#111827] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Buat Invoice</span>
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="px-4 py-2 text-xs font-medium rounded-full bg-white border border-[#ECEEF2] text-[#111827] focus:outline-none focus:border-[#F26B27]"
          >
            <option value="">Semua Project ({projectSummaries.length})</option>
            {projectSummaries.map((p) => (
              <option key={p.projectId} value={p.projectId}>
                {p.code} — {p.projectName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Top 3 Signature Widgets matching reference */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4">
        {/* Widget 1: Striped Progress Bar (Serapan Anggaran) */}
        <div className="md:col-span-2 lg:col-span-6 bg-white border border-[#ECEEF2] rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-sm font-bold text-[#111827]">Serapan Anggaran Keseluruhan</div>
              <div className="text-xs text-[#6B7280]">
                Realisasi {formatRupiah(kpis.totalExpense)} dari {formatRupiah(kpis.totalBudgetAll)}
              </div>
            </div>
            <Link
              href="/finance/budgets"
              className="w-8 h-8 rounded-full border border-[#ECEEF2] flex items-center justify-center text-[#6B7280] hover:text-[#111827]"
            >
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="w-full h-11 rounded-full bg-striped-orange overflow-hidden p-1 flex items-center">
            <div
              className="h-full bg-[#F26B27] rounded-full flex items-center justify-center text-xs font-bold text-white px-3 transition-all"
              style={{ width: `${Math.max(18, Math.min(100, kpis.budgetUsagePercent))}%` }}
            >
              {kpis.budgetUsagePercent}% Terpakai
            </div>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#6B7280] mt-3">
            <span>Menunggu Approval: <strong className="text-[#111827]">{kpis.pendingApprovalCount} pengajuan</strong> ({formatCompactRupiah(kpis.pendingApprovalAmount)})</span>
            <span>Hutang: <strong className="text-[#111827]">{formatCompactRupiah(kpis.totalPayables)}</strong></span>
          </div>
        </div>

        {/* Widget 2: Total Pemasukan with Mini Vertical Orange Bars */}
        <div className="md:col-span-1 lg:col-span-3 bg-white border border-[#ECEEF2] rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-[#111827]">Total Pemasukan</span>
            <Link
              href="/finance/transactions"
              className="w-7 h-7 rounded-full border border-[#ECEEF2] flex items-center justify-center text-[#6B7280]"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="flex items-end justify-between gap-2 mt-4">
            <div>
              <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-semibold mb-1.5">
                Terverifikasi
              </span>
              <div className="text-xl font-bold text-[#111827]">{formatCompactRupiah(kpis.totalIncome)}</div>
              <div className="text-[11px] text-[#6B7280] mt-0.5">{formatRupiah(kpis.totalIncome)}</div>
            </div>
            <div className="flex items-end gap-1.5 h-14">
              <span className="w-2.5 h-7 rounded-full bg-[#F26B27]/40" />
              <span className="w-2.5 h-12 rounded-full bg-[#F26B27]" />
              <span className="w-2.5 h-9 rounded-full bg-[#F26B27]/80" />
            </div>
          </div>
        </div>

        {/* Widget 3: Saldo & Piutang with Donut Ring */}
        <div className="md:col-span-1 lg:col-span-3 bg-white border border-[#ECEEF2] rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-[#111827]">Saldo Kas Aktif</span>
            <Link
              href="/finance/cashflow"
              className="w-7 h-7 rounded-full border border-[#ECEEF2] flex items-center justify-center text-[#6B7280]"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="flex items-center justify-between gap-2 mt-4">
            <div>
              <span className="inline-block px-2 py-0.5 rounded-full bg-[#FFF3EC] text-[#F26B27] text-[10px] font-semibold mb-1.5">
                {kpis.unpaidInvoicesCount} piutang
              </span>
              <div className="text-xl font-bold text-[#111827]">{formatCompactRupiah(kpis.overallBalance)}</div>
              <div className="text-[11px] text-[#6B7280] mt-0.5">
                Piutang: {formatCompactRupiah(kpis.totalReceivables)}
              </div>
            </div>
            <div className="w-12 h-12 rounded-full border-[5px] border-[#FFF3EC] border-t-[#F26B27] border-r-[#F26B27] flex items-center justify-center text-[11px] font-bold text-[#111827] shrink-0">
              {kpis.budgetUsagePercent}%
            </div>
          </div>
        </div>
      </div>

      {/* Middle Row: Dot-Matrix Analytics History + Project History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Stacked Orange Dot-Matrix Chart matching reference */}
        <div className="lg:col-span-8 bg-white border border-[#ECEEF2] rounded-2xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-bold text-[#111827]">Analytics Keuangan per Project</h2>
              <p className="text-xs text-[#6B7280]">
                Perbandingan realisasi pengeluaran (oranye penuh) terhadap total anggaran aktif (lingkaran bergaris)
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5 text-[#111827]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F26B27]" /> Realisasi
              </span>
              <span className="flex items-center gap-1.5 text-[#6B7280]">
                <span className="w-2.5 h-2.5 rounded-full bg-striped-orange border border-[#F26B27]/30" /> Sisa Anggaran
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 items-end pt-2">
            {projectSummaries.map((p) => {
              const totalDots = 8;
              const budgetDots = Math.max(2, Math.round((p.activeBudget / maxDotBase) * totalDots));
              const spentDots = Math.min(
                budgetDots,
                Math.round((p.realizedExpense / Math.max(1, p.activeBudget)) * budgetDots)
              );

              return (
                <div key={p.projectId} className="flex flex-col items-center group">
                  <div className="text-[11px] font-semibold text-[#111827] mb-2 opacity-80 group-hover:opacity-100">
                    {formatCompactRupiah(p.realizedExpense)} / {formatCompactRupiah(p.activeBudget)}
                  </div>
                  <div className="flex flex-col-reverse gap-1.5">
                    {Array.from({ length: budgetDots }).map((_, idx) => {
                      const filled = idx < spentDots;
                      return (
                        <div
                          key={idx}
                          className={`w-6 h-6 rounded-full transition-transform group-hover:scale-105 ${
                            filled
                              ? 'bg-[#F26B27]'
                              : 'bg-striped-orange border border-[#F26B27]/25'
                          }`}
                        />
                      );
                    })}
                  </div>
                  <div className="mt-3 text-center">
                    <div className="text-xs font-bold text-[#111827] truncate max-w-[130px]">
                      {p.projectName}
                    </div>
                    <div className="text-[11px] text-[#6B7280]">{p.budgetUsedPercent}% terpakai</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Category breakdown pills */}
          {expenseByCategory.length > 0 && (
            <div className="mt-6 pt-4 border-t border-[#ECEEF2] flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#6B7280]">Kategori Pengeluaran:</span>
              {expenseByCategory.map((c) => (
                <span
                  key={c.category}
                  className="px-3 py-1 rounded-full bg-[#F8F9FA] border border-[#ECEEF2] text-xs text-[#111827]"
                >
                  {c.category}: <strong>{formatCompactRupiah(c.amount)}</strong>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Project History Card matching reference */}
        <div className="lg:col-span-4 bg-white border border-[#ECEEF2] rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold text-[#111827]">Project History</h2>
            <div className="flex items-center gap-1 bg-[#F8F9FA] p-1 rounded-full border border-[#ECEEF2]">
              <button
                onClick={() => setHistoryFilter('berjalan')}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                  historyFilter === 'berjalan'
                    ? 'bg-[#111827] text-white'
                    : 'text-[#6B7280]'
                }`}
              >
                Berjalan
              </button>
              <button
                onClick={() => setHistoryFilter('selesai')}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                  historyFilter === 'selesai'
                    ? 'bg-[#111827] text-white'
                    : 'text-[#6B7280]'
                }`}
              >
                Selesai
              </button>
            </div>
          </div>

          <div className="space-y-3 flex-1">
            {filteredHistory.length === 0 ? (
              <div className="text-xs text-[#6B7280] py-8 text-center">
                Belum ada project pada status ini.
              </div>
            ) : (
              filteredHistory.map((p) => (
                <div
                  key={p.projectId}
                  className="flex items-center justify-between gap-3 py-2 border-b border-[#ECEEF2] last:border-b-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-[#FFF3EC] text-[#F26B27] text-xs font-bold flex items-center justify-center shrink-0">
                      {p.code.slice(-2)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#111827] truncate">
                        {p.projectName}
                      </div>
                      <div className="text-[11px] text-[#6B7280] truncate">
                        Sisa: {formatCompactRupiah(p.remainingBudget)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-[#111827]">
                      {formatCompactRupiah(p.realizedExpense)}
                    </div>
                    <div className="text-[10px] text-[#F26B27] font-semibold">
                      {p.budgetUsedPercent}%
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
