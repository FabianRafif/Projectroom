import { createClient, SupabaseClient } from '@supabase/supabase-js';

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

const globalForSupabase = globalThis as unknown as {
  __projekroomSupabaseAdmin?: SupabaseClient;
};

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (globalForSupabase.__projekroomSupabaseAdmin) {
    return globalForSupabase.__projekroomSupabaseAdmin;
  }

  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    }
  );
  globalForSupabase.__projekroomSupabaseAdmin = client;
  return client;
}

export function getSupabaseBrowser(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;
  return createClient(url, anon);
}

const STORAGE_BUCKET = 'projekroom-files';

export async function uploadToSupabaseStorage(
  key: string,
  body: Buffer,
  contentType: string
): Promise<boolean> {
  const sb = getSupabaseAdmin();
  if (!sb) return false;

  let { error } = await sb.storage
    .from(STORAGE_BUCKET)
    .upload(key, body, { contentType, upsert: true });

  if (error && /bucket/i.test(error.message)) {
    await sb.storage.createBucket(STORAGE_BUCKET, { public: false });
    const retry = await sb.storage
      .from(STORAGE_BUCKET)
      .upload(key, body, { contentType, upsert: true });
    error = retry.error;
  }

  return !error;
}

export async function getFromSupabaseStorage(
  key: string
): Promise<{ body: Buffer; contentType: string } | null> {
  const sb = getSupabaseAdmin();
  if (!sb) return null;

  const { data, error } = await sb.storage.from(STORAGE_BUCKET).download(key);
  if (error || !data) return null;

  const arrayBuffer = await data.arrayBuffer();
  return {
    body: Buffer.from(arrayBuffer),
    contentType: data.type || 'application/octet-stream',
  };
}
