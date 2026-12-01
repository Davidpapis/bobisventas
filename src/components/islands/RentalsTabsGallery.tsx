import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { Lang } from '../../lib/i18n';

interface TabItem {
  id: string;
  labelEs: string;
  labelEn: string;
  images: string[];
}

const RENTAL_TABS: TabItem[] = [
  {
    id: '2-dormitorios',
    labelEs: '2 Dormitorios',
    labelEn: '2 Bedrooms',
    images: Array.from({ length: 11 }, (_, i) => `/images/rentals/2-dormitorios/${String(i + 1).padStart(2, '0')}.jpg`),
  },
  {
    id: 'esquina',
    labelEs: 'Esquina',
    labelEn: 'Corner Unit',
    images: Array.from({ length: 13 }, (_, i) => `/images/rentals/esquina/${String(i + 1).padStart(2, '0')}.jpg`),
  },
  {
    id: '1-dormitorio',
    labelEs: '1 Dormitorio',
    labelEn: '1 Bedroom',
    images: Array.from({ length: 4 }, (_, i) => `/images/rentals/1-dormitorio/${String(i + 1).padStart(2, '0')}.jpg`),
  },
];

interface Props {
  lang: Lang;
}

export default function RentalsTabsGallery({ lang }: Props) {
  const [activeTabId, setActiveTabId] = useState(RENTAL_TABS[0]!.id);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const activeTab = RENTAL_TABS.find((t) => t.id === activeTabId) || RENTAL_TABS[0]!;
  const images = activeTab.images;

  useEffect(() => {
    if (lightboxIdx === null) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') setLightboxIdx((i) => (i === null ? 0 : (i + 1) % images.length));
      if (e.key === 'ArrowLeft') setLightboxIdx((i) => (i === null ? 0 : (i - 1 + images.length) % images.length));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, images.length]);

  return (
    <div className="space-y-8">
      {/* Pestañas idénticas a la página original de Alquiler */}
      <div role="tablist" aria-label="Tipologías en alquiler" className="flex flex-wrap justify-center gap-3">
        {RENTAL_TABS.map((tab) => {
          const selected = tab.id === activeTab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={selected}
              onClick={() => {
                setActiveTabId(tab.id);
                setLightboxIdx(null);
              }}
              className={`min-h-[46px] cursor-pointer rounded-xl border px-6 text-sm font-semibold tracking-wide transition-all ${
                selected
                  ? 'border-gold bg-navy-900 text-gold shadow-md'
                  : 'border-ivory-300 bg-surface text-navy-900 hover:border-gold hover:bg-gold-soft'
              }`}
            >
              {lang === 'es' ? tab.labelEs : tab.labelEn}
              <span className="ml-2 font-mono text-xs opacity-75">({tab.images.length})</span>
            </button>
          );
        })}
      </div>

      {/* Cuadrícula fotográfica con Lightbox */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {images.map((src, idx) => (
          <button
            key={src}
            type="button"
            onClick={() => setLightboxIdx(idx)}
            className="group relative aspect-[4/3] cursor-pointer overflow-hidden rounded-xl border border-ivory-200 bg-navy-900 shadow-xs focus-visible:outline-gold"
          >
            <img
              src={src}
              alt={`${lang === 'es' ? activeTab.labelEs : activeTab.labelEn} — Marbella (${idx + 1})`}
              width={500}
              height={375}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            />
          </button>
        ))}
      </div>

      {/* Lightbox */}
      {lightboxIdx !== null && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col bg-navy-950/95 p-4 text-white backdrop-blur-sm sm:p-8"
        >
          <div className="flex items-center justify-between">
            <p className="font-mono text-xs text-gold tabular-nums">
              {lang === 'es' ? activeTab.labelEs : activeTab.labelEn} · {lightboxIdx + 1} / {images.length}
            </p>
            <button
              type="button"
              onClick={() => setLightboxIdx(null)}
              aria-label="Cerrar"
              className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/20 text-white hover:border-gold hover:text-gold"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="relative flex flex-1 items-center justify-center py-4">
            <button
              type="button"
              onClick={() => setLightboxIdx((lightboxIdx - 1 + images.length) % images.length)}
              aria-label="Anterior"
              className="absolute left-0 z-10 inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-navy-900/90 text-white hover:text-gold sm:left-4"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <img
              src={images[lightboxIdx]}
              alt={`${activeTab.labelEs} ${lightboxIdx + 1}`}
              className="max-h-[78vh] max-w-full rounded-xl object-contain"
            />
            <button
              type="button"
              onClick={() => setLightboxIdx((lightboxIdx + 1) % images.length)}
              aria-label="Siguiente"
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
