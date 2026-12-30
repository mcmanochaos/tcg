import { describe, expect, it } from 'vitest';
import { executeSafeLorcanaBotStep, needsLorcanaBotStep } from '../botAI.ts';
import { createInitialLorcanaState } from '../engine.ts';
import { LORCANA_META_DECKS } from '../metaDecks.ts';
import type { LobbySeat } from '../../../platform/types.ts';

/**
 * Full bot-vs-bot games for every meta deck pairing must terminate with
 * a winner and never stall on a pending choice/window.
 */
describe('Lorcana bot simulation', () => {
  it('plays complete games between all meta decks', () => {
    for (let i = 0; i < LORCANA_META_DECKS.length; i++) {
      const deckA = LORCANA_META_DECKS[i];
      const deckB = LORCANA_META_DECKS[(i + 1) % LORCANA_META_DECKS.length];
      let seed = 1000 + i * 777;
      const rng = () => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
      };
      const seats: LobbySeat[] = [
        { playerId: 'bot-a', name: 'Bot A', isBot: true, isHost: true, ready: true, connected: true, deckId: deckA.id, deckName: deckA.name },
        { playerId: 'bot-b', name: 'Bot B', isBot: true, isHost: false, ready: true, connected: true, deckId: deckB.id, deckName: deckB.name },
      ];
      let state = createInitialLorcanaState({
        seats,
        decksByPlayerId: { 'bot-a': deckA, 'bot-b': deckB },
        mode: 'bots',
        now: 1000,
        rng,
      });
      let steps = 0;
      while (!state.winnerId && steps < 4000) {
        const check = needsLorcanaBotStep(state);
        if (!check.shouldAct || !check.botId) break;
        const step = executeSafeLorcanaBotStep(state, check.botId, 2000 + steps, rng);
        state = step.state;
        steps++;
      }
      expect(state.winnerId, `${deckA.name} vs ${deckB.name} after ${steps} steps, lore ${state.players['bot-a'].lore}x${state.players['bot-b'].lore}`).toBeTruthy();
    }
  });
});
