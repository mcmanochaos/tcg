import { describe, expect, it } from 'vitest';
import { parseDecklist } from '../deckParser.ts';

describe('deckParser', () => {
  it('parses Moxfield format with Commander, Deck, sets, collector numbers and foil markers', () => {
    const raw = `
      // Comment line
      Commander
      1 Krenko, Mob Boss (CMM) 235 *F*

      Deck
      1x Sol Ring (CMM) 410
      1 Arcane Signet (CMM) 365 *E*
      36 Mountain (MOM) 280
    `;
    const parsed = parseDecklist(raw);
    expect(parsed.commanderEntries).toHaveLength(1);
    expect(parsed.commanderEntries[0]).toMatchObject({
      quantity: 1,
      name: 'Krenko, Mob Boss',
      setCode: 'cmm',
      collectorNumber: '235',
    });

    expect(parsed.mainboardEntries).toHaveLength(3);
    expect(parsed.mainboardEntries[0]).toMatchObject({ quantity: 1, name: 'Sol Ring', setCode: 'cmm', collectorNumber: '410' });
    expect(parsed.mainboardEntries[1]).toMatchObject({ quantity: 1, name: 'Arcane Signet', setCode: 'cmm', collectorNumber: '365' });
    expect(parsed.mainboardEntries[2]).toMatchObject({ quantity: 36, name: 'Mountain', setCode: 'mom', collectorNumber: '280' });
  });

  it('parses Archidekt tags and #!Commander marker', () => {
    const raw = `
      1 Teysa Karlov (RNA) 212 #!Commander
      1 Cultivate [M21] 177 [Ramp] ^Have^
      1 Swords to Plowshares (CMM) 65 [Removal]
    `;
    const parsed = parseDecklist(raw);
    expect(parsed.commanderEntries).toHaveLength(1);
    expect(parsed.commanderEntries[0].name).toBe('Teysa Karlov');
    expect(parsed.mainboardEntries[0]).toMatchObject({ name: 'Cultivate', setCode: 'm21', collectorNumber: '177' });
    expect(parsed.mainboardEntries[1]).toMatchObject({ name: 'Swords to Plowshares', setCode: 'cmm', collectorNumber: '65' });
  });

  it('parses MTGA format and separates Sideboard with informational warning', () => {
    const raw = `
      Commander
      1 Talrand, Sky Summoner (2X2) 64

      Deck
      1 Counterspell (MH2) 267
      35 Island (DMU) 265

      Sideboard
      1 Negate (DMU) 58
    `;
    const parsed = parseDecklist(raw);
    expect(parsed.commanderEntries).toHaveLength(1);
    expect(parsed.mainboardEntries).toHaveLength(2);
    expect(parsed.sideboardEntries).toHaveLength(1);
    expect(parsed.warnings.some((w) => w.includes('Sideboard'))).toBe(true);
  });

  it('recognizes *CMDR* inline flag', () => {
    const parsed = parseDecklist('1 Goreclaw, Terror of Qal Sisma *CMDR*\n1 Forest');
    expect(parsed.commanderEntries).toHaveLength(1);
    expect(parsed.commanderEntries[0].name).toBe('Goreclaw, Terror of Qal Sisma');
  });
});
