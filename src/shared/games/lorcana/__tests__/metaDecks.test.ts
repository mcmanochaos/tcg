import { describe, expect, it } from 'vitest';
import fixture from './lorcastFixture.json';
import { LORCANA_META_DECKS } from '../metaDecks.ts';
import { LORCANA_BANNED_CARDS, validateLorcanaSavedDeck } from '../rules.ts';
import { getLorcanaStarterDeckById, LORCANA_STARTER_DECKS } from '../starterDecks.ts';
import type { LorcanaSavedDeck } from '../types.ts';

/**
 * The 5 builtin decks are real Core Constructed tournament lists
 * (DLC Tampa 18-20/12/2026 + Comic Con Chattanooga CCQ 07/11/2026),
 * transcribed in the research file. Card data is audited against the
 * Lorcast API fixture (lorcastFixture.json, captured 2026-12-30).
 */
const EXPECTED_DECKLISTS: [number, string][][] = [
  [
    [
      2,
      "Aladdin - Doing His Part"
    ],
    [
      3,
      "Angel - Experiment 624"
    ],
    [
      3,
      "Angela - Night Warrior"
    ],
    [
      2,
      "Bobby Zimuruski - Spray Cheese Kid"
    ],
    [
      4,
      "Elinor - Renowned Diplomat"
    ],
    [
      2,
      "Flash - Efficient Clerk"
    ],
    [
      2,
      "Francine - Eyeing the Evidence"
    ],
    [
      2,
      "Gaetan Moliere - Clever Burrower"
    ],
    [
      3,
      "Max Goof - Rebellious Teen"
    ],
    [
      4,
      "Mushu - Stealthy Dragon"
    ],
    [
      4,
      "Paradise Falls - Exotic Destination"
    ],
    [
      4,
      "Pegasus - Gift for Hercules"
    ],
    [
      4,
      "Strength of a Raging Fire"
    ],
    [
      4,
      "Tod - All Alone"
    ],
    [
      4,
      "Touch the Sky"
    ],
    [
      4,
      "Ursula - Deceiver"
    ],
    [
      4,
      "Vixey - Forest Friend"
    ],
    [
      4,
      "White Rabbit - Late Again"
    ],
    [
      1,
      "Woolter & Jesse - Bellwether's Henchmen"
    ]
  ],
  [
    [
      4,
      "Akood et Emuti"
    ],
    [
      2,
      "Aladdin - Doing His Part"
    ],
    [
      4,
      "Angel - Siren Singer"
    ],
    [
      4,
      "Aurora - Delightful Musician"
    ],
    [
      4,
      "Circle of Life"
    ],
    [
      2,
      "Don Karnage - Debonair Pirate"
    ],
    [
      4,
      "Malicious, Mean, and Scary"
    ],
    [
      3,
      "Max Goof - Chart Topper"
    ],
    [
      2,
      "Max Goof - Karaoke Star"
    ],
    [
      4,
      "Max Goof - Rebellious Teen"
    ],
    [
      4,
      "Meilin Lee - Losing Control"
    ],
    [
      4,
      "Milo Thatch - Getting His Hands Dirty"
    ],
    [
      4,
      "Prince Phillip - Vanquisher of Foes"
    ],
    [
      4,
      "Strike a Good Match"
    ],
    [
      3,
      "To Wither a Flower"
    ],
    [
      4,
      "Tod - Clever Fox"
    ],
    [
      4,
      "Ursula - Vanessa"
    ]
  ],
  [
    [
      4,
      "Besties, Assemble!"
    ],
    [
      2,
      "Daisy Duck - Ghost Finder"
    ],
    [
      2,
      "Darkwing Duck - Drake Mallard"
    ],
    [
      2,
      "Eilonwy - Princess of Llyr"
    ],
    [
      4,
      "Elisa Maza - Hardworking Detective"
    ],
    [
      2,
      "Fangmeyer - Icy Officer"
    ],
    [
      4,
      "Gaston - Superior Archer"
    ],
    [
      4,
      "Grandmother Willow - Ancient Advisor"
    ],
    [
      4,
      "Higgins - Undercover Officer"
    ],
    [
      4,
      "Judy Hopps - Always Vigilant"
    ],
    [
      4,
      "Judy Hopps - Day Camp Instructor"
    ],
    [
      2,
      "Judy Hopps - Helpful Officer"
    ],
    [
      4,
      "Judy Hopps - Lead Detective"
    ],
    [
      1,
      "Judy Hopps - On the Case"
    ],
    [
      4,
      "Judy Hopps - Uncovering Clues"
    ],
    [
      2,
      "Mickey Mouse - Expedition Leader"
    ],
    [
      3,
      "Mowgli - Man Cub"
    ],
    [
      4,
      "Nick Wilde - Providing Backup"
    ],
    [
      4,
      "Nick Wilde - Toy Drive Officer"
    ]
  ],
  [
    [
      4,
      "Besties, Assemble!"
    ],
    [
      4,
      "Cheshire Cat - Inexplicable"
    ],
    [
      2,
      "Dale - Ready for His Shot"
    ],
    [
      3,
      "Demona - Imperious Spellcaster"
    ],
    [
      4,
      "Demona - Scourge of the Wyvern Clan"
    ],
    [
      3,
      "Gaston - Superior Archer"
    ],
    [
      3,
      "Goliath - Transformed Warrior"
    ],
    [
      4,
      "Grandmother Willow - Ancient Advisor"
    ],
    [
      4,
      "Hades - Looking for a Deal"
    ],
    [
      4,
      "Hamm - Piggy Bank"
    ],
    [
      4,
      "Isis Vanderchill - Ice Queen of St. Canard"
    ],
    [
      4,
      "Lionheart - Incumbent Mayor"
    ],
    [
      4,
      "Luisa Madrigal - Pushing Through"
    ],
    [
      4,
      "Merlin's Shop and Smithy - Magical Market"
    ],
    [
      2,
      "Mowgli - Man Cub"
    ],
    [
      4,
      "Rafiki - Mystical Fighter"
    ],
    [
      3,
      "The Horseman Strikes!"
    ]
  ],
  [
    [
      4,
      "Don Karnage - Khan's Courier"
    ],
    [
      4,
      "Aladdin - Doing His Part"
    ],
    [
      4,
      "Elsa - Exploring the Unknown"
    ],
    [
      2,
      "Lenny - Toy Binoculars"
    ],
    [
      4,
      "Tod - Clever Fox"
    ],
    [
      4,
      "Aladdin & Genie - Mischievous Pals"
    ],
    [
      4,
      "Hades - Looking for a Deal"
    ],
    [
      2,
      "Taran - Magically Armed"
    ],
    [
      3,
      "Don Karnage - Debonair Pirate"
    ],
    [
      4,
      "Milo Thatch - Getting His Hands Dirty"
    ],
    [
      4,
      "Prince Phillip - Vanquisher of Foes"
    ],
    [
      4,
      "Junior Woodchuck Guidebook"
    ],
    [
      4,
      "Retro Evolution Device"
    ],
    [
      4,
      "Strike a Good Match"
    ],
    [
      4,
      "Malicious, Mean, and Scary"
    ],
    [
      3,
      "To Wither a Flower"
    ],
    [
      2,
      "Everyone Knows Juanita"
    ]
  ]
];

interface FixtureCard {
  name: string;
  version: string | null;
  ink: string;
  inkwell: boolean;
  cost: number;
  type: string[];
  classifications: string[] | null;
  strength: number | null;
  willpower: number | null;
  lore: number | null;
  move_cost: number | null;
  text: string | null;
  keywords: string[];
  collector_number: string;
  set: { code: string };
  printings: { set: string; collectorNumber: string; rarity: string; core: string }[];
}
const FIXTURE = fixture as unknown as Record<string, FixtureCard>;

describe('Lorcana meta decks', () => {
  it('ships the 5 tournament decks with sources, 60 cards and 2 inks each', () => {
    expect(LORCANA_META_DECKS).toHaveLength(5);
    for (const [i, deck] of LORCANA_META_DECKS.entries()) {
      expect(deck.isBuiltin).toBe(true);
      expect(deck.isStarter).toBe(false);
      expect(deck.source).toMatch(/^https:\/\//);
      expect(deck.sourceLabel).toBeTruthy();
      const total = deck.entries.reduce((sum, e) => sum + e.quantity, 0);
      expect(total, deck.name).toBe(60);
      const inks = new Set(
        deck.entries.map((e) => deck.definitions[e.definitionId].ink),
      );
      expect(inks.size, deck.name).toBe(2);
      // Exact transcription of the researched lists (case-insensitive:
      // Lorcast capitalizes "Strike A Good Match").
      const actual = deck.entries
        .map((e) => [e.quantity, deck.definitions[e.definitionId].fullName.toLowerCase()] as const)
        .sort((a, b) => a[1].localeCompare(b[1]));
      const expected = EXPECTED_DECKLISTS[i]
        .map(([q, n]) => [q, n.toLowerCase()] as const)
        .sort((a, b) => a[1].localeCompare(b[1]));
      expect(actual, deck.name).toEqual(expected);
      const validation = validateLorcanaSavedDeck(deck);
      expect(validation.issues.filter((x) => x.level === 'error'), deck.name).toEqual([]);
      expect(validation.valid).toBe(true);
    }
  });

  it('keeps distinct versions of the same character as separate cards', () => {
    const detectives = LORCANA_META_DECKS[2];
    const judys = detectives.entries.filter((e) =>
      detectives.definitions[e.definitionId].fullName.startsWith('Judy Hopps'),
    );
    // 6 distinct Judy Hopps versions, 19 copies total, each <= 4.
    expect(judys).toHaveLength(6);
    expect(judys.reduce((s, e) => s + e.quantity, 0)).toBe(19);
    for (const e of judys) expect(e.quantity).toBeLessThanOrEqual(4);
    const retro = LORCANA_META_DECKS[4];
    const karnages = retro.entries.filter((e) =>
      retro.definitions[e.definitionId].fullName.startsWith('Don Karnage'),
    );
    expect(karnages).toHaveLength(2);
  });

  it('audits every card against the Lorcast fixture with a legal Core printing', () => {
    const seen = new Set<string>();
    for (const deck of LORCANA_META_DECKS) {
      for (const entry of deck.entries) {
        const def = deck.definitions[entry.definitionId];
        if (seen.has(def.fullName)) continue;
        seen.add(def.fullName);
        const fx = FIXTURE[def.fullName];
        expect(fx, def.fullName).toBeTruthy();
        expect(def.name).toBe(fx.name);
        expect(def.version || null).toBe(fx.version);
        expect(def.ink).toBe(fx.ink);
        expect(def.inkable).toBe(fx.inkwell);
        expect(def.cost).toBe(fx.cost);
        expect(fx.type).toContain(def.type === 'Song' ? 'Song' : def.type);
        expect(def.type === 'Song').toBe(fx.type.includes('Song'));
        expect(def.classifications).toEqual(fx.classifications ?? []);
        expect(def.strength ?? null).toBe(fx.strength);
        expect(def.willpower ?? null).toBe(fx.willpower);
        expect(def.lore ?? null).toBe(fx.lore);
        expect(def.moveCost ?? null).toBe(fx.move_cost);
        expect(def.text).toBe(fx.text ?? '');
        expect(def.setCode).toBe(fx.set.code);
        expect(def.collectorNumber).toBe(fx.collector_number);
        expect(def.legalities?.core).toBe('legal');
        // Chosen printing is in Core rotation (sets 9-14)...
        const setNumber = Number(fx.set.code);
        expect(setNumber).toBeGreaterThanOrEqual(9);
        expect(setNumber).toBeLessThanOrEqual(14);
        // ...and at least one printing is Core-legal.
        expect(
          fx.printings.some(
            (p) => p.core === 'legal' && Number(p.set) >= 9 && Number(p.set) <= 14,
          ),
          def.fullName,
        ).toBe(true);
        expect(def.imageUris?.normal).toContain('.avif');
      }
    }
    expect(seen.size).toBe(74);
  });

  it('keeps starter decks as legacy: ids still resolve, not builtin-listed', () => {
    for (const starter of LORCANA_STARTER_DECKS) {
      expect(getLorcanaStarterDeckById(starter.id)?.id).toBe(starter.id);
      expect(LORCANA_META_DECKS.some((d) => d.id === starter.id)).toBe(false);
    }
  });
});

describe('Lorcana deck validation (enforced)', () => {
  const base = LORCANA_META_DECKS[0];
  const clone = (): LorcanaSavedDeck => JSON.parse(JSON.stringify(base)) as LorcanaSavedDeck;

  it('bans My Adventure Book even though Lorcast still says legal', () => {
    expect(Object.keys(LORCANA_BANNED_CARDS)).toContain('my adventure book');
    const deck = clone();
    const first = deck.entries[0];
    deck.definitions['banned-test'] = {
      ...deck.definitions[first.definitionId],
      id: 'banned-test',
      name: 'My Adventure Book',
      version: undefined,
      fullName: 'My Adventure Book',
      type: 'Item',
      legalities: { core: 'legal' },
    };
    deck.entries.push({ definitionId: 'banned-test', quantity: 1 });
    const v = validateLorcanaSavedDeck(deck);
    expect(v.valid).toBe(false);
    expect(v.issues.some((i) => i.code === 'banned_card')).toBe(true);
  });

  it('rejects fewer than 60 cards, 3 inks, 5 copies and unknown cards', () => {
    const small = clone();
    small.entries[0].quantity -= 1;
    expect(validateLorcanaSavedDeck(small).valid).toBe(false);

    const threeInks = clone();
    const otherInk = Object.values(LORCANA_META_DECKS[1].definitions).find(
      (d) => !Object.values(threeInks.definitions).some((x) => x.ink === d.ink),
    )!;
    threeInks.definitions[otherInk.id] = otherInk;
    threeInks.entries.push({ definitionId: otherInk.id, quantity: 1 });
    const vInks = validateLorcanaSavedDeck(threeInks);
    expect(vInks.issues.some((i) => i.code === 'too_many_inks')).toBe(true);

    const fiveCopies = clone();
    const four = fiveCopies.entries.find((e) => e.quantity === 4)!;
    fiveCopies.entries.push({ definitionId: four.definitionId, quantity: 1 });
    const vCopies = validateLorcanaSavedDeck(fiveCopies);
    expect(vCopies.issues.some((i) => i.code === 'too_many_copies')).toBe(true);

    const unknown = clone();
    const first = unknown.entries[0];
    unknown.definitions['lor-fallback-x'] = {
      ...unknown.definitions[first.definitionId],
      id: 'lor-fallback-x',
    };
    unknown.entries.push({ definitionId: 'lor-fallback-x', quantity: 1 });
    const vUnknown = validateLorcanaSavedDeck(unknown);
    expect(vUnknown.issues.some((i) => i.code === 'unknown_card')).toBe(true);
  });
});
