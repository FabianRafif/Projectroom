'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  Bell,
  CheckSquare,
  CreditCard,
  Download,
  FileBarChart2,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  PiggyBank,
  Search,
  Settings,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { AuthProvider, useAuth } from '@/components/AuthProvider';

const MAIN_MENU = [
  { href: '/finance', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/finance/transactions', label: 'Transaksi', icon: ArrowLeftRight },
  { href: '/finance/approvals', label: 'Persetujuan', icon: CheckSquare },
  { href: '/finance/invoices', label: 'Tagihan & Invoice', icon: FileText },
  { href: '/finance/payables', label: 'Hutang', icon: CreditCard },
  { href: '/finance/budgets', label: 'Anggaran Project', icon: PiggyBank },
];

const OTHER_MENU = [
  { href: '/finance/cashflow', label: 'Arus Kas', icon: Wallet },
  { href: '/finance/reports', label: 'Laporan', icon: FileBarChart2 },
  { href: '/finance/settings', label: 'Pengaturan Keuangan', icon: Settings },
  { href: '/finance/audit-logs', label: 'Audit Log', icon: History },
];

function FinanceShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout, lastEvent } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadNotif, setUnreadNotif] = useState(0);

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.replace('/');
      } else if (user.role !== 'finance' && user.role !== 'owner') {
        router.replace('/mobile');
      }
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (!user) return;
    fetch('/api/notifications', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setUnreadNotif(d.unreadCount || 0);
      })
      .catch(() => {});
  }, [user, lastEvent]);

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center text-sm text-[#6B7280]">
        Memuat Web App Finance...
      </div>
    );
  }

  const initials = user.fullName
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const todayLabel = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  const renderLink = (item: { href: string; label: string; icon: React.ComponentType<{ className?: string }> }) => {
    const Icon = item.icon;
    const active =
      item.href === '/finance'
        ? pathname === '/finance'
        : pathname.startsWith(item.href);

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => setSidebarOpen(false)}
        className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
          active
            ? 'bg-[#F26B27] text-white shadow-sm'
            : 'text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111827]'
        }`}
      >
        <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-[#9CA3AF]'}`} />
        <span>{item.label}</span>
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/30 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-[#ECEEF2] flex flex-col transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-[#ECEEF2] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#111827] text-white font-bold text-xs flex items-center justify-center relative">
              PR
              <span className="w-2 h-2 rounded-full bg-[#F26B27] absolute top-0 right-0 ring-2 ring-white" />
            </div>
            <div>
              <div className="text-sm font-bold text-[#111827] leading-none">ProjekRoom</div>
              <div className="text-[11px] text-[#6B7280] mt-0.5">Finance Workspace</div>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 rounded-lg text-[#6B7280]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3.5 space-y-5 overflow-y-auto">
          <div>
            <div className="px-3 mb-2 text-[11px] font-semibold text-[#9CA3AF] uppercase tracking-wider">
              Main Menu
            </div>
            <div className="space-y-1">{MAIN_MENU.map(renderLink)}</div>
          </div>

          <div>
            <div className="px-3 mb-2 text-[11px] font-semibold text-[#9CA3AF] uppercase tracking-wider">
              Lainnya
            </div>
            <div className="space-y-1">{OTHER_MENU.map(renderLink)}</div>
          </div>
        </nav>

        <div className="p-3 border-t border-[#ECEEF2] space-y-2">
          {user.role === 'owner' && (
            <Link
              href="/mobile"
              className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#F26B27] bg-[#FFF3EC] hover:bg-[#FFE4D4]"
            >
              <Smartphone className="w-4 h-4" />
              <span>Buka Project App</span>
            </Link>
          )}
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-2xl border border-[#ECEEF2] bg-[#F8F9FA]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#111827] text-white text-xs font-bold flex items-center justify-center shrink-0">
                {initials}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#111827] truncate">{user.fullName}</div>
                <div className="text-[10px] text-[#6B7280] truncate">{user.email}</div>
              </div>
            </div>
            <button
              onClick={logout}
              title="Keluar"
              className="p-1.5 rounded-lg text-[#F26B27] hover:bg-[#FFF3EC] shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-[#ECEEF2] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-[#ECEEF2] text-[#111827]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <div className="text-sm font-bold text-[#111827] leading-tight">
                Finance Dashboard
              </div>
              <div className="text-[11px] text-[#6B7280] hidden sm:block">{todayLabel}</div>
            </div>
          </div>

          <div className="hidden md:flex items-center flex-1 max-w-md relative">
            <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3.5" />
            <input
              type="text"
              readOnly
              onClick={() => router.push('/finance/transactions')}
              placeholder="Cari transaksi, invoice, atau project..."
              className="w-full pl-9 pr-12 py-1.5 text-xs rounded-full border border-[#ECEEF2] bg-[#F8F9FA] text-[#6B7280] cursor-pointer focus:outline-none"
            />
            <span className="absolute right-3 text-[10px] font-medium text-[#9CA3AF] bg-white px-1.5 py-0.5 rounded border border-[#ECEEF2]">
              ⌘F
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/finance/approvals"
              className="relative w-9 h-9 rounded-full border border-[#ECEEF2] bg-white flex items-center justify-center text-[#111827] hover:bg-[#F8F9FA]"
              title="Notifikasi & Persetujuan"
            >
              <Bell className="w-4 h-4" />
              {unreadNotif > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#F26B27] text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadNotif}
                </span>
              )}
            </Link>
            <Link
              href="/finance/reports"
              className="px-4 py-2 rounded-full bg-[#F26B27] hover:bg-[#D95B1C] text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <span>Export</span>
              <Download className="w-3.5 h-3.5" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 w-full">{children}</main>
      </div>
    </div>
  );
}

export default function FinanceLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <Suspense fallback={<div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center text-sm text-[#6B7280]">Memuat Web App Finance...</div>}>
        <FinanceShell>{children}</FinanceShell>
      </Suspense>
    </AuthProvider>
  );
}
