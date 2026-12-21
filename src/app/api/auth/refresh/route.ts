import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import {
  REFRESH_COOKIE_NAME,
  sanitizeUser,
  setSessionCookie,
  verifyRefreshToken,
} from '@/lib/auth';
import { readDB, refreshDB } from '@/lib/db';

export async function POST(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    let refreshToken = cookieStore.get(REFRESH_COOKIE_NAME)?.value;

    if (!refreshToken) {
      const body = await req.json().catch(() => ({}));
      if (typeof body?.refreshToken === 'string') {
        refreshToken = body.refreshToken;
      }
    }

    if (!refreshToken) {
      return NextResponse.json(
        { error: 'Refresh token tidak ditemukan.' },
        { status: 401 }
      );
    }

    const userId = await verifyRefreshToken(refreshToken);
    if (!userId) {
      return NextResponse.json(
        { error: 'Refresh token tidak valid atau sudah kedaluwarsa.' },
        { status: 401 }
      );
    }

    await refreshDB();
    const user = readDB().users.find((u) => u.id === userId && u.isActive);
    if (!user) {
      return NextResponse.json(
        { error: 'Akun pengguna tidak aktif atau tidak ditemukan.' },
        { status: 401 }
      );
    }

    await setSessionCookie(user.id);
    return NextResponse.json({
      ok: true,
      user: sanitizeUser(user),
    });
  } catch {
    return NextResponse.json(
      { error: 'Gagal memperbarui sesi.' },
      { status: 500 }
    );
  }
}
