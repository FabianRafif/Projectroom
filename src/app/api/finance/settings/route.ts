import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { requirePermission } from '@/lib/auth';
import { mutateDB, pushAuditLog, readDB } from '@/lib/db';

export async function GET() {
  try {
    await requirePermission('finance:dashboard');
    const db = readDB();
    return NextResponse.json({ settings: db.financeSettings });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requirePermission('finance:settings_manage');
    const body = await req.json();

    const updated = await mutateDB((db) => {
      const before = { ...db.financeSettings };
      if (body.ownerApprovalThreshold !== undefined) {
        if (user.role !== 'owner') {
          throw new Error('Hanya Owner yang dapat mengubah batas otorisasi persetujuan.');
        }
        db.financeSettings.ownerApprovalThreshold = Math.max(
          0,
          Math.round(Number(body.ownerApprovalThreshold) || 0)
        );
      }
      if (body.budgetWarningPercent !== undefined) {
        db.financeSettings.budgetWarningPercent = Math.min(
          100,
          Math.max(10, Math.round(Number(body.budgetWarningPercent) || 80))
        );
      }
      db.financeSettings.updatedAt = new Date().toISOString();

      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'FINANCE_SETTINGS_UPDATE',
        entityType: 'finance_settings',
        entityId: '1',
        summary: `Memperbarui pengaturan keuangan`,
        beforeData: before,
        afterData: db.financeSettings,
      });

      return db.financeSettings;
    });

    return NextResponse.json({ settings: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
