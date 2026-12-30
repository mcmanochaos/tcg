import { describe, expect, it } from 'vitest';
import { decideNextLorcanaBotAction, executeSafeLorcanaBotStep } from '../botAI.ts';
import {
  applyLorcanaAction,
  createInitialLorcanaState,
  sanitizeLorcanaStateForPlayer,
} from '../engine.ts';
import { LORCANA_CARD_CATALOG, LORCANA_STARTER_DECKS } from '../starterDecks.ts';
import type { LorcanaCardDefinition, LorcanaGameState } from '../types.ts';

function setup2P(opts?: { botP1?: boolean; botP2?: boolean }): LorcanaGameState {
  const state = createInitialLorcanaState({
    seats: [
      {
        playerId: 'p1',
        name: 'Alice',
        isBot: opts?.botP1 ?? false,
        isHost: true,
        ready: true,
        connected: true,
      },
      {
        playerId: 'p2',
        name: 'Bob',
        isBot: opts?.botP2 ?? false,
        isHost: false,
        ready: true,
        connected: true,
      },
    ],
    decksByPlayerId: {
      p1: LORCANA_STARTER_DECKS[0],
      p2: LORCANA_STARTER_DECKS[1],
    },
    mode: opts?.botP1 || opts?.botP2 ? 'bots' : 'multiplayer',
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
  opts?: { exerted?: boolean; drying?: boolean; damageMarked?: number; locationId?: string | null },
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
    locationId: opts?.locationId ?? null,
    tempStrengthBonus: 0,
  };
  state.players[ownerId].zones[zone].push(instanceId);
}

function addReadyInk(state: LorcanaGameState, ownerId: string, count: number): void {
  const inkDef = LORCANA_CARD_CATALOG['lor-mickey-mouse-true-friend'];
  for (let i = 0; i < count; i++) {
    injectCard(state, ownerId, `ink-${ownerId}-${state.nextInstanceSeq + i + 100}`, inkDef, 'inkwell');
  }
}

describe('Disney Lorcana Phase 3 — Sing, Shift & Locations', () => {
  it('allows singing a Song for 0 Ink by cost or Singer X, rejecting invalid singers', () => {
    let state = setup2P();
    const friends = LORCANA_CARD_CATALOG['lor-friends-on-the-other-side']; // cost 3 Song, draw 2
    const cinderella = LORCANA_CARD_CATALOG['lor-cinderella-gentle-and-kind']; // cost 4, Singer 5
    const lilo = LORCANA_CARD_CATALOG['lor-lilo-making-a-wish']; // cost 1
    const priceySong: LorcanaCardDefinition = {
      id: 'lor-test-song-5',
      name: 'Grand Finale',
      fullName: 'Grand Finale',
      ink: 'Amber',
      inkable: false,
      cost: 5,
      type: 'Song',
      classifications: ['Song'],
      keywords: [],
      text: 'Test song cost 5.',
      effects: [{ trigger: 'on_play', action: { type: 'gain_lore', amount: 2 } }],
    };

    injectCard(state, 'p1', 'song-friends', friends, 'hand');
    injectCard(state, 'p1', 'song-5', priceySong, 'hand');
    injectCard(state, 'p1', 'singer-lilo', lilo, 'play', { drying: false });
    injectCard(state, 'p1', 'singer-dry', cinderella, 'play', { drying: true });

    // Low-cost character cannot sing cost 3
    expect(
      applyLorcanaAction(state, 'p1', {
        type: 'play_card',
        cardInstanceId: 'song-friends',
        singerInstanceId: 'singer-lilo',
      }).ok,
    ).toBe(false);

    // Drying character cannot sing
    expect(
      applyLorcanaAction(state, 'p1', {
        type: 'play_card',
        cardInstanceId: 'song-friends',
        singerInstanceId: 'singer-dry',
      }).ok,
    ).toBe(false);

    // Ready Singer 5 (cost 4) sings cost-5 Song for 0 Ink!
    injectCard(state, 'p1', 'singer-cind', cinderella, 'play', { drying: false });
    const handBefore = state.players.p1.zones.hand.length;
    const res = applyLorcanaAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'song-5',
      singerInstanceId: 'singer-cind',
    });
    expect(res.ok).toBe(true);
    state = res.state;
    expect(state.cards['singer-cind'].exerted).toBe(true);
    expect(state.cards['song-5'].zone).toBe('discard');
    expect(state.players.p1.lore).toBe(2);
    expect(state.players.p1.zones.hand.length).toBe(handBefore - 1);

    // Exerted character cannot sing again
    expect(
      applyLorcanaAction(state, 'p1', {
        type: 'play_card',
        cardInstanceId: 'song-friends',
        singerInstanceId: 'singer-cind',
      }).ok,
    ).toBe(false);
  });

  it('supports Shift preserving exerted, drying, and damageMarked, and banishes the full stack', () => {
    let state = setup2P();
    const baseQueen: LorcanaCardDefinition = {
      id: 'lor-base-queen',
      name: 'The Queen',
      version: 'Regal Monarch',
      fullName: 'The Queen - Regal Monarch',
      ink: 'Amber',
      inkable: true,
      cost: 1,
      type: 'Character',
      classifications: ['Storyborn', 'Villain', 'Queen'],
      strength: 2,
      willpower: 2,
      lore: 1,
      keywords: [],
      text: '',
    };
    const floodQueen = LORCANA_CARD_CATALOG['lor-the-queen-commanding-presence']; // Shift 2, 4/3

    addReadyInk(state, 'p1', 2);
    injectCard(state, 'p1', 'q-base', baseQueen, 'play', {
      exerted: true,
      drying: true,
      damageMarked: 1,
    });
    injectCard(state, 'p1', 'q-shift', floodQueen, 'hand');

    const res = applyLorcanaAction(state, 'p1', {
      type: 'shift_card',
      cardInstanceId: 'q-shift',
      shiftTargetId: 'q-base',
    });
    expect(res.ok).toBe(true);
    state = res.state;

    // Preserves state from base character and pays only Shift 2
    const shifted = state.cards['q-shift'];
    expect(shifted.zone).toBe('play');
    expect(shifted.exerted).toBe(true);
    expect(shifted.drying).toBe(true);
    expect(shifted.damageMarked).toBe(1);
    expect(shifted.stackedUnderIds).toEqual(['q-base']);
    expect(state.players.p1.zones.play).toContain('q-shift');
    expect(state.players.p1.zones.play).not.toContain('q-base');
    expect(
      state.players.p1.zones.inkwell.filter((id) => !state.cards[id].exerted),
    ).toHaveLength(0);

    // Banishing shifted Queen sends both cards to discard
    const dragonFire = LORCANA_CARD_CATALOG['lor-dragon-fire'];
    const customBanish: LorcanaCardDefinition = {
      ...dragonFire,
      id: 'lor-test-banish',
      effects: [{ trigger: 'on_play', action: { type: 'banish_character' } }],
    };
    // Remove Ward temporarily on a test copy or banish via lethal damage from challenge
    const bruiser = LORCANA_CARD_CATALOG['lor-maui-hero-to-all']; // 6/5
    state.activePlayerId = 'p2';
    injectCard(state, 'p2', 'maui', bruiser, 'play');
    state = applyLorcanaAction(state, 'p2', {
      type: 'challenge',
      attackerId: 'maui',
      targetId: 'q-shift',
    }).state;
    expect(state.cards['q-shift'].zone).toBe('discard');
    expect(state.cards['q-base'].zone).toBe('discard');
    expect(customBanish.type).toBe('Action');
  });

  it('moves Characters to Locations, awards passive Lore in Set step, and detaches on banish', () => {
    let state = setup2P();
    const castle = LORCANA_CARD_CATALOG['lor-the-queen-s-castle-mirror-chamber']; // moveCost 1, lore 2
    const mickey = LORCANA_CARD_CATALOG['lor-mickey-mouse-true-friend'];

    addReadyInk(state, 'p1', 1);
    injectCard(state, 'p1', 'loc-castle', castle, 'play');
    injectCard(state, 'p1', 'char-mickey', mickey, 'play');

    const moveRes = applyLorcanaAction(state, 'p1', {
      type: 'move_to_location',
      characterId: 'char-mickey',
      locationId: 'loc-castle',
    });
    expect(moveRes.ok).toBe(true);
    state = moveRes.state;
    expect(state.cards['char-mickey'].locationId).toBe('loc-castle');
    expect(
      state.players.p1.zones.inkwell.filter((id) => !state.cards[id].exerted),
    ).toHaveLength(0);

    // Passive Lore in Set step triggers victory at 20 Lore
    state.players.p1.lore = 18;
    state = applyLorcanaAction(state, 'p1', { type: 'pass_turn' }).state; // p2 turn
    state = applyLorcanaAction(state, 'p2', { type: 'pass_turn' }).state; // back to p1 -> Set step
    expect(state.players.p1.lore).toBe(20);
    expect(state.winnerId).toBe('p1');

    // Detach character when Location is banished
    let s2 = setup2P();
    addReadyInk(s2, 'p1', 2);
    injectCard(s2, 'p1', 'loc-2', castle, 'play');
    injectCard(s2, 'p1', 'c-2', mickey, 'play', { locationId: 'loc-2' });
    const maui = LORCANA_CARD_CATALOG['lor-maui-hero-to-all']; // 6/5
    s2.activePlayerId = 'p2';
    injectCard(s2, 'p2', 'maui-2', maui, 'play');
    injectCard(s2, 'p2', 'maui-3', maui, 'play');
    s2 = applyLorcanaAction(s2, 'p2', { type: 'challenge', attackerId: 'maui-2', targetId: 'loc-2' }).state;
    s2 = applyLorcanaAction(s2, 'p2', { type: 'challenge', attackerId: 'maui-3', targetId: 'loc-2' }).state;
    expect(s2.cards['loc-2'].zone).toBe('discard');
    expect(s2.cards['c-2'].locationId).toBeNull();
  });
});

describe('Disney Lorcana Phase 3 — Ward, Support & Reckless', () => {
  it('enforces Ward against opponent Actions/abilities while allowing Challenge', () => {
    let state = setup2P();
    const queen = LORCANA_CARD_CATALOG['lor-kuzco-temperamental-emperor']; // Ward
    const dragonFire = LORCANA_CARD_CATALOG['lor-dragon-fire']; // banish_character
    const motherKnows = LORCANA_CARD_CATALOG['lor-mother-knows-best']; // return_to_hand

    addReadyInk(state, 'p1', 10);
    injectCard(state, 'p2', 'opp-ward', queen, 'play', { exerted: true });
    injectCard(state, 'p1', 'spell-df', dragonFire, 'hand');
    injectCard(state, 'p1', 'spell-mkb', motherKnows, 'hand');

    expect(
      applyLorcanaAction(state, 'p1', {
        type: 'play_card',
        cardInstanceId: 'spell-df',
        targetInstanceId: 'opp-ward',
      }).ok,
    ).toBe(false);

    expect(
      applyLorcanaAction(state, 'p1', {
        type: 'play_card',
        cardInstanceId: 'spell-mkb',
        targetInstanceId: 'opp-ward',
      }).ok,
    ).toBe(false);

    // Challenge still works against exerted Ward character!
    const maui = LORCANA_CARD_CATALOG['lor-maui-hero-to-all'];
    injectCard(state, 'p1', 'att-maui', maui, 'play');
    const chRes = applyLorcanaAction(state, 'p1', {
      type: 'challenge',
      attackerId: 'att-maui',
      targetId: 'opp-ward',
    });
    expect(chRes.ok).toBe(true);
    expect(chRes.state.cards['opp-ward'].zone).toBe('discard');
  });

  it('applies Support bonus on Quest and clears tempStrengthBonus next turn', () => {
    let state = setup2P();
    // No starter has Support after the card-data audit; use a synthetic one.
    const mickey: LorcanaCardDefinition = {
      ...LORCANA_CARD_CATALOG['lor-mickey-mouse-true-friend'],
      id: 'lor-test-support',
      keywords: ['support'],
    }; // 3/3 Support
    const minnie = LORCANA_CARD_CATALOG['lor-minnie-mouse-always-classy']; // 1/3
    const goofy = LORCANA_CARD_CATALOG['lor-goofy-musketeer']; // 3/6

    injectCard(state, 'p1', 'sup-mickey', mickey, 'play');
    injectCard(state, 'p1', 'ally-minnie', minnie, 'play');
    injectCard(state, 'p2', 'opp-goofy', goofy, 'play', { exerted: true });

    const qRes = applyLorcanaAction(state, 'p1', {
      type: 'quest',
      cardInstanceId: 'sup-mickey',
      supportTargetId: 'ally-minnie',
    });
    expect(qRes.ok).toBe(true);
    state = qRes.state;
    expect(state.cards['ally-minnie'].tempStrengthBonus).toBe(3);

    // Boosted Minnie (1 + 3 = 4 dmg) deals 4 damage to Goofy
    state = applyLorcanaAction(state, 'p1', {
      type: 'challenge',
      attackerId: 'ally-minnie',
      targetId: 'opp-goofy',
    }).state;
    expect(state.cards['opp-goofy'].damageMarked).toBe(4);

    // Bonus clears on turn advance
    state = applyLorcanaAction(state, 'p1', { type: 'pass_turn' }).state;
    expect(state.cards['ally-minnie'].tempStrengthBonus ?? 0).toBe(0);
  });

  it('prevents Reckless from questing or passing turn while a legal Challenge exists', () => {
    let state = setup2P();
    const gaston = LORCANA_CARD_CATALOG['lor-gaston-arrogant-hunter']; // 4/2 Reckless
    const mickey = LORCANA_CARD_CATALOG['lor-mickey-mouse-true-friend'];

    injectCard(state, 'p1', 'r-gaston', gaston, 'play');
    // Cannot quest
    expect(
      applyLorcanaAction(state, 'p1', { type: 'quest', cardInstanceId: 'r-gaston' }).ok,
    ).toBe(false);

    // No legal targets -> can pass turn
    expect(applyLorcanaAction(state, 'p1', { type: 'pass_turn' }).ok).toBe(true);

    // With an exerted opponent target -> blocked from passing turn until challenging
    injectCard(state, 'p2', 't-mickey', mickey, 'play', { exerted: true });
    expect(applyLorcanaAction(state, 'p1', { type: 'pass_turn' }).ok).toBe(false);

    state = applyLorcanaAction(state, 'p1', {
      type: 'challenge',
      attackerId: 'r-gaston',
      targetId: 't-mickey',
    }).state;
    expect(applyLorcanaAction(state, 'p1', { type: 'pass_turn' }).ok).toBe(true);
  });
});

describe('Disney Lorcana Phase 3 — Structured Effects & Golden Rule', () => {
  it('handles deal_damage with Resist, banish_character triggering on_banish, ramp_ink & private look_top', () => {
    let state = setup2P();
    const beast = LORCANA_CARD_CATALOG['lor-cinderella-stouthearted']; // Resist +2
    const smash = LORCANA_CARD_CATALOG['lor-smash']; // on_play deal_damage 3
    const dragonFire = LORCANA_CARD_CATALOG['lor-dragon-fire']; // on_play banish_character
    const broom = LORCANA_CARD_CATALOG['lor-magic-broom-bucket-brigade']; // no auto effect
    const lantern = LORCANA_CARD_CATALOG['lor-one-jump-ahead']; // on_play ramp_ink
    const beOurGuest = LORCANA_CARD_CATALOG['lor-be-our-guest']; // on_play look_top 4

    addReadyInk(state, 'p1', 12);
    injectCard(state, 'p2', 'opp-beast', beast, 'play');
    injectCard(state, 'p1', 'my-beast', smash, 'hand');

    // Smash deals 3 damage reduced by Resist +2 => 1 damage marked
    state = applyLorcanaAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'my-beast',
      targetInstanceId: 'opp-beast',
    }).state;
    expect(state.cards['opp-beast'].damageMarked).toBe(1);

    // Banishing Magic Broom does NOT draw (its real effect is shuffle-discard)
    injectCard(state, 'p2', 'opp-broom', broom, 'play');
    const p2HandBefore = state.players.p2.zones.hand.length;
    injectCard(state, 'p1', 'df', dragonFire, 'hand');
    state = applyLorcanaAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'df',
      targetInstanceId: 'opp-broom',
    }).state;
    expect(state.cards['opp-broom'].zone).toBe('discard');
    expect(state.players.p2.zones.hand.length).toBe(p2HandBefore);

    // One Jump Ahead ramp_ink moves top deck card into Inkwell exerted
    injectCard(state, 'p1', 'my-lantern', lantern, 'hand');
    const inkBefore = state.players.p1.zones.inkwell.length;
    const deckBefore = state.players.p1.zones.deck.length;
    state = applyLorcanaAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'my-lantern',
    }).state;
    expect(state.players.p1.zones.inkwell.length).toBe(inkBefore + 1);
    expect(state.players.p1.zones.deck.length).toBe(deckBefore - 1);
    const addedInkId = state.players.p1.zones.inkwell[state.players.p1.zones.inkwell.length - 1];
    expect(state.cards[addedInkId].exerted).toBe(true);

    // Private look_top: owner sees cards, opponent gets null & card IDs stay hidden
    injectCard(state, 'p1', 'bog', beOurGuest, 'hand');
    state = applyLorcanaAction(state, 'p1', { type: 'play_card', cardInstanceId: 'bog' }).state;
    expect(state.pendingLookTop).not.toBeNull();
    const lookedIds = state.pendingLookTop!.cardIds;
    expect(lookedIds).toHaveLength(4);

    const p1View = sanitizeLorcanaStateForPlayer(state, 'p1');
    const p2View = sanitizeLorcanaStateForPlayer(state, 'p2');
    expect(p1View.pendingLookTop?.cardIds).toEqual(lookedIds);
    expect(p2View.pendingLookTop).toBeNull();
    for (const cid of lookedIds) {
      expect(p1View.cards[cid]).toBeDefined();
      expect(p2View.cards[cid]).toBeUndefined();
    }

    // Resolve look_top -> 1 to hand, 3 to bottom of deck
    const p1HandBefore = state.players.p1.zones.hand.length;
    const p1DeckBefore = state.players.p1.zones.deck.length;
    state = applyLorcanaAction(state, 'p1', {
      type: 'resolve_look_top',
      chosenCardId: lookedIds[0],
      destination: 'hand',
    }).state;
    expect(state.pendingLookTop).toBeNull();
    expect(state.players.p1.zones.hand.length).toBe(p1HandBefore + 1);
    expect(state.players.p1.zones.deck.length).toBe(p1DeckBefore + 3);
  });

  it('Golden Rule: does NOT auto-execute unmapped card text', () => {
    let state = setup2P();
    const unmapped: LorcanaCardDefinition = {
      id: 'lor-unmapped-card',
      name: 'Mystery Scroll',
      fullName: 'Mystery Scroll',
      ink: 'Sapphire',
      inkable: true,
      cost: 1,
      type: 'Action',
      classifications: ['Action'],
      keywords: [],
      text: 'Draw 3 cards. Gain 10 lore. Banish all characters.',
    };
    addReadyInk(state, 'p1', 1);
    injectCard(state, 'p1', 'myst', unmapped, 'hand');
    const handBefore = state.players.p1.zones.hand.length;
    const loreBefore = state.players.p1.lore;

    const res = applyLorcanaAction(state, 'p1', { type: 'play_card', cardInstanceId: 'myst' });
    expect(res.ok).toBe(true);
    expect(res.state.players.p1.zones.hand.length).toBe(handBefore - 1);
    expect(res.state.players.p1.lore).toBe(loreBefore);
  });
});

describe('Disney Lorcana Phase 3 — Upgraded Bot AI', () => {
  it('prioritizes immediate lethal Lore victory over playing cards', () => {
    const state = setup2P({ botP1: true });
    const mickey = LORCANA_CARD_CATALOG['lor-mickey-mouse-true-friend']; // 2 Lore
    const lilo = LORCANA_CARD_CATALOG['lor-lilo-making-a-wish']; // 2 Lore

    addReadyInk(state, 'p1', 5);
    injectCard(state, 'p1', 'b-mickey', mickey, 'play', { drying: false });
    injectCard(state, 'p1', 'b-lilo', lilo, 'play', { drying: false });
    state.players.p1.lore = 17; // 17 + 4 = 21 >= 20!

    const action = decideNextLorcanaBotAction(state, 'p1');
    expect(action?.type).toBe('quest');
  });

  it('sings Songs for free when an eligible singer is available and avoids Ward targets', () => {
    const state = setup2P({ botP1: true });
    const friends = LORCANA_CARD_CATALOG['lor-friends-on-the-other-side']; // Song cost 3
    const cinderella = LORCANA_CARD_CATALOG['lor-cinderella-gentle-and-kind']; // Singer 5
    const dragonFire = LORCANA_CARD_CATALOG['lor-dragon-fire'];
    const wardQueen = LORCANA_CARD_CATALOG['lor-kuzco-temperamental-emperor']; // Ward
    const mickey = LORCANA_CARD_CATALOG['lor-mickey-mouse-true-friend'];

    state.players.p1.zones.hand = []; // isolate decision
    injectCard(state, 'p1', 'b-friends', friends, 'hand');
    injectCard(state, 'p1', 'b-cind', cinderella, 'play', { drying: false });

    const singAction = decideNextLorcanaBotAction(state, 'p1');
    expect(singAction).toEqual({
      type: 'play_card',
      cardInstanceId: 'b-friends',
      singerInstanceId: 'b-cind',
      targetInstanceId: undefined,
    });

    // Ward avoidance with Dragon Fire
    state.players.p1.zones.hand = [];
    addReadyInk(state, 'p1', 5);
    injectCard(state, 'p1', 'b-df', dragonFire, 'hand');
    injectCard(state, 'p2', 'opp-ward', wardQueen, 'play');
    injectCard(state, 'p2', 'opp-open', mickey, 'play');
    const step = executeSafeLorcanaBotStep(state, 'p1', 2000);
    expect(step.state.cards['opp-ward'].zone).toBe('play');
    expect(step.state.cards['opp-open'].zone).toBe('discard');
  });

  it('supports Sapphire/Steel starter, Giant Fairy Shift, and bot match', () => {
    let state = createInitialLorcanaState({
      seats: [
        { playerId: 'b1', name: 'Bot Sapphire', isBot: true, isHost: true, ready: true, connected: true },
        { playerId: 'b2', name: 'Bot Amber', isBot: true, isHost: false, ready: true, connected: true },
      ],
      decksByPlayerId: {
        b1: LORCANA_STARTER_DECKS[2], // Sapphire / Steel
        b2: LORCANA_STARTER_DECKS[0], // Amber / Amethyst
      },
      mode: 'bots',
      rng: () => 0.37,
      now: 1000,
    });

    // Gramma Tala banished: self-inkwell effect is not automated (inert)
    const gramma = LORCANA_CARD_CATALOG['lor-gramma-tala-storyteller'];
    const dragonFire = LORCANA_CARD_CATALOG['lor-dragon-fire'];
    injectCard(state, 'b1', 'gt-1', gramma, 'play');
    addReadyInk(state, 'b2', 5);
    injectCard(state, 'b2', 'df-1', dragonFire, 'hand');
    state.activePlayerId = 'b2';
    const inkBefore = state.players.b1.zones.inkwell.length;
    state = applyLorcanaAction(state, 'b2', {
      type: 'play_card',
      cardInstanceId: 'df-1',
      targetInstanceId: 'gt-1',
    }).state;
    expect(state.cards['gt-1'].zone).toBe('discard');
    expect(state.players.b1.zones.inkwell.length).toBe(inkBefore);

    // Tinker Bell - Giant Fairy shifts onto Tiny Tactician for 4 Ink (1 dmg to
    // each opposing character is not automated)
    const tinyTink = LORCANA_CARD_CATALOG['lor-tinker-bell-tiny-tactician'];
    const giantTink = LORCANA_CARD_CATALOG['lor-tinker-bell-giant-fairy'];
    const goofy = LORCANA_CARD_CATALOG['lor-goofy-musketeer'];
    state.activePlayerId = 'b1';
    addReadyInk(state, 'b1', 4);
    injectCard(state, 'b1', 't-tiny', tinyTink, 'play');
    injectCard(state, 'b1', 't-giant', giantTink, 'hand');
    injectCard(state, 'b2', 'opp-goofy', goofy, 'play');
    const shiftRes = applyLorcanaAction(state, 'b1', {
      type: 'shift_card',
      cardInstanceId: 't-giant',
      shiftTargetId: 't-tiny',
      targetInstanceId: 'opp-goofy',
    });
    expect(shiftRes.ok).toBe(true);
    expect(shiftRes.state.cards['opp-goofy'].damageMarked).toBe(0);

    // Safe multi-turn bot simulation between Sapphire/Steel and Amber/Amethyst
    let sim = shiftRes.state;
    let steps = 0;
    while (steps < 120 && sim.turnNumber <= 10 && !sim.winnerId) {
      const botId = sim.pendingLookTop?.playerId ?? sim.activePlayerId;
      sim = executeSafeLorcanaBotStep(sim, botId, 2000 + steps * 200).state;
      steps += 1;
    }
    expect(sim.turnNumber).toBeGreaterThanOrEqual(4);
  });
});
