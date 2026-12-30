import { hydrateOpDeckFromCache } from '../../lib/onePieceClient.ts';
import { getOpDeckById } from '../../lib/opDeckStorage.ts';
import type { LocalSessionHandle, RoomEventHandler } from '../../lib/roomClient.ts';
import { OP_STARTER_DECKS } from '../../../shared/games/onepiece/starterDecks.ts';
import { LocalOpRoomSession } from './localSession.ts';

export async function startLocalGame(params: {
  mode: 'goldfish' | 'bots';
  deckId: string;
  playerName: string;
  onEvent: RoomEventHandler;
}): Promise<LocalSessionHandle> {
  const { mode, deckId, playerName, onEvent } = params;
  const rawDeck = getOpDeckById(deckId) ?? OP_STARTER_DECKS[0];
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
