import { STARTER_DECKS } from '../../shared/games/edh/starterDecks.ts';
import { COMMUNITY_DECKS } from '../../shared/games/edh/communityDecks.ts';
import type { SavedDeck } from '../../shared/games/edh/types.ts';
import { OP_STARTER_DECKS } from '../../shared/games/onepiece/starterDecks.ts';
import type { OpSavedDeck } from '../../shared/games/onepiece/types.ts';
import { LORCANA_STARTER_DECKS } from '../../shared/games/lorcana/starterDecks.ts';
import type { LorcanaSavedDeck } from '../../shared/games/lorcana/types.ts';

const CUSTOM_DECKS_KEY = 'mesatcg:decks:v1';
const CUSTOM_OP_DECKS_KEY = 'mesatcg:op-decks:v1';
const CUSTOM_LORCANA_DECKS_KEY = 'mesatcg:lorcana-decks:v1';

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
  next.unshift({ ...deck, isStarter: false, isCommunity: false, updatedAt: Date.now() });
  saveCustomDecks(next);
  return next;
}

export function deleteCustomDeck(deckId: string): SavedDeck[] {
  const next = loadCustomDecks().filter((d) => d.id !== deckId);
  saveCustomDecks(next);
  return next;
}

// ============================================================
// One Piece Card Game deck storage
// ============================================================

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

// ============================================================
// Disney Lorcana deck storage
// ============================================================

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
