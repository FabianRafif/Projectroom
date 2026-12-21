import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { handleApiError } from '@/lib/api-utils';
import { requireAuth, requirePermission, sanitizeUser } from '@/lib/auth';
import { createId, mutateDB, pushAuditLog, readDB } from '@/lib/db';
import { ROLE_LABELS } from '@/lib/rbac';
import { RoleCode } from '@/lib/types';

export async function GET() {
  try {
    await requireAuth();
    const db = readDB();
    return NextResponse.json({
      users: db.users.map(sanitizeUser),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requirePermission('role:assign');
    const body = await req.json();

    const email = String(body?.email || '').trim().toLowerCase();
    const fullName = String(body?.fullName || '').trim();
    const role = (body?.role || 'staff') as RoleCode;
    const password = String(body?.password || 'projekroom123');

    if (!email || !fullName || !ROLE_LABELS[role]) {
      return NextResponse.json(
        { error: 'Nama lengkap, email, dan role wajib diisi.' },
        { status: 400 }
      );
    }

    const newUser = await mutateDB((db) => {
      if (db.users.some((u) => u.email.toLowerCase() === email)) {
        throw new Error('Email sudah terdaftar.');
      }

      const created = {
        id: createId('usr'),
        email,
        passwordHash: bcrypt.hashSync(password, 10),
        fullName,
        phone: body?.phone ? String(body.phone) : undefined,
        role,
        roleLabel: ROLE_LABELS[role],
        isActive: true,
        canAccessMobile: role !== 'finance',
        canAccessWebFinance: role === 'owner' || role === 'finance',
        createdAt: new Date().toISOString(),
      };
      db.users.push(created);

      pushAuditLog(db, {
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'USER_CREATE',
        entityType: 'user',
        entityId: created.id,
        summary: `Menambahkan pengguna ${fullName} sebagai ${ROLE_LABELS[role]}`,
      });

      return sanitizeUser(created);
    });

    return NextResponse.json({ user: newUser }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await requirePermission('role:assign');
    const body = await req.json();
    const userId = String(body?.userId || '');
    const role = body?.role as RoleCode | undefined;

    if (!userId) {
      return NextResponse.json({ error: 'userId wajib diisi.' }, { status: 400 });
    }

    const updated = await mutateDB((db) => {
      const target = db.users.find((u) => u.id === userId);
      if (!target) throw new Error('Pengguna tidak ditemukan.');

      if (role && ROLE_LABELS[role]) {
        target.role = role;
        target.roleLabel = ROLE_LABELS[role];
        target.canAccessMobile = role !== 'finance';
        target.canAccessWebFinance = role === 'owner' || role === 'finance';
      }
      if (typeof body?.canAccessMobile === 'boolean') {
        target.canAccessMobile = body.canAccessMobile;
      }
      if (typeof body?.isActive === 'boolean') {
        target.isActive = body.isActive;
      }

      pushAuditLog(db, {
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'USER_ROLE_UPDATE',
        entityType: 'user',
        entityId: target.id,
        summary: `Mengubah role/akses ${target.fullName} menjadi ${target.roleLabel}`,
      });

      return sanitizeUser(target);
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
