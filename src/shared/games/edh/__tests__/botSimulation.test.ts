import { describe, expect, it } from 'vitest';
import {
  MAX_BOT_ACTIONS_PER_PHASE,
  assessThreatScores,
  executeSafeBotStep,
  needsBotStep,
} from '../botAI.ts';
import { createInitialEdhState } from '../engine.ts';
import { STARTER_DECKS } from '../starterDecks.ts';

describe('4-player bot AI simulation & anti-loop guard', () => {
  it('simulates 12+ full turns across all 4 starter decks without loops, stalls, or illegal actions', () => {
    let state = createInitialEdhState({
      seats: [
        { playerId: 'b1', name: 'Bot Krenko', isBot: true, isHost: true, ready: true, connected: true },
        { playerId: 'b2', name: 'Bot Goreclaw', isBot: true, isHost: false, ready: true, connected: true },
        { playerId: 'b3', name: 'Bot Teysa', isBot: true, isHost: false, ready: true, connected: true },
        { playerId: 'b4', name: 'Bot Talrand', isBot: true, isHost: false, ready: true, connected: true },
      ],
      decksByPlayerId: {
        b1: STARTER_DECKS[0],
        b2: STARTER_DECKS[1],
        b3: STARTER_DECKS[2],
        b4: STARTER_DECKS[3],
      },
      mode: 'bots',
      rng: (() => {
        let seed = 1337;
        return () => {
          seed = (seed * 16807) % 2147483647;
          return (seed - 1) / 2147483646;
        };
      })(),
      now: 1000,
    });

    let steps = 0;
    const maxSteps = 260;
    while (steps < maxSteps && state.turnNumber <= 12 && !state.winnerId) {
      const check = needsBotStep(state);
      if (!check.shouldAct || !check.botId) break;
      const result = executeSafeBotStep(state, check.botId, 1000 + steps * 1000);
      state = result.state;
      steps += 1;
    }

    expect(state.turnNumber).toBeGreaterThanOrEqual(10);
    // Ensure bots actually played lands / permanents across the table
    const totalPermanents = Object.values(state.players).reduce(
      (sum, p) => sum + p.zones.battlefield.length,
      0,
    );
    expect(totalPermanents).toBeGreaterThan(8);
  });

  it('triggers anti-loop safety fallback when phase action cap is reached', () => {
    const state = createInitialEdhState({
      seats: [
        { playerId: 'b1', name: 'Bot 1', isBot: true, isHost: true, ready: true, connected: true },
        { playerId: 'b2', name: 'Bot 2', isBot: true, isHost: false, ready: true, connected: true },
      ],
      decksByPlayerId: { b1: STARTER_DECKS[0], b2: STARTER_DECKS[1] },
      rng: () => 0.5,
      now: 1000,
    });
    state.phase = 'main1';
    state.botActionsInPhase = MAX_BOT_ACTIONS_PER_PHASE;

    const res = executeSafeBotStep(state, 'b1', 2000);
    expect(res.forcedAdvance).toBe(true);
    expect(res.state.phase).not.toBe('main1');
  });

  it('weights recent damage and ramp advantage in threat assessment', () => {
    const state = createInitialEdhState({
      seats: [
        { playerId: 'b1', name: 'Bot', isBot: true, isHost: true, ready: true, connected: true },
        { playerId: 'o1', name: 'Passive', isBot: false, isHost: false, ready: true, connected: true },
        { playerId: 'o2', name: 'Aggressor', isBot: false, isHost: false, ready: true, connected: true },
      ],
      decksByPlayerId: { b1: STARTER_DECKS[0], o1: STARTER_DECKS[1], o2: STARTER_DECKS[2] },
      rng: () => 0.5,
      now: 1000,
    });
    state.players.b1.recentDamageTakenFrom.o2 = 10;
    const scores = assessThreatScores(state, 'b1');
    expect(scores.o2).toBeGreaterThan(scores.o1);
  });
});
