'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, Calendar, CheckSquare, FolderKanban, LogOut, Menu, Monitor, User, Users, X } from 'lucide-react';
import { AuthProvider, useAuth } from '@/components/AuthProvider';

function ProjectWebShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.replace('/');
      } else if (user.role === 'finance' && !user.canAccessMobile) {
        router.replace('/finance');
      }
    }
  }, [user, loading, router]);

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center text-sm text-[#6B7280]">
        Memuat ProjekRoom...
      </div>
    );
  }

  const canSeeApprovals = user.role === 'owner' || user.role === 'pm';
  const initials = user.fullName
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex">
      {/* Backdrop for narrow web screens */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/30 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Web Sidebar */}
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
              <div className="text-[11px] text-[#6B7280] mt-0.5">{user.roleLabel}</div>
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
            <div className="space-y-1">
              <Link
                href="/mobile"
                onClick={() => setSidebarOpen(false)}
                className={`relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  pathname === '/mobile' || pathname.startsWith('/mobile/projects/')
                    ? 'bg-[#F26B27] text-white shadow-sm'
                    : 'text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111827]'
                }`}
              >
                <FolderKanban className="w-4 h-4" />
                <span>Project</span>
              </Link>

              {canSeeApprovals && (
                <Link
                  href="/mobile/approvals"
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    pathname.startsWith('/mobile/approvals')
                      ? 'bg-[#F26B27] text-white shadow-sm'
                      : 'text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111827]'
                  }`}
                >
                  <CheckSquare className="w-4 h-4" />
                  <span>Approval</span>
                </Link>
              )}

              <Link
                href="/mobile/meetings"
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  pathname.startsWith('/mobile/meetings')
                    ? 'bg-[#F26B27] text-white shadow-sm'
                    : 'text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111827]'
                }`}
              >
                <Calendar className="w-4 h-4" />
                <span>Jadwal Meeting</span>
              </Link>

              <Link
                href="/mobile/notifications"
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  pathname.startsWith('/mobile/notifications')
                    ? 'bg-[#F26B27] text-white shadow-sm'
                    : 'text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111827]'
                }`}
              >
                <Bell className="w-4 h-4" />
                <span>Notifikasi</span>
              </Link>
            </div>
          </div>

          <div>
            <div className="px-3 mb-2 text-[11px] font-semibold text-[#9CA3AF] uppercase tracking-wider">
              Lainnya
            </div>
            <div className="space-y-1">
              {user.role === 'owner' && (
                <>
                  <Link
                    href="/mobile/team"
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      pathname.startsWith('/mobile/team')
                        ? 'bg-[#F26B27] text-white shadow-sm'
                        : 'text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111827]'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    <span>Kelola Tim</span>
                  </Link>
                  <Link
                    href="/finance"
                    onClick={() => setSidebarOpen(false)}
                    className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#F26B27] bg-[#FFF3EC] hover:bg-[#FFE4D4] transition-colors"
                  >
                    <Monitor className="w-4 h-4" />
                    <span>Web App Finance</span>
                  </Link>
                </>
              )}
              <Link
                href="/mobile/profile"
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  pathname.startsWith('/mobile/profile')
                    ? 'bg-[#F26B27] text-white shadow-sm'
                    : 'text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111827]'
                }`}
              >
                <User className="w-4 h-4" />
                <span>Profil & Akun</span>
              </Link>
            </div>
          </div>
        </nav>

        <div className="p-3 border-t border-[#ECEEF2]">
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

      {/* Main Web Content */}
      <div className="flex-1 min-w-0 min-h-screen bg-[#F8F9FA] flex flex-col">
        {/* Compact Top Bar for narrower web viewports */}
        <div className="lg:hidden h-14 bg-white border-b border-[#ECEEF2] px-4 flex items-center justify-between sticky top-0 z-20">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-xl border border-[#ECEEF2] text-[#111827]"
            aria-label="Buka Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="text-sm font-bold text-[#111827]">ProjekRoom</span>
          <Link
            href="/mobile/notifications"
            className="p-2 rounded-xl border border-[#ECEEF2] text-[#111827]"
            aria-label="Notifikasi"
          >
            <Bell className="w-4 h-4" />
          </Link>
        </div>

        <main className="flex-1 w-full pb-6">{children}</main>
      </div>
    </div>
  );
}

export default function MobileLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <Suspense fallback={<div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center text-sm text-[#6B7280]">Memuat ProjekRoom...</div>}>
        <ProjectWebShell>{children}</ProjectWebShell>
      </Suspense>
    </AuthProvider>
  );
}
