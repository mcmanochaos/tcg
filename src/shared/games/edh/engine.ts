import { decideNextBotAction, needsBotStep } from './botAI.ts';
import { declareAttackers, declareBlockers, resolveCombatDamage } from './combat.ts';
import {
  executeEffectList,
  getExplicitTriggers,
  getLegalSpellTargets,
  getSpellTargetRequirement,
  getTargetDisplayName,
  isAuraCard,
  isCardInstantSpeed,
  isEquipmentCard,
  sendPermanentToGraveyardOrCommandZone,
  validateSpellTarget,
  type EffectContext,
} from './effects.ts';
import {
  applyAutoTapPlan,
  clearAllManaPools,
  computeAutoTapPlan,
  emptyManaPool,
  getManaSourceProfile,
} from './mana.ts';
import { getFormatConfig, type MagicFormatId } from './formats.ts';
import {
  allowsMultipleCopies,
  checkPlayerEliminations,
  getCommanderTaxExtraCost,
} from './rules.ts';
import { applyOraclePatterns } from './oraclePatterns.ts';
import { normalizeCardId } from './scryfall.ts';
import { TURN_PHASE_ORDER } from './types.ts';
import type { GameActionResult, GameAdapter } from '../../platform/adapter.ts';
import type { LobbySeat } from '../../platform/types.ts';
import type {
  ActivatedAbility,
  CardDefinition,
  CardEffect,
  CardInstance,
  EdhAction,
  EdhGameState,
  GameLogEntry,
  PlayerState,
  SanitizedEdhState,
  SanitizedPlayerState,
  SavedDeck,
  StackItem,
  TokenSpec,
  TriggerTiming,
  ZoneName,
} from './types.ts';

const MAX_UNDO_STACK = 15;
const MAX_LOG_ENTRIES = 160;
const ALL_ZONES: readonly ZoneName[] = [
  'library',
  'hand',
  'battlefield',
  'graveyard',
  'exile',
  'commandZone',
];

function removeCardFromAllZones(state: EdhGameState, instanceId: string): void {
  for (const p of Object.values(state.players)) {
    for (const z of ALL_ZONES) {
      if (p.zones[z].includes(instanceId)) {
        p.zones[z] = p.zones[z].filter((id) => id !== instanceId);
      }
    }
  }
}

export function findDuplicateNonTokenCards(state: EdhGameState): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const p of Object.values(state.players)) {
    for (const z of ALL_ZONES) {
      for (const instanceId of p.zones[z]) {
        if (state.cards[instanceId]?.isToken) continue;
        if (seen.has(instanceId)) {
          duplicates.add(instanceId);
        } else {
          seen.add(instanceId);
        }
      }
    }
  }
  return Array.from(duplicates);
}

function shuffleArray<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function nextId(state: EdhGameState, prefix: string): string {
  state.nextInstanceSeq += 1;
  return `${prefix}-${state.nextInstanceSeq}`;
}

function pushLog(
  state: EdhGameState,
  text: string,
  kind: GameLogEntry['kind'],
  timestamp: number,
  actorId?: string,
  emitToast = false,
): void {
  const id = nextId(state, 'log');
  state.log.push({
    id,
    timestamp,
    actorId,
    text,
    kind,
  });
  if (state.log.length > MAX_LOG_ENTRIES) {
    state.log.splice(0, state.log.length - MAX_LOG_ENTRIES);
  }
  if (emitToast || kind === 'commander' || kind === 'combat' || kind === 'warning') {
    state.lastToast = { id, text, kind };
  }
}

function cloneForUndo(state: EdhGameState): string {
  const { undoStack: _ignored, ...rest } = state;
  return JSON.stringify(rest);
}

function drawCardsInternal(state: EdhGameState, playerId: string, count: number): number {
  const player = state.players[playerId];
  if (!player) return 0;
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    const cardId = player.zones.library.pop();
    if (!cardId) break;
    const card = state.cards[cardId];
    if (!card) continue;
    removeCardFromAllZones(state, cardId);
    card.zone = 'hand';
    card.tapped = false;
    card.summoningSick = false;
    card.revealedTo = [];
    player.zones.hand.push(cardId);
    drawn += 1;
  }
  return drawn;
}

function spawnTokenInternal(
  state: EdhGameState,
  ownerId: string,
  spec: TokenSpec,
): CardInstance[] {
  const player = state.players[ownerId];
  if (!player) return [];
  const count = Math.max(1, Math.min(20, spec.count ?? 1));
  const isTreasure = Boolean(spec.isTreasure);
  const defId = isTreasure
    ? 'token-treasure'
    : `token-${normalizeCardId(spec.name)}-${spec.power}-${spec.toughness}-${spec.colors.join('')}-${(spec.keywords ?? []).join('')}`;

  if (!state.definitions[defId]) {
    const typeLine =
      spec.typeLine ??
      (isTreasure ? 'Token Artifact — Treasure' : `Token Creature — ${spec.name}`);
    const oracleText = isTreasure
      ? '{T}, sacrifique este artefato: Adicione uma mana de qualquer cor.'
      : (spec.keywords ?? []).join(', ');
    const def: CardDefinition = {
      id: defId,
      name: spec.name,
      manaCost: '',
      cmc: 0,
      typeLine,
      oracleText,
      power: isTreasure ? undefined : String(spec.power),
      toughness: isTreasure ? undefined : String(spec.toughness),
      colors: [...spec.colors],
      colorIdentity: [...spec.colors],
      keywords: [...(spec.keywords ?? [])],
      isLegendary: false,
      isBasicLand: false,
      isLand: false,
      isCreature: !isTreasure,
      isInstantOrSorcery: false,
      canBeCommander: false,
      layout: 'token',
      faces: [
        {
          name: spec.name,
          manaCost: '',
          typeLine,
          oracleText,
          power: isTreasure ? undefined : String(spec.power),
          toughness: isTreasure ? undefined : String(spec.toughness),
          colors: [...spec.colors],
        },
      ],
    };
    state.definitions[defId] = def;
  }

  const created: CardInstance[] = [];
  for (let i = 0; i < count; i++) {
    const instanceId = nextId(state, 'tok');
    const inst: CardInstance = {
      instanceId,
      definitionId: defId,
      ownerId,
      controllerId: ownerId,
      zone: 'battlefield',
      tapped: false,
      activeFace: 0,
      summoningSick: !isTreasure && !(spec.keywords ?? []).includes('haste'),
      isCommander: false,
      isToken: true,
      isTreasure,
      counters: {},
      tempPowerMod: 0,
      tempToughnessMod: 0,
      tempKeywords: [],
      attachedToId: null,
      revealedTo: ['*'],
      damageMarked: 0,
    };
    state.cards[instanceId] = inst;
    player.zones.battlefield.push(instanceId);
    created.push(inst);
  }
  return created;
}

function untapPlayerPermanents(state: EdhGameState, playerId: string): void {
  const player = state.players[playerId];
  if (!player) return;
  for (const cid of player.zones.battlefield) {
    const card = state.cards[cid];
    if (!card) continue;
    card.tapped = false;
    card.summoningSick = false;
  }
  player.landPlaysThisTurn = 0;
  player.extraLandPlaysThisTurn = 0;
}

function clearEndOfTurnModifiers(state: EdhGameState): void {
  for (const card of Object.values(state.cards)) {
    card.tempPowerMod = 0;
    card.tempToughnessMod = 0;
    card.tempKeywords = [];
    card.damageMarked = 0;
  }
}

function getLivingTurnOrder(state: EdhGameState): string[] {
  return state.turnOrder.filter((pid) => {
    const p = state.players[pid];
    return Boolean(p && !p.eliminated);
  });
}

function getNextLivingPlayerId(state: EdhGameState, afterPlayerId: string): string {
  const living = getLivingTurnOrder(state);
  if (living.length === 0) return afterPlayerId;
  const idx = living.indexOf(afterPlayerId);
  if (idx === -1) return living[0];
  return living[(idx + 1) % living.length];
}

function describeEffectList(effects: CardEffect[] | 'manual', targetLabel?: string | null): string {
  if (effects === 'manual') {
    return targetLabel
      ? `Alvo: ${targetLabel} — resolva manualmente`
      : 'Efeito não automatizado — resolva manualmente';
  }
  const parts: string[] = [];
  for (const eff of effects) {
    switch (eff.type) {
      case 'draw':
        parts.push(`Comprar ${eff.count}`);
        break;
      case 'counter_spell':
        parts.push(targetLabel ? `Anular ${targetLabel}` : 'Anular mágica alvo');
        break;
      case 'destroy_creature':
        parts.push(targetLabel ? `Destruir ${targetLabel}` : 'Destruir criatura');
        break;
      case 'destroy_artifact_enchantment':
        parts.push(targetLabel ? `Destruir ${targetLabel}` : 'Destruir artefato/encantamento');
        break;
      case 'board_wipe':
        parts.push('Destruir todas as criaturas');
        break;
      case 'damage':
        parts.push(
          eff.target === 'each_opponent'
            ? `${eff.amount} de dano a cada oponente`
            : targetLabel
              ? `${eff.amount} de dano em ${targetLabel}`
              : `${eff.amount} de dano`,
        );
        break;
      case 'drain':
        parts.push(
          eff.target === 'each_opponent'
            ? `Drenar ${eff.amount} de cada oponente`
            : targetLabel
              ? `Drenar ${eff.amount} de ${targetLabel}`
              : `Drenar ${eff.amount}`,
        );
        break;
      case 'lifegain':
        parts.push(`Ganhar ${eff.amount} de vida`);
        break;
      case 'create_token':
        parts.push(
          eff.isTreasure
            ? `Criar ${eff.count} Tesouro(s)`
            : eff.countPerControlledSubtype
              ? `Criar fichas ${eff.name} ${eff.power}/${eff.toughness} igual ao número de ${eff.countPerControlledSubtype}s que você controla`
              : `Criar ${eff.count} ficha(s) ${eff.name} ${eff.power}/${eff.toughness}`,
        );
        break;
      case 'add_counters':
        parts.push(`+${eff.count} marcador(es) ${eff.counter}`);
        break;
      case 'buff_until_eot':
        parts.push(`+${eff.power}/+${eff.toughness} até o fim do turno`);
        break;
      case 'bounce':
        parts.push(
          eff.target === 'all_opponent_creatures'
            ? 'Devolver criaturas dos oponentes à mão'
            : targetLabel
              ? `Devolver ${targetLabel} à mão`
              : 'Devolver criatura à mão',
        );
        break;
      case 'ramp_land':
        parts.push(`Buscar ${eff.count} terreno(s) básico(s)`);
        break;
      case 'extra_land_play':
        parts.push(`+${eff.count} terreno(s) extra neste turno`);
        break;
      case 'mana_rock':
        parts.push('Fonte de mana');
        break;
    }
  }
  if (parts.length > 0) return parts.join(' • ');
  return targetLabel ? `Alvo: ${targetLabel}` : 'Entra no campo de batalha';
}

const TRIGGER_TIMING_LABELS: Record<TriggerTiming, string> = {
  etb: 'ETB',
  dies: 'Ao morrer',
  attack: 'Ao atacar',
};

function abilityManaCost(ability: ActivatedAbility): string {
  return ability.cost
    .filter((c): c is Extract<ActivatedAbility['cost'][number], { type: 'mana' }> => c.type === 'mana')
    .map((c) => c.manaCost)
    .join('');
}

function validateAbilityTarget(
  state: EdhGameState,
  actorId: string,
  ability: ActivatedAbility,
  targetId?: string,
): string | null {
  if (!ability.target) return null;
  if (!targetId) return 'Escolha um alvo para a habilidade.';
  const targetPlayer = state.players[targetId];
  if (ability.target === 'any_player' || ability.target === 'opponent_player') {
    if (!targetPlayer || targetPlayer.eliminated) return 'Alvo inválido: jogador não encontrado.';
    if (ability.target === 'opponent_player' && targetId === actorId) {
      return 'Alvo inválido: escolha um oponente.';
    }
    return null;
  }
  const card = state.cards[targetId];
  const def = card ? state.definitions[card.definitionId] : undefined;
  if (!card || !def?.isCreature || card.zone !== 'battlefield') {
    return 'Alvo inválido: escolha uma criatura no campo de batalha.';
  }
  if (ability.target === 'own_creature' && card.controllerId !== actorId) {
    return 'Alvo inválido: escolha uma criatura sua.';
  }
  if (ability.target === 'opponent_creature' && card.controllerId === actorId) {
    return 'Alvo inválido: escolha uma criatura de oponente.';
  }
  return null;
}

/**
 * Why an activated ability cannot be activated right now, or null when it
 * can. Single source of truth for the engine action, the bot and any future
 * UI button state. Costs are data: tap and mana are validated here, before
 * anything is paid, so a rejected activation never mutates the game.
 */
export function getActivatedAbilityBlocker(
  state: EdhGameState,
  actorId: string,
  cardInstanceId: string,
  abilityIndex = 0,
  targetId?: string,
): string | null {
  const player = state.players[actorId];
  if (!player || player.eliminated) return 'Jogador inválido nesta partida.';
  if (state.winnerId) return 'A partida já terminou.';
  const card = state.cards[cardInstanceId];
  const def = card ? state.definitions[card.definitionId] : undefined;
  if (!card || !def) return 'Carta não encontrada.';
  if (card.controllerId !== actorId) return 'Você não controla esta permanente.';
  if (card.zone !== 'battlefield') return 'A habilidade só pode ser ativada no campo de batalha.';
  const ability = def.activatedAbilities?.[abilityIndex];
  if (!ability) return `${def.name} não tem habilidade ativada cadastrada.`;

  if (state.priorityPlayerId !== actorId) {
    return 'Você não tem prioridade agora.';
  }
  if (ability.timing === 'sorcery') {
    const mainPhase = state.phase === 'main1' || state.phase === 'main2';
    if (state.activePlayerId !== actorId || !mainPhase || state.stack.length > 0) {
      return 'Esta habilidade só pode ser ativada na sua fase principal, com a pilha vazia.';
    }
  }

  const targetError = validateAbilityTarget(state, actorId, ability, targetId);
  if (targetError) return targetError;

  const needsTap = ability.cost.some((c) => c.type === 'tap');
  if (needsTap) {
    if (card.tapped) return `${def.name} já está virada.`;
    const hasHaste = def.keywords.includes('haste') || card.tempKeywords.includes('haste');
    if (def.isCreature && card.summoningSick && !hasHaste) {
      return `${def.name} tem enjoo de invocação e não pode virar para ativar habilidade.`;
    }
  }

  const manaCost = abilityManaCost(ability);
  if (manaCost) {
    // A permanent paying {T} cannot also tap itself for the mana part.
    const plan = computeAutoTapPlan(
      state,
      actorId,
      manaCost,
      0,
      needsTap ? [card.instanceId] : [],
    );
    if (!plan.canPay) {
      return `Mana insuficiente para ativar ${def.name} (custo: ${plan.totalCost}, disponível: ${plan.availableTotal}).`;
    }
  }
  return null;
}

function playerCanRespondOnStack(state: EdhGameState, playerId: string): boolean {
  const player = state.players[playerId];
  if (!player || player.eliminated) return false;
  if (state.autoPassPlayers.includes(playerId)) return false;
  if (state.stack.length === 0) return false;

  for (const cid of player.zones.hand) {
    const card = state.cards[cid];
    const def = card ? state.definitions[card.definitionId] : undefined;
    if (!card || !def || def.isLand) continue;
    if (!isCardInstantSpeed(def)) continue;
    const plan = computeAutoTapPlan(state, playerId, def.manaCost, 0);
    if (!plan.canPay) continue;
    const req = getSpellTargetRequirement(def);
    if (req && !req.isOptionalPermanentEtb) {
      const legal = getLegalSpellTargets(state, playerId, req);
      if (legal.length === 0) continue;
    }
    return true;
  }
  return false;
}

function enqueueExplicitTriggers(
  state: EdhGameState,
  card: CardInstance,
  def: CardDefinition,
  controllerId: string,
  timing: TriggerTiming,
  now: number,
  targetId?: string,
): number {
  const triggers = getExplicitTriggers(def, timing);
  if (triggers.length === 0) return 0;

  let added = 0;
  for (const trig of triggers) {
    const targetLabel = targetId ? getTargetDisplayName(state, targetId) : null;
    const description = trig.description ?? describeEffectList(trig.effects, targetLabel);
    const item: StackItem = {
      id: nextId(state, 'stk'),
      kind: 'trigger',
      sourceCardId: card.instanceId,
      sourceDefinitionId: def.id,
      sourceName: def.name,
      controllerId,
      ownerId: card.ownerId,
      targetIds: targetId ? [targetId] : [],
      targetPlayerId: targetId && state.players[targetId] ? targetId : undefined,
      effect: trig.effects,
      triggerTiming: timing,
      description,
    };
    state.stack.push(item);
    added += 1;
    pushLog(
      state,
      `Gatilho ${TRIGGER_TIMING_LABELS[timing]} de ${def.name} na pilha: ${description}.`,
      'info',
      now,
      controllerId,
      true,
    );
  }
  return added;
}

function resolveStackTopItem(
  state: EdhGameState,
  ctx: EffectContext,
  now: number,
): StackItem | null {
  const item = state.stack.pop();
  if (!item) return null;

  const controller = state.players[item.controllerId];
  const controllerName = controller?.name ?? 'Jogador';
  const primaryTargetId = item.targetIds[0] ?? item.targetPlayerId;

  if (item.kind === 'spell') {
    const card = state.cards[item.sourceCardId];
    const def = card ? state.definitions[card.definitionId] : state.definitions[item.sourceDefinitionId];
    if (card && def) {
      if (def.isInstantOrSorcery) {
        moveCardToZone(state, card, 'graveyard', 'top');
      } else if (isAuraCard(def)) {
        const targetCard = primaryTargetId ? state.cards[primaryTargetId] : undefined;
        if (targetCard && targetCard.zone === 'battlefield') {
          moveCardToZone(state, card, 'battlefield', 'top');
          card.attachedToId = targetCard.instanceId;
          const targetDef = state.definitions[targetCard.definitionId];
          pushLog(
            state,
            `${def.name} (${controllerName}) acoplou em ${targetDef?.name ?? 'alvo'}.`,
            'action',
            now,
            item.controllerId,
          );
        } else {
          // Aura target left the battlefield before resolution -> send Aura to owner's graveyard
          moveCardToZone(state, card, 'graveyard', 'top');
          pushLog(
            state,
            `${def.name} perdeu o alvo antes de resolver e foi para o cemitério.`,
            'info',
            now,
            item.controllerId,
            true,
          );
        }
      } else {
        moveCardToZone(state, card, 'battlefield', 'top');
      }

      if (item.effect !== 'manual' && item.effect.length > 0) {
        executeEffectList(state, item.controllerId, def.name, item.effect, ctx, primaryTargetId);
      } else if (!def.isLand && !def.isCreature && !isAuraCard(def)) {
        pushLog(
          state,
          `${def.name} resolveu (efeito não automatizado — resolva manualmente).`,
          'info',
          now,
          item.controllerId,
          true,
        );
      } else if (!isAuraCard(def)) {
        pushLog(state, `${def.name} (${controllerName}) entrou no campo de batalha.`, 'action', now, item.controllerId);
      }

      // Trigger explicit ETB mappings when a permanent enters the battlefield
      if (!def.isInstantOrSorcery && !def.isLand && card.zone === 'battlefield') {
        enqueueExplicitTriggers(state, card, def, item.controllerId, 'etb', now, primaryTargetId);
      }
    }
  } else {
    // Trigger or ability
    if (item.effect !== 'manual' && item.effect.length > 0) {
      executeEffectList(state, item.controllerId, item.sourceName, item.effect, ctx, primaryTargetId);
    } else {
      pushLog(
        state,
        `Gatilho/habilidade de ${item.sourceName} resolveu manualmente.`,
        'info',
        now,
        item.controllerId,
        true,
      );
    }
  }

  checkPlayerEliminations(state, (text, kind) => pushLog(state, text, kind, now, undefined, true));

  if (state.stack.length === 0) {
    state.priorityPasses = [];
    state.stackResponsesCount = 0;
    state.priorityPlayerId = state.activePlayerId;
  } else {
    state.priorityPasses = [];
    state.priorityPlayerId = state.activePlayerId;
  }
  return item;
}

function advancePriorityWithAutoPass(
  state: EdhGameState,
  ctx: EffectContext,
  now: number,
  maxResolutions = 12,
): void {
  if (state.stack.length === 0) {
    state.priorityPasses = [];
    state.stackResponsesCount = 0;
    state.priorityPlayerId = state.activePlayerId;
    return;
  }

  // In Goldfish mode, keep priority on the solo player so they can stack spells or resolve in 1 click.
  if (state.mode === 'goldfish') {
    state.priorityPlayerId = state.activePlayerId;
    return;
  }

  let resolutions = 0;
  let guard = 0;
  while (state.stack.length > 0 && guard < 64 && resolutions < maxResolutions) {
    guard += 1;
    const living = getLivingTurnOrder(state);
    if (living.length === 0) break;

    // If every living player has passed priority on the current top item, resolve it!
    if (living.every((pid) => state.priorityPasses.includes(pid))) {
      resolveStackTopItem(state, ctx, now);
      resolutions += 1;
      if (state.stack.length === 0) break;
      continue;
    }

    if (!living.includes(state.priorityPlayerId)) {
      state.priorityPlayerId = living[0];
    }

    if (state.priorityPasses.includes(state.priorityPlayerId)) {
      state.priorityPlayerId = getNextLivingPlayerId(state, state.priorityPlayerId);
      continue;
    }

    if (!playerCanRespondOnStack(state, state.priorityPlayerId)) {
      state.priorityPasses.push(state.priorityPlayerId);
      state.priorityPlayerId = getNextLivingPlayerId(state, state.priorityPlayerId);
      continue;
    }

    // Current player (human or bot) has a legal instant-speed response — stop and wait!
    break;
  }
}

export function createInitialEdhState(params: {
  seats: LobbySeat[];
  decksByPlayerId: Record<string, SavedDeck>;
  formatId?: MagicFormatId;
  startingLife?: number;
  mode?: 'multiplayer' | 'bots' | 'goldfish';
  rulesMode?: 'guided' | 'assisted';
  now?: number;
  rng?: () => number;
}): EdhGameState {
  const now = params.now ?? Date.now();
  const rng = params.rng ?? Math.random;
  const inferredDeckFormat = Object.values(params.decksByPlayerId).find((d) => d?.formatId)?.formatId;
  const format = getFormatConfig(params.formatId ?? inferredDeckFormat);
  const startingLife =
    typeof params.startingLife === 'number' && Number.isFinite(params.startingLife) && params.startingLife > 0
      ? Math.round(params.startingLife)
      : format.startingLife;
  const hasBots = params.seats.some((s) => s.isBot);
  const mode =
    params.mode ??
    (params.seats.length === 1 ? 'goldfish' : hasBots ? 'bots' : 'multiplayer');

  const state: EdhGameState = {
    formatId: format.id,
    startingLife,
    mode,
    rulesMode: params.rulesMode ?? 'guided',
    turnNumber: 1,
    turnOrder: params.seats.map((s) => s.playerId),
    activePlayerId: params.seats[0]?.playerId ?? '',
    phase: 'main1',
    players: {},
    definitions: {},
    cards: {},
    stack: [],
    priorityPlayerId: params.seats[0]?.playerId ?? '',
    priorityPasses: [],
    autoPassPlayers: [],
    stackResponsesCount: 0,
    monarchPlayerId: null,
    combat: null,
    pendingView: null,
    lastCommanderReturn: null,
    lastToast: null,
    botActionsInPhase: 0,
    botActionsInTurn: 0,
    log: [],
    undoStack: [],
    winnerId: null,
    nextInstanceSeq: 0,
  };

  for (const seat of params.seats) {
    const deck = params.decksByPlayerId[seat.playerId];
    if (!deck) {
      throw new Error(`Deck ausente para o jogador "${seat.name}".`);
    }

    for (const [defId, def] of Object.entries(deck.definitions)) {
      if (!state.definitions[defId]) {
        // Imported decks may carry only oracle text; fill structured data
        // from known patterns. Manual registration always wins.
        state.definitions[defId] = applyOraclePatterns(def);
      }
    }

    const player: PlayerState = {
      playerId: seat.playerId,
      name: seat.name,
      isBot: seat.isBot,
      botArchetype: seat.botArchetype,
      deckName: deck.name,
      life: startingLife,
      poisonCounters: 0,
      energyCounters: 0,
      experienceCounters: 0,
      commanderIds: [],
      commanderTax: {},
      commanderDamageReceived: {},
      manaPool: emptyManaPool(),
      landPlaysThisTurn: 0,
      extraLandPlaysThisTurn: 0,
      mulligansTaken: 0,
      recentDamageTakenFrom: {},
      eliminated: false,
      zones: {
        library: [],
        hand: [],
        battlefield: [],
        graveyard: [],
        exile: [],
        commandZone: [],
      },
    };

    const resolveCommanderDef = (rawId?: string): CardDefinition | undefined => {
      if (!rawId) return undefined;
      let found: CardDefinition | undefined = deck.definitions[rawId];
      if (!found) {
        const normalizedCmdId = normalizeCardId(rawId);
        found = Object.values(deck.definitions).find(
          (d) => d.id === normalizedCmdId || normalizeCardId(d.name) === normalizedCmdId,
        );
      }
      return found;
    };

    const cmdDefs: CardDefinition[] = [];
    if (format.usesCommander || (format.allowOptionalCommander && deck.commanderId)) {
      const primaryCmdDef = resolveCommanderDef(deck.commanderId);
      if (primaryCmdDef) {
        cmdDefs.push(primaryCmdDef);
      } else if (format.usesCommander) {
        const fallbackEntry = deck.entries.find((e) => deck.definitions[e.definitionId]?.canBeCommander);
        if (fallbackEntry) {
          const fb = deck.definitions[fallbackEntry.definitionId];
          if (fb) cmdDefs.push(fb);
        }
      }

      const partnerCmdDef = resolveCommanderDef(deck.partnerCommanderId);
      if (partnerCmdDef && !cmdDefs.some((d) => d.id === partnerCmdDef.id)) {
        cmdDefs.push(partnerCmdDef);
      }

      for (const cmdDef of cmdDefs) {
        const cmdInstanceId = nextId(state, 'cmd');
        state.cards[cmdInstanceId] = {
          instanceId: cmdInstanceId,
          definitionId: cmdDef.id,
          ownerId: seat.playerId,
          controllerId: seat.playerId,
          zone: 'commandZone',
          tapped: false,
          activeFace: 0,
          summoningSick: true,
          isCommander: true,
          isToken: false,
          counters: {},
          tempPowerMod: 0,
          tempToughnessMod: 0,
          tempKeywords: [],
          attachedToId: null,
          revealedTo: ['*'],
          damageMarked: 0,
        };
        player.commanderIds.push(cmdInstanceId);
        player.commanderTax[cmdInstanceId] = 0;
        player.zones.commandZone.push(cmdInstanceId);
      }
    }

    const libraryIds: string[] = [];
    const removedCommanderIds = new Set<string>();
    for (const entry of deck.entries) {
      const def = deck.definitions[entry.definitionId];
      if (!def) continue;
      let qty = entry.quantity;
      if (!allowsMultipleCopies(def.name, def)) {
        const matchingCmd = cmdDefs.find(
          (cd) =>
            !removedCommanderIds.has(cd.id) &&
            (def.id === cd.id || normalizeCardId(def.name) === normalizeCardId(cd.name)),
        );
        if (matchingCmd) {
          qty -= 1;
          removedCommanderIds.add(matchingCmd.id);
        }
      }
      for (let i = 0; i < qty; i++) {
        const instanceId = nextId(state, 'c');
        state.cards[instanceId] = {
          instanceId,
          definitionId: def.id,
          ownerId: seat.playerId,
          controllerId: seat.playerId,
          zone: 'library',
          tapped: false,
          activeFace: 0,
          summoningSick: true,
          isCommander: false,
          isToken: false,
          counters: {},
          tempPowerMod: 0,
          tempToughnessMod: 0,
          tempKeywords: [],
          attachedToId: null,
          revealedTo: [],
          damageMarked: 0,
        };
        libraryIds.push(instanceId);
      }
    }

    player.zones.library = shuffleArray(libraryIds, rng);
    state.players[seat.playerId] = player;
    drawCardsInternal(state, seat.playerId, 7);
  }

  const starterName = state.players[state.activePlayerId]?.name ?? 'Jogador';
  pushLog(
    state,
    mode === 'goldfish'
      ? `Modo Solo (Goldfish — ${format.label}) iniciado com ${starterName}.`
      : `Partida de ${format.label} iniciada! (${startingLife} de vida) Turno 1: ${starterName}.`,
    'system',
    now,
    undefined,
    true,
  );

  return state;
}

function advanceTurn(state: EdhGameState, now: number): void {
  clearEndOfTurnModifiers(state);
  clearAllManaPools(state);
  state.combat = null;
  state.pendingView = null;
  state.stack = [];
  state.priorityPasses = [];
  state.stackResponsesCount = 0;
  state.botActionsInPhase = 0;
  state.botActionsInTurn = 0;

  const total = state.turnOrder.length;
  if (total === 0) return;

  const currentIdx = state.turnOrder.indexOf(state.activePlayerId);
  let nextIdx = currentIdx;
  let found = false;
  for (let step = 1; step <= total; step++) {
    const candidateIdx = (currentIdx + step) % total;
    const candidateId = state.turnOrder[candidateIdx];
    const candidate = state.players[candidateId];
    if (candidate && !candidate.eliminated) {
      nextIdx = candidateIdx;
      found = true;
      break;
    }
  }

  if (!found) return;
  state.activePlayerId = state.turnOrder[nextIdx];
  state.priorityPlayerId = state.activePlayerId;
  state.turnNumber += 1;
  state.phase = 'main1';

  const active = state.players[state.activePlayerId];
  untapPlayerPermanents(state, active.playerId);
  for (const oppId of Object.keys(active.recentDamageTakenFrom)) {
    active.recentDamageTakenFrom[oppId] = Math.max(0, Math.floor(active.recentDamageTakenFrom[oppId] * 0.7));
  }

  const drawn = drawCardsInternal(state, active.playerId, 1);
  pushLog(
    state,
    `Turno ${state.turnNumber}: ${active.name} desvirou tudo e comprou ${drawn} carta(s).`,
    'system',
    now,
    active.playerId,
    true,
  );
}

function moveCardToZone(
  state: EdhGameState,
  card: CardInstance,
  toZone: ZoneName,
  position: 'top' | 'bottom' = 'top',
): { tokenVanished: boolean } {
  const fromOwner = state.players[card.controllerId] ?? state.players[card.ownerId];
  const owner = state.players[card.ownerId];
  if (!fromOwner || !owner) return { tokenVanished: false };

  removeCardFromAllZones(state, card.instanceId);

  if (card.zone === 'battlefield' && toZone !== 'battlefield') {
    const attachedIds = Object.values(state.cards)
      .filter((other) => other.attachedToId === card.instanceId)
      .map((other) => other.instanceId);
    for (const attId of attachedIds) {
      const other = state.cards[attId];
      if (!other) continue;
      other.attachedToId = null;
      const otherDef = state.definitions[other.definitionId];
      if (otherDef && isAuraCard(otherDef) && other.zone === 'battlefield') {
        moveCardToZone(state, other, 'graveyard', 'top');
      }
    }
    card.attachedToId = null;
    card.damageMarked = 0;
    card.tempPowerMod = 0;
    card.tempToughnessMod = 0;
    card.tempKeywords = [];
    if (card.isToken) {
      delete state.cards[card.instanceId];
      return { tokenVanished: true };
    }
    card.tapped = false;
    card.summoningSick = false;
    card.controllerId = card.ownerId;
  }

  card.zone = toZone;
  if (toZone === 'battlefield') {
    const def = state.definitions[card.definitionId];
    card.summoningSick = Boolean(def?.isCreature && !def.keywords.includes('haste'));
    card.revealedTo = ['*'];
    owner.zones.battlefield.push(card.instanceId);
  } else if (toZone === 'library') {
    card.revealedTo = [];
    if (position === 'bottom') {
      owner.zones.library.unshift(card.instanceId);
    } else {
      owner.zones.library.push(card.instanceId);
    }
  } else if (toZone === 'hand') {
    card.revealedTo = [];
    owner.zones.hand.push(card.instanceId);
  } else {
    card.revealedTo = ['*'];
    card.counters = toZone === 'commandZone' ? {} : card.counters;
    owner.zones[toZone].push(card.instanceId);
  }

  return { tokenVanished: false };
}

export function applyEdhAction(
  prevState: EdhGameState,
  actorId: string,
  action: EdhAction,
  now = Date.now(),
  rng: () => number = Math.random,
): GameActionResult<EdhGameState> {
  if (action.type === 'undo') {
    if (prevState.undoStack.length === 0) {
      return { ok: false, state: prevState, error: 'Nada para desfazer.' };
    }
    const nextStack = [...prevState.undoStack];
    const snapshot = nextStack.pop()!;
    const restored = JSON.parse(snapshot) as EdhGameState;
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

  const actor = prevState.players[actorId];
  if (!actor) {
    return { ok: false, state: prevState, error: 'Jogador inválido nesta partida.' };
  }

  const undoSnapshot = cloneForUndo(prevState);
  const state: EdhGameState = JSON.parse(undoSnapshot) as EdhGameState;
  state.undoStack = [...prevState.undoStack, undoSnapshot];
  if (state.undoStack.length > MAX_UNDO_STACK) {
    state.undoStack.splice(0, state.undoStack.length - MAX_UNDO_STACK);
  }

  const player = state.players[actorId];
  let notice: string | undefined;

  const effectCtx: EffectContext = {
    addLog: (text, kind, logActorId) => pushLog(state, text, kind, now, logActorId),
    drawCards: drawCardsInternal,
    spawnToken: spawnTokenInternal,
    onPermanentDied: (s, c, d, prevControllerId) => {
      enqueueExplicitTriggers(s, c, d, prevControllerId, 'dies', now);
    },
    rng,
  };

  if (player.isBot) {
    state.botActionsInPhase += 1;
    state.botActionsInTurn += 1;
  }

  switch (action.type) {
    case 'set_rules_mode': {
      state.rulesMode = action.rulesMode;
      pushLog(
        state,
        `Modo de regras alterado para: ${action.rulesMode === 'guided' ? 'Guiado' : 'Assistido (Livre)'}.`,
        'system',
        now,
        actorId,
        true,
      );
      return { ok: true, state };
    }

    case 'draw_card': {
      const count = Math.max(1, Math.min(10, action.count ?? 1));
      const drawn = drawCardsInternal(state, actorId, count);
      pushLog(state, `${player.name} comprou ${drawn} carta(s).`, 'action', now, actorId);
      return { ok: true, state };
    }

    case 'mulligan': {
      for (const cid of [...player.zones.hand]) {
        const c = state.cards[cid];
        if (c) moveCardToZone(state, c, 'library', 'top');
      }
      player.zones.library = shuffleArray(player.zones.library, rng);
      player.mulligansTaken += 1;
      drawCardsInternal(state, actorId, 7);

      const toBottom = Math.max(0, player.mulligansTaken - 1);
      if (toBottom > 0) {
        const chosen = (action.bottomCardIds ?? [])
          .filter((id) => player.zones.hand.includes(id))
          .slice(0, toBottom);
        while (chosen.length < toBottom && player.zones.hand.length > 0) {
          const fallback = player.zones.hand.find((id) => !chosen.includes(id));
          if (!fallback) break;
          chosen.push(fallback);
        }
        for (const id of chosen) {
          const c = state.cards[id];
          if (c) moveCardToZone(state, c, 'library', 'bottom');
        }
      }

      pushLog(
        state,
        `${player.name} fez London Mulligan #${player.mulligansTaken}${toBottom > 0 ? ` (${toBottom} carta(s) para o fundo)` : ' (grátis)'}.`,
        'action',
        now,
        actorId,
        true,
      );
      return { ok: true, state };
    }

    case 'shuffle_library': {
      player.zones.library = shuffleArray(player.zones.library, rng);
      pushLog(state, `${player.name} embaralhou o grimório.`, 'action', now, actorId);
      return { ok: true, state };
    }

    case 'start_scry': {
      const libLen = player.zones.library.length;
      if (libLen <= 0) {
        return { ok: false, state: prevState, error: 'Seu grimório está vazio.' };
      }
      const requested = Number.isFinite(action.count) ? Math.floor(action.count) : 1;
      const count = Math.max(1, Math.min(libLen, requested));
      const topIds = player.zones.library.slice(-count).reverse();
      state.pendingView = {
        kind: 'scry',
        playerId: actorId,
        cardIds: topIds,
      };
      pushLog(state, `${player.name} está olhando o topo (${topIds.length} carta(s)) do grimório.`, 'action', now, actorId);
      return { ok: true, state };
    }

    case 'resolve_scry': {
      if (!state.pendingView || state.pendingView.kind !== 'scry' || state.pendingView.playerId !== actorId) {
        return { ok: false, state: prevState, error: 'Nenhuma vidência pendente para você.' };
      }
      const allowed = new Set(state.pendingView.cardIds);
      player.zones.library = player.zones.library.filter((id) => !allowed.has(id));

      for (const id of action.bottomIds) {
        if (allowed.has(id)) {
          player.zones.library.unshift(id);
          allowed.delete(id);
        }
      }
      for (const id of [...action.topIds].reverse()) {
        if (allowed.has(id)) {
          player.zones.library.push(id);
          allowed.delete(id);
        }
      }
      for (const remaining of allowed) {
        player.zones.library.push(remaining);
      }

      state.pendingView = null;
      pushLog(
        state,
        `${player.name} resolveu Vidência (${action.topIds.length} topo, ${action.bottomIds.length} fundo).`,
        'action',
        now,
        actorId,
      );
      return { ok: true, state };
    }

    case 'start_tutor': {
      state.pendingView = {
        kind: 'tutor',
        playerId: actorId,
        cardIds: [...player.zones.library],
      };
      pushLog(state, `${player.name} está buscando no grimório.`, 'action', now, actorId);
      return { ok: true, state };
    }

    case 'resolve_tutor': {
      if (!state.pendingView || state.pendingView.kind !== 'tutor' || state.pendingView.playerId !== actorId) {
        return { ok: false, state: prevState, error: 'Nenhuma busca pendente para você.' };
      }
      const pendingView = state.pendingView;
      state.pendingView = null;

      if (action.cardInstanceId) {
        const card = state.cards[action.cardInstanceId];
        if (!card || card.ownerId !== actorId || card.zone !== 'library') {
          return { ok: false, state: prevState, error: 'Carta selecionada inválida.' };
        }
        player.zones.library = shuffleArray(
          player.zones.library.filter((id) => id !== card.instanceId),
          rng,
        );
        if (action.destination === 'top') {
          card.zone = 'library';
          player.zones.library.push(card.instanceId);
        } else {
          moveCardToZone(state, card, action.destination, 'top');
          if (action.destination === 'battlefield' && pendingView.tapped) {
            card.tapped = true;
          }
          if (action.destination === 'hand' && pendingView.reveal) {
            card.revealedTo = ['*'];
          }
        }
        pushLog(
          state,
          `${player.name} buscou uma carta no grimório → ${action.destination === 'hand' ? 'Mão' : action.destination === 'battlefield' ? 'Campo' : 'Topo'} e embaralhou.`,
          'action',
          now,
          actorId,
        );
      } else {
        player.zones.library = shuffleArray(player.zones.library, rng);
        pushLog(state, `${player.name} cancelou a busca e embaralhou o grimório.`, 'action', now, actorId);
      }
      return { ok: true, state };
    }

    case 'move_card': {
      const card = state.cards[action.cardInstanceId];
      if (!card) {
        return { ok: false, state: prevState, error: 'Carta não encontrada.' };
      }
      if (card.ownerId !== actorId && card.controllerId !== actorId) {
        return { ok: false, state: prevState, error: 'Você não controla esta carta.' };
      }
      const def = state.definitions[card.definitionId];
      const fromZone = card.zone;
      const { tokenVanished } = moveCardToZone(state, card, action.toZone, action.position ?? 'top');
      if (tokenVanished) {
        pushLog(state, `Ficha ${def?.name ?? 'Token'} saiu do campo e deixou de existir.`, 'info', now, actorId);
      } else {
        pushLog(
          state,
          `${player.name} moveu ${def?.name ?? 'carta'} (${fromZone} → ${action.toZone}).`,
          'action',
          now,
          actorId,
        );
      }
      return { ok: true, state };
    }

    case 'choose_commander_zone': {
      const card = state.cards[action.cardInstanceId];
      if (!card || !card.isCommander || card.ownerId !== actorId) {
        return { ok: false, state: prevState, error: 'Comandante inválido.' };
      }
      moveCardToZone(state, card, action.destination, 'top');
      if (state.lastCommanderReturn?.cardInstanceId === card.instanceId) {
        state.lastCommanderReturn = null;
      }
      const def = state.definitions[card.definitionId];
      pushLog(
        state,
        `${player.name} escolheu enviar ${def?.name ?? 'Comandante'} para ${action.destination === 'commandZone' ? 'a Zona de Comando' : action.destination === 'graveyard' ? 'o Cemitério' : 'o Exílio'}.`,
        'commander',
        now,
        actorId,
        true,
      );
      return { ok: true, state };
    }

    case 'tap_for_mana': {
      const card = state.cards[action.cardInstanceId];
      const def = card ? state.definitions[card.definitionId] : undefined;
      if (!card || !def || card.controllerId !== actorId) {
        return { ok: false, state: prevState, error: 'Fonte de mana não encontrada.' };
      }
      const profile = getManaSourceProfile(card, def);
      if (!profile) {
        return { ok: false, state: prevState, error: `${def.name} não pode gerar mana agora.` };
      }
      const chosenColor =
        action.color && (profile.isAnyColor || profile.produces.includes(action.color))
          ? action.color
          : profile.produces[0] ?? 'C';

      player.manaPool[chosenColor] += profile.amount;
      if (profile.sacrificesOnTap) {
        player.zones.battlefield = player.zones.battlefield.filter((id) => id !== card.instanceId);
        delete state.cards[card.instanceId];
        pushLog(state, `${player.name} sacrificou ${def.name} (+${profile.amount} {${chosenColor}}).`, 'action', now, actorId);
      } else {
        card.tapped = true;
        pushLog(state, `${player.name} virou ${def.name} (+${profile.amount} {${chosenColor}}).`, 'action', now, actorId);
      }
      return { ok: true, state };
    }

    case 'play_card': {
      const card = state.cards[action.cardInstanceId];
      if (!card) {
        return { ok: false, state: prevState, error: 'Carta não encontrada.' };
      }
      if (card.ownerId !== actorId && card.controllerId !== actorId) {
        return { ok: false, state: prevState, error: 'Você não pode jogar esta carta.' };
      }
      const def = state.definitions[card.definitionId];
      if (!def) {
        return { ok: false, state: prevState, error: 'Definição da carta ausente.' };
      }
      if (card.zone !== 'hand' && card.zone !== 'commandZone') {
        return {
          ok: false,
          state: prevState,
          error: 'Apenas cartas na mão ou zona de comando podem ser jogadas por esta ação.',
        };
      }

      const fromCommandZone = card.zone === 'commandZone';
      const chosenFaceIndex: 0 | 1 =
        action.faceIndex === 1 && def.faces.length >= 2 ? 1 : action.faceIndex === 0 ? 0 : card.activeFace;
      const chosenFace = def.faces[chosenFaceIndex] ?? def.faces[0];
      const playingAsLand =
        action.faceIndex !== undefined && chosenFace
          ? /\bland\b/i.test(chosenFace.typeLine)
          : def.isLand;

      if (playingAsLand) {
        if (card.zone !== 'hand' || !player.zones.hand.includes(card.instanceId)) {
          return {
            ok: false,
            state: prevState,
            error: 'Este terreno não está mais na sua mão.',
          };
        }
        const landLimit = 1 + player.extraLandPlaysThisTurn;
        if (
          state.rulesMode === 'guided' &&
          !action.manualOverride &&
          player.landPlaysThisTurn >= landLimit
        ) {
          return {
            ok: false,
            state: prevState,
            error: `Limite de terrenos atingido (${player.landPlaysThisTurn}/${landLimit} neste turno).`,
          };
        }
        card.activeFace = chosenFaceIndex;
        player.landPlaysThisTurn += 1;
        moveCardToZone(state, card, 'battlefield', 'top');
        card.summoningSick = false;
        if (findDuplicateNonTokenCards(state).length > 0) {
          return {
            ok: false,
            state: prevState,
            error: 'Estado inválido: carta duplicada detectada.',
          };
        }
        pushLog(state, `${player.name} baixou ${chosenFace?.name ?? def.name}.`, 'action', now, actorId, player.isBot);
        return { ok: true, state };
      }

      if (action.faceIndex !== undefined) {
        card.activeFace = chosenFaceIndex;
      }

      if (!player.zones[card.zone].includes(card.instanceId)) {
        return {
          ok: false,
          state: prevState,
          error: 'Esta carta não está mais na zona esperada.',
        };
      }

      // Validate spell target BEFORE spending mana or moving card out of hand
      const targetReq = getSpellTargetRequirement(def);
      if (targetReq) {
        const legalTargets = getLegalSpellTargets(state, actorId, targetReq);
        if (!targetReq.isOptionalPermanentEtb) {
          if (action.targetId) {
            const targetCheck = validateSpellTarget(state, actorId, targetReq, action.targetId);
            if (!targetCheck.ok) {
              return {
                ok: false,
                state: prevState,
                error: targetCheck.reason ?? `Alvo inválido para ${def.name}.`,
              };
            }
          } else if (!action.manualOverride) {
            if (legalTargets.length === 0) {
              return {
                ok: false,
                state: prevState,
                error: `Nenhum alvo legal no campo para ${def.name} (${targetReq.label}).`,
              };
            }
            return {
              ok: false,
              state: prevState,
              error: `Escolha um alvo para ${def.name} (${targetReq.label}).`,
            };
          }
        } else if (action.targetId) {
          const targetCheck = validateSpellTarget(state, actorId, targetReq, action.targetId);
          if (!targetCheck.ok) {
            return {
              ok: false,
              state: prevState,
              error: targetCheck.reason ?? `Alvo inválido para ${def.name}.`,
            };
          }
        }
      }

      // Compute cost (including commander tax) with pure auto-tap planner
      const tax = fromCommandZone ? getCommanderTaxExtraCost(player, card.instanceId) : 0;
      const plan = computeAutoTapPlan(state, actorId, def.manaCost, tax);

      const strictPayment =
        player.isBot ||
        (state.rulesMode === 'guided' && action.autoPay !== false && !action.manualOverride);

      if (strictPayment && !plan.canPay) {
        return {
          ok: false,
          state: prevState,
          error: `Mana insuficiente para ${def.name} (custo: ${plan.totalCost}, disponível: ${plan.availableTotal}).`,
        };
      }

      const targetLabel = action.targetId ? getTargetDisplayName(state, action.targetId) : null;

      if (plan.canPay && action.autoPay !== false && !action.manualOverride) {
        applyAutoTapPlan(state, actorId, plan);
      }

      if (fromCommandZone) {
        player.commanderTax[card.instanceId] = (player.commanderTax[card.instanceId] ?? 0) + 1;
        pushLog(
          state,
          `${player.name} conjurou ${def.name}${tax > 0 ? ` (taxa +${tax})` : ''}${targetLabel ? ` mirando em ${targetLabel}` : ''}!`,
          'commander',
          now,
          actorId,
          true,
        );
      } else {
        pushLog(
          state,
          `${player.name} conjurou ${def.name}${targetLabel ? ` mirando em ${targetLabel}` : ''}.`,
          'action',
          now,
          actorId,
          player.isBot || Boolean(targetLabel),
        );
      }

      // Place non-land spell onto the LIFO stack (kept out of zones until resolution or counter)
      const stackWasNonEmpty = state.stack.length > 0;
      removeCardFromAllZones(state, card.instanceId);
      card.revealedTo = ['*'];

      // Permanent spells do NOT execute def.effects on resolution: those are
      // static/activated data (mana rocks, equipment, lords). Enter-the-
      // battlefield effects must be declared as explicit etb triggers,
      // enqueued when the permanent enters (see resolveStackTopItem).
      const hasStructuredEffects = Boolean(
        def.isInstantOrSorcery && !def.isFallback && def.effects && def.effects.length > 0,
      );
      const effectPayload: CardEffect[] | 'manual' = hasStructuredEffects ? def.effects! : 'manual';
      const stackItem: StackItem = {
        id: nextId(state, 'stk'),
        kind: 'spell',
        sourceCardId: card.instanceId,
        sourceDefinitionId: def.id,
        sourceName: def.name,
        controllerId: actorId,
        ownerId: card.ownerId,
        fromCommandZone,
        targetIds: action.targetId ? [action.targetId] : [],
        targetPlayerId: action.targetId && state.players[action.targetId] ? action.targetId : undefined,
        effect: effectPayload,
        description: describeEffectList(effectPayload, targetLabel),
      };

      state.stack.push(stackItem);
      if (stackWasNonEmpty) {
        state.stackResponsesCount += 1;
      }
      state.priorityPasses = [];
      state.priorityPlayerId =
        state.mode === 'goldfish' ? actorId : getNextLivingPlayerId(state, actorId);

      if (!hasStructuredEffects && !def.isLand && !def.isCreature && !def.triggers?.length) {
        notice = targetLabel
          ? `${player.name} colocou ${def.name} na pilha mirando em ${targetLabel}. Efeito não automatizado — resolva manualmente.`
          : 'Carta na pilha sem efeito automatizado — resolva manualmente.';
        pushLog(
          state,
          targetLabel
            ? `${def.name} entrou na pilha mirando em ${targetLabel} — resolva manualmente.`
            : `${def.name} entrou na pilha — efeito não automatizado, resolva manualmente.`,
          'info',
          now,
          actorId,
          true,
        );
      }

      advancePriorityWithAutoPass(state, effectCtx, now);

      if (findDuplicateNonTokenCards(state).length > 0) {
        return {
          ok: false,
          state: prevState,
          error: 'Estado inválido: carta duplicada detectada.',
        };
      }

      return { ok: true, state, notice };
    }

    case 'activate_ability': {
      const card = state.cards[action.cardInstanceId];
      const def = card ? state.definitions[card.definitionId] : undefined;
      if (!card || !def) {
        return { ok: false, state: prevState, error: 'Carta não encontrada.' };
      }
      const abilityIndex = action.abilityIndex ?? 0;
      const ability = def.activatedAbilities?.[abilityIndex];
      if (!ability) {
        return {
          ok: false,
          state: prevState,
          error: `${def.name} não tem habilidade ativada cadastrada.`,
        };
      }
      if (!action.manualOverride) {
        const blocker = getActivatedAbilityBlocker(
          state,
          actorId,
          card.instanceId,
          abilityIndex,
          action.targetId,
        );
        if (blocker) {
          return { ok: false, state: prevState, error: blocker };
        }
      } else if (card.controllerId !== actorId || card.zone !== 'battlefield') {
        return {
          ok: false,
          state: prevState,
          error: 'A habilidade só pode ser ativada numa permanente sua no campo de batalha.',
        };
      }

      // Pay costs: mana first (auto-tap planner, source excluded when the
      // ability also costs {T}), then tap the source itself.
      const needsTap = ability.cost.some((c) => c.type === 'tap');
      const manaCost = abilityManaCost(ability);
      if (manaCost) {
        const plan = computeAutoTapPlan(
          state,
          actorId,
          manaCost,
          0,
          needsTap ? [card.instanceId] : [],
        );
        if (plan.canPay) {
          applyAutoTapPlan(state, actorId, plan);
        } else if (!action.manualOverride) {
          return {
            ok: false,
            state: prevState,
            error: `Mana insuficiente para ativar ${def.name}.`,
          };
        }
      }
      if (needsTap) {
        card.tapped = true;
      }

      const targetLabel = action.targetId ? getTargetDisplayName(state, action.targetId) : null;
      const description = ability.description ?? describeEffectList(ability.effects, targetLabel);
      const stackItem: StackItem = {
        id: nextId(state, 'stk'),
        kind: 'ability',
        sourceCardId: card.instanceId,
        sourceDefinitionId: def.id,
        sourceName: def.name,
        controllerId: actorId,
        ownerId: card.ownerId,
        targetIds: action.targetId ? [action.targetId] : [],
        targetPlayerId:
          action.targetId && state.players[action.targetId] ? action.targetId : undefined,
        effect: ability.effects,
        description,
      };
      const stackWasNonEmpty = state.stack.length > 0;
      state.stack.push(stackItem);
      if (stackWasNonEmpty) {
        state.stackResponsesCount += 1;
      }
      pushLog(
        state,
        `${player.name} ativou a habilidade de ${def.name}: ${description}.`,
        'action',
        now,
        actorId,
        true,
      );
      state.priorityPasses = [];
      state.priorityPlayerId =
        state.mode === 'goldfish' ? actorId : getNextLivingPlayerId(state, actorId);
      advancePriorityWithAutoPass(state, effectCtx, now);
      return { ok: true, state };
    }

    case 'tap_card': {
      const card = state.cards[action.cardInstanceId];
      if (!card || card.controllerId !== actorId) {
        return { ok: false, state: prevState, error: 'Carta não encontrada ou não controlada por você.' };
      }
      card.tapped = action.tapped ?? !card.tapped;
      const def = state.definitions[card.definitionId];
      pushLog(
        state,
        `${player.name} ${card.tapped ? 'virou' : 'desvirou'} ${def?.name ?? 'carta'}.`,
        'action',
        now,
        actorId,
      );
      return { ok: true, state };
    }

    case 'untap_all': {
      untapPlayerPermanents(state, actorId);
      pushLog(state, `${player.name} desvirou todas as suas permanentes.`, 'action', now, actorId);
      return { ok: true, state };
    }

    case 'flip_card': {
      const card = state.cards[action.cardInstanceId];
      if (!card || (card.ownerId !== actorId && card.controllerId !== actorId)) {
        return { ok: false, state: prevState, error: 'Carta não encontrada.' };
      }
      const def = state.definitions[card.definitionId];
      if (!def || def.faces.length < 2) {
        return { ok: false, state: prevState, error: 'Esta carta não é dupla-face.' };
      }
      card.activeFace = card.activeFace === 0 ? 1 : 0;
      const faceName = def.faces[card.activeFace]?.name ?? def.name;
      pushLog(state, `${player.name} virou a face de ${def.name} → ${faceName}.`, 'action', now, actorId);
      return { ok: true, state };
    }

    case 'create_token': {
      const created = spawnTokenInternal(state, actorId, action.spec);
      pushLog(
        state,
        `${player.name} criou ${created.length} ficha(s) ${action.spec.name}${action.spec.isTreasure ? '' : ` (${action.spec.power}/${action.spec.toughness})`}.`,
        'action',
        now,
        actorId,
      );
      return { ok: true, state };
    }

    case 'modify_counter': {
      const card = state.cards[action.cardInstanceId];
      if (!card) {
        return { ok: false, state: prevState, error: 'Carta não encontrada.' };
      }
      const key = action.counter.trim() || '+1/+1';
      const next = (card.counters[key] ?? 0) + action.delta;
      if (next <= 0) {
        delete card.counters[key];
      } else {
        card.counters[key] = next;
      }
      const def = state.definitions[card.definitionId];
      pushLog(
        state,
        `${player.name} ajustou marcador "${key}" em ${def?.name ?? 'carta'} (${action.delta >= 0 ? `+${action.delta}` : action.delta} → ${Math.max(0, next)}).`,
        'action',
        now,
        actorId,
      );
      return { ok: true, state };
    }

    case 'attach_card': {
      const card = state.cards[action.cardInstanceId];
      if (!card || card.zone !== 'battlefield') {
        return { ok: false, state: prevState, error: 'Apenas permanentes no campo podem ser anexadas.' };
      }
      if (action.targetInstanceId === null) {
        card.attachedToId = null;
        pushLog(state, `${player.name} desanexou ${state.definitions[card.definitionId]?.name ?? 'carta'}.`, 'action', now, actorId);
        return { ok: true, state };
      }
      const target = state.cards[action.targetInstanceId];
      if (!target || target.zone !== 'battlefield' || target.instanceId === card.instanceId) {
        return { ok: false, state: prevState, error: 'Alvo inválido para anexar.' };
      }
      card.attachedToId = target.instanceId;
      pushLog(
        state,
        `${player.name} anexou ${state.definitions[card.definitionId]?.name ?? 'carta'} em ${state.definitions[target.definitionId]?.name ?? 'alvo'}.`,
        'action',
        now,
        actorId,
      );
      return { ok: true, state };
    }

    case 'equip_card': {
      const equipCard = state.cards[action.equipmentInstanceId];
      const targetCreature = state.cards[action.targetCreatureId];
      const equipDef = equipCard ? state.definitions[equipCard.definitionId] : undefined;
      const targetDef = targetCreature ? state.definitions[targetCreature.definitionId] : undefined;

      if (!equipCard || !equipDef || equipCard.zone !== 'battlefield') {
        return { ok: false, state: prevState, error: 'Equipamento não está no campo de batalha.' };
      }
      if (equipCard.controllerId !== actorId) {
        return { ok: false, state: prevState, error: 'Você não controla este equipamento.' };
      }
      if (!isEquipmentCard(equipDef)) {
        return { ok: false, state: prevState, error: `${equipDef.name} não é um Equipamento.` };
      }
      if (!targetCreature || !targetDef || targetCreature.zone !== 'battlefield' || !targetDef.isCreature) {
        return { ok: false, state: prevState, error: 'Alvo inválido para equipar.' };
      }
      if (targetCreature.controllerId !== actorId) {
        return { ok: false, state: prevState, error: 'Você só pode equipar criaturas que controla.' };
      }

      const isSorceryTiming =
        state.mode === 'goldfish' ||
        state.rulesMode === 'assisted' ||
        (state.activePlayerId === actorId && (state.phase === 'main1' || state.phase === 'main2'));

      if (!isSorceryTiming && !action.manualOverride) {
        return {
          ok: false,
          state: prevState,
          error: 'Equipar só pode ser feito na sua fase principal (main1/main2).',
        };
      }

      const equipCost = equipDef.attachmentBonus?.equipCost;
      if (equipCost && !action.manualOverride) {
        const plan = computeAutoTapPlan(state, actorId, equipCost, 0);
        if (state.rulesMode === 'guided' && !plan.canPay) {
          return {
            ok: false,
            state: prevState,
            error: `Mana insuficiente para equipar ${equipDef.name} (custo: ${plan.totalCost}, disponível: ${plan.availableTotal}).`,
          };
        }
        if (plan.canPay) {
          applyAutoTapPlan(state, actorId, plan);
        }
      }

      equipCard.attachedToId = targetCreature.instanceId;
      pushLog(
        state,
        `${player.name} equipou ${equipDef.name} em ${targetDef.name}.`,
        'action',
        now,
        actorId,
        true,
      );
      return { ok: true, state };
    }

    case 'adjust_counter_stat': {
      const targetId = action.targetPlayerId ?? actorId;
      const target = state.players[targetId];
      if (!target) {
        return { ok: false, state: prevState, error: 'Jogador alvo não encontrado.' };
      }
      const labelMap = {
        poison: 'Veneno',
        energy: 'Energia',
        experience: 'Experiência',
      } as const;
      if (action.stat === 'poison') {
        target.poisonCounters = Math.max(0, target.poisonCounters + action.delta);
        pushLog(
          state,
          `${player.name} ajustou ${labelMap.poison} de ${target.name} (${action.delta >= 0 ? `+${action.delta}` : action.delta} → ${target.poisonCounters}/10).`,
          'action',
          now,
          actorId,
          target.poisonCounters >= 10,
        );
        checkPlayerEliminations(state, (text, kind) => pushLog(state, text, kind, now, undefined, true));
      } else if (action.stat === 'energy') {
        target.energyCounters = Math.max(0, target.energyCounters + action.delta);
        pushLog(
          state,
          `${player.name} ajustou ${labelMap.energy} de ${target.name} (${action.delta >= 0 ? `+${action.delta}` : action.delta} → ${target.energyCounters}).`,
          'action',
          now,
          actorId,
        );
      } else {
        target.experienceCounters = Math.max(0, target.experienceCounters + action.delta);
        pushLog(
          state,
          `${player.name} ajustou ${labelMap.experience} de ${target.name} (${action.delta >= 0 ? `+${action.delta}` : action.delta} → ${target.experienceCounters}).`,
          'action',
          now,
          actorId,
        );
      }
      return { ok: true, state };
    }

    case 'set_monarch': {
      if (action.targetPlayerId === null) {
        state.monarchPlayerId = null;
        pushLog(state, `${player.name} removeu o título de Monarca.`, 'action', now, actorId, true);
        return { ok: true, state };
      }
      const target = state.players[action.targetPlayerId];
      if (!target) {
        return { ok: false, state: prevState, error: 'Jogador alvo não encontrado.' };
      }
      state.monarchPlayerId = target.playerId;
      pushLog(state, `${target.name} tornou-se o Monarca!`, 'action', now, actorId, true);
      return { ok: true, state };
    }

    case 'adjust_life': {
      const targetId = action.targetPlayerId ?? actorId;
      const target = state.players[targetId];
      if (!target) {
        return { ok: false, state: prevState, error: 'Jogador alvo não encontrado.' };
      }
      target.life += action.delta;
      pushLog(
        state,
        `${player.name} ajustou a vida de ${target.name} (${action.delta >= 0 ? `+${action.delta}` : action.delta} → ${target.life}).`,
        'action',
        now,
        actorId,
      );
      checkPlayerEliminations(state, (text, kind) => pushLog(state, text, kind, now, undefined, true));
      return { ok: true, state };
    }

    case 'adjust_commander_damage': {
      const targetId = action.targetPlayerId ?? actorId;
      const target = state.players[targetId];
      const cmdCard = state.cards[action.commanderInstanceId];
      if (!target || !cmdCard) {
        return { ok: false, state: prevState, error: 'Jogador ou comandante inválido.' };
      }
      const prev = target.commanderDamageReceived[action.commanderInstanceId] ?? 0;
      const next = Math.max(0, prev + action.delta);
      target.commanderDamageReceived[action.commanderInstanceId] = next;
      const cmdName = state.definitions[cmdCard.definitionId]?.name ?? 'Comandante';
      pushLog(
        state,
        `Dano de comandante (${cmdName}) em ${target.name}: ${prev} → ${next}/21.`,
        'commander',
        now,
        actorId,
        true,
      );
      checkPlayerEliminations(state, (text, kind) => pushLog(state, text, kind, now, undefined, true));
      return { ok: true, state };
    }

    case 'reveal_card': {
      const card = state.cards[action.cardInstanceId];
      if (!card || card.ownerId !== actorId) {
        return { ok: false, state: prevState, error: 'Você só pode revelar cartas suas.' };
      }
      const viewer = action.targetPlayerId ?? '*';
      if (!card.revealedTo.includes('*') && !card.revealedTo.includes(viewer)) {
        card.revealedTo.push(viewer);
      }
      const def = state.definitions[card.definitionId];
      pushLog(
        state,
        `${player.name} revelou ${def?.name ?? 'uma carta'}${viewer === '*' ? ' para todos' : ''}.`,
        'action',
        now,
        actorId,
      );
      return { ok: true, state };
    }

    case 'reveal_hand': {
      const viewer = action.targetPlayerId ?? '*';
      for (const cid of player.zones.hand) {
        const c = state.cards[cid];
        if (!c) continue;
        if (!c.revealedTo.includes('*') && !c.revealedTo.includes(viewer)) {
          c.revealedTo.push(viewer);
        }
      }
      pushLog(state, `${player.name} revelou toda a mão${viewer === '*' ? ' para todos' : ''}.`, 'action', now, actorId);
      return { ok: true, state };
    }

    case 'declare_attackers': {
      let attackTriggersAdded = 0;
      const res = declareAttackers(
        state,
        actorId,
        action.attackers,
        effectCtx.addLog,
        (s, card, def, defenderPlayerId) => {
          attackTriggersAdded += enqueueExplicitTriggers(
            s,
            card,
            def,
            actorId,
            'attack',
            now,
            defenderPlayerId,
          );
        },
      );
      if (!res.ok) return { ok: false, state: prevState, error: res.error };
      clearAllManaPools(state);
      state.botActionsInPhase = 0;
      if (attackTriggersAdded > 0) {
        state.priorityPasses = [];
        state.priorityPlayerId =
          state.mode === 'goldfish' ? actorId : getNextLivingPlayerId(state, actorId);
        advancePriorityWithAutoPass(state, effectCtx, now);
      }
      return { ok: true, state };
    }

    case 'declare_blockers': {
      const res = declareBlockers(state, actorId, action.blockers, effectCtx.addLog);
      if (!res.ok) return { ok: false, state: prevState, error: res.error };
      if (state.phase === 'combat_damage') {
        clearAllManaPools(state);
        state.botActionsInPhase = 0;
      }
      return { ok: true, state };
    }

    case 'resolve_combat_damage': {
      const stackBefore = state.stack.length;
      const res = resolveCombatDamage(state, effectCtx.addLog, effectCtx.onPermanentDied);
      if (!res.ok) return { ok: false, state: prevState, error: res.error };
      clearAllManaPools(state);
      state.botActionsInPhase = 0;
      if (state.stack.length > stackBefore) {
        state.priorityPasses = [];
        state.priorityPlayerId =
          state.mode === 'goldfish' ? actorId : getNextLivingPlayerId(state, actorId);
        advancePriorityWithAutoPass(state, effectCtx, now);
      }
      return { ok: true, state };
    }

    case 'pass_priority': {
      if (state.stack.length === 0) {
        return { ok: true, state };
      }
      if (state.mode === 'goldfish') {
        resolveStackTopItem(state, effectCtx, now);
        return { ok: true, state };
      }
      if (!state.priorityPasses.includes(actorId)) {
        state.priorityPasses.push(actorId);
      }
      state.priorityPlayerId = getNextLivingPlayerId(state, actorId);
      advancePriorityWithAutoPass(state, effectCtx, now);
      return { ok: true, state };
    }

    case 'resolve_stack_top': {
      if (state.stack.length === 0) {
        return { ok: false, state: prevState, error: 'A pilha está vazia.' };
      }
      resolveStackTopItem(state, effectCtx, now);
      if (state.stack.length > 0 && state.mode !== 'goldfish') {
        advancePriorityWithAutoPass(state, effectCtx, now);
      }
      return { ok: true, state };
    }

    case 'remove_stack_item': {
      const idx = state.stack.findIndex((item) => item.id === action.stackItemId);
      if (idx === -1) {
        return { ok: false, state: prevState, error: 'Item não encontrado na pilha.' };
      }
      const [removed] = state.stack.splice(idx, 1);
      if (removed.kind === 'spell') {
        const card = state.cards[removed.sourceCardId];
        if (card) {
          sendPermanentToGraveyardOrCommandZone(state, card, effectCtx.addLog, 'graveyard');
        }
      }
      pushLog(
        state,
        `${player.name} removeu ${removed.sourceName} da pilha.`,
        'warning',
        now,
        actorId,
        true,
      );
      if (state.stack.length === 0) {
        state.priorityPasses = [];
        state.stackResponsesCount = 0;
        state.priorityPlayerId = state.activePlayerId;
      } else {
        state.priorityPasses = [];
        state.priorityPlayerId = state.activePlayerId;
        if (state.mode !== 'goldfish') {
          advancePriorityWithAutoPass(state, effectCtx, now);
        }
      }
      return { ok: true, state };
    }

    case 'set_auto_pass': {
      const currentlyOn = state.autoPassPlayers.includes(actorId);
      if (action.enabled && !currentlyOn) {
        state.autoPassPlayers.push(actorId);
      } else if (!action.enabled && currentlyOn) {
        state.autoPassPlayers = state.autoPassPlayers.filter((id) => id !== actorId);
      }
      if (action.enabled && state.stack.length > 0 && state.priorityPlayerId === actorId) {
        advancePriorityWithAutoPass(state, effectCtx, now);
      }
      return { ok: true, state };
    }

    case 'advance_phase': {
      if (state.activePlayerId !== actorId) {
        return { ok: false, state: prevState, error: 'Apenas o jogador ativo pode avançar a fase.' };
      }
      // Clear mana pool on EVERY phase transition!
      clearAllManaPools(state);
      state.botActionsInPhase = 0;

      if (state.phase === 'combat_damage') {
        resolveCombatDamage(state, effectCtx.addLog);
        return { ok: true, state };
      }
      if (state.phase === 'end') {
        advanceTurn(state, now);
        return { ok: true, state };
      }

      const idx = TURN_PHASE_ORDER.indexOf(state.phase);
      let nextPhase = TURN_PHASE_ORDER[idx + 1] ?? 'end';

      if ((nextPhase === 'combat_blockers' || nextPhase === 'combat_damage') && !state.combat) {
        nextPhase = 'main2';
      }

      state.phase = nextPhase;

      if (nextPhase === 'untap') {
        untapPlayerPermanents(state, actorId);
        pushLog(state, `${player.name} desvirou todas as permanentes.`, 'system', now, actorId);
      } else if (nextPhase === 'draw') {
        const drawn = drawCardsInternal(state, actorId, 1);
        pushLog(state, `${player.name} comprou ${drawn} carta(s) na fase de compra.`, 'action', now, actorId);
      } else if (nextPhase === 'end' && state.monarchPlayerId === actorId) {
        const drawn = drawCardsInternal(state, actorId, 1);
        pushLog(state, `${player.name} (Monarca) comprou ${drawn} carta(s) na etapa final.`, 'action', now, actorId, true);
      }

      return { ok: true, state };
    }

    case 'pass_turn': {
      if (state.activePlayerId !== actorId && state.mode !== 'goldfish') {
        return { ok: false, state: prevState, error: 'Não é o seu turno.' };
      }
      advanceTurn(state, now);
      return { ok: true, state };
    }

    case 'concede': {
      player.eliminated = true;
      player.eliminationReason = 'Desistiu da partida';
      pushLog(state, `${player.name} desistiu da partida.`, 'system', now, actorId, true);
      checkPlayerEliminations(state, (text, kind) => pushLog(state, text, kind, now, undefined, true));
      if (state.activePlayerId === actorId && !state.winnerId) {
        advanceTurn(state, now);
      }
      return { ok: true, state };
    }
  }
}

export function sanitizeStateForPlayer(state: EdhGameState, viewerId: string): SanitizedEdhState {
  const players: Record<string, SanitizedPlayerState> = {};
  const visibleCardIds = new Set<string>();
  const visibleDefIds = new Set<string>();

  const pendingForViewer =
    state.pendingView && state.pendingView.playerId === viewerId
      ? {
          kind: state.pendingView.kind,
          playerId: state.pendingView.playerId,
          cardIds: [...state.pendingView.cardIds],
          filterType: state.pendingView.filterType,
          destination: state.pendingView.destination,
          tapped: state.pendingView.tapped,
          reveal: state.pendingView.reveal,
        }
      : null;

  if (pendingForViewer) {
    for (const id of pendingForViewer.cardIds) {
      visibleCardIds.add(id);
    }
  }

  for (const [pid, p] of Object.entries(state.players)) {
    const isSelf = pid === viewerId;
    const visibleHand = isSelf
      ? [...p.zones.hand]
      : p.zones.hand.filter((cid) => {
          const card = state.cards[cid];
          return Boolean(card && (card.revealedTo.includes('*') || card.revealedTo.includes(viewerId)));
        });

    for (const cid of p.zones.battlefield) visibleCardIds.add(cid);
    for (const cid of p.zones.graveyard) visibleCardIds.add(cid);
    for (const cid of p.zones.exile) visibleCardIds.add(cid);
    for (const cid of p.zones.commandZone) visibleCardIds.add(cid);
    for (const cid of visibleHand) visibleCardIds.add(cid);

    players[pid] = {
      playerId: p.playerId,
      name: p.name,
      isBot: p.isBot,
      botArchetype: p.botArchetype,
      deckName: p.deckName,
      life: p.life,
      poisonCounters: p.poisonCounters,
      energyCounters: p.energyCounters,
      experienceCounters: p.experienceCounters,
      commanderIds: [...p.commanderIds],
      commanderTax: { ...p.commanderTax },
      commanderDamageReceived: { ...p.commanderDamageReceived },
      manaPool: { ...p.manaPool },
      landPlaysThisTurn: p.landPlaysThisTurn,
      extraLandPlaysThisTurn: p.extraLandPlaysThisTurn,
      mulligansTaken: p.mulligansTaken,
      recentDamageTakenFrom: { ...p.recentDamageTakenFrom },
      eliminated: p.eliminated,
      eliminationReason: p.eliminationReason,
      zones: {
        battlefield: [...p.zones.battlefield],
        graveyard: [...p.zones.graveyard],
        exile: [...p.zones.exile],
        commandZone: [...p.zones.commandZone],
        hand: visibleHand,
      },
      handCount: p.zones.hand.length,
      libraryCount: p.zones.library.length,
    };
  }

  for (const item of state.stack) {
    if (state.cards[item.sourceCardId]) {
      visibleCardIds.add(item.sourceCardId);
    }
    visibleDefIds.add(item.sourceDefinitionId);
  }

  const cards: Record<string, CardInstance> = {};
  for (const cid of visibleCardIds) {
    const c = state.cards[cid];
    if (!c) continue;
    cards[cid] = {
      ...c,
      counters: { ...c.counters },
      tempKeywords: [...(c.tempKeywords ?? [])],
      revealedTo: [...c.revealedTo],
    };
    visibleDefIds.add(c.definitionId);
  }

  const definitions: Record<string, CardDefinition> = {};
  for (const defId of visibleDefIds) {
    const def = state.definitions[defId];
    if (def) {
      definitions[defId] = def;
    }
  }

  return {
    formatId: state.formatId,
    startingLife: state.startingLife,
    mode: state.mode,
    rulesMode: state.rulesMode,
    turnNumber: state.turnNumber,
    turnOrder: [...state.turnOrder],
    activePlayerId: state.activePlayerId,
    phase: state.phase,
    players,
    definitions,
    cards,
    stack: state.stack.map((item) => ({
      ...item,
      targetIds: [...item.targetIds],
      effect: item.effect === 'manual' ? 'manual' : item.effect.map((e) => ({ ...e })),
    })),
    priorityPlayerId: state.priorityPlayerId,
    priorityPasses: [...state.priorityPasses],
    autoPassPlayers: [...state.autoPassPlayers],
    monarchPlayerId: state.monarchPlayerId,
    combat: state.combat
      ? {
          attackerPlayerId: state.combat.attackerPlayerId,
          attackers: state.combat.attackers.map((a) => ({ ...a })),
          blockers: state.combat.blockers.map((b) => ({ ...b })),
          defendersReady: [...state.combat.defendersReady],
        }
      : null,
    pendingView: pendingForViewer,
    lastCommanderReturn:
      state.lastCommanderReturn && state.lastCommanderReturn.playerId === viewerId
        ? { ...state.lastCommanderReturn }
        : null,
    lastToast: state.lastToast ? { ...state.lastToast } : null,
    log: state.log.slice(-80),
    canUndo: state.undoStack.length > 0,
    winnerId: state.winnerId,
  };
}

export const edhGameAdapter: GameAdapter<EdhGameState, SanitizedEdhState, EdhAction, SavedDeck> = {
  gameType: 'edh',
  minPlayers: 1,
  maxPlayers: 4,
  createInitialState: ({ seats, decksByPlayerId, now, rng }) =>
    createInitialEdhState({ seats, decksByPlayerId, now, rng }),
  applyAction: (state, actorId, action, now, rng) =>
    applyEdhAction(state, actorId, action, now, rng),
  sanitizeForPlayer: (state, viewerId) => sanitizeStateForPlayer(state, viewerId),
  needsBotStep: (state) => needsBotStep(state),
  decideBotAction: (state, botId) => decideNextBotAction(state, botId),
};

export { sendPermanentToGraveyardOrCommandZone, sendPermanentToGraveyardOrCommandZone as sendCreatureToDeathZone };
