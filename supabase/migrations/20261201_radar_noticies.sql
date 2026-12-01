-- ========================================================
-- RADAR DE NOTÍCIES / ACTUALITAT D'IMPORTADORS (SUPABASE)
-- ========================================================
-- Vinculat a la taula existent `distributors` (id TEXT PRIMARY KEY)

CREATE TABLE IF NOT EXISTS radar_noticies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    distribuidor_id TEXT NOT NULL REFERENCES distributors(id) ON DELETE CASCADE,
    categoria TEXT NOT NULL CHECK (categoria IN ('viatge_espanya', 'nou_celler', 'esdeveniment')),
    resum_ia TEXT NOT NULL,
    text_original TEXT,
    url_post TEXT NOT NULL UNIQUE,
    imatge_url TEXT,
    data_publicacio TIMESTAMPTZ NOT NULL DEFAULT now(),
    llegit BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índexs per consultes ràpides del mur cronològic, badge no llegides i filtre per distribuïdor
CREATE INDEX IF NOT EXISTS idx_radar_noticies_llegit_data
    ON radar_noticies (llegit, data_publicacio DESC);

CREATE INDEX IF NOT EXISTS idx_radar_noticies_distribuidor
    ON radar_noticies (distribuidor_id);

CREATE INDEX IF NOT EXISTS idx_radar_noticies_categoria
    ON radar_noticies (categoria);

-- Row Level Security (RLS)
ALTER TABLE radar_noticies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura publica radar_noticies" ON radar_noticies;
CREATE POLICY "Lectura publica radar_noticies"
    ON radar_noticies
    FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "Actualitzacio llegit radar_noticies" ON radar_noticies;
CREATE POLICY "Actualitzacio llegit radar_noticies"
    ON radar_noticies
    FOR UPDATE
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Insercio servei radar_noticies" ON radar_noticies;
CREATE POLICY "Insercio servei radar_noticies"
    ON radar_noticies
    FOR INSERT
    WITH CHECK (true);

DROP POLICY IF EXISTS "Eliminacio radar_noticies" ON radar_noticies;
CREATE POLICY "Eliminacio radar_noticies"
    ON radar_noticies
    FOR DELETE
    USING (true);

-- ========================================================
-- OPCIONAL: PROGRAMACIÓ AUTOMÀTICA AMB pg_cron (cada dia a les 07:00 UTC)
-- Substitueix <PROJECT_REF> i <SERVICE_ROLE_OR_ANON_KEY> abans d'executar:
-- ========================================================
-- SELECT cron.schedule(
--   'sync-radar-noticies-diari',
--   '0 7 * * *',
--   $$
--   SELECT net.http_post(
--     url := 'https://<PROJECT_REF>.supabase.co/functions/v1/sync-radar-noticies',
--     headers := '{"Content-Type": "application/json", "Authorization": "Bearer <SERVICE_ROLE_OR_ANON_KEY>"}'::jsonb,
--     body := '{"limit": 25}'::jsonb
--   );
--   $$
-- );
