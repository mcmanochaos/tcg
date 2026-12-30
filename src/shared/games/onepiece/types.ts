export type OpColor = 'Red' | 'Green' | 'Blue' | 'Purple' | 'Black' | 'Yellow';

export type OpCardCategory = 'leader' | 'character' | 'event' | 'stage';

export type OpKeyword = 'rush' | 'blocker' | 'banish' | 'double_attack';

export type OpTurnPhase = 'refresh' | 'draw' | 'don' | 'main' | 'end';

export const OP_PHASE_ORDER: readonly OpTurnPhase[] = [
  'refresh',
  'draw',
  'don',
  'main',
  'end',
];

export const OP_PHASE_LABELS: Record<OpTurnPhase, string> = {
  refresh: 'Refresh',
  draw: 'Draw',
  don: 'DON!!',
  main: 'Main',
  end: 'End',
};

export type OpZoneName =
  | 'deck'
  | 'hand'
  | 'leader'
  | 'characters'
  | 'stage'
  | 'life'
  | 'trash';

export const OP_ZONE_LABELS: Record<OpZoneName, string> = {
  deck: 'Deck',
  hand: 'Mão',
  leader: 'Líder',
  characters: 'Characters',
  stage: 'Stage',
  life: 'Vida',
  trash: 'Trash',
};

export const OP_KEYWORD_LABELS: Record<OpKeyword, string> = {
  rush: 'Rush',
  blocker: 'Blocker',
  banish: 'Banish',
  double_attack: 'Double Attack',
};

export type OpEffectTiming =
  | 'on_play'
  | 'when_attacking'
  | 'activate_main'
  | 'on_ko'
  | 'trigger';

export type OpCardEffect =
  | {
      type: 'buff_power';
      amount: number;
      target: 'leader' | 'own_character_or_leader' | 'own_team' | 'battle_target';
      duration?: 'battle' | 'eot';
    }
  | {
      type: 'power_boost';
      amount: number;
      target: 'self' | 'leader' | 'own_character_or_leader' | 'own_team' | 'battle_target';
      duration?: 'eot' | 'battle';
      requiresTarget?: boolean;
    }
  | {
      type: 'power_debuff';
      amount: number;
      duration?: 'eot' | 'battle';
      requiresTarget?: boolean;
    }
  | { type: 'ko_character'; maxPower?: number; maxCost?: number }
  | { type: 'ko_blocker'; maxCost: number }
  | { type: 'blocker_lock' }
  | { type: 'ko_by_power'; maxPower: number; requiresTarget?: boolean }
  | { type: 'ko_by_cost'; maxCost: number; requiresTarget?: boolean }
  | { type: 'rest_opponent_character'; maxCost?: number }
  | { type: 'rest_character'; maxCost?: number; requiresTarget?: boolean }
  | { type: 'draw'; count: number }
  | {
      type: 'give_rested_don';
      count: number;
      target?: 'leader' | 'own_character_or_leader';
      requiresTarget?: boolean;
    }
  | { type: 'set_active_character' }
  | {
      type: 'set_active';
      target?: 'self' | 'own_character' | 'own_leader';
      maxCost?: number;
      requiresTarget?: boolean;
    }
  | {
      type: 'search_top';
      count: number;
      filter?: {
        trait?: string;
        color?: OpColor;
        category?: OpCardCategory;
        excludeSelfCode?: string;
      };
      label?: string;
    }
  | { type: 'don_minus'; count: number }
  /** [Trigger] Play this card. — entra em jogo a partir da Vida (só Character). */
  | { type: 'play_self' }
  | {
      type: 'life_manipulate';
      mode: 'top_to_hand' | 'top_to_trash' | 'deck_top_to_life' | 'peek_top';
      targetPlayer?: 'self' | 'opponent';
    };

export interface OpStructuredEffectSpec {
  id: string;
  timing: OpEffectTiming;
  label?: string;
  oncePerTurn?: boolean;
  minAttachedDon?: number;
  donCost?: number;
  donMinusCost?: number;
  restSelf?: boolean;
  effects: OpCardEffect[];
}

export interface OpCardDefinition {
  code: string;
  name: string;
  category: OpCardCategory;
  colors: OpColor[];
  cost: number;
  power: number;
  counter?: number;
  life?: number;
  traits: string[];
  keywords: OpKeyword[];
  effectText: string;
  triggerText?: string;
  imageUrl?: string;
  abilities?: OpStructuredEffectSpec[];
  onPlayEffects?: OpCardEffect[];
  counterEventPower?: number;
  counterEventEffects?: OpCardEffect[];
  triggerEffects?: OpCardEffect[];
  /** True quando os dados remotos não foram encontrados (modo texto/offline). Deck com fallback é inválido. */
  isFallback?: boolean;
}

export interface OpCardInstance {
  instanceId: string;
  code: string;
  ownerId: string;
  zone: OpZoneName;
  rested: boolean;
  attachedDon: number;
  playedOnTurn: number;
  tempPowerMod: number;
  battlePowerMod: number;
  activatedThisTurn?: string[];
}

export interface OpPendingSearch {
  playerId: string;
  sourceCardName: string;
  cardIds: string[];
  eligibleCardIds: string[];
  filterLabel: string;
}

export type OpBattleStep = 'blocker' | 'counter' | 'trigger';

export interface OpPendingBattle {
  attackerPlayerId: string;
  defenderPlayerId: string;
  attackerInstanceId: string;
  targetInstanceId: string;
  step: OpBattleStep;
  blockerDeclaredId: string | null;
  counterPowerAdded: number;
  counterCardsUsed: string[];
  triggerCardInstanceId: string | null;
  remainingDamageHits: number;
  banish: boolean;
}

export interface OpGameLogEntry {
  id: string;
  timestamp: number;
  actorId?: string;
  text: string;
  kind: 'info' | 'action' | 'combat' | 'commander' | 'warning' | 'system';
}

export interface OpToastNotice {
  id: string;
  text: string;
  kind: OpGameLogEntry['kind'];
}

export interface OpPlayerState {
  playerId: string;
  name: string;
  isBot: boolean;
  botArchetype?: string;
  deckName: string;
  leaderCode: string;
  mulliganResolved: boolean;
  mulligansTaken: number;
  /** Vida só é colocada depois da decisão de mulligan deste jogador. */
  lifePlaced: boolean;
  activeDon: number;
  restedDon: number;
  donDeckCount: number;
  eliminated: boolean;
  eliminationReason?: string;
  zones: Record<OpZoneName, string[]>;
}

export interface OpGameState {
  mode: 'multiplayer' | 'bots' | 'goldfish';
  turnNumber: number;
  turnOrder: string[];
  activePlayerId: string;
  phase: OpTurnPhase;
  players: Record<string, OpPlayerState>;
  definitions: Record<string, OpCardDefinition>;
  cards: Record<string, OpCardInstance>;
  pendingBattle: OpPendingBattle | null;
  pendingSearch: OpPendingSearch | null;
  /** Players who cannot activate [Blocker] this turn (e.g. Diable Jambe). Cleared at turn change. */
  blockerLockedPlayerIds: string[];
  /** Attackers whose attacks ignore [Blocker] while the lock is active (Diable Jambe: {Straw Hat Crew}). Empty = any attacker. */
  blockerLockAttackerIds: string[];
  lastToast: OpToastNotice | null;
  botActionsInTurn: number;
  log: OpGameLogEntry[];
  undoStack: OpUndoEntry[];
  winnerId: string | null;
  /** Turno 1 só começa (DON!!) quando o primeiro jogador decide o mulligan. */
  firstTurnStarted: boolean;
  /** Jogador cujo início de turno aguarda a decisão de mulligan dele. */
  pendingTurnStartPlayerId: string | null;
  nextInstanceSeq: number;
}

export interface SanitizedOpPlayerState extends Omit<OpPlayerState, 'zones'> {
  zones: {
    leader: string[];
    characters: string[];
    stage: string[];
    trash: string[];
    hand: string[];
  };
  deckCount: number;
  handCount: number;
  lifeCount: number;
}

export interface OpUndoEntry {
  actorId: string;
  snapshot: string;
}

export interface SanitizedOpState {
  mode: 'multiplayer' | 'bots' | 'goldfish';
  turnNumber: number;
  turnOrder: string[];
  activePlayerId: string;
  phase: OpTurnPhase;
  players: Record<string, SanitizedOpPlayerState>;
  definitions: Record<string, OpCardDefinition>;
  cards: Record<string, OpCardInstance>;
  pendingBattle: OpPendingBattle | null;
  pendingSearch: OpPendingSearch | null;
  blockerLockedPlayerIds: string[];
  blockerLockAttackerIds: string[];
  lastToast: OpToastNotice | null;
  log: OpGameLogEntry[];
  canUndo: boolean;
  winnerId: string | null;
}

export interface OpDeckEntry {
  code: string;
  quantity: number;
}

export interface OpSavedDeck {
  id: string;
  name: string;
  archetype?: string;
  description?: string;
  isStarter?: boolean;
  leaderCode: string;
  entries: OpDeckEntry[];
  definitions: Record<string, OpCardDefinition>;
  updatedAt: number;
}

export interface OpDeckValidationIssue {
  level: 'error' | 'warning';
  code:
    | 'missing_leader'
    | 'invalid_leader'
    | 'deck_size'
    | 'too_many_copies'
    | 'leader_in_deck'
    | 'color_identity'
    | 'missing_definition'
    | 'unknown_card'
    | 'invalid_quantity';
  message: string;
  cardCode?: string;
}

export interface OpDeckValidationResult {
  valid: boolean;
  totalCards: number;
  leaderName: string | null;
  colors: OpColor[];
  issues: OpDeckValidationIssue[];
}

export type OpAction =
  | { type: 'mulligan' }
  | { type: 'keep_hand' }
  | { type: 'advance_phase' }
  | { type: 'pass_turn' }
  | { type: 'play_card'; cardInstanceId: string; replaceInstanceId?: string; targetInstanceId?: string }
  | { type: 'activate_effect'; cardInstanceId: string; effectId?: string; targetInstanceId?: string }
  | { type: 'resolve_search'; chosenCardInstanceId: string | null }
  | { type: 'attach_don'; targetInstanceId: string; count?: number }
  | { type: 'declare_attack'; attackerInstanceId: string; targetInstanceId: string }
  | { type: 'declare_blocker'; blockerInstanceId: string | null }
  | { type: 'use_counter'; cardInstanceId: string }
  | { type: 'pass_counter' }
  | { type: 'resolve_trigger'; activate: boolean }
  | { type: 'undo' }
  | { type: 'concede' };
