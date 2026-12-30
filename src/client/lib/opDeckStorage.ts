import { OP_STARTER_DECKS } from '../../shared/games/onepiece/starterDecks.ts';
import type { OpSavedDeck } from '../../shared/games/onepiece/types.ts';

const CUSTOM_OP_DECKS_KEY = 'mesatcg:op-decks:v1';


export function loadCustomOpDecks(): OpSavedDeck[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_OP_DECKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed as OpSavedDeck[];
  } catch {
    return [];
  }
}

export function saveCustomOpDecks(decks: OpSavedDeck[]): void {
  try {
    window.localStorage.setItem(CUSTOM_OP_DECKS_KEY, JSON.stringify(decks));
  } catch {
    // Storage quota exceeded — ignore gracefully
  }
}

export function listAllOpDecks(): OpSavedDeck[] {
  return [...OP_STARTER_DECKS, ...loadCustomOpDecks()];
}

export function getOpDeckById(deckId: string): OpSavedDeck | undefined {
  return listAllOpDecks().find((d) => d.id === deckId);
}

export function upsertCustomOpDeck(deck: OpSavedDeck): OpSavedDeck[] {
  const existing = loadCustomOpDecks();
  const next = existing.filter((d) => d.id !== deck.id);
  next.unshift({ ...deck, isStarter: false, updatedAt: Date.now() });
  saveCustomOpDecks(next);
  return next;
}

export function deleteCustomOpDeck(deckId: string): OpSavedDeck[] {
  const next = loadCustomOpDecks().filter((d) => d.id !== deckId);
  saveCustomOpDecks(next);
  return next;
}

