import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { canAccessProject, requireAuth, requirePermission } from '@/lib/auth';
import { createId, mutateDB, pushAuditLog, pushNotification, readDB } from '@/lib/db';
import { realtimeBus } from '@/lib/realtime';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (!['owner', 'finance', 'pm'].includes(user.role)) {
      return NextResponse.json(
        { error: 'Anda tidak memiliki izin untuk melihat daftar tagihan/invoice.' },
        { status: 403 }
      );
    }

    const db = readDB();
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get('projectId') || '';
    const today = new Date().toISOString().slice(0, 10);

    const invoices = db.invoices
      .filter((inv) => {
        if (projectId && inv.projectId !== projectId) return false;
        if (user.role === 'owner' || user.role === 'finance') return true;
        return canAccessProject(user, inv.projectId);
      })
      .map((inv) => {
        const computedStatus =
          inv.status !== 'draft' &&
          inv.status !== 'lunas' &&
          inv.status !== 'dibatalkan' &&
          inv.dueDate < today
            ? 'terlambat'
            : inv.status;
        return {
          ...inv,
          status: computedStatus,
          projectName: db.projects.find((p) => p.id === inv.projectId)?.name || '-',
          remainingAmount: Math.max(0, inv.totalAmount - inv.paidAmount),
        };
      })
      .sort((a, b) => b.issueDate.localeCompare(a.issueDate));

    return NextResponse.json({ invoices });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission('finance:invoice_manage');
    const body = await req.json();

    const projectId = String(body?.projectId || '');
    const title = String(body?.title || '').trim();
    const paymentTerm = String(body?.paymentTerm || 'Termin').trim();
    const issueDate = String(body?.issueDate || new Date().toISOString().slice(0, 10));
    const dueDate = String(body?.dueDate || '');
    const status = body?.status === 'draft' ? 'draft' : 'menunggu_pembayaran';
    const items = Array.isArray(body?.items) ? body.items : [];
    const taxAmount = Math.max(0, Math.round(Number(body?.taxAmount) || 0));

    if (!projectId || !title || !dueDate) {
      return NextResponse.json(
        { error: 'Project, judul tagihan, dan tanggal jatuh tempo wajib diisi.' },
        { status: 400 }
      );
    }

    const normalizedItems = items.length > 0
      ? items.map((it: { description: string; quantity: number; unitPrice: number }) => {
          const qty = Math.max(1, Number(it.quantity) || 1);
          const price = Math.max(0, Math.round(Number(it.unitPrice) || 0));
          return {
            id: createId('ii'),
            description: String(it.description || title),
            quantity: qty,
            unitPrice: price,
            totalPrice: Math.round(qty * price),
          };
        })
      : [
          {
            id: createId('ii'),
            description: title,
            quantity: 1,
            unitPrice: Math.max(0, Math.round(Number(body?.amount) || 0)),
            totalPrice: Math.max(0, Math.round(Number(body?.amount) || 0)),
          },
        ];

    const subtotal = normalizedItems.reduce((s: number, it: { totalPrice: number }) => s + it.totalPrice, 0);
    const totalAmount = subtotal + taxAmount;
    if (totalAmount <= 0) {
      return NextResponse.json({ error: 'Total tagihan harus lebih dari Rp 0.' }, { status: 400 });
    }

    const invoice = await mutateDB((db) => {
      const project = db.projects.find((p) => p.id === projectId);
      if (!project) throw new Error('Project tidak ditemukan.');

      const now = new Date();
      const ym = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`;
      const seq = String(db.invoices.length + 1).padStart(3, '0');
      const invoiceNumber = `INV/${ym}/${seq}`;

      const newInv = {
        id: createId('inv'),
        invoiceNumber,
        projectId,
        clientName: String(body?.clientName || project.clientName),
        title,
        paymentTerm,
        subtotal,
        taxAmount,
        totalAmount,
        paidAmount: 0,
        issueDate,
        dueDate,
        status: status as 'draft' | 'menunggu_pembayaran',
        items: normalizedItems,
        notes: body?.notes ? String(body.notes).trim() : undefined,
        createdBy: user.id,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
      db.invoices.unshift(newInv);

      const owners = db.users.filter((u) => u.role === 'owner');
      for (const o of owners) {
        pushNotification(db, {
          userId: o.id,
          projectId,
          type: 'invoice_created',
          title: 'Invoice Baru Dibuat',
          message: `${invoiceNumber} untuk ${project.name} sebesar Rp ${totalAmount.toLocaleString('id-ID')}.`,
          linkUrl: '/finance/invoices',
        });
      }

      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'INVOICE_CREATE',
        entityType: 'invoice',
        entityId: newInv.id,
        summary: `Membuat invoice ${invoiceNumber} (${project.name}) sebesar Rp ${totalAmount.toLocaleString('id-ID')}`,
      });

      return newInv;
    });

    realtimeBus.emit('finance:updated', { projectId });
    realtimeBus.emit('projects:updated', { projectId });
    return NextResponse.json({ invoice }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requirePermission('finance:invoice_manage');
    const body = await req.json();
    const invoiceId = String(body?.invoiceId || '');
    const status = String(body?.status || '');

    if (!invoiceId || !status) {
      return NextResponse.json({ error: 'invoiceId dan status wajib diisi.' }, { status: 400 });
    }

    const updated = await mutateDB((db) => {
      const inv = db.invoices.find((i) => i.id === invoiceId);
      if (!inv) throw new Error('Invoice tidak ditemukan.');
      const before = { ...inv };
      inv.status = status as typeof inv.status;
      inv.updatedAt = new Date().toISOString();

      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'INVOICE_STATUS_UPDATE',
        entityType: 'invoice',
        entityId: inv.id,
        summary: `Mengubah status ${inv.invoiceNumber} menjadi ${status}`,
        beforeData: before,
        afterData: inv,
      });

      return inv;
    });

    realtimeBus.emit('finance:updated', { projectId: updated.projectId });
    return NextResponse.json({ invoice: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
