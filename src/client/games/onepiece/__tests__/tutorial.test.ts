import { describe, expect, it } from 'vitest';
import { executeSafeOpBotStep, needsOpBotStep } from '../../../../shared/games/onepiece/botAI.ts';
import {
  applyOpAction,
  createInitialOpState,
  sanitizeOpStateForPlayer,
} from '../../../../shared/games/onepiece/engine.ts';
import type { OpAction, OpGameState } from '../../../../shared/games/onepiece/types.ts';
import { OP_TUTORIAL_SCRIPT, opTutorialDecks, opTutorialRng } from '../tutorial.ts';

/**
 * Simulates the guided match exactly as scripted: stacked decks, the
 * player's taught actions, and the real bot in between. If a step's
 * assumption breaks (bot line changes, hand changes), this fails here
 * instead of trapping a learner on the table.
 */
describe('One Piece guided tutorial', () => {
  it('plays the whole scripted line against the real bot', () => {
    const { playerDeck, botDeck } = opTutorialDecks();
    let state: OpGameState = createInitialOpState({
      seats: [
        { playerId: 'me', name: 'Você', isBot: false, isHost: true, ready: true, connected: true },
        { playerId: 'bot', name: 'Bot Kid', isBot: true, isHost: false, ready: true, connected: true },
      ],
      decksByPlayerId: { me: playerDeck, bot: botDeck },
      mode: 'bots',
      now: 1000,
      rng: opTutorialRng,
    });

    const handCodes = (pid: string) =>
      state.players[pid].zones.hand.map((id) => state.cards[id].code);
    const findIn = (pid: string, zone: 'hand' | 'characters', code: string) =>
      state.players[pid].zones[zone].find((id) => state.cards[id].code === code)!;
    const act = (action: OpAction) => {
      const res = applyOpAction(state, 'me', action, 2000, opTutorialRng);
      expect(res.ok, JSON.stringify(action)).toBe(true);
      state = res.state;
    };
    const botUntil = (done: (s: OpGameState) => boolean, max = 60) => {
      for (let i = 0; i < max && !done(state); i++) {
        const check = needsOpBotStep(state);
        if (!check.shouldAct || !check.botId) break;
        state = executeSafeOpBotStep(state, check.botId, 3000, opTutorialRng).state;
      }
      expect(done(state)).toBe(true);
    };

    // Mão empilhada do roteiro.
    expect(handCodes('me')).toEqual(['ST01-006', 'ST01-009', 'ST01-003', 'ST01-003', 'ST01-013']);

    act({ type: 'keep_hand' });
    expect(state.players.me.zones.life).toHaveLength(5);
    expect(state.players.me.activeDon).toBe(1);

    act({ type: 'play_card', cardInstanceId: findIn('me', 'hand', 'ST01-006') });
    expect(state.players.me.activeDon).toBe(0);
    act({ type: 'pass_turn' });

    // Bot joga o Apoo e ataca o líder: janela de blocker pro jogador.
    botUntil((s) => s.pendingBattle?.defenderPlayerId === 'me');
    expect(state.pendingBattle?.step).toBe('blocker');
    act({
      type: 'declare_blocker',
      blockerInstanceId: findIn('me', 'characters', 'ST01-006'),
    });
    act({ type: 'pass_counter' });
    expect(state.players.me.zones.life).toHaveLength(5);
    expect(
      state.players.me.zones.trash.some((id) => state.cards[id].code === 'ST01-006'),
    ).toBe(true);

    // Turno 3 do jogador.
    botUntil((s) => s.activePlayerId === 'me' && s.turnNumber >= 3);
    expect(state.players.me.activeDon).toBe(3);
    act({ type: 'play_card', cardInstanceId: findIn('me', 'hand', 'ST01-009') });
    const myLeader = state.players.me.zones.leader[0];
    act({ type: 'attach_don', targetInstanceId: myLeader, count: 1 });
    const botLeader = state.players.bot.zones.leader[0];
    act({ type: 'declare_attack', attackerInstanceId: myLeader, targetInstanceId: botLeader });
    botUntil((s) => !s.pendingBattle);
    act({ type: 'pass_turn' });

    // Bot volta com líder 6000: defesa com os dois Karoo de Counter.
    botUntil((s) => s.pendingBattle?.defenderPlayerId === 'me');
    const karoo1 = findIn('me', 'hand', 'ST01-003');
    act({ type: 'use_counter', cardInstanceId: karoo1 });
    const karoo2 = findIn('me', 'hand', 'ST01-003');
    act({ type: 'use_counter', cardInstanceId: karoo2 });
    act({ type: 'pass_counter' });
    expect(state.pendingBattle).toBeFalsy();
    expect(state.players.me.zones.life).toHaveLength(5);

    // Roteiro bem-formado: ids únicos, passos de ação com instrução.
    const ids = OP_TUTORIAL_SCRIPT.steps.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(sanitizeOpStateForPlayer(state, 'me').players.me.lifeCount).toBe(5);
  });
});
