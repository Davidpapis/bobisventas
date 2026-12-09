import { useEffect, useMemo, useState, type SyntheticEvent } from 'react';
import {
  Lock,
  Search,
  Check,
  ExternalLink,
  LogOut,
  UserCheck,
  AlertCircle,
  Plus,
  ArrowUp,
  ArrowDown,
  Save,
  X,
  Upload,
  GripVertical,
  ArrowUpToLine,
} from 'lucide-react';
import type { OwnerRecord, StandaloneOwner } from '../../lib/owners-store';

export interface PropertySummaryRow {
  slug: string;
  refCode: string;
  title: string;
  zone: string;
  priceFormatted: string;
  href: string;
  coverImage: string;
  sortOrder: number;
}

interface Props {
  properties: PropertySummaryRow[];
}

export default function OwnersDashboard({ properties: initialProps }: Props) {
  const [authenticated, setAuthenticated] = useState(false);
  const [storageMode, setStorageMode] = useState<'local' | 'supabase'>('local');
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  const [propsList, setPropsList] = useState<PropertySummaryRow[]>(initialProps);
  const [orderDirty, setOrderDirty] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [orderMsg, setOrderMsg] = useState('');
  const [orderError, setOrderError] = useState('');
  const [draggedSlug, setDraggedSlug] = useState<string | null>(null);
  const [dragOverSlug, setDragOverSlug] = useState<string | null>(null);

  const [records, setRecords] = useState<Record<string, OwnerRecord>>({});
  const [standaloneOwners, setStandaloneOwners] = useState<StandaloneOwner[]>([]);
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'assigned' | 'pending'>('all');
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [draft, setDraft] = useState<OwnerRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Modal de Alta Rápida de Nueva Propiedad
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createSuccess, setCreateSuccess] = useState('');

  async function fetchAll() {
    setChecking(true);
    try {
      const authRes = await fetch('/api/owners/auth');
      const authData = (await authRes.json()) as { authenticated: boolean; storageMode: 'local' | 'supabase' };
      setAuthenticated(authData.authenticated);
      setStorageMode(authData.storageMode);

      if (authData.authenticated) {
        const res = await fetch('/api/owners');
        if (res.ok) {
          const data = (await res.json()) as {
            records: Record<string, OwnerRecord>;
            standaloneOwners?: StandaloneOwner[];
          };
          setRecords(data.records || {});
          setStandaloneOwners(data.standaloneOwners || []);
        }
      }
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    void fetchAll();
  }, []);

  async function handleLogin(e: SyntheticEvent) {
    e.preventDefault();
    setAuthError('');
    const res = await fetch('/api/owners/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) {
      const err = (await res.json()) as { error?: string };
      setAuthError(err.error || 'Contraseña incorrecta');
      return;
    }
    setPassword('');
    await fetchAll();
  }

  async function handleLogout() {
    await fetch('/api/owners/auth', { method: 'DELETE' });
    setAuthenticated(false);
    setRecords({});
    setEditingSlug(null);
    setDraft(null);
  }

  function startEdit(prop: PropertySummaryRow) {
    const existing = records[prop.slug];
    setEditingSlug(prop.slug);
    setStatusMsg('');
    setDraft(
      existing || {
        propertySlug: prop.slug,
        refCode: prop.refCode,
        propertyTitle: prop.title,
        ownerName: '',
        ownerPhone: '',
        ownerEmail: '',
        ownerAddress: '',
        commission: '',
        keysLocation: '',
        privateNote: '',
        privateAlbumUrl: '',
      }
    );
  }

  async function handleSaveOwner(e: SyntheticEvent) {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    setStatusMsg('');
    try {
      const res = await fetch('/api/owners', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      if (res.ok) {
        const data = (await res.json()) as { record: OwnerRecord };
        setRecords((prev) => ({ ...prev, [draft.propertySlug]: data.record }));
        setStatusMsg(`Propietario guardado para ${draft.refCode}`);
      }
    } finally {
      setSaving(false);
    }
  }

  function moveProperty(slug: string, direction: -1 | 1) {
    setPropsList((prev) => {
      const idx = prev.findIndex((p) => p.slug === slug);
      if (idx < 0) return prev;
      const target = idx + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      if (moved) copy.splice(target, 0, moved);
      return copy.map((item, i) => ({ ...item, sortOrder: i + 1 }));
    });
    setOrderDirty(true);
    setOrderMsg('');
    setOrderError('');
  }

  function movePropertyToIndex(slug: string, targetIndex: number) {
    setPropsList((prev) => {
      const idx = prev.findIndex((p) => p.slug === slug);
      if (idx < 0 || targetIndex < 0 || targetIndex >= prev.length || idx === targetIndex) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      if (moved) copy.splice(targetIndex, 0, moved);
      return copy.map((item, i) => ({ ...item, sortOrder: i + 1 }));
    });
    setOrderDirty(true);
    setOrderMsg('');
    setOrderError('');
  }

  async function handleSaveOrder() {
    setSavingOrder(true);
    setOrderMsg('');
    setOrderError('');
    try {
      const updates = propsList.map((p, idx) => ({ slug: p.slug, sortOrder: idx + 1 }));
      const res = await fetch('/api/admin/properties', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updates }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; updatedCount?: number };
      if (!res.ok || !data.ok) {
        setOrderError(data.error || `Error al guardar el orden (HTTP ${res.status}).`);
        return;
      }
      setOrderDirty(false);
      setOrderMsg(`Orden guardado (${data.updatedCount ?? updates.length} propiedades). Ya se refleja en portada y catálogo.`);
    } catch {
      setOrderError('Error de conexión al guardar el nuevo orden.');
    } finally {
      setSavingOrder(false);
    }
  }

  async function optimizeImageForUpload(file: File): Promise<File> {
    if (!file.type.startsWith('image/')) return file;
    const maxEdge = 1600;
    try {
      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('No se pudo leer la imagen'));
          el.src = objectUrl;
        });
        const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const width = Math.max(1, Math.round(img.naturalWidth * scale));
        const height = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return file;
        ctx.drawImage(img, 0, 0, width, height);

        const webpBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/webp', 0.82)
        );
        if (webpBlob && webpBlob.type === 'image/webp' && webpBlob.size > 0) {
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'foto';
          return new File([webpBlob], `${baseName}.webp`, { type: 'image/webp' });
        }

        const jpgBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.82)
        );
        if (jpgBlob && jpgBlob.size > 0) {
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'foto';
          return new File([jpgBlob], `${baseName}.jpg`, { type: 'image/jpeg' });
        }
        return file;
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch {
      return file;
    }
  }

  async function handleCreateProperty(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreating(true);
    setCreateError('');
    setCreateSuccess('');
    try {
      const formEl = e.currentTarget;
      const fd = new FormData(formEl);
      // Convertir checkboxes a 'true'/'false'
      for (const flag of ['beachfront', 'seaView', 'hasPool', 'hasGarage', 'featured']) {
        const input = formEl.elements.namedItem(flag) as HTMLInputElement | null;
        fd.set(flag, input?.checked ? 'true' : 'false');
      }

      // Optimizar imágenes en el navegador (máx. 1600px, WebP/JPEG 82%) antes de subir a Supabase Storage
      const rawPhotos = fd.getAll('photos').filter((item): item is File => item instanceof File && item.size > 0);
      if (rawPhotos.length > 0) {
        fd.delete('photos');
        for (const photo of rawPhotos) {
          const optimized = await optimizeImageForUpload(photo);
          fd.append('photos', optimized);
        }
      }

      const res = await fetch('/api/admin/properties', {
        method: 'POST',
        body: fd,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        slug?: string;
        refCode?: string;
        href?: string;
        photosSaved?: number;
      };
      if (!res.ok || !data.ok) {
        setCreateError(data.error || 'No se pudo dar de alta la propiedad.');
        return;
      }

      setCreateSuccess(
        `¡Propiedad ${data.refCode} publicada con ${data.photosSaved || 0} fotos! Recargando lista...`
      );
      window.setTimeout(() => {
        window.location.reload();
      }, 1100);
    } catch {
      setCreateError('Error de conexión al publicar la propiedad.');
    } finally {
      setCreating(false);
    }
  }

  const assignedCount = useMemo(
    () => propsList.filter((p) => Boolean(records[p.slug]?.ownerName || records[p.slug]?.privateNote)).length,
    [propsList, records]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return propsList.filter((p) => {
      const rec = records[p.slug];
      const hasOwner = Boolean(rec?.ownerName || rec?.privateNote);
      if (filterMode === 'assigned' && !hasOwner) return false;
      if (filterMode === 'pending' && hasOwner) return false;
      if (!q) return true;
      const hay = `${p.refCode} ${p.title} ${p.zone} ${rec?.ownerName || ''} ${rec?.ownerPhone || ''} ${rec?.privateNote || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [propsList, records, query, filterMode]);

  if (checking) {
    return (
      <div className="rounded-2xl border border-ivory-200 bg-surface p-12 text-center text-sm text-ink-muted">
        Verificando sesión privada...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-gold/40 bg-navy-900 p-8 text-white shadow-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold/15 text-gold-light">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <p className="font-mono text-[11px] tracking-widest text-gold-light uppercase">Acceso Restringido</p>
            <h2 className="font-display text-xl font-semibold">Panel de Agencia Bobis</h2>
          </div>
        </div>

        <form onSubmit={handleLogin} className="mt-6 space-y-4">
          <label className="flex flex-col gap-1.5 text-xs">
            <span className="font-semibold tracking-wider text-gold-light uppercase">Contraseña de agencia</span>
            <input
              type="password"
              required
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Introduce tu clave privada"
              className="min-h-[46px] rounded-lg border border-white/20 bg-navy-950 px-3 text-sm text-white"
            />
          </label>
          {authError && (
            <p role="alert" className="rounded-lg border border-red-400/40 bg-red-950/60 px-3 py-2 text-xs text-red-200">
              {authError}
            </p>
          )}
          <button
            type="submit"
            className="btn-tactile btn-brand-gold min-h-[48px] w-full cursor-pointer rounded-lg px-5 text-sm font-bold"
          >
            Entrar al panel privado
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Barra superior de control + Alta Rápida + Guardar Orden */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gold/35 bg-navy-900 p-5 text-white">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-gold-light uppercase">Cartera Personal</p>
            <p className="font-display text-2xl font-bold tabular-nums">{propsList.length}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-emerald-300 uppercase">Con Propietario</p>
            <p className="font-display text-2xl font-bold tabular-nums">{assignedCount}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-white/60 uppercase">Almacenamiento</p>
            <p className="font-mono text-xs text-gold-light uppercase">
              {storageMode === 'supabase' ? 'Supabase RLS' : 'Local privado'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setShowCreate(true);
              setCreateError('');
              setCreateSuccess('');
            }}
            className="btn-tactile btn-brand-gold inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-lg px-4 text-xs font-bold"
          >
            <Plus className="h-4 w-4" /> Nueva Propiedad
          </button>

          {orderDirty && (
            <button
              type="button"
              disabled={savingOrder}
              onClick={handleSaveOrder}
              className="btn-tactile inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500"
            >
              <Save className="h-4 w-4" /> {savingOrder ? 'Guardando...' : 'Guardar nuevo orden'}
            </button>
          )}

          <a
            href="/keystatic"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[42px] items-center rounded-lg border border-white/20 px-3.5 text-xs font-semibold text-white/90 hover:border-gold hover:text-gold-light"
          >
            Textos / CMS
          </a>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/20 px-3.5 text-xs font-semibold text-white/85 hover:border-gold hover:text-gold-light"
          >
            <LogOut className="h-4 w-4" /> Bloquear
          </button>
        </div>
      </div>

      {orderMsg && (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <Check className="h-4 w-4" /> {orderMsg}
        </p>
      )}
      {orderError && (
        <p className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          <AlertCircle className="h-4 w-4" /> {orderError}
        </p>
      )}

      {/* Buscador y filtros */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[260px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por referencia (ej. AP409), zona, título o nombre del propietario..."
            className="min-h-[44px] w-full rounded-xl border border-ivory-300 bg-surface pr-3 pl-9 text-sm text-ink"
          />
        </div>

        <div className="flex gap-2">
          {(['all', 'assigned', 'pending'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilterMode(mode)}
              className={`min-h-[44px] cursor-pointer rounded-xl border px-4 text-xs font-semibold transition-colors ${
                filterMode === mode
                  ? 'border-navy-900 bg-navy-900 text-gold-light'
                  : 'border-ivory-300 bg-surface text-ink hover:border-gold'
              }`}
            >
              {mode === 'all' ? 'Todas' : mode === 'assigned' ? 'Con propietario' : 'Sin propietario'}
            </button>
          ))}
        </div>
      </div>

      {/* Layout lista ordenable + editor lateral de propietario */}
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-2.5 lg:col-span-3">
          {(query || filterMode !== 'all') && (
            <p className="rounded-xl border border-gold/40 bg-gold-soft/60 px-3.5 py-2 text-xs text-ink-soft">
              Para reordenar propiedades (arrastrando o con las flechas ↑ ↓), limpia el buscador y selecciona <strong>Todas</strong>.
            </p>
          )}
          {filtered.map((p, index) => {
            const rec = records[p.slug];
            const isSelected = editingSlug === p.slug;
            const hasOwner = Boolean(rec?.ownerName || rec?.privateNote);
            const canReorder = !query && filterMode === 'all';
            const isDragTarget = dragOverSlug === p.slug && draggedSlug !== p.slug;
            return (
              <div
                key={p.slug}
                draggable={canReorder}
                onDragStart={() => canReorder && setDraggedSlug(p.slug)}
                onDragOver={(e) => {
                  if (!canReorder || !draggedSlug) return;
                  e.preventDefault();
                  setDragOverSlug(p.slug);
                }}
                onDragLeave={() => setDragOverSlug((cur) => (cur === p.slug ? null : cur))}
                onDrop={(e) => {
                  e.preventDefault();
                  if (canReorder && draggedSlug && draggedSlug !== p.slug) {
                    movePropertyToIndex(draggedSlug, index);
                  }
                  setDraggedSlug(null);
                  setDragOverSlug(null);
                }}
                onDragEnd={() => {
                  setDraggedSlug(null);
                  setDragOverSlug(null);
                }}
                onClick={() => startEdit(p)}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-all ${
                  isDragTarget
                    ? 'border-2 border-emerald-500 bg-emerald-50/60 shadow-md'
                    : isSelected
                      ? 'border-gold bg-gold-soft/70 shadow-sm'
                      : 'border-ivory-200 bg-surface hover:border-gold/60'
                } ${draggedSlug === p.slug ? 'opacity-50' : ''}`}
              >
                {/* Controles de orden: arrastrar + #1 + ↑ ↓ */}
                {canReorder && (
                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <span
                      title="Arrastra para reordenar"
                      className="cursor-grab text-ink-muted hover:text-navy-900 active:cursor-grabbing"
                    >
                      <GripVertical className="h-4 w-4" />
                    </span>
                    <div className="flex flex-col items-center gap-0.5">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveProperty(p.slug, -1)}
                        title="Subir 1 posición"
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-ivory-300 bg-ivory-50 text-navy-900 hover:border-gold disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <span className="font-mono text-[10px] font-bold text-ink-muted tabular-nums">#{index + 1}</span>
                      <button
                        type="button"
                        disabled={index === propsList.length - 1}
                        onClick={() => moveProperty(p.slug, 1)}
                        title="Bajar 1 posición"
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-ivory-300 bg-ivory-50 text-navy-900 hover:border-gold disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {index > 0 && (
                      <button
                        type="button"
                        onClick={() => movePropertyToIndex(p.slug, 0)}
                        title="Subir al puesto #1 (primera en portada)"
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-gold/50 bg-gold-soft/50 text-bronze hover:bg-gold hover:text-navy-950"
                      >
                        <ArrowUpToLine className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {p.coverImage && (
                  <img
                    src={p.coverImage}
                    alt={p.refCode}
                    width={72}
                    height={54}
                    loading="lazy"
                    className="h-14 w-18 shrink-0 rounded-lg object-cover"
                  />
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-navy-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-gold-light">
                      {p.refCode}
                    </span>
                    <span className="text-xs font-medium text-bronze">{p.zone}</span>
                    <span className="text-xs font-semibold text-navy-900 tabular-nums">{p.priceFormatted}</span>
                  </div>
                  <p className="mt-1 line-clamp-1 text-sm font-semibold text-navy-900">{p.title}</p>
                </div>

                {hasOwner ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                    <UserCheck className="h-3.5 w-3.5" /> {rec?.ownerName || 'Con nota'}
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                    <AlertCircle className="h-3.5 w-3.5" /> Sin asignar
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Panel derecho: Ficha del Propietario */}
        <div className="lg:col-span-2">
          <div className="sticky top-28 rounded-2xl border border-gold/40 bg-navy-900 p-6 text-white shadow-lg">
            {!draft ? (
              <div className="space-y-3 text-sm text-white/80">
                <p className="font-display text-lg font-semibold text-gold-light">Ficha Privada de Propietario</p>
                <p>
                  Haz clic en cualquier propiedad de la izquierda para consultar o editar quién es su propietario, su teléfono, llaves, comisión, notas privadas o enlace al álbum privado.
                </p>
                <p className="text-xs text-white/60">
                  Usa las flechas ↑ y ↓ para cambiar el orden en que salen en la web y pulsa «Guardar nuevo orden».
                </p>
              </div>
            ) : (
              <form onSubmit={handleSaveOwner} className="space-y-3.5">
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <p className="font-mono text-xs text-gold-light">{draft.refCode}</p>
                    <h3 className="line-clamp-1 font-display text-base font-semibold">{draft.propertyTitle}</h3>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <a
                      href={`/propiedades/${draft.propertySlug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-gold-light hover:underline"
                    >
                      Ver web
                    </a>
                    <span className="text-white/30">|</span>
                    <a
                      href={`/window-card/${draft.propertySlug}?logo=1`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-gold-light hover:underline"
                    >
                      PDF
                    </a>
                  </div>
                </div>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-gold-light uppercase">Propietario</span>
                  <input
                    type="text"
                    value={draft.ownerName}
                    onChange={(e) => setDraft({ ...draft, ownerName: e.target.value })}
                    className="min-h-[42px] rounded-lg border border-white/15 bg-navy-950 px-3 text-sm text-white"
                  />
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-semibold text-gold-light uppercase">Teléfono</span>
                    <input
                      type="text"
                      value={draft.ownerPhone}
                      onChange={(e) => setDraft({ ...draft, ownerPhone: e.target.value })}
                      className="min-h-[42px] rounded-lg border border-white/15 bg-navy-950 px-3 text-sm text-white"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-semibold text-gold-light uppercase">Email</span>
                    <input
                      type="email"
                      value={draft.ownerEmail}
                      onChange={(e) => setDraft({ ...draft, ownerEmail: e.target.value })}
                      className="min-h-[42px] rounded-lg border border-white/15 bg-navy-950 px-3 text-sm text-white"
                    />
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-semibold text-gold-light uppercase">Comisión</span>
                    <input
                      type="text"
                      value={draft.commission}
                      onChange={(e) => setDraft({ ...draft, commission: e.target.value })}
                      className="min-h-[42px] rounded-lg border border-white/15 bg-navy-950 px-3 text-sm text-white"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-semibold text-gold-light uppercase">Llaves</span>
                    <input
                      type="text"
                      value={draft.keysLocation}
                      onChange={(e) => setDraft({ ...draft, keysLocation: e.target.value })}
                      className="min-h-[42px] rounded-lg border border-white/15 bg-navy-950 px-3 text-sm text-white"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-gold-light uppercase">Álbum privado (URL)</span>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={draft.privateAlbumUrl}
                      onChange={(e) => setDraft({ ...draft, privateAlbumUrl: e.target.value })}
                      placeholder="https://..."
                      className="min-h-[42px] flex-1 rounded-lg border border-white/15 bg-navy-950 px-3 text-sm text-white"
                    />
                    {draft.privateAlbumUrl && (
                      <a
                        href={draft.privateAlbumUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[42px] items-center gap-1 rounded-lg border border-gold/50 px-3 text-xs text-gold-light"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-gold-light uppercase">Notas privadas</span>
                  <textarea
                    rows={4}
                    value={draft.privateNote}
                    onChange={(e) => setDraft({ ...draft, privateNote: e.target.value })}
                    className="rounded-lg border border-white/15 bg-navy-950 p-3 text-sm text-white"
                  />
                </label>

                {statusMsg && (
                  <p className="flex items-center gap-2 rounded-lg bg-emerald-950/70 px-3 py-2 text-xs text-emerald-200">
                    <Check className="h-4 w-4" /> {statusMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="btn-tactile btn-brand-gold min-h-[46px] w-full cursor-pointer rounded-lg px-5 text-sm font-bold disabled:opacity-60"
                >
                  {saving ? 'Guardando...' : 'Guardar propietario'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Directorio importado de propietarios WordPress */}
      {standaloneOwners.length > 0 && (
        <details className="rounded-2xl border border-ivory-200 bg-surface p-5">
          <summary className="cursor-pointer font-display text-base font-semibold text-navy-900">
            Directorio de propietarios importados de WordPress ({standaloneOwners.length})
          </summary>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {standaloneOwners.map((o) => (
              <li key={o.wpOwnerId} className="rounded-xl border border-ivory-200 bg-ivory-50 p-3 text-xs">
                <p className="font-semibold text-navy-900">{o.name}</p>
                {o.notes && <p className="mt-1 text-ink-muted">{o.notes}</p>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* MODAL: Alta Rápida de Nueva Propiedad Personal */}
      {showCreate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Alta de nueva propiedad personal"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-xs"
        >
          <div className="my-8 w-full max-w-3xl overflow-hidden rounded-2xl border border-gold/40 bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-ivory-200 bg-navy-900 px-6 py-4 text-white">
              <div>
                <p className="font-mono text-[11px] tracking-widest text-gold-light uppercase">
                  Alta Rápida · Cartera Personal (Sale como Destacada)
                </p>
                <h2 className="font-display text-xl font-semibold">Añadir Nueva Propiedad</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/20 text-white hover:border-gold"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateProperty} className="max-h-[80vh] space-y-5 overflow-y-auto p-6">
              {/* Bloque 1: Datos Públicos */}
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-bronze uppercase">Referencia *</span>
                  <input name="refCode" required placeholder="Ej. AP425" className="min-h-[42px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm" />
                </label>
                <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                  <span className="font-semibold text-bronze uppercase">Título de la propiedad *</span>
                  <input name="titleEs" required placeholder="Ej. Ático en primera línea de playa con terraza panorámica" className="min-h-[42px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm" />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-bronze uppercase">Precio (€)</span>
                  <input name="priceEur" type="number" min="0" placeholder="695000" className="min-h-[42px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm" />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-bronze uppercase">Zona</span>
                  <input name="zone" defaultValue="Marbella Centro" className="min-h-[42px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm" />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-bronze uppercase">Tipología</span>
                  <select name="propertyType" defaultValue="apartment" className="min-h-[42px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm">
                    <option value="apartment">Apartamento / Piso</option>
                    <option value="penthouse">Ático</option>
                    <option value="duplex">Dúplex</option>
                    <option value="villa">Villa</option>
                    <option value="townhouse">Casa Adosada</option>
                    <option value="studio">Estudio</option>
                    <option value="commercial">Local</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-bronze uppercase">Posición (Orden)</span>
                  <input name="sortOrder" type="number" defaultValue={1} className="min-h-[42px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm" />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-bronze uppercase">Dormitorios</span>
                  <input name="bedrooms" type="number" min="0" defaultValue={2} className="min-h-[42px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm" />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-bronze uppercase">Baños</span>
                  <input name="bathrooms" type="number" min="0" defaultValue={2} className="min-h-[42px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm" />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-bronze uppercase">Superficie (m²)</span>
                  <input name="builtSqm" type="number" min="0" placeholder="125" className="min-h-[42px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm" />
                </label>
              </div>

              <div className="flex flex-wrap gap-4 text-xs font-medium text-navy-900">
                <label className="inline-flex items-center gap-2"><input type="checkbox" name="beachfront" /> Primera Línea</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" name="seaView" /> Vistas al Mar</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" name="hasPool" /> Piscina</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" name="hasGarage" /> Garaje</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" name="featured" defaultChecked /> Destacada en portada</label>
              </div>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-semibold text-bronze uppercase">Descripción pública</span>
                <textarea name="descriptionEs" rows={3} placeholder="Describe la vivienda, orientación, calidades y cercanía a la playa..." className="rounded-lg border border-ivory-300 bg-ivory-50 p-3 text-sm" />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-bronze uppercase">
                  <Upload className="h-3.5 w-3.5" /> Fotos de la propiedad (la 1ª será la portada)
                </span>
                <input name="photos" type="file" multiple accept="image/*" className="rounded-lg border border-dashed border-gold bg-gold-soft/40 p-3 text-xs" />
              </label>

              {/* Bloque 2: Datos Privados del Propietario (se guardan aparte) */}
              <div className="space-y-3 rounded-xl border border-gold/40 bg-navy-900 p-4 text-white">
                <p className="font-mono text-[11px] font-semibold tracking-wider text-gold-light uppercase">
                  🔒 Datos Privados del Propietario (NUNCA visibles en la web pública)
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input name="ownerName" placeholder="Nombre del propietario" className="min-h-[40px] rounded-lg border border-white/15 bg-navy-950 px-3 text-xs text-white" />
                  <input name="ownerPhone" placeholder="Teléfono / WhatsApp propietario" className="min-h-[40px] rounded-lg border border-white/15 bg-navy-950 px-3 text-xs text-white" />
                  <input name="commission" placeholder="Comisión (ej. 5%)" className="min-h-[40px] rounded-lg border border-white/15 bg-navy-950 px-3 text-xs text-white" />
                  <input name="keysLocation" placeholder="Llaves (ej. En oficina)" className="min-h-[40px] rounded-lg border border-white/15 bg-navy-950 px-3 text-xs text-white" />
                </div>
                <input name="privateAlbumUrl" type="url" placeholder="URL del álbum privado (Google Drive / Fotos)" className="min-h-[40px] w-full rounded-lg border border-white/15 bg-navy-950 px-3 text-xs text-white" />
                <textarea name="privateNote" rows={2} placeholder="Notas internas privadas..." className="w-full rounded-lg border border-white/15 bg-navy-950 p-2.5 text-xs text-white" />
              </div>

              {createError && (
                <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {createError}
                </p>
              )}
              {createSuccess && (
                <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                  {createSuccess}
                </p>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="min-h-[44px] cursor-pointer rounded-lg border border-ivory-300 px-5 text-xs font-semibold text-navy-900"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="btn-tactile btn-brand-gold min-h-[44px] cursor-pointer rounded-lg px-6 text-sm font-bold disabled:opacity-60"
                >
                  {creating ? 'Publicando...' : 'Publicar propiedad'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Barra flotante fija cuando hay cambios de orden pendientes de guardar */}
      {orderDirty && (
        <div className="fixed right-4 bottom-4 left-4 z-40 mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-2xl border border-emerald-400/50 bg-navy-950 px-5 py-3.5 text-white shadow-2xl">
          <p className="text-xs font-medium text-white/90 sm:text-sm">
            Tienes cambios en el orden de las propiedades sin guardar.
          </p>
          <button
            type="button"
            disabled={savingOrder}
            onClick={handleSaveOrder}
            className="btn-tactile inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-500 px-5 text-xs font-bold text-navy-950 hover:bg-emerald-400 disabled:opacity-60"
          >
            <Save className="h-4 w-4" /> {savingOrder ? 'Guardando...' : 'Guardar nuevo orden'}
          </button>
        </div>
      )}
    </div>
  );
}
