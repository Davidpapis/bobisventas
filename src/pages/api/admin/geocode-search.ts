import type { APIRoute } from 'astro';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../../../lib/owners-store';
import { parseCoordsFromTextOrUrl } from '../../../lib/geo-privacy';

export const prerender = false;

interface SearchResultItem {
  label: string;
  lat: number;
  lng: number;
}

const ALLOWED_GMAPS_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'www.google.com',
  'google.com',
  'maps.google.com',
  'www.google.es',
  'google.es',
]);

async function resolveGoogleMapsShortUrl(rawUrl: string): Promise<SearchResultItem | null> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !ALLOWED_GMAPS_HOSTS.has(parsed.hostname)) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BobisMarbellaCRM/1.0)',
      },
      signal: controller.signal,
    });

    const fromFinalUrl = parseCoordsFromTextOrUrl(res.url);
    if (fromFinalUrl) {
      return {
        label: 'Ubicación exacta de Google Maps',
        lat: fromFinalUrl.lat,
        lng: fromFinalUrl.lng,
      };
    }

    // Algunos enlaces cortos devuelven HTML con la URL canónica o meta refresh
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('text/html')) {
      const html = (await res.text()).slice(0, 60_000);
      const fromHtml = parseCoordsFromTextOrUrl(html);
      if (fromHtml) {
        return {
          label: 'Ubicación exacta de Google Maps',
          lat: fromHtml.lat,
          lng: fromHtml.lng,
        };
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function searchPhoton(q: string): Promise<SearchResultItem[]> {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(
    q
  )}&lat=36.51&lon=-4.89&bbox=-5.30,36.32,-4.50,36.68&limit=6`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'BobisMarbellaCRM/1.0 (+https://www.bobismarbella.com)' },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      features?: Array<{
        geometry?: { coordinates?: [number, number] };
        properties?: {
          name?: string;
          street?: string;
          housenumber?: string;
          postcode?: string;
          city?: string;
          district?: string;
          locality?: string;
          countrycode?: string;
        };
      }>;
    };

    const items: SearchResultItem[] = [];
    for (const feat of data.features || []) {
      const coords = feat.geometry?.coordinates;
      if (!coords || coords.length < 2) continue;
      const lng = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const p = feat.properties || {};
      const streetPart = [p.street, p.housenumber].filter(Boolean).join(' ').trim();
      const mainPart = p.name && p.name !== streetPart ? p.name : streetPart;
      const areaPart = [p.district || p.locality, p.postcode, p.city || 'Marbella'].filter(Boolean).join(', ');
      const label = [mainPart || streetPart, areaPart].filter(Boolean).join(' · ') || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      items.push({ label, lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
    }
    return items;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function searchNominatim(q: string): Promise<SearchResultItem[]> {
  const query = /marbella|san pedro|puerto ban|nueva andaluc|benahav|estepona|oj[eé]n/i.test(q)
    ? q
    : `${q}, Marbella`;
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=es&viewbox=-5.30,36.68,-4.50,36.32&bounded=1&limit=6&q=${encodeURIComponent(
    query
  )}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'BobisMarbellaCRM/1.0 (https://www.bobismarbella.com)',
        'Accept-Language': 'es,en',
      },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ display_name?: string; lat?: string; lon?: string }>;
    const items: SearchResultItem[] = [];
    for (const row of rows) {
      const lat = Number(row.lat);
      const lng = Number(row.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const label = (row.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`)
        .split(',')
        .slice(0, 4)
        .map((s) => s.trim())
        .filter(Boolean)
        .join(', ');
      items.push({ label, lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
    }
    return items;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export const GET: APIRoute = async ({ cookies, url }) => {
  const token = cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!verifySessionToken(token)) {
    return new Response(JSON.stringify({ ok: false, error: 'No autorizado' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const q = (url.searchParams.get('q') || '').trim();
  if (q.length < 2) {
    return new Response(JSON.stringify({ ok: true, results: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  // 1. Coordenadas directas o URL completa de Google Maps
  const directCoords = parseCoordsFromTextOrUrl(q);
  if (directCoords) {
    return new Response(
      JSON.stringify({
        ok: true,
        results: [
          {
            label: 'Ubicación de Google Maps / Coordenadas',
            lat: directCoords.lat,
            lng: directCoords.lng,
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  // 2. Enlace corto de Google Maps (maps.app.goo.gl / goo.gl)
  if (/^https?:\/\//i.test(q)) {
    const resolved = await resolveGoogleMapsShortUrl(q);
    return new Response(JSON.stringify({ ok: true, results: resolved ? [resolved] : [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  // 3. Búsqueda de texto: Photon primero, complemento con Nominatim si hay pocos resultados
  const photonResults = await searchPhoton(q);
  let combined = [...photonResults];

  if (combined.length < 3) {
    const nomResults = await searchNominatim(q);
    combined = [...combined, ...nomResults];
  }

  // Deduplicar puntos muy cercanos (< ~30m)
  const deduped: SearchResultItem[] = [];
  for (const item of combined) {
    const dup = deduped.some(
      (existing) => Math.abs(existing.lat - item.lat) < 0.0003 && Math.abs(existing.lng - item.lng) < 0.0003
    );
    if (!dup) deduped.push(item);
    if (deduped.length >= 6) break;
  }

  return new Response(JSON.stringify({ ok: true, results: deduped }), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
};
