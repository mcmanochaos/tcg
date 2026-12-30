import { describe, expect, it } from 'vitest';
import { applyOpAction, createInitialOpState } from '../engine.ts';
import { getLegalBlockers } from '../rules.ts';
import { OP_STARTER_DECKS } from '../starterDecks.ts';
import type { OpCardDefinition, OpGameState } from '../types.ts';

function setup(): OpGameState {
  let state = createInitialOpState({
    seats: [
      { playerId: 'p1', name: 'Luffy', isBot: false, isHost: true, ready: true, connected: true },
      { playerId: 'p2', name: 'Kid', isBot: false, isHost: false, ready: true, connected: true },
    ],
    decksByPlayerId: { p1: OP_STARTER_DECKS[0], p2: OP_STARTER_DECKS[1] },
    mode: 'multiplayer',
    now: 1000,
    rng: () => 0.42,
  });
  state = applyOpAction(state, 'p1', { type: 'keep_hand' }).state;
  state = applyOpAction(state, 'p2', { type: 'keep_hand' }).state;
  return state;
}

function inject(
  state: OpGameState,
  ownerId: string,
  instanceId: string,
  def: OpCardDefinition,
  zone: 'hand' | 'characters' | 'life',
  playedOnTurn = 0,
): void {
  state.definitions[def.code] = def;
  state.cards[instanceId] = {
    instanceId,
    code: def.code,
    ownerId,
    zone,
    rested: false,
    attachedDon: 0,
    playedOnTurn,
    tempPowerMod: 0,
    battlePowerMod: 0,
  };
  state.players[ownerId].zones[zone].push(instanceId);
}

describe('OPTCG minor-bug fixes (2026-12-29 live test)', () => {
  it('logs the turn draw phase', () => {
    let state = setup();
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    expect(state.log.some((e) => e.text.includes('Draw: Kid comprou 1 carta'))).toBe(true);
  });

  it('logs Counter defense as Counter, not as a block', () => {
    let state = setup();
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    state = applyOpAction(state, 'p2', { type: 'pass_turn' }).state;
    const p2LeaderId = state.players.p2.zones.leader[0];
    const otama = OP_STARTER_DECKS[0].definitions['OP01-006'];
    inject(state, 'p2', 'p2-counter', otama, 'hand');
    const luffyRush = OP_STARTER_DECKS[0].definitions['ST01-012'];
    inject(state, 'p1', 'p1-attacker', luffyRush, 'characters', 1);

    state = applyOpAction(state, 'p1', {
      type: 'declare_attack',
      attackerInstanceId: 'p1-attacker',
      targetInstanceId: p2LeaderId,
    }).state;
    expect(state.pendingBattle?.step).toBe('counter');
    state = applyOpAction(state, 'p2', { type: 'use_counter', cardInstanceId: 'p2-counter' }).state;
    state = applyOpAction(state, 'p2', { type: 'pass_counter' }).state;

    const resolution = state.log[state.log.length - 1].text;
    expect(resolution).toContain('defendeu com Counter');
    expect(resolution).not.toContain('bloqueou o ataque');
  });

  it('Diable Jambe [Main] locks opponent Blockers for the turn, then expires', () => {
    let state = setup();
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    state = applyOpAction(state, 'p2', { type: 'pass_turn' }).state;
    const p2LeaderId = state.players.p2.zones.leader[0];
    const bege = OP_STARTER_DECKS[1].definitions['ST02-004'];
    inject(state, 'p2', 'p2-blocker', bege, 'characters', 2);
    const diable = OP_STARTER_DECKS[0].definitions['ST01-016'];
    inject(state, 'p1', 'p1-diable', diable, 'hand');
    state.players.p1.activeDon = 3;

    state = applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: 'p1-diable' }).state;
    expect(state.blockerLockedPlayerIds).toContain('p2');
    expect(state.cards['p1-diable'].zone).toBe('trash');

    // Attack skips the blocker window entirely
    const p1LeaderId = state.players.p1.zones.leader[0];
    state = applyOpAction(state, 'p1', {
      type: 'declare_attack',
      attackerInstanceId: p1LeaderId,
      targetInstanceId: p2LeaderId,
    }).state;
    expect(state.pendingBattle?.step).toBe('counter');
    expect(getLegalBlockers(state, 'p2', state.pendingBattle!)).toEqual([]);
    state = applyOpAction(state, 'p2', { type: 'pass_counter' }).state;
    if (state.pendingBattle?.step === 'trigger') {
      state = applyOpAction(state, 'p2', { type: 'resolve_trigger', activate: false }).state;
    }
    expect(state.pendingBattle).toBeNull();

    // Lock expires at turn change
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    expect(state.blockerLockedPlayerIds).toEqual([]);
  });

  it('Diable Jambe [Trigger] KOs an opponent [Blocker] costing 3 or less only', () => {
    let state = setup();
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    state = applyOpAction(state, 'p2', { type: 'pass_turn' }).state;
    const p2LeaderId = state.players.p2.zones.leader[0];
    const bege = OP_STARTER_DECKS[1].definitions['ST02-004'];
    inject(state, 'p1', 'p1-blocker', bege, 'characters', 2);
    const diable = OP_STARTER_DECKS[0].definitions['ST01-016'];
    inject(state, 'p2', 'p2-life-diable', diable, 'life');
    const luffyRush = OP_STARTER_DECKS[0].definitions['ST01-012'];
    inject(state, 'p1', 'p1-attacker', luffyRush, 'characters', 1);

    state = applyOpAction(state, 'p1', {
      type: 'declare_attack',
      attackerInstanceId: 'p1-attacker',
      targetInstanceId: p2LeaderId,
    }).state;
    state = applyOpAction(state, 'p2', { type: 'pass_counter' }).state;
    expect(state.pendingBattle?.step).toBe('trigger');
    state = applyOpAction(state, 'p2', { type: 'resolve_trigger', activate: true }).state;
    expect(state.cards['p1-blocker'].zone).toBe('trash');
    expect(state.pendingBattle).toBeNull();
  });
});
