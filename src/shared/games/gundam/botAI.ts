import type { BotStepCheck } from '../../platform/adapter.ts';
import {
  applyGundamAction,
  canAffordCard,
  canUnitAttack,
  defOf,
  getUnitAp,
  getUnitHp,
  hasKeyword,
  isLinked,
  legalAttackTargets,
  opponentId,
} from './engine.ts';
import type { GundamAction, GundamGameState } from './types.ts';

/**
 * Bot jogando pelas mesmas regras/motor: mulligan simples, deploy por
 * curva, parear Pilot (Link primeiro), Commands de remoção/buff, atacar
 * (prioriza KO favorável e pressão em Shield), bloquear quando vale e
 * Commands 【Action】 na janela. Sem atalho de motor.
 */

export function needsGundamBotStep(state: GundamGameState): BotStepCheck {
  if (state.winnerId) return { shouldAct: false };
  const isBot = (id: string | null | undefined) => Boolean(id && state.players[id]?.isBot);
  if (state.pendingChoice) {
    return isBot(state.pendingChoice.playerId)
      ? { shouldAct: true, botId: state.pendingChoice.playerId }
      : { shouldAct: false };
  }
  const battle = state.pendingBattle;
  if (battle) {
    if (battle.step === 'block' && isBot(battle.defenderPlayerId)) {
      return { shouldAct: true, botId: battle.defenderPlayerId };
    }
    if (battle.step === 'action' && isBot(battle.actionPriorityId)) {
      return { shouldAct: true, botId: battle.actionPriorityId };
    }
    return { shouldAct: false };
  }
  if (state.endActionPriorityId) {
    return isBot(state.endActionPriorityId)
      ? { shouldAct: true, botId: state.endActionPriorityId }
      : { shouldAct: false };
  }
  // Mulligan pendente de bot (não deveria acontecer: bot nasce resolvido).
  for (const player of Object.values(state.players)) {
    if (player.isBot && !player.mulliganResolved) {
      return { shouldAct: true, botId: player.playerId };
    }
  }
  if (isBot(state.activePlayerId) && state.firstTurnStarted && !state.pendingTurnStartPlayerId) {
    return { shouldAct: true, botId: state.activePlayerId };
  }
  return { shouldAct: false };
}

function chooseFromCandidates(state: GundamGameState, botId: string): string[] {
  const choice = state.pendingChoice!;
  const scored = choice.candidateIds.map((id) => {
    const card = state.cards[id];
    if (!card) return { id, score: 0 };
    const def = defOf(state, card);
    let score = (def.level ?? 0) * 2 + (def.ap ?? def.apBonus ?? 0) + (def.hp ?? def.hpBonus ?? 0);
    if (choice.kind === 'discard') score = -score; // discard weakest
    if (card.ownerId === botId && choice.kind === 'target') score = -score;
    return { id, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const count = Math.max(choice.min, Math.min(choice.max, choice.max));
  return scored.slice(0, count).map((s) => s.id);
}

export function decideNextGundamBotAction(
  state: GundamGameState,
  botId: string,
): GundamAction | null {
  const me = state.players[botId];
  if (!me || state.winnerId) return null;
  const oppId = opponentId(state, botId);
  const opp = state.players[oppId];

  if (!me.mulliganResolved) return { type: 'keep_hand' };

  if (state.pendingChoice && state.pendingChoice.playerId === botId) {
    if (state.pendingChoice.kind === 'burst') return { type: 'resolve_burst', activate: true };
    if (state.pendingChoice.kind === 'mode') return { type: 'resolve_choice', chosenIds: ['0'] };
    return { type: 'resolve_choice', chosenIds: chooseFromCandidates(state, botId) };
  }

  const battle = state.pendingBattle;
  if (battle && battle.step === 'block' && battle.defenderPlayerId === botId) {
    const attacker = state.cards[battle.attackerInstanceId];
    const attackerAp = getUnitAp(state, attacker);
    const targetIsPlayer = battle.targetInstanceId === 'player';
    const shieldsLeft = me.zones.shields.length + (me.zones.base.length > 0 ? 1 : 0);
    const blockers = me.zones.battle
      .map((id) => state.cards[id])
      .filter((c) => c && !c.rested && hasKeyword(state, c, 'blocker') && c.cannotBlockTurn !== state.turnNumber)
      .sort((a, b) => getUnitHp(state, b) - b.damage - (getUnitHp(state, a) - a.damage));
    if (blockers.length > 0 && !hasKeyword(state, attacker, 'high_maneuver')) {
      const best = blockers[0];
      const survives = getUnitHp(state, best) - best.damage > attackerAp;
      const killsAttacker = getUnitAp(state, best) >= getUnitHp(state, attacker) - attacker.damage;
      if (survives || killsAttacker || (targetIsPlayer && shieldsLeft <= 2)) {
        return { type: 'declare_blocker', blockerInstanceId: best.instanceId };
      }
    }
    return { type: 'declare_blocker', blockerInstanceId: null };
  }

  const inActionWindow =
    (battle && battle.step === 'action' && battle.actionPriorityId === botId) ||
    state.endActionPriorityId === botId;
  if (inActionWindow) {
    // Play an Action command if it can remove/rest an enemy Unit.
    for (const id of me.zones.hand) {
      const card = state.cards[id];
      const def = defOf(state, card);
      if (def.type !== 'command') continue;
      if (!(def.abilities ?? []).some((a) => a.timing === 'action')) continue;
      if (canAffordCard(me, def)) return { type: 'play_card', cardInstanceId: id };
    }
    return { type: 'pass_action' };
  }

  if (state.activePlayerId !== botId || battle || state.pendingChoice) return null;

  // 1) Deploy Units/Bases by curve (highest level first).
  const hand = me.zones.hand.map((id) => state.cards[id]).filter(Boolean);
  const deployable = hand
    .filter((c) => {
      const def = defOf(state, c);
      return (def.type === 'unit' || def.type === 'base') && canAffordCard(me, def);
    })
    .filter((c) => defOf(state, c).type !== 'unit' || me.zones.battle.length < 6)
    .sort((a, b) => (defOf(state, b).level ?? 0) - (defOf(state, a).level ?? 0));
  if (deployable.length > 0) {
    return { type: 'play_card', cardInstanceId: deployable[0].instanceId };
  }

  // 2) Pair Pilots (Link first) onto Units without Pilot.
  const pilots = hand.filter((c) => defOf(state, c).type === 'pilot' && canAffordCard(me, defOf(state, c)));
  const hosts = me.zones.battle.map((id) => state.cards[id]).filter((c) => c && !c.pilotId);
  for (const pilot of pilots) {
    const pilotDef = defOf(state, pilot);
    const linkHost = hosts.find((h) =>
      defOf(state, h).linkRefs.some((ref) => ref === pilotDef.name || pilotDef.traits.includes(ref)),
    );
    const host = linkHost ?? hosts.sort((a, b) => getUnitAp(state, b) - getUnitAp(state, a))[0];
    if (host) return { type: 'pair_pilot', cardInstanceId: pilot.instanceId, targetInstanceId: host.instanceId };
  }

  // 3) Activate Main abilities (Qubeley token battle, Support, bases).
  for (const id of [...me.zones.battle, ...me.zones.base]) {
    const card = state.cards[id];
    for (const ability of defOf(state, card).abilities ?? []) {
      if (ability.timing !== 'activate_main') continue;
      if (ability.oncePerTurn && card.activatedThisTurn.includes(ability.id)) continue;
      if (ability.restSelf && card.rested) continue;
      return { type: 'activate_effect', cardInstanceId: id, abilityId: ability.id };
    }
  }

  // 4) Main Commands that draw/remove.
  for (const id of me.zones.hand) {
    const def = defOf(state, state.cards[id]);
    if (def.type === 'command' && (def.abilities ?? []).some((a) => a.timing === 'main') && canAffordCard(me, def)) {
      // Keep removal for later if no enemy Unit worth it and it's early.
      const isRemoval = (def.abilities ?? []).some((a) =>
        a.ops.some((op) => op.op === 'damage' || op.op === 'destroy' || op.op === 'bounce_hand' || op.op === 'rest'),
      );
      if (isRemoval && opp.zones.battle.length === 0) continue;
      return { type: 'play_card', cardInstanceId: id };
    }
  }

  // 5) Attack: favorable KO on rested Unit, else pressure the player.
  const attackers = me.zones.battle
    .map((id) => state.cards[id])
    .filter((c) => c && canUnitAttack(state, c))
    .sort((a, b) => getUnitAp(state, b) - getUnitAp(state, a));
  for (const attacker of attackers) {
    const targets = legalAttackTargets(state, attacker);
    const ap = getUnitAp(state, attacker);
    const koTarget = targets
      .filter((t) => t !== 'player')
      .map((t) => state.cards[t])
      .filter((c) => ap >= getUnitHp(state, c) - c.damage)
      .sort((a, b) => getUnitAp(state, b) - getUnitAp(state, a))[0];
    if (koTarget) {
      return { type: 'declare_attack', attackerInstanceId: attacker.instanceId, targetInstanceId: koTarget.instanceId };
    }
    if (targets.includes('player')) {
      // Don't suicide into a wall of blockers for 1 shield early unless linked/big.
      const enemyBlockers = opp.zones.battle.filter((id) => {
        const c = state.cards[id];
        return c && !c.rested && hasKeyword(state, c, 'blocker');
      }).length;
      if (enemyBlockers === 0 || ap >= 4 || isLinked(state, attacker)) {
        return { type: 'declare_attack', attackerInstanceId: attacker.instanceId, targetInstanceId: 'player' };
      }
    }
  }

  return { type: 'pass_turn' };
}

export function executeSafeGundamBotStep(
  state: GundamGameState,
  botId: string,
  now = Date.now(),
): { state: GundamGameState; error?: string } {
  const action = decideNextGundamBotAction(state, botId);
  if (!action) return { state };
  const res = applyGundamAction(state, botId, action, now);
  if (res.ok) return { state: res.state };
  // Fallback: pass whatever window we are in so the game never stalls.
  const fallbacks: GundamAction[] = [
    { type: 'pass_action' },
    { type: 'declare_blocker', blockerInstanceId: null },
    { type: 'resolve_burst', activate: false },
    { type: 'pass_turn' },
  ];
  for (const fallback of fallbacks) {
    const retry = applyGundamAction(state, botId, fallback, now);
    if (retry.ok) return { state: retry.state, error: res.error };
  }
  return { state, error: res.error };
}
