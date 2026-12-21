import { NextResponse } from 'next/server';

export function handleApiError(err: unknown) {
  if (err instanceof Error) {
    if (err.message === 'UNAUTHORIZED') {
      return NextResponse.json(
        { error: 'Sesi tidak valid atau telah berakhir. Silakan login kembali.' },
        { status: 401 }
      );
    }
    if (err.message === 'FORBIDDEN') {
      return NextResponse.json(
        { error: 'Anda tidak memiliki izin untuk mengakses fitur atau data ini.' },
        { status: 403 }
      );
    }
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  return NextResponse.json({ error: 'Terjadi kesalahan server.' }, { status: 500 });
}
