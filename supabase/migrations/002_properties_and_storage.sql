-- Migración 002: Esquema completo de Bobis Marbella Ventas (Propiedades + Propietarios privados + Storage)
-- Idempotente: puedes ejecutarlo en un proyecto nuevo de Supabase sin errores.
-- Cumple integridad referencial (FK con ON DELETE CASCADE), restricciones CHECK/UNIQUE,
-- índices de rendimiento, función transaccional atómica y RLS estricto.

-- ============================================================================
-- 1. FUNCIÓN COMÚN PARA updated_at (SECURITY INVOKER + search_path fijo)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_row_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 2. TABLA PÚBLICA DE PROPIEDADES EN VENTA (public.properties)
--    NUNCA almacenar aquí datos privados de propietarios.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.properties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (char_length(trim(slug)) >= 2),
  ref_code text NOT NULL CHECK (char_length(trim(ref_code)) >= 2 AND char_length(ref_code) <= 40),
  source text NOT NULL DEFAULT 'personal' CHECK (source IN ('personal', 'resales')),
  sort_order integer NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  featured boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'sold')),
  price_eur integer NOT NULL DEFAULT 0 CHECK (price_eur >= 0),
  property_type text NOT NULL DEFAULT 'apartment' CHECK (
    property_type IN ('apartment', 'studio', 'penthouse', 'duplex', 'villa', 'townhouse', 'commercial')
  ),
  zone text NOT NULL DEFAULT 'Marbella Centro' CHECK (char_length(trim(zone)) >= 2),
  bedrooms smallint NOT NULL DEFAULT 2 CHECK (bedrooms >= 0 AND bedrooms <= 15),
  bathrooms numeric(4,1) NOT NULL DEFAULT 2 CHECK (bathrooms >= 0 AND bathrooms <= 15),
  built_sqm integer NOT NULL DEFAULT 0 CHECK (built_sqm >= 0),
  terrace_sqm integer NOT NULL DEFAULT 0 CHECK (terrace_sqm >= 0),
  plot_sqm integer NOT NULL DEFAULT 0 CHECK (plot_sqm >= 0),
  sea_view boolean NOT NULL DEFAULT false,
  beachfront boolean NOT NULL DEFAULT false,
  has_pool boolean NOT NULL DEFAULT false,
  has_garage boolean NOT NULL DEFAULT false,
  orientation text NOT NULL DEFAULT '',
  energy_rating text NOT NULL DEFAULT '',
  location_address text NOT NULL DEFAULT 'Marbella, Málaga',
  location_lat double precision NOT NULL DEFAULT 36.5099,
  location_lng double precision NOT NULL DEFAULT -4.8862,
  title_es text NOT NULL CHECK (char_length(trim(title_es)) >= 5 AND char_length(title_es) <= 140),
  summary_es text NOT NULL DEFAULT '',
  description_es text NOT NULL DEFAULT '',
  features_es text[] NOT NULL DEFAULT '{}',
  title_en text NOT NULL CHECK (char_length(trim(title_en)) >= 5 AND char_length(title_en) <= 140),
  summary_en text NOT NULL DEFAULT '',
  description_en text NOT NULL DEFAULT '',
  features_en text[] NOT NULL DEFAULT '{}',
  cover_image text NOT NULL DEFAULT '',
  gallery text[] NOT NULL DEFAULT '{}',
  legacy_wp_url text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Índices para filtros rápidos y ordenación
CREATE INDEX IF NOT EXISTS idx_properties_active_sort
  ON public.properties (sort_order ASC, price_eur DESC)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_properties_ref_code
  ON public.properties (ref_code);

CREATE INDEX IF NOT EXISTS idx_properties_filter
  ON public.properties (zone, property_type, status)
  WHERE is_active = true;

DROP TRIGGER IF EXISTS trg_properties_updated_at ON public.properties;
CREATE TRIGGER trg_properties_updated_at
  BEFORE UPDATE ON public.properties
  FOR EACH ROW
  EXECUTE FUNCTION public.set_row_updated_at();

-- RLS en public.properties: lectura pública solo de propiedades activas;
-- escritura bloqueada a anon/authenticated (solo backend autenticado via service_role).
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.properties FROM anon, authenticated;
GRANT SELECT ON TABLE public.properties TO anon, authenticated;

DROP POLICY IF EXISTS "public_read_active_properties" ON public.properties;
CREATE POLICY "public_read_active_properties"
  ON public.properties
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

-- ============================================================================
-- 3. TABLA PRIVADA DE PROPIETARIOS (public.property_owners)
--    Enlazada a public.properties(id) con ON DELETE CASCADE (cero huérfanos).
--    Bloqueada al 100% para anon y authenticated.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.property_owners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid REFERENCES public.properties(id) ON DELETE CASCADE,
  property_slug text NOT NULL UNIQUE CHECK (char_length(trim(property_slug)) >= 2),
  ref_code text NOT NULL CHECK (char_length(trim(ref_code)) >= 2 AND char_length(ref_code) <= 40),
  property_title text NOT NULL DEFAULT '',
  owner_name text NOT NULL DEFAULT '',
  owner_phone text NOT NULL DEFAULT '',
  owner_email text NOT NULL DEFAULT '',
  owner_address text NOT NULL DEFAULT '',
  commission text NOT NULL DEFAULT '',
  keys_location text NOT NULL DEFAULT '',
  private_note text NOT NULL DEFAULT '',
  private_album_url text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Si la tabla ya existía de la migración 001, asegurar la columna FK property_id
ALTER TABLE public.property_owners
  ADD COLUMN IF NOT EXISTS property_id uuid REFERENCES public.properties(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_property_owners_property_id
  ON public.property_owners (property_id);

CREATE INDEX IF NOT EXISTS idx_property_owners_ref_code
  ON public.property_owners (ref_code);

CREATE INDEX IF NOT EXISTS idx_property_owners_owner_name
  ON public.property_owners (owner_name);

DROP TRIGGER IF EXISTS trg_property_owners_updated_at ON public.property_owners;
CREATE TRIGGER trg_property_owners_updated_at
  BEFORE UPDATE ON public.property_owners
  FOR EACH ROW
  EXECUTE FUNCTION public.set_row_updated_at();

ALTER TABLE public.property_owners ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.property_owners FROM anon, authenticated;

-- ============================================================================
-- 4. FUNCIÓN RPC ATÓMICA: CREAR PROPIEDAD + PROPIETARIO EN UNA SOLA TRANSACCIÓN
--    Solo ejecutable por service_role desde el servidor tras validar el PIN.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.create_property_with_owner(
  p_property jsonb,
  p_owner jsonb DEFAULT NULL
)
RETURNS public.properties
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_prop public.properties;
BEGIN
  INSERT INTO public.properties (
    slug, ref_code, source, sort_order, is_active, featured, status,
    price_eur, property_type, zone, bedrooms, bathrooms,
    built_sqm, terrace_sqm, plot_sqm,
    sea_view, beachfront, has_pool, has_garage,
    orientation, energy_rating,
    location_address, location_lat, location_lng,
    title_es, summary_es, description_es, features_es,
    title_en, summary_en, description_en, features_en,
    cover_image, gallery, legacy_wp_url
  )
  VALUES (
    p_property->>'slug',
    p_property->>'ref_code',
    COALESCE(p_property->>'source', 'personal'),
    COALESCE((p_property->>'sort_order')::integer, 100),
    COALESCE((p_property->>'is_active')::boolean, true),
    COALESCE((p_property->>'featured')::boolean, false),
    COALESCE(p_property->>'status', 'available'),
    COALESCE((p_property->>'price_eur')::integer, 0),
    COALESCE(p_property->>'property_type', 'apartment'),
    COALESCE(p_property->>'zone', 'Marbella Centro'),
    COALESCE((p_property->>'bedrooms')::smallint, 2),
    COALESCE((p_property->>'bathrooms')::numeric(4,1), 2),
    COALESCE((p_property->>'built_sqm')::integer, 0),
    COALESCE((p_property->>'terrace_sqm')::integer, 0),
    COALESCE((p_property->>'plot_sqm')::integer, 0),
    COALESCE((p_property->>'sea_view')::boolean, false),
    COALESCE((p_property->>'beachfront')::boolean, false),
    COALESCE((p_property->>'has_pool')::boolean, false),
    COALESCE((p_property->>'has_garage')::boolean, false),
    COALESCE(p_property->>'orientation', ''),
    COALESCE(p_property->>'energy_rating', ''),
    COALESCE(p_property->>'location_address', 'Marbella, Málaga'),
    COALESCE((p_property->>'location_lat')::double precision, 36.5099),
    COALESCE((p_property->>'location_lng')::double precision, -4.8862),
    p_property->>'title_es',
    COALESCE(p_property->>'summary_es', ''),
    COALESCE(p_property->>'description_es', ''),
    COALESCE(ARRAY(SELECT jsonb_array_elements_text(p_property->'features_es')), '{}'),
    COALESCE(p_property->>'title_en', p_property->>'title_es'),
    COALESCE(p_property->>'summary_en', ''),
    COALESCE(p_property->>'description_en', ''),
    COALESCE(ARRAY(SELECT jsonb_array_elements_text(p_property->'features_en')), '{}'),
    COALESCE(p_property->>'cover_image', ''),
    COALESCE(ARRAY(SELECT jsonb_array_elements_text(p_property->'gallery')), '{}'),
    COALESCE(p_property->>'legacy_wp_url', '')
  )
  RETURNING * INTO v_prop;

  IF p_owner IS NOT NULL AND (
    COALESCE(trim(p_owner->>'owner_name'), '') <> '' OR
    COALESCE(trim(p_owner->>'owner_phone'), '') <> '' OR
    COALESCE(trim(p_owner->>'owner_email'), '') <> '' OR
    COALESCE(trim(p_owner->>'keys_location'), '') <> '' OR
    COALESCE(trim(p_owner->>'private_note'), '') <> '' OR
    COALESCE(trim(p_owner->>'commission'), '') <> '' OR
    COALESCE(trim(p_owner->>'private_album_url'), '') <> ''
  ) THEN
    INSERT INTO public.property_owners (
      property_id, property_slug, ref_code, property_title,
      owner_name, owner_phone, owner_email, owner_address,
      commission, keys_location, private_note, private_album_url
    )
    VALUES (
      v_prop.id,
      v_prop.slug,
      v_prop.ref_code,
      v_prop.title_es,
      COALESCE(p_owner->>'owner_name', ''),
      COALESCE(p_owner->>'owner_phone', ''),
      COALESCE(p_owner->>'owner_email', ''),
      COALESCE(p_owner->>'owner_address', ''),
      COALESCE(p_owner->>'commission', ''),
      COALESCE(p_owner->>'keys_location', ''),
      COALESCE(p_owner->>'private_note', ''),
      COALESCE(p_owner->>'private_album_url', '')
    );
  END IF;

  RETURN v_prop;
END;
$$;

REVOKE ALL ON FUNCTION public.create_property_with_owner(jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_property_with_owner(jsonb, jsonb) TO service_role;

-- ============================================================================
-- 5. STORAGE BUCKET PARA FOTOS DE PROPIEDADES (property-images)
--    Lectura pública para mostrar fotos en la web; subida solo desde backend (service_role).
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'property-images',
  'property-images',
  true,
  10485760, -- 10 MB máximo por foto
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "public_read_property_images" ON storage.objects;
CREATE POLICY "public_read_property_images"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'property-images');
