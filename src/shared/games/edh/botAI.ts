import { canCreatureAttack, canCreatureBlock } from './combat.ts';
import {
  countControlledSubtype,
  getLegalSpellTargets,
  getSpellTargetRequirement,
  isCardInstantSpeed,
  validateSpellTarget,
} from './effects.ts';
import { applyEdhAction, getActivatedAbilityBlocker } from './engine.ts';
import { computeAutoTapPlan } from './mana.ts';
import {
  getCommanderTaxExtraCost,
  getEffectiveCardStats,
  getLivingOpponents,
  isArtifactOrEnchantment,
} from './rules.ts';
import type { BotStepCheck } from '../../platform/adapter.ts';
import type {
  CardDefinition,
  DeclaredAttacker,
  DeclaredBlocker,
  EdhAction,
  EdhGameState,
  StackItem,
} from './types.ts';

export const MAX_BOT_ACTIONS_PER_PHASE = 8;

/** Static/activated data plus explicit trigger effects, for bot valuation. */
function allCardEffects(def: CardDefinition) {
  return [...(def.effects ?? []), ...(def.triggers ?? []).flatMap((t) => t.effects)];
}
export const MAX_BOT_ACTIONS_PER_TURN = 20;
export const MAX_STACK_RESPONSES = 4;

/**
 * Scores each living opponent based on recent damage dealt to the bot,
 * battlefield power & creature count, lands/ramp advantage, commander presence,
 * life total, and hand size.
 */
export function assessThreatScores(state: EdhGameState, botId: string): Record<string, number> {
  const scores: Record<string, number> = {};
  const opponents = getLivingOpponents(state, botId);
  const bot = state.players[botId];

  for (const opp of opponents) {
    let boardPower = 0;
    let creatureCount = 0;
    let rampCount = 0;
    let hasCommander = 0;

    for (const id of opp.zones.battlefield) {
      const card = state.cards[id];
      const def = card ? state.definitions[card.definitionId] : undefined;
      if (!card || !def) continue;
      if (def.isLand || def.effects?.some((e) => e.type === 'mana_rock')) {
        rampCount += 1;
      }
      if (def.isCreature) {
        creatureCount += 1;
        const stats = getEffectiveCardStats(card, def, state);
        boardPower += Math.max(0, stats.power);
        if (card.isCommander) hasCommander = 1;
      }
    }

    const recentDmg = bot?.recentDamageTakenFrom[opp.playerId] ?? 0;
    scores[opp.playerId] =
      recentDmg * 2.8 +
      boardPower * 1.4 +
      creatureCount * 0.9 +
      rampCount * 0.7 +
      hasCommander * 6 +
      opp.life * 0.25 +
      opp.zones.hand.length * 0.8;
  }

  return scores;
}

export function assessThreat(state: EdhGameState, botId: string): string | null {
  const scores = assessThreatScores(state, botId);
  const entries = Object.entries(scores);
  if (entries.length === 0) return null;
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0][0];
}

export function needsBotStep(state: EdhGameState): BotStepCheck {
  if (state.winnerId) return { shouldAct: false };

  // Stack priority takes precedence over normal turn/combat flow
  if (state.stack.length > 0) {
    const priorityPlayer = state.players[state.priorityPlayerId];
    if (priorityPlayer && priorityPlayer.isBot && !priorityPlayer.eliminated) {
      return { shouldAct: true, botId: priorityPlayer.playerId };
    }
    return { shouldAct: false };
  }

  if (state.phase === 'combat_blockers' && state.combat) {
    const attackedDefenders = Array.from(new Set(state.combat.attackers.map((a) => a.defenderPlayerId)));
    const pendingBotDefender = attackedDefenders.find((defId) => {
      const p = state.players[defId];
      return p && p.isBot && !p.eliminated && !state.combat!.defendersReady.includes(defId);
    });
    if (pendingBotDefender) {
      return { shouldAct: true, botId: pendingBotDefender };
    }
    const pendingHumanDefender = attackedDefenders.some((defId) => {
      const p = state.players[defId];
      return p && !p.isBot && !p.eliminated && !state.combat!.defendersReady.includes(defId);
    });
    if (pendingHumanDefender) {
      return { shouldAct: false };
    }
  }

  const active = state.players[state.activePlayerId];
  if (active && active.isBot && !active.eliminated) {
    return { shouldAct: true, botId: active.playerId };
  }

  return { shouldAct: false };
}

function chooseBestOpponentCreatureId(
  state: EdhGameState,
  botId: string,
  threatId: string | null,
  options?: { allowIndestructible?: boolean },
): string | undefined {
  const allowIndestructible = options?.allowIndestructible ?? true;
  const ordered = getLivingOpponents(state, botId).sort((a, b) => {
    if (a.playerId === threatId) return -1;
    if (b.playerId === threatId) return 1;
    return b.life - a.life;
  });

  let bestId: string | undefined;
  let bestScore = -1;
  for (const opp of ordered) {
    for (const cid of opp.zones.battlefield) {
      const c = state.cards[cid];
      const d = c ? state.definitions[c.definitionId] : undefined;
      if (!c || !d || !d.isCreature) continue;
      const stats = getEffectiveCardStats(c, d, state);
      if (stats.keywords.has('hexproof')) continue;
      if (!allowIndestructible && stats.keywords.has('indestructible')) continue;
      const score =
        stats.power * 2 +
        stats.toughness +
        (c.isCommander ? 5 : 0) +
        (opp.playerId === threatId ? 2 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestId = cid;
      }
    }
  }
  return bestId;
}

function chooseBestOpponentArtifactOrEnchantmentId(
  state: EdhGameState,
  botId: string,
  threatId: string | null,
): string | undefined {
  let bestId: string | undefined;
  let bestScore = -1;
  for (const opp of getLivingOpponents(state, botId)) {
    for (const cid of opp.zones.battlefield) {
      const c = state.cards[cid];
      const d = c ? state.definitions[c.definitionId] : undefined;
      if (!c || !d || !isArtifactOrEnchantment(d)) continue;
      const stats = getEffectiveCardStats(c, d, state);
      if (stats.keywords.has('hexproof') || stats.keywords.has('indestructible')) continue;
      const score =
        d.cmc +
        (d.effects?.some((e) => e.type === 'mana_rock') ? 3 : 0) +
        (opp.playerId === threatId ? 2 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestId = cid;
      }
    }
  }
  return bestId;
}

function scoreSpellPriority(
  def: CardDefinition,
  turnNumber: number,
  isCommander: boolean,
  hasOppCreature: boolean,
  hasOppPermanent: boolean,
): number {
  let score = def.cmc;
  const earlyGame = turnNumber <= 4;
  if (isCommander) score += earlyGame ? 7 : 9;
  if (allCardEffects(def).some((e) => e.type === 'mana_rock' || e.type === 'ramp_land' || e.type === 'extra_land_play')) {
    score += earlyGame ? 12 : 5;
  }
  if (allCardEffects(def).some((e) => e.type === 'create_token')) score += 6;
  if (allCardEffects(def).some((e) => e.type === 'draw')) score += 5;
  if (allCardEffects(def).some((e) => e.type === 'drain')) score += 6;
  if (allCardEffects(def).some((e) => e.type === 'destroy_creature' || e.type === 'bounce' || e.type === 'exile_permanent') && hasOppCreature) {
    score += 7;
  }
  if (allCardEffects(def).some((e) => e.type === 'destroy_artifact_enchantment') && hasOppPermanent) {
    score += 6;
  }
  if (allCardEffects(def).some((e) => e.type === 'reanimate')) score += 8;
  if (allCardEffects(def).some((e) => e.type === 'sacrifice')) score += 6;
  if (allCardEffects(def).some((e) => e.type === 'tutor_card')) score += earlyGame ? 10 : 7;
  if (allCardEffects(def).some((e) => e.type === 'draw_discard')) score += 6;
  if (def.isCreature) score += 4;
  return score;
}

function shouldBotCounterStackItem(state: EdhGameState, botId: string, item: StackItem): boolean {
  if (item.controllerId === botId || item.kind !== 'spell') return false;
  const bot = state.players[botId];
  if (!bot) return false;

  const sourceCard = state.cards[item.sourceCardId];
  const sourceDef = state.definitions[item.sourceDefinitionId];
  if (!sourceDef) return false;

  // Counter enemy commanders or high-CMC threats
  if (sourceCard?.isCommander || item.fromCommandZone) return true;
  if (sourceDef.cmc >= 4 && sourceDef.isCreature) return true;

  const effects = item.effect === 'manual' ? [] : item.effect;
  // Counter board wipes when bot has creatures on board
  if (effects.some((e) => e.type === 'board_wipe' || (e.type === 'bounce' && e.target === 'all_opponent_creatures'))) {
    const botCreatures = bot.zones.battlefield.filter(
      (id) => state.definitions[state.cards[id]?.definitionId]?.isCreature,
    ).length;
    if (botCreatures >= 1) return true;
  }

  // Counter targeted removal aiming at bot's commander
  if (effects.some((e) => e.type === 'destroy_creature' || e.type === 'bounce')) {
    const targetingBotCommander = item.targetIds.some((tid) => {
      const targetCard = state.cards[tid];
      return Boolean(targetCard && targetCard.controllerId === botId && targetCard.isCommander);
    });
    if (targetingBotCommander) return true;
  }

  // Counter an opponent's counterspell targeting the bot's own spell on the stack
  if (effects.some((e) => e.type === 'counter_spell')) {
    const counteringBotSpell = item.targetIds.some((tid) => {
      const targetedItem = state.stack.find((s) => s.id === tid);
      return Boolean(targetedItem && targetedItem.controllerId === botId);
    });
    if (counteringBotSpell) return true;
  }

  return false;
}

/**
 * Pick a beneficial activated ability worth using in a main phase.
 * Conservative v1: only tap-cost abilities (so it can never loop), no
 * required target, and only clearly positive effects. Token makers that
 * scale with the board (Krenko) wait for a minimum board so the tap is
 * not wasted on a single token early.
 */
function chooseBotActivatedAbility(state: EdhGameState, botId: string): EdhAction | null {
  const bot = state.players[botId];
  if (!bot) return null;
  for (const cid of bot.zones.battlefield) {
    const card = state.cards[cid];
    const def = card ? state.definitions[card.definitionId] : undefined;
    if (!card || !def?.activatedAbilities) continue;
    for (let i = 0; i < def.activatedAbilities.length; i++) {
      const ability = def.activatedAbilities[i];
      if (ability.target) continue;
      if (!ability.cost.some((c) => c.type === 'tap')) continue;
      const beneficial = ability.effects.every((e) =>
        ['create_token', 'draw', 'lifegain', 'add_counters', 'buff_until_eot'].includes(e.type),
      );
      if (!beneficial || ability.effects.length === 0) continue;
      const scaling = ability.effects.find(
        (e) => e.type === 'create_token' && e.countPerControlledSubtype,
      );
      if (scaling && scaling.type === 'create_token' && scaling.countPerControlledSubtype) {
        const board = countControlledSubtype(state, botId, scaling.countPerControlledSubtype);
        if (board < 3) continue;
      }
      if (getActivatedAbilityBlocker(state, botId, cid, i)) continue;
      return { type: 'activate_ability', cardInstanceId: cid, abilityIndex: i };
    }
  }
  return null;
}

export function decideNextBotAction(state: EdhGameState, botId: string): EdhAction | null {
  const bot = state.players[botId];
  if (!bot || !bot.isBot || bot.eliminated || state.winnerId) return null;

  // Stack priority response handling
  if (state.stack.length > 0) {
    if (state.priorityPlayerId !== botId) return null;
    if (state.stackResponsesCount >= MAX_STACK_RESPONSES) {
      return { type: 'pass_priority' };
    }

    const topItem = state.stack[state.stack.length - 1];
    if (topItem && topItem.controllerId !== botId && shouldBotCounterStackItem(state, botId, topItem)) {
      for (const cid of bot.zones.hand) {
        const card = state.cards[cid];
        const def = card ? state.definitions[card.definitionId] : undefined;
        if (!card || !def || def.isLand || !isCardInstantSpeed(def)) continue;
        if (!def.effects?.some((e) => e.type === 'counter_spell')) continue;
        const plan = computeAutoTapPlan(state, botId, def.manaCost, 0);
        if (!plan.canPay) continue;
        const req = getSpellTargetRequirement(def);
        if (req && !validateSpellTarget(state, botId, req, topItem.id).ok) continue;
        return {
          type: 'play_card',
          cardInstanceId: cid,
          targetId: topItem.id,
          autoPay: true,
        };
      }
    }

    // Respond with instant protection_eot when opponent removal targets a bot creature/commander
    if (topItem && topItem.controllerId !== botId && topItem.effect !== 'manual') {
      const isTargetedRemoval = topItem.effect.some(
        (e) =>
          e.type === 'destroy_creature' ||
          e.type === 'exile_permanent' ||
          (e.type === 'damage' && e.target === 'any_creature'),
      );
      if (isTargetedRemoval) {
        const threatenedOwnCreatureId = topItem.targetIds.find((tid) => {
          const tc = state.cards[tid];
          const td = tc ? state.definitions[tc.definitionId] : undefined;
          return Boolean(
            tc &&
              td &&
              tc.controllerId === botId &&
              tc.zone === 'battlefield' &&
              (tc.isCommander || td.isCreature),
          );
        });
        if (threatenedOwnCreatureId) {
          for (const cid of bot.zones.hand) {
            const card = state.cards[cid];
            const def = card ? state.definitions[card.definitionId] : undefined;
            if (!card || !def || def.isLand || !isCardInstantSpeed(def)) continue;
            if (!def.effects?.some((e) => e.type === 'protection_eot')) continue;
            const plan = computeAutoTapPlan(state, botId, def.manaCost, 0);
            if (!plan.canPay) continue;
            const req = getSpellTargetRequirement(def);
            if (req && !validateSpellTarget(state, botId, req, threatenedOwnCreatureId).ok) continue;
            return {
              type: 'play_card',
              cardInstanceId: cid,
              targetId: req ? threatenedOwnCreatureId : undefined,
              autoPay: true,
            };
          }
        }
      }
    }

    return { type: 'pass_priority' };
  }

  // Defending bot declares blockers
  if (state.phase === 'combat_blockers' && state.combat) {
    const incoming = state.combat.attackers.filter((a) => a.defenderPlayerId === botId);
    if (incoming.length > 0 && !state.combat.defendersReady.includes(botId)) {
      const blockers = chooseBotBlockers(state, botId, incoming);
      return { type: 'declare_blockers', blockers };
    }
  }

  if (state.activePlayerId !== botId) return null;

  switch (state.phase) {
    case 'untap':
    case 'draw':
      return { type: 'advance_phase' };

    case 'main1':
    case 'main2': {
      // 1. Play land up to land limit
      const landLimit = 1 + bot.extraLandPlaysThisTurn;
      if (bot.landPlaysThisTurn < landLimit) {
        const landId = bot.zones.hand.find((cid) => state.definitions[state.cards[cid]?.definitionId]?.isLand);
        if (landId) {
          return { type: 'play_card', cardInstanceId: landId, autoPay: true };
        }
      }

      // 2. Cast highest-priority affordable spell or commander
      const threatId = assessThreat(state, botId);
      const targetKillableCreatureId = chooseBestOpponentCreatureId(state, botId, threatId, {
        allowIndestructible: false,
      });
      const targetAnyCreatureId = chooseBestOpponentCreatureId(state, botId, threatId, {
        allowIndestructible: true,
      });
      const targetPermanentId = chooseBestOpponentArtifactOrEnchantmentId(state, botId, threatId);

      const candidates: Array<{ cardInstanceId: string; cost: number; score: number; targetId?: string }> = [];

      // Commander from command zone (only in formats using commanders)
      for (const cmdId of bot.zones.commandZone) {
        if (!state.players[botId]?.commanderIds.includes(cmdId)) continue;
        const cmd = state.cards[cmdId];
        const def = cmd ? state.definitions[cmd.definitionId] : undefined;
        if (!cmd || !def) continue;
        const tax = getCommanderTaxExtraCost(bot, cmdId);
        const plan = computeAutoTapPlan(state, botId, def.manaCost, tax);
        if (plan.canPay) {
          candidates.push({
            cardInstanceId: cmdId,
            cost: plan.totalCost,
            score: scoreSpellPriority(
              def,
              state.turnNumber,
              true,
              Boolean(targetAnyCreatureId),
              Boolean(targetPermanentId),
            ),
          });
        }
      }

      for (const cid of bot.zones.hand) {
        const card = state.cards[cid];
        const def = card ? state.definitions[card.definitionId] : undefined;
        if (!card || !def || def.isLand) continue;

        const effects = allCardEffects(def);
        // Skip single-target spells with no legal target
        if (
          effects.length > 0 &&
          effects.every((e) => e.type === 'destroy_creature') &&
          !targetKillableCreatureId
        ) {
          continue;
        }
        if (
          effects.length > 0 &&
          effects.every((e) => e.type === 'destroy_artifact_enchantment') &&
          !targetPermanentId
        ) {
          continue;
        }
        if (
          effects.length > 0 &&
          effects.every((e) => e.type === 'bounce' && e.target === 'opponent_creature') &&
          !targetAnyCreatureId
        ) {
          continue;
        }
        if (
          effects.some((e) => e.type === 'bounce' && e.target === 'all_opponent_creatures')
        ) {
          const oppCreatures = getLivingOpponents(state, botId).reduce(
            (sum, o) => sum + o.zones.battlefield.filter((id) => state.definitions[state.cards[id]?.definitionId]?.isCreature).length,
            0,
          );
          if (oppCreatures < 2) continue;
        }
        // Only board wipe when behind on creatures
        if (effects.some((e) => e.type === 'board_wipe')) {
          const ownCount = bot.zones.battlefield.filter((id) => state.definitions[state.cards[id]?.definitionId]?.isCreature).length;
          const oppTotal = getLivingOpponents(state, botId).reduce(
            (sum, o) => sum + o.zones.battlefield.filter((id) => state.definitions[state.cards[id]?.definitionId]?.isCreature).length,
            0,
          );
          if (oppTotal <= ownCount + 1) continue;
        }

        const plan = computeAutoTapPlan(state, botId, def.manaCost, 0);
        if (!plan.canPay) continue;

        let targetId: string | undefined;
        if (effects.some((e) => e.type === 'destroy_creature')) {
          targetId = targetKillableCreatureId;
        } else if (effects.some((e) => e.type === 'exile_permanent')) {
          targetId = targetAnyCreatureId ?? targetPermanentId;
        } else if (effects.some((e) => e.type === 'damage' && e.target === 'any_creature')) {
          targetId = targetKillableCreatureId ?? threatId ?? undefined;
        } else if (effects.some((e) => e.type === 'bounce' && e.target === 'opponent_creature')) {
          targetId = targetAnyCreatureId;
        } else if (effects.some((e) => e.type === 'destroy_artifact_enchantment')) {
          targetId = targetPermanentId;
        } else if (effects.some((e) => (e.type === 'damage' || e.type === 'drain' || e.type === 'sacrifice') && e.target === 'opponent')) {
          targetId = threatId ?? undefined;
        } else if (effects.some((e) => e.type === 'reanimate')) {
          const reqReanimate = getSpellTargetRequirement(def);
          if (reqReanimate) {
            const graveTargets = getLegalSpellTargets(state, botId, reqReanimate);
            if (graveTargets.length === 0) continue;
            // Pick highest-CMC/impact creature in graveyard
            graveTargets.sort((a, b) => {
              const da = state.definitions[state.cards[a.id]?.definitionId];
              const db = state.definitions[state.cards[b.id]?.definitionId];
              const score = (d?: CardDefinition) =>
                d ? d.cmc * 2 + (Number(d.power) || 0) + (Number(d.toughness) || 0) : 0;
              return score(db) - score(da);
            });
            targetId = graveTargets[0].id;
          }
        } else if (effects.some((e) => e.type === 'protection_eot')) {
          // Reserve protection_eot for responding on the stack unless no other option
          continue;
        }

        const targetReq = getSpellTargetRequirement(def);
        if (targetReq && !targetReq.isOptionalPermanentEtb) {
          if (!targetId || !validateSpellTarget(state, botId, targetReq, targetId).ok) {
            const fallbackTargets = getLegalSpellTargets(state, botId, targetReq);
            if (fallbackTargets.length === 0) continue;
            targetId = fallbackTargets[0].id;
          }
        } else if (targetReq && targetId && !validateSpellTarget(state, botId, targetReq, targetId).ok) {
          targetId = undefined;
        }

        candidates.push({
          cardInstanceId: cid,
          cost: plan.totalCost,
          score: scoreSpellPriority(
            def,
            state.turnNumber,
            false,
            Boolean(targetKillableCreatureId || targetAnyCreatureId),
            Boolean(targetPermanentId),
          ),
          targetId,
        });
      }

      if (candidates.length > 0) {
        candidates.sort((a, b) => b.score - a.score || b.cost - a.cost);
        const pick = candidates[0];
        return {
          type: 'play_card',
          cardInstanceId: pick.cardInstanceId,
          targetId: pick.targetId,
          autoPay: true,
        };
      }

      // 3. Activate a beneficial tap ability (e.g. Krenko before combat,
      // after casting every Goblin spell that grows the token count).
      const activation = chooseBotActivatedAbility(state, botId);
      if (activation) return activation;

      return { type: 'advance_phase' };
    }

    case 'combat_attackers': {
      const threatId = assessThreat(state, botId);
      if (!threatId) return { type: 'advance_phase' };

      const opponents = getLivingOpponents(state, botId);
      // Prefer open opponent with high threat
      const openOpponents = opponents.filter(
        (o) => !o.zones.battlefield.some((id) => {
          const c = state.cards[id];
          const d = c ? state.definitions[c.definitionId] : undefined;
          return Boolean(c && d && d.isCreature && !c.tapped);
        }),
      );
      const preferredTarget =
        openOpponents.length > 0 ? openOpponents[0].playerId : threatId;

      const attackers: DeclaredAttacker[] = [];
      for (const cid of bot.zones.battlefield) {
        const card = state.cards[cid];
        const def = card ? state.definitions[card.definitionId] : undefined;
        if (!card || !def) continue;
        if (!canCreatureAttack(state, botId, card).ok) continue;
        const stats = getEffectiveCardStats(card, def, state);
        if (stats.power <= 0) continue;

        const targetPlayer = state.players[preferredTarget];
        const defenderHasBigger = targetPlayer.zones.battlefield.some((did) => {
          const dc = state.cards[did];
          const dd = dc ? state.definitions[dc.definitionId] : undefined;
          if (!dc || !dd || !dd.isCreature || dc.tapped) return false;
          const ds = getEffectiveCardStats(dc, dd, state);
          if (stats.keywords.has('flying') && !ds.keywords.has('flying') && !ds.keywords.has('reach')) {
            return false;
          }
          return ds.power >= stats.toughness && ds.toughness > stats.power;
        });

        const safeAttack =
          !defenderHasBigger ||
          stats.keywords.has('vigilance') ||
          stats.keywords.has('indestructible') ||
          stats.keywords.has('flying') ||
          stats.keywords.has('menace') ||
          state.turnNumber >= 6;

        if (safeAttack) {
          attackers.push({ attackerId: cid, defenderPlayerId: preferredTarget });
        }
      }
      return { type: 'declare_attackers', attackers };
    }

    case 'combat_damage':
      return { type: 'resolve_combat_damage' };

    case 'combat_blockers':
      return { type: 'resolve_combat_damage' };

    case 'end':
      return { type: 'pass_turn' };
  }
}

function chooseBotBlockers(
  state: EdhGameState,
  botId: string,
  incoming: DeclaredAttacker[],
): DeclaredBlocker[] {
  const bot = state.players[botId];
  if (!bot) return [];

  const available = bot.zones.battlefield
    .map((id) => state.cards[id])
    .filter(
      (c): c is NonNullable<typeof c> =>
        Boolean(c) && !c.tapped && Boolean(state.definitions[c.definitionId]?.isCreature),
    );

  const used = new Set<string>();
  const blockers: DeclaredBlocker[] = [];

  const sortedIncoming = [...incoming].sort((a, b) => {
    const ca = state.cards[a.attackerId];
    const cb = state.cards[b.attackerId];
    const sa = getEffectiveCardStats(ca, state.definitions[ca.definitionId], state);
    const sb = getEffectiveCardStats(cb, state.definitions[cb.definitionId], state);
    return (cb.isCommander ? 10 : 0) + sb.power - ((ca.isCommander ? 10 : 0) + sa.power);
  });

  for (const att of sortedIncoming) {
    const attCard = state.cards[att.attackerId];
    const attDef = state.definitions[attCard.definitionId];
    const attStats = getEffectiveCardStats(attCard, attDef, state);

    const legal = available.filter(
      (b) => !used.has(b.instanceId) && canCreatureBlock(state, botId, b, attCard).ok,
    );
    if (legal.length === 0) continue;

    // Handle Menace: double-block only if lethal/commander threat and >=2 blockers available
    if (attStats.keywords.has('menace')) {
      const dangerous = attCard.isCommander || bot.life <= attStats.power * 2;
      if (dangerous && legal.length >= 2) {
        const pair = legal.slice(0, 2);
        for (const p of pair) {
          used.add(p.instanceId);
          blockers.push({ blockerId: p.instanceId, attackerId: attCard.instanceId });
        }
      }
      continue;
    }

    const indestructible = legal.find((b) =>
      getEffectiveCardStats(b, state.definitions[b.definitionId], state).keywords.has('indestructible'),
    );
    const winning = legal.find((b) => {
      const bs = getEffectiveCardStats(b, state.definitions[b.definitionId], state);
      return bs.power >= attStats.toughness && bs.toughness > attStats.power;
    });
    const deathtouch = legal.find((b) =>
      getEffectiveCardStats(b, state.definitions[b.definitionId], state).keywords.has('deathtouch'),
    );
    const chumpForLethal =
      attCard.isCommander || bot.life <= attStats.power * 2 || bot.life <= 10 ? legal[0] : undefined;

    const pick = indestructible ?? winning ?? deathtouch ?? chumpForLethal;
    if (pick) {
      used.add(pick.instanceId);
      blockers.push({ blockerId: pick.instanceId, attackerId: attCard.instanceId });
    }
  }

  return blockers;
}

/**
 * Executes a single bot step with strict anti-loop guards so GameRoom.alarm()
 * and LocalRoomSession can never stall or loop forever.
 */
export function executeSafeBotStep(
  state: EdhGameState,
  botId: string,
  now = Date.now(),
  rng: () => number = Math.random,
): { state: EdhGameState; forcedAdvance: boolean; actionTaken: EdhAction | null; error?: string } {
  // Stack priority anti-loop guard
  if (state.stack.length > 0 && state.stackResponsesCount >= MAX_STACK_RESPONSES) {
    const fb = applyEdhAction(state, botId, { type: 'pass_priority' }, now, rng);
    return {
      state: fb.ok ? fb.state : state,
      forcedAdvance: true,
      actionTaken: { type: 'pass_priority' },
      error: 'Limite anti-loop de respostas na pilha atingido — passando prioridade.',
    };
  }

  // Anti-loop safety cap
  if (
    state.stack.length === 0 &&
    (state.botActionsInPhase >= MAX_BOT_ACTIONS_PER_PHASE ||
      state.botActionsInTurn >= MAX_BOT_ACTIONS_PER_TURN)
  ) {
    const fallbackAction: EdhAction =
      state.phase === 'end' || state.botActionsInTurn >= MAX_BOT_ACTIONS_PER_TURN
        ? { type: 'pass_turn' }
        : state.phase === 'combat_blockers'
          ? { type: 'declare_blockers', blockers: [] }
          : { type: 'advance_phase' };
    const fb = applyEdhAction(state, botId, fallbackAction, now, rng);
    return {
      state: fb.ok ? fb.state : state,
      forcedAdvance: true,
      actionTaken: fallbackAction,
      error: 'Limite anti-loop de ações do bot atingido — avançando fase.',
    };
  }

  try {
    const action = decideNextBotAction(state, botId);
    if (!action) {
      const fbAction: EdhAction =
        state.stack.length > 0 ? { type: 'pass_priority' } : { type: 'advance_phase' };
      const fb = applyEdhAction(state, botId, fbAction, now, rng);
      return {
        state: fb.ok ? fb.state : state,
        forcedAdvance: true,
        actionTaken: null,
      };
    }

    const res = applyEdhAction(state, botId, action, now, rng);
    if (res.ok) {
      return { state: res.state, forcedAdvance: false, actionTaken: action };
    }

    // Fallback when a bot action is rejected
    const fallbackAction: EdhAction =
      state.stack.length > 0
        ? { type: 'pass_priority' }
        : state.phase === 'combat_blockers'
          ? { type: 'declare_blockers', blockers: [] }
          : state.phase === 'end'
            ? { type: 'pass_turn' }
            : { type: 'advance_phase' };
    const fb = applyEdhAction(state, botId, fallbackAction, now, rng);
    return {
      state: fb.ok ? fb.state : state,
      forcedAdvance: true,
      actionTaken: fallbackAction,
      error: res.error,
    };
  } catch (err) {
    const fb = applyEdhAction(state, botId, { type: 'advance_phase' }, now, rng);
    return {
      state: fb.ok ? fb.state : state,
      forcedAdvance: true,
      actionTaken: { type: 'advance_phase' },
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
