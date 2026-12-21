import { initDB, mutateDB, readDB, refreshDB } from './db';
import { GoogleTokens } from './types';

const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ');

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET
  );
}

export function getGoogleAuthUrl(origin: string, state?: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!,
    redirect_uri: `${origin}/api/google/callback`,
    response_type: 'code',
    scope: SCOPES,
    access_type: 'offline',
    prompt: 'select_account consent',
  });
  if (state) params.set('state', state);
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeCodeForTokens(
  code: string,
  origin: string
): Promise<GoogleTokens> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!,
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!,
      redirect_uri: `${origin}/api/google/callback`,
      grant_type: 'authorization_code',
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal menukar kode OAuth Google: ${errText}`);
  }

  const data = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };

  let email: string | undefined;
  try {
    const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${data.access_token}` },
    });
    if (userRes.ok) {
      const u = (await userRes.json()) as { email?: string };
      email = u.email;
    }
  } catch {
    // ignore
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiryDate: Date.now() + (data.expires_in - 60) * 1000,
    email,
  };
}

export async function getValidGoogleAccessToken(): Promise<string | null> {
  if (!isGoogleOAuthConfigured()) return null;
  await refreshDB();
  const db = readDB();
  const tokens = db.financeSettings.googleTokens;
  if (!tokens?.accessToken) return null;

  if (Date.now() < tokens.expiryDate) {
    return tokens.accessToken;
  }

  if (!tokens.refreshToken) return null;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!,
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!,
      refresh_token: tokens.refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  if (!res.ok) return null;
  const refreshed = (await res.json()) as {
    access_token: string;
    expires_in: number;
  };

  await mutateDB((d) => {
    if (d.financeSettings.googleTokens) {
      d.financeSettings.googleTokens.accessToken = refreshed.access_token;
      d.financeSettings.googleTokens.expiryDate =
        Date.now() + (refreshed.expires_in - 60) * 1000;
    }
  });

  return refreshed.access_token;
}

export async function insertGoogleCalendarEvent(params: {
  summary: string;
  description?: string;
  location?: string;
  meetingDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
}): Promise<{ id: string; htmlLink: string } | null> {
  const token = await getValidGoogleAccessToken();
  if (!token) return null;

  const res = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        summary: params.summary,
        description: params.description || 'Dijadwalkan melalui ProjekRoom',
        location: params.location || undefined,
        start: {
          dateTime: `${params.meetingDate}T${params.startTime}:00+07:00`,
          timeZone: 'Asia/Jakarta',
        },
        end: {
          dateTime: `${params.meetingDate}T${params.endTime}:00+07:00`,
          timeZone: 'Asia/Jakarta',
        },
      }),
    }
  );

  if (!res.ok) {
    console.warn('Google Calendar insert failed:', await res.text());
    return null;
  }

  const created = (await res.json()) as { id: string; htmlLink: string };
  return created;
}

export interface GoogleCalendarApiEvent {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

export async function listGoogleCalendarEvents(): Promise<
  GoogleCalendarApiEvent[] | null
> {
  const token = await getValidGoogleAccessToken();
  if (!token) return null;

  const timeMin = new Date(Date.now() - 7 * 86400000).toISOString();
  const params = new URLSearchParams({
    timeMin,
    maxResults: '50',
    singleEvents: 'true',
    orderBy: 'startTime',
  });

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    }
  );

  if (!res.ok) return null;
  const data = (await res.json()) as { items?: GoogleCalendarApiEvent[] };
  return data.items || [];
}

export async function deleteGoogleCalendarEvent(
  eventId: string
): Promise<boolean> {
  if (!eventId) return false;
  const token = await getValidGoogleAccessToken();
  if (!token) return false;

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  return res.ok || res.status === 404 || res.status === 410;
}
