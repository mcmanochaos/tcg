import { describe, expect, it } from 'vitest';
import { applyEdhAction, createInitialEdhState } from '../engine.ts';
import { STARTER_DECKS } from '../starterDecks.ts';
import type { CardDefinition, EdhGameState, KeywordAbility } from '../types.ts';

function baseState(): EdhGameState {
  return createInitialEdhState({
    seats: [
      { playerId: 'p1', name: 'Atacante', isBot: false, isHost: true, ready: true, connected: true },
      { playerId: 'p2', name: 'Defensor', isBot: false, isHost: false, ready: true, connected: true },
    ],
    decksByPlayerId: {
      p1: STARTER_DECKS[0],
      p2: STARTER_DECKS[1],
    },
    rng: () => 0.3,
    now: 1000,
  });
}

function addCreature(
  state: EdhGameState,
  ownerId: string,
  id: string,
  name: string,
  power: number,
  toughness: number,
  keywords: KeywordAbility[] = [],
  isCommander = false,
): void {
  const def: CardDefinition = {
    id: `def-${id}`,
    name,
    manaCost: '{2}',
    cmc: 2,
    typeLine: isCommander ? 'Legendary Creature — Test' : 'Creature — Test',
    oracleText: keywords.join(', '),
    power: String(power),
    toughness: String(toughness),
    colors: ['R'],
    colorIdentity: ['R'],
    keywords,
    isLegendary: isCommander,
    isBasicLand: false,
    isLand: false,
    isCreature: true,
    isInstantOrSorcery: false,
    canBeCommander: isCommander,
    layout: 'normal',
    faces: [
      {
        name,
        manaCost: '{2}',
        typeLine: 'Creature — Test',
        oracleText: keywords.join(', '),
        power: String(power),
        toughness: String(toughness),
        colors: ['R'],
      },
    ],
  };
  state.definitions[def.id] = def;
  state.cards[id] = {
    instanceId: id,
    definitionId: def.id,
    ownerId,
    controllerId: ownerId,
    zone: 'battlefield',
    tapped: false,
    activeFace: 0,
    summoningSick: false,
    isCommander,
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
}

describe('EDH combat system', () => {
  it('enforces flying/reach blocking rules', () => {
    let state = baseState();
    addCreature(state, 'p1', 'flyer', 'Drake', 3, 2, ['flying']);
    addCreature(state, 'p2', 'ground', 'Bear', 2, 2);
    addCreature(state, 'p2', 'spider', 'Spider', 2, 4, ['reach']);
    state.phase = 'combat_attackers';

    state = applyEdhAction(state, 'p1', {
      type: 'declare_attackers',
      attackers: [{ attackerId: 'flyer', defenderPlayerId: 'p2' }],
    }).state;

    expect(
      applyEdhAction(state, 'p2', {
        type: 'declare_blockers',
        blockers: [{ blockerId: 'ground', attackerId: 'flyer' }],
      }).ok,
    ).toBe(false);

    expect(
      applyEdhAction(state, 'p2', {
        type: 'declare_blockers',
        blockers: [{ blockerId: 'spider', attackerId: 'flyer' }],
      }).ok,
    ).toBe(true);
  });

  it('resolves first_strike + deathtouch killing blocker before regular damage', () => {
    let state = baseState();
    addCreature(state, 'p1', 'assassin', 'Assassin', 1, 1, ['first_strike', 'deathtouch']);
    addCreature(state, 'p2', 'ogre', 'Ogre', 6, 6);
    state.phase = 'combat_attackers';

    state = applyEdhAction(state, 'p1', {
      type: 'declare_attackers',
      attackers: [{ attackerId: 'assassin', defenderPlayerId: 'p2' }],
    }).state;
    state = applyEdhAction(state, 'p2', {
      type: 'declare_blockers',
      blockers: [{ blockerId: 'ogre', attackerId: 'assassin' }],
    }).state;
    state = applyEdhAction(state, 'p1', { type: 'resolve_combat_damage' }).state;

    expect(state.cards.ogre.zone).toBe('graveyard');
    expect(state.cards.assassin.zone).toBe('battlefield'); // survived!
  });

  it('resolves trample excess damage and lifelink', () => {
    let state = baseState();
    addCreature(state, 'p1', 'titan', 'Behemoth', 6, 6, ['trample', 'lifelink']);
    addCreature(state, 'p2', 'chump', 'Goblin', 1, 1);
    state.phase = 'combat_attackers';

    state = applyEdhAction(state, 'p1', {
      type: 'declare_attackers',
      attackers: [{ attackerId: 'titan', defenderPlayerId: 'p2' }],
    }).state;
    state = applyEdhAction(state, 'p2', {
      type: 'declare_blockers',
      blockers: [{ blockerId: 'chump', attackerId: 'titan' }],
    }).state;
    state = applyEdhAction(state, 'p1', { type: 'resolve_combat_damage' }).state;

    expect(state.cards.chump.zone).toBe('graveyard');
    expect(state.players.p2.life).toBe(35);
    expect(state.players.p1.life).toBe(46);
  });

  it('resolves deathtouch and vigilance correctly', () => {
    let state = baseState();
    addCreature(state, 'p1', 'big', 'Giant', 6, 6, ['vigilance']);
    addCreature(state, 'p2', 'snake', 'Viper', 1, 1, ['deathtouch']);
    state.phase = 'combat_attackers';

    state = applyEdhAction(state, 'p1', {
      type: 'declare_attackers',
      attackers: [{ attackerId: 'big', defenderPlayerId: 'p2' }],
    }).state;
    expect(state.cards.big.tapped).toBe(false);

    state = applyEdhAction(state, 'p2', {
      type: 'declare_blockers',
      blockers: [{ blockerId: 'snake', attackerId: 'big' }],
    }).state;
    state = applyEdhAction(state, 'p1', { type: 'resolve_combat_damage' }).state;

    expect(state.cards.big.zone).toBe('graveyard');
    expect(state.cards.snake.zone).toBe('graveyard');
  });

  it('enforces menace (1 blocker rejected, 2 blockers accepted)', () => {
    let state = baseState();
    addCreature(state, 'p1', 'brute', 'Brute', 3, 2, ['menace']);
    addCreature(state, 'p2', 'b1', 'Soldier 1', 2, 2);
    addCreature(state, 'p2', 'b2', 'Soldier 2', 2, 2);
    state.phase = 'combat_attackers';

    state = applyEdhAction(state, 'p1', {
      type: 'declare_attackers',
      attackers: [{ attackerId: 'brute', defenderPlayerId: 'p2' }],
    }).state;

    expect(
      applyEdhAction(state, 'p2', {
        type: 'declare_blockers',
        blockers: [{ blockerId: 'b1', attackerId: 'brute' }],
      }).ok,
    ).toBe(false);

    expect(
      applyEdhAction(state, 'p2', {
        type: 'declare_blockers',
        blockers: [
          { blockerId: 'b1', attackerId: 'brute' },
          { blockerId: 'b2', attackerId: 'brute' },
        ],
      }).ok,
    ).toBe(true);
  });

  it('keeps indestructible creatures alive through lethal and deathtouch combat damage', () => {
    let state = baseState();
    addCreature(state, 'p1', 'god', 'God', 5, 5, ['indestructible']);
    addCreature(state, 'p2', 'viper', 'Deadly Viper', 1, 1, ['deathtouch']);
    state.phase = 'combat_attackers';

    state = applyEdhAction(state, 'p1', {
      type: 'declare_attackers',
      attackers: [{ attackerId: 'god', defenderPlayerId: 'p2' }],
    }).state;
    state = applyEdhAction(state, 'p2', {
      type: 'declare_blockers',
      blockers: [{ blockerId: 'viper', attackerId: 'god' }],
    }).state;
    state = applyEdhAction(state, 'p1', { type: 'resolve_combat_damage' }).state;

    expect(state.cards.god.zone).toBe('battlefield');
    expect(state.cards.viper.zone).toBe('graveyard');
  });

  it('prevents summoning-sick creatures without haste from attacking, allows haste', () => {
    const state = baseState();
    addCreature(state, 'p1', 'sick', 'Recruit', 2, 2);
    addCreature(state, 'p1', 'fast', 'Goblin', 2, 2, ['haste']);
    state.cards.sick.summoningSick = true;
    state.cards.fast.summoningSick = true;
    state.phase = 'combat_attackers';

    expect(
      applyEdhAction(state, 'p1', {
        type: 'declare_attackers',
        attackers: [{ attackerId: 'sick', defenderPlayerId: 'p2' }],
      }).ok,
    ).toBe(false);

    expect(
      applyEdhAction(state, 'p1', {
        type: 'declare_attackers',
        attackers: [{ attackerId: 'fast', defenderPlayerId: 'p2' }],
      }).ok,
    ).toBe(true);
  });

  it('deals commander combat damage and triggers loss at 21', () => {
    let state = baseState();
    addCreature(state, 'p1', 'cmd-att', 'Warlord', 21, 5, [], true);
    state.players.p1.commanderIds = ['cmd-att'];
    state.phase = 'combat_attackers';

    state = applyEdhAction(state, 'p1', {
      type: 'declare_attackers',
      attackers: [{ attackerId: 'cmd-att', defenderPlayerId: 'p2' }],
    }).state;
    state = applyEdhAction(state, 'p1', { type: 'resolve_combat_damage' }).state;

    expect(state.players.p2.commanderDamageReceived['cmd-att']).toBe(21);
    expect(state.players.p2.eliminated).toBe(true);
    expect(state.winnerId).toBe('p1');
  });

  it('splits attackers across multiple opponents in 4-player EDH, routes commander damage accurately, and respects vigilance', () => {
    let state = createInitialEdhState({
      seats: [
        { playerId: 'p1', name: 'Ana', isBot: false, isHost: true, ready: true, connected: true },
        { playerId: 'p2', name: 'Bruno', isBot: false, isHost: false, ready: true, connected: true },
        { playerId: 'p3', name: 'Carla', isBot: false, isHost: false, ready: true, connected: true },
        { playerId: 'p4', name: 'Diego', isBot: false, isHost: false, ready: true, connected: true },
      ],
      decksByPlayerId: {
        p1: STARTER_DECKS[0],
        p2: STARTER_DECKS[1],
        p3: STARTER_DECKS[2],
        p4: STARTER_DECKS[3],
      },
      rng: () => 0.3,
      now: 1000,
    });

    addCreature(state, 'p1', 'cmd-vig', 'Commander Vigil', 6, 6, ['vigilance'], true);
    state.players.p1.commanderIds = ['cmd-vig'];
    addCreature(state, 'p1', 'att-a', 'Striker A', 4, 4);
    addCreature(state, 'p1', 'att-b', 'Striker B', 2, 2);

    // Give p2 and p3 blockers so combat_blockers waits only for them (p4 is unattacked)
    addCreature(state, 'p2', 'blk-p2', 'Wall P2', 1, 1);
    addCreature(state, 'p3', 'blk-p3', 'Wall P3', 1, 1);
    addCreature(state, 'p4', 'blk-p4', 'Wall P4', 1, 1);

    state.phase = 'combat_attackers';

    const declareRes = applyEdhAction(state, 'p1', {
      type: 'declare_attackers',
      attackers: [
        { attackerId: 'cmd-vig', defenderPlayerId: 'p2' },
        { attackerId: 'att-a', defenderPlayerId: 'p3' },
        { attackerId: 'att-b', defenderPlayerId: 'p2' },
      ],
    });
    expect(declareRes.ok).toBe(true);
    state = declareRes.state;
    expect(state.phase).toBe('combat_blockers');

    // Vigilance commander stays untapped; other attackers tap
    expect(state.cards['cmd-vig'].tapped).toBe(false);
    expect(state.cards['att-a'].tapped).toBe(true);
    expect(state.cards['att-b'].tapped).toBe(true);

    // Unattacked player (p4) cannot declare blockers
    const p4BlockAttempt = applyEdhAction(state, 'p4', {
      type: 'declare_blockers',
      blockers: [],
    });
    expect(p4BlockAttempt.ok).toBe(false);

    // Attacked defenders p2 and p3 confirm no blockers -> advances to combat_damage
    state = applyEdhAction(state, 'p2', { type: 'declare_blockers', blockers: [] }).state;
    expect(state.phase).toBe('combat_blockers');
    state = applyEdhAction(state, 'p3', { type: 'declare_blockers', blockers: [] }).state;
    expect(state.phase).toBe('combat_damage');

    state = applyEdhAction(state, 'p1', { type: 'resolve_combat_damage' }).state;

    // p2: 6 (commander) + 2 = 8 total, 6 commander damage
    expect(state.players.p2.life).toBe(32);
    expect(state.players.p2.commanderDamageReceived['cmd-vig']).toBe(6);

    // p3: 4 total, 0 commander damage
    expect(state.players.p3.life).toBe(36);
    expect(state.players.p3.commanderDamageReceived['cmd-vig'] ?? 0).toBe(0);

    // p4: unattacked -> 0 damage
    expect(state.players.p4.life).toBe(40);
    expect(state.players.p4.commanderDamageReceived['cmd-vig'] ?? 0).toBe(0);
  });
});
