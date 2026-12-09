import { useEffect, useState } from 'react';
import { Download, Check, AlertCircle, QrCode, LayoutGrid } from 'lucide-react';
import {
  downloadA3PosterPdf,
  renderA3PosterCanvas,
  type PosterExtraKey,
  type PosterLayoutMode,
} from '../../lib/a3-poster-pdf';
import type { PropertySummaryRow } from './OwnersDashboard';

interface Props {
  property: PropertySummaryRow;
  gallery: string[];
}

const ALL_EXTRAS: Array<{ key: PosterExtraKey; label: string }> = [
  { key: 'pool', label: 'Piscina' },
  { key: 'garage', label: 'Garaje' },
  { key: 'terrace', label: 'Terraza' },
  { key: 'beachfront', label: '1ª Línea' },
  { key: 'seaview', label: 'Vistas al Mar' },
];

function formatZoneHeader(zone: string): string {
  const clean = (zone || 'Marbella').trim();
  if (clean.toLowerCase().startsWith('marbella ')) {
    const rest = clean.slice('marbella '.length).trim();
    return `MARBELLA · ${rest.toUpperCase()}`;
  }
  if (clean.toLowerCase() === 'marbella') return 'MARBELLA';
  return `MARBELLA · ${clean.toUpperCase()}`;
}

function getDefaultExtras(p: PropertySummaryRow): PosterExtraKey[] {
  const out: PosterExtraKey[] = [];
  if (p.hasPool) out.push('pool');
  if (p.hasGarage) out.push('garage');
  if ((p.terraceSqm || 0) > 0 || out.length < 3) out.push('terrace');
  if (p.beachfront && out.length < 3) out.push('beachfront');
  if (p.seaView && out.length < 3) out.push('seaview');
  return out.slice(0, 3);
}

function getDefaultPhotos(gallery: string[], cover: string): string[] {
  const base = gallery.length > 0 ? gallery : cover ? [cover] : [];
  return [
    base[0] || '',
    base[1] || base[0] || '',
    base[2] || base[1] || base[0] || '',
    base[3] || base[2] || base[0] || '',
    base[4] || base[3] || base[0] || '',
  ];
}

export default function PropertyPosterA3Builder({ property, gallery }: Props) {
  const [layout, setLayout] = useState<PosterLayoutMode>('2+3');
  const [selectedPhotos, setSelectedPhotos] = useState<string[]>(() =>
    getDefaultPhotos(gallery, property.coverImage)
  );
  const [activeSlot, setActiveSlot] = useState<number>(0);

  const [zoneLabel, setZoneLabel] = useState(() => formatZoneHeader(property.zone));
  const [phone, setPhone] = useState('952 775 793');
  const [email, setEmail] = useState('ventas@bobismarbella.com');
  const [address, setAddress] = useState('Edificio Imperator, C/ Camilo José Cela, 13 · 29602 Marbella');
  const [qrUrl, setQrUrl] = useState(`https://www.bobismarbella.com/propiedades/${property.slug}`);
  const [extras, setExtras] = useState<PosterExtraKey[]>(() => getDefaultExtras(property));

  const [previewDataUrl, setPreviewDataUrl] = useState('');
  const [renderingPreview, setRenderingPreview] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const slotCount = layout === '2+3' ? 5 : 4;
  const slotLabels =
    layout === '2+3'
      ? [
          '1 · Superior izq.',
          '2 · Superior dcha.',
          '3 · Inferior izq.',
          '4 · Inferior centro',
          '5 · Inferior dcha.',
        ]
      : ['1 · Panorámica', '2 · Inferior izq.', '3 · Inferior centro', '4 · Inferior dcha.'];

  useEffect(() => {
    setSelectedPhotos(getDefaultPhotos(gallery, property.coverImage));
    setZoneLabel(formatZoneHeader(property.zone));
    setQrUrl(`https://www.bobismarbella.com/propiedades/${property.slug}`);
    setExtras(getDefaultExtras(property));
    setActiveSlot(0);
    setSuccessMsg('');
    setErrorMsg('');
  }, [property.slug]);

  useEffect(() => {
    if (activeSlot >= slotCount) setActiveSlot(0);
  }, [slotCount, activeSlot]);

  // Vista previa 100% IDÉNTICA al PDF final usando el mismo motor renderA3PosterCanvas
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setRenderingPreview(true);
      try {
        const canvas = await renderA3PosterCanvas(
          {
            refCode: property.refCode,
            zoneLabel,
            priceFormatted: property.priceFormatted,
            builtSqm: property.builtSqm,
            bedrooms: property.bedrooms,
            bathrooms: property.bathrooms,
            terraceSqm: property.terraceSqm,
            extras,
            layout,
            photos: selectedPhotos.slice(0, slotCount),
            phone,
            email,
            address,
            qrUrl: qrUrl.trim() || `https://www.bobismarbella.com/propiedades/${property.slug}`,
          },
          0.42
        );
        if (!cancelled) {
          setPreviewDataUrl(canvas.toDataURL('image/jpeg', 0.85));
        }
      } catch {
        // Silencioso en vista previa
      } finally {
        if (!cancelled) setRenderingPreview(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [property, zoneLabel, phone, email, address, qrUrl, extras, layout, selectedPhotos, slotCount]);

  function assignPhotoToActiveSlot(photoUrl: string) {
    setSelectedPhotos((prev) => {
      const next = [...prev];
      next[activeSlot] = photoUrl;
      return next;
    });
    setActiveSlot((cur) => (cur + 1 < slotCount ? cur + 1 : 0));
    setSuccessMsg('');
  }

  function toggleExtra(key: PosterExtraKey) {
    setExtras((prev) => {
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      if (prev.length >= 4) return [...prev.slice(1), key];
      return [...prev, key];
    });
  }

  async function handleDownloadPdf() {
    setGenerating(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await downloadA3PosterPdf({
        refCode: property.refCode,
        zoneLabel,
        priceFormatted: property.priceFormatted,
        builtSqm: property.builtSqm,
        bedrooms: property.bedrooms,
        bathrooms: property.bathrooms,
        terraceSqm: property.terraceSqm,
        extras,
        layout,
        photos: selectedPhotos.slice(0, slotCount),
        phone,
        email,
        address,
        qrUrl: qrUrl.trim() || `https://www.bobismarbella.com/propiedades/${property.slug}`,
      });
      setSuccessMsg(
        `Cartel A3 «Cartel-A3-${property.refCode}-Bobis-Marbella.pdf» descargado con calidad de imprenta.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo generar el PDF A3.');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Barra superior con selector de composición (5 fotos 2+3 o 4 fotos 1+3) + botón de descarga */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gold/40 bg-gold-soft/40 p-4">
        <div>
          <p className="font-serif text-lg font-semibold text-navy-950">
            Cartel de Escaparate A3 Horizontal (420 × 297 mm)
          </p>
          <p className="text-xs text-ink-soft">
            Lo que ves en la vista previa es exactamente el PDF A3 de imprenta (fotos panorámicas center-center + QR real).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-ivory-300 bg-white p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setLayout('2+3')}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 transition-colors ${
                layout === '2+3' ? 'bg-navy-950 text-gold-light' : 'text-ink-soft hover:text-navy-950'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> 2 + 3 fotos (5)
            </button>
            <button
              type="button"
              onClick={() => setLayout('1+3')}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 transition-colors ${
                layout === '1+3' ? 'bg-navy-950 text-gold-light' : 'text-ink-soft hover:text-navy-950'
              }`}
            >
              1 + 3 fotos (4)
            </button>
          </div>

          <button
            type="button"
            disabled={generating}
            onClick={handleDownloadPdf}
            className="btn-tactile btn-brand-gold inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-6 text-sm font-bold shadow-md disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            {generating ? 'Generando PDF A3...' : 'Descargar Cartel A3 (PDF)'}
          </button>
        </div>
      </div>

      {successMsg && (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <Check className="h-4 w-4" /> {successMsg}
        </p>
      )}
      {errorMsg && (
        <p className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          <AlertCircle className="h-4 w-4" /> {errorMsg}
        </p>
      )}

      {/* Bloque de configuración */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div>
            <p className="text-xs font-bold tracking-wide text-navy-950 uppercase">
              1. Elige las {slotCount} fotos panorámicas (haz clic en un hueco y luego en la foto)
            </p>
            <div className={`mt-2.5 grid gap-2 ${layout === '2+3' ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-2 sm:grid-cols-4'}`}>
              {Array.from({ length: slotCount }, (_, slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setActiveSlot(slot)}
                  className={`cursor-pointer overflow-hidden rounded-xl border text-left transition-all ${
                    activeSlot === slot
                      ? 'border-2 border-gold ring-2 ring-gold/40'
                      : 'border-ivory-300 hover:border-gold/70'
                  }`}
                >
                  <div className="relative aspect-[16/9] bg-ivory-100">
                    {selectedPhotos[slot] ? (
                      <img
                        src={selectedPhotos[slot]}
                        alt={slotLabels[slot]}
                        className="h-full w-full object-cover object-center"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[10px] text-ink-muted">
                        Sin foto
                      </div>
                    )}
                    <span className="absolute top-1 left-1 rounded bg-navy-950/85 px-1.5 py-0.5 font-mono text-[10px] font-bold text-gold-light">
                      #{slot + 1}
                    </span>
                  </div>
                  <p className="truncate bg-white px-2 py-1 text-[10px] font-semibold text-navy-900">
                    {slotLabels[slot]}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-ink-soft">
              Galería — haciendo clic rellenas el hueco{' '}
              <strong className="text-navy-950">{slotLabels[activeSlot]}</strong>:
            </p>
            {gallery.length === 0 ? (
              <p className="mt-2 rounded-xl border border-ivory-200 bg-ivory-50 p-4 text-xs text-ink-muted">
                Esta propiedad aún no tiene fotos. Súbelas primero en la pestaña <strong>Fotos</strong>.
              </p>
            ) : (
              <div className="mt-2 grid max-h-56 grid-cols-4 gap-2 overflow-y-auto rounded-xl border border-ivory-200 bg-ivory-50 p-2 sm:grid-cols-6">
                {gallery.map((url, idx) => {
                  const usedIdx = selectedPhotos.slice(0, slotCount).indexOf(url);
                  return (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => assignPhotoToActiveSlot(url)}
                      className={`relative aspect-[16/10] cursor-pointer overflow-hidden rounded-lg border transition-all ${
                        usedIdx >= 0
                          ? 'border-2 border-emerald-500 ring-1 ring-emerald-400'
                          : 'border-ivory-300 hover:border-gold'
                      }`}
                    >
                      <img src={url} alt={`Galería ${idx + 1}`} loading="lazy" className="h-full w-full object-cover object-center" />
                      {usedIdx >= 0 && (
                        <span className="absolute top-1 right-1 rounded bg-emerald-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                          #{usedIdx + 1}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-ivory-200 bg-ivory-50/70 p-4 lg:col-span-5">
          <p className="text-xs font-bold tracking-wide text-navy-950 uppercase">
            2. Datos y Código QR del Cartel
          </p>

          <label className="grid gap-1 text-xs font-semibold text-navy-900">
            Zona en cabecera
            <input
              type="text"
              value={zoneLabel}
              onChange={(e) => setZoneLabel(e.target.value)}
              className="min-h-[38px] w-full min-w-0 rounded-lg border border-ivory-300 bg-white px-3 text-sm font-normal text-ink"
            />
          </label>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-navy-900">
              Teléfono
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="min-h-[38px] w-full min-w-0 rounded-lg border border-ivory-300 bg-white px-3 text-sm font-normal text-ink"
              />
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-navy-900">
              Email
              <input
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-[38px] w-full min-w-0 rounded-lg border border-ivory-300 bg-white px-3 text-sm font-normal text-ink"
              />
            </label>
          </div>

          <label className="grid gap-1 text-xs font-semibold text-navy-900">
            Dirección en esquina inferior izquierda
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="min-h-[38px] w-full min-w-0 rounded-lg border border-ivory-300 bg-white px-3 text-xs font-normal text-ink"
            />
          </label>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-navy-900">
              Extras a mostrar en iconos (hasta 4)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {ALL_EXTRAS.map(({ key, label }) => {
                const active = extras.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleExtra(key)}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-navy-950 bg-navy-950 text-gold-light'
                        : 'border-ivory-300 bg-white text-ink-soft hover:border-gold'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1 text-xs font-semibold text-navy-900">
                <QrCode className="h-3.5 w-3.5 text-bronze" /> Enlace real del QR
              </label>
              <button
                type="button"
                onClick={() =>
                  setQrUrl((cur) =>
                    cur.includes('bobisventas.vercel.app')
                      ? `https://www.bobismarbella.com/propiedades/${property.slug}`
                      : `https://bobisventas.vercel.app/propiedades/${property.slug}`
                  )
                }
                className="cursor-pointer text-[11px] font-semibold text-bronze hover:underline"
              >
                {qrUrl.includes('bobisventas.vercel.app')
                  ? 'Usar bobismarbella.com'
                  : 'Probar con vercel.app'}
              </button>
            </div>
            <input
              type="url"
              value={qrUrl}
              onChange={(e) => setQrUrl(e.target.value)}
              className="min-h-[38px] w-full min-w-0 rounded-lg border border-ivory-300 bg-white px-3 font-mono text-[11px] text-ink"
            />
          </div>
        </div>
      </div>

      {/* VISTA PREVIA REAL PÍXEL POR PÍXEL DEL PDF FINAL */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold tracking-wide text-navy-950 uppercase">
            3. Vista previa exacta del PDF A3 (puedes escanear el QR con tu móvil)
          </p>
          {renderingPreview && <span className="text-xs text-ink-muted">Actualizando vista previa...</span>}
        </div>

        <div className="mx-auto w-full max-w-5xl overflow-hidden rounded-xl border border-ivory-300 bg-white shadow-xl">
          {previewDataUrl ? (
            <img
              src={previewDataUrl}
              alt={`Vista previa Cartel A3 ${property.refCode}`}
              className="block w-full"
            />
          ) : (
            <div className="flex aspect-[420/297] items-center justify-center bg-ivory-50 text-sm text-ink-muted">
              Renderizando vista previa editorial A3...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
