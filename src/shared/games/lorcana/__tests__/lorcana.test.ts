import { describe, expect, it } from 'vitest';
import { executeSafeLorcanaBotStep, needsLorcanaBotStep } from '../botAI.ts';
import {
  applyLorcanaAction,
  createInitialLorcanaState,
  sanitizeLorcanaStateForPlayer,
} from '../engine.ts';
import { validateLorcanaDeck } from '../rules.ts';
import { LORCANA_CARD_CATALOG, LORCANA_STARTER_DECKS } from '../starterDecks.ts';
import type { LorcanaCardDefinition, LorcanaGameState } from '../types.ts';

function setup2P(): LorcanaGameState {
  const state = createInitialLorcanaState({
    seats: [
      { playerId: 'p1', name: 'Alice', isBot: false, isHost: true, ready: true, connected: true },
      { playerId: 'p2', name: 'Bob', isBot: false, isHost: false, ready: true, connected: true },
    ],
    decksByPlayerId: {
      p1: LORCANA_STARTER_DECKS[0],
      p2: LORCANA_STARTER_DECKS[1],
    },
    rng: () => 0.42,
    now: 1000,
  });
  // Tests exercise mid-game actions; mulligan lock is covered separately.
  for (const p of Object.values(state.players)) p.mulliganDone = true;
  return state;
}

function injectCard(
  state: LorcanaGameState,
  ownerId: string,
  instanceId: string,
  def: LorcanaCardDefinition,
  zone: 'hand' | 'play' | 'inkwell',
  opts?: { exerted?: boolean; drying?: boolean; damageMarked?: number },
): void {
  state.definitions[def.id] = def;
  state.cards[instanceId] = {
    instanceId,
    definitionId: def.id,
    ownerId,
    zone,
    exerted: opts?.exerted ?? false,
    drying: opts?.drying ?? false,
    damageMarked: opts?.damageMarked ?? 0,
    locationId: null,
  };
  state.players[ownerId].zones[zone].push(instanceId);
}

describe('Disney Lorcana — deck validation', () => {
  it('validates all 3 starter decks (60 cards, <=2 inks, <=4 copies) covering all 6 inks', () => {
    expect(LORCANA_STARTER_DECKS).toHaveLength(3);
    const coveredInks = new Set<string>();
    for (const deck of LORCANA_STARTER_DECKS) {
      const entries = deck.entries.map((e) => ({
        definition: deck.definitions[e.definitionId],
        quantity: e.quantity,
      }));
      const res = validateLorcanaDeck(entries);
      expect(res.totalCards).toBe(60);
      expect(res.inks.length).toBeLessThanOrEqual(2);
      expect(res.valid, JSON.stringify(res.issues)).toBe(true);
      for (const ink of res.inks) coveredInks.add(ink);
    }
    expect(Array.from(coveredInks).sort()).toEqual([
      'Amber',
      'Amethyst',
      'Emerald',
      'Ruby',
      'Sapphire',
      'Steel',
    ]);
  });

  it('rejects <60 cards, 3 inks, and 5 copies of the same fullName', () => {
    const amber = LORCANA_CARD_CATALOG['lor-mickey-mouse-true-friend'];
    const ruby = LORCANA_CARD_CATALOG['lor-maui-hero-to-all'];
    const emerald = LORCANA_CARD_CATALOG['lor-flynn-rider-charming-rogue'];

    const tooSmall = validateLorcanaDeck([{ definition: amber, quantity: 4 }]);
    expect(tooSmall.valid).toBe(false);
    expect(tooSmall.issues.some((i) => i.code === 'deck_size')).toBe(true);

    const threeInks = validateLorcanaDeck([
      { definition: amber, quantity: 20 },
      { definition: ruby, quantity: 20 },
      { definition: emerald, quantity: 20 },
    ]);
    expect(threeInks.valid).toBe(false);
    expect(threeInks.issues.some((i) => i.code === 'too_many_inks')).toBe(true);
    expect(threeInks.issues.some((i) => i.code === 'too_many_copies')).toBe(true);
  });
});

describe('Disney Lorcana — setup, mulligan, inkwell & turn 1', () => {
  it('deals 7 cards, skips Turn 1 draw for 1st player, and enforces 1 inkable card/turn', () => {
    let state = setup2P();
    expect(state.players.p1.zones.hand).toHaveLength(7);
    expect(state.players.p2.zones.hand).toHaveLength(7);

    // Reject non-inkable card
    const nonInkableDef = LORCANA_CARD_CATALOG['lor-lilo-making-a-wish'];
    injectCard(state, 'p1', 'non-ink', nonInkableDef, 'hand');
    expect(
      applyLorcanaAction(state, 'p1', { type: 'ink_card', cardInstanceId: 'non-ink' }).ok,
    ).toBe(false);

    // Ink 1 inkable card OK
    const inkableDef = LORCANA_CARD_CATALOG['lor-mickey-mouse-true-friend'];
    injectCard(state, 'p1', 'ink-1', inkableDef, 'hand');
    injectCard(state, 'p1', 'ink-2', inkableDef, 'hand');
    const r1 = applyLorcanaAction(state, 'p1', { type: 'ink_card', cardInstanceId: 'ink-1' });
    expect(r1.ok).toBe(true);
    state = r1.state;
    expect(state.players.p1.zones.inkwell).toHaveLength(1);

    // Second ink in same turn rejected
    expect(
      applyLorcanaAction(state, 'p1', { type: 'ink_card', cardInstanceId: 'ink-2' }).ok,
    ).toBe(false);

    // Turn 1 draw step skips draw for first player
    state.phase = 'set';
    const handBefore = state.players.p1.zones.hand.length;
    state = applyLorcanaAction(state, 'p1', { type: 'advance_phase' }).state;
    expect(state.phase).toBe('draw');
    expect(state.players.p1.zones.hand.length).toBe(handBefore);
  });

  it('supports selective mulligan once per game', () => {
    let state = setup2P();
    state.players.p1.mulliganDone = false;
    const toSwap = state.players.p1.zones.hand.slice(0, 2);
    const res = applyLorcanaAction(state, 'p1', { type: 'mulligan', returnCardIds: toSwap });
    expect(res.ok).toBe(true);
    state = res.state;
    expect(state.players.p1.zones.hand).toHaveLength(7);
    expect(state.players.p1.mulliganDone).toBe(true);

    expect(
      applyLorcanaAction(state, 'p1', { type: 'mulligan', returnCardIds: [] }).ok,
    ).toBe(false);
  });
});

describe('Disney Lorcana — Quest, victory & Challenge rules', () => {
  it('adds Lore on Quest and declares immediate victory at 20 Lore', () => {
    let state = setup2P();
    const mickey = LORCANA_CARD_CATALOG['lor-mickey-mouse-true-friend']; // 2 Lore
    injectCard(state, 'p1', 'q-mickey', mickey, 'play', { drying: false });
    state.players.p1.lore = 18;

    const res = applyLorcanaAction(state, 'p1', { type: 'quest', cardInstanceId: 'q-mickey' });
    expect(res.ok).toBe(true);
    state = res.state;
    expect(state.players.p1.lore).toBe(20);
    expect(state.winnerId).toBe('p1');
  });

  it('enforces exerted targets, persistent damage, Evasive, Bodyguard, Challenger & Resist', () => {
    let state = setup2P();
    const aladdin = LORCANA_CARD_CATALOG['lor-captain-hook-forceful-duelist']; // 1/2 Challenger +2
    const beast = LORCANA_CARD_CATALOG['lor-cinderella-stouthearted']; // 5/5 Resist +2
    const pascal = LORCANA_CARD_CATALOG['lor-pongo-ol-rascal']; // 2/3 Evasive
    const simba = LORCANA_CARD_CATALOG['lor-simba-protective-cub']; // 2/3 Bodyguard
    const mickey = LORCANA_CARD_CATALOG['lor-mickey-mouse-true-friend']; // 3/3

    injectCard(state, 'p1', 'att-aladdin', aladdin, 'play');
    injectCard(state, 'p2', 'def-mickey-ready', mickey, 'play', { exerted: false });
    injectCard(state, 'p2', 'def-pascal', pascal, 'play', { exerted: true });

    // Ready character CANNOT be challenged
    expect(
      applyLorcanaAction(state, 'p1', {
        type: 'challenge',
        attackerId: 'att-aladdin',
        targetId: 'def-mickey-ready',
      }).ok,
    ).toBe(false);

    // Non-Evasive CANNOT challenge Evasive
    expect(
      applyLorcanaAction(state, 'p1', {
        type: 'challenge',
        attackerId: 'att-aladdin',
        targetId: 'def-pascal',
      }).ok,
    ).toBe(false);

    // Bodyguard blocks challenging non-Bodyguard
    injectCard(state, 'p2', 'def-mickey-ex', mickey, 'play', { exerted: true });
    injectCard(state, 'p2', 'def-simba', simba, 'play', { exerted: true });
    expect(
      applyLorcanaAction(state, 'p1', {
        type: 'challenge',
        attackerId: 'att-aladdin',
        targetId: 'def-mickey-ex',
      }).ok,
    ).toBe(false);

    // Challenge Bodyguard: Hook (1 + Challenger 2 = 3) vs Simba (2/3) -> both banished!
    const ch = applyLorcanaAction(state, 'p1', {
      type: 'challenge',
      attackerId: 'att-aladdin',
      targetId: 'def-simba',
    });
    expect(ch.ok).toBe(true);
    state = ch.state;
    expect(state.cards['def-simba'].zone).toBe('discard');
    expect(state.cards['att-aladdin'].zone).toBe('discard');

    // Resist +2 reduces 3 dmg from Mickey to 1 dmg on Cinderella (persists)
    injectCard(state, 'p1', 'att-beast', beast, 'play');
    state = applyLorcanaAction(state, 'p1', {
      type: 'challenge',
      attackerId: 'att-beast',
      targetId: 'def-mickey-ex',
    }).state;
    expect(state.cards['def-mickey-ex'].zone).toBe('discard');
    expect(state.cards['att-beast'].zone).toBe('play');
    expect(state.cards['att-beast'].damageMarked).toBe(1);

    // Damage persists after passing turn
    state = applyLorcanaAction(state, 'p1', { type: 'pass_turn' }).state;
    state = applyLorcanaAction(state, 'p2', { type: 'pass_turn' }).state;
    expect(state.cards['att-beast'].damageMarked).toBe(1);
  });
});

describe('Disney Lorcana — sanitization & bot AI', () => {
  it('hides opponent hand, deck, and face-down Inkwell cards', () => {
    let state = setup2P();
    const inkable = LORCANA_CARD_CATALOG['lor-mickey-mouse-true-friend'];
    injectCard(state, 'p2', 'secret-ink', inkable, 'inkwell');

    const view = sanitizeLorcanaStateForPlayer(state, 'p1');
    expect(view.players.p1.zones.hand).toHaveLength(7);
    expect(view.players.p2.zones.hand).toHaveLength(0);
    expect(view.players.p2.handCount).toBe(7);
    expect(view.players.p2.inkwellTotal).toBe(1);
    expect(view.players.p2.inkwellReady).toBe(1);
    expect(view.cards['secret-ink']).toBeUndefined();
    for (const deckCardId of state.players.p2.zones.deck) {
      expect(view.cards[deckCardId]).toBeUndefined();
    }
    expect('undoStack' in view).toBe(false);
  });

  it('runs safe 1v1 bot AI turns without stalls or loops', () => {
    let state = createInitialLorcanaState({
      seats: [
        { playerId: 'b1', name: 'Bot Amber', isBot: true, isHost: true, ready: true, connected: true },
        { playerId: 'b2', name: 'Bot Ruby', isBot: true, isHost: false, ready: true, connected: true },
      ],
      decksByPlayerId: {
        b1: LORCANA_STARTER_DECKS[0],
        b2: LORCANA_STARTER_DECKS[1],
      },
      mode: 'bots',
      rng: (() => {
        let s = 42;
        return () => {
          s = (s * 16807) % 2147483647;
          return (s - 1) / 2147483646;
        };
      })(),
      now: 1000,
    });

    let steps = 0;
    while (steps < 160 && state.turnNumber <= 12 && !state.winnerId) {
      const check = needsLorcanaBotStep(state);
      if (!check.shouldAct || !check.botId) break;
      const step = executeSafeLorcanaBotStep(state, check.botId, 1000 + steps * 500);
      state = step.state;
      steps += 1;
    }

    expect(state.turnNumber).toBeGreaterThanOrEqual(8);
    const totalLore = state.players.b1.lore + state.players.b2.lore;
    expect(totalLore).toBeGreaterThan(0);
  });
});
