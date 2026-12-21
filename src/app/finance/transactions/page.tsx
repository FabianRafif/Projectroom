'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, Plus, Search, X } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { formatDateID, formatRupiah } from '@/lib/format';
import { ExpenseCategory } from '@/lib/types';

interface UnifiedTx {
  id: string;
  transactionNumber: string;
  kind: 'income' | 'expense';
  projectId: string;
  projectName: string;
  title: string;
  category: string;
  party: string;
  amount: number;
  date: string;
  status: string;
}

export default function FinanceTransactionsPage() {
  const { lastEvent } = useAuth();
  const [tab, setTab] = useState<'all' | 'income' | 'expense'>('all');
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [txs, setTxs] = useState<UnifiedTx[]>([]);
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [invoices, setInvoices] = useState<Array<{ id: string; invoiceNumber: string; projectId: string; clientName: string; remainingAmount: number }>>([]);
  const [accounts, setAccounts] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [showIncomeModal, setShowIncomeModal] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);

  // Income form
  const [incProject, setIncProject] = useState('');
  const [incInvoice, setIncInvoice] = useState('');
  const [incPayer, setIncPayer] = useState('');
  const [incCategory, setIncCategory] = useState('pembayaran_klien');
  const [incAmount, setIncAmount] = useState('');
  const [incAccount, setIncAccount] = useState('acc-1');
  const [incMethod, setIncMethod] = useState('transfer');
  const [incNotes, setIncNotes] = useState('');

  // Expense form
  const [expProject, setExpProject] = useState('');
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Material');
  const [expSupplier, setExpSupplier] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expAccount, setExpAccount] = useState('acc-1');
  const [expIsPayable, setExpIsPayable] = useState(false);
  const [expPaidNow, setExpPaidNow] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [incRes, expRes, projRes, invRes, sumRes] = await Promise.all([
        fetch('/api/finance/income', { cache: 'no-store' }),
        fetch('/api/finance/expenses', { cache: 'no-store' }),
        fetch('/api/projects', { cache: 'no-store' }),
        fetch('/api/finance/invoices', { cache: 'no-store' }),
        fetch('/api/finance/summary', { cache: 'no-store' }),
      ]);

      const list: UnifiedTx[] = [];
      if (incRes.ok) {
        const d = await incRes.json();
        for (const p of d.payments || []) {
          list.push({
            id: p.id,
            transactionNumber: p.transactionNumber,
            kind: 'income',
            projectId: p.projectId,
            projectName: p.projectName,
            title: p.notes || `Pemasukan ${p.category}`,
            category: p.category,
            party: p.payerName,
            amount: p.amount,
            date: p.paymentDate,
            status: p.verificationStatus,
          });
        }
      }
      if (expRes.ok) {
        const d = await expRes.json();
        for (const e of d.expenses || []) {
          list.push({
            id: e.id,
            transactionNumber: e.transactionNumber,
            kind: 'expense',
            projectId: e.projectId,
            projectName: e.projectName,
            title: e.title,
            category: e.category,
            party: e.supplierName || e.buyerName,
            amount: e.amount,
            date: e.expenseDate,
            status: e.verificationStatus,
          });
        }
      }
      setTxs(list);

      if (projRes.ok) {
        const pd = await projRes.json();
        setProjects(pd.projects || []);
        if (pd.projects?.length && !incProject) {
          setIncProject(pd.projects[0].id);
          setExpProject(pd.projects[0].id);
        }
      }
      if (invRes.ok) {
        const idata = await invRes.json();
        setInvoices(
          (idata.invoices || []).filter((i: { remainingAmount: number; status: string }) => i.remainingAmount > 0 && i.status !== 'dibatalkan')
        );
      }
      if (sumRes.ok) {
        const sd = await sumRes.json();
        setAccounts(sd.cashAccounts || []);
      }
    } finally {
      setLoading(false);
    }
  }, [incProject]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (lastEvent) loadAll();
  }, [lastEvent, loadAll]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return txs
      .filter((t) => {
        if (tab !== 'all' && t.kind !== tab) return false;
        if (projectFilter && t.projectId !== projectFilter) return false;
        if (!q) return true;
        return (
          t.transactionNumber.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          t.party.toLowerCase().includes(q) ||
          t.projectName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (sortAsc ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)));
  }, [txs, tab, projectFilter, search, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  async function handleAddIncome(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/finance/income', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: incProject,
        invoiceId: incInvoice || undefined,
        category: incCategory,
        payerName: incPayer,
        amount: Number(incAmount),
        cashAccountId: incAccount,
        paymentMethod: incMethod,
        notes: incNotes,
        idempotencyKey: `inc-${Date.now()}`,
      }),
    });
    if (res.ok) {
      setShowIncomeModal(false);
      setIncPayer('');
      setIncAmount('');
      setIncNotes('');
      await loadAll();
    }
  }

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/finance/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: expProject,
        title: expTitle,
        category: expCategory,
        supplierName: expSupplier,
        amount: Number(expAmount),
        cashAccountId: expAccount,
        isPayable: expIsPayable,
        paidAmount: expIsPayable ? Number(expPaidNow) || 0 : Number(expAmount),
        idempotencyKey: `exp-${Date.now()}`,
      }),
    });
    if (res.ok) {
      setShowExpenseModal(false);
      setExpTitle('');
      setExpSupplier('');
      setExpAmount('');
      await loadAll();
    }
  }

  async function handleVoidExpense(expenseId: string) {
    const reason = window.prompt('Masukkan alasan pembatalan/koreksi transaksi:');
    if (!reason) return;
    await fetch('/api/finance/expenses', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ expenseId, action: 'void', reason }),
    });
    await loadAll();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#111827]">Manajemen Transaksi</h1>
          <p className="text-sm text-[#6B7280]">Catat pemasukan klien dan realisasi pengeluaran project.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowIncomeModal(true)}
            className="px-4 py-2 rounded-xl bg-[#F26B27] text-white text-sm font-semibold flex items-center gap-1.5 hover:bg-[#D95B1C]"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Pemasukan</span>
          </button>
          <button
            onClick={() => setShowExpenseModal(true)}
            className="px-4 py-2 rounded-xl bg-white border border-[#ECEEF2] text-[#111827] text-sm font-semibold flex items-center gap-1.5 hover:bg-[#F8F9FA]"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Pengeluaran</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {[
            { k: 'all', l: 'Semua Transaksi' },
            { k: 'income', l: 'Pemasukan' },
            { k: 'expense', l: 'Pengeluaran' },
          ].map((item) => (
            <button
              key={item.k}
              onClick={() => {
                setTab(item.k as typeof tab);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold ${
                tab === item.k
                  ? 'bg-[#111827] text-white'
                  : 'bg-[#F8F9FA] text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              {item.l}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nomor / keterangan..."
              className="pl-9 pr-3 py-1.5 text-sm rounded-xl border border-[#ECEEF2]"
            />
          </div>
          <select
            value={projectFilter}
            onChange={(e) => {
              setProjectFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 text-sm rounded-xl border border-[#ECEEF2] bg-white"
          >
            <option value="">Semua Project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <button
            onClick={() => setSortAsc(!sortAsc)}
            className="px-3 py-1.5 text-xs font-medium rounded-xl border border-[#ECEEF2] hover:bg-[#F8F9FA]"
          >
            Urut Tanggal {sortAsc ? '↑' : '↓'}
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#ECEEF2] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8F9FA] text-xs text-[#6B7280] uppercase">
              <tr>
                <th className="px-5 py-3">No. Transaksi</th>
                <th className="px-5 py-3">Tanggal</th>
                <th className="px-5 py-3">Project</th>
                <th className="px-5 py-3">Keterangan & Kategori</th>
                <th className="px-5 py-3">Pihak Terkait</th>
                <th className="px-5 py-3 text-right">Nominal</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF2]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-xs text-[#6B7280]">
                    Memuat transaksi...
                  </td>
                </tr>
              ) : paged.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-xs text-[#6B7280]">
                    Tidak ada transaksi yang ditemukan.
                  </td>
                </tr>
              ) : (
                paged.map((t) => (
                  <tr key={t.id} className="hover:bg-[#F8F9FA]/50">
                    <td className="px-5 py-3 font-mono text-xs font-semibold text-[#111827]">
                      {t.transactionNumber}
                    </td>
                    <td className="px-5 py-3 text-xs text-[#6B7280]">{formatDateID(t.date)}</td>
                    <td className="px-5 py-3 text-xs font-medium text-[#111827]">{t.projectName}</td>
                    <td className="px-5 py-3">
                      <div className="font-medium text-[#111827]">{t.title}</div>
                      <div className="text-xs text-[#6B7280]">{t.category}</div>
                    </td>
                    <td className="px-5 py-3 text-xs text-[#6B7280]">{t.party}</td>
                    <td
                      className={`px-5 py-3 text-right font-bold ${
                        t.status === 'voided'
                          ? 'line-through text-[#94A3B8]'
                          : t.kind === 'income'
                          ? 'text-[#F26B27]'
                          : 'text-[#111827]'
                      }`}
                    >
                      {t.kind === 'income' ? '+' : '-'}
                      {formatRupiah(t.amount)}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          t.status === 'voided'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {t.status === 'voided' ? 'Dibatalkan' : 'Terverifikasi'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      {t.kind === 'expense' && t.status !== 'voided' && (
                        <button
                          onClick={() => handleVoidExpense(t.id)}
                          className="text-xs text-red-600 hover:underline inline-flex items-center gap-1"
                          title="Batalkan Transaksi"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Void</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-5 py-3 border-t border-[#ECEEF2] flex items-center justify-between text-xs text-[#6B7280]">
          <span>
            Menampilkan {paged.length} dari {filtered.length} transaksi
          </span>
          <div className="flex items-center gap-1.5">
            <button
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className="px-2.5 py-1 rounded-lg border border-[#ECEEF2] disabled:opacity-40"
            >
              Prev
            </button>
            <span>
              Hal {page} / {totalPages}
            </span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
              className="px-2.5 py-1 rounded-lg border border-[#ECEEF2] disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Modal: Catat Pemasukan */}
      {showIncomeModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 border border-[#ECEEF2]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#111827]">Catat Pemasukan</h3>
              <button onClick={() => setShowIncomeModal(false)}>
                <X className="w-5 h-5 text-[#6B7280]" />
              </button>
            </div>
            <form onSubmit={handleAddIncome} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Project</label>
                <select
                  value={incProject}
                  onChange={(e) => setIncProject(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2] bg-white"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Hubungkan ke Invoice (Opsional)</label>
                <select
                  value={incInvoice}
                  onChange={(e) => {
                    setIncInvoice(e.target.value);
                    const inv = invoices.find((i) => i.id === e.target.value);
                    if (inv) {
                      setIncProject(inv.projectId);
                      setIncPayer(inv.clientName);
                      setIncAmount(String(inv.remainingAmount));
                    }
                  }}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2] bg-white"
                >
                  <option value="">-- Tidak terhubung ke invoice --</option>
                  {invoices.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.invoiceNumber} — Sisa {formatRupiah(i.remainingAmount)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Kategori</label>
                  <select
                    value={incCategory}
                    onChange={(e) => setIncCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2] bg-white"
                  >
                    <option value="dp">Pembayaran DP</option>
                    <option value="termin">Pembayaran Termin</option>
                    <option value="pelunasan">Pelunasan</option>
                    <option value="pembayaran_klien">Pembayaran Klien</option>
                    <option value="pendapatan_tambahan">Pendapatan Tambahan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Nominal (Rp)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={incAmount}
                    onChange={(e) => setIncAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Nama Pembayar</label>
                <input
                  type="text"
                  required
                  value={incPayer}
                  onChange={(e) => setIncPayer(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Akun Tujuan</label>
                  <select
                    value={incAccount}
                    onChange={(e) => setIncAccount(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2] bg-white"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Metode</label>
                  <select
                    value={incMethod}
                    onChange={(e) => setIncMethod(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2] bg-white"
                  >
                    <option value="transfer">Transfer Bank</option>
                    <option value="tunai">Tunai</option>
                    <option value="qris">QRIS</option>
                    <option value="giro">Giro</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Catatan</label>
                <input
                  type="text"
                  value={incNotes}
                  onChange={(e) => setIncNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#F26B27] text-white font-semibold text-sm"
              >
                Simpan Pemasukan
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Catat Pengeluaran */}
      {showExpenseModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 border border-[#ECEEF2]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#111827]">Catat Realisasi Pengeluaran</h3>
              <button onClick={() => setShowExpenseModal(false)}>
                <X className="w-5 h-5 text-[#6B7280]" />
              </button>
            </div>
            <form onSubmit={handleAddExpense} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Project</label>
                <select
                  value={expProject}
                  onChange={(e) => setExpProject(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2] bg-white"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Kebutuhan / Barang</label>
                <input
                  type="text"
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Kategori</label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2] bg-white"
                  >
                    {['Material', 'Peralatan', 'Transportasi', 'Konsumsi', 'Upah Tenaga Kerja', 'Operasional', 'Sewa', 'Biaya Tambahan', 'Lainnya'].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Nominal (Rp)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Supplier</label>
                  <input
                    type="text"
                    value={expSupplier}
                    onChange={(e) => setExpSupplier(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Sumber Dana</label>
                  <select
                    value={expAccount}
                    onChange={(e) => setExpAccount(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2] bg-white"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#111827]">
                <input
                  type="checkbox"
                  checked={expIsPayable}
                  onChange={(e) => setExpIsPayable(e.target.checked)}
                />
                <span>Pembelian Tempo / Hutang Supplier</span>
              </label>
              {expIsPayable && (
                <div>
                  <label className="block text-xs font-medium mb-1">DP Dibayar Sekarang (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    value={expPaidNow}
                    onChange={(e) => setExpPaidNow(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                  />
                </div>
              )}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#F26B27] text-white font-semibold text-sm"
              >
                Simpan Pengeluaran
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
