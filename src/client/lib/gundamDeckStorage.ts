import { GUNDAM_META_DECKS } from '../../shared/games/gundam/metaDecks.ts';
import { validateGundamSavedDeck } from '../../shared/games/gundam/rules.ts';
import type { GundamSavedDeck } from '../../shared/games/gundam/types.ts';
import { chooseGundamDeckCover } from './deckCover.ts';

const CUSTOM_GUNDAM_DECKS_KEY = 'mesatcg:gundam-decks:v1';

export function loadCustomGundamDecks(): GundamSavedDeck[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_GUNDAM_DECKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed as GundamSavedDeck[];
  } catch {
    return [];
  }
}

export function saveCustomGundamDecks(decks: GundamSavedDeck[]): void {
  try {
    window.localStorage.setItem(CUSTOM_GUNDAM_DECKS_KEY, JSON.stringify(decks));
  } catch {
    // Storage quota exceeded — ignore gracefully
  }
}

export function listAllGundamDecks(): GundamSavedDeck[] {
  return [...GUNDAM_META_DECKS, ...loadCustomGundamDecks()];
}

export function getGundamDeckById(deckId: string): GundamSavedDeck | undefined {
  return listAllGundamDecks().find((d) => d.id === deckId);
}

/** Saving is refused for invalid decks, with the reasons (One Piece pattern). */
export function upsertCustomGundamDeck(deck: GundamSavedDeck): GundamSavedDeck[] {
  const validation = validateGundamSavedDeck(deck);
  if (!validation.valid) {
    throw new Error(`Deck Gundam inválido: ${validation.issues.filter((i) => i.level === 'error').map((i) => i.message).join(' ')}`);
  }
  const existing = loadCustomGundamDecks();
  const next = existing.filter((d) => d.id !== deck.id);
  next.unshift({
    ...deck,
    coverArtUrl: chooseGundamDeckCover(deck),
    isStarter: false,
    updatedAt: Date.now(),
  });
  saveCustomGundamDecks(next);
  return next;
}

export function deleteCustomGundamDeck(deckId: string): GundamSavedDeck[] {
  const next = loadCustomGundamDecks().filter((d) => d.id !== deckId);
  saveCustomGundamDecks(next);
  return next;
}
