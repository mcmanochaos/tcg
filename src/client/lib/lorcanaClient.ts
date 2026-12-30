import {
  LORCANA_BUILTIN_CATALOG,
  LORCANA_CARD_BATCH_SIZE,
  LORCANA_UPSTREAM_DELAY_MS,
  createFallbackLorcanaCardDefinition,
  hasLorcanaAvifImages,
  mergeLorcanaCardData,
  normalizeLorcanaLookupKey,
  normalizeLorcanaLooseKey,
  parseLorcastCard,
  type RawLorcastCard,
} from '../../shared/games/lorcana/cardCatalog.ts';
import { LORCANA_STARTER_DECKS } from '../../shared/games/lorcana/starterDecks.ts';
import type { LorcanaCardDefinition, LorcanaSavedDeck } from '../../shared/games/lorcana/types.ts';

const CACHE_STORAGE_KEY = 'mesatcg:lorcana-card-cache:v1';
const MAX_CACHE_ENTRIES = 450;
const LORCAST_API_BASE = 'https://api.lorcast.com/v0';

const memoryCache = new Map<string, LorcanaCardDefinition>();
const looseCache = new Map<string, LorcanaCardDefinition>();
let storageLoaded = false;
let preloadPromise: Promise<void> | null = null;

function indexInMemory(def: LorcanaCardDefinition): void {
  const exact = normalizeLorcanaLookupKey(def.fullName);
  const loose = normalizeLorcanaLooseKey(def.fullName);
  memoryCache.set(exact, def);
  looseCache.set(loose, def);
}

function loadCacheFromStorage(): void {
  if (storageLoaded) return;
  storageLoaded = true;
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, LorcanaCardDefinition>;
    if (!parsed || typeof parsed !== 'object') return;
    for (const def of Object.values(parsed)) {
      if (def && typeof def.fullName === 'string') {
        indexInMemory(def);
      }
    }
  } catch {
    // Ignore corrupt or inaccessible cache
  }
}

function persistCacheToStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Array.from(memoryCache.entries());
    const trimmed =
      entries.length > MAX_CACHE_ENTRIES ? entries.slice(entries.length - MAX_CACHE_ENTRIES) : entries;
    const out: Record<string, LorcanaCardDefinition> = {};
    for (const [k, v] of trimmed) {
      out[k] = v;
    }
    window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(out));
  } catch {
    // Quota exceeded — keep memory cache working
  }
}

export function getCachedLorcanaCard(fullName: string): LorcanaCardDefinition | undefined {
  loadCacheFromStorage();
  const exact = normalizeLorcanaLookupKey(fullName);
  const hit = memoryCache.get(exact);
  if (hit) return hit;
  return looseCache.get(normalizeLorcanaLooseKey(fullName));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export interface LorcanaFetchQuery {
  name: string;
  version?: string;
  fullName: string;
  setCode?: string;
  collectorNumber?: string;
}

async function fetchDirectFromLorcast(
  query: LorcanaFetchQuery,
): Promise<LorcanaCardDefinition | null> {
  try {
    if (query.setCode && query.collectorNumber) {
      await sleep(LORCANA_UPSTREAM_DELAY_MS);
      const res = await fetch(
        `${LORCAST_API_BASE}/cards/${encodeURIComponent(query.setCode)}/${encodeURIComponent(query.collectorNumber)}`,
        { headers: { Accept: 'application/json' } },
      );
      if (res.ok) {
        const parsed = parseLorcastCard((await res.json()) as RawLorcastCard);
        if (parsed) return parsed;
      }
    }

    const terms = query.version ? [query.fullName, query.name] : [query.fullName];
    const targetExact = normalizeLorcanaLookupKey(query.fullName);
    const targetLoose = normalizeLorcanaLooseKey(query.fullName);

    for (const term of terms) {
      await sleep(LORCANA_UPSTREAM_DELAY_MS);
      const res = await fetch(
        `${LORCAST_API_BASE}/cards/search?q=${encodeURIComponent(term)}&unique=cards`,
        { headers: { Accept: 'application/json' } },
      );
      if (!res.ok) continue;
      const payload = (await res.json()) as { results?: RawLorcastCard[] };
      const parsed = (Array.isArray(payload.results) ? payload.results : [])
        .map((r) => parseLorcastCard(r))
        .filter((c): c is LorcanaCardDefinition => Boolean(c));
      if (parsed.length === 0) continue;

      const exactHit = parsed.find((c) => normalizeLorcanaLookupKey(c.fullName) === targetExact);
      if (exactHit) return exactHit;
      const looseHit = parsed.find((c) => normalizeLorcanaLooseKey(c.fullName) === targetLoose);
      if (looseHit) return looseHit;
      if (!query.version) {
        const byName = parsed.find((c) => normalizeLorcanaLooseKey(c.name) === normalizeLorcanaLooseKey(query.name));
        if (byName) return byName;
      }
      if (parsed.length === 1) return parsed[0];
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Fetches Lorcana card definitions via `/api/lorcana/cards` proxy (24h Cloudflare Cache)
 * with localStorage cache, direct Lorcast fallback when offline/standalone, and clean
 * text-mode fallback if a card cannot be resolved.
 */
export async function fetchLorcanaCards(
  entries: LorcanaFetchQuery[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ cards: Record<string, LorcanaCardDefinition>; missingNames: string[] }> {
  loadCacheFromStorage();

  const uniqueMap = new Map<string, LorcanaFetchQuery>();
  for (const entry of entries) {
    const key = normalizeLorcanaLookupKey(entry.fullName);
    if (!uniqueMap.has(key)) {
      uniqueMap.set(key, entry);
    }
  }

  const uniqueEntries = Array.from(uniqueMap.entries());
  const total = uniqueEntries.length;
  const resolved: Record<string, LorcanaCardDefinition> = {};
  const toFetch: Array<[string, LorcanaFetchQuery]> = [];

  for (const [key, entry] of uniqueEntries) {
    const cached = getCachedLorcanaCard(entry.fullName);
    if (cached && hasLorcanaAvifImages(cached)) {
      resolved[key] = cached;
    } else {
      toFetch.push([key, entry]);
    }
  }

  let done = total - toFetch.length;
  if (onProgress && total > 0) {
    onProgress(done, total);
  }

  let proxyAvailable = true;
  for (let i = 0; i < toFetch.length; i += LORCANA_CARD_BATCH_SIZE) {
    const batch = toFetch.slice(i, i + LORCANA_CARD_BATCH_SIZE);
    let batchResolved: Record<string, LorcanaCardDefinition> = {};

    if (proxyAvailable) {
      try {
        const res = await fetch('/api/lorcana/cards', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ queries: batch.map(([, q]) => q) }),
        });
        if (res.ok) {
          const data = (await res.json()) as { cards?: Record<string, LorcanaCardDefinition> };
          if (data?.cards && typeof data.cards === 'object') {
            batchResolved = data.cards;
          }
        } else {
          proxyAvailable = false;
        }
      } catch {
        proxyAvailable = false;
      }
    }

    for (const [key, query] of batch) {
      let found: LorcanaCardDefinition | undefined =
        batchResolved[key] ?? batchResolved[normalizeLorcanaLookupKey(query.fullName)];

      if (!found) {
        const loose = normalizeLorcanaLooseKey(query.fullName);
        found = Object.values(batchResolved).find(
          (c) => normalizeLorcanaLooseKey(c.fullName) === loose,
        );
      }

      if (!found && !proxyAvailable) {
        const direct = await fetchDirectFromLorcast(query);
        if (direct) found = direct;
      }

      if (found) {
        resolved[key] = found;
        indexInMemory(found);
        // Also index under requested query key when punctuation differs (starter decks)
        memoryCache.set(key, found);
        looseCache.set(normalizeLorcanaLooseKey(query.fullName), found);
      }
    }

    done += batch.length;
    persistCacheToStorage();
    if (onProgress && total > 0) {
      onProgress(done, total);
    }
  }

  const missingNames: string[] = [];
  for (const [key, entry] of uniqueEntries) {
    if (resolved[key]) continue;
    const builtin = LORCANA_BUILTIN_CATALOG[key];
    if (builtin) {
      resolved[key] = builtin;
    } else {
      resolved[key] = createFallbackLorcanaCardDefinition(entry);
      missingNames.push(entry.fullName);
    }
  }

  return { cards: resolved, missingNames };
}

export function hydrateLorcanaDeckFromCache(deck: LorcanaSavedDeck): LorcanaSavedDeck {
  loadCacheFromStorage();
  const nextDefs: Record<string, LorcanaCardDefinition> = {};
  let changed = false;

  for (const [id, def] of Object.entries(deck.definitions)) {
    const cached = getCachedLorcanaCard(def.fullName);
    if (cached && (!hasLorcanaAvifImages(def) || !def.legalities?.core)) {
      nextDefs[id] = mergeLorcanaCardData(cached, def);
      changed = true;
    } else {
      nextDefs[id] = def;
    }
  }

  return changed ? { ...deck, definitions: nextDefs } : deck;
}

export function hydrateLorcanaStarterDecksFromCache(): void {
  loadCacheFromStorage();
  for (const deck of LORCANA_STARTER_DECKS) {
    for (const [id, def] of Object.entries(deck.definitions)) {
      const cached = getCachedLorcanaCard(def.fullName);
      if (cached && (!hasLorcanaAvifImages(def) || !def.legalities?.core)) {
        deck.definitions[id] = mergeLorcanaCardData(cached, def);
      }
    }
  }
}

export async function enrichLorcanaDeckWithImages(
  deck: LorcanaSavedDeck,
): Promise<LorcanaSavedDeck> {
  const hydrated = hydrateLorcanaDeckFromCache(deck);
  const missing: LorcanaFetchQuery[] = [];

  for (const def of Object.values(hydrated.definitions)) {
    if (!hasLorcanaAvifImages(def)) {
      missing.push({
        name: def.name,
        version: def.version,
        fullName: def.fullName,
        setCode: def.setCode,
        collectorNumber: def.collectorNumber,
      });
    }
  }

  if (missing.length === 0) return hydrated;

  const { cards } = await fetchLorcanaCards(missing);
  const nextDefs: Record<string, LorcanaCardDefinition> = { ...hydrated.definitions };
  for (const [id, def] of Object.entries(hydrated.definitions)) {
    const key = normalizeLorcanaLookupKey(def.fullName);
    const fetched = cards[key] ?? getCachedLorcanaCard(def.fullName);
    if (fetched && hasLorcanaAvifImages(fetched)) {
      nextDefs[id] = mergeLorcanaCardData(fetched, def);
    }
  }

  return { ...hydrated, definitions: nextDefs };
}

export function preloadLorcanaStarterDecks(): Promise<void> {
  if (preloadPromise) return preloadPromise;

  hydrateLorcanaStarterDecksFromCache();
  const missingMap = new Map<string, LorcanaFetchQuery>();
  for (const deck of LORCANA_STARTER_DECKS) {
    for (const def of Object.values(deck.definitions)) {
      if (!hasLorcanaAvifImages(def)) {
        missingMap.set(normalizeLorcanaLookupKey(def.fullName), {
          name: def.name,
          version: def.version,
          fullName: def.fullName,
          setCode: def.setCode,
          collectorNumber: def.collectorNumber,
        });
      }
    }
  }

  if (missingMap.size === 0) {
    preloadPromise = Promise.resolve();
    return preloadPromise;
  }

  preloadPromise = fetchLorcanaCards(Array.from(missingMap.values()))
    .then(({ cards }) => {
      for (const deck of LORCANA_STARTER_DECKS) {
        for (const [id, def] of Object.entries(deck.definitions)) {
          const key = normalizeLorcanaLookupKey(def.fullName);
          const fetched = cards[key] ?? getCachedLorcanaCard(def.fullName);
          if (fetched && hasLorcanaAvifImages(fetched)) {
            deck.definitions[id] = mergeLorcanaCardData(fetched, def);
          }
        }
      }
    })
    .catch(() => {
      // Allow retry on next mount/navigation if offline
      preloadPromise = null;
    });

  return preloadPromise;
}
