import { getCardStructuredEffects, getEffectTargetKind } from './effects.ts';
import { applyLorcanaAction } from './engine.ts';
import {
  LORCANA_WIN_LORE,
  applyResist,
  canActivateAbility,
  canCharacterChallenge,
  canCharacterQuest,
  getEffectiveStrength,
  getEligibleSingers,
  getLegalChallengeTargets,
  getLegalEffectTargets,
  getReadyInkCount,
  getRecklessMandatoryChallengers,
  getShiftCost,
  getSingerValue,
  getSupportTargets,
  getValidShiftTargets,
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
  const legal = getLegalEffectTargets(state, botId, kind);
  if (legal.length === 0) return undefined;

  const act = effect.action;
  if (act.type === 'banish_character' || act.type === 'return_to_hand') {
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
      const killA = cA.damageMarked + applyResist(act.amount, dA) >= (dA.willpower ?? 1) ? 10 : 0;
      const killB = cB.damageMarked + applyResist(act.amount, dB) >= (dB.willpower ?? 1) ? 10 : 0;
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

  const myDmg = getEffectiveStrength(def, true, card.tempStrengthBonus ?? 0);
  let bestTarget: string | null = null;
  let bestValue = mandatoryReckless ? -9999 : 0;

  for (const tid of legalTargets) {
    const tgt = state.cards[tid];
    const tDef = tgt ? state.definitions[tgt.definitionId] : undefined;
    if (!tgt || !tDef) continue;

    const dealt = applyResist(myDmg, tDef);
    const killsTarget = tgt.damageMarked + dealt >= (tDef.willpower ?? 1);
    const taken =
      tDef.type === 'Character'
        ? applyResist(getEffectiveStrength(tDef, false, tgt.tempStrengthBonus ?? 0), def)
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

export function decideNextLorcanaBotAction(
  state: LorcanaGameState,
  botId: string,
): LorcanaAction | null {
  const bot = state.players[botId];
  if (!bot || !bot.isBot || bot.eliminated || state.winnerId) return null;

  // 0. Resolve private look_top modal if pending
  if (state.pendingLookTop && state.pendingLookTop.playerId === botId) {
    const { cardIds, allowHand, keepType } = state.pendingLookTop;
    const eligible = keepType
      ? cardIds.filter(
          (cid) => state.definitions[state.cards[cid]?.definitionId]?.type === keepType,
        )
      : cardIds;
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
    (sum, c) => sum + (state.definitions[c.definitionId]?.lore ?? 0),
    0,
  );
  if (readyQuesters.length > 0 && bot.lore + potentialLore >= LORCANA_WIN_LORE) {
    readyQuesters.sort(
      (a, b) =>
        (state.definitions[b.definitionId]?.lore ?? 0) -
        (state.definitions[a.definitionId]?.lore ?? 0),
    );
    return { type: 'quest', cardInstanceId: readyQuesters[0].instanceId };
  }

  // 2. Place 1 inkable card into Inkwell per turn (target up to ~7 ink)
  if (!bot.inkedThisTurn && bot.zones.inkwell.length < 7 && bot.zones.hand.length >= 2) {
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
    const singers = getEligibleSingers(state, botId, def);
    if (singers.length === 0) continue;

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
    if (shiftCost === null || shiftCost > readyInk) continue;
    const validTargets = getValidShiftTargets(state, botId, def);
    if (validTargets.length === 0) continue;

    const effects = getCardStructuredEffects(def, 'on_play');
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
      if (!def || def.cost > readyInk) return null;
      const effects = getCardStructuredEffects(def, 'on_play');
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
      enterExerted: playable[0].def.keywords.includes('bodyguard') && hasExertedThreat,
    };
  }

  // 6. Activate structured `activate_exert` abilities (ramp, heal, damage, buff)
  for (let i = 0; i < bot.zones.play.length; i++) {
    const cid = bot.zones.play[i];
    const card = state.cards[cid];
    const def = card ? state.definitions[card.definitionId] : undefined;
    if (!card || !def) continue;
    const activatable = getCardStructuredEffects(def, 'activate_exert');
    for (let eIdx = 0; eIdx < activatable.length; eIdx++) {
      const effect = activatable[eIdx];
      if (!canActivateAbility(state, botId, card, effect).ok) continue;

      const a = effect.action;
      if (a.type === 'ramp_ink' && bot.zones.inkwell.length < 8 && bot.zones.deck.length > 5) {
        return { type: 'activate_ability', cardInstanceId: cid, effectIndex: eIdx };
      }
      if (a.type === 'heal_damage' || a.type === 'deal_damage') {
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
    readyQuesters.sort(
      (a, b) =>
        (state.definitions[b.definitionId]?.lore ?? 0) -
        (state.definitions[a.definitionId]?.lore ?? 0),
    );
    const quester = readyQuesters[0];
    const qDef = state.definitions[quester.definitionId]!;
    const supportTargetId = qDef.keywords.includes('support')
      ? getSupportTargets(state, botId, quester)[0]
      : undefined;
    const questEffects = getCardStructuredEffects(qDef, 'on_quest');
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
