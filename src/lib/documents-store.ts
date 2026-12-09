import { getSupabaseServerConfig } from './properties-store';

export type DocumentCategory = 'escritura' | 'nota_simple' | 'dni' | 'contrato' | 'varios';

export interface PropertyDocumentRow {
  id: string;
  propertyId: string;
  propertySlug: string;
  category: DocumentCategory;
  fileName: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  notes: string;
  uploadedAt: string;
}

interface RawDocRow {
  id: string;
  property_id: string;
  property_slug: string;
  category: DocumentCategory;
  file_name: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  notes: string;
  uploaded_at: string;
}

const VALID_CATEGORIES = new Set<DocumentCategory>(['escritura', 'nota_simple', 'dni', 'contrato', 'varios']);

function mapDoc(row: RawDocRow): PropertyDocumentRow {
  return {
    id: row.id,
    propertyId: row.property_id,
    propertySlug: row.property_slug,
    category: VALID_CATEGORIES.has(row.category) ? row.category : 'varios',
    fileName: row.file_name,
    storagePath: row.storage_path,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes || 0),
    notes: row.notes || '',
    uploadedAt: row.uploaded_at,
  };
}

function sanitizeFilename(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120) || 'documento.pdf';
}

export async function listPropertyDocuments(slug: string): Promise<PropertyDocumentRow[]> {
  const sb = getSupabaseServerConfig();
  if (!sb) return [];

  const res = await fetch(
    `${sb.url}/rest/v1/property_documents?property_slug=eq.${encodeURIComponent(slug)}&order=uploaded_at.desc`,
    {
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${sb.serviceKey}`,
      },
    }
  );
  if (!res.ok) {
    throw new Error(`Error listando documentos (${res.status}): ${await res.text()}`);
  }
  const rows = (await res.json()) as RawDocRow[];
  return rows.map(mapDoc);
}

export async function uploadPropertyDocument(params: {
  slug: string;
  category: DocumentCategory;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  notes?: string;
}): Promise<PropertyDocumentRow> {
  const sb = getSupabaseServerConfig();
  if (!sb) throw new Error('Supabase no está configurado en el servidor.');

  const cat: DocumentCategory = VALID_CATEGORIES.has(params.category) ? params.category : 'varios';

  // 1. Resolver property_id real para cumplir FK (ON DELETE CASCADE)
  const propRes = await fetch(
    `${sb.url}/rest/v1/properties?slug=eq.${encodeURIComponent(params.slug)}&select=id&limit=1`,
    {
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${sb.serviceKey}`,
      },
    }
  );
  if (!propRes.ok) {
    throw new Error(`Error buscando propiedad (${propRes.status}): ${await propRes.text()}`);
  }
  const propRows = (await propRes.json()) as Array<{ id: string }>;
  const propertyId = propRows[0]?.id;
  if (!propertyId) {
    throw new Error('No se encontró la propiedad en la base de datos.');
  }

  const safeName = sanitizeFilename(params.fileName);
  const storagePath = `${params.slug}/${cat}/${Date.now()}-${safeName}`;

  // 2. Subir archivo al bucket PRIVADO property-documents
  const upRes = await fetch(`${sb.url}/storage/v1/object/property-documents/${storagePath}`, {
    method: 'POST',
    headers: {
      apikey: sb.serviceKey,
      Authorization: `Bearer ${sb.serviceKey}`,
      'Content-Type': params.mimeType || 'application/octet-stream',
      'x-upsert': 'false',
    },
    body: new Uint8Array(params.buffer),
  });
  if (!upRes.ok) {
    throw new Error(`Error subiendo documento privado (${upRes.status}): ${await upRes.text()}`);
  }

  // 3. Registrar metadatos en public.property_documents (si falla, limpiar archivo en Storage)
  const insertRes = await fetch(`${sb.url}/rest/v1/property_documents`, {
    method: 'POST',
    headers: {
      apikey: sb.serviceKey,
      Authorization: `Bearer ${sb.serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      property_id: propertyId,
      property_slug: params.slug,
      category: cat,
      file_name: params.fileName.slice(0, 220),
      storage_path: storagePath,
      mime_type: params.mimeType || 'application/pdf',
      size_bytes: params.buffer.length,
      notes: (params.notes || '').trim().slice(0, 500),
    }),
  });

  if (!insertRes.ok) {
    await fetch(`${sb.url}/storage/v1/object/property-documents`, {
      method: 'DELETE',
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${sb.serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prefixes: [storagePath] }),
    }).catch(() => {});
    throw new Error(`Error guardando metadatos de documento (${insertRes.status}): ${await insertRes.text()}`);
  }

  const inserted = (await insertRes.json()) as RawDocRow[];
  const created = inserted[0];
  if (!created) throw new Error('Supabase no devolvió el documento creado.');
  return mapDoc(created);
}

export async function createDocumentSignedUrl(docId: string): Promise<{ signedUrl: string; fileName: string }> {
  const sb = getSupabaseServerConfig();
  if (!sb) throw new Error('Supabase no está configurado en el servidor.');

  const res = await fetch(
    `${sb.url}/rest/v1/property_documents?id=eq.${encodeURIComponent(docId)}&select=storage_path,file_name&limit=1`,
    {
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${sb.serviceKey}`,
      },
    }
  );
  if (!res.ok) {
    throw new Error(`Error buscando documento (${res.status}): ${await res.text()}`);
  }
  const rows = (await res.json()) as Array<{ storage_path: string; file_name: string }>;
  const doc = rows[0];
  if (!doc) throw new Error('Documento no encontrado.');

  const signRes = await fetch(
    `${sb.url}/storage/v1/object/sign/property-documents/${doc.storage_path}`,
    {
      method: 'POST',
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${sb.serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiresIn: 60 }),
    }
  );
  if (!signRes.ok) {
    throw new Error(`Error generando enlace seguro (${signRes.status}): ${await signRes.text()}`);
  }
  const signedData = (await signRes.json()) as { signedURL?: string; signedUrl?: string };
  const relative = signedData.signedURL || signedData.signedUrl || '';
  if (!relative) throw new Error('No se recibió URL firmada de Supabase.');

  const fullUrl = relative.startsWith('http')
    ? relative
    : `${sb.url}/storage/v1${relative.startsWith('/') ? relative : `/${relative}`}`;

  return { signedUrl: fullUrl, fileName: doc.file_name };
}

export async function deletePropertyDocument(docId: string): Promise<boolean> {
  const sb = getSupabaseServerConfig();
  if (!sb) throw new Error('Supabase no está configurado en el servidor.');

  const res = await fetch(
    `${sb.url}/rest/v1/property_documents?id=eq.${encodeURIComponent(docId)}`,
    {
      method: 'DELETE',
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${sb.serviceKey}`,
        Prefer: 'return=representation',
      },
    }
  );
  if (!res.ok) {
    throw new Error(`Error eliminando documento (${res.status}): ${await res.text()}`);
  }
  const deletedRows = (await res.json()) as Array<{ storage_path: string }>;
  const storagePath = deletedRows[0]?.storage_path;
  if (!storagePath) return false;

  await fetch(`${sb.url}/storage/v1/object/property-documents`, {
    method: 'DELETE',
    headers: {
      apikey: sb.serviceKey,
      Authorization: `Bearer ${sb.serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prefixes: [storagePath] }),
  }).catch(() => {});

  return true;
}
