import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { getCurrentUser } from '@/lib/auth';
import { mutateDB, pushAuditLog, readDB, refreshDB } from '@/lib/db';
import { exchangeCodeForTokens } from '@/lib/google-calendar';

const STATE_SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET || process.env.JWT_SECRET || 'projekroom-dev-secret-key-change-in-prod-2026'
);

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const origin = url.origin;
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const err = url.searchParams.get('error');

  if (err || !code) {
    return NextResponse.redirect(`${origin}/mobile/meetings?google_error=1`);
  }

  try {
    let actor = await getCurrentUser() as {
      id: string;
      fullName: string;
      email: string;
      role: string;
    } | null;
    if (!actor && state) {
      const { payload } = await jwtVerify(state, STATE_SECRET);
      if (payload.uid) {
        await refreshDB();
        const found = readDB().users.find((u) => u.id === payload.uid && u.isActive);
        if (found) {
          actor = {
            id: found.id,
            fullName: found.fullName,
            email: found.email,
            role: found.role,
          };
        }
      }
    }
    if (!actor) {
      return NextResponse.redirect(`${origin}/mobile/meetings?google_error=1`);
    }

    const tokens = await exchangeCodeForTokens(code, origin);
    const connectedActor = actor;

    await mutateDB((db) => {
      db.financeSettings.googleTokens = tokens;
      db.financeSettings.updatedAt = new Date().toISOString();
      pushAuditLog(db, {
        actorId: connectedActor.id,
        actorName: connectedActor.fullName,
        actorRole: connectedActor.role as never,
        action: 'GOOGLE_CALENDAR_CONNECT',
        entityType: 'integration',
        entityId: 'google_calendar',
        summary: `Menghubungkan Google Calendar (${tokens.email || connectedActor.email})`,
      });
    });

    return NextResponse.redirect(`${origin}/mobile/meetings?google_connected=1`);
  } catch {
    return NextResponse.redirect(`${origin}/mobile/meetings?google_error=1`);
  }
}
