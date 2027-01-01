import type { MagicFormatId } from './formats.ts';

export type { MagicFormatId } from './formats.ts';

export type ManaColor = 'W' | 'U' | 'B' | 'R' | 'G';

export type ManaSymbol = ManaColor | 'C';

export type ManaPool = Record<ManaSymbol, number>;

export type RulesMode = 'guided' | 'assisted';

export type ZoneName =
  | 'library'
  | 'hand'
  | 'battlefield'
  | 'graveyard'
  | 'exile'
  | 'commandZone';

export type TurnPhase =
  | 'untap'
  | 'draw'
  | 'main1'
  | 'combat_attackers'
  | 'combat_blockers'
  | 'combat_damage'
  | 'main2'
  | 'end';

export const TURN_PHASE_ORDER: readonly TurnPhase[] = [
  'untap',
  'draw',
  'main1',
  'combat_attackers',
  'combat_blockers',
  'combat_damage',
  'main2',
  'end',
];

export type KeywordAbility =
  | 'flying'
  | 'trample'
  | 'deathtouch'
  | 'lifelink'
  | 'vigilance'
  | 'haste'
  | 'first_strike'
  | 'reach'
  | 'menace'
  | 'defender'
  | 'hexproof'
  | 'indestructible';

/**
 * Scryfall WebP image keys ONLY.
 * Legacy JPEG keys and PNG hotlinks are intentionally excluded.
 */
export interface ScryfallWebpImages {
  thumb?: string;
  grid?: string;
  display?: string;
}

export interface CardFaceData {
  name: string;
  manaCost: string;
  typeLine: string;
  oracleText: string;
  power?: string;
  toughness?: string;
  loyalty?: string;
  colors: ManaColor[];
  imageUris?: ScryfallWebpImages;
}

export type CardEffect =
  | { type: 'ramp_land'; count: number; tapped: boolean }
  | { type: 'draw'; count: number }
  | { type: 'destroy_creature'; target: 'opponent_creature' | 'any_creature' }
  | { type: 'destroy_artifact_enchantment'; target: 'opponent_permanent' }
  | { type: 'board_wipe' }
  | { type: 'damage'; amount: number; target: 'opponent' | 'any_creature' | 'each_opponent' }
  | {
      type: 'create_token';
      count: number;
      name: string;
      power: number;
      toughness: number;
      colors: ManaColor[];
      keywords?: KeywordAbility[];
      isTreasure?: boolean;
      typeLine?: string;
      /**
       * When set, the token count is resolved dynamically as the number of
       * creatures the controller controls whose type line contains this
       * subtype (e.g. Krenko: one Goblin token per Goblin controlled).
       * `count` is then ignored.
       */
      countPerControlledSubtype?: string;
    }
  | {
      type: 'add_counters';
      counter: '+1/+1' | '-1/-1';
      count: number;
      target: 'own_creature' | 'own_team' | 'opponent_creature';
    }
  | {
      type: 'buff_until_eot';
      power: number;
      toughness: number;
      target: 'own_creature' | 'own_team';
      grantKeywords?: KeywordAbility[];
    }
  | { type: 'lifegain'; amount: number }
  | { type: 'drain'; amount: number; target: 'each_opponent' | 'opponent' }
  | { type: 'bounce'; target: 'opponent_creature' | 'all_opponent_creatures' }
  | { type: 'mana_rock'; manaAmount: number; produces?: ManaColor[]; isAnyColor?: boolean }
  | { type: 'extra_land_play'; count: number }
  | { type: 'counter_spell'; target: 'spell' | 'any_stack_item' }
  | { type: 'reanimate'; from: 'own_graveyard' | 'any_graveyard' }
  | {
      type: 'exile_permanent';
      target: 'opponent_permanent' | 'opponent_creature' | 'any_permanent';
    }
  | {
      type: 'sacrifice';
      target: 'opponent' | 'each_opponent' | 'self';
      permanentType: 'creature' | 'nonland' | 'artifact_or_enchantment';
      count: number;
    }
  | {
      type: 'tutor_card';
      filterType?: 'land' | 'creature' | 'artifact' | 'enchantment' | 'instant_or_sorcery' | 'any';
      destination: 'hand' | 'battlefield' | 'top';
      tapped?: boolean;
      reveal?: boolean;
    }
  | {
      type: 'protection_eot';
      keyword: 'hexproof' | 'indestructible';
      target: 'own_creature' | 'own_permanent' | 'own_team';
    }
  | {
      type: 'draw_discard';
      mode: 'looting' | 'wheel';
      drawCount?: number;
      discardCount?: number;
    };

export type TriggerTiming = 'etb' | 'dies' | 'attack';

/**
 * Activated ability cost as data (XMage-style pattern, reimplemented here):
 * the engine knows how to validate and pay each cost kind once, and each
 * card only declares its costs. New cost kinds (sacrifice, discard, pay
 * life, ...) can be added as new variants without touching card data.
 */
export type AbilityCost =
  | { type: 'tap' }
  | { type: 'mana'; manaCost: string };

export type ActivatedAbilityTarget =
  | 'any_creature'
  | 'own_creature'
  | 'opponent_creature'
  | 'any_player'
  | 'opponent_player';

export interface ActivatedAbility {
  /** Stable id within the card definition, e.g. 'krenko-make-goblins'. */
  id: string;
  cost: AbilityCost[];
  effects: CardEffect[];
  /** Required target kind; omit for untargeted abilities. */
  target?: ActivatedAbilityTarget;
  /** 'instant' (default) can be activated whenever the player has priority;
   *  'sorcery' only on their own main phase with an empty stack. */
  timing?: 'instant' | 'sorcery';
  description?: string;
}

export interface TriggeredEffect {
  timing: TriggerTiming;
  effects: CardEffect[];
  description?: string;
}

export type StackItemKind = 'spell' | 'ability' | 'trigger';

export interface StackItem {
  id: string;
  kind: StackItemKind;
  sourceCardId: string;
  sourceDefinitionId: string;
  sourceName: string;
  controllerId: string;
  ownerId: string;
  fromCommandZone?: boolean;
  targetIds: string[];
  targetPlayerId?: string;
  /** Structured effects executed on resolution, or 'manual' for unmapped cards. */
  effect: CardEffect[] | 'manual';
  triggerTiming?: TriggerTiming;
  description: string;
}

export interface EquipmentAuraBonus {
  power?: number;
  toughness?: number;
  keywords?: KeywordAbility[];
  equipCost?: string;
}

export interface CardDefinition {
  id: string;
  name: string;
  manaCost: string;
  cmc: number;
  typeLine: string;
  oracleText: string;
  power?: string;
  toughness?: string;
  loyalty?: string;
  colors: ManaColor[];
  colorIdentity: ManaColor[];
  keywords: KeywordAbility[];
  isLegendary: boolean;
  isBasicLand: boolean;
  isLand: boolean;
  isCreature: boolean;
  isInstantOrSorcery: boolean;
  isAura?: boolean;
  isEquipment?: boolean;
  canBeCommander: boolean;
  layout: string;
  faces: CardFaceData[];
  /** Present only for curated/structured cards used by bots and auto-resolution. */
  effects?: CardEffect[];
  /** Explicit structured triggers (etb, dies, attack) — never inferred via loose regex. */
  triggers?: TriggeredEffect[];
  /** Explicit structured activated abilities — never inferred from oracle text. */
  activatedAbilities?: ActivatedAbility[];
  /** Optional structured bonus & equip cost for Auras and Equipment. */
  attachmentBonus?: EquipmentAuraBonus;
  /** Scryfall legalities map keyed by format (e.g., commander, standard, pioneer, modern, pauper, legacy). */
  legalities?: Record<string, string>;
  setCode?: string;
  collectorNumber?: string;
  isFallback?: boolean;
}

export interface CardInstance {
  instanceId: string;
  definitionId: string;
  ownerId: string;
  controllerId: string;
  zone: ZoneName;
  tapped: boolean;
  activeFace: 0 | 1;
  summoningSick: boolean;
  isCommander: boolean;
  isToken: boolean;
  isTreasure?: boolean;
  counters: Record<string, number>;
  tempPowerMod: number;
  tempToughnessMod: number;
  tempKeywords: KeywordAbility[];
  attachedToId: string | null;
  /** '*' means revealed to all players; otherwise specific viewer playerIds. */
  revealedTo: string[];
  damageMarked: number;
}

export interface DeclaredAttacker {
  attackerId: string;
  defenderPlayerId: string;
}

export interface DeclaredBlocker {
  blockerId: string;
  attackerId: string;
}

export interface CombatState {
  attackerPlayerId: string;
  attackers: DeclaredAttacker[];
  blockers: DeclaredBlocker[];
  defendersReady: string[];
}

export interface PendingLibraryView {
  kind: 'scry' | 'tutor';
  playerId: string;
  cardIds: string[];
  filterType?: 'land' | 'creature' | 'artifact' | 'enchantment' | 'instant_or_sorcery' | 'any';
  destination?: 'hand' | 'battlefield' | 'top';
  tapped?: boolean;
  reveal?: boolean;
}

export interface CommanderReturnOption {
  playerId: string;
  cardInstanceId: string;
  cardName: string;
  alternativeZone: 'graveyard' | 'exile';
}

export interface ToastNotice {
  id: string;
  text: string;
  kind: GameLogEntry['kind'];
}

export interface PlayerState {
  playerId: string;
  name: string;
  isBot: boolean;
  botArchetype?: string;
  deckName: string;
  life: number;
  poisonCounters: number;
  energyCounters: number;
  experienceCounters: number;
  commanderIds: string[];
  /** Number of previous casts from the command zone per commander instanceId. */
  commanderTax: Record<string, number>;
  /** Combat damage received keyed by attacking commander's instanceId. */
  commanderDamageReceived: Record<string, number>;
  manaPool: ManaPool;
  landPlaysThisTurn: number;
  extraLandPlaysThisTurn: number;
  mulligansTaken: number;
  /** Tracks recent damage dealt by each opponent to feed bot threat assessment. */
  recentDamageTakenFrom: Record<string, number>;
  eliminated: boolean;
  eliminationReason?: string;
  zones: Record<ZoneName, string[]>;
}

export interface GameLogEntry {
  id: string;
  timestamp: number;
  actorId?: string;
  text: string;
  kind: 'info' | 'action' | 'combat' | 'commander' | 'warning' | 'system';
}

export interface EdhGameState {
  formatId: MagicFormatId;
  startingLife: number;
  mode: 'multiplayer' | 'bots' | 'goldfish';
  rulesMode: RulesMode;
  turnNumber: number;
  turnOrder: string[];
  activePlayerId: string;
  phase: TurnPhase;
  players: Record<string, PlayerState>;
  definitions: Record<string, CardDefinition>;
  cards: Record<string, CardInstance>;
  stack: StackItem[];
  priorityPlayerId: string;
  priorityPasses: string[];
  autoPassPlayers: string[];
  stackResponsesCount: number;
  monarchPlayerId: string | null;
  combat: CombatState | null;
  pendingView: PendingLibraryView | null;
  lastCommanderReturn: CommanderReturnOption | null;
  lastToast: ToastNotice | null;
  botActionsInPhase: number;
  botActionsInTurn: number;
  log: GameLogEntry[];
  undoStack: string[];
  winnerId: string | null;
  nextInstanceSeq: number;
}

export interface SanitizedPlayerState extends Omit<PlayerState, 'zones'> {
  zones: {
    battlefield: string[];
    graveyard: string[];
    exile: string[];
    commandZone: string[];
    /** Only contains cards revealed to the viewer (or all cards for the viewer themselves). */
    hand: string[];
  };
  handCount: number;
  libraryCount: number;
}

export interface SanitizedEdhState {
  formatId: MagicFormatId;
  startingLife: number;
  mode: 'multiplayer' | 'bots' | 'goldfish';
  rulesMode: RulesMode;
  turnNumber: number;
  turnOrder: string[];
  activePlayerId: string;
  phase: TurnPhase;
  players: Record<string, SanitizedPlayerState>;
  definitions: Record<string, CardDefinition>;
  cards: Record<string, CardInstance>;
  /** Public LIFO stack visible to all players. */
  stack: StackItem[];
  priorityPlayerId: string;
  priorityPasses: string[];
  autoPassPlayers: string[];
  monarchPlayerId: string | null;
  combat: CombatState | null;
  /** Only populated when pendingView.playerId === viewerId. */
  pendingView: PendingLibraryView | null;
  /** Only populated when lastCommanderReturn.playerId === viewerId. */
  lastCommanderReturn: CommanderReturnOption | null;
  lastToast: ToastNotice | null;
  log: GameLogEntry[];
  canUndo: boolean;
  winnerId: string | null;
}

export interface TokenSpec {
  name: string;
  power: number;
  toughness: number;
  colors: ManaColor[];
  keywords?: KeywordAbility[];
  typeLine?: string;
  isTreasure?: boolean;
  count?: number;
}

export type EdhAction =
  | { type: 'set_rules_mode'; rulesMode: RulesMode }
  | { type: 'draw_card'; count?: number }
  | { type: 'mulligan'; bottomCardIds?: string[] }
  | { type: 'shuffle_library' }
  | { type: 'start_scry'; count: number }
  | { type: 'resolve_scry'; topIds: string[]; bottomIds: string[] }
  | { type: 'start_tutor' }
  | { type: 'resolve_tutor'; cardInstanceId: string | null; destination: 'hand' | 'battlefield' | 'top' }
  | { type: 'move_card'; cardInstanceId: string; toZone: ZoneName; position?: 'top' | 'bottom' }
  | {
      type: 'play_card';
      cardInstanceId: string;
      targetId?: string;
      faceIndex?: 0 | 1;
      autoPay?: boolean;
      manualOverride?: boolean;
    }
  | {
      type: 'equip_card';
      equipmentInstanceId: string;
      targetCreatureId: string;
      autoPay?: boolean;
      manualOverride?: boolean;
    }
  | {
      type: 'adjust_counter_stat';
      targetPlayerId?: string;
      stat: 'poison' | 'energy' | 'experience';
      delta: number;
    }
  | {
      type: 'set_monarch';
      targetPlayerId: string | null;
    }
  | { type: 'tap_for_mana'; cardInstanceId: string; color?: ManaSymbol }
  | {
      type: 'activate_ability';
      cardInstanceId: string;
      /** Index into the definition's activatedAbilities; defaults to 0. */
      abilityIndex?: number;
      targetId?: string;
      manualOverride?: boolean;
    }
  | { type: 'tap_card'; cardInstanceId: string; tapped?: boolean }
  | { type: 'untap_all' }
  | { type: 'flip_card'; cardInstanceId: string }
  | { type: 'create_token'; spec: TokenSpec }
  | { type: 'modify_counter'; cardInstanceId: string; counter: string; delta: number }
  | { type: 'attach_card'; cardInstanceId: string; targetInstanceId: string | null }
  | { type: 'adjust_life'; targetPlayerId?: string; delta: number }
  | { type: 'adjust_commander_damage'; targetPlayerId?: string; commanderInstanceId: string; delta: number }
  | {
      type: 'choose_commander_zone';
      cardInstanceId: string;
      destination: 'commandZone' | 'graveyard' | 'exile';
    }
  | { type: 'reveal_card'; cardInstanceId: string; targetPlayerId?: string }
  | { type: 'reveal_hand'; targetPlayerId?: string }
  | { type: 'declare_attackers'; attackers: DeclaredAttacker[] }
  | { type: 'declare_blockers'; blockers: DeclaredBlocker[] }
  | { type: 'resolve_combat_damage' }
  | { type: 'pass_priority' }
  | { type: 'resolve_stack_top'; manualConfirm?: boolean }
  | { type: 'remove_stack_item'; stackItemId: string }
  | { type: 'set_auto_pass'; enabled: boolean }
  | { type: 'advance_phase' }
  | { type: 'pass_turn' }
  | { type: 'undo' }
  | { type: 'concede' };

export interface DeckEntry {
  quantity: number;
  name: string;
  setCode?: string;
  collectorNumber?: string;
  isCommanderFlag?: boolean;
  rawLine: string;
}

export interface ParsedDecklist {
  commanderEntries: DeckEntry[];
  mainboardEntries: DeckEntry[];
  sideboardEntries: DeckEntry[];
  warnings: string[];
}

export interface SavedDeck {
  id: string;
  name: string;
  formatId?: MagicFormatId;
  startingLife?: number;
  archetype?: string;
  description?: string;
  isStarter?: boolean;
  /** Deck embutido da comunidade (listas populares EDH/Standard), somente leitura. */
  isCommunity?: boolean;
  /** Fonte pública da lista (ex.: "EDHREC average deck · dez/2026"). */
  sourceLabel?: string;
  commanderId: string;
  /** Optional second commander (Partner / Background / Friends Forever). */
  partnerCommanderId?: string;
  entries: Array<{ definitionId: string; quantity: number }>;
  sideboardEntries?: Array<{ definitionId: string; quantity: number }>;
  definitions: Record<string, CardDefinition>;
  /** Automatic cover art reference chosen at save time (see deckCover.ts). */
  coverArtUrl?: string;
  updatedAt: number;
}

export interface DeckValidationIssue {
  level: 'error' | 'warning';
  code:
    | 'missing_commander'
    | 'invalid_commander'
    | 'deck_size'
    | 'sideboard_size'
    | 'duplicate_card'
    | 'color_identity'
    | 'legality_banned'
    | 'legality_not_legal'
    | 'legality_restricted'
    | 'legality_unknown'
    | 'missing_definition';
  message: string;
  cardName?: string;
}

export interface DeckValidationResult {
  valid: boolean;
  formatId?: MagicFormatId;
  totalCards: number;
  sideboardCards?: number;
  commanderName: string | null;
  commanderNames?: string[];
  colorIdentity: ManaColor[];
  issues: DeckValidationIssue[];
}

export const TURN_PHASE_LABELS: Record<TurnPhase, string> = {
  untap: 'Desvirar',
  draw: 'Comprar',
  main1: 'Principal 1',
  combat_attackers: 'Atacantes',
  combat_blockers: 'Bloqueadores',
  combat_damage: 'Dano',
  main2: 'Principal 2',
  end: 'Final',
};

export const ZONE_LABELS: Record<ZoneName, string> = {
  library: 'Grimório',
  hand: 'Mão',
  battlefield: 'Campo de Batalha',
  graveyard: 'Cemitério',
  exile: 'Exílio',
  commandZone: 'Zona de Comando',
};

export const KEYWORD_LABELS: Record<KeywordAbility, string> = {
  flying: 'Voar',
  trample: 'Atropelar',
  deathtouch: 'Toque Mortífero',
  lifelink: 'Vínculo com a Vida',
  vigilance: 'Vigilância',
  haste: 'Ímpeto',
  first_strike: 'Iniciativa',
  reach: 'Alcance',
  menace: 'Ameaçar',
  defender: 'Defensor',
  hexproof: 'Resistência a Magia',
  indestructible: 'Indestrutível',
};
