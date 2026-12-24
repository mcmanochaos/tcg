import { describe, expect, it } from 'vitest';
import { decideNextBotAction, executeSafeBotStep } from '../botAI.ts';
import { countControlledSubtype } from '../effects.ts';
import { applyEdhAction, createInitialEdhState, getActivatedAbilityBlocker } from '../engine.ts';
import { STARTER_DECKS } from '../starterDecks.ts';
import type { CardDefinition, EdhGameState } from '../types.ts';

function makeState(mode: 'multiplayer' | 'bots' | 'goldfish' = 'multiplayer'): EdhGameState {
  const seats =
    mode === 'goldfish'
      ? [{ playerId: 'p1', name: 'Solo', isBot: false, isHost: true, ready: true, connected: true }]
      : [
          { playerId: 'p1', name: 'P1', isBot: mode === 'bots', isHost: true, ready: true, connected: true },
          { playerId: 'p2', name: 'P2', isBot: mode === 'bots', isHost: false, ready: true, connected: true },
        ];
  return createInitialEdhState({
    seats,
    decksByPlayerId: mode === 'goldfish' ? { p1: STARTER_DECKS[0] } : { p1: STARTER_DECKS[0], p2: STARTER_DECKS[1] },
    mode,
    rng: () => 0.5,
    now: 1000,
  });
}

function defByName(state: EdhGameState, name: string): CardDefinition {
  const def = Object.values(state.definitions).find((d) => d.name === name);
  if (!def) throw new Error(`definition not found: ${name}`);
  return def;
}

let seq = 0;
function putOnBattlefield(
  state: EdhGameState,
  ownerId: string,
  def: CardDefinition,
  opts: { summoningSick?: boolean; tapped?: boolean } = {},
): string {
  seq += 1;
  const id = `test-${seq}`;
  state.definitions[def.id] = def;
  state.cards[id] = {
    instanceId: id,
    definitionId: def.id,
    ownerId,
    controllerId: ownerId,
    zone: 'battlefield',
    tapped: opts.tapped ?? false,
    activeFace: 0,
    summoningSick: opts.summoningSick ?? false,
    isCommander: false,
    isToken: false,
    counters: {},
    tempPowerMod: 0,
    tempToughnessMod: 0,
    tempKeywords: [],
    attachedToId: null,
    revealedTo: ['*'],
    damageMarked: 0,
  };
  state.players[ownerId].zones.battlefield.push(id);
  return id;
}

function addGoblinTokens(state: EdhGameState, ownerId: string, count: number): EdhGameState {
  const res = applyEdhAction(state, ownerId, {
    type: 'create_token',
    spec: { name: 'Goblin', power: 1, toughness: 1, colors: ['R'], count },
  }, 2000);
  if (!res.ok) throw new Error(res.error);
  return res.state;
}

function customDef(partial: Partial<CardDefinition>): CardDefinition {
  const name = partial.name ?? 'Test Permanent';
  return {
    id: `test-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name,
    manaCost: '{2}',
    cmc: 2,
    typeLine: 'Creature — Goblin',
    oracleText: '',
    power: '2',
    toughness: '2',
    colors: ['R'],
    colorIdentity: ['R'],
    keywords: [],
    isLegendary: false,
    isBasicLand: false,
    isLand: false,
    isCreature: true,
    isInstantOrSorcery: false,
    canBeCommander: false,
    layout: 'normal',
    faces: [{ name, manaCost: '{2}', typeLine: 'Creature — Goblin', oracleText: '', power: '2', toughness: '2', colors: ['R'] }],
    ...partial,
  };
}

describe('activated abilities (cost as data, effect on the stack)', () => {
  it('Krenko: taps and creates one Goblin token per Goblin controlled', () => {
    let state = makeState();
    const krenkoId = putOnBattlefield(state, 'p1', defByName(state, 'Krenko, Mob Boss'));
    state = addGoblinTokens(state, 'p1', 2);
    expect(countControlledSubtype(state, 'p1', 'Goblin')).toBe(3);

    const res = applyEdhAction(state, 'p1', { type: 'activate_ability', cardInstanceId: krenkoId }, 3000);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.cards[krenkoId].tapped).toBe(true);
    // Nobody could respond, so the ability resolved: 3 Goblins -> +3 tokens.
    expect(countControlledSubtype(res.state, 'p1', 'Goblin')).toBe(6);
    expect(res.state.stack).toHaveLength(0);
  });

  it('puts the ability on the stack as kind=ability before resolution (goldfish)', () => {
    let state = makeState('goldfish');
    const krenkoId = putOnBattlefield(state, 'p1', defByName(state, 'Krenko, Mob Boss'));
    state = addGoblinTokens(state, 'p1', 1);

    const res = applyEdhAction(state, 'p1', { type: 'activate_ability', cardInstanceId: krenkoId }, 3000);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.stack).toHaveLength(1);
    expect(res.state.stack[0].kind).toBe('ability');
    expect(res.state.stack[0].sourceName).toBe('Krenko, Mob Boss');
    expect(countControlledSubtype(res.state, 'p1', 'Goblin')).toBe(2);

    const resolved = applyEdhAction(res.state, 'p1', { type: 'resolve_stack_top' }, 4000);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(countControlledSubtype(resolved.state, 'p1', 'Goblin')).toBe(4);
  });

  it('rejects activation with summoning sickness when the cost includes {T}', () => {
    const state = makeState();
    const krenkoId = putOnBattlefield(state, 'p1', defByName(state, 'Krenko, Mob Boss'), {
      summoningSick: true,
    });
    const res = applyEdhAction(state, 'p1', { type: 'activate_ability', cardInstanceId: krenkoId }, 3000);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error).toContain('enjoo de invocação');
    expect(res.state.cards[krenkoId].tapped).toBe(false);
    expect(res.state.stack).toHaveLength(0);
  });

  it('rejects activation when already tapped, without priority, or off the battlefield', () => {
    const state = makeState();
    const krenkoId = putOnBattlefield(state, 'p1', defByName(state, 'Krenko, Mob Boss'), { tapped: true });
    expect(getActivatedAbilityBlocker(state, 'p1', krenkoId)).toContain('já está virada');

    state.cards[krenkoId].tapped = false;
    state.priorityPlayerId = 'p2';
    const noPriority = applyEdhAction(state, 'p1', { type: 'activate_ability', cardInstanceId: krenkoId }, 3000);
    expect(noPriority.ok).toBe(false);
    if (!noPriority.ok) expect(noPriority.error).toContain('prioridade');

    state.priorityPlayerId = 'p1';
    state.cards[krenkoId].zone = 'hand';
    expect(getActivatedAbilityBlocker(state, 'p1', krenkoId)).toContain('campo de batalha');
  });

  it('validates and pays a mana + tap cost; rejects when mana is insufficient', () => {
    const state = makeState();
    const def = customDef({
      name: 'Test Looter',
      activatedAbilities: [
        {
          id: 'loot',
          cost: [
            { type: 'mana', manaCost: '{1}{R}' },
            { type: 'tap' },
          ],
          effects: [{ type: 'draw', count: 1 }],
          description: 'Comprar uma carta',
        },
      ],
    });
    const id = putOnBattlefield(state, 'p1', def);
    const handBefore = state.players.p1.zones.hand.length;

    const broke = applyEdhAction(state, 'p1', { type: 'activate_ability', cardInstanceId: id }, 3000);
    expect(broke.ok).toBe(false);
    if (!broke.ok) expect(broke.error).toContain('Mana insuficiente');
    expect(state.cards[id].tapped).toBe(false);

    state.players.p1.manaPool.R = 2;
    const paid = applyEdhAction(state, 'p1', { type: 'activate_ability', cardInstanceId: id }, 3000);
    expect(paid.ok).toBe(true);
    if (!paid.ok) return;
    expect(paid.state.cards[id].tapped).toBe(true);
    expect(paid.state.players.p1.manaPool.R).toBe(0);
    expect(paid.state.players.p1.zones.hand.length).toBe(handBefore + 1);
  });

  it('validates the declared target kind before paying any cost', () => {
    const state = makeState();
    const def = customDef({
      name: 'Test Pinger',
      activatedAbilities: [
        {
          id: 'ping',
          cost: [{ type: 'tap' }],
          target: 'opponent_creature',
          effects: [{ type: 'damage', amount: 2, target: 'any_creature' }],
          description: '2 de dano em criatura alvo',
        },
      ],
    });
    const id = putOnBattlefield(state, 'p1', def);
    const ownCreature = putOnBattlefield(state, 'p1', customDef({ name: 'Own Goblin' }));
    const oppCreature = putOnBattlefield(state, 'p2', customDef({ name: 'Opp Bear' }));

    const noTarget = applyEdhAction(state, 'p1', { type: 'activate_ability', cardInstanceId: id }, 3000);
    expect(noTarget.ok).toBe(false);
    if (!noTarget.ok) expect(noTarget.error).toContain('alvo');

    const wrongTarget = applyEdhAction(
      state,
      'p1',
      { type: 'activate_ability', cardInstanceId: id, targetId: ownCreature },
      3000,
    );
    expect(wrongTarget.ok).toBe(false);
    expect(state.cards[id].tapped).toBe(false);

    const ok = applyEdhAction(
      state,
      'p1',
      { type: 'activate_ability', cardInstanceId: id, targetId: oppCreature },
      3000,
    );
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.state.cards[id].tapped).toBe(true);
  });

  it('bot activates Krenko in main phase once it controls 3+ Goblins, not before', () => {
    let state = makeState('bots');
    const krenkoId = putOnBattlefield(state, 'p1', defByName(state, 'Krenko, Mob Boss'));
    state.players.p1.zones.hand = [];
    state.players.p1.landPlaysThisTurn = 1;

    // Only Krenko himself: below the threshold, bot advances instead.
    expect(decideNextBotAction(state, 'p1')).toEqual({ type: 'advance_phase' });

    state = addGoblinTokens(state, 'p1', 2);
    state.players.p1.zones.hand = [];
    const action = decideNextBotAction(state, 'p1');
    expect(action).toEqual({ type: 'activate_ability', cardInstanceId: krenkoId, abilityIndex: 0 });

    const step = executeSafeBotStep(state, 'p1', 5000, () => 0.5);
    expect(step.error).toBeUndefined();
    expect(countControlledSubtype(step.state, 'p1', 'Goblin')).toBe(6);
  });
});
