import { describe, expect, it } from 'vitest';
import { getLegalSpellTargets, getSpellTargetRequirement } from '../effects.ts';
import { applyEdhAction, createInitialEdhState } from '../engine.ts';
import { getEffectiveCardStats } from '../rules.ts';
import { STARTER_DECKS } from '../starterDecks.ts';
import type { CardDefinition, EdhGameState, KeywordAbility } from '../types.ts';

function setup(): EdhGameState {
  return createInitialEdhState({
    seats: [
      { playerId: 'p1', name: 'Alice', isBot: false, isHost: true, ready: true, connected: true },
      { playerId: 'p2', name: 'Bob', isBot: false, isHost: false, ready: true, connected: true },
    ],
    decksByPlayerId: {
      p1: STARTER_DECKS[2], // Teysa
      p2: STARTER_DECKS[1], // Goreclaw
    },
    rng: () => 0.4,
    now: 1000,
  });
}

function injectCard(
  state: EdhGameState,
  ownerId: string,
  id: string,
  def: CardDefinition,
  zone: 'hand' | 'battlefield',
): void {
  state.definitions[def.id] = def;
  state.cards[id] = {
    instanceId: id,
    definitionId: def.id,
    ownerId,
    controllerId: ownerId,
    zone,
    tapped: false,
    activeFace: 0,
    summoningSick: false,
    isCommander: false,
    isToken: false,
    counters: {},
    tempPowerMod: 0,
    tempToughnessMod: 0,
    tempKeywords: [],
    attachedToId: null,
    revealedTo: ['*'],
    damageMarked: 0,
  };
  state.players[ownerId].zones[zone].push(id);
}

function makeCreatureDef(id: string, power: number, toughness: number, keywords: KeywordAbility[] = []): CardDefinition {
  return {
    id,
    name: id,
    manaCost: '{2}',
    cmc: 2,
    typeLine: 'Creature — Test',
    oracleText: '',
    power: String(power),
    toughness: String(toughness),
    colors: ['G'],
    colorIdentity: ['G'],
    keywords,
    isLegendary: false,
    isBasicLand: false,
    isLand: false,
    isCreature: true,
    isInstantOrSorcery: false,
    canBeCommander: false,
    layout: 'normal',
    faces: [{ name: id, manaCost: '{2}', typeLine: 'Creature — Test', oracleText: '', power: String(power), toughness: String(toughness), colors: ['G'] }],
  };
}

describe('structured effects & hybrid fallback', () => {
  it('respects hexproof and indestructible on destroy_creature and board_wipe', () => {
    let state = setup();
    injectCard(state, 'p2', 'hex-c', makeCreatureDef('hex-c', 5, 5, ['hexproof']), 'battlefield');
    injectCard(state, 'p2', 'ind-c', makeCreatureDef('ind-c', 4, 4, ['indestructible']), 'battlefield');

    const killDef = STARTER_DECKS[2].definitions['swords-to-plowshares'];
    injectCard(state, 'p1', 'swords', killDef, 'hand');
    const hexRes = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'swords', targetId: 'hex-c', autoPay: false });
    expect(hexRes.ok).toBe(false);
    expect(hexRes.error).toContain('Resistência a Magia');
    expect(hexRes.state.cards['swords'].zone).toBe('hand');
    expect(state.cards['hex-c'].zone).toBe('battlefield');
    expect(state.cards['ind-c'].zone).toBe('battlefield');

    const wipeDef = STARTER_DECKS[2].definitions['wrath-of-god'];
    injectCard(state, 'p1', 'wipe', wipeDef, 'hand');
    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'wipe', autoPay: false }).state;
    // hexproof does NOT survive wipe, indestructible DOES survive wipe
    expect(state.cards['hex-c'].zone).toBe('graveyard');
    expect(state.cards['ind-c'].zone).toBe('battlefield');
  });

  it('kills even indestructible creatures when -1/-1 counters drop toughness to 0', () => {
    let state = setup();
    injectCard(state, 'p2', 'ind-small', makeCreatureDef('ind-small', 2, 2, ['indestructible']), 'battlefield');
    const shrinkDef: CardDefinition = {
      ...makeCreatureDef('shrink-spell', 0, 0),
      typeLine: 'Instant',
      isCreature: false,
      isInstantOrSorcery: true,
      effects: [{ type: 'add_counters', counter: '-1/-1', count: 2, target: 'opponent_creature' }],
    };
    injectCard(state, 'p1', 'shrink', shrinkDef, 'hand');
    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'shrink', targetId: 'ind-small', autoPay: false }).state;
    expect(state.cards['ind-small'].zone).toBe('graveyard');
  });

  it('supports drain, bounce, destroy_artifact_enchantment, buff_until_eot and ramp_land', () => {
    let state = setup();
    // Drain is a dies trigger on Blood Artist: casting it drains nobody.
    injectCard(state, 'p1', 'drainer', STARTER_DECKS[2].definitions['blood-artist'], 'hand');
    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'drainer', autoPay: false }).state;
    expect(state.players.p2.life).toBe(40);
    expect(state.players.p1.life).toBe(40);

    // Bounce (returns opponent creature to hand)
    injectCard(state, 'p2', 'bear', makeCreatureDef('bear', 2, 2), 'battlefield');
    injectCard(state, 'p1', 'unsummon', STARTER_DECKS[3].definitions['unsummon'], 'hand');
    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'unsummon', targetId: 'bear', autoPay: false }).state;
    expect(state.cards.bear.zone).toBe('hand');

    // Destroy artifact
    injectCard(state, 'p2', 'ring', STARTER_DECKS[0].definitions['sol-ring'], 'battlefield');
    injectCard(state, 'p1', 'despark', STARTER_DECKS[2].definitions['despark'], 'hand');
    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'despark', targetId: 'ring', autoPay: false }).state;
    expect(state.cards.ring.zone).toBe('graveyard');

    // Ramp land does NOT consume manual land drop
    state.players.p1.landPlaysThisTurn = 1;
    const bfBefore = state.players.p1.zones.battlefield.length;
    injectCard(state, 'p1', 'ramp', STARTER_DECKS[1].definitions['rampant-growth'], 'hand');
    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'ramp', autoPay: false }).state;
    expect(state.players.p1.zones.battlefield.length).toBe(bfBefore + 1);
    expect(state.players.p1.landPlaysThisTurn).toBe(1);

    // Buff until EOT grants power/toughness & keywords and clears on pass_turn
    injectCard(state, 'p1', 'overrun', STARTER_DECKS[1].definitions['overrun'], 'hand');
    state = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'overrun', autoPay: false }).state;
    const statsBuffed = getEffectiveCardStats(state.cards.drainer, state.definitions['blood-artist'], state);
    expect(statsBuffed.keywords.has('trample')).toBe(true);
    expect(statsBuffed.power).toBe(3);

    state = applyEdhAction(state, 'p1', { type: 'pass_turn' }).state;
    const statsAfter = getEffectiveCardStats(state.cards.drainer, state.definitions['blood-artist'], state);
    expect(statsAfter.keywords.has('trample')).toBe(false);
    expect(statsAfter.power).toBe(0);
  });

  it('plays unmapped imported spells gracefully with hybrid manual notice', () => {
    let state = setup();
    const unmapped: CardDefinition = {
      id: 'imported-custom-spell',
      name: 'Imported Mystery Spell',
      manaCost: '{1}',
      cmc: 1,
      typeLine: 'Sorcery',
      oracleText: 'Custom arbitrary trigger text.',
      colors: [],
      colorIdentity: [],
      keywords: [],
      isLegendary: false,
      isBasicLand: false,
      isLand: false,
      isCreature: false,
      isInstantOrSorcery: true,
      canBeCommander: false,
      layout: 'normal',
      faces: [{ name: 'Imported Mystery Spell', manaCost: '{1}', typeLine: 'Sorcery', oracleText: 'Custom arbitrary trigger text.', colors: [] }],
    };
    injectCard(state, 'p1', 'mystery', unmapped, 'hand');
    const res = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'mystery', autoPay: false });
    expect(res.ok).toBe(true);
    expect(res.state.cards.mystery.zone).toBe('graveyard');
    expect(res.notice).toContain('manualmente');
  });

  it('rejects illegal targets without spending mana and rejects casts when no legal target exists', () => {
    let state = setup();
    state.players.p1.zones.battlefield = [];
    const plainsDef = STARTER_DECKS[2].definitions.plains;
    injectCard(state, 'p1', 'p1-plains', plainsDef, 'battlefield');
    injectCard(state, 'p1', 'swords', STARTER_DECKS[2].definitions['swords-to-plowshares'], 'hand');

    // No creatures on opponent board -> rejected, mana untapped, card stays in hand
    const noTargetRes = applyEdhAction(state, 'p1', { type: 'play_card', cardInstanceId: 'swords', autoPay: true });
    expect(noTargetRes.ok).toBe(false);
    expect(noTargetRes.error).toContain('Nenhum alvo legal');
    expect(noTargetRes.state.cards.swords.zone).toBe('hand');
    expect(noTargetRes.state.cards['p1-plains'].tapped).toBe(false);

    // Opponent hexproof creature -> rejected, mana untapped
    injectCard(state, 'p2', 'hex-c', makeCreatureDef('hex-c', 5, 5, ['hexproof']), 'battlefield');
    const hexRes = applyEdhAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'swords',
      targetId: 'hex-c',
      autoPay: true,
    });
    expect(hexRes.ok).toBe(false);
    expect(hexRes.error).toContain('Resistência a Magia');
    expect(hexRes.state.cards.swords.zone).toBe('hand');
    expect(hexRes.state.cards['p1-plains'].tapped).toBe(false);

    // Wrong permanent type on destroy_artifact_enchantment -> rejected
    injectCard(state, 'p2', 'bear', makeCreatureDef('bear', 2, 2), 'battlefield');
    injectCard(state, 'p1', 'despark', STARTER_DECKS[2].definitions.despark, 'hand');
    const wrongTypeRes = applyEdhAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'despark',
      targetId: 'bear',
      autoPay: false,
    });
    expect(wrongTypeRes.ok).toBe(false);
    expect(wrongTypeRes.error).toContain('não é artefato nem encantamento');

    // Legal creature target -> destroys ONLY the chosen creature
    injectCard(state, 'p2', 'dragon', makeCreatureDef('dragon', 4, 4), 'battlefield');
    const okRes = applyEdhAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'swords',
      targetId: 'bear',
      autoPay: true,
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.state.cards.bear.zone).toBe('graveyard');
    expect(okRes.state.cards.dragon.zone).toBe('battlefield');
    expect(okRes.state.cards['p1-plains'].tapped).toBe(true);
  });

  it('supports any_target damage (Lightning Bolt) on either creature or player', () => {
    let state = setup();
    const boltDef = STARTER_DECKS[0].definitions['lightning-bolt'];
    const req = getSpellTargetRequirement(boltDef);
    expect(req?.kind).toBe('any_target');

    injectCard(state, 'p2', 'bear', makeCreatureDef('bear', 2, 3), 'battlefield');
    injectCard(state, 'p1', 'bolt-creature', boltDef, 'hand');
    injectCard(state, 'p1', 'bolt-player', boltDef, 'hand');

    // Target player
    const resPlayer = applyEdhAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'bolt-player',
      targetId: 'p2',
      autoPay: false,
    });
    expect(resPlayer.ok).toBe(true);
    expect(resPlayer.state.players.p2.life).toBe(37);
    expect(resPlayer.state.cards.bear.zone).toBe('battlefield');

    // Target creature
    const resCreature = applyEdhAction(resPlayer.state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'bolt-creature',
      targetId: 'bear',
      autoPay: false,
    });
    expect(resCreature.ok).toBe(true);
    expect(resCreature.state.cards.bear.zone).toBe('graveyard');
    expect(resCreature.state.players.p2.life).toBe(37);

    // Eliminated player rejected
    resCreature.state.players.p2.eliminated = true;
    injectCard(resCreature.state, 'p1', 'bolt-dead', boltDef, 'hand');
    const resDead = applyEdhAction(resCreature.state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'bolt-dead',
      targetId: 'p2',
      autoPay: false,
    });
    expect(resDead.ok).toBe(false);
    expect(resDead.error).toContain('eliminado');
  });

  it('detects targets via Oracle text on unmapped imported spells and logs chosen target', () => {
    const state = setup();
    const unmappedTarget: CardDefinition = {
      id: 'imported-exile-creature',
      name: 'Custom Exile Beam',
      manaCost: '{1}{W}',
      cmc: 2,
      typeLine: 'Instant',
      oracleText: 'Exile target creature. Its controller draws a card.',
      colors: ['W'],
      colorIdentity: ['W'],
      keywords: [],
      isLegendary: false,
      isBasicLand: false,
      isLand: false,
      isCreature: false,
      isInstantOrSorcery: true,
      canBeCommander: false,
      layout: 'normal',
      faces: [
        {
          name: 'Custom Exile Beam',
          manaCost: '{1}{W}',
          typeLine: 'Instant',
          oracleText: 'Exile target creature. Its controller draws a card.',
          colors: ['W'],
        },
      ],
    };

    const req = getSpellTargetRequirement(unmappedTarget);
    expect(req?.source).toBe('oracle');
    expect(req?.kind).toBe('any_creature');

    injectCard(state, 'p2', 'hex-c', makeCreatureDef('hex-c', 3, 3, ['hexproof']), 'battlefield');
    injectCard(state, 'p2', 'valid-c', makeCreatureDef('valid-c', 2, 2), 'battlefield');
    injectCard(state, 'p1', 'beam', unmappedTarget, 'hand');

    const legal = getLegalSpellTargets(state, 'p1', req!);
    expect(legal.map((t) => t.id)).toContain('valid-c');
    expect(legal.map((t) => t.id)).not.toContain('hex-c');

    const badRes = applyEdhAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'beam',
      targetId: 'hex-c',
      autoPay: false,
    });
    expect(badRes.ok).toBe(false);

    const okRes = applyEdhAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'beam',
      targetId: 'valid-c',
      autoPay: false,
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.notice).toContain('mirando em valid-c (Bob)');
    expect(okRes.notice).toContain('manualmente');
    expect(okRes.state.log.some((l) => l.text.includes('mirando em valid-c (Bob)'))).toBe(true);
  });

  it('prunes destroyed attacker from combat during combat_blockers', () => {
    let state = setup();
    injectCard(state, 'p1', 'att-1', makeCreatureDef('att-1', 4, 4), 'battlefield');
    injectCard(state, 'p2', 'blk-1', makeCreatureDef('blk-1', 2, 2), 'battlefield');
    injectCard(state, 'p2', 'swords-p2', STARTER_DECKS[2].definitions['swords-to-plowshares'], 'hand');
    state.phase = 'combat_attackers';

    state = applyEdhAction(state, 'p1', {
      type: 'declare_attackers',
      attackers: [{ attackerId: 'att-1', defenderPlayerId: 'p2' }],
    }).state;
    expect(state.phase).toBe('combat_blockers');

    const killRes = applyEdhAction(state, 'p2', {
      type: 'play_card',
      cardInstanceId: 'swords-p2',
      targetId: 'att-1',
      autoPay: false,
    });
    expect(killRes.ok).toBe(true);
    expect(killRes.state.cards['att-1'].zone).toBe('graveyard');
    expect(killRes.state.combat).toBeNull();
    expect(killRes.state.phase).toBe('main2');
  });

  it('does not spawn phantom tokens on non-ETB starter cards or Oracle text mentioning "token"', () => {
    const countTokens = (s: EdhGameState) =>
      Object.values(s.cards).filter((c) => c.isToken).length;

    const nonTokenOnCastChecks: Array<{ deckIdx: number; cardId: string }> = [
      { deckIdx: 2, cardId: 'teysa-karlov' },
      { deckIdx: 3, cardId: 'opt' },
      { deckIdx: 3, cardId: 'counterspell' },
      { deckIdx: 3, cardId: 'negate' },
      { deckIdx: 0, cardId: 'krenko-mob-boss' },
      { deckIdx: 3, cardId: 'talrand-sky-summoner' },
      { deckIdx: 0, cardId: 'skirk-prospector' },
      { deckIdx: 2, cardId: 'doomed-traveler' },
      { deckIdx: 3, cardId: 'high-tide' },
    ];

    let state = setup();
    expect(countTokens(state)).toBe(0);

    for (const check of nonTokenOnCastChecks) {
      const def = STARTER_DECKS[check.deckIdx].definitions[check.cardId];
      expect(def, check.cardId).toBeDefined();
      const instId = `test-${check.cardId}`;
      injectCard(state, 'p1', instId, def, 'hand');
      const res = applyEdhAction(state, 'p1', {
        type: 'play_card',
        cardInstanceId: instId,
        autoPay: false,
        manualOverride: check.cardId === 'counterspell' || check.cardId === 'negate',
      });
      expect(res.ok, check.cardId).toBe(true);
      state = res.state;
      expect(countTokens(state), `Unexpected token from ${check.cardId}`).toBe(0);
    }

    // Unmapped imported card whose Oracle text mentions "token" and "create" must NOT invent tokens
    const importedMentionsToken: CardDefinition = {
      id: 'imported-token-mention',
      name: 'Imported Token Mention',
      manaCost: '{2}',
      cmc: 2,
      typeLine: 'Sorcery',
      oracleText: 'Whenever a player sacrifices a token, create a clue token if you want.',
      colors: [],
      colorIdentity: [],
      keywords: [],
      isLegendary: false,
      isBasicLand: false,
      isLand: false,
      isCreature: false,
      isInstantOrSorcery: true,
      canBeCommander: false,
      layout: 'normal',
      faces: [
        {
          name: 'Imported Token Mention',
          manaCost: '{2}',
          typeLine: 'Sorcery',
          oracleText: 'Whenever a player sacrifices a token, create a clue token if you want.',
          colors: [],
        },
      ],
    };
    injectCard(state, 'p1', 'mention-tok', importedMentionsToken, 'hand');
    const mentionRes = applyEdhAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'mention-tok',
      autoPay: false,
    });
    expect(mentionRes.ok).toBe(true);
    state = mentionRes.state;
    expect(countTokens(state)).toBe(0);

    // Genuine explicit ETB/cast token creators STILL create the exact validated tokens
    const instigatorDef = STARTER_DECKS[0].definitions['goblin-instigator'];
    injectCard(state, 'p1', 'instigator-1', instigatorDef, 'hand');
    state = applyEdhAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'instigator-1',
      autoPay: false,
    }).state;
    expect(countTokens(state)).toBe(1);

    const fodderDef = STARTER_DECKS[0].definitions['dragon-fodder'];
    injectCard(state, 'p1', 'fodder-1', fodderDef, 'hand');
    state = applyEdhAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'fodder-1',
      autoPay: false,
    }).state;
    expect(countTokens(state)).toBe(3);
  });
});
