import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { canAccessProject, requireAuth } from '@/lib/auth';
import { createId, mutateDB, pushNotification, readDB } from '@/lib/db';
import { realtimeBus } from '@/lib/realtime';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: projectId } = await context.params;
    if (!canAccessProject(user, projectId)) {
      return NextResponse.json({ error: 'Akses chat ditolak.' }, { status: 403 });
    }

    const db = readDB();
    const messages = db.chatMessages
      .filter((m) => m.projectId === projectId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    return NextResponse.json({ messages });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: projectId } = await context.params;
    if (!canAccessProject(user, projectId)) {
      return NextResponse.json({ error: 'Akses chat ditolak.' }, { status: 403 });
    }

    const body = await req.json();
    const content = String(body?.content || '').trim();
    const messageType = body?.messageType || 'text';
    const attachmentUrl = body?.attachmentUrl ? String(body.attachmentUrl) : undefined;
    const attachmentName = body?.attachmentName ? String(body.attachmentName) : undefined;
    const replyToId = body?.replyToId ? String(body.replyToId) : undefined;

    if (!content && !attachmentUrl) {
      return NextResponse.json({ error: 'Pesan tidak boleh kosong.' }, { status: 400 });
    }

    const msg = await mutateDB((db) => {
      const project = db.projects.find((p) => p.id === projectId);
      if (!project) throw new Error('Project tidak ditemukan.');

      const newMsg = {
        id: createId('msg'),
        projectId,
        senderId: user.id,
        senderName: user.fullName,
        senderRole: user.role,
        messageType,
        content: content,
        attachmentUrl,
        attachmentName,
        replyToId,
        isPinned: false,
        linkedEntityType: body?.linkedEntityType,
        linkedEntityId: body?.linkedEntityId,
        createdAt: new Date().toISOString(),
      };

      db.chatMessages.push(newMsg);
      project.updatedAt = newMsg.createdAt;

      // Notify other project members
      const members = db.projectMembers.filter(
        (pm) => pm.projectId === projectId && pm.userId !== user.id
      );
      for (const m of members) {
        pushNotification(db, {
          userId: m.userId,
          projectId,
          type: 'chat_message',
          title: `Pesan baru di ${project.name}`,
          message: `${user.fullName}: ${newMsg.content.slice(0, 80)}`,
          linkUrl: `/mobile/projects/${projectId}?tab=chat`,
        });
      }

      return newMsg;
    });

    realtimeBus.emit(`chat:${projectId}`, msg);
    realtimeBus.emit('notifications:updated', { projectId });
    return NextResponse.json({ message: msg }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: projectId } = await context.params;
    if (!canAccessProject(user, projectId)) {
      return NextResponse.json({ error: 'Akses chat ditolak.' }, { status: 403 });
    }

    const body = await req.json();
    const messageId = String(body?.messageId || '');
    if (!messageId) {
      return NextResponse.json({ error: 'messageId wajib diisi.' }, { status: 400 });
    }

    const updated = await mutateDB((db) => {
      const msg = db.chatMessages.find(
        (m) => m.id === messageId && m.projectId === projectId
      );
      if (!msg) throw new Error('Pesan tidak ditemukan.');
      if (typeof body.isPinned === 'boolean') msg.isPinned = body.isPinned;
      if (body.linkedEntityType) msg.linkedEntityType = body.linkedEntityType;
      if (body.linkedEntityId) msg.linkedEntityId = body.linkedEntityId;
      return msg;
    });

    realtimeBus.emit(`chat:${projectId}`, updated);
    return NextResponse.json({ message: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
