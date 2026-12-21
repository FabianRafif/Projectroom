'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, MessageCircle, Plus, X } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { exportInvoicePDF } from '@/lib/export';
import { formatDateID, formatRupiah } from '@/lib/format';
import { Invoice } from '@/lib/types';

export default function FinanceInvoicesPage() {
  const { lastEvent } = useAuth();
  const [invoices, setInvoices] = useState<
    Array<Invoice & { projectName: string; remainingAmount: number }>
  >([]);
  const [projects, setProjects] = useState<Array<{ id: string; name: string; clientName: string }>>([]);
  const [filter, setFilter] = useState<'all' | 'receivables' | 'paid'>('all');
  const [showCreate, setShowCreate] = useState(false);

  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [paymentTerm, setPaymentTerm] = useState('Termin 1');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');

  const load = useCallback(async () => {
    const [invRes, projRes] = await Promise.all([
      fetch('/api/finance/invoices', { cache: 'no-store' }),
      fetch('/api/projects', { cache: 'no-store' }),
    ]);
    if (invRes.ok) {
      const d = await invRes.json();
      setInvoices(d.invoices || []);
    }
    if (projRes.ok) {
      const pd = await projRes.json();
      setProjects(pd.projects || []);
      if (pd.projects?.length && !projectId) {
        setProjectId(pd.projects[0].id);
      }
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (lastEvent) load();
  }, [lastEvent, load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const proj = projects.find((p) => p.id === projectId);
    const res = await fetch('/api/finance/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId,
        clientName: proj?.clientName || 'Klien',
        title,
        paymentTerm,
        amount: Number(amount),
        dueDate,
      }),
    });
    if (res.ok) {
      setShowCreate(false);
      setTitle('');
      setAmount('');
      await load();
    }
  }

  function sendWhatsApp(inv: Invoice & { projectName: string; remainingAmount: number }) {
    const text = encodeURIComponent(
      `Halo ${inv.clientName},\nBerikut rincian tagihan ${inv.invoiceNumber} untuk project *${inv.projectName}*:\n- Judul: ${inv.title}\n- Total: ${formatRupiah(inv.totalAmount)}\n- Sisa Tagihan: ${formatRupiah(inv.remainingAmount)}\n- Jatuh Tempo: ${formatDateID(inv.dueDate)}\n\nTerima kasih — Tim Keuangan ProjekRoom.`
    );
    window.open(`https://wa.me/?text=${text}`, '_blank');
  }

  const shown = invoices.filter((inv) => {
    if (filter === 'receivables') return inv.remainingAmount > 0 && inv.status !== 'dibatalkan';
    if (filter === 'paid') return inv.status === 'lunas';
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#111827]">Tagihan, Invoice & Piutang</h1>
          <p className="text-sm text-[#6B7280]">
            Kelola invoice otomatis, piutang klien, unduh PDF, dan kirim pengingat WhatsApp.
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-xl bg-[#F26B27] text-white text-sm font-semibold flex items-center gap-1.5 hover:bg-[#D95B1C]"
        >
          <Plus className="w-4 h-4" />
          <span>Buat Invoice Baru</span>
        </button>
      </div>

      <div className="flex items-center gap-2">
        {[
          { k: 'all', l: `Semua Invoice (${invoices.length})` },
          { k: 'receivables', l: 'Piutang Belum Lunas' },
          { k: 'paid', l: 'Lunas' },
        ].map((f) => (
          <button
            key={f.k}
            onClick={() => setFilter(f.k as typeof filter)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold ${
              filter === f.k ? 'bg-[#111827] text-white' : 'bg-white border border-[#ECEEF2]'
            }`}
          >
            {f.l}
          </button>
        ))}
      </div>

      <div className="bg-white border border-[#ECEEF2] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8F9FA] text-xs text-[#6B7280] uppercase">
              <tr>
                <th className="px-5 py-3">No. Invoice</th>
                <th className="px-5 py-3">Project & Klien</th>
                <th className="px-5 py-3">Judul Tagihan</th>
                <th className="px-5 py-3">Jatuh Tempo</th>
                <th className="px-5 py-3 text-right">Total</th>
                <th className="px-5 py-3 text-right">Sisa Piutang</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF2]">
              {shown.map((inv) => (
                <tr key={inv.id} className="hover:bg-[#F8F9FA]/50">
                  <td className="px-5 py-3 font-mono text-xs font-bold text-[#111827]">
                    {inv.invoiceNumber}
                  </td>
                  <td className="px-5 py-3">
                    <div className="font-semibold text-[#111827] text-xs">{inv.projectName}</div>
                    <div className="text-xs text-[#6B7280]">{inv.clientName}</div>
                  </td>
                  <td className="px-5 py-3 text-xs text-[#111827]">{inv.title}</td>
                  <td className="px-5 py-3 text-xs text-[#6B7280]">{formatDateID(inv.dueDate)}</td>
                  <td className="px-5 py-3 text-right font-medium">{formatRupiah(inv.totalAmount)}</td>
                  <td className="px-5 py-3 text-right font-bold text-red-600">
                    {formatRupiah(inv.remainingAmount)}
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        inv.status === 'lunas'
                          ? 'bg-emerald-100 text-emerald-700'
                          : inv.status === 'terlambat'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {inv.status.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => exportInvoicePDF(inv)}
                        className="p-1.5 rounded-lg border border-[#ECEEF2] text-[#111827] hover:bg-[#F8F9FA]"
                        title="Unduh PDF Invoice"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => sendWhatsApp(inv)}
                        className="p-1.5 rounded-lg border border-[#ECEEF2] text-[#F26B27] hover:bg-[#F8F9FA]"
                        title="Kirim via WhatsApp"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 border border-[#ECEEF2]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#111827]">Buat Invoice Baru</h3>
              <button onClick={() => setShowCreate(false)}>
                <X className="w-5 h-5 text-[#6B7280]" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Project</label>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2] bg-white"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.clientName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Judul Tagihan</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Termin 2 Pekerjaan Interior"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Termin</label>
                  <input
                    type="text"
                    value={paymentTerm}
                    onChange={(e) => setPaymentTerm(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Nominal (Rp)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Tanggal Jatuh Tempo</label>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#F26B27] text-white font-semibold text-sm"
              >
                Terbitkan Invoice
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
