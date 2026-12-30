import type { GameAdapter, GameActionResult } from '../../platform/adapter.ts';
import type { LobbySeat } from '../../platform/types.ts';
import { decideNextGundamBotAction, needsGundamBotStep } from './botAI.ts';
import { GUNDAM_ABILITIES, GUNDAM_INERT_EFFECTS } from './effects.ts';
import { assertValidGundamDeck } from './rules.ts';
import type {
  GundamAbilitySpec,
  GundamAction,
  GundamCardDefinition,
  GundamCardInstance,
  GundamCondition,
  GundamEffectContinuation,
  GundamEffectOp,
  GundamGameState,
  GundamKeyword,
  GundamPlayerState,
  GundamSavedDeck,
  GundamTargetFilter,
  GundamTargetSpec,
  SanitizedGundamState,
} from './types.ts';

/**
 * Gundam Card Game engine (1v1), following the official Comprehensive
 * Rules Ver. 1.10.0 as summarized in the research notes. Card effects are
 * structured data (effects.ts); anything not safely expressible stays
 * inert and documented in GUNDAM_INERT_EFFECTS.
 */

export function shuffleArray<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function nextId(state: GundamGameState, prefix: string): string {
  state.nextInstanceSeq += 1;
  return `${prefix}-${state.nextInstanceSeq}`;
}

function pushLog(
  state: GundamGameState,
  now: number,
  text: string,
  kind: GundamGameState['log'][number]['kind'] = 'info',
  actorId?: string,
): void {
  state.log.push({ id: nextId(state, 'log'), timestamp: now, actorId, text, kind });
  if (state.log.length > 300) state.log.splice(0, state.log.length - 300);
  state.lastToast = { id: nextId(state, 'toast'), text, kind };
}

export function defOf(state: GundamGameState, card: GundamCardInstance): GundamCardDefinition {
  return state.definitions[card.code];
}

export function opponentId(state: GundamGameState, playerId: string): string {
  return state.turnOrder.find((id) => id !== playerId) ?? playerId;
}

export function resourceLevel(player: GundamPlayerState): number {
  return player.resources.length;
}

export function activeResourceCount(player: GundamPlayerState): number {
  return player.resources.filter((r) => !r.rested).length;
}

export function canAffordCard(player: GundamPlayerState, def: GundamCardDefinition): boolean {
  if (def.level === null || def.cost === null) return false;
  return resourceLevel(player) >= def.level && activeResourceCount(player) >= def.cost;
}

/** Pay a cost resting active resources; EX Resources are spent last and leave the game. */
function payResourceCost(state: GundamGameState, player: GundamPlayerState, cost: number): boolean {
  if (activeResourceCount(player) < cost) return false;
  let remaining = cost;
  const ordered = [...player.resources].sort((a, b) => Number(a.ex) - Number(b.ex));
  for (const res of ordered) {
    if (remaining <= 0) break;
    if (res.rested) continue;
    res.rested = true;
    remaining -= 1;
    if (res.ex) {
      player.resources = player.resources.filter((r) => r.id !== res.id);
    }
  }
  void state;
  return remaining === 0;
}

export function isLinked(state: GundamGameState, unit: GundamCardInstance): boolean {
  if (!unit.pilotId) return false;
  const pilot = state.cards[unit.pilotId];
  if (!pilot) return false;
  const unitDef = defOf(state, unit);
  const pilotDef = defOf(state, pilot);
  return unitDef.linkRefs.some(
    (ref) => ref === pilotDef.name || pilotDef.traits.includes(ref),
  );
}

function staticBuffsFor(
  state: GundamGameState,
  unit: GundamCardInstance,
): { ap: number; hp: number; keywords: { keyword: GundamKeyword; value?: number }[] } {
  let ap = 0;
  let hp = 0;
  const keywords: { keyword: GundamKeyword; value?: number }[] = [];
  const owner = state.players[unit.ownerId];
  const sources: GundamCardInstance[] = [];
  for (const id of [...owner.zones.battle, ...owner.zones.base]) {
    const c = state.cards[id];
    if (c) sources.push(c);
    if (c?.pilotId && state.cards[c.pilotId]) sources.push(state.cards[c.pilotId]);
  }
  for (const source of sources) {
    const def = defOf(state, source);
    for (const ability of def.abilities ?? []) {
      const isPairStatic =
        (ability.timing === 'during_pair' && source.pairedUnitId === unit.instanceId) ||
        (ability.timing === 'during_link' && source.pairedUnitId === unit.instanceId && isLinked(state, unit));
      const isStatic = ability.timing === 'static';
      if (!isPairStatic && !isStatic) continue;
      if (ability.condition && !conditionMet(state, unit.ownerId, ability.condition, source)) continue;
      for (const op of ability.ops) {
        if (op.op === 'buff') {
          const applies =
            op.target === 'self'
              ? source.instanceId === unit.instanceId || source.pairedUnitId === unit.instanceId
              : op.target === 'paired_unit'
                ? source.pairedUnitId === unit.instanceId
                : op.target === 'own_unit' && matchesFilter(state, unit, op.filter);
          if (applies) {
            ap += op.ap ?? 0;
            hp += op.hp ?? 0;
          }
        } else if (op.op === 'grant_keyword') {
          const applies =
            op.target === 'self' || op.target === 'paired_unit'
              ? source.pairedUnitId === unit.instanceId || source.instanceId === unit.instanceId
              : op.target === 'own_unit' && matchesFilter(state, unit, op.filter);
          if (applies) keywords.push({ keyword: op.keyword, value: op.value });
        }
      }
    }
  }
  return { ap, hp, keywords };
}

export function getUnitAp(state: GundamGameState, unit: GundamCardInstance): number {
  const def = defOf(state, unit);
  let ap = (unit.overrideAp ?? def.ap ?? 0) + unit.tempAp + unit.battleAp;
  if (unit.pilotId && state.cards[unit.pilotId]) {
    ap += defOf(state, state.cards[unit.pilotId]).apBonus ?? 0;
  }
  ap += staticBuffsFor(state, unit).ap;
  if (unit.code === 'GD06-003') {
    ap += state.players[unit.ownerId].zones.hand.length;
  }
  return Math.max(0, ap);
}

export function getUnitHp(state: GundamGameState, unit: GundamCardInstance): number {
  const def = defOf(state, unit);
  let hp = (unit.overrideHp ?? def.hp ?? 0) + unit.tempHp;
  if (unit.pilotId && state.cards[unit.pilotId]) {
    hp += defOf(state, state.cards[unit.pilotId]).hpBonus ?? 0;
  }
  hp += staticBuffsFor(state, unit).hp;
  return hp;
}

export function getKeywords(
  state: GundamGameState,
  unit: GundamCardInstance,
): { keyword: GundamKeyword; value?: number }[] {
  const def = defOf(state, unit);
  const all = [...def.keywords];
  if (unit.pilotId && state.cards[unit.pilotId]) {
    all.push(...defOf(state, state.cards[unit.pilotId]).keywords);
  }
  all.push(...unit.grantedKeywords.map((g) => ({ keyword: g.keyword, value: g.value })));
  all.push(...staticBuffsFor(state, unit).keywords);
  const byKeyword = new Map<GundamKeyword, { keyword: GundamKeyword; value?: number }>();
  for (const kw of all) {
    const prev = byKeyword.get(kw.keyword);
    if (!prev || (kw.value ?? 0) > (prev.value ?? 0)) byKeyword.set(kw.keyword, kw);
  }
  return [...byKeyword.values()];
}

export function hasKeyword(state: GundamGameState, unit: GundamCardInstance, keyword: GundamKeyword): boolean {
  return getKeywords(state, unit).some((k) => k.keyword === keyword);
}

export function keywordValue(state: GundamGameState, unit: GundamCardInstance, keyword: GundamKeyword): number {
  return getKeywords(state, unit).find((k) => k.keyword === keyword)?.value ?? 0;
}

function matchesFilter(
  state: GundamGameState,
  card: GundamCardInstance,
  filter?: GundamTargetFilter,
): boolean {
  if (!filter) return true;
  const def = defOf(state, card);
  if (filter.maxLevel !== undefined && (def.level ?? 99) > filter.maxLevel) return false;
  if (filter.minLevel !== undefined && (def.level ?? 0) < filter.minLevel) return false;
  if (filter.maxCost !== undefined && (def.cost ?? 99) > filter.maxCost) return false;
  if (filter.maxAp !== undefined && getUnitAp(state, card) > filter.maxAp) return false;
  if (filter.maxHp !== undefined && getUnitHp(state, card) > filter.maxHp) return false;
  if (filter.color && def.color !== filter.color) return false;
  if (filter.trait && !def.traits.includes(filter.trait)) return false;
  if (filter.nameIncludes && !def.name.includes(filter.nameIncludes)) return false;
  if (filter.damaged !== undefined && (card.damage > 0) !== filter.damaged) return false;
  if (filter.keyword && !hasKeyword(state, card, filter.keyword)) return false;
  if (filter.withoutPilot && card.pilotId) return false;
  if (filter.withPilot && !card.pilotId) return false;
  if (filter.linked !== undefined && isLinked(state, card) !== filter.linked) return false;
  return true;
}

function removeFromZones(state: GundamGameState, card: GundamCardInstance): void {
  const owner = state.players[card.ownerId];
  for (const zone of Object.values(owner.zones)) {
    const idx = zone.indexOf(card.instanceId);
    if (idx >= 0) zone.splice(idx, 1);
  }
}

function moveCard(state: GundamGameState, card: GundamCardInstance, zone: GundamCardInstance['zone']): void {
  removeFromZones(state, card);
  card.zone = zone;
  state.players[card.ownerId].zones[zone].push(card.instanceId);
}

function declareWinner(state: GundamGameState, winnerId: string, reason: string, now: number): void {
  if (state.winnerId) return;
  state.winnerId = winnerId;
  const loserId = opponentId(state, winnerId);
  if (state.players[loserId]) {
    state.players[loserId].eliminated = true;
    state.players[loserId].eliminationReason = reason;
  }
  pushLog(state, now, `${state.players[winnerId]?.name ?? winnerId} venceu a partida! (${reason})`, 'system');
}

function checkDeckOut(state: GundamGameState, now: number): void {
  if (state.winnerId) return;
  for (const player of Object.values(state.players)) {
    if (player.shieldsPlaced && player.zones.deck.length === 0) {
      declareWinner(state, opponentId(state, player.playerId), `${player.name} ficou sem cartas no deck`, now);
      return;
    }
  }
}

function drawCards(state: GundamGameState, playerId: string, count: number, now: number): void {
  const player = state.players[playerId];
  for (let i = 0; i < count; i++) {
    const top = player.zones.deck.shift();
    if (!top) break;
    const card = state.cards[top];
    card.zone = 'hand';
    player.zones.hand.push(top);
  }
  checkDeckOut(state, now);
}

function destroyCard(state: GundamGameState, card: GundamCardInstance, now: number, cause: 'battle' | 'effect'): void {
  if (card.zone !== 'battle' && card.zone !== 'base') return;
  const def = defOf(state, card);
  // Paired Pilot/Command goes to trash with the Unit.
  if (card.pilotId && state.cards[card.pilotId]) {
    const pilot = state.cards[card.pilotId];
    pilot.pairedUnitId = null;
    moveCard(state, pilot, 'trash');
  }
  card.pilotId = null;
  if (card.isToken) {
    removeFromZones(state, card);
    card.zone = 'removal';
    state.players[card.ownerId].zones.removal.push(card.instanceId);
  } else {
    moveCard(state, card, 'trash');
  }
  pushLog(state, now, `${def.name} foi destruído.`, 'combat', card.ownerId);
  queueTriggers(state, card, 'destroyed', now);
  void cause;
}

function checkDestroyed(state: GundamGameState, now: number): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (const player of Object.values(state.players)) {
      for (const id of [...player.zones.battle, ...player.zones.base]) {
        const card = state.cards[id];
        if (!card) continue;
        if (card.damage >= getUnitHp(state, card) && getUnitHp(state, card) > 0) {
          destroyCard(state, card, now, 'effect');
          changed = true;
        }
      }
    }
  }
}


function queueTriggers(
  state: GundamGameState,
  source: GundamCardInstance,
  timing: GundamAbilitySpec['timing'],
  _now: number,
): void {
  const def = defOf(state, source);
  for (const ability of def.abilities ?? []) {
    if (ability.timing === timing) {
      if (ability.condition && !conditionMet(state, source.ownerId, ability.condition, source)) continue;
      state.triggerQueue.push({ sourceInstanceId: source.instanceId, controllerId: source.ownerId, ability });
    }
  }
  // Paired Pilot triggers (e.g. 【When Paired】 is on the Unit; Destroyed on Pilot).
  if (source.pilotId && state.cards[source.pilotId]) {
    const pilot = state.cards[source.pilotId];
    for (const ability of defOf(state, pilot).abilities ?? []) {
      if (ability.timing === timing) {
        if (ability.condition && !conditionMet(state, pilot.ownerId, ability.condition, pilot)) continue;
        state.triggerQueue.push({ sourceInstanceId: pilot.instanceId, controllerId: pilot.ownerId, ability });
      }
    }
  }
}

function conditionMet(state: GundamGameState, controllerId: string, cond: GundamCondition, source: GundamCardInstance): boolean {
  const me = state.players[controllerId];
  const opp = state.players[opponentId(state, controllerId)];
  switch (cond.kind) {
    case 'own_units_at_least': return me.zones.battle.length >= cond.count;
    case 'enemy_units_at_least': return opp.zones.battle.length >= cond.count;
    case 'own_shields_at_most': return me.zones.shields.length <= cond.count;
    case 'enemy_shields_at_most': return opp.zones.shields.length <= cond.count;
    case 'resources_at_least': return resourceLevel(me) >= cond.count;
    case 'paired': return Boolean(source.pilotId || source.pairedUnitId);
    case 'linked': return source.zone === 'battle' && isLinked(state, source);
    case 'self_damaged': return source.damage > 0;
    case 'trash_at_least': return me.zones.trash.length >= cond.count;
    case 'hand_at_most': return me.zones.hand.length <= cond.count;
    case 'enemy_unit_level_at_least':
      return opp.zones.battle.some((id) => (defOf(state, state.cards[id]).level ?? 0) >= cond.level);
    case 'another_friendly_trait':
      return me.zones.battle.some((id) => id !== source.instanceId && defOf(state, state.cards[id]).traits.includes(cond.trait));
    case 'friendly_trait_link_in_play':
      return me.zones.battle.some((id) => {
        const c = state.cards[id];
        return defOf(state, c).traits.includes(cond.trait) && isLinked(state, c);
      });
    case 'special_move_activated_this_turn':
      return state.specialMoveActivatedTurn[controllerId] === state.turnNumber;
    case 'own_unit_destroyed_by_own_effect_this_turn':
      return state.ownEffectDestroyedTurn[controllerId] === state.turnNumber;
    case 'trash_name_count_at_least':
      return me.zones.trash.filter((id) => defOf(state, state.cards[id]).name.includes(cond.nameIncludes)).length >= cond.count;
    case 'is_own_turn':
      return state.activePlayerId === controllerId;
    case 'hand_at_least': return me.zones.hand.length >= cond.count;
    case 'friendly_name_in_play':
      return me.zones.battle.some((id) => defOf(state, state.cards[id]).name.includes(cond.nameIncludes));
    case 'paired_pilot_level_at_least': {
      const host = source.zone === 'battle' ? source : null;
      const pilot = host?.pilotId ? state.cards[host.pilotId] : null;
      return Boolean(pilot && (defOf(state, pilot).level ?? 0) >= cond.level);
    }
    case 'paired_pilot_trait': {
      const host = source.zone === 'battle' ? source : null;
      const pilot = host?.pilotId ? state.cards[host.pilotId] : null;
      return Boolean(pilot && defOf(state, pilot).traits.includes(cond.trait));
    }
    case 'source_trait_any': {
      const host = source.pairedUnitId ? state.cards[source.pairedUnitId] : source;
      const traits = [...defOf(state, source).traits, ...(host ? defOf(state, host).traits : [])];
      return cond.traits.some((t) => traits.includes(t));
    }
    case 'paired_unit_trait': {
      const host = source.pairedUnitId ? state.cards[source.pairedUnitId] : null;
      return Boolean(host && defOf(state, host).traits.includes(cond.trait));
    }
  }
}

function targetCandidates(
  state: GundamGameState,
  controllerId: string,
  spec: GundamTargetSpec,
  source: GundamCardInstance,
  filter?: GundamTargetFilter,
): GundamCardInstance[] {
  const me = state.players[controllerId];
  const opp = state.players[opponentId(state, controllerId)];
  const unitsOf = (p: GundamPlayerState) => p.zones.battle.map((id) => state.cards[id]).filter(Boolean);
  const basesOf = (p: GundamPlayerState) => p.zones.base.map((id) => state.cards[id]).filter(Boolean);
  let pool: GundamCardInstance[] = [];
  switch (spec) {
    case 'self': pool = [source]; break;
    case 'paired_unit': pool = source.pairedUnitId && state.cards[source.pairedUnitId] ? [state.cards[source.pairedUnitId]] : [source]; break;
    case 'own_unit': pool = unitsOf(me); break;
    case 'enemy_unit': pool = unitsOf(opp); break;
    case 'any_unit': pool = [...unitsOf(me), ...unitsOf(opp)]; break;
    case 'own_rested_unit': pool = unitsOf(me).filter((c) => c.rested); break;
    case 'enemy_rested_unit': pool = unitsOf(opp).filter((c) => c.rested); break;
    case 'own_active_unit': pool = unitsOf(me).filter((c) => !c.rested); break;
    case 'enemy_active_unit': pool = unitsOf(opp).filter((c) => !c.rested); break;
    case 'own_base': pool = basesOf(me); break;
    case 'enemy_base': pool = basesOf(opp); break;
    case 'any_base': pool = [...basesOf(me), ...basesOf(opp)]; break;
    case 'own_unit_or_base': pool = [...unitsOf(me), ...basesOf(me)]; break;
    case 'enemy_unit_or_base': pool = [...unitsOf(opp), ...basesOf(opp)]; break;
    case 'own_pilot_in_battle':
      pool = unitsOf(me).filter((c) => c.pilotId).map((c) => state.cards[c.pilotId!]).filter(Boolean);
      break;
    case 'enemy_pilot_in_battle':
      pool = unitsOf(opp).filter((c) => c.pilotId).map((c) => state.cards[c.pilotId!]).filter(Boolean);
      break;
    case 'battle_attacker':
      pool = state.pendingBattle ? [state.cards[state.pendingBattle.attackerInstanceId]].filter(Boolean) : [];
      break;
    case 'battle_blocker':
      pool = state.pendingBattle?.blockerInstanceId ? [state.cards[state.pendingBattle.blockerInstanceId]].filter(Boolean) : [];
      break;
    case 'battle_defender': {
      const b = state.pendingBattle;
      if (!b) pool = [];
      else if (b.blockerInstanceId) pool = [state.cards[b.blockerInstanceId]].filter(Boolean);
      else if (b.targetInstanceId !== 'player') pool = [state.cards[b.targetInstanceId]].filter(Boolean);
      break;
    }
  }
  return pool.filter((c) => matchesFilter(state, c, filter));
}

export function effectDamageReduction(state: GundamGameState, target: GundamCardInstance): number {
  let reduction = 0;
  if (target.damageReductionTurn === state.turnNumber) reduction += target.damageReductionAmount ?? 0;
  const def = defOf(state, target);
  for (const ability of def.abilities ?? []) {
    if (ability.timing !== 'static') continue;
    for (const op of ability.ops) {
      if (op.op === 'damage_reduction' && op.target === 'self') reduction += op.amount;
    }
  }
  return reduction;
}

function applyOpToTargets(
  state: GundamGameState,
  op: GundamEffectOp,
  targets: GundamCardInstance[],
  controllerId: string,
  now: number,
): void {
  for (const target of targets) {
    switch (op.op) {
      case 'damage': {
        let amount = op.amount;
        // ZZ Gundam: friendly (AEUG) effect damage to enemy Units +1.
        const controller = state.players[controllerId];
        if (
          target.ownerId !== controllerId &&
          controller.zones.battle.some((id) => state.cards[id].code === 'GD06-033')
        ) amount += 1;
        amount = Math.max(0, amount - effectDamageReduction(state, target));
        target.damage += amount;
        pushLog(state, now, `${defOf(state, target).name} sofreu ${amount} de dano.`, 'combat', controllerId);
        break;
      }
      case 'destroy':
        if (target.ownerId === controllerId) state.ownEffectDestroyedTurn[controllerId] = state.turnNumber;
        destroyCard(state, target, now, 'effect');
        break;
      case 'rest':
        target.rested = true;
        break;
      case 'set_active':
        target.rested = false;
        break;
      case 'buff':
        if (op.duration === 'battle') target.battleAp += op.ap ?? 0;
        else { target.tempAp += op.ap ?? 0; target.tempHp += op.hp ?? 0; }
        break;
      case 'grant_keyword':
        target.grantedKeywords.push({ keyword: op.keyword, value: op.value, duration: op.duration ?? 'turn' });
        break;
      case 'bounce_hand': {
        if (target.pilotId && state.cards[target.pilotId]) {
          const pilot = state.cards[target.pilotId];
          pilot.pairedUnitId = null;
          moveCard(state, pilot, 'trash');
          target.pilotId = null;
        }
        target.damage = 0;
        target.rested = false;
        moveCard(state, target, 'hand');
        break;
      }
      case 'bounce_deck_bottom': {
        if (target.pilotId && state.cards[target.pilotId]) {
          const pilot = state.cards[target.pilotId];
          pilot.pairedUnitId = null;
          moveCard(state, pilot, 'trash');
          target.pilotId = null;
        }
        target.damage = 0;
        target.rested = false;
        removeFromZones(state, target);
        target.zone = 'deck';
        state.players[target.ownerId].zones.deck.push(target.instanceId);
        break;
      }
      case 'heal':
        target.damage = Math.max(0, target.damage - op.amount);
        break;
      case 'cannot_attack':
        target.cannotAttackTurn = state.turnNumber + 1;
        break;
      case 'cannot_block':
        target.cannotBlockTurn = state.turnNumber;
        break;
      case 'damage_reduction':
        target.damageReductionTurn = state.turnNumber;
        target.damageReductionAmount = op.amount;
        break;
      default:
        break;
    }
  }
  checkDestroyed(state, now);
}

const TARGET_OPS = new Set(['damage', 'destroy', 'rest', 'set_active', 'buff', 'grant_keyword', 'bounce_hand', 'bounce_deck_bottom', 'heal', 'cannot_attack', 'cannot_block', 'damage_reduction']);

/**
 * Runs effect ops until done or a player choice is needed. When a choice is
 * needed, state.pendingChoice is set with the remaining ops as continuation.
 */
export function runEffectOps(
  state: GundamGameState,
  cont: GundamEffectContinuation,
  now: number,
  rng: () => number,
): void {
  const source = state.cards[cont.sourceInstanceId];
  if (!source) return;
  const controllerId = cont.controllerId;
  const me = state.players[controllerId];
  const oppId = opponentId(state, controllerId);

  while (cont.ops.length > 0) {
    if (state.winnerId) { cont.ops = []; return; }
    const op = cont.ops[0];

    if (TARGET_OPS.has(op.op) && 'target' in op) {
      const count = 'count' in op && op.count ? op.count : 1;
      const optional = 'optional' in op && Boolean(op.optional);
      let candidates = targetCandidates(state, controllerId, op.target as GundamTargetSpec, source, 'filter' in op ? op.filter : undefined);
      if (cont.chosenIds && cont.chosenIds.length > 0) {
        const chosen = cont.chosenIds.map((id) => state.cards[id]).filter(Boolean);
        cont.chosenIds = undefined;
        cont.ops.shift();
        applyOpToTargets(state, op, chosen, controllerId, now);
        continue;
      }
      if (candidates.length === 0) { cont.ops.shift(); continue; }
      const autoTarget =
        op.target === 'self' || op.target === 'paired_unit' || (op.target as string).startsWith('battle_') ||
        candidates.length <= count;
      if (autoTarget) {
        cont.ops.shift();
        applyOpToTargets(state, op, candidates.slice(0, Math.max(count, candidates.length === 1 ? 1 : count)), controllerId, now);
        continue;
      }
      state.pendingChoice = {
        playerId: controllerId,
        kind: 'target',
        prompt: `Escolha ${count > 1 ? `até ${count} alvos` : 'um alvo'} para ${defOf(state, source).name}.`,
        candidateIds: candidates.map((c) => c.instanceId),
        min: optional ? 0 : Math.min(count, candidates.length),
        max: count,
        continuation: cont,
      };
      return;
    }

    cont.ops.shift();
    switch (op.op) {
      case 'draw':
        drawCards(state, op.who === 'opponent' ? oppId : controllerId, op.count, now);
        break;
      case 'mill': {
        const p = op.who === 'opponent' ? state.players[oppId] : me;
        for (let i = 0; i < op.count; i++) {
          const top = p.zones.deck.shift();
          if (!top) break;
          moveCard(state, state.cards[top], 'trash');
        }
        checkDeckOut(state, now);
        break;
      }
      case 'discard': {
        const p = op.who === 'opponent' ? state.players[oppId] : me;
        if (p.zones.hand.length === 0) break;
        if (cont.chosenIds && cont.chosenIds.length > 0) {
          for (const id of cont.chosenIds) {
            const c = state.cards[id];
            if (c && c.zone === 'hand') moveCard(state, c, 'trash');
          }
          cont.chosenIds = undefined;
          break;
        }
        if (op.choice === false || p.zones.hand.length <= op.count) {
          for (const id of [...p.zones.hand].slice(0, op.count)) moveCard(state, state.cards[id], 'trash');
          break;
        }
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: p.playerId, kind: 'discard',
          prompt: `Descarte ${op.count} carta(s).`,
          candidateIds: [...p.zones.hand], min: op.count, max: op.count,
          continuation: cont,
        };
        return;
      }
      case 'damage_shield_area':
        dealShieldAreaDamage(state, op.who === 'self' ? controllerId : oppId, op.amount, now, rng, false);
        if (state.pendingChoice) {
          // Burst decision pending; keep remaining ops after it.
          if (state.pendingChoice.continuation) {
            state.pendingChoice.continuation.ops.push(...cont.ops);
          }
          return;
        }
        break;
      case 'search_top': {
        const revealed = me.zones.deck.slice(0, op.count);
        const eligible = revealed.filter((id) => {
          const def = defOf(state, state.cards[id]);
          const f = op.filter;
          if (!f) return true;
          if (f.type && def.type !== f.type) return false;
          if (f.color && def.color !== f.color) return false;
          if (f.trait && !def.traits.includes(f.trait)) return false;
          if (f.traits && !f.traits.some((t) => def.traits.includes(t))) return false;
          if (f.nameIncludes && !def.name.includes(f.nameIncludes)) return false;
          if (f.maxLevel !== undefined && (def.level ?? 99) > f.maxLevel) return false;
          if (f.maxLevelSourceLevel) {
            const host = source.pairedUnitId ? state.cards[source.pairedUnitId] : source;
            const hostLevel = host ? (defOf(state, host).level ?? 0) : 0;
            if ((def.level ?? 99) > hostLevel) return false;
          }
          return true;
        });
        if (cont.chosenIds !== undefined) {
          const chosen = cont.chosenIds;
          cont.chosenIds = undefined;
          for (const id of chosen) {
            removeFromZones(state, state.cards[id]);
            state.cards[id].zone = 'hand';
            me.zones.hand.push(id);
          }
          const rest = revealed.filter((id) => !chosen.includes(id));
          for (const id of rest) {
            removeFromZones(state, state.cards[id]);
            if (op.restTo === 'trash') {
              state.cards[id].zone = 'trash';
              me.zones.trash.push(id);
            } else {
              state.cards[id].zone = 'deck';
              me.zones.deck.push(id);
            }
          }
          checkDeckOut(state, now);
          break;
        }
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: controllerId, kind: 'revealed_card',
          prompt: `Revele ${op.count} do topo: escolha até ${op.take} para a mão.`,
          candidateIds: eligible, min: 0, max: op.take,
          continuation: cont, revealedIds: revealed,
        };
        return;
      }
      case 'look_top': {
        const revealed = me.zones.deck.slice(0, op.count);
        pushLog(state, now, `${me.name} olhou ${revealed.length} carta(s) do topo do deck.`, 'info', controllerId);
        break;
      }
      case 'return_from_trash': {
        const eligible = me.zones.trash.filter((id) => {
          const def = defOf(state, state.cards[id]);
          const f = op.filter;
          if (!f) return true;
          if (f.type && def.type !== f.type) return false;
          if (f.color && def.color !== f.color) return false;
          if (f.trait && !def.traits.includes(f.trait)) return false;
          if (f.nameIncludes && !def.name.includes(f.nameIncludes)) return false;
          if (f.maxLevel !== undefined && (def.level ?? 99) > f.maxLevel) return false;
          return true;
        });
        if (eligible.length === 0) break;
        if (cont.chosenIds && cont.chosenIds.length > 0) {
          for (const id of cont.chosenIds) {
            const c = state.cards[id];
            if (op.to === 'battle' && defOf(state, c).type === 'unit' && me.zones.battle.length < 6) {
              c.damage = 0; c.rested = false; c.deployedTurn = state.turnNumber;
              moveCard(state, c, 'battle');
              queueTriggers(state, c, 'deploy', now);
            } else {
              moveCard(state, c, 'hand');
            }
          }
          cont.chosenIds = undefined;
          break;
        }
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: controllerId, kind: 'trash_card',
          prompt: 'Escolha uma carta do trash.',
          candidateIds: eligible, min: 0, max: op.count ?? 1,
          continuation: cont,
        };
        return;
      }
      case 'deploy_from_hand': {
        const eligible = me.zones.hand.filter((id) => {
          const def = defOf(state, state.cards[id]);
          const f = op.filter;
          if (def.type !== 'unit') return false;
          if (!f) return true;
          if (f.color && def.color !== f.color) return false;
          if (f.trait && !def.traits.includes(f.trait)) return false;
          if (f.nameIncludes && !def.name.includes(f.nameIncludes)) return false;
          if (f.maxLevel !== undefined && (def.level ?? 99) > f.maxLevel) return false;
          return true;
        });
        if (eligible.length === 0 || me.zones.battle.length >= 6) break;
        if (cont.chosenIds && cont.chosenIds.length > 0) {
          const c = state.cards[cont.chosenIds[0]];
          cont.chosenIds = undefined;
          if (c && c.zone === 'hand') {
            c.rested = Boolean(op.rested);
            c.deployedTurn = state.turnNumber;
            moveCard(state, c, 'battle');
            pushLog(state, now, `${defOf(state, c).name} entrou em jogo por efeito.`, 'action', controllerId);
            queueTriggers(state, c, 'deploy', now);
          }
          break;
        }
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: controllerId, kind: 'hand_card',
          prompt: 'Escolha uma Unit da mão para colocar em jogo.',
          candidateIds: eligible, min: 0, max: 1,
          continuation: cont,
        };
        return;
      }
      case 'deploy_token': {
        const def = state.definitions[op.code];
        if (!def) break;
        for (let i = 0; i < (op.count ?? 1); i++) {
          if (me.zones.battle.length >= 6) break;
          const id = nextId(state, 'token');
          state.cards[id] = {
            instanceId: id, code: op.code, ownerId: controllerId, zone: 'battle',
            rested: Boolean(op.rested), damage: 0, pilotId: null, pairedUnitId: null,
            deployedTurn: state.turnNumber, tempAp: 0, tempHp: 0, battleAp: 0,
            grantedKeywords: [], activatedThisTurn: [], isToken: true,
          };
          me.zones.battle.push(id);
        }
        break;
      }
      case 'pair_from_hand': {
        const eligible = me.zones.hand.filter((id) => {
          const def = defOf(state, state.cards[id]);
          if (def.type !== 'pilot' && def.type !== 'command') return false;
          if (op.filter?.trait && !def.traits.includes(op.filter.trait)) return false;
          if (op.filter?.nameIncludes && !def.name.includes(op.filter.nameIncludes)) return false;
          return true;
        });
        const host = op.target === 'own_unit'
          ? me.zones.battle.map((id) => state.cards[id]).find((c) => c && !c.pilotId)
          : source;
        if (eligible.length === 0 || !host || host.pilotId) break;
        if (cont.chosenIds && cont.chosenIds.length > 0) {
          const pilot = state.cards[cont.chosenIds[0]];
          cont.chosenIds = undefined;
          if (pilot && pilot.zone === 'hand') pairPilot(state, pilot, host, now);
          break;
        }
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: controllerId, kind: 'hand_card',
          prompt: 'Escolha um Pilot da mão para parear.',
          candidateIds: eligible, min: 0, max: 1,
          continuation: cont,
        };
        return;
      }
      case 'add_ex_resource': {
        for (let i = 0; i < op.count; i++) {
          const exCount = me.resources.filter((r) => r.ex).length;
          if (me.resources.length >= 15 || exCount >= 5) break;
          me.resources.push({ id: nextId(state, 'exres'), ex: true, rested: Boolean(op.rested) });
        }
        break;
      }
      case 'recover_resource': {
        let n = op.count;
        for (const r of me.resources) {
          if (n <= 0) break;
          if (r.rested) { r.rested = false; n--; }
        }
        break;
      }
      case 'rest_resource': {
        let n = op.count;
        for (const r of me.resources) {
          if (n <= 0) break;
          if (!r.rested) { r.rested = true; n--; }
        }
        break;
      }
      case 'deploy_self': {
        const def = defOf(state, source);
        if (def.type === 'unit' && me.zones.battle.length < 6) {
          source.rested = Boolean(op.rested);
          source.deployedTurn = state.turnNumber;
          moveCard(state, source, 'battle');
          queueTriggers(state, source, 'deploy', now);
        } else if (def.type === 'base') {
          deployBase(state, source, now);
        }
        break;
      }
      case 'self_to_hand':
        moveCard(state, source, 'hand');
        break;
      case 'choose_mode': {
        if (cont.chosenIds && cont.chosenIds.length > 0) {
          const idx = Number(cont.chosenIds[0]);
          cont.chosenIds = undefined;
          const mode = op.modes[idx];
          if (mode) cont.ops.unshift(...mode.ops);
          break;
        }
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: controllerId, kind: 'mode',
          prompt: 'Escolha um modo.',
          candidateIds: op.modes.map((_, i) => String(i)),
          min: 1, max: 1, continuation: cont,
          modes: op.modes.map((m) => m.label),
        };
        return;
      }
      case 'if': {
        const branch = conditionMet(state, controllerId, op.condition, source) ? op.then : (op.else ?? []);
        cont.ops.unshift(...branch);
        break;
      }
      case 'exile_from_trash': {
        const eligible = me.zones.trash.filter((id) => {
          const def = defOf(state, state.cards[id]);
          const f = op.filter;
          if (!f) return true;
          if (f.type && def.type !== f.type) return false;
          if (f.trait && !def.traits.includes(f.trait)) return false;
          if (f.nameIncludes && !def.name.includes(f.nameIncludes)) return false;
          return true;
        });
        if (eligible.length < op.count) break;
        if (cont.chosenIds !== undefined) {
          const chosen = cont.chosenIds;
          cont.chosenIds = undefined;
          if (chosen.length >= op.count) {
            for (const id of chosen.slice(0, op.count)) moveCard(state, state.cards[id], 'removal');
            cont.ops.unshift(...op.then);
          }
          break;
        }
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: controllerId, kind: 'trash_card',
          prompt: `Exile ${op.count} carta(s) do trash (ou cancele o efeito).`,
          candidateIds: eligible, min: 0, max: op.count,
          continuation: cont,
        };
        return;
      }
      case 'shield_to_hand': {
        const shieldId = me.zones.shields.shift();
        if (shieldId) {
          const shield = state.cards[shieldId];
          shield.zone = 'hand';
          me.zones.hand.push(shieldId);
          pushLog(state, now, `${me.name} adicionou 1 Shield à mão.`, 'info', controllerId);
        }
        break;
      }
      case 'damage_all_enemy_units': {
        const opp = state.players[oppId];
        for (const id of [...opp.zones.battle]) {
          const target = state.cards[id];
          let amount = op.amount;
          if (me.zones.battle.some((bid) => state.cards[bid].code === 'GD06-033')) amount += 1;
          amount = Math.max(0, amount - effectDamageReduction(state, target));
          target.damage += amount;
        }
        pushLog(state, now, `Todas as Units inimigas sofreram dano.`, 'combat', controllerId);
        checkDestroyed(state, now);
        break;
      }
      case 'destroy_all_units': {
        for (const player of Object.values(state.players)) {
          for (const id of [...player.zones.battle]) {
            const c = state.cards[id];
            if (matchesFilter(state, c, op.filter)) {
              if (c.ownerId === controllerId) state.ownEffectDestroyedTurn[controllerId] = state.turnNumber;
              destroyCard(state, c, now, 'effect');
            }
          }
        }
        break;
      }
      case 'activate_paired_main': {
        const pilot = source.pilotId ? state.cards[source.pilotId] : null;
        if (pilot) {
          const mainAbility = (defOf(state, pilot).abilities ?? []).find((a) => a.timing === 'main');
          if (mainAbility) cont.ops.unshift(...mainAbility.ops);
        }
        break;
      }
      case 'begin_damage_battle': {
        const candidates = targetCandidates(state, controllerId, op.target, source, op.filter);
        if (candidates.length === 0) break;
        if (cont.chosenIds && cont.chosenIds.length > 0) {
          const target = state.cards[cont.chosenIds[0]];
          cont.chosenIds = undefined;
          if (target && target.zone === 'battle' && source.zone === 'battle') {
            resolveBattleDamage(state, source, target, now, rng);
          }
          break;
        }
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: controllerId, kind: 'target',
          prompt: 'Escolha a Unit inimiga para a batalha de dano.',
          candidateIds: candidates.map((c) => c.instanceId),
          min: 1, max: 1, continuation: cont,
        };
        return;
      }
      case 'deploy_base_from_trash': {
        const eligible = me.zones.trash.filter((id) => {
          const def = defOf(state, state.cards[id]);
          return def.type === 'base' && (!op.trait || def.traits.includes(op.trait));
        });
        if (eligible.length === 0) break;
        if (cont.chosenIds && cont.chosenIds.length > 0) {
          const base = state.cards[cont.chosenIds[0]];
          cont.chosenIds = undefined;
          if (base && base.zone === 'trash') deployBase(state, base, now);
          break;
        }
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: controllerId, kind: 'trash_card',
          prompt: 'Escolha uma Base do trash para colocar em jogo.',
          candidateIds: eligible, min: 0, max: 1, continuation: cont,
        };
        return;
      }
      case 'return_command_from_trash': {
        const eligible = me.zones.trash.filter((id) => {
          const def = defOf(state, state.cards[id]);
          return def.type === 'command' && (!op.trait || def.traits.includes(op.trait));
        });
        if (eligible.length === 0) break;
        if (cont.chosenIds && cont.chosenIds.length > 0) {
          const c = state.cards[cont.chosenIds[0]];
          cont.chosenIds = undefined;
          if (c && c.zone === 'trash') moveCard(state, c, 'hand');
          break;
        }
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: controllerId, kind: 'trash_card',
          prompt: 'Escolha um Command do trash para a mão.',
          candidateIds: eligible, min: 0, max: 1, continuation: cont,
        };
        return;
      }
      case 'discard_then_activate_special_move': {
        // Domon Kasshu: discard 1; if it is a (Special Move) Command, may activate its Main free.
        if (me.zones.hand.length === 0) break;
        if (cont.chosenIds && cont.chosenIds.length > 0) {
          const c = state.cards[cont.chosenIds[0]];
          cont.chosenIds = undefined;
          if (c && c.zone === 'hand') {
            moveCard(state, c, 'trash');
            const def = defOf(state, c);
            if (def.type === 'command' && def.traits.includes('Special Move')) {
              const mainAbility = (def.abilities ?? []).find((a) => a.timing === 'main');
              if (mainAbility) {
                state.specialMoveActivatedTurn[controllerId] = state.turnNumber;
                cont.ops.unshift(...mainAbility.ops);
              }
            }
          }
          break;
        }
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: controllerId, kind: 'discard',
          prompt: 'Descarte 1 carta.',
          candidateIds: [...me.zones.hand], min: 1, max: 1, continuation: cont,
        };
        return;
      }
      case 'deploy_self_as_unit': {
        if (me.zones.battle.length < 6) {
          source.overrideAp = op.ap;
          source.overrideHp = op.hp;
          source.rested = false;
          source.deployedTurn = state.turnNumber;
          moveCard(state, source, 'battle');
          pushLog(state, now, `${defOf(state, source).name} entrou como Unit ${op.ap}/${op.hp}.`, 'action', controllerId);
        } else {
          moveCard(state, source, 'hand');
        }
        break;
      }
      case 'grant_battle_destroy_draw': {
        const candidates = me.zones.battle.map((id) => state.cards[id]).filter(Boolean);
        if (candidates.length === 0) break;
        if (cont.chosenIds && cont.chosenIds.length > 0) {
          for (const id of cont.chosenIds) {
            if (state.cards[id]) state.cards[id].drawOnBattleDestroyTurn = state.turnNumber;
          }
          cont.chosenIds = undefined;
          break;
        }
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: controllerId, kind: 'target',
          prompt: `Escolha até ${op.count} Unit(s): ao destruir com dano de batalha neste turno, compre 1.`,
          candidateIds: candidates.map((c) => c.instanceId),
          min: Math.min(1, candidates.length), max: op.count, continuation: cont,
        };
        return;
      }
      case 'bounce_lowest_level_enemy': {
        const opp = state.players[oppId];
        const units = opp.zones.battle.map((id) => state.cards[id]).filter(Boolean);
        if (units.length === 0) break;
        const lowest = Math.min(...units.map((c) => defOf(state, c).level ?? 99));
        const candidates = units.filter((c) => (defOf(state, c).level ?? 99) === lowest);
        if (cont.chosenIds && cont.chosenIds.length > 0) {
          const target = state.cards[cont.chosenIds[0]];
          cont.chosenIds = undefined;
          if (target) applyOpToTargets(state, { op: 'bounce_deck_bottom', target: 'enemy_unit' }, [target], controllerId, now);
          break;
        }
        if (candidates.length === 1) {
          applyOpToTargets(state, { op: 'bounce_deck_bottom', target: 'enemy_unit' }, candidates, controllerId, now);
          break;
        }
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: controllerId, kind: 'target',
          prompt: 'Escolha a Unit inimiga de menor Lv. para o fundo do deck.',
          candidateIds: candidates.map((c) => c.instanceId),
          min: 1, max: 1, continuation: cont,
        };
        return;
      }
      case 'destroy_own_then_enemy_sacrifice': {
        if (cont.chosenIds !== undefined) {
          const chosen = cont.chosenIds;
          cont.chosenIds = undefined;
          if (chosen.length > 0) {
            const own = state.cards[chosen[0]];
            if (own && own.zone === 'battle') {
              state.ownEffectDestroyedTurn[controllerId] = state.turnNumber;
              destroyCard(state, own, now, 'effect');
              // Enemy chooses a non-battling Unit to destroy (auto: weakest).
              const opp = state.players[oppId];
              const battling = new Set([state.pendingBattle?.attackerInstanceId, state.pendingBattle?.blockerInstanceId]);
              const candidates = opp.zones.battle
                .map((id) => state.cards[id])
                .filter((c) => c && !battling.has(c.instanceId))
                .sort((a, b) => getUnitAp(state, a) - getUnitAp(state, b));
              if (candidates.length > 0) {
                state.pendingChoice = {
                  playerId: oppId, kind: 'target',
                  prompt: 'Escolha uma Unit sua (fora da batalha) para destruir.',
                  candidateIds: candidates.map((c) => c.instanceId),
                  min: 1, max: 1,
                  continuation: {
                    sourceInstanceId: source.instanceId, controllerId: oppId,
                    ops: [{ op: 'destroy', target: 'own_unit' }],
                  },
                };
                return;
              }
            }
          }
          break;
        }
        const ownUnits = me.zones.battle.map((id) => state.cards[id]).filter(Boolean);
        if (ownUnits.length === 0) break;
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: controllerId, kind: 'target',
          prompt: 'Destruir uma Unit sua? Se sim, o oponente destrói uma dele. (cancele para não)',
          candidateIds: ownUnits.map((c) => c.instanceId),
          min: 0, max: 1, continuation: cont,
        };
        return;
      }
      case 'debuff_by_friendly_trait_count': {
        const count = me.zones.battle.filter((id) =>
          op.traits.some((t) => defOf(state, state.cards[id]).traits.includes(t)),
        ).length;
        const opp = state.players[oppId];
        const candidates = opp.zones.battle.map((id) => state.cards[id]).filter((c) => c && !c.pilotId);
        if (candidates.length === 0 || count === 0) break;
        if (cont.chosenIds && cont.chosenIds.length > 0) {
          const target = state.cards[cont.chosenIds[0]];
          cont.chosenIds = undefined;
          if (target) target.tempAp -= count;
          break;
        }
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: controllerId, kind: 'target',
          prompt: `Escolha uma Unit inimiga sem Pilot: AP-${count} neste turno.`,
          candidateIds: candidates.map((c) => c.instanceId),
          min: 1, max: 1, continuation: cont,
        };
        return;
      }
      case 'token_damage_battle': {
        const tokens = me.zones.battle.map((id) => state.cards[id]).filter((c) => c.isToken);
        const enemies = state.players[oppId].zones.battle.map((id) => state.cards[id]).filter(Boolean);
        if (tokens.length === 0 || enemies.length === 0) break;
        if (cont.chosenIds && cont.chosenIds.length > 0) {
          const chosen = cont.chosenIds;
          cont.chosenIds = undefined;
          // First choice picks the token, second picks the enemy.
          const token = tokens.find((c) => c.instanceId === chosen[0]);
          if (token) {
            cont.ops.unshift(op);
            state.pendingChoice = {
              playerId: controllerId, kind: 'target',
              prompt: 'Escolha a Unit inimiga para a batalha de dano.',
              candidateIds: enemies.map((c) => c.instanceId),
              min: 1, max: 1,
              continuation: { ...cont, chosenIds: [`token:${token.instanceId}`] },
            };
            return;
          }
          break;
        }
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: controllerId, kind: 'target',
          prompt: 'Escolha seu Unit token para a batalha de dano.',
          candidateIds: tokens.map((c) => c.instanceId),
          min: 1, max: 1, continuation: cont,
        };
        return;
      }
      case 'corsica_tokens': {
        if (state.activePlayerId !== controllerId) break;
        const corsicaInTrash = me.zones.trash.some((id) => defOf(state, state.cards[id]).name.includes('Corsica Base'));
        const code = corsicaInTrash ? 'TOKEN-LEO' : 'TOKEN-TALLGEESE';
        const count = corsicaInTrash ? 2 : 1;
        cont.ops.unshift({ op: 'deploy_token', code, count });
        break;
      }
      case 'set_can_attack_deployed': {
        const candidates = me.zones.battle
          .map((id) => state.cards[id])
          .filter((c) => c.isToken && (!op.trait || defOf(state, c).traits.includes(op.trait)));
        if (candidates.length === 0) break;
        if (cont.chosenIds && cont.chosenIds.length > 0) {
          const target = state.cards[cont.chosenIds[0]];
          cont.chosenIds = undefined;
          if (target) target.canAttackDeployedTurn = true;
          break;
        }
        cont.ops.unshift(op);
        state.pendingChoice = {
          playerId: controllerId, kind: 'target',
          prompt: 'Escolha um token: ele pode atacar no turno em que entrou.',
          candidateIds: candidates.map((c) => c.instanceId),
          min: 0, max: 1, continuation: cont,
        };
        return;
      }
      case 'note':
        pushLog(state, now, op.text, 'info', controllerId);
        break;
      default:
        break;
    }
  }

  // Drain queued triggers after the current effect finishes.
  if (state.triggerQueue.length > 0 && !state.pendingChoice && !state.winnerId) {
    const items = state.triggerQueue;
    state.triggerQueue = [];
    for (const item of items) {
      runEffectOps(state, {
        sourceInstanceId: item.sourceInstanceId,
        controllerId: item.controllerId,
        ops: [...item.ability.ops],
      }, now, rng);
      if (state.pendingChoice) {
        // Remaining triggers run after the choice resolves.
        const rest = items.slice(items.indexOf(item) + 1);
        if (rest.length > 0 && (state.pendingChoice as { continuation?: unknown }).continuation) {
          for (const r of rest) state.triggerQueue.push(r);
        }
        return;
      }
    }
  }
}

function pairPilot(state: GundamGameState, pilot: GundamCardInstance, host: GundamCardInstance, now: number): void {
  removeFromZones(state, pilot);
  pilot.zone = 'battle';
  pilot.pairedUnitId = host.instanceId;
  host.pilotId = pilot.instanceId;
  pushLog(state, now, `${defOf(state, pilot).name} pareou com ${defOf(state, host).name}${isLinked(state, host) ? ' (Link!)' : ''}.`, 'action', pilot.ownerId);
  queueTriggers(state, host, 'when_paired', now);
  if (isLinked(state, host)) queueTriggers(state, host, 'when_linked', now);
}

function deployBase(state: GundamGameState, base: GundamCardInstance, now: number): void {
  const owner = state.players[base.ownerId];
  for (const id of [...owner.zones.base]) {
    const old = state.cards[id];
    if (old && old.instanceId !== base.instanceId) {
      if (old.isToken) {
        removeFromZones(state, old);
        old.zone = 'removal';
        owner.zones.removal.push(old.instanceId);
      } else {
        moveCard(state, old, 'trash');
      }
    }
  }
  base.rested = false;
  base.damage = 0;
  moveCard(state, base, 'base');
  pushLog(state, now, `${defOf(state, base).name} virou a Base.`, 'action', base.ownerId);
  queueTriggers(state, base, 'deploy', now);
}

/**
 * Damage to a player's shield area: Base absorbs first (excess does not
 * carry over); otherwise the top Shield is destroyed and its Burst may
 * trigger. With no Base and no Shields, battle damage wins the game;
 * effect damage does not deal the final blow.
 */
export function dealShieldAreaDamage(
  state: GundamGameState,
  defenderId: string,
  amount: number,
  now: number,
  rng: () => number,
  isBattleDamage: boolean,
  shieldHits = 1,
): void {
  const defender = state.players[defenderId];
  const baseId = defender.zones.base[0];
  if (baseId && state.cards[baseId]) {
    const base = state.cards[baseId];
    base.damage += amount;
    pushLog(state, now, `${defOf(state, base).name} sofreu ${amount} de dano (${base.damage}/${getUnitHp(state, base)}).`, 'combat', defenderId);
    checkDestroyed(state, now);
    return;
  }
  if (defender.zones.shields.length === 0) {
    if (isBattleDamage) {
      declareWinner(state, opponentId(state, defenderId), `golpe final em ${defender.name} sem Shields`, now);
    } else {
      pushLog(state, now, `${defender.name} não tem Shields; dano de efeito não dá o golpe final.`, 'info', defenderId);
    }
    return;
  }
  for (let hit = 0; hit < shieldHits; hit++) {
    const shieldId = defender.zones.shields.shift();
    if (!shieldId) {
      if (isBattleDamage) {
        declareWinner(state, opponentId(state, defenderId), `golpe final em ${defender.name} sem Shields`, now);
      }
      return;
    }
    const shield = state.cards[shieldId];
    const def = defOf(state, shield);
    pushLog(state, now, `Shield de ${defender.name} destruído: ${def.name}.`, 'combat', defenderId);
    const burst = (def.abilities ?? []).find((a) => a.timing === 'burst');
    if (burst) {
      shield.zone = 'trash';
      state.pendingChoice = {
        playerId: defenderId,
        kind: 'burst',
        prompt: `Ativar o Burst de ${def.name}?`,
        candidateIds: [shieldId],
        min: 0, max: 1,
        continuation: {
          sourceInstanceId: shieldId,
          controllerId: defenderId,
          ops: [...burst.ops],
          burstCardInstanceId: shieldId,
          resumeBattle: Boolean(state.pendingBattle),
        },
      };
      return;
    }
    moveCard(state, shield, 'trash');
  }
  void rng;
}

/**
 * Simultaneous battle damage between two Units (First Strike lets the
 * attacker deal first). Returns true if the defender was destroyed by
 * battle damage.
 */
export function resolveBattleDamage(
  state: GundamGameState,
  attacker: GundamCardInstance,
  defender: GundamCardInstance,
  now: number,
  rng: () => number,
): boolean {
  const attackerAp = getUnitAp(state, attacker);
  const defenderAp = getUnitAp(state, defender);
  let defenderDestroyed = false;
  if (hasKeyword(state, attacker, 'first_strike')) {
    defender.damage += attackerAp;
    if (defender.damage >= getUnitHp(state, defender)) {
      defenderDestroyed = true;
      destroyCard(state, defender, now, 'battle');
    } else {
      attacker.damage += defenderAp;
      if (attacker.damage >= getUnitHp(state, attacker)) destroyCard(state, attacker, now, 'battle');
    }
  } else {
    defender.damage += attackerAp;
    attacker.damage += defenderAp;
    if (defender.damage >= getUnitHp(state, defender)) {
      defenderDestroyed = true;
      destroyCard(state, defender, now, 'battle');
    }
    if (attacker.zone === 'battle' && attacker.damage >= getUnitHp(state, attacker)) {
      destroyCard(state, attacker, now, 'battle');
    }
  }
  if (defenderDestroyed) {
    onBattleDestroy(state, attacker, now, rng);
  }
  return defenderDestroyed;
}

function onBattleDestroy(state: GundamGameState, attacker: GundamCardInstance, now: number, rng: () => number): void {
  if (attacker.drawOnBattleDestroyTurn === state.turnNumber) {
    drawCards(state, attacker.ownerId, 1, now);
  }
  // Breach: only during the attacker's turn.
  if (state.activePlayerId === attacker.ownerId && attacker.zone === 'battle') {
    const breach = keywordValue(state, attacker, 'breach');
    if (breach > 0) {
      pushLog(state, now, `Breach ${breach}: dano na shield area.`, 'combat', attacker.ownerId);
      dealShieldAreaDamage(state, opponentId(state, attacker.ownerId), breach, now, rng, false);
    }
  }
  // 【battle_destroy】 abilities on the attacker and its Pilot.
  const sources = [attacker];
  if (attacker.pilotId && state.cards[attacker.pilotId]) sources.push(state.cards[attacker.pilotId]);
  for (const src of sources) {
    for (const ability of defOf(state, src).abilities ?? []) {
      if (ability.timing !== 'battle_destroy') continue;
      if (ability.oncePerTurn && src.activatedThisTurn.includes(ability.id)) continue;
      src.activatedThisTurn.push(ability.id);
      state.triggerQueue.push({ sourceInstanceId: src.instanceId, controllerId: src.ownerId, ability });
    }
  }
}

function placeShields(state: GundamGameState, player: GundamPlayerState): void {
  for (let i = 0; i < 6; i++) {
    const top = player.zones.deck.shift();
    if (!top) break;
    const card = state.cards[top];
    card.zone = 'shields';
    player.zones.shields.push(top);
  }
  player.shieldsPlaced = true;
  // EX Base token (0 AP / 3 HP) starts in the base section.
  const exBaseId = nextId(state, 'exbase');
  state.cards[exBaseId] = {
    instanceId: exBaseId, code: 'EX-BASE', ownerId: player.playerId, zone: 'base',
    rested: false, damage: 0, pilotId: null, pairedUnitId: null,
    deployedTurn: 0, tempAp: 0, tempHp: 0, battleAp: 0,
    grantedKeywords: [], activatedThisTurn: [], isToken: true,
  };
  player.zones.base.push(exBaseId);
}

function startTurnPhases(state: GundamGameState, playerId: string, now: number): void {
  const player = state.players[playerId];
  // Start: set everything active.
  for (const id of [...player.zones.battle, ...player.zones.base]) {
    const c = state.cards[id];
    if (c) c.rested = false;
  }
  for (const r of player.resources) r.rested = false;
  // Draw (first player also draws on turn 1).
  drawCards(state, playerId, 1, now);
  // Resource: +1 from resource deck (cap 15 total).
  if (player.resourceDeckCount > 0 && player.resources.length < 15) {
    player.resourceDeckCount -= 1;
    player.resources.push({ id: nextId(state, 'res'), ex: false, rested: false });
  }
  state.phase = 'main';
  pushLog(state, now, `Turno ${state.turnNumber} de ${player.name}. Recursos: ${player.resources.length}.`, 'system', playerId);
  for (const id of [...player.zones.battle, ...player.zones.base]) {
    const c = state.cards[id];
    if (c) queueTriggers(state, c, 'start_of_turn', now);
  }
}

function endTurnCleanup(state: GundamGameState, playerId: string, now: number, rng: () => number): void {
  const player = state.players[playerId];
  // Repair at end of controller's turn.
  for (const id of player.zones.battle) {
    const c = state.cards[id];
    const repair = keywordValue(state, c, 'repair');
    if (repair > 0 && c.damage > 0) {
      c.damage = Math.max(0, c.damage - repair);
      pushLog(state, now, `${defOf(state, c).name} recuperou ${repair} HP (Repair).`, 'info', playerId);
    }
    queueTriggers(state, c, 'end_of_turn', now);
  }
  runEffectOps(state, { sourceInstanceId: player.zones.battle[0] ?? '', controllerId: playerId, ops: [] }, now, rng);
  // Clear until-end-of-turn modifiers for everyone.
  for (const card of Object.values(state.cards)) {
    card.tempAp = 0;
    card.tempHp = 0;
    card.battleAp = 0;
    card.grantedKeywords = card.grantedKeywords.filter((g) => g.duration === 'permanent');
    card.activatedThisTurn = [];
    if (card.damageReductionTurn !== undefined && card.damageReductionTurn <= state.turnNumber) {
      card.damageReductionTurn = undefined;
      card.damageReductionAmount = undefined;
    }
  }
  checkDestroyed(state, now);
}

export function createInitialGundamState(params: {
  seats: LobbySeat[];
  decksByPlayerId: Record<string, GundamSavedDeck>;
  mode?: 'multiplayer' | 'bots' | 'goldfish';
  now?: number;
  rng?: () => number;
}): GundamGameState {
  const now = params.now ?? Date.now();
  const rng = params.rng ?? Math.random;
  const seats = [...params.seats];
  const mode = params.mode ?? (seats.some((s) => s.isBot) ? 'bots' : 'multiplayer');
  // Goldfish: passive dummy opponent with the same deck so attacks/shields work.
  if (seats.length === 1) {
    seats.push({
      playerId: 'gundam-goldfish-dummy', name: 'Goldfish', isBot: true, isHost: false,
      ready: true, connected: true,
      deckId: params.decksByPlayerId[seats[0].playerId]?.id,
      deckName: params.decksByPlayerId[seats[0].playerId]?.name,
    });
  }
  if (seats.length !== 2) throw new Error('Gundam é 1×1: são necessários 2 jogadores.');

  const definitions: Record<string, GundamCardDefinition> = {
    'EX-BASE': {
      code: 'EX-BASE', name: 'EX Base', type: 'ex_base', color: null,
      level: null, cost: null, ap: 0, hp: 3, traits: [], linkRefs: [],
      keywords: [], timings: [], effectText: 'Base inicial (0 AP / 3 HP).',
    },
  };
  const state: GundamGameState = {
    mode,
    turnNumber: 1,
    turnOrder: seats.map((s) => s.playerId),
    activePlayerId: seats[0].playerId,
    phase: 'main',
    players: {},
    definitions,
    cards: {},
    pendingBattle: null,
    pendingChoice: null,
    triggerQueue: [],
    endActionPriorityId: null,
    endActionPasses: [],
    lastToast: null,
    log: [],
    undoStack: [],
    winnerId: null,
    firstTurnStarted: false,
    pendingTurnStartPlayerId: null,
    nextInstanceSeq: 0,
    specialMoveActivatedTurn: {},
    ownEffectDestroyedTurn: {},
  };

  seats.forEach((seat, seatIndex) => {
    const deck =
      params.decksByPlayerId[seat.playerId] ??
      params.decksByPlayerId[seats[0].playerId];
    if (!deck) throw new Error(`Deck não encontrado para ${seat.name}.`);
    assertValidGundamDeck(deck);
    for (const [code, def] of Object.entries(deck.definitions)) {
      if (!definitions[code]) {
        definitions[code] = { ...def, abilities: GUNDAM_ABILITIES[code] ?? def.abilities };
      }
    }
    const player: GundamPlayerState = {
      playerId: seat.playerId,
      name: seat.name,
      isBot: seat.isBot,
      botArchetype: seat.botArchetype,
      deckName: deck.name,
      colors: deck.colors,
      mulliganResolved: seat.isBot,
      shieldsPlaced: false,
      resourceDeckCount: 10,
      resources: [],
      eliminated: false,
      zones: { deck: [], hand: [], battle: [], shields: [], base: [], trash: [], removal: [] },
    };
    const instanceIds: string[] = [];
    for (const entry of deck.entries) {
      for (let i = 0; i < entry.quantity; i++) {
        const id = nextId(state, 'card');
        state.cards[id] = {
          instanceId: id, code: entry.code, ownerId: seat.playerId, zone: 'deck',
          rested: false, damage: 0, pilotId: null, pairedUnitId: null,
          deployedTurn: 0, tempAp: 0, tempHp: 0, battleAp: 0,
          grantedKeywords: [], activatedThisTurn: [],
        };
        instanceIds.push(id);
      }
    }
    player.zones.deck = shuffleArray(instanceIds, rng);
    // Opening hand 5; shields only after mulligan decision.
    for (let i = 0; i < 5; i++) {
      const top = player.zones.deck.shift()!;
      state.cards[top].zone = 'hand';
      player.zones.hand.push(top);
    }
    if (seatIndex === 1) {
      player.resources.push({ id: nextId(state, 'exres'), ex: true, rested: false });
    }
    state.players[seat.playerId] = player;
    if (seat.isBot) {
      placeShields(state, player);
    }
  });

  pushLog(state, now, 'Partida Gundam iniciada. Decida o mulligan (mão inteira, 1 vez).', 'system');
  // First player turn starts once their mulligan is resolved.
  const first = state.players[state.turnOrder[0]];
  if (first.mulliganResolved) {
    state.firstTurnStarted = true;
    startTurnPhases(state, first.playerId, now);
  }
  return state;
}

function resolveSetup(state: GundamGameState, player: GundamPlayerState, now: number): void {
  if (!player.shieldsPlaced) placeShields(state, player);
  if (!state.firstTurnStarted && player.playerId === state.turnOrder[0]) {
    state.firstTurnStarted = true;
    startTurnPhases(state, player.playerId, now);
  } else if (state.pendingTurnStartPlayerId === player.playerId) {
    state.pendingTurnStartPlayerId = null;
    startTurnPhases(state, player.playerId, now);
  }
}

function cloneForUndo(state: GundamGameState): string {
  // Definitions are immutable during a match and are the bulk of the
  // state; snapshots skip them and undo reattaches the current ones.
  const { undoStack: _ignored, definitions: _defs, ...rest } = state;
  return JSON.stringify(rest);
}

function fail(state: GundamGameState, error: string): GameActionResult<GundamGameState> {
  return { ok: false, state, error };
}

export function legalAttackTargets(
  state: GundamGameState,
  attacker: GundamCardInstance,
): string[] {
  const opp = state.players[opponentId(state, attacker.ownerId)];
  const targets: string[] = [];
  const def = defOf(state, attacker);
  // Zoloat: can't choose the enemy player.
  if (attacker.code !== 'GD04-016') targets.push('player');
  for (const id of opp.zones.battle) {
    const c = state.cards[id];
    if (c.rested) targets.push(id);
  }
  // Kayra Su: enemy non-Link Units must attack her rested Unit if able.
  const kayra = opp.zones.battle
    .map((id) => state.cards[id])
    .find((c) => c.pilotId && state.cards[c.pilotId]?.code === 'GD05-086' && c.rested && isLinked(state, c));
  if (kayra && !isLinked(state, attacker) && targets.includes(kayra.instanceId)) {
    return [kayra.instanceId];
  }
  void def;
  return targets;
}

export function canUnitAttack(state: GundamGameState, unit: GundamCardInstance): boolean {
  if (unit.zone !== 'battle' || unit.rested) return false;
  if (unit.cannotAttackTurn !== undefined && unit.cannotAttackTurn >= state.turnNumber) return false;
  if (unit.code === 'T-029') return false; // Bit / Funnel can't attack
  if (unit.deployedTurn === state.turnNumber && !isLinked(state, unit) && !unit.canAttackDeployedTurn) {
    return false;
  }
  return true;
}

function finishBattle(state: GundamGameState, now: number): void {
  const battle = state.pendingBattle;
  if (!battle) return;
  for (const card of Object.values(state.cards)) card.battleAp = 0;
  state.pendingBattle = null;
  void now;
}

function resolveBattleDamageStep(state: GundamGameState, now: number, rng: () => number): void {
  const battle = state.pendingBattle;
  if (!battle) return;
  const attacker = state.cards[battle.attackerInstanceId];
  if (!attacker || attacker.zone !== 'battle') {
    finishBattle(state, now);
    return;
  }
  const defenderId = battle.blockerInstanceId ?? (battle.targetInstanceId !== 'player' ? battle.targetInstanceId : null);
  if (defenderId) {
    const defender = state.cards[defenderId];
    if (defender && defender.zone === 'battle') {
      pushLog(state, now, `${defOf(state, attacker).name} (${getUnitAp(state, attacker)} AP) × ${defOf(state, defender).name} (${getUnitAp(state, defender)} AP).`, 'combat', battle.attackerPlayerId);
      resolveBattleDamage(state, attacker, defender, now, rng);
    }
    if (!state.pendingChoice) finishBattle(state, now);
    return;
  }
  // Attacking the player: shield area.
  const suppression = hasKeyword(state, attacker, 'suppression');
  dealShieldAreaDamage(state, battle.defenderPlayerId, getUnitAp(state, attacker), now, rng, true, suppression ? 2 : 1);
  if (!state.pendingChoice) finishBattle(state, now);
}

function passActionPriority(state: GundamGameState, actorId: string, now: number, rng: () => number): void {
  const battle = state.pendingBattle;
  if (battle && battle.step === 'action') {
    if (!battle.actionPasses.includes(actorId)) battle.actionPasses.push(actorId);
    if (battle.actionPasses.length >= 2) {
      resolveBattleDamageStep(state, now, rng);
    } else {
      battle.actionPriorityId = opponentId(state, actorId);
    }
    return;
  }
  if (state.endActionPriorityId) {
    if (!state.endActionPasses.includes(actorId)) state.endActionPasses.push(actorId);
    if (state.endActionPasses.length >= 2) {
      state.endActionPriorityId = null;
      state.endActionPasses = [];
      const active = state.players[state.activePlayerId];
      if (active.zones.hand.length > 10) {
        const excess = active.zones.hand.length - 10;
        state.pendingChoice = {
          playerId: active.playerId, kind: 'discard',
          prompt: `Limite de mão: descarte ${excess} carta(s) (máx. 10).`,
          candidateIds: [...active.zones.hand], min: excess, max: excess,
          continuation: {
            sourceInstanceId: active.zones.hand[0], controllerId: active.playerId,
            ops: [{ op: 'discard', count: excess, choice: true }],
            resumeEndTurn: true,
          },
        };
        return;
      }
      advanceToNextTurn(state, now, rng);
    } else {
      state.endActionPriorityId = opponentId(state, actorId);
    }
  }
}

function advanceToNextTurn(state: GundamGameState, now: number, rng: () => number): void {
  const current = state.activePlayerId;
  endTurnCleanup(state, current, now, rng);
  if (state.pendingChoice || state.winnerId) return;
  const nextId = opponentId(state, current);
  state.activePlayerId = nextId;
  if (nextId === state.turnOrder[0]) state.turnNumber += 1;
  const next = state.players[nextId];
  if (!next.mulliganResolved) {
    state.pendingTurnStartPlayerId = nextId;
    state.phase = 'main';
    pushLog(state, now, `${next.name} precisa decidir o mulligan.`, 'system', nextId);
    return;
  }
  startTurnPhases(state, nextId, now);
  runEffectOps(state, { sourceInstanceId: next.zones.battle[0] ?? '', controllerId: nextId, ops: [] }, now, rng);
}

export function applyGundamAction(
  inputState: GundamGameState,
  actorId: string,
  action: GundamAction,
  now = Date.now(),
  rng: () => number = Math.random,
): GameActionResult<GundamGameState> {
  const { undoStack: inputUndoStack, ...inputRest } = inputState;
  const state = JSON.parse(JSON.stringify(inputRest)) as GundamGameState;
  state.undoStack = inputUndoStack;
  const actor = state.players[actorId];
  if (!actor) return fail(inputState, 'Jogador não encontrado.');

  if (action.type === 'undo') {
    const top = state.undoStack[state.undoStack.length - 1];
    if (!top) return fail(inputState, 'Nada para desfazer.');
    const isLocal = state.mode !== 'multiplayer';
    if (!isLocal && top.actorId !== actorId) {
      return fail(inputState, 'Você só pode desfazer a sua própria última ação.');
    }
    if (state.winnerId && !isLocal) return fail(inputState, 'A partida já terminou.');
    const restored = JSON.parse(top.snapshot) as GundamGameState;
    restored.definitions = state.definitions;
    restored.undoStack = state.undoStack.slice(0, -1);
    return { ok: true, state: restored, notice: 'Ação desfeita.' };
  }

  if (state.winnerId) return fail(inputState, 'A partida já terminou.');

  // Undo snapshot (not for bot-internal steps handled by caller cadence).
  state.undoStack.push({ actorId, snapshot: cloneForUndo(inputState) });
  if (state.undoStack.length > 40) state.undoStack.splice(0, state.undoStack.length - 40);
  const rollback = (error: string) => fail(inputState, error);

  // Mulligan gate: no game actions until own mulligan is resolved.
  if (!actor.mulliganResolved && action.type !== 'mulligan' && action.type !== 'keep_hand' && action.type !== 'concede') {
    return rollback('Decida o mulligan primeiro.');
  }

  switch (action.type) {
    case 'mulligan': {
      if (actor.mulliganResolved) return rollback('Mulligan já decidido.');
      const hand = [...actor.zones.hand];
      actor.zones.hand = [];
      for (const id of hand) {
        state.cards[id].zone = 'deck';
        actor.zones.deck.push(id);
      }
      // Draw 5 from the top, then shuffle the rest (official order).
      for (let i = 0; i < 5; i++) {
        const top = actor.zones.deck.shift()!;
        state.cards[top].zone = 'hand';
        actor.zones.hand.push(top);
      }
      actor.zones.deck = shuffleArray(actor.zones.deck, rng);
      actor.mulliganResolved = true;
      pushLog(state, now, `${actor.name} fez mulligan.`, 'info', actorId);
      resolveSetup(state, actor, now);
      break;
    }
    case 'keep_hand': {
      if (actor.mulliganResolved) return rollback('Mulligan já decidido.');
      actor.mulliganResolved = true;
      pushLog(state, now, `${actor.name} manteve a mão.`, 'info', actorId);
      resolveSetup(state, actor, now);
      break;
    }
    case 'concede': {
      declareWinner(state, opponentId(state, actorId), `${actor.name} desistiu`, now);
      break;
    }
    case 'resolve_choice': {
      const choice = state.pendingChoice;
      if (!choice) return rollback('Nenhuma escolha pendente.');
      if (choice.playerId !== actorId) return rollback('A escolha é do outro jogador.');
      const chosen = action.chosenIds.filter((id) => choice.candidateIds.includes(id));
      if (chosen.length < choice.min || chosen.length > choice.max) {
        return rollback(`Escolha entre ${choice.min} e ${choice.max}.`);
      }
      state.pendingChoice = null;
      if (choice.pairFromTrashId && chosen.length > 0) {
        const pilot = state.cards[choice.pairFromTrashId];
        const host = state.cards[chosen[0]];
        if (pilot && host && !host.pilotId) pairPilot(state, pilot, host, now);
      }
      const resumeEnd = choice.continuation?.resumeEndTurn;
      const tokenMark = choice.continuation?.chosenIds?.find((id) => id.startsWith('token:'));
      if (tokenMark && chosen.length > 0) {
        const token = state.cards[tokenMark.slice('token:'.length)];
        const enemy = state.cards[chosen[0]];
        if (token && enemy && token.zone === 'battle' && enemy.zone === 'battle') {
          resolveBattleDamage(state, token, enemy, now, rng);
        }
        afterChoiceResolved(state, now, rng);
        break;
      }
      if (choice.continuation) {
        choice.continuation.chosenIds = chosen;
        runEffectOps(state, choice.continuation, now, rng);
      }
      afterChoiceResolved(state, now, rng);
      if (resumeEnd && !state.pendingChoice && !state.winnerId) {
        advanceToNextTurn(state, now, rng);
      }
      break;
    }
    case 'resolve_burst': {
      const choice = state.pendingChoice;
      if (!choice || choice.kind !== 'burst') return rollback('Nenhum Burst pendente.');
      if (choice.playerId !== actorId) return rollback('O Burst é do outro jogador.');
      const cont = choice.continuation;
      state.pendingChoice = null;
      if (action.activate && cont) {
        pushLog(state, now, `${actor.name} ativou o Burst!`, 'action', actorId);
        runEffectOps(state, cont, now, rng);
      } else if (cont?.burstCardInstanceId) {
        const shield = state.cards[cont.burstCardInstanceId];
        if (shield && shield.zone !== 'battle' && shield.zone !== 'base' && shield.zone !== 'hand') {
          moveCard(state, shield, 'trash');
        }
      }
      afterChoiceResolved(state, now, rng);
      break;
    }
    case 'declare_blocker': {
      const battle = state.pendingBattle;
      if (!battle || battle.step !== 'block') return rollback('Nenhum ataque aguardando Blocker.');
      if (battle.defenderPlayerId !== actorId) return rollback('Quem bloqueia é o defensor.');
      if (action.blockerInstanceId) {
        const blocker = state.cards[action.blockerInstanceId];
        if (!blocker || blocker.ownerId !== actorId || blocker.zone !== 'battle' || blocker.rested) {
          return rollback('Blocker inválido.');
        }
        if (!hasKeyword(state, blocker, 'blocker')) return rollback('Essa Unit não tem Blocker.');
        if (blocker.cannotBlockTurn === state.turnNumber) return rollback('Essa Unit não pode bloquear neste turno.');
        const attacker = state.cards[battle.attackerInstanceId];
        if (hasKeyword(state, attacker, 'high_maneuver')) return rollback('High-Maneuver não pode ser bloqueado.');
        blocker.rested = true;
        battle.blockerInstanceId = blocker.instanceId;
        pushLog(state, now, `${defOf(state, blocker).name} bloqueou o ataque.`, 'combat', actorId);
        queueTriggers(state, blocker, 'when_blocked', now);
      }
      battle.step = 'action';
      battle.actionPriorityId = battle.defenderPlayerId;
      battle.actionPasses = [];
      runEffectOps(state, { sourceInstanceId: battle.attackerInstanceId, controllerId: actorId, ops: [] }, now, rng);
      break;
    }
    case 'pass_action': {
      const battle = state.pendingBattle;
      if (battle && battle.step === 'action') {
        if (battle.actionPriorityId !== actorId) return rollback('A janela de Action é do outro jogador.');
        passActionPriority(state, actorId, now, rng);
      } else if (state.endActionPriorityId) {
        if (state.endActionPriorityId !== actorId) return rollback('A janela de Action é do outro jogador.');
        passActionPriority(state, actorId, now, rng);
      } else {
        return rollback('Nenhuma janela de Action aberta.');
      }
      break;
    }
    case 'play_card':
    case 'pair_pilot':
    case 'activate_effect':
    case 'declare_attack':
    case 'advance_phase':
    case 'pass_turn': {
      if (state.pendingChoice) return rollback('Resolva a escolha pendente primeiro.');
      const battle = state.pendingBattle;
      const inActionWindow =
        (battle && battle.step === 'action' && battle.actionPriorityId === actorId) ||
        state.endActionPriorityId === actorId;
      if (battle && battle.step === 'block') return rollback('Aguardando decisão de Blocker.');
      if ((battle || state.endActionPriorityId) && !inActionWindow) {
        return rollback('Aguarde a janela de Action.');
      }
      if (!inActionWindow && state.activePlayerId !== actorId) {
        return rollback('Não é o seu turno.');
      }
      if (!state.firstTurnStarted) return rollback('A partida ainda não começou.');
      const result = applyMainAction(state, actorId, action, now, rng, inActionWindow);
      if (result) return rollback(result);
      break;
    }
    default:
      return rollback('Ação desconhecida.');
  }

  checkDeckOut(state, now);
  return { ok: true, state };
}

function afterChoiceResolved(state: GundamGameState, now: number, rng: () => number): void {
  if (state.pendingChoice || state.winnerId) return;
  // Burst inside a battle: after resolution the battle ends (damage step done).
  if (state.pendingBattle) {
    finishBattle(state, now);
  }
  // Drain any triggers queued during the choice.
  if (state.triggerQueue.length > 0) {
    const anyCard = Object.values(state.cards)[0];
    if (anyCard) {
      runEffectOps(state, { sourceInstanceId: anyCard.instanceId, controllerId: anyCard.ownerId, ops: [] }, now, rng);
    }
  }
}

function applyMainAction(
  state: GundamGameState,
  actorId: string,
  action: GundamAction,
  now: number,
  rng: () => number,
  inActionWindow: boolean,
): string | null {
  const actor = state.players[actorId];
  switch (action.type) {
    case 'advance_phase':
    case 'pass_turn': {
      if (inActionWindow) return 'Passe a janela de Action primeiro.';
      if (state.phase !== 'main') return 'Só dá para passar a partir da Main Phase.';
      // End phase: Action window for both players, opponent first.
      state.phase = 'end';
      state.endActionPriorityId = opponentId(state, actorId);
      state.endActionPasses = [];
      pushLog(state, now, `${actor.name} foi para a End Phase (janela de Action).`, 'info', actorId);
      // Hand limit is enforced after the Action window closes, in advance.
      return null;
    }
    case 'play_card': {
      const card = state.cards[action.cardInstanceId];
      if (!card || card.ownerId !== actorId || card.zone !== 'hand') return 'Carta não está na sua mão.';
      const def = defOf(state, card);
      if (!canAffordCard(actor, def)) {
        return `Precisa de Lv.${def.level} em jogo e ${def.cost} recurso(s) ativo(s).`;
      }
      if (def.type === 'command') {
        const mainAbility = (def.abilities ?? []).find((a) => a.timing === 'main');
        const actionAbility = (def.abilities ?? []).find((a) => a.timing === 'action');
        if (inActionWindow && !actionAbility) return 'Esse Command não tem 【Action】.';
        if (!inActionWindow && !mainAbility && !actionAbility) {
          // Inert command: still playable, resolves manually (documented).
        }
        payResourceCost(state, actor, def.cost ?? 0);
        moveCard(state, card, 'trash');
        pushLog(state, now, `${actor.name} ativou ${def.name}.`, 'action', actorId);
        if (def.traits.includes('Special Move')) {
          state.specialMoveActivatedTurn[actorId] = state.turnNumber;
        }
        const ability = inActionWindow ? actionAbility : (mainAbility ?? actionAbility);
        if (ability) {
          runEffectOps(state, { sourceInstanceId: card.instanceId, controllerId: actorId, ops: [...ability.ops] }, now, rng);
        } else {
          pushLog(state, now, `Efeito de ${def.name} ainda não estruturado — resolva manualmente.`, 'warning', actorId);
        }
        // Cyclone Punch: may pair from trash with an (MF) Unit after Main.
        if (card.code === 'GD05-121' && (card.zone as string) === 'trash') {
          const host = actor.zones.battle.map((id) => state.cards[id]).find((c) => c && !c.pilotId && defOf(state, c).traits.includes('MF'));
          if (host && !state.pendingChoice) {
            state.pendingChoice = {
              playerId: actorId, kind: 'target',
              prompt: 'Parear Cyclone Punch como Pilot em uma Unit (MF)? (cancele para não)',
              candidateIds: actor.zones.battle.filter((id) => {
                const c = state.cards[id];
                return c && !c.pilotId && defOf(state, c).traits.includes('MF');
              }),
              min: 0, max: 1,
              continuation: {
                sourceInstanceId: card.instanceId, controllerId: actorId,
                ops: [{ op: 'note', text: 'Cyclone Punch pareado.' }],
              },
            };
            // Pairing itself is applied in resolve via chosenIds hack below.
            state.pendingChoice.continuation!.ops = [];
            state.pendingChoice.pairFromTrashId = card.instanceId;
          }
        }
        return null;
      }
      if (inActionWindow) return 'Na janela de Action só dá para ativar Commands 【Action】 e habilidades 【Activate･Action】.';
      if (def.type === 'unit') {
        if (actor.zones.battle.length >= 6) return 'Battle area cheia (máx. 6 Units).';
        payResourceCost(state, actor, def.cost ?? 0);
        card.rested = false;
        card.deployedTurn = state.turnNumber;
        moveCard(state, card, 'battle');
        pushLog(state, now, `${actor.name} colocou ${def.name} em jogo.`, 'action', actorId);
        queueTriggers(state, card, 'deploy', now);
        runEffectOps(state, { sourceInstanceId: card.instanceId, controllerId: actorId, ops: [] }, now, rng);
        return null;
      }
      if (def.type === 'base') {
        payResourceCost(state, actor, def.cost ?? 0);
        deployBase(state, card, now);
        runEffectOps(state, { sourceInstanceId: card.instanceId, controllerId: actorId, ops: [] }, now, rng);
        return null;
      }
      if (def.type === 'pilot') {
        return 'Use a ação de parear para colocar o Pilot em uma Unit.';
      }
      return 'Essa carta não pode ser jogada assim.';
    }
    case 'pair_pilot': {
      if (inActionWindow) return 'Parear Pilot é ação da Main Phase.';
      const pilot = state.cards[action.cardInstanceId];
      const host = state.cards[action.targetInstanceId];
      if (!pilot || pilot.ownerId !== actorId || pilot.zone !== 'hand') return 'Pilot não está na sua mão.';
      if (!host || host.ownerId !== actorId || host.zone !== 'battle') return 'Escolha uma Unit sua em jogo.';
      if (host.pilotId) return 'Essa Unit já tem um Pilot.';
      if (host.code === 'T-022' || host.code === 'T-029') return 'Essa Unit não pode ser pareada com Pilot.';
      const def = defOf(state, pilot);
      if (def.type !== 'pilot' && def.type !== 'command') return 'Só Pilot (ou Command com 【Pilot】) pareia.';
      if (!canAffordCard(actor, def)) return `Precisa de Lv.${def.level} em jogo e ${def.cost} recurso(s) ativo(s).`;
      payResourceCost(state, actor, def.cost ?? 0);
      pairPilot(state, pilot, host, now);
      runEffectOps(state, { sourceInstanceId: host.instanceId, controllerId: actorId, ops: [] }, now, rng);
      // Qubeley: when you pair a Pilot, deploy Bit/Funnel tokens.
      const qubeley = actor.zones.battle.map((id) => state.cards[id]).find((c) => c.code === 'ST13-001');
      if (qubeley && !qubeley.activatedThisTurn.includes('qubeley-pair')) {
        qubeley.activatedThisTurn.push('qubeley-pair');
        const ability = (defOf(state, qubeley).abilities ?? []).find((a) => a.timing === 'when_pair_any');
        if (ability) {
          runEffectOps(state, { sourceInstanceId: qubeley.instanceId, controllerId: actorId, ops: [...ability.ops] }, now, rng);
        }
      }
      return null;
    }
    case 'activate_effect': {
      const card = state.cards[action.cardInstanceId];
      if (!card || card.ownerId !== actorId) return 'Carta não encontrada.';
      const def = defOf(state, card);
      const ability = (def.abilities ?? []).find((a) => a.id === action.abilityId);
      if (!ability) return 'Habilidade não encontrada.';
      if (ability.timing === 'activate_main' && inActionWindow) return '【Activate･Main】 só na sua Main Phase.';
      if (ability.timing === 'activate_action' && !inActionWindow) return '【Activate･Action】 só na janela de Action.';
      if (ability.timing !== 'activate_main' && ability.timing !== 'activate_action') {
        return 'Essa habilidade não é ativável manualmente.';
      }
      if (ability.oncePerTurn && card.activatedThisTurn.includes(ability.id)) return 'Já usada neste turno.';
      if (ability.restSelf && card.rested) return 'A carta já está rested.';
      if (ability.resourceCost && activeResourceCount(actor) < ability.resourceCost) return 'Recursos insuficientes.';
      if (ability.condition && !conditionMet(state, actorId, ability.condition, card)) {
        return 'Condição da habilidade não atendida.';
      }
      if (ability.developmentCost) {
        if (actor.zones.trash.length < ability.developmentCost) return 'Trash insuficiente para Development.';
        // Development cost is paid via a choice before the ops run.
        state.pendingChoice = {
          playerId: actorId, kind: 'development',
          prompt: `Development ${ability.developmentCost}: exile ${ability.developmentCost} carta(s) do trash.`,
          candidateIds: [...actor.zones.trash],
          min: ability.developmentCost, max: ability.developmentCost,
          continuation: {
            sourceInstanceId: card.instanceId, controllerId: actorId,
            ops: [{ op: 'exile_from_trash', count: ability.developmentCost, then: [...ability.ops] }],
          },
        };
        card.activatedThisTurn.push(ability.id);
        if (ability.restSelf) card.rested = true;
        if (ability.resourceCost) payResourceCost(state, actor, ability.resourceCost);
        return null;
      }
      card.activatedThisTurn.push(ability.id);
      if (ability.restSelf) card.rested = true;
      if (ability.resourceCost) payResourceCost(state, actor, ability.resourceCost);
      pushLog(state, now, `${actor.name} ativou ${ability.label ?? def.name}.`, 'action', actorId);
      runEffectOps(state, { sourceInstanceId: card.instanceId, controllerId: actorId, ops: [...ability.ops] }, now, rng);
      return null;
    }
    case 'declare_attack': {
      if (inActionWindow) return 'Não dá para atacar na janela de Action.';
      const attacker = state.cards[action.attackerInstanceId];
      if (!attacker || attacker.ownerId !== actorId) return 'Atacante inválido.';
      if (!canUnitAttack(state, attacker)) {
        return attacker.rested ? 'Essa Unit já está rested.' : 'Essa Unit não pode atacar neste turno (só Link ataca ao entrar).';
      }
      const targets = legalAttackTargets(state, attacker);
      if (!targets.includes(action.targetInstanceId)) return 'Alvo de ataque ilegal.';
      attacker.rested = true;
      const defenderId = opponentId(state, actorId);
      state.pendingBattle = {
        attackerPlayerId: actorId,
        defenderPlayerId: defenderId,
        attackerInstanceId: attacker.instanceId,
        targetInstanceId: action.targetInstanceId,
        blockerInstanceId: null,
        step: 'block',
        actionPriorityId: defenderId,
        actionPasses: [],
        burstCardInstanceId: null,
        remainingShieldHits: 1,
      };
      pushLog(
        state, now,
        `${defOf(state, attacker).name} atacou ${action.targetInstanceId === 'player' ? state.players[defenderId].name : defOf(state, state.cards[action.targetInstanceId]).name}.`,
        'combat', actorId,
      );
      queueTriggers(state, attacker, 'attack', now);
      if (attacker.pilotId && state.cards[attacker.pilotId]) {
        queueTriggers(state, state.cards[attacker.pilotId], 'attack', now);
      }
      runEffectOps(state, { sourceInstanceId: attacker.instanceId, controllerId: actorId, ops: [] }, now, rng);
      // If no blocker is possible, still wait for defender to pass block
      // (bot/human both confirm) — keeps Action window ordering clear.
      return null;
    }
    default:
      return 'Ação inválida nesta fase.';
  }
}

export function sanitizeGundamStateForPlayer(
  state: GundamGameState,
  viewerId: string,
): SanitizedGundamState {
  const players: SanitizedGundamState['players'] = {};
  const visibleCards: Record<string, GundamCardInstance> = {};
  for (const player of Object.values(state.players)) {
    const isViewer = player.playerId === viewerId;
    players[player.playerId] = {
      ...player,
      zones: {
        hand: isViewer ? [...player.zones.hand] : [],
        battle: [...player.zones.battle],
        base: [...player.zones.base],
        trash: [...player.zones.trash],
        removal: [...player.zones.removal],
      },
      deckCount: player.zones.deck.length,
      handCount: player.zones.hand.length,
      shieldCount: player.zones.shields.length,
    };
    const visibleIds = [
      ...player.zones.battle,
      ...player.zones.base,
      ...player.zones.trash,
      ...player.zones.removal,
      ...(isViewer ? player.zones.hand : []),
    ];
    for (const id of visibleIds) {
      const card = state.cards[id];
      if (card) {
        visibleCards[id] = card;
        if (card.pilotId && state.cards[card.pilotId]) {
          visibleCards[card.pilotId] = state.cards[card.pilotId];
        }
      }
    }
  }
  // Cards revealed to the viewer by a pending choice (search/look/burst).
  const choice = state.pendingChoice;
  if (choice && choice.playerId === viewerId) {
    for (const id of [...choice.candidateIds, ...(choice.revealedIds ?? [])]) {
      if (state.cards[id]) visibleCards[id] = state.cards[id];
    }
  }
  const topUndo = state.undoStack[state.undoStack.length - 1];
  return {
    mode: state.mode,
    turnNumber: state.turnNumber,
    turnOrder: state.turnOrder,
    activePlayerId: state.activePlayerId,
    phase: state.phase,
    players,
    definitions: state.definitions,
    cards: visibleCards,
    pendingBattle: state.pendingBattle,
    pendingChoice: choice
      ? choice.playerId === viewerId
        ? choice
        : { ...choice, candidateIds: [], revealedIds: undefined, continuation: null, modes: undefined }
      : null,
    endActionPriorityId: state.endActionPriorityId,
    lastToast: state.lastToast,
    log: state.log,
    canUndo: Boolean(topUndo) && (state.mode !== 'multiplayer' || topUndo.actorId === viewerId),
    winnerId: state.winnerId,
  };
}

export const gundamGameAdapter: GameAdapter<
  GundamGameState,
  SanitizedGundamState,
  GundamAction,
  GundamSavedDeck
> = {
  gameType: 'gundam',
  minPlayers: 1,
  maxPlayers: 2,
  createInitialState: ({ seats, decksByPlayerId, now, rng }) =>
    createInitialGundamState({ seats, decksByPlayerId, now, rng }),
  applyAction: (state, actorId, action, now, rng) =>
    applyGundamAction(state, actorId, action, now, rng),
  sanitizeForPlayer: (state, viewerId) => sanitizeGundamStateForPlayer(state, viewerId),
  needsBotStep: (state) => needsGundamBotStep(state),
  decideBotAction: (state, botId) => decideNextGundamBotAction(state, botId),
};

export { GUNDAM_INERT_EFFECTS };
