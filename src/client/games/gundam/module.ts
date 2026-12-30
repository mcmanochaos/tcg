import { hydrateGundamDeckFromCache } from '../../lib/gundamClient.ts';
import { getGundamDeckById } from '../../lib/gundamDeckStorage.ts';
import type { LocalSessionHandle, RoomEventHandler } from '../../lib/roomClient.ts';
import { GUNDAM_META_DECKS } from '../../../shared/games/gundam/metaDecks.ts';
import { LocalGundamRoomSession } from './localSession.ts';

export async function startLocalGame(params: {
  mode: 'goldfish' | 'bots';
  deckId: string;
  playerName: string;
  onEvent: RoomEventHandler;
}): Promise<LocalSessionHandle> {
  const { mode, deckId, playerName, onEvent } = params;
  const rawDeck = getGundamDeckById(deckId) ?? GUNDAM_META_DECKS[0];
  const deck = hydrateGundamDeckFromCache(rawDeck);
  // Throws on an invalid deck; the App turns that into a toast with the reason.
  const session = new LocalGundamRoomSession({
    mode,
    playerName: playerName || 'Você',
    playerDeck: deck,
    botDelayMs: 950,
    onEvent,
  });
  session.start();
  return session;
}
