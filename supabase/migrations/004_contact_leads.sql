-- Migración 004: Tabla de consultas/leads de los formularios web (Bobis Marbella Ventas)
-- Cumple RLS estricto (cero acceso anon/authenticated; solo backend via service_role).

CREATE TABLE IF NOT EXISTS public.contact_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL DEFAULT 'contact' CHECK (
    source IN ('contact', 'sell_valuation', 'rental_inquiry', 'property_inquiry')
  ),
  lang text NOT NULL DEFAULT 'es' CHECK (lang IN ('es', 'en')),
  name text NOT NULL CHECK (char_length(trim(name)) >= 2 AND char_length(name) <= 160),
  email text NOT NULL DEFAULT '' CHECK (char_length(email) <= 180),
  phone text NOT NULL DEFAULT '' CHECK (char_length(phone) <= 60),
  property_ref text NOT NULL DEFAULT '' CHECK (char_length(property_ref) <= 60),
  property_title text NOT NULL DEFAULT '' CHECK (char_length(property_title) <= 220),
  zone text NOT NULL DEFAULT '' CHECK (char_length(zone) <= 120),
  message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 4000),
  email_sent boolean NOT NULL DEFAULT false,
  auto_reply_sent boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contact_leads_created_at
  ON public.contact_leads (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_contact_leads_status
  ON public.contact_leads (status, created_at DESC);

ALTER TABLE public.contact_leads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.contact_leads FROM anon, authenticated;
