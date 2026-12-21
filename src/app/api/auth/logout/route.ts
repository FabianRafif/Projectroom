import { NextResponse } from 'next/server';
import { clearSessionCookie, getCurrentUser } from '@/lib/auth';
import { mutateDB, pushAuditLog } from '@/lib/db';

export async function POST() {
  const user = await getCurrentUser();
  if (user) {
    await mutateDB((d) => {
      pushAuditLog(d, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'AUTH_LOGOUT',
        entityType: 'user',
        entityId: user.id,
        summary: `${user.fullName} logout dari sistem`,
      });
    });
  }
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
