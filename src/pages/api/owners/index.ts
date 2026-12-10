import type { APIRoute } from 'astro';
import {
  OwnerRecordSchema,
  SESSION_COOKIE_NAME,
  getOwnerRecord,
  listOwnerRecords,
  upsertOwnerRecord,
  verifySessionToken,
} from '../../../lib/owners-store';
import { isSupabasePropertiesEnabled, updatePropertyInSupabase } from '../../../lib/properties-store';
import { geocodeApproximateAddress } from '../../../lib/geo-privacy';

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

    let mapUpdated = false;
    let mapWarning = '';

    // Si hay dirección exacta guardada y Supabase está activo, recalcular zona aproximada en el mapa público
    if (record.ownerAddress && isSupabasePropertiesEnabled()) {
      const approx = await geocodeApproximateAddress({
        rawAddress: record.ownerAddress,
        seed: record.propertySlug,
      });
      if (approx) {
        try {
          await updatePropertyInSupabase(record.propertySlug, {
            location_lat: approx.lat,
            location_lng: approx.lng,
          });
          mapUpdated = true;
        } catch (err) {
          console.warn('[owners PUT] No se pudo actualizar coordenadas aproximadas:', err);
          mapWarning = 'Dirección guardada, pero no se pudo actualizar la zona del mapa.';
        }
      } else {
        mapWarning =
          'No encontramos esa calle exacta en el mapa de Marbella. Añade el Código Postal (ej. 29601, 29602, 29660...) o una avenida/urbanización cercana y vuelve a guardar.';
      }
    }

    return new Response(JSON.stringify({ ok: true, record, mapUpdated, mapWarning }), {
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
