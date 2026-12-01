const STORAGE_KEY = 'bobis_favorites_v1';
export const FAVORITES_EVENT = 'bobis:favorites-changed';

export function getFavoriteSlugs(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

export function setFavoriteSlugs(slugs: string[]): string[] {
  if (typeof window === 'undefined') return [];
  const unique = [...new Set(slugs)];
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(unique));
  } catch {
    // Modo privado sin cuota de localStorage
  }
  window.dispatchEvent(new CustomEvent(FAVORITES_EVENT, { detail: unique }));
  return unique;
}

export function toggleFavoriteSlug(slug: string): { isFavorite: boolean; slugs: string[] } {
  const current = getFavoriteSlugs();
  const exists = current.includes(slug);
  const next = exists ? current.filter((s) => s !== slug) : [slug, ...current];
  const saved = setFavoriteSlugs(next);
  return { isFavorite: !exists, slugs: saved };
}

export function clearFavorites(): void {
  setFavoriteSlugs([]);
}
