import { describe, expect, it } from 'vitest';
import {
  chooseEdhDeckCover,
  chooseGundamDeckCover,
  chooseLorcanaDeckCover,
  chooseOpDeckCover,
  resolveEdhDeckCover,
} from '../deckCover.ts';
import type { CardDefinition, SavedDeck } from '../../../shared/games/edh/types.ts';
import type { GundamCardDefinition, GundamSavedDeck } from '../../../shared/games/gundam/types.ts';
import type { LorcanaCardDefinition, LorcanaSavedDeck } from '../../../shared/games/lorcana/types.ts';
import type { OpSavedDeck } from '../../../shared/games/onepiece/types.ts';

function magicDef(partial: Partial<CardDefinition> & { id: string; name: string }): CardDefinition {
  return {
    manaCost: '',
    cmc: 0,
    typeLine: 'Creature',
    oracleText: '',
    colors: [],
    colorIdentity: [],
    keywords: [],
    isLegendary: false,
    isBasicLand: false,
    isLand: false,
    isCreature: true,
    isInstantOrSorcery: false,
    canBeCommander: false,
    layout: 'normal',
    faces: [],
    ...partial,
  };
}

function magicDeck(partial: Partial<SavedDeck>): SavedDeck {
  return {
    id: 'custom-edh',
    name: 'Custom',
    commanderId: '',
    entries: [],
    definitions: {},
    updatedAt: 0,
    ...partial,
  };
}

describe('deckCover', () => {
  it('Magic: designated commander wins, with exact-printing art_crop', () => {
    const deck = magicDeck({
      commanderId: 'krenko',
      entries: [{ definitionId: 'atraxa', quantity: 1 }],
      definitions: {
        krenko: magicDef({
          id: 'krenko',
          name: 'Krenko, Mob Boss',
          isLegendary: true,
          canBeCommander: true,
          setCode: 'M13',
          collectorNumber: '138',
        }),
        atraxa: magicDef({
          id: 'atraxa',
          name: "Atraxa, Praetors' Voice",
          isLegendary: true,
          canBeCommander: true,
        }),
      },
    });
    expect(chooseEdhDeckCover(deck)).toBe(
      'https://api.scryfall.com/cards/m13/138?format=image&version=art_crop',
    );
  });

  it('Magic: without commander, first legendary that can be commander', () => {
    const deck = magicDeck({
      entries: [
        { definitionId: 'land', quantity: 1 },
        { definitionId: 'legendary-spell', quantity: 1 },
        { definitionId: 'vivi', quantity: 1 },
      ],
      definitions: {
        land: magicDef({ id: 'land', name: 'Island', isLand: true, isCreature: false }),
        'legendary-spell': magicDef({
          id: 'legendary-spell',
          name: 'Legendary Sorcery',
          isLegendary: true,
          canBeCommander: false,
          isCreature: false,
        }),
        vivi: magicDef({
          id: 'vivi',
          name: 'Vivi Ornitier',
          isLegendary: true,
          canBeCommander: true,
        }),
      },
    });
    expect(chooseEdhDeckCover(deck)).toContain(encodeURIComponent('Vivi Ornitier'));
  });

  it('Magic: old deck without saved cover resolves at display time', () => {
    const deck = magicDeck({
      commanderId: 'edgar',
      definitions: {
        edgar: magicDef({ id: 'edgar', name: 'Edgar Markov', isLegendary: true, canBeCommander: true }),
      },
    });
    expect(deck.coverArtUrl).toBeUndefined();
    expect(resolveEdhDeckCover(deck)).toContain(encodeURIComponent('Edgar Markov'));
    expect(resolveEdhDeckCover({ ...deck, coverArtUrl: 'https://example.test/cover.jpg' })).toBe(
      'https://example.test/cover.jpg',
    );
  });

  it('One Piece: leader art via Worker proxy', () => {
    const deck: OpSavedDeck = {
      id: 'custom-op',
      name: 'Custom OP',
      leaderCode: 'OP01-016',
      entries: [],
      definitions: {},
      updatedAt: 0,
    };
    expect(chooseOpDeckCover(deck)).toBe('/api/onepiece/image/OP01-016');
  });

  it('Lorcana: highest-cost Character, ties by copies then lore', () => {
    const def = (partial: Partial<LorcanaCardDefinition> & { id: string }): LorcanaCardDefinition =>
      ({
        name: partial.id,
        fullName: partial.id,
        ink: 'Amber',
        inkable: true,
        cost: 1,
        type: 'Character',
        classifications: [],
        keywords: [],
        text: '',
        imageUris: { large: `https://example.test/${partial.id}.avif` },
        ...partial,
      }) as LorcanaCardDefinition;
    const deck: LorcanaSavedDeck = {
      id: 'custom-lor',
      name: 'Custom Lorcana',
      entries: [
        { definitionId: 'big-song', quantity: 4 },
        { definitionId: 'elsa', quantity: 2 },
        { definitionId: 'demona', quantity: 4 },
        { definitionId: 'mickey', quantity: 4 },
      ],
      definitions: {
        'big-song': def({ id: 'big-song', type: 'Action', cost: 9 }),
        elsa: def({ id: 'elsa', cost: 8, lore: 3 }),
        demona: def({ id: 'demona', cost: 8, lore: 2 }),
        mickey: def({ id: 'mickey', cost: 5, lore: 4 }),
      },
      updatedAt: 0,
    };
    // Cost 8 tie between Elsa (2 copies) and Demona (4 copies): copies win.
    expect(chooseLorcanaDeckCover(deck)).toBe('https://example.test/demona.avif');
  });

  it('Gundam: highest-Level Unit, ties by cost then AP; pilots ignored', () => {
    const def = (partial: Partial<GundamCardDefinition> & { code: string }): GundamCardDefinition =>
      ({
        name: partial.code,
        type: 'unit',
        color: 'Blue',
        level: 1,
        cost: 1,
        ap: 1,
        hp: 1,
        traits: [],
        linkRefs: [],
        keywords: [],
        timings: [],
        effectText: '',
        imageUrl: `/api/gundam/image/${partial.code}`,
        ...partial,
      }) as GundamCardDefinition;
    const deck: GundamSavedDeck = {
      id: 'custom-gundam',
      name: 'Custom Gundam',
      colors: ['Blue'],
      entries: [
        { code: 'PILOT-1', quantity: 4 },
        { code: 'GD01-001', quantity: 4 },
        { code: 'GD05-002', quantity: 2 },
        { code: 'GD05-017', quantity: 2 },
      ],
      definitions: {
        'PILOT-1': def({ code: 'PILOT-1', type: 'pilot', level: 9, cost: 9, ap: 9 }),
        'GD01-001': def({ code: 'GD01-001', level: 5, cost: 3, ap: 4 }),
        'GD05-002': def({ code: 'GD05-002', level: 8, cost: 5, ap: 6 }),
        'GD05-017': def({ code: 'GD05-017', level: 8, cost: 5, ap: 7 }),
      },
      updatedAt: 0,
    };
    expect(chooseGundamDeckCover(deck)).toBe('/api/gundam/image/GD05-017');
  });
});
