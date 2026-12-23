import { describe, expect, it } from 'vitest';
import { executeSafeBotStep, needsBotStep } from '../botAI.ts';
import { applyEdhAction, createInitialEdhState, sanitizeStateForPlayer } from '../engine.ts';
import { STARTER_DECKS } from '../starterDecks.ts';

function setupGame() {
  return createInitialEdhState({
    seats: [
      { playerId: 'p1', name: 'Humano', isBot: false, isHost: true, ready: true, connected: true },
      { playerId: 'bot1', name: 'Bot Krenko', isBot: true, isHost: false, ready: true, connected: true },
      { playerId: 'bot2', name: 'Bot Goreclaw', isBot: true, isHost: false, ready: true, connected: true },
    ],
    decksByPlayerId: {
      p1: STARTER_DECKS[2],
      bot1: STARTER_DECKS[0],
      bot2: STARTER_DECKS[1],
    },
    rng: () => 0.55,
    now: 1000,
  });
}

describe('state sanitization & privacy', () => {
  it('hides opponent hands, library contents, and undoStack from viewer', () => {
    const state = setupGame();
    const viewP1 = sanitizeStateForPlayer(state, 'p1');

    expect(viewP1.players.p1.zones.hand.length).toBe(7);
    expect(viewP1.players.p1.handCount).toBe(7);

    expect(viewP1.players.bot1.zones.hand).toHaveLength(0);
    expect(viewP1.players.bot1.handCount).toBe(7);

    for (const pid of state.turnOrder) {
      expect(viewP1.players[pid].libraryCount).toBe(92);
      expect('library' in viewP1.players[pid].zones).toBe(false);
    }

    for (const hiddenCardId of state.players.bot1.zones.hand) {
      expect(viewP1.cards[hiddenCardId]).toBeUndefined();
    }

    expect('undoStack' in viewP1).toBe(false);
    expect('botActionsInPhase' in viewP1).toBe(false);
  });

  it('shows explicitly revealed cards from opponent hand', () => {
    let state = setupGame();
    const revealedId = state.players.bot1.zones.hand[0];
    state = applyEdhAction(state, 'bot1', { type: 'reveal_card', cardInstanceId: revealedId }).state;

    const viewP1 = sanitizeStateForPlayer(state, 'p1');
    expect(viewP1.players.bot1.zones.hand).toContain(revealedId);
    expect(viewP1.cards[revealedId]).toBeDefined();
  });

  it('exposes Scry / Tutor pendingView strictly to the acting player', () => {
    let state = setupGame();
    state = applyEdhAction(state, 'p1', { type: 'start_scry', count: 3 }).state;

    const viewSelf = sanitizeStateForPlayer(state, 'p1');
    const viewOther = sanitizeStateForPlayer(state, 'bot1');

    expect(viewSelf.pendingView?.cardIds).toHaveLength(3);
    expect(viewOther.pendingView).toBeNull();
    for (const id of viewSelf.pendingView!.cardIds) {
      expect(viewOther.cards[id]).toBeUndefined();
    }
  });

  it('keeps privacy intact during active bot turns and hides other players commander return options', () => {
    let state = setupGame();
    state.lastCommanderReturn = {
      playerId: 'bot1',
      cardInstanceId: state.players.bot1.commanderIds[0],
      cardName: 'Krenko, Mob Boss',
      alternativeZone: 'graveyard',
    };
    state = applyEdhAction(state, 'p1', { type: 'pass_turn' }).state;

    let steps = 0;
    while (steps < 40) {
      const check = needsBotStep(state);
      if (!check.shouldAct || !check.botId) break;
      state = executeSafeBotStep(state, check.botId, 2000 + steps * 500).state;

      const viewP1 = sanitizeStateForPlayer(state, 'p1');
      expect(viewP1.lastCommanderReturn).toBeNull();
      for (const hidden of state.players.bot1.zones.hand) {
        expect(viewP1.cards[hidden]).toBeUndefined();
      }
      steps += 1;
    }

    expect(steps).toBeGreaterThan(0);
    expect(state.activePlayerId).toBe('p1');
  });
});
