import { useEffect, useMemo, useState } from 'react';
import { Heart, Trash2, Printer, MessageCircle } from 'lucide-react';
import { FAVORITES_EVENT, clearFavorites, getFavoriteSlugs, toggleFavoriteSlug } from '../../lib/favorites';
import type { PropertyCardData } from '../../lib/properties';
import type { Lang } from '../../lib/i18n';

interface Props {
  properties: PropertyCardData[];
  whatsappNumber: string;
  lang: Lang;
}

export default function FavoritesView({ properties, whatsappNumber, lang }: Props) {
  const [slugs, setSlugs] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const sync = () => {
      setSlugs(getFavoriteSlugs());
      setHydrated(true);
    };
    sync();
    window.addEventListener(FAVORITES_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(FAVORITES_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const savedProperties = useMemo(() => {
    const map = new Map(properties.map((p) => [p.slug, p]));
    return slugs.map((s) => map.get(s)).filter((p): p is PropertyCardData => Boolean(p));
  }, [properties, slugs]);

  const shortlistWhatsAppUrl = useMemo(() => {
    const digits = whatsappNumber.replace(/[^\d]/g, '') || '34690379222';
    const lines = savedProperties.map((p) => `• ${p.refCode} — ${p.title} (${p.priceFormatted})`);
    const intro =
      lang === 'es'
        ? 'Hola Bobis Marbella, esta es mi selección de propiedades favoritas para solicitar información o visita:\n\n'
        : 'Hello Bobis Marbella, here is my shortlist of favorite properties for info or a viewing:\n\n';
    return `https://wa.me/${digits}?text=${encodeURIComponent(intro + lines.join('\n'))}`;
  }, [savedProperties, whatsappNumber, lang]);

  if (!hydrated) {
    return (
      <div className="rounded-2xl border border-ivory-200 bg-surface p-12 text-center text-sm text-ink-muted">
        {lang === 'es' ? 'Cargando tus propiedades favoritas...' : 'Loading your saved properties...'}
      </div>
    );
  }

  if (savedProperties.length === 0) {
    return (
      <div className="rounded-2xl border border-ivory-200 bg-surface p-12 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-gold-soft text-bronze">
          <Heart className="h-6 w-6" />
        </div>
        <h2 className="mt-4 font-display text-2xl font-semibold text-navy-900">
          {lang === 'es' ? 'Todavía no tienes propiedades guardadas' : 'You have no saved properties yet'}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
          {lang === 'es'
            ? 'Pulsa el corazón en cualquier vivienda del catálogo para crear tu selección personal y enviárnosla en un clic.'
            : 'Click the heart icon on any property in our catalogue to build your personal shortlist.'}
        </p>
        <a
          href={lang === 'es' ? '/propiedades' : '/en/properties'}
          className="btn-tactile mt-6 inline-flex min-h-[46px] items-center rounded-lg bg-navy-900 px-6 text-sm font-semibold text-gold hover:bg-navy-800"
        >
          {lang === 'es' ? 'Explorar propiedades en venta' : 'Browse properties for sale'}
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Barra superior de acciones sobre la selección */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gold/30 bg-navy-900 p-5 text-white">
        <div>
          <p className="font-mono text-xs tracking-wider text-gold uppercase">
            {lang === 'es' ? 'Tu Selección Personal' : 'Your Personal Shortlist'}
          </p>
          <p className="mt-1 text-sm text-white/85">
            {savedProperties.length}{' '}
            {lang === 'es'
              ? savedProperties.length === 1
                ? 'propiedad guardada'
                : 'propiedades guardadas'
              : savedProperties.length === 1
                ? 'saved property'
                : 'saved properties'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <a
            href={shortlistWhatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-tactile inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-gold px-5 text-sm font-bold text-navy-950 hover:bg-gold-hover"
          >
            <MessageCircle className="h-4 w-4" />
            {lang === 'es' ? 'Enviar selección por WhatsApp' : 'Send shortlist via WhatsApp'}
          </a>
          <button
            type="button"
            onClick={() => clearFavorites()}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/20 px-4 text-xs font-semibold text-white/85 hover:border-red-400 hover:text-red-300"
          >
            <Trash2 className="h-4 w-4" />
            {lang === 'es' ? 'Vaciar lista' : 'Clear all'}
          </button>
        </div>
      </div>

      {/* Grid de favoritos */}
      <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
        {savedProperties.map((p) => (
          <article
            key={p.slug}
            className="group flex flex-col overflow-hidden rounded-2xl border border-ivory-200 bg-surface shadow-xs"
          >
            <div className="relative aspect-[4/3] overflow-hidden bg-navy-900">
              <a href={p.href} className="block h-full w-full">
                {p.coverImage && (
                  <img
                    src={p.coverImage}
                    alt={p.title}
                    width={640}
                    height={480}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                )}
              </a>
              <button
                type="button"
                onClick={() => toggleFavoriteSlug(p.slug)}
                aria-label={lang === 'es' ? 'Quitar de favoritos' : 'Remove from favorites'}
                className="absolute top-3 right-3 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-gold bg-navy-900/95 text-gold shadow-md"
              >
                <Heart className="h-4 w-4 fill-gold text-gold" />
              </button>
              <span className="absolute top-3 left-3 rounded-md bg-navy-900/90 px-2.5 py-1 font-mono text-[11px] font-semibold text-gold">
                {p.refCode}
              </span>
              <p className="absolute right-3 bottom-3 left-3 font-sans text-xl font-bold text-white tabular-nums drop-shadow-xs">
                {p.priceFormatted}
              </p>
            </div>

            <div className="flex flex-1 flex-col p-5">
              <p className="text-xs font-semibold tracking-wider text-bronze uppercase">{p.zone}</p>
              <h2 className="mt-1.5 line-clamp-2 font-display text-lg font-semibold text-navy-900">
                <a href={p.href}>{p.title}</a>
              </h2>

              <dl className="mt-4 grid grid-cols-3 gap-2 border-y border-ivory-200 py-3 text-center text-xs">
                <div>
                  <dt className="text-ink-muted">{lang === 'es' ? 'Dorms.' : 'Beds'}</dt>
                  <dd className="font-semibold text-navy-900 tabular-nums">{p.bedrooms}</dd>
                </div>
                <div className="border-x border-ivory-200">
                  <dt className="text-ink-muted">{lang === 'es' ? 'Baños' : 'Baths'}</dt>
                  <dd className="font-semibold text-navy-900 tabular-nums">{p.bathrooms}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">{lang === 'es' ? 'Sup.' : 'Built'}</dt>
                  <dd className="font-semibold text-navy-900 tabular-nums">
                    {p.builtSqm > 0 ? `${p.builtSqm} m²` : '—'}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 flex flex-wrap gap-2">
                <a
                  href={p.href}
                  className="btn-tactile inline-flex min-h-[42px] flex-1 items-center justify-center rounded-lg bg-navy-900 px-4 text-xs font-semibold text-white hover:bg-navy-800"
                >
                  {lang === 'es' ? 'Ver ficha' : 'View'}
                </a>
                <a
                  href={`/window-card/${p.slug}?logo=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-xs font-semibold text-navy-900 hover:border-gold"
                >
                  <Printer className="h-3.5 w-3.5 text-bronze" />
                  PDF
                </a>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
