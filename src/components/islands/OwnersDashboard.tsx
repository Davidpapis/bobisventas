import { useCallback, useEffect, useMemo, useRef, useState, type SyntheticEvent } from 'react';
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
  Building2,
  MessageSquare,
  Users,
  Sparkles,
  ShieldCheck,
  Wand2,
} from 'lucide-react';
import type { OwnerRecord, StandaloneOwner } from '../../lib/owners-store';
import { PROPERTY_EXTRAS_CATALOG } from '../../lib/property-extras';
import PropertyCrmEditor from './PropertyCrmEditor';
import type { MapSelectionValue } from './AdminLocationPicker';
import MessagesAndMarketingPanel from './MessagesAndMarketingPanel';

export interface PropertySummaryRow {
  slug: string;
  refCode: string;
  title: string;
  titleEn: string;
  descriptionEs: string;
  zone: string;
  propertyType: 'apartment' | 'studio' | 'penthouse' | 'duplex' | 'villa' | 'townhouse' | 'commercial';
  status: 'available' | 'reserved' | 'sold';
  isActive: boolean;
  featured: boolean;
  priceEur: number;
  priceFormatted: string;
  bedrooms: number;
  bathrooms: number;
  builtSqm: number;
  terraceSqm: number;
  seaView: boolean;
  beachfront: boolean;
  hasPool: boolean;
  hasGarage: boolean;
  featuresEs?: string[];
  href: string;
  coverImage: string;
  gallery: string[];
  sortOrder: number;
  locationLat?: number;
  locationLng?: number;
  locationAddress?: string;
}

interface Props {
  properties: PropertySummaryRow[];
}

const REF_PREFIX_BY_TYPE: Record<PropertySummaryRow['propertyType'], string> = {
  apartment: 'AP',
  penthouse: 'AT',
  villa: 'V',
  townhouse: 'CS',
  duplex: 'D',
  studio: 'AP',
  commercial: 'L',
};

function computeNextRefCode(
  propertyType: PropertySummaryRow['propertyType'],
  existingProps: PropertySummaryRow[],
  isDirect: boolean
): string {
  const prefix = REF_PREFIX_BY_TYPE[propertyType] || 'AP';
  // Para casas adosadas ('CS'), considerar también referencias históricas 'C' para mantener correlativo
  const prefixesToScan = propertyType === 'townhouse' ? ['CS', 'C'] : [prefix];
  let maxNum = 100;

  for (const p of existingProps) {
    const clean = (p.refCode || '').trim().toUpperCase().replace(/^\*+/, '');
    for (const candidate of prefixesToScan) {
      if (clean.startsWith(candidate)) {
        const rest = clean.slice(candidate.length).replace(/[^0-9]/g, '');
        if (rest) {
          const num = parseInt(rest, 10);
          if (Number.isFinite(num) && num < 9000 && num > maxNum) {
            maxNum = num;
          }
        }
      }
    }
  }

  return `${isDirect ? '*' : ''}${prefix}${maxNum + 1}`;
}

export default function OwnersDashboard({ properties: initialProps }: Props) {
  const [authenticated, setAuthenticated] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [storageMode, setStorageMode] = useState<'local' | 'supabase'>('local');
  const [checking, setChecking] = useState(true);
  const [loginStep, setLoginStep] = useState<'credentials' | 'mfa_enroll' | 'mfa_verify'>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaQrCode, setMfaQrCode] = useState('');
  const [mfaSecret, setMfaSecret] = useState('');
  const [mfaEmail, setMfaEmail] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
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
  const [filterMode, setFilterMode] = useState<'active' | 'archived' | 'assigned' | 'pending'>('active');
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [draft, setDraft] = useState<OwnerRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Pestañas del panel privado (Propiedades / Mensajes / Contactos Marketing)
  const [activeSection, setActiveSection] = useState<'properties' | 'messages' | 'marketing'>('properties');
  const [sectionCounts, setSectionCounts] = useState({
    unreadLeads: 0,
    totalLeads: 0,
    subscribedContacts: 0,
  });

  const handleCountsChange = useCallback(
    (counts: { unreadLeads: number; totalLeads: number; subscribedContacts: number }) => {
      setSectionCounts(counts);
    },
    []
  );

  // Modal de Alta Rápida de Nueva Propiedad
  const createFormRef = useRef<HTMLFormElement | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createProgress, setCreateProgress] = useState('');
  const [createError, setCreateError] = useState('');
  const [createSuccess, setCreateSuccess] = useState('');
  const [generatingCopyMode, setGeneratingCopyMode] = useState<'generate' | 'improve' | null>(null);
  const [aiCopyMsg, setAiCopyMsg] = useState('');
  const [aiTitleEn, setAiTitleEn] = useState('');
  const [aiDescriptionEn, setAiDescriptionEn] = useState('');
  const [createPropertyType, setCreatePropertyType] = useState<PropertySummaryRow['propertyType']>('apartment');
  const [createIsDirect, setCreateIsDirect] = useState(false);
  const [createRefCode, setCreateRefCode] = useState(() => computeNextRefCode('apartment', initialProps, false));
  const [createFeatures, setCreateFeatures] = useState<string[]>([]);

  async function handleGenerateCreateCopy(mode: 'generate' | 'improve') {
    const formEl = createFormRef.current;
    if (!formEl) return;
    setGeneratingCopyMode(mode);
    setCreateError('');
    setAiCopyMsg('');
    try {
      const fd = new FormData(formEl);
      const isChecked = (name: string) => Boolean((formEl.elements.namedItem(name) as HTMLInputElement | null)?.checked);
      const res = await fetch('/api/admin/generate-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          propertyType: String(fd.get('propertyType') || 'apartment'),
          zone: String(fd.get('zone') || 'Marbella Centro'),
          priceEur: Number(fd.get('priceEur') || 0),
          bedrooms: Number(fd.get('bedrooms') || 0),
          bathrooms: Number(fd.get('bathrooms') || 0),
          builtSqm: Number(fd.get('builtSqm') || 0),
          terraceSqm: Number(fd.get('terraceSqm') || 0),
          beachfront: isChecked('beachfront'),
          seaView: isChecked('seaView'),
          hasPool: isChecked('hasPool'),
          hasGarage: isChecked('hasGarage'),
          currentTitle: String(fd.get('titleEs') || ''),
          currentDescription: String(fd.get('descriptionEs') || ''),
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
        setCreateError(data.error || 'No se pudo generar el texto automático.');
        return;
      }

      const titleInput = formEl.elements.namedItem('titleEs') as HTMLInputElement | null;
      const descInput = formEl.elements.namedItem('descriptionEs') as HTMLTextAreaElement | null;
      if (titleInput) titleInput.value = data.titleEs;
      if (descInput) descInput.value = data.descriptionEs;
      setAiTitleEn(data.titleEn || data.titleEs);
      setAiDescriptionEn(data.descriptionEn || data.descriptionEs);
      setAiCopyMsg(
        mode === 'improve'
          ? 'Título y descripción mejorados con IA (ES + EN).'
          : data.source === 'gemini'
            ? 'Título y descripción generados con IA (ES + EN).'
            : 'Título y descripción generados (ES + EN).'
      );
    } catch {
      setCreateError('Error de conexión al generar el texto.');
    } finally {
      setGeneratingCopyMode(null);
    }
  }

  async function fetchAll() {
    setChecking(true);
    try {
      const authRes = await fetch('/api/owners/auth');
      const authData = (await authRes.json()) as {
        authenticated: boolean;
        userEmail?: string;
        storageMode: 'local' | 'supabase';
      };
      setAuthenticated(authData.authenticated);
      setUserEmail(authData.userEmail || '');
      setStorageMode(authData.storageMode);

      if (authData.authenticated) {
        const [ownersRes, leadsRes, contactsRes] = await Promise.all([
          fetch('/api/owners'),
          fetch('/api/admin/leads'),
          fetch('/api/admin/marketing-contacts'),
        ]);

        if (ownersRes.ok) {
          const data = (await ownersRes.json()) as {
            records: Record<string, OwnerRecord>;
            standaloneOwners?: StandaloneOwner[];
          };
          setRecords(data.records || {});
          setStandaloneOwners(data.standaloneOwners || []);
        }

        let unreadLeads = 0;
        let totalLeads = 0;
        let subscribedContacts = 0;

        if (leadsRes.ok) {
          const leadsData = (await leadsRes.json()) as { leads?: Array<{ status?: string }> };
          const list = leadsData.leads || [];
          totalLeads = list.length;
          unreadLeads = list.filter((l) => l.status === 'new').length;
        }
        if (contactsRes.ok) {
          const contactsData = (await contactsRes.json()) as { contacts?: Array<{ status?: string }> };
          const list = contactsData.contacts || [];
          subscribedContacts = list.filter((c) => c.status === 'subscribed').length;
        }
        setSectionCounts({ unreadLeads, totalLeads, subscribedContacts });
      }
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    void fetchAll();
  }, []);

  const handleLogout = useCallback(async (reasonMsg = '') => {
    await fetch('/api/owners/auth', { method: 'DELETE' }).catch(() => {});
    setAuthenticated(false);
    setUserEmail('');
    setRecords({});
    setEditingSlug(null);
    setDraft(null);
    setLoginStep('credentials');
    setMfaCode('');
    setMfaQrCode('');
    setMfaSecret('');
    setMfaEmail('');
    setAuthError(reasonMsg);
  }, []);

  // Cierre automático tras 20 minutos de inactividad
  useEffect(() => {
    if (!authenticated) return;
    const INACTIVITY_MS = 20 * 60 * 1000;
    let timer = window.setTimeout(() => {
      void handleLogout('Sesión cerrada automáticamente tras 20 minutos de inactividad.');
    }, INACTIVITY_MS);

    let lastReset = Date.now();
    const resetTimer = () => {
      const now = Date.now();
      if (now - lastReset < 10_000) return;
      lastReset = now;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void handleLogout('Sesión cerrada automáticamente tras 20 minutos de inactividad.');
      }, INACTIVITY_MS);
    };

    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll', 'mousemove'];
    for (const ev of events) {
      window.addEventListener(ev, resetTimer, { passive: true });
    }
    return () => {
      window.clearTimeout(timer);
      for (const ev of events) {
        window.removeEventListener(ev, resetTimer);
      }
    };
  }, [authenticated, handleLogout]);

  async function handleLogin(e: SyntheticEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/owners/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'login', email, password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        step?: 'mfa_enroll' | 'mfa_verify';
        email?: string;
        qrCode?: string;
        secret?: string;
      };
      if (!res.ok || !data.ok) {
        setAuthError(data.error || 'Email o contraseña incorrectos');
        return;
      }
      setPassword('');
      setMfaEmail(data.email || email);
      setMfaCode('');
      if (data.step === 'mfa_enroll') {
        setMfaQrCode(data.qrCode || '');
        setMfaSecret(data.secret || '');
        setLoginStep('mfa_enroll');
      } else {
        setMfaQrCode('');
        setMfaSecret('');
        setLoginStep('mfa_verify');
      }
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function submitMfaCode(code: string) {
    if (authSubmitting || code.length !== 6) return;
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/owners/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify_mfa', code }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setAuthError(data.error || 'Código 2FA incorrecto');
        return;
      }
      setMfaCode('');
      setMfaQrCode('');
      setMfaSecret('');
      setLoginStep('credentials');
      await fetchAll();
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleVerifyMfa(e: SyntheticEvent) {
    e.preventDefault();
    void submitMfaCode(mfaCode);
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
        communityFeeEur: null,
        ibiEur: null,
        garbageFeeEur: null,
        isExclusive: false,
        acquisitionDate: '',
        soldAt: '',
      }
    );
  }

  async function handleSaveOwner(e: SyntheticEvent, mapSelection?: MapSelectionValue) {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    setStatusMsg('');
    try {
      const res = await fetch('/api/owners', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mapSelection ? { ...draft, mapSelection } : draft),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        record?: OwnerRecord;
        mapMessage?: string;
        mapUpdated?: boolean;
        mapWarning?: string;
        locationLat?: number;
        locationLng?: number;
        locationAddress?: string;
      };
      if (!res.ok || !data.ok || !data.record) {
        setStatusMsg(data.error || `No se pudo guardar la ficha de ${draft.refCode}.`);
        return;
      }

      setRecords((prev) => ({ ...prev, [draft.propertySlug]: data.record! }));
      if (typeof data.locationLat === 'number' && typeof data.locationLng === 'number') {
        const nextLat = data.locationLat;
        const nextLng = data.locationLng;
        const nextAddr = data.locationAddress ?? '';
        setPropsList((prev) =>
          prev.map((item) =>
            item.slug === draft.propertySlug
              ? { ...item, locationLat: nextLat, locationLng: nextLng, locationAddress: nextAddr }
              : item
          )
        );
      }

      if (data.mapMessage) {
        setStatusMsg(`Propietario guardado para ${draft.refCode} · ${data.mapMessage}`);
      } else if (data.mapUpdated) {
        setStatusMsg(`Propietario guardado para ${draft.refCode} y zona aproximada situada en el mapa.`);
      } else if (data.mapWarning) {
        setStatusMsg(`Propietario guardado para ${draft.refCode} · ${data.mapWarning}`);
      } else {
        setStatusMsg(`Propietario guardado para ${draft.refCode}`);
      }
    } catch {
      setStatusMsg('Error de conexión al guardar la ficha.');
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
    setCreateProgress('');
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
      if (createFeatures.length > 0) {
        fd.set('features', createFeatures.join(', '));
      }

      // Extraer fotos y enviar primero solo la portada (evita superar el límite de 4,5 MB de Vercel)
      const rawPhotos = fd.getAll('photos').filter((item): item is File => item instanceof File && item.size > 0);
      fd.delete('photos');

      if (rawPhotos.length > 0 && rawPhotos[0]) {
        setCreateProgress(
          rawPhotos.length > 1
            ? `Optimizando portada (1 / ${rawPhotos.length})...`
            : 'Optimizando fotografía...'
        );
        const coverOptimized = await optimizeImageForUpload(rawPhotos[0]);
        fd.append('photos', coverOptimized);
      }

      setCreateProgress('Creando ficha de propiedad...');
      const res = await fetch('/api/admin/properties', {
        method: 'POST',
        body: fd,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        slug?: string;
        refCode?: string;
        href?: string;
        photosSaved?: number;
      };
      if (!res.ok || !data.ok || !data.slug) {
        setCreateError(data.error || `No se pudo dar de alta la propiedad (HTTP ${res.status}).`);
        return;
      }

      let totalUploaded = data.photosSaved || (rawPhotos.length > 0 ? 1 : 0);
      const remaining = rawPhotos.slice(1);
      const BATCH_SIZE = 3;

      for (let i = 0; i < remaining.length; i += BATCH_SIZE) {
        const chunk = remaining.slice(i, i + BATCH_SIZE);
        setCreateProgress(
          `Optimizando y subiendo fotos (${totalUploaded + 1}–${Math.min(
            totalUploaded + chunk.length,
            rawPhotos.length
          )} / ${rawPhotos.length})...`
        );
        const batchFd = new FormData();
        batchFd.append('slug', data.slug);
        for (const photo of chunk) {
          const optimized = await optimizeImageForUpload(photo);
          batchFd.append('photos', optimized);
        }

        const batchRes = await fetch('/api/admin/photos', {
          method: 'POST',
          body: batchFd,
        });
        const batchData = (await batchRes.json().catch(() => ({}))) as {
          ok?: boolean;
          added?: number;
          error?: string;
        };
        if (!batchRes.ok || !batchData.ok) {
          setCreateError(
            `La propiedad ${data.refCode} se creó con ${totalUploaded} fotos, pero falló un lote (${
              batchData.error || `HTTP ${batchRes.status}`
            }). Entra en su pestaña Fotos para subir las restantes.`
          );
          return;
        }
        totalUploaded += batchData.added || chunk.length;
      }

      setCreateProgress('');
      setCreateSuccess(
        `¡Propiedad ${data.refCode} publicada con ${totalUploaded} fotos! Recargando lista...`
      );
      window.setTimeout(() => {
        window.location.reload();
      }, 1100);
    } catch {
      setCreateError('Error de conexión al publicar la propiedad.');
    } finally {
      setCreating(false);
      setCreateProgress('');
    }
  }

  const assignedCount = useMemo(
    () => propsList.filter((p) => Boolean(records[p.slug]?.ownerName || records[p.slug]?.privateNote)).length,
    [propsList, records]
  );

  const archivedCount = useMemo(
    () => propsList.filter((p) => !p.isActive || p.status === 'sold').length,
    [propsList]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return propsList.filter((p) => {
      const rec = records[p.slug];
      const hasOwner = Boolean(rec?.ownerName || rec?.privateNote);
      const isArchivedOrSold = !p.isActive || p.status === 'sold';
      if (filterMode === 'active' && !p.isActive) return false;
      if (filterMode === 'archived' && !isArchivedOrSold) return false;
      if (filterMode === 'assigned' && !hasOwner) return false;
      if (filterMode === 'pending' && hasOwner) return false;
      if (!q) return true;
      const hay = `${p.refCode} ${p.title} ${p.zone} ${rec?.ownerName || ''} ${rec?.ownerPhone || ''} ${rec?.privateNote || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [propsList, records, query, filterMode]);

  const selectedProperty = useMemo(
    () => propsList.find((p) => p.slug === editingSlug) || null,
    [propsList, editingSlug]
  );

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
            {loginStep === 'credentials' ? <Lock className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
          </div>
          <div>
            <p className="font-mono text-[11px] tracking-widest text-gold-light uppercase">
              {loginStep === 'credentials' ? 'Acceso Restringido · 2FA' : 'Verificación en 2 pasos (Apple / TOTP)'}
            </p>
            <h2 className="font-display text-xl font-semibold">Panel de Agencia Bobis</h2>
          </div>
        </div>

        {loginStep === 'credentials' ? (
          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <label className="flex flex-col gap-1.5 text-xs">
              <span className="font-semibold tracking-wider text-gold-light uppercase">Correo del agente</span>
              <input
                type="email"
                required
                autoFocus
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="correo@ejemplo.com"
                className="min-h-[46px] rounded-lg border border-white/20 bg-navy-950 px-3 text-sm text-white"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs">
              <span className="font-semibold tracking-wider text-gold-light uppercase">Contraseña</span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Introduce tu contraseña"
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
              disabled={authSubmitting}
              className="btn-tactile btn-brand-gold min-h-[48px] w-full cursor-pointer rounded-lg px-5 text-sm font-bold disabled:opacity-60"
            >
              {authSubmitting ? 'Verificando...' : 'Continuar'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyMfa} className="mt-6 space-y-4">
            <p className="text-xs leading-relaxed text-white/80">
              Agente: <strong className="text-gold-light">{mfaEmail}</strong>
            </p>

            {loginStep === 'mfa_enroll' && mfaQrCode && (
              <div className="space-y-3 rounded-xl border border-gold/40 bg-white p-4 text-center text-navy-900">
                <p className="text-xs font-bold">
                  Primera activación: escanea este QR con la app <strong>Contraseñas</strong> de tu iPhone/Mac (o Google Authenticator)
                </p>
                <img
                  src={mfaQrCode}
                  alt="Código QR 2FA"
                  width={180}
                  height={180}
                  className="mx-auto h-44 w-44 rounded-lg border border-ivory-200"
                />
                {mfaSecret && (
                  <p className="font-mono text-[11px] break-all text-ink-soft">
                    Clave manual: <strong className="text-navy-900">{mfaSecret}</strong>
                  </p>
                )}
              </div>
            )}

            <label className="flex flex-col gap-1.5 text-xs">
              <span className="font-semibold tracking-wider text-gold-light uppercase">
                Código de 6 dígitos
              </span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                autoFocus
                disabled={authSubmitting}
                autoComplete="one-time-code"
                value={mfaCode}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setMfaCode(digits);
                  if (digits.length === 6 && !authSubmitting) {
                    void submitMfaCode(digits);
                  }
                }}
                placeholder="123456"
                className="min-h-[48px] rounded-lg border border-white/20 bg-navy-950 px-3 text-center font-mono text-lg tracking-[0.4em] text-white disabled:opacity-60"
              />
            </label>

            {authError && (
              <p role="alert" className="rounded-lg border border-red-400/40 bg-red-950/60 px-3 py-2 text-xs text-red-200">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="btn-tactile btn-brand-gold min-h-[48px] w-full cursor-pointer rounded-lg px-5 text-sm font-bold disabled:opacity-60"
            >
              {authSubmitting ? 'Comprobando código...' : 'Verificar y entrar'}
            </button>

            <button
              type="button"
              onClick={() => {
                setLoginStep('credentials');
                setMfaCode('');
                setMfaQrCode('');
                setMfaSecret('');
                setAuthError('');
              }}
              className="w-full cursor-pointer text-center text-xs text-white/70 underline hover:text-gold-light"
            >
              Volver / cambiar de usuario
            </button>
          </form>
        )}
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
            <p className="text-[11px] font-semibold tracking-wider text-white/60 uppercase">Sesión segura (2FA)</p>
            <p className="font-mono text-xs text-gold-light">
              {userEmail || (storageMode === 'supabase' ? 'Supabase RLS' : 'Local privado')}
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
              setAiCopyMsg('');
              setAiTitleEn('');
              setAiDescriptionEn('');
              setCreatePropertyType('apartment');
              setCreateIsDirect(false);
              setCreateRefCode(computeNextRefCode('apartment', propsList, false));
              setCreateFeatures([]);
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
            onClick={() => void handleLogout('')}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/20 px-3.5 text-xs font-semibold text-white/85 hover:border-gold hover:text-gold-light"
          >
            <LogOut className="h-4 w-4" /> Cerrar sesión
          </button>
        </div>
      </div>

      {orderMsg && activeSection === 'properties' && (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <Check className="h-4 w-4" /> {orderMsg}
        </p>
      )}
      {orderError && activeSection === 'properties' && (
        <p className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          <AlertCircle className="h-4 w-4" /> {orderError}
        </p>
      )}

      {/* Navegación principal por pestañas del panel privado */}
      <nav aria-label="Secciones del panel privado" className="flex flex-wrap gap-2 rounded-2xl border border-ivory-200 bg-surface p-2">
        <button
          type="button"
          onClick={() => setActiveSection('properties')}
          className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors ${
            activeSection === 'properties'
              ? 'bg-navy-900 text-gold-light'
              : 'text-ink hover:bg-ivory-100'
          }`}
        >
          <Building2 className="h-4 w-4" />
          Propiedades y Propietarios ({propsList.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('messages')}
          className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors ${
            activeSection === 'messages'
              ? 'bg-navy-900 text-gold-light'
              : 'text-ink hover:bg-ivory-100'
          }`}
        >
          <MessageSquare className="h-4 w-4" />
          Mensajes
          {sectionCounts.unreadLeads > 0 ? (
            <span className="rounded-full bg-gold px-2 py-0.5 text-[11px] font-extrabold text-navy-950 tabular-nums">
              {sectionCounts.unreadLeads} {sectionCounts.unreadLeads === 1 ? 'nuevo' : 'nuevos'}
            </span>
          ) : (
            <span className="text-[11px] font-semibold opacity-75 tabular-nums">({sectionCounts.totalLeads})</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('marketing')}
          className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors ${
            activeSection === 'marketing'
              ? 'bg-navy-900 text-gold-light'
              : 'text-ink hover:bg-ivory-100'
          }`}
        >
          <Users className="h-4 w-4" />
          Contactos / Marketing ({sectionCounts.subscribedContacts})
        </button>
      </nav>

      {activeSection !== 'properties' ? (
        <MessagesAndMarketingPanel activeView={activeSection} onCountsChange={handleCountsChange} />
      ) : (
        <>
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

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'active', label: `Activas (${propsList.filter((p) => p.isActive).length})` },
              { id: 'archived', label: `Archivadas / Vendidas (${archivedCount})` },
              { id: 'assigned', label: 'Con propietario' },
              { id: 'pending', label: 'Sin propietario' },
            ] as const
          ).map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilterMode(id)}
              className={`min-h-[44px] cursor-pointer rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                filterMode === id
                  ? 'border-navy-900 bg-navy-900 text-gold-light'
                  : 'border-ivory-300 bg-surface text-ink hover:border-gold'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Vista a ANCHO COMPLETO: o el editor de la propiedad seleccionada, o el listado ordenable */}
      {draft && selectedProperty ? (
        <PropertyCrmEditor
          property={selectedProperty}
          ownerDraft={draft}
          onChangeOwnerDraft={setDraft}
          onSaveOwner={handleSaveOwner}
          savingOwner={saving}
          ownerStatusMsg={statusMsg}
          optimizeImage={optimizeImageForUpload}
          onBack={() => {
            setEditingSlug(null);
            setDraft(null);
            setStatusMsg('');
          }}
          onPropertyUpdated={(updated) => {
            setPropsList((prev) => prev.map((item) => (item.slug === updated.slug ? updated : item)));
          }}
          onPropertyDeleted={(deletedSlug) => {
            setPropsList((prev) => prev.filter((item) => item.slug !== deletedSlug));
            setEditingSlug(null);
            setDraft(null);
          }}
        />
      ) : (
        <div className="space-y-2.5">
          {(query || filterMode !== 'active') && (
            <p className="rounded-xl border border-gold/40 bg-gold-soft/60 px-3.5 py-2 text-xs text-ink-soft">
              Para reordenar propiedades en la web (arrastrando o con las flechas ↑ ↓), limpia el buscador y selecciona <strong>Activas</strong>.
            </p>
          )}
          {filtered.map((p, index) => {
            const rec = records[p.slug];
            const hasOwner = Boolean(rec?.ownerName || rec?.privateNote);
            const canReorder = !query && filterMode === 'active';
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
                    {!p.isActive && (
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 uppercase">
                        Archivada
                      </span>
                    )}
                    {p.status === 'reserved' && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 uppercase">
                        Reservada
                      </span>
                    )}
                    {p.status === 'sold' && (
                      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800 uppercase">
                        Vendida
                      </span>
                    )}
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
      )}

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
        </>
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

            <form ref={createFormRef} onSubmit={handleCreateProperty} className="max-h-[80vh] space-y-5 overflow-y-auto p-6">
              <input type="hidden" name="titleEn" value={aiTitleEn} />
              <input type="hidden" name="descriptionEn" value={aiDescriptionEn} />
              {/* Bloque 1: Datos Públicos */}
              <div className="grid items-end gap-4 sm:grid-cols-3">
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-bronze uppercase">Tipología</span>
                  <select
                    name="propertyType"
                    value={createPropertyType}
                    onChange={(e) => {
                      const nextType = e.target.value as PropertySummaryRow['propertyType'];
                      setCreatePropertyType(nextType);
                      setCreateRefCode(computeNextRefCode(nextType, propsList, createIsDirect));
                    }}
                    className="min-h-[42px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm"
                  >
                    <option value="apartment">Apartamento / Piso (AP)</option>
                    <option value="penthouse">Ático (AT)</option>
                    <option value="villa">Villa (V)</option>
                    <option value="townhouse">Casa Adosada (CS)</option>
                    <option value="duplex">Dúplex (D)</option>
                    <option value="studio">Estudio (AP)</option>
                    <option value="commercial">Local (L)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-bronze uppercase">Referencia automática *</span>
                  <input
                    name="refCode"
                    required
                    value={createRefCode}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCreateRefCode(val);
                      setCreateIsDirect(val.trim().startsWith('*'));
                    }}
                    placeholder="Ej. AP425"
                    className="min-h-[42px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 font-mono text-sm font-semibold"
                  />
                </label>

                <label className="flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-lg border border-gold/50 bg-gold-soft/50 px-3.5 text-xs font-semibold text-navy-900">
                  <input
                    type="checkbox"
                    checked={createIsDirect}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setCreateIsDirect(checked);
                      setCreateRefCode((prev) => {
                        const clean = prev.trim().replace(/^\*+/, '');
                        return checked ? `*${clean}` : clean;
                      });
                    }}
                    className="h-4 w-4 accent-navy-900"
                  />
                  <span>Propiedad directa (*)</span>
                </label>
              </div>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-semibold text-bronze uppercase">Título de la propiedad *</span>
                <input name="titleEs" required placeholder="Ej. Ático en primera línea de playa con terraza panorámica (o usa el botón de IA)" className="min-h-[42px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm" />
              </label>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-bronze uppercase">Precio (€)</span>
                  <input name="priceEur" type="number" min="0" placeholder="695000" className="min-h-[42px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm" />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-bronze uppercase">Zona</span>
                  <input name="zone" defaultValue="Marbella Centro" className="min-h-[42px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm" />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-bronze uppercase">Posición (Orden)</span>
                  <input name="sortOrder" type="number" defaultValue={1} className="min-h-[42px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm" />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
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
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-bronze uppercase">Terraza (m²)</span>
                  <input name="terraceSqm" type="number" min="0" placeholder="25" className="min-h-[42px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm" />
                </label>
              </div>

              <div className="flex flex-wrap gap-4 text-xs font-medium text-navy-900">
                <label className="inline-flex items-center gap-2"><input type="checkbox" name="beachfront" /> Primera Línea</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" name="seaView" /> Vistas al Mar</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" name="hasPool" /> Piscina</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" name="hasGarage" /> Garaje</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" name="featured" defaultChecked /> Destacada en portada</label>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-bronze uppercase">Extras y calidades</span>
                <div className="flex flex-wrap gap-2">
                  {PROPERTY_EXTRAS_CATALOG.map((extra) => {
                    const checked = createFeatures.includes(extra.es);
                    return (
                      <label
                        key={extra.es}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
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
                            setCreateFeatures((prev) =>
                              on ? [...prev, extra.es] : prev.filter((item) => item !== extra.es)
                            );
                          }}
                          className="h-3.5 w-3.5 accent-navy-900"
                        />
                        <span>{extra.es}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-bronze uppercase">Descripción pública</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={generatingCopyMode !== null}
                      onClick={() => void handleGenerateCreateCopy('generate')}
                      className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-lg border border-gold bg-gold-soft/70 px-3 text-xs font-bold text-navy-900 transition-colors hover:bg-gold disabled:opacity-60"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-bronze" />
                      {generatingCopyMode === 'generate' ? 'Redactando...' : 'Generar con IA (ES + EN)'}
                    </button>
                    <button
                      type="button"
                      disabled={generatingCopyMode !== null}
                      onClick={() => void handleGenerateCreateCopy('improve')}
                      title="Mejora el título y la descripción que ya hayas escrito conservando todos tus datos"
                      className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-lg border border-navy-900/20 bg-white px-3 text-xs font-bold text-navy-900 transition-colors hover:border-gold hover:bg-ivory-50 disabled:opacity-60"
                    >
                      <Wand2 className="h-3.5 w-3.5 text-bronze" />
                      {generatingCopyMode === 'improve' ? 'Mejorando...' : 'Mejorar texto actual'}
                    </button>
                  </div>
                </div>
                <textarea name="descriptionEs" rows={4} placeholder="Describe la vivienda, orientación, calidades y cercanía a la playa... (o rellena zona/m²/extras y pulsa 'Generar con IA')" className="w-full rounded-lg border border-ivory-300 bg-ivory-50 p-3 text-sm" />
                {aiCopyMsg && (
                  <p className="text-[11px] font-semibold text-emerald-700">{aiCopyMsg}</p>
                )}
              </div>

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
                <div className="space-y-2.5 rounded-lg border border-white/10 bg-navy-950/60 p-3">
                  <p className="text-[11px] font-semibold text-gold-light">
                    Dirección exacta del inmueble (solo uso interno · sitúa el círculo aproximado en el mapa)
                  </p>
                  <input
                    name="propertyStreet"
                    placeholder="Calle / Avenida / Urbanización"
                    className="min-h-[38px] w-full min-w-0 rounded-lg border border-white/15 bg-navy-950 px-3 text-xs text-white"
                  />
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <input
                      name="propertyBlock"
                      placeholder="Bloque / Edificio"
                      className="min-h-[38px] w-full min-w-0 rounded-lg border border-white/15 bg-navy-950 px-3 text-xs text-white"
                    />
                    <input
                      name="propertyNumber"
                      placeholder="Nº / Portal / Puerta"
                      className="min-h-[38px] w-full min-w-0 rounded-lg border border-white/15 bg-navy-950 px-3 text-xs text-white"
                    />
                    <input
                      name="propertyPostalCode"
                      placeholder="Código Postal (29602)"
                      className="min-h-[38px] w-full min-w-0 rounded-lg border border-white/15 bg-navy-950 px-3 text-xs text-white"
                    />
                  </div>
                </div>
                <input name="privateAlbumUrl" type="url" placeholder="URL del álbum privado (Google Drive / Fotos)" className="min-h-[40px] w-full rounded-lg border border-white/15 bg-navy-950 px-3 text-xs text-white" />
                <textarea name="privateNote" rows={2} placeholder="Notas internas privadas..." className="w-full rounded-lg border border-white/15 bg-navy-950 p-2.5 text-xs text-white" />
              </div>

              {createProgress && (
                <p className="rounded-lg border border-gold/40 bg-gold-soft/50 px-3 py-2 text-xs font-semibold text-navy-900">
                  {createProgress}
                </p>
              )}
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
                  {creating ? createProgress || 'Publicando...' : 'Publicar propiedad'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Barra flotante fija cuando hay cambios de orden pendientes de guardar */}
      {orderDirty && activeSection === 'properties' && (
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
