import { getCommanderTaxExtraCost, parseManaCost } from './rules.ts';
import { ZONE_LABELS } from './types.ts';
import type {
  CardDefinition,
  CardInstance,
  EdhGameState,
  ManaColor,
  ManaPool,
  ManaSymbol,
  PlayerState,
  RulesMode,
  TurnPhase,
} from './types.ts';

const ALL_COLORS: readonly ManaColor[] = ['W', 'U', 'B', 'R', 'G'];

export function emptyManaPool(): ManaPool {
  return { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
}

export function getManaPoolTotal(pool: ManaPool): number {
  return pool.W + pool.U + pool.B + pool.R + pool.G + pool.C;
}

export interface ManaSourceProfile {
  cardInstanceId: string;
  amount: number;
  produces: ManaSymbol[];
  isAnyColor: boolean;
  /** Lower = tap first (colorless/basics before dual/any-color lands). */
  flexibility: number;
  sacrificesOnTap: boolean;
}

export interface AutoTapPlan {
  canPay: boolean;
  sourcesToTap: string[];
  poolAfter: ManaPool;
  totalCost: number;
  availableTotal: number;
}

function getBasicLandColor(def: CardDefinition): ManaSymbol | null {
  const lower = def.name.toLowerCase();
  if (lower.includes('plains')) return 'W';
  if (lower.includes('island')) return 'U';
  if (lower.includes('swamp')) return 'B';
  if (lower.includes('mountain')) return 'R';
  if (lower.includes('forest')) return 'G';
  if (lower.includes('wastes')) return 'C';
  return null;
}

export function getManaSourceProfile(card: CardInstance, def: CardDefinition): ManaSourceProfile | null {
  if (card.zone !== 'battlefield' || card.tapped) return null;

  // Treasure tokens sacrifice to add 1 mana of any color
  if (card.isTreasure || def.typeLine.toLowerCase().includes('treasure')) {
    return {
      cardInstanceId: card.instanceId,
      amount: 1,
      produces: [...ALL_COLORS],
      isAnyColor: true,
      flexibility: 4,
      sacrificesOnTap: true,
    };
  }

  // Mana-producing creatures cannot tap if summoning sick (unless haste)
  const hasHaste = def.keywords.includes('haste') || card.tempKeywords.includes('haste');
  if (def.isCreature && card.summoningSick && !hasHaste) {
    return null;
  }

  // Check structured mana_rock effect first (covers artifacts & mana dorks)
  const rock = def.effects?.find((e) => e.type === 'mana_rock');
  if (rock && rock.type === 'mana_rock') {
    const anyColor = Boolean(rock.isAnyColor);
    const produces: ManaSymbol[] = anyColor
      ? [...ALL_COLORS]
      : rock.produces && rock.produces.length > 0
        ? [...rock.produces]
        : ['C'];
    const flexibility = anyColor
      ? 5
      : produces.length === 1 && produces[0] === 'C'
        ? 0
        : produces.length;
    return {
      cardInstanceId: card.instanceId,
      amount: Math.max(1, rock.manaAmount),
      produces,
      isAnyColor: anyColor,
      flexibility,
      sacrificesOnTap: false,
    };
  }

  if (def.isLand) {
    const basicColor = getBasicLandColor(def);
    if (basicColor) {
      return {
        cardInstanceId: card.instanceId,
        amount: 1,
        produces: [basicColor],
        isAnyColor: false,
        flexibility: basicColor === 'C' ? 0 : 1,
        sacrificesOnTap: false,
      };
    }

    const lowerName = def.name.toLowerCase();
    if (lowerName === 'command tower') {
      return {
        cardInstanceId: card.instanceId,
        amount: 1,
        produces: [...ALL_COLORS],
        isAnyColor: true,
        flexibility: 5,
        sacrificesOnTap: false,
      };
    }

    if (def.colorIdentity.length > 0) {
      return {
        cardInstanceId: card.instanceId,
        amount: 1,
        produces: [...def.colorIdentity],
        isAnyColor: false,
        flexibility: def.colorIdentity.length + 1,
        sacrificesOnTap: false,
      };
    }

    return {
      cardInstanceId: card.instanceId,
      amount: 1,
      produces: ['C'],
      isAnyColor: false,
      flexibility: 0,
      sacrificesOnTap: false,
    };
  }

  return null;
}

export function getPlayerManaSources(state: EdhGameState, playerId: string): ManaSourceProfile[] {
  const player = state.players[playerId];
  if (!player) return [];
  const sources: ManaSourceProfile[] = [];
  for (const cid of player.zones.battlefield) {
    const card = state.cards[cid];
    const def = card ? state.definitions[card.definitionId] : undefined;
    if (!card || !def) continue;
    const profile = getManaSourceProfile(card, def);
    if (profile) sources.push(profile);
  }
  return sources;
}

export function getTotalAvailableMana(state: EdhGameState, playerId: string): number {
  const player = state.players[playerId];
  if (!player) return 0;
  const fromPool = getManaPoolTotal(player.manaPool);
  const fromSources = getPlayerManaSources(state, playerId).reduce((sum, s) => sum + s.amount, 0);
  return fromPool + fromSources;
}

/**
 * Pure mana-payment & auto-tap planner.
 * Prioritizes:
 * 1. Matching colors already in manaPool
 * 2. Basic / single-color sources before dual / any-color sources (preserving flexibility)
 * 3. Colorless mana first for generic costs & commander tax
 */
export function computeAutoTapPlan(
  state: EdhGameState,
  playerId: string,
  manaCost: string,
  extraGenericCost = 0,
  excludeSourceIds: readonly string[] = [],
): AutoTapPlan {
  const player = state.players[playerId];
  const parsed = parseManaCost(manaCost);
  const genericNeeded = parsed.generic + Math.max(0, extraGenericCost);
  const totalCost = parsed.total + Math.max(0, extraGenericCost);

  if (!player) {
    return {
      canPay: false,
      sourcesToTap: [],
      poolAfter: emptyManaPool(),
      totalCost,
      availableTotal: 0,
    };
  }

  const pool: ManaPool = { ...player.manaPool };
  const sources = getPlayerManaSources(state, playerId).filter(
    (src) => !excludeSourceIds.includes(src.cardInstanceId),
  );
  const availableTotal = getManaPoolTotal(pool) + sources.reduce((sum, s) => sum + s.amount, 0);

  if (totalCost === 0) {
    return {
      canPay: true,
      sourcesToTap: [],
      poolAfter: pool,
      totalCost: 0,
      availableTotal,
    };
  }

  const used = new Set<string>();
  const sourcesToTap: string[] = [];

  // Step 1: Pay colored requirements
  for (const color of ALL_COLORS) {
    let need = parsed[color];
    if (need <= 0) continue;

    // Spend floating pool first
    const fromPool = Math.min(pool[color], need);
    pool[color] -= fromPool;
    need -= fromPool;

    // Tap least flexible sources that produce this color (and prefer non-Treasure unless needed)
    if (need > 0) {
      const candidates = sources
        .filter((s) => !used.has(s.cardInstanceId) && (s.isAnyColor || s.produces.includes(color)))
        .sort(
          (a, b) =>
            Number(a.sacrificesOnTap) - Number(b.sacrificesOnTap) ||
            a.flexibility - b.flexibility ||
            a.amount - b.amount,
        );

      for (const src of candidates) {
        if (need <= 0) break;
        used.add(src.cardInstanceId);
        sourcesToTap.push(src.cardInstanceId);
        const applied = Math.min(src.amount, need);
        need -= applied;
        const leftover = src.amount - applied;
        if (leftover > 0) {
          const leftoverSymbol = src.produces[0] ?? 'C';
          pool[leftoverSymbol] += leftover;
        }
      }
    }

    if (need > 0) {
      return {
        canPay: false,
        sourcesToTap: [],
        poolAfter: { ...player.manaPool },
        totalCost,
        availableTotal,
      };
    }
  }

  // Step 2: Pay generic cost (+ commander tax)
  let remainingGeneric = genericNeeded;

  // Spend colorless pool first
  if (remainingGeneric > 0) {
    const spendC = Math.min(pool.C, remainingGeneric);
    pool.C -= spendC;
    remainingGeneric -= spendC;
  }

  // Spend colored pool if needed
  for (const color of ALL_COLORS) {
    if (remainingGeneric <= 0) break;
    const spend = Math.min(pool[color], remainingGeneric);
    pool[color] -= spend;
    remainingGeneric -= spend;
  }

  // Tap remaining sources: colorless first, then basic, then dual, then any-color, treasures last
  if (remainingGeneric > 0) {
    const rest = sources
      .filter((s) => !used.has(s.cardInstanceId))
      .sort(
        (a, b) =>
          Number(a.sacrificesOnTap) - Number(b.sacrificesOnTap) ||
          a.flexibility - b.flexibility ||
          b.amount - a.amount,
      );

    for (const src of rest) {
      if (remainingGeneric <= 0) break;
      used.add(src.cardInstanceId);
      sourcesToTap.push(src.cardInstanceId);
      const applied = Math.min(src.amount, remainingGeneric);
      remainingGeneric -= applied;
      const leftover = src.amount - applied;
      if (leftover > 0) {
        const leftoverSymbol = src.produces[0] ?? 'C';
        pool[leftoverSymbol] += leftover;
      }
    }
  }

  if (remainingGeneric > 0) {
    return {
      canPay: false,
      sourcesToTap: [],
      poolAfter: { ...player.manaPool },
      totalCost,
      availableTotal,
    };
  }

  return {
    canPay: true,
    sourcesToTap,
    poolAfter: pool,
    totalCost,
    availableTotal,
  };
}

/**
 * Applies a previously validated AutoTapPlan to state, tapping chosen permanents
 * and sacrificing any Treasure tokens used.
 */
export function applyAutoTapPlan(
  state: EdhGameState,
  playerId: string,
  plan: AutoTapPlan,
): number {
  const player = state.players[playerId];
  if (!player) return 0;

  let tappedCount = 0;
  for (const cid of plan.sourcesToTap) {
    const card = state.cards[cid];
    const def = card ? state.definitions[card.definitionId] : undefined;
    if (!card || !def) continue;

    if (card.isTreasure || def.typeLine.toLowerCase().includes('treasure')) {
      player.zones.battlefield = player.zones.battlefield.filter((id) => id !== cid);
      delete state.cards[cid];
      tappedCount += 1;
      continue;
    }

    card.tapped = true;
    tappedCount += 1;
  }

  player.manaPool = { ...plan.poolAfter };
  return tappedCount;
}

export function clearAllManaPools(state: EdhGameState): void {
  for (const player of Object.values(state.players)) {
    player.manaPool = emptyManaPool();
  }
}

export interface CommanderCastStatus {
  canCast: boolean;
  reason: string | null;
  inCommandZone: boolean;
  casts: number;
  tax: number;
  totalCost: number;
  availableMana: number;
  canPay: boolean;
}

export type CommanderCastStateView = {
  mode: 'multiplayer' | 'bots' | 'goldfish';
  rulesMode: RulesMode;
  activePlayerId: string;
  phase: TurnPhase;
  players: Record<
    string,
    {
      manaPool: ManaPool;
      commanderTax: Record<string, number>;
      zones: {
        battlefield: string[];
        commandZone: string[];
      };
    }
  >;
  cards: Record<string, CardInstance>;
  definitions: Record<string, CardDefinition>;
};

/**
 * Pure helper shared by UI and tests to determine whether a commander can be
 * cast right now using the exact same auto-tap + tax rules as the engine/bot.
 */
export function getCommanderCastStatus(
  state: CommanderCastStateView,
  playerId: string,
  commanderInstanceId: string,
): CommanderCastStatus {
  const player = state.players[playerId];
  const card = state.cards[commanderInstanceId];
  const def = card ? state.definitions[card.definitionId] : undefined;

  if (!player || !card || !def) {
    return {
      canCast: false,
      reason: 'Comandante indisponível',
      inCommandZone: false,
      casts: 0,
      tax: 0,
      totalCost: 0,
      availableMana: 0,
      canPay: false,
    };
  }

  const casts = player.commanderTax[commanderInstanceId] ?? 0;
  const tax = getCommanderTaxExtraCost(player as unknown as PlayerState, commanderInstanceId);
  const inCommandZone =
    card.zone === 'commandZone' && player.zones.commandZone.includes(commanderInstanceId);
  const plan = computeAutoTapPlan(state as unknown as EdhGameState, playerId, def.manaCost, tax);
  const isPlayersTurn = state.activePlayerId === playerId || state.mode === 'goldfish';
  const isMainPhase = state.phase === 'main1' || state.phase === 'main2';

  let canCast = false;
  let reason: string | null = null;

  if (!inCommandZone) {
    reason =
      card.zone === 'battlefield'
        ? 'Em jogo no campo de batalha'
        : `No(a) ${ZONE_LABELS[card.zone]}`;
  } else if (state.rulesMode === 'assisted') {
    canCast = true;
    reason = null;
  } else if (!isPlayersTurn) {
    reason = 'Disponível no seu turno';
  } else if (!isMainPhase) {
    reason = 'Disponível na sua Fase Principal';
  } else if (!plan.canPay) {
    reason = `Falta mana (custo total: ${plan.totalCost}, disponível: ${plan.availableTotal})`;
  } else {
    canCast = true;
    reason = null;
  }

  return {
    canCast,
    reason,
    inCommandZone,
    casts,
    tax,
    totalCost: plan.totalCost,
    availableMana: plan.availableTotal,
    canPay: plan.canPay,
  };
}
