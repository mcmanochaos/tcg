import {
  SCRYFALL_COLLECTION_BATCH_SIZE,
  SCRYFALL_MIN_DELAY_MS,
  SCRYFALL_USER_AGENT,
  chunkScryfallIdentifiers,
  getCardLookupKeys,
  normalizeCardId,
  parseScryfallCard,
  type RawScryfallCard,
  type ScryfallIdentifier,
} from '../shared/games/edh/scryfall.ts';
import type { CardDefinition } from '../shared/games/edh/types.ts';

const SCRYFALL_API_BASE = 'https://api.scryfall.com';
const CACHE_TTL_SECONDS = 86_400; // 24 hours

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getCacheKeyUrl(origin: string, identifier: ScryfallIdentifier): string {
  if ('id' in identifier) {
    return `${origin}/__scryfall-cache/v2/id/${encodeURIComponent(identifier.id.toLowerCase())}`;
  }
  if ('set' in identifier) {
    return `${origin}/__scryfall-cache/v2/cn/${encodeURIComponent(identifier.set.toLowerCase())}/${encodeURIComponent(identifier.collector_number.toLowerCase())}`;
  }
  return `${origin}/__scryfall-cache/v2/name/${encodeURIComponent(normalizeCardId(identifier.name))}`;
}

export async function handleScryfallCollection(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return Response.json({ error: 'Método não permitido.' }, { status: 405 });
  }

  let body: { identifiers?: ScryfallIdentifier[] };
  try {
    body = (await request.json()) as { identifiers?: ScryfallIdentifier[] };
  } catch {
    return Response.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const rawIdentifiers = Array.isArray(body.identifiers) ? body.identifiers : [];
  if (rawIdentifiers.length === 0) {
    return Response.json({ cards: [], notFound: [] });
  }
  if (rawIdentifiers.length > 250) {
    return Response.json({ error: 'Limite de 250 identificadores por requisição.' }, { status: 400 });
  }

  const origin = new URL(request.url).origin;
  const cache = caches.default;
  const found: CardDefinition[] = [];
  const missing: ScryfallIdentifier[] = [];

  for (const ident of rawIdentifiers) {
    const key = new Request(getCacheKeyUrl(origin, ident));
    const cached = await cache.match(key);
    if (cached) {
      const def = (await cached.json()) as CardDefinition;
      found.push(def);
    } else {
      missing.push(ident);
    }
  }

  const notFound: ScryfallIdentifier[] = [];
  const batches = chunkScryfallIdentifiers(missing, SCRYFALL_COLLECTION_BATCH_SIZE);

  for (let i = 0; i < batches.length; i++) {
    if (i > 0) {
      await sleep(SCRYFALL_MIN_DELAY_MS);
    }

    const res = await fetch(`${SCRYFALL_API_BASE}/cards/collection`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': SCRYFALL_USER_AGENT,
      },
      body: JSON.stringify({ identifiers: batches[i] }),
    });

    if (!res.ok) {
      console.error(
        JSON.stringify({
          message: 'scryfall collection batch failed',
          status: res.status,
          batchIndex: i,
        }),
      );
      notFound.push(...batches[i]);
      continue;
    }

    const payload = (await res.json()) as {
      data?: RawScryfallCard[];
      not_found?: ScryfallIdentifier[];
    };

    if (Array.isArray(payload.data)) {
      for (const rawCard of payload.data) {
        const def = parseScryfallCard(rawCard);
        found.push(def);

        const responsePayload = JSON.stringify(def);
        const cacheHeaders = {
          'Content-Type': 'application/json',
          'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}`,
        };
        for (const lookupKey of getCardLookupKeys(def)) {
          const faceKey = new Request(
            `${origin}/__scryfall-cache/v2/name/${encodeURIComponent(lookupKey)}`,
          );
          await cache.put(faceKey, new Response(responsePayload, { headers: cacheHeaders }));
        }
        if (def.setCode && def.collectorNumber) {
          const cnKey = new Request(
            getCacheKeyUrl(origin, { set: def.setCode, collector_number: def.collectorNumber }),
          );
          await cache.put(cnKey, new Response(responsePayload, { headers: cacheHeaders }));
        }
      }
    }

    if (Array.isArray(payload.not_found)) {
      notFound.push(...payload.not_found);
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

export async function handleScryfallNamed(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const fuzzy = url.searchParams.get('fuzzy')?.trim();
  if (!fuzzy) {
    return Response.json({ error: 'Parâmetro "fuzzy" é obrigatório.' }, { status: 400 });
  }

  const cache = caches.default;
  const key = new Request(getCacheKeyUrl(url.origin, { name: fuzzy }));
  const cached = await cache.match(key);
  if (cached) {
    return new Response(cached.body, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}`,
      },
    });
  }

  const upstream = await fetch(
    `${SCRYFALL_API_BASE}/cards/named?fuzzy=${encodeURIComponent(fuzzy)}`,
    {
      headers: {
        Accept: 'application/json',
        'User-Agent': SCRYFALL_USER_AGENT,
      },
    },
  );

  if (!upstream.ok) {
    return Response.json(
      { error: 'Carta não encontrada na Scryfall.' },
      { status: upstream.status },
    );
  }

  const raw = (await upstream.json()) as RawScryfallCard;
  const def = parseScryfallCard(raw);
  const responseBody = JSON.stringify(def);

  await cache.put(
    key,
    new Response(responseBody, {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}`,
      },
    }),
  );

  return new Response(responseBody, {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}`,
    },
  });
}
