import type { APIRoute } from 'astro';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../../../lib/owners-store';
import { getSupabaseServerConfig } from '../../../lib/properties-store';

export const prerender = false;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function unauthorized() {
  return json({ ok: false, error: 'Acceso no autorizado' }, 401);
}

function isMissingTableResponse(status: number, bodyText: string): boolean {
  return (
    status === 404 ||
    bodyText.includes('PGRST205') ||
    bodyText.includes('42P01') ||
    bodyText.toLowerCase().includes('marketing_contacts')
  );
}

export const GET: APIRoute = async ({ cookies }) => {
  if (!verifySessionToken(cookies.get(SESSION_COOKIE_NAME)?.value)) return unauthorized();

  const sb = getSupabaseServerConfig();
  if (!sb) {
    return json({
      ok: true,
      leads: [],
      marketingTableReady: false,
      savedLeadIds: [],
      savedEmails: [],
    });
  }

  const [leadsRes, marketingRes] = await Promise.all([
    fetch(`${sb.url}/rest/v1/contact_leads?select=*&order=created_at.desc&limit=200`, {
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${sb.serviceKey}`,
      },
    }),
    fetch(`${sb.url}/rest/v1/marketing_contacts?select=id,email_normalized,source_lead_id&limit=1000`, {
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${sb.serviceKey}`,
      },
    }),
  ]);

  if (!leadsRes.ok) {
    return json({ ok: false, error: `Error leyendo consultas (${leadsRes.status})`, leads: [] }, 500);
  }

  const leads = await leadsRes.json();

  let marketingTableReady = false;
  const savedLeadIds: string[] = [];
  const savedEmails: string[] = [];

  if (marketingRes.ok) {
    marketingTableReady = true;
    const rows = (await marketingRes.json()) as Array<{
      id: string;
      email_normalized?: string | null;
      source_lead_id?: string | null;
    }>;
    for (const row of rows) {
      if (row.source_lead_id) savedLeadIds.push(row.source_lead_id);
      if (row.email_normalized) savedEmails.push(row.email_normalized);
    }
  } else {
    const errText = await marketingRes.text();
    if (!isMissingTableResponse(marketingRes.status, errText)) {
      console.error('[Supabase marketing_contacts lookup error]', marketingRes.status, errText);
    }
  }

  return json({
    ok: true,
    leads,
    marketingTableReady,
    savedLeadIds,
    savedEmails,
  });
};

export const PATCH: APIRoute = async ({ cookies, request }) => {
  if (!verifySessionToken(cookies.get(SESSION_COOKIE_NAME)?.value)) return unauthorized();

  const sb = getSupabaseServerConfig();
  if (!sb) return json({ ok: false, error: 'Supabase no configurado' }, 500);

  const body = (await request.json()) as { id?: string; status?: 'new' | 'contacted' | 'archived' };
  if (!body.id || !UUID_REGEX.test(body.id) || !body.status || !['new', 'contacted', 'archived'].includes(body.status)) {
    return json({ ok: false, error: 'Parámetros inválidos' }, 400);
  }

  const res = await fetch(`${sb.url}/rest/v1/contact_leads?id=eq.${encodeURIComponent(body.id)}`, {
    method: 'PATCH',
    headers: {
      apikey: sb.serviceKey,
      Authorization: `Bearer ${sb.serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ status: body.status }),
  });

  if (!res.ok) {
    return json({ ok: false, error: `Error actualizando consulta (${res.status}): ${await res.text()}` }, 500);
  }

  return json({ ok: true });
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
    return json({ ok: false, error: 'ID de consulta inválido' }, 400);
  }

  const res = await fetch(`${sb.url}/rest/v1/contact_leads?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: {
      apikey: sb.serviceKey,
      Authorization: `Bearer ${sb.serviceKey}`,
    },
  });

  if (!res.ok) {
    return json({ ok: false, error: `Error eliminando consulta (${res.status}): ${await res.text()}` }, 500);
  }

  return json({ ok: true });
};
