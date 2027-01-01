import {
  enrichLorcanaDeckWithImages,
  hydrateLorcanaDeckFromCache,
  hydrateLorcanaStarterDecksFromCache,
  preloadLorcanaStarterDecks,
} from '../../lib/lorcanaClient.ts';
import { getLorcanaDeckById } from '../../lib/lorcanaDeckStorage.ts';
import type {
  RoomEventHandler,
  SavedLocalLorcanaGame,
} from '../../lib/roomClient.ts';
import { LORCANA_META_DECKS } from '../../../shared/games/lorcana/metaDecks.ts';
import type { LorcanaCardDefinition } from '../../../shared/games/lorcana/types.ts';
import { LocalLorcanaRoomSession } from './localSession.ts';
import {
  LORCANA_TUTORIAL_SCRIPT,
  lorcanaTutorialDecks,
  lorcanaTutorialRng,
} from './tutorial.ts';

/** Warm the meta-deck art cache once the player picks Lorcana. */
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
  tutorial?: boolean;
}) {
  const { mode, deckId, playerName, onEvent, restore, tutorial } = params;
  const tutorialDecks = tutorial ? lorcanaTutorialDecks() : null;
  const rawDeck = tutorialDecks
    ? tutorialDecks.playerDeck
    : (getLorcanaDeckById(deckId) ?? LORCANA_META_DECKS[0]);
  const deck = hydrateLorcanaDeckFromCache(rawDeck);
  // Throws on an invalid deck (e.g. saved before validation was enforced);
  // the App turns that into a toast with the reason.
  const session = new LocalLorcanaRoomSession({
    mode: tutorial ? 'bots' : mode,
    playerName: restore?.playerName || playerName || 'Você',
    playerDeck: deck,
    botDeck: tutorialDecks
      ? hydrateLorcanaDeckFromCache(tutorialDecks.botDeck)
      : undefined,
    rng: tutorial ? lorcanaTutorialRng : undefined,
    disablePersist: tutorial,
    botDelayMs: tutorial ? 1100 : 950,
    restore: tutorial ? undefined : restore,
    onEvent,
  });
  session.start();

  // Hydrate AVIF images asynchronously in background without delaying launch
  const decksToEnrich = tutorialDecks
    ? [deck, hydrateLorcanaDeckFromCache(tutorialDecks.botDeck)]
    : mode === 'bots'
      ? [deck, LORCANA_META_DECKS.find((d) => d.id !== deck.id) ?? LORCANA_META_DECKS[0]]
      : [deck];
  void Promise.all(decksToEnrich.map((d) => enrichLorcanaDeckWithImages(d))).then((enriched) => {
    const merged: Record<string, LorcanaCardDefinition> = {};
    for (const d of enriched) {
      Object.assign(merged, d.definitions);
    }
    session.mergeDefinitions(merged);
  });

  return tutorial
    ? Object.assign(session, { tutorialScript: LORCANA_TUTORIAL_SCRIPT })
    : session;
}
