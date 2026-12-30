import { LORCANA_STARTER_DECKS } from '../../shared/games/lorcana/starterDecks.ts';
import type { LorcanaSavedDeck } from '../../shared/games/lorcana/types.ts';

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

export function listAllLorcanaDecks(): LorcanaSavedDeck[] {
  return [...LORCANA_STARTER_DECKS, ...loadCustomLorcanaDecks()];
}

export function getLorcanaDeckById(deckId: string): LorcanaSavedDeck | undefined {
  return listAllLorcanaDecks().find((d) => d.id === deckId);
}

export function upsertCustomLorcanaDeck(deck: LorcanaSavedDeck): LorcanaSavedDeck[] {
  const existing = loadCustomLorcanaDecks();
  const next = existing.filter((d) => d.id !== deck.id);
  next.unshift({ ...deck, isStarter: false, updatedAt: Date.now() });
  saveCustomLorcanaDecks(next);
  return next;
}

export function deleteCustomLorcanaDeck(deckId: string): LorcanaSavedDeck[] {
  const next = loadCustomLorcanaDecks().filter((d) => d.id !== deckId);
  saveCustomLorcanaDecks(next);
  return next;
}
