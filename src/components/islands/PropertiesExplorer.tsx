import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, SlidersHorizontal, Waves, Car, Sparkles, X, Loader2 } from 'lucide-react';
import FavoriteButton from './FavoriteButton';
import type { PropertyCardData } from '../../lib/properties';
import { PRICE_STEPS_50K, formatPriceEur, type Lang } from '../../lib/i18n';

interface Props {
  properties: PropertyCardData[];
  zones: string[];
  lang: Lang;
}

type SortKey = 'featured' | 'price-asc' | 'price-desc' | 'sqm-desc';
type SourceFilter = 'all' | 'personal' | 'resales';

function interleaveProperties(own: PropertyCardData[], resales: PropertyCardData[]): PropertyCardData[] {
  if (resales.length === 0) return own;
  if (own.length === 0) return resales;

  const result: PropertyCardData[] = [];
  let i = 0;
  let j = 0;

  // Primeras 2 filas (6 propiedades) con cartera propia destacada
  while (i < 6 && i < own.length) {
    result.push(own[i++]!);
  }

  // Después alternamos bloques de 3 de Resales y 3 propias para que ambas redes convivan desde la 1ª página
  while (i < own.length || j < resales.length) {
    for (let k = 0; k < 3 && j < resales.length; k++) {
      result.push(resales[j++]!);
    }
    for (let k = 0; k < 3 && i < own.length; k++) {
      result.push(own[i++]!);
    }
  }
  return result;
}

export default function PropertiesExplorer({ properties, zones, lang }: Props) {
  const [query, setQuery] = useState('');
  const [zone, setZone] = useState('');
  const [type, setType] = useState('');
  const [minBeds, setMinBeds] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [onlyBeachfront, setOnlyBeachfront] = useState(false);
  const [onlySeaView, setOnlySeaView] = useState(false);
  const [onlyPool, setOnlyPool] = useState(false);
  const [onlyGarage, setOnlyGarage] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('featured');
  const [visibleCount, setVisibleCount] = useState(18);
  const [hydrated, setHydrated] = useState(false);
  const [resalesItems, setResalesItems] = useState<PropertyCardData[]>([]);
  const [resalesPage, setResalesPage] = useState(1);
  const [resalesHasMore, setResalesHasMore] = useState(false);
  const [resalesLoading, setResalesLoading] = useState(false);
  const [resalesLoadingMore, setResalesLoadingMore] = useState(false);
  const loadMoreAbortRef = useRef<AbortController | null>(null);

  // Sincronizar filtros iniciales desde la query string del buscador del Hero
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const urlMinPrice = params.get('minPrice') || '';
    const urlMaxPrice = params.get('maxPrice') || '';
    setZone(params.get('zone') || '');
    setType(params.get('type') || '');
    setMinBeds(params.get('beds') || '');
    setMinPrice(urlMinPrice);
    setMaxPrice(urlMaxPrice);
    setQuery(params.get('q') || '');
    if (urlMinPrice || urlMaxPrice) {
      setSortBy('price-asc');
    }
    setHydrated(true);
  }, []);

  function buildResalesSearchUrl(pageNum: number): string {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (zone) params.set('zone', zone);
    if (type) params.set('type', type);
    if (minBeds) params.set('beds', minBeds);
    if (minPrice) params.set('minPrice', minPrice);
    if (maxPrice) params.set('maxPrice', maxPrice);
    if (onlyBeachfront) params.set('onlyBeachfront', '1');
    if (onlySeaView) params.set('onlySeaView', '1');
    if (onlyPool) params.set('onlyPool', '1');
    if (onlyGarage) params.set('onlyGarage', '1');
    params.set('sortBy', sortBy);
    params.set('page', String(pageNum));
    params.set('lang', lang);
    return `/api/resales/search?${params.toString()}`;
  }

  useEffect(() => {
    if (!hydrated) return;

    if (loadMoreAbortRef.current) {
      loadMoreAbortRef.current.abort();
      loadMoreAbortRef.current = null;
    }

    setVisibleCount(18);

    if (sourceFilter === 'personal') {
      setResalesItems([]);
      setResalesPage(1);
      setResalesHasMore(false);
      setResalesLoading(false);
      setResalesLoadingMore(false);
      return;
    }

    const controller = new AbortController();
    setResalesItems([]);
    setResalesPage(1);
    setResalesHasMore(false);
    setResalesLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(buildResalesSearchUrl(1), { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          ok?: boolean;
          items?: PropertyCardData[];
          hasMore?: boolean;
        };
        if (controller.signal.aborted) return;
        setResalesItems(Array.isArray(data.items) ? data.items : []);
        setResalesPage(1);
        setResalesHasMore(Boolean(data.hasMore));
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setResalesItems([]);
        setResalesHasMore(false);
      } finally {
        if (!controller.signal.aborted) {
          setResalesLoading(false);
          setResalesLoadingMore(false);
        }
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    hydrated,
    query,
    zone,
    type,
    minBeds,
    minPrice,
    maxPrice,
    onlyBeachfront,
    onlySeaView,
    onlyPool,
    onlyGarage,
    sourceFilter,
    sortBy,
    lang,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const bedsNum = minBeds ? Number(minBeds) : 0;
    const minPriceNum = minPrice ? Number(minPrice) : 0;
    const maxPriceNum = maxPrice ? Number(maxPrice) : 0;

    const list = properties.filter((p) => {
      if (zone && p.zone !== zone) return false;
      if (type && p.propertyType !== type) return false;
      if (bedsNum > 0 && p.bedrooms < bedsNum) return false;
      if (minPriceNum > 0 && (p.priceEur <= 0 || p.priceEur < minPriceNum)) return false;
      if (maxPriceNum > 0 && (p.priceEur <= 0 || p.priceEur > maxPriceNum)) return false;
      if (onlyBeachfront && !p.beachfront) return false;
      if (onlySeaView && !p.seaView) return false;
      if (onlyPool && !p.hasPool) return false;
      if (onlyGarage && !p.hasGarage) return false;
      if (sourceFilter === 'personal' && p.source !== 'personal') return false;
      if (sourceFilter === 'resales' && p.source !== 'resales') return false;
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
  }, [properties, query, zone, type, minBeds, minPrice, maxPrice, onlyBeachfront, onlySeaView, onlyPool, onlyGarage, sourceFilter, sortBy]);

  const hasActiveFilters = Boolean(
    query || zone || type || minBeds || minPrice || maxPrice || onlyBeachfront || onlySeaView || onlyPool || onlyGarage || sourceFilter !== 'all'
  );

  function resetFilters() {
    setQuery('');
    setZone('');
    setType('');
    setMinBeds('');
    setMinPrice('');
    setMaxPrice('');
    setOnlyBeachfront(false);
    setOnlySeaView(false);
    setOnlyPool(false);
    setOnlyGarage(false);
    setSourceFilter('all');
    setVisibleCount(18);
  }

  const combined = useMemo(() => {
    if (sourceFilter === 'personal') return filtered;

    const sortList = (items: PropertyCardData[]) => {
      if (sortBy === 'price-asc') {
        return [...items].sort((a, b) => (a.priceEur || Number.MAX_SAFE_INTEGER) - (b.priceEur || Number.MAX_SAFE_INTEGER));
      }
      if (sortBy === 'price-desc') {
        return [...items].sort((a, b) => b.priceEur - a.priceEur);
      }
      if (sortBy === 'sqm-desc') {
        return [...items].sort((a, b) => b.builtSqm - a.builtSqm);
      }
      return items;
    };

    if (sourceFilter === 'resales') {
      return sortList(resalesItems);
    }

    if (resalesItems.length === 0) return filtered;

    const seenRefs = new Set(filtered.map((p) => p.refCode.trim().toUpperCase()));
    const extraResales = resalesItems.filter((p) => {
      const key = p.refCode.trim().toUpperCase();
      if (!key || seenRefs.has(key)) return false;
      seenRefs.add(key);
      return true;
    });

    if (sortBy !== 'featured') {
      return sortList([...filtered, ...extraResales]);
    }
    return interleaveProperties(filtered, extraResales);
  }, [filtered, resalesItems, sourceFilter, sortBy]);

  const visible = combined.slice(0, visibleCount);

  async function handleLoadMore() {
    const nextVisible = visibleCount + 18;
    setVisibleCount(nextVisible);

    if (sourceFilter !== 'personal' && resalesHasMore && !resalesLoadingMore && nextVisible >= combined.length) {
      const nextPage = resalesPage + 1;
      const controller = new AbortController();
      loadMoreAbortRef.current = controller;
      setResalesLoadingMore(true);
      try {
        const res = await fetch(buildResalesSearchUrl(nextPage), { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          items?: PropertyCardData[];
          hasMore?: boolean;
        };
        if (controller.signal.aborted) return;
        const nextItems = Array.isArray(data.items) ? data.items : [];
        setResalesItems((prev) => {
          const seen = new Set(prev.map((item) => item.refCode.trim().toUpperCase()));
          const uniqueNext = nextItems.filter((item) => {
            const key = item.refCode.trim().toUpperCase();
            if (!key || seen.has(key)) return false;
            seen.add(key);
            return true;
          });
          return [...prev, ...uniqueNext];
        });
        setResalesPage(nextPage);
        setResalesHasMore(Boolean(data.hasMore));
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setResalesHasMore(false);
        }
      } finally {
        if (!controller.signal.aborted) {
          setResalesLoadingMore(false);
        }
      }
    }
  }

  return (
    <div className="space-y-8">
      {/* Panel de filtros */}
      <div className="rounded-2xl border border-ivory-200 bg-surface p-5 shadow-xs sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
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
              {lang === 'es' ? 'Precio desde' : 'Min price'}
            </span>
            <select
              value={minPrice}
              onChange={(e) => {
                const next = e.target.value;
                setMinPrice(next);
                if (next && sortBy === 'featured') setSortBy('price-asc');
              }}
              className="min-h-[44px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm text-ink tabular-nums"
            >
              <option value="">{lang === 'es' ? 'Desde...' : 'From...'}</option>
              {PRICE_STEPS_50K.map((val) => (
                <option key={val} value={val}>
                  {formatPriceEur(val, lang)}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold tracking-wider text-bronze uppercase">
              {lang === 'es' ? 'Precio hasta' : 'Max price'}
            </span>
            <select
              value={maxPrice}
              onChange={(e) => {
                const next = e.target.value;
                setMaxPrice(next);
                if (next && sortBy === 'featured') setSortBy('price-asc');
              }}
              className="min-h-[44px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm text-ink tabular-nums"
            >
              <option value="">{lang === 'es' ? 'Hasta...' : 'Up to...'}</option>
              {PRICE_STEPS_50K.map((val) => (
                <option key={val} value={val}>
                  {formatPriceEur(val, lang)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Toggles rápidos + ordenación */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-ivory-200 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSourceFilter('all')}
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${sourceFilter === 'all'
                ? 'border-navy-900 bg-navy-900 text-gold'
                : 'border-ivory-300 bg-ivory-50 text-ink hover:border-gold'
                }`}
            >
              {lang === 'es' ? 'Todas' : 'All'}
            </button>
            <button
              type="button"
              onClick={() => setSourceFilter((v) => (v === 'personal' ? 'all' : 'personal'))}
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition-colors ${sourceFilter === 'personal'
                ? 'btn-brand-gold'
                : 'border-gold/50 bg-gold-soft text-bronze-dark hover:border-gold'
                }`}
            >
              ★ {lang === 'es' ? 'Destacadas Bobis' : 'Bobis Featured'}
            </button>
            <button
              type="button"
              onClick={() => setSourceFilter((v) => (v === 'resales' ? 'all' : 'resales'))}
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${sourceFilter === 'resales'
                ? 'border-navy-900 bg-navy-900 text-gold'
                : 'border-ivory-300 bg-ivory-50 text-ink hover:border-gold'
                }`}
            >
              {lang === 'es' ? 'Red Resales' : 'Resales Network'}
            </button>
            <button
              type="button"
              onClick={() => setOnlyBeachfront((v) => !v)}
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${onlyBeachfront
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
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${onlySeaView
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
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${onlyPool
                ? 'border-navy-900 bg-navy-900 text-gold'
                : 'border-ivory-300 bg-ivory-50 text-ink hover:border-gold'
                }`}
            >
              {lang === 'es' ? 'Piscina' : 'Pool'}
            </button>
            <button
              type="button"
              onClick={() => setOnlyGarage((v) => !v)}
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${onlyGarage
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

      {/* Indicador discreto de búsqueda en red Resales Online */}
      {resalesLoading && (
        <div className="flex items-center gap-2 text-xs font-medium text-ink-muted" aria-live="polite">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-bronze" />
          <span>
            {lang === 'es'
              ? 'Buscando propiedades en cartera propia y red Resales Online...'
              : 'Searching direct portfolio and Resales Online network...'}
          </span>
        </div>
      )}

      {/* Estado vacío vs Grid lleno */}
      {combined.length === 0 && !resalesLoading ? (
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
                className={`group relative flex h-full flex-col rounded-2xl border bg-surface shadow-xs transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${p.source === 'personal'
                  ? 'border-gold/45 hover:border-gold'
                  : 'border-ivory-200 hover:border-gold/60'
                  }`}
              >
                {p.source === 'personal' && (
                  <span className="ribbon-destacado pointer-events-none absolute -top-2.5 left-0 z-20 inline-flex items-center py-1.5 pr-5 pl-3.5 text-xs font-semibold tracking-wide text-white shadow-md">
                    {lang === 'es' ? 'Destacado' : 'Featured'}
                  </span>
                )}

                <a href={p.href} className="relative block aspect-[4/3] shrink-0 overflow-hidden rounded-t-2xl bg-navy-900">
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
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/15" />

                  {p.status === 'sold' && (
                    <div className="pointer-events-none absolute inset-x-0 top-1/2 z-[15] -translate-y-1/2 -rotate-6 scale-110 border-y border-white/45 bg-[#9E1C28]/78 py-2 text-center shadow-lg backdrop-blur-[4px]">
                      <span className="font-display text-sm font-bold tracking-[0.28em] text-white uppercase drop-shadow-xs sm:text-base">
                        {lang === 'es' ? 'Vendida' : 'Sold'}
                      </span>
                    </div>
                  )}
                  {p.status === 'reserved' && (
                    <div className="pointer-events-none absolute inset-x-0 top-1/2 z-[15] -translate-y-1/2 -rotate-6 scale-110 border-y border-gold-light/60 bg-[#8F641B]/78 py-2 text-center shadow-lg backdrop-blur-[4px]">
                      <span className="font-display text-sm font-bold tracking-[0.26em] text-white uppercase drop-shadow-xs sm:text-base">
                        {lang === 'es' ? 'Reservada' : 'Reserved'}
                      </span>
                    </div>
                  )}

                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                    <span className="draw-frame-btn">
                      <span className="draw-frame-sides" aria-hidden="true" />
                      {lang === 'es' ? 'Ver propiedad' : 'View property'}
                    </span>
                  </div>

                  <div className="absolute top-3 right-3 z-20">
                    <FavoriteButton slug={p.slug} lang={lang} />
                  </div>

                  <div className="absolute right-3 bottom-3 left-3 flex items-end justify-between gap-2">
                    <div>
                      <div className="mb-1 flex flex-wrap gap-1.5">
                        <span className="rounded bg-[#1D1B19]/80 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-gold-light">
                          {p.refCode}
                        </span>
                        {p.beachfront && (
                          <span className="rounded border border-white/30 bg-[#1D1B19]/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                            {lang === 'es' ? 'Primera Línea' : 'Beachfront'}
                          </span>
                        )}
                      </div>
                      <p className="font-sans text-xl font-bold tracking-tight text-white tabular-nums">
                        {p.priceFormatted}
                      </p>
                    </div>
                    {p.photoCount > 1 && (
                      <span className="rounded bg-[#1D1B19]/75 px-2 py-0.5 text-[11px] font-medium text-white/90 tabular-nums">
                        {p.photoCount} {lang === 'es' ? 'fotos' : 'photos'}
                      </span>
                    )}
                  </div>
                </a>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold tracking-wider text-bronze uppercase">
                      <svg className="h-3.5 w-3.5 text-gold" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" />
                      </svg>
                      {p.zone}
                    </span>
                    <span className="text-ink-muted">{p.typeLabel}</span>
                  </div>
                  <h2 className="mt-2 line-clamp-2 min-h-[3.25rem] font-display text-lg font-semibold leading-snug text-navy-900 group-hover:text-bronze-dark">
                    <a href={p.href}>{p.title}</a>
                  </h2>
                  <p className="mt-2 line-clamp-2 min-h-[2.6rem] text-sm leading-relaxed text-ink-muted">{p.summary}</p>

                  <div className="mt-auto pt-4">
                    <dl className="grid grid-cols-3 gap-2 border-y border-ivory-200 py-3 text-center text-xs">
                      <div className="flex flex-col items-center gap-0.5">
                        <dt className="inline-flex items-center gap-1 text-ink-muted">
                          <svg className="h-3.5 w-3.5 text-gold" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M7 13c1.66 0 3-1.34 3-3S8.66 7 7 7s-3 1.34-3 3 1.34 3 3 3zm12-6h-8v7H3V5H1v15h2v-3h18v3h2v-9a4 4 0 0 0-4-4z" />
                          </svg>
                          <span>{lang === 'es' ? 'Dorms.' : 'Beds'}</span>
                        </dt>
                        <dd className="font-semibold text-navy-900 tabular-nums">{p.bedrooms}</dd>
                      </div>
                      <div className="flex flex-col items-center gap-0.5 border-x border-ivory-200">
                        <dt className="inline-flex items-center gap-1 text-ink-muted">
                          <svg className="h-3.5 w-3.5 text-gold" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M7 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm13 6H4v-2a3 3 0 0 1 3-3h1v2H7a1 1 0 0 0-1 1v1h14a2 2 0 0 1 2 2v2a4 4 0 0 1-3 3.87V21h-2v-1H7v1H5v-1.13A4 4 0 0 1 2 16v-2a1 1 0 0 1 1-1h17z" />
                          </svg>
                          <span>{lang === 'es' ? 'Baños' : 'Baths'}</span>
                        </dt>
                        <dd className="font-semibold text-navy-900 tabular-nums">{p.bathrooms}</dd>
                      </div>
                      <div className="flex flex-col items-center gap-0.5">
                        <dt className="inline-flex items-center gap-1 text-ink-muted">
                          <svg className="h-3.5 w-3.5 text-gold" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M3 5v14a2 2 0 0 0 2 2h14v-4h-3v-2h3v-3h-2v-2h2V7h-3V5h3V3H5a2 2 0 0 0-2 2zm4 2h2v2H7V7zm0 4h2v2H7v-2zm0 4h2v2H7v-2z" />
                          </svg>
                          <span>{lang === 'es' ? 'Sup.' : 'Built'}</span>
                        </dt>
                        <dd className="font-semibold text-navy-900 tabular-nums">
                          {p.builtSqm > 0 ? `${p.builtSqm} m²` : '—'}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-4 flex items-center gap-2">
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
                </div>
              </article>
            ))}
          </div>

          {(visible.length < combined.length || (sourceFilter !== 'personal' && resalesHasMore)) && (
            <div className="pt-4 text-center">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={resalesLoadingMore}
                className="btn-tactile inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-lg border border-navy-900 bg-surface px-8 text-sm font-semibold text-navy-900 hover:bg-navy-900 hover:text-gold disabled:cursor-wait disabled:opacity-60"
              >
                {resalesLoadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {lang === 'es'
                    ? 'Cargar más propiedades'
                    : 'Load more properties'}
                </span>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
