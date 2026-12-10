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
import { geocodeApproximateAddress, isValidPublicMapCoord } from '../../../lib/geo-privacy';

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
    let mapMessage = '';
    let locationLat: number | undefined;
    let locationLng: number | undefined;
    let locationAddress: string | undefined;

    const rawMapSel =
      body && typeof body === 'object' && 'mapSelection' in body
        ? (body as { mapSelection?: { showOnMap?: boolean; lat?: number | null; lng?: number | null } }).mapSelection
        : undefined;

    if (isSupabasePropertiesEnabled() && rawMapSel && typeof rawMapSel.showOnMap === 'boolean') {
      if (rawMapSel.showOnMap === false) {
        try {
          await updatePropertyInSupabase(record.propertySlug, {
            location_lat: 0,
            location_lng: 0,
            location_address: '',
          });
          locationLat = 0;
          locationLng = 0;
          locationAddress = '';
          mapUpdated = true;
          mapMessage = 'Propiedad ocultada del mapa público.';
        } catch (err) {
          console.warn('[owners PUT] No se pudo ocultar propiedad del mapa:', err);
          mapWarning = 'Dirección guardada, pero no se pudo ocultar del mapa público.';
        }
      } else if (
        typeof rawMapSel.lat === 'number' &&
        typeof rawMapSel.lng === 'number' &&
        isValidPublicMapCoord(rawMapSel.lat, rawMapSel.lng)
      ) {
        try {
          await updatePropertyInSupabase(record.propertySlug, {
            location_lat: rawMapSel.lat,
            location_lng: rawMapSel.lng,
            location_address: 'Mapa verificado',
          });
          locationLat = rawMapSel.lat;
          locationLng = rawMapSel.lng;
          locationAddress = 'Mapa verificado';
          mapUpdated = true;
          mapMessage = 'Ubicación guardada (en la web se muestra como círculo aproximado).';
        } catch (err) {
          console.warn('[owners PUT] No se pudo guardar ubicación elegida en el mapa:', err);
          mapWarning = 'Ficha guardada, pero no se pudo actualizar la ubicación en el mapa.';
        }
      } else {
        mapMessage = 'Selecciona un punto en el mapa para mostrarla públicamente.';
      }
    } else if (record.ownerAddress && isSupabasePropertiesEnabled()) {
      // Compatibilidad si se guarda sin pasar mapSelection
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
          locationLat = approx.lat;
          locationLng = approx.lng;
          mapUpdated = true;
        } catch (err) {
          console.warn('[owners PUT] No se pudo actualizar coordenadas aproximadas:', err);
          mapWarning = 'Dirección guardada, pero no se pudo actualizar la zona del mapa.';
        }
      } else {
        mapWarning =
          'No encontramos esa calle exacta automáticamente; usa el buscador del mapa para marcarla manualmente.';
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        record,
        mapUpdated,
        mapWarning,
        mapMessage,
        locationLat,
        locationLng,
        locationAddress,
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      }
    );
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
