import { useEffect, useRef, useState } from 'react';
import { MapPin, ShieldCheck } from 'lucide-react';
import type { Lang } from '../../lib/i18n';

export interface NearbyMapProperty {
  slug: string;
  refCode: string;
  title: string;
  zone: string;
  priceFormatted: string;
  bedrooms: number;
  coverImage: string;
  href: string;
  lat: number;
  lng: number;
}

interface Props {
  lang: Lang;
  currentProperty: {
    refCode: string;
    title: string;
    zone: string;
    priceFormatted: string;
    lat: number;
    lng: number;
  };
  nearbyProperties: NearbyMapProperty[];
}

interface LeafletGlobal {
  map: (el: HTMLElement, opts: Record<string, unknown>) => {
    remove: () => void;
  };
  tileLayer: (url: string, opts: Record<string, unknown>) => { addTo: (map: unknown) => void };
  divIcon: (opts: Record<string, unknown>) => unknown;
  circle: (coords: [number, number], opts: Record<string, unknown>) => { addTo: (map: unknown) => void };
  marker: (coords: [number, number], opts: Record<string, unknown>) => {
    addTo: (map: unknown) => { bindPopup: (html: string, opts?: Record<string, unknown>) => void };
  };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
      if (win.L) {
        resolve(win.L);
        return;
      }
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

export default function PropertyAreaMap({ lang, currentProperty, nearbyProperties }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let mapInstance: { remove: () => void } | null = null;
    let cancelled = false;

    loadLeafletAssets()
      .then((L) => {
        if (cancelled || !containerRef.current) return;

        const map = L.map(containerRef.current, {
          center: [currentProperty.lat, currentProperty.lng],
          zoom: 15,
          scrollWheelZoom: false,
          zoomControl: true,
        });
        mapInstance = map;

        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 18,
        }).addTo(map);

        // Círculo orientativo de la zona (~280 m de radio) para proteger la dirección exacta
        L.circle([currentProperty.lat, currentProperty.lng], {
          radius: 280,
          color: '#c29758',
          weight: 2,
          dashArray: '6 5',
          fillColor: '#c29758',
          fillOpacity: 0.16,
        }).addTo(map);

        const currentLabel = lang === 'es' ? 'Esta propiedad' : 'This property';
        const currentIcon = L.divIcon({
          className: '',
          iconSize: [180, 56],
          iconAnchor: [90, 46],
          popupAnchor: [0, -40],
          html: `
            <div class="bobis-prop-pin-wrap">
              <div class="bobis-prop-pin-pill">${escapeHtml(currentLabel)} · ${escapeHtml(currentProperty.refCode)}</div>
              <div class="bobis-prop-pin-dot-wrap">
                <span class="bobis-prop-pin-ring"></span>
                <span class="bobis-prop-pin-core"></span>
              </div>
            </div>
          `,
        });

        const currentPopupHtml = `
          <div style="font-family:Inter,sans-serif;min-width:190px;padding:2px 0;">
            <p style="margin:0;font-size:11px;font-weight:700;text-transform:uppercase;color:#8f6b32;">${escapeHtml(
              currentProperty.zone
            )}</p>
            <p style="margin:4px 0;font-size:13px;font-weight:700;color:#1d1b19;">${escapeHtml(
              currentProperty.refCode
            )} · ${escapeHtml(currentProperty.priceFormatted)}</p>
            <p style="margin:0;font-size:11px;color:#5c5852;">${
              lang === 'es' ? 'Ubicación aproximada dentro del círculo' : 'Approximate area inside the circle'
            }</p>
          </div>
        `;
        L.marker([currentProperty.lat, currentProperty.lng], { icon: currentIcon, zIndexOffset: 500 })
          .addTo(map)
          .bindPopup(currentPopupHtml, { maxWidth: 240 });

        // Pines azul marino de propiedades cercanas disponibles en la zona
        for (const item of nearbyProperties) {
          const nearbyIcon = L.divIcon({
            className: '',
            iconSize: [30, 30],
            iconAnchor: [15, 15],
            popupAnchor: [0, -14],
            html: `<div class="bobis-nearby-pin" title="${escapeHtml(item.refCode)} · ${escapeHtml(
              item.priceFormatted
            )}"><span></span></div>`,
          });

          const bedsLabel =
            item.bedrooms > 0
              ? `${item.bedrooms} ${lang === 'es' ? (item.bedrooms === 1 ? 'dorm.' : 'dorms.') : 'beds'}`
              : '';

          const thumbHtml = item.coverImage
            ? `<img src="${escapeHtml(item.coverImage)}" alt="${escapeHtml(
                item.refCode
              )}" style="width:100%;height:96px;object-fit:cover;border-radius:8px;margin-bottom:8px;" />`
            : '';

          const ctaLabel = lang === 'es' ? 'Ver ficha →' : 'View property →';

          const popupHtml = `
            <div style="font-family:Inter,sans-serif;width:210px;">
              ${thumbHtml}
              <p style="margin:0;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#8f6b32;">
                ${escapeHtml(item.refCode)} · ${escapeHtml(item.zone)}
              </p>
              <p style="margin:3px 0 4px;font-size:12px;font-weight:700;color:#1d1b19;line-height:1.3;">
                ${escapeHtml(item.title)}
              </p>
              <p style="margin:0 0 8px;font-size:12px;font-weight:700;color:#163a5f;">
                ${escapeHtml(item.priceFormatted)}${bedsLabel ? ` · ${escapeHtml(bedsLabel)}` : ''}
              </p>
              <a href="${escapeHtml(
                item.href
              )}" style="display:inline-block;background:#163a5f;color:#f3e0b5;font-size:11px;font-weight:700;padding:6px 12px;border-radius:999px;text-decoration:none;">
                ${ctaLabel}
              </a>
            </div>
          `;

          L.marker([item.lat, item.lng], { icon: nearbyIcon })
            .addTo(map)
            .bindPopup(popupHtml, { maxWidth: 235 });
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });

    return () => {
      cancelled = true;
      if (mapInstance) mapInstance.remove();
    };
  }, [
    lang,
    currentProperty.lat,
    currentProperty.lng,
    currentProperty.refCode,
    currentProperty.zone,
    currentProperty.priceFormatted,
    nearbyProperties,
  ]);

  return (
    <section className="space-y-4">
      <style>{`
        .bobis-prop-pin-wrap {
          display: flex;
          flex-direction: column;
          align-items: center;
          pointer-events: auto;
        }
        .bobis-prop-pin-pill {
          background: #1d1b19;
          color: #f3e0b5;
          font-family: Inter, sans-serif;
          font-size: 11px;
          font-weight: 700;
          padding: 4px 10px;
          border-radius: 999px;
          white-space: nowrap;
          border: 1px solid rgba(194, 151, 88, 0.7);
          box-shadow: 0 6px 16px rgba(0, 0, 0, 0.25);
          margin-bottom: 4px;
        }
        .bobis-prop-pin-dot-wrap {
          position: relative;
          width: 22px;
          height: 22px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .bobis-prop-pin-ring {
          position: absolute;
          inset: 0;
          border-radius: 999px;
          background: rgba(194, 151, 88, 0.35);
          animation: bobisPropPulse 2.2s ease-out infinite;
        }
        .bobis-prop-pin-core {
          position: relative;
          width: 14px;
          height: 14px;
          border-radius: 999px;
          background: #c29758;
          border: 2.5px solid #ffffff;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
        }
        .bobis-nearby-pin {
          width: 24px;
          height: 24px;
          border-radius: 999px;
          background: #163a5f;
          border: 2.5px solid #ffffff;
          box-shadow: 0 3px 10px rgba(22, 58, 95, 0.4);
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform 150ms ease;
        }
        .bobis-nearby-pin:hover {
          transform: scale(1.18);
          background: #0f2944;
        }
        .bobis-nearby-pin span {
          width: 6px;
          height: 6px;
          border-radius: 999px;
          background: #f3e0b5;
        }
        @keyframes bobisPropPulse {
          0% { transform: scale(0.9); opacity: 0.9; }
          100% { transform: scale(2.1); opacity: 0; }
        }
      `}</style>

      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-semibold text-navy-900">
            {lang === 'es' ? 'Ubicación aproximada' : 'Approximate Location'}
          </h2>
          <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft">
            <ShieldCheck className="h-4 w-4 text-bronze" />
            {lang === 'es'
              ? `Zona ${currentProperty.zone} · Mostramos un área orientativa para preservar la privacidad del propietario.`
              : `${currentProperty.zone} area · We display an approximate zone to protect the owner's privacy.`}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-gold/40 bg-surface shadow-sm">
        {loadError ? (
          <div className="flex h-[320px] flex-col items-center justify-center gap-2 bg-ivory-50 p-6 text-center text-sm text-ink-soft">
            <MapPin className="h-7 w-7 text-bronze" />
            <p>
              {lang === 'es'
                ? `Zona aproximada: ${currentProperty.zone}, Marbella.`
                : `Approximate area: ${currentProperty.zone}, Marbella.`}
            </p>
          </div>
        ) : (
          <div ref={containerRef} className="z-0 h-[360px] w-full sm:h-[420px]" />
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ivory-200 bg-ivory-50 px-4 py-3 text-xs text-ink-soft">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-2 font-semibold text-navy-900">
              <span className="inline-block h-3.5 w-3.5 rounded-full border-2 border-white bg-[#c29758] shadow-xs" />
              {lang === 'es' ? 'Zona aproximada de esta vivienda' : 'Approximate area of this property'}
            </span>
            {nearbyProperties.length > 0 && (
              <span className="inline-flex items-center gap-2 font-semibold text-navy-900">
                <span className="inline-block h-3.5 w-3.5 rounded-full border-2 border-white bg-[#163a5f] shadow-xs" />
                {lang === 'es'
                  ? `Otras ${nearbyProperties.length} propiedades cercanas (pulsa para ver ficha)`
                  : `${nearbyProperties.length} nearby properties (click to view)`}
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
