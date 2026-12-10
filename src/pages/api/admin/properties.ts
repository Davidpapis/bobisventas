import type { APIRoute } from 'astro';
import fs from 'node:fs';
import path from 'node:path';
import {
  SESSION_COOKIE_NAME,
  getOwnerRecord,
  upsertOwnerRecord,
  verifySessionToken,
} from '../../../lib/owners-store';
import {
  createPropertyWithOwnerInSupabase,
  deletePropertyInSupabase,
  getPropertyBySlug,
  isSupabasePropertiesEnabled,
  removePropertyPhotosFromSupabase,
  updatePropertyInSupabase,
  uploadPropertyPhotoToSupabase,
} from '../../../lib/properties-store';
import { translateFeaturesEsToEn } from '../../../lib/property-extras';
import { formatPrivateAddress, geocodeApproximateAddress } from '../../../lib/geo-privacy';

export const prerender = false;

const PROPS_DIR = path.resolve('src/content/properties');
const IMG_ROOT = path.resolve('public/images/properties');

function unauthorized() {
  return new Response(JSON.stringify({ ok: false, error: 'Acceso no autorizado' }), {
    status: 401,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

// POST: Dar de alta una nueva propiedad personal + subir fotos + guardar propietario privado atómicamente
export const POST: APIRoute = async ({ cookies, request }) => {
  const token = cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!verifySessionToken(token)) return unauthorized();

  const uploadedStoragePaths: string[] = [];

  try {
    const formData = await request.formData();

    const refCode = String(formData.get('refCode') || '').trim().toUpperCase();
    const titleEs = String(formData.get('titleEs') || '').trim();
    const titleEn = String(formData.get('titleEn') || '').trim() || titleEs;
    const zone = String(formData.get('zone') || 'Marbella Centro').trim();
    const propertyType = String(formData.get('propertyType') || 'apartment').trim();
    const priceEur = Math.max(0, Math.round(Number(formData.get('priceEur') || 0)));
    const bedrooms = Math.max(0, Math.min(15, Math.round(Number(formData.get('bedrooms') || 2))));
    const bathrooms = Math.max(0, Math.min(15, Number(formData.get('bathrooms') || 2)));
    const builtSqm = Math.max(0, Math.round(Number(formData.get('builtSqm') || 0)));
    const terraceSqm = Math.max(0, Math.round(Number(formData.get('terraceSqm') || 0)));
    const sortOrder = Math.round(Number(formData.get('sortOrder') || 1));
    const descriptionEs = String(formData.get('descriptionEs') || '').trim();
    const descriptionEn = String(formData.get('descriptionEn') || '').trim();
    const summaryEs =
      String(formData.get('summaryEs') || '').trim() ||
      descriptionEs.split('\n')[0]?.slice(0, 220) ||
      `${titleEs} en ${zone}, Marbella.`;
    const summaryEn =
      String(formData.get('summaryEn') || '').trim() ||
      descriptionEn.split('\n')[0]?.slice(0, 220) ||
      summaryEs;
    const featuresRaw = String(formData.get('features') || '').trim();
    const features = featuresRaw
      ? featuresRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const beachfront = formData.get('beachfront') === 'true';
    const seaView = formData.get('seaView') === 'true' || beachfront;
    const hasPool = formData.get('hasPool') === 'true';
    const hasGarage = formData.get('hasGarage') === 'true';
    const featured = formData.get('featured') !== 'false';

    if (!refCode || refCode.length < 2 || !titleEs || titleEs.length < 5) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Referencia (mín. 2 car.) y Título (mín. 5 car.) son obligatorios.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    let slug = slugify(`${refCode}-${titleEs}`);
    if (!slug) slug = slugify(refCode) || `prop-${Date.now()}`;

    const ownerName = String(formData.get('ownerName') || '').trim();
    const ownerPhone = String(formData.get('ownerPhone') || '').trim();
    const ownerEmail = String(formData.get('ownerEmail') || '').trim();
    const propertyStreet = String(formData.get('propertyStreet') || '').trim();
    const propertyBlock = String(formData.get('propertyBlock') || '').trim();
    const propertyNumber = String(formData.get('propertyNumber') || '').trim();
    const propertyPostalCode = String(formData.get('propertyPostalCode') || '').trim();
    const ownerAddress = formatPrivateAddress({
      street: propertyStreet,
      block: propertyBlock,
      number: propertyNumber,
      postalCode: propertyPostalCode,
    });
    const commission = String(formData.get('commission') || '').trim();
    const keysLocation = String(formData.get('keysLocation') || '').trim();
    const privateNote = String(formData.get('privateNote') || '').trim();
    const privateAlbumUrl = String(formData.get('privateAlbumUrl') || '').trim();

    const hasOwnerData = Boolean(
      ownerName || ownerPhone || ownerEmail || ownerAddress || commission || keysLocation || privateNote || privateAlbumUrl
    );

    const approxCoords = await geocodeApproximateAddress({
      street: propertyStreet,
      number: propertyNumber,
      postalCode: propertyPostalCode,
      zone,
      seed: slug,
    });
    const locationLat = approxCoords?.lat ?? 36.5099;
    const locationLng = approxCoords?.lng ?? -4.8862;

    const uploadedFiles = formData.getAll('photos');
    const gallery: string[] = [];

    if (isSupabasePropertiesEnabled()) {
      // Evitar colisión de slug en Supabase
      const existing = await getPropertyBySlug(slug);
      if (existing) {
        slug = `${slug}-${Date.now().toString().slice(-4)}`;
      }

      // 1. Subir fotos al bucket property-images de Supabase Storage
      let imgIdx = 1;
      for (const item of uploadedFiles) {
        if (item instanceof File && item.size > 0) {
          const lowerName = item.name.toLowerCase();
          const isPng = lowerName.endsWith('.png') || item.type === 'image/png';
          const isWebp = lowerName.endsWith('.webp') || item.type === 'image/webp';
          const ext = isPng ? '.png' : isWebp ? '.webp' : '.jpg';
          const contentType = isPng ? 'image/png' : isWebp ? 'image/webp' : 'image/jpeg';
          const filename = `${String(imgIdx).padStart(2, '0')}${ext}`;
          const buf = Buffer.from(await item.arrayBuffer());
          const uploaded = await uploadPropertyPhotoToSupabase(slug, filename, buf, contentType);
          uploadedStoragePaths.push(uploaded.storagePath);
          gallery.push(uploaded.publicUrl);
          imgIdx++;
        }
      }

      // 2. Transacción atómica en PostgreSQL: crea propiedad + propietario (con FK) en una sola RPC
      await createPropertyWithOwnerInSupabase(
        {
          slug,
          ref_code: refCode,
          source: 'personal',
          sort_order: sortOrder,
          is_active: true,
          featured,
          status: 'available',
          price_eur: priceEur,
          property_type: propertyType,
          zone,
          bedrooms,
          bathrooms,
          built_sqm: builtSqm,
          terrace_sqm: terraceSqm,
          plot_sqm: 0,
          sea_view: seaView,
          beachfront,
          has_pool: hasPool,
          has_garage: hasGarage,
          orientation: '',
          energy_rating: '',
          location_address: `${zone}, Marbella, Málaga`,
          location_lat: locationLat,
          location_lng: locationLng,
          title_es: titleEs.slice(0, 140),
          summary_es: summaryEs.slice(0, 255),
          description_es: descriptionEs || summaryEs,
          features_es: features,
          title_en: titleEn.slice(0, 140),
          summary_en: summaryEn.slice(0, 255),
          description_en: descriptionEn || descriptionEs || summaryEs,
          features_en: translateFeaturesEsToEn(features),
          cover_image: gallery[0] || '',
          gallery,
          legacy_wp_url: '',
        },
        hasOwnerData
          ? {
              owner_name: ownerName,
              owner_phone: ownerPhone,
              owner_email: ownerEmail,
              owner_address: ownerAddress,
              commission,
              keys_location: keysLocation,
              private_note: privateNote,
              private_album_url: privateAlbumUrl,
            }
          : null
      );

      return new Response(
        JSON.stringify({
          ok: true,
          storage: 'supabase',
          slug,
          refCode,
          photosSaved: gallery.length,
          href: `/propiedades/${slug}`,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
      );
    }

    // Fallback local si no hay variables de Supabase configuradas
    if (fs.existsSync(path.join(PROPS_DIR, `${slug}.json`))) {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    }

    const propImgDir = path.join(IMG_ROOT, slug);
    let imgIdx = 1;
    for (const item of uploadedFiles) {
      if (item instanceof File && item.size > 0) {
        const ext = item.name.toLowerCase().endsWith('.png')
          ? '.png'
          : item.name.toLowerCase().endsWith('.webp')
            ? '.webp'
            : '.jpg';
        const filename = `${String(imgIdx).padStart(2, '0')}${ext}`;
        fs.mkdirSync(propImgDir, { recursive: true });
        const buf = Buffer.from(await item.arrayBuffer());
        fs.writeFileSync(path.join(propImgDir, filename), buf);
        gallery.push(`/images/properties/${slug}/${filename}`);
        imgIdx++;
      }
    }

    const publicRecord = {
      slug,
      refCode,
      source: 'personal',
      sortOrder,
      isActive: true,
      featured,
      status: 'available',
      priceEur,
      propertyType,
      zone,
      bedrooms,
      bathrooms,
      builtSqm,
      terraceSqm,
      plotSqm: 0,
      seaView,
      beachfront,
      hasPool,
      hasGarage,
      orientation: '',
      energyRating: '',
      location: {
        address: `${zone}, Marbella, Málaga`,
        latitude: locationLat,
        longitude: locationLng,
      },
      contentEs: {
        title: titleEs.slice(0, 140),
        summary: summaryEs.slice(0, 255),
        description: descriptionEs || summaryEs,
        features,
      },
      contentEn: {
        title: titleEn.slice(0, 140),
        summary: summaryEn.slice(0, 255),
        description: descriptionEn || descriptionEs || summaryEs,
        features: translateFeaturesEsToEn(features),
      },
      coverImage: gallery[0] || '',
      gallery,
      legacyWpUrl: '',
    };

    fs.mkdirSync(PROPS_DIR, { recursive: true });
    fs.writeFileSync(
      path.join(PROPS_DIR, `${slug}.json`),
      JSON.stringify(publicRecord, null, 2) + '\n',
      'utf8'
    );

    if (hasOwnerData) {
      await upsertOwnerRecord({
        propertySlug: slug,
        refCode,
        propertyTitle: titleEs.slice(0, 140),
        ownerName,
        ownerPhone,
        ownerEmail,
        ownerAddress: '',
        commission,
        keysLocation,
        privateNote,
        privateAlbumUrl,
        communityFeeEur: null,
        ibiEur: null,
        garbageFeeEur: null,
        isExclusive: false,
        acquisitionDate: '',
        soldAt: '',
      });
    }

    return new Response(
      JSON.stringify({
        ok: true,
        storage: 'local',
        slug,
        refCode,
        photosSaved: gallery.length,
        href: `/propiedades/${slug}`,
      }),
      { status: 201, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    // Limpieza de fotos subidas si falló el guardado en BD (evitar archivos huérfanos)
    if (uploadedStoragePaths.length > 0) {
      await removePropertyPhotosFromSupabase(uploadedStoragePaths);
    }
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Error al dar de alta la propiedad',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

// PATCH: Actualizar orden de aparición (sortOrder), estado comercial, precio o visibilidad
export const PATCH: APIRoute = async ({ cookies, request }) => {
  const token = cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!verifySessionToken(token)) return unauthorized();

  try {
    const body = (await request.json()) as {
      updates?: Array<{
        slug: string;
        refCode?: string;
        sortOrder?: number;
        status?: 'available' | 'reserved' | 'sold';
        isActive?: boolean;
        featured?: boolean;
        priceEur?: number;
        propertyType?: 'apartment' | 'studio' | 'penthouse' | 'duplex' | 'villa' | 'townhouse' | 'commercial';
        zone?: string;
        bedrooms?: number;
        bathrooms?: number;
        builtSqm?: number;
        terraceSqm?: number;
        plotSqm?: number;
        seaView?: boolean;
        beachfront?: boolean;
        hasPool?: boolean;
        hasGarage?: boolean;
        titleEs?: string;
        summaryEs?: string;
        descriptionEs?: string;
        titleEn?: string;
        summaryEn?: string;
        descriptionEn?: string;
        featuresEs?: string[];
      }>;
    };

    const updates = Array.isArray(body.updates) ? body.updates : [];
    if (updates.length === 0) {
      return new Response(JSON.stringify({ ok: false, error: 'Sin cambios que guardar' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    let updatedCount = 0;

    if (isSupabasePropertiesEnabled()) {
      const validUpdates = updates
        .map((u) => {
          const patch: Parameters<typeof updatePropertyInSupabase>[1] = {};
          if (typeof u.refCode === 'string' && u.refCode.trim().length >= 2) {
            patch.ref_code = u.refCode.trim().toUpperCase().slice(0, 40);
          }
          if (typeof u.sortOrder === 'number' && Number.isFinite(u.sortOrder)) {
            patch.sort_order = Math.round(u.sortOrder);
          }
          if (u.status && ['available', 'reserved', 'sold'].includes(u.status)) {
            patch.status = u.status;
          }
          if (typeof u.isActive === 'boolean') {
            patch.is_active = u.isActive;
          }
          if (typeof u.featured === 'boolean') {
            patch.featured = u.featured;
          }
          if (typeof u.priceEur === 'number' && Number.isFinite(u.priceEur) && u.priceEur >= 0) {
            patch.price_eur = Math.round(u.priceEur);
          }
          if (
            u.propertyType &&
            ['apartment', 'studio', 'penthouse', 'duplex', 'villa', 'townhouse', 'commercial'].includes(
              u.propertyType
            )
          ) {
            patch.property_type = u.propertyType;
          }
          if (typeof u.zone === 'string' && u.zone.trim().length >= 2) {
            patch.zone = u.zone.trim();
          }
          if (typeof u.bedrooms === 'number' && Number.isFinite(u.bedrooms)) {
            patch.bedrooms = Math.max(0, Math.min(15, Math.round(u.bedrooms)));
          }
          if (typeof u.bathrooms === 'number' && Number.isFinite(u.bathrooms)) {
            patch.bathrooms = Math.max(0, Math.min(15, u.bathrooms));
          }
          if (typeof u.builtSqm === 'number' && Number.isFinite(u.builtSqm)) {
            patch.built_sqm = Math.max(0, Math.round(u.builtSqm));
          }
          if (typeof u.terraceSqm === 'number' && Number.isFinite(u.terraceSqm)) {
            patch.terrace_sqm = Math.max(0, Math.round(u.terraceSqm));
          }
          if (typeof u.plotSqm === 'number' && Number.isFinite(u.plotSqm)) {
            patch.plot_sqm = Math.max(0, Math.round(u.plotSqm));
          }
          if (typeof u.seaView === 'boolean') patch.sea_view = u.seaView;
          if (typeof u.beachfront === 'boolean') patch.beachfront = u.beachfront;
          if (typeof u.hasPool === 'boolean') patch.has_pool = u.hasPool;
          if (typeof u.hasGarage === 'boolean') patch.has_garage = u.hasGarage;
          if (typeof u.titleEs === 'string' && u.titleEs.trim().length >= 5) {
            patch.title_es = u.titleEs.trim().slice(0, 140);
          }
          if (typeof u.summaryEs === 'string') patch.summary_es = u.summaryEs.trim().slice(0, 260);
          if (typeof u.descriptionEs === 'string') patch.description_es = u.descriptionEs.trim();
          if (typeof u.titleEn === 'string' && u.titleEn.trim().length >= 5) {
            patch.title_en = u.titleEn.trim().slice(0, 140);
          }
          if (typeof u.summaryEn === 'string') patch.summary_en = u.summaryEn.trim().slice(0, 260);
          if (typeof u.descriptionEn === 'string') patch.description_en = u.descriptionEn.trim();
          if (Array.isArray(u.featuresEs)) {
            const cleanFeatures = u.featuresEs.map((f) => String(f).trim()).filter(Boolean);
            patch.features_es = cleanFeatures;
            patch.features_en = translateFeaturesEsToEn(cleanFeatures);
          }

          return { slug: u.slug, patch };
        })
        .filter((item) => Object.keys(item.patch).length > 0);

      // Ejecutar en lotes paralelos de 10 para evitar timeouts en serverless
      const BATCH_SIZE = 10;
      for (let i = 0; i < validUpdates.length; i += BATCH_SIZE) {
        const batch = validUpdates.slice(i, i + BATCH_SIZE);
        const results = await Promise.all(
          batch.map((item) => updatePropertyInSupabase(item.slug, item.patch))
        );
        updatedCount += results.filter(Boolean).length;

        // Registrar fecha de venta en el expediente cuando se marca como vendida
        const todayIso = new Date().toISOString().slice(0, 10);
        for (let idx = 0; idx < batch.length; idx++) {
          const item = batch[idx];
          const updatedProp = results[idx];
          if (!item || item.patch.status !== 'sold') continue;
          try {
            const existingOwner = await getOwnerRecord(item.slug);
            if (!existingOwner || !existingOwner.soldAt) {
              await upsertOwnerRecord({
                propertySlug: item.slug,
                refCode: existingOwner?.refCode || updatedProp?.data.refCode || 'REF',
                propertyTitle: existingOwner?.propertyTitle || updatedProp?.data.contentEs.title || '',
                ownerName: existingOwner?.ownerName || '',
                ownerPhone: existingOwner?.ownerPhone || '',
                ownerEmail: existingOwner?.ownerEmail || '',
                ownerAddress: existingOwner?.ownerAddress || '',
                commission: existingOwner?.commission || '',
                keysLocation: existingOwner?.keysLocation || '',
                privateNote: existingOwner?.privateNote || '',
                privateAlbumUrl: existingOwner?.privateAlbumUrl || '',
                communityFeeEur: existingOwner?.communityFeeEur ?? null,
                ibiEur: existingOwner?.ibiEur ?? null,
                garbageFeeEur: existingOwner?.garbageFeeEur ?? null,
                isExclusive: existingOwner?.isExclusive ?? false,
                acquisitionDate: existingOwner?.acquisitionDate || '',
                soldAt: todayIso,
              });
            }
          } catch (err) {
            console.warn('[properties PATCH] No se pudo guardar fecha soldAt:', err);
          }
        }
      }

      return new Response(JSON.stringify({ ok: true, storage: 'supabase', updatedCount }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }

    for (const u of updates) {
      const safeSlug = path.basename(u.slug);
      const filePath = path.join(PROPS_DIR, `${safeSlug}.json`);
      if (!fs.existsSync(filePath)) continue;

      const current = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
      if (typeof u.sortOrder === 'number' && Number.isFinite(u.sortOrder)) {
        current.sortOrder = Math.round(u.sortOrder);
      }
      if (u.status && ['available', 'reserved', 'sold'].includes(u.status)) {
        current.status = u.status;
      }
      if (typeof u.isActive === 'boolean') {
        current.isActive = u.isActive;
      }
      if (typeof u.featured === 'boolean') {
        current.featured = u.featured;
      }
      if (typeof u.priceEur === 'number' && Number.isFinite(u.priceEur) && u.priceEur >= 0) {
        current.priceEur = Math.round(u.priceEur);
      }
      fs.writeFileSync(filePath, JSON.stringify(current, null, 2) + '\n', 'utf8');
      updatedCount++;
    }

    return new Response(JSON.stringify({ ok: true, storage: 'local', updatedCount }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Error al actualizar orden',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

// DELETE: Eliminar propiedad (en Supabase aplica ON DELETE CASCADE sobre property_owners)
export const DELETE: APIRoute = async ({ cookies, url }) => {
  const token = cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!verifySessionToken(token)) return unauthorized();

  const slug = (url.searchParams.get('slug') || '').trim();
  if (!slug) {
    return new Response(JSON.stringify({ ok: false, error: 'Falta parámetro slug' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    if (isSupabasePropertiesEnabled()) {
      const deleted = await deletePropertyInSupabase(slug);
      return new Response(JSON.stringify({ ok: true, deleted }), {
        status: deleted ? 200 : 404,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }

    const safeSlug = path.basename(slug);
    const filePath = path.join(PROPS_DIR, `${safeSlug}.json`);
    if (!fs.existsSync(filePath)) {
      return new Response(JSON.stringify({ ok: false, error: 'Propiedad no encontrada' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    fs.unlinkSync(filePath);
    return new Response(JSON.stringify({ ok: true, deleted: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Error al eliminar la propiedad',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
