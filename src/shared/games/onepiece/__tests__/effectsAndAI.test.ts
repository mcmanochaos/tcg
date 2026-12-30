import { describe, expect, it } from 'vitest';
import { decideNextOpBotAction, executeSafeOpBotStep, needsOpBotStep } from '../botAI.ts';
import { getCardAbilitiesForTiming } from '../effects.ts';
import { applyOpAction, createInitialOpState, sanitizeOpStateForPlayer } from '../engine.ts';
import { getEffectivePower } from '../rules.ts';
import { OP_STARTER_DECKS } from '../starterDecks.ts';
import type { OpCardDefinition, OpGameState } from '../types.ts';

function setupMatch(p2Bot = false): OpGameState {
  let state = createInitialOpState({
    seats: [
      { playerId: 'p1', name: 'Luffy', isBot: false, isHost: true, ready: true, connected: true },
      { playerId: 'p2', name: 'Kid', isBot: p2Bot, isHost: false, ready: true, connected: true },
    ],
    decksByPlayerId: { p1: OP_STARTER_DECKS[0], p2: OP_STARTER_DECKS[1] },
    mode: p2Bot ? 'bots' : 'multiplayer',
    now: 1000,
    rng: () => 0.35,
  });
  state = applyOpAction(state, 'p1', { type: 'keep_hand' }).state;
  if (!p2Bot) state = applyOpAction(state, 'p2', { type: 'keep_hand' }).state;
  return state;
}

function injectOpCard(
  state: OpGameState,
  ownerId: string,
  instanceId: string,
  def: OpCardDefinition,
  zone: 'hand' | 'characters' | 'stage' | 'deck' | 'life',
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
    activatedThisTurn: [],
  };
  state.players[ownerId].zones[zone].push(instanceId);
}

describe('One Piece Phase 3 — Structured Effects, Private Search & Smart Bot AI', () => {
  it('applies explicit on_play effects (debuff, ko_by_power, ko_by_cost, rest, set_active) and triggers on_ko', () => {
    let state = setupMatch();
    state.players.p1.activeDon = 10;

    // 1. Otama (-2000 power on_play)
    const franky = OP_STARTER_DECKS[0].definitions['ST01-010']; // 6000
    const otama = OP_STARTER_DECKS[0].definitions['OP01-006'];
    injectOpCard(state, 'p2', 'opp-franky', franky, 'characters', 1);
    injectOpCard(state, 'p1', 'p1-otama', otama, 'hand');
    state = applyOpAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'p1-otama',
      targetInstanceId: 'opp-franky',
    }).state;
    expect(getEffectivePower(state, state.cards['opp-franky'], franky)).toBe(4000);

    // 2. Jet Pistol (ko_by_power <= 6000) fires on_ko trigger on K.O.'d character!
    const onKoDef: OpCardDefinition = {
      code: 'TEST-KO',
      name: 'Test Martyr',
      category: 'character',
      colors: ['Green'],
      cost: 2,
      power: 3000,
      traits: ['Test'],
      keywords: [],
      effectText: '[On K.O.] Draw 1 card.',
      abilities: [
        {
          id: 'test-on-ko-draw',
          timing: 'on_ko',
          effects: [{ type: 'draw', count: 1 }],
        },
      ],
    };
    injectOpCard(state, 'p2', 'opp-martyr', onKoDef, 'characters', 1);
    const p2HandBefore = state.players.p2.zones.hand.length;
    const jetPistol = OP_STARTER_DECKS[0].definitions['ST01-015'];
    injectOpCard(state, 'p1', 'p1-pistol', jetPistol, 'hand');
    state = applyOpAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'p1-pistol',
      targetInstanceId: 'opp-martyr',
    }).state;
    expect(state.cards['opp-martyr'].zone).toBe('trash');
    expect(state.players.p2.zones.hand.length).toBe(p2HandBefore + 1);

    // 3. ko_by_cost
    const koByCostDef: OpCardDefinition = {
      code: 'TEST-COST-KO',
      name: 'Cost Sniper',
      category: 'event',
      colors: ['Black'],
      cost: 2,
      power: 0,
      traits: ['Navy'],
      keywords: [],
      effectText: 'K.O. cost <= 4.',
      abilities: [
        {
          id: 'cost-ko-4',
          timing: 'on_play',
          effects: [{ type: 'ko_by_cost', maxCost: 4, requiresTarget: true }],
        },
      ],
    };
    injectOpCard(state, 'p1', 'p1-cost-ko', koByCostDef, 'hand');
    state = applyOpAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'p1-cost-ko',
      targetInstanceId: 'opp-franky',
    }).state;
    expect(state.cards['opp-franky'].zone).toBe('trash');

    // 4. Izo rest_character + Law set_active
    const bege = OP_STARTER_DECKS[1].definitions['ST02-004'];
    const izo = OP_STARTER_DECKS[1].definitions['OP01-033'];
    injectOpCard(state, 'p2', 'opp-bege', bege, 'characters', 1);
    injectOpCard(state, 'p1', 'p1-izo', izo, 'hand');
    state = applyOpAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'p1-izo',
      targetInstanceId: 'opp-bege',
    }).state;
    expect(state.cards['opp-bege'].rested).toBe(true);

    state.players.p1.activeDon = 5;
    state.cards['p1-izo'].rested = true;
    const law = OP_STARTER_DECKS[1].definitions['ST02-009'];
    injectOpCard(state, 'p1', 'p1-law', law, 'hand');
    const lawRes = applyOpAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'p1-law',
      targetInstanceId: 'p1-izo',
    });
    expect(lawRes.ok).toBe(true);
    state = lawRes.state;
    expect(state.cards['p1-izo'].rested).toBe(false);
  });

  it('triggers when_attacking only when minAttachedDon is satisfied', () => {
    let state = setupMatch();
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    state = applyOpAction(state, 'p2', { type: 'pass_turn' }).state;
    const p2LeaderId = state.players.p2.zones.leader[0];

    const usopp = OP_STARTER_DECKS[0].definitions['ST01-002']; // [DON!! x2] When Attacking: Draw 1
    injectOpCard(state, 'p1', 'usopp-1', usopp, 'characters', 1);

    // Without 2 DON!! -> does NOT draw
    const hand0 = state.players.p1.zones.hand.length;
    state = applyOpAction(state, 'p1', {
      type: 'declare_attack',
      attackerInstanceId: 'usopp-1',
      targetInstanceId: p2LeaderId,
    }).state;
    state = applyOpAction(state, 'p2', { type: 'pass_counter' }).state;
    expect(state.players.p1.zones.hand.length).toBe(hand0);

    // Next turn with 2 DON!! attached -> draws 1!
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    state = applyOpAction(state, 'p2', { type: 'pass_turn' }).state;
    state.players.p1.activeDon = 4;
    state = applyOpAction(state, 'p1', { type: 'attach_don', targetInstanceId: 'usopp-1', count: 2 }).state;
    const hand1 = state.players.p1.zones.hand.length;
    state = applyOpAction(state, 'p1', {
      type: 'declare_attack',
      attackerInstanceId: 'usopp-1',
      targetInstanceId: p2LeaderId,
    }).state;
    expect(state.players.p1.zones.hand.length).toBe(hand1 + 1);
  });

  it('enforces activate_main oncePerTurn and resets on Refresh', () => {
    let state = setupMatch();
    state.players.p1.activeDon = 1;
    state.players.p1.restedDon = 2;
    const p1LeaderId = state.players.p1.zones.leader[0];

    // 1st activation succeeds
    const first = applyOpAction(state, 'p1', {
      type: 'activate_effect',
      cardInstanceId: p1LeaderId,
      targetInstanceId: p1LeaderId,
    });
    expect(first.ok).toBe(true);
    state = first.state;
    expect(state.cards[p1LeaderId].attachedDon).toBe(1);

    // 2nd activation same turn rejected
    const second = applyOpAction(state, 'p1', {
      type: 'activate_effect',
      cardInstanceId: p1LeaderId,
      targetInstanceId: p1LeaderId,
    });
    expect(second.ok).toBe(false);
    expect(second.error).toContain('Já ativado');

    // After turn cycle Refresh resets oncePerTurn
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    state = applyOpAction(state, 'p2', { type: 'pass_turn' }).state;
    state.players.p1.restedDon = 1;
    const third = applyOpAction(state, 'p1', {
      type: 'activate_effect',
      cardInstanceId: p1LeaderId,
      targetInstanceId: p1LeaderId,
    });
    expect(third.ok).toBe(true);
  });

  it('keeps search_top strictly private, rejects ineligible picks, and puts rest on bottom of deck', () => {
    let state = setupMatch();
    state.players.p1.activeDon = 5;
    state.players.p1.zones.deck = [];

    const zoro = OP_STARTER_DECKS[0].definitions['ST01-011']; // Brook, Straw Hat Crew
    const karoo = OP_STARTER_DECKS[0].definitions['ST01-003']; // Alabasta (not Straw Hat)
    const namiSearch: OpCardDefinition = {
      code: 'OP01-016',
      name: 'Nami',
      category: 'character',
      colors: ['Red'],
      cost: 1,
      power: 2000,
      counter: 1000,
      traits: ['Straw Hat Crew'],
      keywords: [],
      effectText: '[On Play] Look at top 5; add 1 Straw Hat Crew.',
    };

    // Push 5 cards (last pushed = top)
    injectOpCard(state, 'p1', 'd-1', karoo, 'deck');
    injectOpCard(state, 'p1', 'd-2', karoo, 'deck');
    injectOpCard(state, 'p1', 'd-3', zoro, 'deck');
    injectOpCard(state, 'p1', 'd-4', karoo, 'deck');
    injectOpCard(state, 'p1', 'd-5', karoo, 'deck');
    injectOpCard(state, 'p1', 'p1-nami-search', namiSearch, 'hand');

    state = applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: 'p1-nami-search' }).state;
    expect(state.pendingSearch).not.toBeNull();
    expect(state.pendingSearch?.eligibleCardIds).toEqual(['d-3']);

    // Privacy: owner sees pendingSearch and cardIds; opponent sees null!
    const p1View = sanitizeOpStateForPlayer(state, 'p1');
    const p2View = sanitizeOpStateForPlayer(state, 'p2');
    expect(p1View.pendingSearch?.cardIds).toHaveLength(5);
    expect(p1View.cards['d-3']).toBeDefined();
    expect(p2View.pendingSearch).toBeNull();
    expect(p2View.cards['d-3']).toBeUndefined();

    // Picking ineligible card rejected
    const bad = applyOpAction(state, 'p1', { type: 'resolve_search', chosenCardInstanceId: 'd-1' });
    expect(bad.ok).toBe(false);

    // Picking eligible card moves it to hand, puts rest at bottom of deck
    const good = applyOpAction(state, 'p1', { type: 'resolve_search', chosenCardInstanceId: 'd-3' });
    expect(good.ok).toBe(true);
    state = good.state;
    expect(state.pendingSearch).toBeNull();
    expect(state.cards['d-3'].zone).toBe('hand');
    expect(state.players.p1.zones.deck).toHaveLength(4);
    expect(state.players.p1.zones.deck).not.toContain('d-3');
  });

  it('supports don_minus (Purple) and life_manipulate (Yellow) cleanly', () => {
    let state = setupMatch();
    state.players.p1.activeDon = 3;
    state.players.p1.restedDon = 2;
    state.players.p1.donDeckCount = 5;

    const purpleDef: OpCardDefinition = {
      code: 'TEST-PURP',
      name: 'Purple Kaido',
      category: 'event',
      colors: ['Purple'],
      cost: 1,
      power: 0,
      traits: ['Animal Kingdom Pirates'],
      keywords: [],
      effectText: 'DON!! -2: Draw 1.',
      abilities: [
        {
          id: 'purple-minus',
          timing: 'on_play',
          effects: [{ type: 'don_minus', count: 2 }, { type: 'draw', count: 1 }],
        },
      ],
    };
    injectOpCard(state, 'p1', 'purp-card', purpleDef, 'hand');
    const handBefore = state.players.p1.zones.hand.length;
    state = applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: 'purp-card' }).state;
    expect(state.players.p1.donDeckCount).toBe(7);
    expect(state.players.p1.zones.hand.length).toBe(handBefore); // -1 played +1 drawn

    // life_manipulate: deck_top_to_life -> top_to_hand -> top_to_trash
    const lifeBefore = state.players.p1.zones.life.length;
    const yellowHeal: OpCardDefinition = {
      code: 'TEST-YEL',
      name: 'Yellow Heal',
      category: 'event',
      colors: ['Yellow'],
      cost: 0,
      power: 0,
      traits: ['Big Mom Pirates'],
      keywords: [],
      effectText: 'Add top of deck to Life.',
      abilities: [
        {
          id: 'yel-add-life',
          timing: 'on_play',
          effects: [{ type: 'life_manipulate', mode: 'deck_top_to_life', targetPlayer: 'self' }],
        },
      ],
    };
    injectOpCard(state, 'p1', 'yel-heal', yellowHeal, 'hand');
    state = applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: 'yel-heal' }).state;
    expect(state.players.p1.zones.life.length).toBe(lifeBefore + 1);

    const oppLifeBefore = state.players.p2.zones.life.length;
    const yellowBurn: OpCardDefinition = {
      code: 'TEST-YEL-BURN',
      name: 'Yellow Trash Life',
      category: 'event',
      colors: ['Yellow'],
      cost: 0,
      power: 0,
      traits: ['Big Mom Pirates'],
      keywords: [],
      effectText: 'Trash top of opponent Life.',
      abilities: [
        {
          id: 'yel-burn',
          timing: 'on_play',
          effects: [{ type: 'life_manipulate', mode: 'top_to_trash', targetPlayer: 'opponent' }],
        },
      ],
    };
    injectOpCard(state, 'p1', 'yel-burn', yellowBurn, 'hand');
    state = applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: 'yel-burn' }).state;
    expect(state.players.p2.zones.life.length).toBe(oppLifeBefore - 1);
    expect(state.players.p2.zones.trash.length).toBeGreaterThanOrEqual(1);
  });

  it('never executes regex-guessed effects for unmapped cards mentioning K.O. or draw', () => {
    const unmapped: OpCardDefinition = {
      code: 'UNMAPPED-001',
      name: 'Text Only Pirate',
      category: 'character',
      colors: ['Red'],
      cost: 1,
      power: 2000,
      traits: ['Unknown'],
      keywords: [],
      effectText: '[On Play] K.O. all opponent Characters and draw 5 cards.',
    };
    expect(getCardAbilitiesForTiming(unmapped, 'on_play')).toEqual([]);

    let state = setupMatch();
    state.players.p1.activeDon = 5;
    injectOpCard(state, 'p2', 'safe-opp', OP_STARTER_DECKS[1].definitions['ST02-004'], 'characters', 1);
    injectOpCard(state, 'p1', 'unm-1', unmapped, 'hand');
    const handBefore = state.players.p1.zones.hand.length;
    state = applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: 'unm-1' }).state;
    expect(state.cards['safe-opp'].zone).toBe('characters');
    expect(state.players.p1.zones.hand.length).toBe(handBefore - 1);
  });

  it('makes smart bot Counter decisions (passes unbeatable attack, defends lethal) and resolves search/activate_main', () => {
    let state = setupMatch(true);
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    state = applyOpAction(state, 'p2', { type: 'pass_turn' }).state;

    const p1LeaderId = state.players.p1.zones.leader[0];
    const p2LeaderId = state.players.p2.zones.leader[0];

    // Give bot only a +1000 counter while p1 attacks with 10000 power (needs +6000 -> impossible!)
    state.players.p2.zones.hand = [];
    state.players.p2.zones.characters = [];
    state.players.p2.activeDon = 0;
    injectOpCard(state, 'p2', 'bot-1k', OP_STARTER_DECKS[1].definitions['ST02-002'], 'hand');
    state.players.p1.activeDon = 5;
    state = applyOpAction(state, 'p1', { type: 'attach_don', targetInstanceId: p1LeaderId, count: 5 }).state;
    state = applyOpAction(state, 'p1', {
      type: 'declare_attack',
      attackerInstanceId: p1LeaderId,
      targetInstanceId: p2LeaderId,
    }).state;

    const passDecision = decideNextOpBotAction(state, 'p2');
    expect(passDecision?.type).toBe('pass_counter');

    // Now test bot defending lethal at 0 Life with a +2000 counter against 6000 attack (needs +2000)
    state.players.p2.zones.life = [];
    state.players.p2.zones.hand = [];
    injectOpCard(state, 'p2', 'bot-2k', OP_STARTER_DECKS[1].definitions['ST02-008'], 'hand'); // Apoo, Counter +2000
    state.cards[p1LeaderId].attachedDon = 1; // 6000 power vs 5000 leader
    const defendDecision = decideNextOpBotAction(state, 'p2');
    expect(defendDecision).toEqual({ type: 'use_counter', cardInstanceId: 'bot-2k' });

    // Bot resolves pending search_top safely
    state.pendingBattle = null;
    injectOpCard(state, 'p2', 'search-a', OP_STARTER_DECKS[1].definitions['ST02-007'], 'deck');
    state.pendingSearch = {
      playerId: 'p2',
      sourceCardName: 'Bonney',
      cardIds: ['search-a'],
      eligibleCardIds: ['search-a'],
      filterLabel: 'Supernovas',
    };
    expect(needsOpBotStep(state)).toEqual({ shouldAct: true, botId: 'p2' });
    const step = executeSafeOpBotStep(state, 'p2');
    expect(step.state.pendingSearch).toBeNull();
    expect(step.state.cards['search-a'].zone).toBe('hand');
  });

  it('executes signature structured effects across Blue, Purple, Black, and Yellow starter decks', () => {
    const blueDeck = OP_STARTER_DECKS.find((d) => d.id === 'op-starter-crocodile')!;
    const purpleDeck = OP_STARTER_DECKS.find((d) => d.id === 'op-starter-kaido')!;
    const blackDeck = OP_STARTER_DECKS.find((d) => d.id === 'op-starter-sakazuki')!;
    const yellowDeck = OP_STARTER_DECKS.find((d) => d.id === 'op-starter-linlin')!;

    let state = setupMatch();
    state.players.p1.activeDon = 10;
    state.players.p1.donDeckCount = 0;

    // Blue: ST03-010 Bartholomew Kuma -> search_top 5 for Seven Warlords
    const mihawk = blueDeck.definitions['ST03-005'];
    injectOpCard(state, 'p1', 'blue-top-mihawk', mihawk, 'deck');
    injectOpCard(state, 'p1', 'p1-kuma', blueDeck.definitions['ST03-010'], 'hand');
    state = applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: 'p1-kuma' }).state;
    expect(state.pendingSearch?.playerId).toBe('p1');
    expect(state.pendingSearch?.eligibleCardIds).toContain('blue-top-mihawk');
    state = applyOpAction(state, 'p1', { type: 'resolve_search', chosenCardInstanceId: 'blue-top-mihawk' }).state;
    expect(state.cards['blue-top-mihawk'].zone).toBe('hand');
    expect(state.pendingSearch).toBeNull();

    // Purple: ST04-004 King -> DON!! -1 + K.O. cost <= 4
    const oppCost4 = purpleDeck.definitions['ST04-012']; // cost 4
    injectOpCard(state, 'p2', 'opp-p-target', oppCost4, 'characters', 1);
    injectOpCard(state, 'p1', 'p1-king', purpleDeck.definitions['ST04-004'], 'hand');
    const donDeckBefore = state.players.p1.donDeckCount;
    state = applyOpAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'p1-king',
      targetInstanceId: 'opp-p-target',
    }).state;
    expect(state.players.p1.donDeckCount).toBe(donDeckBefore + 1);
    expect(state.cards['opp-p-target'].zone).toBe('trash');

    // Black: ST06-008 Hina (-2000 power) + ST06-002 Koby (K.O. cost <= 3)
    state.players.p1.activeDon = 10;
    const oppDebuffTarget = blackDeck.definitions['ST06-011']; // cost 4
    const oppKoTarget = blackDeck.definitions['ST06-003']; // cost 1
    injectOpCard(state, 'p2', 'opp-b-debuff', oppDebuffTarget, 'characters', 1);
    injectOpCard(state, 'p2', 'opp-b-ko', oppKoTarget, 'characters', 1);
    injectOpCard(state, 'p1', 'p1-hina', blackDeck.definitions['ST06-008'], 'hand');
    state = applyOpAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'p1-hina',
      targetInstanceId: 'opp-b-debuff',
    }).state;
    expect(getEffectivePower(state, state.cards['opp-b-debuff'], oppDebuffTarget)).toBe(oppDebuffTarget.power - 2000);

    injectOpCard(state, 'p1', 'p1-koby', blackDeck.definitions['ST06-002'], 'hand');
    state = applyOpAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'p1-koby',
      targetInstanceId: 'opp-b-ko',
    }).state;
    expect(state.cards['opp-b-ko'].zone).toBe('trash');

    // Yellow: ST07-010 Charlotte Linlin -> deck_top_to_life
    state.players.p1.activeDon = 10;
    const lifeBefore = state.players.p1.zones.life.length;
    injectOpCard(state, 'p1', 'p1-linlin', yellowDeck.definitions['ST07-010'], 'hand');
    state = applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: 'p1-linlin' }).state;
    expect(state.players.p1.zones.life.length).toBe(lifeBefore + 1);
  });
});
