import { getCollection, type CollectionEntry } from 'astro:content';
import type { PropertyEntry, PropertyType } from './properties';

type PropertyData = CollectionEntry<'properties'>['data'];

interface SupabasePropertyRow {
  id: string;
  slug: string;
  ref_code: string;
  source: 'personal' | 'resales';
  sort_order: number;
  is_active: boolean;
  featured: boolean;
  status: 'available' | 'reserved' | 'sold';
  price_eur: number;
  property_type: PropertyType;
  zone: string;
  bedrooms: number;
  bathrooms: number;
  built_sqm: number;
  terrace_sqm: number;
  plot_sqm: number;
  sea_view: boolean;
  beachfront: boolean;
  has_pool: boolean;
  has_garage: boolean;
  orientation: string;
  energy_rating: string;
  location_address: string;
  location_lat: number;
  location_lng: number;
  title_es: string;
  summary_es: string;
  description_es: string;
  features_es: string[];
  title_en: string;
  summary_en: string;
  description_en: string;
  features_en: string[];
  cover_image: string;
  gallery: string[];
  legacy_wp_url: string;
  updated_at?: string;
}

const SOLD_PUBLIC_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

function isVisibleInPublicCatalog(row: SupabasePropertyRow): boolean {
  if (row.status !== 'sold') return true;
  if (!row.updated_at) return true;
  const updatedMs = Date.parse(row.updated_at);
  if (!Number.isFinite(updatedMs)) return true;
  return Date.now() - updatedMs <= SOLD_PUBLIC_WINDOW_MS;
}

export function getSupabaseServerConfig(): { url: string; serviceKey: string } | null {
  const url = (process.env.SUPABASE_URL || import.meta.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    import.meta.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();
  if (!url || !serviceKey) return null;
  return { url, serviceKey };
}

export function isSupabasePropertiesEnabled(): boolean {
  return Boolean(getSupabaseServerConfig());
}

function mapRowToEntry(row: SupabasePropertyRow): PropertyEntry {
  const data: PropertyData = {
    slug: row.slug,
    refCode: row.ref_code,
    source: row.source === 'resales' ? 'resales' : 'personal',
    sortOrder: Number.isFinite(row.sort_order) ? row.sort_order : 100,
    isActive: row.is_active !== false,
    featured: Boolean(row.featured),
    status: row.status === 'reserved' || row.status === 'sold' ? row.status : 'available',
    priceEur: Number(row.price_eur || 0),
    propertyType: row.property_type || 'apartment',
    zone: row.zone || 'Marbella Centro',
    bedrooms: Number(row.bedrooms ?? 2),
    bathrooms: Number(row.bathrooms ?? 2),
    builtSqm: Number(row.built_sqm ?? 0),
    terraceSqm: Number(row.terrace_sqm ?? 0),
    plotSqm: Number(row.plot_sqm ?? 0),
    seaView: Boolean(row.sea_view),
    beachfront: Boolean(row.beachfront),
    hasPool: Boolean(row.has_pool),
    hasGarage: Boolean(row.has_garage),
    orientation: row.orientation || '',
    energyRating: row.energy_rating || '',
    location: {
      address: row.location_address || 'Marbella, Málaga',
      latitude: Number(row.location_lat ?? 36.5099),
      longitude: Number(row.location_lng ?? -4.8862),
    },
    contentEs: {
      title: row.title_es,
      summary: row.summary_es || '',
      description: row.description_es || '',
      features: Array.isArray(row.features_es) ? row.features_es : [],
    },
    contentEn: {
      title: row.title_en || row.title_es,
      summary: row.summary_en || '',
      description: row.description_en || '',
      features: Array.isArray(row.features_en) ? row.features_en : [],
    },
    coverImage: row.cover_image || '',
    gallery: Array.isArray(row.gallery) ? row.gallery : [],
    legacyWpUrl: row.legacy_wp_url || '',
  };

  return { id: row.slug, data };
}

export async function getActiveProperties(): Promise<PropertyEntry[]> {
  const sb = getSupabaseServerConfig();
  if (sb) {
    const res = await fetch(
      `${sb.url}/rest/v1/properties?is_active=eq.true&order=sort_order.asc,price_eur.desc`,
      {
        headers: {
          apikey: sb.serviceKey,
          Authorization: `Bearer ${sb.serviceKey}`,
        },
      }
    );
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Error leyendo propiedades en Supabase (${res.status}): ${detail}`);
    }
    const rows = (await res.json()) as SupabasePropertyRow[];
    if (rows.length > 0) {
      return rows.filter(isVisibleInPublicCatalog).map(mapRowToEntry);
    }
  }

  const localEntries = await getCollection('properties', ({ data }) => data.isActive);
  return localEntries.map((e) => ({ id: e.id, data: e.data }));
}

export async function getAllPropertiesForAdmin(): Promise<PropertyEntry[]> {
  const sb = getSupabaseServerConfig();
  if (sb) {
    const res = await fetch(
      `${sb.url}/rest/v1/properties?order=is_active.desc,sort_order.asc,price_eur.desc`,
      {
        headers: {
          apikey: sb.serviceKey,
          Authorization: `Bearer ${sb.serviceKey}`,
        },
      }
    );
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Error leyendo propiedades admin en Supabase (${res.status}): ${detail}`);
    }
    const rows = (await res.json()) as SupabasePropertyRow[];
    if (rows.length > 0) {
      return rows.filter(isVisibleInPublicCatalog).map(mapRowToEntry);
    }
  }

  const localEntries = await getCollection('properties');
  return localEntries.map((e) => ({ id: e.id, data: e.data }));
}

export async function getPropertyBySlugForAdmin(slug: string): Promise<PropertyEntry | null> {
  const cleanSlug = slug.trim();
  if (!cleanSlug) return null;

  const sb = getSupabaseServerConfig();
  if (sb) {
    const res = await fetch(
      `${sb.url}/rest/v1/properties?slug=eq.${encodeURIComponent(cleanSlug)}&limit=1`,
      {
        headers: {
          apikey: sb.serviceKey,
          Authorization: `Bearer ${sb.serviceKey}`,
        },
      }
    );
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Error leyendo propiedad ${cleanSlug} en Supabase (${res.status}): ${detail}`);
    }
    const rows = (await res.json()) as SupabasePropertyRow[];
    const first = rows[0];
    return first ? mapRowToEntry(first) : null;
  }

  const localEntries = await getCollection('properties', ({ data }) => data.slug === cleanSlug);
  const found = localEntries[0];
  return found ? { id: found.id, data: found.data } : null;
}

export function extractSupabaseImagePath(publicUrl: string): string | null {
  const marker = '/storage/v1/object/public/property-images/';
  const idx = publicUrl.indexOf(marker);
  if (idx < 0) return null;
  return decodeURIComponent(publicUrl.slice(idx + marker.length));
}

export async function getPropertyBySlug(slug: string): Promise<PropertyEntry | null> {
  const cleanSlug = slug.trim();
  if (!cleanSlug) return null;

  const sb = getSupabaseServerConfig();
  if (sb) {
    const res = await fetch(
      `${sb.url}/rest/v1/properties?slug=eq.${encodeURIComponent(cleanSlug)}&is_active=eq.true&limit=1`,
      {
        headers: {
          apikey: sb.serviceKey,
          Authorization: `Bearer ${sb.serviceKey}`,
        },
      }
    );
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Error leyendo propiedad ${cleanSlug} en Supabase (${res.status}): ${detail}`);
    }
    const rows = (await res.json()) as SupabasePropertyRow[];
    const first = rows[0];
    return first ? mapRowToEntry(first) : null;
  }

  const localEntries = await getCollection(
    'properties',
    ({ data }) => data.isActive && data.slug === cleanSlug
  );
  const found = localEntries[0];
  return found ? { id: found.id, data: found.data } : null;
}

export async function uploadPropertyPhotoToSupabase(
  slug: string,
  filename: string,
  buffer: Buffer,
  contentType: string
): Promise<{ publicUrl: string; storagePath: string }> {
  const sb = getSupabaseServerConfig();
  if (!sb) throw new Error('Supabase no está configurado en el servidor.');

  const storagePath = `${slug}/${filename}`;
  const res = await fetch(`${sb.url}/storage/v1/object/property-images/${storagePath}`, {
    method: 'POST',
    headers: {
      apikey: sb.serviceKey,
      Authorization: `Bearer ${sb.serviceKey}`,
      'Content-Type': contentType,
      'x-upsert': 'true',
    },
    body: new Uint8Array(buffer),
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Error subiendo foto a Supabase Storage (${res.status}): ${detail}`);
  }

  return {
    storagePath,
    publicUrl: `${sb.url}/storage/v1/object/public/property-images/${storagePath}`,
  };
}

export async function removePropertyPhotosFromSupabase(storagePaths: string[]): Promise<void> {
  if (storagePaths.length === 0) return;
  const sb = getSupabaseServerConfig();
  if (!sb) return;

  await fetch(`${sb.url}/storage/v1/object/property-images`, {
    method: 'DELETE',
    headers: {
      apikey: sb.serviceKey,
      Authorization: `Bearer ${sb.serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prefixes: storagePaths }),
  }).catch(() => {});
}

export async function createPropertyWithOwnerInSupabase(
  propertyPayload: Record<string, unknown>,
  ownerPayload: Record<string, unknown> | null
): Promise<PropertyEntry> {
  const sb = getSupabaseServerConfig();
  if (!sb) throw new Error('Supabase no está configurado en el servidor.');

  const res = await fetch(`${sb.url}/rest/v1/rpc/create_property_with_owner`, {
    method: 'POST',
    headers: {
      apikey: sb.serviceKey,
      Authorization: `Bearer ${sb.serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      p_property: propertyPayload,
      p_owner: ownerPayload,
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Error creando propiedad en Supabase (${res.status}): ${detail}`);
  }

  const created = (await res.json()) as SupabasePropertyRow;
  return mapRowToEntry(created);
}

export async function updatePropertyInSupabase(
  slug: string,
  patch: Partial<{
    ref_code: string;
    sort_order: number;
    status: 'available' | 'reserved' | 'sold';
    featured: boolean;
    price_eur: number;
    is_active: boolean;
    property_type: PropertyType;
    zone: string;
    bedrooms: number;
    bathrooms: number;
    built_sqm: number;
    terrace_sqm: number;
    plot_sqm: number;
    sea_view: boolean;
    beachfront: boolean;
    has_pool: boolean;
    has_garage: boolean;
    title_es: string;
    summary_es: string;
    description_es: string;
    features_es: string[];
    title_en: string;
    summary_en: string;
    description_en: string;
    features_en: string[];
    location_address: string;
    location_lat: number;
    location_lng: number;
    cover_image: string;
    gallery: string[];
  }>
): Promise<PropertyEntry | null> {
  const sb = getSupabaseServerConfig();
  if (!sb) throw new Error('Supabase no está configurado en el servidor.');

  const res = await fetch(`${sb.url}/rest/v1/properties?slug=eq.${encodeURIComponent(slug)}`, {
    method: 'PATCH',
    headers: {
      apikey: sb.serviceKey,
      Authorization: `Bearer ${sb.serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify(patch),
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Error actualizando propiedad ${slug} en Supabase (${res.status}): ${detail}`);
  }

  const rows = (await res.json()) as SupabasePropertyRow[];
  const updated = rows[0];
  return updated ? mapRowToEntry(updated) : null;
}

export async function deletePropertyInSupabase(slug: string): Promise<boolean> {
  const sb = getSupabaseServerConfig();
  if (!sb) throw new Error('Supabase no está configurado en el servidor.');

  const res = await fetch(`${sb.url}/rest/v1/properties?slug=eq.${encodeURIComponent(slug)}`, {
    method: 'DELETE',
    headers: {
      apikey: sb.serviceKey,
      Authorization: `Bearer ${sb.serviceKey}`,
      Prefer: 'return=representation',
    },
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Error eliminando propiedad ${slug} en Supabase (${res.status}): ${detail}`);
  }

  const rows = (await res.json()) as SupabasePropertyRow[];
  return rows.length > 0;
}
