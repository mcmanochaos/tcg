import { LORCANA_META_DECKS } from './metaDecks.ts';
import { LORCANA_CARD_CATALOG } from './starterDecks.ts';
import type {
  LorcanaCardDefinition,
  LorcanaCardType,
  LorcanaDigitalImageUris,
  LorcanaInk,
  LorcanaKeyword,
} from './types.ts';

export const LORCANA_UPSTREAM_DELAY_MS = 75;
export const LORCANA_CARD_BATCH_SIZE = 12;

export interface RawLorcastCard {
  id?: string;
  name?: string;
  version?: string | null;
  ink?: string | null;
  inkwell?: boolean | null;
  cost?: number | null;
  type?: string | string[] | null;
  classifications?: string[] | null;
  strength?: number | null;
  willpower?: number | null;
  lore?: number | null;
  move_cost?: number | null;
  text?: string | null;
  keywords?: string[] | null;
  collector_number?: string | null;
  set?: { code?: string | null; id?: string | null; name?: string | null } | null;
  legalities?: { core?: string; [k: string]: string | undefined } | null;
  image_uris?: {
    digital?: {
      small?: string | null;
      normal?: string | null;
      large?: string | null;
    } | null;
  } | null;
}

const VALID_INKS: readonly LorcanaInk[] = [
  'Amber',
  'Amethyst',
  'Emerald',
  'Ruby',
  'Sapphire',
  'Steel',
];

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeLorcanaLookupKey(fullName: string): string {
  return fullName
    .trim()
    .toLowerCase()
    .replace(/\s+[–—-]\s+/g, ' - ')
    .replace(/\s+/g, ' ');
}

/**
 * Punctuation-insensitive lookup key so starter names like
 * "Pascal - Rapunzel Companion" match "Pascal - Rapunzel's Companion".
 */
export function normalizeLorcanaLooseKey(fullName: string): string {
  return fullName
    .trim()
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/\s+[–—-]\s+/g, ' ')
    .replace(/[^a-z0-9 ]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const LORCANA_BUILTIN_CATALOG: Record<string, LorcanaCardDefinition> = (() => {
  const index: Record<string, LorcanaCardDefinition> = {};
  // Starters legados entram no catálogo (importação/compatibilidade);
  // os decks do meta têm prioridade nas definições compartilhadas.
  const metaDefs = LORCANA_META_DECKS.flatMap((deck) => Object.values(deck.definitions));
  for (const def of [...Object.values(LORCANA_CARD_CATALOG), ...metaDefs]) {
    index[def.id] = def;
    index[normalizeLorcanaLookupKey(def.fullName)] = def;
  }
  return index;
})();

function normalizeInk(rawInk: string | null | undefined): LorcanaInk {
  if (!rawInk) return 'Amber';
  const lower = rawInk.trim().toLowerCase();
  return VALID_INKS.find((ink) => ink.toLowerCase() === lower) ?? 'Amber';
}

function normalizeCardType(rawType: string | string[] | null | undefined): LorcanaCardType {
  const parts = Array.isArray(rawType)
    ? rawType.filter((p): p is string => typeof p === 'string')
    : typeof rawType === 'string'
      ? rawType.split(/[,/\s]+/).filter(Boolean)
      : [];

  const lower = parts.map((p) => p.trim().toLowerCase());
  if (lower.includes('song')) return 'Song';
  if (lower.includes('location')) return 'Location';
  if (lower.includes('item')) return 'Item';
  if (lower.includes('action')) return 'Action';
  if (lower.includes('character')) return 'Character';
  return 'Character';
}

function parseKeywords(
  rawKeywords: string[] | null | undefined,
  text: string,
): {
  keywords: LorcanaKeyword[];
  keywordValues?: Partial<
    Record<'challenger' | 'resist' | 'singer' | 'shift' | 'boost' | 'sing_together', number>
  >;
} {
  const found = new Set<LorcanaKeyword>();
  const values: Partial<
    Record<'challenger' | 'resist' | 'singer' | 'shift' | 'boost' | 'sing_together', number>
  > = {};

  const tokens = Array.isArray(rawKeywords)
    ? rawKeywords.filter((k): k is string => typeof k === 'string')
    : [];
  const combined = [...tokens, text].join('\n');

  const simpleKeywords: LorcanaKeyword[] = [
    'rush',
    'evasive',
    'bodyguard',
    'ward',
    'reckless',
    'support',
    'alert',
  ];
  for (const kw of simpleKeywords) {
    // Only the API keyword list counts: card text mentioning a keyword is
    // usually conditional/granted (Pascal gains Evasive, Aurora grants Ward)
    // and must not become an unconditional keyword.
    const tokenHit = tokens.some((t) => t.trim().toLowerCase() === kw);
    if (tokenHit) {
      found.add(kw);
    }
  }

  const challengerMatch = combined.match(/\bchallenger\s*\+?(\d+)/i);
  if (tokens.some((t) => t.toLowerCase().startsWith('challenger'))) {
    found.add('challenger');
    if (challengerMatch) {
      values.challenger = Number.parseInt(challengerMatch[1], 10);
    }
  }

  const resistMatch = combined.match(/\bresist\s*\+?(\d+)/i);
  if (tokens.some((t) => t.toLowerCase().startsWith('resist'))) {
    found.add('resist');
    if (resistMatch) {
      values.resist = Number.parseInt(resistMatch[1], 10);
    }
  }

  const singerMatch = combined.match(/\bsinger\s*(\d+)/i);
  if (tokens.some((t) => t.toLowerCase().startsWith('singer'))) {
    found.add('singer');
    if (singerMatch) {
      values.singer = Number.parseInt(singerMatch[1], 10);
    }
  }

  const shiftMatch = combined.match(/\bshift\s*(\d+)/i);
  if (tokens.some((t) => t.toLowerCase().startsWith('shift'))) {
    found.add('shift');
    if (shiftMatch) {
      values.shift = Number.parseInt(shiftMatch[1], 10);
    }
  }

  const boostMatch = combined.match(/\bboost\s*(\d+)/i);
  if (tokens.some((t) => t.toLowerCase().startsWith('boost'))) {
    found.add('boost');
    if (boostMatch) {
      values.boost = Number.parseInt(boostMatch[1], 10);
    }
  }

  const singTogetherMatch = combined.match(/\bsing together\s*(\d+)/i);
  if (tokens.some((t) => t.toLowerCase().startsWith('sing together'))) {
    found.add('sing_together');
    if (singTogetherMatch) {
      values.sing_together = Number.parseInt(singTogetherMatch[1], 10);
    }
  }

  return {
    keywords: Array.from(found),
    keywordValues: Object.keys(values).length > 0 ? values : undefined,
  };
}

function parseShiftBaseNames(text: string, cardName: string): string[] | undefined {
  const match = text.match(/characters named ([^.]+)\.\)/i);
  if (!match) return undefined;
  const names = match[1]
    .split(/\s+or\s+/i)
    .map((n) => n.trim())
    .filter(Boolean);
  if (names.length === 0 || (names.length === 1 && names[0] === cardName)) {
    return undefined;
  }
  return names;
}

function cleanUrl(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function parseLorcastCard(raw: RawLorcastCard): LorcanaCardDefinition | null {
  const rawName = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!rawName) return null;

  const version =
    typeof raw.version === 'string' && raw.version.trim().length > 0
      ? raw.version.trim()
      : undefined;
  const fullName = version ? `${rawName} - ${version}` : rawName;
  const text = typeof raw.text === 'string' ? raw.text : '';
  const { keywords, keywordValues } = parseKeywords(raw.keywords, text);

  const digital = raw.image_uris?.digital;
  const small = cleanUrl(digital?.small);
  const normal = cleanUrl(digital?.normal);
  const large = cleanUrl(digital?.large);
  const imageUris: LorcanaDigitalImageUris | undefined =
    small || normal || large ? { small, normal, large } : undefined;
  const imageUrl = normal ?? small ?? large;

  let legalities: LorcanaCardDefinition['legalities'];
  if (raw.legalities && typeof raw.legalities === 'object') {
    const cleaned: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(raw.legalities)) {
      if (typeof v === 'string' && v.trim().length > 0) {
        cleaned[k] = v.trim();
      }
    }
    if (Object.keys(cleaned).length > 0) {
      legalities = cleaned;
    }
  }

  return {
    id: typeof raw.id === 'string' && raw.id.trim().length > 0 ? raw.id.trim() : `lor-${slug(fullName)}`,
    name: rawName,
    version,
    fullName,
    ink: normalizeInk(raw.ink),
    inkable: Boolean(raw.inkwell),
    cost: typeof raw.cost === 'number' && Number.isFinite(raw.cost) ? raw.cost : 0,
    type: normalizeCardType(raw.type),
    classifications: Array.isArray(raw.classifications)
      ? raw.classifications.filter((c): c is string => typeof c === 'string')
      : [],
    strength: typeof raw.strength === 'number' && Number.isFinite(raw.strength) ? raw.strength : undefined,
    willpower: typeof raw.willpower === 'number' && Number.isFinite(raw.willpower) ? raw.willpower : undefined,
    lore: typeof raw.lore === 'number' && Number.isFinite(raw.lore) ? raw.lore : undefined,
    moveCost: typeof raw.move_cost === 'number' && Number.isFinite(raw.move_cost) ? raw.move_cost : undefined,
    keywords,
    keywordValues,
    shiftBaseNames: parseShiftBaseNames(text, rawName),
    text,
    imageUrl,
    imageUris,
    legalities,
    setCode:
      raw.set && typeof raw.set.code === 'string' && raw.set.code.trim().length > 0
        ? raw.set.code.trim()
        : undefined,
    collectorNumber:
      typeof raw.collector_number === 'string' && raw.collector_number.trim().length > 0
        ? raw.collector_number.trim()
        : undefined,
  };
}

export function createFallbackLorcanaCardDefinition(entry: {
  name: string;
  version?: string;
  fullName?: string;
  setCode?: string;
  collectorNumber?: string;
}): LorcanaCardDefinition {
  const version = entry.version?.trim() || undefined;
  const name = entry.name.trim();
  const fullName = entry.fullName?.trim() || (version ? `${name} - ${version}` : name);
  return {
    id: `lor-fallback-${slug(fullName)}`,
    name,
    version,
    fullName,
    ink: 'Amber',
    inkable: true,
    cost: 2,
    type: 'Character',
    classifications: [],
    strength: 2,
    willpower: 2,
    lore: 1,
    keywords: [],
    text: 'Carta criada em modo texto (indisponível na Lorcast API).',
    setCode: entry.setCode,
    collectorNumber: entry.collectorNumber,
  };
}

/**
 * Merges Lorcast API data into an existing definition while preserving
 * starter deck IDs and automated onPlayEffect hooks.
 */
export function mergeLorcanaCardData(
  fetched: LorcanaCardDefinition,
  existing?: LorcanaCardDefinition,
): LorcanaCardDefinition {
  if (!existing) return fetched;
  const mergedImageUris = fetched.imageUris ?? existing.imageUris;
  return {
    ...existing,
    ...fetched,
    id: existing.id,
    onPlayEffect: existing.onPlayEffect ?? fetched.onPlayEffect,
    effects: existing.effects ?? fetched.effects,
    // API data is authoritative for keywords: hand-written starter keywords
    // must not survive hydration (that kept wrong keywords next to the
    // correct card image).
    keywords: fetched.keywords,
    keywordValues: fetched.keywordValues ?? existing.keywordValues,
    imageUris: mergedImageUris,
    imageUrl: fetched.imageUrl ?? mergedImageUris?.normal ?? mergedImageUris?.small ?? existing.imageUrl,
    legalities: fetched.legalities ?? existing.legalities,
    setCode: fetched.setCode ?? existing.setCode,
    collectorNumber: fetched.collectorNumber ?? existing.collectorNumber,
  };
}

export function getLorcanaCardImageUrl(
  def: Pick<LorcanaCardDefinition, 'imageUris' | 'imageUrl'>,
  size: 'small' | 'normal' | 'large' = 'normal',
): string | undefined {
  if (size === 'small') {
    return def.imageUris?.small ?? def.imageUris?.normal ?? def.imageUris?.large ?? def.imageUrl;
  }
  if (size === 'large') {
    return def.imageUris?.large ?? def.imageUris?.normal ?? def.imageUris?.small ?? def.imageUrl;
  }
  return def.imageUris?.normal ?? def.imageUris?.small ?? def.imageUris?.large ?? def.imageUrl;
}

export function hasLorcanaAvifImages(
  def: Pick<LorcanaCardDefinition, 'imageUris' | 'imageUrl'>,
): boolean {
  return Boolean(def.imageUris?.small || def.imageUris?.normal || def.imageUris?.large);
}
