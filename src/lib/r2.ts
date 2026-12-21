import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const globalForR2 = globalThis as unknown as {
  __projekroomR2?: S3Client;
};

export function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME
  );
}

function getR2Client(): S3Client | null {
  if (!isR2Configured()) return null;
  if (globalForR2.__projekroomR2) return globalForR2.__projekroomR2;

  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
  globalForR2.__projekroomR2 = client;
  return client;
}

export async function uploadToR2(params: {
  key: string;
  body: Buffer;
  contentType: string;
}): Promise<boolean> {
  const client = getR2Client();
  if (!client) return false;

  await client.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME!,
      Key: params.key,
      Body: params.body,
      ContentType: params.contentType,
    })
  );
  return true;
}

export async function getFromR2(key: string): Promise<{
  body: Buffer;
  contentType?: string;
} | null> {
  const client = getR2Client();
  if (!client) return null;

  try {
    const res = await client.send(
      new GetObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME!,
        Key: key,
      })
    );
    if (!res.Body) return null;
    const bytes = await res.Body.transformToByteArray();
    return {
      body: Buffer.from(bytes),
      contentType: res.ContentType,
    };
  } catch {
    return null;
  }
}
