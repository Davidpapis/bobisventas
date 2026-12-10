import { useEffect, useRef, useState } from 'react';
import { ExternalLink, EyeOff, Layers, MapPin, Search, ShieldCheck } from 'lucide-react';

export interface MapSelectionValue {
  showOnMap: boolean;
  lat: number | null;
  lng: number | null;
}

interface SearchResult {
  label: string;
  lat: number;
  lng: number;
}

interface Props {
  zone: string;
  initialLat: number | null;
  initialLng: number | null;
  initialShowOnMap: boolean;
  onChange: (value: MapSelectionValue) => void;
}

interface LeafletLayerInstance {
  addTo: (map: LeafletMapInstance) => LeafletLayerInstance;
}

interface LeafletMarkerInstance {
  addTo: (map: LeafletMapInstance) => LeafletMarkerInstance;
  setLatLng: (coords: [number, number]) => void;
  getLatLng: () => { lat: number; lng: number };
  on: (event: string, handler: () => void) => void;
}

interface LeafletCircleInstance {
  addTo: (map: LeafletMapInstance) => LeafletCircleInstance;
  setLatLng: (coords: [number, number]) => void;
}

interface LeafletMapInstance {
  setView: (coords: [number, number], zoom?: number) => void;
  removeLayer: (layer: unknown) => void;
  on: (event: string, handler: (ev: { latlng: { lat: number; lng: number } }) => void) => void;
  remove: () => void;
}

interface LeafletGlobal {
  map: (el: HTMLElement, opts: Record<string, unknown>) => LeafletMapInstance;
  tileLayer: (url: string, opts: Record<string, unknown>) => LeafletLayerInstance;
  divIcon: (opts: Record<string, unknown>) => unknown;
  circle: (coords: [number, number], opts: Record<string, unknown>) => LeafletCircleInstance;
  marker: (coords: [number, number], opts: Record<string, unknown>) => LeafletMarkerInstance;
}

const DEFAULT_CENTER: [number, number] = [36.5099, -4.8862];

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

export default function AdminLocationPicker({
  zone,
  initialLat,
  initialLng,
  initialShowOnMap,
  onChange,
}: Props) {
  const [showOnMap, setShowOnMap] = useState(initialShowOnMap);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    initialLat !== null && initialLng !== null ? { lat: initialLat, lng: initialLng } : null
  );
  const [satellite, setSatellite] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [mapReady, setMapReady] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<LeafletGlobal | null>(null);
  const mapRef = useRef<LeafletMapInstance | null>(null);
  const tileLayerRef = useRef<LeafletLayerInstance | null>(null);
  const markerRef = useRef<LeafletMarkerInstance | null>(null);
  const circleRef = useRef<LeafletCircleInstance | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  function placePinOnMap(lat: number, lng: number, zoom?: number) {
    const rounded = {
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
    };
    setCoords(rounded);
    onChangeRef.current({ showOnMap: true, lat: rounded.lat, lng: rounded.lng });

    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;

    if (zoom) {
      map.setView([rounded.lat, rounded.lng], zoom);
    }

    if (circleRef.current) {
      circleRef.current.setLatLng([rounded.lat, rounded.lng]);
    } else {
      circleRef.current = L.circle([rounded.lat, rounded.lng], {
        radius: 280,
        color: '#b8944f',
        weight: 2,
        opacity: 0.9,
        fillColor: '#d4af6a',
        fillOpacity: 0.18,
      }).addTo(map);
    }

    if (markerRef.current) {
      markerRef.current.setLatLng([rounded.lat, rounded.lng]);
    } else {
      const icon = L.divIcon({
        className: 'bobis-admin-pin-wrapper',
        html: `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:#0b172a;color:#e7c98f;border:2.5px solid #d4af6a;box-shadow:0 4px 12px rgba(0,0,0,0.35);font-size:14px;cursor:grab;">📍</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });
      const marker = L.marker([rounded.lat, rounded.lng], {
        icon,
        draggable: true,
      }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        placePinOnMap(pos.lat, pos.lng);
      });
      markerRef.current = marker;
    }
  }

  useEffect(() => {
    if (!showOnMap) {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        markerRef.current = null;
        circleRef.current = null;
        setMapReady(false);
      }
      return;
    }

    let cancelled = false;
    loadLeafletAssets()
      .then((L) => {
        if (cancelled || !containerRef.current) return;
        leafletRef.current = L;

        const startCenter: [number, number] = coords ? [coords.lat, coords.lng] : DEFAULT_CENTER;
        const startZoom = coords ? 16 : 13;

        const map = L.map(containerRef.current, {
          center: startCenter,
          zoom: startZoom,
          scrollWheelZoom: false,
          zoomControl: true,
        });
        mapRef.current = map;

        const tileUrl = satellite
          ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
          : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
        tileLayerRef.current = L.tileLayer(tileUrl, {
          attribution: satellite ? '&copy; Esri Satellite' : '&copy; OpenStreetMap',
          maxZoom: 19,
        }).addTo(map);

        if (coords) {
          placePinOnMap(coords.lat, coords.lng);
        }

        map.on('click', (ev) => {
          placePinOnMap(ev.latlng.lat, ev.latlng.lng);
        });

        setMapReady(true);
      })
      .catch(() => {
        setSearchErr('No se pudo cargar el mapa interactivo.');
      });

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        markerRef.current = null;
        circleRef.current = null;
        setMapReady(false);
      }
    };
  }, [showOnMap]);

  // Cambiar capa Callejero / Satélite sin reiniciar el mapa
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map || !mapReady) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const tileUrl = satellite
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
      : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    tileLayerRef.current = L.tileLayer(tileUrl, {
      attribution: satellite ? '&copy; Esri Satellite' : '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);
  }, [satellite, mapReady]);

  async function handleSearch() {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchErr('Escribe una calle, urbanización o pega un enlace/coordenadas de Google Maps.');
      return;
    }

    setSearching(true);
    setSearchErr('');
    setResults([]);
    try {
      const res = await fetch(`/api/admin/geocode-search?q=${encodeURIComponent(q)}`);
      const data = (await res.json()) as { ok?: boolean; results?: SearchResult[]; error?: string };
      if (!res.ok || !data.ok) {
        setSearchErr(data.error || 'Error buscando ubicación.');
        return;
      }
      const list = data.results || [];
      if (list.length === 0) {
        setSearchErr(
          'Sin coincidencias automáticas. Abre Google Maps, haz clic derecho en el punto exacto para copiar las coordenadas o el enlace y pégalo aquí, o pincha directamente en el mapa.'
        );
        return;
      }
      if (list.length === 1 && list[0]) {
        placePinOnMap(list[0].lat, list[0].lng, 17);
      } else {
        setResults(list);
      }
    } catch {
      setSearchErr('Error de conexión al buscar ubicación.');
    } finally {
      setSearching(false);
    }
  }

  function handleToggleShow(next: boolean) {
    setShowOnMap(next);
    setSearchErr('');
    setResults([]);
    if (!next) {
      onChange({ showOnMap: false, lat: coords?.lat ?? null, lng: coords?.lng ?? null });
    } else {
      onChange({ showOnMap: true, lat: coords?.lat ?? null, lng: coords?.lng ?? null });
    }
  }

  const googleMapsSearchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    searchQuery.trim() || `${zone || 'Marbella'}, Marbella`
  )}`;

  return (
    <div className="space-y-3 rounded-xl border border-ivory-200 bg-ivory-50/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-navy-900">
          <input
            type="checkbox"
            checked={showOnMap}
            onChange={(e) => handleToggleShow(e.target.checked)}
            className="h-4 w-4 accent-navy-900"
          />
          <MapPin className="h-4 w-4 text-bronze" />
          <span>Mostrar esta propiedad en el mapa público</span>
        </label>

        {showOnMap ? (
          <button
            type="button"
            onClick={() => handleToggleShow(false)}
            className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-lg border border-ivory-300 bg-white px-2.5 text-[11px] font-semibold text-ink-soft hover:border-rose-300 hover:text-rose-700"
          >
            <EyeOff className="h-3.5 w-3.5" /> No mostrar en el mapa
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
            <EyeOff className="h-3 w-3" /> Oculta en el mapa público
          </span>
        )}
      </div>

      {!showOnMap ? (
        <p className="rounded-lg border border-ivory-200 bg-white px-3 py-2 text-[11px] text-ink-soft">
          Esta propiedad <strong>no aparecerá en ningún mapa</strong> de la web ni como pin cercano en otras fichas. La dirección privada escrita arriba sigue guardada solo para tu control interno.
        </p>
      ) : (
        <div className="space-y-2.5">
          {/* Barra de búsqueda (no usar <form> anidado) */}
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSearch();
                  }
                }}
                placeholder="Busca calle/urbanización o pega enlace/coordenadas de Google Maps..."
                className="min-h-[38px] w-full rounded-lg border border-ivory-300 bg-white pr-3 pl-8 text-xs text-ink"
              />
            </div>
            <button
              type="button"
              disabled={searching}
              onClick={() => void handleSearch()}
              className="btn-tactile inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 text-xs font-semibold text-gold-light hover:bg-navy-950 disabled:opacity-60"
            >
              <Search className="h-3.5 w-3.5" />
              {searching ? 'Buscando...' : 'Buscar'}
            </button>
            <a
              href={googleMapsSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-ivory-300 bg-white px-3 text-[11px] font-semibold text-navy-900 hover:border-gold"
            >
              Abrir Google Maps <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          {results.length > 0 && (
            <ul className="divide-y divide-ivory-200 overflow-hidden rounded-lg border border-gold/40 bg-white text-xs shadow-sm">
              {results.map((r, i) => (
                <li key={`${r.lat}-${r.lng}-${i}`}>
                  <button
                    type="button"
                    onClick={() => {
                      placePinOnMap(r.lat, r.lng, 17);
                      setResults([]);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left hover:bg-gold-soft/40"
                  >
                    <span className="font-medium text-navy-900">{r.label}</span>
                    <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                      {r.lat.toFixed(4)}, {r.lng.toFixed(4)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {searchErr && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
              {searchErr}
            </p>
          )}

          {/* Contenedor mapa Leaflet + botón Callejero / Satélite */}
          <div className="relative overflow-hidden rounded-xl border border-ivory-300 bg-ivory-100">
            <div ref={containerRef} className="z-0 h-[280px] w-full" />
            <button
              type="button"
              onClick={() => setSatellite((prev) => !prev)}
              className="absolute top-2.5 right-2.5 z-[400] inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-ivory-300 bg-white/95 px-2.5 py-1.5 text-[11px] font-bold text-navy-900 shadow-md backdrop-blur-xs hover:border-gold"
            >
              <Layers className="h-3.5 w-3.5 text-bronze" />
              {satellite ? 'Ver Callejero' : 'Ver Satélite'}
            </button>
          </div>

          {coords ? (
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-navy-900">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>
                Punto marcado (<span className="font-mono">{coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}</span>) · Arrastra el pin o haz clic para ajustar. En la web pública se mostrará solo un círculo orientativo de ~280 m.
              </span>
            </p>
          ) : (
            <p className="text-[11px] text-amber-800">
              Haz clic en el mapa o busca una calle / enlace de Google Maps para fijar dónde está y pulsa <strong>Guardar ficha de propietario</strong>.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
