import { describe, expect, it } from 'vitest';
import { applyLorcanaAction, createInitialLorcanaState } from '../engine.ts';
import { getCardStructuredEffects } from '../effects.ts';
import { canChallengeTarget, canCharacterQuest, hasEffectiveEvasive, hasEffectiveWard } from '../rules.ts';
import { LORCANA_CARD_CATALOG, LORCANA_STARTER_DECKS } from '../starterDecks.ts';
import type { LorcanaCardDefinition, LorcanaGameState } from '../types.ts';

/**
 * Card-data regression lock (audited against LorcanaJSON on 2026-12-29).
 * Starter definitions are hand-written; 12 of 45 diverged from the printed
 * cards (wrong keywords/inkable/moveCost). This table is the printed truth:
 * [fullName, ink, inkable, cost, type, strength, willpower, lore, moveCost, keywords]
 */
const EXPECTED: Array<
  [string, string, boolean, number, string, number | undefined, number | undefined, number | undefined, number | undefined, string[]]
> = [
  ['Mickey Mouse - True Friend', 'Amber', true, 3, 'Character', 3, 3, 2, undefined, []],
  ['Cinderella - Gentle and Kind', 'Amber', true, 4, 'Character', 2, 5, 2, undefined, ['singer']],
  ['Simba - Protective Cub', 'Amber', true, 2, 'Character', 2, 3, 1, undefined, ['bodyguard']],
  ['Goofy - Musketeer', 'Amber', true, 5, 'Character', 3, 6, 1, undefined, ['bodyguard']],
  ['Lilo - Making a Wish', 'Amber', false, 1, 'Character', 1, 1, 2, undefined, []],
  ['Rapunzel - Gifted with Healing', 'Amber', true, 4, 'Character', 1, 5, 2, undefined, []],
  ['Maleficent - Sorceress', 'Amethyst', true, 3, 'Character', 2, 2, 1, undefined, []],
  ['Elsa - Snow Queen', 'Amethyst', true, 3, 'Character', 2, 3, 1, undefined, []],
  ["Pascal - Rapunzel's Companion", 'Amethyst', true, 1, 'Character', 1, 1, 1, undefined, []],
  ['Friends on the Other Side', 'Amethyst', true, 3, 'Song', undefined, undefined, undefined, undefined, []],
  ['Be Our Guest', 'Amber', true, 2, 'Song', undefined, undefined, undefined, undefined, []],
  ['The Queen - Commanding Presence', 'Amber', true, 5, 'Character', 4, 3, 2, undefined, ['shift']],
  ['Magic Broom - Bucket Brigade', 'Amethyst', true, 2, 'Character', 2, 2, 1, undefined, []],
  ['Lantern', 'Amber', false, 2, 'Item', undefined, undefined, undefined, undefined, []],
  ["The Queen's Castle - Mirror Chamber", 'Amethyst', true, 4, 'Location', undefined, 7, 2, 1, []],
  ['Maui - Hero to All', 'Ruby', true, 5, 'Character', 6, 5, 0, undefined, ['reckless', 'rush']],
  ['Aladdin - Street Rat', 'Ruby', true, 3, 'Character', 2, 2, 1, undefined, []],
  ['Mulan - Imperial Soldier', 'Ruby', true, 5, 'Character', 4, 5, 1, undefined, []],
  ['Minnie Mouse - Always Classy', 'Ruby', true, 1, 'Character', 1, 3, 1, undefined, []],
  ['Pongo - Ol Rascal', 'Ruby', true, 4, 'Character', 2, 3, 2, undefined, ['evasive']],
  ['Dragon Fire', 'Ruby', false, 5, 'Action', undefined, undefined, undefined, undefined, []],
  ['Flynn Rider - Charming Rogue', 'Emerald', true, 2, 'Character', 1, 2, 2, undefined, []],
  ['Kuzco - Temperamental Emperor', 'Emerald', false, 5, 'Character', 2, 4, 3, undefined, ['ward']],
  ['Tinker Bell - Most Helpful', 'Emerald', true, 4, 'Character', 2, 3, 2, undefined, ['evasive']],
  ['Genie - On the Job', 'Emerald', false, 6, 'Character', 3, 4, 2, undefined, ['evasive']],
  ['Beast - Wolfsbane', 'Emerald', false, 5, 'Character', 4, 4, 2, undefined, ['rush']],
  ['Gaston - Arrogant Hunter', 'Ruby', true, 2, 'Character', 4, 2, 0, undefined, ['reckless']],
  ['Shield of Virtue', 'Ruby', true, 1, 'Item', undefined, undefined, undefined, undefined, []],
  ['Mother Knows Best', 'Emerald', false, 3, 'Song', undefined, undefined, undefined, undefined, []],
  ['RLS Legacy - Solar Galleon', 'Ruby', false, 4, 'Location', undefined, 8, 2, 3, []],
  ['Develop Your Brain', 'Sapphire', true, 1, 'Action', undefined, undefined, undefined, undefined, []],
  ['Gramma Tala - Storyteller', 'Sapphire', true, 2, 'Character', 1, 1, 1, undefined, []],
  ['One Jump Ahead', 'Sapphire', false, 2, 'Song', undefined, undefined, undefined, undefined, []],
  ['Mickey Mouse - Detective', 'Sapphire', false, 3, 'Character', 1, 3, 1, undefined, []],
  ['Fishbone Quill', 'Sapphire', true, 3, 'Item', undefined, undefined, undefined, undefined, []],
  ['Aurora - Briar Rose', 'Sapphire', true, 4, 'Character', 2, 5, 1, undefined, []],
  ['Aurora - Dreaming Guardian', 'Sapphire', true, 5, 'Character', 3, 5, 2, undefined, ['shift']],
  ["McDuck Manor - Scrooge's Mansion", 'Sapphire', true, 4, 'Location', undefined, 9, 2, 1, []],
  ['Fire the Cannons!', 'Steel', false, 1, 'Action', undefined, undefined, undefined, undefined, []],
  ['Captain Hook - Forceful Duelist', 'Steel', true, 1, 'Character', 1, 2, 1, undefined, ['challenger']],
  ['Smash', 'Steel', true, 3, 'Action', undefined, undefined, undefined, undefined, []],
  ['Hercules - True Hero', 'Steel', true, 3, 'Character', 3, 3, 1, undefined, ['bodyguard']],
  ['Tinker Bell - Tiny Tactician', 'Steel', true, 3, 'Character', 2, 4, 1, undefined, []],
  ['Tinker Bell - Giant Fairy', 'Steel', true, 6, 'Character', 4, 5, 2, undefined, ['shift']],
  ['Cinderella - Stouthearted', 'Steel', true, 7, 'Character', 5, 5, 3, undefined, ['resist', 'shift']],
];

describe('Lorcana starter card data (LorcanaJSON audit)', () => {
  it('matches printed ink/inkable/cost/type/stats/keywords for all 45 cards', () => {
    const byName = new Map(Object.values(LORCANA_CARD_CATALOG).map((d) => [d.fullName, d]));
    expect(byName.size).toBe(45);
    for (const [fullName, ink, inkable, cost, type, strength, willpower, lore, moveCost, keywords] of EXPECTED) {
      const def = byName.get(fullName);
      expect(def, fullName).toBeDefined();
      expect(
        [def!.ink, def!.inkable, def!.cost, def!.type, def!.strength, def!.willpower, def!.lore, def!.moveCost, [...def!.keywords].sort()],
        fullName,
      ).toEqual([ink, inkable, cost, type, strength, willpower, lore, moveCost, keywords]);
    }
  });

  it('has no invented structured effects for audited cards', () => {
    const byName = new Map(Object.values(LORCANA_CARD_CATALOG).map((d) => [d.fullName, d]));
    // Real effects are not implementable with current actions: must stay inert.
    for (const name of [
      'Elsa - Snow Queen',
      'Magic Broom - Bucket Brigade',
      'Lantern',
      'Mulan - Imperial Soldier',
      'Kuzco - Temperamental Emperor',
      'Beast - Wolfsbane',
      'Shield of Virtue',
      'Fishbone Quill',
      'Gramma Tala - Storyteller',
      'Tinker Bell - Tiny Tactician',
      'Tinker Bell - Giant Fairy',
    ]) {
      expect(getCardStructuredEffects(byName.get(name)!), name).toEqual([]);
    }
    // Corrected amounts/triggers.
    const cinderella = getCardStructuredEffects(byName.get('Cinderella - Gentle and Kind')!);
    expect(cinderella).toHaveLength(1);
    expect(cinderella[0].trigger).toBe('activate_exert');
    expect(cinderella[0].action).toEqual({ type: 'heal_damage', amount: 3 });
    const queen = getCardStructuredEffects(byName.get('The Queen - Commanding Presence')!);
    expect(queen[0].action).toEqual({ type: 'power_boost', amount: 4 });
  });
});

function setup2P(): LorcanaGameState {
  const state = createInitialLorcanaState({
    seats: [
      { playerId: 'p1', name: 'Alice', isBot: false, isHost: true, ready: true, connected: true },
      { playerId: 'p2', name: 'Bob', isBot: false, isHost: false, ready: true, connected: true },
    ],
    decksByPlayerId: { p1: LORCANA_STARTER_DECKS[0], p2: LORCANA_STARTER_DECKS[1] },
    mode: 'multiplayer',
    rng: () => 0.42,
    now: 1000,
  });
  // Tests exercise mid-game actions; mulligan lock is covered separately.
  for (const p of Object.values(state.players)) p.mulliganDone = true;
  return state;
}

function inject(
  state: LorcanaGameState,
  ownerId: string,
  instanceId: string,
  def: LorcanaCardDefinition,
  zone: 'hand' | 'play' | 'inkwell',
  opts?: { exerted?: boolean; drying?: boolean },
): void {
  state.definitions[def.id] = def;
  state.cards[instanceId] = {
    instanceId,
    definitionId: def.id,
    ownerId,
    zone,
    exerted: opts?.exerted ?? false,
    drying: opts?.drying ?? false,
    damageMarked: 0,
    locationId: null,
    tempStrengthBonus: 0,
  };
  state.players[ownerId].zones[zone].push(instanceId);
}

describe('Lorcana rules audit fixes', () => {
  it('Rush may challenge while drying but may not quest', () => {
    const state = setup2P();
    const maui = LORCANA_CARD_CATALOG['lor-maui-hero-to-all']; // Rush + Reckless
    const beast = LORCANA_CARD_CATALOG['lor-beast-wolfsbane']; // Rush, lore 2
    const mickey = LORCANA_CARD_CATALOG['lor-mickey-mouse-true-friend'];
    inject(state, 'p1', 'rush-beast', beast, 'play', { drying: true });
    inject(state, 'p1', 'rush-maui', maui, 'play', { drying: true });
    inject(state, 'p2', 'target', mickey, 'play', { exerted: true });
    expect(canCharacterQuest(state, 'p1', state.cards['rush-beast']).ok).toBe(false);
    expect(canChallengeTarget(state, 'p1', state.cards['rush-maui'], state.cards['target']).ok).toBe(true);
  });

  it('Pascal gains Evasive only with another character; Aurora grants Ward to others', () => {
    const state = setup2P();
    const pascal = Object.values(LORCANA_CARD_CATALOG).find((d) => d.name === 'Pascal')!;
    const aurora = LORCANA_CARD_CATALOG['lor-aurora-dreaming-guardian'];
    const mickey = LORCANA_CARD_CATALOG['lor-mickey-mouse-true-friend'];
    inject(state, 'p2', 'pascal', pascal, 'play', { exerted: true });
    expect(hasEffectiveEvasive(state, state.cards['pascal'])).toBe(false);
    inject(state, 'p2', 'ally', mickey, 'play');
    expect(hasEffectiveEvasive(state, state.cards['pascal'])).toBe(true);

    const s2 = setup2P();
    inject(s2, 'p2', 'aurora', aurora, 'play');
    inject(s2, 'p2', 'ally2', mickey, 'play');
    expect(hasEffectiveWard(s2, s2.cards['ally2'])).toBe(true);
    expect(hasEffectiveWard(s2, s2.cards['aurora'])).toBe(false);
  });

  it('Bodyguard does not protect locations from challenges', () => {
    const state = setup2P();
    const simba = LORCANA_CARD_CATALOG['lor-simba-protective-cub'];
    const castle = LORCANA_CARD_CATALOG['lor-the-queen-s-castle-mirror-chamber'];
    const maui = LORCANA_CARD_CATALOG['lor-maui-hero-to-all'];
    inject(state, 'p2', 'bg', simba, 'play', { exerted: true });
    inject(state, 'p2', 'loc', castle, 'play');
    inject(state, 'p1', 'att', maui, 'play');
    const res = applyLorcanaAction(state, 'p1', { type: 'challenge', attackerId: 'att', targetId: 'loc' });
    expect(res.ok).toBe(true);
    expect(res.state.cards['loc'].damageMarked).toBe(6);
  });
});
