export interface PrivateAddressParts {
  street: string;
  block: string;
  number: string;
  postalCode: string;
}

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Aplica un desplazamiento determinista (110–210 m) para proteger la dirección exacta
 * del inmueble y evitar que propiedades de una misma zona se apilen en el mismo píxel.
 */
export function applyPrivacyOffset(
  lat: number,
  lng: number,
  seed: string,
  minMeters = 110,
  maxMeters = 190
): { lat: number; lng: number } {
  const h1 = hashSeed(`${seed}::angle`);
  const h2 = hashSeed(`${seed}::dist`);

  const angleRad = ((h1 % 3600) / 3600) * Math.PI * 2;
  const distMeters = minMeters + ((h2 % 1000) / 1000) * Math.max(10, maxMeters - minMeters);

  const dLat = (distMeters * Math.cos(angleRad)) / 111320;
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const dLng = (distMeters * Math.sin(angleRad)) / (111320 * cosLat);

  return {
    lat: Number((lat + dLat).toFixed(6)),
    lng: Number((lng + dLng).toFixed(6)),
  };
}

export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatPrivateAddress(parts: Partial<PrivateAddressParts>): string {
  const street = (parts.street || '').trim();
  const block = (parts.block || '').trim();
  const number = (parts.number || '').trim();
  const postalCode = (parts.postalCode || '').trim();

  return [
    street,
    block ? `Blq. ${block}` : '',
    number ? `Nº ${number}` : '',
    postalCode ? `CP ${postalCode}` : '',
  ]
    .filter(Boolean)
    .join(', ');
}

export function parsePrivateAddress(raw: string): PrivateAddressParts {
  const clean = (raw || '').trim();
  if (!clean) return { street: '', block: '', number: '', postalCode: '' };

  let working = clean;
  let postalCode = '';
  let block = '';
  let number = '';

  const cpMatch = working.match(/(?:^|,\s*)CP\s*([0-9]{4,6})\b/i);
  if (cpMatch) {
    postalCode = (cpMatch[1] || '').trim();
    working = working.replace(cpMatch[0], '');
  }

  const blqMatch = working.match(/(?:^|,\s*)Blq\.?\s*([^,]+)/i);
  if (blqMatch) {
    block = (blqMatch[1] || '').trim();
    working = working.replace(blqMatch[0], '');
  }

  const numMatch = working.match(/(?:^|,\s*)N[º°o]\.?\s*([^,]+)/i);
  if (numMatch) {
    number = (numMatch[1] || '').trim();
    working = working.replace(numMatch[0], '');
  }

  const street = working
    .replace(/^[\s,]+|[\s,]+$/g, '')
    .replace(/,\s*,+/g, ',')
    .trim();

  return { street, block, number, postalCode };
}

function stripStreetPrefixes(street: string): string {
  return street
    .replace(
      /^(?:calle|c\/|avenida|avda\.?|av\.?|plaza|pza\.?|paseo|urbanizaci[oó]n|urb\.?|camino|carretera|ctra\.?|pasaje|traves[ií]a)\s+/i,
      ''
    )
    .replace(/^(?:de\s+la|de\s+las|de\s+los|del|de)\s+/i, '')
    .trim();
}

async function queryNominatim(query: string): Promise<{ lat: number; lng: number } | null> {
  // Bounding box acotado a Marbella / Costa del Sol Occidental (evita coincidencias en otras ciudades)
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=es&viewbox=-5.20,36.60,-4.65,36.40&bounded=1&q=${encodeURIComponent(
    query
  )}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'BobisMarbellaWeb/1.0 (+https://www.bobismarbella.com)',
        'Accept-Language': 'es,en',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ lat?: string; lon?: string }>;
    const first = rows[0];
    if (!first?.lat || !first?.lon) return null;
    const lat = Number(first.lat);
    const lng = Number(first.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Geocodifica una dirección privada dentro de Marbella / Costa del Sol mediante OpenStreetMap
 * y aplica desplazamiento de privacidad antes de devolver coordenadas aproximadas.
 * Si se introdujo una calle concreta y no se encuentra, devuelve null (no usa ubicación genérica).
 */
export async function geocodeApproximateAddress(params: {
  rawAddress?: string;
  street?: string;
  number?: string;
  postalCode?: string;
  zone?: string;
  seed: string;
}): Promise<{ lat: number; lng: number } | null> {
  const parsed = params.rawAddress ? parsePrivateAddress(params.rawAddress) : null;
  const street = (params.street || parsed?.street || '').trim();
  const number = (params.number || parsed?.number || '').trim();
  const postalCode = (params.postalCode || parsed?.postalCode || '').trim();
  const zone = (params.zone || '').trim();

  const queries: string[] = [];

  if (street) {
    const coreStreet = stripStreetPrefixes(street);
    const cleanNum = number.split(/[,\s/]/)[0]?.trim() || '';

    if (cleanNum) {
      queries.push(`${street} ${cleanNum}, ${postalCode ? `${postalCode} ` : ''}Marbella`);
    }
    queries.push(`${street}, ${postalCode ? `${postalCode} ` : ''}Marbella`);

    if (coreStreet && coreStreet.toLowerCase() !== street.toLowerCase()) {
      if (cleanNum) {
        queries.push(`${coreStreet} ${cleanNum}, ${postalCode ? `${postalCode} ` : ''}Marbella`);
      }
      queries.push(`${coreStreet}, ${postalCode ? `${postalCode} ` : ''}Marbella`);
    }

    if (postalCode) {
      queries.push(`${postalCode} Marbella`);
    }
  } else if (postalCode) {
    queries.push(`${postalCode} Marbella`);
  } else if (zone) {
    queries.push(`${zone}, Marbella`);
  }

  for (const q of queries) {
    const exact = await queryNominatim(q);
    if (exact) {
      return applyPrivacyOffset(exact.lat, exact.lng, params.seed, 110, 190);
    }
  }

  return null;
}
