import { describe, expect, it } from 'vitest';
import fixture from './gcgApiFixture.json';
import { GUNDAM_META_DECKS } from '../metaDecks.ts';
import { validateGundamSavedDeck } from '../rules.ts';
import { parseGundamDeckText, exportGundamDeckText } from '../deckParser.ts';

interface FixtureCard {
  card_number: string;
  name: string;
  card_type: string;
  color: string | null;
  level: number | null;
  cost: number | null;
  ap: number | null;
  hp: number | null;
  ap_raw: string | null;
  hp_raw: string | null;
  traits: string[];
  link_refs: string[];
  keyword_effects: { keyword: string; value: number | null }[];
  timing_markers: string[];
}

const TYPE_MAP: Record<string, string> = {
  UNIT: 'unit', PILOT: 'pilot', COMMAND: 'command', BASE: 'base',
};

/**
 * Regression audit: every card in the 5 meta decks must match the gcg-api
 * fixture (scraped from Bandai's official card list) on name, type, color,
 * level, cost, AP/HP, traits, link and keywords. This is the test that
 * catches hand-written card data drifting from the printed card.
 */
describe('Gundam meta deck card data vs gcg-api fixture', () => {
  it('has 5 decks of exactly 50 cards, all valid', () => {
    expect(GUNDAM_META_DECKS).toHaveLength(5);
    for (const deck of GUNDAM_META_DECKS) {
      const total = deck.entries.reduce((sum, e) => sum + e.quantity, 0);
      expect(total, deck.name).toBe(50);
      expect(deck.source, deck.name).toBeTruthy();
      const validation = validateGundamSavedDeck(deck);
      expect(validation.issues.filter((i) => i.level === 'error'), deck.name).toEqual([]);
      expect(validation.valid, deck.name).toBe(true);
      expect(deck.colors.length).toBeGreaterThanOrEqual(1);
      expect(deck.colors.length).toBeLessThanOrEqual(2);
    }
  });

  it('matches the fixture on every printed field', () => {
    const seen = new Set<string>();
    for (const deck of GUNDAM_META_DECKS) {
      for (const entry of deck.entries) {
        if (seen.has(entry.code)) continue;
        seen.add(entry.code);
        const def = deck.definitions[entry.code];
        const raw = (fixture as Record<string, FixtureCard>)[entry.code];
        expect(raw, entry.code).toBeTruthy();
        expect(def.name, entry.code).toBe(raw.name);
        expect(def.type, entry.code).toBe(TYPE_MAP[raw.card_type]);
        expect(def.color, entry.code).toBe(raw.color);
        expect(def.level, entry.code).toBe(raw.level);
        expect(def.cost, entry.code).toBe(raw.cost);
        if (raw.card_type === 'PILOT') {
          expect(def.apBonus, entry.code).toBe(Number((raw.ap_raw ?? '+0').slice(1)));
          expect(def.hpBonus, entry.code).toBe(Number((raw.hp_raw ?? '+0').slice(1)));
        } else {
          expect(def.ap, entry.code).toBe(raw.ap);
          expect(def.hp, entry.code).toBe(raw.hp);
        }
        expect(def.traits, entry.code).toEqual(raw.traits);
        expect(def.linkRefs, entry.code).toEqual(raw.link_refs);
        const fixtureKeywords = raw.keyword_effects.map((k) =>
          k.keyword.toLowerCase().replace(' ', '_').replace('-', '_'),
        );
        for (const kw of fixtureKeywords) {
          expect(def.keywords.map((k) => k.keyword), `${entry.code} keyword ${kw}`).toContain(kw);
        }
      }
    }
    expect(seen.size).toBe(69);
  });

  it('round-trips decklist export/import', () => {
    for (const deck of GUNDAM_META_DECKS) {
      const parsed = parseGundamDeckText(exportGundamDeckText(deck));
      expect(parsed.total, deck.name).toBe(50);
      const byCode = new Map(parsed.entries.map((e) => [e.code, e.quantity]));
      for (const entry of deck.entries) {
        expect(byCode.get(entry.code), `${deck.name} ${entry.code}`).toBe(entry.quantity);
      }
    }
  });

  it('parses common decklist formats', () => {
    const parsed = parseGundamDeckText(
      ['4 GD05-002 Strike Freedom Gundam', 'GD05-081 x4', '4x GD01-100', '# header', ''].join('\n'),
    );
    expect(parsed.total).toBe(12);
  });
});
