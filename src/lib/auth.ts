import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import { initDB, readDB } from './db';
import { hasPermission } from './rbac';
import { Permission, SafeUser, UserProfile } from './types';

const COOKIE_NAME = 'projekroom_session';
const SECRET = new TextEncoder().encode(
  process.env.SESSION_SECRET || 'projekroom-dev-secret-key-2026-change-in-prod'
);

export function sanitizeUser(user: UserProfile): SafeUser {
  const { passwordHash: _, ...safe } = user;
  void _;
  return safe;
}

export async function createSessionToken(userId: string): Promise<string> {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(SECRET);
}

export async function setSessionCookie(userId: string): Promise<void> {
  const token = await createSessionToken(userId);
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getCurrentUser(): Promise<SafeUser | null> {
  try {
    await initDB();
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, SECRET);
    if (!payload.sub) return null;
    const db = readDB();
    const user = db.users.find((u) => u.id === payload.sub && u.isActive);
    return user ? sanitizeUser(user) : null;
  } catch {
    return null;
  }
}

export async function requireAuth(): Promise<SafeUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error('UNAUTHORIZED');
  }
  return user;
}

export async function requirePermission(permission: Permission): Promise<SafeUser> {
  const user = await requireAuth();
  if (!hasPermission(user.role, permission)) {
    throw new Error('FORBIDDEN');
  }
  return user;
}

export function canAccessProject(user: SafeUser, projectId: string): boolean {
  if (user.role === 'owner' || user.role === 'finance') return true;
  const db = readDB();
  return db.projectMembers.some(
    (pm) => pm.projectId === projectId && pm.userId === user.id
  );
}
