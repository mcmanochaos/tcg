import type { BotStepCheck } from '../../platform/adapter.ts';
import {
  canActivateMainAbility,
  canPayOpSpecCosts,
  chooseBestTargetForEffect,
  getActivateMainAbilities,
  getCardAbilitiesForTiming,
  getLegalTargetsForEffect,
  opConditionMet,
} from './effects.ts';
import { getOpCounterEventPower } from './cardCatalog.ts';
import { applyOpAction } from './engine.ts';
import {
  OP_MAX_CHARACTERS,
  canCardAttack,
  getEffectivePower,
  getLegalAttackTargets,
  getLegalBlockers,
  getOpDonOnField,
  getOpHandCounterValue,
  getOpPlayCost,
} from './rules.ts';
import type { OpAction, OpGameState } from './types.ts';

export const MAX_OP_BOT_ACTIONS_PER_TURN = 40;

export function needsOpBotStep(state: OpGameState): BotStepCheck {
  if (state.winnerId) return { shouldAct: false };

  if (state.pendingSearch) {
    const searcher = state.players[state.pendingSearch.playerId];
    if (searcher && searcher.isBot && !searcher.eliminated) {
      return { shouldAct: true, botId: searcher.playerId };
    }
    return { shouldAct: false };
  }

  if (state.pendingBattle) {
    const defender = state.players[state.pendingBattle.defenderPlayerId];
    if (defender && defender.isBot && !defender.eliminated) {
      return { shouldAct: true, botId: defender.playerId };
    }
    return { shouldAct: false };
  }

  const active = state.players[state.activePlayerId];
  if (active && active.isBot && !active.eliminated) {
    return { shouldAct: true, botId: active.playerId };
  }

  return { shouldAct: false };
}

function chooseBestSearchCard(state: OpGameState, botId: string): string | null {
  const search = state.pendingSearch;
  const bot = state.players[botId];
  if (!search || !bot || search.eligibleCardIds.length === 0) return null;

  const lowLife = bot.zones.life.length <= 2;
  const scored = search.eligibleCardIds
    .map((cid) => {
      const def = state.definitions[state.cards[cid]?.code];
      if (!def) return { cid, score: -1 };
      let score = def.cost * 2;
      if (lowLife && (def.counter ?? 0) >= 2000) score += 20;
      if (def.keywords.includes('blocker') && lowLife) score += 14;
      if (def.keywords.includes('rush')) score += 10;
      if (def.category === 'character') score += 6;
      if ((def.counter ?? 0) >= 2000) score += 5;
      return { cid, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored[0]?.cid ?? null;
}

export function decideNextOpBotAction(state: OpGameState, botId: string): OpAction | null {
  const bot = state.players[botId];
  if (!bot || !bot.isBot || bot.eliminated || state.winnerId) return null;

  // 0. Resolve pending private search_top modal
  if (state.pendingSearch && state.pendingSearch.playerId === botId) {
    return {
      type: 'resolve_search',
      chosenCardInstanceId: chooseBestSearchCard(state, botId),
    };
  }

  // 1. Defending in pending battle
  if (state.pendingBattle && state.pendingBattle.defenderPlayerId === botId) {
    const battle = state.pendingBattle;
    if (battle.step === 'blocker') {
      const blockers = getLegalBlockers(state, botId, battle);
      const target = state.cards[battle.targetInstanceId];
      const shouldBlock =
        blockers.length > 0 &&
        target?.zone === 'leader' &&
        (bot.zones.life.length <= 2 ||
          blockers.some((b) => (state.definitions[b.code]?.cost ?? 99) <= 2));
      if (shouldBlock) {
        const cheapest = blockers.sort(
          (a, b) => (state.definitions[a.code]?.power ?? 0) - (state.definitions[b.code]?.power ?? 0),
        )[0];
        return { type: 'declare_blocker', blockerInstanceId: cheapest.instanceId };
      }
      return { type: 'declare_blocker', blockerInstanceId: null };
    }

    if (battle.step === 'counter') {
      const attacker = state.cards[battle.attackerInstanceId];
      const attDef = attacker ? state.definitions[attacker.code] : undefined;
      const target = state.cards[battle.targetInstanceId];
      const targetDef = target ? state.definitions[target.code] : undefined;
      if (!attacker || !attDef || !target || !targetDef) {
        return { type: 'pass_counter' };
      }
      const attPwr = getEffectivePower(state, attacker, attDef);
      const defPwr = getEffectivePower(state, target, targetDef);

      // Already blocking the attack -> no counter needed
      if (attPwr < defPwr) {
        return { type: 'pass_counter' };
      }

      const needed = attPwr - defPwr + 1000;
      const isLethal = target.zone === 'leader' && bot.zones.life.length === 0;

      const counterEvents = bot.zones.hand
        .map((cid) => ({ cid, def: state.definitions[state.cards[cid]?.code] }))
        .filter((x) => {
          if (!x.def || x.def.category !== 'event') return false;
          if (getOpCounterEventPower(x.def) <= 0 || bot.activeDon < x.def.cost) return false;
          if (x.def.counterEventTargetName && targetDef.name !== x.def.counterEventTargetName) return false;
          if (
            x.def.counterEventTargetTraitIncludes &&
            !targetDef.traits.some((t) =>
              t.toLowerCase().includes(x.def.counterEventTargetTraitIncludes!.toLowerCase()),
            )
          ) return false;
          if (
            x.def.counterEventDonMinus &&
            getOpDonOnField(state, botId) - x.def.cost < x.def.counterEventDonMinus
          ) return false;
          return true;
        })
        .map((x) => ({ cid: x.cid, power: getOpCounterEventPower(x.def!), isEvent: true }));

      const counterChars = bot.zones.hand
        .map((cid) => ({ cid, def: state.definitions[state.cards[cid]?.code] }))
        .filter((x) => Boolean(x.def && x.def.category !== 'event' && getOpHandCounterValue(state, botId, x.def) > 0))
        .map((x) => ({ cid: x.cid, power: getOpHandCounterValue(state, botId, x.def!), isEvent: false }));

      // Check maximum reachable counter power — never waste counters on an unbeatable attack!
      const allOptions = [...counterEvents, ...counterChars];
      const totalReachable = allOptions.reduce((sum, o) => sum + o.power, 0);
      if (totalReachable < needed) {
        return { type: 'pass_counter' };
      }

      const shouldDefend =
        isLethal ||
        (target.zone === 'leader' && (needed <= 2000 || (bot.zones.life.length <= 2 && needed <= 4000))) ||
        (target.zone === 'characters' && (targetDef.power ?? 0) >= 5000 && needed <= 2000);

      if (!shouldDefend) {
        return { type: 'pass_counter' };
      }

      // Prefer single most economical card that meets `needed`, else highest single option toward lethal
      const singleCover = allOptions
        .filter((o) => o.power >= needed)
        .sort((a, b) => Number(a.isEvent) - Number(b.isEvent) || a.power - b.power)[0];
      if (singleCover) {
        return { type: 'use_counter', cardInstanceId: singleCover.cid };
      }

      // Multi-card defense (e.g. preventing lethal at 0 life)
      const bestPiece = allOptions.sort((a, b) => b.power - a.power)[0];
      if (bestPiece) {
        return { type: 'use_counter', cardInstanceId: bestPiece.cid };
      }
      return { type: 'pass_counter' };
    }

    if (battle.step === 'trigger') {
      const trigCard = battle.triggerCardInstanceId
        ? state.cards[battle.triggerCardInstanceId]
        : undefined;
      const trigDef = trigCard ? state.definitions[trigCard.code] : undefined;
      const hasTriggerEffect = Boolean(
        trigDef && getCardAbilitiesForTiming(trigDef, 'trigger').length > 0,
      );
      return { type: 'resolve_trigger', activate: hasTriggerEffect };
    }
  }

  if (state.activePlayerId !== botId) return null;

  if (state.phase !== 'main') {
    return { type: 'advance_phase' };
  }

  // 2. Use worthwhile [Activate: Main] abilities on board
  const boardCards = [...bot.zones.leader, ...bot.zones.characters, ...bot.zones.stage];
  for (const cid of boardCards) {
    const card = state.cards[cid];
    const def = card ? state.definitions[card.code] : undefined;
    if (!card || !def) continue;
    for (const ab of getActivateMainAbilities(def)) {
      if (!canActivateMainAbility(state, botId, card, ab).ok) continue;

      const needsDonRest = ab.effects.some((e) => e.type === 'give_rested_don');
      if (needsDonRest && bot.restedDon <= 0) continue;

      const isSearch = ab.effects.some((e) => e.type === 'search_top');
      if (isSearch && bot.zones.deck.length === 0) continue;

      const isRestand = ab.effects.some((e) => e.type === 'set_active');
      if (isRestand && !card.rested) continue;

      const isBoost = ab.effects.some((e) => e.type === 'power_boost' || e.type === 'buff_power');
      if (isBoost && state.turnNumber === 1) continue;

      // Não desperdiça ativação sem alvo legal (Buggy/Franky sem carta na mão etc.)
      const targetedEffects = ab.effects.filter((e) => 'requiresTarget' in e && e.requiresTarget);
      if (
        targetedEffects.length > 0 &&
        targetedEffects.every((e) => getLegalTargetsForEffect(state, botId, e, cid).length === 0)
      ) continue;
      if (ab.trashSelfCost && bot.zones.hand.length > 3) continue;
      if (def.code === 'OP09-060' && bot.zones.hand.length < 6) continue;

      const primaryTargeted = ab.effects.find((e) => 'requiresTarget' in e && e.requiresTarget);
      const target = primaryTargeted
        ? chooseBestTargetForEffect(state, botId, primaryTargeted, cid)
        : undefined;

      return {
        type: 'activate_effect',
        cardInstanceId: cid,
        effectId: ab.id,
        targetInstanceId: target?.instanceId,
      };
    }
  }

  // 3. Play best affordable card on curve (selecting optimal target for on_play effects)
  const playable = bot.zones.hand
    .map((cid) => ({ cid, def: state.definitions[state.cards[cid]?.code] }))
    .filter((x): x is { cid: string; def: NonNullable<typeof x.def> } => {
      if (!x.def) return false;
      if (getOpPlayCost(state, botId, x.def) > bot.activeDon) return false;
      if (x.def.category === 'character' && bot.zones.characters.length >= OP_MAX_CHARACTERS) return false;
      if (
        x.def.category === 'character' &&
        bot.cannotPlayCharactersUntilTurn !== undefined &&
        bot.cannotPlayCharactersUntilTurn >= state.turnNumber
      ) return false;
      const onPlay = getCardAbilitiesForTiming(x.def, 'on_play');
      if (x.def.category === 'event' && onPlay.length === 0) return false;
      if (x.def.category === 'stage' && bot.zones.stage.length >= 1 && onPlay.length === 0) return false;
      // Event/Character cujo efeito principal não é pagável ou não tem alvo:
      // guarda para Counter/outro turno em vez de desperdiçar.
      if (x.def.category === 'event' && onPlay.length > 0) {
        const usable = onPlay.some((ab) => {
          if (!opConditionMet(state, botId, ab.condition, x.cid)) return false;
          if (!canPayOpSpecCosts(state, botId, ab, x.cid)) return false;
          const targeted = ab.effects.filter((e) => 'requiresTarget' in e && e.requiresTarget);
          return targeted.length === 0 ||
            targeted.some((e) => getLegalTargetsForEffect(state, botId, e, x.cid).length > 0);
        });
        if (!usable) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const score = (d: typeof a.def) =>
        d.cost * 10 +
        (d.keywords.includes('rush') ? 8 : 0) +
        (d.category === 'character' ? 5 : 0) +
        (d.category === 'stage' ? -15 : 0) +
        (getCardAbilitiesForTiming(d, 'on_play').length > 0 ? 3 : 0);
      return score(b.def) - score(a.def);
    });

  if (playable.length > 0) {
    const pick = playable[0];
    const onPlayEffects = getCardAbilitiesForTiming(pick.def, 'on_play').flatMap((a) => a.effects);
    const targeted = onPlayEffects.find((e) => 'requiresTarget' in e && e.requiresTarget);
    const target = targeted ? chooseBestTargetForEffect(state, botId, targeted, pick.cid) : undefined;
    return {
      type: 'play_card',
      cardInstanceId: pick.cid,
      targetInstanceId: target?.instanceId,
    };
  }

  // 4. Attach leftover DON!! to ready attackers (after Turn 1)
  if (bot.activeDon > 0 && state.turnNumber > 1) {
    const readyAttackers = [...bot.zones.leader, ...bot.zones.characters]
      .map((cid) => state.cards[cid])
      .filter((c): c is NonNullable<typeof c> => Boolean(c && canCardAttack(state, botId, c).ok))
      .sort((a, b) => {
        const da = state.definitions[a.code];
        const db = state.definitions[b.code];
        const aHasWhenAtt = getCardAbilitiesForTiming(da, 'when_attacking').some(
          (ab) => ab.minAttachedDon && a.attachedDon < ab.minAttachedDon,
        );
        const bHasWhenAtt = getCardAbilitiesForTiming(db, 'when_attacking').some(
          (ab) => ab.minAttachedDon && b.attachedDon < ab.minAttachedDon,
        );
        return (
          Number(bHasWhenAtt) - Number(aHasWhenAtt) ||
          (db?.keywords.includes('double_attack') ? 1 : 0) -
            (da?.keywords.includes('double_attack') ? 1 : 0) ||
          getEffectivePower(state, a, da) - getEffectivePower(state, b, db)
        );
      });
    if (readyAttackers.length > 0) {
      return { type: 'attach_don', targetInstanceId: readyAttackers[0].instanceId, count: 1 };
    }
  }

  // 5. Declare profitable attack
  if (state.turnNumber > 1) {
    const targets = getLegalAttackTargets(state, botId);
    if (targets.length > 0) {
      const ready = [...bot.zones.leader, ...bot.zones.characters]
        .map((cid) => state.cards[cid])
        .filter((c): c is NonNullable<typeof c> => Boolean(c && canCardAttack(state, botId, c).ok));

      for (const att of ready) {
        const attDef = state.definitions[att.code];
        const attPwr = getEffectivePower(state, att, attDef);
        const target = targets
          .filter((t) => {
            const td = state.definitions[t.code];
            if (!td || attPwr < getEffectivePower(state, t, td)) return false;
            if (
              t.zone === 'leader' &&
              att.zone === 'characters' &&
              att.playedOnTurn >= state.turnNumber &&
              !attDef.keywords.includes('rush') &&
              !(attDef.code === 'OP15-067' && getOpDonOnField(state, botId) <= 6)
            ) return false;
            return true;
          })
          .sort((a, b) => {
            if (a.zone === 'characters' && b.zone === 'leader') return -1;
            if (a.zone === 'leader' && b.zone === 'characters') return 1;
            return (state.definitions[b.code]?.power ?? 0) - (state.definitions[a.code]?.power ?? 0);
          })[0];
        if (target) {
          return {
            type: 'declare_attack',
            attackerInstanceId: att.instanceId,
            targetInstanceId: target.instanceId,
          };
        }
      }
    }
  }

  return { type: 'pass_turn' };
}

export function executeSafeOpBotStep(
  state: OpGameState,
  botId: string,
  now = Date.now(),
  rng: () => number = Math.random,
): { state: OpGameState; forcedAdvance: boolean; actionTaken: OpAction | null; error?: string } {
  const safeFallback = (): OpAction => {
    if (state.pendingSearch) {
      return { type: 'resolve_search', chosenCardInstanceId: null };
    }
    if (state.pendingBattle) {
      if (state.pendingBattle.step === 'blocker') return { type: 'declare_blocker', blockerInstanceId: null };
      if (state.pendingBattle.step === 'counter') return { type: 'pass_counter' };
      return { type: 'resolve_trigger', activate: false };
    }
    return { type: 'pass_turn' };
  };

  if (
    state.botActionsInTurn >= MAX_OP_BOT_ACTIONS_PER_TURN &&
    !state.pendingBattle &&
    !state.pendingSearch
  ) {
    const fb = applyOpAction(state, botId, { type: 'pass_turn' }, now, rng);
    return {
      state: fb.ok ? fb.state : state,
      forcedAdvance: true,
      actionTaken: { type: 'pass_turn' },
      error: 'Limite anti-loop do bot One Piece atingido.',
    };
  }

  try {
    const action = decideNextOpBotAction(state, botId);
    if (!action) {
      const fallback = safeFallback();
      const fb = applyOpAction(state, botId, fallback, now, rng);
      return { state: fb.ok ? fb.state : state, forcedAdvance: true, actionTaken: fallback };
    }
    const res = applyOpAction(state, botId, action, now, rng);
    if (res.ok) {
      return { state: res.state, forcedAdvance: false, actionTaken: action };
    }
    const fallback = safeFallback();
    const fb = applyOpAction(state, botId, fallback, now, rng);
    return {
      state: fb.ok ? fb.state : state,
      forcedAdvance: true,
      actionTaken: fallback,
      error: res.error,
    };
  } catch (err) {
    const fallback = safeFallback();
    const fb = applyOpAction(state, botId, fallback, now, rng);
    return {
      state: fb.ok ? fb.state : state,
      forcedAdvance: true,
      actionTaken: fallback,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
