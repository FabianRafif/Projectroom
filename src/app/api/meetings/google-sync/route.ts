import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { requireAuth } from '@/lib/auth';
import { createId, initDB, mutateDB, pushNotification, readDB } from '@/lib/db';
import { formatDateID } from '@/lib/format';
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
    await initDB();
    const db = readDB();
    return NextResponse.json({
      icalUrl: db.financeSettings.googleCalendarIcalUrl || '',
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json().catch(() => ({}));
    const providedUrl = body?.icalUrl !== undefined ? String(body.icalUrl).trim() : undefined;

    await initDB();
    const dbBefore = readDB();
    const icalUrl = providedUrl !== undefined ? providedUrl : (dbBefore.financeSettings.googleCalendarIcalUrl || '');

    if (!icalUrl) {
      return NextResponse.json(
        { error: 'Link iCal Google Calendar belum diisi.' },
        { status: 400 }
      );
    }

    if (!icalUrl.startsWith('https://') && !icalUrl.startsWith('http://')) {
      return NextResponse.json(
        { error: 'Link iCal Google Calendar tidak valid.' },
        { status: 400 }
      );
    }

    const res = await fetch(icalUrl, { cache: 'no-store' });
    if (!res.ok) {
      return NextResponse.json(
        { error: `Gagal mengambil data Google Calendar (${res.status}). Pastikan link iCal benar.` },
        { status: 400 }
      );
    }

    const icsText = await res.text();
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
