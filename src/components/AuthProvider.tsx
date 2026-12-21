'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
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
  triggerMeetingAlert: (m: Partial<ProjectMeeting>) => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  refreshUser: async () => {},
  logout: async () => {},
  lastEvent: null,
  triggerMeetingAlert: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastEvent, setLastEvent] = useState<RealtimeEvent | null>(null);
  const [toast, setToast] = useState<LiveToast | null>(null);
  const notifiedIdsRef = useRef<Set<string>>(new Set());

  const triggerMeetingAlert = useCallback((m: Partial<ProjectMeeting>) => {
    if (!m || !m.id || !m.title || !m.meetingDate) return;
    if (notifiedIdsRef.current.has(m.id)) return;
    notifiedIdsRef.current.add(m.id);

    const dateText = formatDateID(m.meetingDate);
    setToast({
      id: m.id,
      title: `Jadwal: ${m.title}`,
      subtitle: `${m.projectName || 'Google Calendar'} · ${m.startTime}–${m.endTime} WIB`,
      dateLabel: dateText,
      googleCalendarUrl: m.googleCalendarUrl,
    });

    if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
      const numericId = Math.abs(
        m.id.split('').reduce((acc, ch) => ((acc << 5) - acc + ch.charCodeAt(0)) | 0, 0)
      ) || Math.floor(Date.now() % 1000000);
      LocalNotifications.schedule({
        notifications: [
          {
            id: numericId,
            title: `Agenda Meeting: ${m.title}`,
            body: `${dateText} · Pukul ${m.startTime}–${m.endTime} WIB (${m.projectName || 'ProjekRoom'})`,
            channelId: 'projekroom_alerts',
          },
        ],
      }).catch(() => {});
    } else if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(`Agenda Meeting: ${m.title}`, {
          body: `${dateText} · Pukul ${m.startTime}–${m.endTime} WIB (${m.projectName || 'ProjekRoom'})`,
          icon: '/icon.svg',
        });
      } catch {
        // ignore
      }
    }

    setTimeout(() => {
      setToast((prev) => (prev?.id === m.id ? null : prev));
    }, 8000);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        return;
      }
      // If access token expired, silently exchange refresh token via /api/auth/refresh
      const refreshRes = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (refreshRes.ok) {
        const rData = await refreshRes.json();
        setUser(rData.user);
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

    if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
      LocalNotifications.requestPermissions().catch(() => {});
      LocalNotifications.createChannel({
        id: 'projekroom_alerts',
        name: 'Jadwal & Notifikasi ProjekRoom',
        description: 'Notifikasi jadwal meeting dan Google Calendar realtime',
        importance: 5,
        visibility: 1,
      }).catch(() => {});
    }

    let urlHandle: { remove: () => Promise<void> } | null = null;
    let backHandle: { remove: () => Promise<void> } | null = null;
    if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
      App.addListener('appUrlOpen', ({ url }) => {
        if (url && url.startsWith('projekroom://')) {
          Browser.close().catch(() => {});
          const target = url.replace('projekroom://', '/mobile/');
          window.location.replace(target);
        }
      })
        .then((h) => {
          urlHandle = h;
        })
        .catch(() => {});

      App.addListener('backButton', ({ canGoBack }) => {
        const path = window.location.pathname;
        if (path === '/mobile' || path === '/finance' || path === '/') {
          App.minimizeApp().catch(() => {});
        } else if (canGoBack && window.history.length > 1) {
          window.history.back();
        } else {
          window.location.replace(user.role === 'finance' ? '/finance' : '/mobile');
        }
      })
        .then((h) => {
          backHandle = h;
        })
        .catch(() => {});
    }

    const es = new EventSource('/api/realtime');
    es.onmessage = (e) => {
      try {
        const parsed = JSON.parse(e.data) as RealtimeEvent;
        if (parsed.channel !== 'connected') {
          setLastEvent(parsed);

          if (parsed.channel === 'meetings:updated') {
            const m = parsed.payload as Partial<ProjectMeeting> | undefined;
            if (m) triggerMeetingAlert(m);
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
              const row = payload.new as { key?: string; data?: unknown } | undefined;
              const key = row?.key || 'sync';
              if (key === 'meetings' && Array.isArray(row?.data) && row.data.length > 0) {
                const latest = row.data[row.data.length - 1] as Partial<ProjectMeeting>;
                if (latest?.createdAt && Date.now() - new Date(latest.createdAt).getTime() < 60000) {
                  triggerMeetingAlert(latest);
                }
              }
              setLastEvent({
                channel: `supabase:${key}`,
                payload: payload.new,
                timestamp: new Date().toISOString(),
              });
            }
          )
          .subscribe()
      : null;

    const runGoogleSync = () => {
      fetch('/api/meetings/google-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((sd: { syncedCount?: number; addedMeetings?: ProjectMeeting[] } | null) => {
          if (sd?.syncedCount && sd.syncedCount > 0 && Array.isArray(sd.addedMeetings)) {
            sd.addedMeetings.forEach((m) => triggerMeetingAlert(m));
            setLastEvent({
              channel: 'meetings:updated',
              payload: sd.addedMeetings[0],
              timestamp: new Date().toISOString(),
            });
          }
        })
        .catch(() => {});
    };

    // Sync immediately on login, when app returns to foreground, and every 25s
    runGoogleSync();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') runGoogleSync();
    };
    document.addEventListener('visibilitychange', onVisibility);
    const syncTimer = setInterval(runGoogleSync, 25000);
    const refreshTimer = setInterval(() => {
      fetch('/api/auth/refresh', { method: 'POST' }).catch(() => {});
    }, 45 * 60 * 1000);

    return () => {
      es.close();
      clearInterval(syncTimer);
      clearInterval(refreshTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      if (urlHandle) urlHandle.remove().catch(() => {});
      if (backHandle) backHandle.remove().catch(() => {});
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
    };
  }, [user, triggerMeetingAlert]);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    window.location.href = '/';
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, logout, lastEvent, triggerMeetingAlert }}>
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
