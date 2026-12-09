/**
 * Motor editorial de Cartel A3 Horizontal (420 x 297 mm) para escaparate de Inmobiliaria F. Bobis.
 * Renderiza a alta resolución (3508 x 2480 px) con:
 * - Tipografías de lujo reales (Cormorant Garamond + Outfit)
 * - Iconos SVG editoriales de línea fina (#3B1E11)
 * - 5 fotos panorámicas (2 arriba + 3 abajo) o 4 fotos (1 panorámica + 3 abajo), recorte center-center
 * - Doble onda dorada/champán suave en el pie
 * - Código QR real de alta nitidez
 * Exporta a PDF A3 ligero con jsPDF (compress: true, JPEG /DCTDecode 'NONE').
 */

export type PosterExtraKey = 'pool' | 'garage' | 'terrace' | 'beachfront' | 'seaview';
export type PosterLayoutMode = '2+3' | '1+3';

export interface A3PosterPayload {
  refCode: string;
  zoneLabel: string;
  priceFormatted: string;
  builtSqm: number;
  bedrooms: number;
  bathrooms: number;
  terraceSqm?: number;
  extras: PosterExtraKey[];
  layout: PosterLayoutMode;
  photos: string[]; // 5 fotos para '2+3' o 4 fotos para '1+3'
  phone: string;
  email: string;
  qrUrl: string;
}

const EXTRA_LABELS: Record<PosterExtraKey, string> = {
  pool: 'Piscina',
  garage: 'Garaje',
  terrace: 'Terraza',
  beachfront: '1ª Línea',
  seaview: 'Vistas al Mar',
};

const BROWN = '#3B1E11';
const PRICE_BROWN = '#5A2D0C';
const GOLD = '#C29758';
const CREAM = '#F0E3D1';

// Iconos SVG editoriales finos (stroke #3B1E11, proporción 1:1 limpia)
function getIconSvg(kind: string): string {
  const s = `stroke="${BROWN}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
  switch (kind) {
    case 'sqm':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
        <path ${s} d="M10 27 L32 10 L54 27 V52 H10 Z"/>
        <text x="32" y="42" text-anchor="middle" font-family="Outfit, Inter, sans-serif" font-size="18" font-weight="500" fill="${BROWN}">m²</text>
      </svg>`;
    case 'beds':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
        <path ${s} d="M12 31 V20 C12 17.5 14 16 16.5 16 H47.5 C50 16 52 17.5 52 20 V31"/>
        <rect ${s} x="16" y="22" width="13.5" height="9" rx="2.5"/>
        <rect ${s} x="34.5" y="22" width="13.5" height="9" rx="2.5"/>
        <path ${s} d="M8 35 C8 32.8 9.8 31 12 31 H52 C54.2 31 56 32.8 56 35 V46 H8 Z"/>
        <path ${s} d="M12 46 V52 M52 46 V52"/>
      </svg>`;
    case 'baths':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
        <path ${s} d="M47 31 V15 C47 12.5 45 11 42.5 11 C40.5 11 39 12.4 39 14.5 V17"/>
        <path ${s} d="M36 17 H42"/>
        <path ${s} d="M8 31 H56"/>
        <path ${s} d="M11 31 V38 C11 43.5 15.5 48 21 48 H43 C48.5 48 53 43.5 53 38 V31"/>
        <path ${s} d="M17 48 L15 53 M47 48 L49 53"/>
      </svg>`;
    case 'pool':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
        <path ${s} d="M23 41 V16 C23 12.5 26 10 29 12"/>
        <path ${s} d="M39 41 V16 C39 12.5 42 10 45 12"/>
        <path ${s} d="M23 23 H39 M23 32 H39"/>
        <path ${s} d="M8 44 C12 41 16 41 20 44 C24 47 28 47 32 44 C36 41 40 41 44 44 C48 47 52 47 56 44"/>
        <path ${s} d="M8 52 C12 49 16 49 20 52 C24 55 28 55 32 52 C36 49 40 49 44 52 C48 55 52 55 56 52"/>
      </svg>`;
    case 'garage':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
        <path ${s} d="M6 25 L32 10 L58 25"/>
        <path ${s} d="M10 23 V51 H15 V28 H49 V51 H54 V23"/>
        <path ${s} d="M20 42 L23 34 C23.6 32.5 25 31.5 26.8 31.5 H37.2 C39 31.5 40.4 32.5 41 34 L44 42"/>
        <rect ${s} x="18" y="42" width="28" height="7" rx="2"/>
        <circle cx="23.5" cy="49" r="2.2" fill="${BROWN}"/>
        <circle cx="40.5" cy="49" r="2.2" fill="${BROWN}"/>
        <path ${s} d="M22 45.5 H25 M39 45.5 H42"/>
      </svg>`;
    case 'terrace':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
        <rect ${s} x="19" y="12" width="26" height="24" rx="1"/>
        <path ${s} d="M32 12 V36"/>
        <path ${s} d="M10 36 H54"/>
        <rect ${s} x="12" y="36" width="40" height="16" rx="1"/>
        <path ${s} d="M18 36 V52 M25 36 V52 M32 36 V52 M39 36 V52 M46 36 V52"/>
      </svg>`;
    case 'beachfront':
    case 'seaview':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
        <circle ${s} cx="32" cy="24" r="8"/>
        <path ${s} d="M32 10 V13 M46 24 H43 M21 24 H18 M42 14 L40 16 M22 14 L24 16"/>
        <path ${s} d="M8 38 H56"/>
        <path ${s} d="M10 45 C14 42 18 42 22 45 C26 48 30 48 34 45 C38 42 42 42 46 45 C50 48 52 47 54 45"/>
        <path ${s} d="M12 52 C16 49.5 20 49.5 24 52 C28 54.5 32 54.5 36 52 C40 49.5 44 49.5 48 52 C50 53.5 52 53 54 52"/>
      </svg>`;
    case 'phone':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
        <path ${s} d="M21 12 L27 22 L22 26 C24.5 31.5 29.5 36.5 35 39 L39 34 L49 40 C50.5 41 51 43 50 45 L47 49 C45 51.5 41.5 52.5 38 51.5 C24 47.5 13.5 37 9.5 23 C8.5 19.5 9.5 16 12 14 L16 11 C18 10 20 10.5 21 12 Z"/>
      </svg>`;
    case 'mail':
    default:
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
        <rect ${s} x="8" y="16" width="48" height="32" rx="4"/>
        <path ${s} d="M10 19 L32 35 L54 19"/>
      </svg>`;
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No se pudo cargar imagen: ${src}`));
    img.src = src;
  });
}

function loadSvgImage(svgMarkup: string): Promise<HTMLImageElement> {
  const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
  return loadImage(encoded);
}

// Recorte exacto center-center (object-cover centrado)
function drawCoverCenter(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number
) {
  ctx.save();
  ctx.fillStyle = '#F3ECE2';
  ctx.fillRect(x, y, w, h);

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const srcRatio = img.naturalWidth / img.naturalHeight;
    const dstRatio = w / h;
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;

    if (srcRatio > dstRatio) {
      sw = img.naturalHeight * dstRatio;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = img.naturalWidth / dstRatio;
      sy = (img.naturalHeight - sh) / 2;
    }

    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }
  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export async function generateQrDataUrl(url: string): Promise<string> {
  const QRCode = await import('qrcode');
  return QRCode.toDataURL(url, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 480,
    color: {
      dark: '#1D1510',
      light: '#FFFFFF',
    },
  });
}

/**
 * Renderiza el cartel A3 editorial en un <canvas>.
 * - Para vista previa rápida usa scale = 0.45 (1578 x 1116 px)
 * - Para PDF de imprenta usa scale = 1 (3508 x 2480 px = A3 212 DPI nítido)
 */
export async function renderA3PosterCanvas(
  payload: A3PosterPayload,
  scale = 1
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const W = 3508;
  const H = 2480;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo inicializar el lienzo del cartel.');

  ctx.scale(scale, scale);

  // Cargar recursos en paralelo
  const neededPhotos = payload.layout === '2+3' ? 5 : 4;
  const photoPromises = Array.from({ length: neededPhotos }, (_, i) =>
    payload.photos[i] ? loadImage(payload.photos[i]!).catch(() => null) : Promise.resolve(null)
  );

  const featureItems: Array<{ kind: string; label: string }> = [
    { kind: 'sqm', label: payload.builtSqm > 0 ? `${payload.builtSqm} m²` : 'Consultar m²' },
    {
      kind: 'beds',
      label: `${payload.bedrooms} ${payload.bedrooms === 1 ? 'dormitorio' : 'dormitorios'}`,
    },
    {
      kind: 'baths',
      label: `${payload.bathrooms} ${payload.bathrooms === 1 ? 'baño' : 'baños'}`,
    },
  ];
  for (const extra of payload.extras.slice(0, 3)) {
    const label =
      extra === 'terrace' && payload.terraceSqm && payload.terraceSqm > 0
        ? `Terraza ${payload.terraceSqm} m²`
        : EXTRA_LABELS[extra];
    featureItems.push({ kind: extra, label });
  }

  const [logoImg, qrImg, phoneIcon, mailIcon, loadedPhotos, featureIcons] = await Promise.all([
    loadImage('/images/logo-bobis.png').catch(() => null),
    generateQrDataUrl(payload.qrUrl).then((u) => loadImage(u)),
    loadSvgImage(getIconSvg('phone')),
    loadSvgImage(getIconSvg('mail')),
    Promise.all(photoPromises),
    Promise.all(featureItems.map((f) => loadSvgImage(getIconSvg(f.kind)))),
  ]);

  // ── FONDO BLANCO PURO ──
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  const M = 104; // Margen lateral limpio (~12.5 mm)
  const usableW = W - M * 2; // 3300 px

  // ── 1. CABECERA DE LUJO (Logo + INMOBILIARIA F. BOBIS | ZONA) ──
  const headerCenterY = 138;
  const zoneText = (payload.zoneLabel || 'MARBELLA · CENTRO').toUpperCase();

  ctx.font = '600 108px "Cormorant Garamond", Georgia, serif';
  const brandText = 'INMOBILIARIA F. BOBIS';
  const brandW = ctx.measureText(brandText).width;

  ctx.font = '500 66px "Cormorant Garamond", Georgia, serif';
  const zoneW = ctx.measureText(zoneText).width;

  const logoH = 152;
  const logoW = logoImg ? Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * logoH) : 0;
  const gapLogoBrand = logoImg ? 42 : 0;
  const gapBrandSep = 82;
  const gapSepZone = 82;
  const totalHeaderW = logoW + gapLogoBrand + brandW + gapBrandSep + 4 + gapSepZone + zoneW;
  let curX = (W - totalHeaderW) / 2;

  if (logoImg) {
    ctx.drawImage(logoImg, curX, headerCenterY - logoH / 2 - 4, logoW, logoH);
    curX += logoW + gapLogoBrand;
  }

  ctx.fillStyle = BROWN;
  ctx.font = '600 108px "Cormorant Garamond", Georgia, serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(brandText, curX, headerCenterY + 4);
  curX += brandW + gapBrandSep;

  // Separador vertical dorado
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(curX, headerCenterY - 72);
  ctx.lineTo(curX, headerCenterY + 72);
  ctx.stroke();
  curX += gapSepZone;

  ctx.fillStyle = BROWN;
  ctx.font = '500 66px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(zoneText, curX, headerCenterY + 4);

  // Línea horizontal dorada bajo cabecera
  ctx.strokeStyle = '#B88D4C';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(M, 252);
  ctx.lineTo(W - M, 252);
  ctx.stroke();

  // ── 2. BLOQUE DE FOTOS PANORÁMICAS (2+3 o 1+3, center-center) ──
  const photoTopY = 286;
  const gap = 26;

  if (payload.layout === '2+3') {
    // 2 fotos panorámicas arriba (~2.28:1 cada una) + 3 fotos panorámicas abajo (~2.15:1 cada una)
    const topH = 710;
    const topW = (usableW - gap) / 2; // 1637 x 710 -> relación 2.30:1 panorámica
    drawCoverCenter(ctx, loadedPhotos[0] || null, M, photoTopY, topW, topH);
    drawCoverCenter(ctx, loadedPhotos[1] || null, M + topW + gap, photoTopY, topW, topH);

    const botY = photoTopY + topH + gap;
    const botH = 515;
    const botW = (usableW - gap * 2) / 3; // 1082 x 515 -> relación 2.10:1 panorámica
    drawCoverCenter(ctx, loadedPhotos[2] || null, M, botY, botW, botH);
    drawCoverCenter(ctx, loadedPhotos[3] || null, M + botW + gap, botY, botW, botH);
    drawCoverCenter(ctx, loadedPhotos[4] || null, M + (botW + gap) * 2, botY, botW, botH);
  } else {
    // 1 panorámica gigante arriba + 3 panorámicas abajo
    const topH = 735;
    drawCoverCenter(ctx, loadedPhotos[0] || null, M, photoTopY, usableW, topH);

    const botY = photoTopY + topH + gap;
    const botH = 490;
    const botW = (usableW - gap * 2) / 3;
    drawCoverCenter(ctx, loadedPhotos[1] || null, M, botY, botW, botH);
    drawCoverCenter(ctx, loadedPhotos[2] || null, M + botW + gap, botY, botW, botH);
    drawCoverCenter(ctx, loadedPhotos[3] || null, M + (botW + gap) * 2, botY, botW, botH);
  }

  // ── 3. REFERENCIA + LÍNEA DORADA + PASTILLA DE PRECIO ──
  const priceY = 1588;
  const pricePillW = 1380;
  const pricePillH = 192;
  const pricePillX = W - M - pricePillW;

  ctx.fillStyle = BROWN;
  ctx.font = '400 78px "Outfit", "Inter", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const refText = `Ref. ${payload.refCode}`;
  ctx.fillText(refText, M + 28, priceY + pricePillH / 2);

  const refW = ctx.measureText(refText).width;
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(M + 86 + refW, priceY + pricePillH / 2);
  ctx.lineTo(pricePillX - 66, priceY + pricePillH / 2);
  ctx.stroke();

  // Pastilla crema suave redondeada
  drawRoundedRect(ctx, pricePillX, priceY, pricePillW, pricePillH, pricePillH / 2);
  ctx.fillStyle = CREAM;
  ctx.fill();

  ctx.fillStyle = PRICE_BROWN;
  ctx.font = '700 144px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(payload.priceFormatted, pricePillX + pricePillW / 2, priceY + pricePillH / 2 + 6);

  // ── 4. FILA DE ICONOS DE LUJO CON SEPARADORES VERTICALES DORADOS ──
  const iconRowTopY = 1835;
  const iconSize = 148;
  const colW = usableW / featureItems.length;

  featureItems.forEach((item, idx) => {
    const cx = M + colW * idx + colW / 2;
    const iconImg = featureIcons[idx];
    if (iconImg) {
      ctx.drawImage(iconImg, cx - iconSize / 2, iconRowTopY, iconSize, iconSize);
    }

    ctx.fillStyle = BROWN;
    ctx.font = '400 62px "Outfit", "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(item.label, cx, iconRowTopY + iconSize + 14);

    if (idx < featureItems.length - 1) {
      const sepX = M + colW * (idx + 1);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(sepX, iconRowTopY + 18);
      ctx.lineTo(sepX, iconRowTopY + iconSize + 72);
      ctx.stroke();
    }
  });

  // ── 5. FILA INFERIOR: TELÉFONO | EMAIL | QR REAL ──
  const footMidY = 2210;
  const contactIconSize = 86;

  // Teléfono
  const phoneStartX = M + 100;
  ctx.drawImage(phoneIcon, phoneStartX, footMidY - contactIconSize / 2, contactIconSize, contactIconSize);
  ctx.fillStyle = BROWN;
  ctx.font = '400 76px "Outfit", "Inter", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(payload.phone, phoneStartX + contactIconSize + 30, footMidY + 2);

  // Separador 1
  const sep1X = 1020;
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(sep1X, footMidY - 76);
  ctx.lineTo(sep1X, footMidY + 76);
  ctx.stroke();

  // Email
  const mailStartX = 1140;
  ctx.drawImage(mailIcon, mailStartX, footMidY - contactIconSize / 2, contactIconSize, contactIconSize);
  ctx.fillStyle = BROWN;
  ctx.font = '400 72px "Outfit", "Inter", sans-serif';
  ctx.fillText(payload.email, mailStartX + contactIconSize + 36, footMidY + 2);

  // Separador 2
  const sep2X = 2475;
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(sep2X, footMidY - 76);
  ctx.lineTo(sep2X, footMidY + 76);
  ctx.stroke();

  // QR real + texto "Descubre esta propiedad"
  const qrSize = 236;
  const qrX = 2620;
  const qrY = footMidY - qrSize / 2 - 4;
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  ctx.fillStyle = BROWN;
  ctx.font = '400 58px "Outfit", "Inter", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const qrTextX = qrX + qrSize + 44;
  ctx.fillText('Descubre', qrTextX, footMidY - 66);
  ctx.fillText('esta', qrTextX, footMidY - 2);
  ctx.fillText('propiedad', qrTextX, footMidY + 62);

  // ── 6. DOBLE ONDA DORADA / CHAMPÁN ORGÁNICA EN EL PIE ──
  // Onda trasera más suave (crema sedosa con degradado)
  const gradBack = ctx.createLinearGradient(0, 2320, W, 2480);
  gradBack.addColorStop(0, '#E8D3B5');
  gradBack.addColorStop(0.5, '#F5EBDC');
  gradBack.addColorStop(1, '#E5CCA9');

  ctx.beginPath();
  ctx.moveTo(0, 2388);
  ctx.bezierCurveTo(680, 2295, 1380, 2445, 2240, 2425);
  ctx.bezierCurveTo(2860, 2410, 3260, 2375, W, 2345);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fillStyle = gradBack;
  ctx.fill();

  // Onda delantera ligeramente desplazada más clara + filete dorado elegante
  const gradFront = ctx.createLinearGradient(0, 2360, W, 2480);
  gradFront.addColorStop(0, '#F7EFE2');
  gradFront.addColorStop(0.48, '#EFE1CC');
  gradFront.addColorStop(1, '#FAF5EC');

  ctx.beginPath();
  ctx.moveTo(0, 2422);
  ctx.bezierCurveTo(760, 2338, 1620, 2468, 2540, 2436);
  ctx.bezierCurveTo(3020, 2420, 3310, 2392, W, 2372);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fillStyle = gradFront;
  ctx.fill();

  // Filete dorado fino coronando la segunda onda
  ctx.beginPath();
  ctx.moveTo(0, 2422);
  ctx.bezierCurveTo(760, 2338, 1620, 2468, 2540, 2436);
  ctx.bezierCurveTo(3020, 2420, 3310, 2392, W, 2372);
  ctx.strokeStyle = '#C8A165';
  ctx.lineWidth = 7;
  ctx.stroke();

  return canvas;
}

export async function downloadA3PosterPdf(payload: A3PosterPayload): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const canvas = await renderA3PosterCanvas(payload, 1);

  // Comprimir a JPEG nativo (/DCTDecode) de alta nitidez (A3 ~1,5 - 2,2 MB)
  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.86);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a3',
    compress: true,
  });

  doc.addImage(jpegDataUrl, 'JPEG', 0, 0, 420, 297, undefined, 'NONE');

  const safeRef = payload.refCode.replace(/[^a-zA-Z0-9_-]+/g, '-');
  doc.save(`Cartel-A3-${safeRef}-Bobis-Marbella.pdf`);
}
