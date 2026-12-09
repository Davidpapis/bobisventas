import type { APIRoute } from 'astro';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../../../lib/owners-store';
import { getSupabaseServerConfig } from '../../../lib/properties-store';

export const prerender = false;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function unauthorized() {
  return json({ ok: false, error: 'Acceso no autorizado' }, 401);
}

export const GET: APIRoute = async ({ cookies }) => {
  if (!verifySessionToken(cookies.get(SESSION_COOKIE_NAME)?.value)) return unauthorized();

  const sb = getSupabaseServerConfig();
  if (!sb) return json({ ok: true, leads: [] });

  const res = await fetch(`${sb.url}/rest/v1/contact_leads?select=*&order=created_at.desc&limit=100`, {
    headers: {
      apikey: sb.serviceKey,
      Authorization: `Bearer ${sb.serviceKey}`,
    },
  });

  if (!res.ok) {
    return json({ ok: false, error: `Error leyendo consultas (${res.status})`, leads: [] }, 500);
  }

  const leads = await res.json();
  return json({ ok: true, leads });
};

export const PATCH: APIRoute = async ({ cookies, request }) => {
  if (!verifySessionToken(cookies.get(SESSION_COOKIE_NAME)?.value)) return unauthorized();

  const sb = getSupabaseServerConfig();
  if (!sb) return json({ ok: false, error: 'Supabase no configurado' }, 500);

  const body = (await request.json()) as { id?: string; status?: 'new' | 'contacted' | 'archived' };
  if (!body.id || !body.status || !['new', 'contacted', 'archived'].includes(body.status)) {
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
    return json({ ok: false, error: `Error actualizando consulta (${res.status})` }, 500);
  }

  return json({ ok: true });
};
