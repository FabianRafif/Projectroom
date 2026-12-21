import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { canAccessProject, requireAuth, requirePermission } from '@/lib/auth';
import { mutateDB, pushAuditLog, readDB } from '@/lib/db';
import { calculateWeightedProgress } from '@/lib/format';
import { sanitizeUser } from '@/lib/auth';
import { realtimeBus } from '@/lib/realtime';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    if (!canAccessProject(user, id)) {
      return NextResponse.json({ error: 'Akses project ditolak.' }, { status: 403 });
    }

    const db = readDB();
    const project = db.projects.find((p) => p.id === id);
    if (!project) {
      return NextResponse.json({ error: 'Project tidak ditemukan.' }, { status: 404 });
    }

    const tasks = db.tasks.filter((t) => t.projectId === id);
    const progress = calculateWeightedProgress(tasks);
    const members = db.projectMembers
      .filter((pm) => pm.projectId === id)
      .map((pm) => {
        const u = db.users.find((usr) => usr.id === pm.userId);
        return {
          ...pm,
          user: u ? sanitizeUser(u) : null,
        };
      });

    const budget = db.budgets.find((b) => b.projectId === id) ?? null;
    const realizedExpenses = db.expenses.filter(
      (e) => e.projectId === id && e.verificationStatus !== 'voided'
    );
    const totalSpent = realizedExpenses.reduce((s, e) => s + e.amount, 0);
    const pendingRequestsTotal = db.expenseRequests
      .filter(
        (r) =>
          r.projectId === id &&
          (r.approvalStatus === 'menunggu_persetujuan' || r.approvalStatus === 'menunggu_owner')
      )
      .reduce((s, r) => s + r.estimatedAmount, 0);

    const canSeeFinanceSummary = user.role !== 'staff';

    return NextResponse.json({
      project: {
        ...project,
        progress,
      },
      members,
      budget: canSeeFinanceSummary
        ? {
            totalAmount: budget?.totalAmount ?? project.totalBudget,
            totalSpent,
            remainingBudget: (budget?.totalAmount ?? project.totalBudget) - totalSpent,
            pendingRequestsTotal,
            categories: budget?.categories ?? [],
          }
        : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('project:edit');
    const { id } = await context.params;
    const body = await req.json();

    const updated = await mutateDB((db) => {
      const idx = db.projects.findIndex((p) => p.id === id);
      if (idx === -1) throw new Error('Project tidak ditemukan.');
      const before = { ...db.projects[idx] };
      db.projects[idx] = {
        ...db.projects[idx],
        name: body.name ? String(body.name).trim() : db.projects[idx].name,
        clientName: body.clientName ? String(body.clientName).trim() : db.projects[idx].clientName,
        location: body.location !== undefined ? String(body.location).trim() : db.projects[idx].location,
        status: body.status || db.projects[idx].status,
        updatedAt: new Date().toISOString(),
      };
      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'PROJECT_UPDATE',
        entityType: 'project',
        entityId: id,
        summary: `Memperbarui project ${db.projects[idx].name}`,
        beforeData: before,
        afterData: db.projects[idx],
      });
      return db.projects[idx];
    });

    realtimeBus.emit('projects:updated', { projectId: id });
    return NextResponse.json({ project: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('project:delete');
    const { id } = await context.params;

    await mutateDB((db) => {
      const idx = db.projects.findIndex((p) => p.id === id);
      if (idx === -1) throw new Error('Project tidak ditemukan.');
      const removed = db.projects[idx];
      db.projects.splice(idx, 1);
      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'PROJECT_DELETE',
        entityType: 'project',
        entityId: id,
        summary: `Menghapus project ${removed.name}`,
        beforeData: removed,
      });
    });

    realtimeBus.emit('projects:updated', { projectId: id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
