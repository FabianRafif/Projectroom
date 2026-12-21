import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { canAccessProject, requireAuth, requirePermission } from '@/lib/auth';
import {
  createId,
  generateDocNumber,
  mutateDB,
  pushAuditLog,
  pushNotification,
  readDB,
} from '@/lib/db';
import { hasPermission } from '@/lib/rbac';
import { realtimeBus } from '@/lib/realtime';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const db = readDB();
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get('projectId') || '';

    const requests = db.expenseRequests
      .filter((r) => {
        if (projectId && r.projectId !== projectId) return false;
        if (user.role === 'owner' || user.role === 'finance') return true;
        if (user.role === 'staff') return r.requestedBy === user.id;
        return canAccessProject(user, r.projectId);
      })
      .map((r) => ({
        ...r,
        projectName: db.projects.find((p) => p.id === r.projectId)?.name || '-',
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return NextResponse.json({ requests });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission('finance:expense_request');
    const body = await req.json();

    const projectId = String(body?.projectId || '');
    const title = String(body?.title || '').trim();
    const category = body?.category || 'Material';
    const supplierName = body?.supplierName ? String(body.supplierName).trim() : undefined;
    const estimatedAmount = Math.round(Number(body?.estimatedAmount) || 0);
    const neededDate = String(body?.neededDate || new Date().toISOString().slice(0, 10));
    const notes = body?.notes ? String(body.notes).trim() : undefined;
    const items = Array.isArray(body?.items) ? body.items : [];
    const idempotencyKey = body?.idempotencyKey ? String(body.idempotencyKey) : undefined;

    if (!projectId || !canAccessProject(user, projectId)) {
      return NextResponse.json({ error: 'Akses project ditolak.' }, { status: 403 });
    }
    if (!title || estimatedAmount <= 0) {
      return NextResponse.json(
        { error: 'Kebutuhan dan estimasi nominal (> 0) wajib diisi.' },
        { status: 400 }
      );
    }

    const request = await mutateDB((db) => {
      if (idempotencyKey && db.idempotencyKeys.includes(idempotencyKey)) {
        throw new Error('Pengajuan duplikat terdeteksi.');
      }
      if (idempotencyKey) db.idempotencyKeys.push(idempotencyKey);

      const project = db.projects.find((p) => p.id === projectId);
      if (!project) throw new Error('Project tidak ditemukan.');

      const now = new Date().toISOString();
      const reqNum = generateDocNumber('REQ', db.expenseRequests.length);
      const newReq = {
        id: createId('req'),
        requestNumber: reqNum,
        idempotencyKey,
        projectId,
        requestedBy: user.id,
        requesterName: user.fullName,
        requesterRole: user.role,
        title,
        category,
        supplierName,
        estimatedAmount,
        neededDate,
        notes,
        items,
        approvalStatus: 'menunggu_persetujuan' as const,
        paymentStatus: 'belum_dibayar' as const,
        approvals: [],
        createdAt: now,
        updatedAt: now,
      };
      db.expenseRequests.unshift(newReq);

      // Notify Finance & Owner
      const targets = db.users.filter((u) => u.role === 'finance' || u.role === 'owner');
      for (const t of targets) {
        pushNotification(db, {
          userId: t.id,
          projectId,
          type: 'expense_request_new',
          title: 'Pengajuan Pengeluaran Baru',
          message: `${user.fullName} mengajukan Rp ${estimatedAmount.toLocaleString('id-ID')} untuk ${project.name}: ${title}.`,
          linkUrl: '/finance/approvals',
        });
      }

      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'EXPENSE_REQUEST_CREATE',
        entityType: 'expense_request',
        entityId: newReq.id,
        summary: `Mengajukan pengeluaran ${reqNum}: ${title} (Rp ${estimatedAmount.toLocaleString('id-ID')})`,
      });

      return newReq;
    });

    realtimeBus.emit('finance:updated', { projectId });
    realtimeBus.emit('notifications:updated', { projectId });
    return NextResponse.json({ request }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const requestId = String(body?.requestId || '');
    const decision = String(body?.decision || ''); // 'approved' | 'rejected'
    const reason = String(body?.reason || '').trim();

    if (!requestId || !['approved', 'rejected'].includes(decision)) {
      return NextResponse.json(
        { error: 'requestId dan decision (approved/rejected) wajib diisi.' },
        { status: 400 }
      );
    }

    if (decision === 'rejected' && !reason) {
      return NextResponse.json(
        { error: 'Alasan penolakan wajib diisi.' },
        { status: 400 }
      );
    }

    const updated = await mutateDB((db) => {
      const item = db.expenseRequests.find((r) => r.id === requestId);
      if (!item) throw new Error('Pengajuan tidak ditemukan.');

      // Check authorization: Owner, Finance, or authorized PM on that project
      const isGlobalApprover = hasPermission(user.role, 'finance:expense_approve');
      const isAuthorizedPM =
        user.role === 'pm' &&
        db.projectMembers.some(
          (pm) =>
            pm.projectId === item.projectId &&
            pm.userId === user.id &&
            pm.canApproveExpense
        );

      if (!isGlobalApprover && !isAuthorizedPM) {
        throw new Error('FORBIDDEN');
      }

      if (
        item.approvalStatus !== 'menunggu_persetujuan' &&
        item.approvalStatus !== 'menunggu_owner'
      ) {
        throw new Error('Pengajuan ini sudah diproses sebelumnya.');
      }

      const now = new Date().toISOString();
      const threshold = db.financeSettings.ownerApprovalThreshold;
      const needsOwner = item.estimatedAmount > threshold && user.role !== 'owner';

      if (decision === 'rejected') {
        item.approvalStatus = 'ditolak';
        item.rejectionReason = reason;
        item.approvals.push({
          id: createId('apr'),
          approverId: user.id,
          approverName: user.fullName,
          approverRole: user.role,
          decision: 'rejected',
          reason,
          createdAt: now,
        });

        pushNotification(db, {
          userId: item.requestedBy,
          projectId: item.projectId,
          type: 'expense_request_rejected',
          title: 'Pengajuan Ditolak',
          message: `Pengajuan ${item.requestNumber} (${item.title}) ditolak: ${reason}`,
          linkUrl: `/mobile/projects/${item.projectId}?tab=belanja`,
        });
      } else if (needsOwner) {
        item.approvalStatus = 'menunggu_owner';
        item.approvals.push({
          id: createId('apr'),
          approverId: user.id,
          approverName: user.fullName,
          approverRole: user.role,
          decision: 'escalated_to_owner',
          reason: `Melebihi batas otorisasi Rp ${threshold.toLocaleString('id-ID')}, diteruskan ke Owner.`,
          createdAt: now,
        });

        const owners = db.users.filter((u) => u.role === 'owner');
        for (const o of owners) {
          pushNotification(db, {
            userId: o.id,
            projectId: item.projectId,
            type: 'expense_needs_owner',
            title: 'Persetujuan Owner Diperlukan',
            message: `${item.requestNumber} (Rp ${item.estimatedAmount.toLocaleString('id-ID')}) melebihi batas otorisasi dan menunggu persetujuan Owner.`,
            linkUrl: '/finance/approvals',
          });
        }
      } else {
        item.approvalStatus = 'disetujui';
        item.approvals.push({
          id: createId('apr'),
          approverId: user.id,
          approverName: user.fullName,
          approverRole: user.role,
          decision: 'approved',
          reason: reason || 'Disetujui',
          createdAt: now,
        });

        pushNotification(db, {
          userId: item.requestedBy,
          projectId: item.projectId,
          type: 'expense_request_approved',
          title: 'Pengajuan Disetujui',
          message: `Pengajuan ${item.requestNumber} (${item.title}) disetujui oleh ${user.fullName}. Menunggu realisasi pembayaran Finance.`,
          linkUrl: `/mobile/projects/${item.projectId}?tab=belanja`,
        });
      }

      item.updatedAt = now;

      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: `EXPENSE_REQUEST_${decision.toUpperCase()}`,
        entityType: 'expense_request',
        entityId: item.id,
        summary: `${decision === 'approved' ? 'Menyetujui' : 'Menolak'} pengajuan ${item.requestNumber} (status: ${item.approvalStatus})`,
      });

      return item;
    });

    realtimeBus.emit('finance:updated', { projectId: updated.projectId });
    realtimeBus.emit('notifications:updated', { projectId: updated.projectId });
    return NextResponse.json({ request: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
