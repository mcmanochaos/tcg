import { OP_MAX_DON, getEffectivePower, getOpponentId } from './rules.ts';
import type {
  OpCardDefinition,
  OpCardEffect,
  OpCardInstance,
  OpEffectTiming,
  OpGameLogEntry,
  OpGameState,
  OpStructuredEffectSpec,
  SanitizedOpState,
} from './types.ts';

/**
 * Explicit, zero-regex structured effect catalog keyed by card code.
 * Only cards listed here (or with explicit `def.abilities`) execute automatically.
 * Unmapped cards continue working normally in manual/assisted mode.
 */
export const OP_STRUCTURED_EFFECTS: Record<string, OpStructuredEffectSpec[]> = {
  'ST01-016': [
    {
      id: 'st01-016-main',
      timing: 'on_play',
      label: 'Oponente não ativa [Blocker] neste turno',
      effects: [{ type: 'blocker_lock' }],
    },
    {
      id: 'st01-016-trigger',
      timing: 'trigger',
      label: 'Trigger: K.O. em [Blocker] custo <= 3',
      effects: [{ type: 'ko_blocker', maxCost: 3 }],
    },
  ],
  'ST01-001': [
    {
      id: 'st01-001-give-don',
      timing: 'activate_main',
      label: '+1 DON!! virado',
      oncePerTurn: true,
      effects: [{ type: 'give_rested_don', count: 1, target: 'own_character_or_leader', requiresTarget: true }],
    },
  ],
  'ST01-007': [
    {
      id: 'st01-007-give-don',
      timing: 'activate_main',
      label: '+1 DON!! virado',
      oncePerTurn: true,
      effects: [{ type: 'give_rested_don', count: 1, target: 'own_character_or_leader', requiresTarget: true }],
    },
  ],
  'OP01-006': [
    {
      id: 'op01-006-debuff',
      timing: 'on_play',
      label: '-2000 poder',
      effects: [{ type: 'power_debuff', amount: 2000, duration: 'eot', requiresTarget: true }],
    },
  ],
  'OP01-016': [
    {
      id: 'op01-016-search',
      timing: 'on_play',
      label: 'Buscar Straw Hat Crew',
      effects: [
        {
          type: 'search_top',
          count: 5,
          filter: { trait: 'Straw Hat Crew', excludeSelfCode: 'OP01-016' },
          label: 'Straw Hat Crew',
        },
      ],
    },
  ],
  'ST01-002': [
    {
      id: 'st01-002-draw-play',
      timing: 'on_play',
      label: 'Comprar 1',
      effects: [{ type: 'draw', count: 1 }],
    },
    {
      id: 'st01-002-draw-attack',
      timing: 'when_attacking',
      label: '[DON!! x2] Comprar 1',
      minAttachedDon: 2,
      effects: [{ type: 'draw', count: 1 }],
    },
  ],
  'ST01-015': [
    {
      id: 'st01-015-ko-main',
      timing: 'on_play',
      label: 'K.O. <= 6000',
      effects: [{ type: 'ko_by_power', maxPower: 6000, requiresTarget: true }],
    },
    {
      id: 'st01-015-ko-trigger',
      timing: 'trigger',
      label: 'Trigger: K.O. <= 6000',
      effects: [{ type: 'ko_by_power', maxPower: 6000 }],
    },
  ],
  'ST01-017': [
    {
      id: 'st01-017-sunny',
      timing: 'activate_main',
      label: 'Virar: +1000 poder',
      oncePerTurn: true,
      restSelf: true,
      effects: [{ type: 'power_boost', amount: 1000, target: 'own_character_or_leader', duration: 'eot', requiresTarget: true }],
    },
  ],
  'ST02-001': [
    {
      id: 'st02-001-restand',
      timing: 'activate_main',
      label: '3 DON!!: Reativar Líder',
      oncePerTurn: true,
      donCost: 3,
      effects: [{ type: 'set_active', target: 'self' }],
    },
  ],
  'ST02-007': [
    {
      id: 'st02-007-search',
      timing: 'activate_main',
      label: '1 DON!! + Virar: Buscar Supernovas',
      oncePerTurn: true,
      donCost: 1,
      restSelf: true,
      effects: [
        {
          type: 'search_top',
          count: 5,
          filter: { trait: 'Supernovas', excludeSelfCode: 'ST02-007' },
          label: 'Supernovas',
        },
      ],
    },
  ],
  'OP01-033': [
    {
      id: 'op01-033-rest',
      timing: 'on_play',
      label: 'Virar Custo <= 4',
      effects: [{ type: 'rest_character', maxCost: 4, requiresTarget: true }],
    },
  ],
  'ST02-008': [
    {
      id: 'st02-008-give-don',
      timing: 'activate_main',
      label: 'Virar: +1 DON!! virado',
      oncePerTurn: true,
      restSelf: true,
      effects: [{ type: 'give_rested_don', count: 1, target: 'own_character_or_leader', requiresTarget: true }],
    },
  ],
  'ST02-009': [
    {
      id: 'st02-009-set-active',
      timing: 'on_play',
      label: 'Desvirar Character Custo <= 5',
      effects: [{ type: 'set_active', target: 'own_character', maxCost: 5, requiresTarget: true }],
    },
  ],
  'ST02-014': [
    {
      id: 'st02-014-rest',
      timing: 'on_play',
      label: 'Virar Custo <= 5',
      effects: [{ type: 'rest_character', maxCost: 5, requiresTarget: true }],
    },
  ],
  'ST02-017': [
    {
      id: 'st02-017-main',
      timing: 'on_play',
      label: 'Virar 1 Character do oponente',
      effects: [{ type: 'rest_character', requiresTarget: true }],
    },
  ],
  'ST01-011': [
    {
      id: 'st01-011-give-don',
      timing: 'on_play',
      label: '+2 DON!! virados',
      effects: [{ type: 'give_rested_don', count: 2, target: 'own_character_or_leader', requiresTarget: true }],
    },
  ],
  // Blue Seven Warlords (ST03)
  'ST03-001': [
    {
      id: 'st03-001-draw',
      timing: 'activate_main',
      label: '2 DON!!: Comprar 1',
      oncePerTurn: true,
      donCost: 2,
      effects: [{ type: 'draw', count: 1 }],
    },
  ],
  'ST03-007': [
    {
      id: 'st03-007-search',
      timing: 'activate_main',
      label: '1 DON!! + Virar: Buscar Navy',
      oncePerTurn: true,
      donCost: 1,
      restSelf: true,
      effects: [
        {
          type: 'search_top',
          count: 5,
          filter: { trait: 'Navy' },
          label: 'Navy',
        },
      ],
    },
  ],
  'ST03-010': [
    {
      id: 'st03-010-search',
      timing: 'on_play',
      label: 'Buscar Seven Warlords',
      effects: [
        {
          type: 'search_top',
          count: 5,
          filter: { trait: 'The Seven Warlords of the Sea', excludeSelfCode: 'ST03-010' },
          label: 'Seven Warlords',
        },
      ],
    },
  ],
  'ST03-015': [
    {
      id: 'st03-015-main',
      timing: 'on_play',
      label: 'Virar Custo <= 7 e -2000',
      effects: [
        { type: 'rest_character', maxCost: 7, requiresTarget: true },
        { type: 'power_debuff', amount: 2000, duration: 'eot', requiresTarget: true },
      ],
    },
    {
      id: 'st03-015-trigger',
      timing: 'trigger',
      label: 'Trigger: Virar Custo <= 7 e -2000',
      effects: [
        { type: 'rest_character', maxCost: 7 },
        { type: 'power_debuff', amount: 2000, duration: 'eot' },
      ],
    },
  ],
  'ST03-017': [
    {
      id: 'st03-017-trigger',
      timing: 'trigger',
      label: 'Trigger: Comprar 1',
      effects: [{ type: 'draw', count: 1 }],
    },
  ],
  // Purple Kaido (ST04)
  'ST04-001': [
    {
      id: 'st04-001-life-burn',
      timing: 'activate_main',
      label: 'DON!! -7: Trash 1 Vida oponente',
      oncePerTurn: true,
      donMinusCost: 7,
      effects: [{ type: 'life_manipulate', mode: 'top_to_trash', targetPlayer: 'opponent' }],
    },
  ],
  'ST04-003': [
    {
      id: 'st04-003-ko',
      timing: 'on_play',
      label: 'DON!! -5: K.O. Custo <= 6',
      effects: [
        { type: 'don_minus', count: 5 },
        { type: 'ko_by_cost', maxCost: 6, requiresTarget: true },
      ],
    },
  ],
  'ST04-004': [
    {
      id: 'st04-004-ko',
      timing: 'on_play',
      label: 'DON!! -1: K.O. Custo <= 4',
      effects: [
        { type: 'don_minus', count: 1 },
        { type: 'ko_by_cost', maxCost: 4, requiresTarget: true },
      ],
    },
  ],
  'ST04-005': [
    {
      id: 'st04-005-draw',
      timing: 'on_play',
      label: 'DON!! -1: Comprar 2',
      effects: [
        { type: 'don_minus', count: 1 },
        { type: 'draw', count: 2 },
      ],
    },
  ],
  'ST04-010': [
    {
      id: 'st04-010-ko',
      timing: 'on_play',
      label: 'DON!! -1: K.O. Custo <= 3',
      effects: [
        { type: 'don_minus', count: 1 },
        { type: 'ko_by_cost', maxCost: 3, requiresTarget: true },
      ],
    },
  ],
  'ST04-014': [
    {
      id: 'st04-014-draw',
      timing: 'on_play',
      label: 'Comprar 1',
      effects: [{ type: 'draw', count: 1 }],
    },
    {
      id: 'st04-014-trigger',
      timing: 'trigger',
      label: 'Trigger: Comprar 1',
      effects: [{ type: 'draw', count: 1 }],
    },
  ],
  'ST04-017': [
    {
      id: 'st04-017-give-don',
      timing: 'activate_main',
      label: 'Virar: +1 DON!! virado',
      oncePerTurn: true,
      restSelf: true,
      effects: [{ type: 'give_rested_don', count: 1, target: 'own_character_or_leader', requiresTarget: true }],
    },
  ],
  // Black Navy (ST06)
  'ST06-001': [
    {
      id: 'st06-001-ko',
      timing: 'activate_main',
      label: '3 DON!!: K.O. Custo <= 2',
      oncePerTurn: true,
      donCost: 3,
      effects: [{ type: 'ko_by_cost', maxCost: 2, requiresTarget: true }],
    },
  ],
  'ST06-002': [
    {
      id: 'st06-002-ko',
      timing: 'on_play',
      label: 'K.O. Custo <= 3',
      effects: [{ type: 'ko_by_cost', maxCost: 3, requiresTarget: true }],
    },
  ],
  'ST06-005': [
    {
      id: 'st06-005-debuff',
      timing: 'when_attacking',
      label: '-2000 poder',
      effects: [{ type: 'power_debuff', amount: 2000, duration: 'eot' }],
    },
  ],
  'ST06-006': [
    {
      id: 'st06-006-debuff',
      timing: 'activate_main',
      label: 'Virar: -2000 poder',
      oncePerTurn: true,
      restSelf: true,
      effects: [{ type: 'power_debuff', amount: 2000, duration: 'eot', requiresTarget: true }],
    },
  ],
  'ST06-008': [
    {
      id: 'st06-008-debuff',
      timing: 'on_play',
      label: '-2000 poder',
      effects: [{ type: 'power_debuff', amount: 2000, duration: 'eot', requiresTarget: true }],
    },
  ],
  'ST06-010': [
    {
      id: 'st06-010-ko',
      timing: 'on_play',
      label: 'K.O. Custo <= 2',
      effects: [{ type: 'ko_by_cost', maxCost: 2, requiresTarget: true }],
    },
  ],
  'ST06-012': [
    {
      id: 'st06-012-ko',
      timing: 'activate_main',
      label: '1 DON!! + Virar: K.O. Custo <= 4',
      oncePerTurn: true,
      donCost: 1,
      restSelf: true,
      effects: [{ type: 'ko_by_cost', maxCost: 4, requiresTarget: true }],
    },
  ],
  'ST06-014': [
    {
      id: 'st06-014-trigger',
      timing: 'trigger',
      label: 'Trigger: K.O. Custo <= 4',
      effects: [{ type: 'ko_by_cost', maxCost: 4 }],
    },
  ],
  'ST06-015': [
    {
      id: 'st06-015-main',
      timing: 'on_play',
      label: 'Comprar 1 e -2000',
      effects: [
        { type: 'draw', count: 1 },
        { type: 'power_debuff', amount: 2000, duration: 'eot', requiresTarget: true },
      ],
    },
    {
      id: 'st06-015-trigger',
      timing: 'trigger',
      label: 'Trigger: Comprar 1',
      effects: [{ type: 'draw', count: 1 }],
    },
  ],
  'ST06-016': [
    {
      id: 'st06-016-trigger',
      timing: 'trigger',
      label: 'Trigger: Comprar 1',
      effects: [{ type: 'draw', count: 1 }],
    },
  ],
  // Yellow Big Mom (ST07)
  'ST07-001': [
    {
      id: 'st07-001-peek-boost',
      timing: 'activate_main',
      label: '2 DON!!: Ver Vida e +1000',
      oncePerTurn: true,
      donCost: 2,
      effects: [
        { type: 'life_manipulate', mode: 'peek_top', targetPlayer: 'self' },
        { type: 'power_boost', amount: 1000, target: 'self', duration: 'eot' },
      ],
    },
  ],
  'ST07-003': [
    {
      id: 'st07-003-peek-boost',
      timing: 'on_play',
      label: 'Ver Vida e +1000',
      effects: [
        { type: 'life_manipulate', mode: 'peek_top', targetPlayer: 'self' },
        { type: 'power_boost', amount: 1000, target: 'self', duration: 'eot' },
      ],
    },
  ],
  'ST07-005': [
    {
      id: 'st07-005-life-draw',
      timing: 'when_attacking',
      label: '[DON!! x1] Vida → Mão e Comprar 1',
      minAttachedDon: 1,
      effects: [
        { type: 'life_manipulate', mode: 'top_to_hand', targetPlayer: 'self' },
        { type: 'draw', count: 1 },
      ],
    },
  ],
  'ST07-008': [
    {
      id: 'st07-008-search',
      timing: 'on_play',
      label: 'Buscar Big Mom Pirates',
      effects: [
        {
          type: 'search_top',
          count: 5,
          filter: { trait: 'Big Mom Pirates', excludeSelfCode: 'ST07-008' },
          label: 'Big Mom Pirates',
        },
      ],
    },
  ],
  'ST07-009': [
    {
      id: 'st07-009-on-ko-search',
      timing: 'on_ko',
      label: 'Buscar Big Mom Pirates',
      effects: [
        {
          type: 'search_top',
          count: 3,
          filter: { trait: 'Big Mom Pirates' },
          label: 'Big Mom Pirates',
        },
      ],
    },
  ],
  'ST07-010': [
    {
      id: 'st07-010-add-life',
      timing: 'on_play',
      label: '+1 Vida do topo do deck',
      effects: [{ type: 'life_manipulate', mode: 'deck_top_to_life', targetPlayer: 'self' }],
    },
  ],
  'ST07-015': [
    {
      id: 'st07-015-add-life',
      timing: 'on_play',
      label: '+1 Vida do topo do deck',
      effects: [{ type: 'life_manipulate', mode: 'deck_top_to_life', targetPlayer: 'self' }],
    },
    {
      id: 'st07-015-trigger',
      timing: 'trigger',
      label: 'Trigger: Trash 1 Vida oponente',
      effects: [{ type: 'life_manipulate', mode: 'top_to_trash', targetPlayer: 'opponent' }],
    },
  ],
  'ST07-016': [
    {
      id: 'st07-016-trigger',
      timing: 'trigger',
      label: 'Trigger: K.O. Custo <= 3',
      effects: [{ type: 'ko_by_cost', maxCost: 3 }],
    },
  ],
  'ST07-017': [
    {
      id: 'st07-017-boost',
      timing: 'activate_main',
      label: 'Virar: +1000 poder',
      oncePerTurn: true,
      restSelf: true,
      effects: [{ type: 'power_boost', amount: 1000, target: 'own_character_or_leader', duration: 'eot', requiresTarget: true }],
    },
  ],
};

export interface OpEffectContext {
  now: number;
  sourceCardId?: string;
  targetInstanceId?: string;
  battleTargetId?: string;
  drawCards: (state: OpGameState, playerId: string, count: number, now: number) => number;
  koCharacter: (state: OpGameState, card: OpCardInstance, now: number) => void;
  pushLog: (
    state: OpGameState,
    text: string,
    kind: OpGameLogEntry['kind'],
    now: number,
    actorId?: string,
    emitToast?: boolean,
  ) => void;
}

export function getCardAbilitiesForTiming(
  def: OpCardDefinition,
  timing: OpEffectTiming,
): OpStructuredEffectSpec[] {
  const byId = new Map<string, OpStructuredEffectSpec>();
  for (const spec of def.abilities ?? []) {
    if (spec.timing === timing) byId.set(spec.id, spec);
  }
  for (const spec of OP_STRUCTURED_EFFECTS[def.code] ?? []) {
    if (spec.timing === timing && !byId.has(spec.id)) {
      byId.set(spec.id, spec);
    }
  }
  if (byId.size > 0) return Array.from(byId.values());

  // Legacy Phase 1 array fallback (explicitly structured, never regex)
  if (timing === 'on_play' && def.onPlayEffects && def.onPlayEffects.length > 0) {
    return [{ id: `${def.code}-on-play`, timing: 'on_play', effects: def.onPlayEffects }];
  }
  if (timing === 'trigger' && def.triggerEffects && def.triggerEffects.length > 0) {
    return [{ id: `${def.code}-trigger`, timing: 'trigger', effects: def.triggerEffects }];
  }
  return [];
}

export function getActivateMainAbilities(def: OpCardDefinition): OpStructuredEffectSpec[] {
  return getCardAbilitiesForTiming(def, 'activate_main');
}

/**
 * Event só de [Counter] (sem [Main] e sem efeito on_play mapeado): não pode
 * ser jogado na Main, só na janela de Counter. Event [Main] sem efeito
 * mapeado PODE ser jogado pagando o custo (efeito inerte, carta legal).
 */
export function isOpCounterOnlyEvent(def: OpCardDefinition): boolean {
  if (def.category !== 'event') return false;
  if (getCardAbilitiesForTiming(def, 'on_play').length > 0) return false;
  const text = `${def.effectText ?? ''} ${def.triggerText ?? ''}`;
  return /\[Counter\]/i.test(text) && !/\[Main\]/i.test(text);
}

/** Trigger só é ativável se houver efeito estruturado/derivado. Sem efeito, a carta vai pra mão. */
export function hasOpTriggerEffect(def: OpCardDefinition): boolean {
  return getCardAbilitiesForTiming(def, 'trigger').length > 0;
}

export function getTotalPlayerDonOnField(
  state: OpGameState | SanitizedOpState,
  playerId: string,
): number {
  const player = state.players[playerId];
  if (!player) return 0;
  let attached = 0;
  for (const cid of [...player.zones.leader, ...player.zones.characters]) {
    attached += state.cards[cid]?.attachedDon ?? 0;
  }
  return player.activeDon + player.restedDon + attached;
}

export function canActivateMainAbility(
  state: OpGameState | SanitizedOpState,
  playerId: string,
  card: OpCardInstance,
  ability: OpStructuredEffectSpec,
): { ok: boolean; reason?: string } {
  if (state.winnerId) return { ok: false, reason: 'A partida terminou.' };
  if (state.pendingBattle) return { ok: false, reason: 'Resolva a batalha atual primeiro.' };
  if (state.pendingSearch) return { ok: false, reason: 'Resolva a busca no deck primeiro.' };
  if (state.activePlayerId !== playerId && state.mode !== 'goldfish') {
    return { ok: false, reason: 'Disponível apenas no seu turno.' };
  }
  if (state.phase !== 'main') {
    return { ok: false, reason: 'Disponível apenas na fase Main.' };
  }
  if (card.ownerId !== playerId) {
    return { ok: false, reason: 'Você não controla esta carta.' };
  }
  if (card.zone !== 'leader' && card.zone !== 'characters' && card.zone !== 'stage') {
    return { ok: false, reason: 'A carta precisa estar em jogo.' };
  }
  if (ability.oncePerTurn && (card.activatedThisTurn ?? []).includes(ability.id)) {
    return { ok: false, reason: 'Já ativado neste turno.' };
  }
  if (ability.restSelf && card.rested) {
    return { ok: false, reason: 'A carta já está virada (rested).' };
  }
  if (ability.minAttachedDon && card.attachedDon < ability.minAttachedDon) {
    return { ok: false, reason: `Requer ${ability.minAttachedDon} DON!! anexado(s).` };
  }
  const player = state.players[playerId];
  if (!player) return { ok: false, reason: 'Jogador inválido.' };
  if (ability.donCost && player.activeDon < ability.donCost) {
    return { ok: false, reason: `Requer ${ability.donCost} DON!! ativo(s).` };
  }
  if (ability.donMinusCost && getTotalPlayerDonOnField(state, playerId) < ability.donMinusCost) {
    return { ok: false, reason: `Requer DON!! -${ability.donMinusCost}.` };
  }
  return { ok: true };
}

export function getLegalTargetsForEffect(
  state: OpGameState | SanitizedOpState,
  actorId: string,
  effect: OpCardEffect,
  sourceCardId?: string,
): OpCardInstance[] {
  const actor = state.players[actorId];
  const oppId = getOpponentId(state, actorId);
  const opp = oppId ? state.players[oppId] : null;
  if (!actor) return [];

  const toCards = (ids: string[]) =>
    ids.map((id) => state.cards[id]).filter((c): c is OpCardInstance => Boolean(c));

  switch (effect.type) {
    case 'ko_by_power': {
      if (!opp) return [];
      return toCards(opp.zones.characters).filter((c) => {
        const d = state.definitions[c.code];
        return Boolean(d && getEffectivePower(state, c, d) <= effect.maxPower);
      });
    }
    case 'ko_by_cost': {
      if (!opp) return [];
      return toCards(opp.zones.characters).filter((c) => {
        const d = state.definitions[c.code];
        return Boolean(d && d.cost <= effect.maxCost);
      });
    }
    case 'ko_blocker': {
      if (!opp) return [];
      return toCards(opp.zones.characters).filter((c) => {
        const d = state.definitions[c.code];
        return Boolean(d && d.keywords.includes('blocker') && d.cost <= effect.maxCost);
      });
    }
    case 'ko_character': {
      if (!opp) return [];
      return toCards(opp.zones.characters).filter((c) => {
        const d = state.definitions[c.code];
        if (!d) return false;
        if (effect.maxPower !== undefined && getEffectivePower(state, c, d) > effect.maxPower) return false;
        if (effect.maxCost !== undefined && d.cost > effect.maxCost) return false;
        return true;
      });
    }
    case 'power_debuff': {
      if (!opp) return [];
      return toCards(opp.zones.characters);
    }
    case 'rest_character':
    case 'rest_opponent_character': {
      if (!opp) return [];
      return toCards(opp.zones.characters).filter((c) => {
        const d = state.definitions[c.code];
        if (!d || c.rested) return false;
        return effect.maxCost === undefined || d.cost <= effect.maxCost;
      });
    }
    case 'set_active': {
      if (effect.target === 'self' && sourceCardId && state.cards[sourceCardId]) {
        return state.cards[sourceCardId].rested ? [state.cards[sourceCardId]] : [];
      }
      if (effect.target === 'own_leader') {
        return toCards(actor.zones.leader).filter((c) => c.rested);
      }
      return toCards(actor.zones.characters).filter((c) => {
        const d = state.definitions[c.code];
        if (!d || !c.rested) return false;
        return effect.maxCost === undefined || d.cost <= effect.maxCost;
      });
    }
    case 'set_active_character':
      return toCards(actor.zones.characters).filter((c) => c.rested);
    case 'power_boost': {
      if (effect.target === 'self' && sourceCardId && state.cards[sourceCardId]) {
        return [state.cards[sourceCardId]];
      }
      if (effect.target === 'leader') return toCards(actor.zones.leader);
      if (effect.target === 'own_character_or_leader') {
        return toCards([...actor.zones.leader, ...actor.zones.characters]);
      }
      return [];
    }
    case 'give_rested_don': {
      if (actor.restedDon <= 0) return [];
      if (effect.target === 'leader') return toCards(actor.zones.leader);
      return toCards([...actor.zones.leader, ...actor.zones.characters]);
    }
    default:
      return [];
  }
}

export function getTargetRequirementForEffects(
  state: OpGameState | SanitizedOpState,
  actorId: string,
  effects: OpCardEffect[],
  sourceCardId?: string,
): { label: string; targets: OpCardInstance[] } | null {
  for (const eff of effects) {
    if ('requiresTarget' in eff && eff.requiresTarget) {
      const targets = getLegalTargetsForEffect(state, actorId, eff, sourceCardId);
      if (targets.length === 0) continue;
      let label = 'Escolha um alvo';
      if (eff.type === 'ko_by_power') label = `Escolha Character oponente (poder <= ${eff.maxPower})`;
      else if (eff.type === 'ko_by_cost') label = `Escolha Character oponente (custo <= ${eff.maxCost})`;
      else if (eff.type === 'power_debuff') label = `Escolha Character oponente (-${eff.amount} poder)`;
      else if (eff.type === 'rest_character') label = `Escolha Character oponente para virar`;
      else if (eff.type === 'set_active') label = 'Escolha Character aliado virado para reativar';
      else if (eff.type === 'power_boost') label = `Escolha Líder/Character aliado (+${eff.amount} poder)`;
      else if (eff.type === 'give_rested_don') label = 'Escolha Líder/Character aliado para receber DON!!';
      return { label, targets };
    }
  }
  return null;
}

export function chooseBestTargetForEffect(
  state: OpGameState | SanitizedOpState,
  actorId: string,
  effect: OpCardEffect,
  sourceCardId?: string,
): OpCardInstance | undefined {
  const targets = getLegalTargetsForEffect(state, actorId, effect, sourceCardId);
  if (targets.length === 0) return undefined;

  if (
    effect.type === 'ko_by_power' ||
    effect.type === 'ko_by_cost' ||
    effect.type === 'ko_character' ||
    effect.type === 'ko_blocker' ||
    effect.type === 'power_debuff' ||
    effect.type === 'rest_character' ||
    effect.type === 'rest_opponent_character'
  ) {
    return [...targets].sort((a, b) => {
      const da = state.definitions[a.code];
      const db = state.definitions[b.code];
      const pa = da ? getEffectivePower(state, a, da) : 0;
      const pb = db ? getEffectivePower(state, b, db) : 0;
      return pb - pa || (db?.cost ?? 0) - (da?.cost ?? 0);
    })[0];
  }

  if (effect.type === 'set_active' || effect.type === 'set_active_character') {
    return [...targets].sort((a, b) => {
      const pa = state.definitions[a.code]?.power ?? 0;
      const pb = state.definitions[b.code]?.power ?? 0;
      return pb - pa;
    })[0];
  }

  // Boost / give DON!! prefers active Leader or strongest active Character
  return [...targets].sort((a, b) => {
    const activeScore = Number(!b.rested) - Number(!a.rested);
    if (activeScore !== 0) return activeScore;
    const pa = state.definitions[a.code]?.power ?? 0;
    const pb = state.definitions[b.code]?.power ?? 0;
    return pb - pa;
  })[0];
}

export function deductDonMinus(
  state: OpGameState,
  playerId: string,
  count: number,
): number {
  const player = state.players[playerId];
  if (!player || count <= 0) return 0;
  let remaining = count;

  // Return rested DON!! first
  const fromRested = Math.min(remaining, player.restedDon);
  player.restedDon -= fromRested;
  remaining -= fromRested;

  // Then active DON!!
  if (remaining > 0) {
    const fromActive = Math.min(remaining, player.activeDon);
    player.activeDon -= fromActive;
    remaining -= fromActive;
  }

  // Finally attached DON!! from Characters, then Leader
  if (remaining > 0) {
    for (const cid of [...player.zones.characters, ...player.zones.leader]) {
      if (remaining <= 0) break;
      const c = state.cards[cid];
      if (!c || c.attachedDon <= 0) continue;
      const take = Math.min(remaining, c.attachedDon);
      c.attachedDon -= take;
      remaining -= take;
    }
  }

  const returned = count - remaining;
  player.donDeckCount = Math.min(OP_MAX_DON, player.donDeckCount + returned);
  return returned;
}

function matchesSearchFilter(
  def: OpCardDefinition,
  filter?: Extract<OpCardEffect, { type: 'search_top' }>['filter'],
): boolean {
  if (!filter) return true;
  if (filter.excludeSelfCode && def.code === filter.excludeSelfCode) return false;
  if (filter.category && def.category !== filter.category) return false;
  if (filter.color && !def.colors.includes(filter.color)) return false;
  if (
    filter.trait &&
    !def.traits.some((t) => t.toLowerCase() === filter.trait!.toLowerCase())
  ) {
    return false;
  }
  return true;
}

export function executeOpEffects(
  state: OpGameState,
  actorId: string,
  effects: OpCardEffect[],
  sourceName: string,
  ctx: OpEffectContext,
): void {
  const actor = state.players[actorId];
  if (!actor || effects.length === 0) return;

  for (const eff of effects) {
    switch (eff.type) {
      case 'draw': {
        const n = ctx.drawCards(state, actorId, eff.count, ctx.now);
        ctx.pushLog(state, `${actor.name} comprou ${n} carta(s) (${sourceName}).`, 'action', ctx.now, actorId);
        break;
      }

      case 'play_self': {
        // Zona é resolvida pelo engine em resolve_trigger (Vida -> Characters).
        break;
      }

      case 'don_minus': {
        const returned = deductDonMinus(state, actorId, eff.count);
        ctx.pushLog(
          state,
          `${actor.name} devolveu ${returned} DON!! ao DON!! Deck (${sourceName}).`,
          'action',
          ctx.now,
          actorId,
        );
        break;
      }

      case 'give_rested_don': {
        const legal = getLegalTargetsForEffect(state, actorId, eff, ctx.sourceCardId);
        const chosen =
          (ctx.targetInstanceId ? legal.find((c) => c.instanceId === ctx.targetInstanceId) : undefined) ??
          chooseBestTargetForEffect(state, actorId, eff, ctx.sourceCardId);
        const available = Math.min(eff.count, actor.restedDon);
        if (!chosen || available <= 0) break;
        actor.restedDon -= available;
        chosen.attachedDon += available;
        ctx.pushLog(
          state,
          `${actor.name} anexou +${available} DON!! virado em ${state.definitions[chosen.code]?.name ?? 'carta'} (${sourceName}).`,
          'action',
          ctx.now,
          actorId,
        );
        break;
      }

      case 'buff_power':
      case 'power_boost': {
        const applyMod = (c: OpCardInstance) => {
          if (eff.duration === 'battle') c.battlePowerMod += eff.amount;
          else c.tempPowerMod += eff.amount;
        };
        if (eff.target === 'own_team') {
          for (const cid of [...actor.zones.leader, ...actor.zones.characters]) {
            const c = state.cards[cid];
            if (c) applyMod(c);
          }
          ctx.pushLog(state, `${sourceName}: equipe de ${actor.name} ganhou +${eff.amount} poder.`, 'action', ctx.now, actorId);
        } else if (eff.target === 'battle_target' && ctx.battleTargetId) {
          const c = state.cards[ctx.battleTargetId];
          if (c) applyMod(c);
        } else {
          const legal = getLegalTargetsForEffect(state, actorId, eff, ctx.sourceCardId);
          const chosen =
            (ctx.targetInstanceId ? legal.find((c) => c.instanceId === ctx.targetInstanceId) : undefined) ??
            chooseBestTargetForEffect(state, actorId, eff, ctx.sourceCardId);
          if (chosen) {
            applyMod(chosen);
            ctx.pushLog(
              state,
              `${sourceName}: ${state.definitions[chosen.code]?.name ?? 'carta'} ganhou +${eff.amount} poder.`,
              'action',
              ctx.now,
              actorId,
            );
          }
        }
        break;
      }

      case 'power_debuff': {
        const legal = getLegalTargetsForEffect(state, actorId, eff, ctx.sourceCardId);
        const chosen =
          (ctx.targetInstanceId ? legal.find((c) => c.instanceId === ctx.targetInstanceId) : undefined) ??
          chooseBestTargetForEffect(state, actorId, eff, ctx.sourceCardId);
        if (chosen) {
          if (eff.duration === 'battle') chosen.battlePowerMod -= eff.amount;
          else chosen.tempPowerMod -= eff.amount;
          ctx.pushLog(
            state,
            `${sourceName}: ${state.definitions[chosen.code]?.name ?? 'Character'} perdeu -${eff.amount} poder.`,
            'action',
            ctx.now,
            actorId,
          );
        }
        break;
      }

      case 'blocker_lock': {
        const oppId = getOpponentId(state, actorId);
        if (oppId) {
          state.blockerLockedPlayerIds = Array.from(
            new Set([...(state.blockerLockedPlayerIds ?? []), oppId]),
          );
          // Diable Jambe: lock applies when a {Straw Hat Crew} Leader/Character attacks
          const eligibleAttackers = [...actor.zones.leader, ...actor.zones.characters].filter(
            (cid) => state.definitions[state.cards[cid]?.code]?.traits.includes('Straw Hat Crew'),
          );
          state.blockerLockAttackerIds = Array.from(
            new Set([...(state.blockerLockAttackerIds ?? []), ...eligibleAttackers]),
          );
          ctx.pushLog(
            state,
            `${sourceName}: ${state.players[oppId]?.name ?? 'Oponente'} não pode ativar [Blocker] neste turno!`,
            'combat',
            ctx.now,
            actorId,
            true,
          );
        }
        break;
      }

      case 'ko_character':
      case 'ko_blocker':
      case 'ko_by_power':
      case 'ko_by_cost': {
        const legal = getLegalTargetsForEffect(state, actorId, eff, ctx.sourceCardId);
        const chosen =
          (ctx.targetInstanceId ? legal.find((c) => c.instanceId === ctx.targetInstanceId) : undefined) ??
          chooseBestTargetForEffect(state, actorId, eff, ctx.sourceCardId);
        if (chosen) {
          const name = state.definitions[chosen.code]?.name ?? 'Character';
          ctx.koCharacter(state, chosen, ctx.now);
          ctx.pushLog(state, `${sourceName} deu K.O. em ${name}!`, 'combat', ctx.now, actorId, true);
        }
        break;
      }

      case 'rest_character':
      case 'rest_opponent_character': {
        const legal = getLegalTargetsForEffect(state, actorId, eff, ctx.sourceCardId);
        const chosen =
          (ctx.targetInstanceId ? legal.find((c) => c.instanceId === ctx.targetInstanceId) : undefined) ??
          chooseBestTargetForEffect(state, actorId, eff, ctx.sourceCardId);
        if (chosen) {
          chosen.rested = true;
          ctx.pushLog(
            state,
            `${sourceName} virou (rest) ${state.definitions[chosen.code]?.name ?? 'Character'}!`,
            'action',
            ctx.now,
            actorId,
            true,
          );
        }
        break;
      }

      case 'set_active':
      case 'set_active_character': {
        const legal = getLegalTargetsForEffect(state, actorId, eff, ctx.sourceCardId);
        const chosen =
          (ctx.targetInstanceId ? legal.find((c) => c.instanceId === ctx.targetInstanceId) : undefined) ??
          chooseBestTargetForEffect(state, actorId, eff, ctx.sourceCardId);
        if (chosen) {
          chosen.rested = false;
          ctx.pushLog(
            state,
            `${sourceName} reativou ${state.definitions[chosen.code]?.name ?? 'carta'}!`,
            'action',
            ctx.now,
            actorId,
          );
        }
        break;
      }

      case 'search_top': {
        const count = Math.max(1, Math.min(10, eff.count));
        const topIds = actor.zones.deck.slice(-count).reverse();
        if (topIds.length === 0) break;
        const eligibleIds = topIds.filter((cid) => {
          const d = state.definitions[state.cards[cid]?.code];
          return Boolean(d && matchesSearchFilter(d, eff.filter));
        });
        state.pendingSearch = {
          playerId: actorId,
          sourceCardName: sourceName,
          cardIds: topIds,
          eligibleCardIds: eligibleIds,
          filterLabel: eff.label ?? eff.filter?.trait ?? eff.filter?.category ?? 'qualquer carta',
        };
        ctx.pushLog(
          state,
          `${actor.name} está olhando as ${topIds.length} cartas do topo do deck (${sourceName}).`,
          'action',
          ctx.now,
          actorId,
        );
        break;
      }

      case 'life_manipulate': {
        const targetPlayerId =
          eff.targetPlayer === 'opponent'
            ? (getOpponentId(state, actorId) ?? actorId)
            : actorId;
        const targetPlayer = state.players[targetPlayerId];
        if (!targetPlayer) break;

        if (eff.mode === 'deck_top_to_life') {
          const cid = actor.zones.deck.pop();
          if (!cid) break;
          const c = state.cards[cid];
          if (!c) break;
          c.zone = 'life';
          targetPlayer.zones.life.push(cid);
          ctx.pushLog(
            state,
            `${sourceName}: ${targetPlayer.name} adicionou 1 carta do topo do deck à Vida.`,
            'action',
            ctx.now,
            actorId,
            true,
          );
        } else if (eff.mode === 'top_to_hand') {
          const cid = targetPlayer.zones.life.pop();
          if (!cid) break;
          const c = state.cards[cid];
          if (!c) break;
          c.zone = 'hand';
          targetPlayer.zones.hand.push(cid);
          ctx.pushLog(
            state,
            `${sourceName}: topo da Vida de ${targetPlayer.name} foi adicionado à mão.`,
            'action',
            ctx.now,
            actorId,
            true,
          );
        } else if (eff.mode === 'top_to_trash') {
          const cid = targetPlayer.zones.life.pop();
          if (!cid) break;
          const c = state.cards[cid];
          if (!c) break;
          c.zone = 'trash';
          targetPlayer.zones.trash.push(cid);
          ctx.pushLog(
            state,
            `${sourceName}: topo da Vida de ${targetPlayer.name} foi enviado ao Trash.`,
            'combat',
            ctx.now,
            actorId,
            true,
          );
        } else if (eff.mode === 'peek_top') {
          ctx.pushLog(
            state,
            `${actor.name} olhou o topo da Vida de ${targetPlayer.name} (${sourceName}).`,
            'info',
            ctx.now,
            actorId,
          );
        }
        break;
      }
    }
  }
}
