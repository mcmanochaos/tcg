import { describe, expect, it } from 'vitest';
import { applyEdhAction, createInitialEdhState } from '../engine.ts';
import { STARTER_DECKS } from '../starterDecks.ts';
import type { CardDefinition, EdhGameState } from '../types.ts';

/**
 * ETB regression suite (bug reported by Marcio: Goblin Chainwhirler entered
 * and did nothing). Enter-the-battlefield effects are explicit `etb`
 * triggers on the card definition; loose `def.effects` on a permanent are
 * static/activated data and must never fire as a spell effect.
 */

function makeState(): EdhGameState {
  return createInitialEdhState({
    seats: [
      { playerId: 'p1', name: 'P1', isBot: false, isHost: true, ready: true, connected: true },
      { playerId: 'p2', name: 'P2', isBot: false, isHost: false, ready: true, connected: true },
      { playerId: 'p3', name: 'P3', isBot: false, isHost: false, ready: true, connected: true },
    ],
    decksByPlayerId: { p1: STARTER_DECKS[0], p2: STARTER_DECKS[1], p3: STARTER_DECKS[2] },
    mode: 'multiplayer',
    rng: () => 0.5,
    now: 1000,
  });
}

function defByName(state: EdhGameState, name: string): CardDefinition {
  for (const deck of STARTER_DECKS) {
    const def = Object.values(deck.definitions).find((d) => d.name === name);
    if (def) {
      state.definitions[def.id] = def;
      return def;
    }
  }
  throw new Error(`definition not found: ${name}`);
}

let seq = 0;
function castFromHand(state: EdhGameState, playerId: string, name: string): EdhGameState {
  const def = defByName(state, name);
  seq += 1;
  const id = `etb-test-${seq}`;
  state.cards[id] = {
    instanceId: id,
    definitionId: def.id,
    ownerId: playerId,
    controllerId: playerId,
    zone: 'hand',
    tapped: false,
    activeFace: 0,
    summoningSick: false,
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
  state.players[playerId].zones.hand.push(id);
  state.phase = 'main1';
  state.activePlayerId = playerId;
  state.priorityPlayerId = playerId;
  const res = applyEdhAction(
    state,
    playerId,
    { type: 'play_card', cardInstanceId: id, autoPay: false },
    2000 + seq,
  );
  if (!res.ok) throw new Error(`cast ${name} failed: ${res.error}`);
  return res.state;
}

describe('ETB triggers (explicit triggers, not loose permanent effects)', () => {
  it('Goblin Chainwhirler deals 1 damage to each opponent when it enters', () => {
    const state = castFromHand(makeState(), 'p1', 'Goblin Chainwhirler');
    expect(state.players.p1.life).toBe(40);
    expect(state.players.p2.life).toBe(39);
    expect(state.players.p3.life).toBe(39);
    expect(state.stack).toHaveLength(0);
    expect(
      state.log.some((l) => l.text.includes('Gatilho ETB de Goblin Chainwhirler')),
    ).toBe(true);
  });

  it('Mulldrifter draws 2 cards when it enters (Talrand deck)', () => {
    const before = makeState();
    const handBefore = before.players.p1.zones.hand.length;
    const state = castFromHand(before, 'p1', 'Mulldrifter');
    // The cast card was added to the hand by the helper and left it again;
    // the ETB trigger drew 2.
    expect(state.players.p1.zones.hand.length).toBe(handBefore + 2);
  });

  it('Thragtusk gains 5 life when it enters (Goreclaw deck)', () => {
    const state = castFromHand(makeState(), 'p1', 'Thragtusk');
    expect(state.players.p1.life).toBe(45);
    expect(state.players.p2.life).toBe(40);
  });

  it('Grave Titan creates two Zombie tokens when it enters (Teysa deck)', () => {
    const state = castFromHand(makeState(), 'p1', 'Grave Titan');
    const zombies = state.players.p1.zones.battlefield.filter((cid) => {
      const def = state.definitions[state.cards[cid].definitionId];
      return def?.name === 'Zombie' && state.cards[cid].isToken;
    });
    expect(zombies).toHaveLength(2);
  });

  it('static mana rock (Sol Ring) does not fire any ETB effect', () => {
    const before = makeState();
    const handBefore = before.players.p1.zones.hand.length;
    const state = castFromHand(before, 'p1', 'Sol Ring');
    expect(state.players.p1.life).toBe(40);
    expect(state.players.p2.life).toBe(40);
    expect(state.players.p3.life).toBe(40);
    // The helper added the card to the hand and the cast removed it again;
    // nothing drew or triggered.
    expect(state.players.p1.zones.hand.length).toBe(handBefore);
    expect(state.log.some((l) => l.text.includes('Gatilho ETB de Sol Ring'))).toBe(false);
    // The static mana_rock data is still on the definition for the mana planner.
    const def = defByName(state, 'Sol Ring');
    expect(def.effects?.some((e) => e.type === 'mana_rock')).toBe(true);
    expect(def.triggers ?? []).toHaveLength(0);
  });

  it('lord static (Goblin King) does not put +1/+1 counters on cast', () => {
    const state = castFromHand(makeState(), 'p1', 'Goblin King');
    for (const cid of state.players.p1.zones.battlefield) {
      expect(state.cards[cid].counters['+1/+1'] ?? 0).toBe(0);
    }
  });
});
