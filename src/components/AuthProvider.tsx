'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Calendar, X } from 'lucide-react';
import { formatDateID } from '@/lib/format';
import { getSupabaseBrowser } from '@/lib/supabase';
import { ProjectMeeting, SafeUser } from '@/lib/types';

interface RealtimeEvent {
  channel: string;
  payload: unknown;
  timestamp: string;
}

interface LiveToast {
  id: string;
  title: string;
  subtitle: string;
  dateLabel?: string;
  googleCalendarUrl?: string;
}

interface AuthContextValue {
  user: SafeUser | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  lastEvent: RealtimeEvent | null;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  refreshUser: async () => {},
  logout: async () => {},
  lastEvent: null,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastEvent, setLastEvent] = useState<RealtimeEvent | null>(null);
  const [toast, setToast] = useState<LiveToast | null>(null);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    if (!user) return;
    const es = new EventSource('/api/realtime');
    es.onmessage = (e) => {
      try {
        const parsed = JSON.parse(e.data) as RealtimeEvent;
        if (parsed.channel !== 'connected') {
          setLastEvent(parsed);

          if (parsed.channel === 'meetings:updated') {
            const m = parsed.payload as Partial<ProjectMeeting> | undefined;
            if (m && m.id && m.title && m.meetingDate) {
              const dateText = formatDateID(m.meetingDate);
              setToast({
                id: m.id,
                title: `Jadwal: ${m.title}`,
                subtitle: `${m.projectName || 'Google Calendar'} · ${m.startTime}–${m.endTime} WIB`,
                dateLabel: dateText,
                googleCalendarUrl: m.googleCalendarUrl,
              });
              if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
                try {
                  new Notification(`Jadwal Baru: ${m.title}`, {
                    body: `${dateText} (${m.startTime}–${m.endTime} WIB)`,
                    icon: '/icon.svg',
                  });
                } catch {
                  // ignore
                }
              }
              setTimeout(() => {
                setToast((prev) => (prev?.id === m.id ? null : prev));
              }, 8000);
            }
          }
        }
      } catch {
        // ignore ping
      }
    };
    const supabase = getSupabaseBrowser();
    const channel = supabase
      ? supabase
          .channel('projekroom_realtime')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'projekroom_collections' },
            (payload) => {
              const key = (payload.new as { key?: string })?.key || 'sync';
              setLastEvent({
                channel: `supabase:${key}`,
                payload: payload.new,
                timestamp: new Date().toISOString(),
              });
            }
          )
          .subscribe()
      : null;

    // Background Google Calendar auto-sync every 25s if user configured an iCal link
    const syncTimer = setInterval(() => {
      fetch('/api/meetings/google-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }).catch(() => {});
    }, 25000);

    return () => {
      es.close();
      clearInterval(syncTimer);
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
    };
  }, [user]);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    window.location.href = '/';
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, logout, lastEvent }}>
      {children}
      {toast && (
        <div className="fixed top-4 right-4 z-[70] w-80 max-w-[calc(100vw-2rem)] bg-white border border-[#ECEEF2] rounded-2xl shadow-lg p-3.5 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#FFF3EC] text-[#F26B27] flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-[#111827] truncate">{toast.title}</div>
            {toast.dateLabel && (
              <div className="text-[11px] font-semibold text-[#F26B27] mt-0.5">
                {toast.dateLabel}
              </div>
            )}
            <div className="text-[11px] text-[#6B7280] truncate">{toast.subtitle}</div>
            {toast.googleCalendarUrl && (
              <a
                href={toast.googleCalendarUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-block mt-1.5 text-[11px] font-semibold text-[#F26B27] hover:underline"
              >
                Buka di Google Calendar →
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-1 rounded-lg hover:bg-[#F8F9FA] text-[#6B7280] shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
