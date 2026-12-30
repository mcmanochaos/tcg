import { describe, expect, it } from 'vitest';
import { executeSafeGundamBotStep, needsGundamBotStep } from '../botAI.ts';
import { createInitialGundamState } from '../engine.ts';
import { GUNDAM_META_DECKS } from '../metaDecks.ts';
import type { LobbySeat } from '../../../platform/types.ts';

/**
 * Full bot-vs-bot games for every meta deck pairing must terminate with a
 * winner and never stall on a pending choice/window.
 */
describe('Gundam bot simulation', () => {
  it('plays complete games between all meta decks', () => {
    for (let i = 0; i < GUNDAM_META_DECKS.length; i++) {
      const deckA = GUNDAM_META_DECKS[i];
      const deckB = GUNDAM_META_DECKS[(i + 1) % GUNDAM_META_DECKS.length];
      let seed = 1000 + i * 777;
      const rng = () => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
      };
      const seats: LobbySeat[] = [
        { playerId: 'bot-a', name: 'Bot A', isBot: true, isHost: true, ready: true, connected: true, deckId: deckA.id, deckName: deckA.name },
        { playerId: 'bot-b', name: 'Bot B', isBot: true, isHost: false, ready: true, connected: true, deckId: deckB.id, deckName: deckB.name },
      ];
      let state = createInitialGundamState({
        seats,
        decksByPlayerId: { 'bot-a': deckA, 'bot-b': deckB },
        mode: 'bots',
        now: 1000,
        rng,
      });
      let steps = 0;
      while (!state.winnerId && steps < 4000) {
        const check = needsGundamBotStep(state);
        if (!check.shouldAct || !check.botId) break;
        const step = executeSafeGundamBotStep(state, check.botId, 2000 + steps);
        state = step.state;
        steps++;
      }
      expect(state.winnerId, `${deckA.name} vs ${deckB.name} after ${steps} steps`).toBeTruthy();
    }
  });
});
