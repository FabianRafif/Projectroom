import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { mutateDB, pushAuditLog } from '@/lib/db';
import { exchangeCodeForTokens } from '@/lib/google-calendar';

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const origin = url.origin;
  const code = url.searchParams.get('code');
  const err = url.searchParams.get('error');

  if (err || !code) {
    return NextResponse.redirect(`${origin}/mobile/meetings?google_error=1`);
  }

  try {
    const user = await requireAuth();
    const tokens = await exchangeCodeForTokens(code, origin);

    await mutateDB((db) => {
      db.financeSettings.googleTokens = tokens;
      db.financeSettings.updatedAt = new Date().toISOString();
      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'GOOGLE_CALENDAR_CONNECT',
        entityType: 'integration',
        entityId: 'google_calendar',
        summary: `Menghubungkan Google Calendar (${tokens.email || user.email})`,
      });
    });

    return NextResponse.redirect(`${origin}/mobile/meetings?google_connected=1`);
  } catch {
    return NextResponse.redirect(`${origin}/mobile/meetings?google_error=1`);
  }
}
