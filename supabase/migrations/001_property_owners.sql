-- Migración 001: Tabla privada de propietarios de inmuebles (Bobis Marbella Ventas)
-- Cumple integridad referencial, restricciones CHECK/UNIQUE y RLS estricto (cero acceso anon).

CREATE TABLE IF NOT EXISTS public.property_owners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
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

CREATE INDEX IF NOT EXISTS idx_property_owners_ref_code ON public.property_owners (ref_code);
CREATE INDEX IF NOT EXISTS idx_property_owners_owner_name ON public.property_owners (owner_name);

-- Trigger automático de updated_at
CREATE OR REPLACE FUNCTION public.set_property_owners_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_property_owners_updated_at ON public.property_owners;
CREATE TRIGGER trg_property_owners_updated_at
  BEFORE UPDATE ON public.property_owners
  FOR EACH ROW
  EXECUTE FUNCTION public.set_property_owners_updated_at();

-- Row Level Security: bloqueado por completo a usuarios anónimos y autenticados públicos.
-- Solo accesible desde el backend autenticado (service_role) tras validar la contraseña de agencia.
ALTER TABLE public.property_owners ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.property_owners FROM anon, authenticated;
