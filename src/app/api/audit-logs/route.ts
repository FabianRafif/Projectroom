import { NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { requirePermission } from '@/lib/auth';
import { readDB } from '@/lib/db';

export async function GET() {
  try {
    await requirePermission('audit:view');
    const db = readDB();
    return NextResponse.json({
      logs: db.auditLogs.slice(0, 200),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
