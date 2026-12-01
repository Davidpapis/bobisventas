import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { FAVORITES_EVENT, getFavoriteSlugs } from '../../lib/favorites';
import type { Lang } from '../../lib/i18n';

interface Props {
  lang: Lang;
  variant?: 'topbar' | 'light';
}

export default function FavoritesNavBadge({ lang, variant = 'topbar' }: Props) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const sync = () => setCount(getFavoriteSlugs().length);
    sync();
    window.addEventListener(FAVORITES_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(FAVORITES_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const href = lang === 'es' ? '/favoritos' : '/en/favorites';

  if (variant === 'topbar') {
    return (
      <a
        href={href}
        aria-label={lang === 'es' ? `Mis favoritos (${count})` : `My favorites (${count})`}
        title={lang === 'es' ? 'Mis propiedades favoritas' : 'My favorite properties'}
        className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/90 transition-colors hover:bg-white/20 hover:text-gold-light"
      >
        <Heart className={`h-3.5 w-3.5 ${count > 0 ? 'fill-gold-light text-gold-light' : 'text-gold-light/85'}`} />
        <span className="hidden sm:inline">{lang === 'es' ? 'Favoritos' : 'Favorites'}</span>
        {count > 0 && <span className="font-mono text-[11px] font-semibold text-gold-light tabular-nums">({count})</span>}
      </a>
    );
  }

  return (
    <a
      href={href}
      aria-label={lang === 'es' ? `Mis favoritos (${count})` : `My favorites (${count})`}
      className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-ivory-300 bg-ivory-50 px-2.5 text-xs font-semibold text-navy-900 transition-colors hover:border-gold hover:text-bronze"
    >
      <Heart className={`h-4 w-4 ${count > 0 ? 'fill-gold text-bronze' : ''}`} />
      {count > 0 && <span className="font-mono text-xs text-bronze tabular-nums">{count}</span>}
    </a>
  );
}
