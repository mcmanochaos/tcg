export type GundamColor = 'Blue' | 'Green' | 'Red' | 'White' | 'Purple';
export const GUNDAM_COLORS: GundamColor[] = ['Blue', 'Green', 'Red', 'White', 'Purple'];
export const GUNDAM_COLOR_LABELS: Record<GundamColor, string> = {
  Blue: 'Azul', Green: 'Verde', Red: 'Vermelho', White: 'Branco', Purple: 'Roxo',
};

export type GundamCardType = 'unit' | 'pilot' | 'command' | 'base' | 'resource' | 'ex_resource' | 'ex_base' | 'unit_token';
export type GundamKeyword = 'blocker' | 'repair' | 'breach' | 'support' | 'first_strike' | 'high_maneuver' | 'suppression' | 'development';
export const GUNDAM_KEYWORD_LABELS: Record<GundamKeyword, string> = {
  blocker: 'Blocker', repair: 'Repair', breach: 'Breach', support: 'Support',
  first_strike: 'First Strike', high_maneuver: 'High-Maneuver', suppression: 'Suppression', development: 'Development',
};

export type GundamTiming =
  | 'deploy' | 'attack' | 'destroyed' | 'burst' | 'when_paired' | 'when_linked'
  | 'activate_main' | 'activate_action' | 'main' | 'action' | 'during_pair' | 'during_link'
  | 'start_of_turn' | 'end_of_turn' | 'when_damaged' | 'when_blocked' | 'static' | 'battle_destroy' | 'when_pair_any';

/** Target selectors understood by the effect interpreter. */
export type GundamTargetSpec =
  | 'self' | 'paired_unit' | 'own_unit' | 'enemy_unit' | 'any_unit'
  | 'own_rested_unit' | 'enemy_rested_unit' | 'own_active_unit' | 'enemy_active_unit'
  | 'own_base' | 'enemy_base' | 'any_base' | 'own_unit_or_base' | 'enemy_unit_or_base'
  | 'own_pilot_in_battle' | 'enemy_pilot_in_battle'
  | 'battle_attacker' | 'battle_blocker' | 'battle_defender';

export interface GundamTargetFilter {
  maxLevel?: number; minLevel?: number; maxCost?: number; maxAp?: number; maxHp?: number;
  color?: GundamColor; trait?: string; nameIncludes?: string; damaged?: boolean;
  keyword?: GundamKeyword; withoutPilot?: boolean; withPilot?: boolean; linked?: boolean;
}

/**
 * One structured effect operation. Card effects are data (see effects.ts):
 * anything that cannot be expressed safely here stays inert and is listed in
 * GUNDAM_INERT_EFFECTS with the reason — never guessed.
 */
export type GundamEffectOp =
  | { op: 'draw'; count: number; who?: 'self' | 'opponent' }
  | { op: 'discard'; count: number; who?: 'self' | 'opponent'; choice?: boolean }
  | { op: 'damage'; amount: number; target: GundamTargetSpec; filter?: GundamTargetFilter; count?: number; optional?: boolean }
  | { op: 'damage_shield_area'; amount: number; who?: 'self' | 'opponent' }
  | { op: 'destroy'; target: GundamTargetSpec; filter?: GundamTargetFilter; count?: number; optional?: boolean }
  | { op: 'rest'; target: GundamTargetSpec; filter?: GundamTargetFilter; count?: number; optional?: boolean }
  | { op: 'set_active'; target: GundamTargetSpec; filter?: GundamTargetFilter; count?: number; optional?: boolean }
  | { op: 'buff'; ap?: number; hp?: number; target: GundamTargetSpec; filter?: GundamTargetFilter; count?: number; duration?: 'turn' | 'battle' | 'permanent'; optional?: boolean }
  | { op: 'grant_keyword'; keyword: GundamKeyword; value?: number; target: GundamTargetSpec; filter?: GundamTargetFilter; duration?: 'turn' | 'battle' | 'permanent' }
  | { op: 'bounce_hand'; target: GundamTargetSpec; filter?: GundamTargetFilter; count?: number; optional?: boolean }
  | { op: 'bounce_deck_bottom'; target: GundamTargetSpec; filter?: GundamTargetFilter; count?: number; optional?: boolean }
  | { op: 'heal'; amount: number; target: GundamTargetSpec; filter?: GundamTargetFilter }
  | { op: 'search_top'; count: number; take: number; filter?: { type?: GundamCardType; color?: GundamColor; trait?: string; traits?: string[]; nameIncludes?: string; maxLevel?: number; maxLevelSourceLevel?: boolean }; restTo?: 'bottom' | 'trash' }
  | { op: 'look_top'; count: number }
  | { op: 'mill'; count: number; who?: 'self' | 'opponent' }
  | { op: 'return_from_trash'; filter?: { type?: GundamCardType; color?: GundamColor; trait?: string; nameIncludes?: string; maxLevel?: number }; count?: number; to?: 'hand' | 'battle' }
  | { op: 'deploy_from_hand'; filter?: { type?: GundamCardType; color?: GundamColor; trait?: string; nameIncludes?: string; maxLevel?: number }; rested?: boolean }
  | { op: 'deploy_token'; code: string; count?: number; rested?: boolean }
  | { op: 'pair_from_hand'; filter?: { trait?: string; nameIncludes?: string }; target?: 'self' | 'own_unit' }
  | { op: 'add_ex_resource'; count: number; rested?: boolean }
  | { op: 'recover_resource'; count: number }
  | { op: 'rest_resource'; count: number }
  | { op: 'deploy_self'; rested?: boolean }
  | { op: 'self_to_hand' }
  | { op: 'cannot_attack'; target: GundamTargetSpec; filter?: GundamTargetFilter }
  | { op: 'cannot_block'; target: GundamTargetSpec; filter?: GundamTargetFilter }
  | { op: 'choose_mode'; modes: { label: string; ops: GundamEffectOp[] }[] }
  | { op: 'if'; condition: GundamCondition; then: GundamEffectOp[]; else?: GundamEffectOp[] }
  | { op: 'note'; text: string }
  | { op: 'exile_from_trash'; count: number; filter?: { type?: GundamCardType; trait?: string; nameIncludes?: string }; then: GundamEffectOp[] }
  | { op: 'shield_to_hand' }
  | { op: 'damage_all_enemy_units'; amount: number }
  | { op: 'destroy_all_units'; filter?: GundamTargetFilter }
  | { op: 'damage_reduction'; amount: number; target: GundamTargetSpec; duration?: 'turn' | 'permanent' }
  | { op: 'activate_paired_main' }
  | { op: 'begin_damage_battle'; target: GundamTargetSpec; filter?: GundamTargetFilter }
  | { op: 'deploy_base_from_trash'; trait?: string }
  | { op: 'return_command_from_trash'; trait?: string }
  | { op: 'discard_then_activate_special_move' }
  | { op: 'deploy_self_as_unit'; ap: number; hp: number }
  | { op: 'grant_battle_destroy_draw'; count: number }
  | { op: 'bounce_lowest_level_enemy' }
  | { op: 'destroy_own_then_enemy_sacrifice' }
  | { op: 'debuff_by_friendly_trait_count'; traits: string[] }
  | { op: 'token_damage_battle' }
  | { op: 'corsica_tokens' }
  | { op: 'set_can_attack_deployed'; trait?: string };

export type GundamCondition =
  | { kind: 'own_units_at_least'; count: number }
  | { kind: 'enemy_units_at_least'; count: number }
  | { kind: 'own_shields_at_most'; count: number }
  | { kind: 'enemy_shields_at_most'; count: number }
  | { kind: 'resources_at_least'; count: number }
  | { kind: 'paired' }
  | { kind: 'linked' }
  | { kind: 'self_damaged' }
  | { kind: 'trash_at_least'; count: number }
  | { kind: 'hand_at_most'; count: number }
  | { kind: 'enemy_unit_level_at_least'; level: number }
  | { kind: 'another_friendly_trait'; trait: string }
  | { kind: 'friendly_trait_link_in_play'; trait: string }
  | { kind: 'special_move_activated_this_turn' }
  | { kind: 'own_unit_destroyed_by_own_effect_this_turn' }
  | { kind: 'trash_name_count_at_least'; nameIncludes: string; count: number }
  | { kind: 'is_own_turn' }
  | { kind: 'hand_at_least'; count: number }
  | { kind: 'friendly_name_in_play'; nameIncludes: string }
  | { kind: 'paired_pilot_level_at_least'; level: number }
  | { kind: 'paired_pilot_trait'; trait: string }
  | { kind: 'source_trait_any'; traits: string[] }
  | { kind: 'paired_unit_trait'; trait: string };

export interface GundamAbilitySpec {
  id: string;
  timing: GundamTiming;
  label?: string;
  oncePerTurn?: boolean;
  /** Extra resource cost to activate (rest this many active resources). */
  resourceCost?: number;
  /** Rest the source card to activate. */
  restSelf?: boolean;
  /** Development X: exile X cards from own trash to activate. */
  developmentCost?: number;
  condition?: GundamCondition;
  ops: GundamEffectOp[];
}

export interface GundamCardDefinition {
  code: string;
  name: string;
  type: GundamCardType;
  color: GundamColor | null;
  level: number | null;
  cost: number | null;
  ap: number | null;
  hp: number | null;
  /** Pilot bonuses (printed +AP/+HP). */
  apBonus?: number;
  hpBonus?: number;
  traits: string[];
  linkRefs: string[];
  keywords: { keyword: GundamKeyword; value?: number }[];
  timings: string[];
  effectText: string;
  imageUrl?: string;
  detailUrl?: string;
  sourceTitle?: string;
  rarity?: string;
  abilities?: GundamAbilitySpec[];
  /** True when remote data was not found (offline fallback). Deck with fallback is invalid. */
  isFallback?: boolean;
}

export type GundamZoneName = 'deck' | 'hand' | 'battle' | 'shields' | 'base' | 'trash' | 'removal';
export type GundamPhase = 'start' | 'draw' | 'resource' | 'main' | 'end';
export const GUNDAM_PHASE_LABELS: Record<GundamPhase, string> = {
  start: 'Start', draw: 'Draw', resource: 'Resource', main: 'Main', end: 'End',
};

export interface GundamCardInstance {
  instanceId: string;
  code: string;
  ownerId: string;
  zone: GundamZoneName;
  rested: boolean;
  damage: number;
  /** Pilot instance paired under this Unit. */
  pilotId?: string | null;
  /** Unit this Pilot/Command is paired under. */
  pairedUnitId?: string | null;
  deployedTurn: number;
  tempAp: number;
  tempHp: number;
  battleAp: number;
  grantedKeywords: { keyword: GundamKeyword; value?: number; duration: 'turn' | 'battle' | 'permanent' }[];
  cannotAttackTurn?: number;
  damageReductionTurn?: number;
  damageReductionAmount?: number;
  canAttackDeployedTurn?: boolean;
  overrideAp?: number;
  overrideHp?: number;
  drawOnBattleDestroyTurn?: number;
  cannotBlockTurn?: number;
  activatedThisTurn: string[];
  isToken?: boolean;
}

export interface GundamResource {
  id: string;
  ex: boolean;
  rested: boolean;
}

export interface GundamPlayerState {
  playerId: string;
  name: string;
  isBot: boolean;
  botArchetype?: string;
  deckName: string;
  colors: GundamColor[];
  mulliganResolved: boolean;
  shieldsPlaced: boolean;
  resourceDeckCount: number;
  resources: GundamResource[];
  eliminated: boolean;
  eliminationReason?: string;
  zones: Record<GundamZoneName, string[]>;
}

export type GundamBattleStep = 'block' | 'action' | 'burst';
export interface GundamPendingBattle {
  attackerPlayerId: string;
  defenderPlayerId: string;
  attackerInstanceId: string;
  /** 'player' = attacking the player (shield area); otherwise a Unit instance id. */
  targetInstanceId: string;
  blockerInstanceId: string | null;
  step: GundamBattleStep;
  /** Who currently holds the Action window. */
  actionPriorityId: string;
  actionPasses: string[];
  /** Shield card revealed and waiting for Burst decision. */
  burstCardInstanceId: string | null;
  /** Remaining shield hits (Suppression = 2). */
  remainingShieldHits: number;
}

export interface GundamPendingChoice {
  playerId: string;
  kind: 'target' | 'hand_card' | 'trash_card' | 'revealed_card' | 'mode' | 'discard' | 'burst' | 'development';
  prompt: string;
  candidateIds: string[];
  min: number;
  max: number;
  /** Serialized continuation: ops still to run after this choice resolves. */
  continuation: GundamEffectContinuation | null;
  /** Revealed card instance ids for search/look (hidden from opponent). */
  revealedIds?: string[];
  modes?: string[];
  pairFromTrashId?: string;
}

export interface GundamEffectContinuation {
  sourceInstanceId: string;
  controllerId: string;
  ops: GundamEffectOp[];
  /** Instance chosen by the previous choice, consumed by the next op. */
  chosenIds?: string[];
  /** Card that was revealed from shields (Burst), trashed after resolution. */
  burstCardInstanceId?: string;
  /** Battle to resume after a Burst choice. */
  resumeBattle?: boolean;
  resumeEndTurn?: boolean;
}

export interface GundamGameLogEntry {
  id: string;
  timestamp: number;
  actorId?: string;
  text: string;
  kind: 'info' | 'action' | 'combat' | 'warning' | 'system';
}

export interface GundamUndoEntry { actorId: string; snapshot: string }

export interface GundamGameState {
  mode: 'multiplayer' | 'bots' | 'goldfish';
  turnNumber: number;
  turnOrder: string[];
  activePlayerId: string;
  phase: GundamPhase;
  players: Record<string, GundamPlayerState>;
  definitions: Record<string, GundamCardDefinition>;
  cards: Record<string, GundamCardInstance>;
  pendingBattle: GundamPendingBattle | null;
  pendingChoice: GundamPendingChoice | null;
  triggerQueue: { sourceInstanceId: string; controllerId: string; ability: GundamAbilitySpec }[];
  /** End-phase Action window priority; null when not in the window. */
  endActionPriorityId: string | null;
  endActionPasses: string[];
  lastToast: { id: string; text: string; kind: GundamGameLogEntry['kind'] } | null;
  log: GundamGameLogEntry[];
  undoStack: GundamUndoEntry[];
  winnerId: string | null;
  firstTurnStarted: boolean;
  pendingTurnStartPlayerId: string | null;
  nextInstanceSeq: number;
  specialMoveActivatedTurn: Record<string, number>;
  ownEffectDestroyedTurn: Record<string, number>;
}

export interface SanitizedGundamPlayerState extends Omit<GundamPlayerState, 'zones'> {
  zones: { hand: string[]; battle: string[]; base: string[]; trash: string[]; removal: string[] };
  deckCount: number;
  handCount: number;
  shieldCount: number;
}

export interface SanitizedGundamState {
  mode: GundamGameState['mode'];
  turnNumber: number;
  turnOrder: string[];
  activePlayerId: string;
  phase: GundamPhase;
  players: Record<string, SanitizedGundamPlayerState>;
  definitions: Record<string, GundamCardDefinition>;
  cards: Record<string, GundamCardInstance>;
  pendingBattle: GundamPendingBattle | null;
  pendingChoice: GundamPendingChoice | null;
  endActionPriorityId: string | null;
  lastToast: GundamGameState['lastToast'];
  log: GundamGameLogEntry[];
  canUndo: boolean;
  winnerId: string | null;
}

export interface GundamDeckEntry { code: string; quantity: number }

export interface GundamSavedDeck {
  id: string;
  name: string;
  archetype?: string;
  description?: string;
  isStarter?: boolean;
  colors: GundamColor[];
  entries: GundamDeckEntry[];
  definitions: Record<string, GundamCardDefinition>;
  source?: string;
  /** Automatic cover art reference chosen at save time (see deckCover.ts). */
  coverArtUrl?: string;
  updatedAt: number;
}

export interface GundamDeckValidationIssue {
  level: 'error' | 'warning';
  code: 'deck_size' | 'too_many_copies' | 'color_identity' | 'too_many_colors' | 'missing_definition' | 'unknown_card' | 'invalid_quantity' | 'banned_card' | 'restricted_card' | 'vanilla_lv2';
  message: string;
  cardCode?: string;
}

export interface GundamDeckValidationResult {
  valid: boolean;
  totalCards: number;
  colors: GundamColor[];
  issues: GundamDeckValidationIssue[];
}

export type GundamAction =
  | { type: 'mulligan' }
  | { type: 'keep_hand' }
  | { type: 'advance_phase' }
  | { type: 'pass_turn' }
  | { type: 'play_card'; cardInstanceId: string; targetInstanceId?: string }
  | { type: 'pair_pilot'; cardInstanceId: string; targetInstanceId: string }
  | { type: 'activate_effect'; cardInstanceId: string; abilityId: string }
  | { type: 'declare_attack'; attackerInstanceId: string; targetInstanceId: string }
  | { type: 'declare_blocker'; blockerInstanceId: string | null }
  | { type: 'pass_action' }
  | { type: 'resolve_choice'; chosenIds: string[] }
  | { type: 'resolve_burst'; activate: boolean }
  | { type: 'undo' }
  | { type: 'concede' };
