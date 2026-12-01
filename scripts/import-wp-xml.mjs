/**
 * Importador oficial de WordPress (RealHomes XML) → Astro Content Collections + Archivo Privado de Propietarios.
 *
 * Seguridad:
 * - Los datos públicos van a `src/content/properties/*.json` (NUNCA incluyen propietario ni notas privadas).
 * - Los datos privados (`inspiry_property_owner_*`, `REAL_HOMES_property_private_note`, `rvr_property_owner`)
 *   se exportan exclusivamente a `private-data/owners-seed.json` (excluido en `.gitignore`).
 */
import fs from 'node:fs';
import path from 'node:path';

const XML_PATH = path.resolve(
  'web antigua copia/inmobiliariaenprimeralineadeplayamarbella.WordPress.2026-11-24.xml'
);
const PUBLIC_OUT_DIR = path.resolve('src/content/properties');
const PRIVATE_OUT_DIR = path.resolve('private-data');
const PRIVATE_OUT_FILE = path.join(PRIVATE_OUT_DIR, 'owners-seed.json');

// Coordenadas reales por zona de Marbella (fallback para limpiar el demo de Miami que trae RealHomes)
const MARBELLA_ZONE_COORDS = {
  Centro: { lat: 36.5099, lng: -4.8862 },
  'Marbella Centro': { lat: 36.5099, lng: -4.8862 },
  Marbella: { lat: 36.5099, lng: -4.8862 },
  'Puerto Deportivo': { lat: 36.5071, lng: -4.8895 },
  'Puerto Pesquero': { lat: 36.5065, lng: -4.8772 },
  'Casco Antiguo': { lat: 36.5108, lng: -4.8842 },
  'Sierra Blanca': { lat: 36.5262, lng: -4.9065 },
  'Puerto Banus': { lat: 36.4878, lng: -4.9525 },
  'Puerto Banús': { lat: 36.4878, lng: -4.9525 },
  'San Pedro de Alcántara': { lat: 36.4872, lng: -4.9912 },
  Guadalmina: { lat: 36.4748, lng: -5.0065 },
  'Don Miguel': { lat: 36.5162, lng: -4.8895 },
};

function decodeHtmlEntities(str) {
  return str
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#8211;/g, '–')
    .replace(/&#8212;/g, '—')
    .replace(/&#8217;/g, "'")
    .replace(/&#8220;/g, '"')
    .replace(/&#8221;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)));
}

function stripHtml(html) {
  if (!html) return '';
  return decodeHtmlEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\[[^\]]+\]/g, '') // Elimina shortcodes de WordPress/Elementor
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<\/li>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
}

function slugify(input) {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function mapPropertyType(wpTypes, title) {
  const joined = `${wpTypes.join(' ')} ${title}`.toLowerCase();
  if (joined.includes('atico') || joined.includes('ático') || joined.includes('penthouse')) return 'penthouse';
  if (joined.includes('estudio') || joined.includes('studio')) return 'studio';
  if (joined.includes('duplex') || joined.includes('dúplex')) return 'duplex';
  if (joined.includes('villa') || joined.includes('chalet')) return 'villa';
  if (joined.includes('adosad') || joined.includes('townhouse')) return 'townhouse';
  if (joined.includes('local') || joined.includes('comercial') || joined.includes('oficina')) return 'commercial';
  return 'apartment';
}

function normalizeZone(wpCities) {
  const clean = wpCities.filter((c) => c && c.toLowerCase() !== 'marbella');
  const raw = clean[0] || wpCities[0] || 'Marbella Centro';
  if (raw === 'Centro') return 'Marbella Centro';
  if (raw === 'Puerto Banus') return 'Puerto Banús';
  return raw;
}

function parseNumber(val, fallback = 0) {
  if (!val) return fallback;
  const cleaned = String(val).replace(/[^\d.,]/g, '').replace(/\./g, '').replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : fallback;
}

function extractCdata(block, tag) {
  const re = new RegExp(`<${tag}><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${tag}>`);
  const m = block.match(re);
  if (m) return m[1].trim();
  const rePlain = new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`);
  const m2 = block.match(rePlain);
  return m2 ? m2[1].trim() : '';
}

function run() {
  if (!fs.existsSync(XML_PATH)) {
    console.error(`No se encontró el archivo XML en: ${XML_PATH}`);
    process.exit(1);
  }

  const xml = fs.readFileSync(XML_PATH, 'utf8');
  const items = xml.split('<item>').slice(1).map((s) => s.split('</item>')[0]);

  const attachments = new Map();
  const ownerPosts = new Map();
  const publishedProperties = [];

  for (const it of items) {
    const postType = extractCdata(it, 'wp:post_type');
    const postStatus = extractCdata(it, 'wp:status');
    const postId = extractCdata(it, 'wp:post_id');

    if (postType === 'attachment') {
      const url = extractCdata(it, 'wp:attachment_url');
      if (postId && url) attachments.set(postId, url);
    } else if (postType === 'owner') {
      const title = extractCdata(it, 'title');
      const content = stripHtml(extractCdata(it, 'content:encoded'));
      const meta = {};
      for (const m of it.matchAll(
        /<wp:postmeta>\s*<wp:meta_key><!\[CDATA\[(.*?)\]\]><\/wp:meta_key>\s*<wp:meta_value><!\[CDATA\[([\s\S]*?)\]\]><\/wp:meta_value>\s*<\/wp:postmeta>/g
      )) {
        meta[m[1]] = m[2];
      }
      ownerPosts.set(postId, { id: postId, name: title, notes: content, meta });
    } else if (postType === 'property' && postStatus === 'publish') {
      publishedProperties.push(it);
    }
  }

  fs.mkdirSync(PUBLIC_OUT_DIR, { recursive: true });
  fs.mkdirSync(PRIVATE_OUT_DIR, { recursive: true });

  // Limpiar JSONs antiguos antes de re-importar
  for (const f of fs.readdirSync(PUBLIC_OUT_DIR)) {
    if (f.endsWith('.json')) fs.unlinkSync(path.join(PUBLIC_OUT_DIR, f));
  }

  const usedSlugs = new Set();
  const privateOwnersList = [];
  let importedCount = 0;
  let skippedRented = 0;
  let withImages = 0;
  let totalImages = 0;

  for (const it of publishedProperties) {
    const rawTitle = decodeHtmlEntities(extractCdata(it, 'title')).trim();
    const wpSlug = extractCdata(it, 'wp:post_name');
    const wpLink = extractCdata(it, 'link');
    const rawDesc = stripHtml(extractCdata(it, 'content:encoded'));
    const rawExcerpt = stripHtml(extractCdata(it, 'excerpt:encoded'));

    const meta = {};
    for (const m of it.matchAll(
      /<wp:postmeta>\s*<wp:meta_key><!\[CDATA\[(.*?)\]\]><\/wp:meta_key>\s*<wp:meta_value><!\[CDATA\[([\s\S]*?)\]\]><\/wp:meta_value>\s*<\/wp:postmeta>/g
    )) {
      if (!meta[m[1]]) meta[m[1]] = [];
      meta[m[1]].push(m[2]);
    }

    const categories = {
      type: [],
      city: [],
      status: [],
      feature: [],
    };
    for (const m of it.matchAll(
      /<category domain="([^"]+)" nicename="([^"]+)"><!\[CDATA\[(.*?)\]\]><\/category>/g
    )) {
      const domain = m[1];
      const val = decodeHtmlEntities(m[3]).trim();
      if (domain === 'property-type') categories.type.push(val);
      if (domain === 'property-city') categories.city.push(val);
      if (domain === 'property-status') categories.status.push(val);
      if (domain === 'property-feature') categories.feature.push(val);
    }

    // Filtrar propiedades marcadas exclusivamente como ALQUILADO (web de ventas)
    const isOnlyRented =
      categories.status.some((s) => s.toUpperCase().includes('ALQUILADO')) &&
      !categories.status.some((s) => s.toLowerCase().includes('venta'));
    if (isOnlyRented) {
      skippedRented++;
      continue;
    }

    const rawRef = (meta.REAL_HOMES_property_id?.[0] || '').trim().toUpperCase();
    const refCode = (rawRef || `BM-${importedCount + 101}`).slice(0, 40);

    let slug = slugify(wpSlug || `${refCode}-${rawTitle}`) || `propiedad-${importedCount + 1}`;
    while (usedSlugs.has(slug)) {
      slug = `${slug}-${importedCount + 1}`;
    }
    usedSlugs.add(slug);

    const zone = normalizeZone(categories.city);
    const propertyType = mapPropertyType(categories.type, rawTitle);
    const priceEur = Math.max(0, Math.round(parseNumber(meta.REAL_HOMES_property_price?.[0], 0)));
    const bedrooms = Math.min(15, Math.max(0, Math.round(parseNumber(meta.REAL_HOMES_property_bedrooms?.[0], 2))));
    const bathrooms = Math.min(15, Math.max(0, parseNumber(meta.REAL_HOMES_property_bathrooms?.[0], 2)));
    const builtSqm = Math.max(0, Math.round(parseNumber(meta.REAL_HOMES_property_size?.[0], 0)));
    const plotSqm = Math.max(0, Math.round(parseNumber(meta.REAL_HOMES_property_lot_size?.[0], 0)));
    const garageNum = parseNumber(meta.REAL_HOMES_property_garage?.[0], 0);

    const textBlob = `${rawTitle} ${rawDesc} ${categories.feature.join(' ')} ${categories.status.join(' ')}`.toLowerCase();
    const seaView =
      textBlob.includes('vistas al mar') ||
      textBlob.includes('vistas mar') ||
      textBlob.includes('vista mar') ||
      textBlob.includes('sea view');
    const beachfront =
      textBlob.includes('primera línea') ||
      textBlob.includes('primera linea') ||
      textBlob.includes('frente al mar') ||
      textBlob.includes('beachfront');
    const hasPool = textBlob.includes('piscina') || textBlob.includes('pool');
    const hasGarage = garageNum > 0 || textBlob.includes('garaje') || textBlob.includes('parking');

    // Coordenadas: filtrar coordenadas demo de Miami/EE.UU. del tema RealHomes
    const fallbackCoords = MARBELLA_ZONE_COORDS[zone] || MARBELLA_ZONE_COORDS['Marbella Centro'];
    let latitude = fallbackCoords.lat;
    let longitude = fallbackCoords.lng;
    const locRaw = meta.REAL_HOMES_property_location?.[0] || '';
    if (locRaw.includes(',')) {
      const [latStr, lngStr] = locRaw.split(',');
      const lat = Number(latStr);
      const lng = Number(lngStr);
      if (lat >= 36.2 && lat <= 36.8 && lng >= -5.3 && lng <= -4.5) {
        latitude = lat;
        longitude = lng;
      }
    }

    const rawAddress = (meta.REAL_HOMES_property_address?.[0] || '').trim();
    const isDemoAddress =
      !rawAddress ||
      rawAddress.toLowerCase().includes('miami') ||
      rawAddress.toLowerCase().includes('usa') ||
      rawAddress.toLowerCase().includes('florida');
    const address = isDemoAddress ? `${zone}, Marbella, Málaga` : rawAddress;

    // Imágenes: portada + galería sin duplicados
    const gallerySet = new Set();
    const thumbId = meta._thumbnail_id?.[0];
    const coverFromThumb = thumbId ? attachments.get(thumbId) : '';
    if (coverFromThumb) gallerySet.add(coverFromThumb);
    for (const imgId of meta.REAL_HOMES_property_images || []) {
      const url = attachments.get(imgId);
      if (url) gallerySet.add(url);
    }
    const gallery = [...gallerySet];
    const coverImage = gallery[0] || '';
    if (coverImage) withImages++;
    totalImages += gallery.length;

    const cleanTitle = (rawTitle || `Propiedad en ${zone}`).slice(0, 140);
    const summaryEs = (
      rawExcerpt ||
      rawDesc.split('\n')[0] ||
      `${cleanTitle} en ${zone}, Marbella.`
    ).slice(0, 255);

    const featured = meta.REAL_HOMES_featured?.[0] === '1';
    const energyRating = (meta.REAL_HOMES_energy_class?.[0] || '').trim();

    const publicRecord = {
      slug,
      refCode,
      isActive: true,
      featured,
      status: 'available',
      priceEur,
      propertyType,
      zone,
      bedrooms,
      bathrooms,
      builtSqm,
      terraceSqm: 0,
      plotSqm,
      seaView,
      beachfront,
      hasPool,
      hasGarage,
      orientation: '',
      energyRating,
      location: {
        address,
        latitude,
        longitude,
      },
      contentEs: {
        title: cleanTitle,
        summary: summaryEs,
        description: rawDesc || summaryEs,
        features: categories.feature.slice(0, 16),
      },
      contentEn: {
        title: cleanTitle,
        summary: summaryEs,
        description: rawDesc || summaryEs,
        features: categories.feature.slice(0, 16),
      },
      coverImage,
      gallery,
      legacyWpUrl: wpLink,
    };

    fs.writeFileSync(
      path.join(PUBLIC_OUT_DIR, `${slug}.json`),
      JSON.stringify(publicRecord, null, 2) + '\n',
      'utf8'
    );

    // Extraer datos privados del propietario únicamente al archivo privado gitignored
    const ownerName = (meta.inspiry_property_owner_name?.[0] || '').trim();
    const ownerContact = (meta.inspiry_property_owner_contact?.[0] || '').trim();
    const ownerAddress = (meta.inspiry_property_owner_address?.[0] || '').trim();
    const privateNote = (meta.REAL_HOMES_property_private_note?.[0] || '').trim();
    const rvrOwnerId = (meta.rvr_property_owner?.[0] || '').trim();
    const linkedOwner = rvrOwnerId ? ownerPosts.get(rvrOwnerId) : null;

    if (ownerName || ownerContact || ownerAddress || privateNote || linkedOwner) {
      privateOwnersList.push({
        propertySlug: slug,
        refCode,
        propertyTitle: cleanTitle,
        ownerName: ownerName || linkedOwner?.name || '',
        ownerContact,
        ownerAddress,
        privateNote: privateNote || linkedOwner?.notes || '',
        privateAlbumUrl: '',
      });
    }

    importedCount++;
  }

  fs.writeFileSync(
    PRIVATE_OUT_FILE,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        warning: 'ARCHIVO PRIVADO — NO SUBIR A GIT NI EXPONER EN PUBLIC/',
        records: privateOwnersList,
        standaloneOwners: [...ownerPosts.values()].map((o) => ({
          wpOwnerId: o.id,
          name: o.name,
          notes: o.notes,
        })),
      },
      null,
      2
    ) + '\n',
    'utf8'
  );

  console.log(
    JSON.stringify(
      {
        importedProperties: importedCount,
        skippedRented,
        propertiesWithImages: withImages,
        totalGalleryImages: totalImages,
        privateOwnerRecordsExtracted: privateOwnersList.length,
        standaloneOwnerProfiles: ownerPosts.size,
      },
      null,
      2
    )
  );
}

run();
