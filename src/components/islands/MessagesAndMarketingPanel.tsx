import { useEffect, useMemo, useState, type SyntheticEvent } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  Check,
  Download,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

export interface ContactLeadRow {
  id: string;
  source: 'contact' | 'sell_valuation' | 'rental_inquiry' | 'property_inquiry';
  lang: 'es' | 'en';
  name: string;
  email: string;
  phone: string;
  property_ref: string;
  property_title: string;
  zone: string;
  message: string;
  email_sent: boolean;
  auto_reply_sent: boolean;
  marketing_consent?: boolean;
  marketing_consent_at?: string | null;
  status: 'new' | 'contacted' | 'archived';
  created_at: string;
}

export interface MarketingContactRow {
  id: string;
  email: string;
  email_normalized?: string;
  name: string;
  phone: string;
  lang: 'es' | 'en';
  segment: 'buyer' | 'seller' | 'rental' | 'investor' | 'other';
  zone: string;
  notes: string;
  marketing_consent: boolean;
  marketing_consent_at?: string | null;
  status: 'subscribed' | 'unsubscribed';
  source_lead_id?: string | null;
  resend_contact_id?: string;
  created_at: string;
  updated_at?: string;
}

interface Props {
  activeView: 'messages' | 'marketing';
  onCountsChange?: (counts: { unreadLeads: number; totalLeads: number; subscribedContacts: number }) => void;
}

const SOURCE_LABELS: Record<ContactLeadRow['source'], string> = {
  contact: 'Contacto / Ventas',
  property_inquiry: 'Consulta Propiedad',
  sell_valuation: 'Captación / Valoración',
  rental_inquiry: 'Alquileres',
};

const SEGMENT_LABELS: Record<MarketingContactRow['segment'], string> = {
  buyer: 'Comprador',
  seller: 'Propietario',
  rental: 'Alquiler',
  investor: 'Inversor',
  other: 'Otro',
};

function mapLeadSourceToSegment(source: ContactLeadRow['source']): MarketingContactRow['segment'] {
  if (source === 'sell_valuation') return 'seller';
  if (source === 'rental_inquiry') return 'rental';
  return 'buyer';
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-ES', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function cleanPhoneHref(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

function cleanWhatsAppDigits(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

function escapeCsvCell(value: string): string {
  const safe = String(value ?? '').replace(/"/g, '""');
  return `"${safe}"`;
}

export default function MessagesAndMarketingPanel({ activeView, onCountsChange }: Props) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  // Estado de Mensajes (contact_leads)
  const [leads, setLeads] = useState<ContactLeadRow[]>([]);
  const [savedLeadIds, setSavedLeadIds] = useState<string[]>([]);
  const [savedEmails, setSavedEmails] = useState<string[]>([]);
  const [leadQuery, setLeadQuery] = useState('');
  const [leadStatusFilter, setLeadStatusFilter] = useState<'all' | 'new' | 'contacted' | 'archived'>('all');
  const [leadSourceFilter, setLeadSourceFilter] = useState<'all' | ContactLeadRow['source']>('all');
  const [busyLeadId, setBusyLeadId] = useState<string | null>(null);

  // Estado de Marketing (marketing_contacts)
  const [contacts, setContacts] = useState<MarketingContactRow[]>([]);
  const [marketingTableReady, setMarketingTableReady] = useState(true);
  const [resendAudienceConfigured, setResendAudienceConfigured] = useState(false);
  const [contactQuery, setContactQuery] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<'all' | MarketingContactRow['segment']>('all');
  const [langFilter, setLangFilter] = useState<'all' | 'es' | 'en'>('all');
  const [onlyConsentedSubscribed, setOnlyConsentedSubscribed] = useState(false);
  const [busyContactId, setBusyContactId] = useState<string | null>(null);
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [editSegment, setEditSegment] = useState<MarketingContactRow['segment']>('buyer');
  const [editZone, setEditZone] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Alta manual de contacto
  const [showAddContact, setShowAddContact] = useState(false);
  const [addingContact, setAddingContact] = useState(false);
  const [newContact, setNewContact] = useState({
    name: '',
    email: '',
    phone: '',
    lang: 'es' as 'es' | 'en',
    segment: 'buyer' as MarketingContactRow['segment'],
    zone: '',
    notes: '',
    marketingConsent: true,
  });

  async function loadAll(silent = false) {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    setErrorMsg('');

    try {
      const [leadsRes, contactsRes] = await Promise.all([
        fetch('/api/admin/leads'),
        fetch('/api/admin/marketing-contacts'),
      ]);

      const leadsData = (await leadsRes.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        leads?: ContactLeadRow[];
        marketingTableReady?: boolean;
        savedLeadIds?: string[];
        savedEmails?: string[];
      };

      const contactsData = (await contactsRes.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        tableReady?: boolean;
        contacts?: MarketingContactRow[];
        resendAudienceConfigured?: boolean;
      };

      if (!leadsRes.ok || !leadsData.ok) {
        setErrorMsg(leadsData.error || 'No se pudieron cargar los mensajes.');
      } else {
        const nextLeads = leadsData.leads || [];
        setLeads(nextLeads);
        setSavedLeadIds(leadsData.savedLeadIds || []);
        setSavedEmails(leadsData.savedEmails || []);
      }

      if (!contactsRes.ok || !contactsData.ok) {
        setErrorMsg((prev) => prev || contactsData.error || 'No se pudieron cargar los contactos.');
      } else {
        setMarketingTableReady(Boolean(contactsData.tableReady ?? leadsData.marketingTableReady));
        setContacts(contactsData.contacts || []);
        setResendAudienceConfigured(Boolean(contactsData.resendAudienceConfigured));
      }
    } catch {
      setErrorMsg('Error de conexión al cargar mensajes y contactos.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadAll(false);
  }, []);

  useEffect(() => {
    if (!onCountsChange) return;
    const unreadLeads = leads.filter((l) => l.status === 'new').length;
    const subscribedContacts = contacts.filter((c) => c.status === 'subscribed').length;
    onCountsChange({
      unreadLeads,
      totalLeads: leads.length,
      subscribedContacts,
    });
  }, [leads, contacts, onCountsChange]);

  const savedLeadIdSet = useMemo(() => new Set(savedLeadIds), [savedLeadIds]);
  const savedEmailSet = useMemo(() => new Set(savedEmails.map((e) => e.toLowerCase().trim())), [savedEmails]);

  const filteredLeads = useMemo(() => {
    const q = leadQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      if (leadStatusFilter !== 'all' && lead.status !== leadStatusFilter) return false;
      if (leadSourceFilter !== 'all' && lead.source !== leadSourceFilter) return false;
      if (!q) return true;
      return (
        lead.name.toLowerCase().includes(q) ||
        lead.email.toLowerCase().includes(q) ||
        lead.phone.toLowerCase().includes(q) ||
        lead.property_ref.toLowerCase().includes(q) ||
        lead.zone.toLowerCase().includes(q) ||
        lead.message.toLowerCase().includes(q)
      );
    });
  }, [leads, leadQuery, leadStatusFilter, leadSourceFilter]);

  const filteredContacts = useMemo(() => {
    const q = contactQuery.trim().toLowerCase();
    return contacts.filter((c) => {
      if (segmentFilter !== 'all' && c.segment !== segmentFilter) return false;
      if (langFilter !== 'all' && c.lang !== langFilter) return false;
      if (onlyConsentedSubscribed && (!c.marketing_consent || c.status !== 'subscribed')) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.zone.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q)
      );
    });
  }, [contacts, contactQuery, segmentFilter, langFilter, onlyConsentedSubscribed]);

  async function handleUpdateLeadStatus(leadId: string, status: ContactLeadRow['status']) {
    setBusyLeadId(leadId);
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      const res = await fetch('/api/admin/leads', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: leadId, status }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'No se pudo actualizar el estado del mensaje.');
        return;
      }
      setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, status } : l)));
    } finally {
      setBusyLeadId(null);
    }
  }

  async function handleDeleteLead(lead: ContactLeadRow) {
    const ok = window.confirm(`¿Eliminar el mensaje de "${lead.name}" (${lead.email})?\n\nSi ya lo guardaste en Contactos/Marketing, ese contacto se mantendrá intacto.`);
    if (!ok) return;

    setBusyLeadId(lead.id);
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      const res = await fetch(`/api/admin/leads?id=${encodeURIComponent(lead.id)}`, {
        method: 'DELETE',
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'No se pudo borrar el mensaje.');
        return;
      }
      setLeads((prev) => prev.filter((l) => l.id !== lead.id));
      setFeedbackMsg(`Mensaje de ${lead.name} eliminado.`);
    } finally {
      setBusyLeadId(null);
    }
  }

  async function handlePromoteLeadToMarketing(lead: ContactLeadRow) {
    if (!lead.email || !lead.email.includes('@')) {
      setErrorMsg('Este mensaje no tiene un correo electrónico válido para guardar en Marketing.');
      return;
    }

    setBusyLeadId(lead.id);
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      const res = await fetch('/api/admin/marketing-contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: lead.name,
          email: lead.email,
          phone: lead.phone,
          lang: lead.lang,
          segment: mapLeadSourceToSegment(lead.source),
          zone: lead.zone || lead.property_ref || '',
          notes: lead.property_title
            ? `Interesado en: ${lead.property_title}`
            : lead.property_ref
              ? `Ref: ${lead.property_ref}`
              : '',
          marketingConsent: Boolean(lead.marketing_consent),
          status: 'subscribed',
          sourceLeadId: lead.id,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        contact?: MarketingContactRow;
        resendSynced?: boolean;
        warning?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'No se pudo guardar en Contactos / Marketing.');
        return;
      }

      if (data.contact) {
        const saved = data.contact;
        setContacts((prev) => {
          const exists = prev.some((c) => c.id === saved.id);
          return exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev];
        });
      }
      setSavedLeadIds((prev) => (prev.includes(lead.id) ? prev : [...prev, lead.id]));
      const normalized = lead.email.toLowerCase().trim();
      setSavedEmails((prev) => (prev.includes(normalized) ? prev : [...prev, normalized]));

      const suffix = data.resendSynced
        ? ' y sincronizado con Resend.'
        : data.warning
          ? ` (${data.warning})`
          : '.';
      setFeedbackMsg(`"${lead.name}" guardado en Contactos / Marketing${suffix}`);
    } finally {
      setBusyLeadId(null);
    }
  }

  async function handleCreateContact(e: SyntheticEvent) {
    e.preventDefault();
    setAddingContact(true);
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      const res = await fetch('/api/admin/marketing-contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newContact.name,
          email: newContact.email,
          phone: newContact.phone,
          lang: newContact.lang,
          segment: newContact.segment,
          zone: newContact.zone,
          notes: newContact.notes,
          marketingConsent: newContact.marketingConsent,
          status: 'subscribed',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        contact?: MarketingContactRow;
        resendSynced?: boolean;
        warning?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'No se pudo crear el contacto.');
        return;
      }

      if (data.contact) {
        const saved = data.contact;
        setContacts((prev) => {
          const exists = prev.some((c) => c.id === saved.id);
          return exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev];
        });
      }
      setNewContact({
        name: '',
        email: '',
        phone: '',
        lang: 'es',
        segment: 'buyer',
        zone: '',
        notes: '',
        marketingConsent: true,
      });
      setShowAddContact(false);
      setFeedbackMsg(
        `Contacto "${data.contact?.name || newContact.name}" guardado${data.resendSynced ? ' y sincronizado con Resend' : ''}.${
          data.warning ? ` (${data.warning})` : ''
        }`
      );
    } finally {
      setAddingContact(false);
    }
  }

  async function handlePatchContact(
    id: string,
    patch: {
      segment?: MarketingContactRow['segment'];
      zone?: string;
      notes?: string;
      status?: 'subscribed' | 'unsubscribed';
      marketingConsent?: boolean;
    }
  ) {
    setBusyContactId(id);
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      const res = await fetch('/api/admin/marketing-contacts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...patch }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        contact?: MarketingContactRow;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'No se pudo actualizar el contacto.');
        return;
      }
      if (data.contact) {
        setContacts((prev) => prev.map((c) => (c.id === id ? data.contact! : c)));
      }
      setEditingContactId(null);
      setFeedbackMsg('Contacto actualizado.');
    } finally {
      setBusyContactId(null);
    }
  }

  async function handleDeleteContact(contact: MarketingContactRow) {
    const ok = window.confirm(`¿Eliminar definitivamente a "${contact.name}" (${contact.email}) de la agenda de Marketing?`);
    if (!ok) return;

    setBusyContactId(contact.id);
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      const res = await fetch(`/api/admin/marketing-contacts?id=${encodeURIComponent(contact.id)}`, {
        method: 'DELETE',
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'No se pudo eliminar el contacto.');
        return;
      }
      setContacts((prev) => prev.filter((c) => c.id !== contact.id));
      setFeedbackMsg(`Contacto "${contact.name}" eliminado.`);
    } finally {
      setBusyContactId(null);
    }
  }

  function handleExportCsv() {
    if (filteredContacts.length === 0) {
      setErrorMsg('No hay contactos visibles para exportar con los filtros actuales.');
      return;
    }
    const headers = [
      'Nombre',
      'Email',
      'Telefono',
      'Idioma',
      'Segmento',
      'Zona',
      'Permiso_RGPD',
      'Estado',
      'Notas',
      'Fecha_Alta',
    ];
    const rows = filteredContacts.map((c) =>
      [
        c.name,
        c.email,
        c.phone,
        c.lang.toUpperCase(),
        SEGMENT_LABELS[c.segment],
        c.zone,
        c.marketing_consent ? 'SI' : 'NO',
        c.status === 'subscribed' ? 'Suscrito' : 'Baja',
        c.notes,
        c.created_at,
      ]
        .map(escapeCsvCell)
        .join(',')
    );

    const csvContent = `\uFEFF${headers.map(escapeCsvCell).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateTag = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `bobis-contactos-marketing-${dateTag}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setFeedbackMsg(`CSV descargado con ${filteredContacts.length} contactos.`);
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-ivory-200 bg-surface p-8 text-center text-sm text-ink-soft">
        Cargando {activeView === 'messages' ? 'mensajes recibidos' : 'agenda de contactos'}...
      </div>
    );
  }

  const marketingTotal = contacts.length;
  const marketingConsentedSubscribed = contacts.filter((c) => c.marketing_consent && c.status === 'subscribed').length;
  const marketingUnsubscribed = contacts.filter((c) => c.status === 'unsubscribed').length;

  return (
    <div className="space-y-5">
      {errorMsg && (
        <p role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" /> {errorMsg}
          </span>
          <button type="button" onClick={() => setErrorMsg('')} className="cursor-pointer text-red-700 hover:opacity-70">
            <X className="h-4 w-4" />
          </button>
        </p>
      )}

      {feedbackMsg && (
        <p role="status" className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <span className="inline-flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" /> {feedbackMsg}
          </span>
          <button type="button" onClick={() => setFeedbackMsg('')} className="cursor-pointer text-emerald-800 hover:opacity-70">
            <X className="h-4 w-4" />
          </button>
        </p>
      )}

      {activeView === 'messages' ? (
        <>
          {/* Filtros de Mensajes */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ivory-200 bg-surface p-4">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                value={leadQuery}
                onChange={(e) => setLeadQuery(e.target.value)}
                placeholder="Buscar por nombre, email, teléfono, referencia o mensaje..."
                className="min-h-[42px] w-full rounded-xl border border-ivory-300 bg-ivory-50 pr-3 pl-9 text-sm text-ink"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: `Todos (${leads.length})` },
                  { id: 'new', label: `Nuevos (${leads.filter((l) => l.status === 'new').length})` },
                  { id: 'contacted', label: 'Contactados' },
                  { id: 'archived', label: 'Archivados' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLeadStatusFilter(item.id)}
                  className={`min-h-[38px] cursor-pointer rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    leadStatusFilter === item.id
                      ? 'border-navy-900 bg-navy-900 text-gold-light'
                      : 'border-ivory-300 bg-ivory-50 text-ink hover:border-gold'
                  }`}
                >
                  {item.label}
                </button>
              ))}

              <select
                aria-label="Filtrar por departamento"
                value={leadSourceFilter}
                onChange={(e) => setLeadSourceFilter(e.target.value as typeof leadSourceFilter)}
                className="min-h-[38px] rounded-xl border border-ivory-300 bg-ivory-50 px-3 text-xs font-semibold text-navy-900"
              >
                <option value="all">Todos los formularios</option>
                <option value="contact">Contacto / Ventas</option>
                <option value="property_inquiry">Consulta Propiedad</option>
                <option value="sell_valuation">Captación / Valoración</option>
                <option value="rental_inquiry">Alquileres</option>
              </select>

              <button
                type="button"
                onClick={() => void loadAll(true)}
                disabled={refreshing}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-ivory-300 bg-surface px-3 text-xs font-semibold text-navy-900 hover:border-gold disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Actualizar
              </button>
            </div>
          </div>

          {!marketingTableReady && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <strong>Nota de base de datos:</strong> Para activar el guardado en <em>Contactos / Marketing</em> y el consentimiento RGPD, ejecuta una vez en Supabase SQL Editor el archivo{' '}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">supabase/migrations/005_marketing_contacts_and_consent.sql</code>.
            </div>
          )}

          {/* Lista de Mensajes */}
          {filteredLeads.length === 0 ? (
            <div className="rounded-2xl border border-ivory-200 bg-surface p-10 text-center">
              <MessageSquare className="mx-auto h-8 w-8 text-ink-muted" />
              <p className="mt-2 font-display text-lg font-semibold text-navy-900">No hay mensajes que coincidan</p>
              <p className="mt-1 text-xs text-ink-soft">
                Cuando un visitante envíe cualquiera de los formularios de la web, aparecerá aquí al instante.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLeads.map((lead) => {
                const alreadyInMarketing =
                  savedLeadIdSet.has(lead.id) || savedEmailSet.has((lead.email || '').toLowerCase().trim());
                const waDigits = cleanWhatsAppDigits(lead.phone);
                const isBusy = busyLeadId === lead.id;

                return (
                  <article
                    key={lead.id}
                    className={`rounded-2xl border p-4 transition-colors ${
                      lead.status === 'new'
                        ? 'border-gold/70 bg-surface shadow-xs'
                        : 'border-ivory-200 bg-surface/90'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-base font-bold text-navy-900">{lead.name}</h3>
                          <span className="rounded-md bg-navy-900 px-2 py-0.5 text-[10px] font-bold tracking-wider text-gold-light uppercase">
                            {SOURCE_LABELS[lead.source]}
                          </span>
                          <span className="rounded border border-ivory-300 bg-ivory-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-navy-900 uppercase">
                            {lead.lang}
                          </span>
                          {lead.marketing_consent ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              <ShieldCheck className="h-3 w-3" /> RGPD Marketing OK
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                              Sin permiso marketing
                            </span>
                          )}
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              lead.email_sent
                                ? 'bg-sky-50 text-sky-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {lead.email_sent ? 'Email enviado' : 'Solo guardado en panel'}
                          </span>
                        </div>
                        <p className="text-xs text-ink-muted">{formatDateTime(lead.created_at)}</p>
                      </div>

                      {/* Estado y acciones */}
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Estado de ${lead.name}`}
                          disabled={isBusy}
                          value={lead.status}
                          onChange={(e) => void handleUpdateLeadStatus(lead.id, e.target.value as ContactLeadRow['status'])}
                          className="min-h-[36px] rounded-lg border border-ivory-300 bg-ivory-50 px-2.5 text-xs font-semibold text-navy-900"
                        >
                          <option value="new">Nuevo</option>
                          <option value="contacted">Contactado</option>
                          <option value="archived">Archivado</option>
                        </select>

                        {alreadyInMarketing ? (
                          <span className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800">
                            <BookmarkCheck className="h-3.5 w-3.5" /> En Marketing
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy || !marketingTableReady}
                            onClick={() => void handlePromoteLeadToMarketing(lead)}
                            title={
                              marketingTableReady
                                ? 'Guardar este contacto en tu lista de email marketing'
                                : 'Ejecuta la migración 005 primero'
                            }
                            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg bg-navy-900 px-3 text-xs font-semibold text-gold-light hover:bg-navy-950 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <UserPlus className="h-3.5 w-3.5" /> Guardar en Marketing
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteLead(lead)}
                          title="Eliminar mensaje"
                          className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Borrar
                        </button>
                      </div>
                    </div>

                    {/* Datos de contacto rápido */}
                    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
                      {lead.email && (
                        <a
                          href={`mailto:${lead.email}`}
                          className="inline-flex items-center gap-1.5 font-medium text-navy-900 underline decoration-gold/60 hover:text-bronze"
                        >
                          <Mail className="h-3.5 w-3.5 text-bronze" /> {lead.email}
                        </a>
                      )}
                      {lead.phone && (
                        <a
                          href={`tel:${cleanPhoneHref(lead.phone)}`}
                          className="inline-flex items-center gap-1.5 font-semibold text-navy-900 hover:text-bronze"
                        >
                          <Phone className="h-3.5 w-3.5 text-bronze" /> {lead.phone}
                        </a>
                      )}
                      {waDigits.length >= 9 && (
                        <a
                          href={`https://wa.me/${waDigits}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          WhatsApp
                        </a>
                      )}
                      {lead.property_ref && (
                        <span className="rounded bg-ivory-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-navy-900">
                          Ref/Dir: {lead.property_ref}
                        </span>
                      )}
                      {lead.zone && (
                        <span className="text-ink-soft">Zona/Tipo: {lead.zone}</span>
                      )}
                    </div>

                    {lead.message && (
                      <div className="mt-3 rounded-xl border border-ivory-200 bg-ivory-50 px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line text-ink">
                        {lead.message}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          {/* Vista CONTACTOS / MARKETING */}
          {!marketingTableReady && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
              <p className="font-display text-base font-bold">Falta aplicar la migración de Marketing en Supabase</p>
              <p className="mt-1 text-xs leading-relaxed">
                Para guardar contactos buenos y exportarlos para campañas, abre el <strong>SQL Editor</strong> de tu proyecto en Supabase y ejecuta el contenido de{' '}
                <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">supabase/migrations/005_marketing_contacts_and_consent.sql</code>.
              </p>
            </div>
          )}

          {/* KPIs */}
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-ivory-200 bg-surface p-3.5">
              <p className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">Total contactos</p>
              <p className="mt-1 font-display text-2xl font-bold text-navy-900 tabular-nums">{marketingTotal}</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
              <p className="text-[11px] font-semibold tracking-wider text-emerald-800 uppercase">Suscritos RGPD OK</p>
              <p className="mt-1 font-display text-2xl font-bold text-emerald-900 tabular-nums">
                {marketingConsentedSubscribed}
              </p>
            </div>
            <div className="rounded-xl border border-ivory-200 bg-surface p-3.5">
              <p className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">Dados de baja</p>
              <p className="mt-1 font-display text-2xl font-bold text-navy-900 tabular-nums">{marketingUnsubscribed}</p>
            </div>
            <div className="rounded-xl border border-ivory-200 bg-surface p-3.5">
              <p className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">Resend Audiences</p>
              <p className="mt-1 text-xs font-semibold text-navy-900">
                {resendAudienceConfigured ? 'Sincronización automática activa' : 'Exportación CSV lista (opcional: RESEND_AUDIENCE_ID)'}
              </p>
            </div>
          </div>

          {/* Barra de herramientas y filtros */}
          <div className="space-y-3 rounded-2xl border border-ivory-200 bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative min-w-[230px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <input
                  type="search"
                  value={contactQuery}
                  onChange={(e) => setContactQuery(e.target.value)}
                  placeholder="Buscar por nombre, email, teléfono, zona o notas..."
                  className="min-h-[42px] w-full rounded-xl border border-ivory-300 bg-ivory-50 pr-3 pl-9 text-sm text-ink"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!marketingTableReady}
                  onClick={() => setShowAddContact((v) => !v)}
                  className="btn-tactile btn-brand-gold inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" /> Añadir contacto
                </button>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-navy-900 bg-navy-900 px-4 text-xs font-semibold text-gold-light hover:bg-navy-950"
                >
                  <Download className="h-4 w-4" /> Exportar CSV ({filteredContacts.length})
                </button>

                <button
                  type="button"
                  onClick={() => void loadAll(true)}
                  disabled={refreshing}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-ivory-300 bg-surface px-3 text-xs font-semibold text-navy-900 hover:border-gold disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <select
                aria-label="Filtrar por segmento"
                value={segmentFilter}
                onChange={(e) => setSegmentFilter(e.target.value as typeof segmentFilter)}
                className="min-h-[36px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 font-semibold text-navy-900"
              >
                <option value="all">Todos los segmentos</option>
                <option value="buyer">Compradores</option>
                <option value="seller">Propietarios</option>
                <option value="rental">Alquileres</option>
                <option value="investor">Inversores</option>
                <option value="other">Otros</option>
              </select>

              <select
                aria-label="Filtrar por idioma"
                value={langFilter}
                onChange={(e) => setLangFilter(e.target.value as typeof langFilter)}
                className="min-h-[36px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 font-semibold text-navy-900"
              >
                <option value="all">Todos los idiomas</option>
                <option value="es">Español (ES)</option>
                <option value="en">Inglés (EN)</option>
              </select>

              <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-navy-900">
                <input
                  type="checkbox"
                  checked={onlyConsentedSubscribed}
                  onChange={(e) => setOnlyConsentedSubscribed(e.target.checked)}
                  className="h-4 w-4 accent-navy-900"
                />
                Solo listos para campaña (RGPD OK + Suscrito)
              </label>
            </div>
          </div>

          {/* Formulario inline para añadir contacto */}
          {showAddContact && (
            <form onSubmit={handleCreateContact} className="space-y-4 rounded-2xl border border-gold/50 bg-surface p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-navy-900">Nuevo contacto para Marketing</h3>
                <button
                  type="button"
                  onClick={() => setShowAddContact(false)}
                  className="cursor-pointer text-ink-muted hover:text-navy-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  required
                  placeholder="Nombre completo *"
                  value={newContact.name}
                  onChange={(e) => setNewContact((p) => ({ ...p, name: e.target.value }))}
                  className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm"
                />
                <input
                  required
                  type="email"
                  placeholder="Correo electrónico *"
                  value={newContact.email}
                  onChange={(e) => setNewContact((p) => ({ ...p, email: e.target.value }))}
                  className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm"
                />
                <input
                  placeholder="Teléfono / WhatsApp"
                  value={newContact.phone}
                  onChange={(e) => setNewContact((p) => ({ ...p, phone: e.target.value }))}
                  className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <select
                  value={newContact.segment}
                  onChange={(e) =>
                    setNewContact((p) => ({ ...p, segment: e.target.value as MarketingContactRow['segment'] }))
                  }
                  className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm"
                >
                  <option value="buyer">Comprador</option>
                  <option value="seller">Propietario</option>
                  <option value="rental">Alquiler</option>
                  <option value="investor">Inversor</option>
                  <option value="other">Otro</option>
                </select>
                <select
                  value={newContact.lang}
                  onChange={(e) => setNewContact((p) => ({ ...p, lang: e.target.value as 'es' | 'en' }))}
                  className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm"
                >
                  <option value="es">Idioma: Español</option>
                  <option value="en">Idioma: Inglés</option>
                </select>
                <input
                  placeholder="Zona de interés (ej. Golden Mile)"
                  value={newContact.zone}
                  onChange={(e) => setNewContact((p) => ({ ...p, zone: e.target.value }))}
                  className="min-h-[40px] rounded-lg border border-ivory-300 bg-ivory-50 px-3 text-sm"
                />
              </div>
              <textarea
                rows={2}
                placeholder="Notas internas (presupuesto, tipología buscada...)"
                value={newContact.notes}
                onChange={(e) => setNewContact((p) => ({ ...p, notes: e.target.value }))}
                className="w-full rounded-lg border border-ivory-300 bg-ivory-50 p-3 text-sm"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-navy-900">
                  <input
                    type="checkbox"
                    checked={newContact.marketingConsent}
                    onChange={(e) => setNewContact((p) => ({ ...p, marketingConsent: e.target.checked }))}
                    className="h-4 w-4 accent-navy-900"
                  />
                  El cliente dio consentimiento expreso para recibir comunicaciones comerciales (RGPD)
                </label>
                <button
                  type="submit"
                  disabled={addingContact}
                  className="btn-tactile btn-brand-gold min-h-[40px] cursor-pointer rounded-xl px-5 text-xs font-bold disabled:opacity-60"
                >
                  {addingContact ? 'Guardando...' : 'Guardar contacto'}
                </button>
              </div>
            </form>
          )}

          {/* Lista de contactos */}
          {filteredContacts.length === 0 ? (
            <div className="rounded-2xl border border-ivory-200 bg-surface p-10 text-center">
              <Users className="mx-auto h-8 w-8 text-ink-muted" />
              <p className="mt-2 font-display text-lg font-semibold text-navy-900">Aún no hay contactos en esta vista</p>
              <p className="mt-1 text-xs text-ink-soft">
                Desde la pestaña <strong>Mensajes</strong> puedes guardar contactos buenos con 1 clic, o añadirlos manualmente aquí.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredContacts.map((c) => {
                const isBusy = busyContactId === c.id;
                const isEditing = editingContactId === c.id;
                const waDigits = cleanWhatsAppDigits(c.phone);

                return (
                  <article key={c.id} className="rounded-2xl border border-ivory-200 bg-surface p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-base font-bold text-navy-900">{c.name}</h3>
                          <span className="rounded-md bg-navy-900 px-2 py-0.5 text-[10px] font-bold text-gold-light uppercase">
                            {SEGMENT_LABELS[c.segment]}
                          </span>
                          <span className="rounded border border-ivory-300 bg-ivory-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-navy-900 uppercase">
                            {c.lang}
                          </span>
                          {c.marketing_consent ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              <ShieldCheck className="h-3 w-3" /> RGPD OK
                            </span>
                          ) : (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              Solo contacto directo (sin RGPD)
                            </span>
                          )}
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              c.status === 'subscribed'
                                ? 'bg-sky-100 text-sky-900'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {c.status === 'subscribed' ? 'Suscrito' : 'Baja'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                          <a href={`mailto:${c.email}`} className="font-medium text-navy-900 underline decoration-gold/60">
                            {c.email}
                          </a>
                          {c.phone && <span className="text-ink-soft">{c.phone}</span>}
                          {waDigits.length >= 9 && (
                            <a
                              href={`https://wa.me/${waDigits}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-emerald-700 hover:underline"
                            >
                              WhatsApp
                            </a>
                          )}
                          {c.zone && <span className="text-bronze">Zona: {c.zone}</span>}
                        </div>

                        {c.notes && !isEditing && (
                          <p className="mt-1 text-xs text-ink-soft">{c.notes}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handlePatchContact(c.id, {
                              status: c.status === 'subscribed' ? 'unsubscribed' : 'subscribed',
                            })
                          }
                          className="min-h-[34px] cursor-pointer rounded-lg border border-ivory-300 bg-ivory-50 px-2.5 text-xs font-semibold text-navy-900 hover:border-gold disabled:opacity-50"
                        >
                          {c.status === 'subscribed' ? 'Dar de baja' : 'Reactivar'}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            if (isEditing) {
                              setEditingContactId(null);
                            } else {
                              setEditingContactId(c.id);
                              setEditSegment(c.segment);
                              setEditZone(c.zone || '');
                              setEditNotes(c.notes || '');
                            }
                          }}
                          className="min-h-[34px] cursor-pointer rounded-lg border border-ivory-300 bg-surface px-2.5 text-xs font-semibold text-navy-900 hover:border-gold disabled:opacity-50"
                        >
                          {isEditing ? 'Cerrar' : 'Editar'}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteContact(c)}
                          className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Borrar
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="mt-3 grid gap-2.5 rounded-xl border border-ivory-200 bg-ivory-50 p-3 sm:grid-cols-3">
                        <select
                          value={editSegment}
                          onChange={(e) => setEditSegment(e.target.value as MarketingContactRow['segment'])}
                          className="min-h-[36px] rounded-lg border border-ivory-300 bg-white px-2.5 text-xs"
                        >
                          <option value="buyer">Comprador</option>
                          <option value="seller">Propietario</option>
                          <option value="rental">Alquiler</option>
                          <option value="investor">Inversor</option>
                          <option value="other">Otro</option>
                        </select>
                        <input
                          placeholder="Zona de interés"
                          value={editZone}
                          onChange={(e) => setEditZone(e.target.value)}
                          className="min-h-[36px] rounded-lg border border-ivory-300 bg-white px-2.5 text-xs"
                        />
                        <div className="flex items-center gap-2">
                          <input
                            placeholder="Notas internas"
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            className="min-h-[36px] flex-1 rounded-lg border border-ivory-300 bg-white px-2.5 text-xs"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handlePatchContact(c.id, {
                                segment: editSegment,
                                zone: editZone,
                                notes: editNotes,
                              })
                            }
                            className="min-h-[36px] cursor-pointer rounded-lg bg-navy-900 px-3 text-xs font-bold text-gold-light hover:bg-navy-950 disabled:opacity-50"
                          >
                            Guardar
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
