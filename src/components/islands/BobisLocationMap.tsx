import { useEffect, useRef, useState } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import type { Lang } from '../../lib/i18n';

interface Props {
  lang: Lang;
  address: string;
  phone: string;
}

// Coordenadas exactas verificadas: Edificio Imperator, C/ Camilo José Cela, 13, 29602 Marbella
const OFFICE_LAT = 36.50798;
const OFFICE_LNG = -4.89563;

interface LeafletGlobal {
  map: (el: HTMLElement, opts: Record<string, unknown>) => {
    setView: (coords: [number, number], zoom: number) => void;
    remove: () => void;
  };
  tileLayer: (url: string, opts: Record<string, unknown>) => { addTo: (map: unknown) => void };
  divIcon: (opts: Record<string, unknown>) => unknown;
  marker: (coords: [number, number], opts: Record<string, unknown>) => {
    addTo: (map: unknown) => { bindPopup: (html: string, opts?: Record<string, unknown>) => void };
  };
}

function loadLeafletAssets(): Promise<LeafletGlobal> {
  return new Promise((resolve, reject) => {
    const win = window as unknown as { L?: LeafletGlobal };
    if (win.L) {
      resolve(win.L);
      return;
    }

    if (!document.getElementById('leaflet-cdn-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-cdn-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    const existing = document.getElementById('leaflet-cdn-js') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => {
        if (win.L) resolve(win.L);
        else reject(new Error('Leaflet no disponible'));
      });
      return;
    }

    const script = document.createElement('script');
    script.id = 'leaflet-cdn-js';
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => {
      if (win.L) resolve(win.L);
      else reject(new Error('Leaflet no cargado'));
    };
    script.onerror = () => reject(new Error('Error cargando Leaflet'));
    document.head.appendChild(script);
  });
}

export default function BobisLocationMap({ lang, address, phone }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [loadError, setLoadError] = useState(false);

  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    'Edificio Imperator, Calle Camilo José Cela 13, 29602 Marbella'
  )}`;

  useEffect(() => {
    let mapInstance: { remove: () => void } | null = null;
    let cancelled = false;

    loadLeafletAssets()
      .then((L) => {
        if (cancelled || !containerRef.current) return;

        const map = L.map(containerRef.current, {
          center: [OFFICE_LAT, OFFICE_LNG],
          zoom: 18,
          scrollWheelZoom: false,
          zoomControl: true,
        });
        mapInstance = map;

        // Mapa OpenStreetMap 100% libre (sin API key requerida)
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19,
        }).addTo(map);

        const beaconLabel =
          lang === 'es'
            ? '★ Estamos aquí · Inmobiliaria F. Bobis'
            : '★ We are here · Inmobiliaria F. Bobis';

        const icon = L.divIcon({
          className: '',
          iconSize: [260, 64],
          iconAnchor: [130, 56],
          popupAnchor: [0, -52],
          html: `
            <div class="bobis-beacon-wrap">
              <div class="bobis-beacon-pill">${beaconLabel}</div>
              <div class="bobis-beacon-dot-wrap">
                <span class="bobis-beacon-ring"></span>
                <span class="bobis-beacon-core"></span>
              </div>
            </div>
          `,
        });

        const popupHtml = `
          <div style="font-family: Inter, sans-serif; min-width: 210px; padding: 2px 0;">
            <p style="font-weight: 700; color: #1F1D1A; font-size: 13px; margin: 0;">Inmobiliaria F. Bobis</p>
            <p style="color: #5C5852; font-size: 12px; margin: 4px 0 8px;">${address}</p>
            <p style="font-size: 12px; margin: 0 0 8px;"><strong>Tel:</strong> ${phone}</p>
            <a href="${googleMapsUrl}" target="_blank" rel="noopener noreferrer"
               style="display: inline-block; background: #282522; color: #E2C692; font-weight: 600; font-size: 11px; padding: 6px 10px; border-radius: 6px; text-decoration: none;">
              ${lang === 'es' ? 'Cómo llegar en Google Maps →' : 'Get directions on Google Maps →'}
            </a>
          </div>
        `;

        L.marker([OFFICE_LAT, OFFICE_LNG], { icon }).addTo(map).bindPopup(popupHtml);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });

    return () => {
      cancelled = true;
      if (mapInstance) mapInstance.remove();
    };
  }, [lang, address, phone, googleMapsUrl]);

  return (
    <div className="overflow-hidden rounded-2xl border border-ivory-200 bg-surface shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ivory-200 bg-ivory-50 px-5 py-3.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-navy-900">
          <MapPin className="h-4 w-4 text-gold" />
          <span>Edificio Imperator · C/ Camilo José Cela, 13 · Marbella</span>
        </div>
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-tactile btn-brand-gold inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-4 text-xs font-bold"
        >
          <Navigation className="h-3.5 w-3.5" />
          {lang === 'es' ? 'Cómo llegar' : 'Directions'}
        </a>
      </div>

      {loadError ? (
        <div className="flex h-[420px] flex-col items-center justify-center bg-ivory-100 p-8 text-center">
          <p className="font-display text-lg font-semibold text-navy-900">Edificio Imperator, C/ Camilo José Cela, 13</p>
          <p className="mt-1 text-sm text-ink-muted">29602 Marbella, Málaga</p>
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-tactile btn-brand-gold mt-5 inline-flex min-h-[44px] items-center rounded-lg px-5 text-sm font-bold"
          >
            {lang === 'es' ? 'Abrir ubicación en Google Maps' : 'Open location in Google Maps'}
          </a>
        </div>
      ) : (
        <div ref={containerRef} className="z-10 h-[440px] w-full bg-ivory-100" />
      )}

      {/* Distancias a pie reales desde nuestra oficina */}
      <div className="grid grid-cols-2 divide-y divide-ivory-200 border-t border-ivory-200 bg-surface text-center text-xs sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="px-3 py-3">
          <p className="font-semibold text-navy-900">{lang === 'es' ? 'Playa de la Fontanilla' : 'Fontanilla Beach'}</p>
          <p className="mt-0.5 text-bronze">2 min {lang === 'es' ? 'a pie' : 'walk'}</p>
        </div>
        <div className="px-3 py-3">
          <p className="font-semibold text-navy-900">{lang === 'es' ? 'Paseo Marítimo' : 'Seafront Promenade'}</p>
          <p className="mt-0.5 text-bronze">2 min {lang === 'es' ? 'a pie' : 'walk'}</p>
        </div>
        <div className="px-3 py-3">
          <p className="font-semibold text-navy-900">{lang === 'es' ? 'Puerto Deportivo' : 'Marbella Marina'}</p>
          <p className="mt-0.5 text-bronze">6 min {lang === 'es' ? 'a pie' : 'walk'}</p>
        </div>
        <div className="px-3 py-3">
          <p className="font-semibold text-navy-900">{lang === 'es' ? 'Milla de Oro' : 'Golden Mile'}</p>
          <p className="mt-0.5 text-bronze">5 min</p>
        </div>
      </div>
    </div>
  );
}
