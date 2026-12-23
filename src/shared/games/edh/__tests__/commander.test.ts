import { describe, expect, it } from 'vitest';
import { parseDecklist } from '../deckParser.ts';
import { applyEdhAction, createInitialEdhState, findDuplicateNonTokenCards, sanitizeStateForPlayer } from '../engine.ts';
import { getCommanderCastStatus } from '../mana.ts';
import { getCommanderTaxExtraCost } from '../rules.ts';
import { STARTER_DECKS } from '../starterDecks.ts';
import type { CardDefinition, EdhGameState, SavedDeck } from '../types.ts';

function createTwoPlayerGame() {
  return createInitialEdhState({
    seats: [
      { playerId: 'p1', name: 'Alice', isBot: false, isHost: true, ready: true, connected: true },
      { playerId: 'p2', name: 'Bob', isBot: false, isHost: false, ready: true, connected: true },
    ],
    decksByPlayerId: {
      p1: STARTER_DECKS[0],
      p2: STARTER_DECKS[1],
    },
    rng: () => 0.42,
    now: 1000,
  });
}

describe('commander rules (tax, replacement, optional graveyard, 21 damage)', () => {
  it('increments commander tax by +2 each time commander is cast from Command Zone', () => {
    let state = createTwoPlayerGame();
    const cmdId = state.players.p1.commanderIds[0];

    expect(getCommanderTaxExtraCost(state.players.p1, cmdId)).toBe(0);

    let res = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: cmdId, autoPay: false });
    expect(res.ok).toBe(true);
    state = res.state;
    expect(getCommanderTaxExtraCost(state.players.p1, cmdId)).toBe(2);
    expect(state.cards[cmdId].zone).toBe('battlefield');

    res = applyEdhAction(state, 'p1', { type: 'move_card', cardInstanceId: cmdId, toZone: 'commandZone' });
    expect(res.ok).toBe(true);
    state = res.state;

    res = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: cmdId, autoPay: false });
    expect(res.ok).toBe(true);
    state = res.state;
    expect(getCommanderTaxExtraCost(state.players.p1, cmdId)).toBe(4);
  });

  it('returns commander to Command Zone on wipe and allows choosing graveyard instead', () => {
    let state = createTwoPlayerGame();
    const cmdId = state.players.p1.commanderIds[0];

    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: cmdId, autoPay: false }).state;
    expect(state.cards[cmdId].zone).toBe('battlefield');

    const wrathDef = STARTER_DECKS[2].definitions['wrath-of-god'];
    state.definitions[wrathDef.id] = wrathDef;
    state.cards['wrath-test'] = {
      instanceId: 'wrath-test',
      definitionId: wrathDef.id,
      ownerId: 'p2',
      controllerId: 'p2',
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
    state.players.p2.zones.hand.push('wrath-test');

    state = applyEdhAction(state, 'p2', { type: 'play_card', cardInstanceId: 'wrath-test', autoPay: false }).state;

    expect(state.cards[cmdId].zone).toBe('commandZone');
    expect(state.lastCommanderReturn?.cardInstanceId).toBe(cmdId);
    expect(state.lastCommanderReturn?.playerId).toBe('p1');

    // Optional override to leave in graveyard
    state = applyEdhAction(state, 'p1', {
      type: 'choose_commander_zone',
      cardInstanceId: cmdId,
      destination: 'graveyard',
    }).state;
    expect(state.cards[cmdId].zone).toBe('graveyard');
    expect(state.lastCommanderReturn).toBeNull();
  });

  it('tracks commander damage per attacker commander and eliminates defender at 21', () => {
    let state = createTwoPlayerGame();
    const p1CmdId = state.players.p1.commanderIds[0];
    const p2CmdId = state.players.p2.commanderIds[0];

    state = applyEdhAction(state, 'p1', {
      type: 'adjust_commander_damage',
      targetPlayerId: 'p2',
      commanderInstanceId: p1CmdId,
      delta: 20,
    }).state;
    expect(state.players.p2.eliminated).toBe(false);
    expect(state.players.p2.commanderDamageReceived[p1CmdId]).toBe(20);
    expect(state.players.p2.commanderDamageReceived[p2CmdId] ?? 0).toBe(0);

    state = applyEdhAction(state, 'p1', {
      type: 'adjust_commander_damage',
      targetPlayerId: 'p2',
      commanderInstanceId: p1CmdId,
      delta: 1,
    }).state;
    expect(state.players.p2.eliminated).toBe(true);
    expect(state.winnerId).toBe('p1');
  });

  it('places human commander in commandZone (outside library) for both starter and imported/custom decks', () => {
    // 1. Starter deck
    const starterState = createTwoPlayerGame();
    const p1CmdId = starterState.players.p1.commanderIds[0];
    expect(p1CmdId).toBeDefined();
    expect(starterState.players.p1.zones.commandZone).toContain(p1CmdId);
    expect(starterState.players.p1.zones.library).not.toContain(p1CmdId);
    expect(starterState.cards[p1CmdId].zone).toBe('commandZone');
    expect(findDuplicateNonTokenCards(starterState)).toEqual([]);

    // 2. Imported/custom deck parsed via parseDecklist, with commander ALSO listed in entries
    const parsed = parseDecklist(`Commander
1 Krenko, Mob Boss

Deck
1 Krenko, Mob Boss
1 Sol Ring
98 Mountain`);
    expect(parsed.commanderEntries).toHaveLength(1);

    const krenkoDef = STARTER_DECKS[0].definitions['krenko-mob-boss'];
    const solRingDef = STARTER_DECKS[0].definitions['sol-ring'];
    const mountainDef = STARTER_DECKS[0].definitions['mountain'];
    const customDeck: SavedDeck = {
      id: 'custom-human-test',
      name: 'Custom Krenko',
      commanderId: krenkoDef.id,
      entries: [
        { definitionId: krenkoDef.id, quantity: 1 }, // accidental duplicate copy in entries
        { definitionId: solRingDef.id, quantity: 1 },
        { definitionId: mountainDef.id, quantity: 98 },
      ],
      definitions: {
        [krenkoDef.id]: krenkoDef,
        [solRingDef.id]: solRingDef,
        [mountainDef.id]: mountainDef,
      },
      updatedAt: 1,
    };

    const customState = createInitialEdhState({
      seats: [
        { playerId: 'p1', name: 'Humano', isBot: false, isHost: true, ready: true, connected: true },
        { playerId: 'bot1', name: 'Bot', isBot: true, isHost: false, ready: true, connected: true },
      ],
      decksByPlayerId: { p1: customDeck, bot1: STARTER_DECKS[1] },
      rng: () => 0.42,
      now: 1000,
    });
    const customCmdId = customState.players.p1.commanderIds[0];
    expect(customCmdId).toBeDefined();
    expect(customState.players.p1.zones.commandZone).toEqual([customCmdId]);
    expect(customState.cards[customCmdId].definitionId).toBe(krenkoDef.id);
    // Krenko must NOT also exist in library or hand
    const krenkoCopiesInLibraryOrHand = [
      ...customState.players.p1.zones.library,
      ...customState.players.p1.zones.hand,
    ].filter((cid) => customState.cards[cid]?.definitionId === krenkoDef.id);
    expect(krenkoCopiesInLibraryOrHand).toHaveLength(0);
    expect(findDuplicateNonTokenCards(customState)).toEqual([]);
  });

  it('keeps commandZone public and visible after state sanitization for both owner and opponents', () => {
    const state = createTwoPlayerGame();
    const p1CmdId = state.players.p1.commanderIds[0];
    const p1CmdDefId = state.cards[p1CmdId].definitionId;

    const ownerView = sanitizeStateForPlayer(state, 'p1');
    expect(ownerView.players.p1.zones.commandZone).toEqual([p1CmdId]);
    expect(ownerView.cards[p1CmdId]?.zone).toBe('commandZone');
    expect(ownerView.definitions[p1CmdDefId]).toBeDefined();

    const oppView = sanitizeStateForPlayer(state, 'p2');
    expect(oppView.players.p1.zones.commandZone).toEqual([p1CmdId]);
    expect(oppView.cards[p1CmdId]?.zone).toBe('commandZone');
    expect(oppView.definitions[p1CmdDefId]).toBeDefined();
  });

  it('reports commander cast status accurately and lets human cast with auto-tap including +2 tax on 2nd cast', () => {
    let state = createTwoPlayerGame();
    const p1CmdId = state.players.p1.commanderIds[0];
    const mountainDef = STARTER_DECKS[0].definitions['mountain'];

    const addMountain = (s: EdhGameState, id: string) => {
      s.definitions[mountainDef.id] = mountainDef;
      s.cards[id] = {
        instanceId: id,
        definitionId: mountainDef.id,
        ownerId: 'p1',
        controllerId: 'p1',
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
      s.players.p1.zones.battlefield.push(id);
    };

    // Start with 0 mana in main1 -> cannot cast with clear reason
    state.players.p1.zones.battlefield = [];
    const noManaStatus = getCommanderCastStatus(state, 'p1', p1CmdId);
    expect(noManaStatus.canCast).toBe(false);
    expect(noManaStatus.totalCost).toBe(4);
    expect(noManaStatus.reason).toContain('Falta mana');

    // Add 4 Mountains (Krenko costs {2}{R}{R} = 4)
    for (let i = 1; i <= 4; i++) addMountain(state, `mtn-${i}`);

    // Wrong phase -> clear reason
    state.phase = 'combat_attackers';
    const wrongPhase = getCommanderCastStatus(state, 'p1', p1CmdId);
    expect(wrongPhase.canCast).toBe(false);
    expect(wrongPhase.reason).toContain('Fase Principal');

    // Opponent's turn -> clear reason
    state.phase = 'main1';
    state.activePlayerId = 'p2';
    const wrongTurn = getCommanderCastStatus(state, 'p1', p1CmdId);
    expect(wrongTurn.canCast).toBe(false);
    expect(wrongTurn.reason).toContain('seu turno');

    // Human's main1 with 4 mana -> can cast!
    state.activePlayerId = 'p1';
    const sanitized = sanitizeStateForPlayer(state, 'p1');
    const readyStatus = getCommanderCastStatus(sanitized, 'p1', p1CmdId);
    expect(readyStatus.canCast).toBe(true);
    expect(readyStatus.reason).toBeNull();
    expect(readyStatus.tax).toBe(0);
    expect(readyStatus.totalCost).toBe(4);

    // 1st cast with autoPay: true taps 4 Mountains
    const cast1 = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: p1CmdId, autoPay: true });
    expect(cast1.ok).toBe(true);
    state = cast1.state;
    expect(state.cards[p1CmdId].zone).toBe('battlefield');
    expect(state.players.p1.commanderTax[p1CmdId]).toBe(1);
    expect(['mtn-1', 'mtn-2', 'mtn-3', 'mtn-4'].every((id) => state.cards[id].tapped)).toBe(true);

    // Destroy commander via Wrath of God -> returns to commandZone with +2 tax
    const wrathDef = STARTER_DECKS[2].definitions['wrath-of-god'] as CardDefinition;
    state.definitions[wrathDef.id] = wrathDef;
    state.cards['wrath-cmd-test'] = {
      instanceId: 'wrath-cmd-test',
      definitionId: wrathDef.id,
      ownerId: 'p2',
      controllerId: 'p2',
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
    state.players.p2.zones.hand.push('wrath-cmd-test');
    state = applyEdhAction(state, 'p2', { type: 'play_card', cardInstanceId: 'wrath-cmd-test', autoPay: false }).state;
    expect(state.cards[p1CmdId].zone).toBe('commandZone');

    // Untap 4 Mountains -> still short for 2nd cast (totalCost = 6)
    for (let i = 1; i <= 4; i++) state.cards[`mtn-${i}`].tapped = false;
    const taxStatusShort = getCommanderCastStatus(state, 'p1', p1CmdId);
    expect(taxStatusShort.canCast).toBe(false);
    expect(taxStatusShort.tax).toBe(2);
    expect(taxStatusShort.totalCost).toBe(6);
    expect(taxStatusShort.reason).toContain('custo total: 6');

    // Add 2 more Mountains -> 2nd cast succeeds with auto-tap paying 6
    addMountain(state, 'mtn-5');
    addMountain(state, 'mtn-6');
    const taxStatusReady = getCommanderCastStatus(state, 'p1', p1CmdId);
    expect(taxStatusReady.canCast).toBe(true);
    const cast2 = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: p1CmdId, autoPay: true });
    expect(cast2.ok).toBe(true);
    expect(cast2.state.cards[p1CmdId].zone).toBe('battlefield');
    expect(cast2.state.players.p1.commanderTax[p1CmdId]).toBe(2);
    expect(getCommanderTaxExtraCost(cast2.state.players.p1, p1CmdId)).toBe(4);
    expect(['mtn-1', 'mtn-2', 'mtn-3', 'mtn-4', 'mtn-5', 'mtn-6'].every((id) => cast2.state.cards[id].tapped)).toBe(true);
    expect(findDuplicateNonTokenCards(cast2.state)).toEqual([]);
  });
});
