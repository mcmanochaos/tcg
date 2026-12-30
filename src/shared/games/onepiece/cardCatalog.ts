import { OP_STARTER_DECKS } from './starterDecks.ts';
import type { OpCardCategory, OpCardDefinition, OpColor, OpKeyword } from './types.ts';

export const OP_CARD_BATCH_SIZE = 50;

const VALID_OP_COLORS = new Set<OpColor>(['Red', 'Green', 'Blue', 'Purple', 'Black', 'Yellow']);

export function normalizeOpCardCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidOpCardCode(code: string): boolean {
  return /^[A-Z]{1,4}\d{0,2}-\d{2,3}[A-Z]?$/.test(normalizeOpCardCode(code));
}

export function getOpSetFromCode(code: string): string {
  const norm = normalizeOpCardCode(code);
  const idx = norm.indexOf('-');
  return idx > 0 ? norm.slice(0, idx) : norm;
}

export function getOpImageProxyUrl(code: string): string {
  return `/api/onepiece/image/${encodeURIComponent(normalizeOpCardCode(code))}`;
}

export interface RawOptcgApiCard {
  card_set_id?: string;
  card_name?: string;
  card_type?: string;
  card_color?: string;
  card_cost?: string | number | null;
  card_power?: string | number | null;
  counter_amount?: string | number | null;
  life?: string | number | null;
  sub_types?: string | null;
  card_text?: string | null;
  card_image?: string | null;
  set_id?: string | null;
}

function parseOpColors(raw?: string): OpColor[] {
  if (!raw) return ['Red'];
  const tokens = raw
    .split(/[\s/,]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const colors: OpColor[] = [];
  for (const t of tokens) {
    const cap = (t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()) as OpColor;
    if (VALID_OP_COLORS.has(cap) && !colors.includes(cap)) {
      colors.push(cap);
    }
  }
  return colors.length > 0 ? colors : ['Red'];
}

function parseOpCategory(raw?: string): OpCardCategory {
  const lower = (raw ?? '').trim().toLowerCase();
  if (lower.includes('leader')) return 'leader';
  if (lower.includes('event')) return 'event';
  if (lower.includes('stage')) return 'stage';
  return 'character';
}

function parseNum(value: string | number | null | undefined, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^\d-]/g, '');
    const parsed = Number.parseInt(cleaned, 10);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function parseOpKeywords(text: string): OpKeyword[] {
  const lower = text.toLowerCase();
  const out: OpKeyword[] = [];
  if (lower.includes('[rush]')) out.push('rush');
  if (lower.includes('[blocker]')) out.push('blocker');
  if (lower.includes('[banish]')) out.push('banish');
  if (lower.includes('[double attack]') || lower.includes('[double_attack]')) out.push('double_attack');
  return out;
}

function extractTriggerText(text: string): string | undefined {
  const match = text.match(/(\[Trigger\][^\n]*)/i);
  return match ? match[1].trim() : undefined;
}

/**
 * Converts a raw payload from optcgapi.com into a normalized OpCardDefinition.
 * Always points `imageUrl` to our cached Worker proxy route (`/api/onepiece/image/:code`).
 */
export function parseRawOpCard(raw: RawOptcgApiCard): OpCardDefinition {
  const code = normalizeOpCardCode(raw.card_set_id ?? '');
  const category = parseOpCategory(raw.card_type);
  const effectText = (raw.card_text ?? '').trim();
  const counterVal = parseNum(raw.counter_amount, 0);
  const lifeVal = parseNum(raw.life, 0);
  const traits = (raw.sub_types ?? '')
    .split(/\s*\/\s*|\s*,\s*/)
    .map((t) => t.trim())
    .filter(Boolean);

  return {
    code,
    name: (raw.card_name ?? code).replace(/\s*\([A-Z0-9-]+\)\s*$/i, '').trim() || code,
    category,
    colors: parseOpColors(raw.card_color),
    cost: category === 'leader' ? 0 : Math.max(0, parseNum(raw.card_cost, 0)),
    power: category === 'event' || category === 'stage' ? 0 : Math.max(0, parseNum(raw.card_power, 0)),
    counter: counterVal > 0 ? counterVal : undefined,
    life: category === 'leader' ? (lifeVal > 0 ? lifeVal : 5) : undefined,
    traits,
    keywords: parseOpKeywords(effectText),
    effectText,
    triggerText: extractTriggerText(effectText),
    imageUrl: code ? getOpImageProxyUrl(code) : undefined,
  };
}

/**
 * Safe text-mode fallback when a card code is not found or the user is offline.
 */
export function createFallbackOpCardDefinition(
  code: string,
  hintName?: string,
  isLeader = false,
): OpCardDefinition {
  const normalized = normalizeOpCardCode(code);
  const cleanName = hintName?.trim() || normalized;
  return {
    code: normalized,
    name: cleanName,
    category: isLeader ? 'leader' : 'character',
    colors: ['Red'],
    cost: 0,
    power: isLeader ? 5000 : 0,
    life: isLeader ? 5 : undefined,
    traits: ['Offline'],
    keywords: [],
    effectText: 'Carta em modo texto (dados remotos indisponíveis).',
    imageUrl: getOpImageProxyUrl(normalized),
  };
}

/**
 * Merges fetched API metadata onto an existing curated definition while preserving
 * structured game engine effects (`onPlayEffects`, `counterEventPower`, etc.).
 */
export function mergeOpCardData(
  fetched: OpCardDefinition,
  existing?: OpCardDefinition,
): OpCardDefinition {
  if (!existing) return fetched;
  return {
    ...fetched,
    imageUrl: fetched.imageUrl ?? existing.imageUrl ?? getOpImageProxyUrl(existing.code),
    keywords: Array.from(new Set([...fetched.keywords, ...existing.keywords])),
    abilities: existing.abilities ?? fetched.abilities,
    onPlayEffects: existing.onPlayEffects ?? fetched.onPlayEffects,
    counterEventPower: existing.counterEventPower ?? fetched.counterEventPower,
    counterEventEffects: existing.counterEventEffects ?? fetched.counterEventEffects,
    triggerEffects: existing.triggerEffects ?? fetched.triggerEffects,
  };
}

const EXTRA_STAPLES: OpCardDefinition[] = [
  {
    code: 'OP01-016',
    name: 'Nami',
    category: 'character',
    colors: ['Red'],
    cost: 1,
    power: 2000,
    counter: 1000,
    traits: ['Straw Hat Crew'],
    keywords: [],
    effectText: '[On Play] Look at 5 cards from the top of your deck; reveal up to 1 {Straw Hat Crew} card and add it to your hand.',
    imageUrl: getOpImageProxyUrl('OP01-016'),
  },
  {
    code: 'OP01-001',
    name: 'Roronoa Zoro',
    category: 'leader',
    colors: ['Red'],
    cost: 0,
    power: 5000,
    life: 5,
    traits: ['Supernovas', 'Straw Hat Crew'],
    keywords: [],
    effectText: '[DON!! x1] [Your Turn] All of your Characters gain +1000 power.',
    imageUrl: getOpImageProxyUrl('OP01-001'),
  },
  {
    code: 'OP01-025',
    name: 'Roronoa Zoro',
    category: 'character',
    colors: ['Red'],
    cost: 3,
    power: 5000,
    counter: 0,
    traits: ['Supernovas', 'Straw Hat Crew'],
    keywords: ['rush'],
    effectText: '[Rush] (This card can attack on the turn in which it is played.)',
    imageUrl: getOpImageProxyUrl('OP01-025'),
  },
  {
    code: 'OP01-013',
    name: 'Sanji',
    category: 'character',
    colors: ['Red'],
    cost: 2,
    power: 3000,
    counter: 2000,
    traits: ['Straw Hat Crew'],
    keywords: [],
    effectText: 'Counter +2000. [Activate: Main] [Once Per Turn] You may add 1 card from your Life area to your hand: This Character gains +2000 power.',
    imageUrl: getOpImageProxyUrl('OP01-013'),
  },
  {
    code: 'OP01-060',
    name: 'Donquixote Doflamingo',
    category: 'leader',
    colors: ['Blue'],
    cost: 0,
    power: 5000,
    life: 5,
    traits: ['The Seven Warlords of the Sea', 'Donquixote Pirates'],
    keywords: [],
    effectText: '[DON!! x2] [When Attacking] Reveal the top card of your deck.',
    imageUrl: getOpImageProxyUrl('OP01-060'),
  },
  {
    code: 'OP02-001',
    name: 'Edward.Newgate',
    category: 'leader',
    colors: ['Red'],
    cost: 0,
    power: 6000,
    life: 6,
    traits: ['The Four Emperors', 'Whitebeard Pirates'],
    keywords: [],
    effectText: '[End of Your Turn] Add 1 card from the top of your Life cards to your hand.',
    imageUrl: getOpImageProxyUrl('OP02-001'),
  },
];

export const OP_BUILTIN_CATALOG: Record<string, OpCardDefinition> = (() => {
  const catalog: Record<string, OpCardDefinition> = {};
  for (const deck of OP_STARTER_DECKS) {
    for (const [code, def] of Object.entries(deck.definitions)) {
      catalog[normalizeOpCardCode(code)] = def;
    }
  }
  for (const def of EXTRA_STAPLES) {
    const code = normalizeOpCardCode(def.code);
    if (!catalog[code]) {
      catalog[code] = def;
    }
  }
  return catalog;
})();
