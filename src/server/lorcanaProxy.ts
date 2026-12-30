import {
  LORCANA_UPSTREAM_DELAY_MS,
  normalizeLorcanaLookupKey,
  normalizeLorcanaLooseKey,
  parseLorcastCard,
  type RawLorcastCard,
} from '../shared/games/lorcana/cardCatalog.ts';
import type { LorcanaCardDefinition } from '../shared/games/lorcana/types.ts';

const LORCAST_API_BASE = 'https://api.lorcast.com/v0';
const USER_AGENT = 'MesaTCG-Lorcana/0.2';
const CACHE_TTL_SECONDS = 86400; // 24 hours
const MAX_QUERIES_PER_REQUEST = 25;

export interface LorcanaCardQuery {
  fullName?: string;
  name?: string;
  version?: string;
  setCode?: string;
  collectorNumber?: string;
}

let lastUpstreamCallMs = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function paceUpstream(): Promise<void> {
  const elapsed = Date.now() - lastUpstreamCallMs;
  if (elapsed < LORCANA_UPSTREAM_DELAY_MS) {
    await sleep(LORCANA_UPSTREAM_DELAY_MS - elapsed);
  }
  lastUpstreamCallMs = Date.now();
}

function getDefaultCache(): Cache | null {
  try {
    const maybeCaches = caches as unknown as { default?: Cache };
    return maybeCaches?.default ?? null;
  } catch {
    return null;
  }
}

function buildTargetFullName(query: LorcanaCardQuery): string {
  if (query.fullName?.trim()) return query.fullName.trim();
  const name = query.name?.trim() ?? '';
  const version = query.version?.trim() ?? '';
  if (name && version) return `${name} - ${version}`;
  return name;
}

function buildCacheKey(query: LorcanaCardQuery): string {
  const target = buildTargetFullName(query);
  if (query.setCode && query.collectorNumber) {
    return `https://cache.mesatcg.internal/lorcana/card?set=${encodeURIComponent(query.setCode.toLowerCase())}&num=${encodeURIComponent(query.collectorNumber.toLowerCase())}`;
  }
  return `https://cache.mesatcg.internal/lorcana/card?name=${encodeURIComponent(normalizeLorcanaLookupKey(target))}`;
}

async function fetchJson(url: string): Promise<unknown | null> {
  await paceUpstream();
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function pickBestLorcastMatch(
  rawResults: RawLorcastCard[],
  query: LorcanaCardQuery,
): LorcanaCardDefinition | null {
  const parsed = rawResults
    .map((raw) => parseLorcastCard(raw))
    .filter((card): card is LorcanaCardDefinition => Boolean(card));
  if (parsed.length === 0) return null;

  const targetFullName = buildTargetFullName(query);
  const exactKey = normalizeLorcanaLookupKey(targetFullName);
  const looseKey = normalizeLorcanaLooseKey(targetFullName);
  const nameKey = query.name ? normalizeLorcanaLooseKey(query.name) : '';

  const exactHit = parsed.find((c) => normalizeLorcanaLookupKey(c.fullName) === exactKey);
  if (exactHit) return exactHit;

  const looseHit = parsed.find((c) => normalizeLorcanaLooseKey(c.fullName) === looseKey);
  if (looseHit) return looseHit;

  if (!query.version && nameKey) {
    const byName = parsed.find((c) => normalizeLorcanaLooseKey(c.name) === nameKey);
    if (byName) return byName;
  }

  if (parsed.length === 1) return parsed[0];
  return null;
}

async function fetchLorcastCardSingle(
  query: LorcanaCardQuery,
): Promise<LorcanaCardDefinition | null> {
  const targetFullName = buildTargetFullName(query);
  if (!targetFullName && !(query.setCode && query.collectorNumber)) {
    return null;
  }

  const cache = getDefaultCache();
  const cacheReq = new Request(buildCacheKey(query), { method: 'GET' });
  if (cache) {
    const hit = await cache.match(cacheReq);
    if (hit) {
      try {
        return (await hit.json()) as LorcanaCardDefinition;
      } catch {
        // Ignore corrupt cache entry
      }
    }
  }

  let found: LorcanaCardDefinition | null = null;

  // 1) Try exact set + collector number when provided
  if (query.setCode && query.collectorNumber) {
    const setUrl = `${LORCAST_API_BASE}/cards/${encodeURIComponent(query.setCode)}/${encodeURIComponent(query.collectorNumber)}`;
    const raw = (await fetchJson(setUrl)) as RawLorcastCard | null;
    if (raw) {
      found = parseLorcastCard(raw);
    }
  }

  // 2) Search by fullName
  if (!found && targetFullName) {
    const searchUrl = `${LORCAST_API_BASE}/cards/search?q=${encodeURIComponent(targetFullName)}&unique=cards`;
    const payload = (await fetchJson(searchUrl)) as { results?: RawLorcastCard[] } | null;
    const results = Array.isArray(payload?.results) ? payload.results : [];
    found = pickBestLorcastMatch(results, query);
  }

  // 3) Fallback search by base name only when version had punctuation/spacing mismatch
  if (!found && query.name && query.version) {
    const searchUrl = `${LORCAST_API_BASE}/cards/search?q=${encodeURIComponent(query.name.trim())}&unique=cards`;
    const payload = (await fetchJson(searchUrl)) as { results?: RawLorcastCard[] } | null;
    const results = Array.isArray(payload?.results) ? payload.results : [];
    found = pickBestLorcastMatch(results, query);
  }

  if (found && cache) {
    const toStore = new Response(JSON.stringify(found), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}`,
      },
    });
    await cache.put(cacheReq, toStore);
  }

  return found;
}

function splitNameVersion(raw: string): { name: string; version?: string; fullName: string } {
  const normalized = raw.trim().replace(/\s+[–—-]\s+/g, ' - ').replace(/\s+/g, ' ');
  const parts = normalized.split(' - ');
  if (parts.length >= 2 && parts.slice(1).join(' - ').trim()) {
    const name = parts[0].trim();
    const version = parts.slice(1).join(' - ').trim();
    return { name, version, fullName: `${name} - ${version}` };
  }
  return { name: normalized, fullName: normalized };
}

export async function handleLorcanaCards(request: Request): Promise<Response> {
  let queries: LorcanaCardQuery[] = [];

  if (request.method === 'GET') {
    const url = new URL(request.url);
    const setCode = url.searchParams.get('set') ?? undefined;
    const collectorNumber = url.searchParams.get('number') ?? undefined;
    const q = url.searchParams.get('q') ?? '';
    if (setCode && collectorNumber) {
      queries = [{ setCode, collectorNumber, fullName: q || `${setCode}-${collectorNumber}` }];
    } else if (q.trim()) {
      const parsed = splitNameVersion(q);
      queries = [{ name: parsed.name, version: parsed.version, fullName: parsed.fullName }];
    }
  } else if (request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as {
      queries?: LorcanaCardQuery[];
    };
    if (Array.isArray(body.queries)) {
      queries = body.queries.slice(0, MAX_QUERIES_PER_REQUEST);
    }
  } else {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const cards: Record<string, LorcanaCardDefinition> = {};
  const notFound: string[] = [];

  for (const rawQuery of queries) {
    const targetFullName = buildTargetFullName(rawQuery);
    const normalizedQuery: LorcanaCardQuery =
      rawQuery.name || !targetFullName
        ? rawQuery
        : { ...rawQuery, ...splitNameVersion(targetFullName) };

    const card = await fetchLorcastCardSingle(normalizedQuery);
    const label = targetFullName || `${rawQuery.setCode ?? ''}-${rawQuery.collectorNumber ?? ''}`;
    if (card) {
      cards[normalizeLorcanaLookupKey(card.fullName)] = card;
      if (targetFullName) {
        cards[normalizeLorcanaLookupKey(targetFullName)] = card;
      }
    } else if (label) {
      notFound.push(label);
    }
  }

  return Response.json(
    { cards, notFound },
    {
      headers: {
        'Cache-Control': 'public, max-age=3600',
      },
    },
  );
}
