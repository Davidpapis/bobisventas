import type { APIRoute } from 'astro';
import { z } from 'astro/zod';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../../../lib/owners-store';
import { getSupabaseServerConfig } from '../../../lib/properties-store';

export const prerender = false;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const CreateOrUpsertSchema = z.object({
  name: z.string().trim().min(2, 'Introduce un nombre válido').max(160),
  email: z.string().trim().email('Introduce un correo electrónico válido').max(180),
  phone: z.string().trim().max(60).optional().default(''),
  lang: z.enum(['es', 'en']).optional().default('es'),
  segment: z.enum(['buyer', 'seller', 'rental', 'investor', 'other']).optional().default('buyer'),
  zone: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(2000).optional().default(''),
  marketingConsent: z.boolean().optional().default(false),
  status: z.enum(['subscribed', 'unsubscribed']).optional().default('subscribed'),
  sourceLeadId: z.string().uuid().optional().nullable(),
});

const PatchSchema = z.object({
  id: z.string().uuid('ID inválido'),
  name: z.string().trim().min(2).max(160).optional(),
  phone: z.string().trim().max(60).optional(),
  lang: z.enum(['es', 'en']).optional(),
  segment: z.enum(['buyer', 'seller', 'rental', 'investor', 'other']).optional(),
  zone: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(2000).optional(),
  marketingConsent: z.boolean().optional(),
  status: z.enum(['subscribed', 'unsubscribed']).optional(),
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function unauthorized() {
  return json({ ok: false, error: 'Acceso no autorizado' }, 401);
}

function getResendAudienceConfig() {
  const apiKey = (process.env.RESEND_API_KEY || import.meta.env.RESEND_API_KEY || '').trim();
  const audienceId = (process.env.RESEND_AUDIENCE_ID || import.meta.env.RESEND_AUDIENCE_ID || '').trim();
  return { apiKey, audienceId, configured: Boolean(apiKey && audienceId) };
}

function isMissingTableResponse(status: number, bodyText: string): boolean {
  return (
    status === 404 ||
    bodyText.includes('PGRST205') ||
    bodyText.includes('42P01') ||
    bodyText.toLowerCase().includes('marketing_contacts')
  );
}

async function syncContactToResendAudience(params: {
  email: string;
  name: string;
  marketingConsent: boolean;
  status: 'subscribed' | 'unsubscribed';
}): Promise<{ synced: boolean; resendContactId?: string; warning?: string }> {
  const { apiKey, audienceId, configured } = getResendAudienceConfig();
  if (!configured) {
    return { synced: false };
  }
  if (!params.marketingConsent || params.status !== 'subscribed') {
    return { synced: false };
  }

  try {
    const res = await fetch(`https://api.resend.com/audiences/${encodeURIComponent(audienceId)}/contacts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: params.email,
        first_name: params.name,
        unsubscribed: false,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error('[Resend Audience sync error]', res.status, errText);
      return {
        synced: false,
        warning: `Contacto guardado en Supabase, pero Resend devolvió HTTP ${res.status}.`,
      };
    }

    const data = (await res.json().catch(() => ({}))) as { id?: string };
    return { synced: true, resendContactId: data.id || '' };
  } catch (err) {
    return {
      synced: false,
      warning: err instanceof Error ? err.message : 'No se pudo sincronizar con Resend Audiences.',
    };
  }
}

export const GET: APIRoute = async ({ cookies }) => {
  if (!verifySessionToken(cookies.get(SESSION_COOKIE_NAME)?.value)) return unauthorized();

  const { configured: resendAudienceConfigured } = getResendAudienceConfig();
  const sb = getSupabaseServerConfig();
  if (!sb) {
    return json({
      ok: true,
      tableReady: false,
      contacts: [],
      resendAudienceConfigured,
    });
  }

  const res = await fetch(`${sb.url}/rest/v1/marketing_contacts?select=*&order=created_at.desc&limit=500`, {
    headers: {
      apikey: sb.serviceKey,
      Authorization: `Bearer ${sb.serviceKey}`,
    },
  });

  if (!res.ok) {
    const errText = await res.text();
    if (isMissingTableResponse(res.status, errText)) {
      return json({
        ok: true,
        tableReady: false,
        contacts: [],
        resendAudienceConfigured,
      });
    }
    return json({ ok: false, error: `Error leyendo contactos (${res.status}): ${errText}`, contacts: [] }, 500);
  }

  const contacts = await res.json();
  return json({
    ok: true,
    tableReady: true,
    contacts,
    resendAudienceConfigured,
  });
};

export const POST: APIRoute = async ({ cookies, request }) => {
  if (!verifySessionToken(cookies.get(SESSION_COOKIE_NAME)?.value)) return unauthorized();

  const sb = getSupabaseServerConfig();
  if (!sb) return json({ ok: false, error: 'Supabase no configurado' }, 500);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return json({ ok: false, error: 'JSON inválido' }, 400);
  }

  const parsed = CreateOrUpsertSchema.safeParse(raw);
  if (!parsed.success) {
    return json({ ok: false, error: parsed.error.issues[0]?.message || 'Datos inválidos' }, 400);
  }

  const d = parsed.data;
  const nowIso = new Date().toISOString();
  const payload: Record<string, unknown> = {
    name: d.name,
    email: d.email,
    phone: d.phone,
    lang: d.lang,
    segment: d.segment,
    zone: d.zone,
    notes: d.notes,
    marketing_consent: d.marketingConsent,
    marketing_consent_at: d.marketingConsent ? nowIso : null,
    status: d.status,
    updated_at: nowIso,
  };

  if (d.sourceLeadId) {
    payload.source_lead_id = d.sourceLeadId;
  }

  const res = await fetch(`${sb.url}/rest/v1/marketing_contacts?on_conflict=email_normalized`, {
    method: 'POST',
    headers: {
      apikey: sb.serviceKey,
      Authorization: `Bearer ${sb.serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errText = await res.text();
    if (isMissingTableResponse(res.status, errText)) {
      return json(
        {
          ok: false,
          error: 'La tabla marketing_contacts aún no existe. Ejecuta supabase/migrations/005_marketing_contacts_and_consent.sql en Supabase.',
        },
        400
      );
    }
    return json({ ok: false, error: `Error guardando contacto (${res.status}): ${errText}` }, 500);
  }

  const rows = (await res.json()) as Array<{ id: string; email: string; name: string }>;
  let contact = rows[0];

  const syncResult = await syncContactToResendAudience({
    email: d.email,
    name: d.name,
    marketingConsent: d.marketingConsent,
    status: d.status,
  });

  if (contact && syncResult.synced && syncResult.resendContactId) {
    const patchRes = await fetch(`${sb.url}/rest/v1/marketing_contacts?id=eq.${encodeURIComponent(contact.id)}`, {
      method: 'PATCH',
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${sb.serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify({
        resend_contact_id: syncResult.resendContactId,
        updated_at: new Date().toISOString(),
      }),
    });
    if (patchRes.ok) {
      const patched = (await patchRes.json()) as typeof rows;
      if (patched[0]) contact = patched[0];
    }
  }

  return json({
    ok: true,
    contact,
    resendSynced: syncResult.synced,
    warning: syncResult.warning,
  });
};

export const PATCH: APIRoute = async ({ cookies, request }) => {
  if (!verifySessionToken(cookies.get(SESSION_COOKIE_NAME)?.value)) return unauthorized();

  const sb = getSupabaseServerConfig();
  if (!sb) return json({ ok: false, error: 'Supabase no configurado' }, 500);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return json({ ok: false, error: 'JSON inválido' }, 400);
  }

  const parsed = PatchSchema.safeParse(raw);
  if (!parsed.success) {
    return json({ ok: false, error: parsed.error.issues[0]?.message || 'Parámetros inválidos' }, 400);
  }

  const d = parsed.data;
  const nowIso = new Date().toISOString();
  const updateFields: Record<string, unknown> = { updated_at: nowIso };
  if (d.name !== undefined) updateFields.name = d.name;
  if (d.phone !== undefined) updateFields.phone = d.phone;
  if (d.lang !== undefined) updateFields.lang = d.lang;
  if (d.segment !== undefined) updateFields.segment = d.segment;
  if (d.zone !== undefined) updateFields.zone = d.zone;
  if (d.notes !== undefined) updateFields.notes = d.notes;
  if (d.status !== undefined) updateFields.status = d.status;
  if (d.marketingConsent !== undefined) {
    updateFields.marketing_consent = d.marketingConsent;
    updateFields.marketing_consent_at = d.marketingConsent ? nowIso : null;
  }

  const res = await fetch(`${sb.url}/rest/v1/marketing_contacts?id=eq.${encodeURIComponent(d.id)}`, {
    method: 'PATCH',
    headers: {
      apikey: sb.serviceKey,
      Authorization: `Bearer ${sb.serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify(updateFields),
  });

  if (!res.ok) {
    return json({ ok: false, error: `Error actualizando contacto (${res.status}): ${await res.text()}` }, 500);
  }

  const rows = (await res.json()) as Array<{
    id: string;
    email: string;
    name: string;
    marketing_consent: boolean;
    status: 'subscribed' | 'unsubscribed';
  }>;
  const contact = rows[0];
  if (!contact) {
    return json({ ok: false, error: 'Contacto no encontrado' }, 404);
  }

  const syncResult = await syncContactToResendAudience({
    email: contact.email,
    name: contact.name,
    marketingConsent: contact.marketing_consent,
    status: contact.status,
  });

  return json({
    ok: true,
    contact,
    resendSynced: syncResult.synced,
    warning: syncResult.warning,
  });
};

export const DELETE: APIRoute = async ({ cookies, request, url }) => {
  if (!verifySessionToken(cookies.get(SESSION_COOKIE_NAME)?.value)) return unauthorized();

  const sb = getSupabaseServerConfig();
  if (!sb) return json({ ok: false, error: 'Supabase no configurado' }, 500);

  let id = url.searchParams.get('id')?.trim() || '';
  if (!id) {
    try {
      const body = (await request.json()) as { id?: string };
      id = (body.id || '').trim();
    } catch {
      // Sin cuerpo JSON
    }
  }

  if (!id || !UUID_REGEX.test(id)) {
    return json({ ok: false, error: 'ID de contacto inválido' }, 400);
  }

  const res = await fetch(`${sb.url}/rest/v1/marketing_contacts?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: {
      apikey: sb.serviceKey,
      Authorization: `Bearer ${sb.serviceKey}`,
    },
  });

  if (!res.ok) {
    return json({ ok: false, error: `Error eliminando contacto (${res.status}): ${await res.text()}` }, 500);
  }

  return json({ ok: true });
};
