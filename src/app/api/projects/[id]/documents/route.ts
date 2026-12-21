import fs from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { canAccessProject, requireAuth, requirePermission } from '@/lib/auth';
import { createId, mutateDB, pushAuditLog, pushNotification, readDB } from '@/lib/db';
import { isR2Configured, uploadToR2 } from '@/lib/r2';
import { uploadToSupabaseStorage } from '@/lib/supabase';
import { DocumentCategory, RoleCode } from '@/lib/types';
import { realtimeBus } from '@/lib/realtime';

const UPLOAD_DIR = process.env.VERCEL
  ? path.join('/tmp', 'projekroom-uploads')
  : path.join(process.cwd(), 'data', 'uploads');
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10MB
const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: projectId } = await context.params;
    if (!canAccessProject(user, projectId)) {
      return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
    }

    const db = readDB();
    const docs = db.documents
      .filter(
        (d) =>
          d.projectId === projectId &&
          (user.role === 'owner' || d.allowedRoles.includes(user.role))
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    return NextResponse.json({ documents: docs });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('document:upload');
    const { id: projectId } = await context.params;
    if (!canAccessProject(user, projectId)) {
      return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const title = String(formData.get('title') || '').trim();
    const category = (String(formData.get('category') || 'Lainnya') as DocumentCategory);
    const allowedRolesRaw = String(formData.get('allowedRoles') || '');
    const allowedRoles: RoleCode[] = allowedRolesRaw
      ? (allowedRolesRaw.split(',').filter(Boolean) as RoleCode[])
      : ['owner', 'finance', 'pm', 'supervisor', 'procurement', 'staff'];

    if (!file) {
      return NextResponse.json({ error: 'File wajib dipilih.' }, { status: 400 });
    }
    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'Ukuran file maksimal 10 MB.' },
        { status: 400 }
      );
    }
    if (file.type && !ALLOWED_MIME.has(file.type)) {
      return NextResponse.json(
        { error: `Tipe file ${file.type} tidak diizinkan.` },
        { status: 400 }
      );
    }

    const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    // Upload to Cloudflare R2 -> Supabase Storage -> local disk fallback
    let storedRemotely = false;
    if (isR2Configured()) {
      storedRemotely = await uploadToR2({
        key: safeName,
        body: buffer,
        contentType: file.type || 'application/octet-stream',
      });
    }
    if (!storedRemotely) {
      storedRemotely = await uploadToSupabaseStorage(
        safeName,
        buffer,
        file.type || 'application/octet-stream'
      );
    }
    if (!storedRemotely) {
      if (!fs.existsSync(UPLOAD_DIR)) {
        fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      }
      fs.writeFileSync(path.join(UPLOAD_DIR, safeName), buffer);
    }

    const fileUrl = `/api/files/${safeName}`;

    const doc = await mutateDB((db) => {
      const now = new Date().toISOString();
      const project = db.projects.find((p) => p.id === projectId);
      const newDoc = {
        id: createId('doc'),
        projectId,
        title: title || file.name,
        category,
        fileUrl,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || 'application/octet-stream',
        version: 1,
        allowedRoles,
        uploadedBy: user.id,
        uploaderName: user.fullName,
        versions: [
          {
            version: 1,
            fileUrl,
            fileName: file.name,
            changeNote: 'Upload dokumen awal',
            uploadedBy: user.id,
            uploaderName: user.fullName,
            createdAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      db.documents.unshift(newDoc);

      const members = db.projectMembers.filter(
        (pm) => pm.projectId === projectId && pm.userId !== user.id
      );
      for (const m of members) {
        pushNotification(db, {
          userId: m.userId,
          projectId,
          type: 'document_uploaded',
          title: `Dokumen baru di ${project?.name || 'Project'}`,
          message: `${user.fullName} mengunggah ${newDoc.title} (${category}).`,
          linkUrl: `/mobile/projects/${projectId}?tab=dokumen`,
        });
      }

      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'DOCUMENT_UPLOAD',
        entityType: 'document',
        entityId: newDoc.id,
        summary: `Mengunggah dokumen "${newDoc.title}" (${category})`,
      });

      return newDoc;
    });

    realtimeBus.emit('projects:updated', { projectId });
    realtimeBus.emit('notifications:updated', { projectId });
    return NextResponse.json({ document: doc }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
