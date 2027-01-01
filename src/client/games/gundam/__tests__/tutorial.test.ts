import { describe, expect, it } from 'vitest';
import {
  executeSafeGundamBotStep,
  needsGundamBotStep,
} from '../../../../shared/games/gundam/botAI.ts';
import {
  applyGundamAction,
  createInitialGundamState,
} from '../../../../shared/games/gundam/engine.ts';
import type {
  GundamAction,
  GundamGameState,
} from '../../../../shared/games/gundam/types.ts';
import {
  GUNDAM_TUTORIAL_SCRIPT,
  gundamTutorialDecks,
  gundamTutorialRng,
} from '../tutorial.ts';

/** Simulates the guided match against the real bot, step by step. */
describe('Gundam guided tutorial', () => {
  it('plays the whole scripted line', () => {
    const { playerDeck, botDeck } = gundamTutorialDecks();
    let state: GundamGameState = createInitialGundamState({
      seats: [
        { playerId: 'me', name: 'Você', isBot: false, isHost: true, ready: true, connected: true },
        { playerId: 'bot', name: 'Bot Nu', isBot: true, isHost: false, ready: true, connected: true },
      ],
      decksByPlayerId: { me: playerDeck, bot: botDeck },
      mode: 'bots',
      now: 1000,
      rng: gundamTutorialRng,
    });

    const handCodes = (pid: string) =>
      state.players[pid].zones.hand.map((id) => state.cards[id].code);
    const findIn = (pid: string, zone: 'hand' | 'battle', code: string) =>
      state.players[pid].zones[zone].find((id) => state.cards[id].code === code)!;
    const act = (action: GundamAction) => {
      const res = applyGundamAction(state, 'me', action, 2000, gundamTutorialRng);
      expect(res.ok, JSON.stringify(action)).toBe(true);
      state = res.state;
    };
    // Bot responde janelas; jogador passa a Action quando for a vez dele.
    const passActionWindow = (done: (s: GundamGameState) => boolean) => {
      for (let i = 0; i < 80 && !done(state); i++) {
        const check = needsGundamBotStep(state);
        if (check.shouldAct && check.botId) {
          state = executeSafeGundamBotStep(state, check.botId, 3000).state;
        } else {
          act({ type: 'pass_action' });
        }
      }
      expect(done(state)).toBe(true);
    };

    expect(handCodes('me')).toEqual(['GD05-027', 'GD05-029', 'GD05-086', 'GD01-030', 'ST01-001']);

    act({ type: 'keep_hand' });
    expect(state.players.me.zones.shields).toHaveLength(6);
    expect(state.players.me.resources).toHaveLength(1);
    expect(handCodes('me')).toHaveLength(6); // comprou no T1

    // T1: Level 1, nada jogável -> passa.
    act({ type: 'pass_turn' });
    passActionWindow((s) => s.turnNumber === 2 && s.activePlayerId === 'me');
    expect(state.players.me.resources).toHaveLength(2);

    // T2: Jegan.
    act({ type: 'play_card', cardInstanceId: findIn('me', 'hand', 'GD05-027') });
    act({ type: 'pass_turn' });
    passActionWindow((s) => s.turnNumber === 3 && s.activePlayerId === 'me');
    expect(
      state.players.bot.zones.battle.some((id) => state.cards[id].code === 'GD01-030'),
    ).toBe(true);

    // T3: Re-GZ + Kayra Link, ataca a shield area duas vezes.
    act({ type: 'play_card', cardInstanceId: findIn('me', 'hand', 'GD05-029') });
    act({
      type: 'pair_pilot',
      cardInstanceId: findIn('me', 'hand', 'GD05-086'),
      targetInstanceId: findIn('me', 'battle', 'GD05-029'),
    });
    act({
      type: 'declare_attack',
      attackerInstanceId: findIn('me', 'battle', 'GD05-029'),
      targetInstanceId: 'player',
    });
    passActionWindow((s) => !s.pendingBattle && s.players.bot.zones.base.length === 0);
    expect(state.players.bot.zones.shields).toHaveLength(6);

    act({
      type: 'declare_attack',
      attackerInstanceId: findIn('me', 'battle', 'GD05-027'),
      targetInstanceId: 'player',
    });
    passActionWindow((s) => !s.pendingBattle && s.players.bot.zones.shields.length === 5);

    // Defesa: bot baixa Gundam+Amuro Link e ataca as Units viradas.
    act({ type: 'pass_turn' });
    for (let i = 0; i < 120 && !(state.turnNumber === 4 && state.activePlayerId === 'me'); i++) {
      const check = needsGundamBotStep(state);
      if (check.shouldAct && check.botId) {
        state = executeSafeGundamBotStep(state, check.botId, 4000).state;
      } else if (state.pendingBattle?.defenderPlayerId === 'me' && state.pendingBattle.step === 'block') {
        act({ type: 'declare_blocker', blockerInstanceId: null });
      } else {
        act({ type: 'pass_action' });
      }
    }
    expect(state.turnNumber).toBe(4);
    expect(state.activePlayerId).toBe('me');

    const ids = GUNDAM_TUTORIAL_SCRIPT.steps.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
