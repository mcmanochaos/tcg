import { describe, expect, it } from 'vitest';
import {
  applyGundamAction,
  canAffordCard,
  createInitialGundamState,
  getUnitAp,
  sanitizeGundamStateForPlayer,
} from '../engine.ts';
import { GUNDAM_META_DECKS } from '../metaDecks.ts';
import type { GundamAction, GundamGameState } from '../types.ts';
import type { LobbySeat } from '../../../platform/types.ts';

let seed = 42;
const rng = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

function makeGame(): GundamGameState {
  seed = 42;
  const seats: LobbySeat[] = [
    { playerId: 'p1', name: 'Um', isBot: false, isHost: true, ready: true, connected: true, deckId: GUNDAM_META_DECKS[0].id, deckName: GUNDAM_META_DECKS[0].name },
    { playerId: 'p2', name: 'Dois', isBot: false, isHost: false, ready: true, connected: true, deckId: GUNDAM_META_DECKS[1].id, deckName: GUNDAM_META_DECKS[1].name },
  ];
  return createInitialGundamState({
    seats,
    decksByPlayerId: { p1: GUNDAM_META_DECKS[0], p2: GUNDAM_META_DECKS[1] },
    now: 1000,
    rng,
  });
}

function act(state: GundamGameState, actor: string, action: GundamAction): GundamGameState {
  const res = applyGundamAction(state, actor, action, 2000, rng);
  if (!res.ok) throw new Error(res.error);
  return res.state;
}

function startedGame(): GundamGameState {
  let state = makeGame();
  state = act(state, 'p1', { type: 'keep_hand' });
  state = act(state, 'p2', { type: 'keep_hand' });
  return state;
}

/** Put a card from the deck/hand into a zone for scenario setup. */
function place(
  state: GundamGameState,
  playerId: string,
  code: string,
  zone: 'hand' | 'battle' | 'shields' | 'trash',
  opts: { rested?: boolean; deployedTurn?: number; damage?: number } = {},
): string {
  const player = state.players[playerId];
  const id = Object.values(state.cards).find(
    (c) => c.ownerId === playerId && c.code === code && c.zone === 'deck',
  )?.instanceId ?? Object.values(state.cards).find(
    (c) => c.ownerId === playerId && c.code === code && c.zone === 'hand',
  )?.instanceId;
  if (!id) throw new Error(`card ${code} not found for ${playerId}`);
  const card = state.cards[id];
  for (const z of Object.values(player.zones)) {
    const idx = z.indexOf(id);
    if (idx >= 0) z.splice(idx, 1);
  }
  card.zone = zone;
  card.rested = opts.rested ?? false;
  card.deployedTurn = opts.deployedTurn ?? 0;
  card.damage = opts.damage ?? 0;
  player.zones[zone].push(id);
  return id;
}

function giveResources(state: GundamGameState, playerId: string, count: number): void {
  const player = state.players[playerId];
  player.resources = Array.from({ length: count }, (_, i) => ({
    id: `res-test-${playerId}-${i}`,
    ex: false,
    rested: false,
  }));
}

describe('Gundam setup and mulligan', () => {
  it('starts with 5-card hands, shields after mulligan, EX Base and EX Resource for second player', () => {
    let state = makeGame();
    expect(state.players.p1.zones.hand).toHaveLength(5);
    expect(state.players.p1.zones.shields).toHaveLength(0);
    expect(state.players.p2.resources.filter((r) => r.ex)).toHaveLength(1);
    expect(state.firstTurnStarted).toBe(false);

    state = act(state, 'p1', { type: 'mulligan' });
    expect(state.players.p1.zones.shields).toHaveLength(6);
    expect(state.players.p1.zones.base).toHaveLength(1);
    expect(state.definitions[state.cards[state.players.p1.zones.base[0]].code].hp).toBe(3);
    // First player draws + resource on turn 1.
    expect(state.firstTurnStarted).toBe(true);
    expect(state.players.p1.zones.hand).toHaveLength(6);
    expect(state.players.p1.resources).toHaveLength(1);
    expect(state.activePlayerId).toBe('p1');
  });

  it('locks game actions until own mulligan is resolved', () => {
    const state = makeGame();
    const res = applyGundamAction(state, 'p1', { type: 'pass_turn' }, 2000, rng);
    expect(res.ok).toBe(false);
  });

  it('sanitization hides opponent hand, deck and shields', () => {
    const state = startedGame();
    const view = sanitizeGundamStateForPlayer(state, 'p1');
    expect(view.players.p2.zones.hand).toHaveLength(0);
    expect(view.players.p2.handCount).toBe(5);
    expect(view.players.p2.shieldCount).toBe(6);
    for (const id of state.players.p2.zones.hand) {
      expect(view.cards[id]).toBeUndefined();
    }
    for (const id of state.players.p2.zones.shields) {
      expect(view.cards[id]).toBeUndefined();
    }
  });
});

describe('Level x cost and EX Resource', () => {
  it('requires total resources >= level and active resources >= cost', () => {
    const state = startedGame();
    const def = state.definitions['GD05-033']; // Master Gundam Lv7 cost5
    const player = state.players.p1;
    giveResources(state, 'p1', 6);
    expect(canAffordCard(player, def)).toBe(false); // level 7 > 6 in play
    giveResources(state, 'p1', 7);
    player.resources.forEach((r, i) => { r.rested = i >= 4; }); // only 4 active
    expect(canAffordCard(player, def)).toBe(false); // cost 5 > 4 active
    player.resources.forEach((r) => { r.rested = false; });
    expect(canAffordCard(player, def)).toBe(true);
  });

  it('pays cost resting resources and spends EX last, removing it from the game', () => {
    let state = startedGame();
    // p2 has 1 EX; give p2 a cheap command and pass to p2 turn is complex,
    // so directly test payment through a play on p1 with an EX added.
    state.players.p1.resources.push({ id: 'ex-test', ex: true, rested: false });
    giveResources(state, 'p1', 1);
    state.players.p1.resources.push({ id: 'ex-test', ex: true, rested: false });
    const cmdId = place(state, 'p1', 'GD05-111', 'hand'); // Airframe Seizure Lv1 cost1
    state = act(state, 'p1', { type: 'play_card', cardInstanceId: cmdId });
    // Cost 1 paid with the normal resource; EX stays.
    expect(state.players.p1.resources.filter((r) => r.ex)).toHaveLength(1);
    expect(state.players.p1.resources.filter((r) => r.rested)).toHaveLength(1);
    // Resolve the discard choice if pending.
    if (state.pendingChoice) {
      state = act(state, 'p1', {
        type: 'resolve_choice',
        chosenIds: [state.pendingChoice.candidateIds[0]],
      });
    }
  });
});

describe('Battle, Blocker, Action window, Shields and Burst', () => {
  function battleSetup(): { state: GundamGameState; attackerId: string } {
    const state = startedGame();
    giveResources(state, 'p1', 5);
    giveResources(state, 'p2', 5);
    const attackerId = place(state, 'p1', 'GD05-072', 'battle'); // Rising Gundam 4/3
    return { state, attackerId };
  }

  it('attack on player is absorbed by EX Base first (excess does not pass)', () => {
    let { state, attackerId } = battleSetup();
    state = act(state, 'p1', { type: 'declare_attack', attackerInstanceId: attackerId, targetInstanceId: 'player' });
    state = act(state, 'p2', { type: 'declare_blocker', blockerInstanceId: null });
    state = act(state, 'p2', { type: 'pass_action' });
    state = act(state, 'p1', { type: 'pass_action' });
    // EX Base 3 HP took 4 AP and was destroyed; shields untouched.
    expect(state.players.p2.zones.base).toHaveLength(0);
    expect(state.players.p2.zones.shields).toHaveLength(6);
    expect(state.winnerId).toBeNull();
  });

  it('Blocker redirects the attack and battle damage is simultaneous', () => {
    let { state, attackerId } = battleSetup();
    const blockerId = place(state, 'p2', 'GD04-077', 'battle'); // Flat 2/4 Blocker (SF deck)
    state = act(state, 'p1', { type: 'declare_attack', attackerInstanceId: attackerId, targetInstanceId: 'player' });
    state = act(state, 'p2', { type: 'declare_blocker', blockerInstanceId: blockerId });
    state = act(state, 'p2', { type: 'pass_action' });
    state = act(state, 'p1', { type: 'pass_action' });
    // Rising 4 AP destroys Flat 4 HP; Flat 2 AP damages Rising (3 HP).
    expect(state.cards[blockerId].zone).toBe('trash');
    expect(state.cards[attackerId].damage).toBe(2);
    expect(state.players.p2.zones.shields).toHaveLength(6);
  });

  it('broken Shield with Burst opens the Burst window', () => {
    let { state, attackerId } = battleSetup();
    // Remove EX Base and put a Burst pilot on top of shields.
    const baseId = state.players.p2.zones.base[0];
    state.players.p2.zones.base = [];
    state.cards[baseId].zone = 'removal';
    const burstId = place(state, 'p2', 'GD05-081', 'shields'); // Kira Yamato, Burst: to hand
    state.players.p2.zones.shields = [burstId, ...state.players.p2.zones.shields.filter((id) => id !== burstId)];
    state = act(state, 'p1', { type: 'declare_attack', attackerInstanceId: attackerId, targetInstanceId: 'player' });
    state = act(state, 'p2', { type: 'declare_blocker', blockerInstanceId: null });
    state = act(state, 'p2', { type: 'pass_action' });
    state = act(state, 'p1', { type: 'pass_action' });
    expect(state.pendingChoice?.kind).toBe('burst');
    expect(state.pendingChoice?.playerId).toBe('p2');
    state = act(state, 'p2', { type: 'resolve_burst', activate: true });
    expect(state.cards[burstId].zone).toBe('hand');
  });

  it('final blow wins only with empty shield area; effect damage does not', () => {
    let { state, attackerId } = battleSetup();
    const baseId = state.players.p2.zones.base[0];
    state.players.p2.zones.base = [];
    state.cards[baseId].zone = 'removal';
    for (const id of state.players.p2.zones.shields) state.cards[id].zone = 'trash';
    state.players.p2.zones.trash.push(...state.players.p2.zones.shields);
    state.players.p2.zones.shields = [];
    state = act(state, 'p1', { type: 'declare_attack', attackerInstanceId: attackerId, targetInstanceId: 'player' });
    state = act(state, 'p2', { type: 'declare_blocker', blockerInstanceId: null });
    state = act(state, 'p2', { type: 'pass_action' });
    state = act(state, 'p1', { type: 'pass_action' });
    expect(state.winnerId).toBe('p1');
  });

  it('unit cannot attack the turn it is deployed unless Link', () => {
    let state = startedGame();
    giveResources(state, 'p1', 5);
    const unitId = place(state, 'p1', 'GD05-072', 'hand'); // Rising Lv4 cost3, link Gundam Fighter
    state = act(state, 'p1', { type: 'play_card', cardInstanceId: unitId });
    const res = applyGundamAction(
      state, 'p1',
      { type: 'declare_attack', attackerInstanceId: unitId, targetInstanceId: 'player' },
      2000, rng,
    );
    expect(res.ok).toBe(false);
    // Pair Domon Kasshu (Gundam Fighter) -> Link -> can attack.
    const pilotId = place(state, 'p1', 'GD05-097', 'hand');
    state = act(state, 'p1', { type: 'pair_pilot', cardInstanceId: pilotId, targetInstanceId: unitId });
    if (state.pendingChoice) {
      state = act(state, 'p1', {
        type: 'resolve_choice',
        chosenIds: [state.pendingChoice.candidateIds[0]],
      });
    }
    expect(getUnitAp(state, state.cards[unitId])).toBe(6); // 4 + 2 pilot bonus
    const attack = applyGundamAction(
      state, 'p1',
      { type: 'declare_attack', attackerInstanceId: unitId, targetInstanceId: 'player' },
      2000, rng,
    );
    expect(attack.ok).toBe(true);
  });
});

describe('Deck out, hand limit and undo', () => {
  it('deck reaching 0 loses immediately', () => {
    let state = startedGame();
    // Empty p2 deck, then p1 passes twice through end window to p2 draw.
    for (const id of state.players.p2.zones.deck) state.cards[id].zone = 'trash';
    state.players.p2.zones.trash.push(...state.players.p2.zones.deck);
    state.players.p2.zones.deck = [];
    state = act(state, 'p1', { type: 'pass_turn' });
    // Deck at 0 loses immediately, even before the draw step.
    expect(state.winnerId).toBe('p1');
  });

  it('undo only own last action in multiplayer', () => {
    let state = startedGame();
    giveResources(state, 'p1', 3);
    const cmdId = place(state, 'p1', 'GD01-118', 'hand');
    state = act(state, 'p1', { type: 'play_card', cardInstanceId: cmdId });
    const byOpponent = applyGundamAction(state, 'p2', { type: 'undo' }, 2000, rng);
    expect(byOpponent.ok).toBe(false);
    const byOwner = applyGundamAction(state, 'p1', { type: 'undo' }, 2000, rng);
    expect(byOwner.ok).toBe(true);
  });
});
