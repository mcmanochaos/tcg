import {
  enrichLorcanaDeckWithImages,
  hydrateLorcanaDeckFromCache,
  hydrateLorcanaStarterDecksFromCache,
  preloadLorcanaStarterDecks,
} from '../../lib/lorcanaClient.ts';
import { getLorcanaDeckById } from '../../lib/lorcanaDeckStorage.ts';
import type {
  LocalSessionHandle,
  RoomEventHandler,
  SavedLocalLorcanaGame,
} from '../../lib/roomClient.ts';
import { LORCANA_STARTER_DECKS } from '../../../shared/games/lorcana/starterDecks.ts';
import type { LorcanaCardDefinition } from '../../../shared/games/lorcana/types.ts';
import { LocalLorcanaRoomSession } from './localSession.ts';

/** Warm the starter-deck art cache once the player picks Lorcana. */
export function preload(): void {
  hydrateLorcanaStarterDecksFromCache();
  void preloadLorcanaStarterDecks();
}

export async function startLocalGame(params: {
  mode: 'goldfish' | 'bots';
  deckId: string;
  playerName: string;
  onEvent: RoomEventHandler;
  restore?: SavedLocalLorcanaGame;
}): Promise<LocalSessionHandle> {
  const { mode, deckId, playerName, onEvent, restore } = params;
  const rawDeck = getLorcanaDeckById(deckId) ?? LORCANA_STARTER_DECKS[0];
  const deck = hydrateLorcanaDeckFromCache(rawDeck);
  const session = new LocalLorcanaRoomSession({
    mode,
    playerName: restore?.playerName || playerName || 'Você',
    playerDeck: deck,
    botDelayMs: 950,
    restore,
    onEvent,
  });
  session.start();

  // Hydrate AVIF images asynchronously in background without delaying launch
  const decksToEnrich =
    mode === 'bots'
      ? [deck, LORCANA_STARTER_DECKS.find((d) => d.id !== deck.id) ?? LORCANA_STARTER_DECKS[0]]
      : [deck];
  void Promise.all(decksToEnrich.map((d) => enrichLorcanaDeckWithImages(d))).then((enriched) => {
    const merged: Record<string, LorcanaCardDefinition> = {};
    for (const d of enriched) {
      Object.assign(merged, d.definitions);
    }
    session.mergeDefinitions(merged);
  });

  return session;
}
