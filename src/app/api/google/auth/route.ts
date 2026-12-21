import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getGoogleAuthUrl, isGoogleOAuthConfigured } from '@/lib/google-calendar';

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
  const origin = new URL(req.url).origin;
  const authUrl = getGoogleAuthUrl(origin);
  return NextResponse.redirect(authUrl);
}
