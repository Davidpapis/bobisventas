import { useEffect, useMemo, useState, type SyntheticEvent } from 'react';
import { Lock, Search, Check, ExternalLink, LogOut, UserCheck, AlertCircle } from 'lucide-react';
import type { OwnerRecord, StandaloneOwner } from '../../lib/owners-store';

export interface PropertySummaryRow {
  slug: string;
  refCode: string;
  title: string;
  zone: string;
  priceFormatted: string;
  href: string;
}

interface Props {
  properties: PropertySummaryRow[];
}

export default function OwnersDashboard({ properties }: Props) {
  const [authenticated, setAuthenticated] = useState(false);
  const [storageMode, setStorageMode] = useState<'local' | 'supabase'>('local');
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  const [records, setRecords] = useState<Record<string, OwnerRecord>>({});
  const [standaloneOwners, setStandaloneOwners] = useState<StandaloneOwner[]>([]);
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'assigned' | 'pending'>('all');
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [draft, setDraft] = useState<OwnerRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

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

  async function handleSave(e: SyntheticEvent) {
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

  const assignedCount = useMemo(
    () => properties.filter((p) => Boolean(records[p.slug]?.ownerName || records[p.slug]?.privateNote)).length,
    [properties, records]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return properties.filter((p) => {
      const rec = records[p.slug];
      const hasOwner = Boolean(rec?.ownerName || rec?.privateNote);
      if (filterMode === 'assigned' && !hasOwner) return false;
      if (filterMode === 'pending' && hasOwner) return false;
      if (!q) return true;
      const hay = `${p.refCode} ${p.title} ${p.zone} ${rec?.ownerName || ''} ${rec?.ownerPhone || ''} ${rec?.privateNote || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [properties, records, query, filterMode]);

  if (checking) {
    return (
      <div className="rounded-2xl border border-ivory-200 bg-surface p-12 text-center text-sm text-ink-muted">
        Verificando sesión privada...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-gold/35 bg-navy-900 p-8 text-white shadow-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold/15 text-gold">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <p className="font-mono text-[11px] tracking-widest text-gold uppercase">Acceso Restringido</p>
            <h2 className="font-display text-xl font-semibold">Panel de Propietarios</h2>
          </div>
        </div>

        <form onSubmit={handleLogin} className="mt-6 space-y-4">
          <label className="flex flex-col gap-1.5 text-xs">
            <span className="font-semibold tracking-wider text-gold uppercase">Contraseña de agencia</span>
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
            className="btn-tactile min-h-[48px] w-full cursor-pointer rounded-lg bg-gold px-5 text-sm font-bold text-navy-950 hover:bg-gold-hover"
          >
            Entrar al panel privado
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Barra superior de estado */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gold/30 bg-navy-900 p-5 text-white">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-gold uppercase">Cartera Total</p>
            <p className="font-display text-2xl font-bold tabular-nums">{properties.length}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-emerald-300 uppercase">Con Propietario / Notas</p>
            <p className="font-display text-2xl font-bold tabular-nums">{assignedCount}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-white/60 uppercase">Almacenamiento</p>
            <p className="font-mono text-xs text-gold uppercase">
              {storageMode === 'supabase' ? 'Supabase PostgreSQL (RLS)' : 'Local privado (private-data/)'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-white/20 px-4 text-xs font-semibold text-white hover:border-gold hover:text-gold"
        >
          <LogOut className="h-4 w-4" /> Bloquear sesión
        </button>
      </div>

      {/* Buscador y filtros */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[260px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por referencia, propiedad, zona o nombre del propietario..."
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
                  ? 'border-navy-900 bg-navy-900 text-gold'
                  : 'border-ivory-300 bg-surface text-ink hover:border-gold'
              }`}
            >
              {mode === 'all' ? 'Todas' : mode === 'assigned' ? 'Con propietario' : 'Pendientes'}
            </button>
          ))}
        </div>
      </div>

      {/* Layout tabla + editor lateral */}
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-2.5 lg:col-span-3">
          {filtered.map((p) => {
            const rec = records[p.slug];
            const isSelected = editingSlug === p.slug;
            const hasOwner = Boolean(rec?.ownerName || rec?.privateNote);
            return (
              <div
                key={p.slug}
                onClick={() => startEdit(p)}
                className={`cursor-pointer rounded-xl border p-4 transition-all ${
                  isSelected
                    ? 'border-gold bg-gold-soft/60 shadow-sm'
                    : 'border-ivory-200 bg-surface hover:border-gold/60'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-navy-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-gold">
                        {p.refCode}
                      </span>
                      <span className="text-xs font-medium text-bronze">{p.zone}</span>
                      <span className="text-xs font-semibold text-navy-900 tabular-nums">{p.priceFormatted}</span>
                    </div>
                    <p className="mt-1.5 line-clamp-1 text-sm font-semibold text-navy-900">{p.title}</p>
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
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-2">
          <div className="sticky top-24 rounded-2xl border border-gold/35 bg-navy-900 p-6 text-white shadow-lg">
            {!draft ? (
              <p className="text-sm text-white/75">
                Selecciona cualquier propiedad de la lista para ver o editar su propietario, teléfono, comisión, llaves, notas privadas y enlace al álbum privado.
              </p>
            ) : (
              <form onSubmit={handleSave} className="space-y-3.5">
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <p className="font-mono text-xs text-gold">{draft.refCode}</p>
                    <h3 className="line-clamp-1 font-display text-base font-semibold">{draft.propertyTitle}</h3>
                  </div>
                  <a
                    href={`/propiedades/${draft.propertySlug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-gold hover:underline"
                  >
                    Ver ficha
                  </a>
                </div>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-gold uppercase">Propietario</span>
                  <input
                    type="text"
                    value={draft.ownerName}
                    onChange={(e) => setDraft({ ...draft, ownerName: e.target.value })}
                    className="min-h-[42px] rounded-lg border border-white/15 bg-navy-950 px-3 text-sm text-white"
                  />
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-semibold text-gold uppercase">Teléfono</span>
                    <input
                      type="text"
                      value={draft.ownerPhone}
                      onChange={(e) => setDraft({ ...draft, ownerPhone: e.target.value })}
                      className="min-h-[42px] rounded-lg border border-white/15 bg-navy-950 px-3 text-sm text-white"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-semibold text-gold uppercase">Email</span>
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
                    <span className="font-semibold text-gold uppercase">Comisión</span>
                    <input
                      type="text"
                      value={draft.commission}
                      onChange={(e) => setDraft({ ...draft, commission: e.target.value })}
                      className="min-h-[42px] rounded-lg border border-white/15 bg-navy-950 px-3 text-sm text-white"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-semibold text-gold uppercase">Llaves</span>
                    <input
                      type="text"
                      value={draft.keysLocation}
                      onChange={(e) => setDraft({ ...draft, keysLocation: e.target.value })}
                      className="min-h-[42px] rounded-lg border border-white/15 bg-navy-950 px-3 text-sm text-white"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-gold uppercase">Álbum privado (URL)</span>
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
                        className="inline-flex min-h-[42px] items-center gap-1 rounded-lg border border-gold/50 px-3 text-xs text-gold"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-semibold text-gold uppercase">Notas privadas</span>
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
                  className="btn-tactile min-h-[46px] w-full cursor-pointer rounded-lg bg-gold px-5 text-sm font-bold text-navy-950 hover:bg-gold-hover disabled:opacity-60"
                >
                  {saving ? 'Guardando...' : 'Guardar propietario'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Fichas de propietarios sueltas importadas del WordPress */}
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
    </div>
  );
}
