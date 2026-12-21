import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { requireAuth } from '@/lib/auth';
import { mutateDB, readDB, refreshDB } from '@/lib/db';

export async function GET() {
  try {
    const user = await requireAuth();
    await refreshDB();
    const db = readDB();
    const notifications = db.notifications
      .filter((n) => n.userId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return NextResponse.json({
      notifications,
      unreadCount: notifications.filter((n) => !n.isRead).length,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const id = body?.id ? String(body.id) : null;

    await mutateDB((db) => {
      for (const n of db.notifications) {
        if (n.userId === user.id && (!id || n.id === id)) {
          n.isRead = true;
        }
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE() {
  try {
    const user = await requireAuth();
    await mutateDB((db) => {
      db.notifications = db.notifications.filter((n) => n.userId !== user.id);
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
