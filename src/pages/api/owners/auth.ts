import type { APIRoute } from 'astro';
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  getStorageMode,
  verifyPassword,
  verifySessionToken,
} from '../../../lib/owners-store';

export const prerender = false;

export const GET: APIRoute = async ({ cookies }) => {
  const token = cookies.get(SESSION_COOKIE_NAME)?.value;
  return new Response(
    JSON.stringify({
      authenticated: verifySessionToken(token),
      storageMode: getStorageMode(),
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    }
  );
};

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const body = (await request.json()) as { password?: string };
    const password = typeof body.password === 'string' ? body.password : '';

    if (!password || !verifyPassword(password)) {
      return new Response(JSON.stringify({ ok: false, error: 'Contraseña incorrecta' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }

    const token = createSessionToken();
    cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: import.meta.env.PROD,
      path: '/',
      maxAge: 60 * 60 * 12,
    });

    return new Response(JSON.stringify({ ok: true, storageMode: getStorageMode() }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Solicitud inválida' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};

export const DELETE: APIRoute = async ({ cookies }) => {
  cookies.delete(SESSION_COOKIE_NAME, { path: '/' });
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
};
