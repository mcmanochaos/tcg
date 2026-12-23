import { describe, expect, it } from 'vitest';
import { validateCommanderDeck } from '../rules.ts';
import { STARTER_CARD_CATALOG, STARTER_DECKS } from '../starterDecks.ts';
import type { CardDefinition } from '../types.ts';

describe('EDH rules validation', () => {
  it('validates all 4 starter decks as legal 100-card singleton decks', () => {
    expect(STARTER_DECKS).toHaveLength(4);
    for (const deck of STARTER_DECKS) {
      const commander = deck.definitions[deck.commanderId];
      const mainEntries = deck.entries.map((e) => ({
        definition: deck.definitions[e.definitionId],
        quantity: e.quantity,
      }));
      const result = validateCommanderDeck(commander, mainEntries);
      expect(result.totalCards, deck.name).toBe(100);
      expect(result.valid, `${deck.name}: ${JSON.stringify(result.issues)}`).toBe(true);
    }
  });

  it('rejects decks with fewer or more than 100 cards', () => {
    const cmd = STARTER_CARD_CATALOG['krenko-mob-boss'];
    const mountain = STARTER_CARD_CATALOG['mountain'];
    const res = validateCommanderDeck(cmd, [{ definition: mountain, quantity: 50 }]);
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.code === 'deck_size')).toBe(true);
  });

  it('rejects duplicate non-basic cards (singleton violation) while allowing basic lands', () => {
    const cmd = STARTER_CARD_CATALOG['krenko-mob-boss'];
    const mountain = STARTER_CARD_CATALOG['mountain'];
    const solRing = STARTER_CARD_CATALOG['sol-ring'];
    const res = validateCommanderDeck(cmd, [
      { definition: mountain, quantity: 97 },
      { definition: solRing, quantity: 2 },
    ]);
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.code === 'duplicate_card' && i.cardName === 'Sol Ring')).toBe(true);
  });

  it('rejects cards outside the commander color identity', () => {
    const cmd = STARTER_CARD_CATALOG['krenko-mob-boss']; // Mono-R
    const counterspell = STARTER_CARD_CATALOG['counterspell']; // U
    const mountain = STARTER_CARD_CATALOG['mountain'];
    const res = validateCommanderDeck(cmd, [
      { definition: mountain, quantity: 98 },
      { definition: counterspell, quantity: 1 },
    ]);
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.code === 'color_identity' && i.cardName === 'Counterspell')).toBe(true);
  });

  it('rejects non-legendary creature as commander', () => {
    const notCmd: CardDefinition = {
      ...STARTER_CARD_CATALOG['lightning-bolt'],
      canBeCommander: false,
    };
    const res = validateCommanderDeck(notCmd, [{ definition: STARTER_CARD_CATALOG['mountain'], quantity: 99 }]);
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.code === 'invalid_commander')).toBe(true);
  });
});
