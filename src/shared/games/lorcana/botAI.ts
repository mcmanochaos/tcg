import {
  getActivatableEffects,
  getCardStructuredEffects,
  getEffectTargetKind,
} from './effects.ts';
import { applyLorcanaAction } from './engine.ts';
import {
  LORCANA_WIN_LORE,
  applyResistToCard,
  canActivateAbility,
  canCharacterChallenge,
  canCharacterQuest,
  canSingTogether,
  getChallengeDamage,
  getEligibleSingTogetherSingers,
  getEligibleSingers,
  getLegalChallengeTargets,
  getLegalEffectTargets,
  getLorcanaPlayCost,
  getQuestLore,
  getReadyInkCount,
  getRecklessMandatoryChallengers,
  getShiftCost,
  getSingTogetherValue,
  getSingerValue,
  getSupportTargets,
  getValidShiftTargets,
  hasEffectiveSupport,
  isLookTopKeepable,
  lorcanaEffectConditionMet,
} from './rules.ts';
import type { BotStepCheck } from '../../platform/adapter.ts';
import type { LorcanaAction, LorcanaGameState, LorcanaStructuredEffect } from './types.ts';

export const MAX_LORCANA_BOT_ACTIONS_PER_PHASE = 12;
export const MAX_LORCANA_BOT_ACTIONS_PER_TURN = 24;

export function needsLorcanaBotStep(state: LorcanaGameState): BotStepCheck {
  if (state.winnerId) return { shouldAct: false };
  if (state.pendingLookTop) {
    const owner = state.players[state.pendingLookTop.playerId];
    if (owner && owner.isBot && !owner.eliminated) {
      return { shouldAct: true, botId: owner.playerId };
    }
    return { shouldAct: false };
  }
  if (state.pendingChoice) {
    const owner = state.players[state.pendingChoice.playerId];
    if (owner && owner.isBot && !owner.eliminated) {
      return { shouldAct: true, botId: owner.playerId };
    }
    return { shouldAct: false };
  }
  const active = state.players[state.activePlayerId];
  if (active && active.isBot && !active.eliminated) {
    return { shouldAct: true, botId: active.playerId };
  }
  return { shouldAct: false };
}

function pickBestBotTarget(
  state: LorcanaGameState,
  botId: string,
  effect: LorcanaStructuredEffect,
): string | undefined {
  const kind = getEffectTargetKind(effect.action);
  if (kind === 'none') return undefined;
  const legal = getLegalEffectTargets(state, botId, kind, effect.action);
  if (legal.length === 0) return undefined;

  const act = effect.action;
  if (
    act.type === 'banish_character' ||
    act.type === 'return_to_hand' ||
    act.type === 'banish_item' ||
    act.type === 'item_to_inkwell' ||
    act.type === 'exert_character' ||
    act.type === 'hades_choice' ||
    act.type === 'move_damage_from_self'
  ) {
    const oppTargets = legal.filter((cid) => state.cards[cid]?.ownerId !== botId);
    const pool = oppTargets.length > 0 ? oppTargets : [];
    if (pool.length === 0) return undefined;
    pool.sort((a, b) => {
      const dA = state.definitions[state.cards[a]!.definitionId];
      const dB = state.definitions[state.cards[b]!.definitionId];
      const scoreA = (dA?.lore ?? 0) * 3 + (dA?.cost ?? 0) + (dA?.strength ?? 0) * 0.5;
      const scoreB = (dB?.lore ?? 0) * 3 + (dB?.cost ?? 0) + (dB?.strength ?? 0) * 0.5;
      return scoreB - scoreA;
    });
    return pool[0];
  }

  if (act.type === 'deal_damage') {
    legal.sort((a, b) => {
      const cA = state.cards[a]!;
      const cB = state.cards[b]!;
      const dA = state.definitions[cA.definitionId]!;
      const dB = state.definitions[cB.definitionId]!;
      const amount =
        act.dynamicAmount === 'characters_in_play'
          ? state.players[botId].zones.play.filter((cid) => {
              const c = state.cards[cid];
              return c && state.definitions[c.definitionId]?.type === 'Character';
            }).length
          : act.amount;
      const killA =
        cA.damageMarked + (act.ignoreResist ? amount : applyResistToCard(state, cA, amount)) >=
        (dA.willpower ?? 1)
          ? 10
          : 0;
      const killB =
        cB.damageMarked + (act.ignoreResist ? amount : applyResistToCard(state, cB, amount)) >=
        (dB.willpower ?? 1)
          ? 10
          : 0;
      const scoreA = killA + (dA.lore ?? 0) * 2 + (dA.cost ?? 0) * 0.5;
      const scoreB = killB + (dB.lore ?? 0) * 2 + (dB.cost ?? 0) * 0.5;
      return scoreB - scoreA;
    });
    return legal[0];
  }

  if (act.type === 'heal_damage') {
    legal.sort((a, b) => (state.cards[b]?.damageMarked ?? 0) - (state.cards[a]?.damageMarked ?? 0));
    return legal[0];
  }

  if (act.type === 'grant_challenger_resist' || act.type === 'grant_rush_evasive') {
    legal.sort((a, b) => {
      const cA = state.cards[a]!;
      const cB = state.cards[b]!;
      const readyA = !cA.exerted ? 10 : 0;
      const readyB = !cB.exerted ? 10 : 0;
      const sA = state.definitions[cA.definitionId]?.lore ?? 0;
      const sB = state.definitions[cB.definitionId]?.lore ?? 0;
      return readyB + sB - (readyA + sA);
    });
    return legal[0];
  }

  if (act.type === 'retro_evolution') {
    // Banish the cheapest character that unlocks a bigger one in hand.
    const handChars = state.players[botId].zones.hand
      .map((cid) => state.definitions[state.cards[cid]?.definitionId])
      .filter((d) => d && d.type === 'Character');
    const candidates = legal.filter((cid) => {
      const d = state.definitions[state.cards[cid]!.definitionId];
      return handChars.some((h) => h && h.cost <= (d?.cost ?? 0) + 2 && h.cost > (d?.cost ?? 0));
    });
    if (candidates.length === 0) return undefined;
    candidates.sort(
      (a, b) =>
        (state.definitions[state.cards[a]!.definitionId]?.cost ?? 0) -
        (state.definitions[state.cards[b]!.definitionId]?.cost ?? 0),
    );
    return candidates[0];
  }

  if (act.type === 'touch_the_sky') {
    const hasLocation = state.players[botId].zones.play.some((cid) => {
      const c = state.cards[cid];
      return c && state.definitions[c.definitionId]?.type === 'Location';
    });
    if (!hasLocation) return undefined;
    return legal[0];
  }

  if (act.type === 'power_boost') {
    legal.sort((a, b) => {
      const cA = state.cards[a]!;
      const cB = state.cards[b]!;
      const readyA = !cA.exerted && !cA.drying ? 10 : 0;
      const readyB = !cB.exerted && !cB.drying ? 10 : 0;
      const sA = state.definitions[cA.definitionId]?.strength ?? 0;
      const sB = state.definitions[cB.definitionId]?.strength ?? 0;
      return readyB + sB - (readyA + sA);
    });
    return legal[0];
  }

  return legal[0];
}

function isPureTargetedSpell(effects: LorcanaStructuredEffect[]): boolean {
  if (effects.length === 0) return false;
  return effects.every((e) => {
    const t = e.action.type;
    return t === 'banish_character' || t === 'return_to_hand' || t === 'deal_damage';
  });
}

function pickBestTargetForEffects(
  state: LorcanaGameState,
  botId: string,
  effects: LorcanaStructuredEffect[],
): { targetId?: string; skippedNoTarget: boolean } {
  const targeted = effects.find((e) => getEffectTargetKind(e.action) !== 'none');
  if (!targeted) return { skippedNoTarget: false };
  const targetId = pickBestBotTarget(state, botId, targeted);
  if (!targetId && isPureTargetedSpell(effects)) {
    return { skippedNoTarget: true };
  }
  return { targetId, skippedNoTarget: false };
}

function pickBestChallengeTarget(
  state: LorcanaGameState,
  botId: string,
  attackerId: string,
  mandatoryReckless = false,
): { targetId: string; value: number } | null {
  const card = state.cards[attackerId];
  if (!card || !canCharacterChallenge(state, botId, card).ok) return null;
  const def = state.definitions[card.definitionId];
  if (!def) return null;

  const legalTargets = getLegalChallengeTargets(state, botId, card);
  if (legalTargets.length === 0) return null;

  const myDmg = getChallengeDamage(state, card, true);
  let bestTarget: string | null = null;
  let bestValue = mandatoryReckless ? -9999 : 0;

  for (const tid of legalTargets) {
    const tgt = state.cards[tid];
    const tDef = tgt ? state.definitions[tgt.definitionId] : undefined;
    if (!tgt || !tDef) continue;

    const dealt = applyResistToCard(state, tgt, myDmg);
    const killsTarget = tgt.damageMarked + dealt >= (tDef.willpower ?? 1);
    const taken =
      tDef.type === 'Character' &&
      !(
        def.fullName === 'Rafiki - Mystical Fighter' &&
        tDef.classifications.includes('Hyena')
      )
        ? applyResistToCard(state, card, getChallengeDamage(state, tgt, false))
        : 0;
    const iDie = card.damageMarked + taken >= (def.willpower ?? 1);

    let value = 0;
    if (killsTarget && !iDie) value = 10 + (tDef.lore ?? 0) * 2;
    else if (killsTarget && iDie && (tDef.lore ?? 0) >= (def.lore ?? 0) + 1) value = 5;
    else if (tDef.type === 'Location' && !iDie) value = 3 + (tDef.lore ?? 0);
    else if (mandatoryReckless && killsTarget) value = 2;
    else if (mandatoryReckless) value = -1;

    if (value > bestValue || (mandatoryReckless && bestTarget === null)) {
      bestValue = value;
      bestTarget = tid;
    }
  }

  return bestTarget ? { targetId: bestTarget, value: bestValue } : null;
}

function cardValue(state: LorcanaGameState, cid: string): number {
  const def = state.definitions[state.cards[cid]?.definitionId];
  if (!def) return 0;
  return def.cost * 2 + (def.lore ?? 0) * 3 + (def.strength ?? 0) + (def.type === 'Character' ? 2 : 0);
}

function decidePendingChoice(
  state: LorcanaGameState,
  botId: string,
): LorcanaAction | null {
  const pending = state.pendingChoice;
  if (!pending || pending.playerId !== botId) return null;
  const sortedDesc = [...pending.cardIds].sort(
    (a, b) => cardValue(state, b) - cardValue(state, a),
  );
  const sortedAsc = [...sortedDesc].reverse();
  switch (pending.kind) {
    case 'discard_from_hand':
      return { type: 'resolve_choice', cardIds: sortedAsc.slice(0, pending.min) };
    case 'opponent_discard':
      return { type: 'resolve_choice', cardIds: sortedDesc.slice(0, 1) };
    case 'return_from_discard':
    case 'play_from_discard':
    case 'play_song_from_discard':
    case 'play_from_hand':
      return { type: 'resolve_choice', cardIds: sortedDesc.slice(0, 1) };
    case 'lore_boost_targets': {
      const questers = sortedDesc.filter((cid) => {
        const c = state.cards[cid];
        return c && !c.exerted && !c.drying;
      });
      return {
        type: 'resolve_choice',
        cardIds: (questers.length > 0 ? questers : sortedDesc).slice(0, pending.max),
      };
    }
    case 'hand_to_bottom': {
      // Cycle only the weakest cards, and only with a healthy deck.
      const bot = state.players[botId];
      if (!bot || bot.zones.deck.length < 8) {
        return { type: 'resolve_choice', cardIds: [] };
      }
      const weak = sortedAsc.filter((cid) => cardValue(state, cid) <= 6).slice(0, 3);
      return { type: 'resolve_choice', cardIds: weak };
    }
    case 'discard_song':
      return { type: 'resolve_choice', cardIds: sortedAsc.slice(0, 1) };
    case 'discard_for_bounce': {
      const targets = getLegalEffectTargets(state, botId, 'any_character');
      const oppTargets = targets.filter((cid) => state.cards[cid]?.ownerId !== botId);
      if (oppTargets.length === 0) return { type: 'resolve_choice', cardIds: [] };
      return { type: 'resolve_choice', cardIds: sortedAsc.slice(0, 1) };
    }
    case 'bounce_target': {
      const oppTargets = pending.cardIds.filter(
        (cid) => state.cards[cid]?.ownerId !== botId,
      );
      const pool = (oppTargets.length > 0 ? oppTargets : pending.cardIds).sort(
        (a, b) => cardValue(state, b) - cardValue(state, a),
      );
      return { type: 'resolve_choice', cardIds: pool.slice(0, 1) };
    }
  }
}

function isSongWorthPlaying(
  state: LorcanaGameState,
  botId: string,
  def: { fullName: string },
): boolean {
  const bot = state.players[botId];
  const oppChars = Object.values(state.players)
    .filter((p) => p.playerId !== botId && !p.eliminated)
    .flatMap((p) =>
      p.zones.play
        .map((cid) => state.cards[cid])
        .filter(
          (c) => c && state.definitions[c.definitionId]?.type === 'Character',
        ),
    );
  switch (def.fullName) {
    case 'Circle of Life':
      return bot.zones.discard.some((cid) => {
        const d = state.definitions[state.cards[cid]?.definitionId];
        return d && d.type === 'Character' && d.cost >= 3;
      });
    case 'Malicious, Mean, and Scary':
      return oppChars.length > 0;
    case 'To Wither a Flower':
      return oppChars.some((c) => c.damageMarked > 0);
    case 'Touch the Sky':
      return bot.zones.play.some((cid) => {
        const c = state.cards[cid];
        return c && state.definitions[c.definitionId]?.type === 'Location';
      });
    default:
      return true;
  }
}

export function decideNextLorcanaBotAction(
  state: LorcanaGameState,
  botId: string,
): LorcanaAction | null {
  const bot = state.players[botId];
  if (!bot || !bot.isBot || bot.eliminated || state.winnerId) return null;

  // 0a. Resolve pending choice (discard picks, Circle of Life, ...)
  if (state.pendingChoice && state.pendingChoice.playerId === botId) {
    return decidePendingChoice(state, botId);
  }

  // 0. Resolve private look_top modal if pending
  if (state.pendingLookTop && state.pendingLookTop.playerId === botId) {
    const { cardIds, allowHand } = state.pendingLookTop;
    const eligible = cardIds.filter((cid) => {
      const def = state.definitions[state.cards[cid]?.definitionId];
      return def && isLookTopKeepable(def, state.pendingLookTop!);
    });
    const sorted = [...eligible].sort((a, b) => {
      const dA = state.definitions[state.cards[a]?.definitionId];
      const dB = state.definitions[state.cards[b]?.definitionId];
      const sA = (dA?.type === 'Character' ? 4 : 1) + (dA?.lore ?? 0) * 2 + (dA?.cost ?? 0) * 0.5;
      const sB = (dB?.type === 'Character' ? 4 : 1) + (dB?.lore ?? 0) * 2 + (dB?.cost ?? 0) * 0.5;
      return sB - sA;
    });
    const allowTop = state.pendingLookTop.allowTop ?? false;
    return {
      type: 'resolve_look_top',
      chosenCardId: allowHand || allowTop ? (sorted[0] ?? null) : null,
      destination: allowHand ? 'hand' : 'top',
    };
  }

  if (state.activePlayerId !== botId) return null;

  if (state.phase !== 'main') {
    return state.phase === 'end' ? { type: 'pass_turn' } : { type: 'advance_phase' };
  }

  // 1. Immediate lethal Lore check — prioritize closing out the game at 20 Lore!
  const readyQuesters = bot.zones.play
    .map((id) => state.cards[id])
    .filter((c): c is NonNullable<typeof c> => Boolean(c) && canCharacterQuest(state, botId, c).ok);
  const potentialLore = readyQuesters.reduce(
    (sum, c) => sum + getQuestLore(state, c),
    0,
  );
  if (readyQuesters.length > 0 && bot.lore + potentialLore >= LORCANA_WIN_LORE) {
    readyQuesters.sort((a, b) => getQuestLore(state, b) - getQuestLore(state, a));
    return { type: 'quest', cardInstanceId: readyQuesters[0].instanceId };
  }

  // 2. Place 1 inkable card into Inkwell per turn (target up to ~7 ink)
  if (!bot.inkedThisTurn && bot.zones.inkwell.length < 9 && bot.zones.hand.length >= 2) {
    const inkCandidates = bot.zones.hand
      .map((id) => ({ id, def: state.definitions[state.cards[id]?.definitionId] }))
      .filter((x) => x.def && x.def.inkable)
      .sort((a, b) => b.def!.cost - a.def!.cost);

    if (inkCandidates.length > 0) {
      const readyInk = getReadyInkCount(state, botId);
      const unplayable = inkCandidates.find((c) => c.def!.cost > readyInk + 1);
      const chosen = unplayable ?? inkCandidates[inkCandidates.length - 1];
      return { type: 'ink_card', cardInstanceId: chosen.id };
    }
  }

  const readyInk = getReadyInkCount(state, botId);

  // 3. Sing Songs for FREE when an eligible singer is available
  for (const cid of bot.zones.hand) {
    const card = state.cards[cid];
    const def = card ? state.definitions[card.definitionId] : undefined;
    if (!card || !def || def.type !== 'Song') continue;
    if (!isSongWorthPlaying(state, botId, def)) continue;
    const singers = getEligibleSingers(state, botId, def);
    if (singers.length === 0) {
      // Sing Together: exert several characters summing the song cost.
      if (getSingTogetherValue(def) !== null) {
        const pool = getEligibleSingTogetherSingers(state, botId, def).sort((a, b) => {
          const dA = state.definitions[state.cards[a]!.definitionId]!;
          const dB = state.definitions[state.cards[b]!.definitionId]!;
          return (dA.lore ?? 0) * 3 - getSingerValue(dA) - ((dB.lore ?? 0) * 3 - getSingerValue(dB));
        });
        const chosen: string[] = [];
        let total = 0;
        for (const sid of pool) {
          if (total >= (getSingTogetherValue(def) ?? def.cost)) break;
          chosen.push(sid);
          total += getSingerValue(state.definitions[state.cards[sid]!.definitionId]!);
        }
        if (canSingTogether(state, botId, chosen, def).ok) {
          const effects = getCardStructuredEffects(def, 'on_play');
          const targetPick = pickBestTargetForEffects(state, botId, effects);
          if (!targetPick.skippedNoTarget) {
            return {
              type: 'play_card',
              cardInstanceId: cid,
              singerInstanceIds: chosen,
              targetInstanceId: targetPick.targetId,
            };
          }
        }
      }
      continue;
    }

    const effects = getCardStructuredEffects(def, 'on_play');
    const targetPick = pickBestTargetForEffects(state, botId, effects);
    if (targetPick.skippedNoTarget) continue;

    // Prefer lowest-lore or Reckless singer so big Lore threats stay free to Quest
    singers.sort((a, b) => {
      const dA = state.definitions[state.cards[a]!.definitionId]!;
      const dB = state.definitions[state.cards[b]!.definitionId]!;
      const rA = dA.keywords.includes('reckless') ? -10 : 0;
      const rB = dB.keywords.includes('reckless') ? -10 : 0;
      return rA + (dA.lore ?? 0) * 3 + getSingerValue(dA) - (rB + (dB.lore ?? 0) * 3 + getSingerValue(dB));
    });

    return {
      type: 'play_card',
      cardInstanceId: cid,
      singerInstanceId: singers[0],
      targetInstanceId: targetPick.targetId,
    };
  }

  // 4. Shift Floodborn Characters at discounted cost when valid target exists
  for (const cid of bot.zones.hand) {
    const card = state.cards[cid];
    const def = card ? state.definitions[card.definitionId] : undefined;
    if (!card || !def) continue;
    const shiftCost = getShiftCost(def);
    if (
      shiftCost === null ||
      getLorcanaPlayCost(state, botId, def, shiftCost, true).cost > readyInk
    ) {
      continue;
    }
    const validTargets = getValidShiftTargets(state, botId, def);
    if (validTargets.length === 0) continue;

    const effects = getCardStructuredEffects(def, 'on_play').filter((e) =>
      lorcanaEffectConditionMet(state, botId, cid, e),
    );
    const targetPick = pickBestTargetForEffects(state, botId, effects);

    // Prefer shifting onto cheapest / most-damaged matching Character
    validTargets.sort((a, b) => {
      const cA = state.cards[a]!;
      const cB = state.cards[b]!;
      const dA = state.definitions[cA.definitionId]!;
      const dB = state.definitions[cB.definitionId]!;
      return dA.cost - cA.damageMarked - (dB.cost - cB.damageMarked);
    });

    return {
      type: 'shift_card',
      cardInstanceId: cid,
      shiftTargetId: validTargets[0],
      targetInstanceId: targetPick.targetId,
    };
  }

  // 5. Play best card on curve (skip pure targeted removal with no legal non-Ward target)
  const playable = bot.zones.hand
    .map((id) => {
      const def = state.definitions[state.cards[id]?.definitionId];
      if (!def || getLorcanaPlayCost(state, botId, def).cost > readyInk) return null;
      if (def.type === 'Song' && !isSongWorthPlaying(state, botId, def)) return null;
      const effects = getCardStructuredEffects(def, 'on_play').filter((e) =>
        lorcanaEffectConditionMet(state, botId, id, e),
      );
      const targetPick = pickBestTargetForEffects(state, botId, effects);
      if (targetPick.skippedNoTarget && (def.type === 'Action' || def.type === 'Song')) {
        return null;
      }
      const score =
        def.cost +
        (def.type === 'Character' ? 2 : def.type === 'Location' ? 1.5 : 0.8) +
        (effects.length > 0 ? 0.5 : 0);
      return { id, def, score, targetId: targetPick.targetId };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => b.score - a.score);

  if (playable.length > 0) {
    // Bodyguard enters exerted when there is an exerted lore threat to shield.
    const hasExertedThreat = bot.zones.play.some((cid) => {
      const c = state.cards[cid];
      const d = c ? state.definitions[c.definitionId] : undefined;
      return Boolean(c?.exerted && d?.type === 'Character' && (d.lore ?? 0) >= 2);
    });
    return {
      type: 'play_card',
      cardInstanceId: playable[0].id,
      targetInstanceId: playable[0].targetId,
      enterExerted:
        (playable[0].def.keywords.includes('bodyguard') ||
          playable[0].def.fullName === 'Mickey Mouse - Expedition Leader') &&
        hasExertedThreat,
    };
  }

  // 6. Activate structured abilities (exert or not, discard costs, ...)
  const worstHandCard = [...bot.zones.hand].sort(
    (a, b) => cardValue(state, a) - cardValue(state, b),
  )[0];
  for (let i = 0; i < bot.zones.play.length; i++) {
    const cid = bot.zones.play[i];
    const card = state.cards[cid];
    const def = card ? state.definitions[card.definitionId] : undefined;
    if (!card || !def) continue;
    const activatable = getActivatableEffects(def);
    for (let eIdx = 0; eIdx < activatable.length; eIdx++) {
      const effect = activatable[eIdx];
      if (!canActivateAbility(state, botId, card, effect).ok) continue;
      const discardCardId = effect.discardCost ? worstHandCard : undefined;
      if (effect.discardCost && !discardCardId) continue;

      const a = effect.action;
      if (a.type === 'ramp_ink' && bot.zones.inkwell.length < 8 && bot.zones.deck.length > 5) {
        return { type: 'activate_ability', cardInstanceId: cid, effectIndex: eIdx };
      }
      if (a.type === 'cost_reduction_next_character') {
        const hasCharacterInHand = bot.zones.hand.some((hid) => {
          const d = state.definitions[state.cards[hid]?.definitionId];
          return d && d.type === 'Character' && d.cost > readyInk - 1;
        });
        if (hasCharacterInHand) {
          return { type: 'activate_ability', cardInstanceId: cid, effectIndex: eIdx };
        }
      }
      if (a.type === 'draw' && effect.banishSelf) {
        // Junior Woodchuck Guidebook: cash in when hand is small.
        if (bot.zones.hand.length <= 3 && bot.zones.deck.length > 4) {
          return { type: 'activate_ability', cardInstanceId: cid, effectIndex: eIdx };
        }
      }
      if (a.type === 'boost') {
        if (readyInk >= 2 && bot.zones.deck.length > 6) {
          return { type: 'activate_ability', cardInstanceId: cid, effectIndex: eIdx };
        }
      }
      if (a.type === 'retro_evolution') {
        const tgt = pickBestBotTarget(state, botId, effect);
        if (tgt) {
          return {
            type: 'activate_ability',
            cardInstanceId: cid,
            effectIndex: eIdx,
            targetInstanceId: tgt,
          };
        }
      }
      if (
        a.type === 'heal_damage' ||
        a.type === 'deal_damage' ||
        a.type === 'move_damage_from_self' ||
        a.type === 'grant_rush_evasive'
      ) {
        if (a.type === 'move_damage_from_self' && card.damageMarked <= 0) continue;
        const tgt = pickBestBotTarget(state, botId, effect);
        if (tgt) {
          return {
            type: 'activate_ability',
            cardInstanceId: cid,
            effectIndex: eIdx,
            targetInstanceId: tgt,
            discardCardId,
          };
        }
      }
      if (a.type === 'power_boost') {
        const readyAlly = bot.zones.play.find((aid) => {
          const ac = state.cards[aid];
          return Boolean(ac && canCharacterChallenge(state, botId, ac).ok && getLegalChallengeTargets(state, botId, ac).length > 0);
        });
        if (readyAlly) {
          return {
            type: 'activate_ability',
            cardInstanceId: cid,
            effectIndex: eIdx,
            targetInstanceId: readyAlly,
          };
        }
      }
    }
  }

  // 7. Mandatory Reckless challengers first so bot never gets stuck
  const mandatoryReckless = getRecklessMandatoryChallengers(state, botId);
  for (const cid of mandatoryReckless) {
    const pick = pickBestChallengeTarget(state, botId, cid, true);
    if (pick) {
      return { type: 'challenge', attackerId: cid, targetId: pick.targetId };
    }
  }

  // 8. Profitable Challenges
  for (const cid of bot.zones.play) {
    const pick = pickBestChallengeTarget(state, botId, cid, false);
    if (pick && pick.value > 0) {
      return { type: 'challenge', attackerId: cid, targetId: pick.targetId };
    }
  }

  // 9. Quest with remaining ready characters (passing Support target when available)
  if (readyQuesters.length > 0) {
    readyQuesters.sort((a, b) => getQuestLore(state, b) - getQuestLore(state, a));
    const quester = readyQuesters[0];
    const qDef = state.definitions[quester.definitionId]!;
    const supportTargetId = hasEffectiveSupport(state, quester)
      ? getSupportTargets(state, botId, quester)[0]
      : undefined;
    const questEffects = getCardStructuredEffects(qDef, 'on_quest').filter((e) =>
      lorcanaEffectConditionMet(state, botId, quester.instanceId, e),
    );
    const targetPick = pickBestTargetForEffects(state, botId, questEffects);

    return {
      type: 'quest',
      cardInstanceId: quester.instanceId,
      supportTargetId,
      targetInstanceId: targetPick.targetId,
    };
  }

  // 10. Done — pass turn
  return { type: 'pass_turn' };
}

export function executeSafeLorcanaBotStep(
  state: LorcanaGameState,
  botId: string,
  now = Date.now(),
  rng: () => number = Math.random,
): {
  state: LorcanaGameState;
  forcedAdvance: boolean;
  actionTaken: LorcanaAction | null;
  error?: string;
} {
  if (
    state.botActionsInPhase >= MAX_LORCANA_BOT_ACTIONS_PER_PHASE ||
    state.botActionsInTurn >= MAX_LORCANA_BOT_ACTIONS_PER_TURN
  ) {
    const fb = applyLorcanaAction(state, botId, { type: 'pass_turn', force: true }, now, rng);
    return {
      state: fb.ok ? fb.state : state,
      forcedAdvance: true,
      actionTaken: { type: 'pass_turn', force: true },
      error: 'Limite anti-loop do bot Lorcana atingido.',
    };
  }

  try {
    const action = decideNextLorcanaBotAction(state, botId);
    if (!action) {
      const fb = applyLorcanaAction(state, botId, { type: 'pass_turn', force: true }, now, rng);
      return { state: fb.ok ? fb.state : state, forcedAdvance: true, actionTaken: null };
    }
    const res = applyLorcanaAction(state, botId, action, now, rng);
    if (res.ok) {
      return { state: res.state, forcedAdvance: false, actionTaken: action };
    }
    const fb = applyLorcanaAction(state, botId, { type: 'pass_turn', force: true }, now, rng);
    return {
      state: fb.ok ? fb.state : state,
      forcedAdvance: true,
      actionTaken: { type: 'pass_turn', force: true },
      error: res.error,
    };
  } catch (err) {
    const fb = applyLorcanaAction(state, botId, { type: 'pass_turn', force: true }, now, rng);
    return {
      state: fb.ok ? fb.state : state,
      forcedAdvance: true,
      actionTaken: { type: 'pass_turn', force: true },
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
