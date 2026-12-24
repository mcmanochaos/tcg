import { applyOraclePatterns } from './oraclePatterns.ts';
import type {
  CardDefinition,
  CardFaceData,
  KeywordAbility,
  ManaColor,
  ScryfallWebpImages,
} from './types.ts';

export const SCRYFALL_COLLECTION_BATCH_SIZE = 75;
export const SCRYFALL_MIN_DELAY_MS = 500;
export const SCRYFALL_USER_AGENT = 'MesaTCG-EDH/0.1';

export type ScryfallIdentifier =
  | { id: string }
  | { name: string }
  | { set: string; collector_number: string };

interface RawScryfallImageUris {
  thumb?: string;
  grid?: string;
  display?: string;
}

interface RawScryfallCardFace {
  name?: string;
  mana_cost?: string;
  type_line?: string;
  oracle_text?: string;
  power?: string;
  toughness?: string;
  loyalty?: string;
  colors?: string[];
  image_uris?: RawScryfallImageUris;
}

export interface RawScryfallCard {
  id?: string;
  name: string;
  mana_cost?: string;
  cmc?: number;
  type_line?: string;
  oracle_text?: string;
  power?: string;
  toughness?: string;
  loyalty?: string;
  colors?: string[];
  color_identity?: string[];
  keywords?: string[];
  layout?: string;
  legalities?: Record<string, string>;
  set?: string;
  collector_number?: string;
  image_uris?: RawScryfallImageUris;
  card_faces?: RawScryfallCardFace[];
}

const VALID_COLORS = new Set<ManaColor>(['W', 'U', 'B', 'R', 'G']);

function filterColors(input?: string[]): ManaColor[] {
  if (!input) return [];
  const out: ManaColor[] = [];
  for (const c of input) {
    if (VALID_COLORS.has(c as ManaColor)) {
      out.push(c as ManaColor);
    }
  }
  return out;
}

const WEBP_IMAGE_KEYS: ReadonlyArray<keyof ScryfallWebpImages> = ['thumb', 'grid', 'display'];

/**
 * Ensures an image URL is a non-empty string and never a PNG hotlink.
 */
export function isValidWebpImageUrl(url: unknown): url is string {
  return typeof url === 'string' && url.trim().length > 0 && !/\.png(\?|$)/i.test(url.trim());
}

/**
 * Extracts strictly the modern WebP Scryfall image URIs (`thumb`, `grid`, `display`).
 * Never reads legacy keys (`small`, `normal`, `large`, `border_crop`, `art_crop`, `crop`, `art`) or PNG URLs.
 */
export function extractWebpImages(raw?: RawScryfallImageUris): ScryfallWebpImages | undefined {
  if (!raw) return undefined;
  const images: ScryfallWebpImages = {};
  if (isValidWebpImageUrl(raw.thumb)) images.thumb = raw.thumb.trim();
  if (isValidWebpImageUrl(raw.grid)) images.grid = raw.grid.trim();
  if (isValidWebpImageUrl(raw.display)) images.display = raw.display.trim();
  return Object.keys(images).length > 0 ? images : undefined;
}

/**
 * Returns true if any face on the card definition has a WebP image URI.
 */
export function hasWebpImages(def: CardDefinition): boolean {
  return def.faces.some((f) => Boolean(f.imageUris?.thumb || f.imageUris?.grid || f.imageUris?.display));
}

/**
 * Returns deduplicated normalized lookup keys for a card definition:
 * full name, each face's name, and each segment split by ` // `.
 * Enables matching double-face cards by front or back face name.
 */
export function getCardLookupKeys(def: CardDefinition): string[] {
  const keys = new Set<string>();
  const addKey = (raw?: string) => {
    if (!raw) return;
    const id = normalizeCardId(raw);
    if (id) keys.add(id);
  };
  addKey(def.name);
  for (const part of def.name.split(' // ')) {
    addKey(part);
  }
  for (const face of def.faces) {
    addKey(face.name);
    for (const part of face.name.split(' // ')) {
      addKey(part);
    }
  }
  return Array.from(keys);
}

/**
 * Merges Scryfall-fetched WebP art and face data into an existing definition
 * while preserving the existing `id`, `effects`, and merged `keywords`.
 */
export function mergeScryfallCardData(
  fetched: CardDefinition,
  existing?: CardDefinition,
): CardDefinition {
  if (!existing) return applyOraclePatterns(fetched);
  if (fetched.isFallback) return existing;
  return applyOraclePatterns({
    ...fetched,
    id: existing.id,
    canBeCommander: existing.canBeCommander || fetched.canBeCommander,
    isAura: existing.isAura ?? fetched.isAura,
    isEquipment: existing.isEquipment ?? fetched.isEquipment,
    attachmentBonus: existing.attachmentBonus ?? fetched.attachmentBonus,
    effects: existing.effects ?? fetched.effects,
    triggers: existing.triggers ?? fetched.triggers,
    activatedAbilities: existing.activatedAbilities ?? fetched.activatedAbilities,
    legalities: fetched.legalities ?? existing.legalities,
    keywords: Array.from(new Set([...fetched.keywords, ...existing.keywords])),
  });
}

const KEYWORD_MAP: Array<[string, KeywordAbility]> = [
  ['flying', 'flying'],
  ['trample', 'trample'],
  ['deathtouch', 'deathtouch'],
  ['lifelink', 'lifelink'],
  ['vigilance', 'vigilance'],
  ['haste', 'haste'],
  ['first strike', 'first_strike'],
  ['double strike', 'first_strike'],
  ['reach', 'reach'],
  ['menace', 'menace'],
  ['defender', 'defender'],
  ['hexproof', 'hexproof'],
  ['indestructible', 'indestructible'],
];

export function normalizeKeywords(keywords?: string[], oracleText?: string): KeywordAbility[] {
  const found = new Set<KeywordAbility>();
  if (keywords) {
    for (const kw of keywords) {
      const lower = kw.toLowerCase();
      for (const [needle, normalized] of KEYWORD_MAP) {
        if (lower === needle) found.add(normalized);
      }
    }
  }
  if (oracleText && found.size === 0) {
    const lower = oracleText.toLowerCase();
    for (const [needle, normalized] of KEYWORD_MAP) {
      if (new RegExp(`\\b${needle}\\b`).test(lower)) {
        found.add(normalized);
      }
    }
  }
  return Array.from(found);
}

export function normalizeCardId(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function parseScryfallCard(raw: RawScryfallCard): CardDefinition {
  const rootImages = extractWebpImages(raw.image_uris);
  const rawFaces = Array.isArray(raw.card_faces) && raw.card_faces.length > 0 ? raw.card_faces : null;

  const faces: CardFaceData[] = rawFaces
    ? rawFaces.map((face, idx) => ({
        name: face.name ?? raw.name,
        manaCost: face.mana_cost ?? (idx === 0 ? raw.mana_cost ?? '' : ''),
        typeLine: face.type_line ?? raw.type_line ?? '',
        oracleText: face.oracle_text ?? '',
        power: face.power,
        toughness: face.toughness,
        loyalty: face.loyalty,
        colors: filterColors(face.colors ?? (idx === 0 ? raw.colors : undefined)),
        imageUris: extractWebpImages(face.image_uris) ?? (idx === 0 ? rootImages : undefined),
      }))
    : [
        {
          name: raw.name,
          manaCost: raw.mana_cost ?? '',
          typeLine: raw.type_line ?? '',
          oracleText: raw.oracle_text ?? '',
          power: raw.power,
          toughness: raw.toughness,
          loyalty: raw.loyalty,
          colors: filterColors(raw.colors),
          imageUris: rootImages,
        },
      ];

  const primary = faces[0];
  const fullTypeLine = primary.typeLine || raw.type_line || '';
  const lowerType = fullTypeLine.toLowerCase();
  const isLegendary = lowerType.includes('legendary');
  const isBasicLand = lowerType.includes('basic') && lowerType.includes('land');
  const isLand = lowerType.includes('land');
  const isCreature = lowerType.includes('creature');
  const isInstantOrSorcery = lowerType.includes('instant') || lowerType.includes('sorcery');
  const isAura = lowerType.includes('aura');
  const isEquipment = lowerType.includes('equipment');
  const oracle = faces.map((f) => f.oracleText).join('\n---\n');
  const canBeCommander =
    (isLegendary && isCreature) || oracle.toLowerCase().includes('can be your commander');

  return applyOraclePatterns({
    id: normalizeCardId(raw.name),
    name: raw.name,
    manaCost: primary.manaCost,
    cmc: typeof raw.cmc === 'number' ? raw.cmc : 0,
    typeLine: fullTypeLine,
    oracleText: primary.oracleText,
    power: primary.power,
    toughness: primary.toughness,
    loyalty: primary.loyalty,
    colors: filterColors(raw.colors ?? primary.colors),
    colorIdentity: filterColors(raw.color_identity),
    keywords: normalizeKeywords(raw.keywords, primary.oracleText),
    isLegendary,
    isBasicLand,
    isLand,
    isCreature,
    isInstantOrSorcery,
    isAura: isAura || undefined,
    isEquipment: isEquipment || undefined,
    canBeCommander,
    layout: raw.layout ?? (faces.length > 1 ? 'transform' : 'normal'),
    faces,
    legalities: raw.legalities && typeof raw.legalities === 'object' ? { ...raw.legalities } : undefined,
    setCode: raw.set,
    collectorNumber: raw.collector_number,
  });
}

export function chunkScryfallIdentifiers(
  identifiers: ScryfallIdentifier[],
  batchSize = SCRYFALL_COLLECTION_BATCH_SIZE,
): ScryfallIdentifier[][] {
  const safeSize = Math.max(1, Math.min(SCRYFALL_COLLECTION_BATCH_SIZE, batchSize));
  const chunks: ScryfallIdentifier[][] = [];
  for (let i = 0; i < identifiers.length; i += safeSize) {
    chunks.push(identifiers.slice(i, i + safeSize));
  }
  return chunks;
}

export function getCardFaceData(def: CardDefinition, activeFace: 0 | 1): CardFaceData {
  if (def.faces.length === 0) {
    return {
      name: def.name,
      manaCost: def.manaCost,
      typeLine: def.typeLine,
      oracleText: def.oracleText,
      power: def.power,
      toughness: def.toughness,
      loyalty: def.loyalty,
      colors: def.colors,
    };
  }
  return def.faces[activeFace] ?? def.faces[0];
}

export function getCardImageUrl(
  def: CardDefinition,
  activeFace: 0 | 1,
  preferred: Array<keyof ScryfallWebpImages> = ['grid', 'display', 'thumb'],
): string | undefined {
  const face = getCardFaceData(def, activeFace);
  const uris = face.imageUris ?? def.faces[activeFace]?.imageUris ?? def.faces[0]?.imageUris;
  if (!uris) return undefined;
  for (const key of preferred) {
    const val = uris[key];
    if (isValidWebpImageUrl(val)) return val;
  }
  for (const key of WEBP_IMAGE_KEYS) {
    const val = uris[key];
    if (isValidWebpImageUrl(val)) return val;
  }
  return undefined;
}

export function createFallbackCardDefinition(
  name: string,
  setCode?: string,
  collectorNumber?: string,
): CardDefinition {
  const trimmed = name.trim();
  const id = normalizeCardId(trimmed);
  const lower = trimmed.toLowerCase();
  const isBasic =
    lower === 'plains' ||
    lower === 'island' ||
    lower === 'swamp' ||
    lower === 'mountain' ||
    lower === 'forest' ||
    lower === 'wastes';

  const colorMap: Record<string, ManaColor[]> = {
    plains: ['W'],
    island: ['U'],
    swamp: ['B'],
    mountain: ['R'],
    forest: ['G'],
  };
  const identity = colorMap[lower] ?? [];

  return {
    id,
    name: trimmed,
    manaCost: '',
    cmc: 0,
    typeLine: isBasic ? `Basic Land — ${trimmed}` : 'Carta Importada (texto)',
    oracleText: isBasic
      ? `({T}: Adicione mana ${identity[0] ?? 'C'}.)`
      : 'Dados da Scryfall indisponíveis. Use os controles manuais da mesa.',
    colors: [],
    colorIdentity: identity,
    keywords: [],
    isLegendary: false,
    isBasicLand: isBasic,
    isLand: isBasic,
    isCreature: false,
    isInstantOrSorcery: false,
    canBeCommander: false,
    layout: 'normal',
    faces: [
      {
        name: trimmed,
        manaCost: '',
        typeLine: isBasic ? `Basic Land — ${trimmed}` : 'Carta Importada (texto)',
        oracleText: isBasic
          ? `({T}: Adicione mana ${identity[0] ?? 'C'}.)`
          : 'Dados da Scryfall indisponíveis. Use os controles manuais da mesa.',
        colors: [],
      },
    ],
    setCode,
    collectorNumber,
    isFallback: true,
  };
}
