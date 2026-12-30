import type {
  GundamCardDefinition,
  GundamCardType,
  GundamColor,
  GundamKeyword,
} from './types.ts';
import { GUNDAM_META_DECKS } from './metaDecks.ts';

/**
 * Card data comes from the gcg-api (https://gcgapi.com), a free dataset
 * scraped weekly from Bandai's official card list with errata applied
 * (ODbL — attribution in the footer). Card images are Bandai's and are
 * served through our Worker proxy because Bandai blocks cross-site hotlinks.
 */

export interface RawGcgCard {
  product_id?: string;
  card_number?: string;
  name?: string;
  rarity?: string;
  card_type?: string;
  color?: string | null;
  level?: number | null;
  cost?: number | null;
  ap?: number | null;
  hp?: number | null;
  ap_raw?: string | null;
  hp_raw?: string | null;
  trait?: string | null;
  traits?: string[];
  link?: string | null;
  link_refs?: string[];
  keyword_effects?: { keyword: string; value?: number | null }[];
  timing_markers?: string[];
  source_title?: string | null;
  effect?: string | null;
  image_url?: string | null;
  detail_url?: string | null;
}

const CODE_RE = /^[A-Z]{2,4}\d{2}-\d{3}$/;

export function normalizeGundamCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidGundamCode(code: string): boolean {
  return CODE_RE.test(code);
}

const TYPE_MAP: Record<string, GundamCardType> = {
  UNIT: 'unit',
  PILOT: 'pilot',
  COMMAND: 'command',
  BASE: 'base',
  RESOURCE: 'resource',
  'EX RESOURCE': 'ex_resource',
  'EX BASE': 'ex_base',
  'UNIT TOKEN': 'unit_token',
};

const KEYWORD_MAP: Record<string, GundamKeyword> = {
  blocker: 'blocker',
  repair: 'repair',
  breach: 'breach',
  support: 'support',
  'first strike': 'first_strike',
  'high-maneuver': 'high_maneuver',
  suppression: 'suppression',
  development: 'development',
};

function parseBonus(raw: string | null | undefined): number | undefined {
  if (!raw) return undefined;
  const m = raw.trim().match(/^\+(\d+)$/);
  return m ? Number(m[1]) : undefined;
}

export function parseRawGcgCard(raw: RawGcgCard): GundamCardDefinition | null {
  const code = normalizeGundamCode(raw.card_number ?? raw.product_id ?? '');
  if (!isValidGundamCode(code) || !raw.name) return null;
  const type = TYPE_MAP[(raw.card_type ?? '').toUpperCase()] ?? 'unit';
  const effectText = (raw.effect ?? '').trim();
  const keywords: GundamCardDefinition['keywords'] = [];
  for (const kw of raw.keyword_effects ?? []) {
    const mapped = KEYWORD_MAP[kw.keyword.toLowerCase()];
    if (mapped && !keywords.some((k) => k.keyword === mapped)) {
      keywords.push({ keyword: mapped, value: kw.value ?? undefined });
    }
  }
  // Development is not in keyword_effects upstream; detect the printed
  // <Development X> tag in the effect text (own keyword only — it appears
  // as an activation cost prefix, never granted to others in current sets).
  const dev = effectText.match(/<Development\s+(\d+)>/i);
  if (dev && !keywords.some((k) => k.keyword === 'development')) {
    keywords.push({ keyword: 'development', value: Number(dev[1]) });
  }
  const apBonus = type === 'pilot' ? parseBonus(raw.ap_raw) : undefined;
  const hpBonus = type === 'pilot' ? parseBonus(raw.hp_raw) : undefined;
  return {
    code,
    name: raw.name,
    type,
    color: (raw.color as GundamColor | null) ?? null,
    level: raw.level ?? null,
    cost: raw.cost ?? null,
    ap: type === 'pilot' ? null : (raw.ap ?? null),
    hp: type === 'pilot' ? null : (raw.hp ?? null),
    apBonus,
    hpBonus,
    traits: raw.traits ?? [],
    linkRefs: raw.link_refs ?? [],
    keywords,
    timings: raw.timing_markers ?? [],
    effectText,
    imageUrl: raw.image_url ?? undefined,
    detailUrl: raw.detail_url ?? undefined,
    sourceTitle: raw.source_title ?? undefined,
    rarity: raw.rarity ?? undefined,
  };
}

/** Image URL served through our Worker proxy (Bandai blocks hotlinks). */
export function gundamImageProxyUrl(code: string): string {
  return `/api/gundam/image/${encodeURIComponent(normalizeGundamCode(code))}`;
}

export function withGundamProxyImage(def: GundamCardDefinition): GundamCardDefinition {
  return { ...def, imageUrl: gundamImageProxyUrl(def.code) };
}

/**
 * Merge remote data over a builtin definition: remote wins for printed
 * fields; structured abilities (curated locally) are preserved.
 */
export function mergeGundamCardData(
  remote: GundamCardDefinition,
  builtin: GundamCardDefinition | undefined,
): GundamCardDefinition {
  if (!builtin) return withGundamProxyImage(remote);
  return withGundamProxyImage({
    ...remote,
    abilities: builtin.abilities,
  });
}

export const GUNDAM_CARD_BATCH_SIZE = 60;

/** Builtin catalog: every card in the 5 meta decks, audited vs gcg-api. */
export const GUNDAM_BUILTIN_CATALOG: Record<string, GundamCardDefinition> = (() => {
  const catalog: Record<string, GundamCardDefinition> = {};
  for (const deck of GUNDAM_META_DECKS) {
    for (const [code, def] of Object.entries(deck.definitions)) {
      if (!catalog[code]) catalog[code] = def;
    }
  }
  return catalog;
})();

export function fallbackGundamDefinition(code: string): GundamCardDefinition {
  const normalized = normalizeGundamCode(code);
  return {
    code: normalized,
    name: normalized,
    type: 'unit',
    color: null,
    level: null,
    cost: null,
    ap: null,
    hp: null,
    traits: [],
    linkRefs: [],
    keywords: [],
    timings: [],
    effectText: '',
    isFallback: true,
  };
}
