import { describe, expect, it } from 'vitest';
import {
  getLorcanaCardImageUrl,
  mergeLorcanaCardData,
  parseLorcastCard,
  type RawLorcastCard,
} from '../cardCatalog.ts';
import { formatLorcanaDecklistText, parseLorcanaDecklist } from '../deckParser.ts';
import { validateLorcanaDeck } from '../rules.ts';
import type { LorcanaCardDefinition, LorcanaInk, LorcanaSavedDeck } from '../types.ts';

function makeDef(
  idx: number,
  overrides: Partial<LorcanaCardDefinition> = {},
): LorcanaCardDefinition {
  const name = overrides.name ?? `Card ${idx}`;
  const version = overrides.version ?? `V${idx}`;
  const fullName = overrides.fullName ?? (version ? `${name} - ${version}` : name);
  return {
    id: `card-${idx}`,
    name,
    version,
    fullName,
    ink: 'Amber' as LorcanaInk,
    inkable: true,
    cost: 2,
    type: 'Character',
    classifications: ['Storyborn'],
    strength: 2,
    willpower: 2,
    lore: 1,
    keywords: [],
    text: '',
    legalities: { core: 'legal' },
    ...overrides,
  };
}

describe('parseLorcanaDecklist', () => {
  it('parses Dreamborn.ink, Lorcania, and plain text entries while ignoring comments and headers', () => {
    const raw = `
# Meu Deck de Teste
// exportado do Dreamborn.ink

Deck
Characters (12)
4 Mickey Mouse - Brave Little Tailor
4x Elsa - Spirit of Winter
4 Aladdin - Heroic Outlaw (1-104)

Actions:
2 Dragon Fire [1-130]

Locations
2 The Queen's Castle - Mirror Chamber (3) 67
`;

    const parsed = parseLorcanaDecklist(raw);
    expect(parsed.warnings).toEqual([]);
    expect(parsed.entries).toHaveLength(5);

    expect(parsed.entries[0]).toEqual({
      quantity: 4,
      name: 'Mickey Mouse',
      version: 'Brave Little Tailor',
      fullName: 'Mickey Mouse - Brave Little Tailor',
      setCode: undefined,
      collectorNumber: undefined,
    });
    expect(parsed.entries[1]).toEqual({
      quantity: 4,
      name: 'Elsa',
      version: 'Spirit of Winter',
      fullName: 'Elsa - Spirit of Winter',
      setCode: undefined,
      collectorNumber: undefined,
    });
    expect(parsed.entries[2]).toEqual({
      quantity: 4,
      name: 'Aladdin',
      version: 'Heroic Outlaw',
      fullName: 'Aladdin - Heroic Outlaw',
      setCode: '1',
      collectorNumber: '104',
    });
    expect(parsed.entries[3]).toEqual({
      quantity: 2,
      name: 'Dragon Fire',
      version: undefined,
      fullName: 'Dragon Fire',
      setCode: '1',
      collectorNumber: '130',
    });
    expect(parsed.entries[4]).toEqual({
      quantity: 2,
      name: "The Queen's Castle",
      version: 'Mirror Chamber',
      fullName: "The Queen's Castle - Mirror Chamber",
      setCode: '3',
      collectorNumber: '67',
    });
  });

  it('merges duplicate lines and warns on unrecognized lines', () => {
    const parsed = parseLorcanaDecklist(`
2 Elsa - Spirit of Winter
2x Elsa - Spirit of Winter (1-42)
linha sem quantidade
`);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0].quantity).toBe(4);
    expect(parsed.entries[0].setCode).toBe('1');
    expect(parsed.entries[0].collectorNumber).toBe('42');
    expect(parsed.warnings).toHaveLength(1);
  });

  it('formats saved decks as `qty Nome - Versão`', () => {
    const defA = makeDef(1, { name: 'Mickey Mouse', version: 'True Friend', fullName: 'Mickey Mouse - True Friend' });
    const defB = makeDef(2, { name: 'Dragon Fire', version: undefined, fullName: 'Dragon Fire', type: 'Action' });
    const deck: LorcanaSavedDeck = {
      id: 'd1',
      name: 'Teste',
      entries: [
        { definitionId: defA.id, quantity: 4 },
        { definitionId: defB.id, quantity: 3 },
      ],
      definitions: { [defA.id]: defA, [defB.id]: defB },
      updatedAt: 0,
    };

    expect(formatLorcanaDecklistText(deck)).toBe('4 Mickey Mouse - True Friend\n3 Dragon Fire');
  });
});

describe('parseLorcastCard', () => {
  it('maps inkwell, AVIF image_uris.digital, move_cost, keywords, and legalities.core', () => {
    const rawLocation: RawLorcastCard = {
      id: 'loc-1',
      name: "The Queen's Castle",
      version: 'Mirror Chamber',
      ink: 'Amethyst',
      inkwell: true,
      cost: 4,
      type: ['Location'],
      classifications: [],
      willpower: 7,
      lore: 2,
      move_cost: 2,
      text: 'At the start of your turn, draw a card for each character here.',
      collector_number: '67',
      set: { code: '3' },
      legalities: { core: 'legal' },
      image_uris: {
        digital: {
          small: 'https://cards.lorcast.io/card/digital/small/loc-1.avif',
          normal: 'https://cards.lorcast.io/card/digital/normal/loc-1.avif',
          large: 'https://cards.lorcast.io/card/digital/large/loc-1.avif',
        },
      },
    };

    const parsed = parseLorcastCard(rawLocation);
    expect(parsed).not.toBeNull();
    expect(parsed?.fullName).toBe("The Queen's Castle - Mirror Chamber");
    expect(parsed?.ink).toBe('Amethyst');
    expect(parsed?.inkable).toBe(true);
    expect(parsed?.type).toBe('Location');
    expect(parsed?.moveCost).toBe(2);
    expect(parsed?.legalities?.core).toBe('legal');
    expect(parsed?.setCode).toBe('3');
    expect(parsed?.collectorNumber).toBe('67');
    expect(parsed?.imageUris).toEqual({
      small: 'https://cards.lorcast.io/card/digital/small/loc-1.avif',
      normal: 'https://cards.lorcast.io/card/digital/normal/loc-1.avif',
      large: 'https://cards.lorcast.io/card/digital/large/loc-1.avif',
    });
    expect(getLorcanaCardImageUrl(parsed!, 'small')).toContain('/small/');
    expect(getLorcanaCardImageUrl(parsed!, 'normal')).toContain('/normal/');
    expect(getLorcanaCardImageUrl(parsed!, 'large')).toContain('/large/');
  });

  it('maps Song arrays, inkwell=false, and keyword values (Challenger/Resist/Singer)', () => {
    const rawSong: RawLorcastCard = {
      id: 'song-1',
      name: 'Be Prepared',
      ink: 'Ruby',
      inkwell: false,
      cost: 7,
      type: ['Action', 'Song'],
      text: 'Banish all characters.',
      legalities: { core: 'legal' },
    };
    const song = parseLorcastCard(rawSong);
    expect(song?.type).toBe('Song');
    expect(song?.inkable).toBe(false);

    const rawChar: RawLorcastCard = {
      id: 'char-1',
      name: 'Beast',
      version: 'Wolfsbane',
      ink: 'Emerald',
      inkwell: true,
      cost: 5,
      type: ['Character'],
      keywords: ['Rush', 'Resist', 'Challenger', 'Singer'],
      text: 'Rush. Resist +1. Challenger +2. Singer 5.',
    };
    const char = parseLorcastCard(rawChar);
    expect(char?.keywords).toEqual(expect.arrayContaining(['rush', 'resist', 'challenger', 'singer']));
    expect(char?.keywordValues).toEqual({ resist: 1, challenger: 2, singer: 5 });
  });

  it('preserves starter deck ID and onPlayEffect when merging fetched Lorcast data', () => {
    const starter = makeDef(99, {
      id: 'lor-maleficent-sorceress',
      fullName: 'Maleficent - Sorceress',
      onPlayEffect: { type: 'draw', count: 1 },
      legalities: undefined,
    });
    const fetched = parseLorcastCard({
      id: 'lorcast-uuid-123',
      name: 'Maleficent',
      version: 'Sorceress',
      ink: 'Amethyst',
      inkwell: true,
      cost: 3,
      type: ['Character'],
      legalities: { core: 'legal' },
      image_uris: {
        digital: {
          small: 'https://cards.lorcast.io/small.avif',
          normal: 'https://cards.lorcast.io/normal.avif',
          large: 'https://cards.lorcast.io/large.avif',
        },
      },
    })!;

    const merged = mergeLorcanaCardData(fetched, starter);
    expect(merged.id).toBe('lor-maleficent-sorceress');
    expect(merged.onPlayEffect).toEqual({ type: 'draw', count: 1 });
    expect(merged.imageUris?.large).toBe('https://cards.lorcast.io/large.avif');
    expect(merged.legalities?.core).toBe('legal');
  });
});

describe('validateLorcanaDeck (Phase 2 legality & inkable counts)', () => {
  it('validates a 60-card 2-ink legal deck and counts inkable vs uninkable', () => {
    const entries = Array.from({ length: 15 }, (_, i) => ({
      definition: makeDef(i, {
        ink: i < 8 ? 'Amber' : 'Amethyst',
        inkable: i < 12,
        legalities: { core: 'legal' },
      }),
      quantity: 4,
    }));

    const result = validateLorcanaDeck(entries);
    expect(result.valid).toBe(true);
    expect(result.totalCards).toBe(60);
    expect(result.inks).toEqual(['Amber', 'Amethyst']);
    expect(result.inkableCount).toBe(48);
    expect(result.uninkableCount).toBe(12);
    expect(result.issues).toEqual([]);
  });

  it('flags banned and not_legal cards in Core format as errors', () => {
    const entries = [
      ...Array.from({ length: 13 }, (_, i) => ({
        definition: makeDef(i, { legalities: { core: 'legal' } }),
        quantity: 4,
      })),
      {
        definition: makeDef(13, { fullName: 'Hiram Flaversham - Toymaker', legalities: { core: 'banned' } }),
        quantity: 4,
      },
      {
        definition: makeDef(14, { fullName: 'Fortisphere', legalities: { core: 'not_legal' } }),
        quantity: 4,
      },
    ];

    const result = validateLorcanaDeck(entries);
    expect(result.valid).toBe(false);
    const illegalIssues = result.issues.filter((i) => i.code === 'illegal_card');
    expect(illegalIssues).toHaveLength(2);
    expect(illegalIssues[0].message).toContain('banida');
    expect(illegalIssues[1].message).toContain('não é legal');
  });

  it('emits a mild warning when legalities metadata is missing', () => {
    const entries = Array.from({ length: 15 }, (_, i) => ({
      definition: makeDef(i, { legalities: undefined }),
      quantity: 4,
    }));

    const result = validateLorcanaDeck(entries);
    expect(result.valid).toBe(true);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].level).toBe('warning');
    expect(result.issues[0].code).toBe('unverified_legality');
    expect(result.issues[0].message).toContain('Legalidade não verificada');
  });

  it('rejects decks under 60 cards, with 3 inks, or with 5 copies', () => {
    const tooFew = validateLorcanaDeck([{ definition: makeDef(1), quantity: 4 }]);
    expect(tooFew.valid).toBe(false);
    expect(tooFew.issues.some((i) => i.code === 'deck_size')).toBe(true);

    const threeInks = validateLorcanaDeck([
      { definition: makeDef(1, { ink: 'Amber' }), quantity: 20 },
      { definition: makeDef(2, { ink: 'Amethyst' }), quantity: 20 },
      { definition: makeDef(3, { ink: 'Ruby' }), quantity: 20 },
    ]);
    expect(threeInks.valid).toBe(false);
    expect(threeInks.issues.some((i) => i.code === 'too_many_inks')).toBe(true);
    expect(threeInks.issues.some((i) => i.code === 'too_many_copies')).toBe(true);
  });
});
