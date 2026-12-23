import { describe, expect, it } from 'vitest';
import { applyEdhAction, createInitialEdhState, findDuplicateNonTokenCards, sanitizeStateForPlayer } from '../engine.ts';
import { decideNextBotAction, needsBotStep } from '../botAI.ts';
import type { LobbySeat } from '../../../platform/types.ts';
import type { CardDefinition, CardInstance, EdhGameState, SavedDeck } from '../types.ts';

function makeDef(overrides: Partial<CardDefinition> & { id: string; name: string }): CardDefinition {
  const { id, name, ...rest } = overrides;
  return {
    id,
    name,
    manaCost: rest.manaCost ?? '{1}',
    cmc: rest.cmc ?? 1,
    typeLine: rest.typeLine ?? 'Creature — Human',
    oracleText: rest.oracleText ?? '',
    colors: rest.colors ?? [],
    colorIdentity: rest.colorIdentity ?? [],
    keywords: rest.keywords ?? [],
    isLegendary: rest.isLegendary ?? false,
    isBasicLand: rest.isBasicLand ?? false,
    isLand: rest.isLand ?? false,
    isCreature: rest.isCreature ?? true,
    isInstantOrSorcery: rest.isInstantOrSorcery ?? false,
    canBeCommander: rest.canBeCommander ?? false,
    layout: rest.layout ?? 'normal',
    isFallback: rest.isFallback ?? false,
    power: rest.power ?? '2',
    toughness: rest.toughness ?? '2',
    faces: rest.faces ?? [
      {
        name,
        manaCost: rest.manaCost ?? '{1}',
        typeLine: rest.typeLine ?? 'Creature — Human',
        oracleText: rest.oracleText ?? '',
        power: rest.power ?? '2',
        toughness: rest.toughness ?? '2',
        colors: rest.colors ?? [],
      },
    ],
    ...rest,
  };
}

function makeSimpleDeck(id: string, name: string, commander: CardDefinition): SavedDeck {
  const swamp = makeDef({
    id: 'swamp',
    name: 'Swamp',
    manaCost: '',
    cmc: 0,
    typeLine: 'Basic Land — Swamp',
    isLand: true,
    isBasicLand: true,
    isCreature: false,
    colorIdentity: ['B'],
    power: undefined,
    toughness: undefined,
    faces: [
      {
        name: 'Swamp',
        manaCost: '',
        typeLine: 'Basic Land — Swamp',
        oracleText: '{T}: Add {B}.',
        colors: [],
      },
    ],
  });

  return {
    id,
    name,
    commanderId: commander.id,
    entries: [
      { definitionId: commander.id, quantity: 1 },
      { definitionId: swamp.id, quantity: 99 },
    ],
    definitions: { [commander.id]: commander, [swamp.id]: swamp },
    updatedAt: 0,
  };
}

function setupGame(p2IsBot = false): EdhGameState {
  const cmdA = makeDef({ id: 'cmd_a', name: 'Cmd A', canBeCommander: true, isLegendary: true, colorIdentity: ['B'] });
  const cmdB = makeDef({ id: 'cmd_b', name: 'Cmd B', canBeCommander: true, isLegendary: true, colorIdentity: ['B'] });
  const seats: LobbySeat[] = [
    { playerId: 'p1', name: 'Ana', isBot: false, isHost: true, ready: true, connected: true },
    { playerId: 'p2', name: 'Bot', isBot: p2IsBot, isHost: false, ready: true, connected: true },
  ];
  return createInitialEdhState({
    seats,
    decksByPlayerId: {
      p1: makeSimpleDeck('d1', 'Deck Ana', cmdA),
      p2: makeSimpleDeck('d2', 'Deck Bot', cmdB),
    },
    mode: p2IsBot ? 'bots' : 'multiplayer',
    rulesMode: 'guided',
    now: 1000,
    rng: () => 0.37,
  });
}

function injectCard(
  state: EdhGameState,
  ownerId: string,
  def: CardDefinition,
  instanceId: string,
  zone: CardInstance['zone'],
  overrides?: Partial<CardInstance>,
): CardInstance {
  state.definitions[def.id] = def;
  const inst: CardInstance = {
    instanceId,
    definitionId: def.id,
    ownerId,
    controllerId: ownerId,
    zone,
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
    revealedTo: zone === 'hand' || zone === 'library' ? [] : ['*'],
    damageMarked: 0,
    ...overrides,
  };
  state.cards[instanceId] = inst;
  state.players[ownerId].zones[zone].push(instanceId);
  return inst;
}

describe('Fase 3C — Efeitos estruturados, Tutor privado, Proteção EOT, Wheel e BotAI', () => {
  it('executa reanimate, exile_permanent (comandante retorna à zona de comando) e sacrifice (ignora indestructible e hexproof)', () => {
    const state = setupGame(false);
    // Disable auto-pass stop by turning on autoPass for both players so spells resolve immediately
    state.autoPassPlayers = ['p1', 'p2'];

    const bigCreature = makeDef({ id: 'sheoldred', name: 'Big Demon', cmc: 6, power: '6', toughness: '6' });
    const indestructibleHexproof = makeDef({
      id: 'god_hex',
      name: 'Indestructible Hexproof God',
      cmc: 5,
      power: '5',
      toughness: '5',
      keywords: ['indestructible', 'hexproof'],
    });
    const reanimateSpell = makeDef({
      id: 'reanimate',
      name: 'Reanimate',
      manaCost: '{B}',
      typeLine: 'Sorcery',
      isCreature: false,
      isInstantOrSorcery: true,
      effects: [{ type: 'reanimate', from: 'own_graveyard' }],
    });
    const exileSpell = makeDef({
      id: 'swords',
      name: 'Exile Command',
      manaCost: '{W}',
      typeLine: 'Instant',
      isCreature: false,
      isInstantOrSorcery: true,
      effects: [{ type: 'exile_permanent', target: 'opponent_creature' }],
    });
    const edictSpell = makeDef({
      id: 'edict',
      name: 'Edict',
      manaCost: '{1}{B}',
      typeLine: 'Instant',
      isCreature: false,
      isInstantOrSorcery: true,
      effects: [{ type: 'sacrifice', target: 'opponent', permanentType: 'creature', count: 1 }],
    });

    injectCard(state, 'p1', bigCreature, 'grave_demon', 'graveyard');
    injectCard(state, 'p1', reanimateSpell, 'hand_reanimate', 'hand');
    injectCard(state, 'p1', exileSpell, 'hand_exile', 'hand');
    injectCard(state, 'p1', edictSpell, 'hand_edict', 'hand');

    // Put p2's commander on battlefield + an indestructible/hexproof creature
    const p2CmdId = state.players.p2.commanderIds[0];
    state.players.p2.zones.commandZone = [];
    state.cards[p2CmdId].zone = 'battlefield';
    state.players.p2.zones.battlefield.push(p2CmdId);
    injectCard(state, 'p2', indestructibleHexproof, 'p2_god', 'battlefield');

    // 1. Reanimate big creature from own graveyard
    let res = applyEdhAction(
      state,
      'p1',
      { type: 'play_card', cardInstanceId: 'hand_reanimate', targetId: 'grave_demon', manualOverride: true },
      1001,
    );
    expect(res.ok).toBe(true);
    expect(res.state.cards['grave_demon'].zone).toBe('battlefield');
    expect(res.state.cards['grave_demon'].controllerId).toBe('p1');

    // 2. Exile p2's commander -> returns to Command Zone automatically!
    res = applyEdhAction(
      res.state,
      'p1',
      { type: 'play_card', cardInstanceId: 'hand_exile', targetId: p2CmdId, manualOverride: true },
      1002,
    );
    expect(res.ok).toBe(true);
    expect(res.state.cards[p2CmdId].zone).toBe('commandZone');
    expect(res.state.players.p2.zones.commandZone).toContain(p2CmdId);

    // 3. Sacrifice ignores indestructible AND hexproof!
    res = applyEdhAction(
      res.state,
      'p1',
      { type: 'play_card', cardInstanceId: 'hand_edict', targetId: 'p2', manualOverride: true },
      1003,
    );
    expect(res.ok).toBe(true);
    expect(res.state.cards['p2_god'].zone).toBe('graveyard');
  });

  it('aplica protection_eot protegendo no mesmo turno e expira na virada de turno após end', () => {
    const state = setupGame(false);
    state.autoPassPlayers = ['p1', 'p2'];

    const creature = makeDef({ id: 'bear', name: 'Bear', power: '2', toughness: '2' });
    const protectSpell = makeDef({
      id: 'heroic',
      name: 'Heroic Guard',
      manaCost: '{W}',
      typeLine: 'Instant',
      isCreature: false,
      isInstantOrSorcery: true,
      effects: [{ type: 'protection_eot', keyword: 'indestructible', target: 'own_creature' }],
    });
    injectCard(state, 'p1', creature, 'p1_bear', 'battlefield');
    injectCard(state, 'p1', protectSpell, 'hand_protect', 'hand');

    let res = applyEdhAction(
      state,
      'p1',
      { type: 'play_card', cardInstanceId: 'hand_protect', targetId: 'p1_bear', manualOverride: true },
      1001,
    );
    expect(res.ok).toBe(true);
    expect(res.state.cards['p1_bear'].tempKeywords).toContain('indestructible');

    // End turn -> clearEndOfTurnModifiers clears tempKeywords
    res = applyEdhAction(res.state, 'p1', { type: 'pass_turn' }, 1002);
    expect(res.ok).toBe(true);
    expect(res.state.cards['p1_bear'].tempKeywords).toEqual([]);
  });

  it('tutor_card mantém privacidade na sanitização para oponentes e embaralha a biblioteca ao resolver', () => {
    const state = setupGame(false);
    state.autoPassPlayers = ['p1', 'p2'];

    const tutorSpell = makeDef({
      id: 'demonic',
      name: 'Demonic Tutor',
      manaCost: '{1}{B}',
      typeLine: 'Sorcery',
      isCreature: false,
      isInstantOrSorcery: true,
      effects: [{ type: 'tutor_card', filterType: 'any', destination: 'hand' }],
    });
    const targetCard = makeDef({ id: 'combo_piece', name: 'Combo Piece', cmc: 4, isCreature: true });
    injectCard(state, 'p1', tutorSpell, 'hand_tutor', 'hand');
    injectCard(state, 'p1', targetCard, 'lib_combo', 'library');

    const res = applyEdhAction(
      state,
      'p1',
      { type: 'play_card', cardInstanceId: 'hand_tutor', manualOverride: true },
      1001,
    );
    expect(res.ok).toBe(true);
    expect(res.state.pendingView?.kind).toBe('tutor');
    expect(res.state.pendingView?.playerId).toBe('p1');

    // Owner sees pendingView; opponent MUST NOT see pendingView or library card!
    const p1View = sanitizeStateForPlayer(res.state, 'p1');
    const p2View = sanitizeStateForPlayer(res.state, 'p2');
    expect(p1View.pendingView?.cardIds).toContain('lib_combo');
    expect(p2View.pendingView).toBeNull();
    expect(p2View.cards['lib_combo']).toBeUndefined();

    // Resolve tutor -> card moves to hand and pendingView clears
    const libSizeBefore = res.state.players.p1.zones.library.length;
    const resolved = applyEdhAction(
      res.state,
      'p1',
      { type: 'resolve_tutor', cardInstanceId: 'lib_combo', destination: 'hand' },
      1002,
      () => 0.25,
    );
    expect(resolved.ok).toBe(true);
    expect(resolved.state.pendingView).toBeNull();
    expect(resolved.state.cards['lib_combo'].zone).toBe('hand');
    expect(resolved.state.players.p1.zones.library.length).toBe(libSizeBefore - 1);
  });

  it('draw_discard (wheel) mantém invariante de instanceId único sem duplicar cartas', () => {
    const state = setupGame(false);
    state.autoPassPlayers = ['p1', 'p2'];

    const wheelSpell = makeDef({
      id: 'wheel',
      name: 'Wheel of Fortune',
      manaCost: '{2}{R}',
      typeLine: 'Sorcery',
      isCreature: false,
      isInstantOrSorcery: true,
      effects: [{ type: 'draw_discard', mode: 'wheel', drawCount: 7 }],
    });
    injectCard(state, 'p1', wheelSpell, 'hand_wheel', 'hand');

    const res = applyEdhAction(
      state,
      'p1',
      { type: 'play_card', cardInstanceId: 'hand_wheel', manualOverride: true },
      1001,
    );
    expect(res.ok).toBe(true);
    expect(res.state.players.p1.zones.hand.length).toBe(7);
    expect(res.state.players.p2.zones.hand.length).toBe(7);
    expect(findDuplicateNonTokenCards(res.state)).toEqual([]);
  });

  it('botAI executa múltiplos passos com novos efeitos sem travar ou vazar biblioteca no estado sanitizado', () => {
    const state = setupGame(true);
    const botTutor = makeDef({
      id: 'bot_tutor',
      name: 'Bot Tutor',
      manaCost: '{1}{B}',
      typeLine: 'Sorcery',
      isCreature: false,
      isInstantOrSorcery: true,
      effects: [{ type: 'tutor_card', filterType: 'any', destination: 'hand' }],
    });
    const botCreature = makeDef({ id: 'bot_demon', name: 'Bot Demon', cmc: 5, power: '5', toughness: '5' });
    const botReanimate = makeDef({
      id: 'bot_reanimate',
      name: 'Bot Reanimate',
      manaCost: '{B}',
      typeLine: 'Sorcery',
      isCreature: false,
      isInstantOrSorcery: true,
      effects: [{ type: 'reanimate', from: 'own_graveyard' }],
    });

    // Pass turn to bot (p2)
    let current = applyEdhAction(state, 'p1', { type: 'pass_turn' }, 1001).state;
    injectCard(current, 'p2', botTutor, 'bot_hand_tutor', 'hand');
    injectCard(current, 'p2', botReanimate, 'bot_hand_reanimate', 'hand');
    injectCard(current, 'p2', botCreature, 'bot_grave_demon', 'graveyard');
    // Give bot some mana so it can cast its spells immediately
    current.players.p2.manaPool.B = 5;

    let steps = 0;
    while (steps < 25) {
      const check = needsBotStep(current);
      if (!check.shouldAct || !check.botId) break;
      const action = decideNextBotAction(current, check.botId);
      if (!action) break;
      const stepRes = applyEdhAction(current, check.botId, action, 1002 + steps);
      if (!stepRes.ok) break;
      current = stepRes.state;
      // Ensure human NEVER sees bot's pendingView
      const humanView = sanitizeStateForPlayer(current, 'p1');
      expect(humanView.pendingView).toBeNull();
      steps += 1;
    }

    expect(steps).toBeGreaterThan(0);
    expect(steps).toBeLessThan(25);
    expect(findDuplicateNonTokenCards(current)).toEqual([]);
  });
});
