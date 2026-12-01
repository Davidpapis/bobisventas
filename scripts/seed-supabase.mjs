#!/usr/bin/env node
/**
 * Migra las propiedades locales (src/content/properties/*.json) y los registros
 * privados de propietarios (private-data/owners-db.json) a Supabase de forma idempotente.
 * Uso: node scripts/seed-supabase.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

function loadEnvLocal() {
  const envPath = path.resolve('.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const idx = trimmed.indexOf('=');
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvLocal();

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local');
  process.exit(1);
}

const HEADERS = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
  'Content-Type': 'application/json',
  Prefer: 'resolution=merge-duplicates,return=representation',
};

async function main() {
  const propsDir = path.resolve('src/content/properties');
  const files = fs.readdirSync(propsDir).filter((f) => f.endsWith('.json'));

  const propertyRows = files.map((file) => {
    const raw = JSON.parse(fs.readFileSync(path.join(propsDir, file), 'utf8'));
    return {
      slug: raw.slug,
      ref_code: raw.refCode,
      source: raw.source || 'personal',
      sort_order: Number.isFinite(raw.sortOrder) ? raw.sortOrder : 100,
      is_active: raw.isActive !== false,
      featured: Boolean(raw.featured),
      status: raw.status || 'available',
      price_eur: Number(raw.priceEur || 0),
      property_type: raw.propertyType || 'apartment',
      zone: raw.zone || 'Marbella Centro',
      bedrooms: Number(raw.bedrooms ?? 2),
      bathrooms: Number(raw.bathrooms ?? 2),
      built_sqm: Number(raw.builtSqm ?? 0),
      terrace_sqm: Number(raw.terraceSqm ?? 0),
      plot_sqm: Number(raw.plotSqm ?? 0),
      sea_view: Boolean(raw.seaView),
      beachfront: Boolean(raw.beachfront),
      has_pool: Boolean(raw.hasPool),
      has_garage: Boolean(raw.hasGarage),
      orientation: raw.orientation || '',
      energy_rating: raw.energyRating || '',
      location_address: raw.location?.address || 'Marbella, Málaga',
      location_lat: Number(raw.location?.latitude ?? 36.5099),
      location_lng: Number(raw.location?.longitude ?? -4.8862),
      title_es: raw.contentEs?.title || raw.slug,
      summary_es: raw.contentEs?.summary || '',
      description_es: raw.contentEs?.description || '',
      features_es: Array.isArray(raw.contentEs?.features) ? raw.contentEs.features : [],
      title_en: raw.contentEn?.title || raw.contentEs?.title || raw.slug,
      summary_en: raw.contentEn?.summary || '',
      description_en: raw.contentEn?.description || '',
      features_en: Array.isArray(raw.contentEn?.features) ? raw.contentEn.features : [],
      cover_image: raw.coverImage || '',
      gallery: Array.isArray(raw.gallery) ? raw.gallery : [],
      legacy_wp_url: raw.legacyWpUrl || '',
    };
  });

  console.log(`📤 Subiendo ${propertyRows.length} propiedades a Supabase...`);
  const propRes = await fetch(`${SUPABASE_URL}/rest/v1/properties?on_conflict=slug`, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify(propertyRows),
  });

  if (!propRes.ok) {
    console.error('❌ Error subiendo propiedades:', propRes.status, await propRes.text());
    process.exit(1);
  }

  const insertedProps = await propRes.json();
  const slugToId = new Map(insertedProps.map((p) => [p.slug, p.id]));
  console.log(`✅ ${insertedProps.length} propiedades sincronizadas en public.properties.`);

  // Ahora migrar los propietarios privados de private-data/owners-db.json
  const ownersPath = path.resolve('private-data/owners-db.json');
  if (!fs.existsSync(ownersPath)) {
    console.log('ℹ️ No existe private-data/owners-db.json; omitiendo propietarios.');
    return;
  }

  const ownersJson = JSON.parse(fs.readFileSync(ownersPath, 'utf8'));
  const rawRecords = ownersJson.records || ownersJson || {};
  const ownerList = Array.isArray(rawRecords) ? rawRecords : Object.values(rawRecords);

  const ownerRows = ownerList
    .filter((o) => o && typeof o.propertySlug === 'string' && o.propertySlug.trim().length >= 2)
    .map((o) => ({
      property_id: slugToId.get(o.propertySlug) || null,
      property_slug: o.propertySlug.trim(),
      ref_code: (o.refCode || 'REF').trim().slice(0, 40),
      property_title: o.propertyTitle || '',
      owner_name: o.ownerName || '',
      owner_phone: o.ownerPhone || '',
      owner_email: o.ownerEmail || '',
      owner_address: o.ownerAddress || '',
      commission: o.commission || '',
      keys_location: o.keysLocation || '',
      private_note: o.privateNote || '',
      private_album_url: o.privateAlbumUrl || '',
    }));

  if (ownerRows.length === 0) {
    console.log('ℹ️ No hay registros de propietarios que migrar.');
    return;
  }

  console.log(`📤 Subiendo ${ownerRows.length} fichas privadas de propietarios a Supabase...`);
  const ownerRes = await fetch(`${SUPABASE_URL}/rest/v1/property_owners?on_conflict=property_slug`, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify(ownerRows),
  });

  if (!ownerRes.ok) {
    console.error('❌ Error subiendo propietarios:', ownerRes.status, await ownerRes.text());
    process.exit(1);
  }

  const insertedOwners = await ownerRes.json();
  const linkedCount = insertedOwners.filter((o) => o.property_id).length;
  console.log(`✅ ${insertedOwners.length} fichas privadas sincronizadas (${linkedCount} enlazadas por FK a public.properties).`);
}

main().catch((err) => {
  console.error('❌ Error inesperado:', err);
  process.exit(1);
});
