-- Jalankan SQL ini di Supabase SQL Editor untuk mengaktifkan penyimpanan terpusat & Realtime ProjekRoom

CREATE TABLE IF NOT EXISTS public.projekroom_collections (
  key TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Aktifkan Realtime agar perubahan di Web & Mobile Android langsung tersinkron
ALTER PUBLICATION supabase_realtime ADD TABLE public.projekroom_collections;
