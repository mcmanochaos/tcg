import { describe, expect, it } from 'vitest';
import { OP_BUILTIN_CATALOG } from '../cardCatalog.ts';
import { OP_STRUCTURED_EFFECTS } from '../effects.ts';

/**
 * Regression guard: builtin card data must match the printed card for its code
 * (image is served by code, so a wrong name/cost/power/counter here means the
 * card plays as a different card than the one shown). Values cross-checked
 * against optcgapi.com on 2026-12-29, after a live match exposed ST01-011
 * (Brook) playing as a 3-cost 5000 [Rush] "Roronoa Zoro" with no Counter.
 * [code, name, category, cost, power, counter]
 */
const EXPECTED: Array<[string, string, string, number, number, number]> = [
  ['ST01-004', 'Sanji', 'character', 2, 4000, 0],
  ['ST01-006', 'Tony Tony.Chopper', 'character', 1, 1000, 0],
  ['ST01-011', 'Brook', 'character', 2, 3000, 2000],
  ['ST01-013', 'Roronoa Zoro', 'character', 3, 5000, 0],
  ['ST01-016', 'Diable Jambe', 'event', 1, 0, 0],
  ['ST02-002', 'Vito', 'character', 3, 5000, 1000],
  ['ST02-004', 'Capone"Gang"Bege', 'character', 1, 1000, 0],
  ['ST02-006', 'Koby', 'character', 4, 6000, 1000],
  ['ST02-007', 'Jewelry Bonney', 'character', 1, 1000, 1000],
  ['ST02-008', 'Scratchmen Apoo', 'character', 2, 3000, 2000],
  ['ST02-017', 'Straw Sword', 'event', 2, 0, 0],
  ['OP01-058', 'Punk Gibson', 'event', 2, 0, 0],
  ['ST03-005', 'Dracule Mihawk', 'character', 4, 5000, 2000],
  ['ST03-008', 'Trafalgar Law', 'character', 1, 1000, 0],
  ['ST03-010', 'Bartholomew Kuma', 'character', 2, 3000, 0],
  ['ST03-012', 'Pacifista', 'character', 4, 6000, 1000],
  ['ST03-013', 'Boa Hancock', 'character', 3, 1000, 1000],
  ['ST03-014', 'Marshall.D.Teach', 'character', 4, 4000, 1000],
  ['ST04-010', "Who's.Who", 'character', 3, 3000, 0],
  ['ST06-008', 'Hina', 'character', 3, 5000, 0],
  ['ST06-010', 'Helmeppo', 'character', 2, 3000, 1000],
  ['ST07-004', 'Charlotte Snack', 'character', 5, 6000, 0],
  ['ST07-008', 'Charlotte Pudding', 'character', 2, 3000, 2000],
  ['ST07-009', "Charlotte Mont-d'Or", 'character', 3, 4000, 1000],
  ['ST07-011', 'Zeus', 'character', 3, 3000, 1000],
  ['ST07-012', 'Baron Tamago', 'character', 4, 6000, 1000],
];

describe('builtin One Piece card data matches the printed card', () => {
  it.each(EXPECTED)('%s is %s (%s, cost %i, power %i, counter %i)', (code, name, category, cost, power, counter) => {
    const def = OP_BUILTIN_CATALOG[code];
    expect(def, code).toBeDefined();
    expect(def.name).toBe(name);
    expect(def.category).toBe(category);
    expect(def.cost).toBe(cost);
    expect(def.power).toBe(power);
    expect(def.counter ?? 0).toBe(counter);
  });

  it('does not grant keywords the printed card does not have', () => {
    // Brook has no [Rush]; ST01 Zoro has no [Double Attack];
    // Killer / Hawkins / Doflamingo / Baron Tamago are not [Blocker]/[Banish].
    expect(OP_BUILTIN_CATALOG['ST01-011'].keywords).toEqual([]);
    expect(OP_BUILTIN_CATALOG['ST01-013'].keywords).toEqual([]);
    expect(OP_BUILTIN_CATALOG['ST02-005'].keywords).toEqual([]);
    expect(OP_BUILTIN_CATALOG['ST02-010'].keywords).toEqual([]);
    expect(OP_BUILTIN_CATALOG['ST03-009'].keywords).toEqual([]);
    expect(OP_BUILTIN_CATALOG['ST07-012'].keywords).toEqual([]);
  });

  it('Punk Gibson is a +4000 Counter event, not a draw stage', () => {
    const def = OP_BUILTIN_CATALOG['OP01-058'];
    expect(def.counterEventPower).toBe(4000);
    expect(def.onPlayEffects ?? []).toEqual([]);
    expect(OP_STRUCTURED_EFFECTS['OP01-058']).toBeUndefined();
  });

  it('Diable Jambe carries its real text and real structured effects (no invented +2000)', () => {
    const def = OP_BUILTIN_CATALOG['ST01-016'];
    expect(def.effectText).toContain('cannot activate [Blocker]');
    expect(def.onPlayEffects ?? []).toEqual([]);
    const specs = OP_STRUCTURED_EFFECTS['ST01-016'];
    expect(specs?.map((s) => s.timing)).toEqual(['on_play', 'trigger']);
    expect(specs?.[0].effects).toEqual([{ type: 'blocker_lock' }]);
    expect(specs?.[1].effects).toEqual([{ type: 'ko_blocker', maxCost: 3 }]);
  });
});
