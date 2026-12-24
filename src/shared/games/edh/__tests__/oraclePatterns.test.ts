import { describe, expect, it } from 'vitest';
import { applyEdhAction, createInitialEdhState } from '../engine.ts';
import {
  applyOraclePatterns,
  inferFromOracleText,
} from '../oraclePatterns.ts';
import { parseScryfallCard } from '../scryfall.ts';
import { STARTER_DECKS } from '../starterDecks.ts';
import type { CardDefinition, EdhGameState, SavedDeck } from '../types.ts';

/**
 * Oracle pattern reader suite. Oracle texts below copy the exact Scryfall
 * English format (card name in place of ~, reminder text in parentheses).
 * The reader must infer structured data for the frequent simple patterns
 * and stay mute on anything complex.
 */

describe('oracle pattern reader: ETB triggers', () => {
  it('Elvish Visionary draws a card on ETB', () => {
    const inf = inferFromOracleText(
      'Elvish Visionary',
      'Creature — Elf Shaman',
      'When Elvish Visionary enters, draw a card.',
    );
    expect(inf.triggers).toEqual([
      expect.objectContaining({
        timing: 'etb',
        effects: [{ type: 'draw', count: 1 }],
      }),
    ]);
  });

  it('Mulldrifter draws two, ignoring flying and evoke reminder', () => {
    const inf = inferFromOracleText(
      'Mulldrifter',
      'Creature — Elemental',
      'Flying\nWhen Mulldrifter enters, draw two cards.\nEvoke {2}{U} (You may cast this spell for its evoke cost. If you do, it\'s sacrificed when it enters.)',
    );
    expect(inf.triggers?.[0].effects).toEqual([{ type: 'draw', count: 2 }]);
  });

  it('Thragtusk gains life on ETB and creates a Beast when it dies', () => {
    const inf = inferFromOracleText(
      'Thragtusk',
      'Creature — Beast',
      'When Thragtusk enters, you gain 5 life.\nWhen Thragtusk dies, create a 3/3 green Beast creature token.',
    );
    expect(inf.triggers).toHaveLength(2);
    expect(inf.triggers?.[0].effects).toEqual([{ type: 'lifegain', amount: 5 }]);
    expect(inf.triggers?.[1]).toEqual(
      expect.objectContaining({
        timing: 'dies',
        effects: [
          expect.objectContaining({
            type: 'create_token',
            count: 1,
            name: 'Beast',
            power: 3,
            toughness: 3,
            colors: ['G'],
          }),
        ],
      }),
    );
  });

  it('Siege-Gang Commander creates three Goblin tokens on ETB', () => {
    const inf = inferFromOracleText(
      'Siege-Gang Commander',
      'Creature — Goblin',
      'When Siege-Gang Commander enters, create three 1/1 red Goblin creature tokens.\n{1}{R}, Sacrifice a Goblin: Siege-Gang Commander deals 2 damage to any target.',
    );
    expect(inf.triggers?.[0].effects).toEqual([
      expect.objectContaining({ type: 'create_token', count: 3, name: 'Goblin' }),
    ]);
    // Sacrifice cost is not supported: no activated ability inferred.
    expect(inf.activatedAbilities).toBeUndefined();
  });

  it('Ravenous Chupacabra destroys target creature on ETB', () => {
    const inf = inferFromOracleText(
      'Ravenous Chupacabra',
      'Creature — Beast Horror',
      'When Ravenous Chupacabra enters, destroy target creature an opponent controls.',
    );
    expect(inf.triggers?.[0].effects).toEqual([
      { type: 'destroy_creature', target: 'opponent_creature' },
    ]);
  });

  it('Solemn Simulacrum ramps on ETB and draws when it dies', () => {
    const inf = inferFromOracleText(
      'Solemn Simulacrum',
      'Artifact Creature — Golem',
      'When Solemn Simulacrum enters, you may search your library for a basic land card, put that card onto the battlefield tapped, then shuffle.\nWhen Solemn Simulacrum dies, you may draw a card.',
    );
    // Both are "you may" triggers: conservative reader stays mute.
    expect(inf.triggers).toBeUndefined();
  });

  it('Captain Lannery Storm creates a Treasure when it attacks', () => {
    const inf = inferFromOracleText(
      'Captain Lannery Storm',
      'Legendary Creature — Human Pirate',
      'Haste\nWhenever Captain Lannery Storm attacks, create a Treasure token.',
    );
    expect(inf.triggers?.[0]).toEqual(
      expect.objectContaining({
        timing: 'attack',
        effects: [expect.objectContaining({ type: 'create_token', isTreasure: true })],
      }),
    );
  });

  it('Doomed Traveler creates a flying Spirit when it dies', () => {
    const inf = inferFromOracleText(
      'Doomed Traveler',
      'Creature — Human Soldier',
      'When Doomed Traveler dies, create a 1/1 white Spirit creature token with flying.',
    );
    expect(inf.triggers?.[0].effects).toEqual([
      expect.objectContaining({
        type: 'create_token',
        name: 'Spirit',
        colors: ['W'],
        keywords: ['flying'],
      }),
    ]);
  });
});

describe('oracle pattern reader: activated abilities and mana', () => {
  it('Llanowar Elves taps for green mana (mana_rock effect)', () => {
    const inf = inferFromOracleText(
      'Llanowar Elves',
      'Creature — Elf Druid',
      '{T}: Add {G}.',
    );
    expect(inf.effects).toEqual([
      { type: 'mana_rock', manaAmount: 1, produces: ['G'] },
    ]);
    expect(inf.activatedAbilities).toBeUndefined();
  });

  it('Sol Ring taps for two colorless', () => {
    const inf = inferFromOracleText('Sol Ring', 'Artifact', '{T}: Add {C}{C}.');
    expect(inf.effects).toEqual([{ type: 'mana_rock', manaAmount: 2 }]);
  });

  it('Arcane Signet adds any color in commander identity', () => {
    const inf = inferFromOracleText(
      'Arcane Signet',
      'Artifact',
      "{T}: Add one mana of any color in your commander's color identity.",
    );
    expect(inf.effects).toEqual([
      { type: 'mana_rock', manaAmount: 1, isAnyColor: true },
    ]);
  });

  it('Prodigal Sorcerer pings any target', () => {
    const inf = inferFromOracleText(
      'Prodigal Sorcerer',
      'Creature — Human Wizard',
      '{T}: Prodigal Sorcerer deals 1 damage to any target.',
    );
    expect(inf.activatedAbilities?.[0]).toEqual(
      expect.objectContaining({
        cost: [{ type: 'tap' }],
        target: 'any_creature',
        effects: [{ type: 'damage', amount: 1, target: 'any_creature' }],
      }),
    );
  });

  it('Azure Mage draws for mana, sorcery timing respected', () => {
    const inf = inferFromOracleText(
      'Azure Mage',
      'Creature — Human Wizard',
      '{3}{U}: Draw a card.',
    );
    expect(inf.activatedAbilities?.[0].cost).toEqual([
      { type: 'mana', manaCost: '{3}{U}' },
    ]);
    expect(inf.activatedAbilities?.[0].effects).toEqual([
      { type: 'draw', count: 1 },
    ]);

    const sorcery = inferFromOracleText(
      'Example Mage',
      'Creature — Human Wizard',
      '{2}, {T}: Draw a card. Activate only as a sorcery.',
    );
    expect(sorcery.activatedAbilities?.[0].timing).toBe('sorcery');
    expect(sorcery.activatedAbilities?.[0].cost).toEqual([
      { type: 'mana', manaCost: '{2}' },
      { type: 'tap' },
    ]);
  });
});

describe('oracle pattern reader: instants and sorceries', () => {
  it('Lightning Bolt deals 3 to any target', () => {
    const inf = inferFromOracleText(
      'Lightning Bolt',
      'Instant',
      'Lightning Bolt deals 3 damage to any target.',
    );
    expect(inf.effects).toEqual([
      { type: 'damage', amount: 3, target: 'any_creature' },
    ]);
  });

  it('Divination draws two cards', () => {
    const inf = inferFromOracleText('Divination', 'Sorcery', 'Draw two cards.');
    expect(inf.effects).toEqual([{ type: 'draw', count: 2 }]);
  });

  it('Murder destroys target creature; Naturalize destroys artifact/enchantment', () => {
    expect(
      inferFromOracleText('Murder', 'Instant', 'Destroy target creature.').effects,
    ).toEqual([{ type: 'destroy_creature', target: 'any_creature' }]);
    expect(
      inferFromOracleText(
        'Naturalize',
        'Instant',
        'Destroy target artifact or enchantment.',
      ).effects,
    ).toEqual([
      { type: 'destroy_artifact_enchantment', target: 'opponent_permanent' },
    ]);
  });

  it('Dragon Fodder creates two Goblin tokens', () => {
    const inf = inferFromOracleText(
      'Dragon Fodder',
      'Sorcery',
      'Create two 1/1 red Goblin creature tokens.',
    );
    expect(inf.effects).toEqual([
      expect.objectContaining({ type: 'create_token', count: 2, name: 'Goblin' }),
    ]);
  });

  it('Rampant Growth ramps a basic land tapped', () => {
    const inf = inferFromOracleText(
      'Rampant Growth',
      'Sorcery',
      'Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.',
    );
    expect(inf.effects).toEqual([{ type: 'ramp_land', count: 1, tapped: true }]);
  });
});

describe('oracle pattern reader: stays mute when unsure', () => {
  it('does not infer "whenever another creature" triggers', () => {
    const inf = inferFromOracleText(
      'Impact Tremors',
      'Enchantment',
      'Whenever a creature you control enters, Impact Tremors deals 1 damage to each opponent.',
    );
    expect(inf.triggers).toBeUndefined();
  });

  it('does not infer sacrifice-cost abilities', () => {
    const inf = inferFromOracleText(
      'Skirk Prospector',
      'Creature — Goblin',
      'Sacrifice a Goblin: Add {R}.',
    );
    expect(inf.effects).toBeUndefined();
    expect(inf.activatedAbilities).toBeUndefined();
  });

  it('does not infer complex variable effects (Krenko)', () => {
    const inf = inferFromOracleText(
      'Krenko, Mob Boss',
      'Legendary Creature — Goblin Warrior',
      '{T}: Create X 1/1 red Goblin creature tokens, where X is the number of Goblins you control.',
    );
    expect(inf.activatedAbilities).toBeUndefined();
    expect(inf.effects).toBeUndefined();
  });

  it('does not infer partial bodies (Chainwhirler full text)', () => {
    const inf = inferFromOracleText(
      'Goblin Chainwhirler',
      'Creature — Goblin Warrior',
      'First strike\nWhen Goblin Chainwhirler enters, it deals 1 damage to each opponent and each creature and planeswalker they control.',
    );
    expect(inf.triggers).toBeUndefined();
  });
});

describe('oracle pattern reader: precedence and pipeline', () => {
  it('manual registration is never overwritten or mixed', () => {
    const manual: CardDefinition = {
      ...parseScryfallCard({
        name: 'Elvish Visionary',
        type_line: 'Creature — Elf Shaman',
        oracle_text: 'When Elvish Visionary enters, draw a card.',
      }),
      triggers: undefined,
      effects: [{ type: 'lifegain', amount: 99 }],
    };
    const out = applyOraclePatterns(manual);
    expect(out).toBe(manual);
    expect(out.effects).toEqual([{ type: 'lifegain', amount: 99 }]);
    expect(out.triggers).toBeUndefined();
  });

  it('parseScryfallCard infers structured data for imported cards', () => {
    const def = parseScryfallCard({
      name: 'Mulldrifter',
      mana_cost: '{4}{U}',
      cmc: 5,
      type_line: 'Creature — Elemental',
      oracle_text: 'Flying\nWhen Mulldrifter enters, draw two cards.',
      power: '2',
      toughness: '2',
      colors: ['U'],
    });
    expect(def.triggers?.[0].effects).toEqual([{ type: 'draw', count: 2 }]);
  });

  it('imported card with only oracle text fires its ETB in the engine', () => {
    const imported = parseScryfallCard({
      name: 'Elvish Visionary',
      mana_cost: '{1}{G}',
      cmc: 2,
      type_line: 'Creature — Elf Shaman',
      oracle_text: 'When Elvish Visionary enters, draw a card.',
      power: '1',
      toughness: '1',
      colors: ['G'],
    });
    const deck: SavedDeck = {
      ...STARTER_DECKS[1],
      definitions: { ...STARTER_DECKS[1].definitions, [imported.id]: imported },
    };
    const state: EdhGameState = createInitialEdhState({
      seats: [
        { playerId: 'p1', name: 'P1', isBot: false, isHost: true, ready: true, connected: true },
        { playerId: 'p2', name: 'P2', isBot: false, isHost: false, ready: true, connected: true },
      ],
      decksByPlayerId: { p1: deck, p2: STARTER_DECKS[0] },
      mode: 'multiplayer',
      rng: () => 0.5,
      now: 1000,
    });
    const id = 'oracle-test-visionary';
    state.cards[id] = {
      instanceId: id,
      definitionId: imported.id,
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
      revealedTo: ['*'],
      damageMarked: 0,
    };
    state.players.p1.zones.hand.push(id);
    const handBefore = state.players.p1.zones.hand.length;
    const libraryBefore = state.players.p1.zones.library.length;
    state.phase = 'main1';
    state.activePlayerId = 'p1';
    state.priorityPlayerId = 'p1';
    const res = applyEdhAction(
      state,
      'p1',
      { type: 'play_card', cardInstanceId: id, autoPay: false },
      2000,
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    // Card left hand, ETB trigger drew one: hand size back to before,
    // library one smaller, trigger resolved off the stack.
    expect(res.state.players.p1.zones.hand.length).toBe(handBefore);
    expect(res.state.players.p1.zones.library.length).toBe(libraryBefore - 1);
    expect(res.state.stack).toHaveLength(0);
  });
});
