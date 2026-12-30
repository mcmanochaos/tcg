import type { GameActionResult, GameAdapter } from '../../platform/adapter.ts';
import type { LobbySeat } from '../../platform/types.ts';
import { decideNextOpBotAction, needsOpBotStep } from './botAI.ts';
import { enrichOpCardDefinition, getOpCounterEventPower } from './cardCatalog.ts';
import {
  bottomWorstFromHand,
  canActivateMainAbility,
  canPayOpSpecCosts,
  deductDonMinus,
  executeOpEffects,
  getActivateMainAbilities,
  getCardAbilitiesForTiming,
  hasOpTriggerEffect,
  isOpCounterOnlyEvent,
  opConditionMet,
  trashWorstFromHand,
  type OpEffectContext,
} from './effects.ts';
import {
  OP_DON_POWER_BONUS,
  OP_MAX_CHARACTERS,
  OP_MAX_DON,
  OP_STARTING_HAND,
  canCardAttack,
  getEffectivePower,
  getLegalAttackTargets,
  getLegalBlockers,
  getOpDonDeckSize,
  getOpDonOnField,
  getOpHandCounterValue,
  getOpPlayCost,
  getOpponentId,
  validateOpSavedDeck,
} from './rules.ts';
import type {
  OpAction,
  OpCardEffect,
  OpCardInstance,
  OpGameLogEntry,
  OpGameState,
  OpPendingBattle,
  OpPlayerState,
  OpStructuredEffectSpec,
  OpSavedDeck,
  OpZoneName,
  SanitizedOpPlayerState,
  SanitizedOpState,
} from './types.ts';

const MAX_UNDO_STACK = 15;
const MAX_LOG_ENTRIES = 120;

const ALL_OP_ZONES: readonly OpZoneName[] = [
  'deck',
  'hand',
  'leader',
  'characters',
  'stage',
  'life',
  'trash',
];

function shuffleArray<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function nextId(state: OpGameState, prefix: string): string {
  state.nextInstanceSeq += 1;
  return `${prefix}-${state.nextInstanceSeq}`;
}

function pushLog(
  state: OpGameState,
  text: string,
  kind: OpGameLogEntry['kind'],
  timestamp: number,
  actorId?: string,
  emitToast = false,
): void {
  const id = nextId(state, 'oplog');
  state.log.push({ id, timestamp, actorId, text, kind });
  if (state.log.length > MAX_LOG_ENTRIES) {
    state.log.splice(0, state.log.length - MAX_LOG_ENTRIES);
  }
  if (emitToast || kind === 'combat' || kind === 'warning' || kind === 'system') {
    state.lastToast = { id, text, kind };
  }
}

function cloneForUndo(state: OpGameState): string {
  const { undoStack: _ignored, ...rest } = state;
  return JSON.stringify(rest);
}

function removeFromAllZones(state: OpGameState, instanceId: string): void {
  for (const p of Object.values(state.players)) {
    for (const z of ALL_OP_ZONES) {
      if (p.zones[z].includes(instanceId)) {
        p.zones[z] = p.zones[z].filter((id) => id !== instanceId);
      }
    }
  }
}

function returnAttachedDonToRested(player: OpPlayerState, card: OpCardInstance): void {
  if (card.attachedDon > 0) {
    player.restedDon += card.attachedDon;
    card.attachedDon = 0;
  }
}

function sendCardToTrash(state: OpGameState, card: OpCardInstance): void {
  const owner = state.players[card.ownerId];
  if (!owner) return;
  returnAttachedDonToRested(owner, card);
  removeFromAllZones(state, card.instanceId);
  card.zone = 'trash';
  card.rested = false;
  card.tempPowerMod = 0;
  card.battlePowerMod = 0;
  card.activatedThisTurn = [];
  owner.zones.trash.push(card.instanceId);
}

function bottomDeckCardInternal(state: OpGameState, card: OpCardInstance): void {
  const owner = state.players[card.ownerId];
  if (!owner) return;
  returnAttachedDonToRested(owner, card);
  removeFromAllZones(state, card.instanceId);
  card.zone = 'deck';
  card.rested = false;
  card.tempPowerMod = 0;
  card.battlePowerMod = 0;
  card.longPowerMod = 0;
  card.activatedThisTurn = [];
  owner.zones.deck.unshift(card.instanceId);
}

/** Paga os custos estruturados de um efeito; false se algum não for pagável. */
function payOpSpecCosts(
  state: OpGameState,
  actorId: string,
  ability: OpStructuredEffectSpec,
  source: OpCardInstance,
  now: number,
): boolean {
  const player = state.players[actorId];
  if (!player || !canPayOpSpecCosts(state, actorId, ability, source.instanceId)) return false;
  const ctx = makeEffectContext(state, now, { sourceCardId: source.instanceId });
  const sourceName = state.definitions[source.code]?.name ?? 'Efeito';
  if (ability.donCost) {
    player.activeDon -= ability.donCost;
    player.restedDon += ability.donCost;
  }
  if (ability.restDonCost) {
    player.activeDon -= ability.restDonCost;
    player.restedDon += ability.restDonCost;
  }
  if (ability.returnActiveDonCost) {
    player.activeDon -= ability.returnActiveDonCost;
    player.donDeckCount = Math.min(
      player.donDeckSize ?? OP_MAX_DON,
      player.donDeckCount + ability.returnActiveDonCost,
    );
  }
  if (ability.donMinusCost) deductDonMinus(state, actorId, ability.donMinusCost);
  if (ability.trashHandCost) trashWorstFromHand(state, actorId, ability.trashHandCost, ctx, sourceName);
  if (ability.bottomHandCost) bottomWorstFromHand(state, actorId, ability.bottomHandCost, ctx, sourceName);
  if (ability.koOwnStageCost !== undefined) {
    const stageId = player.zones.stage.find((cid) => {
      const d = state.definitions[state.cards[cid]?.code ?? ''];
      return Boolean(d && d.cost <= ability.koOwnStageCost!);
    });
    const stage = stageId ? state.cards[stageId] : undefined;
    if (stage) sendCardToTrash(state, stage);
  }
  if (ability.restSelf) source.rested = true;
  if (ability.trashSelfCost) sendCardToTrash(state, source);
  return true;
}

/**
 * Executa as habilidades de um timing respeitando condição e custos.
 * Efeito opcional sem custo pagável ou sem condição é pulado (nunca
 * pago pela metade).
 */
function runOpAbilities(
  state: OpGameState,
  actorId: string,
  source: OpCardInstance,
  timing: 'on_play' | 'when_attacking' | 'on_ko' | 'trigger',
  now: number,
  targetInstanceId?: string,
): void {
  const def = state.definitions[source.code];
  if (!def) return;
  for (const ability of getCardAbilitiesForTiming(def, timing)) {
    if (
      ability.oncePerTurn &&
      (source.activatedThisTurn ?? []).includes(ability.id)
    ) continue;
    if (ability.minAttachedDon && source.attachedDon < ability.minAttachedDon) continue;
    if (!opConditionMet(state, actorId, ability.condition, source.instanceId)) continue;
    if (!payOpSpecCosts(state, actorId, ability, source, now)) continue;
    if (ability.oncePerTurn) {
      source.activatedThisTurn = [...(source.activatedThisTurn ?? []), ability.id];
    }
    applyOpEffects(state, actorId, ability.effects, def.name, now, {
      sourceCardId: source.instanceId,
      targetInstanceId,
    });
    if (state.winnerId) return;
  }
}

/** Joga Character/Stage da mão sem pagar custo, disparando [On Play]. */
function playCardFromHandInternal(
  state: OpGameState,
  playerId: string,
  card: OpCardInstance,
  now: number,
): boolean {
  const player = state.players[playerId];
  const def = state.definitions[card.code];
  if (!player || !def || card.zone !== 'hand') return false;
  if (def.category === 'character' && player.zones.characters.length >= OP_MAX_CHARACTERS) {
    pushLog(state, `Campo cheio: ${def.name} não entrou de graça.`, 'warning', now, playerId, true);
    return false;
  }
  removeFromAllZones(state, card.instanceId);
  card.rested = false;
  card.playedOnTurn = state.turnNumber;
  card.attachedDon = 0;
  card.tempPowerMod = 0;
  card.battlePowerMod = 0;
  card.activatedThisTurn = [];
  if (def.category === 'stage') {
    for (const oldId of [...player.zones.stage]) {
      const old = state.cards[oldId];
      if (old) sendCardToTrash(state, old);
    }
    card.zone = 'stage';
    player.zones.stage.push(card.instanceId);
  } else if (def.category === 'character') {
    card.zone = 'characters';
    player.zones.characters.push(card.instanceId);
  } else {
    card.zone = 'hand';
    player.zones.hand.push(card.instanceId);
    return false;
  }
  runOpAbilities(state, playerId, card, 'on_play', now);
  return true;
}

function koCharacterInternal(state: OpGameState, card: OpCardInstance, now: number): void {
  const ownerId = card.ownerId;
  const def = state.definitions[card.code];
  const wasCharacter = card.zone === 'characters';
  sendCardToTrash(state, card);
  if (!wasCharacter || !def) return;
  runOpAbilities(state, ownerId, card, 'on_ko', now);
}

function makeEffectContext(
  _state: OpGameState,
  now: number,
  extra?: { sourceCardId?: string; targetInstanceId?: string; battleTargetId?: string },
): OpEffectContext {
  return {
    now,
    sourceCardId: extra?.sourceCardId,
    targetInstanceId: extra?.targetInstanceId,
    battleTargetId: extra?.battleTargetId,
    drawCards: drawCardsInternal,
    koCharacter: koCharacterInternal,
    playCardFromHand: playCardFromHandInternal,
    sendToTrash: sendCardToTrash,
    bottomDeckCard: bottomDeckCardInternal,
    pushLog,
  };
}

function declareWinner(
  state: OpGameState,
  loserId: string,
  reason: string,
  now: number,
): void {
  if (state.winnerId) return;
  const loser = state.players[loserId];
  if (loser?.eliminated && state.mode === 'goldfish') return;
  if (loser) {
    loser.eliminated = true;
    loser.eliminationReason = reason;
  }
  if (state.mode === 'goldfish') {
    state.winnerId = null;
    pushLog(state, `${loser?.name ?? 'Jogador'}: ${reason} (modo Goldfish).`, 'system', now, loserId, true);
    return;
  }
  const winnerId = getOpponentId(state, loserId);
  if (winnerId && state.players[winnerId]) {
    state.winnerId = winnerId;
    pushLog(
      state,
      `🏆 ${state.players[winnerId].name} venceu a partida! (${loser?.name ?? 'Oponente'}: ${reason})`,
      'system',
      now,
      winnerId,
      true,
    );
  }
}

/**
 * Deck-out (regra do Marcio: "vencer se o baralho do oponente acabar"):
 * zerar o deck = derrota imediata, não só ao tentar comprar de deck vazio.
 * Só vale depois do setup deste jogador (Vida colocada) — durante o
 * mulligan o deck ainda está sendo montado. Não há efeito no motor que
 * embaralhe cartas de volta no mesmo passo, então não há estado
 * transitório legítimo com deck zerado fora da busca pendente (na busca,
 * as cartas reveladas continuam contadas no deck até a resolução).
 */
function checkDeckOut(state: OpGameState, now: number): void {
  if (state.winnerId) return;
  for (const pid of state.turnOrder) {
    const player = state.players[pid];
    if (!player || player.eliminated || !player.lifePlaced) continue;
    if (player.zones.deck.length === 0) {
      declareWinner(state, pid, 'Baralho acabou (deck zerado)', now);
      return;
    }
  }
}

function drawCardsInternal(
  state: OpGameState,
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
      declareWinner(state, playerId, 'Deck esgotado (0 cartas para comprar)', now);
      break;
    }
    const card = state.cards[cid];
    if (!card) continue;
    removeFromAllZones(state, cid);
    card.zone = 'hand';
    card.rested = false;
    player.zones.hand.push(cid);
    drawn += 1;
    if (player.zones.deck.length === 0 && player.lifePlaced) {
      declareWinner(state, playerId, 'Baralho acabou (deck zerado ao comprar)', now);
      break;
    }
  }
  return drawn;
}

function applyOpEffects(
  state: OpGameState,
  actorId: string,
  effects: OpCardEffect[] | undefined,
  sourceName: string,
  now: number,
  context?: { sourceCardId?: string; targetInstanceId?: string; battleTargetId?: string },
): void {
  if (!effects || effects.length === 0) return;
  executeOpEffects(state, actorId, effects, sourceName, makeEffectContext(state, now, context));
  // Efeitos que tiram carta do deck (deck_top_to_life etc.) também
  // disparam deck-out ao zerar.
  checkDeckOut(state, now);
}

function executeRefreshPhase(state: OpGameState, playerId: string, now: number): void {
  const player = state.players[playerId];
  if (!player) return;
  let returnedDon = 0;
  for (const cid of [...player.zones.leader, ...player.zones.characters, ...player.zones.stage]) {
    const c = state.cards[cid];
    if (!c) continue;
    if (c.skipNextRefresh) {
      c.skipNextRefresh = false;
      pushLog(
        state,
        `${state.definitions[c.code]?.name ?? 'Character'} não desvirou (efeito).`,
        'warning', now, playerId, true,
      );
    } else {
      c.rested = false;
    }
    c.tempPowerMod = 0;
    c.battlePowerMod = 0;
    c.activatedThisTurn = [];
    if (c.attachedDon > 0) {
      returnedDon += c.attachedDon;
      c.attachedDon = 0;
    }
  }
  const totalDon = Math.min(player.donDeckSize ?? OP_MAX_DON, player.activeDon + player.restedDon + returnedDon);
  player.activeDon = totalDon;
  player.restedDon = 0;
  pushLog(state, `Refresh: ${player.name} reativou cartas e ${totalDon} DON!!.`, 'system', now, playerId);
}

function executeDrawPhase(state: OpGameState, playerId: string, now: number): void {
  const isFirstPlayerFirstTurn =
    state.turnNumber === 1 && playerId === state.turnOrder[0];
  if (isFirstPlayerFirstTurn) {
    pushLog(state, `Draw: ${state.players[playerId]?.name} não compra no Turno 1.`, 'info', now, playerId);
    return;
  }
  const drawn = drawCardsInternal(state, playerId, 1, now);
  if (drawn > 0) {
    pushLog(state, `Draw: ${state.players[playerId]?.name} comprou 1 carta.`, 'info', now, playerId);
  }
}

function executeDonPhase(state: OpGameState, playerId: string, now: number): void {
  const player = state.players[playerId];
  if (!player) return;
  const isFirstPlayerFirstTurn =
    state.turnNumber === 1 && playerId === state.turnOrder[0];
  const want = isFirstPlayerFirstTurn ? 1 : 2;
  const currentTotal = player.activeDon + player.restedDon;
  const add = Math.min(want, player.donDeckCount, Math.max(0, (player.donDeckSize ?? OP_MAX_DON) - currentTotal));
  if (add > 0) {
    player.donDeckCount -= add;
    player.activeDon += add;
  }
  pushLog(
    state,
    `DON!!: ${player.name} ganhou +${add} DON!! (${player.activeDon} ativos).`,
    'system',
    now,
    playerId,
  );
}

function clearEndOfTurnModifiers(state: OpGameState): void {
  for (const c of Object.values(state.cards)) {
    c.tempPowerMod = 0;
    c.battlePowerMod = 0;
  }
}

function startNextPlayerTurn(state: OpGameState, now: number): void {
  clearEndOfTurnModifiers(state);
  state.blockerLockedPlayerIds = [];
  state.blockerLockAttackerIds = [];
  state.pendingBattle = null;
  state.pendingSearch = null;
  state.botActionsInTurn = 0;

  const total = state.turnOrder.length;
  if (total === 0) return;

  const currentIdx = state.turnOrder.indexOf(state.activePlayerId);
  const extraTurnFor = state.pendingExtraTurnPlayerId;
  state.pendingExtraTurnPlayerId = null;
  if (extraTurnFor && extraTurnFor === state.activePlayerId && total > 1) {
    // Turno extra (OP05-119): o mesmo jogador começa outro turno.
    state.turnNumber += 1;
    const again = state.players[state.activePlayerId];
    if (again && !again.eliminated) {
      again.turnsTaken = (again.turnsTaken ?? 0) + 1;
      executeRefreshPhase(state, again.playerId, now);
      executeDrawPhase(state, again.playerId, now);
      if (state.winnerId) return;
      executeDonPhase(state, again.playerId, now);
      state.phase = 'main';
      pushLog(state, `Turno ${state.turnNumber}: turno extra de ${again.name} (Main).`, 'system', now, again.playerId, true);
    }
    return;
  }
  const nextIdx = (currentIdx + 1) % total;
  state.activePlayerId = state.turnOrder[nextIdx];
  state.turnNumber += 1;

  const active = state.players[state.activePlayerId];
  if (!active || active.eliminated) return;

  if (!active.mulliganResolved) {
    // Janela própria do segundo jogador: o início do turno dele
    // (Refresh/Draw/DON!!) só roda depois da decisão de mulligan,
    // pra compra do turno não contaminar a mão inicial.
    state.pendingTurnStartPlayerId = active.playerId;
    state.phase = 'main';
    pushLog(
      state,
      `Turno ${state.turnNumber}: aguardando ${active.name} decidir o mulligan.`,
      'system',
      now,
      active.playerId,
      true,
    );
    return;
  }

  active.turnsTaken = (active.turnsTaken ?? 0) + 1;
  executeRefreshPhase(state, active.playerId, now);
  executeDrawPhase(state, active.playerId, now);
  if (state.winnerId) return;
  executeDonPhase(state, active.playerId, now);
  if (active.restDonAtNextMain) {
    active.restDonAtNextMain = false;
    if (active.activeDon > 0) {
      active.activeDon -= 1;
      active.restedDon += 1;
      pushLog(state, `${active.name} virou 1 DON!! ativo (efeito do oponente).`, 'warning', now, active.playerId, true);
    }
  }
  state.phase = 'main';
  pushLog(state, `Turno ${state.turnNumber}: ${active.name} (Main).`, 'system', now, active.playerId, true);
}

function clearBattlePowerMods(state: OpGameState): void {
  for (const c of Object.values(state.cards)) {
    c.battlePowerMod = 0;
  }
}

function applyLeaderDamageStep(state: OpGameState, now: number): void {
  const battle = state.pendingBattle;
  if (!battle) return;
  const defender = state.players[battle.defenderPlayerId];
  if (!defender) {
    clearBattlePowerMods(state);
    state.pendingBattle = null;
    return;
  }

  while (battle.remainingDamageHits > 0) {
    if (defender.zones.life.length === 0) {
      clearBattlePowerMods(state);
      state.pendingBattle = null;
      declareWinner(state, defender.playerId, 'Sofreu dano no Líder com 0 de Vida', now);
      return;
    }

    const lifeCardId = defender.zones.life.pop()!;
    const lifeCard = state.cards[lifeCardId];
    const lifeDef = lifeCard ? state.definitions[lifeCard.code] : undefined;
    battle.remainingDamageHits -= 1;

    if (!lifeCard || !lifeDef) continue;

    if (battle.banish) {
      sendCardToTrash(state, lifeCard);
      pushLog(
        state,
        `Banish! Carta de Vida (${lifeDef.name}) foi direto para o Trash de ${defender.name}.`,
        'combat',
        now,
        battle.attackerPlayerId,
        true,
      );
      continue;
    }

    if (lifeDef.triggerText && hasOpTriggerEffect(lifeDef)) {
      battle.step = 'trigger';
      battle.triggerCardInstanceId = lifeCardId;
      pushLog(
        state,
        `Vida de ${defender.name} revelou Trigger disponível! (${lifeDef.name})`,
        'combat',
        now,
        defender.playerId,
        true,
      );
      return;
    }

    if (lifeDef.triggerText) {
      // Trigger sem efeito mapeado/derivado: nunca abrir janela que só
      // jogaria a carta no Trash. Ela vai pra mão, como manda a regra base.
      removeFromAllZones(state, lifeCardId);
      lifeCard.zone = 'hand';
      defender.zones.hand.push(lifeCardId);
      pushLog(
        state,
        `${defender.name} sofreu 1 de dano e adicionou ${lifeDef.name} à mão (Trigger sem efeito mapeado — não ativável).`,
        'combat',
        now,
        defender.playerId,
      );
      continue;
    }

    removeFromAllZones(state, lifeCardId);
    lifeCard.zone = 'hand';
    defender.zones.hand.push(lifeCardId);
    pushLog(
      state,
      `${defender.name} sofreu 1 de dano e adicionou a carta de Vida à mão.`,
      'combat',
      now,
      defender.playerId,
    );
  }

  clearBattlePowerMods(state);
  state.pendingBattle = null;
}

function placeLifeCards(state: OpGameState, player: OpPlayerState): void {
  if (player.lifePlaced) return;
  const leaderDef = state.definitions[player.leaderCode];
  const lifeCount = Math.max(1, leaderDef?.life ?? 5);
  for (let i = 0; i < lifeCount; i++) {
    const cid = player.zones.deck.pop();
    if (!cid) break;
    const card = state.cards[cid];
    if (!card) continue;
    removeFromAllZones(state, cid);
    card.zone = 'life';
    player.zones.life.push(cid);
  }
  player.lifePlaced = true;
}

function startFirstTurn(state: OpGameState, now: number): void {
  if (state.firstTurnStarted || !state.activePlayerId) return;
  state.firstTurnStarted = true;
  const first = state.players[state.activePlayerId];
  if (first) first.turnsTaken = Math.max(1, first.turnsTaken ?? 0);
  // Turn 1 official rule: 1st player gets +1 DON!!, NO draw, cannot attack.
  executeDonPhase(state, state.activePlayerId, now);
  state.phase = 'main';
  const starterName = state.players[state.activePlayerId]?.name ?? 'Jogador';
  pushLog(
    state,
    state.mode === 'goldfish'
      ? `One Piece Solo (Goldfish) iniciado! Turno 1: ${starterName} (+1 DON!!, sem compra, sem ataque).`
      : `Partida One Piece 1×1 iniciada! Turno 1: ${starterName} (+1 DON!!, sem compra, sem ataque).`,
    'system',
    now,
    state.activePlayerId,
    true,
  );
}

/**
 * Fecha o setup de um jogador após a decisão de mulligan: coloca a Vida
 * dele (só agora, ordem oficial) e destrava o que estava esperando —
 * o Turno 1, se ele é o primeiro jogador, ou o início do turno dele,
 * se o oponente já jogou e passou a vez.
 */
function resolvePlayerSetup(state: OpGameState, player: OpPlayerState, now: number): void {
  placeLifeCards(state, player);
  if (player.playerId === state.turnOrder[0] && !state.firstTurnStarted) {
    startFirstTurn(state, now);
    return;
  }
  if (state.pendingTurnStartPlayerId === player.playerId) {
    state.pendingTurnStartPlayerId = null;
    executeRefreshPhase(state, player.playerId, now);
    executeDrawPhase(state, player.playerId, now);
    if (state.winnerId) return;
    executeDonPhase(state, player.playerId, now);
    state.phase = 'main';
    pushLog(state, `Turno ${state.turnNumber}: ${player.name} (Main).`, 'system', now, player.playerId, true);
  }
}

export function createInitialOpState(params: {
  seats: LobbySeat[];
  decksByPlayerId: Record<string, OpSavedDeck>;
  mode?: 'multiplayer' | 'bots' | 'goldfish';
  now?: number;
  rng?: () => number;
}): OpGameState {
  const now = params.now ?? Date.now();
  const rng = params.rng ?? Math.random;
  const hasBots = params.seats.some((s) => s.isBot);
  const mode =
    params.mode ??
    (params.seats.length === 1 ? 'goldfish' : hasBots ? 'bots' : 'multiplayer');

  const state: OpGameState = {
    mode,
    turnNumber: 1,
    turnOrder: params.seats.map((s) => s.playerId),
    activePlayerId: params.seats[0]?.playerId ?? '',
    phase: 'main',
    players: {},
    definitions: {},
    cards: {},
    pendingBattle: null,
    pendingSearch: null,
    blockerLockedPlayerIds: [],
    blockerLockAttackerIds: [],
    lastToast: null,
    botActionsInTurn: 0,
    log: [],
    undoStack: [],
    winnerId: null,
    firstTurnStarted: false,
    pendingTurnStartPlayerId: null,
    nextInstanceSeq: 0,
  };

  for (const seat of params.seats) {
    const deck = params.decksByPlayerId[seat.playerId];
    if (!deck) {
      throw new Error(`Deck de One Piece ausente para "${seat.name}".`);
    }

    const validation = validateOpSavedDeck(deck);
    if (!validation.valid) {
      const reasons = validation.issues
        .filter((i) => i.level === 'error')
        .map((i) => i.message)
        .join(' ');
      throw new Error(`Deck "${deck.name}" inválido para One Piece: ${reasons}`);
    }

    for (const [code, def] of Object.entries(deck.definitions)) {
      if (!state.definitions[code]) {
        // Completa Counter/Trigger derivados do texto (deck salvo antigo
        // incluso) pra engine, bot e UI enxergarem a mesma definição.
        state.definitions[code] = enrichOpCardDefinition(def);
      }
    }

    const leaderDef = state.definitions[deck.leaderCode];
    if (!leaderDef || leaderDef.category !== 'leader') {
      throw new Error(`Líder inválido no deck "${deck.name}".`);
    }

    const player: OpPlayerState = {
      playerId: seat.playerId,
      name: seat.name,
      isBot: seat.isBot,
      botArchetype: seat.botArchetype,
      deckName: deck.name,
      leaderCode: leaderDef.code,
      // Bot mantém a mão (sem mulligan) — decisão já tomada no setup.
      mulliganResolved: seat.isBot,
      mulligansTaken: 0,
      lifePlaced: false,
      activeDon: 0,
      restedDon: 0,
      donDeckCount: getOpDonDeckSize(leaderDef.code),
      donDeckSize: getOpDonDeckSize(leaderDef.code),
      turnsTaken: 0,
      eliminated: false,
      zones: {
        deck: [],
        hand: [],
        leader: [],
        characters: [],
        stage: [],
        life: [],
        trash: [],
      },
    };

    const leaderInstanceId = nextId(state, 'opL');
    state.cards[leaderInstanceId] = {
      instanceId: leaderInstanceId,
      code: leaderDef.code,
      ownerId: seat.playerId,
      zone: 'leader',
      rested: false,
      attachedDon: 0,
      playedOnTurn: 0,
      tempPowerMod: 0,
      battlePowerMod: 0,
    };
    player.zones.leader.push(leaderInstanceId);

    const deckIds: string[] = [];
    for (const entry of deck.entries) {
      // Validação acima já recusou carta desconhecida/Líder no deck:
      // nada é ignorado em silêncio aqui.
      const def = state.definitions[entry.code];
      if (!def || def.category === 'leader') continue;
      for (let i = 0; i < entry.quantity; i++) {
        const instanceId = nextId(state, 'opc');
        state.cards[instanceId] = {
          instanceId,
          code: def.code,
          ownerId: seat.playerId,
          zone: 'deck',
          rested: false,
          attachedDon: 0,
          playedOnTurn: 0,
          tempPowerMod: 0,
          battlePowerMod: 0,
        };
        deckIds.push(instanceId);
      }
    }

    player.zones.deck = shuffleArray(deckIds, rng);
    state.players[seat.playerId] = player;

    // Setup oficial: comprar 5 → mulligan → só depois a Vida.
    drawCardsInternal(state, seat.playerId, OP_STARTING_HAND, now);
  }

  // Bots já decidiram (mantêm a mão): Vida deles entra agora. Humanos
  // colocam a Vida ao decidir, cada um na sua janela — o segundo
  // jogador não perde o mulligan se o primeiro começar a jogar.
  for (const player of Object.values(state.players)) {
    if (player.mulliganResolved) placeLifeCards(state, player);
  }

  const firstPlayer = state.players[state.turnOrder[0]];
  if (firstPlayer?.mulliganResolved) {
    startFirstTurn(state, now);
  } else {
    pushLog(
      state,
      'Setup: decida o mulligan da mão inicial (a Vida entra depois da decisão).',
      'system',
      now,
      state.activePlayerId,
      true,
    );
  }

  return state;
}

export function applyOpAction(
  prevState: OpGameState,
  actorId: string,
  action: OpAction,
  now = Date.now(),
  rng: () => number = Math.random,
): GameActionResult<OpGameState> {
  if (action.type === 'undo') {
    if (prevState.undoStack.length === 0) {
      return { ok: false, state: prevState, error: 'Nada para desfazer.' };
    }
    // Multiplayer: só desfaz a própria última ação, e nunca o fim da
    // partida. Contra bot/Goldfish o undo segue livre (sandbox).
    if (prevState.mode === 'multiplayer') {
      if (prevState.winnerId) {
        return { ok: false, state: prevState, error: 'A partida já terminou — não dá para desfazer.' };
      }
      const top = prevState.undoStack[prevState.undoStack.length - 1];
      if (top.actorId !== actorId) {
        return {
          ok: false,
          state: prevState,
          error: 'Só dá para desfazer a sua própria última ação (o oponente já agiu).',
        };
      }
    }
    const nextStack = [...prevState.undoStack];
    const entry = nextStack.pop()!;
    const restored = JSON.parse(entry.snapshot) as OpGameState;
    restored.undoStack = nextStack;
    pushLog(restored, `${prevState.players[actorId]?.name ?? 'Jogador'} desfez a última ação.`, 'warning', now, actorId, true);
    return { ok: true, state: restored };
  }

  if (prevState.winnerId) {
    return { ok: false, state: prevState, error: 'A partida já terminou.' };
  }

  const actorCheck = prevState.players[actorId];
  if (!actorCheck) {
    return { ok: false, state: prevState, error: 'Jogador inválido nesta partida.' };
  }

  const undoSnapshot = cloneForUndo(prevState);
  const state = JSON.parse(undoSnapshot) as OpGameState;
  state.undoStack = [...prevState.undoStack, { actorId, snapshot: undoSnapshot }];
  if (state.undoStack.length > MAX_UNDO_STACK) {
    state.undoStack.splice(0, state.undoStack.length - MAX_UNDO_STACK);
  }

  const player = state.players[actorId];
  if (player.isBot) {
    state.botActionsInTurn += 1;
  }

  if (
    !player.mulliganResolved &&
    action.type !== 'mulligan' &&
    action.type !== 'keep_hand' &&
    action.type !== 'concede'
  ) {
    return {
      ok: false,
      state: prevState,
      error: 'Decida o mulligan da mão inicial antes de jogar.',
    };
  }

  switch (action.type) {
    case 'keep_hand': {
      if (player.mulliganResolved) {
        return { ok: false, state: prevState, error: 'Mulligan já decidido.' };
      }
      player.mulliganResolved = true;
      pushLog(state, `${player.name} manteve a mão inicial.`, 'info', now, actorId);
      resolvePlayerSetup(state, player, now);
      return { ok: true, state };
    }

    case 'mulligan': {
      // Janela própria: vale até o jogador decidir, mesmo que o
      // oponente já tenha jogado e passado o turno.
      if (player.mulliganResolved || player.mulligansTaken >= 1) {
        return { ok: false, state: prevState, error: 'Mulligan opcional só está disponível 1 vez no início.' };
      }
      if (state.pendingBattle || state.pendingSearch) {
        return { ok: false, state: prevState, error: 'Resolva a batalha/busca atual antes do mulligan.' };
      }
      const returned = [...player.zones.hand];
      player.zones.hand = [];
      for (const cid of returned) {
        const c = state.cards[cid];
        if (!c) continue;
        c.zone = 'deck';
        player.zones.deck.push(cid);
      }
      player.zones.deck = shuffleArray(player.zones.deck, rng);
      player.mulligansTaken += 1;
      player.mulliganResolved = true;
      drawCardsInternal(state, actorId, OP_STARTING_HAND, now);
      pushLog(state, `${player.name} fez mulligan e comprou ${OP_STARTING_HAND} novas cartas.`, 'action', now, actorId, true);
      resolvePlayerSetup(state, player, now);
      return { ok: true, state };
    }

    case 'advance_phase': {
      if (state.pendingBattle) {
        return { ok: false, state: prevState, error: 'Resolva a batalha atual antes de avançar a fase.' };
      }
      if (state.pendingSearch) {
        return { ok: false, state: prevState, error: 'Resolva a busca no topo do deck primeiro.' };
      }
      if (state.activePlayerId !== actorId && state.mode !== 'goldfish') {
        return { ok: false, state: prevState, error: 'Apenas o jogador ativo pode avançar a fase.' };
      }

      if (state.phase === 'end') {
        startNextPlayerTurn(state, now);
        return { ok: true, state };
      }

      const phases = ['refresh', 'draw', 'don', 'main', 'end'] as const;
      const idx = phases.indexOf(state.phase);
      const nextPhase = phases[idx + 1] ?? 'end';
      state.phase = nextPhase;

      if (nextPhase === 'refresh') executeRefreshPhase(state, actorId, now);
      else if (nextPhase === 'draw') executeDrawPhase(state, actorId, now);
      else if (nextPhase === 'don') executeDonPhase(state, actorId, now);

      return { ok: true, state };
    }

    case 'pass_turn': {
      if (state.pendingBattle) {
        return { ok: false, state: prevState, error: 'Resolva a batalha atual antes de passar o turno.' };
      }
      if (state.pendingSearch) {
        return { ok: false, state: prevState, error: 'Resolva a busca no topo do deck antes de passar o turno.' };
      }
      if (state.activePlayerId !== actorId && state.mode !== 'goldfish') {
        return { ok: false, state: prevState, error: 'Não é o seu turno.' };
      }
      startNextPlayerTurn(state, now);
      return { ok: true, state };
    }

    case 'play_card': {
      if (state.pendingBattle) {
        return { ok: false, state: prevState, error: 'Resolva a batalha antes de jogar cartas.' };
      }
      if (state.pendingSearch) {
        return { ok: false, state: prevState, error: 'Resolva a busca no topo do deck antes de jogar cartas.' };
      }
      if (state.activePlayerId !== actorId && state.mode !== 'goldfish') {
        return { ok: false, state: prevState, error: 'Você só pode jogar cartas no seu turno.' };
      }
      if (state.phase !== 'main') {
        return { ok: false, state: prevState, error: 'Cartas só podem ser jogadas na fase Main.' };
      }
      const card = state.cards[action.cardInstanceId];
      const def = card ? state.definitions[card.code] : undefined;
      if (!card || !def || card.ownerId !== actorId || card.zone !== 'hand' || !player.zones.hand.includes(card.instanceId)) {
        return { ok: false, state: prevState, error: 'Carta não encontrada na sua mão.' };
      }
      if (isOpCounterOnlyEvent(def)) {
        return { ok: false, state: prevState, error: `${def.name} é um Event só de [Counter] (use durante a defesa).` };
      }
      const playCost = getOpPlayCost(state, actorId, def);
      if (
        def.category === 'character' &&
        player.cannotPlayCharactersUntilTurn !== undefined &&
        player.cannotPlayCharactersUntilTurn >= state.turnNumber
      ) {
        return { ok: false, state: prevState, error: 'Você não pode jogar Characters neste turno (efeito).' };
      }
      if (player.activeDon < playCost) {
        return {
          ok: false,
          state: prevState,
          error: `DON!! insuficiente para ${def.name} (custo: ${playCost}, ativos: ${player.activeDon}).`,
        };
      }

      if (def.category === 'character' && player.zones.characters.length >= OP_MAX_CHARACTERS) {
        const replaceId = action.replaceInstanceId;
        if (!replaceId || !player.zones.characters.includes(replaceId)) {
          return {
            ok: false,
            state: prevState,
            error: `Limite de ${OP_MAX_CHARACTERS} Characters atingido. Escolha um Character para enviar ao Trash.`,
          };
        }
        const replaced = state.cards[replaceId];
        if (replaced) {
          const rName = state.definitions[replaced.code]?.name ?? 'Character';
          sendCardToTrash(state, replaced);
          pushLog(state, `${player.name} enviou ${rName} ao Trash para abrir espaço.`, 'action', now, actorId);
        }
      }

      player.activeDon -= playCost;
      player.restedDon += playCost;
      removeFromAllZones(state, card.instanceId);

      if (def.category === 'character') {
        card.zone = 'characters';
        card.rested = false;
        card.playedOnTurn = state.turnNumber;
        card.attachedDon = 0;
        card.tempPowerMod = 0;
        card.battlePowerMod = 0;
        card.activatedThisTurn = [];
        player.zones.characters.push(card.instanceId);
        pushLog(state, `${player.name} jogou ${def.name} (Custo ${playCost}).`, 'action', now, actorId, player.isBot);
        runOpAbilities(state, actorId, card, 'on_play', now, action.targetInstanceId);
      } else if (def.category === 'stage') {
        for (const oldId of [...player.zones.stage]) {
          const oldStage = state.cards[oldId];
          if (oldStage) sendCardToTrash(state, oldStage);
        }
        card.zone = 'stage';
        card.rested = false;
        card.playedOnTurn = state.turnNumber;
        card.activatedThisTurn = [];
        player.zones.stage.push(card.instanceId);
        pushLog(state, `${player.name} baixou o Stage ${def.name}.`, 'action', now, actorId, player.isBot);
        runOpAbilities(state, actorId, card, 'on_play', now, action.targetInstanceId);
      } else if (def.category === 'event') {
        card.zone = 'trash';
        player.zones.trash.push(card.instanceId);
        const onPlayAbilities = getCardAbilitiesForTiming(def, 'on_play');
        pushLog(
          state,
          onPlayAbilities.length > 0
            ? `${player.name} usou o Event ${def.name}!`
            : `${player.name} usou o Event ${def.name} (efeito [Main] sem mapeamento automático — resolva manualmente).`,
          'action',
          now,
          actorId,
          true,
        );
        runOpAbilities(state, actorId, card, 'on_play', now, action.targetInstanceId);
      }

      return { ok: true, state };
    }

    case 'activate_effect': {
      const card = state.cards[action.cardInstanceId];
      const def = card ? state.definitions[card.code] : undefined;
      if (!card || !def) {
        return { ok: false, state: prevState, error: 'Carta não encontrada.' };
      }
      const abilities = getActivateMainAbilities(def);
      const ability = action.effectId
        ? abilities.find((a) => a.id === action.effectId)
        : abilities[0];
      if (!ability) {
        return { ok: false, state: prevState, error: `${def.name} não possui efeito [Activate: Main] mapeado.` };
      }
      const check = canActivateMainAbility(state, actorId, card, ability);
      if (!check.ok) {
        return { ok: false, state: prevState, error: check.reason };
      }

      if (!payOpSpecCosts(state, actorId, ability, card, now)) {
        return { ok: false, state: prevState, error: 'Custo do efeito não pagável agora.' };
      }
      card.activatedThisTurn = [...(card.activatedThisTurn ?? []), ability.id];

      pushLog(
        state,
        `${player.name} ativou ${def.name}${ability.label ? ` (${ability.label})` : ''}.`,
        'action',
        now,
        actorId,
        true,
      );
      applyOpEffects(state, actorId, ability.effects, def.name, now, {
        sourceCardId: card.instanceId,
        targetInstanceId: action.targetInstanceId,
      });
      return { ok: true, state };
    }

    case 'resolve_search': {
      const search = state.pendingSearch;
      if (!search || search.playerId !== actorId) {
        return { ok: false, state: prevState, error: 'Nenhuma busca pendente para você.' };
      }

      const chosenId = action.chosenCardInstanceId;
      if (chosenId !== null && !search.eligibleCardIds.includes(chosenId)) {
        return { ok: false, state: prevState, error: 'Carta escolhida não é válida para este filtro.' };
      }

      if (chosenId) {
        const chosen = state.cards[chosenId];
        if (chosen) {
          player.zones.deck = player.zones.deck.filter((cid) => cid !== chosenId);
          chosen.zone = 'hand';
          player.zones.hand.push(chosenId);
          pushLog(
            state,
            `${player.name} adicionou ${state.definitions[chosen.code]?.name ?? 'carta'} à mão (${search.sourceCardName}).`,
            'action',
            now,
            actorId,
          );
        }
        const picksLeft = (search.picksRemaining ?? 1) - 1;
        const remainingEligible = search.eligibleCardIds.filter((cid) => cid !== chosenId);
        if (picksLeft > 0 && remainingEligible.length > 0) {
          state.pendingSearch = {
            ...search,
            cardIds: search.cardIds.filter((cid) => cid !== chosenId),
            eligibleCardIds: remainingEligible,
            picksRemaining: picksLeft,
          };
          return { ok: true, state };
        }
      }

      // Remove revealed cards from deck first
      const revealedSet = new Set(search.cardIds);
      player.zones.deck = player.zones.deck.filter((cid) => !revealedSet.has(cid));

      if (!chosenId) {
        pushLog(
          state,
          `${player.name} não escolheu carta (${search.sourceCardName}); todas foram ao fundo do deck.`,
          'info',
          now,
          actorId,
        );
      }

      // Place remaining cards at the bottom of the deck (index 0)
      for (const cid of search.cardIds) {
        if (cid === chosenId) continue;
        const c = state.cards[cid];
        if (c) {
          c.zone = 'deck';
          player.zones.deck.unshift(cid);
        }
      }

      state.pendingSearch = null;
      // Busca que esvazia o deck (escolheu a última carta) = deck-out.
      checkDeckOut(state, now);
      return { ok: true, state };
    }

    case 'attach_don': {
      if (state.pendingBattle) {
        return { ok: false, state: prevState, error: 'Resolva a batalha antes de anexar DON!!.' };
      }
      if (state.pendingSearch) {
        return { ok: false, state: prevState, error: 'Resolva a busca no topo do deck antes de anexar DON!!.' };
      }
      if (state.activePlayerId !== actorId && state.mode !== 'goldfish') {
        return { ok: false, state: prevState, error: 'Você só pode anexar DON!! no seu turno.' };
      }
      if (state.phase !== 'main') {
        return { ok: false, state: prevState, error: 'DON!! só podem ser anexados na fase Main.' };
      }
      const target = state.cards[action.targetInstanceId];
      if (!target || target.ownerId !== actorId || (target.zone !== 'leader' && target.zone !== 'characters')) {
        return { ok: false, state: prevState, error: 'Escolha seu Líder ou um Character seu em jogo.' };
      }
      const count = Math.max(1, Math.floor(action.count ?? 1));
      if (player.activeDon < count) {
        return { ok: false, state: prevState, error: `DON!! ativos insuficientes (ativos: ${player.activeDon}).` };
      }
      player.activeDon -= count;
      target.attachedDon += count;
      const tName = state.definitions[target.code]?.name ?? 'carta';
      pushLog(
        state,
        `${player.name} anexou +${count} DON!! em ${tName} (+${count * OP_DON_POWER_BONUS} poder).`,
        'action',
        now,
        actorId,
      );
      return { ok: true, state };
    }

    case 'declare_attack': {
      const attacker = state.cards[action.attackerInstanceId];
      const attDef = attacker ? state.definitions[attacker.code] : undefined;
      if (!attacker || !attDef) {
        return { ok: false, state: prevState, error: 'Atacante não encontrado.' };
      }
      if (state.pendingSearch) {
        return { ok: false, state: prevState, error: 'Resolva a busca no topo do deck antes de atacar.' };
      }
      const check = canCardAttack(state, actorId, attacker);
      if (!check.ok) {
        return { ok: false, state: prevState, error: check.reason };
      }

      if (state.mode === 'goldfish') {
        attacker.rested = true;
        runOpAbilities(state, actorId, attacker, 'when_attacking', now);
        pushLog(
          state,
          `${attDef.name} atacou (${getEffectivePower(state, attacker, attDef)}) — modo Goldfish.`,
          'combat',
          now,
          actorId,
          true,
        );
        return { ok: true, state };
      }

      const legalTargets = getLegalAttackTargets(state, actorId);
      const target = legalTargets.find((t) => t.instanceId === action.targetInstanceId);
      if (!target) {
        return { ok: false, state: prevState, error: 'Alvo inválido (escolha o Líder ou um Character virado do oponente).' };
      }
      const targetDef = state.definitions[target.code];
      const defenderId = target.ownerId;

      // [Rush: Character] não ataca o Líder no turno em que entra.
      if (
        target.zone === 'leader' &&
        attacker.zone === 'characters' &&
        attacker.playedOnTurn >= state.turnNumber &&
        !attDef.keywords.includes('rush') &&
        !(attDef.code === 'OP15-067' && getOpDonOnField(state, actorId) <= 6) &&
        !(attDef.code === 'EB02-061' &&
          (state.definitions[player.leaderCode]?.colors.length ?? 0) >= 2 &&
          getOpDonOnField(state, target.ownerId) >= 5)
      ) {
        return {
          ok: false,
          state: prevState,
          error: `${attDef.name} tem [Rush: Character]: no turno em que entra só ataca Characters.`,
        };
      }

      attacker.rested = true;
      runOpAbilities(state, actorId, attacker, 'when_attacking', now);

      const battle: OpPendingBattle = {
        attackerPlayerId: actorId,
        defenderPlayerId: defenderId,
        attackerInstanceId: attacker.instanceId,
        targetInstanceId: target.instanceId,
        step: 'blocker',
        blockerDeclaredId: null,
        counterPowerAdded: 0,
        counterCardsUsed: [],
        triggerCardInstanceId: null,
        remainingDamageHits: attDef.keywords.includes('double_attack') ? 2 : 1,
        banish: attDef.keywords.includes('banish'),
      };

      const blockers = getLegalBlockers(state, defenderId, battle);
      battle.step = blockers.length > 0 ? 'blocker' : 'counter';
      state.pendingBattle = battle;

      pushLog(
        state,
        `${player.name}: ${attDef.name} (${getEffectivePower(state, attacker, attDef)}) atacou ${targetDef?.name ?? 'alvo'}!`,
        'combat',
        now,
        actorId,
        true,
      );
      return { ok: true, state };
    }

    case 'declare_blocker': {
      const battle = state.pendingBattle;
      if (!battle || battle.step !== 'blocker') {
        return { ok: false, state: prevState, error: 'Não está na janela de Blocker.' };
      }
      if (battle.defenderPlayerId !== actorId) {
        return { ok: false, state: prevState, error: 'Apenas o defensor pode declarar Blocker.' };
      }
      if (action.blockerInstanceId) {
        const blockers = getLegalBlockers(state, actorId, battle);
        const blocker = blockers.find((b) => b.instanceId === action.blockerInstanceId);
        if (!blocker) {
          return { ok: false, state: prevState, error: 'Blocker inválido ou já virado.' };
        }
        blocker.rested = true;
        battle.blockerDeclaredId = blocker.instanceId;
        battle.targetInstanceId = blocker.instanceId;
        const bName = state.definitions[blocker.code]?.name ?? 'Blocker';
        pushLog(state, `${player.name} bloqueou com ${bName}!`, 'combat', now, actorId, true);
      } else {
        pushLog(state, `${player.name} não declarou Blocker.`, 'info', now, actorId);
      }
      battle.step = 'counter';
      return { ok: true, state };
    }

    case 'use_counter': {
      const battle = state.pendingBattle;
      if (!battle || battle.step !== 'counter') {
        return { ok: false, state: prevState, error: 'Não está na janela de Counter.' };
      }
      if (battle.defenderPlayerId !== actorId) {
        return { ok: false, state: prevState, error: 'Apenas o defensor pode usar Counter.' };
      }
      const card = state.cards[action.cardInstanceId];
      const def = card ? state.definitions[card.code] : undefined;
      if (!card || !def || card.ownerId !== actorId || card.zone !== 'hand' || !player.zones.hand.includes(card.instanceId)) {
        return { ok: false, state: prevState, error: 'Carta de Counter não encontrada na mão.' };
      }

      const target = state.cards[battle.targetInstanceId];
      if (!target) {
        return { ok: false, state: prevState, error: 'Alvo da batalha indisponível.' };
      }

      const counterEventPower = getOpCounterEventPower(def);
      if (def.category === 'event' && counterEventPower > 0) {
        const targetDef = state.definitions[target.code];
        if (def.counterEventTargetName && targetDef?.name !== def.counterEventTargetName) {
          return {
            ok: false, state: prevState,
            error: `${def.name} só dá Counter para [${def.counterEventTargetName}].`,
          };
        }
        if (
          def.counterEventTargetTraitIncludes &&
          !targetDef?.traits.some((t) =>
            t.toLowerCase().includes(def.counterEventTargetTraitIncludes!.toLowerCase()),
          )
        ) {
          return {
            ok: false, state: prevState,
            error: `${def.name} só dá Counter para {${def.counterEventTargetTraitIncludes}}.`,
          };
        }
        if (player.activeDon < def.cost) {
          return {
            ok: false,
            state: prevState,
            error: `DON!! insuficiente para ${def.name} (custo: ${def.cost}, ativos: ${player.activeDon}).`,
          };
        }
        if (
          def.counterEventDonMinus &&
          getOpDonOnField(state, actorId) - def.cost < def.counterEventDonMinus
        ) {
          return {
            ok: false, state: prevState,
            error: `${def.name} requer DON!! -${def.counterEventDonMinus} além do custo.`,
          };
        }
        player.activeDon -= def.cost;
        player.restedDon += def.cost;
        if (def.counterEventDonMinus) {
          deductDonMinus(state, actorId, def.counterEventDonMinus);
        }
        sendCardToTrash(state, card);
        target.battlePowerMod += counterEventPower;
        battle.counterPowerAdded += counterEventPower;
        battle.counterCardsUsed.push(card.instanceId);
        pushLog(
          state,
          `${player.name} usou ${def.name} (+${counterEventPower} Counter)!`,
          'combat',
          now,
          actorId,
          true,
        );
        applyOpEffects(state, actorId, def.counterEventEffects, def.name, now, {
          battleTargetId: target.instanceId,
        });
        return { ok: true, state };
      }

      const handCounter = getOpHandCounterValue(state, actorId, def);
      if (def.category !== 'event' && handCounter > 0) {
        sendCardToTrash(state, card);
        target.battlePowerMod += handCounter;
        battle.counterPowerAdded += handCounter;
        battle.counterCardsUsed.push(card.instanceId);
        pushLog(
          state,
          `${player.name} descartou ${def.name} (+${handCounter} Counter).`,
          'combat',
          now,
          actorId,
        );
        return { ok: true, state };
      }

      return { ok: false, state: prevState, error: `${def.name} não possui valor de Counter.` };
    }

    case 'pass_counter': {
      const battle = state.pendingBattle;
      if (!battle || battle.step !== 'counter') {
        return { ok: false, state: prevState, error: 'Não está na janela de Counter.' };
      }
      if (battle.defenderPlayerId !== actorId) {
        return { ok: false, state: prevState, error: 'Apenas o defensor pode resolver a etapa de Counter.' };
      }

      const attacker = state.cards[battle.attackerInstanceId];
      const attDef = attacker ? state.definitions[attacker.code] : undefined;
      const target = state.cards[battle.targetInstanceId];
      const targetDef = target ? state.definitions[target.code] : undefined;
      if (!attacker || !attDef || !target || !targetDef) {
        clearBattlePowerMods(state);
        state.pendingBattle = null;
        return { ok: true, state };
      }

      const attPower = getEffectivePower(state, attacker, attDef);
      const defPower = getEffectivePower(state, target, targetDef);

      if (attPower < defPower) {
        pushLog(
          state,
          battle.counterCardsUsed.length > 0
            ? `${targetDef.name} (${defPower}) defendeu com Counter e sobreviveu ao ataque de ${attDef.name} (${attPower})!`
            : `${targetDef.name} (${defPower}) resistiu ao ataque de ${attDef.name} (${attPower})!`,
          'combat',
          now,
          actorId,
          true,
        );
        clearBattlePowerMods(state);
        state.pendingBattle = null;
        return { ok: true, state };
      }

      if (target.zone === 'characters') {
        koCharacterInternal(state, target, now);
        pushLog(
          state,
          `${attDef.name} (${attPower}) fez K.O. em ${targetDef.name} (${defPower})!`,
          'combat',
          now,
          battle.attackerPlayerId,
          true,
        );
        clearBattlePowerMods(state);
        state.pendingBattle = null;
        return { ok: true, state };
      }

      // Target is Leader -> deal Life damage
      applyLeaderDamageStep(state, now);
      return { ok: true, state };
    }

    case 'resolve_trigger': {
      const battle = state.pendingBattle;
      if (!battle || battle.step !== 'trigger' || !battle.triggerCardInstanceId) {
        return { ok: false, state: prevState, error: 'Nenhum Trigger pendente para resolver.' };
      }
      if (battle.defenderPlayerId !== actorId) {
        return { ok: false, state: prevState, error: 'Apenas o defensor pode resolver o Trigger.' };
      }
      const lifeCardId = battle.triggerCardInstanceId;
      const lifeCard = state.cards[lifeCardId];
      const lifeDef = lifeCard ? state.definitions[lifeCard.code] : undefined;
      battle.triggerCardInstanceId = null;

      if (lifeCard && lifeDef) {
        const triggerAbilities = getCardAbilitiesForTiming(lifeDef, 'trigger');
        if (action.activate && triggerAbilities.length > 0) {
          const allEffects = triggerAbilities.flatMap((ab) => ab.effects);
          const wantsPlaySelf = allEffects.some((e) => e.type === 'play_self');
          pushLog(state, `${player.name} ativou o Trigger de ${lifeDef.name}!`, 'combat', now, actorId, true);
          if (wantsPlaySelf && lifeDef.category === 'character'
            && player.zones.characters.length < OP_MAX_CHARACTERS) {
            removeFromAllZones(state, lifeCardId);
            lifeCard.zone = 'characters';
            lifeCard.rested = false;
            lifeCard.playedOnTurn = state.turnNumber;
            lifeCard.attachedDon = 0;
            lifeCard.tempPowerMod = 0;
            lifeCard.battlePowerMod = 0;
            lifeCard.activatedThisTurn = [];
            player.zones.characters.push(lifeCardId);
            pushLog(state, `${lifeDef.name} entrou em jogo pelo Trigger!`, 'combat', now, actorId, true);
            runOpAbilities(state, actorId, lifeCard, 'on_play', now);
          } else if (wantsPlaySelf) {
            // Campo cheio: não perde a carta — vai pra mão.
            removeFromAllZones(state, lifeCardId);
            lifeCard.zone = 'hand';
            player.zones.hand.push(lifeCardId);
            pushLog(
              state,
              `Campo cheio (${OP_MAX_CHARACTERS} Characters): ${lifeDef.name} foi para a mão em vez de entrar pelo Trigger.`,
              'warning',
              now,
              actorId,
              true,
            );
          } else {
            sendCardToTrash(state, lifeCard);
          }
          for (const ab of triggerAbilities) {
            if (!opConditionMet(state, actorId, ab.condition, lifeCard.instanceId)) continue;
            if (!payOpSpecCosts(state, actorId, ab, lifeCard, now)) continue;
            applyOpEffects(
              state,
              actorId,
              ab.effects.filter((e) => e.type !== 'play_self'),
              lifeDef.name,
              now,
              { sourceCardId: lifeCard.instanceId },
            );
          }
        } else {
          // Sem efeito mapeado (ou jogador recusou): a carta vai pra mão,
          // nunca pro Trash sem efeito.
          removeFromAllZones(state, lifeCardId);
          lifeCard.zone = 'hand';
          player.zones.hand.push(lifeCardId);
          pushLog(
            state,
            action.activate
              ? `${player.name} adicionou ${lifeDef.name} à mão (Trigger sem efeito mapeado — não ativável).`
              : `${player.name} adicionou ${lifeDef.name} à mão sem ativar Trigger.`,
            'info',
            now,
            actorId,
          );
        }
      }

      if (battle.remainingDamageHits > 0 && !state.winnerId) {
        applyLeaderDamageStep(state, now);
      } else {
        clearBattlePowerMods(state);
        state.pendingBattle = null;
      }
      return { ok: true, state };
    }

    case 'concede': {
      declareWinner(state, actorId, 'Desistiu da partida', now);
      return { ok: true, state };
    }
  }
}

export function sanitizeOpStateForPlayer(state: OpGameState, viewerId: string): SanitizedOpState {
  const players: Record<string, SanitizedOpPlayerState> = {};
  const visibleCardIds = new Set<string>();
  const visibleCodes = new Set<string>();

  for (const [pid, p] of Object.entries(state.players)) {
    const isSelf = pid === viewerId;
    const visibleHand = isSelf ? [...p.zones.hand] : [];

    for (const cid of p.zones.leader) visibleCardIds.add(cid);
    for (const cid of p.zones.characters) visibleCardIds.add(cid);
    for (const cid of p.zones.stage) visibleCardIds.add(cid);
    for (const cid of p.zones.trash) visibleCardIds.add(cid);
    for (const cid of visibleHand) visibleCardIds.add(cid);

    players[pid] = {
      playerId: p.playerId,
      name: p.name,
      isBot: p.isBot,
      botArchetype: p.botArchetype,
      deckName: p.deckName,
      leaderCode: p.leaderCode,
      mulliganResolved: p.mulliganResolved,
      mulligansTaken: p.mulligansTaken,
      lifePlaced: p.lifePlaced,
      activeDon: p.activeDon,
      restedDon: p.restedDon,
      donDeckCount: p.donDeckCount,
      donDeckSize: p.donDeckSize,
      turnsTaken: p.turnsTaken,
      eliminated: p.eliminated,
      eliminationReason: p.eliminationReason,
      zones: {
        leader: [...p.zones.leader],
        characters: [...p.zones.characters],
        stage: [...p.zones.stage],
        trash: [...p.zones.trash],
        hand: visibleHand,
      },
      deckCount: p.zones.deck.length,
      handCount: p.zones.hand.length,
      lifeCount: p.zones.life.length,
    };
  }

  let pendingBattle = state.pendingBattle ? { ...state.pendingBattle, counterCardsUsed: [...state.pendingBattle.counterCardsUsed] } : null;
  if (pendingBattle) {
    if (pendingBattle.triggerCardInstanceId) {
      if (pendingBattle.defenderPlayerId === viewerId) {
        visibleCardIds.add(pendingBattle.triggerCardInstanceId);
      } else {
        pendingBattle.triggerCardInstanceId = null;
      }
    }
  }

  const pendingSearch =
    state.pendingSearch && state.pendingSearch.playerId === viewerId
      ? {
          ...state.pendingSearch,
          cardIds: [...state.pendingSearch.cardIds],
          eligibleCardIds: [...state.pendingSearch.eligibleCardIds],
        }
      : null;

  if (pendingSearch) {
    for (const cid of pendingSearch.cardIds) visibleCardIds.add(cid);
  }

  const cards: Record<string, OpCardInstance> = {};
  for (const cid of visibleCardIds) {
    const c = state.cards[cid];
    if (!c) continue;
    cards[cid] = { ...c };
    visibleCodes.add(c.code);
  }

  const definitions: Record<string, OpGameState['definitions'][string]> = {};
  for (const code of visibleCodes) {
    const def = state.definitions[code];
    if (def) definitions[code] = def;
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
    pendingBattle,
    pendingSearch,
    blockerLockedPlayerIds: [...(state.blockerLockedPlayerIds ?? [])],
    blockerLockAttackerIds: [...(state.blockerLockAttackerIds ?? [])],
    lastToast: state.lastToast ? { ...state.lastToast } : null,
    log: state.log.slice(-80),
    canUndo:
      state.undoStack.length > 0 &&
      (state.mode !== 'multiplayer' ||
        (!state.winnerId &&
          state.undoStack[state.undoStack.length - 1].actorId === viewerId)),
    winnerId: state.winnerId,
  };
}

export const onePieceGameAdapter: GameAdapter<OpGameState, SanitizedOpState, OpAction, OpSavedDeck> = {
  gameType: 'onepiece',
  minPlayers: 1,
  maxPlayers: 2,
  createInitialState: ({ seats, decksByPlayerId, now, rng }) =>
    createInitialOpState({ seats, decksByPlayerId, now, rng }),
  applyAction: (state, actorId, action, now, rng) =>
    applyOpAction(state, actorId, action, now, rng),
  sanitizeForPlayer: (state, viewerId) => sanitizeOpStateForPlayer(state, viewerId),
  needsBotStep: (state) => needsOpBotStep(state),
  decideBotAction: (state, botId) => decideNextOpBotAction(state, botId),
};
