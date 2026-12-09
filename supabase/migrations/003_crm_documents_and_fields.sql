-- Migración 003: Campos de captación/gastos + Expediente documental privado (escrituras, nota simple, DNI, varios)
-- Idempotente y con máxima seguridad RGPD: bucket privado (public = false) y RLS bloqueando anon/authenticated.

-- ============================================================================
-- 1. AMPLIAR public.property_owners CON GASTOS Y CAPTACIÓN
-- ============================================================================
ALTER TABLE public.property_owners
  ADD COLUMN IF NOT EXISTS community_fee_eur numeric(10,2) CHECK (community_fee_eur IS NULL OR community_fee_eur >= 0),
  ADD COLUMN IF NOT EXISTS ibi_eur numeric(10,2) CHECK (ibi_eur IS NULL OR ibi_eur >= 0),
  ADD COLUMN IF NOT EXISTS garbage_fee_eur numeric(10,2) CHECK (garbage_fee_eur IS NULL OR garbage_fee_eur >= 0),
  ADD COLUMN IF NOT EXISTS is_exclusive boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS acquisition_date date,
  ADD COLUMN IF NOT EXISTS sold_at date;

-- ============================================================================
-- 2. TABLA PRIVADA DE DOCUMENTOS DEL EXPEDIENTE (public.property_documents)
--    Enlazada por FK a public.properties(id) con ON DELETE CASCADE.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.property_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  property_slug text NOT NULL CHECK (char_length(trim(property_slug)) >= 2),
  category text NOT NULL DEFAULT 'varios' CHECK (
    category IN ('escritura', 'nota_simple', 'dni', 'contrato', 'varios')
  ),
  file_name text NOT NULL CHECK (char_length(trim(file_name)) >= 1 AND char_length(file_name) <= 220),
  storage_path text NOT NULL UNIQUE CHECK (char_length(trim(storage_path)) >= 3),
  mime_type text NOT NULL DEFAULT 'application/pdf',
  size_bytes integer NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
  notes text NOT NULL DEFAULT '',
  uploaded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_property_documents_property_id
  ON public.property_documents (property_id);

CREATE INDEX IF NOT EXISTS idx_property_documents_slug_cat
  ON public.property_documents (property_slug, category);

-- RLS estricto: cero acceso a anon y authenticated (solo backend tras validar sesión /privado)
ALTER TABLE public.property_documents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.property_documents FROM anon, authenticated;

-- ============================================================================
-- 3. BUCKET PRIVADO DE STORAGE PARA DOCUMENTOS LEGALES (property-documents)
--    public = false: nadie puede ver un DNI o escritura por URL directa;
--    solo se descargan mediante URL firmada de 60 segundos desde el servidor.
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'property-documents',
  'property-documents',
  false,
  20971520, -- 20 MB máximo por documento (escrituras en PDF)
  ARRAY[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Asegurar que NO existe ninguna política de lectura pública sobre property-documents
DROP POLICY IF EXISTS "public_read_property_documents" ON storage.objects;
