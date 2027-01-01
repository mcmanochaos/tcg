import { getDeckById } from '../../lib/edhDeckStorage.ts';
import type { RoomEventHandler } from '../../lib/roomClient.ts';
import {
  enrichDecksWithScryfallImages,
  hydrateDeckFromCache,
  hydrateStarterDecksFromCache,
  preloadStarterDecks,
} from '../../lib/scryfallClient.ts';
import { getFormatConfig, type MagicFormatId } from '../../../shared/games/edh/formats.ts';
import { hasWebpImages } from '../../../shared/games/edh/scryfall.ts';
import { STARTER_DECKS } from '../../../shared/games/edh/starterDecks.ts';
import type { CardDefinition } from '../../../shared/games/edh/types.ts';
import { LocalRoomSession } from './localSession.ts';
import {
  EDH_TUTORIAL_SCRIPT,
  edhTutorialDecks,
  edhTutorialRng,
} from './tutorial.ts';

/** Warm the starter-deck art cache once the player picks Magic. */
export function preload(): void {
  hydrateStarterDecksFromCache();
  void preloadStarterDecks();
}

export async function startLocalGame(params: {
  mode: 'goldfish' | 'bots';
  deckId: string;
  formatId?: MagicFormatId;
  playerName: string;
  onEvent: RoomEventHandler;
  tutorial?: boolean;
}) {
  const { deckId, formatId, playerName, onEvent, tutorial } = params;
  const mode = tutorial ? 'bots' : params.mode;
  const tutorialDecks = tutorial ? edhTutorialDecks() : null;
  const baseDeck = tutorialDecks
    ? tutorialDecks.playerDeck
    : (getDeckById(deckId) ?? STARTER_DECKS[0]);
  const format = getFormatConfig(tutorial ? 'commander' : (formatId ?? baseDeck.formatId));
  const botCount = tutorial ? 1 : mode === 'bots' ? Math.max(1, format.defaultPlayers - 1) : 0;
  const matchDecks = (() => {
    if (tutorialDecks) return [tutorialDecks.playerDeck, tutorialDecks.botDeck];
    if (mode !== 'bots') return [baseDeck];
    if (!format.usesCommander) return [baseDeck];
    const availableStarters = STARTER_DECKS.filter((d) => d.id !== baseDeck.id);
    const pool = availableStarters.length >= 3 ? availableStarters : STARTER_DECKS;
    return [baseDeck, pool[0 % pool.length], pool[1 % pool.length], pool[2 % pool.length]];
  })();

  let readyDecks = matchDecks.map((d) => hydrateDeckFromCache(d));
  const needsFetch = readyDecks.some((deck) =>
    Object.values(deck.definitions).some((def) => !hasWebpImages(def)),
  );

  let pendingEnrich: Promise<typeof readyDecks> | null = null;
  if (needsFetch) {
    pendingEnrich = enrichDecksWithScryfallImages(readyDecks);
    const raceResult = await Promise.race([
      pendingEnrich,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 7000)),
    ]);
    if (raceResult) {
      readyDecks = raceResult;
      pendingEnrich = null;
    }
  }

  const session = new LocalRoomSession({
    mode,
    formatId: format.id,
    playerName: playerName || 'Você',
    playerDeck: readyDecks[0],
    botDeck: tutorial ? readyDecks[1] : undefined,
    rng: tutorial ? edhTutorialRng : undefined,
    botCount,
    botDelayMs: tutorial ? 1400 : 1100,
    onEvent,
  });
  session.start();

  // If loading hit the 7s timeout, merge the remaining WebP art once batches finish
  if (pendingEnrich) {
    void pendingEnrich.then((lateDecks) => {
      const merged: Record<string, CardDefinition> = {};
      for (const d of lateDecks) {
        Object.assign(merged, d.definitions);
      }
      session.mergeDefinitions(merged);
    });
  }

  return tutorial
    ? Object.assign(session, { tutorialScript: EDH_TUTORIAL_SCRIPT })
    : session;
}
