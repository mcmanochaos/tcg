import type { GameType } from '../../shared/platform/types.ts';

/**
 * Visual identity data: playmats (tabuleiros) and sleeves per game.
 *
 * Art comes from the same sources the app already uses for card images:
 * Scryfall art crops (Magic), the Worker image proxies (One Piece and
 * Gundam, whose publishers block hotlinking) and Lorcast (Lorcana).
 * Choices persist per game in localStorage.
 */
export interface VisualArt {
  id: string;
  name: string;
  /** Full-card or art-crop image URL. CSS crops it for mat/sleeve use. */
  imageUrl: string;
  /** Vertical focus (0-100) for the art band on the table. */
  focusY?: number;
}

export interface GameVisualTheme {
  game: GameType;
  label: string;
  accentClass: string;
  ringClass: string;
  heroArt: string;
  heroCard: string;
  playmats: VisualArt[];
  sleeves: VisualArt[];
}

const opImg = (code: string) => `/api/onepiece/image/${code}`;
const gundamImg = (code: string) => `/api/gundam/image/${code}`;
const scryArt = (path: string) => `https://cards.scryfall.io/art_crop/front/${path}`;
const scryCard = (path: string) => `https://cards.scryfall.io/normal/front/${path}`;
const lorArt = (id: string) => `https://cards.lorcast.io/card/digital/large/${id}.avif`;

const ATRAXA = 'd/0/d0d33d52-3d28-4635-b985-51e126289259.jpg?1783930136';
const UR_DRAGON = '1/0/10d42b35-844f-4a64-9981-c6118d45e826.jpg?1783915607';
const EDGAR = 'a/5/a577ba08-0aa8-45be-aa83-d5078770127c.jpg?1783908078';
const KRENKO = '8/2/824b2d73-2151-4e5e-9f05-8f63e2bdcaa9.jpg?1783909065';
const LILIANA = 'e/f/efbb7256-9337-4183-8bda-a419f3f2c501.jpg?1783907977';

export const GAME_VISUAL_THEMES: Record<GameType, GameVisualTheme> = {
  edh: {
    game: 'edh',
    label: 'Magic EDH',
    accentClass: 'text-amber-300',
    ringClass: 'ring-amber-400',
    heroArt: scryArt(ATRAXA),
    heroCard: scryCard(ATRAXA),
    playmats: [
      { id: 'atraxa', name: 'Atraxa', imageUrl: scryArt(ATRAXA), focusY: 30 },
      { id: 'ur-dragon', name: 'The Ur-Dragon', imageUrl: scryArt(UR_DRAGON), focusY: 35 },
      { id: 'edgar', name: 'Edgar Markov', imageUrl: scryArt(EDGAR), focusY: 25 },
      { id: 'krenko', name: 'Krenko', imageUrl: scryArt(KRENKO), focusY: 30 },
      { id: 'liliana', name: 'Liliana', imageUrl: scryArt(LILIANA), focusY: 20 },
    ],
    sleeves: [
      { id: 'atraxa', name: 'Atraxa', imageUrl: scryArt(ATRAXA) },
      { id: 'ur-dragon', name: 'The Ur-Dragon', imageUrl: scryArt(UR_DRAGON) },
      { id: 'edgar', name: 'Edgar Markov', imageUrl: scryArt(EDGAR) },
      { id: 'liliana', name: 'Liliana', imageUrl: scryArt(LILIANA) },
    ],
  },
  onepiece: {
    game: 'onepiece',
    label: 'One Piece',
    accentClass: 'text-rose-300',
    ringClass: 'ring-rose-400',
    heroArt: opImg('OP01-003'),
    heroCard: opImg('OP01-003'),
    playmats: [
      { id: 'luffy', name: 'Luffy', imageUrl: opImg('OP01-003'), focusY: 18 },
      { id: 'nami', name: 'Nami', imageUrl: opImg('OP01-016'), focusY: 18 },
      { id: 'robin', name: 'Robin', imageUrl: opImg('OP01-017'), focusY: 18 },
      { id: 'zoro', name: 'Zoro', imageUrl: opImg('OP01-001'), focusY: 18 },
      { id: 'sanji', name: 'Sanji', imageUrl: opImg('OP01-013'), focusY: 18 },
      { id: 'hancock', name: 'Boa Hancock', imageUrl: opImg('OP07-038'), focusY: 15 },
    ],
    sleeves: [
      { id: 'nami', name: 'Nami', imageUrl: opImg('OP01-016') },
      { id: 'robin', name: 'Robin', imageUrl: opImg('OP01-017') },
      { id: 'sanji', name: 'Sanji', imageUrl: opImg('OP01-013') },
      { id: 'luffy', name: 'Luffy', imageUrl: opImg('OP01-003') },
    ],
  },
  gundam: {
    game: 'gundam',
    label: 'Gundam',
    accentClass: 'text-sky-300',
    ringClass: 'ring-sky-400',
    heroArt: gundamImg('GD01-001'),
    heroCard: gundamImg('GD01-001'),
    playmats: [
      { id: 'rx78', name: 'RX-78-2 Gundam', imageUrl: gundamImg('GD01-001'), focusY: 20 },
      { id: 'nu', name: 'Nu Gundam', imageUrl: gundamImg('GD05-017'), focusY: 20 },
      { id: 'strike-freedom', name: 'Strike Freedom', imageUrl: gundamImg('GD05-002'), focusY: 20 },
      { id: 'wing-zero', name: 'Wing Gundam Zero', imageUrl: gundamImg('GD01-024'), focusY: 20 },
      { id: 'unicorn', name: 'Unicorn Gundam', imageUrl: gundamImg('GD01-002'), focusY: 20 },
      { id: 'barbatos', name: 'Barbatos Lupus Rex', imageUrl: gundamImg('EB01-004'), focusY: 20 },
      { id: 'aerial', name: 'Gundam Aerial', imageUrl: gundamImg('GD01-067'), focusY: 20 },
    ],
    sleeves: [
      { id: 'rx78', name: 'RX-78-2', imageUrl: gundamImg('GD01-001') },
      { id: 'nu', name: 'Nu Gundam', imageUrl: gundamImg('GD05-017') },
      { id: 'strike-freedom', name: 'Strike Freedom', imageUrl: gundamImg('GD05-002') },
      { id: 'unicorn', name: 'Unicorn', imageUrl: gundamImg('GD01-002') },
    ],
  },
  lorcana: {
    game: 'lorcana',
    label: 'Disney Lorcana',
    accentClass: 'text-purple-300',
    ringClass: 'ring-purple-400',
    heroArt: lorArt('crd_a6a007b0f7ae4fa19480721bacd2b0b6'),
    heroCard: lorArt('crd_1fc96a36c5a94f05a295d7d565ece2b8'),
    playmats: [
      { id: 'mickey', name: 'Mickey', imageUrl: lorArt('crd_1fc96a36c5a94f05a295d7d565ece2b8'), focusY: 18 },
      { id: 'elsa', name: 'Elsa', imageUrl: lorArt('crd_a6a007b0f7ae4fa19480721bacd2b0b6'), focusY: 18 },
      { id: 'maleficent', name: 'Malévola', imageUrl: lorArt('crd_d3bfcff390e54c9bbd1027b57320d621'), focusY: 18 },
      { id: 'stitch', name: 'Stitch', imageUrl: lorArt('crd_efcb250575354ffd8cdce9e8c45d52bf'), focusY: 18 },
      { id: 'moana', name: 'Moana', imageUrl: lorArt('crd_49b96ca319434f588d5d36b30597c832'), focusY: 18 },
      { id: 'rapunzel', name: 'Rapunzel', imageUrl: lorArt('crd_7cfbdaa5c45f4ee9a73d3359c2f206c7'), focusY: 18 },
    ],
    sleeves: [
      { id: 'mickey', name: 'Mickey', imageUrl: lorArt('crd_1fc96a36c5a94f05a295d7d565ece2b8') },
      { id: 'elsa', name: 'Elsa', imageUrl: lorArt('crd_a6a007b0f7ae4fa19480721bacd2b0b6') },
      { id: 'stitch', name: 'Stitch', imageUrl: lorArt('crd_efcb250575354ffd8cdce9e8c45d52bf') },
      { id: 'rapunzel', name: 'Rapunzel', imageUrl: lorArt('crd_7cfbdaa5c45f4ee9a73d3359c2f206c7') },
    ],
  },
};

/**
 * Showcase art per builtin deck, keyed by deck id.
 *
 * Each entry is the deck's own commander/leader/signature card — never a
 * shared fallback. Decks without an entry render a named placeholder in
 * the showcase instead of another deck's art. Codes/names verified
 * against the builtin deck data (metaDecks.ts leaderCode/entries and
 * community commander names) on 2026-12-31.
 */
const scryNamedArt = (exactName: string) =>
  `https://api.scryfall.com/cards/named?exact=${encodeURIComponent(exactName)}&format=image&version=art_crop`;

export const DECK_SHOWCASE_ART: Record<string, string> = {
  // Magic EDH — commander art_crop by exact Scryfall name.
  'comunidade-edh-y-shtola': scryNamedArt("Y'shtola, Night's Blessed"),
  'comunidade-edh-edgar-markov': scryNamedArt('Edgar Markov'),
  'comunidade-edh-the-ur-dragon': scryNamedArt('The Ur-Dragon'),
  'comunidade-edh-atraxa': scryNamedArt("Atraxa, Praetors' Voice"),
  'comunidade-edh-vivi-ornitier': scryNamedArt('Vivi Ornitier'),
  // One Piece — leader card of each meta deck.
  'op-meta-buggy': opImg('OP09-042'),
  'op-meta-rocks': opImg('OP17-039'),
  'op-meta-luffy-st10': opImg('ST10-002'),
  'op-meta-franky': opImg('OP18-021'),
  'op-meta-enel': opImg('OP15-058'),
  // Gundam — signature unit of each meta deck.
  'gundam-meta-mobile-fighter': gundamImg('GD05-033'), // Master Gundam
  'gundam-meta-strike-freedom-blockers': gundamImg('GD05-002'), // Strike Freedom Gundam
  'gundam-meta-qubeley-sazabi': gundamImg('ST13-001'), // Qubeley
  'gundam-meta-nu-gundam': gundamImg('GD05-017'), // Nu Gundam
  'gundam-meta-alphacide': gundamImg('GD06-003'), // GQuuuuuuX (Omega Psycommu Released)
  // Lorcana — signature card of each meta deck (Lorcast ids from metaDecks).
  'lorcana-meta-emerald-steel-evasive': lorArt('crd_5d81f75d900f4ec4b6868519fc9c557e'), // Elinor - Renowned Diplomat
  'lorcana-meta-amber-emerald-circle': lorArt('crd_e573fd1307ec42b6b2dbd9ebb94504f0'), // Circle of Life
  'lorcana-meta-amber-sapphire-detectives': lorArt('crd_8b5e1f11dda44f6890e67ab6f2d065b5'), // Judy Hopps - Lead Detective
  'lorcana-meta-amber-amethyst-demona': lorArt('crd_a6116dcba33643b9a31897960a2267f1'), // Demona - Scourge of the Wyvern Clan
  'lorcana-meta-amethyst-emerald-retro': lorArt('crd_a7afac820f8249d9896e3cc693fe0094'), // Retro Evolution Device
};

/** Showcase art for a deck, or null when unmapped (render a placeholder). */
export function deckShowcaseArt(deckId: string): string | null {
  return DECK_SHOWCASE_ART[deckId] ?? null;
}

export interface VisualPrefs {
  playmatId: string;
  sleeveId: string;
}

const storageKey = (game: GameType) => `mesatcg:visual:${game}:v1`;

export function defaultVisualPrefs(game: GameType): VisualPrefs {
  const theme = GAME_VISUAL_THEMES[game];
  return { playmatId: theme.playmats[0].id, sleeveId: theme.sleeves[0].id };
}

export function loadVisualPrefs(game: GameType): VisualPrefs {
  const fallback = defaultVisualPrefs(game);
  try {
    const raw = window.localStorage.getItem(storageKey(game));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<VisualPrefs>;
    const theme = GAME_VISUAL_THEMES[game];
    return {
      playmatId: theme.playmats.some((m) => m.id === parsed.playmatId)
        ? (parsed.playmatId as string)
        : fallback.playmatId,
      sleeveId: theme.sleeves.some((s) => s.id === parsed.sleeveId)
        ? (parsed.sleeveId as string)
        : fallback.sleeveId,
    };
  } catch {
    return fallback;
  }
}

export function saveVisualPrefs(game: GameType, prefs: VisualPrefs): void {
  try {
    window.localStorage.setItem(storageKey(game), JSON.stringify(prefs));
  } catch {
    // Storage unavailable (private mode etc.) — visual choice just won't persist.
  }
}

export function resolvePlaymat(game: GameType, prefs: VisualPrefs): VisualArt {
  const theme = GAME_VISUAL_THEMES[game];
  return theme.playmats.find((m) => m.id === prefs.playmatId) ?? theme.playmats[0];
}

export function resolveSleeve(game: GameType, prefs: VisualPrefs): VisualArt {
  const theme = GAME_VISUAL_THEMES[game];
  return theme.sleeves.find((s) => s.id === prefs.sleeveId) ?? theme.sleeves[0];
}
