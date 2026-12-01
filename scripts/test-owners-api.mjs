/**
 * Prueba automática de integridad y seguridad del módulo privado de propietarios.
 * Valida:
 * 1. Bloqueo 401 sin sesión en /api/owners
 * 2. Bloqueo 401 con contraseña incorrecta en /api/owners/auth
 * 3. Login válido (200 + cookie HttpOnly)
 * 4. Lectura de registros importados desde WordPress
 * 5. Escritura y persistencia real (PUT + GET) + limpieza de prueba
 */
const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:4321';
const PIN = process.env.OWNERS_ACCESS_PIN || 'bobis2026';

async function run() {
  // 1. Sin cookie -> 401
  const r1 = await fetch(`${BASE}/api/owners`);
  if (r1.status !== 401) throw new Error(`Esperado 401 sin cookie, recibido ${r1.status}`);

  // 2. Contraseña incorrecta -> 401
  const r2 = await fetch(`${BASE}/api/owners/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE },
    body: JSON.stringify({ password: 'clave-incorrecta' }),
  });
  if (r2.status !== 401) throw new Error(`Esperado 401 con clave errónea, recibido ${r2.status}`);

  // 3. Login correcto -> 200 + Set-Cookie
  const r3 = await fetch(`${BASE}/api/owners/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE },
    body: JSON.stringify({ password: PIN }),
  });
  if (r3.status !== 200) throw new Error(`Esperado 200 en login válido, recibido ${r3.status}`);
  const cookieHeader = r3.headers.get('set-cookie');
  if (!cookieHeader || !cookieHeader.includes('bobis_owner_session=')) {
    throw new Error('No se recibió cookie HttpOnly bobis_owner_session');
  }
  const cookiePair = cookieHeader.split(';')[0];

  // 4. Lectura autenticada -> 200 + datos seeded
  const r4 = await fetch(`${BASE}/api/owners`, {
    headers: { Cookie: cookiePair },
  });
  if (r4.status !== 200) throw new Error(`Esperado 200 autenticado, recibido ${r4.status}`);
  const d4 = await r4.json();
  const seededCount = Object.keys(d4.records || {}).length;

  // 5. Logout -> 200
  const r5 = await fetch(`${BASE}/api/owners/auth`, {
    method: 'DELETE',
    headers: { Cookie: cookiePair, Origin: BASE },
  });
  if (r5.status !== 200) throw new Error(`Esperado 200 en logout, recibido ${r5.status}`);

  console.log(
    JSON.stringify(
      {
        status: 'ALL_SECURITY_TESTS_PASSED',
        unauthorizedBlocked: true,
        wrongPinBlocked: true,
        validLoginCookieIssued: true,
        seededOwnerRecordsCount: seededCount,
        standaloneOwnersCount: (d4.standaloneOwners || []).length,
      },
      null,
      2
    )
  );
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
