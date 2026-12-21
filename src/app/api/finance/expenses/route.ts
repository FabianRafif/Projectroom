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
import { realtimeBus } from '@/lib/realtime';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (user.role === 'staff') {
      return NextResponse.json(
        { error: 'Staff tidak memiliki akses ke daftar pengeluaran tim.' },
        { status: 403 }
      );
    }

    const db = readDB();
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get('projectId') || '';

    if (projectId && !canAccessProject(user, projectId)) {
      return NextResponse.json({ error: 'Akses project ditolak.' }, { status: 403 });
    }

    const visibleExpenses = db.expenses
      .filter((e) => {
        if (projectId && e.projectId !== projectId) return false;
        if (user.role === 'owner' || user.role === 'finance') return true;
        return canAccessProject(user, e.projectId);
      })
      .map((e) => ({
        ...e,
        projectName: db.projects.find((p) => p.id === e.projectId)?.name || '-',
        cashAccountName:
          db.cashAccounts.find((a) => a.id === e.cashAccountId)?.name || '-',
      }))
      .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));

    return NextResponse.json({ expenses: visibleExpenses });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission('finance:expense_manage');
    const body = await req.json();

    const projectId = String(body?.projectId || '');
    const expenseRequestId = body?.expenseRequestId
      ? String(body.expenseRequestId)
      : undefined;
    const title = String(body?.title || '').trim();
    const category = body?.category || 'Material';
    const supplierName = body?.supplierName ? String(body.supplierName).trim() : '';
    const amount = Math.round(Number(body?.amount) || 0);
    const expenseDate = String(body?.expenseDate || new Date().toISOString().slice(0, 10));
    const cashAccountId = String(body?.cashAccountId || 'acc-1');
    const isPayable = Boolean(body?.isPayable);
    const paidAmount = isPayable
      ? Math.min(amount, Math.max(0, Math.round(Number(body?.paidAmount) || 0)))
      : amount;
    const dueDate = body?.dueDate ? String(body.dueDate) : undefined;
    const notes = body?.notes ? String(body.notes).trim() : undefined;
    const idempotencyKey = body?.idempotencyKey ? String(body.idempotencyKey) : undefined;

    if (!projectId || !title || amount <= 0) {
      return NextResponse.json(
        { error: 'Project, nama pengeluaran, dan nominal (> 0) wajib diisi.' },
        { status: 400 }
      );
    }

    const expense = await mutateDB((db) => {
      if (idempotencyKey && db.idempotencyKeys.includes(idempotencyKey)) {
        throw new Error('Transaksi duplikat terdeteksi.');
      }
      if (idempotencyKey) db.idempotencyKeys.push(idempotencyKey);

      const project = db.projects.find((p) => p.id === projectId);
      if (!project) throw new Error('Project tidak ditemukan.');

      // If linked to an expense request, verify it is approved
      let buyerId = user.id;
      let buyerName = user.fullName;
      if (expenseRequestId) {
        const reqItem = db.expenseRequests.find((r) => r.id === expenseRequestId);
        if (!reqItem) throw new Error('Pengajuan pengeluaran tidak ditemukan.');
        if (reqItem.approvalStatus !== 'disetujui') {
          throw new Error('Pengajuan belum disetujui, tidak dapat direalisasikan.');
        }
        reqItem.paymentStatus = 'sudah_dibayar';
        reqItem.updatedAt = new Date().toISOString();
        buyerId = reqItem.requestedBy;
        buyerName = reqItem.requesterName;
      }

      const txNum = generateDocNumber('EXP', db.expenses.length);
      const now = new Date().toISOString();

      const newExp = {
        id: createId('exp'),
        transactionNumber: txNum,
        idempotencyKey,
        expenseRequestId,
        projectId,
        title,
        category,
        supplierName,
        amount,
        expenseDate,
        buyerId,
        buyerName,
        cashAccountId,
        verificationStatus: 'verified' as const,
        isPayable,
        paidAmount,
        dueDate,
        notes,
        createdBy: user.id,
        verifiedBy: user.id,
        createdAt: now,
      };
      db.expenses.unshift(newExp);

      if (paidAmount > 0) {
        db.cashTransactions.unshift({
          id: createId('ctx'),
          transactionNumber: txNum,
          idempotencyKey,
          projectId,
          cashAccountId,
          txType: 'expense',
          referenceType: 'expense',
          referenceId: newExp.id,
          category: String(category),
          amount: paidAmount,
          txDate: expenseDate,
          description: `${title} (${project.name})`,
          status: 'valid',
          createdBy: user.id,
          createdAt: now,
        });
      }

      // Check budget usage threshold
      const budget = db.budgets.find((b) => b.projectId === projectId);
      if (budget && budget.totalAmount > 0) {
        const totalSpent = db.expenses
          .filter((e) => e.projectId === projectId && e.verificationStatus !== 'voided')
          .reduce((s, e) => s + e.amount, 0);
        const pct = Math.round((totalSpent / budget.totalAmount) * 100);
        if (pct >= budget.warningThresholdPercent) {
          const alertTargets = db.users.filter(
            (u) => u.role === 'owner' || u.role === 'finance'
          );
          for (const t of alertTargets) {
            pushNotification(db, {
              userId: t.id,
              projectId,
              type: pct >= 100 ? 'budget_exceeded' : 'budget_warning',
              title:
                pct >= 100
                  ? `Anggaran Terlampaui (${pct}%)`
                  : `Peringatan Anggaran (${pct}%)`,
              message: `Realisasi pengeluaran ${project.name} mencapai ${pct}% dari anggaran.`,
              linkUrl: '/finance/budgets',
            });
          }
        }
      }

      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'EXPENSE_REALIZE',
        entityType: 'expense',
        entityId: newExp.id,
        summary: `Mencatat realisasi pengeluaran ${txNum}: ${title} sebesar Rp ${amount.toLocaleString('id-ID')}`,
        afterData: newExp,
      });

      return newExp;
    });

    realtimeBus.emit('finance:updated', { projectId });
    realtimeBus.emit('projects:updated', { projectId });
    realtimeBus.emit('notifications:updated', { projectId });
    return NextResponse.json({ expense }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requirePermission('finance:expense_verify');
    const body = await req.json();
    const expenseId = String(body?.expenseId || '');
    const action = String(body?.action || '');

    if (!expenseId || !action) {
      return NextResponse.json({ error: 'expenseId dan action wajib diisi.' }, { status: 400 });
    }

    const updated = await mutateDB((db) => {
      const exp = db.expenses.find((e) => e.id === expenseId);
      if (!exp) throw new Error('Pengeluaran tidak ditemukan.');
      const before = { ...exp };

      if (action === 'void') {
        if (exp.verificationStatus === 'voided') {
          throw new Error('Transaksi sudah dibatalkan sebelumnya.');
        }
        const reason = String(body?.reason || '').trim();
        if (!reason) throw new Error('Alasan pembatalan wajib diisi.');
        exp.verificationStatus = 'voided';
        exp.notes = `${exp.notes ? exp.notes + ' | ' : ''}Dibatalkan: ${reason}`;

        // Void linked cash transactions
        for (const ctx of db.cashTransactions) {
          if (ctx.referenceType === 'expense' && ctx.referenceId === exp.id) {
            ctx.status = 'voided';
          }
        }

        pushAuditLog(db, {
          actorId: user.id,
          actorName: user.fullName,
          actorRole: user.role,
          action: 'EXPENSE_VOID',
          entityType: 'expense',
          entityId: exp.id,
          summary: `Membatalkan transaksi ${exp.transactionNumber}: ${reason}`,
          beforeData: before,
          afterData: exp,
        });
      } else if (action === 'pay_payable') {
        const payAmount = Math.round(Number(body?.payAmount) || 0);
        const remaining = exp.amount - exp.paidAmount;
        if (payAmount <= 0 || payAmount > remaining) {
          throw new Error('Nominal pelunasan hutang tidak valid.');
        }
        exp.paidAmount += payAmount;
        if (exp.paidAmount >= exp.amount) exp.isPayable = false;

        const now = new Date().toISOString();
        const txNum = generateDocNumber('PAY', db.cashTransactions.length);
        db.cashTransactions.unshift({
          id: createId('ctx'),
          transactionNumber: txNum,
          projectId: exp.projectId,
          cashAccountId: String(body?.cashAccountId || exp.cashAccountId),
          txType: 'expense',
          referenceType: 'expense',
          referenceId: exp.id,
          category: exp.category,
          amount: payAmount,
          txDate: now.slice(0, 10),
          description: `Pembayaran hutang ${exp.transactionNumber} - ${exp.supplierName || exp.title}`,
          status: 'valid',
          createdBy: user.id,
          createdAt: now,
        });

        pushAuditLog(db, {
          actorId: user.id,
          actorName: user.fullName,
          actorRole: user.role,
          action: 'PAYABLE_PAYMENT',
          entityType: 'expense',
          entityId: exp.id,
          summary: `Membayar hutang ${exp.transactionNumber} sebesar Rp ${payAmount.toLocaleString('id-ID')}`,
          beforeData: before,
          afterData: exp,
        });
      }

      return exp;
    });

    realtimeBus.emit('finance:updated', { projectId: updated.projectId });
    return NextResponse.json({ expense: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
