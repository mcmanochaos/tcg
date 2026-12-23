import { describe, expect, it } from 'vitest';
import { decideNextBotAction, executeSafeBotStep, MAX_STACK_RESPONSES, needsBotStep } from '../botAI.ts';
import { applyEdhAction, createInitialEdhState, sanitizeStateForPlayer } from '../engine.ts';
import { STARTER_DECKS } from '../starterDecks.ts';
import type { CardDefinition, EdhGameState } from '../types.ts';

function injectCard(
  state: EdhGameState,
  ownerId: string,
  id: string,
  def: CardDefinition,
  zone: 'hand' | 'battlefield' | 'commandZone',
  isCommander = false,
): void {
  state.definitions[def.id] = def;
  state.cards[id] = {
    instanceId: id,
    definitionId: def.id,
    ownerId,
    controllerId: ownerId,
    zone,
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
    revealedTo: zone === 'hand' ? [] : ['*'],
    damageMarked: 0,
  };
  state.players[ownerId].zones[zone].push(id);
}

function makeIslandDef(id: string): CardDefinition {
  return {
    id,
    name: 'Island',
    manaCost: '',
    cmc: 0,
    typeLine: 'Basic Land — Island',
    oracleText: '{T}: Add {U}.',
    colors: [],
    colorIdentity: ['U'],
    keywords: [],
    isLegendary: false,
    isBasicLand: true,
    isLand: true,
    isCreature: false,
    isInstantOrSorcery: false,
    canBeCommander: false,
    layout: 'normal',
    faces: [{ name: 'Island', manaCost: '', typeLine: 'Basic Land — Island', oracleText: '{T}: Add {U}.', colors: [] }],
  };
}

function makeCounterspellDef(id = 'counterspell-test'): CardDefinition {
  return {
    id,
    name: 'Counterspell',
    manaCost: '{U}{U}',
    cmc: 2,
    typeLine: 'Instant',
    oracleText: 'Counter target spell.',
    colors: ['U'],
    colorIdentity: ['U'],
    keywords: [],
    isLegendary: false,
    isBasicLand: false,
    isLand: false,
    isCreature: false,
    isInstantOrSorcery: true,
    canBeCommander: false,
    layout: 'normal',
    faces: [{ name: 'Counterspell', manaCost: '{U}{U}', typeLine: 'Instant', oracleText: 'Counter target spell.', colors: ['U'] }],
    effects: [{ type: 'counter_spell', target: 'spell' }],
  };
}

function setupTwoPlayerGame(p2IsBot = false): EdhGameState {
  return createInitialEdhState({
    seats: [
      { playerId: 'p1', name: 'Alice', isBot: false, isHost: true, ready: true, connected: true },
      { playerId: 'p2', name: 'Bob', isBot: p2IsBot, isHost: false, ready: true, connected: true },
    ],
    decksByPlayerId: {
      p1: STARTER_DECKS[0],
      p2: STARTER_DECKS[3],
    },
    mode: p2IsBot ? 'bots' : 'multiplayer',
    rng: () => 0.35,
    now: 1000,
  });
}

function setupGoldfishGame(): EdhGameState {
  return createInitialEdhState({
    seats: [
      { playerId: 'p1', name: 'Solo', isBot: false, isHost: true, ready: true, connected: true },
    ],
    decksByPlayerId: {
      p1: STARTER_DECKS[0],
    },
    mode: 'goldfish',
    rng: () => 0.35,
    now: 1000,
  });
}

describe('Phase 3A — stack, counterspells, triggers, bot AI & sanitization', () => {
  it('resolves spells in strict LIFO order in Goldfish mode (A then B -> B resolves first)', () => {
    let state = setupGoldfishGame();
    const initialLife = state.players.p1.life;

    const spellA: CardDefinition = {
      id: 'spell-a',
      name: 'Healing Grace A',
      manaCost: '{1}',
      cmc: 1,
      typeLine: 'Instant',
      oracleText: 'Gain 5 life.',
      colors: ['W'],
      colorIdentity: ['W'],
      keywords: [],
      isLegendary: false,
      isBasicLand: false,
      isLand: false,
      isCreature: false,
      isInstantOrSorcery: true,
      canBeCommander: false,
      layout: 'normal',
      faces: [{ name: 'Healing Grace A', manaCost: '{1}', typeLine: 'Instant', oracleText: 'Gain 5 life.', colors: ['W'] }],
      effects: [{ type: 'lifegain', amount: 5 }],
    };

    const spellB: CardDefinition = {
      ...spellA,
      id: 'spell-b',
      name: 'Draw Bolt B',
      oracleText: 'Draw 1 card.',
      effects: [{ type: 'draw', count: 1 }],
    };

    injectCard(state, 'p1', 'a-1', spellA, 'hand');
    injectCard(state, 'p1', 'b-1', spellB, 'hand');
    const handBefore = state.players.p1.zones.hand.length;

    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'a-1', autoPay: false }).state;
    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'b-1', autoPay: false }).state;

    expect(state.stack).toHaveLength(2);
    expect(state.stack[0].sourceName).toBe('Healing Grace A');
    expect(state.stack[1].sourceName).toBe('Draw Bolt B');
    expect(state.players.p1.life).toBe(initialLife);

    // Resolve top (B) first
    state = applyEdhAction(state, 'p1', { type: 'resolve_stack_top' }).state;
    expect(state.stack).toHaveLength(1);
    expect(state.stack[0].sourceName).toBe('Healing Grace A');
    expect(state.players.p1.life).toBe(initialLife);
    // 2 cards left hand to stack, 1 drawn by B
    expect(state.players.p1.zones.hand.length).toBe(handBefore - 2 + 1);
    expect(state.cards['b-1'].zone).toBe('graveyard');

    // Resolve remaining (A)
    state = applyEdhAction(state, 'p1', { type: 'resolve_stack_top' }).state;
    expect(state.stack).toHaveLength(0);
    expect(state.players.p1.life).toBe(initialLife + 5);
    expect(state.cards['a-1'].zone).toBe('graveyard');
  });

  it('counter_spell counters a spell on the stack (graveyard without effect) and returns countered commander to commandZone', () => {
    let state = setupTwoPlayerGame(false);
    // Give p2 two untapped Islands and Counterspell so p2 holds priority
    injectCard(state, 'p2', 'isl-1', makeIslandDef('island-1'), 'battlefield');
    injectCard(state, 'p2', 'isl-2', makeIslandDef('island-2'), 'battlefield');
    injectCard(state, 'p2', 'cs-1', makeCounterspellDef(), 'hand');

    const spellDef: CardDefinition = {
      id: 'big-draw',
      name: 'Opportunity',
      manaCost: '{2}',
      cmc: 2,
      typeLine: 'Sorcery',
      oracleText: 'Draw 4 cards.',
      colors: ['U'],
      colorIdentity: ['U'],
      keywords: [],
      isLegendary: false,
      isBasicLand: false,
      isLand: false,
      isCreature: false,
      isInstantOrSorcery: true,
      canBeCommander: false,
      layout: 'normal',
      faces: [{ name: 'Opportunity', manaCost: '{2}', typeLine: 'Sorcery', oracleText: 'Draw 4 cards.', colors: ['U'] }],
      effects: [{ type: 'draw', count: 4 }],
    };

    injectCard(state, 'p1', 'opp-1', spellDef, 'hand');
    const handAfterInject = state.players.p1.zones.hand.length;

    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'opp-1', autoPay: false }).state;
    expect(state.stack).toHaveLength(1);
    expect(state.priorityPlayerId).toBe('p2');

    const stackSpellId = state.stack[0].id;
    const csRes = applyEdhAction(state, 'p2', {
      type: 'play_card',
      cardInstanceId: 'cs-1',
      targetId: stackSpellId,
      autoPay: true,
    });
    expect(csRes.ok).toBe(true);
    state = csRes.state;

    // Auto-pass resolves Counterspell -> Opportunity is countered to graveyard with 0 cards drawn
    expect(state.stack).toHaveLength(0);
    expect(state.cards['opp-1'].zone).toBe('graveyard');
    expect(state.cards['cs-1'].zone).toBe('graveyard');
    expect(state.players.p1.zones.hand.length).toBe(handAfterInject - 1);

    // Now test countering a commander -> returns to commandZone with optional graveyard choice
    injectCard(state, 'p2', 'isl-3', makeIslandDef('island-3'), 'battlefield');
    injectCard(state, 'p2', 'isl-4', makeIslandDef('island-4'), 'battlefield');
    injectCard(state, 'p2', 'cs-2', makeCounterspellDef('counterspell-test-2'), 'hand');
    const cmdId = state.players.p1.commanderIds[0];

    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: cmdId, autoPay: false }).state;
    expect(state.stack).toHaveLength(1);
    const cmdStackId = state.stack[0].id;

    state = applyEdhAction(state, 'p2', {
      type: 'play_card',
      cardInstanceId: 'cs-2',
      targetId: cmdStackId,
      autoPay: true,
    }).state;

    expect(state.stack).toHaveLength(0);
    expect(state.cards[cmdId].zone).toBe('commandZone');
    expect(state.lastCommanderReturn?.cardInstanceId).toBe(cmdId);
  });

  it('fires etb, dies, and attack triggers ONLY when explicitly mapped on CardDefinition.triggers', () => {
    let state = setupGoldfishGame();

    const mappedCreature: CardDefinition = {
      id: 'mapped-trig',
      name: 'Mapped Trigger Hero',
      manaCost: '{2}',
      cmc: 2,
      typeLine: 'Creature — Human',
      oracleText: 'When this enters, draw 1. When it attacks, gain 2 life. When it dies, create a 1/1 token.',
      power: '2',
      toughness: '2',
      colors: ['W'],
      colorIdentity: ['W'],
      keywords: [],
      isLegendary: false,
      isBasicLand: false,
      isLand: false,
      isCreature: true,
      isInstantOrSorcery: false,
      canBeCommander: false,
      layout: 'normal',
      faces: [{ name: 'Mapped Trigger Hero', manaCost: '{2}', typeLine: 'Creature — Human', oracleText: '', power: '2', toughness: '2', colors: ['W'] }],
      triggers: [
        { timing: 'etb', effects: [{ type: 'draw', count: 1 }] },
        { timing: 'attack', effects: [{ type: 'lifegain', amount: 2 }] },
        {
          timing: 'dies',
          effects: [{ type: 'create_token', count: 1, name: 'Spirit', power: 1, toughness: 1, colors: ['W'] }],
        },
      ],
    };

    const unmappedTextCreature: CardDefinition = {
      id: 'unmapped-text',
      name: 'Unmapped Regex Trap',
      manaCost: '{1}',
      cmc: 1,
      typeLine: 'Creature — Goblin',
      oracleText: 'When this enters the battlefield, create 99 Goblin tokens.',
      power: '1',
      toughness: '1',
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
      faces: [{ name: 'Unmapped Regex Trap', manaCost: '{1}', typeLine: 'Creature — Goblin', oracleText: 'When this enters the battlefield, create 99 Goblin tokens.', power: '1', toughness: '1', colors: ['R'] }],
    };

    // Unmapped creature with "create 99 Goblin tokens" text must NOT trigger anything
    injectCard(state, 'p1', 'trap-1', unmappedTextCreature, 'hand');
    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'trap-1', autoPay: false }).state;
    state = applyEdhAction(state, 'p1', { type: 'resolve_stack_top' }).state;
    expect(state.stack).toHaveLength(0);
    expect(state.players.p1.zones.battlefield).toHaveLength(1);

    // Mapped creature pushes ETB trigger onto stack upon resolution
    injectCard(state, 'p1', 'hero-1', mappedCreature, 'hand');
    const handBefore = state.players.p1.zones.hand.length;
    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'hero-1', autoPay: false }).state;
    state = applyEdhAction(state, 'p1', { type: 'resolve_stack_top' }).state;
    expect(state.cards['hero-1'].zone).toBe('battlefield');
    expect(state.stack).toHaveLength(1);
    expect(state.stack[0].kind).toBe('trigger');
    expect(state.stack[0].triggerTiming).toBe('etb');

    // Resolve ETB trigger -> draws 1 card
    state = applyEdhAction(state, 'p1', { type: 'resolve_stack_top' }).state;
    expect(state.stack).toHaveLength(0);
    expect(state.players.p1.zones.hand.length).toBe(handBefore - 1 + 1);

    // Test dies trigger via destroy_creature spell
    const killSpell: CardDefinition = {
      id: 'kill-hero',
      name: 'Murder Test',
      manaCost: '{1}',
      cmc: 1,
      typeLine: 'Instant',
      oracleText: 'Destroy target creature.',
      colors: ['B'],
      colorIdentity: ['B'],
      keywords: [],
      isLegendary: false,
      isBasicLand: false,
      isLand: false,
      isCreature: false,
      isInstantOrSorcery: true,
      canBeCommander: false,
      layout: 'normal',
      faces: [{ name: 'Murder Test', manaCost: '{1}', typeLine: 'Instant', oracleText: 'Destroy target creature.', colors: ['B'] }],
      effects: [{ type: 'destroy_creature', target: 'any_creature' }],
    };
    injectCard(state, 'p1', 'kill-1', killSpell, 'hand');
    state = applyEdhAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'kill-1',
      targetId: 'hero-1',
      autoPay: false,
    }).state;
    state = applyEdhAction(state, 'p1', { type: 'resolve_stack_top' }).state;
    expect(state.cards['hero-1'].zone).toBe('graveyard');
    expect(state.stack).toHaveLength(1);
    expect(state.stack[0].triggerTiming).toBe('dies');

    // Resolve dies trigger -> spawns 1/1 Spirit token
    state = applyEdhAction(state, 'p1', { type: 'resolve_stack_top' }).state;
    expect(state.stack).toHaveLength(0);
    const spiritTokens = Object.values(state.cards).filter((c) => c.isToken && c.ownerId === 'p1');
    expect(spiritTokens).toHaveLength(1);

    // Test attack trigger using 2-player game
    let g2 = setupTwoPlayerGame(false);
    injectCard(g2, 'p1', 'atk-hero', mappedCreature, 'battlefield');
    g2.phase = 'combat_attackers';
    const lifeBefore = g2.players.p1.life;
    g2 = applyEdhAction(g2, 'p1', {
      type: 'declare_attackers',
      attackers: [{ attackerId: 'atk-hero', defenderPlayerId: 'p2' }],
    }).state;
    // No instant responses -> auto-pass resolves the attack trigger immediately
    expect(g2.players.p1.life).toBe(lifeBefore + 2);
  });

  it('bot passes priority properly on stack and respects anti-loop MAX_STACK_RESPONSES', () => {
    let state = setupTwoPlayerGame(true);
    // Give bot two Islands and Counterspell
    injectCard(state, 'p2', 'isl-1', makeIslandDef('island-1'), 'battlefield');
    injectCard(state, 'p2', 'isl-2', makeIslandDef('island-2'), 'battlefield');
    injectCard(state, 'p2', 'cs-bot', makeCounterspellDef(), 'hand');

    // Put a harmless small spell on the stack -> bot should immediately pass_priority
    const smallSpell: CardDefinition = {
      id: 'small-spell',
      name: 'Minor Opt',
      manaCost: '{U}',
      cmc: 1,
      typeLine: 'Instant',
      oracleText: 'Draw 1 card.',
      colors: ['U'],
      colorIdentity: ['U'],
      keywords: [],
      isLegendary: false,
      isBasicLand: false,
      isLand: false,
      isCreature: false,
      isInstantOrSorcery: true,
      canBeCommander: false,
      layout: 'normal',
      faces: [{ name: 'Minor Opt', manaCost: '{U}', typeLine: 'Instant', oracleText: 'Draw 1 card.', colors: ['U'] }],
      effects: [{ type: 'draw', count: 1 }],
    };
    injectCard(state, 'p1', 'opt-1', smallSpell, 'hand');
    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'opt-1', autoPay: false }).state;

    expect(state.stack).toHaveLength(1);
    expect(needsBotStep(state)).toEqual({ shouldAct: true, botId: 'p2' });
    expect(decideNextBotAction(state, 'p2')).toEqual({ type: 'pass_priority' });

    // Force MAX_STACK_RESPONSES -> executeSafeBotStep forces pass_priority instead of countering
    state.stackResponsesCount = MAX_STACK_RESPONSES;
    const safe = executeSafeBotStep(state, 'p2', 2000);
    expect(safe.forcedAdvance).toBe(true);
    expect(safe.actionTaken).toEqual({ type: 'pass_priority' });
  });

  it('sanitization keeps stack public while keeping opponents hand and library private', () => {
    let state = setupTwoPlayerGame(false);
    injectCard(state, 'p2', 'isl-1', makeIslandDef('island-1'), 'battlefield');
    injectCard(state, 'p2', 'isl-2', makeIslandDef('island-2'), 'battlefield');
    injectCard(state, 'p2', 'cs-secret', makeCounterspellDef(), 'hand');

    const spellDef: CardDefinition = {
      id: 'pub-spell',
      name: 'Public Fireball',
      manaCost: '{2}',
      cmc: 2,
      typeLine: 'Sorcery',
      oracleText: 'Deal 3 damage to each opponent.',
      colors: ['R'],
      colorIdentity: ['R'],
      keywords: [],
      isLegendary: false,
      isBasicLand: false,
      isLand: false,
      isCreature: false,
      isInstantOrSorcery: true,
      canBeCommander: false,
      layout: 'normal',
      faces: [{ name: 'Public Fireball', manaCost: '{2}', typeLine: 'Sorcery', oracleText: 'Deal 3 damage to each opponent.', colors: ['R'] }],
      effects: [{ type: 'damage', amount: 3, target: 'each_opponent' }],
    };
    injectCard(state, 'p1', 'pub-1', spellDef, 'hand');
    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'pub-1', autoPay: false }).state;

    const viewP2 = sanitizeStateForPlayer(state, 'p2');
    const viewP1 = sanitizeStateForPlayer(state, 'p1');

    // Both players see the public stack and its definition
    expect(viewP1.stack).toHaveLength(1);
    expect(viewP2.stack).toHaveLength(1);
    expect(viewP2.stack[0].sourceName).toBe('Public Fireball');
    expect(viewP2.definitions['pub-spell']).toBeDefined();
    expect(viewP2.cards['pub-1']).toBeDefined();

    // Private hands and libraries remain strictly hidden
    expect(viewP2.players.p1.zones.hand).toHaveLength(0);
    expect(viewP2.players.p1.handCount).toBe(state.players.p1.zones.hand.length);
    expect('library' in viewP2.players.p1.zones).toBe(false);
    expect(viewP1.players.p2.zones.hand).toHaveLength(0);
    expect(viewP1.cards['cs-secret']).toBeUndefined();
  });
});
