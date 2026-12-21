import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { initDB, mutateDB, pushAuditLog, readDB } from '@/lib/db';
import { sanitizeUser, setSessionCookie } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email dan kata sandi wajib diisi.' },
        { status: 400 }
      );
    }

    await initDB();
    const db = readDB();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: 'Email atau kata sandi salah.' },
        { status: 401 }
      );
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: 'Email atau kata sandi salah.' },
        { status: 401 }
      );
    }

    await setSessionCookie(user.id);

    await mutateDB((d) => {
      pushAuditLog(d, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'AUTH_LOGIN',
        entityType: 'user',
        entityId: user.id,
        summary: `${user.fullName} (${user.roleLabel}) login ke sistem`,
      });
    });

    return NextResponse.json({ user: sanitizeUser(user) });
  } catch {
    return NextResponse.json({ error: 'Gagal memproses login.' }, { status: 500 });
  }
}
