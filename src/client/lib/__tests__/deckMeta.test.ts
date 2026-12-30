import { describe, expect, it } from 'vitest';
import { COMMUNITY_DECKS } from '../../../shared/games/edh/communityDecks.ts';
import { STARTER_DECKS } from '../../../shared/games/edh/starterDecks.ts';
import { LORCANA_STARTER_DECKS } from '../../../shared/games/lorcana/starterDecks.ts';
import { OP_STARTER_DECKS } from '../../../shared/games/onepiece/starterDecks.ts';
import { GUNDAM_META_DECKS } from '../../../shared/games/gundam/metaDecks.ts';
import {
  EDH_BUILTIN_DECK_META,
  GUNDAM_BUILTIN_DECK_META,
  LORCANA_BUILTIN_DECK_META,
  OP_BUILTIN_DECK_META,
} from '../deckMeta.ts';

/**
 * The home renders deck pickers from light metadata so deck data stays
 * out of the initial bundle. This locks the metadata to the real builtin
 * decks: adding/renaming a starter or community deck must update
 * deckMeta.ts in the same change.
 */
describe('deckMeta builtin metadata', () => {
  it('matches EDH starter + community decks', () => {
    const real = [...STARTER_DECKS, ...COMMUNITY_DECKS];
    expect(EDH_BUILTIN_DECK_META.map((d) => d.id)).toEqual(real.map((d) => d.id));
    for (const [i, meta] of EDH_BUILTIN_DECK_META.entries()) {
      expect(meta.name).toBe(real[i].name);
      expect(meta.description).toBe(real[i].description);
      expect(meta.formatId ?? 'commander').toBe(real[i].formatId ?? 'commander');
      expect(meta.isStarter).toBe(i < STARTER_DECKS.length);
    }
  });

  it('matches One Piece starter decks incl. leader colors/life', () => {
    expect(OP_BUILTIN_DECK_META.map((d) => d.id)).toEqual(OP_STARTER_DECKS.map((d) => d.id));
    for (const [i, meta] of OP_BUILTIN_DECK_META.entries()) {
      const deck = OP_STARTER_DECKS[i];
      const leader = deck.definitions[deck.leaderCode];
      expect(meta.name).toBe(deck.name);
      expect(meta.description).toBe(deck.description);
      expect(meta.leaderColors).toEqual(leader?.colors);
      expect(meta.leaderLife).toBe(leader?.life);
      expect(meta.isStarter).toBe(true);
    }
  });

  it('matches Gundam meta decks incl. colors', () => {
    expect(GUNDAM_BUILTIN_DECK_META.map((d) => d.id)).toEqual(GUNDAM_META_DECKS.map((d) => d.id));
    for (const [i, meta] of GUNDAM_BUILTIN_DECK_META.entries()) {
      expect(meta.name).toBe(GUNDAM_META_DECKS[i].name);
      expect(meta.description).toBe(GUNDAM_META_DECKS[i].description);
      expect(meta.colors).toEqual(GUNDAM_META_DECKS[i].colors);
      expect(meta.isStarter).toBe(false);
    }
  });

  it('matches Lorcana starter decks', () => {
    expect(LORCANA_BUILTIN_DECK_META.map((d) => d.id)).toEqual(
      LORCANA_STARTER_DECKS.map((d) => d.id),
    );
    for (const [i, meta] of LORCANA_BUILTIN_DECK_META.entries()) {
      expect(meta.name).toBe(LORCANA_STARTER_DECKS[i].name);
      expect(meta.description).toBe(LORCANA_STARTER_DECKS[i].description);
      expect(meta.isStarter).toBe(true);
    }
  });
});
