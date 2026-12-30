import { decideNextLorcanaBotAction, needsLorcanaBotStep } from './botAI.ts';
import {
  getActivatableEffects,
  getCardStructuredEffects,
  getEffectTargetKind,
} from './effects.ts';
import {
  LORCANA_OPENING_HAND,
  LORCANA_WIN_LORE,
  applyResistToCard,
  canActivateAbility,
  canChallengeTarget,
  canCharacterQuest,
  canCharacterSingSong,
  canMoveToLocation,
  canShiftOnto,
  canSingTogether,
  canTargetWithEffect,
  getChallengeDamage,
  getEffectiveStrength,
  getLegalEffectTargets,
  getLivingLorcanaOpponents,
  getLocationLore,
  getLorcanaPlayCost,
  getQuestLore,
  getReadyInkCount,
  getRecklessMandatoryChallengers,
  getShiftCost,
  hasEffectiveSupport,
  isLookTopKeepable,
  lorcanaEffectConditionMet,
  validateLorcanaSavedDeck,
} from './rules.ts';
import type { GameActionResult, GameAdapter } from '../../platform/adapter.ts';
import type { LobbySeat } from '../../platform/types.ts';
import type {
  LorcanaAction,
  LorcanaCardDefinition,
  LorcanaCardInstance,
  LorcanaEffectTrigger,
  LorcanaGameState,
  LorcanaLogEntry,
  LorcanaPendingChoice,
  LorcanaPlayerState,
  LorcanaSavedDeck,
  LorcanaStructuredEffect,
  SanitizedLorcanaPlayerState,
  SanitizedLorcanaState,
} from './types.ts';

const MAX_UNDO_STACK = 15;
const MAX_LOG_ENTRIES = 160;

function shuffleArray<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function nextId(state: LorcanaGameState, prefix: string): string {
  state.nextInstanceSeq += 1;
  return `${prefix}-${state.nextInstanceSeq}`;
}

function pushLog(
  state: LorcanaGameState,
  text: string,
  kind: LorcanaLogEntry['kind'],
  timestamp: number,
  actorId?: string,
  emitToast = false,
): void {
  const id = nextId(state, 'llog');
  state.log.push({ id, timestamp, actorId, text, kind });
  if (state.log.length > MAX_LOG_ENTRIES) {
    state.log.splice(0, state.log.length - MAX_LOG_ENTRIES);
  }
  if (emitToast || kind === 'lore' || kind === 'combat' || kind === 'warning') {
    state.lastToast = { id, text, kind };
  }
}

function cloneForUndo(state: LorcanaGameState): string {
  const { undoStack: _ignored, ...rest } = state;
  return JSON.stringify(rest);
}

function payInk(state: LorcanaGameState, playerId: string, cost: number): void {
  const player = state.players[playerId];
  if (!player || cost <= 0) return;
  let remaining = cost;
  for (const inkId of player.zones.inkwell) {
    if (remaining <= 0) break;
    const inkCard = state.cards[inkId];
    if (inkCard && !inkCard.exerted) {
      inkCard.exerted = true;
      remaining -= 1;
    }
  }
}

function checkLorcanaVictory(state: LorcanaGameState, now: number): void {
  if (state.winnerId) return;

  for (const player of Object.values(state.players)) {
    if (!player.eliminated && player.lore >= LORCANA_WIN_LORE) {
      state.winnerId = player.playerId;
      pushLog(
        state,
        `${player.name} atingiu ${player.lore} Lore e venceu a partida!`,
        'lore',
        now,
        player.playerId,
        true,
      );
      return;
    }
  }

  if (state.mode === 'goldfish') return;

  const alive = state.turnOrder.filter(
    (pid) => state.players[pid] && !state.players[pid].eliminated,
  );
  if (alive.length === 1 && state.turnOrder.length > 1) {
    state.winnerId = alive[0];
    pushLog(
      state,
      `${state.players[alive[0]].name} é o último jogador ativo e venceu!`,
      'system',
      now,
      alive[0],
      true,
    );
  }
}

function drawCards(
  state: LorcanaGameState,
  playerId: string,
  count: number,
  now: number,
): number {
  const player = state.players[playerId];
  if (!player) return 0;

  let drawn = 0;
  for (let i = 0; i < count; i++) {
    const cid = player.zones.deck.pop();
    if (!cid) {
      // Attempting to draw from an empty deck eliminates the player
      if (state.mode !== 'goldfish' && !player.eliminated) {
        player.eliminated = true;
        player.eliminationReason = 'Deck vazio ao comprar carta';
        pushLog(
          state,
          `${player.name} tentou comprar com deck vazio e foi eliminado(a)!`,
          'warning',
          now,
          playerId,
          true,
        );
        checkLorcanaVictory(state, now);
      }
      break;
    }
    const card = state.cards[cid];
    if (!card) continue;
    card.zone = 'hand';
    card.exerted = false;
    card.drying = false;
    card.damageMarked = 0;
    card.tempStrengthBonus = 0;
    player.zones.hand.push(cid);
    drawn += 1;
  }
  return drawn;
}

function resetMovedCard(card: LorcanaCardInstance): void {
  card.exerted = false;
  card.drying = false;
  card.damageMarked = 0;
  card.locationId = null;
  card.tempStrengthBonus = 0;
}

/**
 * Milo Thatch counts cards put into your discard during your turn.
 * Only the active player's own discard pile counts.
 */
function noteCardToDiscard(state: LorcanaGameState, card: LorcanaCardInstance): void {
  if (state.activePlayerId !== card.ownerId) return;
  const owner = state.players[card.ownerId];
  if (owner) owner.cardsToDiscardThisTurn = (owner.cardsToDiscardThisTurn ?? 0) + 1;
}

function discardFromHand(
  state: LorcanaGameState,
  card: LorcanaCardInstance,
  now: number,
  reason: string,
): void {
  const owner = state.players[card.ownerId];
  if (!owner || card.zone !== 'hand') return;
  owner.zones.hand = owner.zones.hand.filter((id) => id !== card.instanceId);
  card.zone = 'discard';
  resetMovedCard(card);
  owner.zones.discard.push(card.instanceId);
  noteCardToDiscard(state, card);
  const def = state.definitions[card.definitionId];
  pushLog(
    state,
    `${owner.name} descartou ${def?.fullName ?? 'uma carta'} (${reason}).`,
    'action',
    now,
    owner.playerId,
  );
}

function setPendingChoice(state: LorcanaGameState, choice: LorcanaPendingChoice): boolean {
  if (state.pendingChoice || state.pendingLookTop) return false;
  state.pendingChoice = choice;
  return true;
}

function detachCharactersFromLocation(state: LorcanaGameState, locationId: string): void {
  for (const c of Object.values(state.cards)) {
    if (c.locationId === locationId) {
      c.locationId = null;
    }
  }
}

function banishCard(state: LorcanaGameState, card: LorcanaCardInstance, now: number): void {
  const owner = state.players[card.ownerId];
  if (!owner || card.zone === 'discard') return;
  const wasInPlay = card.zone === 'play';
  const def = state.definitions[card.definitionId];
  const stacked = card.stackedUnderIds ? [...card.stackedUnderIds] : [];

  owner.zones[card.zone] = owner.zones[card.zone].filter((id) => id !== card.instanceId);
  card.zone = 'discard';
  noteCardToDiscard(state, card);
  card.stackedUnderIds = undefined;
  resetMovedCard(card);
  owner.zones.discard.push(card.instanceId);

  for (const underId of stacked) {
    const underCard = state.cards[underId];
    if (!underCard) continue;
    underCard.zone = 'discard';
    noteCardToDiscard(state, underCard);
    underCard.stackedUnderIds = undefined;
    resetMovedCard(underCard);
    owner.zones.discard.push(underId);
  }

  if (def?.type === 'Location') {
    detachCharactersFromLocation(state, card.instanceId);
  }

  pushLog(
    state,
    `${def?.fullName ?? 'Carta'} foi banida para o Discard de ${owner.name}.`,
    'combat',
    now,
    owner.playerId,
  );

  // Trigger mapped on_banish effects only when banished from play
  if (wasInPlay && def) {
    executeEffectList(
      state,
      owner.playerId,
      def,
      getCardStructuredEffects(def, 'on_banish'),
      undefined,
      now,
    );
  }
}

function returnCardToHand(state: LorcanaGameState, card: LorcanaCardInstance, now: number): void {
  const owner = state.players[card.ownerId];
  if (!owner || card.zone !== 'play') return;
  const def = state.definitions[card.definitionId];
  const stacked = card.stackedUnderIds ? [...card.stackedUnderIds] : [];

  owner.zones.play = owner.zones.play.filter((id) => id !== card.instanceId);
  card.zone = 'hand';
  card.stackedUnderIds = undefined;
  resetMovedCard(card);
  owner.zones.hand.push(card.instanceId);

  for (const underId of stacked) {
    const underCard = state.cards[underId];
    if (!underCard) continue;
    underCard.zone = 'hand';
    underCard.stackedUnderIds = undefined;
    resetMovedCard(underCard);
    owner.zones.hand.push(underId);
  }

  if (def?.type === 'Location') {
    detachCharactersFromLocation(state, card.instanceId);
  }

  pushLog(
    state,
    `${def?.fullName ?? 'Carta'} voltou para a mão de ${owner.name}.`,
    'action',
    now,
    owner.playerId,
    true,
  );
}

function playCharacterFree(
  state: LorcanaGameState,
  actorId: string,
  card: LorcanaCardInstance,
  fromZone: 'discard' | 'hand',
  now: number,
): void {
  const player = state.players[actorId];
  const def = state.definitions[card.definitionId];
  if (!player || !def) return;
  player.zones[fromZone] = player.zones[fromZone].filter((id) => id !== card.instanceId);
  card.zone = 'play';
  card.exerted = false;
  card.damageMarked = 0;
  card.tempStrengthBonus = 0;
  card.locationId = null;
  card.drying = true;
  player.zones.play.push(card.instanceId);
  pushLog(
    state,
    `${player.name} jogou ${def.fullName} de graça (tinta secando).`,
    'action',
    now,
    actorId,
    true,
  );
  executeEffectList(
    state,
    actorId,
    def,
    getCardStructuredEffects(def, 'on_play'),
    undefined,
    now,
    card.instanceId,
  );
  player.charactersPlayedThisTurn = (player.charactersPlayedThisTurn ?? 0) + 1;
}

function executeEffectList(
  state: LorcanaGameState,
  actorId: string,
  sourceDef: LorcanaCardDefinition,
  effects: LorcanaStructuredEffect[],
  targetInstanceId: string | undefined,
  now: number,
  sourceInstanceId?: string,
): { ok: boolean; error?: string } {
  const player = state.players[actorId];
  if (!player || effects.length === 0) return { ok: true };

  // Validate explicit target up front against Ward & target restrictions.
  // Only the first targeted effect that will actually run (condition met)
  // consumes the chosen target.
  const runnable = effects.filter((e) =>
    lorcanaEffectConditionMet(state, actorId, sourceInstanceId, e),
  );
  if (targetInstanceId) {
    const firstTargeted = runnable.find((e) => getEffectTargetKind(e.action) !== 'none');
    if (firstTargeted) {
      const targetKind = getEffectTargetKind(firstTargeted.action);
      const targetCard = state.cards[targetInstanceId];
      if (!targetCard) {
        return { ok: false, error: 'Alvo não encontrado.' };
      }
      const check = canTargetWithEffect(
        state,
        actorId,
        targetCard,
        targetKind,
        firstTargeted.action,
      );
      if (!check.ok) {
        return { ok: false, error: check.reason };
      }
    }
  }

  let targetConsumed = false;
  for (const effect of runnable) {
    const act = effect.action;
    const targetKind = getEffectTargetKind(act);

    const resolveTarget = (): LorcanaCardInstance | undefined => {
      if (targetKind === 'none') return undefined;
      if (!targetConsumed && targetInstanceId) {
        const cand = state.cards[targetInstanceId];
        if (cand && canTargetWithEffect(state, actorId, cand, targetKind, act).ok) {
          targetConsumed = true;
          return cand;
        }
      }
      // "May" effects with no chosen target were declined: never auto-target.
      if (effect.optional) return undefined;
      const legalIds = getLegalEffectTargets(state, actorId, targetKind, act);
      return legalIds.length > 0 ? state.cards[legalIds[0]] : undefined;
    };

    switch (act.type) {
      case 'draw': {
        // Everyone Knows Juanita: draw 3 instead with 10+ in discard
        // (the song itself does not count).
        let count = act.count;
        if (sourceDef.fullName === 'Everyone Knows Juanita') {
          const discardCount = player.zones.discard.filter(
            (cid) => cid !== sourceInstanceId,
          ).length;
          if (discardCount >= 10) count = 3;
        }
        // Elsa - Exploring the Unknown: optional draw is automatic,
        // but never deck yourself out for it.
        if (
          sourceDef.fullName === 'Elsa - Exploring the Unknown' &&
          player.zones.deck.length <= 1
        ) {
          break;
        }
        const drawn = drawCards(state, actorId, count, now);
        pushLog(
          state,
          `${sourceDef.fullName}: ${player.name} comprou ${drawn} carta(s).`,
          'action',
          now,
          actorId,
        );
        break;
      }
      case 'gain_lore': {
        player.lore += act.amount;
        pushLog(
          state,
          `${sourceDef.fullName}: ${player.name} ganhou +${act.amount} Lore (${player.lore}/${LORCANA_WIN_LORE}).`,
          'lore',
          now,
          actorId,
          true,
        );
        checkLorcanaVictory(state, now);
        break;
      }
      case 'lose_lore': {
        const opps = getLivingLorcanaOpponents(state, actorId);
        let totalLost = 0;
        for (const opp of opps) {
          const loss = Math.min(opp.lore, act.amount);
          opp.lore -= loss;
          totalLost += loss;
        }
        pushLog(
          state,
          `${sourceDef.fullName}: oponente(s) perderam ${totalLost} Lore.`,
          'lore',
          now,
          actorId,
          totalLost > 0,
        );
        break;
      }
      case 'deal_damage': {
        const target = resolveTarget();
        if (!target) break;
        const tDef = state.definitions[target.definitionId];
        if (!tDef) break;
        const rawAmount =
          act.dynamicAmount === 'characters_in_play'
            ? player.zones.play.filter((cid) => {
                const c = state.cards[cid];
                return c && state.definitions[c.definitionId]?.type === 'Character';
              }).length
            : act.amount;
        const finalDmg = act.ignoreResist
          ? rawAmount
          : applyResistToCard(state, target, rawAmount);
        target.damageMarked += finalDmg;
        pushLog(
          state,
          `${sourceDef.fullName} causou ${finalDmg} de dano em ${tDef.fullName}.`,
          'combat',
          now,
          actorId,
          true,
        );
        if (target.damageMarked >= (tDef.willpower ?? 1)) {
          banishCard(state, target, now);
        }
        break;
      }
      case 'heal_damage': {
        const target = resolveTarget();
        if (!target || target.damageMarked <= 0) break;
        const healed = Math.min(target.damageMarked, act.amount);
        target.damageMarked -= healed;
        pushLog(
          state,
          `${sourceDef.fullName} curou ${healed} de dano em ${state.definitions[target.definitionId]?.fullName ?? 'aliado'}.`,
          'action',
          now,
          actorId,
        );
        break;
      }
      case 'banish_character': {
        const target = resolveTarget();
        if (!target) break;
        pushLog(
          state,
          `${sourceDef.fullName} baniu ${state.definitions[target.definitionId]?.fullName ?? 'Character'}.`,
          'combat',
          now,
          actorId,
          true,
        );
        banishCard(state, target, now);
        break;
      }
      case 'return_to_hand': {
        const target = resolveTarget();
        if (!target) break;
        returnCardToHand(state, target, now);
        break;
      }
      case 'ramp_ink': {
        const topId = player.zones.deck.pop();
        if (!topId) {
          pushLog(
            state,
            `${sourceDef.fullName}: deck vazio, nenhuma carta adicionada ao Inkwell.`,
            'info',
            now,
            actorId,
          );
          break;
        }
        const topCard = state.cards[topId];
        if (topCard) {
          topCard.zone = 'inkwell';
          topCard.exerted = true;
          topCard.drying = false;
          topCard.damageMarked = 0;
          player.zones.inkwell.push(topId);
          pushLog(
            state,
            `${sourceDef.fullName}: ${player.name} colocou o topo do deck no Inkwell (exerted).`,
            'action',
            now,
            actorId,
          );
        }
        break;
      }
      case 'power_boost': {
        const target = resolveTarget();
        if (!target) break;
        target.tempStrengthBonus = (target.tempStrengthBonus ?? 0) + act.amount;
        pushLog(
          state,
          `${sourceDef.fullName}: ${state.definitions[target.definitionId]?.fullName ?? 'aliado'} recebeu +${act.amount} de Força até o fim do turno.`,
          'action',
          now,
          actorId,
        );
        break;
      }
      case 'look_top': {
        const cardIds: string[] = [];
        for (let i = 0; i < act.count; i++) {
          const cid = player.zones.deck.pop();
          if (!cid) break;
          cardIds.push(cid);
        }
        if (cardIds.length > 0) {
          state.pendingLookTop = {
            playerId: actorId,
            sourceCardName: sourceDef.fullName,
            cardIds,
            count: cardIds.length,
            allowHand: (act.keepTo ?? 'hand') === 'hand',
            keepType: act.keepType,
            keepTypes: act.keepTypes,
            keepClassifications: act.keepClassifications,
            allowTop: act.keepTo === 'top',
          };
          pushLog(
            state,
            `${player.name} está olhando ${cardIds.length} carta(s) do topo (${sourceDef.fullName}).`,
            'info',
            now,
            actorId,
          );
        }
        break;
      }
      case 'damage_each_opposing': {
        const hit: LorcanaCardInstance[] = [];
        for (const opp of getLivingLorcanaOpponents(state, actorId)) {
          for (const cid of [...opp.zones.play]) {
            const c = state.cards[cid];
            const d = c ? state.definitions[c.definitionId] : undefined;
            if (!c || !d || d.type !== 'Character') continue;
            if (act.damagedOnly && c.damageMarked <= 0) continue;
            const finalDmg = act.putCounter
              ? act.amount
              : applyResistToCard(state, c, act.amount);
            c.damageMarked += finalDmg;
            hit.push(c);
          }
        }
        pushLog(
          state,
          `${sourceDef.fullName}: ${act.amount} de dano em ${hit.length} Character(s) oponente(s).`,
          'combat',
          now,
          actorId,
          hit.length > 0,
        );
        for (const c of hit) {
          const d = state.definitions[c.definitionId];
          if (c.zone === 'play' && c.damageMarked >= (d?.willpower ?? 1)) {
            banishCard(state, c, now);
          }
        }
        break;
      }
      case 'banish_all_opposing_damaged': {
        const victims: LorcanaCardInstance[] = [];
        for (const opp of getLivingLorcanaOpponents(state, actorId)) {
          for (const cid of [...opp.zones.play]) {
            const c = state.cards[cid];
            const d = c ? state.definitions[c.definitionId] : undefined;
            if (c && d && d.type === 'Character' && c.damageMarked > 0) {
              victims.push(c);
            }
          }
        }
        pushLog(
          state,
          `${sourceDef.fullName} baniu ${victims.length} Character(s) oponente(s) com dano.`,
          'combat',
          now,
          actorId,
          victims.length > 0,
        );
        for (const c of victims) {
          if (c.zone === 'play') banishCard(state, c, now);
        }
        break;
      }
      case 'exert_all_opposing': {
        let count = 0;
        for (const opp of getLivingLorcanaOpponents(state, actorId)) {
          for (const cid of opp.zones.play) {
            const c = state.cards[cid];
            const d = c ? state.definitions[c.definitionId] : undefined;
            if (c && d && d.type === 'Character' && !c.exerted) {
              c.exerted = true;
              count += 1;
            }
          }
        }
        pushLog(
          state,
          `${sourceDef.fullName} exerceu ${count} Character(s) oponente(s).`,
          'action',
          now,
          actorId,
          true,
        );
        break;
      }
      case 'draw_until_hand_size': {
        for (const p of Object.values(state.players)) {
          if (p.eliminated) continue;
          const missing = act.handSize - p.zones.hand.length;
          if (missing > 0) {
            const drawn = drawCards(state, p.playerId, missing, now);
            pushLog(
              state,
              `${sourceDef.fullName}: ${p.name} comprou ${drawn} carta(s) (até ${act.handSize} na mão).`,
              'action',
              now,
              actorId,
            );
          }
        }
        break;
      }
      case 'exert_character': {
        const target = resolveTarget();
        if (!target) break;
        target.exerted = true;
        pushLog(
          state,
          `${sourceDef.fullName} exerceu ${state.definitions[target.definitionId]?.fullName ?? 'Character'}.`,
          'action',
          now,
          actorId,
          true,
        );
        break;
      }
      case 'cost_reduction_next_character': {
        player.costReductionNextCharacter =
          (player.costReductionNextCharacter ?? 0) + act.amount;
        pushLog(
          state,
          `${sourceDef.fullName}: próximo Character de ${player.name} custa ${act.amount} Ink a menos neste turno.`,
          'action',
          now,
          actorId,
        );
        break;
      }
      case 'draw_then_discard': {
        const drawn = drawCards(state, actorId, act.draw, now);
        pushLog(
          state,
          `${sourceDef.fullName}: ${player.name} comprou ${drawn} carta(s).`,
          'action',
          now,
          actorId,
        );
        const discardCount = Math.min(act.discard, player.zones.hand.length);
        if (discardCount > 0) {
          setPendingChoice(state, {
            playerId: actorId,
            sourceCardName: sourceDef.fullName,
            kind: 'discard_from_hand',
            prompt: `Escolha ${discardCount} carta(s) para descartar (${sourceDef.fullName}).`,
            cardIds: [...player.zones.hand],
            min: discardCount,
            max: discardCount,
          });
        }
        break;
      }
      case 'return_from_discard': {
        const eligible = player.zones.discard.filter((cid) => {
          if (cid === sourceInstanceId) return false;
          const c = state.cards[cid];
          const d = c ? state.definitions[c.definitionId] : undefined;
          if (!c || !d) return false;
          if (act.maxCost !== undefined && d.cost > act.maxCost) return false;
          if (act.filter === 'character') return d.type === 'Character';
          if (act.filter === 'song') return d.type === 'Song';
          return d.type === 'Character' && d.classifications.includes('Detective');
        });
        if (eligible.length === 0) {
          pushLog(
            state,
            `${sourceDef.fullName}: nenhuma carta elegível no descarte.`,
            'info',
            now,
            actorId,
          );
          break;
        }
        if (act.payInk && getReadyInkCount(state, actorId) < act.payInk) {
          pushLog(
            state,
            `${sourceDef.fullName}: Ink insuficiente para pagar ${act.payInk}.`,
            'info',
            now,
            actorId,
          );
          break;
        }
        setPendingChoice(state, {
          playerId: actorId,
          sourceCardName: sourceDef.fullName,
          kind: act.playFree
            ? act.filter === 'song'
              ? 'play_song_from_discard'
              : 'play_from_discard'
            : 'return_from_discard',
          prompt: act.playFree
            ? `Escolha a carta para jogar de graça (${sourceDef.fullName}) ou recuse.`
            : `Escolha a carta para voltar à mão (${sourceDef.fullName}) ou recuse.`,
          cardIds: eligible,
          min: 0,
          max: 1,
          payInk: act.payInk,
          bottomAfter: act.bottomAfter,
        });
        break;
      }
      case 'opponent_discard': {
        const opp = getLivingLorcanaOpponents(state, actorId)[0];
        if (!opp) break;
        const eligible = opp.zones.hand.filter((cid) => {
          const c = state.cards[cid];
          const d = c ? state.definitions[c.definitionId] : undefined;
          if (!c || !d) return false;
          if (act.filter === 'non_character') return d.type !== 'Character';
          if (act.filter === 'song') return d.type === 'Song';
          return d.type === 'Action' || d.type === 'Song';
        });
        if (eligible.length === 0) {
          pushLog(
            state,
            `${sourceDef.fullName}: ${opp.name} não tem carta elegível para descartar.`,
            'info',
            now,
            actorId,
          );
          break;
        }
        if (act.chooser === 'opponent') {
          // Mowgli: their choice — automatic lowest-cost discard.
          const sorted = [...eligible].sort(
            (a, b) =>
              (state.definitions[state.cards[a].definitionId]?.cost ?? 0) -
              (state.definitions[state.cards[b].definitionId]?.cost ?? 0),
          );
          const victim = state.cards[sorted[0]];
          if (victim) discardFromHand(state, victim, now, sourceDef.fullName);
          break;
        }
        setPendingChoice(state, {
          playerId: actorId,
          sourceCardName: sourceDef.fullName,
          kind: 'opponent_discard',
          prompt: `${opp.name} revelou a mão: escolha 1 carta para ele descartar (${sourceDef.fullName}).`,
          cardIds: eligible,
          min: 1,
          max: 1,
        });
        break;
      }
      case 'grant_challenger_resist': {
        const target = resolveTarget();
        if (!target) break;
        target.tempChallengerBonus = (target.tempChallengerBonus ?? 0) + act.amount;
        target.tempResistBonus = (target.tempResistBonus ?? 0) + act.amount;
        pushLog(
          state,
          `${sourceDef.fullName}: ${state.definitions[target.definitionId]?.fullName ?? 'Character'} ganhou Challenger +${act.amount} e Resist +${act.amount} até o próximo turno.`,
          'action',
          now,
          actorId,
        );
        break;
      }
      case 'grant_rush_evasive': {
        const target = resolveTarget();
        if (!target) break;
        target.tempKeywords = Array.from(
          new Set([...(target.tempKeywords ?? []), 'rush' as const, 'evasive' as const]),
        );
        pushLog(
          state,
          `${sourceDef.fullName}: ${state.definitions[target.definitionId]?.fullName ?? 'Character'} ganhou Rush e Evasive até o próximo turno.`,
          'action',
          now,
          actorId,
        );
        break;
      }
      case 'lore_boost_choice': {
        const chars = player.zones.play.filter((cid) => {
          const c = state.cards[cid];
          return c && state.definitions[c.definitionId]?.type === 'Character';
        });
        if (chars.length === 0) break;
        setPendingChoice(state, {
          playerId: actorId,
          sourceCardName: sourceDef.fullName,
          kind: 'lore_boost_targets',
          prompt: `Escolha até ${act.maxTargets} Character(s) para +${act.amount} Lore neste turno (${sourceDef.fullName}).`,
          cardIds: chars,
          min: 0,
          max: act.maxTargets,
        });
        break;
      }
      case 'hand_to_bottom_draw': {
        if (player.zones.hand.length === 0) break;
        setPendingChoice(state, {
          playerId: actorId,
          sourceCardName: sourceDef.fullName,
          kind: 'hand_to_bottom',
          prompt: `Escolha cartas da mão para o fundo do deck e compre esse número +1 (${sourceDef.fullName}), ou recuse.`,
          cardIds: [...player.zones.hand],
          min: 0,
          max: player.zones.hand.length,
        });
        break;
      }
      case 'discard_song_draw': {
        const songs = player.zones.hand.filter((cid) => {
          const c = state.cards[cid];
          return c && state.definitions[c.definitionId]?.type === 'Song';
        });
        if (songs.length === 0) break;
        setPendingChoice(state, {
          playerId: actorId,
          sourceCardName: sourceDef.fullName,
          kind: 'discard_song',
          prompt: `Descarte uma Song para comprar ${act.count} (${sourceDef.fullName}), ou recuse.`,
          cardIds: songs,
          min: 0,
          max: 1,
        });
        break;
      }
      case 'discard_then_bounce': {
        const targets = getLegalEffectTargets(state, actorId, 'any_character');
        if (player.zones.hand.length === 0 || targets.length === 0) break;
        setPendingChoice(state, {
          playerId: actorId,
          sourceCardName: sourceDef.fullName,
          kind: 'discard_for_bounce',
          prompt: `Descarte 1 carta para devolver um Character à mão (${sourceDef.fullName}), ou recuse.`,
          cardIds: [...player.zones.hand],
          min: 0,
          max: 1,
        });
        break;
      }
      case 'move_damage_from_self': {
        const target = resolveTarget();
        const source = sourceInstanceId ? state.cards[sourceInstanceId] : undefined;
        if (!target || !source || source.damageMarked <= 0) break;
        const moved = Math.min(act.amount, source.damageMarked);
        source.damageMarked -= moved;
        target.damageMarked += moved;
        const tDef = state.definitions[target.definitionId];
        pushLog(
          state,
          `${sourceDef.fullName} moveu ${moved} de dano para ${tDef?.fullName ?? 'Character'}.`,
          'combat',
          now,
          actorId,
          true,
        );
        if (target.damageMarked >= (tDef?.willpower ?? 1)) {
          banishCard(state, target, now);
        }
        break;
      }
      case 'banish_item': {
        const target = resolveTarget();
        if (!target) break;
        if (act.payInk) {
          if (getReadyInkCount(state, actorId) < act.payInk) {
            pushLog(
              state,
              `${sourceDef.fullName}: Ink insuficiente para pagar ${act.payInk}.`,
              'info',
              now,
              actorId,
            );
            break;
          }
          payInk(state, actorId, act.payInk);
        }
        pushLog(
          state,
          `${sourceDef.fullName} baniu o Item ${state.definitions[target.definitionId]?.fullName ?? ''}.`,
          'combat',
          now,
          actorId,
          true,
        );
        banishCard(state, target, now);
        break;
      }
      case 'item_to_inkwell': {
        const target = resolveTarget();
        if (!target) break;
        const owner = state.players[target.ownerId];
        if (!owner) break;
        owner.zones.play = owner.zones.play.filter((id) => id !== target.instanceId);
        target.zone = 'inkwell';
        target.exerted = true;
        target.drying = false;
        target.damageMarked = 0;
        target.locationId = null;
        owner.zones.inkwell.push(target.instanceId);
        pushLog(
          state,
          `${sourceDef.fullName}: ${state.definitions[target.definitionId]?.fullName ?? 'Item'} foi pro Inkwell de ${owner.name} (exerted).`,
          'action',
          now,
          actorId,
          true,
        );
        break;
      }
      case 'boost': {
        const source = sourceInstanceId ? state.cards[sourceInstanceId] : undefined;
        const topId = player.zones.deck.pop();
        if (!source || !topId) break;
        const topCard = state.cards[topId];
        if (!topCard) break;
        topCard.zone = 'play';
        topCard.locationId = null;
        source.stackedUnderIds = [...(source.stackedUnderIds ?? []), topId];
        pushLog(
          state,
          `${sourceDef.fullName}: Boost — carta do topo virada embaixo dele (${source.stackedUnderIds.length} embaixo).`,
          'action',
          now,
          actorId,
        );
        // IT'S LOADS OF FUN: move up to 2 damage, automatic targets
        // (documented in LORCANA_INERT_EFFECTS).
        const damagedAlly = player.zones.play
          .map((cid) => state.cards[cid])
          .filter(
            (c) =>
              c &&
              c.damageMarked > 0 &&
              state.definitions[c.definitionId]?.type === 'Character',
          )
          .sort((a, b) => b.damageMarked - a.damageMarked)[0];
        const oppTargets = getLegalEffectTargets(state, actorId, 'opponent_character')
          .map((cid) => state.cards[cid])
          .filter(Boolean)
          .sort((a, b) => {
            const dA = state.definitions[a.definitionId];
            const dB = state.definitions[b.definitionId];
            const killA = a.damageMarked + 2 >= (dA?.willpower ?? 1) ? 10 : 0;
            const killB = b.damageMarked + 2 >= (dB?.willpower ?? 1) ? 10 : 0;
            return killB + (dB?.lore ?? 0) - (killA + (dA?.lore ?? 0));
          });
        if (damagedAlly && oppTargets.length > 0) {
          const moved = Math.min(2, damagedAlly.damageMarked);
          damagedAlly.damageMarked -= moved;
          oppTargets[0].damageMarked += moved;
          const tDef = state.definitions[oppTargets[0].definitionId];
          pushLog(
            state,
            `${sourceDef.fullName} moveu ${moved} de dano para ${tDef?.fullName ?? 'Character'}.`,
            'combat',
            now,
            actorId,
            true,
          );
          if (oppTargets[0].damageMarked >= (tDef?.willpower ?? 1)) {
            banishCard(state, oppTargets[0], now);
          }
        }
        break;
      }
      case 'retro_evolution': {
        const target = resolveTarget();
        if (!target) break;
        const tDef = state.definitions[target.definitionId];
        const maxCost = (tDef?.cost ?? 0) + 2;
        const eligible = player.zones.hand.filter((cid) => {
          const c = state.cards[cid];
          const d = c ? state.definitions[c.definitionId] : undefined;
          return Boolean(d && d.type === 'Character' && d.cost <= maxCost);
        });
        if (eligible.length === 0) break;
        pushLog(
          state,
          `${sourceDef.fullName}: ${tDef?.fullName ?? 'Character'} banido para evoluir (custo até ${maxCost}).`,
          'combat',
          now,
          actorId,
          true,
        );
        banishCard(state, target, now);
        setPendingChoice(state, {
          playerId: actorId,
          sourceCardName: sourceDef.fullName,
          kind: 'play_from_hand',
          prompt: `Escolha um Character de custo até ${maxCost} para jogar de graça (${sourceDef.fullName}).`,
          cardIds: eligible,
          min: 1,
          max: 1,
          maxCost,
        });
        break;
      }
      case 'touch_the_sky': {
        const target = resolveTarget();
        if (!target) break;
        const locations = player.zones.play
          .map((cid) => state.cards[cid])
          .filter(
            (c) => c && state.definitions[c.definitionId]?.type === 'Location',
          )
          .sort((a, b) => {
            const merlinA =
              state.definitions[a.definitionId]?.fullName ===
                "Merlin's Shop and Smithy - Magical Market" &&
              !a.usedOncePerTurn?.includes('merlins-shop-move')
                ? 10
                : 0;
            const merlinB =
              state.definitions[b.definitionId]?.fullName ===
                "Merlin's Shop and Smithy - Magical Market" &&
              !b.usedOncePerTurn?.includes('merlins-shop-move')
                ? 10
                : 0;
            return merlinB + getLocationLore(state, b) - (merlinA + getLocationLore(state, a));
          });
        if (locations.length === 0) break;
        const loc = locations[0];
        const locDef = state.definitions[loc.definitionId];
        target.locationId = loc.instanceId;
        pushLog(
          state,
          `${sourceDef.fullName}: ${state.definitions[target.definitionId]?.fullName ?? 'Character'} moveu para ${locDef?.fullName ?? 'Location'} de graça.`,
          'action',
          now,
          actorId,
        );
        triggerMerlinsShop(state, actorId, loc, now);
        const lore = getLocationLore(state, loc);
        if (lore > 0) {
          const drawn = drawCards(state, actorId, lore, now);
          pushLog(
            state,
            `${sourceDef.fullName}: ${player.name} comprou ${drawn} carta(s) (lore da Location).`,
            'action',
            now,
            actorId,
          );
        }
        break;
      }
      case 'hades_choice': {
        const target = resolveTarget();
        if (!target) break;
        const tDef = state.definitions[target.definitionId];
        const owner = state.players[target.ownerId];
        // Opponent's choice is automatic (documented inert/partial):
        // valuable characters go to the bottom instead of giving cards.
        if (owner && ((tDef?.cost ?? 0) >= 4 || (tDef?.lore ?? 0) >= 2)) {
          const stacked = target.stackedUnderIds ? [...target.stackedUnderIds] : [];
          owner.zones.play = owner.zones.play.filter((id) => id !== target.instanceId);
          target.zone = 'deck';
          target.stackedUnderIds = undefined;
          resetMovedCard(target);
          owner.zones.deck.unshift(target.instanceId);
          for (const underId of stacked) {
            const under = state.cards[underId];
            if (!under) continue;
            under.zone = 'deck';
            under.stackedUnderIds = undefined;
            resetMovedCard(under);
            owner.zones.deck.unshift(underId);
          }
          if (tDef?.type === 'Location') detachCharactersFromLocation(state, target.instanceId);
          pushLog(
            state,
            `${sourceDef.fullName}: ${owner.name} colocou ${tDef?.fullName ?? 'Character'} no fundo do deck em vez de deixar comprar.`,
            'action',
            now,
            actorId,
            true,
          );
        } else {
          const drawn = drawCards(state, actorId, 2, now);
          pushLog(
            state,
            `${sourceDef.fullName}: ${player.name} comprou ${drawn} carta(s).`,
            'action',
            now,
            actorId,
          );
        }
        break;
      }
      case 'discard_to_bottom': {
        const opp = getLivingLorcanaOpponents(state, actorId)[0];
        if (!opp || opp.zones.discard.length === 0) break;
        const sorted = [...opp.zones.discard].sort(
          (a, b) =>
            (state.definitions[state.cards[b].definitionId]?.cost ?? 0) -
            (state.definitions[state.cards[a].definitionId]?.cost ?? 0),
        );
        const chosen = sorted.slice(0, act.count);
        for (const cid of chosen) {
          const c = state.cards[cid];
          if (!c) continue;
          opp.zones.discard = opp.zones.discard.filter((id) => id !== cid);
          c.zone = 'deck';
          resetMovedCard(c);
          opp.zones.deck.unshift(cid);
        }
        pushLog(
          state,
          `${sourceDef.fullName}: ${chosen.length} carta(s) do descarte de ${opp.name} foram pro fundo do deck.`,
          'action',
          now,
          actorId,
        );
        break;
      }
    }
    if (state.winnerId) break;
  }

  return { ok: true };
}

function triggerMerlinsShop(
  state: LorcanaGameState,
  actorId: string,
  location: LorcanaCardInstance,
  now: number,
): void {
  const def = state.definitions[location.definitionId];
  if (def?.fullName !== "Merlin's Shop and Smithy - Magical Market") return;
  if (location.usedOncePerTurn?.includes('merlins-shop-move')) return;
  location.usedOncePerTurn = [...(location.usedOncePerTurn ?? []), 'merlins-shop-move'];
  const player = state.players[actorId];
  if (!player) return;
  const drawn = drawCards(state, actorId, 1, now);
  player.lore += 1;
  pushLog(
    state,
    `${def.fullName}: ${player.name} comprou ${drawn} carta e ganhou +1 Lore (${player.lore}/${LORCANA_WIN_LORE}).`,
    'lore',
    now,
    actorId,
    true,
  );
  checkLorcanaVictory(state, now);
}

function resolveStructuredEffects(
  state: LorcanaGameState,
  actorId: string,
  sourceDef: LorcanaCardDefinition,
  trigger: LorcanaEffectTrigger,
  targetInstanceId: string | undefined,
  now: number,
  sourceInstanceId?: string,
): { ok: boolean; error?: string } {
  const effects = getCardStructuredEffects(sourceDef, trigger);
  return executeEffectList(
    state,
    actorId,
    sourceDef,
    effects,
    targetInstanceId,
    now,
    sourceInstanceId,
  );
}

function performReadyStep(state: LorcanaGameState, playerId: string): void {
  const player = state.players[playerId];
  if (!player) return;
  // Angela - Night Warrior: your Gargoyles lose Stone by Day.
  const eternalNight = player.zones.play.some((cid) => {
    const c = state.cards[cid];
    return (
      c && state.definitions[c.definitionId]?.fullName === 'Angela - Night Warrior'
    );
  });
  for (const cid of player.zones.play) {
    const card = state.cards[cid];
    if (!card) continue;
    const def = state.definitions[card.definitionId];
    card.drying = false;
    card.usedOncePerTurn = undefined;
    card.tempResistBonus = 0;
    card.tempChallengerBonus = 0;
    card.tempKeywords = undefined;
    // Stone by Day: Gargoyles can't ready with 3+ cards in hand.
    const stoneByDay =
      !eternalNight &&
      def?.classifications.includes('Gargoyle') &&
      (def.fullName === 'Demona - Imperious Spellcaster' ||
        def.fullName === 'Demona - Scourge of the Wyvern Clan' ||
        def.fullName === 'Goliath - Transformed Warrior') &&
      player.zones.hand.length >= 3;
    if (!stoneByDay) {
      card.exerted = false;
    }
  }
  for (const cid of player.zones.inkwell) {
    const card = state.cards[cid];
    if (!card) continue;
    card.exerted = false;
  }
  player.inkedThisTurn = false;
  player.charactersPlayedThisTurn = 0;
  player.songsPlayedThisTurn = 0;
  player.cardsToDiscardThisTurn = 0;
  player.costReductionNextCharacter = 0;
  player.willowDiscountUsedThisTurn = false;
  player.endTriggersDoneThisTurn = false;
}

function performSetStep(state: LorcanaGameState, playerId: string, now: number): void {
  const player = state.players[playerId];
  if (!player) return;
  let gained = 0;
  for (const cid of player.zones.play) {
    const card = state.cards[cid];
    const def = card ? state.definitions[card.definitionId] : undefined;
    if (!card || !def || def.type !== 'Location') continue;
    gained += getLocationLore(state, card);
  }
  if (gained > 0) {
    player.lore += gained;
    pushLog(
      state,
      `${player.name} ganhou +${gained} Lore passivo de Locations (${player.lore}/${LORCANA_WIN_LORE}).`,
      'lore',
      now,
      playerId,
      true,
    );
    checkLorcanaVictory(state, now);
  }
}

function performDrawStep(state: LorcanaGameState, playerId: string, now: number): void {
  const player = state.players[playerId];
  if (!player) return;
  // Rule: First player skips draw on Turn 1
  if (state.turnNumber === 1 && playerId === state.turnOrder[0]) {
    pushLog(
      state,
      `${player.name} pula a compra no Turno 1 (regra do 1º jogador).`,
      'info',
      now,
      playerId,
    );
    return;
  }
  const drawn = drawCards(state, playerId, 1, now);
  if (drawn > 0) {
    pushLog(state, `${player.name} comprou ${drawn} carta.`, 'action', now, playerId);
  }
}

function clearTempStrengthBonuses(state: LorcanaGameState): void {
  for (const card of Object.values(state.cards)) {
    if (card.tempStrengthBonus) {
      card.tempStrengthBonus = 0;
    }
  }
}

/**
 * End-of-turn triggers of the meta decks, by full name (Elinor, Aurora,
 * Nick Wilde - Toy Drive Officer, Milo Thatch). Runs once when the
 * active player leaves Main / passes the turn.
 */
function runEndOfTurnTriggers(
  state: LorcanaGameState,
  playerId: string,
  now: number,
): void {
  const player = state.players[playerId];
  if (!player || player.endTriggersDoneThisTurn || state.winnerId) return;
  player.endTriggersDoneThisTurn = true;

  for (const cid of [...player.zones.play]) {
    const card = state.cards[cid];
    const def = card ? state.definitions[card.definitionId] : undefined;
    if (!card || !def) continue;

    if (def.fullName === 'Elinor - Renowned Diplomat') {
      const exertedChars = player.zones.play.filter((id) => {
        const c = state.cards[id];
        return Boolean(
          c &&
            c.exerted &&
            state.definitions[c.definitionId]?.type === 'Character',
        );
      }).length;
      if (exertedChars >= 3) {
        // Chosen opposing character: automatic target (documented).
        const targets = getLegalEffectTargets(state, playerId, 'opponent_character')
          .map((id) => state.cards[id])
          .filter(Boolean)
          .sort((a, b) => {
            const dA = state.definitions[a.definitionId];
            const dB = state.definitions[b.definitionId];
            const killA =
              a.damageMarked + applyResistToCard(state, a, 1) >= (dA?.willpower ?? 1)
                ? 10
                : 0;
            const killB =
              b.damageMarked + applyResistToCard(state, b, 1) >= (dB?.willpower ?? 1)
                ? 10
                : 0;
            return killB + (dB?.lore ?? 0) - (killA + (dA?.lore ?? 0));
          });
        if (targets.length > 0) {
          const t = targets[0];
          const tDef = state.definitions[t.definitionId];
          t.damageMarked += applyResistToCard(state, t, 1);
          pushLog(
            state,
            `${def.fullName} causou 1 de dano em ${tDef?.fullName ?? 'Character'} no fim do turno.`,
            'combat',
            now,
            playerId,
            true,
          );
          if (t.damageMarked >= (tDef?.willpower ?? 1)) banishCard(state, t, now);
        }
        player.lore += 1;
        const drawn = drawCards(state, playerId, 1, now);
        pushLog(
          state,
          `${def.fullName}: ${player.name} ganhou +1 Lore (${player.lore}/${LORCANA_WIN_LORE}) e comprou ${drawn} carta no fim do turno.`,
          'lore',
          now,
          playerId,
          true,
        );
        checkLorcanaVictory(state, now);
        if (state.winnerId) return;
      }
    }

    if (
      def.fullName === 'Aurora - Delightful Musician' &&
      (player.songsPlayedThisTurn ?? 0) >= 1
    ) {
      player.lore += 1;
      pushLog(
        state,
        `${def.fullName}: ${player.name} ganhou +1 Lore no fim do turno (${player.lore}/${LORCANA_WIN_LORE}).`,
        'lore',
        now,
        playerId,
        true,
      );
      checkLorcanaVictory(state, now);
      if (state.winnerId) return;
    }

    if (
      def.fullName === 'Nick Wilde - Toy Drive Officer' &&
      (player.charactersPlayedThisTurn ?? 0) >= 2
    ) {
      const drawn = drawCards(state, playerId, 1, now);
      pushLog(
        state,
        `${def.fullName}: ${player.name} comprou ${drawn} carta no fim do turno (2+ Characters jogados).`,
        'action',
        now,
        playerId,
      );
    }

    if (
      def.fullName === 'Milo Thatch - Getting His Hands Dirty' &&
      (player.cardsToDiscardThisTurn ?? 0) >= 2
    ) {
      const drawn = drawCards(state, playerId, 1, now);
      pushLog(
        state,
        `${def.fullName}: ${player.name} comprou ${drawn} carta no fim do turno (2+ cartas no descarte).`,
        'action',
        now,
        playerId,
      );
    }
  }
}

function advanceTurn(state: LorcanaGameState, now: number): void {
  state.botActionsInPhase = 0;
  state.botActionsInTurn = 0;
  clearTempStrengthBonuses(state);
  for (const card of Object.values(state.cards)) {
    if (card.tempLoreBonus) card.tempLoreBonus = 0;
  }
  state.pendingChoice = null;
  if (state.pendingLookTop) {
    const owner = state.players[state.pendingLookTop.playerId];
    if (owner) {
      for (const cid of state.pendingLookTop.cardIds) {
        const c = state.cards[cid];
        if (c) c.zone = 'deck';
        owner.zones.deck.unshift(cid);
      }
    }
    state.pendingLookTop = null;
  }

  const total = state.turnOrder.length;
  if (total === 0) return;

  const curIdx = state.turnOrder.indexOf(state.activePlayerId);
  let nextIdx = curIdx;
  let found = false;
  for (let step = 1; step <= total; step++) {
    const candIdx = (curIdx + step) % total;
    const cand = state.players[state.turnOrder[candIdx]];
    if (cand && !cand.eliminated) {
      nextIdx = candIdx;
      found = true;
      break;
    }
  }
  if (!found) return;

  state.activePlayerId = state.turnOrder[nextIdx];
  state.turnNumber += 1;
  const active = state.players[state.activePlayerId];

  // Auto-run Ready -> Set -> Draw and land in Main
  performReadyStep(state, active.playerId);
  performSetStep(state, active.playerId, now);
  if (state.winnerId) {
    state.phase = 'end';
    return;
  }
  performDrawStep(state, active.playerId, now);
  state.phase = 'main';
  pushLog(
    state,
    `Turno ${state.turnNumber}: vez de ${active.name}.`,
    'system',
    now,
    active.playerId,
    true,
  );
}

export function createInitialLorcanaState(params: {
  seats: LobbySeat[];
  decksByPlayerId: Record<string, LorcanaSavedDeck>;
  mode?: 'multiplayer' | 'bots' | 'goldfish';
  now?: number;
  rng?: () => number;
}): LorcanaGameState {
  const now = params.now ?? Date.now();
  const rng = params.rng ?? Math.random;
  const hasBots = params.seats.some((s) => s.isBot);
  const mode =
    params.mode ?? (params.seats.length === 1 ? 'goldfish' : hasBots ? 'bots' : 'multiplayer');

  const state: LorcanaGameState = {
    mode,
    turnNumber: 1,
    turnOrder: params.seats.map((s) => s.playerId),
    activePlayerId: params.seats[0]?.playerId ?? '',
    phase: 'main',
    players: {},
    definitions: {},
    cards: {},
    botActionsInPhase: 0,
    botActionsInTurn: 0,
    log: [],
    lastToast: null,
    pendingLookTop: null,
    pendingChoice: null,
    undoStack: [],
    winnerId: null,
    nextInstanceSeq: 0,
  };

  for (const seat of params.seats) {
    const deck = params.decksByPlayerId[seat.playerId];
    if (!deck) {
      throw new Error(`Deck Lorcana ausente para "${seat.name}".`);
    }
    const validation = validateLorcanaSavedDeck(deck);
    if (!validation.valid) {
      const reasons = validation.issues
        .filter((i) => i.level === 'error')
        .map((i) => i.message)
        .join(' ');
      throw new Error(`Deck "${deck.name}" inválido para Lorcana: ${reasons}`);
    }

    for (const [defId, def] of Object.entries(deck.definitions)) {
      if (!state.definitions[defId]) {
        state.definitions[defId] = def;
      }
    }

    const player: LorcanaPlayerState = {
      playerId: seat.playerId,
      name: seat.name,
      isBot: seat.isBot,
      botArchetype: seat.botArchetype,
      deckName: deck.name,
      lore: 0,
      inkedThisTurn: false,
      charactersPlayedThisTurn: 0,
      songsPlayedThisTurn: 0,
      cardsToDiscardThisTurn: 0,
      costReductionNextCharacter: 0,
      willowDiscountUsedThisTurn: false,
      endTriggersDoneThisTurn: false,
      // Bots keep their opening hand; only humans go through mulligan.
      mulliganDone: seat.isBot,
      eliminated: false,
      zones: {
        deck: [],
        hand: [],
        inkwell: [],
        play: [],
        discard: [],
      },
    };

    const deckIds: string[] = [];
    for (const entry of deck.entries) {
      const def = deck.definitions[entry.definitionId];
      if (!def) continue;
      for (let i = 0; i < entry.quantity; i++) {
        const instanceId = nextId(state, 'lc');
        state.cards[instanceId] = {
          instanceId,
          definitionId: def.id,
          ownerId: seat.playerId,
          zone: 'deck',
          exerted: false,
          drying: false,
          damageMarked: 0,
          locationId: null,
          tempStrengthBonus: 0,
        };
        deckIds.push(instanceId);
      }
    }

    player.zones.deck = shuffleArray(deckIds, rng);
    state.players[seat.playerId] = player;
    drawCards(state, seat.playerId, LORCANA_OPENING_HAND, now);
  }

  const starter = state.players[state.activePlayerId]?.name ?? 'Jogador';
  pushLog(
    state,
    mode === 'goldfish'
      ? `Lorcana Solo (Goldfish) iniciado com ${starter}.`
      : `Partida Disney Lorcana iniciada! Turno 1: ${starter} (sem compra no T1).`,
    'system',
    now,
    undefined,
    true,
  );

  return state;
}

export function applyLorcanaAction(
  prevState: LorcanaGameState,
  actorId: string,
  action: LorcanaAction,
  now = Date.now(),
  rng: () => number = Math.random,
): GameActionResult<LorcanaGameState> {
  if (action.type === 'undo') {
    if (prevState.undoStack.length === 0) {
      return { ok: false, state: prevState, error: 'Nada para desfazer.' };
    }
    const nextStack = [...prevState.undoStack];
    const snapshot = nextStack.pop()!;
    const restored = JSON.parse(snapshot) as LorcanaGameState;
    restored.undoStack = nextStack;
    pushLog(
      restored,
      `${prevState.players[actorId]?.name ?? 'Jogador'} desfez a última ação.`,
      'warning',
      now,
      actorId,
      true,
    );
    return { ok: true, state: restored };
  }

  if (prevState.winnerId) {
    return { ok: false, state: prevState, error: 'A partida já terminou.' };
  }

  const actor = prevState.players[actorId];
  if (!actor || actor.eliminated) {
    return { ok: false, state: prevState, error: 'Jogador inválido nesta partida.' };
  }

  // Mulligan locks the game for that player: no ink/play/pass/etc. until
  // they keep or swap. (Bots start with mulliganDone=true.)
  if (!actor.mulliganDone && action.type !== 'mulligan' && action.type !== 'concede') {
    return {
      ok: false,
      state: prevState,
      error: 'Confirme o mulligan (manter ou trocar) antes de jogar.',
    };
  }

  if (
    prevState.pendingLookTop &&
    action.type !== 'resolve_look_top' &&
    action.type !== 'concede'
  ) {
    return {
      ok: false,
      state: prevState,
      error: 'Resolva a seleção do topo do deck antes de realizar outra ação.',
    };
  }

  if (
    prevState.pendingChoice &&
    action.type !== 'resolve_choice' &&
    action.type !== 'concede'
  ) {
    return {
      ok: false,
      state: prevState,
      error: 'Resolva a escolha pendente antes de realizar outra ação.',
    };
  }

  const undoSnapshot = cloneForUndo(prevState);
  const state: LorcanaGameState = JSON.parse(undoSnapshot) as LorcanaGameState;
  state.undoStack = [...prevState.undoStack, undoSnapshot];
  if (state.undoStack.length > MAX_UNDO_STACK) {
    state.undoStack.splice(0, state.undoStack.length - MAX_UNDO_STACK);
  }

  const player = state.players[actorId];
  if (player.isBot) {
    state.botActionsInPhase += 1;
    state.botActionsInTurn += 1;
  }

  switch (action.type) {
    case 'resolve_look_top': {
      const pending = state.pendingLookTop;
      if (!pending) {
        return { ok: false, state: prevState, error: 'Não há seleção do topo pendente.' };
      }
      if (pending.playerId !== actorId) {
        return { ok: false, state: prevState, error: 'Apenas quem olhou o topo pode resolver esta escolha.' };
      }

      const chosenId =
        action.chosenCardId && pending.cardIds.includes(action.chosenCardId)
          ? action.chosenCardId
          : null;

      // Printed restrictions (e.g. Be Our Guest: character only, rest to
      // the bottom — never "keep on top"). Reject without consuming the
      // pending selection so the player can choose again.
      if (chosenId) {
        const chosenDef = state.definitions[state.cards[chosenId]?.definitionId];
        if (!chosenDef || !isLookTopKeepable(chosenDef, pending)) {
          return {
            ok: false,
            state: prevState,
            error: `${pending.sourceCardName} não permite ficar com essa carta.`,
          };
        }
      }
      if (chosenId && action.destination === 'top' && !pending.allowTop) {
        return {
          ok: false,
          state: prevState,
          error: `${pending.sourceCardName} não permite manter a carta no topo; o restante vai para o fundo.`,
        };
      }
      if (chosenId && action.destination === 'hand' && !pending.allowHand) {
        return {
          ok: false,
          state: prevState,
          error: `${pending.sourceCardName} não permite colocar a carta na mão.`,
        };
      }

      const remaining = pending.cardIds.filter((id) => id !== chosenId);

      // Put unselected cards on the bottom of the deck
      for (const cid of remaining) {
        const c = state.cards[cid];
        if (!c) continue;
        c.zone = 'deck';
        player.zones.deck.unshift(cid);
      }

      if (chosenId) {
        const chosen = state.cards[chosenId];
        if (chosen) {
          if (action.destination === 'hand' && pending.allowHand) {
            chosen.zone = 'hand';
            chosen.exerted = false;
            chosen.drying = false;
            chosen.damageMarked = 0;
            player.zones.hand.push(chosenId);
            pushLog(
              state,
              `${player.name} escolheu 1 carta (${pending.sourceCardName}) e colocou o restante no fundo.`,
              'action',
              now,
              actorId,
            );
          } else {
            chosen.zone = 'deck';
            player.zones.deck.push(chosenId);
            pushLog(
              state,
              `${player.name} manteve 1 carta no topo (${pending.sourceCardName}) e colocou o restante no fundo.`,
              'action',
              now,
              actorId,
            );
          }
        }
      } else {
        pushLog(
          state,
          `${player.name} colocou todas as ${remaining.length} carta(s) no fundo do deck.`,
          'action',
          now,
          actorId,
        );
      }

      state.pendingLookTop = null;
      return { ok: true, state };
    }

    case 'resolve_choice': {
      const pending = state.pendingChoice;
      if (!pending) {
        return { ok: false, state: prevState, error: 'Não há escolha pendente.' };
      }
      if (pending.playerId !== actorId) {
        return {
          ok: false,
          state: prevState,
          error: 'Apenas quem está escolhendo pode resolver esta escolha.',
        };
      }
      const chosenIds = Array.from(new Set(action.cardIds));
      if (
        chosenIds.length < pending.min ||
        chosenIds.length > pending.max ||
        chosenIds.some((id) => !pending.cardIds.includes(id))
      ) {
        return {
          ok: false,
          state: prevState,
          error: `Escolha entre ${pending.min} e ${pending.max} carta(s) válida(s).`,
        };
      }
      state.pendingChoice = null;
      const chosen = chosenIds
        .map((id) => state.cards[id])
        .filter((c): c is LorcanaCardInstance => Boolean(c));

      switch (pending.kind) {
        case 'discard_from_hand': {
          for (const c of chosen) discardFromHand(state, c, now, pending.sourceCardName);
          break;
        }
        case 'opponent_discard': {
          for (const c of chosen) discardFromHand(state, c, now, pending.sourceCardName);
          break;
        }
        case 'return_from_discard': {
          if (chosen.length === 0) {
            pushLog(
              state,
              `${player.name} recusou ${pending.sourceCardName}.`,
              'info',
              now,
              actorId,
            );
            break;
          }
          if (pending.payInk) payInk(state, actorId, pending.payInk);
          const c = chosen[0];
          player.zones.discard = player.zones.discard.filter((id) => id !== c.instanceId);
          c.zone = 'hand';
          resetMovedCard(c);
          player.zones.hand.push(c.instanceId);
          pushLog(
            state,
            `${pending.sourceCardName}: ${state.definitions[c.definitionId]?.fullName ?? 'Carta'} voltou do descarte para a mão de ${player.name}.`,
            'action',
            now,
            actorId,
          );
          break;
        }
        case 'play_from_discard': {
          if (chosen.length === 0) {
            pushLog(
              state,
              `${player.name} recusou ${pending.sourceCardName}.`,
              'info',
              now,
              actorId,
            );
            break;
          }
          playCharacterFree(state, actorId, chosen[0], 'discard', now);
          break;
        }
        case 'play_song_from_discard': {
          if (chosen.length === 0) {
            pushLog(
              state,
              `${player.name} recusou ${pending.sourceCardName}.`,
              'info',
              now,
              actorId,
            );
            break;
          }
          const song = chosen[0];
          const songDef = state.definitions[song.definitionId];
          player.zones.discard = player.zones.discard.filter((id) => id !== song.instanceId);
          song.zone = 'discard';
          player.zones.discard.push(song.instanceId);
          player.songsPlayedThisTurn = (player.songsPlayedThisTurn ?? 0) + 1;
          pushLog(
            state,
            `${player.name} jogou ${songDef?.fullName ?? 'Song'} de graça do descarte (${pending.sourceCardName}).`,
            'action',
            now,
            actorId,
            true,
          );
          if (songDef) {
            executeEffectList(
              state,
              actorId,
              songDef,
              getCardStructuredEffects(songDef, 'on_play'),
              undefined,
              now,
              song.instanceId,
            );
          }
          // Then it goes to the bottom of the deck instead of discard.
          if (pending.bottomAfter && song.zone === 'discard') {
            player.zones.discard = player.zones.discard.filter(
              (id) => id !== song.instanceId,
            );
            song.zone = 'deck';
            resetMovedCard(song);
            player.zones.deck.unshift(song.instanceId);
          }
          break;
        }
        case 'play_from_hand': {
          if (chosen.length > 0) {
            playCharacterFree(state, actorId, chosen[0], 'hand', now);
          }
          break;
        }
        case 'lore_boost_targets': {
          for (const c of chosen) {
            c.tempLoreBonus = (c.tempLoreBonus ?? 0) + 1;
          }
          if (chosen.length > 0) {
            pushLog(
              state,
              `${pending.sourceCardName}: ${chosen.length} Character(s) ganharam +1 Lore neste turno.`,
              'lore',
              now,
              actorId,
            );
          }
          break;
        }
        case 'hand_to_bottom': {
          if (chosen.length === 0) {
            pushLog(
              state,
              `${player.name} recusou ${pending.sourceCardName}.`,
              'info',
              now,
              actorId,
            );
            break;
          }
          for (const c of chosen) {
            player.zones.hand = player.zones.hand.filter((id) => id !== c.instanceId);
            c.zone = 'deck';
            resetMovedCard(c);
            player.zones.deck.unshift(c.instanceId);
          }
          const drawn = drawCards(state, actorId, chosen.length + 1, now);
          pushLog(
            state,
            `${pending.sourceCardName}: ${chosen.length} carta(s) pro fundo e ${player.name} comprou ${drawn}.`,
            'action',
            now,
            actorId,
          );
          break;
        }
        case 'discard_song': {
          if (chosen.length === 0) {
            pushLog(
              state,
              `${player.name} recusou ${pending.sourceCardName}.`,
              'info',
              now,
              actorId,
            );
            break;
          }
          discardFromHand(state, chosen[0], now, pending.sourceCardName);
          const drawn = drawCards(state, actorId, 2, now);
          pushLog(
            state,
            `${pending.sourceCardName}: ${player.name} comprou ${drawn} carta(s).`,
            'action',
            now,
            actorId,
          );
          break;
        }
        case 'discard_for_bounce': {
          if (chosen.length === 0) {
            pushLog(
              state,
              `${player.name} recusou ${pending.sourceCardName}.`,
              'info',
              now,
              actorId,
            );
            break;
          }
          discardFromHand(state, chosen[0], now, pending.sourceCardName);
          const targets = getLegalEffectTargets(state, actorId, 'any_character');
          if (targets.length > 0) {
            setPendingChoice(state, {
              playerId: actorId,
              sourceCardName: pending.sourceCardName,
              kind: 'bounce_target',
              prompt: `Escolha um Character para devolver à mão (${pending.sourceCardName}).`,
              cardIds: targets,
              min: 1,
              max: 1,
            });
          }
          break;
        }
        case 'bounce_target': {
          if (chosen.length > 0) returnCardToHand(state, chosen[0], now);
          break;
        }
      }
      return { ok: true, state };
    }

    case 'mulligan': {
      if (player.mulliganDone) {
        return { ok: false, state: prevState, error: 'Você já realizou o mulligan nesta partida.' };
      }
      const uniqueIds = Array.from(new Set(action.returnCardIds)).filter((id) =>
        player.zones.hand.includes(id),
      );
      player.mulliganDone = true;

      if (uniqueIds.length === 0) {
        pushLog(state, `${player.name} manteve a mão inicial.`, 'action', now, actorId);
        return { ok: true, state };
      }

      player.zones.hand = player.zones.hand.filter((id) => !uniqueIds.includes(id));
      for (const cid of uniqueIds) {
        const card = state.cards[cid];
        if (!card) continue;
        card.zone = 'deck';
        player.zones.deck.unshift(cid);
      }
      player.zones.deck = shuffleArray(player.zones.deck, rng);
      drawCards(state, actorId, uniqueIds.length, now);
      pushLog(
        state,
        `${player.name} fez mulligan seletivo (${uniqueIds.length} carta(s) trocada(s)).`,
        'action',
        now,
        actorId,
        true,
      );
      return { ok: true, state };
    }

    case 'ink_card': {
      if (state.activePlayerId !== actorId) {
        return { ok: false, state: prevState, error: 'Não é o seu turno.' };
      }
      if (state.phase !== 'main') {
        return {
          ok: false,
          state: prevState,
          error: 'Só é possível colocar cartas no Inkwell na fase Main.',
        };
      }
      if (player.inkedThisTurn) {
        return {
          ok: false,
          state: prevState,
          error: 'Você já colocou 1 carta no Inkwell neste turno.',
        };
      }
      const card = state.cards[action.cardInstanceId];
      const def = card ? state.definitions[card.definitionId] : undefined;
      if (!card || !def || card.ownerId !== actorId || card.zone !== 'hand') {
        return { ok: false, state: prevState, error: 'Carta não está na sua mão.' };
      }
      if (!def.inkable) {
        return { ok: false, state: prevState, error: `${def.fullName} não é inkable.` };
      }

      player.zones.hand = player.zones.hand.filter((id) => id !== card.instanceId);
      card.zone = 'inkwell';
      card.exerted = false;
      card.drying = false;
      player.zones.inkwell.push(card.instanceId);
      player.inkedThisTurn = true;
      pushLog(
        state,
        `${player.name} colocou uma carta no Inkwell (${player.zones.inkwell.length} total).`,
        'action',
        now,
        actorId,
      );
      return { ok: true, state };
    }

    case 'play_card': {
      if (state.activePlayerId !== actorId) {
        return { ok: false, state: prevState, error: 'Não é o seu turno.' };
      }
      if (state.phase !== 'main') {
        return { ok: false, state: prevState, error: 'Só é possível jogar cartas na fase Main.' };
      }
      const card = state.cards[action.cardInstanceId];
      const def = card ? state.definitions[card.definitionId] : undefined;
      if (!card || !def || card.ownerId !== actorId || card.zone !== 'hand') {
        return { ok: false, state: prevState, error: 'Carta não encontrada na sua mão.' };
      }

      let sangByName: string | null = null;
      if (action.singerInstanceIds && action.singerInstanceIds.length > 0) {
        const singCheck = canSingTogether(state, actorId, action.singerInstanceIds, def);
        if (!singCheck.ok) {
          return { ok: false, state: prevState, error: singCheck.reason };
        }
        const names: string[] = [];
        for (const sid of new Set(action.singerInstanceIds)) {
          const singer = state.cards[sid];
          if (singer) {
            singer.exerted = true;
            names.push(state.definitions[singer.definitionId]?.fullName ?? 'Character');
          }
        }
        sangByName = names.join(' + ');
      } else if (action.singerInstanceId) {
        const singer = state.cards[action.singerInstanceId];
        if (!singer) {
          return { ok: false, state: prevState, error: 'Character cantor não encontrado.' };
        }
        const singCheck = canCharacterSingSong(state, actorId, singer, def);
        if (!singCheck.ok) {
          return { ok: false, state: prevState, error: singCheck.reason };
        }
        singer.exerted = true;
        sangByName = state.definitions[singer.definitionId]?.fullName ?? 'Character';
      } else {
        const playCost = getLorcanaPlayCost(state, actorId, def);
        const readyInk = getReadyInkCount(state, actorId);
        if (readyInk < playCost.cost) {
          return {
            ok: false,
            state: prevState,
            error: `Ink insuficiente para ${def.fullName} (custo: ${playCost.cost}, pronto: ${readyInk}).`,
          };
        }
        payInk(state, actorId, playCost.cost);
        if (playCost.usedStoredReduction) player.costReductionNextCharacter = 0;
        if (playCost.usedWillow) player.willowDiscountUsedThisTurn = true;
      }

      player.zones.hand = player.zones.hand.filter((id) => id !== card.instanceId);

      if (def.type === 'Action' || def.type === 'Song') {
        card.zone = 'discard';
        player.zones.discard.push(card.instanceId);
        noteCardToDiscard(state, card);
        pushLog(
          state,
          sangByName
            ? `${player.name} cantou ${def.fullName} com ${sangByName} (0 Ink).`
            : `${player.name} jogou ${def.fullName}.`,
          'action',
          now,
          actorId,
          player.isBot || Boolean(sangByName),
        );
      } else {
        card.zone = 'play';
        // Bodyguard / Mickey Mouse - Expedition Leader may enter exerted.
        card.exerted = Boolean(
          action.enterExerted &&
            (def.keywords.includes('bodyguard') ||
              def.fullName === 'Mickey Mouse - Expedition Leader'),
        );
        card.damageMarked = 0;
        card.tempStrengthBonus = 0;
        card.tempResistBonus = 0;
        card.tempChallengerBonus = 0;
        card.tempLoreBonus = 0;
        card.tempKeywords = undefined;
        card.usedOncePerTurn = undefined;
        // Ink drying applies to every character; Rush only lifts the
        // challenge restriction (see canCharacterChallenge), not quest/sing.
        card.drying = def.type === 'Character';
        player.zones.play.push(card.instanceId);
        pushLog(
          state,
          `${player.name} baixou ${def.fullName}${card.exerted ? ' exerted' : ''}${card.drying ? ' (tinta secando)' : ''}.`,
          'action',
          now,
          actorId,
          player.isBot,
        );
      }

      const effRes = resolveStructuredEffects(
        state,
        actorId,
        def,
        'on_play',
        action.targetInstanceId,
        now,
        card.instanceId,
      );
      if (!effRes.ok) {
        return { ok: false, state: prevState, error: effRes.error };
      }

      if (def.type === 'Character') {
        player.charactersPlayedThisTurn = (player.charactersPlayedThisTurn ?? 0) + 1;
      }
      if (def.type === 'Song') {
        player.songsPlayedThisTurn = (player.songsPlayedThisTurn ?? 0) + 1;
      }
      if (def.type === 'Action' || def.type === 'Song') {
        // Lenny - Toy Binoculars: ready when you play an action, once/turn.
        for (const cid of player.zones.play) {
          const c = state.cards[cid];
          const d = c ? state.definitions[c.definitionId] : undefined;
          if (
            c &&
            d?.fullName === 'Lenny - Toy Binoculars' &&
            c.exerted &&
            !c.usedOncePerTurn?.includes('lenny-ready')
          ) {
            c.exerted = false;
            c.usedOncePerTurn = [...(c.usedOncePerTurn ?? []), 'lenny-ready'];
            pushLog(
              state,
              `${d.fullName} ficou pronto (Action jogada).`,
              'action',
              now,
              actorId,
            );
          }
        }
      }

      return { ok: true, state };
    }

    case 'shift_card': {
      if (state.activePlayerId !== actorId) {
        return { ok: false, state: prevState, error: 'Não é o seu turno.' };
      }
      if (state.phase !== 'main') {
        return { ok: false, state: prevState, error: 'Só é possível fazer Shift na fase Main.' };
      }
      const card = state.cards[action.cardInstanceId];
      const def = card ? state.definitions[card.definitionId] : undefined;
      const baseCard = state.cards[action.shiftTargetId];
      if (!card || !def || card.ownerId !== actorId || card.zone !== 'hand') {
        return { ok: false, state: prevState, error: 'Carta Floodborn não encontrada na sua mão.' };
      }
      if (!baseCard) {
        return { ok: false, state: prevState, error: 'Character base para Shift não encontrado.' };
      }
      const shiftCheck = canShiftOnto(state, actorId, def, baseCard);
      if (!shiftCheck.ok) {
        return { ok: false, state: prevState, error: shiftCheck.reason };
      }
      const shiftCost = getShiftCost(def)!;
      const playCost = getLorcanaPlayCost(state, actorId, def, shiftCost, true);
      const readyInk = getReadyInkCount(state, actorId);
      if (readyInk < playCost.cost) {
        return {
          ok: false,
          state: prevState,
          error: `Ink insuficiente para Shift ${playCost.cost} (${readyInk} pronto).`,
        };
      }

      payInk(state, actorId, playCost.cost);
      if (playCost.usedStoredReduction) player.costReductionNextCharacter = 0;
      if (playCost.usedWillow) player.willowDiscountUsedThisTurn = true;
      player.zones.hand = player.zones.hand.filter((id) => id !== card.instanceId);

      // Replace base card in play, preserving exerted, drying, damageMarked, locationId, tempStrengthBonus
      const baseIdx = player.zones.play.indexOf(baseCard.instanceId);
      if (baseIdx >= 0) {
        player.zones.play[baseIdx] = card.instanceId;
      } else {
        player.zones.play.push(card.instanceId);
      }

      card.zone = 'play';
      // Bodyguard may enter exerted even via Shift; otherwise inherit base state.
      card.exerted =
        Boolean(action.enterExerted && def.keywords.includes('bodyguard')) || baseCard.exerted;
      card.drying = baseCard.drying;
      card.damageMarked = baseCard.damageMarked;
      card.locationId = baseCard.locationId ?? null;
      card.tempStrengthBonus = baseCard.tempStrengthBonus ?? 0;
      card.tempResistBonus = baseCard.tempResistBonus ?? 0;
      card.tempChallengerBonus = baseCard.tempChallengerBonus ?? 0;
      card.tempLoreBonus = baseCard.tempLoreBonus ?? 0;
      card.tempKeywords = baseCard.tempKeywords;
      card.usedOncePerTurn = baseCard.usedOncePerTurn;
      card.stackedUnderIds = [...(baseCard.stackedUnderIds ?? []), baseCard.instanceId];

      // Mark base card as tucked under (no longer directly in play list)
      baseCard.stackedUnderIds = undefined;

      pushLog(
        state,
        `${player.name} fez Shift ${shiftCost}: ${def.fullName} sobre ${state.definitions[baseCard.definitionId]?.fullName ?? baseCard.definitionId}.`,
        'action',
        now,
        actorId,
        true,
      );

      const effRes = resolveStructuredEffects(
        state,
        actorId,
        def,
        'on_play',
        action.targetInstanceId,
        now,
        card.instanceId,
      );
      if (!effRes.ok) {
        return { ok: false, state: prevState, error: effRes.error };
      }
      player.charactersPlayedThisTurn = (player.charactersPlayedThisTurn ?? 0) + 1;

      if (card.zone === 'play' && card.damageMarked >= (def.willpower ?? 1)) {
        banishCard(state, card, now);
      }

      return { ok: true, state };
    }

    case 'move_to_location': {
      if (state.activePlayerId !== actorId) {
        return { ok: false, state: prevState, error: 'Não é o seu turno.' };
      }
      if (state.phase !== 'main') {
        return { ok: false, state: prevState, error: 'Só é possível mover para Locations na fase Main.' };
      }
      const charCard = state.cards[action.characterId];
      const locCard = state.cards[action.locationId];
      if (!charCard || !locCard) {
        return { ok: false, state: prevState, error: 'Character ou Location não encontrada.' };
      }
      const check = canMoveToLocation(state, actorId, charCard, locCard);
      if (!check.ok) {
        return { ok: false, state: prevState, error: check.reason };
      }
      const locDef = state.definitions[locCard.definitionId]!;
      const charDef = state.definitions[charCard.definitionId]!;
      payInk(state, actorId, locDef.moveCost ?? 0);
      charCard.locationId = locCard.instanceId;
      triggerMerlinsShop(state, actorId, locCard, now);
      pushLog(
        state,
        `${player.name} moveu ${charDef.fullName} para ${locDef.fullName} (${locDef.moveCost ?? 0} Ink).`,
        'action',
        now,
        actorId,
      );
      return { ok: true, state };
    }

    case 'quest': {
      if (state.activePlayerId !== actorId) {
        return { ok: false, state: prevState, error: 'Não é o seu turno.' };
      }
      if (state.phase !== 'main') {
        return { ok: false, state: prevState, error: 'Só é possível fazer Quest na fase Main.' };
      }
      const card = state.cards[action.cardInstanceId];
      if (!card) {
        return { ok: false, state: prevState, error: 'Character não encontrado.' };
      }
      const check = canCharacterQuest(state, actorId, card);
      if (!check.ok) {
        return { ok: false, state: prevState, error: check.reason };
      }
      const def = state.definitions[card.definitionId]!;
      const loreGain = getQuestLore(state, card);
      card.exerted = true;
      player.lore += loreGain;
      pushLog(
        state,
        `${player.name} fez Quest com ${def.fullName} (+${loreGain} Lore → ${player.lore}/${LORCANA_WIN_LORE}).`,
        'lore',
        now,
        actorId,
        true,
      );

      // Support keyword: optionally lend Strength to another allied Character until end of turn
      if (hasEffectiveSupport(state, card) && action.supportTargetId) {
        const ally = state.cards[action.supportTargetId];
        const allyDef = ally ? state.definitions[ally.definitionId] : undefined;
        if (
          ally &&
          allyDef &&
          ally.instanceId !== card.instanceId &&
          ally.ownerId === actorId &&
          ally.zone === 'play' &&
          allyDef.type === 'Character'
        ) {
          const share = getEffectiveStrength(def, false, card.tempStrengthBonus ?? 0);
          if (share > 0) {
            ally.tempStrengthBonus = (ally.tempStrengthBonus ?? 0) + share;
            pushLog(
              state,
              `Support: ${def.fullName} concedeu +${share} de Força para ${allyDef.fullName} até o fim do turno.`,
              'action',
              now,
              actorId,
            );
          }
        }
      }

      // Mickey Mouse - Expedition Leader SECRET PATH: while exerted,
      // another character questing gives an opposing character -2
      // strength (automatic target, documented).
      const mickeyExerted = player.zones.play.some((cid) => {
        if (cid === card.instanceId) return false;
        const c = state.cards[cid];
        return Boolean(
          c &&
            c.exerted &&
            state.definitions[c.definitionId]?.fullName ===
              'Mickey Mouse - Expedition Leader',
        );
      });
      if (mickeyExerted) {
        const targets = getLegalEffectTargets(state, actorId, 'opponent_character')
          .map((cid) => state.cards[cid])
          .filter(Boolean)
          .sort(
            (a, b) =>
              (state.definitions[b.definitionId]?.strength ?? 0) -
              (state.definitions[a.definitionId]?.strength ?? 0),
          );
        if (targets.length > 0) {
          targets[0].tempStrengthBonus = (targets[0].tempStrengthBonus ?? 0) - 2;
          pushLog(
            state,
            `Mickey Mouse - Expedition Leader: ${state.definitions[targets[0].definitionId]?.fullName ?? 'Character'} ganhou -2 de Força neste turno.`,
            'action',
            now,
            actorId,
          );
        }
      }

      checkLorcanaVictory(state, now);
      if (!state.winnerId) {
        const effRes = resolveStructuredEffects(
          state,
          actorId,
          def,
          'on_quest',
          action.targetInstanceId,
          now,
          card.instanceId,
        );
        if (!effRes.ok) {
          return { ok: false, state: prevState, error: effRes.error };
        }
      }

      return { ok: true, state };
    }

    case 'activate_ability': {
      if (state.activePlayerId !== actorId) {
        return { ok: false, state: prevState, error: 'Não é o seu turno.' };
      }
      if (state.phase !== 'main') {
        return { ok: false, state: prevState, error: 'Só é possível ativar habilidades na fase Main.' };
      }
      const card = state.cards[action.cardInstanceId];
      const def = card ? state.definitions[card.definitionId] : undefined;
      if (!card || !def) {
        return { ok: false, state: prevState, error: 'Carta não encontrada.' };
      }
      const activatable = getActivatableEffects(def);
      const idx = action.effectIndex ?? 0;
      const effect = activatable[idx];
      if (!effect) {
        return { ok: false, state: prevState, error: `${def.fullName} não possui habilidade ativável.` };
      }
      const check = canActivateAbility(state, actorId, card, effect);
      if (!check.ok) {
        return { ok: false, state: prevState, error: check.reason };
      }

      // Validate explicit target before exerting/paying Ink
      if (action.targetInstanceId) {
        const targetKind = getEffectTargetKind(effect.action);
        const targetCard = state.cards[action.targetInstanceId];
        if (!targetCard) {
          return { ok: false, state: prevState, error: 'Alvo não encontrado.' };
        }
        const tCheck = canTargetWithEffect(
          state,
          actorId,
          targetCard,
          targetKind,
          effect.action,
        );
        if (!tCheck.ok) {
          return { ok: false, state: prevState, error: tCheck.reason };
        }
      }

      // Retro Evolution needs an eligible character in hand before the
      // chosen character is banished.
      if (effect.action.type === 'retro_evolution') {
        const target = action.targetInstanceId
          ? state.cards[action.targetInstanceId]
          : undefined;
        if (!target) {
          return {
            ok: false,
            state: prevState,
            error: 'Escolha um Character seu para banir e evoluir.',
          };
        }
        const maxCost = (state.definitions[target.definitionId]?.cost ?? 0) + 2;
        const eligible = player.zones.hand.some((cid) => {
          const c = state.cards[cid];
          const d = c ? state.definitions[c.definitionId] : undefined;
          return Boolean(d && d.type === 'Character' && d.cost <= maxCost);
        });
        if (!eligible) {
          return {
            ok: false,
            state: prevState,
            error: `Nenhum Character de custo até ${maxCost} na mão para evoluir.`,
          };
        }
      }

      let discardCard: LorcanaCardInstance | undefined;
      if (effect.discardCost) {
        discardCard = action.discardCardId
          ? state.cards[action.discardCardId]
          : undefined;
        if (
          !discardCard ||
          discardCard.ownerId !== actorId ||
          discardCard.zone !== 'hand'
        ) {
          return {
            ok: false,
            state: prevState,
            error: 'Escolha uma carta da mão para descartar como custo.',
          };
        }
      }

      if (effect.trigger === 'activate_exert') card.exerted = true;
      payInk(state, actorId, effect.inkCost ?? 0);
      if (effect.oncePerTurn && effect.id) {
        card.usedOncePerTurn = [...(card.usedOncePerTurn ?? []), effect.id];
      }
      pushLog(
        state,
        `${player.name} ativou ${def.fullName}${effect.label ? ` (${effect.label})` : ''}.`,
        'action',
        now,
        actorId,
      );
      if (discardCard) {
        discardFromHand(state, discardCard, now, def.fullName);
      }

      const effRes = executeEffectList(
        state,
        actorId,
        def,
        [effect],
        action.targetInstanceId,
        now,
        card.instanceId,
      );
      if (!effRes.ok) {
        return { ok: false, state: prevState, error: effRes.error };
      }
      if (effect.banishSelf && card.zone === 'play') {
        banishCard(state, card, now);
      }
      return { ok: true, state };
    }

    case 'challenge': {
      if (state.activePlayerId !== actorId) {
        return { ok: false, state: prevState, error: 'Não é o seu turno.' };
      }
      if (state.phase !== 'main') {
        return { ok: false, state: prevState, error: 'Só é possível desafiar na fase Main.' };
      }
      const attacker = state.cards[action.attackerId];
      const target = state.cards[action.targetId];
      if (!attacker || !target) {
        return { ok: false, state: prevState, error: 'Atacante ou alvo não encontrado.' };
      }
      const check = canChallengeTarget(state, actorId, attacker, target);
      if (!check.ok) {
        return { ok: false, state: prevState, error: check.reason };
      }

      const attDef = state.definitions[attacker.definitionId]!;
      const tgtDef = state.definitions[target.definitionId]!;

      attacker.exerted = true;

      const attRaw = getChallengeDamage(state, attacker, true);
      const dmgToTarget = applyResistToCard(state, target, attRaw);
      target.damageMarked += dmgToTarget;

      // Locations do NOT deal damage back when challenged.
      // Rafiki - Mystical Fighter takes no challenge damage from Hyenas.
      let dmgToAttacker = 0;
      if (tgtDef.type === 'Character') {
        const rafikiVsHyena =
          attDef.fullName === 'Rafiki - Mystical Fighter' &&
          tgtDef.classifications.includes('Hyena');
        if (!rafikiVsHyena) {
          const tgtRaw = getChallengeDamage(state, target, false);
          dmgToAttacker = applyResistToCard(state, attacker, tgtRaw);
          attacker.damageMarked += dmgToAttacker;
        }
      }

      pushLog(
        state,
        `${attDef.fullName} desafiou ${tgtDef.fullName} (${dmgToTarget} vs ${dmgToAttacker}).`,
        'combat',
        now,
        actorId,
        true,
      );

      if (target.damageMarked >= (tgtDef.willpower ?? 1)) {
        banishCard(state, target, now);
      }
      if (attacker.damageMarked >= (attDef.willpower ?? 1)) {
        banishCard(state, attacker, now);
      }

      return { ok: true, state };
    }

    case 'advance_phase': {
      if (state.activePlayerId !== actorId) {
        return { ok: false, state: prevState, error: 'Apenas o jogador ativo pode avançar a fase.' };
      }
      state.botActionsInPhase = 0;

      if (state.phase === 'ready') {
        state.phase = 'set';
        performSetStep(state, actorId, now);
        return { ok: true, state };
      }
      if (state.phase === 'set') {
        state.phase = 'draw';
        performDrawStep(state, actorId, now);
        return { ok: true, state };
      }
      if (state.phase === 'draw') {
        state.phase = 'main';
        return { ok: true, state };
      }
      if (state.phase === 'main') {
        if (
          state.mode !== 'goldfish' &&
          getRecklessMandatoryChallengers(state, actorId).length > 0
        ) {
          return {
            ok: false,
            state: prevState,
            error: 'Você tem um Character com Reckless que precisa desafiar antes de avançar.',
          };
        }
        runEndOfTurnTriggers(state, actorId, now);
        state.phase = 'end';
        return { ok: true, state };
      }
      // end -> next player's turn
      advanceTurn(state, now);
      return { ok: true, state };
    }

    case 'pass_turn': {
      if (state.activePlayerId !== actorId && state.mode !== 'goldfish') {
        return { ok: false, state: prevState, error: 'Não é o seu turno.' };
      }
      if (
        !action.force &&
        state.mode !== 'goldfish' &&
        getRecklessMandatoryChallengers(state, actorId).length > 0
      ) {
        return {
          ok: false,
          state: prevState,
          error: 'Você tem um Character com Reckless que precisa desafiar antes de passar o turno.',
        };
      }
      runEndOfTurnTriggers(state, actorId, now);
      if (!state.winnerId) advanceTurn(state, now);
      return { ok: true, state };
    }

    case 'concede': {
      player.eliminated = true;
      player.eliminationReason = 'Desistiu da partida';
      pushLog(state, `${player.name} desistiu da partida.`, 'system', now, actorId, true);
      checkLorcanaVictory(state, now);
      if (state.activePlayerId === actorId && !state.winnerId) {
        advanceTurn(state, now);
      }
      return { ok: true, state };
    }
  }
}

/**
 * Strictly sanitizes Lorcana state per viewer:
 * - Deck order & cards are NEVER sent.
 * - Opponent hands are NEVER sent (only handCount).
 * - Face-down Inkwell cards are NEVER sent (only inkwellTotal & inkwellReady).
 * - pendingLookTop/pendingChoice cards are ONLY visible to the chooser
 *   (pendingChoice may reveal an opponent's hand to that chooser).
 * - undoStack is never sent over the wire.
 */
export function sanitizeLorcanaStateForPlayer(
  state: LorcanaGameState,
  viewerId: string,
): SanitizedLorcanaState {
  const players: Record<string, SanitizedLorcanaPlayerState> = {};
  const visibleCardIds = new Set<string>();
  const visibleDefIds = new Set<string>();

  for (const [pid, p] of Object.entries(state.players)) {
    const isSelf = pid === viewerId;
    const visibleHand = isSelf ? [...p.zones.hand] : [];

    for (const cid of p.zones.play) visibleCardIds.add(cid);
    for (const cid of p.zones.discard) visibleCardIds.add(cid);
    for (const cid of visibleHand) visibleCardIds.add(cid);

    const inkwellReady = p.zones.inkwell.filter((cid) => {
      const c = state.cards[cid];
      return Boolean(c && !c.exerted);
    }).length;

    players[pid] = {
      playerId: p.playerId,
      name: p.name,
      isBot: p.isBot,
      botArchetype: p.botArchetype,
      deckName: p.deckName,
      lore: p.lore,
      inkedThisTurn: p.inkedThisTurn,
      mulliganDone: p.mulliganDone,
      eliminated: p.eliminated,
      eliminationReason: p.eliminationReason,
      zones: {
        hand: visibleHand,
        play: [...p.zones.play],
        discard: [...p.zones.discard],
      },
      handCount: p.zones.hand.length,
      deckCount: p.zones.deck.length,
      inkwellTotal: p.zones.inkwell.length,
      inkwellReady,
    };
  }

  let pendingChoice: SanitizedLorcanaState['pendingChoice'] = null;
  if (state.pendingChoice && state.pendingChoice.playerId === viewerId) {
    pendingChoice = {
      ...state.pendingChoice,
      cardIds: [...state.pendingChoice.cardIds],
    };
    for (const cid of state.pendingChoice.cardIds) {
      visibleCardIds.add(cid);
    }
  }

  let pendingLookTop: SanitizedLorcanaState['pendingLookTop'] = null;
  if (state.pendingLookTop && state.pendingLookTop.playerId === viewerId) {
    pendingLookTop = {
      ...state.pendingLookTop,
      cardIds: [...state.pendingLookTop.cardIds],
    };
    for (const cid of state.pendingLookTop.cardIds) {
      visibleCardIds.add(cid);
    }
  }

  const cards: Record<string, LorcanaCardInstance> = {};
  for (const cid of visibleCardIds) {
    const c = state.cards[cid];
    if (!c) continue;
    cards[cid] = { ...c };
    visibleDefIds.add(c.definitionId);
  }

  const definitions: Record<string, LorcanaCardDefinition> = {};
  for (const defId of visibleDefIds) {
    const def = state.definitions[defId];
    if (def) definitions[defId] = def;
  }

  return {
    mode: state.mode,
    turnNumber: state.turnNumber,
    turnOrder: [...state.turnOrder],
    activePlayerId: state.activePlayerId,
    phase: state.phase,
    players,
    definitions,
    cards,
    log: state.log.slice(-80),
    lastToast: state.lastToast ? { ...state.lastToast } : null,
    pendingLookTop,
    pendingChoice,
    canUndo: state.undoStack.length > 0,
    winnerId: state.winnerId,
  };
}

export const lorcanaGameAdapter: GameAdapter<
  LorcanaGameState,
  SanitizedLorcanaState,
  LorcanaAction,
  LorcanaSavedDeck
> = {
  gameType: 'lorcana',
  minPlayers: 1,
  maxPlayers: 4,
  createInitialState: ({ seats, decksByPlayerId, now, rng }) =>
    createInitialLorcanaState({ seats, decksByPlayerId, now, rng }),
  applyAction: (state, actorId, action, now, rng) =>
    applyLorcanaAction(state, actorId, action, now, rng),
  sanitizeForPlayer: (state, viewerId) => sanitizeLorcanaStateForPlayer(state, viewerId),
  needsBotStep: (state) => needsLorcanaBotStep(state),
  decideBotAction: (state, botId) => decideNextLorcanaBotAction(state, botId),
};
