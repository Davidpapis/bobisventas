import type { APIRoute } from 'astro';
import QRCode from 'qrcode';
import {
  MFA_PENDING_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  createSessionToken,
  decryptMfaPending,
  encryptMfaPending,
  getSessionUser,
  getStorageMode,
} from '../../../lib/owners-store';
import { getSupabaseServerConfig } from '../../../lib/properties-store';

export const prerender = false;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

interface SupabaseFactor {
  id: string;
  factor_type?: string;
  status?: string;
}

export const GET: APIRoute = async ({ cookies }) => {
  const token = cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = getSessionUser(token);
  return json({
    authenticated: Boolean(session),
    userEmail: session?.email || '',
    storageMode: getStorageMode(),
  });
};

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const sb = getSupabaseServerConfig();
    if (!sb) {
      return json({ ok: false, error: 'Supabase Auth no está configurado en el servidor.' }, 500);
    }

    const body = (await request.json()) as {
      action?: 'login' | 'verify_mfa';
      email?: string;
      password?: string;
      code?: string;
    };

    if (body.action === 'verify_mfa') {
      const code = String(body.code || '')
        .replace(/\s+/g, '')
        .trim();
      if (!/^\d{6}$/.test(code)) {
        return json({ ok: false, error: 'Introduce el código de 6 dígitos de tu app o Contraseñas de Apple.' }, 400);
      }

      const pending = decryptMfaPending(cookies.get(MFA_PENDING_COOKIE_NAME)?.value);
      if (!pending) {
        cookies.delete(MFA_PENDING_COOKIE_NAME, { path: '/' });
        return json(
          { ok: false, error: 'La verificación ha caducado (máx. 5 min). Inicia sesión de nuevo.' },
          401
        );
      }

      const verifyRes = await fetch(
        `${sb.url}/auth/v1/factors/${encodeURIComponent(pending.factorId)}/verify`,
        {
          method: 'POST',
          headers: {
            apikey: sb.serviceKey,
            Authorization: `Bearer ${pending.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            challenge_id: pending.challengeId,
            code,
          }),
        }
      );

      if (!verifyRes.ok) {
        const errBody = (await verifyRes.json().catch(() => ({}))) as {
          msg?: string;
          error_description?: string;
          message?: string;
        };
        const msg = errBody.msg || errBody.error_description || errBody.message || '';
        if (verifyRes.status === 429) {
          return json({ ok: false, error: 'Demasiados intentos. Espera unos minutos antes de reintentar.' }, 429);
        }
        return json(
          { ok: false, error: msg.includes('expired') ? 'El código ha caducado. Vuelve a iniciar sesión.' : 'Código 2FA incorrecto.' },
          401
        );
      }

      cookies.delete(MFA_PENDING_COOKIE_NAME, { path: '/' });
      const token = createSessionToken(pending.email);
      // Cookie de sesión (sin maxAge): se cierra automáticamente al cerrar el navegador
      cookies.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: import.meta.env.PROD,
        path: '/',
      });

      return json({
        ok: true,
        authenticated: true,
        userEmail: pending.email,
        storageMode: getStorageMode(),
      });
    }

    // Paso 1: Login con Email + Contraseña contra Supabase Auth
    const email = String(body.email || '').trim().toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    if (!email || !email.includes('@') || !password) {
      return json({ ok: false, error: 'Introduce tu correo electrónico y contraseña.' }, 400);
    }

    const tokenRes = await fetch(`${sb.url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: sb.serviceKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });

    if (!tokenRes.ok) {
      if (tokenRes.status === 429) {
        return json({ ok: false, error: 'Demasiados intentos fallidos. Espera unos minutos.' }, 429);
      }
      return json({ ok: false, error: 'Email o contraseña incorrectos.' }, 401);
    }

    const authJson = (await tokenRes.json()) as {
      access_token?: string;
      user?: { email?: string; factors?: SupabaseFactor[] };
    };
    const accessToken = authJson.access_token || '';
    if (!accessToken) {
      return json({ ok: false, error: 'No se pudo obtener la sesión de Supabase Auth.' }, 401);
    }

    const userRes = await fetch(`${sb.url}/auth/v1/user`, {
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    const userJson = (userRes.ok ? await userRes.json() : authJson.user || {}) as {
      email?: string;
      factors?: SupabaseFactor[];
    };

    const userEmail = (userJson.email || email).trim().toLowerCase();
    const factors = Array.isArray(userJson.factors) ? userJson.factors : [];
    const verifiedTotp = factors.find((f) => f.factor_type === 'totp' && f.status === 'verified');

    if (verifiedTotp) {
      const challengeRes = await fetch(
        `${sb.url}/auth/v1/factors/${encodeURIComponent(verifiedTotp.id)}/challenge`,
        {
          method: 'POST',
          headers: {
            apikey: sb.serviceKey,
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({}),
        }
      );

      if (!challengeRes.ok) {
        return json({ ok: false, error: 'No se pudo iniciar la verificación 2FA.' }, 500);
      }

      const challengeData = (await challengeRes.json()) as { id?: string };
      if (!challengeData.id) {
        return json({ ok: false, error: 'Respuesta inválida al crear reto 2FA.' }, 500);
      }

      const encrypted = encryptMfaPending({
        accessToken,
        email: userEmail,
        factorId: verifiedTotp.id,
        challengeId: challengeData.id,
        mode: 'verify',
        exp: Date.now() + 1000 * 60 * 5,
      });

      cookies.set(MFA_PENDING_COOKIE_NAME, encrypted, {
        httpOnly: true,
        sameSite: 'lax',
        secure: import.meta.env.PROD,
        path: '/',
        maxAge: 300,
      });

      return json({
        ok: true,
        step: 'mfa_verify',
        email: userEmail,
      });
    }

    // Primera vez: limpiar factores TOTP sin verificar anteriores y crear QR nuevo
    for (const stale of factors.filter((f) => f.factor_type === 'totp' && f.status !== 'verified')) {
      await fetch(`${sb.url}/auth/v1/factors/${encodeURIComponent(stale.id)}`, {
        method: 'DELETE',
        headers: {
          apikey: sb.serviceKey,
          Authorization: `Bearer ${accessToken}`,
        },
      });
    }

    const enrollRes = await fetch(`${sb.url}/auth/v1/factors`, {
      method: 'POST',
      headers: {
        apikey: sb.serviceKey,
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        factor_type: 'totp',
        issuer: 'Inmobiliaria F. Bobis',
        friendly_name: userEmail,
      }),
    });

    if (!enrollRes.ok) {
      const errText = await enrollRes.text();
      console.error('[Supabase MFA enroll error]', enrollRes.status, errText);
      return json({ ok: false, error: 'No se pudo generar el QR de verificación 2FA.' }, 500);
    }

    const enrollData = (await enrollRes.json()) as {
      id?: string;
      totp?: { qr_code?: string; secret?: string; uri?: string };
    };
    if (!enrollData.id || (!enrollData.totp?.uri && !enrollData.totp?.secret)) {
      return json({ ok: false, error: 'Supabase no devolvió el código QR 2FA.' }, 500);
    }

    const otpauthUri =
      enrollData.totp.uri ||
      `otpauth://totp/Inmobiliaria%20F.%20Bobis:${encodeURIComponent(userEmail)}?secret=${encodeURIComponent(
        enrollData.totp.secret || ''
      )}&issuer=Inmobiliaria%20F.%20Bobis`;

    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUri, {
      width: 240,
      margin: 2,
      color: { dark: '#1d1b19', light: '#ffffff' },
    });

    const challengeRes = await fetch(
      `${sb.url}/auth/v1/factors/${encodeURIComponent(enrollData.id)}/challenge`,
      {
        method: 'POST',
        headers: {
          apikey: sb.serviceKey,
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      }
    );

    if (!challengeRes.ok) {
      return json({ ok: false, error: 'No se pudo crear el reto de activación 2FA.' }, 500);
    }

    const challengeData = (await challengeRes.json()) as { id?: string };
    if (!challengeData.id) {
      return json({ ok: false, error: 'Reto de activación 2FA inválido.' }, 500);
    }

    const encrypted = encryptMfaPending({
      accessToken,
      email: userEmail,
      factorId: enrollData.id,
      challengeId: challengeData.id,
      mode: 'enroll',
      exp: Date.now() + 1000 * 60 * 5,
    });

    cookies.set(MFA_PENDING_COOKIE_NAME, encrypted, {
      httpOnly: true,
      sameSite: 'lax',
      secure: import.meta.env.PROD,
      path: '/',
      maxAge: 300,
    });

    return json({
      ok: true,
      step: 'mfa_enroll',
      email: userEmail,
      qrCode: qrCodeDataUrl,
      secret: enrollData.totp.secret || '',
    });
  } catch {
    return json({ ok: false, error: 'Solicitud inválida' }, 400);
  }
};

export const DELETE: APIRoute = async ({ cookies }) => {
  cookies.delete(SESSION_COOKIE_NAME, { path: '/' });
  cookies.delete(MFA_PENDING_COOKIE_NAME, { path: '/' });
  return json({ ok: true });
};
