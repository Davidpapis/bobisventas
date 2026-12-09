/**
 * Generador nativo cliente de Cartel A3 Horizontal (420 x 297 mm) para escaparate de Inmobiliaria F. Bobis.
 * Usa jsPDF (compress: true) + recorte en <canvas> a JPEG nativo (/DCTDecode, 'NONE')
 * + iconos vectoriales puros + código QR real apuntando a la URL pública de la propiedad.
 */

export type PosterExtraKey = 'pool' | 'garage' | 'terrace' | 'beachfront' | 'seaview';

export interface A3PosterPayload {
  refCode: string;
  zoneLabel: string; // Ej: "MARBELLA · CENTRO"
  priceFormatted: string; // Ej: "1.450.000 €"
  builtSqm: number;
  bedrooms: number;
  bathrooms: number;
  terraceSqm?: number;
  extras: PosterExtraKey[]; // Hasta 3 extras visibles en el cartel
  photos: [string, string, string, string]; // [panorámica, izq, centro, dcha]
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

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No se pudo cargar la imagen: ${src}`));
    img.src = src;
  });
}

async function renderCoverJpeg(
  src: string,
  targetW: number,
  targetH: number,
  quality = 0.8
): Promise<string | null> {
  if (!src) return null;
  try {
    const img = await loadImage(src);
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#F4EFE8';
    ctx.fillRect(0, 0, targetW, targetH);

    const srcRatio = (img.naturalWidth || 1) / (img.naturalHeight || 1);
    const dstRatio = targetW / targetH;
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

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    return null;
  }
}

async function renderContainJpegOnWhite(
  src: string,
  targetW: number,
  targetH: number
): Promise<string | null> {
  try {
    const img = await loadImage(src);
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);

    const scale = Math.min(targetW / (img.naturalWidth || 1), targetH / (img.naturalHeight || 1));
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const dx = (targetW - dw) / 2;
    const dy = (targetH - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
    return canvas.toDataURL('image/jpeg', 0.9);
  } catch {
    return null;
  }
}

type JsPdfInstance = import('jspdf').jsPDF;

// Iconos vectoriales limpios estilo línea fina (#3B1E11), centrados en (cx, topY)
function drawFeatureIcon(doc: JsPdfInstance, kind: string, cx: number, topY: number) {
  doc.setDrawColor(59, 30, 17);
  doc.setFillColor(59, 30, 17);
  doc.setLineWidth(0.65);

  if (kind === 'sqm') {
    // Casita con "m²" dentro
    doc.lines(
      [
        [7.5, -5.5],
        [7.5, 5.5],
        [0, 9.5],
        [-15, 0],
        [0, -9.5],
      ],
      cx - 7.5,
      topY + 6.5,
      [1, 1],
      'S',
      true
    );
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(59, 30, 17);
    doc.text('m²', cx, topY + 12.2, { align: 'center' });
  } else if (kind === 'beds') {
    // Cama doble
    doc.roundedRect(cx - 8, topY + 3, 16, 6.5, 1.2, 1.2, 'S');
    doc.roundedRect(cx - 6.2, topY + 5, 5.4, 3, 0.8, 0.8, 'S');
    doc.roundedRect(cx + 0.8, topY + 5, 5.4, 3, 0.8, 0.8, 'S');
    doc.roundedRect(cx - 9.5, topY + 9.2, 19, 4.5, 0.8, 0.8, 'S');
    doc.line(cx - 8, topY + 13.7, cx - 8, topY + 15.8);
    doc.line(cx + 8, topY + 13.7, cx + 8, topY + 15.8);
  } else if (kind === 'baths') {
    // Bañera con grifo
    doc.line(cx - 9.5, topY + 8.5, cx + 9.5, topY + 8.5);
    doc.roundedRect(cx - 8, topY + 8.5, 16, 5.5, 2.2, 2.2, 'S');
    doc.line(cx - 5.5, topY + 14, cx - 6.5, topY + 15.8);
    doc.line(cx + 5.5, topY + 14, cx + 6.5, topY + 15.8);
    // Grifo derecho
    doc.line(cx + 5.5, topY + 8.5, cx + 5.5, topY + 3.2);
    doc.line(cx + 5.5, topY + 3.2, cx + 2.8, topY + 3.2);
    doc.line(cx + 2.8, topY + 3.2, cx + 2.8, topY + 4.8);
  } else if (kind === 'pool') {
    // Escalera de piscina + olas
    doc.line(cx - 3.5, topY + 2.5, cx - 3.5, topY + 12.2);
    doc.line(cx + 2.5, topY + 2.5, cx + 2.5, topY + 12.2);
    doc.line(cx - 3.5, topY + 5.5, cx + 2.5, topY + 5.5);
    doc.line(cx - 3.5, topY + 8.5, cx + 2.5, topY + 8.5);
    doc.line(cx - 3.5, topY + 2.5, cx - 1.5, topY + 1.2);
    doc.line(cx + 2.5, topY + 2.5, cx + 4.5, topY + 1.2);
    // Olas
    for (const wy of [topY + 13, topY + 15.5]) {
      doc.line(cx - 8.5, wy, cx - 5.5, wy - 1.1);
      doc.line(cx - 5.5, wy - 1.1, cx - 2.5, wy);
      doc.line(cx - 2.5, wy, cx + 0.5, wy - 1.1);
      doc.line(cx + 0.5, wy - 1.1, cx + 3.5, wy);
      doc.line(cx + 3.5, wy, cx + 6.5, wy - 1.1);
      doc.line(cx + 6.5, wy - 1.1, cx + 8.5, wy);
    }
  } else if (kind === 'garage') {
    // Techo de garaje + coche dentro
    doc.lines(
      [
        [9.5, -5.2],
        [9.5, 5.2],
        [0, 10],
        [-2.2, 0],
        [0, -7.5],
        [-14.6, 0],
        [0, 7.5],
        [-2.2, 0],
        [0, -10],
      ],
      cx - 9.5,
      topY + 5.8,
      [1, 1],
      'S',
      true
    );
    // Silueta coche
    doc.roundedRect(cx - 5.2, topY + 11, 10.4, 3.6, 0.8, 0.8, 'S');
    doc.line(cx - 3.8, topY + 11, cx - 2.4, topY + 8.8);
    doc.line(cx - 2.4, topY + 8.8, cx + 2.4, topY + 8.8);
    doc.line(cx + 2.4, topY + 8.8, cx + 3.8, topY + 11);
    doc.circle(cx - 3.2, topY + 14.8, 1, 'F');
    doc.circle(cx + 3.2, topY + 14.8, 1, 'F');
  } else if (kind === 'terrace') {
    // Balcón / terraza con puertas acristaladas y barandilla
    doc.rect(cx - 5.2, topY + 2.5, 10.4, 8, 'S');
    doc.line(cx, topY + 2.5, cx, topY + 10.5);
    doc.rect(cx - 8.5, topY + 10.5, 17, 5, 'S');
    for (const bx of [-5.5, -2.5, 0.5, 3.5, 6.2]) {
      doc.line(cx + bx, topY + 10.5, cx + bx, topY + 15.5);
    }
  } else {
    // 1ª Línea / Vistas al mar (sol + olas)
    doc.circle(cx, topY + 7.2, 3.2, 'S');
    doc.line(cx - 8.5, topY + 11.5, cx + 8.5, topY + 11.5);
    doc.line(cx - 7.5, topY + 14.5, cx - 4.5, topY + 13.3);
    doc.line(cx - 4.5, topY + 13.3, cx - 1.5, topY + 14.5);
    doc.line(cx - 1.5, topY + 14.5, cx + 1.5, topY + 13.3);
    doc.line(cx + 1.5, topY + 13.3, cx + 4.5, topY + 14.5);
    doc.line(cx + 4.5, topY + 14.5, cx + 7.5, topY + 13.3);
  }
}

function drawPhoneIcon(doc: JsPdfInstance, x: number, y: number) {
  doc.setDrawColor(59, 30, 17);
  doc.setLineWidth(0.65);
  doc.roundedRect(x, y, 4.4, 7.6, 1.1, 1.1, 'S');
  doc.line(x + 1.4, y + 6.3, x + 3, y + 6.3);
}

function drawMailIcon(doc: JsPdfInstance, x: number, y: number) {
  doc.setDrawColor(59, 30, 17);
  doc.setLineWidth(0.65);
  doc.roundedRect(x, y + 0.6, 8.6, 6.2, 0.9, 0.9, 'S');
  doc.line(x + 0.4, y + 1.1, x + 4.3, y + 4.2);
  doc.line(x + 8.2, y + 1.1, x + 4.3, y + 4.2);
}

export async function generateQrDataUrl(url: string): Promise<string> {
  const QRCode = await import('qrcode');
  return QRCode.toDataURL(url, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 420,
    color: {
      dark: '#1D1510',
      light: '#FFFFFF',
    },
  });
}

export async function downloadA3PosterPdf(payload: A3PosterPayload): Promise<void> {
  const { jsPDF } = await import('jspdf');

  // 1. Pre-procesar fotos en paralelo a JPEG nativo (/DCTDecode) con relación de aspecto exacta
  const [logoJpeg, photoMain, photo2, photo3, photo4, qrPng] = await Promise.all([
    renderContainJpegOnWhite('/images/logo-bobis.png', 260, 160),
    renderCoverJpeg(payload.photos[0], 1940, 440, 0.8),
    renderCoverJpeg(payload.photos[1], 920, 405, 0.8),
    renderCoverJpeg(payload.photos[2], 920, 405, 0.8),
    renderCoverJpeg(payload.photos[3], 920, 405, 0.8),
    generateQrDataUrl(payload.qrUrl),
  ]);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a3',
    compress: true,
  });

  const W = 420;
  const H = 297;
  const M = 15;
  const usableW = W - M * 2; // 390 mm

  // Fondo blanco limpio
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, W, H, 'F');

  // ── 1. CABECERA (Logo + INMOBILIARIA F. BOBIS | ZONA) ──
  if (logoJpeg) {
    doc.addImage(logoJpeg, 'JPEG', 48, 6.5, 34, 21, undefined, 'NONE');
  }
  doc.setFont('times', 'normal');
  doc.setFontSize(26);
  doc.setTextColor(59, 30, 17);
  doc.text('INMOBILIARIA F. BOBIS', 86, 20.5);

  // Separador vertical dorado
  doc.setDrawColor(196, 154, 92);
  doc.setLineWidth(0.55);
  doc.line(258, 8.5, 258, 25.5);

  // Zona en mayúsculas
  doc.setFont('times', 'normal');
  doc.setFontSize(17.5);
  doc.setTextColor(59, 30, 17);
  doc.text((payload.zoneLabel || 'MARBELLA').toUpperCase(), 272, 19.5);

  // Línea horizontal dorada bajo cabecera
  doc.setDrawColor(186, 144, 82);
  doc.setLineWidth(0.8);
  doc.line(M, 31, W - M, 31);

  // ── 2. BLOQUE DE 4 FOTOS ──
  const mainY = 35;
  const mainH = 88;
  if (photoMain) {
    doc.addImage(photoMain, 'JPEG', M, mainY, usableW, mainH, undefined, 'NONE');
  } else {
    doc.setFillColor(244, 239, 232);
    doc.rect(M, mainY, usableW, mainH, 'F');
  }

  const subY = mainY + mainH + 3.5; // 126.5 mm
  const subH = 56;
  const gap = 3.5;
  const subW = (usableW - gap * 2) / 3; // 127.67 mm
  const subPhotos = [photo2, photo3, photo4];
  subPhotos.forEach((imgData, idx) => {
    const x = M + idx * (subW + gap);
    if (imgData) {
      doc.addImage(imgData, 'JPEG', x, subY, subW, subH, undefined, 'NONE');
    } else {
      doc.setFillColor(244, 239, 232);
      doc.rect(x, subY, subW, subH, 'F');
    }
  });

  // ── 3. REFERENCIA + LÍNEA DORADA + PASTILLA DE PRECIO ──
  const pricePillW = 166;
  const pricePillH = 22;
  const pricePillX = W - M - pricePillW;
  const pricePillY = 190;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(19);
  doc.setTextColor(59, 30, 17);
  const refText = `Ref. ${payload.refCode}`;
  doc.text(refText, M + 4, pricePillY + 13.5);

  const refWidth = doc.getTextWidth(refText);
  doc.setDrawColor(196, 154, 92);
  doc.setLineWidth(0.55);
  doc.line(M + 10 + refWidth, pricePillY + 11.5, pricePillX - 8, pricePillY + 11.5);

  doc.setFillColor(239, 226, 208);
  doc.roundedRect(pricePillX, pricePillY, pricePillW, pricePillH, 11, 11, 'F');
  doc.setFont('times', 'bold');
  doc.setFontSize(34);
  doc.setTextColor(84, 41, 12);
  doc.text(payload.priceFormatted, pricePillX + pricePillW / 2, pricePillY + 15.2, { align: 'center' });

  // ── 4. FILA DE ICONOS DE CARACTERÍSTICAS ──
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

  const featY = 219;
  const colW = usableW / featureItems.length;
  featureItems.forEach((item, idx) => {
    const cx = M + colW * idx + colW / 2;
    drawFeatureIcon(doc, item.kind, cx, featY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(14.5);
    doc.setTextColor(59, 30, 17);
    doc.text(item.label, cx, featY + 23.5, { align: 'center' });

    if (idx < featureItems.length - 1) {
      const sepX = M + colW * (idx + 1);
      doc.setDrawColor(196, 154, 92);
      doc.setLineWidth(0.5);
      doc.line(sepX, featY + 2, sepX, featY + 24);
    }
  });

  // ── 5. FILA INFERIOR: TELÉFONO | EMAIL | QR REAL ──
  const footY = 266;
  drawPhoneIcon(doc, M + 14, footY - 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(19);
  doc.setTextColor(59, 30, 17);
  doc.text(payload.phone, M + 23, footY + 0.5);

  doc.setDrawColor(196, 154, 92);
  doc.setLineWidth(0.5);
  doc.line(118, footY - 11, 118, footY + 9);

  drawMailIcon(doc, 136, footY - 5.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(18);
  doc.setTextColor(59, 30, 17);
  doc.text(payload.email, 149, footY + 0.5);

  doc.setDrawColor(196, 154, 92);
  doc.setLineWidth(0.5);
  doc.line(292, footY - 11, 292, footY + 9);

  // QR real + texto "Descubre esta propiedad"
  doc.addImage(qrPng, 'PNG', 306, 251, 29, 29, undefined, 'NONE');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13.5);
  doc.setTextColor(59, 30, 17);
  doc.text('Descubre', 340, 261);
  doc.text('esta', 340, 267.5);
  doc.text('propiedad', 340, 274);

  // ── 6. ONDA DORADA SUAVE EN EL BORDE INFERIOR ──
  doc.setFillColor(239, 226, 208);
  doc.lines(
    [
      [140, -9, 280, 7, 420, -3],
      [0, 16],
      [-420, 0],
    ],
    0,
    288,
    [1, 1],
    'F',
    true
  );
  doc.setDrawColor(196, 154, 92);
  doc.setLineWidth(1.1);
  doc.lines([[140, -6, 280, 9, 420, -2]], 0, 289, [1, 1], 'S', false);

  const safeRef = payload.refCode.replace(/[^a-zA-Z0-9_-]+/g, '-');
  doc.save(`Cartel-A3-${safeRef}-Bobis-Marbella.pdf`);
}
