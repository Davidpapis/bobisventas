export type Lang = 'es' | 'en';

export const DEFAULT_LANG: Lang = 'es';

// Mapa de equivalencias entre rutas en español (principal) e inglés (/en)
const ROUTE_PAIRS: Array<[string, string]> = [
  ['/', '/en'],
  ['/propiedades', '/en/properties'],
  ['/alquileres', '/en/rentals'],
  ['/alquiler', '/en/rentals'],
  ['/quieres-vender-tu-casa-en-marbella', '/en/sell-your-property'],
  ['/favoritos', '/en/favorites'],
  ['/contacto', '/en/contact'],
  ['/aviso-legal', '/en/legal'],
  ['/privacidad', '/en/privacy'],
  ['/cookies', '/en/cookies'],
];

export function getAlternatePath(pathname: string, targetLang: Lang): string {
  const clean = pathname === '/' ? '/' : pathname.replace(/\/$/, '');

  // Fichas individuales de propiedades: /propiedades/[slug] <-> /en/properties/[slug]
  if (clean.startsWith('/propiedades/')) {
    const slug = clean.slice('/propiedades/'.length);
    return targetLang === 'en' ? `/en/properties/${slug}` : clean;
  }
  if (clean.startsWith('/en/properties/')) {
    const slug = clean.slice('/en/properties/'.length);
    return targetLang === 'es' ? `/propiedades/${slug}` : clean;
  }

  for (const [esPath, enPath] of ROUTE_PAIRS) {
    if (clean === esPath || clean === enPath) {
      return targetLang === 'es' ? esPath : enPath;
    }
  }

  return targetLang === 'es' ? '/' : '/en';
}

export function formatPriceEur(price: number, lang: Lang): string {
  if (price <= 0) {
    return lang === 'es' ? 'Consultar precio' : 'Price on request';
  }
  return new Intl.NumberFormat(lang === 'es' ? 'es-ES' : 'en-GB', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(price);
}
