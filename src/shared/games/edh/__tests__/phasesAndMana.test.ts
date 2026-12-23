import { describe, expect, it } from 'vitest';
import { applyEdhAction, createInitialEdhState, findDuplicateNonTokenCards } from '../engine.ts';
import { computeAutoTapPlan, getManaPoolTotal } from '../mana.ts';
import { STARTER_DECKS } from '../starterDecks.ts';
import type { CardDefinition, EdhGameState } from '../types.ts';

function setupGame(mode: 'multiplayer' | 'goldfish' = 'multiplayer'): EdhGameState {
  return createInitialEdhState({
    seats:
      mode === 'goldfish'
        ? [{ playerId: 'p1', name: 'Solo', isBot: false, isHost: true, ready: true, connected: true }]
        : [
            { playerId: 'p1', name: 'Alice', isBot: false, isHost: true, ready: true, connected: true },
            { playerId: 'p2', name: 'Bob', isBot: false, isHost: false, ready: true, connected: true },
          ],
    decksByPlayerId:
      mode === 'goldfish'
        ? { p1: STARTER_DECKS[0] }
        : { p1: STARTER_DECKS[0], p2: STARTER_DECKS[1] },
    mode,
    rng: () => 0.4,
    now: 1000,
  });
}

function addPermanent(state: EdhGameState, ownerId: string, id: string, def: CardDefinition): void {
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
}

describe('phases, mana pool, land limits, and auto-tap', () => {
  it('progresses through all 8 phases and empties mana pool on every transition', () => {
    let state = setupGame();
    state.phase = 'untap';
    state.players.p1.manaPool = { W: 0, U: 0, B: 0, R: 2, G: 0, C: 1 };
    const handBefore = state.players.p1.zones.hand.length;

    // untap -> draw (clears mana pool and draws 1)
    state = applyEdhAction(state, 'p1', { type: 'advance_phase' }).state;
    expect(state.phase).toBe('draw');
    expect(getManaPoolTotal(state.players.p1.manaPool)).toBe(0);
    expect(state.players.p1.zones.hand.length).toBe(handBefore + 1);

    // draw -> main1
    state = applyEdhAction(state, 'p1', { type: 'advance_phase' }).state;
    expect(state.phase).toBe('main1');

    // main1 -> combat_attackers
    state.players.p1.manaPool.R = 1;
    state = applyEdhAction(state, 'p1', { type: 'advance_phase' }).state;
    expect(state.phase).toBe('combat_attackers');
    expect(getManaPoolTotal(state.players.p1.manaPool)).toBe(0);

    // combat_attackers (no combat declared) -> main2
    state = applyEdhAction(state, 'p1', { type: 'advance_phase' }).state;
    expect(state.phase).toBe('main2');

    // main2 -> end
    state = applyEdhAction(state, 'p1', { type: 'advance_phase' }).state;
    expect(state.phase).toBe('end');

    // end -> next player turn (turn 2, main1)
    state = applyEdhAction(state, 'p1', { type: 'advance_phase' }).state;
    expect(state.activePlayerId).toBe('p2');
    expect(state.turnNumber).toBe(2);
    expect(state.phase).toBe('main1');
  });

  it('enforces 1 land/turn in guided mode, allows extra_land_play and assisted override', () => {
    let state = setupGame('multiplayer');
    const mountainDef = STARTER_DECKS[0].definitions.mountain;
    const makeLandInHand = (id: string) => {
      state.cards[id] = {
        instanceId: id,
        definitionId: mountainDef.id,
        ownerId: 'p1',
        controllerId: 'p1',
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
        revealedTo: [],
        damageMarked: 0,
      };
      state.players.p1.zones.hand.push(id);
    };

    makeLandInHand('land-1');
    makeLandInHand('land-2');
    makeLandInHand('land-3');

    // 1st land succeeds
    expect(applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'land-1' }).ok).toBe(true);
    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'land-1' }).state;

    // 2nd land blocked in guided mode
    const blocked = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'land-2' });
    expect(blocked.ok).toBe(false);

    // Extra land play allows 2nd land
    state.players.p1.extraLandPlaysThisTurn = 1;
    const allowedExtra = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'land-2' });
    expect(allowedExtra.ok).toBe(true);
    state = allowedExtra.state;

    // Assisted mode allows 3rd land freely
    state = applyEdhAction(state, 'p1', { type: 'set_rules_mode', rulesMode: 'assisted' }).state;
    const allowedAssisted = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'land-3' });
    expect(allowedAssisted.ok).toBe(true);
  });

  it('autoTap preserves flexible multicolor sources and pays commander tax +2', () => {
    const state = setupGame('multiplayer');
    state.players.p1.zones.battlefield = [];

    const mountain = STARTER_DECKS[0].definitions.mountain;
    const commandTower = STARTER_DECKS[0].definitions['command-tower'];
    const reliquaryTower = STARTER_DECKS[0].definitions['reliquary-tower'];

    addPermanent(state, 'p1', 'tower-any', commandTower);
    addPermanent(state, 'p1', 'rel-c', reliquaryTower);
    addPermanent(state, 'p1', 'mtn-1', mountain);
    addPermanent(state, 'p1', 'mtn-2', mountain);

    // Cost {1}{R} -> should tap Mountain (for R) + Reliquary Tower (colorless for 1), leaving Command Tower untapped!
    const plan = computeAutoTapPlan(state, 'p1', '{1}{R}', 0);
    expect(plan.canPay).toBe(true);
    expect(plan.sourcesToTap).toContain('mtn-1');
    expect(plan.sourcesToTap).toContain('rel-c');
    expect(plan.sourcesToTap).not.toContain('tower-any');

    // Cost {1}{R} with +2 commander tax (total 4) -> taps all 4 sources
    const planWithTax = computeAutoTapPlan(state, 'p1', '{1}{R}', 2);
    expect(planWithTax.canPay).toBe(true);
    expect(planWithTax.sourcesToTap).toHaveLength(4);

    // Cost {1}{R} with +4 commander tax (total 6) -> cannot pay
    const tooExpensive = computeAutoTapPlan(state, 'p1', '{1}{R}', 4);
    expect(tooExpensive.canPay).toBe(false);
  });

  it('allows manual tap_for_mana and sacrifices Treasure tokens', () => {
    let state = setupGame('multiplayer');
    state.players.p1.zones.battlefield = [];
    const res = applyEdhAction(state, 'p1', {
      type: 'create_token',
      spec: { name: 'Treasure', power: 0, toughness: 0, colors: [], isTreasure: true, count: 1 },
    });
    state = res.state;
    const treasureId = state.players.p1.zones.battlefield[0];
    state = applyEdhAction(state, 'p1', {
      type: 'tap_for_mana',
      cardInstanceId: treasureId,
      color: 'R',
    }).state;
    expect(state.players.p1.manaPool.R).toBe(1);
    expect(state.cards[treasureId]).toBeUndefined();
  });

  it('keeps land play idempotent and prevents duplicate non-token instanceIds across all zones (including goldfish)', () => {
    let state = setupGame('goldfish');
    const mountainDef = STARTER_DECKS[0].definitions.mountain;

    const addLandToHand = (id: string) => {
      state.definitions[mountainDef.id] = mountainDef;
      state.cards[id] = {
        instanceId: id,
        definitionId: mountainDef.id,
        ownerId: 'p1',
        controllerId: 'p1',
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
        revealedTo: [],
        damageMarked: 0,
      };
      state.players.p1.zones.hand.push(id);
    };

    addLandToHand('land-dup-1');
    addLandToHand('land-dup-2');
    const bfBefore = state.players.p1.zones.battlefield.length;

    // 1st play moves exact instanceId from hand -> battlefield
    const first = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'land-dup-1' });
    expect(first.ok).toBe(true);
    state = first.state;
    expect(state.players.p1.zones.hand).not.toContain('land-dup-1');
    expect(state.players.p1.zones.battlefield).toContain('land-dup-1');
    expect(state.players.p1.zones.battlefield.length).toBe(bfBefore + 1);
    expect(state.players.p1.landPlaysThisTurn).toBe(1);
    expect(findDuplicateNonTokenCards(state)).toEqual([]);

    // 2nd consecutive play with the SAME instanceId is rejected and does not duplicate
    const repeat = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'land-dup-1' });
    expect(repeat.ok).toBe(false);
    expect(repeat.state.players.p1.zones.battlefield.length).toBe(bfBefore + 1);
    expect(repeat.state.players.p1.landPlaysThisTurn).toBe(1);
    expect(findDuplicateNonTokenCards(repeat.state)).toEqual([]);

    // 2nd distinct land is also blocked in guided mode even in goldfish
    const secondLand = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'land-dup-2' });
    expect(secondLand.ok).toBe(false);
    expect(secondLand.state.players.p1.zones.hand).toContain('land-dup-2');
    expect(secondLand.state.players.p1.zones.battlefield).not.toContain('land-dup-2');
    expect(findDuplicateNonTokenCards(secondLand.state)).toEqual([]);
  });
});
