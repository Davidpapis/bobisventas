-- Migración 005: Consentimiento RGPD en contact_leads + tabla marketing_contacts
-- Cumple RLS estricto (cero acceso anon/authenticated; solo backend via service_role).

ALTER TABLE public.contact_leads
  ADD COLUMN IF NOT EXISTS marketing_consent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS marketing_consent_at timestamptz;

CREATE TABLE IF NOT EXISTS public.marketing_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (char_length(trim(email)) >= 5 AND char_length(email) <= 180),
  email_normalized text GENERATED ALWAYS AS (lower(trim(email))) STORED,
  name text NOT NULL CHECK (char_length(trim(name)) >= 2 AND char_length(name) <= 160),
  phone text NOT NULL DEFAULT '' CHECK (char_length(phone) <= 60),
  lang text NOT NULL DEFAULT 'es' CHECK (lang IN ('es', 'en')),
  segment text NOT NULL DEFAULT 'buyer' CHECK (segment IN ('buyer', 'seller', 'rental', 'investor', 'other')),
  zone text NOT NULL DEFAULT '' CHECK (char_length(zone) <= 120),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
  marketing_consent boolean NOT NULL DEFAULT false,
  marketing_consent_at timestamptz,
  status text NOT NULL DEFAULT 'subscribed' CHECK (status IN ('subscribed', 'unsubscribed')),
  source_lead_id uuid REFERENCES public.contact_leads(id) ON DELETE SET NULL,
  resend_contact_id text NOT NULL DEFAULT '' CHECK (char_length(resend_contact_id) <= 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT marketing_contacts_email_normalized_unique UNIQUE (email_normalized)
);

CREATE INDEX IF NOT EXISTS idx_marketing_contacts_status_created
  ON public.marketing_contacts (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketing_contacts_segment
  ON public.marketing_contacts (segment, lang);

CREATE INDEX IF NOT EXISTS idx_marketing_contacts_source_lead_id
  ON public.marketing_contacts (source_lead_id);

ALTER TABLE public.marketing_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.marketing_contacts FROM anon, authenticated;
