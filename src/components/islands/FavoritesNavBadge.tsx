import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { FAVORITES_EVENT, getFavoriteSlugs } from '../../lib/favorites';
import type { Lang } from '../../lib/i18n';

interface Props {
  lang: Lang;
}

export default function FavoritesNavBadge({ lang }: Props) {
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
