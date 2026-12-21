'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { formatTimeShort } from '@/lib/format';
import { AppNotification } from '@/lib/types';

export default function MobileNotificationsPage() {
  const { lastEvent } = useAuth();
  const [items, setItems] = useState<AppNotification[]>([]);

  const load = useCallback(async () => {
    const res = await fetch('/api/notifications', { cache: 'no-store' });
    if (res.ok) {
      const d = await res.json();
      setItems(d.notifications || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (lastEvent) load();
  }, [lastEvent, load]);

  async function markAllRead() {
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    await load();
  }

  async function clearAll() {
    if (!window.confirm('Bersihkan semua data notifikasi?')) return;
    await fetch('/api/notifications', { method: 'DELETE' });
    setItems([]);
  }

  return (
    <div className="px-4 pt-5 pb-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">Notifikasi</h1>
          <p className="text-xs text-[#64748B]">Pembaruan aktivitas project realtime</p>
        </div>
        <div className="flex items-center gap-1.5">
          {items.some((n) => !n.isRead) && (
            <button
              onClick={markAllRead}
              className="px-3 py-1.5 rounded-xl bg-white border border-[#ECEEF2] text-xs font-medium text-[#F26B27] flex items-center gap-1"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Tandai dibaca</span>
            </button>
          )}
          {items.length > 0 && (
            <button
              onClick={clearAll}
              className="px-3 py-1.5 rounded-xl bg-white border border-red-200 hover:bg-red-50 text-xs font-medium text-red-600 flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Bersihkan</span>
            </button>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-8 text-center">
          <Bell className="w-7 h-7 text-[#94A3B8] mx-auto mb-2" />
          <p className="text-xs text-[#64748B]">Belum ada notifikasi.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <Link
              key={n.id}
              href={n.linkUrl || '/mobile'}
              className={`block rounded-2xl p-3.5 border transition-colors ${
                n.isRead
                  ? 'bg-white border-[#ECEEF2]'
                  : 'bg-[#FFF3EC] border-[#F26B27]/30'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-sm font-bold text-[#0F172A]">{n.title}</div>
                <span className="text-[11px] text-[#64748B] shrink-0">
                  {formatTimeShort(n.createdAt)}
                </span>
              </div>
              <p className="text-xs text-[#64748B] mt-1">{n.message}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
