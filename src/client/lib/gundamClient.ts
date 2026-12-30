import {
  GUNDAM_BUILTIN_CATALOG,
  GUNDAM_CARD_BATCH_SIZE,
  fallbackGundamDefinition,
  mergeGundamCardData,
  normalizeGundamCode,
} from '../../shared/games/gundam/cardCatalog.ts';
import { GUNDAM_ABILITIES } from '../../shared/games/gundam/effects.ts';
import type { GundamCardDefinition, GundamSavedDeck } from '../../shared/games/gundam/types.ts';

const GUNDAM_CACHE_KEY = 'mesatcg:gundam-card-cache:v1';
const MAX_CACHE_ENTRIES = 800;

const memoryCache = new Map<string, GundamCardDefinition>();
let cacheLoaded = false;

function loadCache(): void {
  if (cacheLoaded) return;
  cacheLoaded = true;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const raw = window.localStorage.getItem(GUNDAM_CACHE_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw) as Record<string, GundamCardDefinition>;
    for (const [k, v] of Object.entries(obj)) {
      if (v && typeof v.code === 'string' && typeof v.name === 'string') {
        memoryCache.set(normalizeGundamCode(k), v);
      }
    }
  } catch {
    // Ignore corrupt cache
  }
}

function persistCache(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const entries = Array.from(memoryCache.entries()).slice(-MAX_CACHE_ENTRIES);
    window.localStorage.setItem(GUNDAM_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore quota issues
  }
}

/** Attach curated abilities + generic Support/Development activation. */
export function enrichGundamCardDefinition(def: GundamCardDefinition): GundamCardDefinition {
  const abilities = [...(GUNDAM_ABILITIES[def.code] ?? def.abilities ?? [])];
  const support = def.keywords.find((k) => k.keyword === 'support');
  if (support && !abilities.some((a) => a.id === 'support')) {
    abilities.push({
      id: 'support',
      timing: 'activate_main',
      label: `Support ${support.value ?? 1}: descanse, Unit aliada AP+${support.value ?? 1}`,
      restSelf: true,
      ops: [{ op: 'buff', ap: support.value ?? 1, target: 'own_unit', duration: 'turn' }],
    });
  }
  return { ...def, abilities };
}

export function getCachedGundamCard(code: string): GundamCardDefinition | undefined {
  loadCache();
  const norm = normalizeGundamCode(code);
  const cached = memoryCache.get(norm) ?? GUNDAM_BUILTIN_CATALOG[norm];
  return cached ? enrichGundamCardDefinition(cached) : undefined;
}

export async function fetchGundamCardsByCodes(
  rawCodes: Array<{ code: string; nameHint?: string }>,
  onProgress?: (done: number, total: number) => void,
): Promise<{ cards: Record<string, GundamCardDefinition>; missingCodes: string[] }> {
  loadCache();
  const unique = new Map<string, { code: string; nameHint?: string }>();
  for (const item of rawCodes) {
    const code = normalizeGundamCode(item.code);
    if (!code) continue;
    unique.set(code, { code, nameHint: item.nameHint ?? unique.get(code)?.nameHint });
  }
  const all = Array.from(unique.values());
  const cards: Record<string, GundamCardDefinition> = {};
  const missing: string[] = [];
  const toFetch: string[] = [];
  for (const item of all) {
    const cached = memoryCache.get(item.code) ?? GUNDAM_BUILTIN_CATALOG[item.code];
    if (cached) cards[item.code] = enrichGundamCardDefinition(cached);
    else toFetch.push(item.code);
  }
  let done = all.length - toFetch.length;
  onProgress?.(done, all.length);
  for (let i = 0; i < toFetch.length; i += GUNDAM_CARD_BATCH_SIZE) {
    const batch = toFetch.slice(i, i + GUNDAM_CARD_BATCH_SIZE);
    try {
      const res = await fetch(`/api/gundam/cards?codes=${encodeURIComponent(batch.join(','))}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        cards?: Record<string, GundamCardDefinition>;
        notFound?: string[];
      };
      for (const code of batch) {
        const remote = data.cards?.[code];
        if (remote) {
          const merged = enrichGundamCardDefinition(mergeGundamCardData(remote, GUNDAM_BUILTIN_CATALOG[code]));
          cards[code] = merged;
          memoryCache.set(code, merged);
        } else {
          missing.push(code);
          cards[code] = fallbackGundamDefinition(code);
        }
      }
    } catch {
      for (const code of batch) {
        missing.push(code);
        cards[code] = fallbackGundamDefinition(code);
      }
    }
    done += batch.length;
    onProgress?.(done, all.length);
  }
  persistCache();
  return { cards, missingCodes: missing };
}

/** Fill a saved deck's definitions from cache/builtin without network. */
export function hydrateGundamDeckFromCache(deck: GundamSavedDeck): GundamSavedDeck {
  const definitions: Record<string, GundamCardDefinition> = { ...deck.definitions };
  for (const entry of deck.entries) {
    const cached = getCachedGundamCard(entry.code);
    if (cached) definitions[entry.code] = mergeGundamCardData(cached, definitions[entry.code]);
    else if (definitions[entry.code]) {
      definitions[entry.code] = enrichGundamCardDefinition(definitions[entry.code]);
    }
  }
  for (const [code, def] of Object.entries(GUNDAM_BUILTIN_CATALOG)) {
    if (def.type === 'unit_token' && !definitions[code]) definitions[code] = def;
  }
  const colors = new Set<string>();
  for (const entry of deck.entries) {
    const color = definitions[entry.code]?.color;
    if (color) colors.add(color);
  }
  return { ...deck, definitions, colors: [...colors] as GundamSavedDeck['colors'] };
}
