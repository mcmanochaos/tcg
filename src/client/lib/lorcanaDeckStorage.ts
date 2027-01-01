import { LORCANA_META_DECKS } from '../../shared/games/lorcana/metaDecks.ts';
import { validateLorcanaSavedDeck } from '../../shared/games/lorcana/rules.ts';
import { getLorcanaStarterDeckById } from '../../shared/games/lorcana/starterDecks.ts';
import type { LorcanaSavedDeck } from '../../shared/games/lorcana/types.ts';
import { chooseLorcanaDeckCover } from './deckCover.ts';

const CUSTOM_LORCANA_DECKS_KEY = 'mesatcg:lorcana-decks:v1';


export function loadCustomLorcanaDecks(): LorcanaSavedDeck[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_LORCANA_DECKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed as LorcanaSavedDeck[];
  } catch {
    return [];
  }
}

export function saveCustomLorcanaDecks(decks: LorcanaSavedDeck[]): void {
  try {
    window.localStorage.setItem(CUSTOM_LORCANA_DECKS_KEY, JSON.stringify(decks));
  } catch {
    // Storage quota exceeded — ignore gracefully
  }
}

/** Decks principais: os 5 do meta Core Constructed + decks salvos. */
export function listAllLorcanaDecks(): LorcanaSavedDeck[] {
  return [...LORCANA_META_DECKS, ...loadCustomLorcanaDecks()];
}

export function getLorcanaDeckById(deckId: string): LorcanaSavedDeck | undefined {
  // Ids de starter legado ainda resolvem (salas/links antigos).
  return listAllLorcanaDecks().find((d) => d.id === deckId) ?? getLorcanaStarterDeckById(deckId);
}

/** Saving is refused for invalid decks, with the reasons (Gundam pattern). */
export function upsertCustomLorcanaDeck(deck: LorcanaSavedDeck): LorcanaSavedDeck[] {
  const validation = validateLorcanaSavedDeck(deck);
  if (!validation.valid) {
    throw new Error(
      `Deck Lorcana inválido: ${validation.issues
        .filter((i) => i.level === 'error')
        .map((i) => i.message)
        .join(' ')}`,
    );
  }
  const existing = loadCustomLorcanaDecks();
  const next = existing.filter((d) => d.id !== deck.id);
  next.unshift({
    ...deck,
    coverArtUrl: chooseLorcanaDeckCover(deck),
    isStarter: false,
    isBuiltin: false,
    source: undefined,
    sourceLabel: undefined,
    updatedAt: Date.now(),
  });
  saveCustomLorcanaDecks(next);
  return next;
}

export function deleteCustomLorcanaDeck(deckId: string): LorcanaSavedDeck[] {
  const next = loadCustomLorcanaDecks().filter((d) => d.id !== deckId);
  saveCustomLorcanaDecks(next);
  return next;
}
