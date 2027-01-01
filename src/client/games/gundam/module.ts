import { hydrateGundamDeckFromCache } from '../../lib/gundamClient.ts';
import { getGundamDeckById } from '../../lib/gundamDeckStorage.ts';
import type { RoomEventHandler } from '../../lib/roomClient.ts';
import { GUNDAM_META_DECKS } from '../../../shared/games/gundam/metaDecks.ts';
import { LocalGundamRoomSession } from './localSession.ts';
import {
  GUNDAM_TUTORIAL_SCRIPT,
  gundamTutorialDecks,
  gundamTutorialRng,
} from './tutorial.ts';

export async function startLocalGame(params: {
  mode: 'goldfish' | 'bots';
  deckId: string;
  playerName: string;
  onEvent: RoomEventHandler;
  tutorial?: boolean;
}) {
  const { mode, deckId, playerName, onEvent, tutorial } = params;
  if (tutorial) {
    const { playerDeck, botDeck } = gundamTutorialDecks();
    const session = new LocalGundamRoomSession({
      mode: 'bots',
      playerName: playerName || 'Você',
      playerDeck: hydrateGundamDeckFromCache(playerDeck),
      botDeck: hydrateGundamDeckFromCache(botDeck),
      rng: gundamTutorialRng,
      botDelayMs: 1100,
      onEvent,
    });
    session.start();
    return Object.assign(session, { tutorialScript: GUNDAM_TUTORIAL_SCRIPT });
  }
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
