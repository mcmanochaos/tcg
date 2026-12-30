import { describe, expect, it } from 'vitest';
import {
  applyLorcanaAction,
  createInitialLorcanaState,
  sanitizeLorcanaStateForPlayer,
} from '../engine.ts';
import {
  canActivateAbility,
  getReadyInkCount,
  getTotalInkCount,
  getValidLocationsForCharacter,
} from '../rules.ts';
import { LORCANA_CARD_CATALOG, LORCANA_STARTER_DECKS } from '../starterDecks.ts';
import type { LorcanaCardDefinition, LorcanaGameState } from '../types.ts';

/**
 * Regression tests for the 2026-12-30 live-play bug report:
 * 1. Table crash "zones.inkwell is not iterable" (sanitized state cast).
 * 2. Be Our Guest allowed keeping any card / keeping on top.
 * 3. Friends on the Other Side inkable audit (see note in test).
 * 4. Mulligan did not lock game actions.
 * 5. Bodyguard could not enter play exerted.
 */

function setup2P(): LorcanaGameState {
  const state = createInitialLorcanaState({
    seats: [
      { playerId: 'p1', name: 'Alice', isBot: false, isHost: true, ready: true, connected: true },
      { playerId: 'p2', name: 'Bob', isBot: true, isHost: false, ready: true, connected: true },
    ],
    decksByPlayerId: { p1: LORCANA_STARTER_DECKS[0], p2: LORCANA_STARTER_DECKS[1] },
    mode: 'bots',
    rng: () => 0.42,
    now: 1000,
  });
  state.players.p1.mulliganDone = true;
  return state;
}

function inject(
  state: LorcanaGameState,
  ownerId: string,
  instanceId: string,
  def: LorcanaCardDefinition,
  zone: 'hand' | 'play' | 'inkwell' | 'deck',
  opts?: { exerted?: boolean; drying?: boolean; damageMarked?: number },
): void {
  state.definitions[def.id] = def;
  state.cards[instanceId] = {
    instanceId,
    definitionId: def.id,
    ownerId,
    zone,
    exerted: opts?.exerted ?? false,
    drying: opts?.drying ?? false,
    damageMarked: opts?.damageMarked ?? 0,
    locationId: null,
    tempStrengthBonus: 0,
  };
  state.players[ownerId].zones[zone].push(instanceId);
}

function addReadyInk(state: LorcanaGameState, playerId: string, count: number): void {
  const filler = LORCANA_CARD_CATALOG['lor-mickey-mouse-true-friend'];
  for (let i = 0; i < count; i++) {
    inject(state, playerId, `ink-${playerId}-${i}-${Math.random()}`, filler, 'inkwell');
  }
}

describe('bug 1 — sanitized state must not crash ink helpers', () => {
  it('getValidLocationsForCharacter/getReadyInkCount work on the client view', () => {
    const state = setup2P();
    const maleficent = LORCANA_CARD_CATALOG['lor-maleficent-sorceress'];
    const castle = LORCANA_CARD_CATALOG['lor-the-queen-s-castle-mirror-chamber'];
    const tinker = LORCANA_CARD_CATALOG['lor-tinker-bell-most-helpful'];
    inject(state, 'p1', 'mal', maleficent, 'play');
    inject(state, 'p1', 'castle', castle, 'play', { damageMarked: 6 });
    inject(state, 'p2', 'tink', tinker, 'play', { exerted: true });
    addReadyInk(state, 'p1', 3);
    inject(state, 'p1', 'ink-spent', maleficent, 'inkwell', { exerted: true });

    // Exactly what the table does: cast sanitized state to full state.
    const view = sanitizeLorcanaStateForPlayer(state, 'p1') as unknown as LorcanaGameState;
    expect(view.players.p1.zones.inkwell).toBeUndefined();
    expect(getReadyInkCount(view, 'p1')).toBe(3);
    expect(getTotalInkCount(view, 'p1')).toBe(4);
    expect(() => getValidLocationsForCharacter(view, 'p1', view.cards['mal'])).not.toThrow();
    expect(getValidLocationsForCharacter(view, 'p1', view.cards['mal'])).toEqual(['castle']);
    expect(() =>
      canActivateAbility(view, 'p1', view.cards['mal'], {
        trigger: 'activate_exert',
        inkCost: 2,
        action: { type: 'draw', count: 1 },
      }),
    ).not.toThrow();
  });
});

describe('bug 2 — Be Our Guest keeps a character only, rest to bottom', () => {
  function setupBeOurGuest(topDefs: LorcanaCardDefinition[]) {
    const state = setup2P();
    const beOurGuest = LORCANA_CARD_CATALOG['lor-be-our-guest'];
    addReadyInk(state, 'p1', 4);
    inject(state, 'p1', 'bog', beOurGuest, 'hand');
    // Deck top is the END of the array; arrange the top 4 deterministically.
    state.players.p1.zones.deck = [];
    const ids = topDefs.map((def, i) => {
      const id = `top-${i}`;
      inject(state, 'p1', id, def, 'deck');
      return id;
    });
    const played = applyLorcanaAction(state, 'p1', { type: 'play_card', cardInstanceId: 'bog' });
    expect(played.ok).toBe(true);
    expect(played.state.pendingLookTop?.keepType).toBe('Character');
    return { state: played.state, ids };
  }

  it('rejects keeping a Song and rejects keeping on top, without consuming the choice', () => {
    const character = LORCANA_CARD_CATALOG['lor-simba-protective-cub'];
    const song = LORCANA_CARD_CATALOG['lor-friends-on-the-other-side'];
    const item = LORCANA_CARD_CATALOG['lor-lantern'];
    const { state, ids } = setupBeOurGuest([character, song, item, character]);
    const songId = ids[1];
    const charId = ids[0];

    const badType = applyLorcanaAction(state, 'p1', {
      type: 'resolve_look_top',
      chosenCardId: songId,
      destination: 'hand',
    });
    expect(badType.ok).toBe(false);
    expect(badType.state.pendingLookTop).not.toBeNull();

    const badTop = applyLorcanaAction(state, 'p1', {
      type: 'resolve_look_top',
      chosenCardId: charId,
      destination: 'top',
    });
    expect(badTop.ok).toBe(false);
    expect(badTop.state.pendingLookTop).not.toBeNull();

    const good = applyLorcanaAction(state, 'p1', {
      type: 'resolve_look_top',
      chosenCardId: charId,
      destination: 'hand',
    });
    expect(good.ok).toBe(true);
    expect(good.state.players.p1.zones.hand).toContain(charId);
    // The other three are at the bottom of the deck.
    expect(good.state.players.p1.zones.deck.slice(0, 3).sort()).toEqual(
      ids.filter((id) => id !== charId).sort(),
    );
    expect(good.state.pendingLookTop).toBeNull();
  });

  it('puts everything on the bottom when no character is revealed', () => {
    const song = LORCANA_CARD_CATALOG['lor-friends-on-the-other-side'];
    const item = LORCANA_CARD_CATALOG['lor-lantern'];
    const { state, ids } = setupBeOurGuest([song, item, song, item]);
    const res = applyLorcanaAction(state, 'p1', {
      type: 'resolve_look_top',
      chosenCardId: null,
      destination: 'hand',
    });
    expect(res.ok).toBe(true);
    expect(res.state.players.p1.zones.deck.slice(0, 4).sort()).toEqual([...ids].sort());
  });

  it('Develop Your Brain still keeps any card type', () => {
    const state = setup2P();
    const develop = LORCANA_CARD_CATALOG['lor-develop-your-brain'];
    const song = LORCANA_CARD_CATALOG['lor-friends-on-the-other-side'];
    addReadyInk(state, 'p1', 2);
    inject(state, 'p1', 'dyb', develop, 'hand');
    state.players.p1.zones.deck = [];
    inject(state, 'p1', 'top-song', song, 'deck');
    inject(state, 'p1', 'top-song-2', song, 'deck');
    const played = applyLorcanaAction(state, 'p1', { type: 'play_card', cardInstanceId: 'dyb' });
    expect(played.ok).toBe(true);
    expect(played.state.pendingLookTop?.keepType).toBeUndefined();
    const chosen = played.state.pendingLookTop!.cardIds[0];
    const res = applyLorcanaAction(played.state, 'p1', {
      type: 'resolve_look_top',
      chosenCardId: chosen,
      destination: 'hand',
    });
    expect(res.ok).toBe(true);
    expect(res.state.players.p1.zones.hand).toContain(chosen);
  });
});

describe('bug 3 — inkable audit', () => {
  it('Friends on the Other Side is inkable per LorcanaJSON and Lorcast', () => {
    // Live test reported a plain cost icon, but both card databases list
    // inkwell=true for the only printing (set 1, #64); all 45 builtin
    // cards were re-audited against LorcanaJSON with 0 inkable divergences.
    expect(LORCANA_CARD_CATALOG['lor-friends-on-the-other-side'].inkable).toBe(true);
  });
});

describe('bug 4 — mulligan locks game actions', () => {
  it('rejects ink/play/pass before mulligan, allows after; bots skip mulligan', () => {
    const state = setup2P();
    state.players.p1.mulliganDone = false;
    expect(state.players.p2.mulliganDone).toBe(true); // bot seat

    const handCard = state.players.p1.zones.hand[0];
    expect(
      applyLorcanaAction(state, 'p1', { type: 'ink_card', cardInstanceId: handCard }).ok,
    ).toBe(false);
    expect(applyLorcanaAction(state, 'p1', { type: 'pass_turn' }).ok).toBe(false);
    expect(applyLorcanaAction(state, 'p1', { type: 'advance_phase' }).ok).toBe(false);

    const kept = applyLorcanaAction(state, 'p1', { type: 'mulligan', returnCardIds: [] });
    expect(kept.ok).toBe(true);
    expect(applyLorcanaAction(kept.state, 'p1', { type: 'pass_turn' }).ok).toBe(true);
  });
});

describe('bug 5 — Bodyguard may enter play exerted', () => {
  it('honors enterExerted for Bodyguard and ignores it otherwise', () => {
    const simba = LORCANA_CARD_CATALOG['lor-simba-protective-cub'];
    const maleficent = LORCANA_CARD_CATALOG['lor-maleficent-sorceress'];

    let state = setup2P();
    addReadyInk(state, 'p1', 6);
    inject(state, 'p1', 'simba', simba, 'hand');
    state = applyLorcanaAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'simba',
      enterExerted: true,
    }).state;
    expect(state.cards['simba'].zone).toBe('play');
    expect(state.cards['simba'].exerted).toBe(true);

    let s2 = setup2P();
    addReadyInk(s2, 'p1', 6);
    inject(s2, 'p1', 'simba2', simba, 'hand');
    inject(s2, 'p1', 'mal2', maleficent, 'hand');
    s2 = applyLorcanaAction(s2, 'p1', { type: 'play_card', cardInstanceId: 'simba2' }).state;
    expect(s2.cards['simba2'].exerted).toBe(false);
    s2 = applyLorcanaAction(s2, 'p1', {
      type: 'play_card',
      cardInstanceId: 'mal2',
      enterExerted: true,
    }).state;
    expect(s2.cards['mal2'].exerted).toBe(false);
  });
});
