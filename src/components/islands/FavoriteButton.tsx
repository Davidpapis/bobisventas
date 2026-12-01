import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { FAVORITES_EVENT, getFavoriteSlugs, toggleFavoriteSlug } from '../../lib/favorites';
import type { Lang } from '../../lib/i18n';

interface Props {
  slug: string;
  lang: Lang;
  variant?: 'icon' | 'button';
}

export default function FavoriteButton({ slug, lang, variant = 'icon' }: Props) {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const sync = () => setSaved(getFavoriteSlugs().includes(slug));
    sync();
    window.addEventListener(FAVORITES_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(FAVORITES_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [slug]);

  function handleClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const res = toggleFavoriteSlug(slug);
    setSaved(res.isFavorite);
  }

  if (variant === 'button') {
    return (
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={saved}
        className={`btn-tactile inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 text-sm font-semibold transition-colors ${
          saved
            ? 'border-gold bg-gold-soft text-bronze-dark'
            : 'border-ivory-300 bg-surface text-navy-900 hover:border-gold hover:bg-gold-soft'
        }`}
      >
        <Heart className={`h-4 w-4 ${saved ? 'fill-bronze text-bronze' : ''}`} />
        <span>
          {saved
            ? lang === 'es'
              ? 'En favoritos'
              : 'Saved'
            : lang === 'es'
              ? 'Guardar en favoritos'
              : 'Save to favorites'}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={saved}
      aria-label={
        saved
          ? lang === 'es'
            ? 'Quitar de favoritos'
            : 'Remove from favorites'
          : lang === 'es'
            ? 'Añadir a favoritos'
            : 'Add to favorites'
      }
      className={`inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border backdrop-blur-xs transition-all ${
        saved
          ? 'border-gold bg-navy-900/95 text-gold shadow-md'
          : 'border-white/30 bg-navy-950/65 text-white hover:border-gold hover:text-gold'
      }`}
    >
      <Heart className={`h-4 w-4 ${saved ? 'fill-gold text-gold' : ''}`} />
    </button>
  );
}
