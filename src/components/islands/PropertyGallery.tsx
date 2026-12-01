import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Expand, X } from 'lucide-react';
import type { Lang } from '../../lib/i18n';

interface Props {
  images: string[];
  title: string;
  lang: Lang;
}

export default function PropertyGallery({ images, title, lang }: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const safeImages = images.length > 0 ? images : [];

  useEffect(() => {
    if (!lightboxOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight') setActiveIndex((i) => (i + 1) % safeImages.length);
      if (e.key === 'ArrowLeft') setActiveIndex((i) => (i - 1 + safeImages.length) % safeImages.length);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, safeImages.length]);

  if (safeImages.length === 0) {
    return (
      <div className="flex aspect-[16/9] items-center justify-center rounded-2xl bg-navy-900 text-gold">
        Bobis Marbella
      </div>
    );
  }

  const mainImg = safeImages[activeIndex] || safeImages[0];
  const thumbs = safeImages.slice(0, 5);

  return (
    <div className="space-y-3">
      {/* Mosaico principal */}
      <div className="grid gap-3 lg:grid-cols-4">
        <div className="relative overflow-hidden rounded-2xl bg-navy-900 lg:col-span-3">
          <img
            src={mainImg}
            alt={`${title} — ${lang === 'es' ? 'Foto' : 'Photo'} ${activeIndex + 1}`}
            width={1200}
            height={800}
            className="aspect-[16/10] h-full w-full cursor-pointer object-cover"
            onClick={() => setLightboxOpen(true)}
          />
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="absolute right-4 bottom-4 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-gold/50 bg-navy-950/85 px-4 text-xs font-semibold text-white backdrop-blur-xs hover:bg-navy-900"
          >
            <Expand className="h-4 w-4 text-gold" />
            {lang === 'es' ? `Ver galería (${safeImages.length} fotos)` : `View gallery (${safeImages.length} photos)`}
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2 lg:grid-cols-1 lg:grid-rows-4">
          {thumbs.slice(1, 5).map((img, idx) => {
            const realIndex = idx + 1;
            const isSelected = activeIndex === realIndex;
            return (
              <button
                key={img}
                type="button"
                onClick={() => setActiveIndex(realIndex)}
                className={`relative overflow-hidden rounded-xl border-2 transition-all ${
                  isSelected ? 'border-gold' : 'border-transparent opacity-85 hover:opacity-100'
                }`}
              >
                <img
                  src={img}
                  alt={`${title} — ${realIndex + 1}`}
                  width={320}
                  height={200}
                  loading="lazy"
                  className="aspect-[4/3] h-full w-full object-cover"
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Lightbox pantalla completa */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-50 flex flex-col bg-navy-950/95 p-4 text-white backdrop-blur-sm sm:p-8"
        >
          <div className="flex items-center justify-between">
            <p className="font-mono text-xs text-gold tabular-nums">
              {activeIndex + 1} / {safeImages.length}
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

          <div className="relative flex flex-1 items-center justify-center py-4">
            <button
              type="button"
              onClick={() => setActiveIndex((i) => (i - 1 + safeImages.length) % safeImages.length)}
              aria-label={lang === 'es' ? 'Foto anterior' : 'Previous photo'}
              className="absolute left-0 z-10 inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-navy-900/90 text-white hover:text-gold sm:left-4"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>

            <img
              src={mainImg}
              alt={`${title} — ${activeIndex + 1}`}
              className="max-h-[75vh] max-w-full rounded-xl object-contain"
            />

            <button
              type="button"
              onClick={() => setActiveIndex((i) => (i + 1) % safeImages.length)}
              aria-label={lang === 'es' ? 'Foto siguiente' : 'Next photo'}
              className="absolute right-0 z-10 inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-navy-900/90 text-white hover:text-gold sm:right-4"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
