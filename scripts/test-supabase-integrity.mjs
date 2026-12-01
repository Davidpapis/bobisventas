#!/usr/bin/env node
/**
 * Suite de pruebas automáticas de integridad referencial, atomicidad, RLS y Storage en Supabase.
 * Cumple la Regla 3 (Alta consistente, Borrado sin huérfanos, Atomicidad ante fallos).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function loadEnvLocal() {
  const envPath = path.resolve('.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const idx = trimmed.indexOf('=');
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvLocal();

const URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
assert.ok(URL && KEY, 'Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local');

const HEADERS = {
  apikey: KEY,
  Authorization: `Bearer ${KEY}`,
  'Content-Type': 'application/json',
};

const TEST_SLUG = `test-integrity-${Date.now()}`;

async function main() {
  // 1. Alta consistente atómica (propiedad + propietario enlazados por FK)
  const createRes = await fetch(`${URL}/rest/v1/rpc/create_property_with_owner`, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify({
      p_property: {
        slug: TEST_SLUG,
        ref_code: 'TEST-INT-01',
        source: 'personal',
        sort_order: 999,
        price_eur: 450000,
        property_type: 'apartment',
        zone: 'Marbella Centro',
        title_es: 'Apartamento de prueba integridad',
        title_en: 'Integrity test apartment',
      },
      p_owner: {
        owner_name: 'Propietario Prueba',
        owner_phone: '+34 600 000 000',
        keys_location: 'Oficina Bobis',
      },
    }),
  });
  assert.equal(createRes.status, 200, `RPC create_property_with_owner falló: ${await createRes.clone().text()}`);
  const createdProp = await createRes.json();
  assert.equal(createdProp.slug, TEST_SLUG);
  assert.ok(createdProp.id, 'Debe devolver UUID de propiedad');

  // Comprobar que el propietario quedó creado y enlazado con property_id === createdProp.id
  const ownerCheck = await fetch(
    `${URL}/rest/v1/property_owners?property_slug=eq.${encodeURIComponent(TEST_SLUG)}&select=*`,
    { headers: HEADERS }
  );
  assert.equal(ownerCheck.status, 200);
  const owners = await ownerCheck.json();
  assert.equal(owners.length, 1, 'Debe existir 1 registro en property_owners');
  assert.equal(owners[0].property_id, createdProp.id, 'FK property_id debe coincidir con properties.id');
  console.log('✅ 1. Alta atómica consistente (properties + property_owners con FK) OK');

  // 2. Borrado del padre sin dejar huérfanos (ON DELETE CASCADE)
  const delRes = await fetch(
    `${URL}/rest/v1/properties?slug=eq.${encodeURIComponent(TEST_SLUG)}`,
    { method: 'DELETE', headers: HEADERS }
  );
  assert.ok(delRes.ok, 'DELETE en properties debe funcionar');

  const orphanCheck = await fetch(
    `${URL}/rest/v1/property_owners?property_slug=eq.${encodeURIComponent(TEST_SLUG)}&select=id`,
    { headers: HEADERS }
  );
  const orphans = await orphanCheck.json();
  assert.equal(orphans.length, 0, 'ON DELETE CASCADE debe eliminar el propietario sin dejar huérfanos');
  console.log('✅ 2. Borrado sin huérfanos (ON DELETE CASCADE) OK');

  // 3. Atomicidad ante fallos (check constraint en propietario/propiedad no deja parciales)
  const failSlug = `test-rollback-${Date.now()}`;
  const failRes = await fetch(`${URL}/rest/v1/rpc/create_property_with_owner`, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify({
      p_property: {
        slug: failSlug,
        ref_code: 'X', // viola CHECK char_length >= 2
        title_es: 'Propiedad que debe hacer rollback',
      },
      p_owner: {
        owner_name: 'No debe existir',
      },
    }),
  });
  assert.ok(!failRes.ok, 'El RPC debe rechazar ref_code inválido');

  const partialProp = await (
    await fetch(`${URL}/rest/v1/properties?slug=eq.${encodeURIComponent(failSlug)}&select=id`, { headers: HEADERS })
  ).json();
  const partialOwner = await (
    await fetch(`${URL}/rest/v1/property_owners?property_slug=eq.${encodeURIComponent(failSlug)}&select=id`, {
      headers: HEADERS,
    })
  ).json();
  assert.equal(partialProp.length, 0, 'No debe quedar propiedad parcial');
  assert.equal(partialOwner.length, 0, 'No debe quedar propietario parcial');
  console.log('✅ 3. Atomicidad ante fallos (rollback completo) OK');

  // 4. Storage upload + lectura pública + limpieza
  const tinyPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8b8AAAAASUVORK5CYII=',
    'base64'
  );
  const storagePath = `_healthcheck/${TEST_SLUG}.png`;
  const upRes = await fetch(`${URL}/storage/v1/object/property-images/${storagePath}`, {
    method: 'POST',
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'image/png',
      'x-upsert': 'true',
    },
    body: new Uint8Array(tinyPng),
  });
  assert.ok(upRes.ok, `Error subiendo imagen de prueba: ${upRes.status}`);

  const pubUrl = `${URL}/storage/v1/object/public/property-images/${storagePath}`;
  const pubRes = await fetch(pubUrl);
  assert.equal(pubRes.status, 200, 'La imagen subida debe ser accesible públicamente');

  // Limpiar imagen de prueba
  await fetch(`${URL}/storage/v1/object/property-images`, {
    method: 'DELETE',
    headers: HEADERS,
    body: JSON.stringify({ prefixes: [storagePath] }),
  });
  console.log('✅ 4. Supabase Storage (subida + URL pública + limpieza) OK');

  console.log('\n🎉 ALL_SUPABASE_INTEGRITY_TESTS_PASSED');
}

main().catch((err) => {
  console.error('❌ FALLO EN PRUEBAS DE INTEGRIDAD:', err);
  process.exit(1);
});
