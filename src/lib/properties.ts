import type { CollectionEntry } from 'astro:content';
import siteSettings from '../content/singletons/site-settings.json';
import { formatPriceEur, type Lang } from './i18n';

export interface PropertyEntry {
  id: string;
  data: CollectionEntry<'properties'>['data'];
}
export type PropertyType = PropertyEntry['data']['propertyType'];

const TYPE_LABELS: Record<PropertyType, { es: string; en: string }> = {
  apartment: { es: 'Apartamento', en: 'Apartment' },
  studio: { es: 'Estudio', en: 'Studio' },
  penthouse: { es: 'Ático', en: 'Penthouse' },
  duplex: { es: 'Dúplex', en: 'Duplex' },
  villa: { es: 'Villa', en: 'Villa' },
  townhouse: { es: 'Casa Adosada', en: 'Townhouse' },
  commercial: { es: 'Local Comercial', en: 'Commercial' },
};

const STATUS_LABELS: Record<PropertyEntry['data']['status'], { es: string; en: string }> = {
  available: { es: 'En Venta', en: 'For Sale' },
  reserved: { es: 'Reservada', en: 'Reserved' },
  sold: { es: 'Vendida', en: 'Sold' },
};

export function getPropertyTypeLabel(type: PropertyType, lang: Lang): string {
  return TYPE_LABELS[type][lang];
}

export function getStatusLabel(status: PropertyEntry['data']['status'], lang: Lang): string {
  return STATUS_LABELS[status][lang];
}

export function getPropertyHref(slug: string, lang: Lang): string {
  return lang === 'es' ? `/propiedades/${slug}` : `/en/properties/${slug}`;
}

function getTypeWithArticleEs(type: PropertyType): string {
  switch (type) {
    case 'villa':
      return 'la villa';
    case 'townhouse':
      return 'la casa adosada';
    case 'penthouse':
      return 'el ático';
    case 'duplex':
      return 'el dúplex';
    case 'studio':
      return 'el estudio';
    case 'commercial':
      return 'el local comercial';
    default:
      return 'el apartamento';
  }
}

export function buildPropertyInquiryMessage(
  propertyType: PropertyType,
  refCode: string,
  title: string,
  zone: string,
  lang: Lang
): string {
  if (lang === 'es') {
    const typePhrase = getTypeWithArticleEs(propertyType);
    return `Hola Inmobiliaria F. Bobis, estoy interesado en recibir información sobre ${typePhrase} con referencia ${refCode} en ${zone} (${title}). Muchas gracias.`;
  }
  const typeLabel = TYPE_LABELS[propertyType].en.toLowerCase();
  return `Hello Inmobiliaria F. Bobis, I am interested in receiving information about the ${typeLabel} with reference ${refCode} in ${zone} (${title}). Thank you.`;
}

export function getWhatsAppPropertyUrl(
  propertyType: PropertyType,
  refCode: string,
  title: string,
  zone: string,
  lang: Lang
): string {
  const digits = siteSettings.whatsappNumber.replace(/[^\d]/g, '') || '34690379222';
  const text = buildPropertyInquiryMessage(propertyType, refCode, title, zone, lang);
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function getMailtoPropertyUrl(
  propertyType: PropertyType,
  refCode: string,
  title: string,
  zone: string,
  lang: Lang
): string {
  const subject =
    lang === 'es'
      ? `Información referencia ${refCode} — ${title}`
      : `Inquiry reference ${refCode} — ${title}`;
  const body = buildPropertyInquiryMessage(propertyType, refCode, title, zone, lang);
  return `mailto:${siteSettings.emailSales}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export interface PropertyCardData {
  slug: string;
  href: string;
  refCode: string;
  source: 'personal' | 'resales';
  title: string;
  summary: string;
  zone: string;
  propertyType: PropertyType;
  typeLabel: string;
  status: PropertyEntry['data']['status'];
  statusLabel: string;
  priceEur: number;
  priceFormatted: string;
  bedrooms: number;
  bathrooms: number;
  builtSqm: number;
  seaView: boolean;
  beachfront: boolean;
  hasPool: boolean;
  hasGarage: boolean;
  featured: boolean;
  coverImage: string;
  photoCount: number;
  whatsappUrl: string;
}

export function toPropertyCard(entry: PropertyEntry, lang: Lang): PropertyCardData {
  const d = entry.data;
  const localized = lang === 'es' ? d.contentEs : d.contentEn;
  return {
    slug: d.slug,
    href: getPropertyHref(d.slug, lang),
    refCode: d.refCode,
    source: d.source ?? 'personal',
    title: localized.title,
    summary: localized.summary,
    zone: d.zone,
    propertyType: d.propertyType,
    typeLabel: getPropertyTypeLabel(d.propertyType, lang),
    status: d.status,
    statusLabel: getStatusLabel(d.status, lang),
    priceEur: d.priceEur,
    priceFormatted: formatPriceEur(d.priceEur, lang),
    bedrooms: d.bedrooms,
    bathrooms: d.bathrooms,
    builtSqm: d.builtSqm,
    seaView: d.seaView,
    beachfront: d.beachfront,
    hasPool: d.hasPool,
    hasGarage: d.hasGarage,
    featured: d.featured,
    coverImage: d.coverImage || d.gallery[0] || '',
    photoCount: d.gallery.length,
    whatsappUrl: getWhatsAppPropertyUrl(d.propertyType, d.refCode, localized.title, d.zone, lang),
  };
}

export function sortFeaturedProperties(entries: PropertyEntry[]): PropertyEntry[] {
  return [...entries].sort((a, b) => {
    const personalDiff = Number((b.data.source ?? 'personal') === 'personal') - Number((a.data.source ?? 'personal') === 'personal');
    if (personalDiff !== 0) return personalDiff;
    const orderDiff = (a.data.sortOrder ?? 100) - (b.data.sortOrder ?? 100);
    if (orderDiff !== 0) return orderDiff;
    const featDiff = Number(b.data.featured) - Number(a.data.featured);
    if (featDiff !== 0) return featDiff;
    const beachDiff = Number(b.data.beachfront) - Number(a.data.beachfront);
    if (beachDiff !== 0) return beachDiff;
    const imgDiff = b.data.gallery.length - a.data.gallery.length;
    if (imgDiff !== 0) return imgDiff;
    return b.data.priceEur - a.data.priceEur;
  });
}

export function getZoneCounts(entries: PropertyEntry[]): Array<{ zone: string; count: number; cover: string }> {
  const map = new Map<string, { count: number; cover: string }>();
  for (const e of entries) {
    const z = e.data.zone;
    const prev = map.get(z);
    if (!prev) {
      map.set(z, { count: 1, cover: e.data.coverImage || e.data.gallery[0] || '' });
    } else {
      prev.count += 1;
      if (!prev.cover && e.data.coverImage) prev.cover = e.data.coverImage;
    }
  }
  return [...map.entries()]
    .map(([zone, info]) => ({ zone, ...info }))
    .sort((a, b) => b.count - a.count);
}
