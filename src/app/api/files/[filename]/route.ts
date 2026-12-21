import fs from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getFromR2 } from '@/lib/r2';
import { getFromSupabaseStorage } from '@/lib/supabase';

const UPLOAD_DIR = process.env.VERCEL
  ? path.join('/tmp', 'projekroom-uploads')
  : path.join(process.cwd(), 'data', 'uploads');

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    await requireAuth();
    const { filename } = await context.params;
    const safe = path.basename(filename);

    if (safe.startsWith('sample-')) {
      const text = `ProjekRoom Preview Dokumen: ${safe}\nStatus: Terverifikasi dalam sistem ProjekRoom.\n`;
      return new NextResponse(text, {
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Content-Disposition': `inline; filename="${safe}"`,
        },
      });
    }

    const r2File = await getFromR2(safe);
    if (r2File) {
      return new NextResponse(new Uint8Array(r2File.body), {
        headers: {
          'Content-Type': r2File.contentType || 'application/octet-stream',
          'Content-Disposition': `inline; filename="${safe}"`,
        },
      });
    }

    const sbFile = await getFromSupabaseStorage(safe);
    if (sbFile) {
      return new NextResponse(new Uint8Array(sbFile.body), {
        headers: {
          'Content-Type': sbFile.contentType || 'application/octet-stream',
          'Content-Disposition': `inline; filename="${safe}"`,
        },
      });
    }

    const filePath = path.join(UPLOAD_DIR, safe);
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'File tidak ditemukan.' }, { status: 404 });
    }

    const buf = fs.readFileSync(filePath);
    const ext = path.extname(safe).toLowerCase();
    const mime =
      ext === '.pdf'
        ? 'application/pdf'
        : ext === '.png'
        ? 'image/png'
        : ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.webp'
        ? 'image/webp'
        : 'application/octet-stream';

    return new NextResponse(buf, {
      headers: {
        'Content-Type': mime,
        'Content-Disposition': `inline; filename="${safe}"`,
      },
    });
  } catch {
    return NextResponse.json({ error: 'Akses ditolak.' }, { status: 401 });
  }
}
