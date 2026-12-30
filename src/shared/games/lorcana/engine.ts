import { decideNextLorcanaBotAction, needsLorcanaBotStep } from './botAI.ts';
import { getCardStructuredEffects, getEffectTargetKind } from './effects.ts';
import {
  LORCANA_OPENING_HAND,
  LORCANA_WIN_LORE,
  applyResist,
  canActivateAbility,
  canChallengeTarget,
  canCharacterQuest,
  canCharacterSingSong,
  canMoveToLocation,
  canShiftOnto,
  canTargetWithEffect,
  getEffectiveStrength,
  getLegalEffectTargets,
  getLivingLorcanaOpponents,
  getReadyInkCount,
  getRecklessMandatoryChallengers,
  getShiftCost,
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
  card.stackedUnderIds = undefined;
  resetMovedCard(card);
  owner.zones.discard.push(card.instanceId);

  for (const underId of stacked) {
    const underCard = state.cards[underId];
    if (!underCard) continue;
    underCard.zone = 'discard';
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

function executeEffectList(
  state: LorcanaGameState,
  actorId: string,
  sourceDef: LorcanaCardDefinition,
  effects: LorcanaStructuredEffect[],
  targetInstanceId: string | undefined,
  now: number,
): { ok: boolean; error?: string } {
  const player = state.players[actorId];
  if (!player || effects.length === 0) return { ok: true };

  // Validate explicit target up front against Ward & target restrictions
  if (targetInstanceId) {
    const firstTargeted = effects.find((e) => getEffectTargetKind(e.action) !== 'none');
    if (firstTargeted) {
      const targetKind = getEffectTargetKind(firstTargeted.action);
      const targetCard = state.cards[targetInstanceId];
      if (!targetCard) {
        return { ok: false, error: 'Alvo não encontrado.' };
      }
      const check = canTargetWithEffect(state, actorId, targetCard, targetKind);
      if (!check.ok) {
        return { ok: false, error: check.reason };
      }
    }
  }

  for (const effect of effects) {
    const act = effect.action;
    const targetKind = getEffectTargetKind(act);

    const resolveTarget = (): LorcanaCardInstance | undefined => {
      if (targetKind === 'none') return undefined;
      if (targetInstanceId) {
        const cand = state.cards[targetInstanceId];
        if (cand && canTargetWithEffect(state, actorId, cand, targetKind).ok) {
          return cand;
        }
      }
      const legalIds = getLegalEffectTargets(state, actorId, targetKind);
      return legalIds.length > 0 ? state.cards[legalIds[0]] : undefined;
    };

    switch (act.type) {
      case 'draw': {
        const drawn = drawCards(state, actorId, act.count, now);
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
        const finalDmg = applyResist(act.amount, tDef);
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
    }
  }

  return { ok: true };
}

function resolveStructuredEffects(
  state: LorcanaGameState,
  actorId: string,
  sourceDef: LorcanaCardDefinition,
  trigger: LorcanaEffectTrigger,
  targetInstanceId: string | undefined,
  now: number,
): { ok: boolean; error?: string } {
  const effects = getCardStructuredEffects(sourceDef, trigger);
  return executeEffectList(state, actorId, sourceDef, effects, targetInstanceId, now);
}

function performReadyStep(state: LorcanaGameState, playerId: string): void {
  const player = state.players[playerId];
  if (!player) return;
  for (const cid of player.zones.play) {
    const card = state.cards[cid];
    if (!card) continue;
    card.exerted = false;
    card.drying = false;
  }
  for (const cid of player.zones.inkwell) {
    const card = state.cards[cid];
    if (!card) continue;
    card.exerted = false;
  }
  player.inkedThisTurn = false;
}

function performSetStep(state: LorcanaGameState, playerId: string, now: number): void {
  const player = state.players[playerId];
  if (!player) return;
  let gained = 0;
  for (const cid of player.zones.play) {
    const card = state.cards[cid];
    const def = card ? state.definitions[card.definitionId] : undefined;
    if (!card || !def || def.type !== 'Location') continue;
    gained += def.lore ?? 0;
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

function advanceTurn(state: LorcanaGameState, now: number): void {
  state.botActionsInPhase = 0;
  state.botActionsInTurn = 0;
  clearTempStrengthBonuses(state);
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
    undoStack: [],
    winnerId: null,
    nextInstanceSeq: 0,
  };

  for (const seat of params.seats) {
    const deck = params.decksByPlayerId[seat.playerId];
    if (!deck) {
      throw new Error(`Deck Lorcana ausente para "${seat.name}".`);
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
      if (chosenId && pending.keepType) {
        const chosenDef = state.definitions[state.cards[chosenId]?.definitionId];
        if (!chosenDef || chosenDef.type !== pending.keepType) {
          return {
            ok: false,
            state: prevState,
            error: `${pending.sourceCardName} só permite ficar com uma carta do tipo ${pending.keepType}.`,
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
      if (action.singerInstanceId) {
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
        const readyInk = getReadyInkCount(state, actorId);
        if (readyInk < def.cost) {
          return {
            ok: false,
            state: prevState,
            error: `Ink insuficiente para ${def.fullName} (custo: ${def.cost}, pronto: ${readyInk}).`,
          };
        }
        payInk(state, actorId, def.cost);
      }

      player.zones.hand = player.zones.hand.filter((id) => id !== card.instanceId);

      if (def.type === 'Action' || def.type === 'Song') {
        card.zone = 'discard';
        player.zones.discard.push(card.instanceId);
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
        // Bodyguard: "This character may enter play exerted." The choice
        // is the controller's; enterExerted on non-Bodyguard cards is ignored.
        card.exerted = Boolean(action.enterExerted && def.keywords.includes('bodyguard'));
        card.damageMarked = 0;
        card.tempStrengthBonus = 0;
        // Ink drying applies to every character; Rush only lifts the
        // challenge restriction (see canCharacterChallenge), not quest/sing.
        card.drying = def.type === 'Character';
        player.zones.play.push(card.instanceId);
        pushLog(
          state,
          `${player.name} baixou ${def.fullName}${card.exerted ? ' exerted (Bodyguard)' : ''}${card.drying ? ' (tinta secando)' : ''}.`,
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
      );
      if (!effRes.ok) {
        return { ok: false, state: prevState, error: effRes.error };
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
      const readyInk = getReadyInkCount(state, actorId);
      if (readyInk < shiftCost) {
        return {
          ok: false,
          state: prevState,
          error: `Ink insuficiente para Shift ${shiftCost} (${readyInk} pronto).`,
        };
      }

      payInk(state, actorId, shiftCost);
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
      );
      if (!effRes.ok) {
        return { ok: false, state: prevState, error: effRes.error };
      }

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
      const loreGain = def.lore ?? 0;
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
      if (def.keywords.includes('support') && action.supportTargetId) {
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

      checkLorcanaVictory(state, now);
      if (!state.winnerId) {
        const effRes = resolveStructuredEffects(
          state,
          actorId,
          def,
          'on_quest',
          action.targetInstanceId,
          now,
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
      const activatable = getCardStructuredEffects(def, 'activate_exert');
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
        const tCheck = canTargetWithEffect(state, actorId, targetCard, targetKind);
        if (!tCheck.ok) {
          return { ok: false, state: prevState, error: tCheck.reason };
        }
      }

      card.exerted = true;
      payInk(state, actorId, effect.inkCost ?? 0);
      pushLog(
        state,
        `${player.name} ativou ${def.fullName}${effect.label ? ` (${effect.label})` : ''}.`,
        'action',
        now,
        actorId,
      );

      const effRes = executeEffectList(
        state,
        actorId,
        def,
        [effect],
        action.targetInstanceId,
        now,
      );
      if (!effRes.ok) {
        return { ok: false, state: prevState, error: effRes.error };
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

      const attRaw = getEffectiveStrength(attDef, true, attacker.tempStrengthBonus ?? 0);
      const dmgToTarget = applyResist(attRaw, tgtDef);
      target.damageMarked += dmgToTarget;

      // Locations do NOT deal damage back when challenged
      let dmgToAttacker = 0;
      if (tgtDef.type === 'Character') {
        const tgtRaw = getEffectiveStrength(tgtDef, false, target.tempStrengthBonus ?? 0);
        dmgToAttacker = applyResist(tgtRaw, attDef);
        attacker.damageMarked += dmgToAttacker;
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
      advanceTurn(state, now);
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
 * - pendingLookTop cards are ONLY visible to `pendingLookTop.playerId`.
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
