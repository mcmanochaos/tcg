import {
  getEffectiveCost,
  getEffectivePower,
  getOpDonOnField,
  getOpponentId,
  isProtectedFromOpponentEffects,
} from './rules.ts';
import type {
  OpCardDefinition,
  OpCardEffect,
  OpCardInstance,
  OpEffectCondition,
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
const OP_STARTER_STRUCTURED_EFFECTS: Record<string, OpStructuredEffectSpec[]> = {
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

/**
 * Efeitos estruturados dos 5 decks do meta OP-18 (dez/2026).
 * Custos opcionais ("you may") são pagos automaticamente quando pagáveis e
 * descartes automáticos pegam a pior carta da mão (menor Counter) — a mesa
 * não tem janela de escolha para descarte. O que não tem estrutura segura
 * fica inerte e listado em OP_INERT_EFFECTS, nunca inventado.
 */
const OP_META_STRUCTURED_EFFECTS: Record<string, OpStructuredEffectSpec[]> = {
  // ---- Buggy (Azul / Cross Guild) ----
  'OP09-042': [{
    id: 'op09-042-play-cross-guild', timing: 'activate_main',
    label: 'Virar 5 DON!! + descartar 1: jogar {Cross Guild} da mão',
    restDonCost: 5, trashHandCost: 1,
    effects: [{ type: 'play_from_hand', traitIncludes: 'Cross Guild', category: 'character', requiresTarget: true }],
  }],
  'OP09-056': [{
    id: 'op09-056-search', timing: 'on_play', label: 'Buscar Cross Guild/Baroque Works',
    effects: [{ type: 'search_top', count: 4, filter: { traitsAny: ['Cross Guild', 'Baroque Works'], excludeName: 'Mr.3(Galdino)' }, label: 'Cross Guild/Baroque Works' }],
  }],
  'OP18-047': [{
    id: 'op18-047-unblockable', timing: 'on_play', label: 'Líder ganha [Unblockable]',
    effects: [{ type: 'gain_unblockable', target: 'leader' }],
  }],
  'OP18-051': [{
    id: 'op18-051-bottom', timing: 'on_play', label: 'Virar 5 DON!!: fundo do deck em 2 Characters',
    restDonCost: 5,
    effects: [
      { type: 'bottom_deck_character', maxCost: 6, requiresTarget: true },
      { type: 'bottom_deck_character', maxCost: 5 },
    ],
  }],
  'EB05-021': [
    {
      id: 'eb05-021-play', timing: 'on_play', label: 'Comprar 2 e jogar {Cross Guild} custo ≤ 8',
      effects: [
        { type: 'draw', count: 2 },
        { type: 'play_from_hand', traitIncludes: 'Cross Guild', category: 'character', maxCost: 8, requiresTarget: true },
        { type: 'cannot_play_characters' },
      ],
    },
  ],
  'EB05-028': [{
    id: 'eb05-028-trash', timing: 'on_play', label: 'Oponente com 9+ na mão descarta 4',
    condition: { kind: 'opp_hand_at_least', count: 9 },
    effects: [{ type: 'opp_trash_hand', count: 4 }],
  }],
  'ST25-005': [{
    id: 'st25-005-on-ko', timing: 'on_ko', label: 'On K.O.: comprar 1 (Líder Buggy, mão ≤ 3)',
    condition: { kind: 'leader_name', name: 'Buggy' },
    effects: [{ type: 'draw', count: 1 }],
  }],
  'OP16-056': [{
    id: 'op16-056-trash-self', timing: 'activate_main',
    label: 'Trash nele: comprar 2 e travar ataque (custo ≤ 9)',
    trashSelfCost: true,
    effects: [
      { type: 'draw', count: 2 },
      { type: 'cannot_attack', maxCost: 9, requiresTarget: true },
    ],
  }],
  'OP09-048': [{
    id: 'op09-048-draw', timing: 'on_play', label: 'Comprar 2, descartar 1',
    effects: [{ type: 'draw_trash', draw: 2, trash: 1 }],
  }],
  'ST25-003': [{
    id: 'st25-003-play', timing: 'on_play', label: 'Comprar 2, descartar 1, jogar {Cross Guild} ≤ 4',
    effects: [
      { type: 'draw_trash', draw: 2, trash: 1 },
      { type: 'play_from_hand', traitIncludes: 'Cross Guild', category: 'character', maxCost: 4, requiresTarget: true },
    ],
  }],
  'OP09-051': [{
    id: 'op09-051-bottom', timing: 'on_play', label: 'Fundo do deck em 1 Character do oponente',
    effects: [
      { type: 'bottom_deck_character', requiresTarget: true },
      { type: 'buggy_bottom_self_if_few' },
    ],
  }],
  'OP09-057': [
    {
      id: 'op09-057-search', timing: 'on_play', label: 'Buscar Cross Guild',
      effects: [{ type: 'search_top', count: 4, filter: { traitIncludes: 'Cross Guild' }, label: 'Cross Guild' }],
    },
    {
      id: 'op09-057-trigger', timing: 'trigger', label: 'Trigger: buscar Cross Guild',
      effects: [{ type: 'search_top', count: 4, filter: { traitIncludes: 'Cross Guild' }, label: 'Cross Guild' }],
    },
  ],
  'OP09-060': [{
    id: 'op09-060-draw', timing: 'activate_main',
    label: 'Fundo do deck em 2 da mão + virar Stage: comprar 2',
    bottomHandCost: 2, restSelf: true,
    condition: { kind: 'leader_trait', trait: 'Cross Guild' },
    effects: [{ type: 'draw', count: 2 }],
  }],

  // ---- Rocks.D.Xebec (Azul / Rocks Pirates) ----
  'OP17-039': [{
    id: 'op17-039-reveal', timing: 'when_attacking',
    label: 'Descartar 1: revelar topo; se Rocks Pirates, comprar 2',
    trashHandCost: 1,
    effects: [{ type: 'reveal_top_draw_if_trait', traitIncludes: 'Rocks Pirates', draw: 2 }],
  }],
  'OP17-050': [{
    id: 'op17-050-draw', timing: 'on_play', label: 'Comprar 1 (reordenar topo: inerte)',
    effects: [{ type: 'draw', count: 1 }],
  }],
  'OP17-045': [{
    id: 'op17-045-draw', timing: 'on_play', label: 'Comprar 1',
    effects: [{ type: 'draw', count: 1 }],
  }],
  'OP17-052': [{
    id: 'op17-052-recover', timing: 'on_play', label: 'Recuperar Event azul custo 0 do Trash',
    effects: [{ type: 'add_from_trash', color: 'Blue', category: 'event', maxCost: 0 }],
  }],
  'OP17-054': [
    {
      id: 'op17-054-lock', timing: 'on_play', label: 'Character custo ≤ 6 não ataca',
      effects: [{ type: 'cannot_attack', maxCost: 6, requiresTarget: true }],
    },
    {
      id: 'op17-054-activate', timing: 'activate_main',
      label: 'Virar 3 DON!! + virar ela: 1 Character não ataca',
      restDonCost: 3, restSelf: true,
      effects: [{ type: 'cannot_attack', requiresTarget: true }],
    },
  ],
  'OP17-046': [{
    id: 'op17-046-bottom', timing: 'on_play', label: 'Fundo do deck em Character custo ≤ 5',
    effects: [{ type: 'bottom_deck_character', maxCost: 5, requiresTarget: true }],
  }],
  'OP17-042': [{
    id: 'op17-042-debuff', timing: 'on_play',
    label: 'Revelar 3 Rocks Pirates da mão: -3000 poder',
    condition: { kind: 'hand_trait_at_least', traitIncludes: 'Rocks Pirates', count: 3 },
    effects: [{ type: 'power_debuff', amount: 3000, duration: 'eot', requiresTarget: true }],
  }],
  'OP17-049': [{
    id: 'op17-049-choice', timing: 'on_play', label: 'Oponente compra 2 ou descarta 2',
    effects: [{ type: 'opp_choice_draw_or_trash' }],
  }],
  'OP17-040': [{
    id: 'op17-040-draw', timing: 'on_play', label: 'Comprar 1',
    effects: [{ type: 'draw', count: 1 }],
  }],
  'OP17-048': [{
    id: 'op17-048-debuff', timing: 'when_attacking',
    label: 'Descartar 1 Rocks Pirates: -3000 poder',
    oncePerTurn: true, trashHandCost: 1,
    effects: [{ type: 'power_debuff', amount: 3000, duration: 'eot', requiresTarget: true }],
  }],
  'OP14-049': [{
    id: 'op14-049-draw-bounce', timing: 'on_play',
    label: 'Virar 2 DON!!: comprar 2 e devolver Character custo ≤ 7',
    restDonCost: 2,
    effects: [
      { type: 'draw', count: 2 },
      { type: 'return_to_hand', maxCost: 7, requiresTarget: true },
    ],
  }],
  'OP17-118': [{
    id: 'op17-118-play', timing: 'on_play',
    label: 'Comprar 1 e jogar até 2 {Rocks Pirates} (total ≤ 9)',
    effects: [
      { type: 'draw', count: 1 },
      { type: 'play_from_hand', traitIncludes: 'Rocks Pirates', count: 2, totalCostMax: 9, differentNames: true, requiresTarget: true },
    ],
  }],
  'OP17-055': [{
    id: 'op17-055-unblockable', timing: 'on_play',
    label: 'Virar 1 DON!!: [Rocks.D.Xebec] ganha [Unblockable]',
    restDonCost: 1,
    effects: [{ type: 'gain_unblockable', name: 'Rocks.D.Xebec', requiresTarget: true }],
  }],
  'OP17-056': [{
    id: 'op17-056-bounce', timing: 'on_play',
    label: 'Virar 5 DON!!: devolver Character custo ≤ 6',
    restDonCost: 5,
    effects: [{ type: 'return_to_hand', maxCost: 6, requiresTarget: true }],
  }],

  // ---- Monkey.D.Luffy ST10 (Vermelho/Roxo) ----
  'ST10-002': [{
    id: 'st10-002-add-don', timing: 'activate_main',
    label: '+1 DON!! ativo (0 ou 8+ DON!! no campo)',
    oncePerTurn: true,
    condition: { kind: 'don_field_zero_or_at_least', count: 8 },
    effects: [{ type: 'add_don', count: 1 }],
  }],
  'EB04-002': [{
    id: 'eb04-002-search', timing: 'on_play', label: 'Buscar Egghead/Straw Hat Crew',
    effects: [{ type: 'search_top', count: 4, filter: { traitsAny: ['Egghead', 'Straw Hat Crew'], excludeName: 'Jewelry Bonney' }, label: 'Egghead/Straw Hat Crew' }],
  }],
  'EB05-033': [{
    id: 'eb05-033-ramp', timing: 'on_play',
    label: 'Comprar 3, descartar 2, +4 DON!! virados (6+ atrás)',
    condition: { kind: 'don_field_less_than_opp_by', count: 6 },
    effects: [
      { type: 'draw_trash', draw: 3, trash: 2 },
      { type: 'add_don', count: 4, rested: true },
    ],
  }],
  'ST21-003': [{
    id: 'st21-003-blocker-lock', timing: 'on_play',
    label: 'Oponente não ativa [Blocker] (Straw Hat 6000+)',
    condition: { kind: 'own_trait_power_at_least', trait: 'Straw Hat Crew', power: 6000 },
    effects: [{ type: 'blocker_lock' }],
  }],
  'ST18-001': [{
    id: 'st18-001-rest', timing: 'on_play', label: 'Virar Character custo ≤ 5 (8+ DON!!)',
    condition: { kind: 'don_field_at_least', count: 8 },
    effects: [{ type: 'rest_character', maxCost: 5, requiresTarget: true }],
  }],
  'OP17-074': [{
    id: 'op17-074-add-don', timing: 'on_play', label: '+1 DON!! virado',
    effects: [{ type: 'add_don', count: 1, rested: true }],
  }],
  'OP05-067': [{
    id: 'op05-067-add-don', timing: 'when_attacking', label: '+1 DON!! ativo (Vida ≤ 3)',
    condition: { kind: 'life_at_most', count: 3 },
    effects: [{ type: 'add_don', count: 1 }],
  }],
  'EB01-061': [
    {
      id: 'eb01-061-add-don', timing: 'on_play', label: '+1 DON!! ativo',
      effects: [{ type: 'add_don', count: 1 }],
    },
    {
      id: 'eb01-061-copy', timing: 'when_attacking', label: 'Poder vira o do Character mais forte do oponente',
      effects: [{ type: 'copy_opp_power' }],
    },
  ],
  'EB04-007': [{
    id: 'eb04-007-leader-boost', timing: 'on_play',
    label: 'Líder +2000 até o fim do próximo turno do oponente',
    effects: [{ type: 'power_boost', amount: 2000, target: 'leader', duration: 'until_opp_end' }],
  }],
  'P-107': [{
    id: 'p-107-leader-boost', timing: 'on_play',
    label: 'Líder +2000 (alguém com 10 DON!! no campo)',
    condition: { kind: 'either_don_field_equals', count: 10 },
    effects: [{ type: 'power_boost', amount: 2000, target: 'leader', duration: 'until_opp_end' }],
  }],
  'OP05-119': [
    {
      id: 'op05-119-extra-turn', timing: 'on_play',
      label: 'DON!! -10: turno extra',
      effects: [{ type: 'extra_turn_luffy' }],
    },
    {
      id: 'op05-119-add-don', timing: 'activate_main',
      label: 'Virar 1 DON!!: +1 DON!! ativo',
      oncePerTurn: true, donCost: 1,
      effects: [{ type: 'add_don', count: 1 }],
    },
  ],
  'OP15-078': [{
    id: 'op15-078-main', timing: 'on_play',
    label: 'DON!! -2: comprar 1 e virar Character ≤ 5000',
    donMinusCost: 2,
    effects: [
      { type: 'draw', count: 1 },
      { type: 'rest_character', maxPower: 5000, requiresTarget: true },
    ],
  }],
  'ST31-005': [
    {
      id: 'st31-005-search', timing: 'on_play', label: 'Buscar Straw Hat Crew',
      effects: [{ type: 'search_top', count: 5, filter: { traitIncludes: 'Straw Hat Crew' }, label: 'Straw Hat Crew' }],
    },
    {
      id: 'st31-005-give-don', timing: 'activate_main',
      label: 'Virar Stage: +1 DON!! virado num [Monkey.D.Luffy]',
      restSelf: true,
      effects: [{ type: 'give_rested_don', count: 1, name: 'Monkey.D.Luffy', requiresTarget: true }],
    },
  ],

  // ---- Franky (Verde/Roxo / Stages) ----
  'OP18-021': [{
    id: 'op18-021-play-stage', timing: 'activate_main',
    label: 'DON!! -1: jogar Stage custo ≤ 5 da mão',
    oncePerTurn: true, donMinusCost: 1,
    effects: [{ type: 'play_from_hand', category: 'stage', maxCost: 5, requiresTarget: true }],
  }],
  'EB02-017': [{
    id: 'eb02-017-search', timing: 'on_play', label: 'Buscar Straw Hat Crew',
    effects: [{ type: 'search_top', count: 5, filter: { traitIncludes: 'Straw Hat Crew', excludeName: 'Nami' }, label: 'Straw Hat Crew' }],
  }],
  'OP18-061': [{
    id: 'op18-061-search', timing: 'on_play', label: 'Buscar até 2 Stages/{Water Seven}',
    effects: [{
      type: 'search_top', count: 5, take: 2,
      filter: { alternatives: [{ category: 'stage' }, { traitIncludes: 'Water Seven' }] },
      label: 'Stage ou {Water Seven}',
    }],
  }],
  'PRB02-005': [{
    id: 'prb02-005-rest-don', timing: 'on_play',
    label: 'Oponente vira 1 DON!! na próxima Main dele',
    condition: { kind: 'opp_don_at_most', count: 7 },
    effects: [{ type: 'opp_rest_don_next_main' }],
  }],
  'OP18-027': [{
    id: 'op18-027-activate-don', timing: 'on_play',
    label: 'Desvirar 2 DON!! e travar virar (custo ≤ 6)',
    effects: [
      { type: 'set_don_active', count: 2 },
      { type: 'cannot_be_rested', maxCost: 6, requiresTarget: true },
    ],
  }],
  'EB02-035': [{
    id: 'eb02-035-draw', timing: 'on_play', label: 'Comprar 1 (DON!! ≤ oponente)',
    condition: { kind: 'don_field_at_most_opp' },
    effects: [{ type: 'draw', count: 1 }],
  }],
  'OP18-072': [{
    id: 'op18-072-debuff', timing: 'activate_main',
    label: 'K.O. num Stage próprio ≤ 5: -3000 poder',
    oncePerTurn: true, koOwnStageCost: 5,
    condition: { kind: 'source_played_this_turn' },
    effects: [{ type: 'power_debuff', amount: 3000, duration: 'eot', requiresTarget: true }],
  }],
  'OP18-034': [{
    id: 'op18-034-play', timing: 'on_play',
    label: 'Jogar {Franky Family}/{Straw Hat Crew} ≤ 5 da mão',
    effects: [
      { type: 'play_from_hand', traitsAny: ['The Franky Family', 'Straw Hat Crew'], maxCost: 5, requiresTarget: true },
    ],
  }],
  'EB02-061': [{
    id: 'eb02-061-attack', timing: 'when_attacking',
    label: 'Devolver 2 DON!! ativos: desvirar ele e Vida → mão',
    oncePerTurn: true, returnActiveDonCost: 2,
    effects: [
      { type: 'set_active', target: 'self' },
      { type: 'life_manipulate', mode: 'top_to_hand', targetPlayer: 'self' },
    ],
  }],
  'OP18-038': [
    {
      id: 'op18-038-search', timing: 'on_play', label: 'Buscar Sogeking/Straw Hat Crew',
      effects: [{ type: 'search_top', count: 5, filter: { alternatives: [{ name: 'Sogeking' }, { traitIncludes: 'Straw Hat Crew' }] }, label: 'Sogeking/Straw Hat Crew' }],
    },
    {
      id: 'op18-038-trigger', timing: 'trigger', label: 'Trigger: comprar 1',
      effects: [{ type: 'draw', count: 1 }],
    },
  ],
  'OP18-075': [
    {
      id: 'op18-075-on-play', timing: 'on_play', label: 'Comprar 1, +1 DON!! virado',
      effects: [{ type: 'draw', count: 1 }, { type: 'add_don', count: 1, rested: true }],
    },
    {
      id: 'op18-075-activate', timing: 'activate_main',
      label: 'DON!! -2 + virar Stage: desvirar {Straw Hat Crew} ≤ 7000',
      donMinusCost: 2, restSelf: true,
      effects: [{ type: 'set_active', target: 'own_character', maxPower: 7000, traitIncludes: 'Straw Hat Crew', requiresTarget: true }],
    },
  ],
  'OP18-076': [{
    id: 'op18-076-on-play', timing: 'on_play', label: 'Comprar 1, +1 DON!! virado',
    effects: [{ type: 'draw', count: 1 }, { type: 'add_don', count: 1, rested: true }],
  }],
  'OP18-077': [
    {
      id: 'op18-077-on-play', timing: 'on_play', label: 'Comprar 1, +1 DON!! virado',
      effects: [{ type: 'draw', count: 1 }, { type: 'add_don', count: 1, rested: true }],
    },
    {
      id: 'op18-077-activate', timing: 'activate_main',
      label: 'Virar Stage: {Straw Hat Crew} ganha [Rush: Character]',
      restSelf: true,
      effects: [{ type: 'gain_rush_character', traitIncludes: 'Straw Hat Crew', requiresTarget: true }],
    },
  ],
  'OP18-078': [
    {
      id: 'op18-078-on-play', timing: 'on_play', label: 'Comprar 1, +1 DON!! virado',
      effects: [{ type: 'draw', count: 1 }, { type: 'add_don', count: 1, rested: true }],
    },
    {
      id: 'op18-078-activate', timing: 'activate_main',
      label: 'Virar Stage: 1 DON!! virado em até 4 cartas suas',
      restSelf: true,
      effects: [{ type: 'give_rested_don_each', maxTargets: 4 }],
    },
  ],

  // ---- Enel (Roxo / DON!! deck de 6) ----
  'OP15-058': [{
    id: 'op15-058-don', timing: 'activate_main',
    label: '+1 DON!! ativo, até 4 virados e anexar até 4 num Character',
    oncePerTurn: true,
    condition: { kind: 'second_turn_or_later' },
    effects: [{ type: 'enel_leader_don' }],
  }],
  'OP12-071': [{
    id: 'op12-071-search', timing: 'on_play', label: 'Buscar [Sanji] ou Event',
    effects: [{ type: 'search_top', count: 4, filter: { alternatives: [{ name: 'Sanji' }, { category: 'event' }] }, label: '[Sanji] ou Event' }],
  }],
  'OP15-061': [
    {
      id: 'op15-061-draw', timing: 'on_play', label: 'DON!! -1: comprar 1',
      donMinusCost: 1,
      effects: [{ type: 'draw', count: 1 }],
    },
    {
      id: 'op15-061-debuff', timing: 'when_attacking', label: '-1000 poder (≤ 6 DON!!)',
      condition: { kind: 'don_field_at_most', count: 6 },
      effects: [{ type: 'power_debuff', amount: 1000, duration: 'eot', requiresTarget: true }],
    },
  ],
  'OP15-066': [{
    id: 'op15-066-draw', timing: 'on_play', label: 'DON!! -1: comprar 1',
    donMinusCost: 1,
    effects: [{ type: 'draw', count: 1 }],
  }],
  'OP15-067': [{
    id: 'op15-067-draw', timing: 'on_play', label: 'DON!! -1: comprar 1',
    donMinusCost: 1,
    effects: [{ type: 'draw', count: 1 }],
  }],
  'OP09-072': [{
    id: 'op09-072-draw', timing: 'on_play', label: 'DON!! -2 + descartar 1: comprar 2',
    donMinusCost: 2, trashHandCost: 1,
    effects: [{ type: 'draw', count: 2 }],
  }],
  'ST10-010': [{
    id: 'st10-010-trash', timing: 'on_play',
    label: 'DON!! -1: oponente com 7+ na mão descarta 2',
    donMinusCost: 1,
    condition: { kind: 'opp_hand_at_least', count: 7 },
    effects: [{ type: 'opp_trash_hand', count: 2 }],
  }],
  'OP10-067': [{
    id: 'op10-067-recover', timing: 'on_play',
    label: 'DON!! -1: recuperar Event roxo ≤ 5 e desvirar 1 DON!!',
    donMinusCost: 1,
    effects: [
      { type: 'add_from_trash', color: 'Purple', category: 'event', maxCost: 5 },
      { type: 'set_don_active', count: 1 },
    ],
  }],
  'OP15-118': [{
    id: 'op15-118-search', timing: 'on_play',
    label: 'DON!! -1: olhar 5, pegar 1, descartar 1',
    donMinusCost: 1,
    effects: [
      { type: 'trash_from_hand', count: 1 },
      { type: 'search_top', count: 5, label: 'qualquer carta' },
    ],
  }],
  'OP15-074': [{
    id: 'op15-074-main', timing: 'on_play',
    label: 'DON!! -1: comprar 1 e +2 custo num Character seu',
    donMinusCost: 1,
    condition: { kind: 'leader_name', name: 'Enel' },
    effects: [
      { type: 'draw', count: 1 },
      { type: 'cost_mod', amount: 2, requiresTarget: true },
    ],
  }],
  'OP15-075': [{
    id: 'op15-075-main', timing: 'on_play',
    label: 'DON!! -1: +1000 poder e K.O. ≤ 3000',
    donMinusCost: 1,
    condition: { kind: 'leader_name', name: 'Enel' },
    effects: [
      { type: 'power_boost', amount: 1000, target: 'own_character_or_leader', duration: 'eot', requiresTarget: true },
      { type: 'ko_character', maxPower: 3000 },
    ],
  }],
  'OP15-076': [{
    id: 'op15-076-main', timing: 'on_play',
    label: 'DON!! -1: comprar 1 e -1000 poder',
    donMinusCost: 1,
    condition: { kind: 'leader_name', name: 'Enel' },
    effects: [
      { type: 'draw', count: 1 },
      { type: 'power_debuff', amount: 1000, duration: 'eot', requiresTarget: true },
    ],
  }],
  'OP15-077': [{
    id: 'op15-077-main', timing: 'on_play',
    label: 'DON!! -1: comprar 1 e congelar Character virado ≤ 6000',
    donMinusCost: 1,
    effects: [
      { type: 'draw', count: 1 },
      { type: 'freeze_refresh', maxPower: 6000, requiresTarget: true },
    ],
  }],
  'OP05-077': [
    {
      id: 'op05-077-main', timing: 'on_play', label: 'DON!! -1: -5000 poder',
      donMinusCost: 1,
      effects: [{ type: 'power_debuff', amount: 5000, duration: 'eot', requiresTarget: true }],
    },
    {
      id: 'op05-077-trigger', timing: 'trigger', label: 'Trigger: +1 DON!! ativo',
      effects: [{ type: 'add_don', count: 1 }],
    },
  ],
};

export const OP_STRUCTURED_EFFECTS: Record<string, OpStructuredEffectSpec[]> = {
  ...OP_STARTER_STRUCTURED_EFFECTS,
  ...OP_META_STRUCTURED_EFFECTS,
};

/**
 * Efeitos dos decks do meta sem estrutura segura: ficam inertes (a carta
 * joga pelo corpo/custo/Counter/keyword) e documentados aqui, no padrão
 * GUNDAM_INERT_EFFECTS. Nunca inventar comportamento.
 */
export const OP_INERT_EFFECTS: { code: string; name: string; reason: string }[] = [
  { code: 'EB05-021', name: 'Alvida', reason: '[When Attacking] negar efeito de Character do oponente: sem janela de negação no motor.' },
  { code: 'ST25-002', name: 'Cabaji', reason: 'Parcial: [Blocker]/+5000/+1 custo dinâmicos implementados; nada inerte além disso.' },
  { code: 'OP16-058', name: 'The Prisoners Are Rioting!!', reason: '[Main] poder base 7000 dos [Prisoner of Impel Down]: nenhum Character do deck tem esse tipo; [Counter] +4000 em [Buggy] implementado.' },
  { code: 'OP08-051', name: 'Buckin', reason: '+2000 num [Edward Weevil]: carta não está no deck.' },
  { code: 'OP17-050', name: 'Streusen', reason: 'Olhar/reordenar 2 do topo inerte; comprar 1 implementado.' },
  { code: 'OP17-045', name: 'Kyo', reason: 'Substituição de remoção (descartar 2) inerte; comprar 1 implementado.' },
  { code: 'ST25-003', name: 'Crocodile & Mihawk', reason: 'Substituição de remoção (descartar 1) inerte; resto implementado.' },
  { code: 'OP17-049', name: 'Charlotte Linlin', reason: '[On Your Opponent\'s Attack] +1000 descartando 1: sem janela de reação do defensor fora de Blocker/Counter.' },
  { code: 'OP17-040', name: 'Edward.Newgate', reason: '+3000 ao Líder atacar/ser atacado descartando 1: sem janela de reação; comprar 1 implementado.' },
  { code: 'OP17-048', name: 'Shiki', reason: 'Parcial: [Rush: Character] e -3000 ao atacar implementados; a variante [On Your Opponent\'s Attack] é inerte.' },
  { code: 'OP14-049', name: 'Jinbe', reason: '[Rush] ao descartar da mão por efeito: inerte; On Play implementado.' },
  { code: 'EB04-007', name: 'Roronoa Zoro', reason: '[Activate: Main] ganhar [Rush: Character] se oponente tem 8000+: inerte; +2000 ao Líder implementado.' },
  { code: 'OP18-027', name: 'Zoro & Sogeking', reason: 'Passiva do Líder [Monkey.D.Luffy] 7000: Líder do deck é o Franky; On Play implementado.' },
  { code: 'EB02-035', name: 'Sanji & Pudding', reason: 'Comprar ao devolver 2+ DON!! ao DON!! deck: sem gatilho de devolução no motor; On Play implementado.' },
  { code: 'OP18-034', name: 'Franky', reason: 'Parcial: jogar da mão implementado; virar Character custo ≤ 6 se tiver Stage custo 5+ fica inerte (segunda cláusula condicional).' },
  { code: 'OP18-076', name: 'Shark Submerge 3', reason: '[On Your Opponent\'s Attack] +1000 na equipe: sem janela de reação; On Play implementado.' },
  { code: 'OP15-066', name: 'Satori', reason: '[When Attacking] olhar/reordenar 2 do topo: inerte; DON!! -1 comprar implementado.' },
];

export interface OpEffectContext {
  now: number;
  sourceCardId?: string;
  targetInstanceId?: string;
  battleTargetId?: string;
  drawCards: (state: OpGameState, playerId: string, count: number, now: number) => number;
  koCharacter: (state: OpGameState, card: OpCardInstance, now: number) => void;
  /** Joga carta da mão sem pagar custo (efeitos "play ... from your hand"). */
  playCardFromHand: (state: OpGameState, playerId: string, card: OpCardInstance, now: number) => boolean;
  sendToTrash: (state: OpGameState, card: OpCardInstance) => void;
  bottomDeckCard: (state: OpGameState, card: OpCardInstance) => void;
  pushLog: (
    state: OpGameState,
    text: string,
    kind: OpGameLogEntry['kind'],
    now: number,
    actorId?: string,
    emitToast?: boolean,
  ) => void;
}

/** Avalia a condição estruturada de um efeito (decks do meta). */
export function opConditionMet(
  state: OpGameState | SanitizedOpState,
  actorId: string,
  condition: OpEffectCondition | undefined,
  sourceCardId?: string,
): boolean {
  if (!condition) return true;
  const actor = state.players[actorId];
  if (!actor) return false;
  const oppId = getOpponentId(state, actorId);
  const opp = oppId ? state.players[oppId] : null;
  const myDon = getOpDonOnField(state, actorId);
  const oppDon = oppId ? getOpDonOnField(state, oppId) : 0;
  const leaderDef = state.definitions[actor.leaderCode];
  switch (condition.kind) {
    case 'don_field_at_most': return myDon <= condition.count;
    case 'don_field_at_least': return myDon >= condition.count;
    case 'don_field_zero_or_at_least': return myDon === 0 || myDon >= condition.count;
    case 'either_don_field_equals': return myDon === condition.count || oppDon === condition.count;
    case 'don_field_less_than_opp_by': return oppDon - myDon >= condition.count;
    case 'don_field_at_most_opp': return myDon <= oppDon;
    case 'second_turn_or_later': return (actor.turnsTaken ?? 0) >= 2;
    case 'leader_name': return leaderDef?.name === condition.name;
    case 'leader_trait':
      return Boolean(leaderDef?.traits.some((t) => t.toLowerCase() === condition.trait.toLowerCase()));
    case 'leader_multicolor': return (leaderDef?.colors.length ?? 0) >= 2;
    case 'life_at_most': {
      const life = 'lifeCount' in actor ? actor.lifeCount : actor.zones.life.length;
      return life <= condition.count;
    }
    case 'hand_at_most': {
      const hand = 'handCount' in actor ? actor.handCount : actor.zones.hand.length;
      return hand <= condition.count;
    }
    case 'opp_hand_at_least': {
      if (!opp) return false;
      const hand = 'handCount' in opp ? opp.handCount : opp.zones.hand.length;
      return hand >= condition.count;
    }
    case 'hand_trait_at_least': {
      // Mão do oponente é oculta no estado sanitizado; condição é da própria mão.
      const handIds = 'zones' in actor ? actor.zones.hand : [];
      const count = handIds.filter((cid) => {
        const d = state.definitions[state.cards[cid]?.code ?? ''];
        return d?.traits.some((t) => t.toLowerCase().includes(condition.traitIncludes.toLowerCase()));
      }).length;
      return count >= condition.count;
    }
    case 'own_trait_power_at_least':
      return actor.zones.characters.some((cid) => {
        const c = state.cards[cid];
        const d = c ? state.definitions[c.code] : undefined;
        return Boolean(
          c && d &&
          d.traits.some((t) => t.toLowerCase() === condition.trait.toLowerCase()) &&
          getEffectivePower(state, c, d) >= condition.power,
        );
      });
    case 'own_stage_cost_at_least':
      return actor.zones.stage.some((cid) => {
        const d = state.definitions[state.cards[cid]?.code ?? ''];
        return Boolean(d && d.cost >= condition.cost);
      });
    case 'source_played_this_turn': {
      const src = sourceCardId ? state.cards[sourceCardId] : undefined;
      return Boolean(src && src.playedOnTurn >= state.turnNumber);
    }
    case 'opp_don_at_most': return oppDon <= condition.count;
    case 'opp_don_at_least': return oppDon >= condition.count;
  }
}

/** Custos estruturados pagáveis agora? (DON!! -X, virar DON!!, descartar etc.) */
export function canPayOpSpecCosts(
  state: OpGameState | SanitizedOpState,
  actorId: string,
  ability: OpStructuredEffectSpec,
  sourceCardId?: string,
): boolean {
  const actor = state.players[actorId];
  if (!actor) return false;
  if (ability.donMinusCost && getOpDonOnField(state, actorId) < ability.donMinusCost) return false;
  if (ability.restDonCost && actor.activeDon < ability.restDonCost) return false;
  if (ability.returnActiveDonCost && actor.activeDon < ability.returnActiveDonCost) return false;
  const handCount = 'handCount' in actor ? actor.handCount : actor.zones.hand.length;
  if (ability.trashHandCost && handCount < ability.trashHandCost) return false;
  if (ability.bottomHandCost && handCount < ability.bottomHandCost) return false;
  if (ability.koOwnStageCost !== undefined) {
    const ok = actor.zones.stage.some((cid) => {
      const d = state.definitions[state.cards[cid]?.code ?? ''];
      return Boolean(d && d.cost <= ability.koOwnStageCost!);
    });
    if (!ok) return false;
  }
  if (ability.trashSelfCost && sourceCardId && !state.cards[sourceCardId]) return false;
  return true;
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
  if (!opConditionMet(state, playerId, ability.condition, card.instanceId)) {
    return { ok: false, reason: 'Condição do efeito não atendida.' };
  }
  if (!canPayOpSpecCosts(state, playerId, ability, card.instanceId)) {
    return { ok: false, reason: 'Custo do efeito não pagável agora.' };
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
        return Boolean(
          d && getEffectivePower(state, c, d) <= effect.maxPower &&
          !isProtectedFromOpponentEffects(state, c, d),
        );
      });
    }
    case 'ko_by_cost': {
      if (!opp) return [];
      return toCards(opp.zones.characters).filter((c) => {
        const d = state.definitions[c.code];
        return Boolean(
          d && getEffectiveCost(state, c, d) <= effect.maxCost &&
          !isProtectedFromOpponentEffects(state, c, d),
        );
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
        if (!d || isProtectedFromOpponentEffects(state, c, d)) return false;
        if (effect.maxPower !== undefined && getEffectivePower(state, c, d) > effect.maxPower) return false;
        if (effect.maxCost !== undefined && getEffectiveCost(state, c, d) > effect.maxCost) return false;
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
        if (
          c.cannotBeRestedUntilTurn !== undefined &&
          c.cannotBeRestedUntilTurn >= state.turnNumber
        ) return false;
        const maxCost = 'maxCost' in effect ? effect.maxCost : undefined;
        const maxPower = 'maxPower' in effect ? effect.maxPower : undefined;
        if (maxCost !== undefined && getEffectiveCost(state, c, d) > maxCost) return false;
        if (maxPower !== undefined && getEffectivePower(state, c, d) > maxPower) return false;
        return true;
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
        if (effect.maxCost !== undefined && d.cost > effect.maxCost) return false;
        if (effect.maxPower !== undefined && getEffectivePower(state, c, d) > effect.maxPower) return false;
        if (
          effect.traitIncludes &&
          !d.traits.some((t) => t.toLowerCase().includes(effect.traitIncludes!.toLowerCase()))
        ) return false;
        return true;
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
      const pool = effect.target === 'leader'
        ? toCards(actor.zones.leader)
        : toCards([...actor.zones.leader, ...actor.zones.characters]);
      return effect.name
        ? pool.filter((c) => state.definitions[c.code]?.name === effect.name)
        : pool;
    }
    case 'bottom_deck_character':
    case 'return_to_hand': {
      if (!opp) return [];
      return toCards(opp.zones.characters).filter((c) => {
        const d = state.definitions[c.code];
        return Boolean(
          d && !isProtectedFromOpponentEffects(state, c, d) &&
          (effect.maxCost === undefined || getEffectiveCost(state, c, d) <= effect.maxCost),
        );
      });
    }
    case 'cannot_attack':
    case 'cannot_be_rested': {
      if (!opp) return [];
      return toCards(opp.zones.characters).filter((c) => {
        const d = state.definitions[c.code];
        return Boolean(
          d && (effect.maxCost === undefined || getEffectiveCost(state, c, d) <= effect.maxCost),
        );
      });
    }
    case 'freeze_refresh': {
      if (!opp) return [];
      return toCards(opp.zones.characters).filter((c) => {
        const d = state.definitions[c.code];
        return Boolean(
          d && c.rested &&
          (effect.maxPower === undefined || getEffectivePower(state, c, d) <= effect.maxPower),
        );
      });
    }
    case 'gain_unblockable': {
      const pool = effect.target === 'leader'
        ? toCards(actor.zones.leader)
        : toCards([...actor.zones.leader, ...actor.zones.characters]);
      return effect.name
        ? pool.filter((c) => state.definitions[c.code]?.name === effect.name)
        : pool;
    }
    case 'gain_rush_character': {
      return toCards(actor.zones.characters).filter((c) => {
        const d = state.definitions[c.code];
        if (!d) return false;
        if (
          effect.traitIncludes &&
          !d.traits.some((t) => t.toLowerCase().includes(effect.traitIncludes!.toLowerCase()))
        ) return false;
        if (effect.maxPower !== undefined && getEffectivePower(state, c, d) > effect.maxPower) return false;
        return true;
      });
    }
    case 'cost_mod':
      return toCards(actor.zones.characters);
    case 'play_from_hand': {
      return toCards(actor.zones.hand).filter((c) => {
        if (sourceCardId && c.instanceId === sourceCardId) return false;
        const d = state.definitions[c.code];
        if (!d || d.category === 'leader') return false;
        if (effect.category && d.category !== effect.category) return false;
        if (!effect.category && d.category !== 'character' && d.category !== 'stage') return false;
        if (effect.maxCost !== undefined && d.cost > effect.maxCost) return false;
        if (
          effect.traitIncludes &&
          !d.traits.some((t) => t.toLowerCase().includes(effect.traitIncludes!.toLowerCase()))
        ) return false;
        if (
          effect.traitsAny &&
          !effect.traitsAny.some((want) =>
            d.traits.some((t) => t.toLowerCase().includes(want.toLowerCase())),
          )
        ) return false;
        return true;
      });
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
      else if (eff.type === 'play_from_hand') label = 'Escolha a carta da mão para jogar de graça';
      else if (eff.type === 'bottom_deck_character') label = 'Escolha Character oponente (fundo do deck)';
      else if (eff.type === 'return_to_hand') label = 'Escolha Character oponente (volta à mão)';
      else if (eff.type === 'cannot_attack') label = 'Escolha Character oponente que não atacará';
      else if (eff.type === 'freeze_refresh') label = 'Escolha Character virado que não desvirará';
      else if (eff.type === 'cannot_be_rested') label = 'Escolha Character oponente que não poderá ser virado';
      else if (eff.type === 'gain_unblockable') label = 'Escolha quem ganha [Unblockable]';
      else if (eff.type === 'gain_rush_character') label = 'Escolha Character que ganha [Rush: Character]';
      else if (eff.type === 'cost_mod') label = 'Escolha seu Character (+custo)';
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
    effect.type === 'rest_opponent_character' ||
    effect.type === 'bottom_deck_character' ||
    effect.type === 'return_to_hand' ||
    effect.type === 'cannot_attack' ||
    effect.type === 'freeze_refresh' ||
    effect.type === 'cannot_be_rested' ||
    effect.type === 'play_from_hand'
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
  player.donDeckCount = Math.min(player.donDeckSize ?? 10, player.donDeckCount + returned);
  return returned;
}

function matchesSearchFilter(
  def: OpCardDefinition,
  filter?: Extract<OpCardEffect, { type: 'search_top' }>['filter'],
): boolean {
  if (!filter) return true;
  if (filter.excludeSelfCode && def.code === filter.excludeSelfCode) return false;
  if (filter.alternatives && filter.alternatives.length > 0) {
    const hit = filter.alternatives.some((alt) => {
      if (alt.category && def.category !== alt.category) return false;
      if (alt.name && def.name !== alt.name) return false;
      if (
        alt.traitIncludes &&
        !def.traits.some((t) => t.toLowerCase().includes(alt.traitIncludes!.toLowerCase()))
      ) return false;
      return true;
    });
    if (!hit) return false;
  }
  if (filter.category && def.category !== filter.category) return false;
  if (filter.categoriesAny && !filter.categoriesAny.includes(def.category)) return false;
  if (filter.color && !def.colors.includes(filter.color)) return false;
  if (filter.nameIn && !filter.nameIn.includes(def.name)) return false;
  if (filter.excludeName && def.name === filter.excludeName) return false;
  if (
    filter.trait &&
    !def.traits.some((t) => t.toLowerCase() === filter.trait!.toLowerCase())
  ) {
    return false;
  }
  if (
    filter.traitIncludes &&
    !def.traits.some((t) => t.toLowerCase().includes(filter.traitIncludes!.toLowerCase()))
  ) {
    return false;
  }
  if (
    filter.traitsAny &&
    !filter.traitsAny.some((want) =>
      def.traits.some((t) => t.toLowerCase().includes(want.toLowerCase())),
    )
  ) {
    return false;
  }
  return true;
}


/** Pior carta da mão para descarte automático (menor Counter, depois menor custo). */
function worstHandCard(
  state: OpGameState,
  playerId: string,
  excludeId?: string,
): OpCardInstance | undefined {
  const player = state.players[playerId];
  if (!player) return undefined;
  return player.zones.hand
    .filter((cid) => cid !== excludeId)
    .map((cid) => state.cards[cid])
    .filter((c): c is OpCardInstance => Boolean(c))
    .sort((a, b) => {
      const da = state.definitions[a.code];
      const db = state.definitions[b.code];
      const score = (d: typeof da) => (d?.counter ?? 0) + (d?.cost ?? 0) * 400;
      return score(da) - score(db);
    })[0];
}

export function trashWorstFromHand(
  state: OpGameState,
  playerId: string,
  count: number,
  ctx: OpEffectContext,
  sourceName: string,
): number {
  let trashed = 0;
  for (let i = 0; i < count; i++) {
    const card = worstHandCard(state, playerId, ctx.sourceCardId);
    if (!card) break;
    ctx.sendToTrash(state, card);
    trashed += 1;
    ctx.pushLog(
      state,
      `${state.players[playerId]?.name ?? 'Jogador'} descartou ${state.definitions[card.code]?.name ?? 'carta'} (${sourceName}).`,
      'action', ctx.now, playerId,
    );
  }
  return trashed;
}

export function bottomWorstFromHand(
  state: OpGameState,
  playerId: string,
  count: number,
  ctx: OpEffectContext,
  sourceName: string,
): number {
  let moved = 0;
  for (let i = 0; i < count; i++) {
    const card = worstHandCard(state, playerId, ctx.sourceCardId);
    if (!card) break;
    ctx.bottomDeckCard(state, card);
    moved += 1;
  }
  if (moved > 0) {
    ctx.pushLog(
      state,
      `${state.players[playerId]?.name ?? 'Jogador'} colocou ${moved} carta(s) da mão no fundo do deck (${sourceName}).`,
      'action', ctx.now, playerId,
    );
  }
  return moved;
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
          if (eff.type === 'power_boost' && eff.duration === 'until_opp_end') {
            c.longPowerMod = (c.longPowerMod ?? 0) + eff.amount;
            c.longPowerModExpiryTurn = state.turnNumber + 2;
          } else if (eff.duration === 'battle') c.battlePowerMod += eff.amount;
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
          picksRemaining: Math.max(1, eff.take ?? 1),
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

      case 'draw_if_don_at_most': {
        if (getOpDonOnField(state, actorId) <= eff.maxDon) {
          const n = ctx.drawCards(state, actorId, eff.count, ctx.now);
          ctx.pushLog(state, `${actor.name} comprou ${n} carta(s) (${sourceName}).`, 'action', ctx.now, actorId);
        }
        break;
      }

      case 'draw_trash': {
        const n = ctx.drawCards(state, actorId, eff.draw, ctx.now);
        ctx.pushLog(state, `${actor.name} comprou ${n} carta(s) (${sourceName}).`, 'action', ctx.now, actorId);
        trashWorstFromHand(state, actorId, eff.trash, ctx, sourceName);
        break;
      }

      case 'trash_from_hand': {
        trashWorstFromHand(state, actorId, eff.count, ctx, sourceName);
        break;
      }

      case 'opp_trash_hand': {
        const oppId = getOpponentId(state, actorId);
        if (oppId) trashWorstFromHand(state, oppId, eff.count, ctx, sourceName);
        break;
      }

      case 'play_from_hand': {
        const want = Math.max(1, eff.count ?? 1);
        let budget = eff.totalCostMax ?? Number.POSITIVE_INFINITY;
        const playedNames = new Set<string>();
        for (let i = 0; i < want; i++) {
          const legal = getLegalTargetsForEffect(state, actorId, eff, ctx.sourceCardId).filter((c) => {
            const d = state.definitions[c.code];
            if (!d || d.cost > budget) return false;
            if (eff.differentNames && playedNames.has(d.name)) return false;
            return true;
          });
          if (legal.length === 0) break;
          const chosen =
            (i === 0 && ctx.targetInstanceId
              ? legal.find((c) => c.instanceId === ctx.targetInstanceId)
              : undefined) ??
            [...legal].sort((a, b) => {
              const da = state.definitions[a.code];
              const db = state.definitions[b.code];
              return (db?.cost ?? 0) - (da?.cost ?? 0) || (db?.power ?? 0) - (da?.power ?? 0);
            })[0];
          const chosenDef = state.definitions[chosen.code];
          if (!ctx.playCardFromHand(state, actorId, chosen, ctx.now)) break;
          budget -= chosenDef?.cost ?? 0;
          if (chosenDef) playedNames.add(chosenDef.name);
          ctx.pushLog(
            state,
            `${actor.name} jogou ${chosenDef?.name ?? 'carta'} da mão sem pagar custo (${sourceName}).`,
            'action', ctx.now, actorId, true,
          );
        }
        break;
      }

      case 'bottom_deck_character':
      case 'return_to_hand': {
        const count = eff.type === 'bottom_deck_character' ? Math.max(1, eff.count ?? 1) : 1;
        for (let i = 0; i < count; i++) {
          const legal = getLegalTargetsForEffect(state, actorId, eff, ctx.sourceCardId);
          const chosen =
            (i === 0 && ctx.targetInstanceId
              ? legal.find((c) => c.instanceId === ctx.targetInstanceId)
              : undefined) ??
            chooseBestTargetForEffect(state, actorId, eff, ctx.sourceCardId);
          if (!chosen) break;
          const name = state.definitions[chosen.code]?.name ?? 'Character';
          if (eff.type === 'bottom_deck_character') {
            ctx.bottomDeckCard(state, chosen);
            ctx.pushLog(state, `${sourceName} colocou ${name} no fundo do deck do dono!`, 'combat', ctx.now, actorId, true);
          } else {
            const owner = state.players[chosen.ownerId];
            ctx.sendToTrash(state, chosen); // limpa DON!! anexado/zonas
            if (owner) {
              owner.zones.trash = owner.zones.trash.filter((id) => id !== chosen.instanceId);
              chosen.zone = 'hand';
              owner.zones.hand.push(chosen.instanceId);
            }
            ctx.pushLog(state, `${sourceName} devolveu ${name} à mão do dono!`, 'combat', ctx.now, actorId, true);
          }
        }
        break;
      }

      case 'add_don': {
        const add = Math.min(eff.count, actor.donDeckCount);
        if (add > 0) {
          actor.donDeckCount -= add;
          if (eff.rested) actor.restedDon += add;
          else actor.activeDon += add;
          ctx.pushLog(
            state,
            `${actor.name} adicionou ${add} DON!! ${eff.rested ? 'virado(s)' : 'ativo(s)'} do DON!! deck (${sourceName}).`,
            'action', ctx.now, actorId,
          );
        }
        break;
      }

      case 'set_don_active': {
        const n = Math.min(eff.count, actor.restedDon);
        actor.restedDon -= n;
        actor.activeDon += n;
        if (n > 0) {
          ctx.pushLog(state, `${sourceName}: ${n} DON!! de ${actor.name} desvirado(s).`, 'action', ctx.now, actorId);
        }
        break;
      }

      case 'cannot_attack':
      case 'cannot_be_rested':
      case 'freeze_refresh': {
        const legal = getLegalTargetsForEffect(state, actorId, eff, ctx.sourceCardId);
        const chosen =
          (ctx.targetInstanceId ? legal.find((c) => c.instanceId === ctx.targetInstanceId) : undefined) ??
          chooseBestTargetForEffect(state, actorId, eff, ctx.sourceCardId);
        if (chosen) {
          const name = state.definitions[chosen.code]?.name ?? 'Character';
          if (eff.type === 'cannot_attack') {
            chosen.cannotAttackOnTurn = state.turnNumber + 1;
            ctx.pushLog(state, `${sourceName}: ${name} não pode atacar no próximo turno do dono.`, 'action', ctx.now, actorId, true);
          } else if (eff.type === 'cannot_be_rested') {
            chosen.cannotBeRestedUntilTurn = state.turnNumber + 1;
            ctx.pushLog(state, `${sourceName}: ${name} não pode ser virado até o fim do próximo turno do dono.`, 'action', ctx.now, actorId, true);
          } else {
            chosen.skipNextRefresh = true;
            ctx.pushLog(state, `${sourceName}: ${name} não desvira no próximo Refresh do dono.`, 'action', ctx.now, actorId, true);
          }
        }
        break;
      }

      case 'gain_unblockable':
      case 'gain_rush_character':
      case 'cost_mod': {
        const legal = getLegalTargetsForEffect(state, actorId, eff, ctx.sourceCardId);
        const chosen =
          (ctx.targetInstanceId ? legal.find((c) => c.instanceId === ctx.targetInstanceId) : undefined) ??
          chooseBestTargetForEffect(state, actorId, eff, ctx.sourceCardId);
        if (chosen) {
          const name = state.definitions[chosen.code]?.name ?? 'carta';
          if (eff.type === 'gain_unblockable') {
            chosen.unblockableUntilTurn = state.turnNumber;
            ctx.pushLog(state, `${sourceName}: ${name} ganhou [Unblockable] neste turno.`, 'action', ctx.now, actorId, true);
          } else if (eff.type === 'gain_rush_character') {
            chosen.rushCharacterUntilTurn = state.turnNumber;
            ctx.pushLog(state, `${sourceName}: ${name} ganhou [Rush: Character] neste turno.`, 'action', ctx.now, actorId, true);
          } else {
            chosen.costMod = (chosen.costMod ?? 0) + eff.amount;
            chosen.costModExpiryTurn = state.turnNumber + 2;
            ctx.pushLog(state, `${sourceName}: ${name} ganhou +${eff.amount} de custo.`, 'action', ctx.now, actorId);
          }
        }
        break;
      }

      case 'add_from_trash': {
        const candidates = actor.zones.trash
          .map((cid) => state.cards[cid])
          .filter((c): c is OpCardInstance => Boolean(c))
          .filter((c) => {
            const d = state.definitions[c.code];
            if (!d) return false;
            if (eff.color && !d.colors.includes(eff.color)) return false;
            if (eff.category && d.category !== eff.category) return false;
            if (eff.maxCost !== undefined && d.cost > eff.maxCost) return false;
            return true;
          })
          .sort((a, b) => (state.definitions[b.code]?.cost ?? 0) - (state.definitions[a.code]?.cost ?? 0));
        const chosen = candidates[0];
        if (chosen) {
          actor.zones.trash = actor.zones.trash.filter((id) => id !== chosen.instanceId);
          chosen.zone = 'hand';
          actor.zones.hand.push(chosen.instanceId);
          ctx.pushLog(
            state,
            `${actor.name} recuperou ${state.definitions[chosen.code]?.name ?? 'carta'} do Trash (${sourceName}).`,
            'action', ctx.now, actorId,
          );
        }
        break;
      }

      case 'give_rested_don_each': {
        const targets = [...actor.zones.leader, ...actor.zones.characters]
          .map((cid) => state.cards[cid])
          .filter((c): c is OpCardInstance => Boolean(c))
          .sort((a, b) => (state.definitions[b.code]?.power ?? 0) - (state.definitions[a.code]?.power ?? 0))
          .slice(0, eff.maxTargets);
        let given = 0;
        for (const t of targets) {
          if (actor.restedDon <= 0) break;
          actor.restedDon -= 1;
          t.attachedDon += 1;
          given += 1;
        }
        if (given > 0) {
          ctx.pushLog(state, `${sourceName}: ${given} carta(s) de ${actor.name} receberam 1 DON!! virado cada.`, 'action', ctx.now, actorId);
        }
        break;
      }

      case 'reveal_top_draw_if_trait': {
        const topId = actor.zones.deck[actor.zones.deck.length - 1];
        const topDef = topId ? state.definitions[state.cards[topId]?.code ?? ''] : undefined;
        const hit = Boolean(
          topDef?.traits.some((t) => t.toLowerCase().includes(eff.traitIncludes.toLowerCase())),
        );
        ctx.pushLog(
          state,
          `${actor.name} revelou ${topDef?.name ?? 'nada'} do topo (${sourceName})${hit ? ` — comprou ${eff.draw}!` : '.'}`,
          'action', ctx.now, actorId,
        );
        if (hit) ctx.drawCards(state, actorId, eff.draw, ctx.now);
        break;
      }

      case 'opp_choice_draw_or_trash': {
        const oppId = getOpponentId(state, actorId);
        const opp = oppId ? state.players[oppId] : null;
        if (opp && oppId) {
          // Heurística: mão pequena compra; mão cheia descarta.
          if (opp.zones.hand.length <= 4) {
            ctx.drawCards(state, oppId, 2, ctx.now);
            ctx.pushLog(state, `${opp.name} escolheu comprar 2 (${sourceName}).`, 'action', ctx.now, actorId);
          } else {
            trashWorstFromHand(state, oppId, 2, ctx, sourceName);
            ctx.pushLog(state, `${opp.name} escolheu descartar 2 (${sourceName}).`, 'action', ctx.now, actorId);
          }
        }
        break;
      }

      case 'copy_opp_power': {
        const source = ctx.sourceCardId ? state.cards[ctx.sourceCardId] : undefined;
        const oppId = getOpponentId(state, actorId);
        const opp = oppId ? state.players[oppId] : null;
        if (source && opp) {
          const best = opp.zones.characters
            .map((cid) => state.cards[cid])
            .filter((c): c is OpCardInstance => Boolean(c))
            .map((c) => {
              const d = state.definitions[c.code];
              return d ? getEffectivePower(state, c, d) : 0;
            })
            .reduce((a, b) => Math.max(a, b), 0);
          const sourceDef = state.definitions[source.code];
          if (sourceDef && best > 0) {
            source.tempPowerMod += best - getEffectivePower(state, source, sourceDef);
            ctx.pushLog(state, `${sourceName}: poder base virou ${best} neste turno.`, 'action', ctx.now, actorId);
          }
        }
        break;
      }

      case 'extra_turn_luffy': {
        if (getOpDonOnField(state, actorId) < 10) break;
        deductDonMinus(state, actorId, 10);
        for (const cid of [...actor.zones.characters]) {
          if (cid === ctx.sourceCardId) continue;
          const c = state.cards[cid];
          if (c) ctx.bottomDeckCard(state, c);
        }
        state.pendingExtraTurnPlayerId = actorId;
        ctx.pushLog(
          state,
          `${sourceName}: DON!! -10, outros Characters no fundo do deck — ${actor.name} joga um turno extra!`,
          'system', ctx.now, actorId, true,
        );
        break;
      }

      case 'enel_leader_don': {
        const addActive = Math.min(1, actor.donDeckCount);
        actor.donDeckCount -= addActive;
        actor.activeDon += addActive;
        const addRested = Math.min(4, actor.donDeckCount);
        actor.donDeckCount -= addRested;
        actor.restedDon += addRested;
        const target = actor.zones.characters
          .map((cid) => state.cards[cid])
          .filter((c): c is OpCardInstance => Boolean(c))
          .sort((a, b) => {
            const pa = state.definitions[a.code]?.power ?? 0;
            const pb = state.definitions[b.code]?.power ?? 0;
            return Number(!b.rested) - Number(!a.rested) || pb - pa;
          })[0];
        let attached = 0;
        if (target) {
          attached = Math.min(4, actor.restedDon);
          actor.restedDon -= attached;
          target.attachedDon += attached;
        }
        ctx.pushLog(
          state,
          `${sourceName}: +${addActive} DON!! ativo, +${addRested} virados${target ? `, ${attached} anexados em ${state.definitions[target.code]?.name ?? 'Character'}` : ''}.`,
          'action', ctx.now, actorId, true,
        );
        break;
      }

      case 'buggy_bottom_self_if_few': {
        const bigCount = actor.zones.characters.filter((cid) => {
          const d = state.definitions[state.cards[cid]?.code ?? ''];
          return Boolean(d && d.cost >= 5);
        }).length;
        const source = ctx.sourceCardId ? state.cards[ctx.sourceCardId] : undefined;
        if (bigCount < 5 && source && source.zone === 'characters') {
          ctx.bottomDeckCard(state, source);
          ctx.pushLog(
            state,
            `${sourceName}: sem 5 Characters de custo 5+, ele mesmo foi ao fundo do deck.`,
            'action', ctx.now, actorId, true,
          );
        }
        break;
      }

      case 'cannot_play_characters': {
        actor.cannotPlayCharactersUntilTurn = state.turnNumber;
        break;
      }

      case 'opp_rest_don_next_main': {
        const oppId = getOpponentId(state, actorId);
        const opp = oppId ? state.players[oppId] : null;
        if (opp) {
          opp.restDonAtNextMain = true;
          ctx.pushLog(
            state,
            `${sourceName}: ${opp.name} virará 1 DON!! ativo no início da próxima Main dele.`,
            'action', ctx.now, actorId, true,
          );
        }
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
