import { NextRequest, NextResponse } from 'next/server';
import { SignJWT } from 'jose';
import { getCurrentUser } from '@/lib/auth';
import { getGoogleAuthUrl, isGoogleOAuthConfigured } from '@/lib/google-calendar';

const STATE_SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET || process.env.JWT_SECRET || 'projekroom-dev-secret-key-change-in-prod-2026'
);

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.redirect(new URL('/', req.url));
  }
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.json(
      { error: 'Google OAuth belum dikonfigurasi di server.' },
      { status: 500 }
    );
  }
  const state = await new SignJWT({ uid: user.id })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('15m')
    .sign(STATE_SECRET);

  const origin = new URL(req.url).origin;
  const authUrl = getGoogleAuthUrl(origin, state);
  return NextResponse.redirect(authUrl);
}
