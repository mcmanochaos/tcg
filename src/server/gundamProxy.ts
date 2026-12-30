import {
  GUNDAM_BUILTIN_CATALOG,
  GUNDAM_CARD_BATCH_SIZE,
  isValidGundamCode,
  mergeGundamCardData,
  normalizeGundamCode,
  parseRawGcgCard,
  type RawGcgCard,
} from '../shared/games/gundam/cardCatalog.ts';
import type { GundamCardDefinition } from '../shared/games/gundam/types.ts';

const GCG_API_BASE = 'https://api.gcgapi.com/v1';
const CARD_CACHE_TTL_SECONDS = 86_400; // 24 hours
const IMAGE_CACHE_TTL_SECONDS = 604_800; // 7 days
const TOKEN_CODE_RE = /^T-\d{3}$/;

function getCardCacheRequest(origin: string, code: string): Request {
  return new Request(`${origin}/__gundam-cache/v1/card/${encodeURIComponent(code)}`);
}

function getImageCacheRequest(origin: string, code: string): Request {
  return new Request(`${origin}/__gundam-cache/v1/img/${encodeURIComponent(code)}`);
}

async function fetchCardFromUpstream(code: string): Promise<GundamCardDefinition | null> {
  try {
    const res = await fetch(`${GCG_API_BASE}/cards/${encodeURIComponent(code)}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'MesaTCG-Gundam/0.1' },
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as { data?: RawGcgCard } | RawGcgCard;
    const raw = 'data' in payload && payload.data ? payload.data : (payload as RawGcgCard);
    if (!raw || !raw.card_number) return null;
    const parsed = parseRawGcgCard(raw);
    if (!parsed) return null;
    return mergeGundamCardData(parsed, GUNDAM_BUILTIN_CATALOG[code]);
  } catch {
    return null;
  }
}

/**
 * Proxies and caches Gundam card lookups by code (`GD05-002`, `ST01-001`).
 * Data: gcg-api (scraped from Bandai's official card list, ODbL).
 * GET `?codes=GD05-002,GD05-081` or POST `{ codes: string[] }`.
 */
export async function handleGundamCards(request: Request): Promise<Response> {
  const url = new URL(request.url);
  let rawCodes: string[] = [];
  if (request.method === 'GET') {
    rawCodes = (url.searchParams.get('codes') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  } else if (request.method === 'POST') {
    try {
      const body = (await request.json()) as { codes?: unknown };
      if (Array.isArray(body.codes)) {
        rawCodes = body.codes.filter((c): c is string => typeof c === 'string');
      }
    } catch {
      return Response.json({ error: 'JSON inválido.' }, { status: 400 });
    }
  } else {
    return Response.json({ error: 'Método não permitido.' }, { status: 405 });
  }

  const uniqueCodes = Array.from(
    new Set(rawCodes.map(normalizeGundamCode).filter(isValidGundamCode)),
  ).slice(0, GUNDAM_CARD_BATCH_SIZE * 2);
  if (uniqueCodes.length === 0) {
    return Response.json({ cards: {}, notFound: [] });
  }

  const cache = caches.default;
  const cards: Record<string, GundamCardDefinition> = {};
  const notFound: string[] = [];

  for (const code of uniqueCodes) {
    const builtin = GUNDAM_BUILTIN_CATALOG[code];
    if (builtin) {
      cards[code] = builtin;
      continue;
    }
    const cacheKey = getCardCacheRequest(url.origin, code);
    const cached = await cache.match(cacheKey);
    if (cached) {
      cards[code] = (await cached.json()) as GundamCardDefinition;
      continue;
    }
    const upstream = await fetchCardFromUpstream(code);
    if (upstream) {
      cards[code] = upstream;
      await cache.put(
        cacheKey,
        new Response(JSON.stringify(upstream), {
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': `public, max-age=${CARD_CACHE_TTL_SECONDS}`,
          },
        }),
      );
    } else {
      notFound.push(code);
    }
  }

  return Response.json(
    { cards, notFound },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  );
}

/**
 * Proxies Bandai card art (cross-site hotlinks are blocked) through the
 * Worker with edge cache. Image URL pattern is the official one.
 */
export async function handleGundamImage(request: Request, rawCode: string): Promise<Response> {
  const code = normalizeGundamCode(rawCode.replace(/\.(webp|png|jpg)$/i, ''));
  if (!isValidGundamCode(code) && !TOKEN_CODE_RE.test(code)) {
    return new Response('Invalid card code', { status: 400 });
  }
  const origin = new URL(request.url).origin;
  const cache = caches.default;
  const cacheKey = getImageCacheRequest(origin, code);
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const imageUrl = `https://www.gundam-gcg.com/en/images/cards/card/${encodeURIComponent(code)}.webp`;
  try {
    const upstream = await fetch(imageUrl, {
      headers: {
        'User-Agent': 'MesaTCG-Gundam/0.1',
        Referer: 'https://www.gundam-gcg.com/',
      },
    });
    if (upstream.ok) {
      const contentType = upstream.headers.get('content-type') ?? 'image/webp';
      if (contentType.startsWith('image/')) {
        const body = await upstream.arrayBuffer();
        const response = new Response(body, {
          status: 200,
          headers: {
            'Content-Type': contentType,
            'Cache-Control': `public, max-age=${IMAGE_CACHE_TTL_SECONDS}`,
          },
        });
        await cache.put(cacheKey, response.clone());
        return response;
      }
    }
  } catch {
    // fall through to 404
  }
  return new Response('Card image not found', {
    status: 404,
    headers: { 'Cache-Control': 'public, max-age=300' },
  });
}
