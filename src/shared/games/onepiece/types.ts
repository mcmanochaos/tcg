export type OpColor = 'Red' | 'Green' | 'Blue' | 'Purple' | 'Black' | 'Yellow';

export type OpCardCategory = 'leader' | 'character' | 'event' | 'stage';

export type OpKeyword = 'rush' | 'rush_character' | 'blocker' | 'banish' | 'double_attack';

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
  rush_character: 'Rush: Character',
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
      duration?: 'eot' | 'battle' | 'until_opp_end';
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
  | { type: 'rest_character'; maxCost?: number; maxPower?: number; requiresTarget?: boolean }
  | { type: 'draw'; count: number }
  | { type: 'draw_if_don_at_most'; count: number; maxDon: number }
  | {
      type: 'give_rested_don';
      count: number;
      target?: 'leader' | 'own_character_or_leader';
      name?: string;
      requiresTarget?: boolean;
    }
  | { type: 'set_active_character' }
  | {
      type: 'set_active';
      target?: 'self' | 'own_character' | 'own_leader';
      maxCost?: number;
      maxPower?: number;
      traitIncludes?: string;
      requiresTarget?: boolean;
    }
  | {
      type: 'search_top';
      count: number;
      filter?: {
        trait?: string;
        traitIncludes?: string;
        traitsAny?: string[];
        color?: OpColor;
        category?: OpCardCategory;
        categoriesAny?: OpCardCategory[];
        nameIn?: string[];
        excludeSelfCode?: string;
        excludeName?: string;
        /** Alternativas OU (ex.: Stage OU {Water Seven}; [Sanji] OU Event). */
        alternatives?: Array<{
          category?: OpCardCategory;
          name?: string;
          traitIncludes?: string;
        }>;
      };
      /** Quantas cartas pode pegar da busca (padrão 1). */
      take?: number;
      label?: string;
    }
  | { type: 'don_minus'; count: number }
  /** [Trigger] Play this card. — entra em jogo a partir da Vida (só Character). */
  | { type: 'play_self' }
  | {
      type: 'life_manipulate';
      mode: 'top_to_hand' | 'top_to_trash' | 'deck_top_to_life' | 'peek_top';
      targetPlayer?: 'self' | 'opponent';
    }
  /** Compra e depois descarta da mão (escolha automática documentada: pior Counter). */
  | { type: 'draw_trash'; draw: number; trash: number }
  /** Descarta N cartas da própria mão (custo/efeito; escolha automática). */
  | { type: 'trash_from_hand'; count: number }
  /** Oponente descarta N cartas da mão (escolha automática). */
  | { type: 'opp_trash_hand'; count: number }
  /** Joga da mão sem pagar custo (filtro por tipo/categoria/custo). */
  | {
      type: 'play_from_hand';
      count?: number;
      traitIncludes?: string;
      traitsAny?: string[];
      category?: OpCardCategory;
      maxCost?: number;
      totalCostMax?: number;
      differentNames?: boolean;
      requiresTarget?: boolean;
    }
  /** Coloca Character(s) no fundo do deck do dono (auto: mais forte do oponente). */
  | { type: 'bottom_deck_character'; maxCost?: number; count?: number; requiresTarget?: boolean }
  /** Devolve Character do oponente à mão do dono. */
  | { type: 'return_to_hand'; maxCost?: number; requiresTarget?: boolean }
  /** Adiciona DON!! do DON!! deck (ativo ou virado). */
  | { type: 'add_don'; count: number; rested?: boolean }
  /** Desvira N DON!! virados (sem anexar). */
  | { type: 'set_don_active'; count: number }
  /** Character do oponente não pode atacar no próximo turno dele. */
  | { type: 'cannot_attack'; maxCost?: number; requiresTarget?: boolean }
  /** Character virado do oponente não desvira no próximo Refresh dele. */
  | { type: 'freeze_refresh'; maxPower?: number; requiresTarget?: boolean }
  /** Character do oponente não pode ser virado até o fim do próximo turno dele. */
  | { type: 'cannot_be_rested'; maxCost?: number; requiresTarget?: boolean }
  /** Líder/Character próprio ganha [Unblockable] neste turno. */
  | { type: 'gain_unblockable'; target?: 'leader' | 'own_character_or_leader'; name?: string; requiresTarget?: boolean }
  /** Recupera carta do Trash para a mão (filtro cor/categoria/custo). */
  | { type: 'add_from_trash'; color?: OpColor; category?: OpCardCategory; maxCost?: number }
  /** Dá 1 DON!! virado a cada um de até N Líder/Characters próprios. */
  | { type: 'give_rested_don_each'; maxTargets: number }
  /** Character próprio ganha [Rush: Character] neste turno. */
  | { type: 'gain_rush_character'; traitIncludes?: string; maxPower?: number; requiresTarget?: boolean }
  /** +N de custo num Character próprio até o fim do próximo turno do oponente. */
  | { type: 'cost_mod'; amount: number; requiresTarget?: boolean }
  /** Revela o topo do deck; se o tipo incluir o trait, compra N. */
  | { type: 'reveal_top_draw_if_trait'; traitIncludes: string; draw: number }
  /** Oponente escolhe: comprar 2 ou descartar 2 (heurística documentada). */
  | { type: 'opp_choice_draw_or_trash' }
  /** Poder base vira o do Character mais forte do oponente neste turno. */
  | { type: 'copy_opp_power' }
  /** DON!! -10, fundo do deck nos outros Characters e turno extra (OP05-119). */
  | { type: 'extra_turn_luffy' }
  /** Líder Enel OP15-058: +1 DON!! ativo, até 4 virados, anexa até 4 virados num Character. */
  | { type: 'enel_leader_don' }
  /** Fundo do deck em todos os outros Characters próprios exceto a fonte; se sobrarem poucos de custo alto, a fonte também (OP09-051). */
  | { type: 'buggy_bottom_self_if_few' }
  /** Impede jogar Characters pelo resto do turno (EB05-021). */
  | { type: 'cannot_play_characters' }
  /** Oponente vira 1 DON!! ativo no início da próxima Main dele (PRB02-005). */
  | { type: 'opp_rest_don_next_main' };

export type OpEffectCondition =
  | { kind: 'don_field_at_most'; count: number }
  | { kind: 'don_field_at_least'; count: number }
  | { kind: 'don_field_zero_or_at_least'; count: number }
  | { kind: 'either_don_field_equals'; count: number }
  | { kind: 'don_field_less_than_opp_by'; count: number }
  | { kind: 'don_field_at_most_opp' }
  | { kind: 'second_turn_or_later' }
  | { kind: 'leader_name'; name: string }
  | { kind: 'leader_trait'; trait: string }
  | { kind: 'leader_multicolor' }
  | { kind: 'life_at_most'; count: number }
  | { kind: 'hand_at_most'; count: number }
  | { kind: 'opp_hand_at_least'; count: number }
  | { kind: 'hand_trait_at_least'; traitIncludes: string; count: number }
  | { kind: 'own_trait_power_at_least'; trait: string; power: number }
  | { kind: 'own_stage_cost_at_least'; cost: number }
  | { kind: 'source_played_this_turn' }
  | { kind: 'opp_don_at_most'; count: number }
  | { kind: 'opp_don_at_least'; count: number };

export interface OpStructuredEffectSpec {
  id: string;
  timing: OpEffectTiming;
  label?: string;
  oncePerTurn?: boolean;
  minAttachedDon?: number;
  donCost?: number;
  donMinusCost?: number;
  /** Vira N DON!! ativos como custo (ex.: "You may rest 5 of your DON!! cards:"). */
  restDonCost?: number;
  /** Descarta N cartas da mão como custo (escolha automática). */
  trashHandCost?: number;
  /** Coloca N cartas da mão no fundo do deck como custo. */
  bottomHandCost?: number;
  /** Devolve N DON!! ativos ao DON!! deck como custo. */
  returnActiveDonCost?: number;
  /** Envia a própria carta ao Trash como custo. */
  trashSelfCost?: boolean;
  /** K.O. num Stage próprio de custo <= N como custo. */
  koOwnStageCost?: number;
  condition?: OpEffectCondition;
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
  /** [Counter] só vale se o alvo da batalha tiver este nome (ex.: [Enel]). */
  counterEventTargetName?: string;
  /** [Counter] só vale se o alvo da batalha tiver tipo incluindo este texto. */
  counterEventTargetTraitIncludes?: string;
  /** Custo DON!! -N adicional do [Counter] (ex.: Gum-Gum Giant). */
  counterEventDonMinus?: number;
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
  /** Bônus de poder que dura até o fim do próximo turno do oponente. */
  longPowerMod?: number;
  longPowerModExpiryTurn?: number;
  /** Não pode atacar no turno de número N (turno do oponente). */
  cannotAttackOnTurn?: number;
  /** Não desvira no próximo Refresh do dono. */
  skipNextRefresh?: boolean;
  /** Não pode ser virado por efeito até o turno N (inclusive). */
  cannotBeRestedUntilTurn?: number;
  /** [Unblockable] até o turno N (inclusive). */
  unblockableUntilTurn?: number;
  /** [Rush: Character] concedido até o turno N (inclusive). */
  rushCharacterUntilTurn?: number;
  /** Modificador de custo temporário (Varie +2). */
  costMod?: number;
  costModExpiryTurn?: number;
}

export interface OpPendingSearch {
  playerId: string;
  sourceCardName: string;
  cardIds: string[];
  eligibleCardIds: string[];
  filterLabel: string;
  picksRemaining?: number;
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
  /** Tamanho do DON!! deck deste Líder (10; Enel OP15-058 = 6). */
  donDeckSize?: number;
  /** Quantos turnos este jogador já começou (Enel: efeito do 2º turno em diante). */
  turnsTaken?: number;
  cannotPlayCharactersUntilTurn?: number;
  restDonAtNextMain?: boolean;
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
  /** Jogador que joga um turno extra depois deste (OP05-119). */
  pendingExtraTurnPlayerId?: string | null;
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
  isBuiltin?: boolean;
  /** URL da lista de torneio de origem (decks do meta). */
  source?: string;
  sourceLabel?: string;
  leaderCode: string;
  entries: OpDeckEntry[];
  definitions: Record<string, OpCardDefinition>;
  /** Automatic cover art reference chosen at save time (see deckCover.ts). */
  coverArtUrl?: string;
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
    | 'invalid_quantity'
    | 'banned_card'
    | 'banned_pair';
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
