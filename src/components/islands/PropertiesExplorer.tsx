import { useEffect, useMemo, useState } from 'react';
import { Search, SlidersHorizontal, Waves, Car, Sparkles, X } from 'lucide-react';
import FavoriteButton from './FavoriteButton';
import type { PropertyCardData } from '../../lib/properties';
import type { Lang } from '../../lib/i18n';

interface Props {
  properties: PropertyCardData[];
  zones: string[];
  lang: Lang;
}

type SortKey = 'featured' | 'price-asc' | 'price-desc' | 'sqm-desc';

export default function PropertiesExplorer({ properties, zones, lang }: Props) {
  const [query, setQuery] = useState('');
  const [zone, setZone] = useState('');
  const [type, setType] = useState('');
  const [minBeds, setMinBeds] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [onlyBeachfront, setOnlyBeachfront] = useState(false);
  const [onlySeaView, setOnlySeaView] = useState(false);
  const [onlyPool, setOnlyPool] = useState(false);
  const [onlyGarage, setOnlyGarage] = useState(false);
  const [onlyPersonal, setOnlyPersonal] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('featured');
  const [visibleCount, setVisibleCount] = useState(18);

  // Sincronizar filtros iniciales desde la query string del buscador del Hero
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    setZone(params.get('zone') || '');
    setType(params.get('type') || '');
    setMinBeds(params.get('beds') || '');
    setMaxPrice(params.get('maxPrice') || '');
    setQuery(params.get('q') || '');
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const bedsNum = minBeds ? Number(minBeds) : 0;
    const maxPriceNum = maxPrice ? Number(maxPrice) : 0;

    const list = properties.filter((p) => {
      if (zone && p.zone !== zone) return false;
      if (type && p.propertyType !== type) return false;
      if (bedsNum > 0 && p.bedrooms < bedsNum) return false;
      if (maxPriceNum > 0 && (p.priceEur <= 0 || p.priceEur > maxPriceNum)) return false;
      if (onlyBeachfront && !p.beachfront) return false;
      if (onlySeaView && !p.seaView) return false;
      if (onlyPool && !p.hasPool) return false;
      if (onlyGarage && !p.hasGarage) return false;
      if (onlyPersonal && p.source !== 'personal') return false;
      if (q) {
        const hay = `${p.refCode} ${p.title} ${p.zone} ${p.typeLabel} ${p.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => (a.priceEur || Number.MAX_SAFE_INTEGER) - (b.priceEur || Number.MAX_SAFE_INTEGER));
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.priceEur - a.priceEur);
    }
    if (sortBy === 'sqm-desc') {
      return [...list].sort((a, b) => b.builtSqm - a.builtSqm);
    }
    return list;
  }, [properties, query, zone, type, minBeds, maxPrice, onlyBeachfront, onlySeaView, onlyPool, onlyGarage, onlyPersonal, sortBy]);

  const hasActiveFilters = Boolean(
    query || zone || type || minBeds || maxPrice || onlyBeachfront || onlySeaView || onlyPool || onlyGarage || onlyPersonal
  );

  function resetFilters() {
    setQuery('');
    setZone('');
    setType('');
    setMinBeds('');
    setMaxPrice('');
    setOnlyBeachfront(false);
    setOnlySeaView(false);
    setOnlyPool(false);
    setOnlyGarage(false);
    setOnlyPersonal(false);
    setVisibleCount(18);
  }

  const visible = filtered.slice(0, visibleCount);

  return (
    <div className="space-y-8">
      {/* Panel de filtros */}
      <div className="rounded-2xl border border-ivory-200 bg-surface p-5 shadow-xs sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <label className="flex flex-col gap-1.5 lg:col-span-2">
            <span className="text-[11px] font-semibold tracking-wider text-bronze uppercase">
              {lang === 'es' ? 'Referencia o palabra clave' : 'Ref. or keyword'}
            </span>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={lang === 'es' ? 'Ej. AP409, Skol, Imperator, terraza...' : 'e.g. AP409, beachfront, terrace...'}
                className="min-h-[44px] w-full rounded-lg border border-ivory-300 bg-ivory-50 pr-3 pl-9 text-sm text-ink placeholder:text-ink-muted/70"
              />
            </div>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold tracking-wider text-bronze uppercase">
              {lang === 'es' ? 'Zona' : 'Area'}
            </span>
            <select
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              className="min-h-[44px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm text-ink"
            >
              <option value="">{lang === 'es' ? 'Todas' : 'All'}</option>
              {zones.map((z) => (
                <option key={z} value={z}>{z}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold tracking-wider text-bronze uppercase">
              {lang === 'es' ? 'Tipología' : 'Type'}
            </span>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="min-h-[44px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm text-ink"
            >
              <option value="">{lang === 'es' ? 'Todas' : 'All'}</option>
              <option value="apartment">{lang === 'es' ? 'Apartamento / Piso' : 'Apartment'}</option>
              <option value="penthouse">{lang === 'es' ? 'Ático' : 'Penthouse'}</option>
              <option value="villa">{lang === 'es' ? 'Villa' : 'Villa'}</option>
              <option value="townhouse">{lang === 'es' ? 'Casa Adosada' : 'Townhouse'}</option>
              <option value="duplex">{lang === 'es' ? 'Dúplex' : 'Duplex'}</option>
              <option value="studio">{lang === 'es' ? 'Estudio' : 'Studio'}</option>
              <option value="commercial">{lang === 'es' ? 'Local' : 'Commercial'}</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold tracking-wider text-bronze uppercase">
              {lang === 'es' ? 'Dormitorios' : 'Bedrooms'}
            </span>
            <select
              value={minBeds}
              onChange={(e) => setMinBeds(e.target.value)}
              className="min-h-[44px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm text-ink"
            >
              <option value="">{lang === 'es' ? 'Cualquiera' : 'Any'}</option>
              <option value="1">1+</option>
              <option value="2">2+</option>
              <option value="3">3+</option>
              <option value="4">4+</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold tracking-wider text-bronze uppercase">
              {lang === 'es' ? 'Precio máx.' : 'Max price'}
            </span>
            <select
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className="min-h-[44px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm text-ink"
            >
              <option value="">{lang === 'es' ? 'Sin límite' : 'No limit'}</option>
              <option value="400000">€ 400.000</option>
              <option value="650000">€ 650.000</option>
              <option value="1000000">€ 1.000.000</option>
              <option value="2000000">€ 2.000.000</option>
              <option value="4000000">€ 4.000.000</option>
            </select>
          </label>
        </div>

        {/* Toggles rápidos + ordenación */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-ivory-200 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyPersonal((v) => !v)}
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition-colors ${
                onlyPersonal
                  ? 'btn-brand-gold'
                  : 'border-gold/50 bg-gold-soft text-bronze-dark hover:border-gold'
              }`}
            >
              ★ {lang === 'es' ? 'Destacadas Bobis' : 'Bobis Featured'}
            </button>
            <button
              type="button"
              onClick={() => setOnlyBeachfront((v) => !v)}
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                onlyBeachfront
                  ? 'border-navy-900 bg-navy-900 text-gold'
                  : 'border-ivory-300 bg-ivory-50 text-ink hover:border-gold'
              }`}
            >
              <Waves className="h-3.5 w-3.5" />
              {lang === 'es' ? 'Primera Línea' : 'Beachfront'}
            </button>
            <button
              type="button"
              onClick={() => setOnlySeaView((v) => !v)}
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                onlySeaView
                  ? 'border-navy-900 bg-navy-900 text-gold'
                  : 'border-ivory-300 bg-ivory-50 text-ink hover:border-gold'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {lang === 'es' ? 'Vistas al Mar' : 'Sea Views'}
            </button>
            <button
              type="button"
              onClick={() => setOnlyPool((v) => !v)}
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                onlyPool
                  ? 'border-navy-900 bg-navy-900 text-gold'
                  : 'border-ivory-300 bg-ivory-50 text-ink hover:border-gold'
              }`}
            >
              {lang === 'es' ? 'Piscina' : 'Pool'}
            </button>
            <button
              type="button"
              onClick={() => setOnlyGarage((v) => !v)}
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                onlyGarage
                  ? 'border-navy-900 bg-navy-900 text-gold'
                  : 'border-ivory-300 bg-ivory-50 text-ink hover:border-gold'
              }`}
            >
              <Car className="h-3.5 w-3.5" />
              {lang === 'es' ? 'Garaje' : 'Garage'}
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-full px-3 text-xs font-semibold text-bronze hover:underline"
              >
                <X className="h-3.5 w-3.5" />
                {lang === 'es' ? 'Limpiar filtros' : 'Clear filters'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-ink-muted" />
            <select
              aria-label={lang === 'es' ? 'Ordenar resultados' : 'Sort results'}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="min-h-[38px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-xs font-semibold text-ink"
            >
              <option value="featured">{lang === 'es' ? 'Destacadas primero' : 'Featured first'}</option>
              <option value="price-asc">{lang === 'es' ? 'Precio: menor a mayor' : 'Price: low to high'}</option>
              <option value="price-desc">{lang === 'es' ? 'Precio: mayor a menor' : 'Price: high to low'}</option>
              <option value="sqm-desc">{lang === 'es' ? 'Mayor superficie (m²)' : 'Largest area (m²)'}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Contador de resultados */}
      <div className="flex items-center justify-between text-sm text-ink-muted" aria-live="polite">
        <p>
          {lang === 'es' ? 'Mostrando ' : 'Showing '}
          <strong className="font-semibold text-navy-900 tabular-nums">{visible.length}</strong>
          {lang === 'es' ? ' de ' : ' of '}
          <strong className="font-semibold text-navy-900 tabular-nums">{filtered.length}</strong>
          {lang === 'es' ? ' propiedades en venta' : ' properties for sale'}
        </p>
      </div>

      {/* Estado vacío vs Grid lleno */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-ivory-200 bg-surface p-12 text-center">
          <p className="font-display text-xl font-semibold text-navy-900">
            {lang === 'es'
              ? 'No encontramos propiedades con esa combinación de filtros'
              : 'No properties match your current filters'}
          </p>
          <p className="mt-2 text-sm text-ink-muted">
            {lang === 'es'
              ? 'Prueba a ampliar el presupuesto o limpiar los filtros activos. También tenemos propiedades fuera de mercado (off-market).'
              : 'Try broadening your budget or clearing active filters. We also offer off-market properties.'}
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="btn-tactile mt-6 inline-flex min-h-[44px] cursor-pointer items-center rounded-lg bg-navy-900 px-5 text-sm font-semibold text-gold hover:bg-navy-800"
          >
            {lang === 'es' ? 'Ver todo el catálogo' : 'View full catalogue'}
          </button>
        </div>
      ) : (
        <>
          <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((p) => (
              <article
                key={p.slug}
                className={`group flex flex-col overflow-hidden rounded-2xl border bg-surface shadow-xs transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${
                  p.source === 'personal'
                    ? 'border-gold/55 ring-1 ring-gold/20 hover:border-gold'
                    : 'border-ivory-200 hover:border-gold/60'
                }`}
              >
                <a href={p.href} className="relative block aspect-[4/3] overflow-hidden bg-navy-900">
                  {p.coverImage ? (
                    <img
                      src={p.coverImage}
                      alt={`${p.title} — ${p.zone}, Marbella`}
                      width={640}
                      height={480}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-sm text-gold/70">
                      Bobis Marbella
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy-950/75 via-transparent to-navy-950/25" />

                  <div className="absolute top-3 right-3 z-10">
                    <FavoriteButton slug={p.slug} lang={lang} />
                  </div>

                  <div className="absolute top-3 left-3 flex max-w-[78%] flex-wrap gap-1.5">
                    {p.source === 'personal' && (
                      <span className="btn-brand-gold inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold tracking-wide uppercase shadow-sm">
                        ★ {lang === 'es' ? 'Destacada' : 'Featured'}
                      </span>
                    )}
                    <span className="rounded-md bg-navy-900/90 px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wider text-gold-light">
                      {p.refCode}
                    </span>
                    {p.beachfront && (
                      <span className="rounded-md border border-gold/50 bg-navy-900/85 px-2.5 py-1 text-[11px] font-semibold text-white">
                        {lang === 'es' ? 'Primera Línea' : 'Beachfront'}
                      </span>
                    )}
                  </div>

                  <div className="absolute right-3 bottom-3 left-3 flex items-end justify-between gap-2">
                    <p className="font-sans text-xl font-bold tracking-tight text-white tabular-nums">
                      {p.priceFormatted}
                    </p>
                    {p.photoCount > 0 && (
                      <span className="rounded-md bg-navy-950/75 px-2 py-0.5 text-[11px] font-medium text-white/90 tabular-nums">
                        {p.photoCount} {lang === 'es' ? 'fotos' : 'photos'}
                      </span>
                    )}
                  </div>
                </a>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold tracking-wider text-bronze uppercase">{p.zone}</span>
                    <span className="text-ink-muted">{p.typeLabel}</span>
                  </div>
                  <h2 className="mt-2 line-clamp-2 font-display text-lg font-semibold leading-snug text-navy-900 group-hover:text-bronze-dark">
                    <a href={p.href}>{p.title}</a>
                  </h2>
                  {p.summary && (
                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-muted">{p.summary}</p>
                  )}

                  <dl className="mt-4 grid grid-cols-3 gap-2 border-y border-ivory-200 py-3 text-center text-xs">
                    <div>
                      <dt className="text-ink-muted">{lang === 'es' ? 'Dorms.' : 'Beds'}</dt>
                      <dd className="mt-0.5 font-semibold text-navy-900 tabular-nums">{p.bedrooms}</dd>
                    </div>
                    <div className="border-x border-ivory-200">
                      <dt className="text-ink-muted">{lang === 'es' ? 'Baños' : 'Baths'}</dt>
                      <dd className="mt-0.5 font-semibold text-navy-900 tabular-nums">{p.bathrooms}</dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">{lang === 'es' ? 'Sup.' : 'Built'}</dt>
                      <dd className="mt-0.5 font-semibold text-navy-900 tabular-nums">
                        {p.builtSqm > 0 ? `${p.builtSqm} m²` : '—'}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-4 flex items-center gap-2 pt-1">
                    <a
                      href={p.href}
                      className="btn-tactile btn-brand-gold inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg px-4 text-sm font-bold"
                    >
                      {lang === 'es' ? 'Ver propiedad' : 'View property'}
                    </a>
                    <a
                      href={p.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-tactile inline-flex min-h-[44px] items-center justify-center rounded-lg border border-ivory-300 bg-ivory-50 px-3.5 text-sm font-semibold text-bronze hover:border-gold hover:bg-gold-soft"
                    >
                      WhatsApp
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {visible.length < filtered.length && (
            <div className="pt-4 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + 18)}
                className="btn-tactile inline-flex min-h-[48px] cursor-pointer items-center rounded-lg border border-navy-900 bg-surface px-8 text-sm font-semibold text-navy-900 hover:bg-navy-900 hover:text-gold"
              >
                {lang === 'es'
                  ? `Cargar más propiedades (${filtered.length - visible.length} restantes)`
                  : `Load more properties (${filtered.length - visible.length} remaining)`}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
