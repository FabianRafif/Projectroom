'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { Bell, Calendar, ChevronLeft, ChevronRight, Clock, ExternalLink, MapPin, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { formatDateID } from '@/lib/format';
import { ProjectMeeting } from '@/lib/types';

export default function MeetingsPage() {
  const { user, lastEvent, triggerMeetingAlert } = useAuth();
  const [meetings, setMeetings] = useState<ProjectMeeting[]>([]);
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [meetingDate, setMeetingDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [locationOrLink, setLocationOrLink] = useState('https://meet.google.com/');
  const [description, setDescription] = useState('');
  const [openGoogleCalendar, setOpenGoogleCalendar] = useState(false);
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Google Calendar OAuth + iCal sync state
  const [googleConnected, setGoogleConnected] = useState(false);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [syncingIcal, setSyncingIcal] = useState(false);
  const [syncStatus, setSyncStatus] = useState('');
  const [notifPerm, setNotifPerm] = useState<string>('default');

  const load = useCallback(async () => {
    try {
      const [mtgRes, projRes] = await Promise.all([
        fetch('/api/meetings', { cache: 'no-store' }),
        fetch('/api/projects', { cache: 'no-store' }),
      ]);
      if (mtgRes.ok) {
        const md = await mtgRes.json();
        setMeetings(md.meetings || []);
      }
      if (projRes.ok) {
        const pd = await projRes.json();
        setProjects(pd.projects || []);
        if (pd.projects?.length && !projectId) {
          setProjectId(pd.projects[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifPerm(Notification.permission);
    }
    fetch('/api/meetings/google-sync', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setGoogleConnected(Boolean(d.connected));
          setGoogleEmail(d.email || null);
          if (d.connected) {
            // Auto-sync once on mount when Google OAuth is connected
            fetch('/api/meetings/google-sync', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({}),
            })
              .then((sr) => (sr.ok ? sr.json() : null))
              .then((sd) => {
                if (sd?.syncedCount > 0) load();
              })
              .catch(() => {});
          }
        }
      })
      .catch(() => {});
  }, [load]);

  async function handleEnableNotif() {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
  }

  useEffect(() => {
    load();
  }, [load]);

  // Realtime zero-lag update when meetings:updated arrives
  useEffect(() => {
    if (lastEvent?.channel === 'meetings:updated') {
      load();
    }
  }, [lastEvent, load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/meetings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          title,
          meetingDate,
          startTime,
          endTime,
          locationOrLink,
          description,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal menjadwalkan meeting.');
        return;
      }

      const created = data.meeting as ProjectMeeting;
      // Immediately prepend/sort into local list without waiting
      setMeetings((prev) =>
        [...prev.filter((x) => x.id !== created.id), created].sort((a, b) =>
          `${a.meetingDate}T${a.startTime}`.localeCompare(`${b.meetingDate}T${b.startTime}`)
        )
      );
      triggerMeetingAlert(created);

      if (openGoogleCalendar && !googleConnected && !Capacitor.isNativePlatform() && created.googleCalendarUrl) {
        window.open(created.googleCalendarUrl, '_blank', 'noopener,noreferrer');
      }

      setTitle('');
      setDescription('');
      setShowModal(false);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Batalkan jadwal meeting ini?')) return;
    const res = await fetch(`/api/meetings?id=${id}`, { method: 'DELETE' });
    if (res.ok) {
      setMeetings((prev) => prev.filter((m) => m.id !== id));
    }
  }

  return (
    <div className="px-4 md:px-6 pt-5 pb-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#111827]">Jadwal Meeting & Google Calendar</h1>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Jadwalkan meeting proyek dan kirim notifikasi realtime langsung ke tim tanpa refresh.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {notifPerm !== 'granted' && (
            <button
              type="button"
              onClick={handleEnableNotif}
              className="px-3.5 py-2.5 rounded-full bg-white border border-[#ECEEF2] hover:bg-[#F8F9FA] text-[#111827] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <Bell className="w-4 h-4 text-[#F26B27]" />
              <span>Aktifkan Notif HP/Web</span>
            </button>
          )}
          <button
            onClick={() => setShowModal(true)}
            className="px-4 py-2.5 rounded-full bg-[#F26B27] hover:bg-[#D95B1C] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Jadwalkan Meeting</span>
          </button>
        </div>
      </div>

      {/* Google Calendar OAuth Auto-Sync Card */}
      <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#111827]">
                Integrasi Otomatis Google Calendar
              </span>
              {googleConnected && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-semibold">
                  Terhubung{googleEmail ? `: ${googleEmail}` : ''}
                </span>
              )}
            </div>
            <div className="text-[11px] text-[#6B7280] mt-0.5">
              {googleConnected
                ? 'Setiap jadwal yang Anda buat di ProjekRoom langsung tersimpan otomatis ke Google Calendar (hari, jam, & kegiatan) dan jadwal baru dari Google Calendar masuk otomatis secara realtime.'
                : 'Hubungkan akun Google 1 kali agar jadwal dari ProjekRoom langsung tersimpan otomatis ke Google Calendar tanpa mengetik ulang.'}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {googleConnected ? (
              <>
                <button
                  type="button"
                  disabled={syncingIcal}
                  onClick={async () => {
                    setSyncingIcal(true);
                    setSyncStatus('');
                    try {
                      const res = await fetch('/api/meetings/google-sync', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({}),
                      });
                      const d = await res.json();
                      if (Array.isArray(d.addedMeetings)) {
                        d.addedMeetings.forEach((m: ProjectMeeting) => triggerMeetingAlert(m));
                      }
                      setSyncStatus(
                        d.syncedCount > 0
                          ? `${d.syncedCount} jadwal baru dari Google Calendar masuk!`
                          : `Semua jadwal sudah sinkron (${d.totalFound || 0} acara).`
                      );
                      await load();
                    } finally {
                      setSyncingIcal(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-[#111827] hover:bg-black text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingIcal ? 'animate-spin' : ''}`} />
                  <span>{syncingIcal ? 'Menyinkronkan...' : 'Sinkronkan Google Calendar'}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm('Putuskan / logout akun Google Calendar dari ProjekRoom?')) return;
                    const res = await fetch('/api/google/auth', { method: 'DELETE' });
                    if (res.ok) {
                      setGoogleConnected(false);
                      setGoogleEmail(null);
                      setSyncStatus('Akun Google Calendar telah diputuskan (logout).');
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white border border-red-200 hover:bg-red-50 text-red-600 text-xs font-semibold"
                >
                  Logout Google
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  if (Capacitor.isNativePlatform()) {
                    try {
                      const res = await fetch('/api/google/auth?app=1&mode=json', { cache: 'no-store' });
                      const d = await res.json();
                      if (res.ok && d.url) {
                        await Browser.open({ url: d.url });
                        return;
                      }
                    } catch {
                      // fallback below
                    }
                  }
                  window.location.href = '/api/google/auth';
                }}
                className="px-4 py-2 rounded-xl bg-[#111827] hover:bg-black text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Calendar className="w-3.5 h-3.5 text-[#F26B27]" />
                <span>Hubungkan Akun Google Calendar</span>
              </button>
            )}
          </div>
        </div>
        {syncStatus && (
          <div className="text-xs font-medium text-[#F26B27]">{syncStatus}</div>
        )}
      </div>

      {/* Interactive Built-in Monthly Calendar (click any date to filter or add schedule directly) */}
      {(() => {
        const year = calMonth.getFullYear();
        const month = calMonth.getMonth();
        const firstDayOfWeek = new Date(year, month, 1).getDay(); // 0=Sun
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const monthLabel = new Intl.DateTimeFormat('id-ID', {
          month: 'long',
          year: 'numeric',
        }).format(calMonth);
        const cells: Array<number | null> = [
          ...Array(firstDayOfWeek).fill(null),
          ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
        ];
        const todayStr = new Date().toISOString().slice(0, 10);

        return (
          <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCalMonth(new Date(year, month - 1, 1))}
                  className="p-1.5 rounded-lg border border-[#ECEEF2] hover:bg-[#F8F9FA]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-sm font-bold text-[#111827] capitalize">{monthLabel}</span>
                <button
                  type="button"
                  onClick={() => setCalMonth(new Date(year, month + 1, 1))}
                  className="p-1.5 rounded-lg border border-[#ECEEF2] hover:bg-[#F8F9FA]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              {selectedDate && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMeetingDate(selectedDate);
                      setShowModal(true);
                    }}
                    className="px-3 py-1 rounded-full bg-[#F26B27] text-white text-[11px] font-semibold"
                  >
                    + Jadwal {formatDateID(selectedDate)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate('')}
                    className="text-[11px] text-[#6B7280] hover:text-[#111827]"
                  >
                    Semua
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[#6B7280]">
              {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d) => (
                <div key={d} className="py-1">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {cells.map((day, idx) => {
                if (!day) return <div key={`empty-${idx}`} className="h-10" />;
                const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const dayMeetings = meetings.filter((m) => m.meetingDate === dateStr);
                const isSelected = selectedDate === dateStr;
                const isToday = todayStr === dateStr;

                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => {
                      setSelectedDate(isSelected ? '' : dateStr);
                      setMeetingDate(dateStr);
                    }}
                    className={`h-10 rounded-xl flex flex-col items-center justify-center text-xs font-semibold relative transition-colors ${
                      isSelected
                        ? 'bg-[#F26B27] text-white'
                        : isToday
                        ? 'bg-[#FFF3EC] text-[#F26B27] border border-[#F26B27]/40'
                        : 'hover:bg-[#F8F9FA] text-[#111827]'
                    }`}
                  >
                    <span>{day}</span>
                    {dayMeetings.length > 0 && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                          isSelected ? 'bg-white' : 'bg-[#F26B27]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {[1, 2].map((i) => (
            <div key={i} className="h-36 bg-white rounded-2xl border border-[#ECEEF2] animate-pulse" />
          ))}
        </div>
      ) : meetings.length === 0 ? (
        <div className="bg-white border border-[#ECEEF2] rounded-2xl p-10 text-center">
          <Calendar className="w-8 h-8 text-[#F26B27] mx-auto mb-2" />
          <p className="text-sm font-bold text-[#111827]">Belum ada jadwal meeting</p>
          <p className="text-xs text-[#6B7280] mt-1">
            Klik <strong>Jadwalkan Meeting</strong> untuk menambahkan jadwal ke Google Calendar dan memberi notifikasi realtime ke tim.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {meetings
            .filter((m) => !selectedDate || m.meetingDate === selectedDate)
            .map((m) => (
            <div
              key={m.id}
              className="bg-white border border-[#ECEEF2] rounded-2xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFF3EC] text-[#F26B27] text-[11px] font-semibold">
                    {m.projectName}
                  </span>
                  {(user?.role === 'owner' || user?.role === 'pm' || m.createdBy === user?.id) && (
                    <button
                      onClick={() => handleDelete(m.id)}
                      className="p-1 rounded-lg text-[#6B7280] hover:text-red-600 hover:bg-red-50"
                      title="Hapus Jadwal"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <h2 className="text-base font-bold text-[#111827]">{m.title}</h2>

                <div className="space-y-1 text-xs text-[#6B7280]">
                  <div className="flex items-center gap-1.5 text-[#111827] font-semibold">
                    <Calendar className="w-3.5 h-3.5 text-[#F26B27]" />
                    <span>{formatDateID(m.meetingDate)}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#6B7280]" />
                    <span>
                      {m.startTime} – {m.endTime} WIB
                    </span>
                  </div>
                  {m.locationOrLink && (
                    <div className="flex items-center gap-1.5 truncate">
                      <MapPin className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
                      <span className="truncate">{m.locationOrLink}</span>
                    </div>
                  )}
                </div>

                {m.description && (
                  <p className="text-xs text-[#6B7280] line-clamp-2">{m.description}</p>
                )}
              </div>

              <div className="pt-3 border-t border-[#ECEEF2] flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#6B7280]">Oleh {m.createdByName}</span>
                <a
                  href={m.googleCalendarUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-full bg-[#111827] hover:bg-black text-white text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <span>Google Calendar</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Tambah Jadwal Meeting */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 border border-[#ECEEF2]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#111827]">
                Jadwalkan Meeting (Google Calendar)
              </h3>
              <button onClick={() => setShowModal(false)}>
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
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Judul Meeting</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Koordinasi Progress Minggu 2"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={meetingDate}
                    onChange={(e) => setMeetingDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-[#ECEEF2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Mulai</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-[#ECEEF2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Selesai</label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-xl border border-[#ECEEF2]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Lokasi / Link Google Meet</label>
                <input
                  type="text"
                  value={locationOrLink}
                  onChange={(e) => setLocationOrLink(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Agenda / Catatan</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Pembahasan material & target minggu depan..."
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#111827]">
                <input
                  type="checkbox"
                  checked={openGoogleCalendar}
                  onChange={(e) => setOpenGoogleCalendar(e.target.checked)}
                />
                <span>Langsung buka Google Calendar setelah disimpan</span>
              </label>
              {error && (
                <div className="p-2.5 rounded-xl bg-red-50 text-xs text-red-700">{error}</div>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-[#F26B27] hover:bg-[#D95B1C] text-white font-semibold text-sm disabled:opacity-60"
              >
                {submitting ? 'Menyimpan...' : 'Simpan & Kirim Notifikasi Realtime'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
