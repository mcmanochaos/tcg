import { hydrateOpDeckFromCache } from '../../lib/onePieceClient.ts';
import { getOpDeckById } from '../../lib/opDeckStorage.ts';
import type { RoomEventHandler } from '../../lib/roomClient.ts';
import { OP_META_DECKS } from '../../../shared/games/onepiece/metaDecks.ts';
import { LocalOpRoomSession } from './localSession.ts';
import { OP_TUTORIAL_SCRIPT, opTutorialDecks, opTutorialRng } from './tutorial.ts';

export async function startLocalGame(params: {
  mode: 'goldfish' | 'bots';
  deckId: string;
  playerName: string;
  onEvent: RoomEventHandler;
  tutorial?: boolean;
}) {
  const { mode, deckId, playerName, onEvent, tutorial } = params;
  if (tutorial) {
    const { playerDeck, botDeck } = opTutorialDecks();
    const session = new LocalOpRoomSession({
      mode: 'bots',
      playerName: playerName || 'Você',
      playerDeck: hydrateOpDeckFromCache(playerDeck),
      botDeck: hydrateOpDeckFromCache(botDeck),
      rng: opTutorialRng,
      botDelayMs: 1100,
      onEvent,
    });
    session.start();
    return Object.assign(session, { tutorialScript: OP_TUTORIAL_SCRIPT });
  }
  const rawDeck = getOpDeckById(deckId) ?? OP_META_DECKS[0];
  const deck = hydrateOpDeckFromCache(rawDeck);
  // Throws on an invalid deck (e.g. saved before validation was enforced);
  // the App turns that into a toast with the reason.
  const session = new LocalOpRoomSession({
    mode,
    playerName: playerName || 'Você',
    playerDeck: deck,
    botDelayMs: 950,
    onEvent,
  });
  session.start();
  return session;
}
