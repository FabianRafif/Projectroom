import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { requirePermission } from '@/lib/auth';
import {
  createId,
  generateDocNumber,
  mutateDB,
  pushAuditLog,
  pushNotification,
  readDB,
} from '@/lib/db';
import { realtimeBus } from '@/lib/realtime';

export async function GET() {
  try {
    await requirePermission('finance:income_manage');
    const db = readDB();
    const payments = db.payments
      .map((p) => ({
        ...p,
        projectName: db.projects.find((pr) => pr.id === p.projectId)?.name || '-',
        invoiceNumber: p.invoiceId
          ? db.invoices.find((i) => i.id === p.invoiceId)?.invoiceNumber
          : undefined,
        cashAccountName:
          db.cashAccounts.find((a) => a.id === p.cashAccountId)?.name || '-',
      }))
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));

    return NextResponse.json({ payments });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission('finance:income_manage');
    const body = await req.json();

    const projectId = String(body?.projectId || '');
    const invoiceId = body?.invoiceId ? String(body.invoiceId) : undefined;
    const category = body?.category || 'pembayaran_klien';
    const payerName = String(body?.payerName || '').trim();
    const amount = Math.round(Number(body?.amount) || 0);
    const paymentDate = String(body?.paymentDate || new Date().toISOString().slice(0, 10));
    const paymentMethod = body?.paymentMethod || 'transfer';
    const cashAccountId = String(body?.cashAccountId || 'acc-1');
    const notes = body?.notes ? String(body.notes).trim() : undefined;
    const idempotencyKey = body?.idempotencyKey ? String(body.idempotencyKey) : undefined;

    if (!projectId || !payerName || amount <= 0) {
      return NextResponse.json(
        { error: 'Project, nama pembayar, dan nominal (> 0) wajib diisi.' },
        { status: 400 }
      );
    }

    const payment = await mutateDB((db) => {
      if (idempotencyKey && db.idempotencyKeys.includes(idempotencyKey)) {
        throw new Error('Transaksi duplikat terdeteksi (idempotency key sudah digunakan).');
      }
      if (idempotencyKey) db.idempotencyKeys.push(idempotencyKey);

      const project = db.projects.find((p) => p.id === projectId);
      if (!project) throw new Error('Project tidak ditemukan.');

      const txNum = generateDocNumber('INC', db.payments.length);
      const now = new Date().toISOString();

      const newPay = {
        id: createId('pay'),
        transactionNumber: txNum,
        idempotencyKey,
        projectId,
        invoiceId,
        category,
        payerName,
        amount,
        paymentDate,
        paymentMethod,
        cashAccountId,
        notes,
        verificationStatus: 'verified' as const,
        createdBy: user.id,
        verifiedBy: user.id,
        createdAt: now,
      };
      db.payments.unshift(newPay);

      // Update linked invoice if present
      if (invoiceId) {
        const inv = db.invoices.find((i) => i.id === invoiceId);
        if (inv) {
          inv.paidAmount += amount;
          if (inv.paidAmount >= inv.totalAmount) {
            inv.status = 'lunas';
          } else if (inv.paidAmount > 0) {
            inv.status = 'dibayar_sebagian';
          }
          inv.updatedAt = now;
        }
      }

      // Record cash ledger entry
      db.cashTransactions.unshift({
        id: createId('ctx'),
        transactionNumber: txNum,
        idempotencyKey,
        projectId,
        cashAccountId,
        txType: 'income',
        referenceType: 'payment',
        referenceId: newPay.id,
        category: String(category),
        amount,
        txDate: paymentDate,
        description: `Pemasukan ${project.name} - ${payerName}`,
        status: 'valid',
        createdBy: user.id,
        createdAt: now,
      });

      // Notify Owner
      const owners = db.users.filter((u) => u.role === 'owner');
      for (const o of owners) {
        pushNotification(db, {
          userId: o.id,
          projectId,
          type: 'payment_received',
          title: 'Pembayaran Diterima',
          message: `Pemasukan Rp ${amount.toLocaleString('id-ID')} untuk ${project.name} dari ${payerName}.`,
          linkUrl: '/finance/transactions',
        });
      }

      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'INCOME_RECORD',
        entityType: 'payment',
        entityId: newPay.id,
        summary: `Mencatat pemasukan ${txNum} sebesar Rp ${amount.toLocaleString('id-ID')} (${project.name})`,
        afterData: newPay,
      });

      return newPay;
    });

    realtimeBus.emit('finance:updated', { projectId });
    realtimeBus.emit('projects:updated', { projectId });
    realtimeBus.emit('notifications:updated', { projectId });
    return NextResponse.json({ payment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
