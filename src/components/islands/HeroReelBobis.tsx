import { useEffect, useState } from 'react';
import { MapPin, Home, BedDouble, Euro, Search, ArrowRight } from 'lucide-react';
import { PRICE_STEPS_50K, formatPriceEur, type Lang } from '../../lib/i18n';

interface ZoneOption {
  zone: string;
  count: number;
}

interface Props {
  lang: Lang;
  subheadline: string;
  totalCount: number;
  zones: ZoneOption[];
  featuredSeaPhoto: string;
  propsHref: string;
}

export default function HeroReelBobis({
  lang,
  subheadline,
  totalCount: _totalCount,
  zones,
  featuredSeaPhoto,
  propsHref,
}: Props) {
  const slides = [
    {
      src: '/images/hero/playa-marbella.jpg',
      tagEs: 'Playa',
      tagEn: 'Beachfront',
      badgeEs: 'Inmobiliaria en Marbella · Desde 1975',
      badgeEn: 'Marbella Real Estate · Since 1975',
      titleLine1Es: 'Despierta cada día',
      titleHighlightEs: 'con vistas al mar',
      titleLine1En: 'Wake Up Every Day',
      titleHighlightEn: 'With Sea Views',
      subtitleEs:
        'Apartamentos frente al mar y viviendas luminosas en primera línea de playa en Marbella.',
      subtitleEn:
        'Beachfront apartments and sunlit Mediterranean homes right on the Marbella coastline.',
    },
    {
      src: '/images/hero/golf-marbella.jpg',
      tagEs: 'Golf',
      tagEn: 'Golf',
      badgeEs: '320 días de sol · Valle del Golf',
      badgeEn: '320 Days of Sun · Golf Valley',
      titleLine1Es: 'Marbella: sol, golf',
      titleHighlightEs: 'y calidad de vida',
      titleLine1En: 'Marbella: Sunshine,',
      titleHighlightEn: 'Golf & Lifestyle',
      subtitleEs:
        'Vive rodeado de los mejores campos de golf, clima privilegiado todo el año y un entorno internacional único.',
      subtitleEn:
        'Live surrounded by world-class golf courses, year-round sunshine, and a vibrant international community.',
    },
    {
      src: '/images/hero/paseo-maritimo.jpg',
      tagEs: 'Paseo Marítimo',
      tagEn: 'Promenade',
      badgeEs: 'Estilo de vida · Paseo Marítimo',
      badgeEn: 'Lifestyle · Seafront Promenade',
      titleLine1Es: 'El privilegio de vivir',
      titleHighlightEs: 'junto al paseo marítimo',
      titleLine1En: 'Mediterranean Living',
      titleHighlightEn: 'Steps From the Sea',
      subtitleEs:
        'Salir a caminar frente al mar, disfrutar de la gastronomía y tener el centro de Marbella a un paso.',
      subtitleEn:
        'Morning walks by the sea, fine dining, beach clubs, and the heart of Marbella right at your doorstep.',
    },
    {
      src: featuredSeaPhoto || '/images/rentals/2-dormitorios/01.jpg',
      tagEs: 'Áticos y Villas',
      tagEn: 'Penthouses & Villas',
      badgeEs: 'Desde 1975 · Asesoramiento personal',
      badgeEn: 'Since 1975 · Personal Advisory',
      titleLine1Es: 'Áticos, villas y hogares',
      titleHighlightEs: 'para disfrutar Marbella',
      titleLine1En: 'Penthouses, Villas &',
      titleHighlightEn: 'Homes to Love',
      subtitleEs:
        'Más de 50 años acompañando a compradores y propietarios con trato cercano, claridad y total confianza.',
      subtitleEn:
        'Over 50 years guiding buyers and homeowners in Marbella with personal care and total transparency.',
    },
  ];

  const [active, setActive] = useState(0);
  const [prevActive, setPrevActive] = useState<number | null>(null);
  const [runKeys, setRunKeys] = useState<number[]>([1, 0, 0, 0]);

  function goToSlide(nextIdx: number) {
    setActive((current) => {
      if (current === nextIdx) return current;
      setPrevActive(current);
      setRunKeys((prev) => prev.map((v, i) => (i === nextIdx ? v + 1 : v)));
      return nextIdx;
    });
  }

  useEffect(() => {
    const id = window.setInterval(() => {
      setActive((current) => {
        const nextIdx = (current + 1) % slides.length;
        setPrevActive(current);
        setRunKeys((prev) => prev.map((v, i) => (i === nextIdx ? v + 1 : v)));
        return nextIdx;
      });
    }, 6200);
    return () => window.clearInterval(id);
  }, [slides.length]);

  const currentSlide = slides[active] ?? slides[0]!;
  const sellHref = lang === 'es' ? '/quieres-vender-tu-casa-en-marbella' : '/en/sell-your-property';

  return (
    <section className="relative z-20 -mt-[88px] bg-[#F5F1E9] pb-10">
      <style>{`
        @keyframes bobisKenBurns {
          from { transform: scale(1); }
          to { transform: scale(1.09); }
        }
        @keyframes bobisTitleReveal {
          0% {
            opacity: 0;
            transform: translateY(18px);
            filter: blur(4px);
          }
          100% {
            opacity: 1;
            transform: translateY(0);
            filter: blur(0);
          }
        }
        .bobis-ken-burns {
          animation: bobisKenBurns 9s linear forwards;
          will-change: transform;
        }
        .bobis-reveal-1 {
          animation: bobisTitleReveal 650ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .bobis-reveal-2 {
          animation: bobisTitleReveal 780ms cubic-bezier(0.22, 1, 0.36, 1) 110ms both;
        }
        .bobis-reveal-3 {
          animation: bobisTitleReveal 820ms cubic-bezier(0.22, 1, 0.36, 1) 220ms both;
        }
        @media (prefers-reduced-motion: reduce) {
          .bobis-ken-burns,
          .bobis-reveal-1,
          .bobis-reveal-2,
          .bobis-reveal-3 {
            animation: none;
          }
        }
      `}</style>
      {/* Hero inmersivo: sube por detrás del Header transparente y remata con onda orgánica curva */}
      <div className="relative overflow-hidden">
        {/* Fotografía 100% clara y visible (contenedor aislado z-0 para no tapar nunca la onda) */}
        <div className="pointer-events-none absolute inset-0 z-0 isolate overflow-hidden" aria-hidden="true">
          {slides.map((slide, idx) => {
            const isCurrent = idx === active;
            const isLeaving = idx === prevActive && !isCurrent;
            const keepAnimating = isCurrent || isLeaving;
            return (
              <div
                key={slide.src}
                className={`absolute inset-0 transition-opacity duration-[1600ms] ease-in-out ${
                  isCurrent ? 'z-[2] opacity-100' : isLeaving ? 'z-[1] opacity-0' : 'z-0 opacity-0'
                }`}
              >
                <img
                  key={`${slide.src}-${runKeys[idx] ?? 0}`}
                  src={slide.src}
                  alt={`Marbella — ${slide.tagEs}`}
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  className={`h-full w-full object-cover object-center ${
                    keepAnimating ? 'bobis-ken-burns' : 'scale-100'
                  }`}
                />
              </div>
            );
          })}

          {/* Halo radial muy ligero solo detrás del texto izquierdo para mantener la foto totalmente nítida */}
          <div
            className="absolute inset-0 z-[3]"
            style={{
              background:
                'radial-gradient(ellipse 58% 72% at 22% 46%, rgba(250,247,241,0.78) 0%, rgba(250,247,241,0.36) 52%, rgba(250,247,241,0) 84%)',
            }}
          />
          <div className="absolute inset-x-0 top-0 z-[3] h-28 bg-gradient-to-b from-white/55 via-white/20 to-transparent" />

          {/* Trazo arquitectónico curvo fino decorativo en el lateral izquierdo */}
          <svg
            viewBox="0 0 320 520"
            fill="none"
            className="absolute top-12 left-0 z-[3] hidden h-[440px] w-auto opacity-45 lg:block"
          >
            <path
              d="M-40 20 C 140 80, 150 260, -20 420"
              stroke="#C99D4E"
              strokeWidth="1.2"
            />
          </svg>
        </div>

        {/* Contenido editorial */}
        <div className="relative z-10 mx-auto max-w-7xl px-4 pt-36 pb-36 sm:px-6 lg:px-8 lg:pt-40 lg:pb-44">
          <div className="max-w-xl">
            <div key={active} className="h-[310px] overflow-hidden sm:h-[320px] lg:h-[350px]">
              <span className="bobis-reveal-1 inline-flex items-center gap-2 rounded-full border border-gold/45 bg-white/90 px-4 py-1.5 text-xs font-semibold tracking-wide text-navy-900 shadow-xs backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-gold" aria-hidden="true" />
                {lang === 'es' ? currentSlide.badgeEs : currentSlide.badgeEn}
              </span>

              <h1 className="bobis-reveal-2 mt-5 font-display text-4xl leading-[1.05] font-medium tracking-tight text-navy-950 drop-shadow-[0_1px_12px_rgba(255,255,255,0.65)] sm:text-5xl lg:text-6xl">
                {lang === 'es' ? (
                  <>
                    {currentSlide.titleLine1Es}{' '}
                    <span className="font-semibold text-bronze">{currentSlide.titleHighlightEs}</span>
                  </>
                ) : (
                  <>
                    {currentSlide.titleLine1En}{' '}
                    <span className="font-semibold text-bronze">{currentSlide.titleHighlightEn}</span>
                  </>
                )}
              </h1>

              <p className="bobis-reveal-3 mt-4 max-w-md text-base leading-relaxed font-medium text-navy-950/85 drop-shadow-[0_1px_10px_rgba(255,255,255,0.75)] sm:text-lg">
                {(lang === 'es' ? currentSlide.subtitleEs : currentSlide.subtitleEn) || subheadline}
              </p>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <a
                href={propsHref}
                className="btn-tactile btn-shimmer btn-brand-gold inline-flex min-h-[48px] items-center gap-2 rounded-full px-6 text-sm font-bold shadow-md"
              >
                <span>{lang === 'es' ? 'Explorar Propiedades' : 'Browse Properties'}</span>
                <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href={sellHref}
                className="btn-tactile inline-flex min-h-[48px] items-center gap-2 rounded-full border border-navy-900/20 bg-white/90 px-6 text-sm font-semibold text-navy-900 shadow-xs backdrop-blur-xs hover:border-gold hover:bg-white"
              >
                <span>{lang === 'es' ? 'Valorar mi Casa' : 'Value My Home'}</span>
              </a>
            </div>
          </div>

          {/* Selector discreto de escenas */}
          <div
            className="mt-8 flex flex-wrap items-center gap-2 lg:absolute lg:right-8 lg:bottom-28 lg:mt-0"
            role="tablist"
            aria-label="Escenas de Marbella"
          >
            {slides.map((s, idx) => (
              <button
                key={s.src}
                type="button"
                role="tab"
                aria-selected={idx === active}
                onClick={() => goToSlide(idx)}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold backdrop-blur-md transition-all ${
                  idx === active
                    ? 'bg-navy-900 text-gold-light shadow-md'
                    : 'border border-white/70 bg-white/80 text-navy-900 hover:bg-white'
                }`}
              >
                {lang === 'es' ? s.tagEs : s.tagEn}
              </button>
            ))}
          </div>
        </div>

        {/* Onda orgánica asimétrica en la base del Hero (siempre por encima de las fotos con z-20) */}
        <svg
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-0 left-0 z-20 h-16 w-full sm:h-24"
        >
          <path
            d="M0,78 C240,18 540,115 940,76 C1180,52 1340,26 1440,8 L1440,120 L0,120 Z"
            fill="#F5F1E9"
          />
        </svg>
      </div>

      {/* Buscador flotante en píldora blanca montado sobre la onda orgánica (Desde / Hasta cada 50.000 €) */}
      <div className="relative z-30 mx-auto -mt-16 max-w-6xl px-4 sm:px-6 lg:px-8">
        <form
          action={propsHref}
          method="get"
          className="rounded-3xl border border-ivory-200 bg-white p-3.5 shadow-[0_22px_55px_-16px_rgba(29,27,25,0.22)] sm:p-4 lg:rounded-full lg:px-6 lg:py-3.5"
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-center lg:gap-0 lg:divide-x lg:divide-ivory-200">
            <label className="flex flex-col gap-0.5 lg:pr-4">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-bronze uppercase">
                <MapPin className="h-3.5 w-3.5 text-gold" />
                {lang === 'es' ? 'Zona' : 'Location'}
              </span>
              <select
                name="zone"
                className="min-h-[38px] cursor-pointer bg-transparent text-sm font-medium text-navy-900 focus:outline-none"
              >
                <option value="">{lang === 'es' ? 'Todas las zonas' : 'Any location'}</option>
                {zones.map((z) => (
                  <option key={z.zone} value={z.zone}>
                    {z.zone}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-0.5 lg:px-4">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-bronze uppercase">
                <Home className="h-3.5 w-3.5 text-gold" />
                {lang === 'es' ? 'Tipología' : 'Property Type'}
              </span>
              <select
                name="type"
                className="min-h-[38px] cursor-pointer bg-transparent text-sm font-medium text-navy-900 focus:outline-none"
              >
                <option value="">{lang === 'es' ? 'Cualquier tipo' : 'Any type'}</option>
                <option value="apartment">{lang === 'es' ? 'Apartamento / Piso' : 'Apartment'}</option>
                <option value="penthouse">{lang === 'es' ? 'Ático' : 'Penthouse'}</option>
                <option value="villa">{lang === 'es' ? 'Villa' : 'Villa'}</option>
                <option value="townhouse">{lang === 'es' ? 'Casa Adosada' : 'Townhouse'}</option>
                <option value="duplex">{lang === 'es' ? 'Dúplex' : 'Duplex'}</option>
                <option value="studio">{lang === 'es' ? 'Estudio' : 'Studio'}</option>
              </select>
            </label>

            <label className="flex flex-col gap-0.5 lg:px-4">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-bronze uppercase">
                <BedDouble className="h-3.5 w-3.5 text-gold" />
                {lang === 'es' ? 'Dormitorios' : 'Bedrooms'}
              </span>
              <select
                name="beds"
                className="min-h-[38px] cursor-pointer bg-transparent text-sm font-medium text-navy-900 focus:outline-none"
              >
                <option value="">{lang === 'es' ? 'Cualquiera' : 'Any'}</option>
                <option value="1">1+</option>
                <option value="2">2+</option>
                <option value="3">3+</option>
                <option value="4">4+</option>
              </select>
            </label>

            <label className="flex flex-col gap-0.5 lg:px-4">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-bronze uppercase">
                <Euro className="h-3.5 w-3.5 text-gold" />
                {lang === 'es' ? 'Desde' : 'Min Price'}
              </span>
              <select
                name="minPrice"
                className="min-h-[38px] cursor-pointer bg-transparent text-sm font-medium text-navy-900 tabular-nums focus:outline-none"
              >
                <option value="">{lang === 'es' ? 'Sin mínimo' : 'Any'}</option>
                {PRICE_STEPS_50K.map((val) => (
                  <option key={val} value={val}>
                    {formatPriceEur(val, lang)}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-0.5 lg:px-4">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-bronze uppercase">
                <Euro className="h-3.5 w-3.5 text-gold" />
                {lang === 'es' ? 'Hasta' : 'Max Price'}
              </span>
              <select
                name="maxPrice"
                className="min-h-[38px] cursor-pointer bg-transparent text-sm font-medium text-navy-900 tabular-nums focus:outline-none"
              >
                <option value="">{lang === 'es' ? 'Sin máximo' : 'Any'}</option>
                {PRICE_STEPS_50K.map((val) => (
                  <option key={val} value={val}>
                    {formatPriceEur(val, lang)}
                  </option>
                ))}
              </select>
            </label>

            <div className="lg:pl-4">
              <button
                type="submit"
                className="btn-tactile btn-shimmer btn-brand-gold inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-sm font-bold"
              >
                <Search className="h-4 w-4 text-navy-950" />
                <span>{lang === 'es' ? 'Buscar' : 'Search'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
