import { describe, expect, it } from 'vitest';
import fixture from './optcgApiFixture.json';
import { OP_INERT_EFFECTS, OP_STRUCTURED_EFFECTS } from '../effects.ts';
import { OP_META_DECKS } from '../metaDecks.ts';
import { OP_BANNED_CARDS, OP_BANNED_PAIRS, validateOpSavedDeck } from '../rules.ts';

interface FixtureCard {
  card_name: string;
  card_type: string;
  card_color: string;
  card_cost: string | number | null;
  card_power: string | number | null;
  counter_amount: string | number | null;
  life: string | number | null;
  sub_types: string | null;
}

const TYPE_MAP: Record<string, string> = {
  Leader: 'leader',
  Character: 'character',
  Event: 'event',
  Stage: 'stage',
};

/**
 * Regression audit: every card in the 5 OP-18 meta decks must match the
 * optcgapi.com fixture (fetched 2026-12-30) on name, type, color, cost,
 * power, counter and leader life. Documented API quirks:
 * - OP18-061 Iceburg: fields swapped in the API (power 0, counter 1000,
 *   Water Seven/Galley-La confirmed on optcgdeckexplorer.com).
 * - Names carry printing suffixes in the API ("Buggy (042)").
 */
describe('One Piece meta decks vs optcgapi fixture', () => {
  it('has 5 decks of exactly 50 cards, all valid, with recorded sources', () => {
    expect(OP_META_DECKS).toHaveLength(5);
    expect(OP_META_DECKS.map((d) => d.leaderCode)).toEqual([
      'OP09-042',
      'OP17-039',
      'ST10-002',
      'OP18-021',
      'OP15-058',
    ]);
    for (const deck of OP_META_DECKS) {
      const total = deck.entries.reduce((sum, e) => sum + e.quantity, 0);
      expect(total, deck.name).toBe(50);
      expect(deck.source, deck.name).toMatch(/^https:\/\//);
      expect(deck.sourceLabel, deck.name).toBeTruthy();
      expect(deck.isBuiltin, deck.name).toBe(true);
      const validation = validateOpSavedDeck(deck);
      expect(
        validation.issues.filter((i) => i.level === 'error'),
        deck.name,
      ).toEqual([]);
      expect(validation.valid, deck.name).toBe(true);
    }
  });

  it('matches the fixture on every printed field', () => {
    const seen = new Set<string>();
    for (const deck of OP_META_DECKS) {
      for (const code of [deck.leaderCode, ...deck.entries.map((e) => e.code)]) {
        if (seen.has(code)) continue;
        seen.add(code);
        const def = deck.definitions[code];
        const raw = (fixture as Record<string, FixtureCard>)[code];
        expect(def, code).toBeTruthy();
        expect(raw, code).toBeTruthy();
        expect(def.category, code).toBe(TYPE_MAP[raw.card_type]);
        expect(def.colors, code).toEqual(raw.card_color.split(/\s+/).filter(Boolean));
        expect(def.cost, code).toBe(
          def.category === 'leader' ? 0 : Number.parseInt(String(raw.card_cost ?? 0), 10) || 0,
        );
        if (code === 'OP18-061') {
          // API trocou card_power/sub_types/counter_amount desta carta.
          expect(def.power).toBe(0);
          expect(def.counter).toBe(1000);
          expect(def.traits).toEqual(['Water Seven', 'Galley-La Company']);
        } else {
          expect(def.power, code).toBe(
            def.category === 'event' || def.category === 'stage'
              ? 0
              : Number.parseInt(String(raw.card_power ?? 0), 10) || 0,
          );
          const counter = Number.parseInt(String(raw.counter_amount ?? 0), 10) || 0;
          expect(def.counter ?? 0, code).toBe(def.category === 'event' ? 0 : counter);
        }
        if (def.category === 'leader') {
          expect(def.life, code).toBe(Number.parseInt(String(raw.life ?? 0), 10));
        }
        // Nome sem sufixo de impressão da API.
        expect(raw.card_name, code).toContain(def.name.split('(')[0].trim().split(' ')[0]);
      }
    }
    expect(seen.size).toBe(75);
  });

  it('covers P-107 and PRB02-005 from the API', () => {
    const luffy = OP_META_DECKS[2];
    expect(luffy.definitions['P-107']?.name).toBe('Gol.D.Roger');
    const franky = OP_META_DECKS[3];
    expect(franky.definitions['PRB02-005']?.name).toBe('Monkey.D.Luffy');
  });

  it('enforces the current banlist and banned pairs', () => {
    const base = OP_META_DECKS[0];
    const withBanned = {
      ...base,
      entries: [
        { code: 'OP06-086', quantity: 1 },
        ...base.entries.slice(1),
      ],
      definitions: {
        ...base.definitions,
        'OP06-086': {
          ...base.definitions['OP09-056'],
          code: 'OP06-086',
          name: 'Gecko Moria',
        },
      },
    };
    const bannedResult = validateOpSavedDeck(withBanned);
    expect(bannedResult.valid).toBe(false);
    expect(bannedResult.issues.some((i) => i.code === 'banned_card')).toBe(true);

    const [a, b] = OP_BANNED_PAIRS[0];
    const withPair = {
      ...base,
      leaderCode: base.leaderCode,
      entries: [
        { code: a, quantity: 1 },
        { code: b, quantity: 1 },
        ...base.entries.slice(2),
      ],
      definitions: {
        ...base.definitions,
        [a]: { ...base.definitions['OP09-057'], code: a, name: a },
        [b]: { ...base.definitions['OP09-056'], code: b, name: b },
      },
    };
    const pairResult = validateOpSavedDeck(withPair);
    expect(pairResult.issues.some((i) => i.code === 'banned_pair')).toBe(true);

    // Nenhum deck do meta viola a banlist vigente.
    for (const deck of OP_META_DECKS) {
      const codes = [deck.leaderCode, ...deck.entries.map((e) => e.code)];
      for (const code of codes) expect(OP_BANNED_CARDS[code], code).toBeUndefined();
      for (const [x, y] of OP_BANNED_PAIRS) {
        expect(codes.includes(x) && codes.includes(y), `${x}+${y}`).toBe(false);
      }
    }
  });

  it('documents every meta card effect: structured, counter, passive, vanilla or inert', () => {
    const inertCodes = new Set(OP_INERT_EFFECTS.map((e) => e.code));
    // Passivas dinâmicas implementadas em rules.ts (sem spec estruturada).
    const passiveCodes = new Set(['ST25-002', 'OP07-064']);
    const seen = new Set<string>();
    for (const deck of OP_META_DECKS) {
      for (const code of [deck.leaderCode, ...deck.entries.map((e) => e.code)]) {
        if (seen.has(code)) continue;
        seen.add(code);
        const def = deck.definitions[code];
        const covered =
          (OP_STRUCTURED_EFFECTS[code]?.length ?? 0) > 0 ||
          (def.counterEventPower ?? 0) > 0 ||
          inertCodes.has(code) ||
          passiveCodes.has(code) ||
          def.effectText.trim() === '' ||
          def.keywords.length > 0;
        expect(covered, `${code} ${def.name}`).toBe(true);
      }
    }
    for (const inert of OP_INERT_EFFECTS) {
      expect(inert.reason.length, inert.code).toBeGreaterThan(20);
    }
  });
});
