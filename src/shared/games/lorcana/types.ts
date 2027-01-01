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
  | 'support'
  | 'alert'
  | 'boost'
  | 'sing_together';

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
  alert: 'Alert',
  boost: 'Boost',
  sing_together: 'Sing Together',
};

export type LorcanaEffectTrigger =
  | 'on_play'
  | 'on_quest'
  | 'on_banish'
  | 'activate_exert'
  | 'activate';

export type LorcanaEffectTargetKind =
  | 'none'
  | 'any_character'
  | 'opponent_character'
  | 'opponent_character_or_location'
  | 'ally_character'
  | 'wounded_ally_character'
  | 'character_or_item'
  | 'any_item';

export type LorcanaEffectCondition =
  | 'another_detective'
  | 'played_another_character'
  | 'opponent_hand_larger';

export type LorcanaEffectAction =
  | { type: 'draw'; count: number }
  | {
      type: 'deal_damage';
      amount: number;
      target?: 'opponent_character_or_location' | 'any_character';
      /** "Put damage counters" / "can't be reduced by Resist" effects. */
      ignoreResist?: boolean;
      /** Strength of a Raging Fire: amount = your characters in play. */
      dynamicAmount?: 'characters_in_play';
    }
  | {
      type: 'heal_damage';
      amount: number;
      target?: 'wounded_ally_character' | 'any_character';
    }
  | {
      type: 'banish_character';
      target?: 'opponent_character' | 'any_character';
      minStrength?: number;
      evasiveOnly?: boolean;
    }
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
      /** Keepable if its type is listed OR it has a listed classification. */
      keepTypes?: LorcanaCardType[];
      keepClassifications?: string[];
    }
  | { type: 'damage_each_opposing'; amount: number; damagedOnly?: boolean; putCounter?: boolean }
  | { type: 'banish_all_opposing_damaged' }
  | { type: 'exert_all_opposing' }
  | { type: 'draw_until_hand_size'; handSize: number }
  | { type: 'exert_character' }
  | { type: 'cost_reduction_next_character'; amount: number }
  | { type: 'draw_then_discard'; draw: number; discard: number }
  | {
      type: 'return_from_discard';
      filter: 'character' | 'song' | 'detective';
      maxCost?: number;
      payInk?: number;
      playFree?: boolean;
      /** Max Goof - Chart Topper: song goes to deck bottom after resolving. */
      bottomAfter?: boolean;
    }
  | {
      type: 'opponent_discard';
      filter: 'non_character' | 'action' | 'song';
      chooser: 'self' | 'opponent';
    }
  | { type: 'grant_challenger_resist'; amount: number }
  | { type: 'grant_rush_evasive'; classification?: string }
  | { type: 'lore_boost_choice'; amount: number; maxTargets: number }
  | { type: 'hand_to_bottom_draw' }
  | { type: 'discard_song_draw'; count: number }
  | { type: 'discard_then_bounce' }
  | { type: 'move_damage_from_self'; amount: number }
  | { type: 'banish_item'; payInk?: number }
  | { type: 'item_to_inkwell' }
  | { type: 'boost' }
  | { type: 'retro_evolution' }
  | { type: 'touch_the_sky' }
  | { type: 'hades_choice' }
  | { type: 'discard_to_bottom'; count: number };

export interface LorcanaStructuredEffect {
  id?: string;
  trigger: LorcanaEffectTrigger;
  label?: string;
  inkCost?: number;
  action: LorcanaEffectAction;
  /** "May" effects: no chosen target means declined (never auto-target). */
  optional?: boolean;
  condition?: LorcanaEffectCondition;
  /** Activate abilities paid by discarding a card from hand. */
  discardCost?: boolean;
  oncePerTurn?: boolean;
  /** Junior Woodchuck Guidebook: banish the source as part of activation. */
  banishSelf?: boolean;
}

export interface LorcanaPendingLookTop {
  playerId: string;
  sourceCardName: string;
  cardIds: string[];
  count: number;
  allowHand: boolean;
  /** Only a card of this type may be kept; the rest go to the deck bottom. */
  keepType?: LorcanaCardType;
  keepTypes?: LorcanaCardType[];
  keepClassifications?: string[];
  /** Keeping the chosen card on top is only legal when explicitly allowed. */
  allowTop?: boolean;
}

export type LorcanaPendingChoiceKind =
  | 'discard_from_hand'
  | 'opponent_discard'
  | 'return_from_discard'
  | 'play_from_discard'
  | 'play_song_from_discard'
  | 'play_from_hand'
  | 'lore_boost_targets'
  | 'hand_to_bottom'
  | 'discard_song'
  | 'discard_for_bounce'
  | 'bounce_target';

/**
 * A choice the engine is waiting on (discard picks, Circle of Life's
 * character from the discard, Retro Evolution's free character, ...).
 * Only `playerId` sees it (sanitization); cardIds may include an
 * opponent's revealed hand (Elisa Maza / Ursula - Deceiver / Lenny).
 */
export interface LorcanaPendingChoice {
  playerId: string;
  sourceCardName: string;
  kind: LorcanaPendingChoiceKind;
  prompt: string;
  cardIds: string[];
  min: number;
  max: number;
  payInk?: number;
  bottomAfter?: boolean;
  maxCost?: number;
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
  keywordValues?: Partial<
    Record<'challenger' | 'resist' | 'singer' | 'shift' | 'boost' | 'sing_together', number>
  >;
  /** Shift base names when they differ from the card name (Aladdin & Genie). */
  shiftBaseNames?: string[];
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
  tempResistBonus?: number;
  tempChallengerBonus?: number;
  tempLoreBonus?: number;
  tempKeywords?: LorcanaKeyword[];
  usedOncePerTurn?: string[];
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
  charactersPlayedThisTurn?: number;
  songsPlayedThisTurn?: number;
  cardsToDiscardThisTurn?: number;
  costReductionNextCharacter?: number;
  willowDiscountUsedThisTurn?: boolean;
  endTriggersDoneThisTurn?: boolean;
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
  pendingChoice?: LorcanaPendingChoice | null;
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
  pendingChoice: LorcanaPendingChoice | null;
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
      /** Sing Together: characters exerting together to sing for free. */
      singerInstanceIds?: string[];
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
      discardCardId?: string;
    }
  | { type: 'resolve_choice'; cardIds: string[] }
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
  isBuiltin?: boolean;
  source?: string;
  sourceLabel?: string;
  entries: Array<{ definitionId: string; quantity: number }>;
  definitions: Record<string, LorcanaCardDefinition>;
  /** Automatic cover art reference chosen at save time (see deckCover.ts). */
  coverArtUrl?: string;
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
    | 'banned_card'
    | 'unknown_card'
    | 'invalid_quantity'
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
