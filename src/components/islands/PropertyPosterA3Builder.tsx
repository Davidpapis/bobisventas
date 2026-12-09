import { useEffect, useState } from 'react';
import {
  Download,
  Phone,
  Mail,
  BedDouble,
  Bath,
  Home,
  Waves,
  Car,
  Sun,
  Check,
  AlertCircle,
  QrCode,
} from 'lucide-react';
import {
  downloadA3PosterPdf,
  generateQrDataUrl,
  type PosterExtraKey,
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

export default function PropertyPosterA3Builder({ property, gallery }: Props) {
  const [selectedPhotos, setSelectedPhotos] = useState<[string, string, string, string]>([
    gallery[0] || property.coverImage || '',
    gallery[1] || gallery[0] || '',
    gallery[2] || gallery[1] || gallery[0] || '',
    gallery[3] || gallery[2] || gallery[0] || '',
  ]);
  const [activeSlot, setActiveSlot] = useState<0 | 1 | 2 | 3>(0);

  const [zoneLabel, setZoneLabel] = useState(() => formatZoneHeader(property.zone));
  const [phone, setPhone] = useState('952 775 793');
  const [email, setEmail] = useState('ventas@bobismarbella.com');
  const [qrUrl, setQrUrl] = useState(`https://www.bobismarbella.com/propiedades/${property.slug}`);
  const [extras, setExtras] = useState<PosterExtraKey[]>(() => getDefaultExtras(property));

  const [qrPreview, setQrPreview] = useState('');
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Sincronizar si cambia de propiedad
  useEffect(() => {
    setSelectedPhotos([
      gallery[0] || property.coverImage || '',
      gallery[1] || gallery[0] || '',
      gallery[2] || gallery[1] || gallery[0] || '',
      gallery[3] || gallery[2] || gallery[0] || '',
    ]);
    setZoneLabel(formatZoneHeader(property.zone));
    setQrUrl(`https://www.bobismarbella.com/propiedades/${property.slug}`);
    setExtras(getDefaultExtras(property));
    setActiveSlot(0);
    setSuccessMsg('');
    setErrorMsg('');
  }, [property.slug]);

  // Regenerar QR real en vista previa al cambiar URL
  useEffect(() => {
    let active = true;
    const cleanUrl = qrUrl.trim() || `https://www.bobismarbella.com/propiedades/${property.slug}`;
    generateQrDataUrl(cleanUrl)
      .then((dataUrl) => {
        if (active) setQrPreview(dataUrl);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [qrUrl, property.slug]);

  function assignPhotoToActiveSlot(photoUrl: string) {
    setSelectedPhotos((prev) => {
      const next: [string, string, string, string] = [...prev] as [string, string, string, string];
      next[activeSlot] = photoUrl;
      return next;
    });
    setActiveSlot((cur) => (cur < 3 ? ((cur + 1) as 0 | 1 | 2 | 3) : 0));
    setSuccessMsg('');
  }

  function toggleExtra(key: PosterExtraKey) {
    setExtras((prev) => {
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      if (prev.length >= 3) return [...prev.slice(1), key];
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
        photos: selectedPhotos,
        phone,
        email,
        qrUrl: qrUrl.trim() || `https://www.bobismarbella.com/propiedades/${property.slug}`,
      });
      setSuccessMsg(`Cartel A3 «Cartel-A3-${property.refCode}-Bobis-Marbella.pdf» descargado y listo para imprimir.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo generar el PDF A3.');
    } finally {
      setGenerating(false);
    }
  }

  const slotLabels: Record<0 | 1 | 2 | 3, string> = {
    0: '1 · Panorámica principal',
    1: '2 · Inferior izquierda',
    2: '3 · Inferior centro',
    3: '4 · Inferior derecha',
  };

  return (
    <div className="space-y-6">
      {/* Barra superior con botón principal de descarga A3 */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gold/40 bg-gold-soft/40 p-4">
        <div>
          <p className="font-serif text-lg font-semibold text-navy-950">
            Cartel de Escaparate A3 Horizontal (420 × 297 mm)
          </p>
          <p className="text-xs text-ink-soft">
            Elige las 4 fotos, revisa los datos y el QR real, y descarga el PDF A3 ligero listo para imprenta.
          </p>
        </div>
        <button
          type="button"
          disabled={generating}
          onClick={handleDownloadPdf}
          className="btn-tactile btn-brand-gold inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-xl px-6 text-sm font-bold shadow-md disabled:opacity-60"
        >
          <Download className="h-4 w-4" />
          {generating ? 'Generando PDF A3...' : 'Descargar Cartel A3 (PDF)'}
        </button>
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

      {/* Bloque de configuración: 4 fotos + textos + QR */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Columna izquierda: selector de las 4 fotos */}
        <div className="space-y-4 lg:col-span-7">
          <div>
            <p className="text-xs font-bold tracking-wide text-navy-950 uppercase">
              1. Elige las 4 fotos del cartel (haz clic en un hueco y luego en la foto)
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {([0, 1, 2, 3] as const).map((slot) => (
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
                  <div className="relative aspect-[16/10] bg-ivory-100">
                    {selectedPhotos[slot] ? (
                      <img
                        src={selectedPhotos[slot]}
                        alt={slotLabels[slot]}
                        className="h-full w-full object-cover"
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
              Galería de esta propiedad — haciendo clic rellenas el hueco{' '}
              <strong className="text-navy-950">{slotLabels[activeSlot]}</strong>:
            </p>
            {gallery.length === 0 ? (
              <p className="mt-2 rounded-xl border border-ivory-200 bg-ivory-50 p-4 text-xs text-ink-muted">
                Esta propiedad aún no tiene fotos. Sube fotos primero en la pestaña <strong>Fotos</strong>.
              </p>
            ) : (
              <div className="mt-2 grid max-h-56 grid-cols-4 gap-2 overflow-y-auto rounded-xl border border-ivory-200 bg-ivory-50 p-2 sm:grid-cols-6">
                {gallery.map((url, idx) => {
                  const usedIdx = selectedPhotos.indexOf(url);
                  return (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => assignPhotoToActiveSlot(url)}
                      className={`group relative aspect-[4/3] cursor-pointer overflow-hidden rounded-lg border transition-all ${
                        usedIdx >= 0
                          ? 'border-2 border-emerald-500 ring-1 ring-emerald-400'
                          : 'border-ivory-300 hover:border-gold'
                      }`}
                    >
                      <img src={url} alt={`Galería ${idx + 1}`} loading="lazy" className="h-full w-full object-cover" />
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

        {/* Columna derecha: textos, extras y URL del QR */}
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

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-navy-900">
              Extras a mostrar en iconos (máx. 3)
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

      {/* VISTA PREVIA FIEL A3 HORIZONTAL */}
      <div className="space-y-2">
        <p className="text-xs font-bold tracking-wide text-navy-950 uppercase">
          3. Vista previa en vivo del Cartel A3 (puedes escanear el QR con tu móvil ahora mismo)
        </p>

        <div className="mx-auto w-full max-w-5xl overflow-hidden rounded-xl border border-ivory-300 bg-white shadow-xl">
          <div className="relative flex aspect-[420/297] flex-col justify-between bg-white px-[3.6%] pt-[2%] pb-[3.2%] text-[#3B1E11]">
            {/* Cabecera */}
            <div className="border-b-2 border-[#C49A5C] pb-[1.2%]">
              <div className="flex items-center justify-center gap-[2.2%]">
                <img
                  src="/images/logo-bobis.png"
                  alt="Inmobiliaria F. Bobis"
                  className="h-7 w-auto object-contain sm:h-10"
                />
                <span className="font-serif text-base tracking-wide text-[#3B1E11] sm:text-2xl md:text-3xl">
                  INMOBILIARIA F. BOBIS
                </span>
                <span className="h-5 w-px bg-[#C49A5C] sm:h-7" />
                <span className="font-serif text-xs tracking-widest text-[#3B1E11] uppercase sm:text-base md:text-xl">
                  {zoneLabel}
                </span>
              </div>
            </div>

            {/* 4 Fotos */}
            <div className="my-[1.4%] flex flex-1 flex-col gap-[1.4%]">
              <div className="relative flex-[1.55] overflow-hidden bg-[#F4EFE8]">
                {selectedPhotos[0] && (
                  <img src={selectedPhotos[0]} alt="Foto principal" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="grid flex-1 grid-cols-3 gap-[1%]">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="relative overflow-hidden bg-[#F4EFE8]">
                    {selectedPhotos[i] && (
                      <img src={selectedPhotos[i]} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" />
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Ref + Precio */}
            <div className="my-[1%] flex items-center gap-[2%]">
              <span className="shrink-0 text-xs font-medium sm:text-lg">Ref. {property.refCode}</span>
              <span className="h-px flex-1 bg-[#C49A5C]" />
              <div className="shrink-0 rounded-full bg-[#EFE2D0] px-[4%] py-[0.8%] font-serif text-base font-bold text-[#54290C] sm:text-2xl md:text-3xl">
                {property.priceFormatted}
              </div>
            </div>

            {/* Iconos */}
            <div className="my-[0.8%] grid grid-cols-6 divide-x divide-[#C49A5C] text-center text-[10px] sm:text-xs md:text-sm">
              <div className="flex flex-col items-center justify-center gap-0.5 px-1">
                <Home className="h-4 w-4 sm:h-5 sm:w-5" />
                <span>{property.builtSqm > 0 ? `${property.builtSqm} m²` : 'Consultar'}</span>
              </div>
              <div className="flex flex-col items-center justify-center gap-0.5 px-1">
                <BedDouble className="h-4 w-4 sm:h-5 sm:w-5" />
                <span>
                  {property.bedrooms} {property.bedrooms === 1 ? 'dormitorio' : 'dormitorios'}
                </span>
              </div>
              <div className="flex flex-col items-center justify-center gap-0.5 px-1">
                <Bath className="h-4 w-4 sm:h-5 sm:w-5" />
                <span>
                  {property.bathrooms} {property.bathrooms === 1 ? 'baño' : 'baños'}
                </span>
              </div>
              {extras.slice(0, 3).map((ex) => (
                <div key={ex} className="flex flex-col items-center justify-center gap-0.5 px-1">
                  {ex === 'pool' && <Waves className="h-4 w-4 sm:h-5 sm:w-5" />}
                  {ex === 'garage' && <Car className="h-4 w-4 sm:h-5 sm:w-5" />}
                  {ex === 'terrace' && <Sun className="h-4 w-4 sm:h-5 sm:w-5" />}
                  {ex === 'beachfront' && <Waves className="h-4 w-4 sm:h-5 sm:w-5" />}
                  {ex === 'seaview' && <Sun className="h-4 w-4 sm:h-5 sm:w-5" />}
                  <span>
                    {ex === 'terrace' && property.terraceSqm > 0
                      ? `Terraza ${property.terraceSqm} m²`
                      : ALL_EXTRAS.find((a) => a.key === ex)?.label}
                  </span>
                </div>
              ))}
            </div>

            {/* Contacto + QR */}
            <div className="mt-[0.8%] flex items-center justify-between gap-2 text-[10px] sm:text-sm md:text-base">
              <div className="flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 sm:h-5 sm:w-5" />
                <span>{phone}</span>
              </div>
              <span className="h-5 w-px bg-[#C49A5C]" />
              <div className="flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 sm:h-5 sm:w-5" />
                <span className="truncate">{email}</span>
              </div>
              <span className="h-5 w-px bg-[#C49A5C]" />
              <div className="flex items-center gap-2">
                {qrPreview && (
                  <img
                    src={qrPreview}
                    alt="Código QR propiedad"
                    className="h-10 w-10 rounded border border-ivory-200 sm:h-14 sm:w-14"
                  />
                )}
                <div className="text-[9px] leading-tight sm:text-xs">
                  <div>Descubre</div>
                  <div>esta</div>
                  <div>propiedad</div>
                </div>
              </div>
            </div>

            {/* Onda decorativa inferior */}
            <svg
              viewBox="0 0 1200 60"
              preserveAspectRatio="none"
              className="pointer-events-none absolute right-0 bottom-0 left-0 h-[3.2%] w-full"
              aria-hidden="true"
            >
              <path d="M0,26 C340,-10 780,55 1200,18 L1200,60 L0,60 Z" fill="#EFE2D0" />
              <path d="M0,26 C340,-10 780,55 1200,18" fill="none" stroke="#C49A5C" strokeWidth="4" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
