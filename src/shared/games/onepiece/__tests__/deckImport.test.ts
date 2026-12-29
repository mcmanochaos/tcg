import { describe, expect, it } from 'vitest';
import {
  OP_BUILTIN_CATALOG,
  createFallbackOpCardDefinition,
  getOpImageProxyUrl,
  isValidOpCardCode,
  normalizeOpCardCode,
  parseRawOpCard,
} from '../cardCatalog.ts';
import { formatOpDecklistText, parseOpDecklist } from '../deckParser.ts';
import { validateOpDeck } from '../rules.ts';
import { OP_STARTER_DECKS } from '../starterDecks.ts';

describe('One Piece deck importer, parser & catalog (Fase 2)', () => {
  it('parses OPTCGSim and Limitless formats with comments, blank lines, and optional headers', () => {
    const raw = `
# My Red Luffy deck
// Exported from Limitless / OPTCGSim

Leader
1xST01-001

Deck
4xOP01-016
4 OP01-025 Roronoa Zoro
2xST01-011
2 ST01-011 Roronoa Zoro
invalid line without code

Sideboard
2xOP01-013
`;
    const parsed = parseOpDecklist(raw, OP_BUILTIN_CATALOG);
    expect(parsed.leaderCode).toBe('ST01-001');
    expect(parsed.entries).toHaveLength(3);
    expect(parsed.entries.find((e) => e.code === 'OP01-016')?.quantity).toBe(4);
    expect(parsed.entries.find((e) => e.code === 'OP01-025')?.quantity).toBe(4);
    expect(parsed.entries.find((e) => e.code === 'OP01-025')?.nameHint).toBe('Roronoa Zoro');
    // Duplicate ST01-011 lines merged cleanly (2 + 2 = 4)
    expect(parsed.entries.find((e) => e.code === 'ST01-011')?.quantity).toBe(4);
    // Sideboard ignored
    expect(parsed.entries.find((e) => e.code === 'OP01-013')).toBeUndefined();
    // Invalid line reported as warning
    expect(parsed.warnings.some((w) => w.includes('invalid line'))).toBe(true);
  });

  it('auto-detects Leader by catalog category or first 1x entry without headers', () => {
    const byCategory = parseOpDecklist(`4xOP01-016\n1xOP01-001\n4xST01-006`, OP_BUILTIN_CATALOG);
    expect(byCategory.leaderCode).toBe('OP01-001');
    expect(byCategory.entries.some((e) => e.code === 'OP01-001')).toBe(false);

    const byFirstSingle = parseOpDecklist(`1xZZ99-001\n4xZZ99-002`, {});
    expect(byFirstSingle.leaderCode).toBe('ZZ99-001');
    expect(byFirstSingle.entries).toHaveLength(1);
    expect(byFirstSingle.entries[0].code).toBe('ZZ99-002');
  });

  it('round-trips Starter Deck export (`4xCODE`) through parser and validates 100%', () => {
    const luffyDeck = OP_STARTER_DECKS[0];
    const text = formatOpDecklistText(luffyDeck);
    expect(text).toContain('1xST01-001');
    expect(text).toContain('4xST01-006');

    const parsed = parseOpDecklist(text, OP_BUILTIN_CATALOG);
    expect(parsed.leaderCode).toBe('ST01-001');
    const leaderDef = OP_BUILTIN_CATALOG[parsed.leaderCode!];
    const val = validateOpDeck(
      leaderDef,
      parsed.entries.map((e) => ({ definition: OP_BUILTIN_CATALOG[e.code], quantity: e.quantity })),
    );
    expect(val.valid).toBe(true);
    expect(val.totalCards).toBe(50);
  });

  it('catches invalid parsed decks (wrong size, >4 copies, off-color cards)', () => {
    const invalidRaw = `1xST01-001
5xST01-006
4xST02-004`;
    const parsed = parseOpDecklist(invalidRaw, OP_BUILTIN_CATALOG);
    const val = validateOpDeck(
      OP_BUILTIN_CATALOG[parsed.leaderCode!],
      parsed.entries.map((e) => ({ definition: OP_BUILTIN_CATALOG[e.code], quantity: e.quantity })),
    );
    expect(val.valid).toBe(false);
    expect(val.issues.some((i) => i.code === 'deck_size')).toBe(true);
    expect(val.issues.some((i) => i.code === 'too_many_copies')).toBe(true);
    expect(val.issues.some((i) => i.code === 'color_identity')).toBe(true);
  });

  it('normalizes codes, parses raw OPTCG API payloads, and builds safe offline fallbacks', () => {
    expect(normalizeOpCardCode('  st01-001 ')).toBe('ST01-001');
    expect(isValidOpCardCode('OP01-016')).toBe(true);
    expect(isValidOpCardCode('bad code')).toBe(false);
    expect(getOpImageProxyUrl('st01-001')).toBe('/api/onepiece/image/ST01-001');

    const parsed = parseRawOpCard({
      card_set_id: 'op01-025',
      card_name: 'Roronoa Zoro (OP01-025)',
      card_type: 'Character',
      card_color: 'Red',
      card_cost: '3',
      card_power: '5000',
      counter_amount: null,
      sub_types: 'Supernovas / Straw Hat Crew',
      card_text: '[Rush] (This card can attack on the turn in which it is played.)\n[Trigger] Draw 1 card.',
    });
    expect(parsed.code).toBe('OP01-025');
    expect(parsed.name).toBe('Roronoa Zoro');
    expect(parsed.cost).toBe(3);
    expect(parsed.power).toBe(5000);
    expect(parsed.keywords).toContain('rush');
    expect(parsed.triggerText).toContain('[Trigger]');
    expect(parsed.imageUrl).toBe('/api/onepiece/image/OP01-025');

    const fb = createFallbackOpCardDefinition('op99-999', 'Mystery Pirate', false);
    expect(fb.code).toBe('OP99-999');
    expect(fb.name).toBe('Mystery Pirate');
    expect(fb.effectText).toContain('modo texto');
  });

  it('assigns cached image proxy URLs to all Starter Deck cards', () => {
    for (const deck of OP_STARTER_DECKS) {
      for (const def of Object.values(deck.definitions)) {
        expect(def.imageUrl).toBe(`/api/onepiece/image/${encodeURIComponent(def.code)}`);
      }
    }
  });
});
