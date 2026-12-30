import type { GundamAbilitySpec, GundamEffectOp } from './types.ts';

/**
 * Structured abilities for every card in the 5 meta decks, transcribed from
 * the printed text (gcg-api / Bandai official card list). Anything that
 * cannot be expressed safely in the effect DSL stays inert and is listed in
 * GUNDAM_INERT_EFFECTS with the reason — never invented.
 */

type Extra = Partial<Omit<GundamAbilitySpec, 'id' | 'timing' | 'ops'>>;
const A = (
  id: string,
  timing: GundamAbilitySpec['timing'],
  ops: GundamEffectOp[],
  extra: Extra = {},
): GundamAbilitySpec => ({ id, timing, ops, ...extra });

const burstToHand = A('burst-hand', 'burst', [{ op: 'self_to_hand' }], { label: 'Burst: para a mão' });
const burstDeploy = A('burst-deploy', 'burst', [{ op: 'deploy_self' }], { label: 'Burst: colocar em jogo' });
const deployShieldToHand = A('deploy-shield', 'deploy', [{ op: 'shield_to_hand' }], {
  label: 'Deploy: Shield para a mão',
});

export const GUNDAM_ABILITIES: Record<string, GundamAbilitySpec[]> = {
  // ---- Mobile Fighter ----
  'GD05-069': [
    A('maxter-search', 'battle_destroy', [
      { op: 'search_top', count: 4, take: 1, filter: { type: 'command', trait: 'Special Move' }, restTo: 'bottom' },
    ], { label: 'Destruiu em batalha: buscar (Special Move)' }),
    A('maxter-link-attack', 'attack', [{ op: 'activate_paired_main' }], {
      label: 'During Link · Attack: ativar o 【Main】 do Pilot',
      condition: { kind: 'linked' },
    }),
  ],
  'GD06-064': [
    A('altron-ap', 'static', [{ op: 'buff', ap: 3, target: 'self' }], {
      condition: { kind: 'enemy_unit_level_at_least', level: 5 },
    }),
  ],
  'GD05-066': [
    A('shining-deploy', 'deploy', [
      { op: 'exile_from_trash', count: 2, filter: { type: 'unit', trait: 'MF' }, then: [{ op: 'return_command_from_trash', trait: 'Special Move' }] },
    ], { label: 'Deploy: exilar 2 (MF) e recuperar (Special Move)' }),
    A('shining-attack', 'attack', [{ op: 'recover_resource', count: 1 }], {
      label: 'Attack: recuperar 1 Resource', oncePerTurn: true,
    }),
  ],
  'GD05-072': [
    A('rising-linked', 'when_linked', [
      { op: 'rest', target: 'enemy_unit', filter: { maxHp: 4 } },
    ], { label: 'When Linked: descansar Unit inimiga HP≤4' }),
  ],
  'GD04-068': [
    A('silver-bullet-reduction', 'static', [{ op: 'damage_reduction', amount: 3, target: 'self' }]),
  ],
  'GD05-033': [
    A('master-attack', 'attack', [
      { op: 'exile_from_trash', count: 2, filter: { type: 'command', trait: 'Special Move' }, then: [{ op: 'damage_shield_area', amount: 5 }] },
    ], { label: 'Attack: exilar 2 (Special Move), 5 de dano no Shield' }),
  ],
  'GD06-033': [
    A('zz-deploy', 'deploy', [{ op: 'damage_all_enemy_units', amount: 2 }], {
      label: 'Deploy: 2 de dano em todas as Units inimigas',
    }),
    // Static "(AEUG) damage +1" is applied in the engine's damage ops.
  ],
  'GD05-097': [
    burstToHand,
    A('domon-paired', 'when_paired', [
      { op: 'draw', count: 1 },
      { op: 'discard_then_activate_special_move' },
    ], { label: 'When Paired: compre 1, descarte 1' }),
  ],
  'GD05-089': [
    A('master-asia-burst', 'burst', [
      {
        op: 'choose_mode',
        modes: [
          { label: 'Adicionar à mão', ops: [{ op: 'self_to_hand' }] },
          {
            label: 'Colocar como Unit 3/3 (se 3+ (MF) no trash)',
            ops: [{
              op: 'if',
              condition: { kind: 'trash_at_least', count: 3 },
              then: [{ op: 'deploy_self_as_unit', ap: 3, hp: 3 }],
              else: [{ op: 'self_to_hand' }],
            }],
          },
        ],
      },
    ], { label: 'Burst: mão ou Unit 3/3' }),
    A('master-asia-attack', 'attack', [
      {
        op: 'if',
        condition: { kind: 'special_move_activated_this_turn' },
        then: [{ op: 'damage', amount: 2, target: 'enemy_unit' }],
      },
    ], { label: 'During Link · Attack: 2 de dano', condition: { kind: 'linked' } }),
  ],
  'GD05-111': [
    A('airframe-main', 'main', [
      { op: 'if', condition: { kind: 'hand_at_least', count: 1 }, then: [{ op: 'discard', count: 1 }, { op: 'draw', count: 2 }] },
    ], { label: 'Main: descarte 1, compre 2' }),
  ],
  'GD01-118': [
    A('affection-main', 'main', [{ op: 'draw', count: 2 }, { op: 'discard', count: 1 }], {
      label: 'Main: compre 2, descarte 1',
    }),
  ],
  'GD05-121': [
    A('cyclone-main', 'main', [
      { op: 'buff', ap: -2, target: 'enemy_unit', duration: 'turn' },
    ], { label: 'Main: Unit inimiga AP-2' }),
    // Pairing from trash after Main is handled in the engine (GD05-121).
  ],
  'GD05-110': [
    A('darkness-burst', 'burst', [
      { op: 'damage', amount: 2, target: 'enemy_unit' },
      { op: 'if', condition: { kind: 'friendly_name_in_play', nameIncludes: 'Master Gundam' }, then: [{ op: 'draw', count: 1 }] },
    ], { label: 'Burst: ativar o 【Main】' }),
    A('darkness-main', 'main', [
      { op: 'damage', amount: 2, target: 'enemy_unit' },
      { op: 'if', condition: { kind: 'friendly_name_in_play', nameIncludes: 'Master Gundam' }, then: [{ op: 'draw', count: 1 }] },
    ], { label: 'Main: 2 de dano' }),
    A('darkness-action', 'action', [
      { op: 'damage', amount: 2, target: 'enemy_unit' },
      { op: 'if', condition: { kind: 'friendly_name_in_play', nameIncludes: 'Master Gundam' }, then: [{ op: 'draw', count: 1 }] },
    ], { label: 'Action: 2 de dano' }),
  ],
  'GD05-120': [
    burstToHand,
    A('shining-finger-main', 'main', [
      { op: 'rest', target: 'enemy_unit', filter: { maxHp: 4 } },
      { op: 'grant_keyword', keyword: 'first_strike', target: 'own_unit', filter: { nameIncludes: 'Shining Gundam' }, duration: 'turn' },
    ], { label: 'Main: descansar HP≤4, First Strike' }),
    A('shining-finger-action', 'action', [
      { op: 'rest', target: 'enemy_unit', filter: { maxHp: 4 } },
      { op: 'grant_keyword', keyword: 'first_strike', target: 'own_unit', filter: { nameIncludes: 'Shining Gundam' }, duration: 'turn' },
    ], { label: 'Action: descansar HP≤4, First Strike' }),
  ],
  'GD05-128': [
    burstDeploy,
    deployShieldToHand,
    A('gundam-fight-activate', 'activate_main', [
      { op: 'buff', ap: 2, target: 'own_unit', duration: 'turn' },
    ], {
      label: 'Activate･Main: Unit AP+2', restSelf: true,
      condition: { kind: 'friendly_trait_link_in_play', trait: 'MF' },
    }),
  ],

  // ---- Strike Freedom Blockers ----
  'GD01-066': [
    A('justice-deploy', 'deploy', [{ op: 'deploy_token', code: 'T-011', count: 1 }], {
      label: 'Deploy: token Fatum-00',
    }),
    A('justice-pair-attack', 'attack', [
      { op: 'set_can_attack_deployed', trait: 'Triple Ship Alliance' },
    ], { label: 'During Pair · Attack: token pode atacar', condition: { kind: 'paired' } }),
  ],
  'GD05-002': [
    A('sf-deploy', 'deploy', [{ op: 'grant_battle_destroy_draw', count: 2 }], {
      label: 'Deploy: destruir em batalha = compre 1',
    }),
    A('sf-pair-attack', 'attack', [
      {
        op: 'if',
        condition: { kind: 'hand_at_least', count: 2 },
        then: [{ op: 'discard', count: 2 }, { op: 'bounce_lowest_level_enemy' }],
      },
    ], { label: 'During Pair · Attack: descarte 2, fundo do deck', condition: { kind: 'paired' } }),
  ],
  'ST04-001': [
    A('aile-paired', 'when_paired', [
      { op: 'bounce_hand', target: 'enemy_unit', filter: { maxHp: 4 } },
    ], {
      label: 'When Paired (Pilot Lv.4+): voltar HP≤4 para a mão',
      condition: { kind: 'paired_pilot_level_at_least', level: 4 },
    }),
  ],
  'GD05-081': [
    burstToHand,
    A('kira-linked', 'when_linked', [
      { op: 'if', condition: { kind: 'source_trait_any', traits: ['Orb', 'Triple Ship Alliance'] }, then: [{ op: 'draw', count: 1 }] },
    ], { label: 'When Linked: compre 1' }),
  ],
  'GD06-082': [
    burstToHand,
    A('athrun-paired', 'when_paired', [
      { op: 'damage', amount: 1, target: 'enemy_rested_unit' },
    ], { label: 'When Paired: 1 de dano em Unit rested' }),
  ],
  'ST04-010': [
    burstToHand,
    A('kira-attack', 'attack', [
      { op: 'buff', ap: -2, target: 'enemy_unit', duration: 'battle' },
    ], { label: 'Attack: Unit inimiga AP-2 na batalha' }),
  ],
  'GD01-100': [
    A('resolve-main', 'main', [{ op: 'draw', count: 2 }], { label: 'Main: compre 2' }),
  ],
  'GD06-120': [
    A('peace-burst', 'burst', [{ op: 'rest', target: 'enemy_unit', filter: { maxHp: 5 } }], {
      label: 'Burst: descansar HP≤5',
    }),
    A('peace-main', 'main', [{ op: 'rest', target: 'enemy_unit' }], { label: 'Main: descansar Unit inimiga' }),
    A('peace-action', 'action', [{ op: 'rest', target: 'enemy_unit' }], { label: 'Action: descansar Unit inimiga' }),
  ],
  'GD02-129': [
    burstDeploy,
    deployShieldToHand,
    A('argama-immune', 'static', [{ op: 'damage_reduction', amount: 99, target: 'self' }]),
  ],
  'GD06-130': [
    burstDeploy,
    A('soleil-deploy', 'deploy', [
      { op: 'shield_to_hand' },
      { op: 'debuff_by_friendly_trait_count', traits: ['Dianna Counter', 'Militia'] },
    ], { label: 'Deploy: Shield para a mão, AP- por (Dianna/Militia)' }),
  ],
  'GD06-002': [
    A('ij-battle-destroy', 'battle_destroy', [
      { op: 'heal', amount: 3, target: 'own_unit', filter: { trait: 'Orb' } },
    ], { label: 'Destruiu em batalha: (Orb) recupera 3 HP', oncePerTurn: true, condition: { kind: 'is_own_turn' } }),
    A('ij-deploy', 'deploy', [
      { op: 'exile_from_trash', count: 3, filter: { type: 'unit' }, then: [{ op: 'bounce_hand', target: 'enemy_active_unit' }] },
    ], { label: 'Deploy: exilar 3 Units, voltar Unit ativa' }),
  ],

  // ---- Qubeley-Sazabi ----
  'GD02-055': [
    A('gusion-deploy', 'deploy', [
      { op: 'damage', amount: 1, target: 'own_unit' },
      { op: 'damage', amount: 1, target: 'enemy_unit' },
    ], { label: 'Deploy: 1 de dano em cada lado' }),
  ],
  'GD03-056': [
    A('barbatos-deploy', 'deploy', [
      { op: 'damage', amount: 1, target: 'own_unit' },
      { op: 'damage', amount: 1, target: 'enemy_unit' },
    ], { label: 'Deploy: 1 de dano em cada lado' }),
  ],
  'GD04-017': [
    A('zeong-paired', 'when_paired', [
      { op: 'deploy_token', code: 'T-022', count: 2 },
    ], {
      label: 'When Paired (Newtype): 2 tokens Wire-Guided Arm',
      condition: { kind: 'paired_pilot_trait', trait: 'Newtype' },
    }),
    A('zeong-destroyed', 'destroyed', [
      { op: 'deploy_token', code: 'T-023', count: 1, rested: true },
    ], { label: 'Destroyed: token Zeong (Head) rested' }),
  ],
  'GD05-049': [
    A('sazabi-attack', 'attack', [{ op: 'destroy_own_then_enemy_sacrifice' }], {
      label: 'Attack: destrua uma sua, oponente destrói uma dele',
    }),
  ],
  'GD06-050': [
    A('legend-deploy', 'deploy', [
      { op: 'destroy', target: 'enemy_unit', filter: { maxLevel: 3 }, optional: true },
    ], { label: 'Deploy: destruir Unit Lv.3 ou menor' }),
  ],
  'GD06-053': [
    A('xavier-destroyed', 'destroyed', [{ op: 'recover_resource', count: 1 }], {
      label: 'Destroyed: recuperar 1 Resource',
    }),
  ],
  'ST03-006': [
    A('char-zaku-destroyed', 'destroyed', [
      { op: 'search_top', count: 3, take: 1, filter: { type: 'unit', traits: ['Zeon', 'Neo Zeon'] }, restTo: 'bottom' },
    ], { label: 'Destroyed: buscar (Zeon) no topo' }),
  ],
  'ST03-008': [
    A('zaku-attack', 'attack', [{ op: 'buff', ap: 2, target: 'self', duration: 'turn' }], {
      label: 'Attack: AP+2',
    }),
  ],
  'ST13-001': [
    A('qubeley-pair', 'when_pair_any', [
      { op: 'deploy_token', code: 'T-029', count: 2 },
    ], { label: 'Pareou Pilot: tokens Bit/Funnel', oncePerTurn: true }),
    A('qubeley-activate', 'activate_main', [{ op: 'token_damage_battle' }], {
      label: 'Activate･Main ①: batalha de dano com token', resourceCost: 1, oncePerTurn: true,
    }),
  ],
  'GD05-093': [
    burstToHand,
    A('char-linked', 'when_linked', [{ op: 'deploy_base_from_trash', trait: 'Neo Zeon' }], {
      label: 'When Linked: Base (Neo Zeon) do trash',
    }),
  ],
  'ST03-011': [
    burstToHand,
    A('char-attack', 'attack', [
      { op: 'buff', ap: 1, target: 'self', duration: 'turn' },
      {
        op: 'if', condition: { kind: 'linked' },
        then: [{ op: 'grant_keyword', keyword: 'high_maneuver', target: 'self', duration: 'turn' }],
      },
    ], { label: 'Attack: AP+1, High-Maneuver se Link' }),
  ],
  'ST05-010': [
    burstToHand,
    A('mikazuki-paired', 'when_paired', [
      { op: 'damage', amount: 1, target: 'own_unit' },
      { op: 'damage', amount: 1, target: 'enemy_unit' },
    ], { label: 'When Paired: 1 de dano em cada lado' }),
  ],
  'ST13-011': [
    burstToHand,
    A('haman-paired', 'when_paired', [
      { op: 'search_top', count: 5, take: 1, filter: { type: 'pilot', maxLevelSourceLevel: true }, restTo: 'bottom' },
    ], { label: 'When Paired: buscar Pilot no topo' }),
  ],
  'GD05-114': [
    A('annihilation-main', 'main', [
      { op: 'destroy_all_units', filter: { maxLevel: 4 } },
    ], { label: 'Main: destruir todas as Units Lv.4 ou menor' }),
  ],
  'GD05-129': [
    burstDeploy,
    deployShieldToHand,
    A('axis-activate', 'activate_main', [
      { op: 'deploy_from_hand', filter: { trait: 'Neo Zeon', maxLevel: 3 } },
    ], {
      label: 'Activate･Main: (Neo Zeon) Lv.3 da mão', restSelf: true,
      condition: { kind: 'own_unit_destroyed_by_own_effect_this_turn' },
    }),
  ],

  // ---- Nu Gundam / Londo Bell ----
  'GD05-017': [
    A('nu-paired', 'when_paired', [
      {
        op: 'exile_from_trash', count: 3, filter: { trait: 'Londo Bell' },
        then: [{ op: 'begin_damage_battle', target: 'enemy_unit' }],
      },
    ], { label: 'When Paired: exilar 3 (Londo Bell), batalha de dano' }),
  ],
  'GD05-019': [
    A('regz-destroyed', 'destroyed', [
      { op: 'search_top', count: 3, take: 1, filter: { type: 'unit', trait: 'Londo Bell' }, restTo: 'bottom' },
    ], { label: 'Destroyed: buscar (Londo Bell) no topo' }),
  ],
  'GD05-029': [
    A('kayra-regz-deploy', 'deploy', [{ op: 'look_top', count: 1 }], {
      label: 'Deploy: olhar o topo do deck',
    }),
  ],
  'ST01-001': [
    A('gundam-pair-ap', 'static', [{ op: 'buff', ap: 1, target: 'own_unit' }], {
      condition: { kind: 'paired' },
    }),
  ],
  'GD01-008': [
    A('guntank-deploy', 'deploy', [
      { op: 'damage', amount: 1, target: 'enemy_rested_unit' },
    ], { label: 'Deploy: 1 de dano em Unit rested' }),
  ],
  'GD05-085': [
    burstToHand,
    A('amuro-battle-destroy', 'battle_destroy', [
      { op: 'heal', amount: 2, target: 'paired_unit' },
    ], { label: 'Destruiu em batalha: recuperar 2 HP', condition: { kind: 'is_own_turn' } }),
  ],
  'ST01-010': [
    burstToHand,
    A('amuro-paired', 'when_paired', [
      { op: 'rest', target: 'enemy_unit', filter: { maxHp: 5 } },
    ], { label: 'When Paired: descansar HP≤5' }),
  ],
  'GD05-086': [burstToHand],
  'GD05-105': [
    A('defense-burst', 'burst', [
      { op: 'bounce_hand', target: 'enemy_unit', filter: { maxLevel: 3 } },
    ], { label: 'Burst: ativar o 【Main】' }),
    A('defense-main', 'main', [
      { op: 'bounce_hand', target: 'enemy_unit', filter: { maxLevel: 3 } },
    ], { label: 'Main: voltar Lv.3 ou menor' }),
    A('defense-action', 'action', [
      { op: 'bounce_hand', target: 'enemy_unit', filter: { maxLevel: 3 } },
    ], { label: 'Action: voltar Lv.3 ou menor' }),
  ],
  'GD05-125': [
    burstDeploy,
    deployShieldToHand,
    A('ra-cailum-activate', 'activate_main', [
      { op: 'damage_reduction', amount: 1, target: 'own_unit', duration: 'turn' },
    ], { label: 'Activate･Main: (Londo Bell) reduz dano', restSelf: true }),
  ],
  'ST02-016': [
    burstDeploy,
    A('corsica-deploy', 'deploy', [
      { op: 'shield_to_hand' },
      { op: 'corsica_tokens' },
    ], { label: 'Deploy: Shield para a mão + token' }),
  ],

  // ---- Strike Freedom & Alphacide ----
  'GD06-003': [
    A('gquuuuuux-attack', 'attack', [
      {
        op: 'if',
        condition: { kind: 'another_friendly_trait', trait: 'Alphacide' },
        then: [{
          op: 'if', condition: { kind: 'hand_at_most', count: 5 },
          then: [{ op: 'draw', count: 1 }],
        }],
      },
    ], { label: 'Attack: compre 1' }),
    // AP = hand size is applied in the engine (GD06-003).
  ],
  'GD06-017': [
    A('gquuuuuux-blocker', 'static', [
      { op: 'grant_keyword', keyword: 'blocker', target: 'self', duration: 'permanent' },
    ], { condition: { kind: 'another_friendly_trait', trait: 'Alphacide' } }),
  ],
  'GD06-081': [
    burstToHand,
    A('machu-repair', 'static', [
      { op: 'grant_keyword', keyword: 'repair', value: 2, target: 'paired_unit', duration: 'permanent' },
    ], { condition: { kind: 'paired_unit_trait', trait: 'Alphacide' } }),
  ],
  'GD03-109': [
    A('technique-burst', 'burst', [
      {
        op: 'if',
        condition: { kind: 'trash_name_count_at_least', nameIncludes: 'Improved Technique', count: 2 },
        then: [{ op: 'damage', amount: 3, target: 'enemy_unit' }],
        else: [{ op: 'damage', amount: 3, target: 'enemy_unit', filter: { maxLevel: 4 } }],
      },
    ], { label: 'Burst: ativar o 【Main】' }),
    A('technique-main', 'main', [
      {
        op: 'if',
        condition: { kind: 'trash_name_count_at_least', nameIncludes: 'Improved Technique', count: 2 },
        then: [{ op: 'damage', amount: 3, target: 'enemy_unit' }],
        else: [{ op: 'damage', amount: 3, target: 'enemy_unit', filter: { maxLevel: 4 } }],
      },
    ], { label: 'Main: 3 de dano' }),
    A('technique-action', 'action', [
      {
        op: 'if',
        condition: { kind: 'trash_name_count_at_least', nameIncludes: 'Improved Technique', count: 2 },
        then: [{ op: 'damage', amount: 3, target: 'enemy_unit' }],
        else: [{ op: 'damage', amount: 3, target: 'enemy_unit', filter: { maxLevel: 4 } }],
      },
    ], { label: 'Action: 3 de dano' }),
  ],
  'GD06-101': [
    A('gundam-says-burst', 'burst', [
      { op: 'bounce_hand', target: 'enemy_unit', filter: { maxHp: 5 } },
    ], { label: 'Burst: voltar HP≤5' }),
    A('gundam-says-main', 'main', [
      { op: 'bounce_hand', target: 'enemy_unit', filter: { maxHp: 5 } },
      { op: 'if', condition: { kind: 'friendly_trait_link_in_play', trait: 'Alphacide' }, then: [{ op: 'draw', count: 1 }] },
    ], { label: 'Main: voltar HP≤5' }),
    A('gundam-says-action', 'action', [
      { op: 'bounce_hand', target: 'enemy_unit', filter: { maxHp: 5 } },
      { op: 'if', condition: { kind: 'friendly_trait_link_in_play', trait: 'Alphacide' }, then: [{ op: 'draw', count: 1 }] },
    ], { label: 'Action: voltar HP≤5' }),
  ],
  'ST03-013': [
    A('close-combat-burst', 'burst', [
      { op: 'damage', amount: 2, target: 'enemy_unit' },
    ], { label: 'Burst: ativar o 【Main】' }),
    A('close-combat-main', 'main', [
      { op: 'damage', amount: 2, target: 'enemy_unit' },
    ], { label: 'Main: 2 de dano' }),
    A('close-combat-action', 'action', [
      { op: 'damage', amount: 2, target: 'enemy_unit' },
    ], { label: 'Action: 2 de dano' }),
  ],
  'GD01-128': [burstDeploy, deployShieldToHand],
};

/**
 * Effects of deck cards that stay inert (documented, never invented).
 * The rest of each listed card works as printed.
 */
export const GUNDAM_INERT_EFFECTS: { code: string; name: string; reason: string }[] = [
  {
    code: 'GD06-050', name: 'Legend Gundam',
    reason: 'Redução de Lv./custo no trash com (ZAFT) Link em jogo e o modo "deploy do trash" (2 alvos) não estruturados; o Deploy normal destrói 1 Unit Lv.3 ou menor.',
  },
  {
    code: 'GD05-029', name: "Kayra's Re-GZ",
    reason: 'Deploy só olha o topo do deck; a escolha topo/fundo não é oferecida (carta fica no topo).',
  },
  {
    code: 'GD05-089', name: 'Master Asia',
    reason: 'Burst como Unit 3/3 exige 3+ cartas (MF) no trash — a checagem conta cartas no trash em geral, não só (MF).',
  },
  {
    code: 'ST13-001', name: 'Qubeley',
    reason: 'Tokens Bit/Funnel são colocados em 2 (o texto permite 1 a 2); sem escolha de quantidade.',
  },
  {
    code: 'GD05-002', name: 'Strike Freedom Gundam',
    reason: 'Attack pareado exige descartar 2; se a mão tiver menos de 2, o efeito não dispara (sem escolha de não descartar).',
  },
];
