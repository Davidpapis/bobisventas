import type { APIRoute } from 'astro';
import fs from 'node:fs';
import path from 'node:path';
import {
  SESSION_COOKIE_NAME,
  upsertOwnerRecord,
  verifySessionToken,
} from '../../../lib/owners-store';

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

// POST: Dar de alta una nueva propiedad personal + subir fotos + guardar propietario privado por separado
export const POST: APIRoute = async ({ cookies, request }) => {
  const token = cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!verifySessionToken(token)) return unauthorized();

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
    const sortOrder = Math.round(Number(formData.get('sortOrder') || 1));
    const descriptionEs = String(formData.get('descriptionEs') || '').trim();
    const summaryEs =
      String(formData.get('summaryEs') || '').trim() ||
      descriptionEs.split('\n')[0]?.slice(0, 220) ||
      `${titleEs} en ${zone}, Marbella.`;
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
    if (fs.existsSync(path.join(PROPS_DIR, `${slug}.json`))) {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    }

    // Guardar fotos subidas en public/images/properties/<slug>/
    const uploadedFiles = formData.getAll('photos');
    const gallery: string[] = [];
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
      terraceSqm: 0,
      plotSqm: 0,
      seaView,
      beachfront,
      hasPool,
      hasGarage,
      orientation: '',
      energyRating: '',
      location: {
        address: `${zone}, Marbella, Málaga`,
        latitude: 36.50798,
        longitude: -4.89563,
      },
      contentEs: {
        title: titleEs.slice(0, 140),
        summary: summaryEs.slice(0, 255),
        description: descriptionEs || summaryEs,
        features,
      },
      contentEn: {
        title: titleEn.slice(0, 140),
        summary: summaryEs.slice(0, 255),
        description: descriptionEs || summaryEs,
        features,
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

    // Guardar datos privados del propietario POR SEPARADO (nunca en el JSON público)
    const ownerName = String(formData.get('ownerName') || '').trim();
    const ownerPhone = String(formData.get('ownerPhone') || '').trim();
    const ownerEmail = String(formData.get('ownerEmail') || '').trim();
    const commission = String(formData.get('commission') || '').trim();
    const keysLocation = String(formData.get('keysLocation') || '').trim();
    const privateNote = String(formData.get('privateNote') || '').trim();
    const privateAlbumUrl = String(formData.get('privateAlbumUrl') || '').trim();

    if (ownerName || ownerPhone || ownerEmail || commission || keysLocation || privateNote || privateAlbumUrl) {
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
      });
    }

    return new Response(
      JSON.stringify({
        ok: true,
        slug,
        refCode,
        photosSaved: gallery.length,
        href: `/propiedades/${slug}`,
      }),
      { status: 201, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Error al dar de alta la propiedad',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

// PATCH: Actualizar orden de aparición (sortOrder), estado comercial o visibilidad de una o varias propiedades
export const PATCH: APIRoute = async ({ cookies, request }) => {
  const token = cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!verifySessionToken(token)) return unauthorized();

  try {
    const body = (await request.json()) as {
      updates?: Array<{
        slug: string;
        sortOrder?: number;
        status?: 'available' | 'reserved' | 'sold';
        isActive?: boolean;
        featured?: boolean;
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
      fs.writeFileSync(filePath, JSON.stringify(current, null, 2) + '\n', 'utf8');
      updatedCount++;
    }

    return new Response(JSON.stringify({ ok: true, updatedCount }), {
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
