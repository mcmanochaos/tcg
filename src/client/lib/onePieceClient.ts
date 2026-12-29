import {
  OP_BUILTIN_CATALOG,
  OP_CARD_BATCH_SIZE,
  createFallbackOpCardDefinition,
  mergeOpCardData,
  normalizeOpCardCode,
} from '../../shared/games/onepiece/cardCatalog.ts';
import type { OpCardDefinition, OpSavedDeck } from '../../shared/games/onepiece/types.ts';

const OP_CACHE_KEY = 'mesatcg:op-card-cache:v1';
const MAX_OP_CACHE_ENTRIES = 800;

const memoryCache = new Map<string, OpCardDefinition>();
let cacheLoaded = false;

function loadCache(): void {
  if (cacheLoaded) return;
  cacheLoaded = true;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const raw = window.localStorage.getItem(OP_CACHE_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw) as Record<string, OpCardDefinition>;
    for (const [k, v] of Object.entries(obj)) {
      if (v && typeof v.code === 'string' && typeof v.name === 'string') {
        memoryCache.set(normalizeOpCardCode(k), v);
      }
    }
  } catch {
    // Ignore corrupt cache
  }
}

function persistCache(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const entries = Array.from(memoryCache.entries()).slice(-MAX_OP_CACHE_ENTRIES);
    const obj: Record<string, OpCardDefinition> = {};
    for (const [k, v] of entries) {
      obj[k] = v;
    }
    window.localStorage.setItem(OP_CACHE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore quota issues
  }
}

export function getCachedOpCard(code: string): OpCardDefinition | undefined {
  loadCache();
  const norm = normalizeOpCardCode(code);
  return memoryCache.get(norm) ?? OP_BUILTIN_CATALOG[norm];
}

/**
 * Resolves One Piece card definitions by code using:
 * 1) memory / localStorage cache
 * 2) built-in starter & staple catalog
 * 3) Worker proxy `/api/onepiece/cards`
 * 4) clean offline text fallback for any missing/offline code
 */
export async function fetchOpCardsByCodes(
  rawCodes: Array<{ code: string; nameHint?: string; isLeader?: boolean }>,
  onProgress?: (done: number, total: number) => void,
): Promise<{ cards: Record<string, OpCardDefinition>; missingCodes: string[] }> {
  loadCache();

  const unique = new Map<string, { code: string; nameHint?: string; isLeader?: boolean }>();
  for (const item of rawCodes) {
    const code = normalizeOpCardCode(item.code);
    if (!code) continue;
    const prev = unique.get(code);
    unique.set(code, {
      code,
      nameHint: item.nameHint ?? prev?.nameHint,
      isLeader: Boolean(item.isLeader || prev?.isLeader),
    });
  }

  const all = Array.from(unique.values());
  const cards: Record<string, OpCardDefinition> = {};
  const toFetch: string[] = [];

  for (const item of all) {
    const cached = memoryCache.get(item.code);
    if (cached) {
      cards[item.code] = mergeOpCardData(cached, OP_BUILTIN_CATALOG[item.code]);
    } else if (OP_BUILTIN_CATALOG[item.code]) {
      cards[item.code] = OP_BUILTIN_CATALOG[item.code];
    } else {
      toFetch.push(item.code);
    }
  }

  let done = all.length - toFetch.length;
  onProgress?.(done, all.length);

  let cachedAny = false;
  for (let i = 0; i < toFetch.length; i += OP_CARD_BATCH_SIZE) {
    const batch = toFetch.slice(i, i + OP_CARD_BATCH_SIZE);
    try {
      const res = await fetch('/api/onepiece/cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codes: batch }),
      });
      const ct = res.headers.get('content-type') ?? '';
      if (res.ok && ct.includes('application/json')) {
        const data = (await res.json()) as { cards?: OpCardDefinition[] };
        if (Array.isArray(data.cards)) {
          for (const def of data.cards) {
            const norm = normalizeOpCardCode(def.code);
            const merged = mergeOpCardData(def, OP_BUILTIN_CATALOG[norm]);
            cards[norm] = merged;
            memoryCache.set(norm, merged);
            cachedAny = true;
          }
        }
      }
    } catch {
      // Offline or Worker unavailable — fallbacks generated below
    }
    done = Math.min(all.length, done + batch.length);
    onProgress?.(done, all.length);
  }

  if (cachedAny) {
    persistCache();
  }

  const missingCodes: string[] = [];
  for (const item of all) {
    if (!cards[item.code]) {
      missingCodes.push(item.code);
      cards[item.code] = createFallbackOpCardDefinition(item.code, item.nameHint, item.isLeader);
    }
  }

  return { cards, missingCodes };
}

export function hydrateOpDeckFromCache(deck: OpSavedDeck): OpSavedDeck {
  loadCache();
  const nextDefs: Record<string, OpCardDefinition> = { ...deck.definitions };
  let changed = false;

  for (const [code, def] of Object.entries(deck.definitions)) {
    const norm = normalizeOpCardCode(code);
    const cached = memoryCache.get(norm);
    if (cached) {
      nextDefs[code] = mergeOpCardData(cached, def);
      changed = true;
    } else if (!def.imageUrl && OP_BUILTIN_CATALOG[norm]?.imageUrl) {
      nextDefs[code] = { ...def, imageUrl: OP_BUILTIN_CATALOG[norm].imageUrl };
      changed = true;
    }
  }

  return changed ? { ...deck, definitions: nextDefs } : deck;
}
