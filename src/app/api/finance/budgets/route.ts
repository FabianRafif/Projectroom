import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { requirePermission } from '@/lib/auth';
import { createId, mutateDB, pushAuditLog, readDB } from '@/lib/db';
import { realtimeBus } from '@/lib/realtime';

export async function GET() {
  try {
    await requirePermission('finance:budget_view');
    const db = readDB();
    const budgets = db.budgets.map((b) => {
      const project = db.projects.find((p) => p.id === b.projectId);
      const realized = db.expenses
        .filter((e) => e.projectId === b.projectId && e.verificationStatus !== 'voided')
        .reduce((s, e) => s + e.amount, 0);
      const pending = db.expenseRequests
        .filter(
          (r) =>
            r.projectId === b.projectId &&
            (r.approvalStatus === 'menunggu_persetujuan' || r.approvalStatus === 'menunggu_owner')
        )
        .reduce((s, r) => s + r.estimatedAmount, 0);

      return {
        ...b,
        projectName: project?.name || '-',
        projectCode: project?.code || '-',
        realizedAmount: realized,
        pendingAmount: pending,
        remainingAmount: b.totalAmount - realized,
        usedPercent: b.totalAmount > 0 ? Math.round((realized / b.totalAmount) * 100) : 0,
      };
    });
    return NextResponse.json({ budgets });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requirePermission('finance:budget_manage');
    const body = await req.json();
    const projectId = String(body?.projectId || '');
    const totalAmount = Math.max(0, Math.round(Number(body?.totalAmount) || 0));
    const reason = String(body?.reason || '').trim();
    const categories = Array.isArray(body?.categories) ? body.categories : undefined;

    if (!projectId || !reason) {
      return NextResponse.json(
        { error: 'Project dan alasan revisi anggaran wajib diisi.' },
        { status: 400 }
      );
    }

    const updated = await mutateDB((db) => {
      const budget = db.budgets.find((b) => b.projectId === projectId);
      if (!budget) throw new Error('Anggaran project tidak ditemukan.');
      const now = new Date().toISOString();

      budget.revisions.unshift({
        id: createId('brev'),
        previousAmount: budget.totalAmount,
        newAmount: totalAmount,
        reason,
        changedBy: user.id,
        changedByName: user.fullName,
        createdAt: now,
      });

      budget.totalAmount = totalAmount;
      if (categories) budget.categories = categories;
      budget.updatedAt = now;

      const project = db.projects.find((p) => p.id === projectId);
      if (project) project.totalBudget = totalAmount;

      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'BUDGET_REVISE',
        entityType: 'budget',
        entityId: budget.id,
        summary: `Revisi anggaran ${project?.name || projectId} menjadi Rp ${totalAmount.toLocaleString('id-ID')}: ${reason}`,
      });

      return budget;
    });

    realtimeBus.emit('finance:updated', { projectId });
    return NextResponse.json({ budget: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
