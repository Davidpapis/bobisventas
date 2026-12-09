import { useState, type SyntheticEvent } from 'react';
import { Lock, Unlock, X, ExternalLink, Check, LogOut } from 'lucide-react';
import type { OwnerRecord } from '../../lib/owners-store';

interface Props {
  propertySlug: string;
  refCode: string;
  propertyTitle: string;
}

const EMPTY_FORM = (slug: string, refCode: string, title: string): OwnerRecord => ({
  propertySlug: slug,
  refCode,
  propertyTitle: title,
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
});

export default function OwnerPrivateDrawer({ propertySlug, refCode, propertyTitle }: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [saveError, setSaveError] = useState('');
  const [form, setForm] = useState<OwnerRecord>(() => EMPTY_FORM(propertySlug, refCode, propertyTitle));

  async function loadOwnerData() {
    setLoading(true);
    setAuthError('');
    try {
      const authRes = await fetch('/api/owners/auth');
      const authData = (await authRes.json()) as { authenticated: boolean };
      setAuthenticated(authData.authenticated);

      if (authData.authenticated) {
        const res = await fetch(`/api/owners?slug=${encodeURIComponent(propertySlug)}`);
        if (res.ok) {
          const data = (await res.json()) as { record: OwnerRecord | null };
          if (data.record) {
            setForm({ ...EMPTY_FORM(propertySlug, refCode, propertyTitle), ...data.record });
          }
        }
      }
    } catch {
      setAuthError('No se pudo conectar con el servidor privado.');
    } finally {
      setLoading(false);
    }
  }

  function handleOpen() {
    setOpen(true);
    void loadOwnerData();
  }

  async function handleLogin(e: SyntheticEvent) {
    e.preventDefault();
    setLoading(true);
    setAuthError('');
    try {
      const res = await fetch('/api/owners/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setAuthError(err.error || 'Contraseña incorrecta');
        setLoading(false);
        return;
      }
      setPassword('');
      setAuthenticated(true);
      await loadOwnerData();
    } catch {
      setAuthError('Error de conexión al validar contraseña.');
      setLoading(false);
    }
  }

  async function handleSave(e: SyntheticEvent) {
    e.preventDefault();
    setLoading(true);
    setSaveMessage('');
    setSaveError('');
    try {
      const res = await fetch('/api/owners', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setSaveError(err.error || 'No se pudieron guardar los datos.');
      } else {
        setSaveMessage('Ficha de propietario guardada correctamente.');
      }
    } catch {
      setSaveError('Error de red al guardar.');
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/owners/auth', { method: 'DELETE' });
    setAuthenticated(false);
    setForm(EMPTY_FORM(propertySlug, refCode, propertyTitle));
    setSaveMessage('');
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        title="Acceso interno: ficha privada del propietario"
        className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border border-ivory-300 bg-surface px-3 py-1 font-mono text-[11px] font-medium text-ink-muted transition-colors hover:border-gold hover:text-navy-900"
      >
        {authenticated ? <Unlock className="h-3.5 w-3.5 text-bronze" /> : <Lock className="h-3.5 w-3.5 text-ink-muted" />}
        <span>REF {refCode}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ficha privada del propietario"
          className="fixed inset-0 z-50 flex justify-end bg-navy-950/75 backdrop-blur-xs"
        >
          <div className="flex h-full w-full max-w-lg flex-col bg-navy-900 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gold/25 px-6 py-4">
              <div>
                <p className="font-mono text-[11px] tracking-widest text-gold uppercase">
                  Zona Privada Agencia · {refCode}
                </p>
                <h2 className="mt-0.5 font-display text-lg font-semibold text-white">
                  Datos del Propietario
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Cerrar panel privado"
                className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/15 text-white hover:border-gold hover:text-gold"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {!authenticated ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <p className="text-sm leading-relaxed text-white/80">
                    Esta información nunca se muestra al público ni aparece en el código HTML. Introduce tu clave interna para ver o editar el propietario de <strong>{refCode}</strong>.
                  </p>
                  <label className="flex flex-col gap-1.5 text-xs">
                    <span className="font-semibold tracking-wider text-gold uppercase">
                      Contraseña de agencia
                    </span>
                    <input
                      type="password"
                      required
                      autoFocus
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Introduce la contraseña"
                      className="min-h-[44px] rounded-lg border border-white/20 bg-navy-950 px-3 text-sm text-white"
                    />
                  </label>
                  {authError && (
                    <p role="alert" className="rounded-lg border border-red-400/40 bg-red-950/60 px-3 py-2 text-xs text-red-200">
                      {authError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={loading}
                    className="btn-tactile min-h-[46px] w-full cursor-pointer rounded-lg bg-gold px-5 text-sm font-bold text-navy-950 hover:bg-gold-hover disabled:opacity-60"
                  >
                    {loading ? 'Verificando...' : 'Desbloquear ficha'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleSave} className="space-y-4">
                  <label className="flex flex-col gap-1.5 text-xs">
                    <span className="font-semibold tracking-wider text-gold uppercase">Nombre del propietario</span>
                    <input
                      type="text"
                      value={form.ownerName}
                      onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                      placeholder="Ej. Familia García / Sr. Smith"
                      className="min-h-[44px] rounded-lg border border-white/15 bg-navy-950 px-3 text-sm text-white"
                    />
                  </label>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-1.5 text-xs">
                      <span className="font-semibold tracking-wider text-gold uppercase">Teléfono / WhatsApp</span>
                      <input
                        type="text"
                        value={form.ownerPhone}
                        onChange={(e) => setForm({ ...form, ownerPhone: e.target.value })}
                        placeholder="+34 600..."
                        className="min-h-[44px] rounded-lg border border-white/15 bg-navy-950 px-3 text-sm text-white"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5 text-xs">
                      <span className="font-semibold tracking-wider text-gold uppercase">Email</span>
                      <input
                        type="email"
                        value={form.ownerEmail}
                        onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                        placeholder="propietario@..."
                        className="min-h-[44px] rounded-lg border border-white/15 bg-navy-950 px-3 text-sm text-white"
                      />
                    </label>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-1.5 text-xs">
                      <span className="font-semibold tracking-wider text-gold uppercase">Comisión / Condiciones</span>
                      <input
                        type="text"
                        value={form.commission}
                        onChange={(e) => setForm({ ...form, commission: e.target.value })}
                        placeholder="Ej. 5% exclusiva"
                        className="min-h-[44px] rounded-lg border border-white/15 bg-navy-950 px-3 text-sm text-white"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5 text-xs">
                      <span className="font-semibold tracking-wider text-gold uppercase">Llaves / Visitas</span>
                      <input
                        type="text"
                        value={form.keysLocation}
                        onChange={(e) => setForm({ ...form, keysLocation: e.target.value })}
                        placeholder="Ej. En oficina / Avisar 24h"
                        className="min-h-[44px] rounded-lg border border-white/15 bg-navy-950 px-3 text-sm text-white"
                      />
                    </label>
                  </div>

                  <label className="flex flex-col gap-1.5 text-xs">
                    <span className="font-semibold tracking-wider text-gold uppercase">
                      Enlace a álbum privado (Google Drive / Fotos / Dropbox)
                    </span>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={form.privateAlbumUrl}
                        onChange={(e) => setForm({ ...form, privateAlbumUrl: e.target.value })}
                        placeholder="https://drive.google.com/..."
                        className="min-h-[44px] flex-1 rounded-lg border border-white/15 bg-navy-950 px-3 text-sm text-white"
                      />
                      {form.privateAlbumUrl && (
                        <a
                          href={form.privateAlbumUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-gold/50 px-3 text-xs font-semibold text-gold hover:bg-gold/10"
                        >
                          Abrir <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </label>

                  <label className="flex flex-col gap-1.5 text-xs">
                    <span className="font-semibold tracking-wider text-gold uppercase">Notas internas privadas</span>
                    <textarea
                      rows={4}
                      value={form.privateNote}
                      onChange={(e) => setForm({ ...form, privateNote: e.target.value })}
                      placeholder="Precio mínimo aceptado, historial de visitas, contacto del abogado..."
                      className="rounded-lg border border-white/15 bg-navy-950 p-3 text-sm text-white"
                    />
                  </label>

                  {saveMessage && (
                    <p role="status" className="flex items-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-950/60 px-3 py-2 text-xs text-emerald-200">
                      <Check className="h-4 w-4" /> {saveMessage}
                    </p>
                  )}
                  {saveError && (
                    <p role="alert" className="rounded-lg border border-red-400/40 bg-red-950/60 px-3 py-2 text-xs text-red-200">
                      {saveError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={loading}
                      className="btn-tactile min-h-[46px] flex-1 cursor-pointer rounded-lg bg-gold px-5 text-sm font-bold text-navy-950 hover:bg-gold-hover disabled:opacity-60"
                    >
                      {loading ? 'Guardando...' : 'Guardar cambios'}
                    </button>
                    <a
                      href="/privado"
                      className="inline-flex min-h-[46px] items-center rounded-lg border border-white/20 px-4 text-xs font-semibold text-white/90 hover:border-gold hover:text-gold"
                    >
                      Panel completo
                    </a>
                  </div>

                  <div className="border-t border-white/10 pt-4">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-white/60 hover:text-gold"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Bloquear sesión privada
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
