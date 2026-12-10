import { useEffect, useState, type SyntheticEvent } from 'react';
import {
  User,
  Home,
  Images,
  FileText,
  ExternalLink,
  Check,
  AlertCircle,
  Upload,
  Trash2,
  Star,
  ArrowLeft,
  ArrowRight,
  Download,
  ShieldCheck,
  Archive,
  GripVertical,
  Printer,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { OwnerRecord } from '../../lib/owners-store';
import type { DocumentCategory, PropertyDocumentRow } from '../../lib/documents-store';
import { PROPERTY_EXTRAS_CATALOG } from '../../lib/property-extras';
import {
  formatPrivateAddress,
  isValidPublicMapCoord,
  parsePrivateAddress,
} from '../../lib/geo-privacy';
import type { PropertySummaryRow } from './OwnersDashboard';
import PropertyPosterA3Builder from './PropertyPosterA3Builder';
import AdminLocationPicker, { type MapSelectionValue } from './AdminLocationPicker';

type TabKey = 'owner' | 'property' | 'photos' | 'docs' | 'poster';

interface Props {
  property: PropertySummaryRow;
  ownerDraft: OwnerRecord;
  onChangeOwnerDraft: (next: OwnerRecord) => void;
  onSaveOwner: (e: SyntheticEvent, mapSelection?: MapSelectionValue) => Promise<void>;
  savingOwner: boolean;
  ownerStatusMsg: string;
  optimizeImage: (file: File) => Promise<File>;
  onPropertyUpdated: (updated: PropertySummaryRow) => void;
  onPropertyDeleted: (slug: string) => void;
  onBack: () => void;
}

const DOC_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  escritura: 'Escritura',
  nota_simple: 'Nota Simple',
  dni: 'DNI Propietario',
  contrato: 'Contrato / Encargo',
  varios: 'Varios',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatEur(price: number): string {
  if (!price || price <= 0) return 'Consultar';
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(price);
}

function deriveInitialMapSelection(
  property: PropertySummaryRow,
  ownerAddress: string
): MapSelectionValue {
  const hasValidPin = isValidPublicMapCoord(property.locationLat, property.locationLng);
  const showOnMap =
    hasValidPin &&
    (Boolean(ownerAddress.trim()) || property.locationAddress === 'Mapa verificado');
  return {
    showOnMap,
    lat: hasValidPin ? (property.locationLat ?? null) : null,
    lng: hasValidPin ? (property.locationLng ?? null) : null,
  };
}

export default function PropertyCrmEditor({
  property,
  ownerDraft,
  onChangeOwnerDraft,
  onSaveOwner,
  savingOwner,
  ownerStatusMsg,
  optimizeImage,
  onPropertyUpdated,
  onPropertyDeleted,
  onBack,
}: Props) {
  const [tab, setTab] = useState<TabKey>('owner');

  // Estado edición de propiedad pública
  const [propForm, setPropForm] = useState({
    refCode: property.refCode,
    priceEur: property.priceEur,
    status: property.status,
    isActive: property.isActive,
    featured: property.featured,
    propertyType: property.propertyType,
    zone: property.zone,
    bedrooms: property.bedrooms,
    bathrooms: property.bathrooms,
    builtSqm: property.builtSqm,
    terraceSqm: property.terraceSqm,
    seaView: property.seaView,
    beachfront: property.beachfront,
    hasPool: property.hasPool,
    hasGarage: property.hasGarage,
    titleEs: property.title,
    titleEn: property.titleEn,
    descriptionEs: property.descriptionEs,
    descriptionEn: '',
    featuresEs: property.featuresEs || [],
  });
  const [savingProp, setSavingProp] = useState(false);
  const [generatingPropCopyMode, setGeneratingPropCopyMode] = useState<'generate' | 'improve' | null>(null);
  const [propMsg, setPropMsg] = useState('');
  const [propErr, setPropErr] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingProp, setDeletingProp] = useState(false);

  // Estado gestor de fotos
  const [gallery, setGallery] = useState<string[]>(property.gallery);
  const [galleryDirty, setGalleryDirty] = useState(false);
  const [savingGallery, setSavingGallery] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [photoMsg, setPhotoMsg] = useState('');
  const [photoErr, setPhotoErr] = useState('');
  const [dragPhotoIdx, setDragPhotoIdx] = useState<number | null>(null);
  const [dragOverPhotoIdx, setDragOverPhotoIdx] = useState<number | null>(null);

  // Estado expediente y documentos privados
  const [docs, setDocs] = useState<PropertyDocumentRow[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [docCategory, setDocCategory] = useState<DocumentCategory>('escritura');
  const [docNotes, setDocNotes] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docMsg, setDocMsg] = useState('');
  const [docErr, setDocErr] = useState('');
  const [addrFields, setAddrFields] = useState(() => parsePrivateAddress(ownerDraft.ownerAddress || ''));
  const [mapSelection, setMapSelection] = useState<MapSelectionValue>(() =>
    deriveInitialMapSelection(property, ownerDraft.ownerAddress || '')
  );

  function updateAddressField(patch: Partial<typeof addrFields>) {
    const next = { ...addrFields, ...patch };
    setAddrFields(next);
    onChangeOwnerDraft({
      ...ownerDraft,
      ownerAddress: formatPrivateAddress(next),
    });
  }

  // Sincronizar al cambiar de propiedad seleccionada
  useEffect(() => {
    setPropForm({
      refCode: property.refCode,
      priceEur: property.priceEur,
      status: property.status,
      isActive: property.isActive,
      featured: property.featured,
      propertyType: property.propertyType,
      zone: property.zone,
      bedrooms: property.bedrooms,
      bathrooms: property.bathrooms,
      builtSqm: property.builtSqm,
      terraceSqm: property.terraceSqm,
      seaView: property.seaView,
      beachfront: property.beachfront,
      hasPool: property.hasPool,
      hasGarage: property.hasGarage,
      titleEs: property.title,
      titleEn: property.titleEn,
      descriptionEs: property.descriptionEs,
      descriptionEn: '',
      featuresEs: property.featuresEs || [],
    });
    setGallery(property.gallery);
    setGalleryDirty(false);
    setPropMsg('');
    setPropErr('');
    setPhotoMsg('');
    setPhotoErr('');
    setDocMsg('');
    setDocErr('');
    setConfirmDelete(false);
    setAddrFields(parsePrivateAddress(ownerDraft.ownerAddress || ''));
    setMapSelection(deriveInitialMapSelection(property, ownerDraft.ownerAddress || ''));
  }, [property.slug]);

  async function loadDocuments(slug: string) {
    setLoadingDocs(true);
    setDocErr('');
    try {
      const res = await fetch(`/api/admin/documents?slug=${encodeURIComponent(slug)}`);
      const data = (await res.json()) as { ok?: boolean; documents?: PropertyDocumentRow[]; error?: string };
      if (res.ok && data.ok) {
        setDocs(data.documents || []);
      } else {
        setDocErr(data.error || 'No se pudieron cargar los documentos.');
      }
    } catch {
      setDocErr('Error de conexión al cargar documentos.');
    } finally {
      setLoadingDocs(false);
    }
  }

  useEffect(() => {
    if (tab === 'docs') {
      void loadDocuments(property.slug);
    }
  }, [tab, property.slug]);

  async function handleSaveProperty(e: SyntheticEvent) {
    e.preventDefault();
    setSavingProp(true);
    setPropMsg('');
    setPropErr('');
    try {
      const res = await fetch('/api/admin/properties', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          updates: [
            {
              slug: property.slug,
              refCode: propForm.refCode,
              priceEur: Number(propForm.priceEur) || 0,
              status: propForm.status,
              isActive: propForm.isActive,
              featured: propForm.featured,
              propertyType: propForm.propertyType,
              zone: propForm.zone,
              bedrooms: Number(propForm.bedrooms) || 0,
              bathrooms: Number(propForm.bathrooms) || 0,
              builtSqm: Number(propForm.builtSqm) || 0,
              terraceSqm: Number(propForm.terraceSqm) || 0,
              seaView: propForm.seaView,
              beachfront: propForm.beachfront,
              hasPool: propForm.hasPool,
              hasGarage: propForm.hasGarage,
              titleEs: propForm.titleEs,
              titleEn: propForm.titleEn || propForm.titleEs,
              descriptionEs: propForm.descriptionEs,
              featuresEs: propForm.featuresEs,
              ...(propForm.descriptionEn ? { descriptionEn: propForm.descriptionEn } : {}),
            },
          ],
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setPropErr(data.error || 'No se pudieron guardar los cambios.');
        return;
      }
      onPropertyUpdated({
        ...property,
        refCode: propForm.refCode.trim().toUpperCase(),
        priceEur: Number(propForm.priceEur) || 0,
        priceFormatted: formatEur(Number(propForm.priceEur) || 0),
        status: propForm.status,
        isActive: propForm.isActive,
        featured: propForm.featured,
        propertyType: propForm.propertyType,
        zone: propForm.zone,
        bedrooms: Number(propForm.bedrooms) || 0,
        bathrooms: Number(propForm.bathrooms) || 0,
        builtSqm: Number(propForm.builtSqm) || 0,
        terraceSqm: Number(propForm.terraceSqm) || 0,
        seaView: propForm.seaView,
        beachfront: propForm.beachfront,
        hasPool: propForm.hasPool,
        hasGarage: propForm.hasGarage,
        title: propForm.titleEs,
        titleEn: propForm.titleEn || propForm.titleEs,
        descriptionEs: propForm.descriptionEs,
        featuresEs: propForm.featuresEs,
      });
      setPropMsg('Cambios de propiedad guardados en Supabase.');
    } catch {
      setPropErr('Error de conexión al guardar la propiedad.');
    } finally {
      setSavingProp(false);
    }
  }

  async function handleGeneratePropertyCopy(mode: 'generate' | 'improve') {
    setGeneratingPropCopyMode(mode);
    setPropErr('');
    setPropMsg('');
    try {
      const res = await fetch('/api/admin/generate-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          propertyType: propForm.propertyType,
          zone: propForm.zone,
          priceEur: Number(propForm.priceEur) || 0,
          bedrooms: Number(propForm.bedrooms) || 0,
          bathrooms: Number(propForm.bathrooms) || 0,
          builtSqm: Number(propForm.builtSqm) || 0,
          terraceSqm: Number(propForm.terraceSqm) || 0,
          beachfront: propForm.beachfront,
          seaView: propForm.seaView,
          hasPool: propForm.hasPool,
          hasGarage: propForm.hasGarage,
          currentTitle: propForm.titleEs,
          currentDescription: propForm.descriptionEs,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        source?: 'gemini' | 'fallback';
        titleEs?: string;
        titleEn?: string;
        descriptionEs?: string;
        descriptionEn?: string;
      };
      if (!res.ok || !data.ok || !data.titleEs || !data.descriptionEs) {
        setPropErr(data.error || 'No se pudo generar el texto automático.');
        return;
      }
      setPropForm((prev) => ({
        ...prev,
        titleEs: data.titleEs!,
        titleEn: data.titleEn || prev.titleEn,
        descriptionEs: data.descriptionEs!,
        descriptionEn: data.descriptionEn || prev.descriptionEn,
      }));
      setPropMsg(
        mode === 'improve'
          ? 'Texto actual mejorado con IA (ES + EN). Revisa y pulsa Guardar cambios.'
          : data.source === 'gemini'
            ? 'Textos regenerados con IA (ES + EN). Revisa y pulsa Guardar cambios.'
            : 'Textos generados (ES + EN). Revisa y pulsa Guardar cambios.'
      );
    } catch {
      setPropErr('Error de conexión al generar el texto.');
    } finally {
      setGeneratingPropCopyMode(null);
    }
  }

  async function handleDeleteProperty() {
    setDeletingProp(true);
    setPropErr('');
    try {
      const res = await fetch(`/api/admin/properties?slug=${encodeURIComponent(property.slug)}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setPropErr(data.error || 'No se pudo eliminar la propiedad.');
        return;
      }
      onPropertyDeleted(property.slug);
    } catch {
      setPropErr('Error de conexión al eliminar.');
    } finally {
      setDeletingProp(false);
    }
  }

  // Fotos: mover izquierda / derecha / portada
  function movePhoto(idx: number, targetIdx: number) {
    if (targetIdx < 0 || targetIdx >= gallery.length || idx === targetIdx) return;
    const copy = [...gallery];
    const [moved] = copy.splice(idx, 1);
    if (moved) copy.splice(targetIdx, 0, moved);
    setGallery(copy);
    setGalleryDirty(true);
    setPhotoMsg('');
    setPhotoErr('');
  }

  async function handleSaveGalleryOrder() {
    setSavingGallery(true);
    setPhotoMsg('');
    setPhotoErr('');
    try {
      const res = await fetch('/api/admin/photos', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: property.slug, gallery }),
      });
      const data = (await res.json()) as { ok?: boolean; gallery?: string[]; coverImage?: string; error?: string };
      if (!res.ok || !data.ok) {
        setPhotoErr(data.error || 'No se pudo guardar el orden de las fotos.');
        return;
      }
      const nextGallery = data.gallery || gallery;
      setGallery(nextGallery);
      setGalleryDirty(false);
      setPhotoMsg('Orden de fotos y portada guardados.');
      onPropertyUpdated({
        ...property,
        gallery: nextGallery,
        coverImage: data.coverImage || nextGallery[0] || '',
      });
    } catch {
      setPhotoErr('Error de conexión al guardar orden de fotos.');
    } finally {
      setSavingGallery(false);
    }
  }

  async function handleUploadMorePhotos(e: SyntheticEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const files = Array.from(input.files || []);
    if (files.length === 0) return;

    setUploadingPhotos(true);
    setPhotoMsg('');
    setPhotoErr('');
    const BATCH_SIZE = 3;
    let totalAdded = 0;
    let latestGallery = gallery;
    let latestCover = property.coverImage;

    try {
      for (let i = 0; i < files.length; i += BATCH_SIZE) {
        const chunk = files.slice(i, i + BATCH_SIZE);
        setPhotoMsg(
          `Optimizando y subiendo fotos (${i + 1}–${Math.min(i + chunk.length, files.length)} / ${files.length})...`
        );
        const fd = new FormData();
        fd.append('slug', property.slug);
        for (const file of chunk) {
          const optimized = await optimizeImage(file);
          fd.append('photos', optimized);
        }

        const res = await fetch('/api/admin/photos', { method: 'POST', body: fd });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          gallery?: string[];
          coverImage?: string;
          added?: number;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          setPhotoErr(
            totalAdded > 0
              ? `Se subieron ${totalAdded} foto(s), pero falló un lote (${data.error || `HTTP ${res.status}`}). Vuelve a seleccionar las restantes.`
              : data.error || `Error subiendo fotos (HTTP ${res.status}).`
          );
          return;
        }
        totalAdded += data.added || chunk.length;
        latestGallery = data.gallery || latestGallery;
        latestCover = data.coverImage || latestGallery[0] || '';
        setGallery(latestGallery);
        setGalleryDirty(false);
        onPropertyUpdated({
          ...property,
          gallery: latestGallery,
          coverImage: latestCover,
        });
      }

      setPhotoMsg(`${totalAdded} foto(s) optimizadas a WebP y subidas correctamente.`);
    } catch {
      setPhotoErr(
        totalAdded > 0
          ? `Se subieron ${totalAdded} foto(s) antes de perder la conexión.`
          : 'Error de conexión al subir fotos.'
      );
    } finally {
      setUploadingPhotos(false);
      input.value = '';
    }
  }

  async function handleDeletePhoto(photoUrl: string) {
    setPhotoMsg('');
    setPhotoErr('');
    try {
      const res = await fetch('/api/admin/photos', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: property.slug, photoUrl }),
      });
      const data = (await res.json()) as { ok?: boolean; gallery?: string[]; coverImage?: string; error?: string };
      if (!res.ok || !data.ok) {
        setPhotoErr(data.error || 'No se pudo eliminar la foto.');
        return;
      }
      const nextGallery = data.gallery || gallery.filter((u) => u !== photoUrl);
      setGallery(nextGallery);
      setGalleryDirty(false);
      setPhotoMsg('Foto eliminada.');
      onPropertyUpdated({
        ...property,
        gallery: nextGallery,
        coverImage: data.coverImage || nextGallery[0] || '',
      });
    } catch {
      setPhotoErr('Error de conexión al eliminar la foto.');
    }
  }

  // Documentos privados
  async function handleUploadDocument(e: SyntheticEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    setUploadingDoc(true);
    setDocMsg('');
    setDocErr('');
    try {
      const fd = new FormData();
      fd.append('slug', property.slug);
      fd.append('category', docCategory);
      fd.append('notes', docNotes);
      fd.append('file', file);

      const res = await fetch('/api/admin/documents', { method: 'POST', body: fd });
      const data = (await res.json()) as { ok?: boolean; document?: PropertyDocumentRow; error?: string };
      if (!res.ok || !data.ok || !data.document) {
        setDocErr(data.error || 'Error subiendo documento.');
        return;
      }
      setDocs((prev) => [data.document!, ...prev]);
      setDocNotes('');
      setDocMsg(`Documento «${data.document.fileName}» guardado en almacén privado.`);
    } catch {
      setDocErr('Error de conexión al subir el documento.');
    } finally {
      setUploadingDoc(false);
      input.value = '';
    }
  }

  async function handleOpenDocument(docId: string) {
    setDocErr('');
    try {
      const res = await fetch(`/api/admin/documents?downloadId=${encodeURIComponent(docId)}`);
      const data = (await res.json()) as { ok?: boolean; signedUrl?: string; error?: string };
      if (!res.ok || !data.ok || !data.signedUrl) {
        setDocErr(data.error || 'No se pudo abrir el documento.');
        return;
      }
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch {
      setDocErr('Error de conexión al generar el enlace seguro.');
    }
  }

  async function handleDeleteDocument(docId: string) {
    setDocErr('');
    try {
      const res = await fetch(`/api/admin/documents?id=${encodeURIComponent(docId)}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setDocErr(data.error || 'No se pudo eliminar el documento.');
        return;
      }
      setDocs((prev) => prev.filter((d) => d.id !== docId));
      setDocMsg('Documento eliminado definitivamente.');
    } catch {
      setDocErr('Error de conexión al eliminar documento.');
    }
  }

  return (
    <div className="space-y-6 rounded-2xl border border-gold/40 bg-surface p-6 shadow-lg sm:p-8">
      {/* Cabecera amplia con botón Volver al listado */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-ivory-200 pb-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-ivory-300 bg-ivory-50 px-3.5 text-xs font-bold text-navy-950 hover:border-gold hover:bg-gold-soft/50"
          >
            <ArrowLeft className="h-4 w-4" /> Volver al listado
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-navy-950 px-2 py-0.5 font-mono text-xs font-bold text-gold-light">
                {property.refCode}
              </span>
              <span className="text-xs font-semibold text-bronze">{property.zone}</span>
              <span className="text-xs font-bold text-navy-950">{property.priceFormatted}</span>
              {!property.isActive && (
                <span className="inline-flex items-center gap-1 rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700 uppercase">
                  <Archive className="h-3 w-3" /> Archivada
                </span>
              )}
              {property.status === 'reserved' && (
                <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 uppercase">
                  Reservada
                </span>
              )}
              {property.status === 'sold' && (
                <span className="rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 uppercase">
                  Vendida
                </span>
              )}
            </div>
            <h2 className="mt-1 font-serif text-xl font-semibold text-navy-950 sm:text-2xl">
              {property.title}
            </h2>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('poster')}
            className="btn-tactile btn-brand-gold inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold"
          >
            <Printer className="h-3.5 w-3.5" /> Crear Cartel A3
          </button>
          <a
            href={`/window-card/${property.slug}?logo=1`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-ivory-300 px-3.5 text-xs font-semibold text-navy-900 hover:border-gold"
          >
            Ficha A4 <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            href={property.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-ivory-300 px-3.5 text-xs font-semibold text-navy-900 hover:border-gold"
          >
            Ver en web <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Selector de 5 pestañas amplio */}
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-ivory-100 p-1.5 sm:grid-cols-5">
        {(
          [
            { id: 'owner', label: 'Propietario', icon: User },
            { id: 'property', label: 'Propiedad', icon: Home },
            { id: 'photos', label: `Fotos (${gallery.length})`, icon: Images },
            { id: 'docs', label: 'Expediente', icon: FileText },
            { id: 'poster', label: 'Cartel A3', icon: Printer },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition-colors sm:text-sm ${
              tab === id
                ? 'bg-navy-950 text-gold-light shadow-sm'
                : 'text-ink-soft hover:bg-white/70 hover:text-navy-950'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {/* PESTAÑA 1: PROPIETARIO PRIVADO */}
      {tab === 'owner' && (
        <form onSubmit={(e) => onSaveOwner(e, mapSelection)} className="space-y-3">
          <div className="grid gap-3">
            <label className="grid gap-1 text-xs font-semibold text-navy-900">
              Nombre del propietario / contacto
              <input
                type="text"
                value={ownerDraft.ownerName}
                onChange={(e) => onChangeOwnerDraft({ ...ownerDraft, ownerName: e.target.value })}
                className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm font-normal text-ink"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold text-navy-900">
                Teléfono / WhatsApp
                <input
                  type="text"
                  value={ownerDraft.ownerPhone}
                  onChange={(e) => onChangeOwnerDraft({ ...ownerDraft, ownerPhone: e.target.value })}
                  className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm font-normal text-ink"
                />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-navy-900">
                Email
                <input
                  type="email"
                  value={ownerDraft.ownerEmail}
                  onChange={(e) => onChangeOwnerDraft({ ...ownerDraft, ownerEmail: e.target.value })}
                  className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm font-normal text-ink"
                />
              </label>
            </div>
            <div className="space-y-2.5 rounded-xl border border-ivory-200 bg-ivory-50/70 p-3.5">
              <p className="text-xs font-semibold text-navy-900">
                Dirección exacta del inmueble (privada · actualiza la zona aproximada del mapa)
              </p>
              <label className="grid min-w-0 gap-1 text-[11px] font-medium text-ink-soft">
                Calle / Avenida / Urbanización
                <input
                  type="text"
                  value={addrFields.street}
                  onChange={(e) => updateAddressField({ street: e.target.value })}
                  placeholder="Ej. Calle Camilo José Cela"
                  className="min-h-[40px] w-full min-w-0 rounded-lg border border-ivory-300 bg-white px-3 text-sm font-normal text-ink"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="grid min-w-0 gap-1 text-[11px] font-medium text-ink-soft">
                  Bloque / Edificio
                  <input
                    type="text"
                    value={addrFields.block}
                    onChange={(e) => updateAddressField({ block: e.target.value })}
                    placeholder="Ej. Blq. 2"
                    className="min-h-[40px] w-full min-w-0 rounded-lg border border-ivory-300 bg-white px-3 text-sm font-normal text-ink"
                  />
                </label>
                <label className="grid min-w-0 gap-1 text-[11px] font-medium text-ink-soft">
                  Nº / Portal / Puerta
                  <input
                    type="text"
                    value={addrFields.number}
                    onChange={(e) => updateAddressField({ number: e.target.value })}
                    placeholder="Ej. 13, 4ºB"
                    className="min-h-[40px] w-full min-w-0 rounded-lg border border-ivory-300 bg-white px-3 text-sm font-normal text-ink"
                  />
                </label>
                <label className="grid min-w-0 gap-1 text-[11px] font-medium text-ink-soft">
                  Código Postal
                  <input
                    type="text"
                    value={addrFields.postalCode}
                    onChange={(e) => updateAddressField({ postalCode: e.target.value })}
                    placeholder="29602"
                    className="min-h-[40px] w-full min-w-0 rounded-lg border border-ivory-300 bg-white px-3 text-sm font-normal text-ink"
                  />
                </label>
              </div>
            </div>

            <AdminLocationPicker
              key={property.slug}
              zone={property.zone}
              initialLat={mapSelection.lat}
              initialLng={mapSelection.lng}
              initialShowOnMap={mapSelection.showOnMap}
              onChange={setMapSelection}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold text-navy-900">
                Ubicación de llaves
                <input
                  type="text"
                  value={ownerDraft.keysLocation}
                  onChange={(e) => onChangeOwnerDraft({ ...ownerDraft, keysLocation: e.target.value })}
                  placeholder="Oficina gancho 14 / Portero"
                  className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm font-normal text-ink"
                />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-navy-900">
                Acuerdo de comisión
                <input
                  type="text"
                  value={ownerDraft.commission}
                  onChange={(e) => onChangeOwnerDraft({ ...ownerDraft, commission: e.target.value })}
                  placeholder="Ej. 5% + IVA"
                  className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm font-normal text-ink"
                />
              </label>
            </div>
            <label className="grid gap-1 text-xs font-semibold text-navy-900">
              Álbum privado (Google Photos / Drive)
              <input
                type="url"
                value={ownerDraft.privateAlbumUrl}
                onChange={(e) => onChangeOwnerDraft({ ...ownerDraft, privateAlbumUrl: e.target.value })}
                placeholder="https://..."
                className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm font-normal text-ink"
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-navy-900">
              Notas privadas internas
              <textarea
                rows={4}
                value={ownerDraft.privateNote}
                onChange={(e) => onChangeOwnerDraft({ ...ownerDraft, privateNote: e.target.value })}
                className="rounded-lg border border-ivory-300 bg-ivory-50 p-3 text-sm font-normal text-ink"
              />
            </label>
          </div>

          {ownerStatusMsg && (
            <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
              <Check className="h-4 w-4" /> {ownerStatusMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={savingOwner}
            className="btn-tactile btn-brand-gold min-h-[44px] w-full cursor-pointer rounded-xl text-sm font-bold disabled:opacity-60"
          >
            {savingOwner ? 'Guardando...' : 'Guardar ficha de propietario'}
          </button>
        </form>
      )}

      {/* PESTAÑA 2: PROPIEDAD PÚBLICA + ARCHIVAR / ELIMINAR */}
      {tab === 'property' && (
        <form onSubmit={handleSaveProperty} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-semibold text-navy-900">
              Referencia
              <input
                type="text"
                required
                value={propForm.refCode}
                onChange={(e) => setPropForm({ ...propForm, refCode: e.target.value })}
                className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 font-mono text-sm text-ink"
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-navy-900">
              Precio (€)
              <input
                type="number"
                min={0}
                step={1000}
                value={propForm.priceEur}
                onChange={(e) => setPropForm({ ...propForm, priceEur: Number(e.target.value) })}
                className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm text-ink"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-semibold text-navy-900">
              Estado comercial
              <select
                value={propForm.status}
                onChange={(e) =>
                  setPropForm({ ...propForm, status: e.target.value as 'available' | 'reserved' | 'sold' })
                }
                className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm text-ink"
              >
                <option value="available">En Venta</option>
                <option value="reserved">Reservada</option>
                <option value="sold">Vendida</option>
              </select>
              {propForm.status === 'sold' && (
                <span className="text-[11px] font-medium text-rose-700">
                  Saldrá con ribbon translúcido VENDIDA durante 30 días y después desaparecerá sola del catálogo público (seguirá en tu historial privado).
                </span>
              )}
            </label>
            <label className="grid gap-1 text-xs font-semibold text-navy-900">
              Visibilidad en la web
              <select
                value={propForm.isActive ? 'active' : 'archived'}
                onChange={(e) => setPropForm({ ...propForm, isActive: e.target.value === 'active' })}
                className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm text-ink"
              >
                <option value="active">Publicada (visible)</option>
                <option value="archived">Archivada (oculta, historial intacto)</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs font-semibold text-bronze uppercase">Títulos y descripción</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={generatingPropCopyMode !== null}
                onClick={() => void handleGeneratePropertyCopy('generate')}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-gold bg-gold-soft/70 px-3 text-xs font-bold text-navy-900 transition-colors hover:bg-gold disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5 text-bronze" />
                {generatingPropCopyMode === 'generate' ? 'Redactando...' : 'Generar con IA (ES + EN)'}
              </button>
              <button
                type="button"
                disabled={generatingPropCopyMode !== null}
                onClick={() => void handleGeneratePropertyCopy('improve')}
                title="Mejora el título y la descripción actuales conservando todos los datos"
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-navy-900/20 bg-white px-3 text-xs font-bold text-navy-900 transition-colors hover:border-gold hover:bg-ivory-50 disabled:opacity-60"
              >
                <Wand2 className="h-3.5 w-3.5 text-bronze" />
                {generatingPropCopyMode === 'improve' ? 'Mejorando...' : 'Mejorar texto actual'}
              </button>
            </div>
          </div>

          <label className="grid gap-1 text-xs font-semibold text-navy-900">
            Título (Español)
            <input
              type="text"
              required
              minLength={5}
              value={propForm.titleEs}
              onChange={(e) => setPropForm({ ...propForm, titleEs: e.target.value })}
              className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm text-ink"
            />
          </label>

          <label className="grid gap-1 text-xs font-semibold text-navy-900">
            Título (Inglés)
            <input
              type="text"
              value={propForm.titleEn}
              onChange={(e) => setPropForm({ ...propForm, titleEn: e.target.value })}
              className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm text-ink"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-semibold text-navy-900">
              Zona
              <input
                type="text"
                value={propForm.zone}
                onChange={(e) => setPropForm({ ...propForm, zone: e.target.value })}
                className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm text-ink"
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-navy-900">
              Tipología
              <select
                value={propForm.propertyType}
                onChange={(e) =>
                  setPropForm({
                    ...propForm,
                    propertyType: e.target.value as PropertySummaryRow['propertyType'],
                  })
                }
                className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm text-ink"
              >
                <option value="apartment">Apartamento</option>
                <option value="penthouse">Ático</option>
                <option value="duplex">Dúplex</option>
                <option value="studio">Estudio</option>
                <option value="villa">Villa</option>
                <option value="townhouse">Casa Adosada</option>
                <option value="commercial">Local Comercial</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-navy-900">
              Dorm.
              <input
                type="number"
                min={0}
                max={15}
                value={propForm.bedrooms}
                onChange={(e) => setPropForm({ ...propForm, bedrooms: Number(e.target.value) })}
                className="min-h-[40px] w-full min-w-0 rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm"
              />
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-navy-900">
              Baños
              <input
                type="number"
                min={0}
                max={15}
                step={0.5}
                value={propForm.bathrooms}
                onChange={(e) => setPropForm({ ...propForm, bathrooms: Number(e.target.value) })}
                className="min-h-[40px] w-full min-w-0 rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm"
              />
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-navy-900">
              m² const.
              <input
                type="number"
                min={0}
                value={propForm.builtSqm}
                onChange={(e) => setPropForm({ ...propForm, builtSqm: Number(e.target.value) })}
                className="min-h-[40px] w-full min-w-0 rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm"
              />
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-navy-900">
              m² terr.
              <input
                type="number"
                min={0}
                value={propForm.terraceSqm}
                onChange={(e) => setPropForm({ ...propForm, terraceSqm: Number(e.target.value) })}
                className="min-h-[40px] w-full min-w-0 rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-3 text-xs text-navy-900">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={propForm.featured}
                onChange={(e) => setPropForm({ ...propForm, featured: e.target.checked })}
              />
              Destacado
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={propForm.beachfront}
                onChange={(e) => setPropForm({ ...propForm, beachfront: e.target.checked })}
              />
              1ª línea
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={propForm.seaView}
                onChange={(e) => setPropForm({ ...propForm, seaView: e.target.checked })}
              />
              Vistas mar
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={propForm.hasPool}
                onChange={(e) => setPropForm({ ...propForm, hasPool: e.target.checked })}
              />
              Piscina
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={propForm.hasGarage}
                onChange={(e) => setPropForm({ ...propForm, hasGarage: e.target.checked })}
              />
              Garaje
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-bronze uppercase">Extras y calidades</span>
            <div className="flex flex-wrap gap-2">
              {PROPERTY_EXTRAS_CATALOG.map((extra) => {
                const checked = propForm.featuresEs.some(
                  (f) => f.trim().toLowerCase() === extra.es.toLowerCase()
                );
                return (
                  <label
                    key={extra.es}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      checked
                        ? 'border-gold bg-gold-soft text-navy-900'
                        : 'border-ivory-300 bg-ivory-50 text-ink-soft hover:border-gold/60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const on = e.target.checked;
                        setPropForm((prev) => ({
                          ...prev,
                          featuresEs: on
                            ? [...prev.featuresEs, extra.es]
                            : prev.featuresEs.filter(
                                (item) => item.trim().toLowerCase() !== extra.es.toLowerCase()
                              ),
                        }));
                      }}
                      className="h-3.5 w-3.5 accent-navy-900"
                    />
                    <span>{extra.es}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <label className="grid gap-1 text-xs font-semibold text-navy-900">
            Descripción pública
            <textarea
              rows={9}
              value={propForm.descriptionEs}
              onChange={(e) => setPropForm({ ...propForm, descriptionEs: e.target.value })}
              className="rounded-lg border border-ivory-300 bg-ivory-50 p-3.5 text-sm leading-relaxed font-normal text-ink"
            />
          </label>

          {propMsg && (
            <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
              <Check className="h-4 w-4" /> {propMsg}
            </p>
          )}
          {propErr && (
            <p className="flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              <AlertCircle className="h-4 w-4" /> {propErr}
            </p>
          )}

          <button
            type="submit"
            disabled={savingProp}
            className="btn-tactile btn-brand-gold min-h-[44px] w-full cursor-pointer rounded-xl text-sm font-bold disabled:opacity-60"
          >
            {savingProp ? 'Guardando...' : 'Guardar cambios de la propiedad'}
          </button>

          {/* Zona peligrosa: borrar definitivamente (si prefieres conservar historial, usa Archivada arriba) */}
          <div className="border-t border-ivory-200 pt-3">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-rose-700 hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" /> Eliminar propiedad definitivamente...
              </button>
            ) : (
              <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900">
                <p className="font-semibold">
                  ¿Seguro? Esto borrará la propiedad, su propietario y sus documentos permanentemente. Si solo se ha vendido o retirado, usa <strong>Archivada</strong> arriba para conservar el expediente.
                </p>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    disabled={deletingProp}
                    onClick={handleDeleteProperty}
                    className="cursor-pointer rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white hover:bg-rose-700"
                  >
                    {deletingProp ? 'Eliminando...' : 'Sí, eliminar todo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="cursor-pointer rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-semibold text-rose-800"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>
        </form>
      )}

      {/* PESTAÑA 3: GESTOR DE FOTOS (ORDENAR, PORTADA, SUBIR OPTIMIZADAS, BORRAR) */}
      {tab === 'photos' && (
        <div className="space-y-3">
          <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-gold/60 bg-gold-soft/40 p-4 text-center hover:bg-gold-soft/70">
            <Upload className="h-5 w-5 text-bronze" />
            <span className="text-xs font-bold text-navy-950">
              {uploadingPhotos ? 'Optimizando y subiendo fotos...' : 'Añadir nuevas fotos (optimización automática WebP)'}
            </span>
            <span className="text-[11px] text-ink-muted">
              Se reducen automáticamente a máx. 1600 px (~150 KB) antes de guardarse
            </span>
            <input
              type="file"
              multiple
              accept="image/*"
              disabled={uploadingPhotos}
              onChange={handleUploadMorePhotos}
              className="hidden"
            />
          </label>

          {galleryDirty && (
            <button
              type="button"
              disabled={savingGallery}
              onClick={handleSaveGalleryOrder}
              className="btn-tactile min-h-[42px] w-full cursor-pointer rounded-xl bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              {savingGallery ? 'Guardando orden...' : 'Guardar nuevo orden de fotos y portada'}
            </button>
          )}

          {photoMsg && (
            <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
              <Check className="h-4 w-4" /> {photoMsg}
            </p>
          )}
          {photoErr && (
            <p className="flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              <AlertCircle className="h-4 w-4" /> {photoErr}
            </p>
          )}

          {gallery.length === 0 ? (
            <p className="rounded-xl border border-ivory-200 p-6 text-center text-sm text-ink-muted">
              Esta propiedad aún no tiene fotos.
            </p>
          ) : (
            <>
              <p className="text-xs text-ink-soft">
                Arrastra cualquier foto y suéltala sobre otra para cambiar el orden al instante. La foto <strong>#1 (PORTADA)</strong> es la que sale en portada y tarjetas.
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {gallery.map((url, idx) => {
                  const isDragTarget = dragOverPhotoIdx === idx && dragPhotoIdx !== idx;
                  return (
                    <div
                      key={`${url}-${idx}`}
                      draggable
                      onDragStart={() => setDragPhotoIdx(idx)}
                      onDragOver={(e) => {
                        if (dragPhotoIdx === null) return;
                        e.preventDefault();
                        setDragOverPhotoIdx(idx);
                      }}
                      onDragLeave={() => setDragOverPhotoIdx((cur) => (cur === idx ? null : cur))}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragPhotoIdx !== null && dragPhotoIdx !== idx) {
                          movePhoto(dragPhotoIdx, idx);
                        }
                        setDragPhotoIdx(null);
                        setDragOverPhotoIdx(null);
                      }}
                      onDragEnd={() => {
                        setDragPhotoIdx(null);
                        setDragOverPhotoIdx(null);
                      }}
                      className={`cursor-grab overflow-hidden rounded-xl border bg-ivory-50 transition-all active:cursor-grabbing ${
                        isDragTarget
                          ? 'scale-[1.02] border-2 border-emerald-500 ring-2 ring-emerald-300/60'
                          : idx === 0
                            ? 'border-2 border-gold shadow-sm'
                            : 'border-ivory-200 hover:border-gold/70'
                      } ${dragPhotoIdx === idx ? 'opacity-40' : ''}`}
                    >
                      <div className="relative aspect-[4/3] bg-navy-950/5">
                        <img
                          src={url}
                          alt={`Foto ${idx + 1}`}
                          loading="lazy"
                          draggable={false}
                          className="h-full w-full object-cover select-none"
                        />
                        <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded bg-navy-950/85 px-1.5 py-0.5 font-mono text-[10px] font-bold text-gold-light">
                          <GripVertical className="h-3 w-3" />
                          {idx === 0 ? 'PORTADA' : `#${idx + 1}`}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1 p-1.5">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => movePhoto(idx, idx - 1)}
                            title="Mover antes"
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-ivory-300 bg-white text-navy-900 hover:border-gold disabled:opacity-30"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === gallery.length - 1}
                            onClick={() => movePhoto(idx, idx + 1)}
                            title="Mover después"
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-ivory-300 bg-white text-navy-900 hover:border-gold disabled:opacity-30"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => movePhoto(idx, 0)}
                              title="Poner como portada (#1)"
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-gold/50 bg-gold-soft/60 text-bronze hover:bg-gold hover:text-navy-950"
                            >
                              <Star className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeletePhoto(url)}
                          title="Eliminar foto"
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* PESTAÑA 4: EXPEDIENTE (GASTOS, EXCLUSIVA, CAPTACIÓN) + DOCUMENTOS PRIVADOS EN 2 COLUMNAS */}
      {tab === 'docs' && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Bloque A: Gastos y datos de captación */}
          <form onSubmit={onSaveOwner} className="min-w-0 space-y-4 rounded-xl border border-ivory-200 bg-ivory-50/70 p-4">
            <p className="text-xs font-bold tracking-wide text-navy-950 uppercase">
              Gastos y Datos de Captación
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="grid min-w-0 gap-1 text-xs font-semibold text-navy-900">
                <span className="truncate">Comunidad €/mes</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={ownerDraft.communityFeeEur ?? ''}
                  onChange={(e) =>
                    onChangeOwnerDraft({
                      ...ownerDraft,
                      communityFeeEur: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                  placeholder="Ej. 180"
                  className="min-h-[40px] w-full min-w-0 rounded-lg border border-ivory-300 bg-white px-3 text-sm font-normal text-ink"
                />
              </label>
              <label className="grid min-w-0 gap-1 text-xs font-semibold text-navy-900">
                <span className="truncate">IBI €/año</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={ownerDraft.ibiEur ?? ''}
                  onChange={(e) =>
                    onChangeOwnerDraft({
                      ...ownerDraft,
                      ibiEur: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                  placeholder="Ej. 950"
                  className="min-h-[40px] w-full min-w-0 rounded-lg border border-ivory-300 bg-white px-3 text-sm font-normal text-ink"
                />
              </label>
              <label className="grid min-w-0 gap-1 text-xs font-semibold text-navy-900">
                <span className="truncate">Basura €/año</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={ownerDraft.garbageFeeEur ?? ''}
                  onChange={(e) =>
                    onChangeOwnerDraft({
                      ...ownerDraft,
                      garbageFeeEur: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                  placeholder="Ej. 185"
                  className="min-h-[40px] w-full min-w-0 rounded-lg border border-ivory-300 bg-white px-3 text-sm font-normal text-ink"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="grid min-w-0 gap-1 text-xs font-semibold text-navy-900">
                <span>Fecha de captación</span>
                <input
                  type="date"
                  value={ownerDraft.acquisitionDate || ''}
                  onChange={(e) => onChangeOwnerDraft({ ...ownerDraft, acquisitionDate: e.target.value })}
                  className="min-h-[40px] w-full min-w-0 rounded-lg border border-ivory-300 bg-white px-3 text-sm font-normal text-ink"
                />
              </label>
              <label className="grid min-w-0 gap-1 text-xs font-semibold text-navy-900">
                <span>Fecha venta / baja</span>
                <input
                  type="date"
                  value={ownerDraft.soldAt || ''}
                  onChange={(e) => onChangeOwnerDraft({ ...ownerDraft, soldAt: e.target.value })}
                  className="min-h-[40px] w-full min-w-0 rounded-lg border border-ivory-300 bg-white px-3 text-sm font-normal text-ink"
                />
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-navy-900">
              <input
                type="checkbox"
                checked={Boolean(ownerDraft.isExclusive)}
                onChange={(e) => onChangeOwnerDraft({ ...ownerDraft, isExclusive: e.target.checked })}
              />
              Propiedad en EXCLUSIVA
            </label>

            {ownerStatusMsg && (
              <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                <Check className="h-3.5 w-3.5" /> {ownerStatusMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={savingOwner}
              className="btn-tactile btn-brand-gold min-h-[40px] w-full cursor-pointer rounded-lg text-xs font-bold disabled:opacity-60"
            >
              {savingOwner ? 'Guardando...' : 'Guardar gastos y captación'}
            </button>
          </form>

          {/* Bloque B: Documentación legal privada (Escrituras, Nota Simple, DNI, Varios) */}
          <div className="space-y-3 rounded-xl border border-ivory-200 bg-white p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-navy-950 uppercase">
                <ShieldCheck className="h-4 w-4 text-emerald-600" /> Documentación Privada (RGPD)
              </p>
              <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                Bucket privado
              </span>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value as DocumentCategory)}
                className="min-h-[38px] rounded-lg border border-ivory-300 bg-ivory-50 px-2.5 text-xs font-semibold text-navy-950"
              >
                <option value="escritura">Escritura</option>
                <option value="nota_simple">Nota Simple</option>
                <option value="dni">DNI Propietario</option>
                <option value="contrato">Contrato / Encargo</option>
                <option value="varios">Varios / Otros</option>
              </select>
              <input
                type="text"
                value={docNotes}
                onChange={(e) => setDocNotes(e.target.value)}
                placeholder="Nota breve (opcional)"
                className="min-h-[38px] rounded-lg border border-ivory-300 bg-ivory-50 px-2.5 text-xs text-ink"
              />
            </div>

            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-gold bg-gold-soft/40 px-3 py-2.5 text-xs font-bold text-navy-950 hover:bg-gold-soft/70">
              <Upload className="h-4 w-4 text-bronze" />
              {uploadingDoc ? 'Subiendo documento cifrado...' : 'Subir PDF, imagen o Word (máx. 20 MB)'}
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                disabled={uploadingDoc}
                onChange={handleUploadDocument}
                className="hidden"
              />
            </label>

            {docMsg && (
              <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                <Check className="h-4 w-4" /> {docMsg}
              </p>
            )}
            {docErr && (
              <p className="flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                <AlertCircle className="h-4 w-4" /> {docErr}
              </p>
            )}

            {loadingDocs ? (
              <p className="py-3 text-center text-xs text-ink-muted">Cargando expediente...</p>
            ) : docs.length === 0 ? (
              <p className="rounded-lg bg-ivory-50 p-3 text-center text-xs text-ink-muted">
                Sin documentos subidos todavía para esta propiedad.
              </p>
            ) : (
              <div className="space-y-2">
                {docs.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-ivory-200 bg-ivory-50/70 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-navy-900 px-1.5 py-0.5 text-[10px] font-bold text-gold-light">
                          {DOC_CATEGORY_LABELS[d.category]}
                        </span>
                        <span className="truncate text-xs font-semibold text-navy-950">{d.fileName}</span>
                      </div>
                      <p className="mt-0.5 text-[10px] text-ink-muted">
                        {formatBytes(d.sizeBytes)}
                        {d.notes ? ` · ${d.notes}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenDocument(d.id)}
                        title="Abrir / descargar (enlace seguro 60s)"
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-ivory-300 bg-white text-navy-900 hover:border-gold"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDocument(d.id)}
                        title="Eliminar documento"
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {/* PESTAÑA 5: GENERADOR DE CARTEL A3 DE ESCAPARATE */}
      {tab === 'poster' && (
        <PropertyPosterA3Builder property={property} gallery={gallery} />
      )}
    </div>
  );
}
