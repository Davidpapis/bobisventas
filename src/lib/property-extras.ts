export interface PropertyExtraOption {
  es: string;
  en: string;
}

export const PROPERTY_EXTRAS_CATALOG: readonly PropertyExtraOption[] = [
  { es: 'Terraza', en: 'Terrace' },
  { es: 'Aire Acondicionado', en: 'Air Conditioning' },
  { es: 'Ascensor', en: 'Elevator' },
  { es: 'Jardín', en: 'Garden' },
  { es: 'Trastero', en: 'Storage Room' },
  { es: 'Seguridad 24h', en: '24h Security' },
  { es: 'Reformado', en: 'Renovated' },
  { es: 'Amueblado', en: 'Furnished' },
  { es: 'Orientación Sur', en: 'South Facing' },
  { es: 'Cerca de Golf', en: 'Close to Golf' },
];

const ES_TO_EN_MAP = new Map<string, string>(
  PROPERTY_EXTRAS_CATALOG.map((item) => [item.es.toLowerCase(), item.en])
);

export function translateFeaturesEsToEn(featuresEs: string[]): string[] {
  return featuresEs
    .map((item) => {
      const clean = item.trim();
      if (!clean) return '';
      return ES_TO_EN_MAP.get(clean.toLowerCase()) || clean;
    })
    .filter(Boolean);
}
