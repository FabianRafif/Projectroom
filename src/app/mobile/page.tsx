'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bell, Plus, Search, X } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { formatCompactRupiah, formatTimeShort } from '@/lib/format';
import { hasPermission } from '@/lib/rbac';

interface EnrichedProject {
  id: string;
  code: string;
  name: string;
  initials: string;
  avatarColor: string;
  clientName: string;
  status: 'berjalan' | 'selesai' | 'ditunda' | 'dibatalkan';
  progress: number;
  memberCount: number;
  unreadCount: number;
  unpaidAmount: number | null;
  overdueCount: number;
  updatedAt: string;
  lastMessage: {
    senderName: string;
    content: string;
    createdAt: string;
  } | null;
}

interface DashboardSummary {
  activeProjects: number;
  totalUnpaidInvoices: number | null;
  monthlySpend: number | null;
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  if (h < 18) return 'Selamat sore';
  return 'Selamat malam';
}

export default function MobileDashboardPage() {
  const { user, lastEvent } = useAuth();
  const [projects, setProjects] = useState<EnrichedProject[]>([]);
  const [summary, setSummary] = useState<DashboardSummary>({
    activeProjects: 0,
    totalUnpaidInvoices: 0,
    monthlySpend: 0,
  });
  const [unreadNotif, setUnreadNotif] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'semua' | 'berjalan' | 'ada_tagihan' | 'selesai'>('semua');
  const [showNewModal, setShowNewModal] = useState(false);

  const [newName, setNewName] = useState('');
  const [newClient, setNewClient] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newBudget, setNewBudget] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [projRes, notifRes] = await Promise.all([
        fetch('/api/projects', { cache: 'no-store' }),
        fetch('/api/notifications', { cache: 'no-store' }),
      ]);
      if (projRes.ok) {
        const d = await projRes.json();
        setProjects(d.projects || []);
        setSummary(d.summary || { activeProjects: 0, totalUnpaidInvoices: null, monthlySpend: null });
      }
      if (notifRes.ok) {
        const nd = await notifRes.json();
        setUnreadNotif(nd.unreadCount || 0);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (lastEvent) loadData();
  }, [lastEvent, loadData]);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.clientName.toLowerCase().includes(q) ||
        (p.lastMessage?.content.toLowerCase().includes(q) ?? false);

      if (!matchesSearch) return false;
      if (filter === 'berjalan') return p.status === 'berjalan';
      if (filter === 'selesai') return p.status === 'selesai';
      if (filter === 'ada_tagihan') return (p.unpaidAmount ?? 0) > 0;
      return true;
    });
  }, [projects, search, filter]);

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName,
          clientName: newClient,
          location: newLocation,
          totalBudget: Number(newBudget) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error || 'Gagal membuat project.');
        return;
      }
      setNewName('');
      setNewClient('');
      setNewLocation('');
      setNewBudget('');
      setShowNewModal(false);
      await loadData();
    } finally {
      setCreating(false);
    }
  }

  const firstName = user?.fullName.split(' ')[0] || 'Tim';
  const canCreateProject = user ? hasPermission(user.role, 'project:create') : false;
  const avgProgress =
    projects.length > 0
      ? Math.round(projects.reduce((s, p) => s + p.progress, 0) / projects.length)
      : 0;

  return (
    <div className="px-4 md:px-6 pt-5 pb-6 w-full space-y-4">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <p className="text-xs text-[#6B7280] font-medium">
            {getGreeting()}, {firstName}
          </p>
          <h1 className="text-2xl font-bold text-[#111827] leading-tight tracking-tight">
            Project Workspace
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 md:w-72">
            <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari project, tagihan, atau barang..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-[#ECEEF2] rounded-full text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#F26B27]"
            />
          </div>
          <Link
            href="/mobile/notifications"
            className="hidden lg:flex relative w-10 h-10 rounded-full bg-white border border-[#ECEEF2] items-center justify-center text-[#111827] hover:bg-slate-50"
          >
            <Bell className="w-4 h-4" />
            {unreadNotif > 0 && (
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#F26B27]" />
            )}
          </Link>
          {canCreateProject && (
            <button
              onClick={() => setShowNewModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#111827] hover:bg-black text-white text-xs font-semibold transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Project Baru</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        <button
          onClick={() => setFilter('semua')}
          className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
            filter === 'semua'
              ? 'bg-[#111827] text-white'
              : 'bg-white border border-[#ECEEF2] text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          Semua ({projects.length})
        </button>
        <button
          onClick={() => setFilter('berjalan')}
          className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
            filter === 'berjalan'
              ? 'bg-[#111827] text-white'
              : 'bg-white border border-[#ECEEF2] text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          Berjalan
        </button>
        {user?.role !== 'staff' && (
          <button
            onClick={() => setFilter('ada_tagihan')}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              filter === 'ada_tagihan'
                ? 'bg-[#111827] text-white'
                : 'bg-white border border-[#ECEEF2] text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            Ada tagihan
          </button>
        )}
        <button
          onClick={() => setFilter('selesai')}
          className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
            filter === 'selesai'
              ? 'bg-[#111827] text-white'
              : 'bg-white border border-[#ECEEF2] text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          Selesai
        </button>
      </div>

      {/* 3 Summary Stat Cards matching reference */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white border border-[#ECEEF2] rounded-2xl p-3.5 flex flex-col justify-between">
          <div className="text-[11px] text-[#6B7280] font-medium">Project aktif</div>
          <div className="text-lg sm:text-xl font-bold text-[#111827] mt-1">
            {summary.activeProjects}
          </div>
          <div className="mt-2 h-2.5 w-full rounded-full bg-striped-orange overflow-hidden">
            <div
              className="h-full bg-[#F26B27] rounded-full"
              style={{ width: `${avgProgress}%` }}
            />
          </div>
        </div>

        <div className="bg-white border border-[#ECEEF2] rounded-2xl p-3.5 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] text-[#6B7280] font-medium">Belum dibayar</div>
            <div className="text-lg sm:text-xl font-bold text-[#111827] mt-1">
              {summary.totalUnpaidInvoices !== null
                ? formatCompactRupiah(summary.totalUnpaidInvoices)
                : 'Terbatas'}
            </div>
            <div className="text-[10px] text-[#F26B27] font-medium mt-0.5">Tagihan klien</div>
          </div>
          <div className="hidden sm:flex items-end gap-1 h-9">
            <span className="w-1.5 h-5 rounded-full bg-[#F26B27]/40" />
            <span className="w-1.5 h-8 rounded-full bg-[#F26B27]" />
            <span className="w-1.5 h-6 rounded-full bg-[#F26B27]/70" />
          </div>
        </div>

        <div className="bg-white border border-[#ECEEF2] rounded-2xl p-3.5 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] text-[#6B7280] font-medium">Belanja bln ini</div>
            <div className="text-lg sm:text-xl font-bold text-[#111827] mt-1">
              {summary.monthlySpend !== null
                ? formatCompactRupiah(summary.monthlySpend)
                : 'Terbatas'}
            </div>
            <div className="text-[10px] text-emerald-700 font-medium mt-0.5">Realisasi</div>
          </div>
          <div className="hidden sm:flex w-10 h-10 rounded-full border-4 border-[#FFF3EC] border-t-[#F26B27] border-r-[#F26B27] items-center justify-center text-[10px] font-bold text-[#111827]">
            {avgProgress}%
          </div>
        </div>
      </div>

      {/* Project Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 bg-white rounded-2xl border border-[#ECEEF2] animate-pulse" />
          ))}
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="bg-white border border-[#ECEEF2] rounded-2xl p-8 text-center">
          <p className="text-sm font-medium text-[#111827]">Belum ada project</p>
          <p className="text-xs text-[#6B7280] mt-1">
            Tidak ada project yang sesuai dengan pencarian atau filter saat ini.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filteredProjects.map((p) => {
            const lastTime = p.lastMessage?.createdAt || p.updatedAt;
            const lastText = p.lastMessage
              ? `${p.lastMessage.senderName.split(' ')[0]}: ${p.lastMessage.content}`
              : `${p.clientName} · ${p.code}`;

            return (
              <Link
                key={p.id}
                href={`/mobile/projects/${p.id}`}
                className="block bg-white border border-[#ECEEF2] rounded-2xl p-4 hover:border-[#F26B27]/50 transition-colors"
              >
                <div className="flex items-start gap-3">
                  <div
                    className="w-11 h-11 rounded-2xl text-white font-bold text-sm flex items-center justify-center shrink-0"
                    style={{ backgroundColor: p.avatarColor || '#F26B27' }}
                  >
                    {p.initials}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-[15px] font-bold text-[#111827] leading-snug truncate">
                        {p.name}
                      </h2>
                      <div className="flex flex-col items-end shrink-0 gap-1">
                        <span className="text-[11px] text-[#6B7280]">
                          {formatTimeShort(lastTime)}
                        </span>
                        {p.unreadCount > 0 && (
                          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#F26B27] text-white text-[11px] font-semibold flex items-center justify-center">
                            {p.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-[#6B7280] truncate mt-0.5">{lastText}</p>
                  </div>
                </div>

                {/* Striped Progress Bar */}
                <div className="mt-3.5 w-full h-2.5 bg-striped-orange rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#F26B27] rounded-full transition-all"
                    style={{ width: `${p.progress}%` }}
                  />
                </div>

                {/* Bottom Row */}
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="text-xs text-[#6B7280]">
                    Progress <strong className="text-[#111827]">{p.progress}%</strong> · {p.memberCount} anggota
                  </span>

                  {p.unpaidAmount !== null && (
                    <>
                      {p.overdueCount > 0 ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-medium">
                          {p.overdueCount} jatuh tempo
                        </span>
                      ) : p.unpaidAmount > 0 ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FFF3EC] text-[#F26B27] text-[11px] font-semibold">
                          Rp {formatCompactRupiah(p.unpaidAmount)}
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-medium">
                          Semua lunas
                        </span>
                      )}
                    </>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Create Project Modal */}
      {showNewModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 border border-[#ECEEF2]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#111827]">Buat Project Baru</h3>
              <button
                onClick={() => setShowNewModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-[#6B7280]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateProject} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">Nama Project</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Contoh: Renovasi Kantor Cabang"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#ECEEF2] focus:outline-none focus:border-[#F26B27]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">Nama Klien</label>
                <input
                  type="text"
                  required
                  value={newClient}
                  onChange={(e) => setNewClient(e.target.value)}
                  placeholder="Contoh: PT Maju Bersama"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#ECEEF2] focus:outline-none focus:border-[#F26B27]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[#111827] mb-1">Lokasi</label>
                  <input
                    type="text"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    placeholder="Jakarta"
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#ECEEF2] focus:outline-none focus:border-[#F26B27]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#111827] mb-1">Anggaran (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    value={newBudget}
                    onChange={(e) => setNewBudget(e.target.value)}
                    placeholder="50000000"
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#ECEEF2] focus:outline-none focus:border-[#F26B27]"
                  />
                </div>
              </div>
              {createError && (
                <div className="p-2.5 rounded-xl bg-red-50 text-xs text-red-700">{createError}</div>
              )}
              <button
                type="submit"
                disabled={creating}
                className="w-full py-2.5 rounded-xl bg-[#F26B27] text-white font-semibold text-sm hover:bg-[#D95B1C] disabled:opacity-60"
              >
                {creating ? 'Menyimpan...' : 'Simpan Project'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
