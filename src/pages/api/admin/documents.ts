import type { APIRoute } from 'astro';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../../../lib/owners-store';
import {
  createDocumentSignedUrl,
  deletePropertyDocument,
  listPropertyDocuments,
  uploadPropertyDocument,
  type DocumentCategory,
} from '../../../lib/documents-store';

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

// GET ?slug=... -> lista documentos privados de la propiedad
// GET ?downloadId=... -> genera URL firmada temporal (60s) para ver/descargar
export const GET: APIRoute = async ({ cookies, url }) => {
  if (!verifySessionToken(cookies.get(SESSION_COOKIE_NAME)?.value)) return unauthorized();

  try {
    const downloadId = (url.searchParams.get('downloadId') || '').trim();
    if (downloadId) {
      const signed = await createDocumentSignedUrl(downloadId);
      return json({ ok: true, ...signed });
    }

    const slug = (url.searchParams.get('slug') || '').trim();
    if (!slug) return json({ ok: false, error: 'Falta parámetro slug' }, 400);

    const documents = await listPropertyDocuments(slug);
    return json({ ok: true, documents });
  } catch (err) {
    return json(
      { ok: false, error: err instanceof Error ? err.message : 'Error consultando documentos' },
      500
    );
  }
};

// POST multipart/form-data: subir documento privado (escritura, nota_simple, dni, contrato, varios)
export const POST: APIRoute = async ({ cookies, request }) => {
  if (!verifySessionToken(cookies.get(SESSION_COOKIE_NAME)?.value)) return unauthorized();

  try {
    const formData = await request.formData();
    const slug = String(formData.get('slug') || '').trim();
    const category = String(formData.get('category') || 'varios').trim() as DocumentCategory;
    const notes = String(formData.get('notes') || '').trim();
    const file = formData.get('file');

    if (!slug || !(file instanceof File) || file.size === 0) {
      return json({ ok: false, error: 'Falta la propiedad o el archivo a subir.' }, 400);
    }

    if (file.size > 20 * 1024 * 1024) {
      return json({ ok: false, error: 'El archivo supera el límite de 20 MB.' }, 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const doc = await uploadPropertyDocument({
      slug,
      category,
      fileName: file.name || 'documento.pdf',
      mimeType: file.type || 'application/pdf',
      buffer,
      notes,
    });

    return json({ ok: true, document: doc }, 201);
  } catch (err) {
    return json(
      { ok: false, error: err instanceof Error ? err.message : 'Error subiendo documento' },
      500
    );
  }
};

// DELETE ?id=... -> elimina documento de BD y bucket privado
export const DELETE: APIRoute = async ({ cookies, url }) => {
  if (!verifySessionToken(cookies.get(SESSION_COOKIE_NAME)?.value)) return unauthorized();

  const id = (url.searchParams.get('id') || '').trim();
  if (!id) return json({ ok: false, error: 'Falta parámetro id' }, 400);

  try {
    const deleted = await deletePropertyDocument(id);
    return json({ ok: true, deleted }, deleted ? 200 : 404);
  } catch (err) {
    return json(
      { ok: false, error: err instanceof Error ? err.message : 'Error eliminando documento' },
      500
    );
  }
};
