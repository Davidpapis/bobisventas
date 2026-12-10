import type { APIRoute } from 'astro';
import { z } from 'astro/zod';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../../../lib/owners-store';

export const prerender = false;

const GenerateCopySchema = z.object({
  mode: z.enum(['generate', 'improve']).optional().default('generate'),
  propertyType: z.string().trim().max(40).optional().default('apartment'),
  zone: z.string().trim().max(120).optional().default('Marbella'),
  priceEur: z.coerce.number().min(0).optional().default(0),
  bedrooms: z.coerce.number().min(0).max(30).optional().default(0),
  bathrooms: z.coerce.number().min(0).max(30).optional().default(0),
  builtSqm: z.coerce.number().min(0).max(20000).optional().default(0),
  terraceSqm: z.coerce.number().min(0).max(10000).optional().default(0),
  beachfront: z.boolean().optional().default(false),
  seaView: z.boolean().optional().default(false),
  hasPool: z.boolean().optional().default(false),
  hasGarage: z.boolean().optional().default(false),
  currentTitle: z.string().trim().max(240).optional().default(''),
  currentDescription: z.string().trim().max(4000).optional().default(''),
});

type GenerateCopyInput = z.infer<typeof GenerateCopySchema>;

interface CopyOutput {
  titleEs: string;
  titleEn: string;
  descriptionEs: string;
  descriptionEn: string;
}

const TYPE_LABELS: Record<string, { es: string; en: string }> = {
  apartment: { es: 'Apartamento', en: 'Apartment' },
  penthouse: { es: 'Ático', en: 'Penthouse' },
  duplex: { es: 'Dúplex', en: 'Duplex' },
  studio: { es: 'Estudio', en: 'Studio' },
  villa: { es: 'Villa', en: 'Villa' },
  townhouse: { es: 'Casa Adosada', en: 'Townhouse' },
  commercial: { es: 'Local Comercial', en: 'Commercial Property' },
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function buildFallbackCopy(input: GenerateCopyInput): CopyOutput {
  const typeInfo = TYPE_LABELS[input.propertyType] || { es: 'Propiedad', en: 'Property' };
  const zone = input.zone || 'Marbella';

  const highlightsEs: string[] = [];
  const highlightsEn: string[] = [];
  if (input.beachfront) {
    highlightsEs.push('primera línea de playa');
    highlightsEn.push('beachfront');
  } else if (input.seaView) {
    highlightsEs.push('vistas al mar');
    highlightsEn.push('sea views');
  }
  if (input.terraceSqm > 0) {
    highlightsEs.push(`amplia terraza de ${input.terraceSqm} m²`);
    highlightsEn.push(`${input.terraceSqm} sqm terrace`);
  }
  if (input.hasPool) {
    highlightsEs.push('piscina');
    highlightsEn.push('swimming pool');
  }
  if (input.hasGarage) {
    highlightsEs.push('garaje');
    highlightsEn.push('private garage');
  }

  const featureSuffixEs = highlightsEs.length > 0 ? ` con ${highlightsEs[0]}` : '';
  const featureSuffixEn = highlightsEn.length > 0 ? ` with ${highlightsEn[0]}` : '';

  const titleEs = `${typeInfo.es} en ${zone}${featureSuffixEs}`.slice(0, 120);
  const titleEn = `${typeInfo.en} in ${zone}${featureSuffixEn}`.slice(0, 120);

  const dimsEs = [
    input.bedrooms > 0 ? `${input.bedrooms} dormitorio${input.bedrooms === 1 ? '' : 's'}` : '',
    input.bathrooms > 0 ? `${input.bathrooms} baño${input.bathrooms === 1 ? '' : 's'}` : '',
    input.builtSqm > 0 ? `${input.builtSqm} m² construidos` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const dimsEn = [
    input.bedrooms > 0 ? `${input.bedrooms} bedroom${input.bedrooms === 1 ? '' : 's'}` : '',
    input.bathrooms > 0 ? `${input.bathrooms} bathroom${input.bathrooms === 1 ? '' : 's'}` : '',
    input.builtSqm > 0 ? `${input.builtSqm} sqm built` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const descriptionEs = [
    `Magnífico ${typeInfo.es.toLowerCase()} ubicado en ${zone}, Marbella${dimsEs ? `, con ${dimsEs}` : ''}. Una vivienda pensada para disfrutar del estilo de vida mediterráneo en una de las zonas más demandadas de la Costa del Sol.`,
    highlightsEs.length > 0
      ? `Entre sus prestaciones destacan ${highlightsEs.join(', ')}, además de una cómoda distribución y excelentes calidades.`
      : `Ofrece espacios luminosos, una distribución muy funcional y acceso cercano a servicios, comercios, restaurantes y playas.`,
    `Contacte con Inmobiliaria F. Bobis para ampliar información o concertar una visita privada.`,
  ].join('\n\n');

  const descriptionEn = [
    `Exceptional ${typeInfo.en.toLowerCase()} located in ${zone}, Marbella${dimsEn ? `, featuring ${dimsEn}` : ''}. Designed to enjoy the Mediterranean lifestyle in one of the most sought-after areas of the Costa del Sol.`,
    highlightsEn.length > 0
      ? `Key highlights include ${highlightsEn.join(', ')}, alongside a well-proportioned layout and refined finishes.`
      : `Offers bright living areas, a practical layout, and convenient access to amenities, dining, and the beach.`,
    `Contact F. Bobis Real Estate for further details or to arrange a private viewing.`,
  ].join('\n\n');

  return { titleEs, titleEn, descriptionEs, descriptionEn };
}

export const POST: APIRoute = async ({ cookies, request }) => {
  if (!verifySessionToken(cookies.get(SESSION_COOKIE_NAME)?.value)) {
    return json({ ok: false, error: 'Acceso no autorizado' }, 401);
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return json({ ok: false, error: 'Cuerpo JSON no válido' }, 400);
  }

  const parsed = GenerateCopySchema.safeParse(raw);
  if (!parsed.success) {
    return json({ ok: false, error: parsed.error.issues[0]?.message || 'Datos inválidos' }, 400);
  }

  const input = parsed.data;
  if (input.mode === 'improve' && !input.currentTitle && !input.currentDescription) {
    return json(
      { ok: false, error: 'Escribe primero un título o una descripción para poder mejorarlos.' },
      400
    );
  }

  const apiKey = (process.env.GEMINI_API_KEY || import.meta.env.GEMINI_API_KEY || '').trim();

  if (!apiKey) {
    return json({
      ok: true,
      source: 'fallback',
      ...buildFallbackCopy(input),
    });
  }

  const typeInfo = TYPE_LABELS[input.propertyType] || { es: input.propertyType, en: input.propertyType };
  const facts = [
    `Tipología: ${typeInfo.es} (${typeInfo.en})`,
    `Zona: ${input.zone || 'Marbella'}`,
    input.priceEur > 0 ? `Precio orientativo (NO lo menciones literalmente en el título): ${input.priceEur.toLocaleString('es-ES')} €` : '',
    input.bedrooms > 0 ? `Dormitorios: ${input.bedrooms}` : '',
    input.bathrooms > 0 ? `Baños: ${input.bathrooms}` : '',
    input.builtSqm > 0 ? `Superficie construida: ${input.builtSqm} m²` : '',
    input.terraceSqm > 0 ? `Superficie de terraza: ${input.terraceSqm} m²` : '',
    input.beachfront ? 'Primera línea de playa: Sí' : '',
    input.seaView ? 'Vistas al mar: Sí' : '',
    input.hasPool ? 'Piscina: Sí' : '',
    input.hasGarage ? 'Garaje: Sí' : '',
    input.currentTitle ? `Borrador/nota de título del agente: ${input.currentTitle}` : '',
    input.currentDescription ? `Notas o descripción actual del agente para mejorar/enriquecer: ${input.currentDescription}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const prompt =
    input.mode === 'improve'
      ? `Eres editor inmobiliario senior de "Inmobiliaria F. Bobis" (Marbella desde 1975).
TU TAREA: Revisar y MEJORAR el título y la descripción actuales escritos por el agente, elevando su estilo a prosa editorial de lujo en Marbella, corrigiendo ortografía/gramática y creando también la versión equivalente en inglés.

REGLAS ESTRICTAS PARA MEJORAR:
1. Devuelve ÚNICAMENTE un JSON válido con las claves exactas: "titleEs", "titleEn", "descriptionEs", "descriptionEn".
2. CONSERVA TODOS los datos reales que mencionó el agente (edificio, calidades, reformas, orientación, terraza, garaje, distancias, entorno) sin omitir información útil.
3. NO inventes características ni extras que no estén ni en el texto original ni en los datos de la ficha.
4. Títulos ("titleEs" y "titleEn"): entre 45 y 95 caracteres, atractivos y claros, SIN referencia interna (no pongas códigos tipo AP...), SIN precio y SIN emojis.
5. Descripciones ("descriptionEs" y "descriptionEn"): 2 o 3 párrafos bien estructurados y fluidos, separados por doble salto de línea, cerrando con una invitación sobria a contactar con Inmobiliaria F. Bobis / F. Bobis Real Estate para concertar una visita.

DATOS Y TEXTO ACTUAL DEL AGENTE:
${facts}`
      : `Eres redactor inmobiliario senior de "Inmobiliaria F. Bobis" (Marbella desde 1975).
Con los datos reales de la propiedad que aparecen abajo, redacta un título y descripción atractivos en español y su versión equivalente en inglés.

REGLAS ESTRICTAS:
1. Devuelve ÚNICAMENTE un JSON válido con las claves exactas: "titleEs", "titleEn", "descriptionEs", "descriptionEn".
2. Títulos ("titleEs" y "titleEn"): entre 45 y 95 caracteres, elegantes y claros, SIN referencia interna (no pongas códigos tipo AP...), SIN precio y SIN emojis.
3. Descripciones ("descriptionEs" y "descriptionEn"): 2 o 3 párrafos naturales, tono editorial de inmobiliaria consolidada en Marbella, separados por doble salto de línea.
4. Usa SOLO los datos proporcionados. NUNCA inventes características (por ejemplo, no menciones piscina, garaje, vistas al mar o primera línea si no están indicados en los datos).
5. Cierra con una breve invitación sobria a contactar con Inmobiliaria F. Bobis / F. Bobis Real Estate para visita.

DATOS DE LA PROPIEDAD:
${facts}`;

  try {
    const geminiRes = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: {
          'x-goog-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.65,
          },
        }),
      }
    );

    if (!geminiRes.ok) {
      console.error('[Gemini generate-copy HTTP error]', geminiRes.status, await geminiRes.text());
      return json({ ok: true, source: 'fallback', ...buildFallbackCopy(input) });
    }

    const geminiJson = (await geminiRes.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = geminiJson.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const parsedCopy = JSON.parse(cleaned) as Partial<CopyOutput>;
    if (!parsedCopy.titleEs || !parsedCopy.descriptionEs) {
      return json({ ok: true, source: 'fallback', ...buildFallbackCopy(input) });
    }

    const fallback = buildFallbackCopy(input);
    return json({
      ok: true,
      source: 'gemini',
      titleEs: String(parsedCopy.titleEs).trim().slice(0, 140),
      titleEn: String(parsedCopy.titleEn || fallback.titleEn).trim().slice(0, 140),
      descriptionEs: String(parsedCopy.descriptionEs).trim(),
      descriptionEn: String(parsedCopy.descriptionEn || fallback.descriptionEn).trim(),
    });
  } catch (err) {
    console.error('[Gemini generate-copy exception]', err);
    return json({ ok: true, source: 'fallback', ...buildFallbackCopy(input) });
  }
};
