import type { APIRoute } from 'astro';
import {
  OwnerRecordSchema,
  SESSION_COOKIE_NAME,
  getOwnerRecord,
  listOwnerRecords,
  upsertOwnerRecord,
  verifySessionToken,
} from '../../../lib/owners-store';

export const prerender = false;

function unauthorized() {
  return new Response(JSON.stringify({ ok: false, error: 'Acceso no autorizado' }), {
    status: 401,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export const GET: APIRoute = async ({ cookies, url }) => {
  const token = cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!verifySessionToken(token)) return unauthorized();

  try {
    const slug = url.searchParams.get('slug');
    if (slug) {
      const record = await getOwnerRecord(slug);
      return new Response(JSON.stringify({ ok: true, record }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }

    const data = await listOwnerRecords();
    return new Response(JSON.stringify({ ok: true, ...data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Error al cargar propietarios',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

export const PUT: APIRoute = async ({ cookies, request }) => {
  const token = cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!verifySessionToken(token)) return unauthorized();

  try {
    const body = await request.json();
    const parsed = OwnerRecordSchema.safeParse(body);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Datos inválidos', details: parsed.error.issues }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const record = await upsertOwnerRecord(parsed.data);
    return new Response(JSON.stringify({ ok: true, record }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Error al guardar propietario',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
