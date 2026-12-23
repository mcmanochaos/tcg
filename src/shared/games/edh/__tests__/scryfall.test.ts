import { describe, expect, it } from 'vitest';
import {
  SCRYFALL_COLLECTION_BATCH_SIZE,
  SCRYFALL_MIN_DELAY_MS,
  chunkScryfallIdentifiers,
  extractWebpImages,
  getCardImageUrl,
  getCardLookupKeys,
  hasWebpImages,
  isValidWebpImageUrl,
  normalizeCardId,
  parseScryfallCard,
  type RawScryfallCard,
} from '../scryfall.ts';
import {
  STARTER_CARD_CATALOG,
  STARTER_DECKS,
  applyResolvedCardsToStarterDecks,
  getStarterDeckIdentifiers,
} from '../starterDecks.ts';
import type { CardDefinition } from '../types.ts';

describe('scryfall WebP parsing & batching', () => {
  it('enforces batch size 75 and ~500ms minimum delay', () => {
    expect(SCRYFALL_COLLECTION_BATCH_SIZE).toBe(75);
    expect(SCRYFALL_MIN_DELAY_MS).toBe(500);

    const idents = Array.from({ length: 160 }, (_, i) => ({ name: `Card ${i}` }));
    const chunks = chunkScryfallIdentifiers(idents);
    expect(chunks.map((c) => c.length)).toEqual([75, 75, 10]);

    const clamped = chunkScryfallIdentifiers(idents, 999);
    expect(clamped[0]).toHaveLength(75);
  });

  it('extracts ONLY thumb, grid, and display WebP URIs and rejects legacy keys and PNG hotlinks', () => {
    const raw = {
      thumb: 'https://cards.scryfall.io/thumb/front/a/b/abc.webp',
      grid: 'https://cards.scryfall.io/grid/front/a/b/abc.webp',
      display: 'https://cards.scryfall.io/display/front/a/b/abc.webp',
      small: 'https://cards.scryfall.io/small/front/a/b/abc.jpg',
      normal: 'https://cards.scryfall.io/normal/front/a/b/abc.jpg',
      large: 'https://cards.scryfall.io/large/front/a/b/abc.jpg',
      border_crop: 'https://cards.scryfall.io/border_crop/front/a/b/abc.jpg',
      art_crop: 'https://cards.scryfall.io/art_crop/front/a/b/abc.jpg',
      crop: 'https://cards.scryfall.io/crop/front/a/b/abc.webp',
      art: 'https://cards.scryfall.io/art/front/a/b/abc.webp',
      png: 'https://cards.scryfall.io/png/front/a/b/abc.png',
    };

    const extracted = extractWebpImages(raw as Parameters<typeof extractWebpImages>[0]);
    expect(extracted).toEqual({
      thumb: 'https://cards.scryfall.io/thumb/front/a/b/abc.webp',
      grid: 'https://cards.scryfall.io/grid/front/a/b/abc.webp',
      display: 'https://cards.scryfall.io/display/front/a/b/abc.webp',
    });
    expect(Object.keys(extracted ?? {})).toEqual(['thumb', 'grid', 'display']);

    // Rejects PNG hotlinks even if placed inside thumb/grid/display
    expect(isValidWebpImageUrl('https://cards.scryfall.io/png/front/a/b/abc.png')).toBe(false);
    expect(isValidWebpImageUrl('https://cards.scryfall.io/png/front/a/b/abc.png?123')).toBe(false);
    expect(
      extractWebpImages({
        thumb: 'https://cards.scryfall.io/png/front/a/b/abc.png',
        grid: 'https://cards.scryfall.io/grid/front/a/b/abc.webp',
      }),
    ).toEqual({
      grid: 'https://cards.scryfall.io/grid/front/a/b/abc.webp',
    });
  });

  it('parses single-face and double-face cards using WebP image_uris', () => {
    const singleRaw: RawScryfallCard = {
      name: 'Sol Ring',
      mana_cost: '{1}',
      cmc: 1,
      type_line: 'Artifact',
      oracle_text: '{T}: Add {C}{C}.',
      image_uris: {
        thumb: 'https://cards.scryfall.io/thumb/sol.webp',
        grid: 'https://cards.scryfall.io/grid/sol.webp',
        display: 'https://cards.scryfall.io/display/sol.webp',
      },
    };
    const single = parseScryfallCard(singleRaw);
    expect(hasWebpImages(single)).toBe(true);
    expect(getCardImageUrl(single, 0, ['grid', 'thumb'])).toBe(
      'https://cards.scryfall.io/grid/sol.webp',
    );
    expect(getCardImageUrl(single, 0, ['display', 'grid'])).toBe(
      'https://cards.scryfall.io/display/sol.webp',
    );

    const dfcRaw: RawScryfallCard = {
      name: 'Delver of Secrets // Insectile Aberration',
      layout: 'transform',
      cmc: 1,
      type_line: 'Creature — Human Wizard // Creature — Human Insect',
      card_faces: [
        {
          name: 'Delver of Secrets',
          mana_cost: '{U}',
          type_line: 'Creature — Human Wizard',
          oracle_text: 'At the beginning of your upkeep, look at the top card of your library.',
          power: '1',
          toughness: '1',
          image_uris: {
            thumb: 'https://cards.scryfall.io/thumb/front/delver.webp',
            grid: 'https://cards.scryfall.io/grid/front/delver.webp',
            display: 'https://cards.scryfall.io/display/front/delver.webp',
          },
        },
        {
          name: 'Insectile Aberration',
          mana_cost: '',
          type_line: 'Creature — Human Insect',
          oracle_text: 'Flying',
          power: '3',
          toughness: '2',
          image_uris: {
            thumb: 'https://cards.scryfall.io/thumb/back/aberration.webp',
            grid: 'https://cards.scryfall.io/grid/back/aberration.webp',
            display: 'https://cards.scryfall.io/display/back/aberration.webp',
          },
        },
      ],
    };
    const dfc = parseScryfallCard(dfcRaw);
    expect(dfc.faces).toHaveLength(2);
    expect(getCardImageUrl(dfc, 0, ['display'])).toBe(
      'https://cards.scryfall.io/display/front/delver.webp',
    );
    expect(getCardImageUrl(dfc, 1, ['display'])).toBe(
      'https://cards.scryfall.io/display/back/aberration.webp',
    );
    expect(getCardImageUrl(dfc, 1, ['thumb', 'grid'])).toBe(
      'https://cards.scryfall.io/thumb/back/aberration.webp',
    );

    const lookupKeys = getCardLookupKeys(dfc);
    expect(lookupKeys).toContain(normalizeCardId('Delver of Secrets // Insectile Aberration'));
    expect(lookupKeys).toContain(normalizeCardId('Delver of Secrets'));
    expect(lookupKeys).toContain(normalizeCardId('Insectile Aberration'));
  });

  it('collects starter identifiers and hydrates starter definitions while preserving id & effects', () => {
    const talrand = STARTER_DECKS.find((d) => d.id === 'starter-talrand')!;
    const krenko = STARTER_DECKS.find((d) => d.id === 'starter-krenko')!;

    const origSolRingTalrand = talrand.definitions['sol-ring'];
    const origSolRingKrenko = krenko.definitions['sol-ring'];
    const origDelver = talrand.definitions['delver-of-secrets'];
    const origCatalogSolRing = STARTER_CARD_CATALOG['sol-ring'];
    const origCatalogDelver = STARTER_CARD_CATALOG['delver-of-secrets'];

    try {
      const idents = getStarterDeckIdentifiers(['starter-talrand']);
      expect(idents.some((i) => 'name' in i && i.name === 'Sol Ring')).toBe(true);
      expect(idents.some((i) => 'name' in i && i.name === 'Delver of Secrets')).toBe(true);

      const solRingDef = parseScryfallCard({
        name: 'Sol Ring',
        mana_cost: '{1}',
        cmc: 1,
        type_line: 'Artifact',
        oracle_text: '{T}: Add {C}{C}.',
        image_uris: {
          thumb: 'https://cards.scryfall.io/thumb/sol-ring.webp',
          grid: 'https://cards.scryfall.io/grid/sol-ring.webp',
          display: 'https://cards.scryfall.io/display/sol-ring.webp',
        },
      });
      const delverDef = parseScryfallCard({
        name: 'Delver of Secrets // Insectile Aberration',
        layout: 'transform',
        cmc: 1,
        card_faces: [
          {
            name: 'Delver of Secrets',
            mana_cost: '{U}',
            type_line: 'Creature — Human Wizard',
            oracle_text: 'Look at the top card.',
            power: '1',
            toughness: '1',
            image_uris: {
              thumb: 'https://cards.scryfall.io/thumb/front/delver.webp',
              grid: 'https://cards.scryfall.io/grid/front/delver.webp',
              display: 'https://cards.scryfall.io/display/front/delver.webp',
            },
          },
          {
            name: 'Insectile Aberration',
            type_line: 'Creature — Human Insect',
            oracle_text: 'Flying',
            power: '3',
            toughness: '2',
            image_uris: {
              thumb: 'https://cards.scryfall.io/thumb/back/delver.webp',
              grid: 'https://cards.scryfall.io/grid/back/delver.webp',
              display: 'https://cards.scryfall.io/display/back/delver.webp',
            },
          },
        ],
      });

      const resolved = new Map<string, CardDefinition>();
      for (const k of getCardLookupKeys(solRingDef)) resolved.set(k, solRingDef);
      for (const k of getCardLookupKeys(delverDef)) resolved.set(k, delverDef);

      const updatedCount = applyResolvedCardsToStarterDecks(resolved, ['starter-talrand']);
      expect(updatedCount).toBe(2);

      expect(talrand.definitions['sol-ring'].id).toBe('sol-ring');
      expect(talrand.definitions['sol-ring'].effects).toEqual(origSolRingTalrand.effects);
      expect(getCardImageUrl(talrand.definitions['sol-ring'], 0, ['grid'])).toBe(
        'https://cards.scryfall.io/grid/sol-ring.webp',
      );

      expect(talrand.definitions['delver-of-secrets'].id).toBe('delver-of-secrets');
      expect(talrand.definitions['delver-of-secrets'].faces).toHaveLength(2);
      expect(getCardImageUrl(talrand.definitions['delver-of-secrets'], 1, ['display'])).toBe(
        'https://cards.scryfall.io/display/back/delver.webp',
      );

      // Should no longer ask for already hydrated cards
      const remaining = getStarterDeckIdentifiers(['starter-talrand']);
      expect(remaining.some((i) => 'name' in i && i.name === 'Sol Ring')).toBe(false);
      expect(remaining.some((i) => 'name' in i && i.name === 'Delver of Secrets')).toBe(false);

      // Should not have touched Krenko because deckIds filtered to starter-talrand
      expect(krenko.definitions['sol-ring']).toBe(origSolRingKrenko);
    } finally {
      talrand.definitions['sol-ring'] = origSolRingTalrand;
      krenko.definitions['sol-ring'] = origSolRingKrenko;
      talrand.definitions['delver-of-secrets'] = origDelver;
      STARTER_CARD_CATALOG['sol-ring'] = origCatalogSolRing;
      STARTER_CARD_CATALOG['delver-of-secrets'] = origCatalogDelver;
    }
  });
});
