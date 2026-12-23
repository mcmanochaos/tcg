import { describe, expect, it } from 'vitest';
import { decideNextBotAction } from '../botAI.ts';
import { parseDecklist } from '../deckParser.ts';
import { applyEdhAction, createInitialEdhState } from '../engine.ts';
import { MAGIC_FORMATS, getFormatConfig } from '../formats.ts';
import { validateCommanderDeck, validateDeck } from '../rules.ts';
import { parseScryfallCard } from '../scryfall.ts';
import type { CardDefinition, SavedDeck } from '../types.ts';
import type { LobbySeat } from '../../../platform/types.ts';

function makeCardDef(overrides: Partial<CardDefinition> & { id: string; name: string }): CardDefinition {
  return {
    id: overrides.id,
    name: overrides.name,
    manaCost: overrides.manaCost ?? '{1}{R}',
    cmc: overrides.cmc ?? 2,
    typeLine: overrides.typeLine ?? 'Creature — Human',
    oracleText: overrides.oracleText ?? '',
    power: overrides.power ?? '2',
    toughness: overrides.toughness ?? '2',
    colors: overrides.colors ?? ['R'],
    colorIdentity: overrides.colorIdentity ?? ['R'],
    keywords: overrides.keywords ?? [],
    isLegendary: overrides.isLegendary ?? false,
    isBasicLand: overrides.isBasicLand ?? false,
    isLand: overrides.isLand ?? false,
    isCreature: overrides.isCreature ?? true,
    isInstantOrSorcery: overrides.isInstantOrSorcery ?? false,
    canBeCommander: overrides.canBeCommander ?? false,
    layout: overrides.layout ?? 'normal',
    faces: overrides.faces ?? [
      {
        name: overrides.name,
        manaCost: overrides.manaCost ?? '{1}{R}',
        typeLine: overrides.typeLine ?? 'Creature — Human',
        oracleText: overrides.oracleText ?? '',
        power: overrides.power ?? '2',
        toughness: overrides.toughness ?? '2',
        colors: overrides.colors ?? ['R'],
      },
    ],
    legalities: overrides.legalities,
  };
}

function makeMountain(legalities?: Record<string, string>): CardDefinition {
  return makeCardDef({
    id: 'mountain',
    name: 'Mountain',
    manaCost: '',
    cmc: 0,
    typeLine: 'Basic Land — Mountain',
    oracleText: '{T}: Add {R}.',
    power: undefined,
    toughness: undefined,
    colors: [],
    colorIdentity: ['R'],
    isBasicLand: true,
    isLand: true,
    isCreature: false,
    legalities,
  });
}

function makeStandardDeck(id: string, name: string): SavedDeck {
  const mountain = makeMountain({ standard: 'legal' });
  const bear = makeCardDef({
    id: 'grizzly-red',
    name: 'Red Striker',
    manaCost: '{1}{R}',
    cmc: 2,
    power: '2',
    toughness: '2',
    legalities: { standard: 'legal' },
  });
  return {
    id,
    name,
    formatId: 'standard',
    commanderId: '',
    entries: [
      { definitionId: mountain.id, quantity: 24 },
      { definitionId: bear.id, quantity: 4 },
      ...Array.from({ length: 8 }, (_, idx) => ({
        definitionId: `filler-${idx}`,
        quantity: 4,
      })),
    ],
    definitions: {
      [mountain.id]: mountain,
      [bear.id]: bear,
      ...Object.fromEntries(
        Array.from({ length: 8 }, (_, idx) => [
          `filler-${idx}`,
          makeCardDef({
            id: `filler-${idx}`,
            name: `Filler ${idx}`,
            legalities: { standard: 'legal' },
          }),
        ]),
      ),
    },
    updatedAt: 0,
  };
}

describe('Multi-Format Magic support', () => {
  it('registers all requested formats with expected defaults', () => {
    expect(MAGIC_FORMATS.commander.startingLife).toBe(40);
    expect(MAGIC_FORMATS.commander.exactDeckSize).toBe(100);
    expect(MAGIC_FORMATS.commander.usesCommander).toBe(true);

    expect(MAGIC_FORMATS.standard.startingLife).toBe(20);
    expect(MAGIC_FORMATS.standard.minDeckSize).toBe(60);
    expect(MAGIC_FORMATS.standard.maxCopies).toBe(4);
    expect(MAGIC_FORMATS.standard.maxSideboardSize).toBe(15);
    expect(MAGIC_FORMATS.standard.usesCommander).toBe(false);

    expect(getFormatConfig('pioneer').scryfallLegalityKey).toBe('pioneer');
    expect(getFormatConfig('modern').scryfallLegalityKey).toBe('modern');
    expect(getFormatConfig('pauper').scryfallLegalityKey).toBe('pauper');
    expect(getFormatConfig('legacy').respectRestricted).toBe(true);
    expect(getFormatConfig('casual').minDeckSize).toBe(40);
    expect(getFormatConfig('unknown-format').id).toBe('commander');
  });

  it('separates Mainboard and Sideboard in deckParser without false commander warnings in Standard', () => {
    const raw = `Deck
4 Lightning Strike
20 Mountain

Sideboard
2 Abrade
SB: 1 Negate`;

    const parsed = parseDecklist(raw, 'standard');
    expect(parsed.commanderEntries).toHaveLength(0);
    expect(parsed.mainboardEntries.reduce((s, e) => s + e.quantity, 0)).toBe(24);
    expect(parsed.sideboardEntries.reduce((s, e) => s + e.quantity, 0)).toBe(3);
    expect(parsed.warnings).toHaveLength(0);
  });

  it('validates Standard deck rules (size, copy limit, basic lands, legalities, sideboard)', () => {
    const mountain = makeMountain({ standard: 'legal' });
    const bolt = makeCardDef({
      id: 'lightning-bolt',
      name: 'Lightning Bolt',
      manaCost: '{R}',
      cmc: 1,
      typeLine: 'Instant',
      isCreature: false,
      isInstantOrSorcery: true,
      legalities: { standard: 'not_legal', modern: 'legal' },
    });
    const banned = makeCardDef({
      id: 'banned-card',
      name: 'Banned Card',
      legalities: { standard: 'banned' },
    });
    const legalSpell = makeCardDef({
      id: 'legal-spell',
      name: 'Legal Spell',
      legalities: { standard: 'legal' },
    });

    // Valid 60-card deck with 12 basic lands + 4x copies each
    const fillerDefs = Array.from({ length: 12 }, (_, i) =>
      makeCardDef({ id: `s-${i}`, name: `Spell ${i}`, legalities: { standard: 'legal' } }),
    );
    const validRes = validateDeck(
      null,
      [
        { definition: mountain, quantity: 12 },
        ...fillerDefs.map((d) => ({ definition: d, quantity: 4 })),
      ],
      'standard',
      [{ definition: legalSpell, quantity: 4 }],
    );
    expect(validRes.valid).toBe(true);
    expect(validRes.totalCards).toBe(60);
    expect(validRes.sideboardCards).toBe(4);

    // Invalid: <60, 5 copies, not_legal, banned, sideboard >15
    const invalidRes = validateDeck(
      null,
      [
        { definition: mountain, quantity: 12 },
        { definition: legalSpell, quantity: 5 },
        { definition: bolt, quantity: 1 },
        { definition: banned, quantity: 1 },
      ],
      'standard',
      [{ definition: legalSpell, quantity: 16 }],
    );
    expect(invalidRes.valid).toBe(false);
    expect(invalidRes.issues.some((i) => i.code === 'deck_size')).toBe(true);
    expect(invalidRes.issues.some((i) => i.code === 'duplicate_card')).toBe(true);
    expect(invalidRes.issues.some((i) => i.code === 'legality_not_legal')).toBe(true);
    expect(invalidRes.issues.some((i) => i.code === 'legality_banned')).toBe(true);
    expect(invalidRes.issues.some((i) => i.code === 'sideboard_size')).toBe(true);
  });

  it('keeps Commander validation backward-compatible (100 cards, singleton, color identity)', () => {
    const cmd = makeCardDef({
      id: 'krenko',
      name: 'Krenko, Mob Boss',
      isLegendary: true,
      canBeCommander: true,
      colorIdentity: ['R'],
    });
    const mountain = makeMountain();
    const res = validateCommanderDeck(cmd, [{ definition: mountain, quantity: 99 }]);
    expect(res.valid).toBe(true);
    expect(res.totalCards).toBe(100);
    expect(res.colorIdentity).toEqual(['R']);
  });

  it('preserves Scryfall legalities in parseScryfallCard', () => {
    const def = parseScryfallCard({
      name: 'Test Card',
      type_line: 'Instant',
      legalities: { standard: 'legal', modern: 'banned', commander: 'legal' },
    });
    expect(def.legalities?.standard).toBe('legal');
    expect(def.legalities?.modern).toBe('banned');
    expect(def.legalities?.commander).toBe('legal');
  });

  it('runs a Standard 1v1 game at 20 life with no commandZone and safe botAI turns', () => {
    const seats: LobbySeat[] = [
      { playerId: 'p1', name: 'Alice', isBot: false, isHost: true, ready: true, connected: true },
      { playerId: 'p2', name: 'Bot', isBot: true, isHost: false, ready: true, connected: true },
    ];
    const deck1 = makeStandardDeck('d1', 'Mono Red Alice');
    const deck2 = makeStandardDeck('d2', 'Mono Red Bot');

    let state = createInitialEdhState({
      seats,
      decksByPlayerId: { p1: deck1, p2: deck2 },
      formatId: 'standard',
      rng: () => 0.42,
    });

    expect(state.formatId).toBe('standard');
    expect(state.startingLife).toBe(20);
    expect(state.players.p1.life).toBe(20);
    expect(state.players.p2.life).toBe(20);
    expect(state.players.p1.zones.commandZone).toHaveLength(0);
    expect(state.players.p2.zones.commandZone).toHaveLength(0);

    // Pass to bot turn and run several safe bot decisions
    const passRes = applyEdhAction(state, 'p1', { type: 'pass_turn' });
    expect(passRes.ok).toBe(true);
    state = passRes.state;
    expect(state.activePlayerId).toBe('p2');

    for (let i = 0; i < 8; i++) {
      const action = decideNextBotAction(state, 'p2');
      if (!action) break;
      const res = applyEdhAction(state, 'p2', action);
      expect(res.ok).toBe(true);
      state = res.state;
    }

    // Standard defeat at 0 life
    const lethal = applyEdhAction(state, 'p1', {
      type: 'adjust_life',
      targetPlayerId: 'p2',
      delta: -20,
    });
    expect(lethal.ok).toBe(true);
    expect(lethal.state.players.p2.eliminated).toBe(true);
    expect(lethal.state.winnerId).toBe('p1');
  });
});
