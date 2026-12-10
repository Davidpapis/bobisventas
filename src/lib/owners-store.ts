import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'astro/zod';

export const SESSION_COOKIE_NAME = 'bobis_owner_session';
export const MFA_PENDING_COOKIE_NAME = 'bobis_mfa_pending';
const PRIVATE_DIR = path.resolve('private-data');
const DB_FILE = path.join(PRIVATE_DIR, 'owners-db.json');
const SEED_FILE = path.join(PRIVATE_DIR, 'owners-seed.json');

export const OwnerRecordSchema = z.object({
  propertySlug: z.string().min(2).max(160),
  refCode: z.string().min(1).max(40),
  propertyTitle: z.string().max(200).optional().default(''),
  ownerName: z.string().max(160).optional().default(''),
  ownerPhone: z.string().max(120).optional().default(''),
  ownerEmail: z.string().max(160).optional().default(''),
  ownerAddress: z.string().max(240).optional().default(''),
  commission: z.string().max(80).optional().default(''),
  keysLocation: z.string().max(120).optional().default(''),
  privateNote: z.string().max(4000).optional().default(''),
  privateAlbumUrl: z.string().max(500).optional().default(''),
  communityFeeEur: z.number().min(0).nullable().optional().default(null),
  ibiEur: z.number().min(0).nullable().optional().default(null),
  garbageFeeEur: z.number().min(0).nullable().optional().default(null),
  isExclusive: z.boolean().optional().default(false),
  acquisitionDate: z.string().max(20).optional().default(''),
  soldAt: z.string().max(20).optional().default(''),
  updatedAt: z.string().optional(),
});

export type OwnerRecord = z.infer<typeof OwnerRecordSchema>;

export interface StandaloneOwner {
  wpOwnerId: string;
  name: string;
  notes: string;
}

interface LocalDbShape {
  updatedAt: string;
  records: Record<string, OwnerRecord>;
  standaloneOwners: StandaloneOwner[];
}

function getAccessPin(): string {
  return (process.env.OWNERS_ACCESS_PIN || import.meta.env.OWNERS_ACCESS_PIN || 'bobis2026').trim();
}

function getSessionSecret(): string {
  const base = process.env.OWNERS_SESSION_SECRET || import.meta.env.OWNERS_SESSION_SECRET || getAccessPin();
  return crypto.createHash('sha256').update(`bobis-marbella-session::${base}`).digest('hex');
}

export function verifyPassword(input: string): boolean {
  const expected = getAccessPin();
  const a = Buffer.from(input.trim(), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface MfaPendingPayload {
  accessToken: string;
  email: string;
  factorId: string;
  challengeId: string;
  mode: 'enroll' | 'verify';
  exp: number;
}

export function createSessionToken(email = ''): string {
  const expiresAt = Date.now() + 1000 * 60 * 60 * 2; // 2 horas máximo
  const payload = Buffer.from(
    JSON.stringify({ exp: expiresAt, email: email.trim().toLowerCase() }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function getSessionUser(token: string | undefined): { email: string; expiresAt: number } | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('hex');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    // Compatibilidad con formato antiguo numérico y nuevo formato JSON base64url
    if (/^\d+$/.test(payload)) {
      const exp = Number(payload);
      if (!Number.isFinite(exp) || Date.now() > exp) return null;
      return { email: '', expiresAt: exp };
    }
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      exp?: number;
      email?: string;
    };
    if (!decoded.exp || !Number.isFinite(decoded.exp) || Date.now() > decoded.exp) return null;
    return { email: String(decoded.email || ''), expiresAt: decoded.exp };
  } catch {
    return null;
  }
}

export function verifySessionToken(token: string | undefined): boolean {
  return Boolean(getSessionUser(token));
}

function getMfaCipherKey(): Buffer {
  return crypto.createHash('sha256').update(`mfa-pending::${getSessionSecret()}`).digest();
}

export function encryptMfaPending(data: MfaPendingPayload): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getMfaCipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptMfaPending(token: string | undefined): MfaPendingPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [ivB64, tagB64, dataB64] = parts;
  if (!ivB64 || !tagB64 || !dataB64) return null;
  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getMfaCipherKey(),
      Buffer.from(ivB64, 'base64url')
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
    const parsed = JSON.parse(decrypted) as MfaPendingPayload;
    if (!parsed.exp || Date.now() > parsed.exp || !parsed.accessToken || !parsed.factorId || !parsed.challengeId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getSupabaseConfig(): { url: string; serviceKey: string } | null {
  const url = (process.env.SUPABASE_URL || import.meta.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    import.meta.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();
  if (!url || !serviceKey) return null;
  return { url, serviceKey };
}

export function getStorageMode(): 'supabase' | 'local' {
  return getSupabaseConfig() ? 'supabase' : 'local';
}

function ensureLocalDb(): LocalDbShape {
  fs.mkdirSync(PRIVATE_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as LocalDbShape;
    return {
      updatedAt: parsed.updatedAt || new Date().toISOString(),
      records: parsed.records || {},
      standaloneOwners: parsed.standaloneOwners || [],
    };
  }

  // Inicializar automáticamente desde owners-seed.json (extraído del XML de WordPress)
  const initial: LocalDbShape = {
    updatedAt: new Date().toISOString(),
    records: {},
    standaloneOwners: [],
  };

  if (fs.existsSync(SEED_FILE)) {
    try {
      const seed = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8')) as {
        records?: Array<{
          propertySlug: string;
          refCode: string;
          propertyTitle?: string;
          ownerName?: string;
          ownerContact?: string;
          ownerAddress?: string;
          privateNote?: string;
          privateAlbumUrl?: string;
        }>;
        standaloneOwners?: StandaloneOwner[];
      };

      for (const r of seed.records || []) {
        initial.records[r.propertySlug] = {
          propertySlug: r.propertySlug,
          refCode: r.refCode,
          propertyTitle: r.propertyTitle || '',
          ownerName: r.ownerName || '',
          ownerPhone: r.ownerContact || '',
          ownerEmail: '',
          ownerAddress: r.ownerAddress || '',
          commission: '',
          keysLocation: '',
          privateNote: r.privateNote || '',
          privateAlbumUrl: r.privateAlbumUrl || '',
          communityFeeEur: null,
          ibiEur: null,
          garbageFeeEur: null,
          isExclusive: false,
          acquisitionDate: '',
          soldAt: '',
          updatedAt: new Date().toISOString(),
        };
      }
      initial.standaloneOwners = seed.standaloneOwners || [];
    } catch {
      // Si el seed no existe o está vacío, arrancamos con mapa vacío
    }
  }

  fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2) + '\n', 'utf8');
  return initial;
}

export async function listOwnerRecords(): Promise<{
  records: Record<string, OwnerRecord>;
  standaloneOwners: StandaloneOwner[];
}> {
  const sb = getSupabaseConfig();
  if (sb) {
    const res = await fetch(`${sb.url}/rest/v1/property_owners?select=*`, {
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${sb.serviceKey}`,
      },
    });
    if (!res.ok) {
      throw new Error(`Error al leer Supabase (${res.status}): ${await res.text()}`);
    }
    const rows = (await res.json()) as Array<Record<string, string>>;
    const records: Record<string, OwnerRecord> = {};
    for (const row of rows) {
      const slug = row.property_slug || '';
      if (!slug) continue;
      records[slug] = {
        propertySlug: slug,
        refCode: row.ref_code || '',
        propertyTitle: row.property_title || '',
        ownerName: row.owner_name || '',
        ownerPhone: row.owner_phone || '',
        ownerEmail: row.owner_email || '',
        ownerAddress: row.owner_address || '',
        commission: row.commission || '',
        keysLocation: row.keys_location || '',
        privateNote: row.private_note || '',
        privateAlbumUrl: row.private_album_url || '',
        communityFeeEur:
          row.community_fee_eur !== null && row.community_fee_eur !== undefined
            ? Number(row.community_fee_eur)
            : null,
        ibiEur: row.ibi_eur !== null && row.ibi_eur !== undefined ? Number(row.ibi_eur) : null,
        garbageFeeEur:
          row.garbage_fee_eur !== null && row.garbage_fee_eur !== undefined
            ? Number(row.garbage_fee_eur)
            : null,
        isExclusive: Boolean(row.is_exclusive),
        acquisitionDate: row.acquisition_date ? String(row.acquisition_date).slice(0, 10) : '',
        soldAt: row.sold_at ? String(row.sold_at).slice(0, 10) : '',
        updatedAt: row.updated_at || '',
      };
    }
    return { records, standaloneOwners: [] };
  }

  const db = ensureLocalDb();
  return { records: db.records, standaloneOwners: db.standaloneOwners };
}

export async function getOwnerRecord(slug: string): Promise<OwnerRecord | null> {
  const { records } = await listOwnerRecords();
  return records[slug] || null;
}

/**
 * Devuelve únicamente el conjunto de slugs que tienen dirección privada informada
 * (nunca expone las direcciones en sí al cliente público).
 */
export async function getPropertySlugsWithAddress(): Promise<Set<string>> {
  const sb = getSupabaseConfig();
  if (sb) {
    const res = await fetch(`${sb.url}/rest/v1/property_owners?select=property_slug,owner_address&limit=1000`, {
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${sb.serviceKey}`,
      },
    });
    if (!res.ok) {
      return new Set();
    }
    const rows = (await res.json()) as Array<{ property_slug: string; owner_address?: string | null }>;
    return new Set(
      rows
        .filter((r) => typeof r.owner_address === 'string' && r.owner_address.trim().length >= 3)
        .map((r) => r.property_slug)
    );
  }

  const db = ensureLocalDb();
  return new Set(
    Object.values(db.records)
      .filter((r) => typeof r.ownerAddress === 'string' && r.ownerAddress.trim().length >= 3)
      .map((r) => r.propertySlug)
  );
}

export async function upsertOwnerRecord(input: OwnerRecord): Promise<OwnerRecord> {
  const validated = OwnerRecordSchema.parse(input);
  const now = new Date().toISOString();
  const saved: OwnerRecord = { ...validated, updatedAt: now };

  const sb = getSupabaseConfig();
  if (sb) {
    // Resolver property_id real para mantener integridad referencial (FK -> public.properties.id)
    let propertyId: string | null = null;
    const lookupRes = await fetch(
      `${sb.url}/rest/v1/properties?slug=eq.${encodeURIComponent(saved.propertySlug)}&select=id&limit=1`,
      {
        headers: {
          apikey: sb.serviceKey,
          Authorization: `Bearer ${sb.serviceKey}`,
        },
      }
    );
    if (lookupRes.ok) {
      const found = (await lookupRes.json()) as Array<{ id: string }>;
      propertyId = found[0]?.id ?? null;
    }

    const res = await fetch(`${sb.url}/rest/v1/property_owners?on_conflict=property_slug`, {
      method: 'POST',
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${sb.serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify({
        property_id: propertyId,
        property_slug: saved.propertySlug,
        ref_code: saved.refCode,
        property_title: saved.propertyTitle,
        owner_name: saved.ownerName,
        owner_phone: saved.ownerPhone,
        owner_email: saved.ownerEmail,
        owner_address: saved.ownerAddress,
        commission: saved.commission,
        keys_location: saved.keysLocation,
        private_note: saved.privateNote,
        private_album_url: saved.privateAlbumUrl,
        community_fee_eur: saved.communityFeeEur ?? null,
        ibi_eur: saved.ibiEur ?? null,
        garbage_fee_eur: saved.garbageFeeEur ?? null,
        is_exclusive: Boolean(saved.isExclusive),
        acquisition_date: saved.acquisitionDate ? saved.acquisitionDate.slice(0, 10) : null,
        sold_at: saved.soldAt ? saved.soldAt.slice(0, 10) : null,
        updated_at: now,
      }),
    });
    if (!res.ok) {
      throw new Error(`Error al guardar en Supabase (${res.status}): ${await res.text()}`);
    }
    return saved;
  }

  const db = ensureLocalDb();
  db.records[saved.propertySlug] = saved;
  db.updatedAt = now;
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
  return saved;
}
