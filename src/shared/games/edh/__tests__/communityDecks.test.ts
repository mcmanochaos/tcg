import { describe, expect, it } from 'vitest';
import { executeSafeBotStep, needsBotStep } from '../botAI.ts';
import { COMMUNITY_DECKS } from '../communityDecks.ts';
import { createInitialEdhState } from '../engine.ts';
import { STARTER_DECKS } from '../starterDecks.ts';

const BASICS = new Set(['plains', 'island', 'swamp', 'mountain', 'forest', 'wastes']);
// Cartas que as regras permitem em qualquer quantidade.
const ANY_NUMBER = new Set([
  'relentless rats',
  'rat colony',
  'shadowborn apostle',
  'persistent petitioners',
  'dragon\u2019s approach',
  "dragon's approach",
  'slime against humanity',
  'tempest hawk',
  'seven dwarves',
  'nazgûl',
  'hare apparent',
]);

function deckTotal(deck: (typeof COMMUNITY_DECKS)[number]): number {
  const main = deck.entries.reduce((sum, e) => sum + e.quantity, 0);
  return main + (deck.commanderId ? 1 : 0);
}

describe('community decks (EDH + Standard)', () => {
  it('ships 10 EDH and 10 Standard decks, all flagged as community', () => {
    const edh = COMMUNITY_DECKS.filter((d) => d.formatId === 'commander');
    const standard = COMMUNITY_DECKS.filter((d) => d.formatId === 'standard');
    expect(edh).toHaveLength(10);
    expect(standard).toHaveLength(10);
    for (const deck of COMMUNITY_DECKS) {
      expect(deck.isCommunity).toBe(true);
      expect(deck.isStarter).toBeFalsy();
      expect(deck.sourceLabel).toBeTruthy();
      expect(deck.name.trim().length).toBeGreaterThan(0);
    }
    const ids = new Set(COMMUNITY_DECKS.map((d) => d.id));
    expect(ids.size).toBe(COMMUNITY_DECKS.length);
  });

  it('every EDH deck has exactly 100 cards with commander and is singleton', () => {
    for (const deck of COMMUNITY_DECKS.filter((d) => d.formatId === 'commander')) {
      expect(deck.commanderId, deck.name).toBeTruthy();
      expect(deck.definitions[deck.commanderId], deck.name).toBeTruthy();
      expect(deckTotal(deck), deck.name).toBe(100);
      const seen = new Set<string>();
      for (const entry of deck.entries) {
        const def = deck.definitions[entry.definitionId];
        expect(def, `${deck.name}: ${entry.definitionId}`).toBeTruthy();
        expect(def.name.trim().length).toBeGreaterThan(0);
        const key = def.name.toLowerCase();
        expect(seen.has(key), `${deck.name}: duplicada ${def.name}`).toBe(false);
        seen.add(key);
        if (!BASICS.has(key) && !ANY_NUMBER.has(key)) {
          expect(entry.quantity, `${deck.name}: ${def.name}`).toBe(1);
        }
      }
      expect(seen.has(deck.definitions[deck.commanderId].name.toLowerCase())).toBe(false);
    }
  });

  it('every Standard deck has exactly 60 cards, no commander, max 4 copies', () => {
    for (const deck of COMMUNITY_DECKS.filter((d) => d.formatId === 'standard')) {
      expect(deck.commanderId, deck.name).toBe('');
      expect(deckTotal(deck), deck.name).toBe(60);
      for (const entry of deck.entries) {
        const def = deck.definitions[entry.definitionId];
        expect(def, `${deck.name}: ${entry.definitionId}`).toBeTruthy();
        expect(def.name.trim().length).toBeGreaterThan(0);
        if (!BASICS.has(def.name.toLowerCase())) {
          expect(entry.quantity, `${deck.name}: ${def.name}`).toBeLessThanOrEqual(4);
        }
      }
    }
  });

  it('starts a bot match with a community EDH deck', () => {
    const community = COMMUNITY_DECKS.find((d) => d.formatId === 'commander')!;
    let state = createInitialEdhState({
      seats: [
        { playerId: 'b1', name: 'Bot Comunidade', isBot: true, isHost: true, ready: true, connected: true },
        { playerId: 'b2', name: 'Bot Krenko', isBot: true, isHost: false, ready: true, connected: true },
      ],
      decksByPlayerId: { b1: community, b2: STARTER_DECKS[0] },
      formatId: 'commander',
      mode: 'bots',
      rng: () => 0.42,
      now: 1000,
    });

    expect(state.players.b1.life).toBe(40);
    expect(state.players.b1.zones.commandZone).toHaveLength(1);
    expect(state.players.b1.zones.hand).toHaveLength(7);
    expect(state.players.b1.zones.library).toHaveLength(92);

    let steps = 0;
    while (steps < 80 && !state.winnerId) {
      const check = needsBotStep(state);
      if (!check.shouldAct || !check.botId) break;
      state = executeSafeBotStep(state, check.botId, 1000 + steps * 1000).state;
      steps += 1;
    }
    expect(steps).toBeGreaterThan(0);
  });

  it('starts a 1v1 bot match with a community Standard deck (20 life, no commander)', () => {
    const standard = COMMUNITY_DECKS.find((d) => d.formatId === 'standard')!;
    let state = createInitialEdhState({
      seats: [
        { playerId: 'b1', name: 'Bot STD 1', isBot: true, isHost: true, ready: true, connected: true },
        { playerId: 'b2', name: 'Bot STD 2', isBot: true, isHost: false, ready: true, connected: true },
      ],
      decksByPlayerId: { b1: standard, b2: standard },
      formatId: 'standard',
      mode: 'bots',
      rng: () => 0.42,
      now: 1000,
    });

    expect(state.players.b1.life).toBe(20);
    expect(state.players.b1.zones.commandZone).toHaveLength(0);
    expect(state.players.b1.commanderIds).toHaveLength(0);
    expect(state.players.b1.zones.hand).toHaveLength(7);
    expect(state.players.b1.zones.library).toHaveLength(53);

    let steps = 0;
    while (steps < 80 && !state.winnerId) {
      const check = needsBotStep(state);
      if (!check.shouldAct || !check.botId) break;
      state = executeSafeBotStep(state, check.botId, 1000 + steps * 1000).state;
      steps += 1;
    }
    expect(steps).toBeGreaterThan(0);
  });
});
