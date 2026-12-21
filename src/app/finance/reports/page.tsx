'use client';

import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { exportTableToExcel, exportTableToPDF } from '@/lib/export';
import { formatDateID, formatRupiah } from '@/lib/format';

export default function FinanceReportsPage() {
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [incomes, setIncomes] = useState<Array<Record<string, unknown>>>([]);
  const [expenses, setExpenses] = useState<Array<Record<string, unknown>>>([]);
  const [invoices, setInvoices] = useState<Array<Record<string, unknown>>>([]);
  const [budgets, setBudgets] = useState<Array<Record<string, unknown>>>([]);

  useEffect(() => {
    Promise.all([
      fetch('/api/finance/summary').then((r) => r.json()),
      fetch('/api/finance/income').then((r) => r.json()),
      fetch('/api/finance/expenses').then((r) => r.json()),
      fetch('/api/finance/invoices').then((r) => r.json()),
      fetch('/api/finance/budgets').then((r) => r.json()),
    ]).then(([s, inc, exp, inv, bdg]) => {
      setSummary(s);
      setIncomes(inc.payments || []);
      setExpenses(exp.expenses || []);
      setInvoices(inv.invoices || []);
      setBudgets(bdg.budgets || []);
    });
  }, []);

  const reportCards = [
    {
      title: 'Laporan Pemasukan',
      desc: `${incomes.length} transaksi pemasukan terverifikasi`,
      onPDF: () =>
        exportTableToPDF({
          title: 'Laporan Pemasukan',
          headers: ['No. Transaksi', 'Tanggal', 'Project', 'Pembayar', 'Kategori', 'Nominal'],
          rows: incomes.map((p) => [
            String(p.transactionNumber),
            formatDateID(String(p.paymentDate)),
            String(p.projectName),
            String(p.payerName),
            String(p.category),
            formatRupiah(Number(p.amount)),
          ]),
          filename: 'laporan-pemasukan-projekroom.pdf',
        }),
      onExcel: () =>
        exportTableToExcel({
          sheetName: 'Pemasukan',
          headers: ['No. Transaksi', 'Tanggal', 'Project', 'Pembayar', 'Kategori', 'Nominal'],
          rows: incomes.map((p) => [
            String(p.transactionNumber),
            String(p.paymentDate),
            String(p.projectName),
            String(p.payerName),
            String(p.category),
            Number(p.amount),
          ]),
          filename: 'laporan-pemasukan-projekroom.xlsx',
        }),
    },
    {
      title: 'Laporan Pengeluaran',
      desc: `${expenses.length} transaksi realisasi pengeluaran`,
      onPDF: () =>
        exportTableToPDF({
          title: 'Laporan Pengeluaran',
          headers: ['No. Transaksi', 'Tanggal', 'Project', 'Keterangan', 'Kategori', 'Supplier', 'Nominal'],
          rows: expenses.map((e) => [
            String(e.transactionNumber),
            formatDateID(String(e.expenseDate)),
            String(e.projectName),
            String(e.title),
            String(e.category),
            String(e.supplierName || '-'),
            formatRupiah(Number(e.amount)),
          ]),
          filename: 'laporan-pengeluaran-projekroom.pdf',
        }),
      onExcel: () =>
        exportTableToExcel({
          sheetName: 'Pengeluaran',
          headers: ['No. Transaksi', 'Tanggal', 'Project', 'Keterangan', 'Kategori', 'Supplier', 'Nominal'],
          rows: expenses.map((e) => [
            String(e.transactionNumber),
            String(e.expenseDate),
            String(e.projectName),
            String(e.title),
            String(e.category),
            String(e.supplierName || '-'),
            Number(e.amount),
          ]),
          filename: 'laporan-pengeluaran-projekroom.xlsx',
        }),
    },
    {
      title: 'Laporan Anggaran Project',
      desc: `${budgets.length} anggaran project aktif`,
      onPDF: () =>
        exportTableToPDF({
          title: 'Laporan Anggaran Project',
          headers: ['Project', 'Anggaran Aktif', 'Realisasi', 'Sisa Anggaran', 'Serapan (%)'],
          rows: budgets.map((b) => [
            String(b.projectName),
            formatRupiah(Number(b.totalAmount)),
            formatRupiah(Number(b.realizedAmount)),
            formatRupiah(Number(b.remainingAmount)),
            `${b.usedPercent}%`,
          ]),
          filename: 'laporan-anggaran-projekroom.pdf',
        }),
      onExcel: () =>
        exportTableToExcel({
          sheetName: 'Anggaran',
          headers: ['Project', 'Anggaran Aktif', 'Realisasi', 'Sisa Anggaran', 'Serapan (%)'],
          rows: budgets.map((b) => [
            String(b.projectName),
            Number(b.totalAmount),
            Number(b.realizedAmount),
            Number(b.remainingAmount),
            Number(b.usedPercent),
          ]),
          filename: 'laporan-anggaran-projekroom.xlsx',
        }),
    },
    {
      title: 'Laporan Piutang & Invoice',
      desc: `${invoices.length} invoice diterbitkan`,
      onPDF: () =>
        exportTableToPDF({
          title: 'Laporan Piutang & Invoice',
          headers: ['No. Invoice', 'Project', 'Klien', 'Jatuh Tempo', 'Total', 'Sisa Piutang', 'Status'],
          rows: invoices.map((i) => [
            String(i.invoiceNumber),
            String(i.projectName),
            String(i.clientName),
            formatDateID(String(i.dueDate)),
            formatRupiah(Number(i.totalAmount)),
            formatRupiah(Number(i.remainingAmount)),
            String(i.status),
          ]),
          filename: 'laporan-piutang-projekroom.pdf',
        }),
      onExcel: () =>
        exportTableToExcel({
          sheetName: 'Piutang',
          headers: ['No. Invoice', 'Project', 'Klien', 'Jatuh Tempo', 'Total', 'Sisa Piutang', 'Status'],
          rows: invoices.map((i) => [
            String(i.invoiceNumber),
            String(i.projectName),
            String(i.clientName),
            String(i.dueDate),
            Number(i.totalAmount),
            Number(i.remainingAmount),
            String(i.status),
          ]),
          filename: 'laporan-piutang-projekroom.xlsx',
        }),
    },
    {
      title: 'Laporan Arus Kas',
      desc: `Rekap pergerakan kas masuk & keluar`,
      onPDF: () => {
        const cashTxs = (summary?.cashTransactions as Array<Record<string, unknown>>) || [];
        exportTableToPDF({
          title: 'Laporan Arus Kas',
          headers: ['Tanggal', 'No. Transaksi', 'Jenis', 'Kategori', 'Keterangan', 'Nominal'],
          rows: cashTxs.map((c) => [
            formatDateID(String(c.txDate)),
            String(c.transactionNumber),
            c.txType === 'income' ? 'Masuk' : 'Keluar',
            String(c.category),
            String(c.description),
            formatRupiah(Number(c.amount)),
          ]),
          filename: 'laporan-arus-kas-projekroom.pdf',
        });
      },
      onExcel: () => {
        const cashTxs = (summary?.cashTransactions as Array<Record<string, unknown>>) || [];
        exportTableToExcel({
          sheetName: 'Arus Kas',
          headers: ['Tanggal', 'No. Transaksi', 'Jenis', 'Kategori', 'Keterangan', 'Nominal'],
          rows: cashTxs.map((c) => [
            String(c.txDate),
            String(c.transactionNumber),
            c.txType === 'income' ? 'Masuk' : 'Keluar',
            String(c.category),
            String(c.description),
            Number(c.amount),
          ]),
          filename: 'laporan-arus-kas-projekroom.xlsx',
        });
      },
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#111827]">Rekap & Export Laporan Keuangan</h1>
        <p className="text-sm text-[#6B7280]">
          Unduh laporan keuangan resmi dalam format PDF dan Excel langsung dari data transaksi terverifikasi.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {reportCards.map((card) => (
          <div
            key={card.title}
            className="bg-white border border-[#ECEEF2] rounded-2xl p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <h2 className="text-base font-bold text-[#111827]">{card.title}</h2>
              <p className="text-xs text-[#6B7280] mt-1">{card.desc}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={card.onPDF}
                className="flex-1 py-2 px-3 rounded-xl bg-[#F26B27] text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#D95B1C]"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Export PDF</span>
              </button>
              <button
                onClick={card.onExcel}
                className="flex-1 py-2 px-3 rounded-xl border border-[#ECEEF2] text-[#111827] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#F8F9FA]"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                <span>Export Excel</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
