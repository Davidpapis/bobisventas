export interface WindowCardPdfInput {
  refCode: string;
  title: string;
  zone: string;
  typeLabel: string;
  priceFormatted: string;
  bedrooms: number;
  bathrooms: number;
  builtSqm: number;
  beachfront: boolean;
  seaView: boolean;
  hasPool: boolean;
  hasGarage: boolean;
  description: string;
  features: string[];
  mainImage: string;
  extraImages: string[];
  officeAddress: string;
  officePhone: string;
  officeEmail: string;
  website: string;
  withLogo: boolean;
}

/**
 * Convierte cualquier imagen (WebP/PNG/JPG) a JPEG nativo (/DCTDecode) recortada
 * al centro (object-fit: cover) en <canvas> al tamaño exacto de impresión.
 */
async function imageUrlToCoverJpeg(
  url: string,
  targetW: number,
  targetH: number,
  quality: number,
  bgHex = '#ffffff',
  contain = false
): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { mode: 'cors', cache: 'no-cache' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('No se pudo decodificar la imagen'));
        el.src = objectUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, targetW, targetH);

      const srcRatio = img.naturalWidth / img.naturalHeight;
      const dstRatio = targetW / targetH;

      if (contain) {
        let drawW = targetW;
        let drawH = targetH;
        if (srcRatio > dstRatio) {
          drawH = targetW / srcRatio;
        } else {
          drawW = targetH * srcRatio;
        }
        const dx = (targetW - drawW) / 2;
        const dy = (targetH - drawH) / 2;
        ctx.drawImage(img, dx, dy, drawW, drawH);
      } else {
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
      }

      return canvas.toDataURL('image/jpeg', quality);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}

// Elimina emojis UTF-8 de 4 bytes incompatibles con la fuente helvetica de jsPDF
function cleanPdfText(input: string): string {
  return input
    .replace(/[\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function downloadWindowCardPdf(data: WindowCardPdfInput): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = 210;
  const pageH = 297;
  const margin = 14;
  const contentW = pageW - margin * 2;

  // Fondo blanco limpio
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');

  // 1. CABECERA (Con Logo Bobis vs Marca Blanca)
  if (data.withLogo) {
    doc.setFillColor(36, 34, 32); // #242220 Carbón arquitectónico neutro
    doc.rect(0, 0, pageW, 28, 'F');
    doc.setFillColor(201, 157, 78); // Línea dorada corporativa
    doc.rect(0, 28, pageW, 1.2, 'F');

    const logoJpeg = await imageUrlToCoverJpeg('/images/logo-bobis.png', 360, 240, 0.82, '#242220', true);
    if (logoJpeg) {
      doc.addImage(logoJpeg, 'JPEG', margin, 3.5, 31, 21, 'bobis-logo', 'NONE');
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(226, 198, 146);
    doc.text('MARBELLA · DESDE 1975', margin + 35, 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(235, 232, 226);
    doc.text('REAL ESTATE · PRIMERA LINEA Y CENTRO', margin + 35, 18);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(226, 198, 146);
    doc.text(cleanPdfText(data.officePhone), pageW - margin, 10.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(240, 238, 234);
    doc.text(cleanPdfText(data.officeEmail), pageW - margin, 16, { align: 'right' });
    doc.setTextColor(195, 190, 182);
    doc.text(cleanPdfText(data.website), pageW - margin, 21.5, { align: 'right' });
  } else {
    doc.setFillColor(245, 241, 233); // #F5F1E9 Piedra cálida neutra (Marca Blanca)
    doc.rect(0, 0, pageW, 24, 'F');
    doc.setFillColor(201, 157, 78);
    doc.rect(0, 24, pageW, 1, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(138, 106, 22);
    doc.text('EXCLUSIVE REAL ESTATE · MARBELLA', margin, 10);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(31, 29, 26);
    doc.text(cleanPdfText(`${data.zone}, Marbella`), margin, 17.5);

    doc.setFillColor(36, 34, 32);
    doc.roundedRect(pageW - margin - 34, 7.5, 34, 9, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(226, 198, 146);
    doc.text(cleanPdfText(`REF ${data.refCode}`), pageW - margin - 17, 13.3, { align: 'center' });
  }

  let cursorY = data.withLogo ? 34 : 30;

  // 2. PORTADA GRANDE (1200x660 px JPEG /DCTDecode calidad 0.78)
  const mainH = 92;
  const mainJpeg = await imageUrlToCoverJpeg(data.mainImage, 1200, 660, 0.78);
  if (mainJpeg) {
    doc.addImage(mainJpeg, 'JPEG', margin, cursorY, contentW, mainH, 'main-photo', 'NONE');
  } else {
    doc.setFillColor(240, 236, 228);
    doc.rect(margin, cursorY, contentW, mainH, 'F');
  }

  // Etiqueta REF arriba izquierda sobre la foto
  doc.setFillColor(29, 27, 25);
  doc.roundedRect(margin + 4, cursorY + 4, 28, 7.5, 1.2, 1.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(226, 198, 146);
  doc.text(cleanPdfText(`REF ${data.refCode}`), margin + 18, cursorY + 9, { align: 'center' });

  // Etiqueta Precio abajo derecha sobre la foto
  const priceText = cleanPdfText(data.priceFormatted);
  const priceBoxW = Math.max(44, priceText.length * 3.4 + 10);
  doc.setFillColor(29, 27, 25);
  doc.roundedRect(margin + contentW - priceBoxW - 4, cursorY + mainH - 14, priceBoxW, 10.5, 1.5, 1.5, 'F');
  doc.setDrawColor(201, 157, 78);
  doc.setLineWidth(0.4);
  doc.roundedRect(margin + contentW - priceBoxW - 4, cursorY + mainH - 14, priceBoxW, 10.5, 1.5, 1.5, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(255, 255, 255);
  doc.text(priceText, margin + contentW - priceBoxW / 2 - 4, cursorY + mainH - 7, { align: 'center' });

  cursorY += mainH + 3.5;

  // 3. TIRA DE 3 FOTOS SECUNDARIAS (640x480 px JPEG /DCTDecode calidad 0.75)
  const extras = data.extraImages.slice(0, 3);
  if (extras.length > 0) {
    const gap = 3;
    const thumbW = (contentW - gap * 2) / 3;
    const thumbH = 38;
    const jpegs = await Promise.all(extras.map((u) => imageUrlToCoverJpeg(u, 640, 480, 0.75)));
    jpegs.forEach((jpg, idx) => {
      const x = margin + idx * (thumbW + gap);
      if (jpg) {
        doc.addImage(jpg, 'JPEG', x, cursorY, thumbW, thumbH, `extra-${idx}`, 'NONE');
      }
    });
    cursorY += thumbH + 6;
  } else {
    cursorY += 4;
  }

  // 4. ZONA + TIPOLOGÍA + TÍTULO
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(138, 106, 22);
  doc.text(cleanPdfText(`${data.zone.toUpperCase()} · MARBELLA`), margin, cursorY);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(92, 88, 82);
  doc.text(cleanPdfText(data.typeLabel), pageW - margin, cursorY, { align: 'right' });

  cursorY += 6.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  doc.setTextColor(31, 29, 26);
  const titleLines = doc.splitTextToSize(cleanPdfText(data.title), contentW).slice(0, 2);
  doc.text(titleLines, margin, cursorY);
  cursorY += titleLines.length * 6.5 + 3;

  // 5. CAJA DE 4 ESPECIFICACIONES CLAVE
  doc.setFillColor(245, 241, 233);
  doc.setDrawColor(230, 225, 216);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, cursorY, contentW, 18, 2, 2, 'FD');

  const extrasList = [
    data.beachfront ? '1a Linea' : '',
    data.hasPool ? 'Piscina' : '',
    data.hasGarage ? 'Garaje' : '',
    !data.beachfront && data.seaView ? 'Vistas Mar' : '',
  ]
    .filter(Boolean)
    .slice(0, 2)
    .join(' · ') || 'Exclusiva';

  const specs = [
    { label: 'DORMITORIOS', value: String(data.bedrooms) },
    { label: 'BANOS', value: String(data.bathrooms) },
    { label: 'CONSTRUIDOS', value: data.builtSqm > 0 ? `${data.builtSqm} m2` : '-' },
    { label: 'DESTACADO', value: extrasList },
  ];

  const colW = contentW / 4;
  specs.forEach((s, i) => {
    const cx = margin + i * colW + colW / 2;
    if (i > 0) {
      doc.setDrawColor(220, 214, 204);
      doc.line(margin + i * colW, cursorY + 3, margin + i * colW, cursorY + 15);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(138, 106, 22);
    doc.text(s.label, cx, cursorY + 6.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(i === 3 ? 9.5 : 12.5);
    doc.setTextColor(31, 29, 26);
    doc.text(cleanPdfText(s.value), cx, cursorY + 13.8, { align: 'center' });
  });

  cursorY += 24;

  // 6. DESCRIPCIÓN LIMPIA
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(75, 71, 65);
  const descLines = doc.splitTextToSize(cleanPdfText(data.description), contentW).slice(0, 6);
  doc.text(descLines, margin, cursorY);
  cursorY += descLines.length * 4.7 + 4;

  // 7. EXTRAS Y CALIDADES (en línea compacta sin desbordar A4)
  if (data.features.length > 0 && cursorY < 268) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(138, 106, 22);
    doc.text('CALIDADES Y EXTRAS', margin, cursorY);
    cursorY += 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(40, 37, 34);
    const featText = data.features
      .slice(0, 10)
      .map((f) => `• ${cleanPdfText(f)}`)
      .join('   ');
    const featLines = doc.splitTextToSize(featText, contentW).slice(0, 2);
    doc.text(featLines, margin, cursorY);
  }

  // 8. PIE DE PÁGINA A4
  doc.setDrawColor(201, 157, 78);
  doc.setLineWidth(0.4);
  doc.line(margin, pageH - 16, pageW - margin, pageH - 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(92, 88, 82);
  if (data.withLogo) {
    doc.text(cleanPdfText(data.officeAddress), margin, pageH - 10);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(31, 29, 26);
    doc.text(cleanPdfText(`${data.officePhone} · ${data.officeEmail}`), pageW - margin, pageH - 10, {
      align: 'right',
    });
  } else {
    doc.text(cleanPdfText(`Ref. ${data.refCode} · ${data.zone}, Marbella`), margin, pageH - 10);
    doc.text('Informacion orientativa no contractual · Sujeta a disponibilidad', pageW - margin, pageH - 10, {
      align: 'right',
    });
  }

  const suffix = data.withLogo ? 'ConLogo' : 'SinLogo';
  const safeRef = cleanPdfText(data.refCode).replace(/[^A-Za-z0-9_-]+/g, '_') || 'Propiedad';
  doc.save(`WindowCard_${safeRef}_${suffix}.pdf`);
}
