import { formatPriceEur, type Lang } from './i18n';
import {
  getPropertyHref,
  getPropertyTypeLabel,
  getStatusLabel,
  getWhatsAppPropertyUrl,
  type PropertyCardData,
  type PropertyEntry,
  type PropertyType,
} from './properties';

const RESALES_BASE_URL = 'https://webapi.resales-online.com/V6';

const LOCATION_MAP: Record<string, string> = {
  'marbella centro': 'Marbella',
  'la fontanilla': 'Marbella',
  'puerto deportivo': 'Marbella',
  'puerto pesquero': 'Marbella',
  'casco antiguo': 'Marbella',
  'don miguel': 'Marbella',
  xarblanca: 'Marbella',
  'nagüeles': 'Marbella',
  nagueles: 'Marbella',
  'rocío de nagüeles': 'Marbella',
  'rocio de nagueles': 'Marbella',
  'milla de oro': 'The Golden Mile',
  'nueva andalucía': 'Nueva Andalucía',
  'nueva andalucia': 'Nueva Andalucía',
  'puerto banús': 'Puerto Banús',
  'puerto banus': 'Puerto Banús',
  'san pedro de alcántara': 'San Pedro de Alcántara',
  'san pedro de alcantara': 'San Pedro de Alcántara',
  'sierra blanca': 'Sierra Blanca',
  guadalmina: 'Guadalmina Alta,Guadalmina Baja',
  'las chapas': 'Las Chapas',
  elviria: 'Elviria',
  'río real': 'Río Real',
  'rio real': 'Río Real',
  benahavís: 'Benahavís',
  benahavis: 'Benahavís',
  estepona: 'Estepona',
};

const TYPE_PARAM_MAP: Record<string, string> = {
  apartment: '1-1,1-2,1-4,1-5',
  penthouse: '1-6,1-7',
  duplex: '1-7,1-8',
  studio: '1-9,1-10,1-11',
  villa: '2-2,2-6,2-9',
  townhouse: '2-4,2-5,2-10',
  commercial: '4-1',
};

export interface ResalesSearchParams {
  q?: string;
  zone?: string;
  type?: string;
  minBeds?: string;
  minPrice?: string;
  maxPrice?: string;
  onlyPool?: boolean;
  onlyGarage?: boolean;
  onlySeaView?: boolean;
  onlyBeachfront?: boolean;
  sortBy?: string;
  page?: number;
  pageSize?: number;
  lang?: Lang;
}

export interface ResalesSearchResult {
  ok: boolean;
  items: PropertyCardData[];
  hasMore: boolean;
  page: number;
  errorCode?: string;
  errorMessage?: string;
  incomingIp?: string;
}

interface ResalesConfig {
  p1: string;
  p2: string;
  filterId: string;
  proxyUrl: string;
  proxySecret: string;
}

function getResalesConfig(): ResalesConfig {
  const p1 = (process.env.RESALES_P1 || import.meta.env.RESALES_P1 || '').trim();
  const p2 = (process.env.RESALES_P2 || import.meta.env.RESALES_P2 || '').trim();
  const filterId = (process.env.RESALES_FILTER_ID || import.meta.env.RESALES_FILTER_ID || '1').trim() || '1';
  const proxyUrl = (process.env.RESALES_PROXY_URL || import.meta.env.RESALES_PROXY_URL || '').trim().replace(/\/$/, '');
  const proxySecret = (process.env.RESALES_PROXY_SECRET || import.meta.env.RESALES_PROXY_SECRET || '').trim();

  return { p1, p2, filterId, proxyUrl, proxySecret };
}

export function parseResalesRefFromSlug(slug: string): string | null {
  const match = slug.trim().match(/^(?:ref|resales)-([a-z0-9]+)$/i);
  return match && match[1] ? match[1].toUpperCase() : null;
}

function normalizeArray<T>(val: T | T[] | undefined | null): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function extractMultilangText(field: unknown, preferredLang: Lang): string {
  if (field === null || field === undefined) return '';
  if (typeof field === 'string' || typeof field === 'number') return String(field).trim();
  if (typeof field !== 'object') return '';

  const obj = field as Record<string, unknown>;
  const primaryKey = preferredLang === 'es' ? 'es' : 'en';
  const secondaryKey = preferredLang === 'es' ? 'en' : 'es';

  const primary = obj[primaryKey];
  if (typeof primary === 'string' && primary.trim()) return primary.trim();
  if (primary && typeof primary === 'object') {
    const nested = extractMultilangText(primary, preferredLang);
    if (nested) return nested;
  }

  const secondary = obj[secondaryKey];
  if (typeof secondary === 'string' && secondary.trim()) return secondary.trim();
  if (secondary && typeof secondary === 'object') {
    const nested = extractMultilangText(secondary, preferredLang);
    if (nested) return nested;
  }

  if (typeof obj.NameType === 'string' && obj.NameType.trim()) return obj.NameType.trim();

  for (const v of Object.values(obj)) {
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

function mapResalesLocation(zone: string): string {
  const clean = zone.trim();
  if (!clean) return '';
  return LOCATION_MAP[clean.toLowerCase()] ?? clean;
}

function mapResalesPropertyType(rawType: unknown): PropertyType {
  const obj = typeof rawType === 'object' && rawType !== null ? (rawType as Record<string, unknown>) : null;
  const ids = obj
    ? [obj.SubtypeId1, obj.TypeId].filter(Boolean).map((v) => String(v).trim().toLowerCase())
    : [];
  const text = (
    obj
      ? [obj.SubtypeId1, obj.TypeId, obj.Subtype1, obj.NameType, obj.Type].filter(Boolean).join(' ')
      : String(rawType ?? '')
  ).toLowerCase();

  if (ids.some((id) => id === '1-6' || id === '1-7') || /penthouse|ático|atico/.test(text)) {
    return 'penthouse';
  }
  if (ids.some((id) => id === '1-8') || /duplex|dúplex/.test(text)) {
    return 'duplex';
  }
  if (ids.some((id) => id === '1-9' || id === '1-10' || id === '1-11') || /studio|estudio/.test(text)) {
    return 'studio';
  }
  if (ids.some((id) => id === '2-4' || id === '2-5' || id === '2-10') || /townhouse|adosad|paread|semi-detached/.test(text)) {
    return 'townhouse';
  }
  if (
    ids.some((id) => ['2-2', '2-6', '2-9', '2-12', '2-13'].includes(id)) ||
    /\b2-1\b|villa|chalet|finca|cortijo|detached|bungalow/.test(text)
  ) {
    return 'villa';
  }
  if (
    ids.some((id) => /^[345]-/.test(id)) ||
    /\b[345]-\d+\b|commercial|comercial|hotel|hostal|garaje|garage|local|oficina|office|restaurante|terreno|plot|land/.test(text)
  ) {
    return 'commercial';
  }
  return 'apartment';
}

function getDisplayTypeLabel(rawType: unknown, propertyType: PropertyType, lang: Lang): string {
  const fallback = getPropertyTypeLabel(propertyType, lang);
  if (propertyType !== 'commercial' || typeof rawType !== 'object' || rawType === null) {
    return fallback;
  }
  const nameType = String((rawType as Record<string, unknown>).NameType ?? '').trim();
  return nameType || fallback;
}

function mapResalesStatus(rawStatus: unknown): 'available' | 'reserved' | 'sold' {
  const text = (
    typeof rawStatus === 'object' && rawStatus !== null
      ? Object.values(rawStatus as Record<string, unknown>).join(' ')
      : String(rawStatus ?? '')
  ).toLowerCase();

  if (/sold|vendid/.test(text)) return 'sold';
  if (/offer|agreed|reserv/.test(text)) return 'reserved';
  return 'available';
}

function extractImages(raw: Record<string, unknown>): string[] {
  const urls: string[] = [];
  const pushUrl = (u: unknown) => {
    if (typeof u === 'string' && /^https?:\/\//i.test(u.trim())) {
      const clean = u.trim();
      if (!urls.includes(clean)) urls.push(clean);
    }
  };

  const pictures = raw.Pictures as { Picture?: unknown } | undefined;
  if (pictures?.Picture) {
    for (const pic of normalizeArray(pictures.Picture)) {
      if (typeof pic === 'string') {
        pushUrl(pic);
      } else if (pic && typeof pic === 'object') {
        pushUrl((pic as Record<string, unknown>).PictureURL ?? (pic as Record<string, unknown>).Url);
      }
    }
  }

  const images = raw.Images as { Image?: unknown } | undefined;
  if (images?.Image) {
    for (const img of normalizeArray(images.Image)) {
      if (typeof img === 'string') {
        pushUrl(img);
      } else if (img && typeof img === 'object') {
        pushUrl((img as Record<string, unknown>).Url ?? (img as Record<string, unknown>).PictureURL);
      }
    }
  }

  pushUrl(raw.MainImage);
  return urls;
}

function extractFeatureTags(raw: Record<string, unknown>): string[] {
  const features: string[] = [];
  const pf = raw.PropertyFeatures as { Category?: unknown } | undefined;
  for (const cat of normalizeArray(pf?.Category)) {
    if (!cat || typeof cat !== 'object') continue;
    const c = cat as Record<string, unknown>;
    const typeName = typeof c.Type === 'string' ? c.Type.trim() : '';
    for (const val of normalizeArray(c.Value)) {
      if (typeof val !== 'string' || !val.trim()) continue;
      const cleanVal = val.trim();
      const label = typeName ? `${typeName}: ${cleanVal}` : cleanVal;
      if (!features.includes(label)) features.push(label);
    }
  }
  return features;
}

function toSafeInt(val: unknown, fallback = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.round(num);
}

function toSafeNum(val: unknown, fallback = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return num;
}

function buildSummary(description: string, typeLabel: string, zone: string, lang: Lang): string {
  const clean = description.replace(/\s+/g, ' ').trim();
  if (clean) {
    return clean.length > 170 ? `${clean.slice(0, 167)}...` : clean;
  }
  return lang === 'es'
    ? `${typeLabel} disponible en ${zone}, Costa del Sol.`
    : `${typeLabel} available in ${zone}, Costa del Sol.`;
}

function buildResalesTitle(
  typeLabel: string,
  zone: string,
  beds: number,
  propertyType: PropertyType,
  lang: Lang
): string {
  const includeBeds = beds > 0 && propertyType !== 'commercial';
  if (lang === 'es') {
    return includeBeds
      ? `${typeLabel} de ${beds} ${beds === 1 ? 'dormitorio' : 'dormitorios'} en ${zone}`
      : `${typeLabel} en ${zone}`;
  }
  return includeBeds
    ? `${beds}-Bedroom ${typeLabel} in ${zone}`
    : `${typeLabel} in ${zone}`;
}

async function callResalesApi(
  fn: 'SearchProperties' | 'PropertyDetails',
  params: Record<string, string>
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; errorCode?: string; errorMessage: string; incomingIp?: string }> {
  const cfg = getResalesConfig();
  if (!cfg.p1 || !cfg.p2) {
    return { ok: false, errorCode: 'MISSING_CONFIG', errorMessage: 'Missing RESALES_P1 or RESALES_P2' };
  }

  const qs = new URLSearchParams({
    ...params,
    p1: cfg.p1,
    p2: cfg.p2,
    p_output: 'JSON',
  });
  if (!qs.has('P_Agency_FilterId') && !qs.has('P_ApiId')) {
    qs.set('P_Agency_FilterId', cfg.filterId);
  }

  const endpointBase = cfg.proxyUrl || RESALES_BASE_URL;
  const isPhpProxy = /\.php$/i.test(endpointBase);
  if (isPhpProxy) {
    qs.set('fn', fn);
  }
  const url = isPhpProxy
    ? `${endpointBase}?${qs.toString()}`
    : `${endpointBase}/${fn}?${qs.toString()}`;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Encoding': 'gzip',
  };
  if (cfg.proxyUrl && cfg.proxySecret) {
    headers['X-Proxy-Secret'] = cfg.proxySecret;
  }

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(10_000),
    });
    const text = await res.text();
    let json: Record<string, unknown> | null = null;
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return {
        ok: false,
        errorCode: `HTTP_${res.status}`,
        errorMessage: `Invalid JSON response (${res.status})`,
      };
    }

    const tx = (json.transaction as Record<string, unknown> | undefined) ?? {};
    const incomingIp = typeof tx.incomingIp === 'string' ? tx.incomingIp : undefined;
    const status = typeof tx.status === 'string' ? tx.status.toLowerCase() : '';
    const errDesc = tx.errordescription as Record<string, string> | string | undefined;
    const txError = tx.error;

    if (!res.ok || status === 'error' || errDesc || txError) {
      let errorCode = `HTTP_${res.status}`;
      let errorMessage = `Resales API error (${res.status})`;
      if (errDesc && typeof errDesc === 'object') {
        const entries = Object.entries(errDesc);
        if (entries.length > 0) {
          errorCode = entries.map(([k]) => k).join(',');
          errorMessage = entries.map(([k, v]) => `${k}: ${v}`).join('; ');
        }
      } else if (typeof errDesc === 'string' && errDesc) {
        errorMessage = errDesc;
      } else if (txError) {
        errorMessage = typeof txError === 'string' ? txError : JSON.stringify(txError);
      }

      console.error(`[resales-online] ${fn} failed`, { errorCode, errorMessage, incomingIp });
      return { ok: false, errorCode, errorMessage, incomingIp };
    }

    return { ok: true, data: json };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Network error calling Resales API';
    console.error(`[resales-online] ${fn} exception:`, message);
    return { ok: false, errorCode: 'NETWORK_ERROR', errorMessage: message };
  }
}

function mapRawToCard(raw: Record<string, unknown>, lang: Lang): PropertyCardData | null {
  const refCode = String(raw.Reference ?? '').trim().toUpperCase();
  if (!refCode) return null;

  const slug = `ref-${refCode.toLowerCase()}`;
  const propertyType = mapResalesPropertyType(raw.PropertyType);
  const typeLabel = getDisplayTypeLabel(raw.PropertyType, propertyType, lang);
  const status = mapResalesStatus(raw.Status);
  const zone = extractMultilangText(raw.Location, lang) || extractMultilangText(raw.Area, lang) || 'Marbella';
  const bedrooms = toSafeInt(raw.Bedrooms ?? raw.Beds, 0);
  const bathrooms = toSafeNum(raw.Bathrooms ?? raw.Baths, 0);
  const builtSqm = toSafeInt(raw.Built ?? raw.int_floor_space, 0);
  const priceEur = toSafeInt(raw.Price, 0);
  const images = extractImages(raw);
  const description = extractMultilangText(raw.Description, lang);
  const features = extractFeatureTags(raw);
  const hay = `${description} ${features.join(' ')} ${zone}`.toLowerCase();

  const hasPool = Number(raw.Pool ?? 0) > 0 || /piscina|\bpool\b/.test(hay);
  const hasGarage = Number(raw.Parking ?? 0) > 0 || /garaje|garage|parking|aparcamiento/.test(hay);
  const seaView = /vistas al mar|vista al mar|sea view|ocean view/.test(hay);
  const beachfront = /primera l[ií]nea de playa|primera l[ií]nea|frontline beach|beachfront|beachside/.test(hay);
  const title = buildResalesTitle(typeLabel, zone, bedrooms, propertyType, lang);

  return {
    slug,
    href: getPropertyHref(slug, lang),
    refCode,
    source: 'resales',
    title,
    summary: buildSummary(description, typeLabel, zone, lang),
    zone,
    propertyType,
    typeLabel,
    status,
    statusLabel: getStatusLabel(status, lang),
    priceEur,
    priceFormatted: formatPriceEur(priceEur, lang),
    bedrooms,
    bathrooms,
    builtSqm,
    seaView,
    beachfront,
    hasPool,
    hasGarage,
    featured: false,
    coverImage: images[0] ?? '',
    photoCount: toSafeInt((raw.Pictures as Record<string, unknown> | undefined)?.Count, images.length) || images.length,
    whatsappUrl: getWhatsAppPropertyUrl(propertyType, refCode, title, zone, lang),
  };
}

export async function searchResalesProperties(params: ResalesSearchParams): Promise<ResalesSearchResult> {
  const lang: Lang = params.lang === 'en' ? 'en' : 'es';
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const pageSize = Math.min(40, Math.max(1, Math.floor(params.pageSize ?? 18)));
  const q = (params.q ?? '').trim();
  const isRefQuery = /^[rR]\d{4,}$/.test(q);

  const apiParams: Record<string, string> = {
    P_Lang: lang === 'en' ? '1' : '2',
    p_images: '1',
    P_Dimension: '1',
    p_new_devs: 'include',
    p_PageSize: String(pageSize),
    p_PageNo: String(page),
    P_SortType: params.sortBy === 'price-asc' ? '0' : params.sortBy === 'price-desc' ? '1' : '3',
  };

  if (isRefQuery) {
    apiParams.P_RefId = q.toUpperCase();
  } else {
    const location = mapResalesLocation(params.zone ?? '');
    if (location) apiParams.P_Location = location;

    const mappedType = params.type ? TYPE_PARAM_MAP[params.type] : undefined;
    if (mappedType) apiParams.P_PropertyTypes = mappedType;

    const bedsNum = toSafeInt(params.minBeds, 0);
    if (bedsNum > 0) apiParams.P_Beds = `${bedsNum}x`;

    const minPrice = toSafeInt(params.minPrice, 0);
    if (minPrice > 0) apiParams.P_Min = String(minPrice);

    const maxPrice = toSafeInt(params.maxPrice, 0);
    if (maxPrice > 0) apiParams.P_Max = String(maxPrice);
  }

  const res = await callResalesApi('SearchProperties', apiParams);
  if (!res.ok) {
    return {
      ok: false,
      items: [],
      hasMore: false,
      page,
      errorCode: res.errorCode,
      errorMessage: res.errorMessage,
      incomingIp: res.incomingIp,
    };
  }

  const data = res.data;
  const rawProps =
    (data.Property as unknown) ??
    ((data.Properties as Record<string, unknown> | undefined)?.Property as unknown) ??
    (Array.isArray(data.Properties) ? data.Properties : undefined);

  const list = normalizeArray(rawProps as Record<string, unknown> | Record<string, unknown>[] | undefined);
  const mapped = list
    .map((item) => mapRawToCard(item, lang))
    .filter((card): card is PropertyCardData => card !== null)
    .filter((card) => {
      if (params.onlyPool && !card.hasPool) return false;
      if (params.onlyGarage && !card.hasGarage) return false;
      if (params.onlySeaView && !card.seaView) return false;
      if (params.onlyBeachfront && !card.beachfront) return false;
      if (q && !isRefQuery) {
        const text = `${card.refCode} ${card.title} ${card.zone} ${card.typeLabel} ${card.summary}`.toLowerCase();
        if (!text.includes(q.toLowerCase())) return false;
      }
      return true;
    });

  const qi = (data.QueryInfo as Record<string, unknown> | undefined) ?? {};
  const totalRecords = toSafeInt(qi.TotalProperties ?? qi.TotalRecords ?? qi.PropertyCount, 0);
  const hasMore = totalRecords > 0 ? page * pageSize < totalRecords : list.length >= pageSize;

  return {
    ok: true,
    items: mapped,
    hasMore,
    page,
  };
}

export async function getResalesPropertyByRef(refId: string): Promise<PropertyEntry | null> {
  const cleanRef = refId.trim().toUpperCase();
  if (!cleanRef) return null;

  const res = await callResalesApi('PropertyDetails', {
    P_RefId: cleanRef,
    P_Lang: '2,1',
  });
  if (!res.ok) return null;

  const raw = res.data.Property as Record<string, unknown> | undefined;
  if (!raw || typeof raw !== 'object') return null;

  const reference = String(raw.Reference ?? cleanRef).trim().toUpperCase();
  const slug = `ref-${reference.toLowerCase()}`;
  const propertyType = mapResalesPropertyType(raw.PropertyType);
  const status = mapResalesStatus(raw.Status);
  const zone = extractMultilangText(raw.Location, 'es') || extractMultilangText(raw.Area, 'es') || 'Marbella';
  const bedrooms = toSafeInt(raw.Bedrooms ?? raw.Beds, 0);
  const bathrooms = toSafeNum(raw.Bathrooms ?? raw.Baths, 0);
  const builtSqm = toSafeInt(raw.Built ?? raw.int_floor_space, 0);
  const terraceSqm = toSafeInt(raw.Terrace, 0);
  const plotSqm = toSafeInt(raw.GardenPlot ?? raw.Plot, 0);
  const priceEur = toSafeInt(raw.Price, 0);
  const images = extractImages(raw);
  const features = extractFeatureTags(raw);

  const descEs = extractMultilangText(raw.Description, 'es');
  const descEn = extractMultilangText(raw.Description, 'en') || descEs;
  const hay = `${descEs} ${descEn} ${features.join(' ')} ${zone}`.toLowerCase();

  const hasPool = Number(raw.Pool ?? 0) > 0 || /piscina|\bpool\b/.test(hay);
  const hasGarage = Number(raw.Parking ?? 0) > 0 || /garaje|garage|parking|aparcamiento/.test(hay);
  const seaView = /vistas al mar|vista al mar|sea view|ocean view/.test(hay);
  const beachfront = /primera l[ií]nea de playa|primera l[ií]nea|frontline beach|beachfront|beachside/.test(hay);

  const energyObj = raw.EnergyRating as Record<string, unknown> | string | undefined;
  const energyRating =
    typeof energyObj === 'object' && energyObj !== null
      ? String(energyObj.EnergyRated ?? '').trim()
      : typeof energyObj === 'string'
        ? energyObj.trim()
        : '';

  const gpsX = Number(raw.GpsX ?? 0);
  const gpsY = Number(raw.GpsY ?? 0);
  const hasValidGps = Number.isFinite(gpsX) && Number.isFinite(gpsY) && gpsX !== 0 && gpsY !== 0;

  const titleEs = buildResalesTitle(getDisplayTypeLabel(raw.PropertyType, propertyType, 'es'), zone, bedrooms, propertyType, 'es');
  const titleEn = buildResalesTitle(getDisplayTypeLabel(raw.PropertyType, propertyType, 'en'), zone, bedrooms, propertyType, 'en');

  return {
    id: slug,
    data: {
      slug,
      refCode: reference,
      source: 'resales',
      sortOrder: 999,
      isActive: true,
      featured: false,
      status,
      priceEur,
      propertyType,
      zone,
      bedrooms,
      bathrooms,
      builtSqm,
      terraceSqm,
      plotSqm,
      seaView,
      beachfront,
      hasPool,
      hasGarage,
      orientation: '',
      energyRating,
      location: {
        address: zone,
        latitude: hasValidGps ? gpsX : 36.5099,
        longitude: hasValidGps ? gpsY : -4.8862,
      },
      contentEs: {
        title: titleEs,
        summary: buildSummary(descEs || descEn, getPropertyTypeLabel(propertyType, 'es'), zone, 'es'),
        description: descEs || descEn,
        features,
      },
      contentEn: {
        title: titleEn,
        summary: buildSummary(descEn || descEs, getPropertyTypeLabel(propertyType, 'en'), zone, 'en'),
        description: descEn || descEs,
        features,
      },
      coverImage: images[0] ?? '',
      gallery: images,
      legacyWpUrl: '',
    },
  };
}
