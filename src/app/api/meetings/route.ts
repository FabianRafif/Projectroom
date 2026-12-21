import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { canAccessProject, requireAuth } from '@/lib/auth';
import { createId, mutateDB, pushAuditLog, pushNotification, readDB, refreshDB } from '@/lib/db';
import { formatDateID } from '@/lib/format';
import { deleteGoogleCalendarEvent, insertGoogleCalendarEvent } from '@/lib/google-calendar';
import { realtimeBus } from '@/lib/realtime';

function buildGoogleCalendarUrl(params: {
  title: string;
  meetingDate: string;
  startTime: string;
  endTime: string;
  description?: string;
  locationOrLink?: string;
}): string {
  const dateCompact = params.meetingDate.replace(/-/g, '');
  const startCompact = params.startTime.replace(/:/g, '') + '00';
  const endCompact = params.endTime.replace(/:/g, '') + '00';
  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: params.title,
    dates: `${dateCompact}T${startCompact}/${dateCompact}T${endCompact}`,
    ctz: 'Asia/Jakarta',
    details: params.description || 'Meeting terjadwal melalui ProjekRoom',
    location: params.locationOrLink || 'Online / Lokasi Project',
  });
  return `https://calendar.google.com/calendar/render?${query.toString()}`;
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    await refreshDB();
    const db = readDB();
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get('projectId') || '';

    const meetings = (db.meetings || [])
      .filter((m) => {
        if (projectId && m.projectId !== projectId) return false;
        if (user.role === 'owner' || user.role === 'finance') return true;
        return canAccessProject(user, m.projectId);
      })
      .sort((a, b) =>
        `${a.meetingDate}T${a.startTime}`.localeCompare(`${b.meetingDate}T${b.startTime}`)
      );

    return NextResponse.json({ meetings });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();

    const projectId = String(body?.projectId || '');
    const title = String(body?.title || '').trim();
    const meetingDate = String(body?.meetingDate || '').trim();
    const startTime = String(body?.startTime || '09:00').trim();
    const endTime = String(body?.endTime || '10:00').trim();
    const locationOrLink = body?.locationOrLink ? String(body.locationOrLink).trim() : '';
    const description = body?.description ? String(body.description).trim() : '';

    if (!projectId || !title || !meetingDate) {
      return NextResponse.json(
        { error: 'Project, judul meeting, dan tanggal wajib diisi.' },
        { status: 400 }
      );
    }

    if (!canAccessProject(user, projectId)) {
      return NextResponse.json({ error: 'Akses project ditolak.' }, { status: 403 });
    }

    const dbSnap = readDB();
    const projSnap = dbSnap.projects.find((p) => p.id === projectId);
    const createdGoogleEvent = await insertGoogleCalendarEvent({
      summary: `[${projSnap?.name || 'ProjekRoom'}] ${title}`,
      description,
      location: locationOrLink,
      meetingDate,
      startTime,
      endTime,
    });

    const meeting = await mutateDB((db) => {
      if (!Array.isArray(db.meetings)) db.meetings = [];
      const project = db.projects.find((p) => p.id === projectId);
      if (!project) throw new Error('Project tidak ditemukan.');

      const googleCalendarUrl =
        createdGoogleEvent?.htmlLink ||
        buildGoogleCalendarUrl({
          title: `[${project.name}] ${title}`,
          meetingDate,
          startTime,
          endTime,
          description,
          locationOrLink,
        });

      const members = db.projectMembers.filter((pm) => pm.projectId === projectId);
      const attendeeIds = members.map((m) => m.userId);
      const now = new Date().toISOString();

      const newMeeting = {
        id: createId('mtg'),
        googleEventId: createdGoogleEvent?.id,
        projectId,
        projectName: project.name,
        title,
        description,
        meetingDate,
        startTime,
        endTime,
        locationOrLink,
        googleCalendarUrl,
        attendeeIds,
        createdBy: user.id,
        createdByName: user.fullName,
        createdAt: now,
      };
      db.meetings.push(newMeeting);

      // Post meeting notice to project chat
      const chatNotice = {
        id: createId('msg'),
        projectId,
        senderId: user.id,
        senderName: user.fullName,
        senderRole: user.role,
        messageType: 'text' as const,
        content: `📅 Jadwal Meeting: ${title}\nTanggal: ${formatDateID(meetingDate)} · ${startTime}–${endTime} WIB${
          locationOrLink ? `\nLokasi/Link: ${locationOrLink}` : ''
        }`,
        isPinned: false,
        createdAt: now,
      };
      db.chatMessages.push(chatNotice);
      project.updatedAt = now;

      // Realtime notification to all project members (including creator confirmation)
      const notifyIds = Array.from(new Set([...attendeeIds, user.id]));
      for (const uid of notifyIds) {
        pushNotification(db, {
          userId: uid,
          projectId,
          type: 'meeting_scheduled',
          title: `Jadwal Meeting Baru: ${title}`,
          message: `${project.name} · ${formatDateID(meetingDate)} (${startTime}–${endTime} WIB)`,
          linkUrl: '/mobile/meetings',
        });
      }

      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'MEETING_SCHEDULE',
        entityType: 'meeting',
        entityId: newMeeting.id,
        summary: `Menjadwalkan meeting "${title}" (${project.name}) pada ${meetingDate} ${startTime}-${endTime}`,
      });

      return { newMeeting, chatNotice };
    });

    // Emit realtime SSE events immediately without lag
    realtimeBus.emit('meetings:updated', meeting.newMeeting);
    realtimeBus.emit('notifications:updated', {
      type: 'meeting_scheduled',
      meeting: meeting.newMeeting,
    });
    realtimeBus.emit(`chat:${projectId}`, meeting.chatNotice);

    return NextResponse.json({ meeting: meeting.newMeeting }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireAuth();
    await refreshDB();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'ID meeting wajib diisi.' }, { status: 400 });
    }

    const removed = await mutateDB((db) => {
      if (!Array.isArray(db.meetings)) return null;
      const idx = db.meetings.findIndex((m) => m.id === id);
      if (idx === -1) throw new Error('Meeting tidak ditemukan.');
      const target = db.meetings[idx];
      if (user.role !== 'owner' && user.role !== 'pm' && target.createdBy !== user.id) {
        throw new Error('FORBIDDEN');
      }
      db.meetings.splice(idx, 1);
      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'MEETING_DELETE',
        entityType: 'meeting',
        entityId: id,
        summary: `Membatalkan meeting "${target.title}" (${target.meetingDate})`,
      });
      return target;
    });

    let googleDeleted = false;
    if (removed) {
      if (removed.googleEventId) {
        googleDeleted = await deleteGoogleCalendarEvent(removed.googleEventId);
      }
      realtimeBus.emit('meetings:updated', { deletedId: id, projectId: removed.projectId });
    }
    return NextResponse.json({ ok: true, googleDeleted });
  } catch (err) {
    return handleApiError(err);
  }
}
