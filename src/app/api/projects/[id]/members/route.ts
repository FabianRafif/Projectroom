import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { requirePermission } from '@/lib/auth';
import { createId, mutateDB, pushAuditLog, pushNotification } from '@/lib/db';
import { realtimeBus } from '@/lib/realtime';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('member:manage');
    const { id: projectId } = await context.params;
    const body = await req.json();

    const userId = String(body?.userId || '');
    const projectRole = String(body?.projectRole || 'staff');
    const canApproveExpense = Boolean(body?.canApproveExpense);

    if (!userId) {
      return NextResponse.json({ error: 'Pengguna wajib dipilih.' }, { status: 400 });
    }

    const member = await mutateDB((db) => {
      const targetUser = db.users.find((u) => u.id === userId);
      if (!targetUser) throw new Error('Pengguna tidak ditemukan.');
      const project = db.projects.find((p) => p.id === projectId);
      if (!project) throw new Error('Project tidak ditemukan.');

      const existingIdx = db.projectMembers.findIndex(
        (pm) => pm.projectId === projectId && pm.userId === userId
      );
      if (existingIdx >= 0) {
        db.projectMembers[existingIdx].projectRole = projectRole;
        db.projectMembers[existingIdx].canApproveExpense = canApproveExpense;
        return db.projectMembers[existingIdx];
      }

      const newMember = {
        id: createId('pm'),
        projectId,
        userId,
        projectRole,
        canApproveExpense,
        joinedAt: new Date().toISOString(),
      };
      db.projectMembers.push(newMember);

      pushNotification(db, {
        userId,
        projectId,
        type: 'project_invite',
        title: 'Ditambahkan ke Project',
        message: `Anda ditambahkan ke project ${project.name} sebagai ${projectRole}.`,
        linkUrl: `/mobile/projects/${projectId}`,
      });

      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'MEMBER_ADD',
        entityType: 'project_member',
        entityId: newMember.id,
        summary: `Menambahkan ${targetUser.fullName} ke ${project.name} (${projectRole})`,
      });

      return newMember;
    });

    realtimeBus.emit('projects:updated', { projectId });
    return NextResponse.json({ member }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('member:manage');
    const { id: projectId } = await context.params;
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json({ error: 'userId wajib diisi.' }, { status: 400 });
    }

    await mutateDB((db) => {
      const idx = db.projectMembers.findIndex(
        (pm) => pm.projectId === projectId && pm.userId === userId
      );
      if (idx === -1) throw new Error('Anggota tidak ditemukan di project ini.');
      db.projectMembers.splice(idx, 1);
      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'MEMBER_REMOVE',
        entityType: 'project_member',
        entityId: `${projectId}:${userId}`,
        summary: `Menghapus anggota ${userId} dari project ${projectId}`,
      });
    });

    realtimeBus.emit('projects:updated', { projectId });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
