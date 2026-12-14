import type { APIRoute } from 'astro';
import { searchResalesProperties } from '../../../lib/resales-online';
import type { Lang } from '../../../lib/i18n';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const sp = url.searchParams;
  const langParam = sp.get('lang');
  const lang: Lang = langParam === 'en' ? 'en' : 'es';
  const pageRaw = Number(sp.get('page') ?? '1');
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;

  const result = await searchResalesProperties({
    q: sp.get('q') ?? '',
    zone: sp.get('zone') ?? '',
    type: sp.get('type') ?? '',
    minBeds: sp.get('beds') ?? '',
    minPrice: sp.get('minPrice') ?? '',
    maxPrice: sp.get('maxPrice') ?? '',
    onlyPool: sp.get('onlyPool') === '1',
    onlyGarage: sp.get('onlyGarage') === '1',
    onlySeaView: sp.get('onlySeaView') === '1',
    onlyBeachfront: sp.get('onlyBeachfront') === '1',
    sortBy: sp.get('sortBy') ?? 'featured',
    page,
    lang,
  });

  return new Response(JSON.stringify(result), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': result.ok
        ? 'public, s-maxage=300, stale-while-revalidate=600'
        : 'no-store',
    },
  });
};
