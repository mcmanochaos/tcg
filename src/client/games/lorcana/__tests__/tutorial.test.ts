import { describe, expect, it } from 'vitest';
import {
  executeSafeLorcanaBotStep,
  needsLorcanaBotStep,
} from '../../../../shared/games/lorcana/botAI.ts';
import {
  applyLorcanaAction,
  createInitialLorcanaState,
} from '../../../../shared/games/lorcana/engine.ts';
import type {
  LorcanaAction,
  LorcanaGameState,
} from '../../../../shared/games/lorcana/types.ts';
import {
  LORCANA_TUTORIAL_SCRIPT,
  lorcanaTutorialDecks,
  lorcanaTutorialRng,
} from '../tutorial.ts';

/** Simulates the guided match against the real bot, step by step. */
describe('Lorcana guided tutorial', () => {
  it('plays the whole scripted line', () => {
    const { playerDeck, botDeck } = lorcanaTutorialDecks();
    let state: LorcanaGameState = createInitialLorcanaState({
      seats: [
        { playerId: 'me', name: 'Você', isBot: false, isHost: true, ready: true, connected: true },
        { playerId: 'bot', name: 'Bot Reino', isBot: true, isHost: false, ready: true, connected: true },
      ],
      decksByPlayerId: { me: playerDeck, bot: botDeck },
      mode: 'bots',
      now: 1000,
      rng: lorcanaTutorialRng,
    });

    const nameOf = (id: string) =>
      state.definitions[state.cards[id].definitionId]?.fullName;
    const handNames = (pid: string) => state.players[pid].zones.hand.map(nameOf);
    const findIn = (pid: string, zone: 'hand' | 'play', fullName: string) =>
      state.players[pid].zones[zone].find((id) => nameOf(id) === fullName)!;
    const act = (action: LorcanaAction) => {
      const res = applyLorcanaAction(state, 'me', action, 2000, lorcanaTutorialRng);
      expect(res.ok, JSON.stringify(action)).toBe(true);
      state = res.state;
    };
    const botUntil = (done: (s: LorcanaGameState) => boolean, max = 60) => {
      for (let i = 0; i < max && !done(state); i++) {
        const check = needsLorcanaBotStep(state);
        if (!check.shouldAct || !check.botId) break;
        state = executeSafeLorcanaBotStep(state, check.botId, 3000, lorcanaTutorialRng).state;
      }
      expect(done(state)).toBe(true);
    };

    expect(handNames('me')).toEqual([
      'Lilo - Making a Wish',
      'Elsa - Snow Queen',
      "Pascal - Rapunzel's Companion",
      'Simba - Protective Cub',
      'Mickey Mouse - True Friend',
      'Magic Broom - Bucket Brigade',
      'Friends on the Other Side',
    ]);

    act({ type: 'mulligan', returnCardIds: [] });
    act({ type: 'ink_card', cardInstanceId: findIn('me', 'hand', 'Elsa - Snow Queen') });
    act({ type: 'play_card', cardInstanceId: findIn('me', 'hand', 'Lilo - Making a Wish') });
    act({ type: 'pass_turn' });

    botUntil((s) => s.activePlayerId === 'me' && s.turnNumber >= 3);
    expect(
      state.players.bot.zones.play.some((id) => nameOf(id) === 'Lilo - Making a Wish'),
    ).toBe(true);

    act({ type: 'quest', cardInstanceId: findIn('me', 'play', 'Lilo - Making a Wish') });
    expect(state.players.me.lore).toBe(2);
    act({
      type: 'ink_card',
      cardInstanceId: findIn('me', 'hand', 'Magic Broom - Bucket Brigade'),
    });
    act({ type: 'play_card', cardInstanceId: findIn('me', 'hand', 'Simba - Protective Cub') });
    act({ type: 'pass_turn' });

    botUntil((s) => s.activePlayerId === 'me' && s.turnNumber >= 5);
    expect(state.players.bot.lore).toBe(2);
    const botLilo = findIn('bot', 'play', 'Lilo - Making a Wish');
    expect(state.cards[botLilo].exerted).toBe(true);

    act({
      type: 'ink_card',
      cardInstanceId: findIn('me', 'hand', 'Friends on the Other Side'),
    });
    act({
      type: 'play_card',
      cardInstanceId: findIn('me', 'hand', 'Mickey Mouse - True Friend'),
    });
    act({
      type: 'challenge',
      attackerId: findIn('me', 'play', 'Simba - Protective Cub'),
      targetId: botLilo,
    });
    expect(
      state.players.bot.zones.discard.some((id) => nameOf(id) === 'Lilo - Making a Wish'),
    ).toBe(true);
    act({ type: 'quest', cardInstanceId: findIn('me', 'play', 'Lilo - Making a Wish') });
    expect(state.players.me.lore).toBe(4);

    const ids = LORCANA_TUTORIAL_SCRIPT.steps.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
