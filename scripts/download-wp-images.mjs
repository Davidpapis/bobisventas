/**
 * Descarga las imágenes reales de las 70 propiedades importadas desde tu WordPress
 * a `public/images/properties/<slug>/` y actualiza las rutas en `src/content/properties/*.json`.
 *
 * Uso:
 *   node scripts/download-wp-images.mjs --limit 6   # Portada + hasta 6 fotos por propiedad
 *   node scripts/download-wp-images.mjs --limit 0   # Todas las fotos de todas las galerías
 */
import fs from 'node:fs';
import path from 'node:path';

const PROPS_DIR = path.resolve('src/content/properties');
const IMG_ROOT = path.resolve('public/images/properties');

const args = process.argv.slice(2);
const limitIdx = args.indexOf('--limit');
const MAX_PER_PROP = limitIdx >= 0 ? Number(args[limitIdx + 1]) : 6;
const CONCURRENCY = 12;

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  Referer: 'https://inmobiliariaenmarbellaplaya.com/',
  Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
};

function getExt(url) {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.png')) return '.png';
  if (clean.endsWith('.webp')) return '.webp';
  return '.jpg';
}

async function downloadFile(url, destPath) {
  if (fs.existsSync(destPath) && fs.statSync(destPath).size > 1000) {
    return { ok: true, skipped: true };
  }
  try {
    const res = await fetch(url, { headers: HEADERS, redirect: 'follow' });
    if (!res.ok) return { ok: false, status: res.status };
    const ct = res.headers.get('content-type') || '';
    if (!ct.startsWith('image/')) return { ok: false, status: `non-image:${ct}` };
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 500) return { ok: false, status: 'too-small' };
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, buf);
    return { ok: true, skipped: false };
  } catch (err) {
    return { ok: false, status: err instanceof Error ? err.message : 'fetch-error' };
  }
}

async function runPool(tasks, concurrency) {
  let idx = 0;
  async function worker() {
    while (idx < tasks.length) {
      const current = idx++;
      await tasks[current]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker()));
}

async function main() {
  const files = fs.readdirSync(PROPS_DIR).filter((f) => f.endsWith('.json'));
  const propData = files.map((f) => ({
    filePath: path.join(PROPS_DIR, f),
    data: JSON.parse(fs.readFileSync(path.join(PROPS_DIR, f), 'utf8')),
  }));

  const tasks = [];
  let downloaded = 0;
  let skipped = 0;
  let failed = 0;

  for (const item of propData) {
    const d = item.data;
    const allUrls = [];
    if (d.coverImage && d.coverImage.startsWith('http')) allUrls.push(d.coverImage);
    for (const u of d.gallery || []) {
      if (u && u.startsWith('http') && !allUrls.includes(u)) allUrls.push(u);
    }

    const slice = MAX_PER_PROP > 0 ? allUrls.slice(0, MAX_PER_PROP) : allUrls;
    item.localGallery = new Array(slice.length).fill('');

    slice.forEach((url, i) => {
      const ext = getExt(url);
      const filename = `${String(i + 1).padStart(2, '0')}${ext}`;
      const relPath = `/images/properties/${d.slug}/${filename}`;
      const absPath = path.join(IMG_ROOT, d.slug, filename);

      tasks.push(async () => {
        const res = await downloadFile(url, absPath);
        if (res.ok) {
          item.localGallery[i] = relPath;
          if (res.skipped) skipped++;
          else downloaded++;
        } else {
          failed++;
        }
      });
    });
  }

  await runPool(tasks, CONCURRENCY);

  let updatedProps = 0;
  for (const item of propData) {
    const validLocal = (item.localGallery || []).filter(Boolean);
    if (validLocal.length > 0) {
      item.data.coverImage = validLocal[0];
      item.data.gallery = validLocal;
      fs.writeFileSync(item.filePath, JSON.stringify(item.data, null, 2) + '\n', 'utf8');
      updatedProps++;
    }
  }

  console.log(
    JSON.stringify(
      {
        maxPerProperty: MAX_PER_PROP,
        propertiesUpdated: updatedProps,
        imagesDownloaded: downloaded,
        imagesAlreadyCached: skipped,
        imagesFailed: failed,
      },
      null,
      2
    )
  );
}

main();
