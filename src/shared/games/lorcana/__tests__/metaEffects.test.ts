import { describe, expect, it } from 'vitest';
import {
  applyLorcanaAction,
  createInitialLorcanaState,
  sanitizeLorcanaStateForPlayer,
} from '../engine.ts';
import { LORCANA_META_DECKS } from '../metaDecks.ts';
import { getLegalChallengeTargets } from '../rules.ts';
import type {
  LorcanaCardDefinition,
  LorcanaGameState,
} from '../types.ts';

const DEFS: Record<string, LorcanaCardDefinition> = {};
for (const deck of LORCANA_META_DECKS) {
  for (const def of Object.values(deck.definitions)) DEFS[def.fullName] = def;
}
const def = (name: string) => {
  const d = DEFS[name];
  if (!d) throw new Error(`missing def ${name}`);
  return d;
};

function setup(): LorcanaGameState {
  const state = createInitialLorcanaState({
    seats: [
      { playerId: 'p1', name: 'Alice', isBot: false, isHost: true, ready: true, connected: true },
      { playerId: 'p2', name: 'Bob', isBot: false, isHost: false, ready: true, connected: true },
    ],
    decksByPlayerId: { p1: LORCANA_META_DECKS[0], p2: LORCANA_META_DECKS[1] },
    mode: 'multiplayer',
    rng: () => 0.42,
    now: 1000,
  });
  for (const p of Object.values(state.players)) {
    p.mulliganDone = true;
    p.zones.hand = [];
  }
  state.activePlayerId = 'p1';
  state.phase = 'main';
  return state;
}

let seq = 0;
function inject(
  state: LorcanaGameState,
  ownerId: string,
  name: string,
  zone: 'hand' | 'play' | 'inkwell' | 'discard',
  opts?: { exerted?: boolean; drying?: boolean; damageMarked?: number },
): string {
  const d = def(name);
  const id = `t${++seq}`;
  state.definitions[d.id] = d;
  state.cards[id] = {
    instanceId: id,
    definitionId: d.id,
    ownerId,
    zone,
    exerted: opts?.exerted ?? false,
    drying: opts?.drying ?? false,
    damageMarked: opts?.damageMarked ?? 0,
    locationId: null,
    tempStrengthBonus: 0,
  };
  state.players[ownerId].zones[zone].push(id);
  return id;
}
function ink(state: LorcanaGameState, ownerId: string, count: number) {
  for (let i = 0; i < count; i++) inject(state, ownerId, 'Mushu - Stealthy Dragon', 'inkwell');
}

describe('Lorcana meta mechanics', () => {
  it('Sing Together: Circle of Life revives a character from discard for free', () => {
    let state = setup();
    const circle = inject(state, 'p1', 'Circle of Life', 'hand');
    const vanessa = inject(state, 'p1', 'Ursula - Vanessa', 'play'); // Singer 4
    const angel = inject(state, 'p1', 'Angel - Siren Singer', 'play'); // Singer 3
    const small = inject(state, 'p1', 'Tod - All Alone', 'play'); // cost 2
    const dead = inject(state, 'p1', 'Prince Phillip - Vanquisher of Foes', 'discard');
    state = applyLorcanaAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: circle,
      singerInstanceIds: [vanessa, angel, small],
    }, 2000).state;
    expect(state.cards[vanessa].exerted).toBe(true);
    expect(state.pendingChoice?.kind).toBe('play_from_discard');
    state = applyLorcanaAction(state, 'p1', { type: 'resolve_choice', cardIds: [dead] }, 2001).state;
    expect(state.cards[dead].zone).toBe('play');
    expect(state.cards[dead].drying).toBe(true);
    expect(state.pendingChoice).toBeNull();
  });

  it('Retro Evolution Device and Junior Woodchuck Guidebook activate', () => {
    let state = setup();
    ink(state, 'p1', 2);
    const device = inject(state, 'p1', 'Retro Evolution Device', 'play');
    const tod = inject(state, 'p1', 'Tod - Clever Fox', 'play'); // cost 2
    const hades = inject(state, 'p1', 'Hades - Looking for a Deal', 'hand'); // cost 4
    state = applyLorcanaAction(state, 'p1', {
      type: 'activate_ability', cardInstanceId: device, effectIndex: 0, targetInstanceId: tod,
    }, 2000).state;
    expect(state.cards[tod].zone).toBe('discard');
    expect(state.pendingChoice?.kind).toBe('play_from_hand');
    state = applyLorcanaAction(state, 'p1', { type: 'resolve_choice', cardIds: [hades] }, 2001).state;
    expect(state.cards[hades].zone).toBe('play');

    const guidebook = inject(state, 'p1', 'Junior Woodchuck Guidebook', 'play');
    const handBefore = state.players.p1.zones.hand.length;
    state = applyLorcanaAction(state, 'p1', {
      type: 'activate_ability', cardInstanceId: guidebook, effectIndex: 0,
    }, 2002).state;
    expect(state.cards[guidebook].zone).toBe('discard');
    expect(state.players.p1.zones.hand.length).toBe(handBefore + 2);
  });

  it('Boost puts the top card under Cheshire Cat and moves damage', () => {
    let state = setup();
    ink(state, 'p1', 2);
    const cheshire = inject(state, 'p1', 'Cheshire Cat - Inexplicable', 'play', { damageMarked: 2 });
    const foe = inject(state, 'p2', 'Mushu - Stealthy Dragon', 'play');
    const deckBefore = state.players.p1.zones.deck.length;
    state = applyLorcanaAction(state, 'p1', {
      type: 'activate_ability', cardInstanceId: cheshire, effectIndex: 0, targetInstanceId: foe,
    }, 2000).state;
    expect(state.players.p1.zones.deck.length).toBe(deckBefore - 1);
    expect(state.cards[cheshire].stackedUnderIds?.length).toBe(1);
    expect(state.cards[cheshire].damageMarked).toBe(0);
    // 2 damage moved onto Mushu (willpower 2) banishes it.
    expect(state.cards[foe].zone).toBe('discard');
  });

  it('Judy Hopps - Lead Detective grants Alert and Resist +2 to Detectives on your turn', () => {
    const state = setup();
    inject(state, 'p1', 'Judy Hopps - Lead Detective', 'play');
    const detective = inject(state, 'p1', 'Judy Hopps - Always Vigilant', 'play');
    const evasive = inject(state, 'p2', 'Mushu - Stealthy Dragon', 'play', { exerted: true });
    const targets = getLegalChallengeTargets(state, 'p1', state.cards[detective]);
    expect(targets).toContain(evasive); // Alert challenges Evasive
    // Mushu strength 3 vs Resist +2: only 1 damage back.
    const after = applyLorcanaAction(state, 'p1', {
      type: 'challenge', attackerId: detective, targetId: evasive,
    }, 2000).state;
    expect(after.cards[detective].damageMarked).toBe(1);
  });

  it('opponent-hand discard is a private pending choice', () => {
    let state = setup();
    ink(state, 'p1', 4);
    inject(state, 'p1', 'Judy Hopps - Always Vigilant', 'play'); // another Detective
    const elisa = inject(state, 'p1', 'Elisa Maza - Hardworking Detective', 'hand');
    const foeCard = inject(state, 'p2', 'Circle of Life', 'hand');
    inject(state, 'p2', 'Tod - All Alone', 'hand');
    state = applyLorcanaAction(state, 'p1', { type: 'play_card', cardInstanceId: elisa }, 2000).state;
    expect(state.pendingChoice?.kind).toBe('opponent_discard');
    // The opponent does not see the revealed hand choice.
    expect(sanitizeLorcanaStateForPlayer(state, 'p2').pendingChoice).toBeNull();
    expect(sanitizeLorcanaStateForPlayer(state, 'p1').pendingChoice?.cardIds).toContain(foeCard);
    state = applyLorcanaAction(state, 'p1', { type: 'resolve_choice', cardIds: [foeCard] }, 2001).state;
    expect(state.cards[foeCard].zone).toBe('discard');
  });

  it('Prince Phillip banishes all damaged opposing characters', () => {
    let state = setup();
    ink(state, 'p1', 9);
    const phillip = inject(state, 'p1', 'Prince Phillip - Vanquisher of Foes', 'hand');
    const hurt = inject(state, 'p2', 'Mushu - Stealthy Dragon', 'play', { damageMarked: 1 });
    const healthy = inject(state, 'p2', 'Tod - All Alone', 'play');
    state = applyLorcanaAction(state, 'p1', { type: 'play_card', cardInstanceId: phillip }, 2000).state;
    expect(state.cards[hurt].zone).toBe('discard');
    expect(state.cards[healthy].zone).toBe('play');
  });

  it('Demona exerts opposing characters, draws to 3, and Stone by Day blocks readying', () => {
    let state = setup();
    ink(state, 'p1', 6);
    const demona = inject(state, 'p1', 'Demona - Scourge of the Wyvern Clan', 'hand');
    const foe = inject(state, 'p2', 'Mushu - Stealthy Dragon', 'play');
    state = applyLorcanaAction(state, 'p1', { type: 'play_card', cardInstanceId: demona }, 2000).state;
    expect(state.cards[foe].exerted).toBe(true);
    expect(state.players.p1.zones.hand.length).toBe(3);
    // Stone by Day: with 3+ cards in hand at ready, Demona stays exerted.
    state.cards[demona].exerted = true;
    state.activePlayerId = 'p2';
    state = applyLorcanaAction(state, 'p2', { type: 'pass_turn' }, 2001).state;
    expect(state.activePlayerId).toBe('p1');
    expect(state.cards[demona].exerted).toBe(true);
    // Angela in play removes the restriction.
    inject(state, 'p1', 'Angela - Night Warrior', 'play');
    state.activePlayerId = 'p2';
    state.phase = 'main';
    state = applyLorcanaAction(state, 'p2', { type: 'pass_turn' }, 2002).state;
    expect(state.cards[demona].exerted).toBe(false);
  });

  it('Dale deals willpower damage and Flash blocks Rush', () => {
    let state = setup();
    const dale = inject(state, 'p1', 'Dale - Ready for His Shot', 'play');
    const target = inject(state, 'p2', 'Elinor - Renowned Diplomat', 'play', { exerted: true });
    state = applyLorcanaAction(state, 'p1', {
      type: 'challenge', attackerId: dale, targetId: target,
    }, 2000).state;
    // Dale willpower 6 (strength 1): Elinor willpower 5 is banished.
    expect(state.cards[target].zone).toBe('discard');

    const flashState = setup();
    inject(flashState, 'p2', 'Flash - Efficient Clerk', 'play');
    const rusher = inject(flashState, 'p1', 'Taran - Magically Armed', 'play', { drying: true });
    const foe = inject(flashState, 'p2', 'Tod - All Alone', 'play', { exerted: true });
    const after = applyLorcanaAction(flashState, 'p1', {
      type: 'challenge', attackerId: rusher, targetId: foe,
    }, 2000).state;
    expect(after.cards[rusher].exerted).toBe(false); // challenge refused
  });

  it('cost reductions: Grandmother Willow and Akood et Emuti', () => {
    let state = setup();
    ink(state, 'p1', 6);
    inject(state, 'p1', 'Grandmother Willow - Ancient Advisor', 'play');
    const judy = inject(state, 'p1', 'Judy Hopps - Lead Detective', 'hand'); // cost 6, Willow -1
    state = applyLorcanaAction(state, 'p1', { type: 'play_card', cardInstanceId: judy }, 2000).state;
    expect(state.cards[judy].zone).toBe('play');
    const readyInk = state.players.p1.zones.inkwell.filter((cid) => !state.cards[cid].exerted);
    expect(readyInk.length).toBe(1); // paid 5 of 6

    let state2 = setup();
    ink(state2, 'p1', 3);
    const akood = inject(state2, 'p1', 'Akood et Emuti', 'hand');
    const tod = inject(state2, 'p1', 'Tod - All Alone', 'hand'); // cost 2, -2 = 0
    state2 = applyLorcanaAction(state2, 'p1', { type: 'play_card', cardInstanceId: akood }, 2000).state;
    state2 = applyLorcanaAction(state2, 'p1', { type: 'play_card', cardInstanceId: tod }, 2001).state;
    expect(state2.cards[tod].zone).toBe('play');
  });

  it('optional effects never auto-target when the player declines', () => {
    let state = setup();
    ink(state, 'p1', 2);
    const francine = inject(state, 'p1', 'Francine - Eyeing the Evidence', 'hand');
    const foe = inject(state, 'p2', 'Mushu - Stealthy Dragon', 'play');
    // No targetInstanceId: "you may exert" is declined.
    state = applyLorcanaAction(state, 'p1', { type: 'play_card', cardInstanceId: francine }, 2000).state;
    expect(state.cards[foe].exerted).toBe(false);
  });

  it('end-of-turn: Nick Wilde - Toy Drive Officer draws after playing 2 characters', () => {
    let state = setup();
    inject(state, 'p1', 'Nick Wilde - Toy Drive Officer', 'play');
    state.players.p1.charactersPlayedThisTurn = 2;
    const handBefore = state.players.p1.zones.hand.length;
    state = applyLorcanaAction(state, 'p1', { type: 'pass_turn' }, 2000).state;
    expect(state.players.p1.zones.hand.length).toBe(handBefore + 1);
  });

  it('Judy Day Camp ramps only after playing another character this turn', () => {
    let state = setup();
    ink(state, 'p1', 3);
    const camp = inject(state, 'p1', 'Judy Hopps - Day Camp Instructor', 'hand');
    inject(state, 'p1', 'Tod - All Alone', 'discard');
    const inkBefore = state.players.p1.zones.inkwell.length;
    state = applyLorcanaAction(state, 'p1', { type: 'play_card', cardInstanceId: camp }, 2000).state;
    expect(state.players.p1.zones.inkwell.length).toBe(inkBefore);

    let state2 = setup();
    ink(state2, 'p1', 3);
    state2.players.p1.charactersPlayedThisTurn = 1; // played another character
    inject(state2, 'p1', 'Judy Hopps - Always Vigilant', 'play');
    const camp2 = inject(state2, 'p1', 'Judy Hopps - Day Camp Instructor', 'hand');
    inject(state2, 'p1', 'Tod - All Alone', 'discard');
    const inkBefore2 = state2.players.p1.zones.inkwell.length;
    state2 = applyLorcanaAction(state2, 'p1', { type: 'play_card', cardInstanceId: camp2 }, 2000).state;
    // Lend a Paw: top of deck into inkwell exerted.
    expect(state2.players.p1.zones.inkwell.length).toBe(inkBefore2 + 1);
  });
});
