import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { requireAuth } from '@/lib/auth';
import { createId, mutateDB, pushNotification, readDB, refreshDB } from '@/lib/db';
import { formatDateID } from '@/lib/format';
import { listGoogleCalendarEvents } from '@/lib/google-calendar';
import { realtimeBus } from '@/lib/realtime';
import { ProjectMeeting } from '@/lib/types';

interface ParsedIcsEvent {
  uid: string;
  summary: string;
  meetingDate: string;
  startTime: string;
  endTime: string;
  location?: string;
  description?: string;
}

function parseIcsDateTime(raw: string): { date: string; time: string } {
  const val = raw.trim();
  // Format: 20261221T090000Z or 20261221T090000 or 20261221
  const match = val.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z)?)?/);
  if (!match) {
    return { date: new Date().toISOString().slice(0, 10), time: '09:00' };
  }
  const [, y, m, d, hh, mm, isUtc] = match;
  if (!hh || !mm) {
    return { date: `${y}-${m}-${d}`, time: '09:00' };
  }
  if (isUtc) {
    // Convert UTC to WIB (UTC+7)
    const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm)));
    const wib = new Date(dt.getTime() + 7 * 3600000);
    return {
      date: wib.toISOString().slice(0, 10),
      time: wib.toISOString().slice(11, 16),
    };
  }
  return {
    date: `${y}-${m}-${d}`,
    time: `${hh}:${mm}`,
  };
}

function parseIcsEvents(icsText: string): ParsedIcsEvent[] {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const blocks = unfolded.split('BEGIN:VEVENT').slice(1);
  const events: ParsedIcsEvent[] = [];

  for (const block of blocks) {
    const endIdx = block.indexOf('END:VEVENT');
    const body = endIdx >= 0 ? block.slice(0, endIdx) : block;
    const lines = body.split(/\r?\n/);

    let uid = '';
    let summary = '';
    let dtStart = '';
    let dtEnd = '';
    let location = '';
    let description = '';

    for (const line of lines) {
      if (line.startsWith('UID:')) uid = line.slice(4).trim();
      else if (line.startsWith('SUMMARY:')) summary = line.slice(8).trim();
      else if (line.startsWith('DTSTART')) {
        const idx = line.indexOf(':');
        if (idx >= 0) dtStart = line.slice(idx + 1).trim();
      } else if (line.startsWith('DTEND')) {
        const idx = line.indexOf(':');
        if (idx >= 0) dtEnd = line.slice(idx + 1).trim();
      } else if (line.startsWith('LOCATION:')) location = line.slice(9).trim();
      else if (line.startsWith('DESCRIPTION:')) description = line.slice(12).trim();
    }

    if (!uid || !summary || !dtStart) continue;
    const start = parseIcsDateTime(dtStart);
    const end = dtEnd ? parseIcsDateTime(dtEnd) : { date: start.date, time: start.time };

    events.push({
      uid,
      summary: summary.replace(/\\,/g, ',').replace(/\\n/g, ' '),
      meetingDate: start.date,
      startTime: start.time,
      endTime: end.time,
      location: location.replace(/\\,/g, ','),
      description: description.replace(/\\n/g, '\n').slice(0, 300),
    });
  }
  return events;
}

export async function GET() {
  try {
    await requireAuth();
    await refreshDB();
    const db = readDB();
    return NextResponse.json({
      connected: Boolean(db.financeSettings.googleTokens?.accessToken),
      email: db.financeSettings.googleTokens?.email || null,
      icalUrl: db.financeSettings.googleCalendarIcalUrl || '',
    });
  } catch (err) {
    return handleApiError(err);
  }
}

function normalizeIcalUrl(raw: string): string {
  let url = raw.trim();
  if (url.startsWith('webcal://')) {
    url = 'https://' + url.slice('webcal://'.length);
  }
  // If user pasted Google Calendar embed/share URL, convert to public iCal URL
  if (url.includes('calendar.google.com/calendar/embed') || url.includes('calendar.google.com/calendar/u/')) {
    try {
      const parsed = new URL(url);
      const src = parsed.searchParams.get('src');
      if (src) {
        return `https://calendar.google.com/calendar/ical/${encodeURIComponent(src)}/public/basic.ics`;
      }
    } catch {
      // ignore
    }
  }
  return url;
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json().catch(() => ({}));
    const providedUrl = body?.icalUrl !== undefined ? String(body.icalUrl).trim() : undefined;

    await refreshDB();
    const dbBefore = readDB();

    // 1. Prefer Google Calendar OAuth API v3 when connected
    if (providedUrl === undefined && dbBefore.financeSettings.googleTokens?.accessToken) {
      const apiEvents = await listGoogleCalendarEvents();
      if (apiEvents) {
        const addedMeetings: ProjectMeeting[] = [];
        await mutateDB((db) => {
          if (!Array.isArray(db.meetings)) db.meetings = [];
          const defaultProject = db.projects[0];
          const projectId = defaultProject?.id || 'general';
          const projectName = defaultProject?.name || 'Google Calendar';

          for (const ev of apiEvents) {
            if (!ev.id || !ev.summary) continue;
            const exists = db.meetings.some(
              (m) => m.googleEventId === ev.id || m.externalUid === ev.id
            );
            if (exists) continue;

            const rawStart = ev.start?.dateTime || ev.start?.date || '';
            const rawEnd = ev.end?.dateTime || ev.end?.date || rawStart;
            const meetingDate = rawStart.slice(0, 10) || new Date().toISOString().slice(0, 10);
            const startTime = rawStart.includes('T') ? rawStart.slice(11, 16) : '09:00';
            const endTime = rawEnd.includes('T') ? rawEnd.slice(11, 16) : '10:00';

            const newMeeting: ProjectMeeting = {
              id: createId('mtg'),
              googleEventId: ev.id,
              projectId,
              projectName,
              title: ev.summary,
              description: ev.description,
              meetingDate,
              startTime,
              endTime,
              locationOrLink: ev.location || 'Google Calendar',
              googleCalendarUrl: ev.htmlLink || 'https://calendar.google.com',
              attendeeIds: [user.id],
              createdBy: user.id,
              createdByName: 'Google Calendar',
              createdAt: new Date().toISOString(),
            };
            db.meetings.push(newMeeting);
            addedMeetings.push(newMeeting);

            for (const u of db.users.filter((usr) => usr.isActive)) {
              pushNotification(db, {
                userId: u.id,
                projectId,
                type: 'meeting_scheduled',
                title: `Acara Google Calendar: ${ev.summary}`,
                message: `${formatDateID(meetingDate)} (${startTime}–${endTime} WIB)`,
                linkUrl: '/mobile/meetings',
              });
            }
          }
        });

        for (const m of addedMeetings) {
          realtimeBus.emit('meetings:updated', m);
          realtimeBus.emit('notifications:updated', { type: 'meeting_scheduled', meeting: m });
        }

        return NextResponse.json({
          syncedCount: addedMeetings.length,
          totalFound: apiEvents.length,
          addedMeetings,
          mode: 'oauth',
        });
      }
    }

    const rawUrl = providedUrl !== undefined ? providedUrl : (dbBefore.financeSettings.googleCalendarIcalUrl || '');

    if (!rawUrl) {
      if (providedUrl === undefined) {
        return NextResponse.json({ syncedCount: 0, totalFound: 0, configured: false });
      }
      return NextResponse.json(
        { error: 'Link iCal Google Calendar belum diisi.' },
        { status: 400 }
      );
    }

    const icalUrl = normalizeIcalUrl(rawUrl);

    if (!icalUrl.startsWith('https://') && !icalUrl.startsWith('http://')) {
      return NextResponse.json(
        { error: 'Link iCal Google Calendar harus diawali https:// atau webcal://.' },
        { status: 400 }
      );
    }

    let res: Response;
    try {
      res = await fetch(icalUrl, {
        cache: 'no-store',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; ProjekRoom/1.0)',
          Accept: 'text/calendar, text/plain, */*',
        },
      });
    } catch {
      return NextResponse.json(
        { error: 'Tidak dapat menghubungi server Google Calendar. Periksa kembali link iCal Anda.' },
        { status: 400 }
      );
    }

    if (!res.ok) {
      return NextResponse.json(
        { error: `Gagal mengambil data Google Calendar (HTTP ${res.status}). Gunakan "Alamat rahasia dalam format iCal" yang berakhiran .ics.` },
        { status: 400 }
      );
    }

    const icsText = await res.text();
    if (!icsText.includes('BEGIN:VCALENDAR')) {
      return NextResponse.json(
        { error: 'Link tersebut bukan format iCal (.ics). Pastikan Anda menyalin "Alamat rahasia dalam format iCal" dari Setelan Google Calendar.' },
        { status: 400 }
      );
    }
    const parsedEvents = parseIcsEvents(icsText);

    const addedMeetings: ProjectMeeting[] = [];

    await mutateDB((db) => {
      db.financeSettings.googleCalendarIcalUrl = icalUrl;
      db.financeSettings.updatedAt = new Date().toISOString();
      if (!Array.isArray(db.meetings)) db.meetings = [];

      const defaultProject = db.projects[0];
      const projectId = defaultProject?.id || 'general';
      const projectName = defaultProject?.name || 'Google Calendar';

      for (const ev of parsedEvents) {
        const exists = db.meetings.some((m) => m.externalUid === ev.uid);
        if (exists) continue;

        const newMeeting: ProjectMeeting = {
          id: createId('mtg'),
          externalUid: ev.uid,
          projectId,
          projectName,
          title: ev.summary,
          description: ev.description,
          meetingDate: ev.meetingDate,
          startTime: ev.startTime,
          endTime: ev.endTime,
          locationOrLink: ev.location || 'Google Calendar',
          googleCalendarUrl: 'https://calendar.google.com',
          attendeeIds: [user.id],
          createdBy: user.id,
          createdByName: 'Google Calendar Sync',
          createdAt: new Date().toISOString(),
        };
        db.meetings.push(newMeeting);
        addedMeetings.push(newMeeting);

        for (const u of db.users.filter((usr) => usr.isActive)) {
          pushNotification(db, {
            userId: u.id,
            projectId,
            type: 'meeting_scheduled',
            title: `Acara Google Calendar: ${ev.summary}`,
            message: `${formatDateID(ev.meetingDate)} (${ev.startTime}–${ev.endTime} WIB)`,
            linkUrl: '/mobile/meetings',
          });
        }
      }
    });

    for (const m of addedMeetings) {
      realtimeBus.emit('meetings:updated', m);
      realtimeBus.emit('notifications:updated', { type: 'meeting_scheduled', meeting: m });
    }

    return NextResponse.json({
      syncedCount: addedMeetings.length,
      totalFound: parsedEvents.length,
      addedMeetings,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
