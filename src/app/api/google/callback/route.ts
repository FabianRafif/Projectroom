import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { getCurrentUser } from '@/lib/auth';
import { mutateDB, pushAuditLog, readDB, refreshDB } from '@/lib/db';
import { exchangeCodeForTokens } from '@/lib/google-calendar';

const STATE_SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET || process.env.JWT_SECRET || 'projekroom-dev-secret-key-change-in-prod-2026'
);

function renderAppReturnPage(deepLink: string, title: string) {
  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${title}</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#F4F6F8;color:#0F172A;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;text-align:center}
    .card{background:#fff;border:1px solid #E5E7EB;border-radius:16px;padding:24px;max-width:340px;width:100%}
    .btn{display:inline-block;margin-top:16px;padding:12px 20px;border-radius:12px;background:#F26B27;color:#fff;text-decoration:none;font-weight:600;font-size:14px}
  </style>
</head>
<body>
  <div class="card">
    <h2 style="margin:0 0 8px;font-size:18px">${title}</h2>
    <p style="margin:0;font-size:13px;color:#64748B">Mengembalikan Anda ke aplikasi ProjekRoom...</p>
    <a class="btn" href="${deepLink}">Kembali ke Aplikasi</a>
  </div>
  <script>window.location.replace(${JSON.stringify(deepLink)});</script>
</body>
</html>`;
  return new NextResponse(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const origin = url.origin;
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const err = url.searchParams.get('error');

  let fromApp = false;
  let stateUid: string | undefined;
  if (state) {
    try {
      const { payload } = await jwtVerify(state, STATE_SECRET);
      fromApp = Boolean(payload.fromApp);
      if (typeof payload.uid === 'string') stateUid = payload.uid;
    } catch {
      // ignore invalid state
    }
  }

  if (err || !code) {
    if (fromApp) {
      return renderAppReturnPage('projekroom://meetings?google_error=1', 'Koneksi Dibatalkan');
    }
    return NextResponse.redirect(`${origin}/mobile/meetings?google_error=1`);
  }

  try {
    let actor = await getCurrentUser() as {
      id: string;
      fullName: string;
      email: string;
      role: string;
    } | null;
    if (!actor && stateUid) {
      await refreshDB();
      const found = readDB().users.find((u) => u.id === stateUid && u.isActive);
      if (found) {
        actor = {
          id: found.id,
          fullName: found.fullName,
          email: found.email,
          role: found.role,
        };
      }
    }
    if (!actor) {
      if (fromApp) {
        return renderAppReturnPage('projekroom://meetings?google_error=1', 'Gagal Menghubungkan');
      }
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

    if (fromApp) {
      return renderAppReturnPage('projekroom://meetings?google_connected=1', 'Google Calendar Terhubung');
    }
    return NextResponse.redirect(`${origin}/mobile/meetings?google_connected=1`);
  } catch {
    if (fromApp) {
      return renderAppReturnPage('projekroom://meetings?google_error=1', 'Gagal Menghubungkan');
    }
    return NextResponse.redirect(`${origin}/mobile/meetings?google_error=1`);
  }
}
