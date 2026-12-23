import { describe, expect, it } from 'vitest';
import { applyEdhAction, createInitialEdhState } from '../engine.ts';
import { getEffectiveCardStats, validateCommanderDeck } from '../rules.ts';
import { dealPlayerCombatDamage } from '../combat.ts';
import type { LobbySeat } from '../../../platform/types.ts';
import type { CardDefinition, EdhGameState, SavedDeck } from '../types.ts';

function makeDef(overrides: Partial<CardDefinition> & { id: string; name: string }): CardDefinition {
  const { id, name, faces, ...rest } = overrides;
  return {
    id,
    name,
    manaCost: rest.manaCost ?? '{2}',
    cmc: rest.cmc ?? 2,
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
    isAura: rest.isAura,
    isEquipment: rest.isEquipment,
    attachmentBonus: rest.attachmentBonus,
    effects: rest.effects,
    triggers: rest.triggers,
    faces: faces ?? [
      {
        name,
        manaCost: rest.manaCost ?? '{2}',
        typeLine: rest.typeLine ?? 'Creature — Human',
        oracleText: rest.oracleText ?? '',
        power: rest.power ?? '2',
        toughness: rest.toughness ?? '2',
        colors: rest.colors ?? [],
      },
    ],
  };
}

function makeSimpleDeck(
  id: string,
  name: string,
  commander: CardDefinition,
  partnerCommander?: CardDefinition,
): SavedDeck {
  const plains = makeDef({
    id: 'plains',
    name: 'Plains',
    manaCost: '',
    cmc: 0,
    typeLine: 'Basic Land — Plains',
    isLand: true,
    isCreature: false,
    isBasicLand: true,
    colorIdentity: ['W'],
    power: undefined,
    toughness: undefined,
    faces: [
      {
        name: 'Plains',
        manaCost: '',
        typeLine: 'Basic Land — Plains',
        oracleText: '{T}: Add {W}.',
        colors: [],
      },
    ],
  });

  const definitions: Record<string, CardDefinition> = {
    [commander.id]: commander,
    [plains.id]: plains,
  };
  const entries = [
    { definitionId: commander.id, quantity: 1 },
    { definitionId: plains.id, quantity: partnerCommander ? 98 : 99 },
  ];

  if (partnerCommander) {
    definitions[partnerCommander.id] = partnerCommander;
    entries.splice(1, 0, {
      definitionId: partnerCommander.id,
      quantity: 1,
    });
  }

  return {
    id,
    name,
    commanderId: commander.id,
    partnerCommanderId: partnerCommander?.id,
    entries,
    definitions,
    updatedAt: 0,
  };
}

function setupTwoPlayerState(
  cmdA: CardDefinition,
  cmdB: CardDefinition,
  partnerA?: CardDefinition,
): EdhGameState {
  const seats: LobbySeat[] = [
    { playerId: 'p1', name: 'Ana', isBot: false, isHost: true, ready: true, connected: true },
    { playerId: 'p2', name: 'Bruno', isBot: false, isHost: false, ready: true, connected: true },
  ];
  const decksByPlayerId: Record<string, SavedDeck> = {
    p1: makeSimpleDeck('d1', 'Deck Ana', cmdA, partnerA),
    p2: makeSimpleDeck('d2', 'Deck Bruno', cmdB),
  };
  return createInitialEdhState({
    seats,
    decksByPlayerId,
    mode: 'multiplayer',
    rulesMode: 'guided',
    now: 1000,
    rng: () => 0.42,
  });
}

function injectToBattlefield(
  state: EdhGameState,
  playerId: string,
  def: CardDefinition,
  instanceId: string,
): void {
  state.definitions[def.id] = def;
  state.cards[instanceId] = {
    instanceId,
    definitionId: def.id,
    ownerId: playerId,
    controllerId: playerId,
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
  state.players[playerId].zones.battlefield.push(instanceId);
}

describe('Fase 3B — Auras, Equipamentos, DFC/MDFC, 2 Comandantes e Status EDH', () => {
  it('aplica bônus de Equipamento no cálculo efetivo e mantém Equipamento desacoplado quando a criatura morre (vs Aura no cemitério)', () => {
    const cmdA = makeDef({ id: 'cmd_a', name: 'Cmd A', canBeCommander: true, isLegendary: true, colorIdentity: ['W'] });
    const cmdB = makeDef({ id: 'cmd_b', name: 'Cmd B', canBeCommander: true, isLegendary: true, colorIdentity: ['W'] });
    const state = setupTwoPlayerState(cmdA, cmdB);

    const creatureDef = makeDef({
      id: 'soldier',
      name: 'Soldier',
      power: '2',
      toughness: '2',
      keywords: [],
    });
    const equipDef = makeDef({
      id: 'sword',
      name: 'Test Sword',
      typeLine: 'Artifact — Equipment',
      isCreature: false,
      isEquipment: true,
      attachmentBonus: {
        power: 3,
        toughness: 2,
        keywords: ['flying', 'lifelink'],
        equipCost: '{1}',
      },
    });
    const auraDef = makeDef({
      id: 'blessing',
      name: 'Test Aura',
      typeLine: 'Enchantment — Aura',
      isCreature: false,
      isAura: true,
      attachmentBonus: {
        power: 1,
        toughness: 1,
        keywords: ['vigilance'],
      },
    });

    injectToBattlefield(state, 'p1', creatureDef, 'inst_creature');
    injectToBattlefield(state, 'p1', equipDef, 'inst_sword');
    injectToBattlefield(state, 'p1', auraDef, 'inst_aura');

    // Attach aura directly and equip sword using equip_card (manualOverride for mana)
    state.cards['inst_aura'].attachedToId = 'inst_creature';
    const equipRes = applyEdhAction(
      state,
      'p1',
      {
        type: 'equip_card',
        equipmentInstanceId: 'inst_sword',
        targetCreatureId: 'inst_creature',
        manualOverride: true,
      },
      1001,
    );
    expect(equipRes.ok).toBe(true);

    const stats = getEffectiveCardStats(
      equipRes.state.cards['inst_creature'],
      creatureDef,
      { cards: equipRes.state.cards, definitions: equipRes.state.definitions },
    );
    expect(stats.power).toBe(6); // 2 + 3 + 1
    expect(stats.toughness).toBe(5); // 2 + 2 + 1
    expect(Array.from(stats.keywords)).toEqual(expect.arrayContaining(['flying', 'lifelink', 'vigilance']));

    // Move creature to graveyard -> Aura goes to graveyard, Equipment stays detached on battlefield
    const moveRes = applyEdhAction(
      equipRes.state,
      'p1',
      {
        type: 'move_card',
        cardInstanceId: 'inst_creature',
        toZone: 'graveyard',
      },
      1002,
    );
    expect(moveRes.ok).toBe(true);
    expect(moveRes.state.cards['inst_sword'].zone).toBe('battlefield');
    expect(moveRes.state.cards['inst_sword'].attachedToId).toBeNull();
    expect(moveRes.state.cards['inst_aura'].zone).toBe('graveyard');
    expect(moveRes.state.cards['inst_aura'].attachedToId).toBeNull();
  });

  it('alterna face (activeFace) em DFC e permite jogar face de terreno de MDFC da mão', () => {
    const cmdA = makeDef({ id: 'cmd_a', name: 'Cmd A', canBeCommander: true, isLegendary: true, colorIdentity: ['G'] });
    const cmdB = makeDef({ id: 'cmd_b', name: 'Cmd B', canBeCommander: true, isLegendary: true, colorIdentity: ['W'] });
    const state = setupTwoPlayerState(cmdA, cmdB);

    const mdfcDef = makeDef({
      id: 'bala_ged',
      name: 'Bala Ged Recovery // Bala Ged Sanctuary',
      manaCost: '{2}{G}',
      cmc: 3,
      typeLine: 'Sorcery // Land',
      layout: 'modal_dfc',
      isCreature: false,
      isInstantOrSorcery: true,
      isLand: false,
      faces: [
        {
          name: 'Bala Ged Recovery',
          manaCost: '{2}{G}',
          typeLine: 'Sorcery',
          oracleText: 'Return target card from your graveyard to your hand.',
          colors: ['G'],
        },
        {
          name: 'Bala Ged Sanctuary',
          manaCost: '',
          typeLine: 'Land',
          oracleText: '{T}: Add {G}.',
          colors: [],
        },
      ],
    });

    state.definitions[mdfcDef.id] = mdfcDef;
    state.cards['inst_mdfc'] = {
      instanceId: 'inst_mdfc',
      definitionId: mdfcDef.id,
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
    state.players.p1.zones.hand.push('inst_mdfc');

    // Play back face (index 1) as Land
    const playRes = applyEdhAction(
      state,
      'p1',
      { type: 'play_card', cardInstanceId: 'inst_mdfc', faceIndex: 1 },
      1001,
    );
    expect(playRes.ok).toBe(true);
    expect(playRes.state.cards['inst_mdfc'].zone).toBe('battlefield');
    expect(playRes.state.cards['inst_mdfc'].activeFace).toBe(1);
    expect(playRes.state.players.p1.landPlaysThisTurn).toBe(1);

    // Flip face back to 0
    const flipRes = applyEdhAction(
      playRes.state,
      'p1',
      { type: 'flip_card', cardInstanceId: 'inst_mdfc' },
      1002,
    );
    expect(flipRes.ok).toBe(true);
    expect(flipRes.state.cards['inst_mdfc'].activeFace).toBe(0);
  });

  it('valida deck com 2 comandantes (100 cartas + identidade combinada), taxa individual e dano de comandante separado', () => {
    const cmdWhite = makeDef({
      id: 'cmd_w',
      name: 'Partner White',
      canBeCommander: true,
      isLegendary: true,
      colorIdentity: ['W'],
      manaCost: '{1}{W}',
    });
    const cmdBlue = makeDef({
      id: 'cmd_u',
      name: 'Partner Blue',
      canBeCommander: true,
      isLegendary: true,
      colorIdentity: ['U'],
      manaCost: '{1}{U}',
    });
    const cmdRed = makeDef({
      id: 'cmd_r',
      name: 'Red Enemy',
      canBeCommander: true,
      isLegendary: true,
      colorIdentity: ['R'],
    });
    const blueCard = makeDef({
      id: 'island_spell',
      name: 'Blue Spell',
      colorIdentity: ['U'],
      isCreature: false,
      isInstantOrSorcery: true,
    });
    const plains = makeDef({
      id: 'plains',
      name: 'Plains',
      isLand: true,
      isBasicLand: true,
      isCreature: false,
      colorIdentity: ['W'],
    });

    const mainEntries = [
      { quantity: 1, definition: blueCard },
      { quantity: 97, definition: plains },
    ];
    const validation = validateCommanderDeck([cmdWhite, cmdBlue], mainEntries);
    expect(validation.valid).toBe(true);
    expect(validation.totalCards).toBe(100);
    expect(validation.colorIdentity).toEqual(expect.arrayContaining(['W', 'U']));

    // State setup with 2 commanders for p1
    const state = setupTwoPlayerState(cmdWhite, cmdRed, cmdBlue);
    expect(state.players.p1.commanderIds).toHaveLength(2);
    const [cmd1Id, cmd2Id] = state.players.p1.commanderIds;

    // Cast cmd1 (manual override to skip mana check) -> only cmd1's tax increases
    const castRes = applyEdhAction(
      state,
      'p1',
      { type: 'play_card', cardInstanceId: cmd1Id, manualOverride: true },
      1001,
    );
    expect(castRes.ok).toBe(true);
    expect(castRes.state.players.p1.commanderTax[cmd1Id]).toBe(1);
    expect(castRes.state.players.p1.commanderTax[cmd2Id]).toBe(0);

    // Commander damage: 15 from cmd1 + 10 from cmd2 on p2 -> NOT eliminated!
    let next = applyEdhAction(
      castRes.state,
      'p1',
      { type: 'adjust_commander_damage', targetPlayerId: 'p2', commanderInstanceId: cmd1Id, delta: 15 },
      1002,
    ).state;
    next = applyEdhAction(
      next,
      'p1',
      { type: 'adjust_commander_damage', targetPlayerId: 'p2', commanderInstanceId: cmd2Id, delta: 10 },
      1003,
    ).state;
    expect(next.players.p2.eliminated).toBe(false);

    // 6 more from cmd1 (total 21 from cmd1) -> ELIMINATED!
    next = applyEdhAction(
      next,
      'p1',
      { type: 'adjust_commander_damage', targetPlayerId: 'p2', commanderInstanceId: cmd1Id, delta: 6 },
      1004,
    ).state;
    expect(next.players.p2.eliminated).toBe(true);
    expect(next.winnerId).toBe('p1');
  });

  it('elimina jogador com 10 de veneno, compra carta para Monarca na etapa final e transfere Monarca no dano de combate', () => {
    const cmdA = makeDef({ id: 'cmd_a', name: 'Cmd A', canBeCommander: true, isLegendary: true, colorIdentity: ['W'] });
    const cmdB = makeDef({ id: 'cmd_b', name: 'Cmd B', canBeCommander: true, isLegendary: true, colorIdentity: ['W'] });
    const state = setupTwoPlayerState(cmdA, cmdB);

    // Set p1 as Monarch
    let next = applyEdhAction(
      state,
      'p1',
      { type: 'set_monarch', targetPlayerId: 'p1' },
      1001,
    ).state;
    expect(next.monarchPlayerId).toBe('p1');

    // Advance p1 from main1 -> combat_attackers -> main2 -> end (draws 1 card as Monarch!)
    const handBeforeEnd = next.players.p1.zones.hand.length;
    next = applyEdhAction(next, 'p1', { type: 'advance_phase' }, 1002).state; // combat_attackers
    next = applyEdhAction(next, 'p1', { type: 'advance_phase' }, 1003).state; // main2 (no combat)
    next = applyEdhAction(next, 'p1', { type: 'advance_phase' }, 1004).state; // end
    expect(next.phase).toBe('end');
    expect(next.players.p1.zones.hand.length).toBe(handBeforeEnd + 1);

    // Combat damage from p2 to p1 transfers Monarch to p2
    const p2AttDef = makeDef({ id: 'p2_raider', name: 'Raider', power: '3', toughness: '2' });
    injectToBattlefield(next, 'p2', p2AttDef, 'p2_raider_inst');
    dealPlayerCombatDamage(next, 'p2', 'p1', next.cards['p2_raider_inst'], 3, false, () => {});
    expect(next.monarchPlayerId).toBe('p2');

    // Poison reaching 10 eliminates p2
    next = applyEdhAction(
      next,
      'p1',
      { type: 'adjust_counter_stat', targetPlayerId: 'p2', stat: 'poison', delta: 10 },
      1005,
    ).state;
    expect(next.players.p2.poisonCounters).toBe(10);
    expect(next.players.p2.eliminated).toBe(true);
    expect(next.winnerId).toBe('p1');
  });
});
