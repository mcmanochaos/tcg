import { STARTER_DECKS } from '../../shared/games/edh/starterDecks.ts';
import { COMMUNITY_DECKS } from '../../shared/games/edh/communityDecks.ts';
import type { SavedDeck } from '../../shared/games/edh/types.ts';
import { chooseEdhDeckCover } from './deckCover.ts';

const CUSTOM_DECKS_KEY = 'mesatcg:decks:v1';

export function loadCustomDecks(): SavedDeck[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_DECKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed as SavedDeck[];
  } catch {
    return [];
  }
}

export function saveCustomDecks(decks: SavedDeck[]): void {
  try {
    window.localStorage.setItem(CUSTOM_DECKS_KEY, JSON.stringify(decks));
  } catch {
    // Storage quota exceeded — ignore gracefully
  }
}

export function listAllDecks(): SavedDeck[] {
  return [...STARTER_DECKS, ...COMMUNITY_DECKS, ...loadCustomDecks()];
}

export function getDeckById(deckId: string): SavedDeck | undefined {
  return listAllDecks().find((d) => d.id === deckId);
}

export function upsertCustomDeck(deck: SavedDeck): SavedDeck[] {
  const existing = loadCustomDecks();
  const next = existing.filter((d) => d.id !== deck.id);
  next.unshift({
    ...deck,
    coverArtUrl: chooseEdhDeckCover(deck),
    isStarter: false,
    isCommunity: false,
    updatedAt: Date.now(),
  });
  saveCustomDecks(next);
  return next;
}

export function deleteCustomDeck(deckId: string): SavedDeck[] {
  const next = loadCustomDecks().filter((d) => d.id !== deckId);
  saveCustomDecks(next);
  return next;
}

