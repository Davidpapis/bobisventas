import type { APIRoute } from 'astro';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../../../lib/owners-store';
import {
  extractSupabaseImagePath,
  getPropertyBySlugForAdmin,
  isSupabasePropertiesEnabled,
  removePropertyPhotosFromSupabase,
  updatePropertyInSupabase,
  uploadPropertyPhotoToSupabase,
} from '../../../lib/properties-store';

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

// POST: Subir una o varias fotos optimizadas a una propiedad existente
export const POST: APIRoute = async ({ cookies, request }) => {
  if (!verifySessionToken(cookies.get(SESSION_COOKIE_NAME)?.value)) return unauthorized();
  if (!isSupabasePropertiesEnabled()) {
    return json({ ok: false, error: 'Supabase no está configurado en el servidor.' }, 500);
  }

  const uploadedPaths: string[] = [];
  try {
    const formData = await request.formData();
    const slug = String(formData.get('slug') || '').trim();
    if (!slug) return json({ ok: false, error: 'Falta slug de propiedad' }, 400);

    const prop = await getPropertyBySlugForAdmin(slug);
    if (!prop) return json({ ok: false, error: 'Propiedad no encontrada' }, 404);

    const files = formData.getAll('photos').filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length === 0) return json({ ok: false, error: 'No se recibieron imágenes' }, 400);

    const newUrls: string[] = [];
    const stamp = Date.now();
    let idx = 1;
    for (const file of files) {
      const lower = file.name.toLowerCase();
      const isWebp = lower.endsWith('.webp') || file.type === 'image/webp';
      const isPng = lower.endsWith('.png') || file.type === 'image/png';
      const ext = isWebp ? '.webp' : isPng ? '.png' : '.jpg';
      const contentType = isWebp ? 'image/webp' : isPng ? 'image/png' : 'image/jpeg';
      const filename = `${stamp}-${String(idx).padStart(2, '0')}${ext}`;
      const buf = Buffer.from(await file.arrayBuffer());
      const uploaded = await uploadPropertyPhotoToSupabase(slug, filename, buf, contentType);
      uploadedPaths.push(uploaded.storagePath);
      newUrls.push(uploaded.publicUrl);
      idx++;
    }

    const updatedGallery = [...prop.data.gallery, ...newUrls];
    const coverImage = prop.data.coverImage || updatedGallery[0] || '';

    await updatePropertyInSupabase(slug, {
      gallery: updatedGallery,
      cover_image: coverImage,
    });

    return json({ ok: true, gallery: updatedGallery, coverImage, added: newUrls.length }, 201);
  } catch (err) {
    if (uploadedPaths.length > 0) {
      await removePropertyPhotosFromSupabase(uploadedPaths);
    }
    return json(
      { ok: false, error: err instanceof Error ? err.message : 'Error subiendo fotos' },
      500
    );
  }
};

// PUT: Guardar el nuevo orden de la galería (la primera foto pasa a ser la portada)
export const PUT: APIRoute = async ({ cookies, request }) => {
  if (!verifySessionToken(cookies.get(SESSION_COOKIE_NAME)?.value)) return unauthorized();
  if (!isSupabasePropertiesEnabled()) {
    return json({ ok: false, error: 'Supabase no está configurado en el servidor.' }, 500);
  }

  try {
    const body = (await request.json()) as { slug?: string; gallery?: string[] };
    const slug = (body.slug || '').trim();
    const gallery = Array.isArray(body.gallery)
      ? body.gallery.map((u) => String(u).trim()).filter(Boolean)
      : [];

    if (!slug) return json({ ok: false, error: 'Falta slug de propiedad' }, 400);

    const coverImage = gallery[0] || '';
    const updated = await updatePropertyInSupabase(slug, {
      gallery,
      cover_image: coverImage,
    });
    if (!updated) return json({ ok: false, error: 'Propiedad no encontrada' }, 404);

    return json({ ok: true, gallery, coverImage });
  } catch (err) {
    return json(
      { ok: false, error: err instanceof Error ? err.message : 'Error guardando orden de fotos' },
      500
    );
  }
};

// DELETE: Quitar una foto de la galería y eliminarla de Supabase Storage si está allí alojada
export const DELETE: APIRoute = async ({ cookies, request }) => {
  if (!verifySessionToken(cookies.get(SESSION_COOKIE_NAME)?.value)) return unauthorized();
  if (!isSupabasePropertiesEnabled()) {
    return json({ ok: false, error: 'Supabase no está configurado en el servidor.' }, 500);
  }

  try {
    const body = (await request.json()) as { slug?: string; photoUrl?: string };
    const slug = (body.slug || '').trim();
    const photoUrl = (body.photoUrl || '').trim();
    if (!slug || !photoUrl) {
      return json({ ok: false, error: 'Faltan slug y photoUrl' }, 400);
    }

    const prop = await getPropertyBySlugForAdmin(slug);
    if (!prop) return json({ ok: false, error: 'Propiedad no encontrada' }, 404);

    const updatedGallery = prop.data.gallery.filter((u) => u !== photoUrl);
    const coverImage =
      prop.data.coverImage === photoUrl ? updatedGallery[0] || '' : prop.data.coverImage || updatedGallery[0] || '';

    await updatePropertyInSupabase(slug, {
      gallery: updatedGallery,
      cover_image: coverImage,
    });

    const storagePath = extractSupabaseImagePath(photoUrl);
    if (storagePath) {
      await removePropertyPhotosFromSupabase([storagePath]);
    }

    return json({ ok: true, gallery: updatedGallery, coverImage });
  } catch (err) {
    return json(
      { ok: false, error: err instanceof Error ? err.message : 'Error eliminando foto' },
      500
    );
  }
};
