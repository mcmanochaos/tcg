import {
  OP_BUILTIN_CATALOG,
  OP_CARD_BATCH_SIZE,
  getOpSetFromCode,
  isValidOpCardCode,
  mergeOpCardData,
  normalizeOpCardCode,
  parseRawOpCard,
  type RawOptcgApiCard,
} from '../shared/games/onepiece/cardCatalog.ts';
import type { OpCardDefinition } from '../shared/games/onepiece/types.ts';

const OPTCG_API_BASE = 'https://optcgapi.com/api';
const CARD_CACHE_TTL_SECONDS = 86_400; // 24 hours
const IMAGE_CACHE_TTL_SECONDS = 604_800; // 7 days

function getCardCacheRequest(origin: string, code: string): Request {
  return new Request(`${origin}/__op-cache/v1/card/${encodeURIComponent(code)}`);
}

function getImageCacheRequest(origin: string, code: string): Request {
  return new Request(`${origin}/__op-cache/v1/img/${encodeURIComponent(code)}`);
}

async function fetchCardFromUpstream(code: string): Promise<OpCardDefinition | null> {
  const isStarter = code.startsWith('ST');
  const endpoints = isStarter
    ? [`${OPTCG_API_BASE}/decks/card/${encodeURIComponent(code)}/`, `${OPTCG_API_BASE}/sets/card/${encodeURIComponent(code)}/`]
    : [`${OPTCG_API_BASE}/sets/card/${encodeURIComponent(code)}/`, `${OPTCG_API_BASE}/decks/card/${encodeURIComponent(code)}/`];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'MesaTCG-OnePiece/0.2',
        },
      });
      if (!res.ok) continue;
      const payload = (await res.json()) as RawOptcgApiCard | RawOptcgApiCard[];
      const raw = Array.isArray(payload) ? payload[0] : payload;
      if (!raw || !raw.card_set_id) continue;
      const parsed = parseRawOpCard(raw);
      return mergeOpCardData(parsed, OP_BUILTIN_CATALOG[code]);
    } catch {
      // Try next endpoint
    }
  }
  return null;
}

/**
 * Proxies and caches One Piece card lookups by code (`ST01-001`, `OP01-016`, etc.).
 * Supports POST `{ codes: string[] }` and GET `?codes=ST01-001,OP01-016`.
 */
export async function handleOnePieceCards(request: Request): Promise<Response> {
  const url = new URL(request.url);
  let rawCodes: string[] = [];

  if (request.method === 'GET') {
    const param = url.searchParams.get('codes') ?? '';
    rawCodes = param
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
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
    new Set(rawCodes.map(normalizeOpCardCode).filter(isValidOpCardCode)),
  ).slice(0, OP_CARD_BATCH_SIZE * 2);

  if (uniqueCodes.length === 0) {
    return Response.json({ cards: [], notFound: [] });
  }

  const cache = caches.default;
  const found: OpCardDefinition[] = [];
  const notFound: string[] = [];

  for (const code of uniqueCodes) {
    const cacheKey = getCardCacheRequest(url.origin, code);
    const cached = await cache.match(cacheKey);
    if (cached) {
      const def = (await cached.json()) as OpCardDefinition;
      found.push(mergeOpCardData(def, OP_BUILTIN_CATALOG[code]));
      continue;
    }

    const upstream = await fetchCardFromUpstream(code);
    if (upstream) {
      found.push(upstream);
      await cache.put(
        cacheKey,
        new Response(JSON.stringify(upstream), {
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': `public, max-age=${CARD_CACHE_TTL_SECONDS}`,
          },
        }),
      );
      continue;
    }

    const builtin = OP_BUILTIN_CATALOG[code];
    if (builtin) {
      found.push(builtin);
    } else {
      notFound.push(code);
    }
  }

  return Response.json(
    { cards: found, notFound },
    {
      headers: {
        'Cache-Control': 'public, max-age=300',
      },
    },
  );
}

/**
 * Proxies and caches One Piece card images via Cloudflare edge cache
 * to avoid CORS issues and excessive hotlinking to community hosts.
 */
export async function handleOnePieceImage(request: Request, rawCode: string): Promise<Response> {
  const code = normalizeOpCardCode(rawCode.replace(/\.(webp|png|jpg)$/i, ''));
  if (!isValidOpCardCode(code)) {
    return new Response('Invalid card code', { status: 400 });
  }

  const origin = new URL(request.url).origin;
  const cache = caches.default;
  const cacheKey = getImageCacheRequest(origin, code);
  const cached = await cache.match(cacheKey);
  if (cached) {
    return cached;
  }

  const setCode = getOpSetFromCode(code);
  const candidates = [
    `https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/one-piece/${encodeURIComponent(setCode)}/${encodeURIComponent(code)}_EN.webp`,
    `https://en.onepiece-cardgame.com/images/cardlist/card/${encodeURIComponent(code)}.png`,
  ];

  for (const imageUrl of candidates) {
    try {
      const upstream = await fetch(imageUrl, {
        headers: {
          'User-Agent': 'MesaTCG-OnePiece/0.2',
        },
      });
      if (!upstream.ok) continue;
      const contentType = upstream.headers.get('content-type') ?? 'image/webp';
      if (!contentType.startsWith('image/')) continue;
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
    } catch {
      // Try fallback image host
    }
  }

  return new Response('Card image not found', {
    status: 404,
    headers: { 'Cache-Control': 'public, max-age=300' },
  });
}
