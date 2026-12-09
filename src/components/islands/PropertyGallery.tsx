import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { Lang } from '../../lib/i18n';

interface Props {
  images: string[];
  title: string;
  lang: Lang;
}

export default function PropertyGallery({ images, title, lang }: Props) {
  const [offset, setOffset] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const safeImages = images.length > 0 ? images : [];
  const total = safeImages.length;

  useEffect(() => {
    if (!lightboxOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight') setLightboxIndex((i) => (i + 1) % total);
      if (e.key === 'ArrowLeft') setLightboxIndex((i) => (i - 1 + total) % total);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, total]);

  if (total === 0) {
    return (
      <div className="flex aspect-[16/9] items-center justify-center rounded-2xl bg-navy-900 text-gold">
        Bobis Marbella
      </div>
    );
  }

  function openLightboxAt(idx: number) {
    setLightboxIndex(((idx % total) + total) % total);
    setLightboxOpen(true);
  }

  function shiftMosaic(delta: number) {
    setOffset((cur) => (((cur + delta) % total) + total) % total);
  }

  // Obtener hasta 5 fotos visibles a partir de offset (sin duplicar si total < 5)
  const visibleCount = Math.min(5, total);
  const visibleItems = Array.from({ length: visibleCount }, (_, i) => {
    const realIndex = (offset + i) % total;
    return { src: safeImages[realIndex]!, realIndex };
  });

  const mainItem = visibleItems[0]!;
  const sideItems = visibleItems.slice(1);
  const seeAllLabel =
    lang === 'es'
      ? `Ver las ${total} fotos`
      : `See all ${total} photos`;

  const activeLightboxImg = safeImages[lightboxIndex] || safeImages[0]!;

  return (
    <div className="space-y-3">
      {/* Mosaico estilo Booking / Portal Premium: 50% foto principal izquierda + 50% grid 2x2 derecha */}
      <div className="group relative overflow-hidden rounded-2xl bg-ivory-200 shadow-sm">
        <div
          className={`grid gap-1 ${
            visibleCount === 1
              ? 'h-[320px] grid-cols-1 sm:h-[440px] lg:h-[520px]'
              : 'h-[300px] grid-cols-1 sm:h-[420px] md:grid-cols-2 lg:h-[520px]'
          }`}
        >
          {/* Mitad izquierda (50%): foto principal a toda altura */}
          <button
            type="button"
            onClick={() => openLightboxAt(mainItem.realIndex)}
            className="relative h-full w-full cursor-pointer overflow-hidden bg-navy-900 text-left focus:outline-none"
          >
            <img
              src={mainItem.src}
              alt={`${title} — ${lang === 'es' ? 'Foto' : 'Photo'} ${mainItem.realIndex + 1}`}
              width={1200}
              height={800}
              className="h-full w-full object-cover object-center transition-transform duration-500 hover:scale-[1.02]"
            />
            {/* En móvil (donde no se ve el grid 2x2), pill discreto con total de fotos */}
            {total > 1 && (
              <span className="absolute right-3 bottom-3 rounded-lg bg-black/65 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-xs md:hidden">
                {seeAllLabel}
              </span>
            )}
          </button>

          {/* Mitad derecha (50%): grid 2x2 en escritorio/tablet */}
          {sideItems.length > 0 && (
            <div
              className={`hidden h-full gap-1 md:grid ${
                sideItems.length === 1
                  ? 'grid-cols-1 grid-rows-1'
                  : sideItems.length === 2
                    ? 'grid-cols-1 grid-rows-2'
                    : 'grid-cols-2 grid-rows-2'
              }`}
            >
              {sideItems.map((item, idx) => {
                const isLastTile = idx === sideItems.length - 1;
                const showSeeAllOverlay = isLastTile && total > 1;
                const spanFullRow = sideItems.length === 3 && idx === 2;

                return (
                  <button
                    key={`${item.src}-${idx}`}
                    type="button"
                    onClick={() => openLightboxAt(item.realIndex)}
                    className={`relative h-full w-full cursor-pointer overflow-hidden bg-navy-900 focus:outline-none ${
                      spanFullRow ? 'col-span-2' : ''
                    }`}
                  >
                    <img
                      src={item.src}
                      alt={`${title} — ${item.realIndex + 1}`}
                      width={600}
                      height={400}
                      loading="lazy"
                      className="h-full w-full object-cover object-center transition-transform duration-500 hover:scale-[1.03]"
                    />
                    {showSeeAllOverlay && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/45 transition-colors hover:bg-black/35">
                        <span className="px-3 text-center text-sm font-semibold tracking-wide text-white drop-shadow-sm sm:text-base">
                          {seeAllLabel}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Flechas laterales limpias (< y >) pegadas a los bordes como en la referencia */}
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={() => shiftMosaic(-1)}
              aria-label={lang === 'es' ? 'Fotos anteriores' : 'Previous photos'}
              className="absolute top-1/2 left-0 z-10 inline-flex h-14 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-r-md bg-white/90 text-navy-950 shadow-md transition-colors hover:bg-white sm:h-16 sm:w-10"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => shiftMosaic(1)}
              aria-label={lang === 'es' ? 'Siguientes fotos' : 'Next photos'}
              className="absolute top-1/2 right-0 z-10 inline-flex h-14 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-l-md bg-white/90 text-navy-950 shadow-md transition-colors hover:bg-white sm:h-16 sm:w-10"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      {/* Lightbox pantalla completa con miniaturas */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-50 flex flex-col bg-navy-950/95 p-4 text-white backdrop-blur-sm sm:p-6"
        >
          <div className="flex items-center justify-between gap-4">
            <p className="font-mono text-xs font-semibold text-gold tabular-nums">
              {lightboxIndex + 1} / {total}
            </p>
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label={lang === 'es' ? 'Cerrar galería' : 'Close gallery'}
              className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/20 text-white hover:border-gold hover:text-gold"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="relative flex flex-1 items-center justify-center py-3">
            {total > 1 && (
              <button
                type="button"
                onClick={() => setLightboxIndex((i) => (i - 1 + total) % total)}
                aria-label={lang === 'es' ? 'Foto anterior' : 'Previous photo'}
                className="absolute left-0 z-10 inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-navy-900/90 text-white hover:text-gold sm:left-4"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
            )}

            <img
              src={activeLightboxImg}
              alt={`${title} — ${lightboxIndex + 1}`}
              className="max-h-[72vh] max-w-full rounded-xl object-contain"
            />

            {total > 1 && (
              <button
                type="button"
                onClick={() => setLightboxIndex((i) => (i + 1) % total)}
                aria-label={lang === 'es' ? 'Foto siguiente' : 'Next photo'}
                className="absolute right-0 z-10 inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-navy-900/90 text-white hover:text-gold sm:right-4"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            )}
          </div>

          {/* Tira de miniaturas inferior */}
          {total > 1 && (
            <div className="mx-auto flex max-w-4xl gap-2 overflow-x-auto pb-1">
              {safeImages.map((src, idx) => (
                <button
                  key={`${src}-${idx}`}
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  className={`h-14 w-20 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 transition-all ${
                    idx === lightboxIndex ? 'border-gold opacity-100' : 'border-transparent opacity-50 hover:opacity-90'
                  }`}
                >
                  <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
