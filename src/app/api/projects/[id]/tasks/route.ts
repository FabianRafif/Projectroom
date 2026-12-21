import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { canAccessProject, requireAuth, requirePermission } from '@/lib/auth';
import { createId, mutateDB, pushAuditLog, pushNotification, readDB } from '@/lib/db';
import { calculateWeightedProgress } from '@/lib/format';
import { realtimeBus } from '@/lib/realtime';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: projectId } = await context.params;
    if (!canAccessProject(user, projectId)) {
      return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
    }

    const db = readDB();
    const tasks = db.tasks.filter((t) => t.projectId === projectId);
    const updates = db.taskUpdates
      .filter((u) => u.projectId === projectId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return NextResponse.json({
      tasks,
      updates,
      weightedProgress: calculateWeightedProgress(tasks),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('task:manage');
    const { id: projectId } = await context.params;
    if (!canAccessProject(user, projectId)) {
      return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
    }

    const body = await req.json();
    const title = String(body?.title || '').trim();
    const stageName = String(body?.stageName || 'Tahap Pekerjaan').trim();
    const description = String(body?.description || '').trim();
    const weightPercent = Math.min(100, Math.max(0, Number(body?.weightPercent) || 10));
    const targetDate = String(body?.targetDate || new Date().toISOString().slice(0, 10));

    if (!title) {
      return NextResponse.json({ error: 'Judul pekerjaan wajib diisi.' }, { status: 400 });
    }

    const task = await mutateDB((db) => {
      const now = new Date().toISOString();
      const newTask = {
        id: createId('tsk'),
        projectId,
        title,
        description,
        stageName,
        weightPercent,
        progressPercent: 0,
        status: 'pending' as const,
        assignedTo: body?.assignedTo || undefined,
        targetDate,
        createdAt: now,
        updatedAt: now,
      };
      db.tasks.push(newTask);
      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'TASK_CREATE',
        entityType: 'task',
        entityId: newTask.id,
        summary: `Menambah pekerjaan "${title}" (bobot ${weightPercent}%)`,
      });
      return newTask;
    });

    realtimeBus.emit('projects:updated', { projectId });
    return NextResponse.json({ task }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('progress:update');
    const { id: projectId } = await context.params;
    if (!canAccessProject(user, projectId)) {
      return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
    }

    const body = await req.json();
    const taskId = String(body?.taskId || '');
    const progressPercent = Math.min(100, Math.max(0, Math.round(Number(body?.progressPercent) || 0)));
    const notes = String(body?.notes || '').trim();
    const beforePhotoUrl = body?.beforePhotoUrl ? String(body.beforePhotoUrl) : undefined;
    const afterPhotoUrl = body?.afterPhotoUrl ? String(body.afterPhotoUrl) : undefined;

    if (!taskId || !notes) {
      return NextResponse.json(
        { error: 'Pekerjaan dan catatan laporan wajib diisi.' },
        { status: 400 }
      );
    }

    const result = await mutateDB((db) => {
      const task = db.tasks.find((t) => t.id === taskId && t.projectId === projectId);
      if (!task) throw new Error('Tahap pekerjaan tidak ditemukan.');
      const project = db.projects.find((p) => p.id === projectId);
      if (!project) throw new Error('Project tidak ditemukan.');

      const now = new Date().toISOString();
      task.progressPercent = progressPercent;
      task.status =
        progressPercent >= 100
          ? 'completed'
          : progressPercent > 0
          ? 'in_progress'
          : 'pending';
      task.updatedAt = now;

      const update = {
        id: createId('tu'),
        projectId,
        taskId,
        reportedBy: user.id,
        reporterName: user.fullName,
        progressPercent,
        notes,
        beforePhotoUrl,
        afterPhotoUrl,
        reportDate: now.slice(0, 10),
        createdAt: now,
      };
      db.taskUpdates.unshift(update);
      project.updatedAt = now;

      const projectTasks = db.tasks.filter((t) => t.projectId === projectId);
      const weightedProgress = calculateWeightedProgress(projectTasks);

      // Notify Owner & PM
      const targets = db.projectMembers.filter(
        (pm) =>
          pm.projectId === projectId &&
          pm.userId !== user.id &&
          (pm.projectRole === 'owner' || pm.projectRole === 'pm')
      );
      for (const m of targets) {
        pushNotification(db, {
          userId: m.userId,
          projectId,
          type: 'progress_updated',
          title: `Progress ${project.name} diperbarui`,
          message: `${user.fullName}: ${task.title} (${progressPercent}%). Total progress: ${weightedProgress}%.`,
          linkUrl: `/mobile/projects/${projectId}?tab=progress`,
        });
      }

      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'PROGRESS_UPDATE',
        entityType: 'task',
        entityId: taskId,
        summary: `Update progress "${task.title}" menjadi ${progressPercent}% (Total project: ${weightedProgress}%)`,
      });

      return { task, update, weightedProgress };
    });

    realtimeBus.emit('projects:updated', { projectId });
    realtimeBus.emit('notifications:updated', { projectId });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
