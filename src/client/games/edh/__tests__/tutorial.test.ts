import { describe, expect, it } from 'vitest';
import {
  executeSafeBotStep,
  needsBotStep,
} from '../../../../shared/games/edh/botAI.ts';
import {
  applyEdhAction,
  createInitialEdhState,
} from '../../../../shared/games/edh/engine.ts';
import type { EdhAction, EdhGameState } from '../../../../shared/games/edh/types.ts';
import {
  EDH_TUTORIAL_SCRIPT,
  edhTutorialDecks,
  edhTutorialRng,
} from '../tutorial.ts';

/** Simulates the guided Commander match against the real bot. */
describe('EDH guided tutorial', () => {
  it('plays the whole scripted line', () => {
    const { playerDeck, botDeck } = edhTutorialDecks();
    let state: EdhGameState = createInitialEdhState({
      seats: [
        { playerId: 'me', name: 'Você', isBot: false, isHost: true, ready: true, connected: true },
        { playerId: 'bot', name: 'Bot Goreclaw', isBot: true, isHost: false, ready: true, connected: true },
      ],
      decksByPlayerId: { me: playerDeck, bot: botDeck },
      formatId: 'commander',
      mode: 'bots',
      now: 1000,
      rng: edhTutorialRng,
    });

    const nameOf = (id: string) =>
      state.definitions[state.cards[id].definitionId]?.name;
    const handNames = (pid: string) => state.players[pid].zones.hand.map(nameOf);
    const findIn = (pid: string, zone: 'hand' | 'battlefield', name: string) =>
      state.players[pid].zones[zone].find((id) => nameOf(id) === name)!;
    const act = (action: EdhAction) => {
      const res = applyEdhAction(state, 'me', action, 2000, edhTutorialRng);
      expect(res.ok, JSON.stringify(action)).toBe(true);
      state = res.state;
    };
    const botUntil = (done: (s: EdhGameState) => boolean, max = 80) => {
      for (let i = 0; i < max && !done(state); i++) {
        const check = needsBotStep(state);
        if (!check.shouldAct || !check.botId) break;
        state = executeSafeBotStep(state, check.botId, 3000, edhTutorialRng).state;
      }
      expect(done(state)).toBe(true);
    };

    expect(state.players.me.life).toBe(40);
    expect(handNames('me')).toEqual([
      'Mountain', 'Mountain', 'Mountain',
      'Raging Goblin', 'Goblin Guide', 'Lightning Bolt', 'Siege-Gang Commander',
    ]);

    act({ type: 'play_card', cardInstanceId: findIn('me', 'hand', 'Mountain') });
    act({
      type: 'play_card',
      cardInstanceId: findIn('me', 'hand', 'Raging Goblin'),
      autoPay: true,
    });
    expect(findIn('me', 'battlefield', 'Raging Goblin')).toBeTruthy();

    act({ type: 'advance_phase' });
    expect(state.phase).toBe('combat_attackers');
    act({
      type: 'declare_attackers',
      attackers: [
        { attackerId: findIn('me', 'battlefield', 'Raging Goblin'), defenderPlayerId: 'bot' },
      ],
    });
    expect(state.phase).toBe('combat_damage');
    act({ type: 'resolve_combat_damage' });
    expect(state.players.bot.life).toBe(39);

    act({ type: 'pass_turn' });
    botUntil((s) => s.activePlayerId === 'me' && s.turnNumber >= 3);
    expect(findIn('bot', 'battlefield', 'Llanowar Elves')).toBeTruthy();

    act({ type: 'play_card', cardInstanceId: findIn('me', 'hand', 'Mountain') });
    act({
      type: 'play_card',
      cardInstanceId: findIn('me', 'hand', 'Goblin Guide'),
      autoPay: true,
    });
    // Bolt pagável na mão segura a prioridade: passo da pilha.
    if (state.stack.length > 0) {
      expect(state.priorityPlayerId).toBe('me');
      act({ type: 'pass_priority' });
    }
    expect(state.stack).toHaveLength(0);
    expect(findIn('me', 'battlefield', 'Goblin Guide')).toBeTruthy();

    act({ type: 'advance_phase' });
    act({
      type: 'declare_attackers',
      attackers: [
        { attackerId: findIn('me', 'battlefield', 'Raging Goblin'), defenderPlayerId: 'bot' },
        { attackerId: findIn('me', 'battlefield', 'Goblin Guide'), defenderPlayerId: 'bot' },
      ],
    });
    botUntil((s) => s.phase === 'combat_damage');
    act({ type: 'resolve_combat_damage' });
    expect(state.players.bot.life).toBe(36);

    const ids = EDH_TUTORIAL_SCRIPT.steps.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
