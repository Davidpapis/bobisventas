import { useEffect, useState } from 'react';
import { MapPin, Home, BedDouble, Euro, Search } from 'lucide-react';
import type { Lang } from '../../lib/i18n';

interface ZoneOption {
  zone: string;
  count: number;
}

interface Props {
  lang: Lang;
  headline: string;
  subheadline: string;
  totalCount: number;
  zones: ZoneOption[];
  featuredSeaPhoto: string;
  propsHref: string;
}

export default function HeroReelBobis({
  lang,
  headline,
  subheadline,
  totalCount,
  zones,
  featuredSeaPhoto,
  propsHref,
}: Props) {
  const slides = [
    {
      src: '/images/hero/playa-marbella.jpg',
      tagEs: 'Primera Línea de Playa',
      tagEn: 'Beachfront Living',
      altEs: 'Playa soleada de Marbella frente al Mediterráneo',
      altEn: 'Sunny Marbella beachfront on the Mediterranean',
    },
    {
      src: '/images/hero/golf-marbella.jpg',
      tagEs: 'Villas & Golf',
      tagEn: 'Villas & Golf',
      altEs: 'Campos de golf exclusivos en Marbella y la Costa del Sol',
      altEn: 'Exclusive golf courses in Marbella Costa del Sol',
    },
    {
      src: '/images/hero/paseo-maritimo.jpg',
      tagEs: 'Paseo Marítimo',
      tagEn: 'Seafront Promenade',
      altEs: 'Paseo Marítimo de Marbella con palmeras y vistas al mar',
      altEn: 'Marbella seafront promenade with palm trees',
    },
    {
      src: featuredSeaPhoto || '/images/rentals/2-dormitorios/01.jpg',
      tagEs: 'Áticos & Terrazas',
      tagEn: 'Penthouses & Terraces',
      altEs: 'Propiedades exclusivas con vistas al mar en Marbella',
      altEn: 'Exclusive sea-view properties in Marbella',
    },
  ];

  const [active, setActive] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setActive((prev) => (prev + 1) % slides.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [slides.length]);

  return (
    <section className="relative z-20 flex min-h-[calc(100svh-124px)] flex-col justify-between overflow-hidden bg-navy-900">
      {/* 4 escenas cinematográficas luminosas con Ken Burns suave */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {slides.map((slide, idx) => (
          <div
            key={slide.src}
            className={`absolute inset-0 transition-opacity duration-1000 ${
              idx === active ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <img
              src={slide.src}
              alt={lang === 'es' ? slide.altEs : slide.altEn}
              loading={idx === 0 ? 'eager' : 'lazy'}
              className={`h-full w-full object-cover transition-transform duration-[6500ms] ease-out ${
                idx === active ? 'scale-108' : 'scale-100'
              }`}
            />
          </div>
        ))}
        {/* Velo luminoso suave: mantiene el cielo azul y el sol vivos con texto 100% legible */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#0E2842]/50 via-[#0E2842]/22 to-[#0E2842]/68" />
      </div>

      {/* Bloque central editorial */}
      <div className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-4 pt-12 pb-8 text-center sm:px-6 lg:px-8">
        <p className="inline-flex items-center gap-2 rounded-full border border-white/45 bg-white/18 px-4 py-1.5 text-xs font-bold tracking-[0.18em] text-white uppercase backdrop-blur-md">
          <span className="h-2 w-2 animate-pulse rounded-full bg-gold" aria-hidden="true" />
          {lang === 'es' ? 'Mediterráneo · Playa · Golf · Desde 1975' : 'Mediterranean · Beach · Golf · Since 1975'}
        </p>

        <h1 className="mt-5 max-w-4xl font-display text-4xl leading-[1.08] font-semibold text-white drop-shadow-md sm:text-5xl lg:text-6xl">
          {headline}
        </h1>

        <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/95 drop-shadow-xs sm:text-lg">
          {subheadline}
        </p>

        {/* Buscador de Ventas flotante en cristal blanco luminoso */}
        <form
          action={propsHref}
          method="get"
          className="mt-9 w-full max-w-5xl rounded-2xl border border-white/70 bg-white/95 p-4 text-left text-ink shadow-2xl backdrop-blur-md sm:p-5"
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="flex flex-col gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wider text-bronze uppercase">
                <MapPin className="h-3.5 w-3.5 text-gold" />
                {lang === 'es' ? 'Zona' : 'Area'}
              </span>
              <select
                name="zone"
                className="min-h-[46px] rounded-xl border border-ivory-300 bg-ivory-50 px-3 text-sm font-medium text-navy-900"
              >
                <option value="">{lang === 'es' ? 'Todas las zonas' : 'All areas'}</option>
                {zones.map((z) => (
                  <option key={z.zone} value={z.zone}>
                    {z.zone} ({z.count})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wider text-bronze uppercase">
                <Home className="h-3.5 w-3.5 text-gold" />
                {lang === 'es' ? 'Tipología' : 'Type'}
              </span>
              <select
                name="type"
                className="min-h-[46px] rounded-xl border border-ivory-300 bg-ivory-50 px-3 text-sm font-medium text-navy-900"
              >
                <option value="">{lang === 'es' ? 'Todos los tipos' : 'All types'}</option>
                <option value="apartment">{lang === 'es' ? 'Apartamento / Piso' : 'Apartment'}</option>
                <option value="penthouse">{lang === 'es' ? 'Ático / Ático-Dúplex' : 'Penthouse'}</option>
                <option value="villa">{lang === 'es' ? 'Villa / Chalet' : 'Villa'}</option>
                <option value="townhouse">{lang === 'es' ? 'Casa Adosada' : 'Townhouse'}</option>
                <option value="duplex">{lang === 'es' ? 'Dúplex' : 'Duplex'}</option>
                <option value="studio">{lang === 'es' ? 'Estudio' : 'Studio'}</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wider text-bronze uppercase">
                <BedDouble className="h-3.5 w-3.5 text-gold" />
                {lang === 'es' ? 'Dormitorios' : 'Bedrooms'}
              </span>
              <select
                name="beds"
                className="min-h-[46px] rounded-xl border border-ivory-300 bg-ivory-50 px-3 text-sm font-medium text-navy-900"
              >
                <option value="">{lang === 'es' ? 'Cualquiera' : 'Any'}</option>
                <option value="1">1+</option>
                <option value="2">2+</option>
                <option value="3">3+</option>
                <option value="4">4+</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wider text-bronze uppercase">
                <Euro className="h-3.5 w-3.5 text-gold" />
                {lang === 'es' ? 'Precio Máx.' : 'Max Price'}
              </span>
              <select
                name="maxPrice"
                className="min-h-[46px] rounded-xl border border-ivory-300 bg-ivory-50 px-3 text-sm font-medium text-navy-900"
              >
                <option value="">{lang === 'es' ? 'Sin límite' : 'No limit'}</option>
                <option value="500000">€ 500.000</option>
                <option value="850000">€ 850.000</option>
                <option value="1500000">€ 1.500.000</option>
                <option value="3000000">€ 3.000.000</option>
              </select>
            </label>

            <div className="flex items-end">
              <button
                type="submit"
                className="btn-tactile btn-shimmer btn-brand-gold inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold"
              >
                <Search className="h-4 w-4 text-navy-950" />
                <span>{lang === 'es' ? `Buscar (${totalCount})` : `Search (${totalCount})`}</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Pie del Hero: 4 píldoras interactivas de escena + línea animada de scroll */}
      <div className="relative mx-auto flex w-full max-w-5xl flex-col items-center gap-4 px-4 pb-6">
        <div className="flex flex-wrap items-center justify-center gap-2" role="tablist" aria-label="Escenas de Marbella">
          {slides.map((s, idx) => (
            <button
              key={s.src}
              type="button"
              role="tab"
              aria-selected={idx === active}
              onClick={() => setActive(idx)}
              className={`btn-tactile cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold backdrop-blur-md transition-all ${
                idx === active
                  ? 'bg-white text-navy-900 shadow-md'
                  : 'border border-white/40 bg-navy-950/35 text-white hover:bg-white/25'
              }`}
            >
              {lang === 'es' ? s.tagEs : s.tagEn}
            </button>
          ))}
        </div>

        <a
          href="#destacadas"
          aria-label={lang === 'es' ? 'Ver propiedades destacadas' : 'Scroll to featured properties'}
          className="group flex flex-col items-center"
        >
          <span className="relative block h-9 w-[1.5px] overflow-hidden rounded-full bg-white/30">
            <span className="hero-scroll-line absolute inset-x-0 top-0 block h-4 w-full rounded-full bg-white" />
          </span>
        </a>
      </div>
    </section>
  );
}
