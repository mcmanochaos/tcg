export type LorcanaInk = 'Amber' | 'Amethyst' | 'Emerald' | 'Ruby' | 'Sapphire' | 'Steel';

export type LorcanaCardType = 'Character' | 'Action' | 'Song' | 'Item' | 'Location';

export type LorcanaKeyword =
  | 'rush'
  | 'evasive'
  | 'bodyguard'
  | 'ward'
  | 'reckless'
  | 'challenger'
  | 'resist'
  | 'singer'
  | 'shift'
  | 'support';

export type LorcanaZone = 'deck' | 'hand' | 'inkwell' | 'play' | 'discard';

export type LorcanaPhase = 'ready' | 'set' | 'draw' | 'main' | 'end';

export const LORCANA_PHASE_ORDER: readonly LorcanaPhase[] = [
  'ready',
  'set',
  'draw',
  'main',
  'end',
];

export const LORCANA_PHASE_LABELS: Record<LorcanaPhase, string> = {
  ready: 'Ready',
  set: 'Set',
  draw: 'Draw',
  main: 'Main',
  end: 'End',
};

export const LORCANA_INK_LABELS: Record<LorcanaInk, string> = {
  Amber: 'Âmbar',
  Amethyst: 'Ametista',
  Emerald: 'Esmeralda',
  Ruby: 'Rubi',
  Sapphire: 'Safira',
  Steel: 'Aço',
};

export const LORCANA_KEYWORD_LABELS: Record<LorcanaKeyword, string> = {
  rush: 'Rush',
  evasive: 'Evasive',
  bodyguard: 'Bodyguard',
  ward: 'Ward',
  reckless: 'Reckless',
  challenger: 'Challenger',
  resist: 'Resist',
  singer: 'Singer',
  shift: 'Shift',
  support: 'Support',
};

export type LorcanaEffectTrigger = 'on_play' | 'on_quest' | 'on_banish' | 'activate_exert';

export type LorcanaEffectTargetKind =
  | 'none'
  | 'any_character'
  | 'opponent_character'
  | 'opponent_character_or_location'
  | 'ally_character'
  | 'wounded_ally_character'
  | 'character_or_item';

export type LorcanaEffectAction =
  | { type: 'draw'; count: number }
  | {
      type: 'deal_damage';
      amount: number;
      target?: 'opponent_character_or_location' | 'any_character';
    }
  | { type: 'heal_damage'; amount: number }
  | { type: 'banish_character' }
  | { type: 'gain_lore'; amount: number }
  | { type: 'lose_lore'; amount: number }
  | { type: 'ramp_ink' }
  | { type: 'return_to_hand' }
  | { type: 'power_boost'; amount: number }
  | {
      type: 'look_top';
      count: number;
      keepTo?: 'hand' | 'top';
      /** Only a card of this type may be kept (e.g. Be Our Guest: Character). */
      keepType?: LorcanaCardType;
    };

export interface LorcanaStructuredEffect {
  id?: string;
  trigger: LorcanaEffectTrigger;
  label?: string;
  inkCost?: number;
  action: LorcanaEffectAction;
}

export interface LorcanaPendingLookTop {
  playerId: string;
  sourceCardName: string;
  cardIds: string[];
  count: number;
  allowHand: boolean;
  /** Only a card of this type may be kept; the rest go to the deck bottom. */
  keepType?: LorcanaCardType;
  /** Keeping the chosen card on top is only legal when explicitly allowed. */
  allowTop?: boolean;
}

export type LorcanaOnPlayEffect =
  | { type: 'draw'; count: number }
  | { type: 'heal'; amount: number }
  | { type: 'damage'; amount: number }
  | { type: 'gain_lore'; amount: number };

export interface LorcanaDigitalImageUris {
  small?: string;
  normal?: string;
  large?: string;
}

export interface LorcanaCardDefinition {
  id: string;
  name: string;
  version?: string;
  fullName: string;
  ink: LorcanaInk;
  inkable: boolean;
  cost: number;
  type: LorcanaCardType;
  classifications: string[];
  strength?: number;
  willpower?: number;
  lore?: number;
  moveCost?: number;
  keywords: LorcanaKeyword[];
  keywordValues?: Partial<Record<'challenger' | 'resist' | 'singer' | 'shift', number>>;
  text: string;
  imageUrl?: string;
  imageUris?: LorcanaDigitalImageUris;
  legalities?: { core?: string; [format: string]: string | undefined };
  setCode?: string;
  collectorNumber?: string;
  onPlayEffect?: LorcanaOnPlayEffect;
  effects?: LorcanaStructuredEffect[];
}

export interface LorcanaCardInstance {
  instanceId: string;
  definitionId: string;
  ownerId: string;
  zone: LorcanaZone;
  exerted: boolean;
  drying: boolean;
  damageMarked: number;
  locationId?: string | null;
  tempStrengthBonus?: number;
  stackedUnderIds?: string[];
}

export interface LorcanaPlayerState {
  playerId: string;
  name: string;
  isBot: boolean;
  botArchetype?: string;
  deckName: string;
  lore: number;
  inkedThisTurn: boolean;
  mulliganDone: boolean;
  eliminated: boolean;
  eliminationReason?: string;
  zones: Record<LorcanaZone, string[]>;
}

export interface LorcanaLogEntry {
  id: string;
  timestamp: number;
  actorId?: string;
  text: string;
  kind: 'info' | 'action' | 'combat' | 'lore' | 'warning' | 'system';
}

export interface LorcanaToastNotice {
  id: string;
  text: string;
  kind: LorcanaLogEntry['kind'];
}

export interface LorcanaGameState {
  mode: 'multiplayer' | 'bots' | 'goldfish';
  turnNumber: number;
  turnOrder: string[];
  activePlayerId: string;
  phase: LorcanaPhase;
  players: Record<string, LorcanaPlayerState>;
  definitions: Record<string, LorcanaCardDefinition>;
  cards: Record<string, LorcanaCardInstance>;
  botActionsInPhase: number;
  botActionsInTurn: number;
  log: LorcanaLogEntry[];
  lastToast: LorcanaToastNotice | null;
  pendingLookTop: LorcanaPendingLookTop | null;
  undoStack: string[];
  winnerId: string | null;
  nextInstanceSeq: number;
}

export interface SanitizedLorcanaPlayerState extends Omit<LorcanaPlayerState, 'zones'> {
  zones: {
    /** Viewer sees own hand; opponents always receive an empty array. */
    hand: string[];
    play: string[];
    discard: string[];
  };
  handCount: number;
  deckCount: number;
  inkwellTotal: number;
  inkwellReady: number;
}

export interface SanitizedLorcanaState {
  mode: 'multiplayer' | 'bots' | 'goldfish';
  turnNumber: number;
  turnOrder: string[];
  activePlayerId: string;
  phase: LorcanaPhase;
  players: Record<string, SanitizedLorcanaPlayerState>;
  definitions: Record<string, LorcanaCardDefinition>;
  cards: Record<string, LorcanaCardInstance>;
  log: LorcanaLogEntry[];
  lastToast: LorcanaToastNotice | null;
  pendingLookTop: LorcanaPendingLookTop | null;
  canUndo: boolean;
  winnerId: string | null;
}

export type LorcanaAction =
  | { type: 'mulligan'; returnCardIds: string[] }
  | { type: 'ink_card'; cardInstanceId: string }
  | {
      type: 'play_card';
      cardInstanceId: string;
      targetInstanceId?: string;
      singerInstanceId?: string;
      /** Bodyguard: controller may have the character enter play exerted. */
      enterExerted?: boolean;
    }
  | {
      type: 'shift_card';
      cardInstanceId: string;
      shiftTargetId: string;
      targetInstanceId?: string;
      /** Bodyguard: controller may have the character enter play exerted. */
      enterExerted?: boolean;
    }
  | { type: 'move_to_location'; characterId: string; locationId: string }
  | {
      type: 'quest';
      cardInstanceId: string;
      supportTargetId?: string;
      targetInstanceId?: string;
    }
  | { type: 'challenge'; attackerId: string; targetId: string }
  | {
      type: 'activate_ability';
      cardInstanceId: string;
      effectIndex?: number;
      targetInstanceId?: string;
    }
  | { type: 'resolve_look_top'; chosenCardId: string | null; destination: 'hand' | 'top' }
  | { type: 'advance_phase' }
  | { type: 'pass_turn'; force?: boolean }
  | { type: 'undo' }
  | { type: 'concede' };

export interface LorcanaSavedDeck {
  id: string;
  name: string;
  archetype?: string;
  description?: string;
  isStarter?: boolean;
  entries: Array<{ definitionId: string; quantity: number }>;
  definitions: Record<string, LorcanaCardDefinition>;
  updatedAt: number;
}

export interface LorcanaDeckValidationIssue {
  level: 'error' | 'warning';
  code:
    | 'deck_size'
    | 'too_many_inks'
    | 'too_many_copies'
    | 'missing_definition'
    | 'illegal_card'
    | 'unverified_legality';
  message: string;
  cardName?: string;
}

export interface LorcanaDeckValidationResult {
  valid: boolean;
  totalCards: number;
  inks: LorcanaInk[];
  inkableCount: number;
  uninkableCount: number;
  issues: LorcanaDeckValidationIssue[];
}
