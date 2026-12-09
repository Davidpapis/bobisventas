import type { APIRoute } from 'astro';
import { z } from 'astro/zod';
import { getSupabaseServerConfig } from '../../lib/properties-store';

export const prerender = false;

const ContactSchema = z.object({
  source: z.enum(['contact', 'sell_valuation', 'rental_inquiry', 'property_inquiry']).default('contact'),
  lang: z.enum(['es', 'en']).default('es'),
  name: z.string().trim().min(2, 'Introduce tu nombre').max(160),
  email: z.string().trim().email('Introduce un correo válido').max(180),
  phone: z.string().trim().min(5, 'Introduce un teléfono de contacto').max(60),
  propertyRef: z.string().trim().max(60).optional().default(''),
  propertyTitle: z.string().trim().max(220).optional().default(''),
  zone: z.string().trim().max(120).optional().default(''),
  message: z.string().trim().max(4000).optional().default(''),
  marketingConsent: z.boolean().optional().default(false),
  // Campo honeypot invisible antispam (debe venir siempre vacío)
  website: z.string().max(200).optional().default(''),
});

type ContactPayload = z.infer<typeof ContactSchema>;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getDepartmentConfig(source: ContactPayload['source']) {
  const salesTo = (process.env.LEADS_SALES_EMAIL || import.meta.env.LEADS_SALES_EMAIL || 'ventas@bobismarbella.com').trim();
  const sellTo = (process.env.LEADS_SELL_EMAIL || import.meta.env.LEADS_SELL_EMAIL || 'captaciones@bobismarbella.com').trim();
  const rentalsTo = (
    process.env.LEADS_RENTALS_EMAIL ||
    import.meta.env.LEADS_RENTALS_EMAIL ||
    'alquileres@bobismarbella.com'
  ).trim();

  switch (source) {
    case 'rental_inquiry':
      return {
        to: rentalsTo,
        labelEs: 'Alquileres',
        labelEn: 'Rentals',
        subjectPrefix: 'Nueva solicitud de Alquiler',
      };
    case 'sell_valuation':
      return {
        to: sellTo,
        labelEs: 'Captaciones y Valoraciones',
        labelEn: 'Property Valuations & Listings',
        subjectPrefix: 'Nueva solicitud de Valoración / Captación',
      };
    case 'property_inquiry':
      return {
        to: salesTo,
        labelEs: 'Ventas',
        labelEn: 'Sales',
        subjectPrefix: 'Consulta de Propiedad',
      };
    default:
      return {
        to: salesTo,
        labelEs: 'Ventas y Contacto',
        labelEn: 'Sales & Inquiries',
        subjectPrefix: 'Nueva consulta de Contacto',
      };
  }
}

async function sendResendEmail(
  apiKey: string,
  payload: {
    from: string;
    to: string[];
    reply_to?: string;
    subject: string;
    html: string;
  }
): Promise<boolean> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    console.error('[Resend error]', res.status, await res.text());
    return false;
  }
  return true;
}

function getEmailLogoUrl(): string {
  return (
    process.env.EMAIL_LOGO_URL ||
    import.meta.env.EMAIL_LOGO_URL ||
    'https://cuscnoxbkksnfmceocbv.supabase.co/storage/v1/object/public/property-images/brand/logo-bobis-email.png'
  ).trim();
}

function buildAgencyHtml(data: ContactPayload, deptLabel: string): string {
  const cleanPhone = data.phone.replace(/[^\d+]/g, '');
  const waDigits = data.phone.replace(/[^\d]/g, '');
  const logoUrl = escapeHtml(getEmailLogoUrl());
  return `
  <div style="font-family:Inter,Arial,sans-serif;max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e6dfd5;border-radius:12px;overflow:hidden;color:#1d1b19;">
    <div style="background:#1d1b19;padding:20px 24px;border-bottom:3px solid #c29758;">
      <img src="${logoUrl}" alt="Inmobiliaria F. Bobis" height="52" style="display:block;margin:0 0 10px;height:52px;width:auto;border:0;" />
      <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#e3c896;font-weight:700;">Inmobiliaria F. Bobis · ${escapeHtml(deptLabel)}</p>
      <h1 style="margin:6px 0 0;font-size:20px;color:#ffffff;font-weight:600;">Nueva consulta desde la web</h1>
    </div>
    <div style="padding:24px;">
      <table style="width:100%;border-collapse:collapse;font-size:14px;">
        <tr><td style="padding:8px 0;color:#6e655c;width:150px;"><strong>Nombre:</strong></td><td style="padding:8px 0;">${escapeHtml(data.name)}</td></tr>
        <tr><td style="padding:8px 0;color:#6e655c;"><strong>Teléfono:</strong></td><td style="padding:8px 0;"><a href="tel:${escapeHtml(cleanPhone)}" style="color:#1d1b19;font-weight:600;">${escapeHtml(data.phone)}</a>${waDigits.length >= 9 ? ` · <a href="https://wa.me/${escapeHtml(waDigits)}" style="color:#0f766e;font-weight:600;">Abrir WhatsApp</a>` : ''}</td></tr>
        <tr><td style="padding:8px 0;color:#6e655c;"><strong>Email:</strong></td><td style="padding:8px 0;"><a href="mailto:${escapeHtml(data.email)}" style="color:#1d1b19;">${escapeHtml(data.email)}</a></td></tr>
        ${data.propertyRef ? `<tr><td style="padding:8px 0;color:#6e655c;"><strong>Ref. / Dirección:</strong></td><td style="padding:8px 0;font-weight:600;">${escapeHtml(data.propertyRef)}</td></tr>` : ''}
        ${data.zone ? `<tr><td style="padding:8px 0;color:#6e655c;"><strong>Zona / Tipo:</strong></td><td style="padding:8px 0;">${escapeHtml(data.zone)}</td></tr>` : ''}
        <tr><td style="padding:8px 0;color:#6e655c;"><strong>Idioma cliente:</strong></td><td style="padding:8px 0;">${data.lang === 'es' ? 'Español' : 'Inglés'}</td></tr>
        <tr><td style="padding:8px 0;color:#6e655c;"><strong>Comunicaciones comerciales:</strong></td><td style="padding:8px 0;">${data.marketingConsent ? '<span style="color:#047857;font-weight:600;">Sí (RGPD)</span>' : 'No'}</td></tr>
      </table>
      ${
        data.message
          ? `<div style="margin-top:16px;padding:16px;background:#f7f4ee;border-left:3px solid #c29758;border-radius:6px;white-space:pre-line;font-size:14px;line-height:1.55;">${escapeHtml(data.message)}</div>`
          : ''
      }
    </div>
  </div>`;
}

function buildAutoReplyHtml(data: ContactPayload, deptLabelEs: string, deptLabelEn: string): string {
  const isEs = data.lang === 'es';
  const logoUrl = escapeHtml(getEmailLogoUrl());
  const greeting = isEs ? `Hola ${escapeHtml(data.name)},` : `Hello ${escapeHtml(data.name)},`;
  const title = isEs
    ? 'Hemos recibido tu solicitud'
    : 'We have received your inquiry';
  const body1 = isEs
    ? `Gracias por contactar con <strong>Inmobiliaria F. Bobis</strong>. Nuestro equipo de <strong>${escapeHtml(deptLabelEs)}</strong> ha recibido tu mensaje y se pondrá en contacto contigo lo antes posible.`
    : `Thank you for contacting <strong>Inmobiliaria F. Bobis</strong>. Our <strong>${escapeHtml(deptLabelEn)}</strong> team has received your message and will get back to you shortly.`;
  const body2 = isEs
    ? 'Si prefieres una atención inmediata, puedes llamarnos o escribirnos directamente por WhatsApp:'
    : 'If you prefer immediate assistance, feel free to call us or message us directly on WhatsApp:';

  return `
  <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e6dfd5;border-radius:12px;overflow:hidden;color:#1d1b19;">
    <div style="background:#1d1b19;padding:24px;text-align:center;border-bottom:3px solid #c29758;">
      <img src="${logoUrl}" alt="Inmobiliaria F. Bobis" height="72" style="display:block;margin:0 auto 14px;height:72px;width:auto;border:0;" />
      <p style="margin:0;font-size:11px;letter-spacing:2.5px;text-transform:uppercase;color:#e3c896;font-weight:700;">Inmobiliaria F. Bobis · Marbella desde 1975</p>
      <h1 style="margin:8px 0 0;font-size:22px;color:#ffffff;font-weight:600;">${title}</h1>
    </div>
    <div style="padding:26px 24px;font-size:15px;line-height:1.65;">
      <p style="margin-top:0;">${greeting}</p>
      <p>${body1}</p>
      ${
        data.propertyRef
          ? `<p style="padding:12px 14px;background:#f7f4ee;border-radius:8px;font-size:13px;"><strong>${isEs ? 'Referencia / Inmueble' : 'Reference / Property'}:</strong> ${escapeHtml(data.propertyRef)}</p>`
          : ''
      }
      <p>${body2}</p>
      <div style="margin:20px 0;text-align:center;">
        <a href="https://wa.me/34690379222" style="display:inline-block;background:#c29758;color:#1d1b19;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:8px;font-size:14px;">WhatsApp +34 690 379 222</a>
      </div>
      <p style="margin-bottom:0;font-size:13px;color:#6e655c;">
        <strong>Inmobiliaria F. Bobis</strong><br/>
        Edificio Imperator, Calle Camilo José Cela, 13 · 29602 Marbella<br/>
        Tel. +34 952 775 793 · <a href="https://www.bobismarbella.com" style="color:#8f6b32;">www.bobismarbella.com</a>
      </p>
    </div>
  </div>`;
}

export const POST: APIRoute = async ({ request }) => {
  try {
    const raw = await request.json();
    const parsed = ContactSchema.safeParse(raw);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Datos del formulario no válidos.';
      return json({ ok: false, error: firstError }, 400);
    }

    const data = parsed.data;

    // Antispam honeypot: si un bot rellenó el campo oculto, devolvemos éxito silencioso sin enviar nada
    if (data.website && data.website.trim().length > 0) {
      return json({ ok: true });
    }

    const dept = getDepartmentConfig(data.source);
    const resendKey = (process.env.RESEND_API_KEY || import.meta.env.RESEND_API_KEY || '').trim();
    const fromEmail = (
      process.env.RESEND_FROM_EMAIL ||
      import.meta.env.RESEND_FROM_EMAIL ||
      'Inmobiliaria F. Bobis <onboarding@resend.dev>'
    ).trim();

    let emailSent = false;
    let autoReplySent = false;

    if (resendKey) {
      const subjectAgency = data.propertyRef
        ? `[${dept.labelEs}] ${dept.subjectPrefix} (${data.propertyRef}) — ${data.name}`
        : `[${dept.labelEs}] ${dept.subjectPrefix} — ${data.name}`;

      const subjectClient =
        data.lang === 'es'
          ? `Hemos recibido tu consulta — Inmobiliaria F. Bobis (${dept.labelEs})`
          : `We have received your inquiry — Inmobiliaria F. Bobis (${dept.labelEn})`;

      const [agencyOk, replyOk] = await Promise.all([
        sendResendEmail(resendKey, {
          from: fromEmail,
          to: [dept.to],
          reply_to: data.email,
          subject: subjectAgency,
          html: buildAgencyHtml(data, dept.labelEs),
        }),
        sendResendEmail(resendKey, {
          from: fromEmail,
          to: [data.email],
          reply_to: dept.to,
          subject: subjectClient,
          html: buildAutoReplyHtml(data, dept.labelEs, dept.labelEn),
        }),
      ]);

      emailSent = agencyOk;
      autoReplySent = replyOk;
    }

    // Guardar copia en Supabase (public.contact_leads) si está configurado
    let leadSaved = false;
    const sb = getSupabaseServerConfig();
    if (sb) {
      const baseLeadPayload = {
        source: data.source,
        lang: data.lang,
        name: data.name,
        email: data.email,
        phone: data.phone,
        property_ref: data.propertyRef,
        property_title: data.propertyTitle,
        zone: data.zone,
        message: data.message,
        email_sent: emailSent,
        auto_reply_sent: autoReplySent,
        status: 'new',
      };

      const insertLead = async (payload: Record<string, unknown>) =>
        fetch(`${sb.url}/rest/v1/contact_leads`, {
          method: 'POST',
          headers: {
            apikey: sb.serviceKey,
            Authorization: `Bearer ${sb.serviceKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });

      let sbRes = await insertLead({
        ...baseLeadPayload,
        marketing_consent: data.marketingConsent,
        marketing_consent_at: data.marketingConsent ? new Date().toISOString() : null,
      });

      if (!sbRes.ok) {
        const errText = await sbRes.text();
        if (sbRes.status === 400 && errText.includes('marketing_consent')) {
          console.warn('[Supabase contact_leads] Migración 005 pendiente; reintentando inserción sin columnas de consentimiento.');
          sbRes = await insertLead(baseLeadPayload);
          if (sbRes.ok) {
            leadSaved = true;
          } else {
            console.error('[Supabase contact_leads retry error]', sbRes.status, await sbRes.text());
          }
        } else {
          console.error('[Supabase contact_leads insert error]', sbRes.status, errText);
        }
      } else {
        leadSaved = true;
      }
    }

    if (!leadSaved && !emailSent) {
      return json(
        {
          ok: false,
          error:
            data.lang === 'es'
              ? 'No se pudo registrar ni enviar la consulta en este momento. Contáctanos por WhatsApp o teléfono.'
              : 'Could not save or send your inquiry right now. Please contact us via WhatsApp or phone.',
        },
        503
      );
    }

    return json({
      ok: true,
      department: dept.to,
      emailSent,
      autoReplySent,
      leadSaved,
    });
  } catch (err) {
    return json(
      { ok: false, error: err instanceof Error ? err.message : 'Error procesando el formulario.' },
      500
    );
  }
};
