import {
  SCRYFALL_COLLECTION_BATCH_SIZE,
  SCRYFALL_MIN_DELAY_MS,
  chunkScryfallIdentifiers,
  createFallbackCardDefinition,
  extractWebpImages,
  getCardLookupKeys,
  hasWebpImages,
  mergeScryfallCardData,
  normalizeCardId,
  parseScryfallCard,
  type RawScryfallCard,
  type ScryfallIdentifier,
} from '../../shared/games/edh/scryfall.ts';
import {
  applyResolvedCardsToStarterDecks,
  getStarterDeckIdentifiers,
} from '../../shared/games/edh/starterDecks.ts';
import type { CardDefinition, SavedDeck } from '../../shared/games/edh/types.ts';

const CACHE_KEY = 'mesatcg:scryfall-cache:v2';
const MAX_CACHE_ENTRIES = 1000;

const memoryCache = new Map<string, CardDefinition>();
const uniqueCachedDefs = new Map<string, CardDefinition>();
let cacheLoaded = false;
let batchQueue: Promise<void> = Promise.resolve();
let lastNetworkBatchAt = 0;
let starterPreloadPromise: Promise<void> | null = null;

function sanitizeCachedDefinition(def: CardDefinition): CardDefinition {
  const faces = Array.isArray(def.faces)
    ? def.faces.map((face) => ({
        ...face,
        imageUris: extractWebpImages(face.imageUris),
      }))
    : [];
  return {
    ...def,
    faces,
  };
}

function indexDefinitionInMap(map: Map<string, CardDefinition>, def: CardDefinition): void {
  for (const key of getCardLookupKeys(def)) {
    map.set(key, def);
  }
  if (def.setCode && def.collectorNumber) {
    map.set(`${def.setCode.toLowerCase()}:${def.collectorNumber.toLowerCase()}`, def);
  }
}

function loadLocalCache(): void {
  if (cacheLoaded) return;
  cacheLoaded = true;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw) as Record<string, CardDefinition>;
    for (const val of Object.values(obj)) {
      if (val && typeof val.name === 'string') {
        const sanitized = sanitizeCachedDefinition(val);
        if (!sanitized.isFallback && hasWebpImages(sanitized)) {
          uniqueCachedDefs.set(normalizeCardId(sanitized.name), sanitized);
          indexDefinitionInMap(memoryCache, sanitized);
        }
      }
    }
  } catch {
    // Ignore corrupt cache
  }
}

function persistLocalCache(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const entries = Array.from(uniqueCachedDefs.entries()).slice(-MAX_CACHE_ENTRIES);
    const obj: Record<string, CardDefinition> = {};
    for (const [k, v] of entries) {
      obj[k] = v;
    }
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(obj));
  } catch {
    // Storage quota exceeded — keep memory cache only
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Serializes network requests across overlapping callers so Scryfall always
 * receives batches spaced by at least SCRYFALL_MIN_DELAY_MS (~500ms).
 */
async function runWithBatchThrottle<T>(fn: () => Promise<T>): Promise<T> {
  const previous = batchQueue;
  let release!: () => void;
  batchQueue = new Promise<void>((resolve) => {
    release = resolve;
  });

  await previous;
  try {
    const elapsed = Date.now() - lastNetworkBatchAt;
    if (lastNetworkBatchAt > 0 && elapsed < SCRYFALL_MIN_DELAY_MS) {
      await sleep(SCRYFALL_MIN_DELAY_MS - elapsed);
    }
    lastNetworkBatchAt = Date.now();
    return await fn();
  } finally {
    release();
  }
}

function identifierCacheKey(ident: ScryfallIdentifier): string {
  if ('name' in ident) return normalizeCardId(ident.name);
  if ('set' in ident) return `${ident.set.toLowerCase()}:${ident.collector_number.toLowerCase()}`;
  return ident.id.toLowerCase();
}

/**
 * Returns a cached CardDefinition with valid WebP artwork if present.
 */
export function getCachedCardDefinition(nameOrId: string): CardDefinition | undefined {
  loadLocalCache();
  const cached = memoryCache.get(normalizeCardId(nameOrId));
  return cached && hasWebpImages(cached) ? cached : undefined;
}

/**
 * Fetches cards from Scryfall in batches of up to 75 using strictly WebP keys.
 * Prefers the Worker proxy (/api/scryfall/collection) and falls back to direct
 * browser fetch (POST https://api.scryfall.com/cards/collection) when offline/static.
 */
export async function fetchCardsByIdentifiers(
  identifiers: ScryfallIdentifier[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ cards: Map<string, CardDefinition>; missingNames: string[] }> {
  loadLocalCache();

  const result = new Map<string, CardDefinition>();
  const toFetch: ScryfallIdentifier[] = [];
  const seenKeys = new Set<string>();
  let uniqueTotal = 0;

  for (const ident of identifiers) {
    const key = identifierCacheKey(ident);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    uniqueTotal += 1;

    const cached =
      memoryCache.get(key) ??
      ('name' in ident ? memoryCache.get(normalizeCardId(ident.name)) : undefined);
    if (cached && hasWebpImages(cached)) {
      indexDefinitionInMap(result, cached);
    } else {
      toFetch.push(ident);
    }
  }

  let completed = Math.max(0, uniqueTotal - toFetch.length);
  onProgress?.(completed, uniqueTotal);

  const chunks = chunkScryfallIdentifiers(toFetch, SCRYFALL_COLLECTION_BATCH_SIZE);
  let fetchedAny = false;

  for (const batch of chunks) {
    const fetchedDefs = await runWithBatchThrottle(async () => {
      let defs: CardDefinition[] = [];
      let usedProxy = false;

      try {
        const proxyRes = await fetch('/api/scryfall/collection', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifiers: batch }),
        });
        const contentType = proxyRes.headers.get('content-type') ?? '';
        if (proxyRes.ok && contentType.includes('application/json')) {
          const data = (await proxyRes.json()) as { cards?: CardDefinition[] };
          if (Array.isArray(data.cards)) {
            defs = data.cards.map((c) => sanitizeCachedDefinition(c));
            usedProxy = true;
          }
        }
      } catch {
        usedProxy = false;
      }

      if (!usedProxy) {
        try {
          const directRes = await fetch('https://api.scryfall.com/cards/collection', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({ identifiers: batch }),
          });
          if (directRes.ok) {
            const data = (await directRes.json()) as { data?: RawScryfallCard[] };
            if (Array.isArray(data.data)) {
              defs = data.data.map((raw) => parseScryfallCard(raw));
            }
          }
        } catch {
          // Offline / network blocked — fallback definitions will be used
        }
      }

      return defs;
    });

    for (const def of fetchedDefs) {
      if (!def.isFallback && hasWebpImages(def)) {
        uniqueCachedDefs.set(normalizeCardId(def.name), def);
        indexDefinitionInMap(memoryCache, def);
        fetchedAny = true;
      }
      indexDefinitionInMap(result, def);
    }

    completed = Math.min(uniqueTotal, completed + batch.length);
    onProgress?.(completed, uniqueTotal);
  }

  if (fetchedAny) {
    persistLocalCache();
  }

  const missingNames: string[] = [];
  for (const ident of identifiers) {
    if ('name' in ident) {
      const id = normalizeCardId(ident.name);
      if (!result.has(id)) {
        missingNames.push(ident.name);
        result.set(id, createFallbackCardDefinition(ident.name));
      }
    }
  }

  return { cards: result, missingNames };
}

/**
 * Synchronously merges cached Scryfall WebP artwork into a deck without network requests.
 */
export function hydrateDeckFromCache(deck: SavedDeck): SavedDeck {
  loadLocalCache();
  let changed = false;
  const nextDefs: Record<string, CardDefinition> = { ...deck.definitions };

  for (const [id, def] of Object.entries(deck.definitions)) {
    if (hasWebpImages(def)) continue;
    const cached = memoryCache.get(normalizeCardId(def.name)) ?? memoryCache.get(id);
    if (cached && hasWebpImages(cached)) {
      nextDefs[id] = mergeScryfallCardData(cached, def);
      changed = true;
    }
  }

  return changed ? { ...deck, definitions: nextDefs } : deck;
}

/**
 * Synchronously hydrates all starter decks and the shared catalog from localStorage/memory cache.
 */
export function hydrateStarterDecksFromCache(): void {
  loadLocalCache();
  if (memoryCache.size === 0) return;
  applyResolvedCardsToStarterDecks(memoryCache);
}

/**
 * Automatically preloads and resolves WebP image URLs for starter decks via POST /cards/collection
 * (batches of up to 75, ~500ms delay between batches, cached in memory + localStorage).
 */
export function preloadStarterDecks(deckIds?: string[]): Promise<void> {
  hydrateStarterDecksFromCache();
  const isFullPreload = !deckIds || deckIds.length === 0;
  if (isFullPreload && starterPreloadPromise) {
    return starterPreloadPromise;
  }

  const identifiers = getStarterDeckIdentifiers(deckIds);
  if (identifiers.length === 0) {
    return Promise.resolve();
  }

  const run = fetchCardsByIdentifiers(identifiers)
    .then(({ cards }) => {
      applyResolvedCardsToStarterDecks(cards, deckIds);
    })
    .catch(() => {
      // Keep text fallbacks if Scryfall is unreachable
    });

  if (isFullPreload) {
    starterPreloadPromise = run.finally(() => {
      starterPreloadPromise = null;
    });
    return starterPreloadPromise;
  }

  return run;
}

/**
 * Lazily enriches a list of decks in a single deduplicated batched Scryfall request
 * without overwriting structured bot `effects`.
 */
export async function enrichDecksWithScryfallImages(decks: SavedDeck[]): Promise<SavedDeck[]> {
  loadLocalCache();
  const hydrated = decks.map((deck) => hydrateDeckFromCache(deck));
  const seen = new Set<string>();
  const defsToFetch: ScryfallIdentifier[] = [];

  for (const deck of hydrated) {
    for (const def of Object.values(deck.definitions)) {
      if (hasWebpImages(def)) continue;
      const key = normalizeCardId(def.name);
      if (seen.has(key)) continue;
      seen.add(key);
      defsToFetch.push({ name: def.name });
    }
  }

  if (defsToFetch.length === 0) {
    applyResolvedCardsToStarterDecks(memoryCache);
    return hydrated;
  }

  const { cards } = await fetchCardsByIdentifiers(defsToFetch);
  applyResolvedCardsToStarterDecks(cards);

  return hydrated.map((deck) => {
    const nextDefs: Record<string, CardDefinition> = { ...deck.definitions };
    let changed = false;
    for (const [id, def] of Object.entries(deck.definitions)) {
      if (hasWebpImages(def)) continue;
      const fetched = cards.get(normalizeCardId(def.name)) ?? cards.get(id);
      if (fetched && !fetched.isFallback && hasWebpImages(fetched)) {
        nextDefs[id] = mergeScryfallCardData(fetched, def);
        changed = true;
      }
    }
    return changed ? { ...deck, definitions: nextDefs } : deck;
  });
}

/**
 * Lazily enriches a single deck's CardDefinition map with Scryfall WebP artwork
 * without overwriting structured bot `effects`.
 */
export async function enrichDeckWithScryfallImages(deck: SavedDeck): Promise<SavedDeck> {
  const [enriched] = await enrichDecksWithScryfallImages([deck]);
  return enriched;
}
