import { normalizeLorcanaLookupKey, normalizeLorcanaLooseKey } from './cardCatalog.ts';
import type {
  LorcanaCardDefinition,
  LorcanaEffectAction,
  LorcanaEffectTargetKind,
  LorcanaEffectTrigger,
  LorcanaStructuredEffect,
} from './types.ts';

/**
 * Explicit catalog of structured Lorcana card effects.
 *
 * GOLDEN RULE: only effects explicitly declared here (or on `def.effects` /
 * legacy `def.onPlayEffect`) execute automatically. Unmapped cards remain
 * fully playable in manual/assisted mode — never parse card text with regex.
 */
// Audited against LorcanaJSON 2026-12-29: invented effects were removed and
// stay inert/manual (Elsa exert, Magic Broom shuffle, Lantern discount,
// Mulan lore, Kuzco banish-back, Beast exert-damaged, Shield ready,
// Fishbone Quill hand-to-inkwell, Gramma Tala self-inkwell,
// Tinker Bell draw+discard / 1-damage-to-each).
export const LORCANA_CARD_EFFECTS: Record<string, LorcanaStructuredEffect[]> = {
  // ---------- Starter Deck 1: Amber / Amethyst ----------
  // Real: Singer 5; exert to remove up to 3 damage from chosen Princess.
  'cinderella - gentle and kind': [
    {
      id: 'cinderella-heal-activate',
      trigger: 'activate_exert',
      label: 'Curar até 3 de dano',
      action: { type: 'heal_damage', amount: 3 },
    },
  ],
  'goofy - musketeer': [
    {
      id: 'goofy-heal',
      trigger: 'on_play',
      label: 'Curar 2 de dano',
      action: { type: 'heal_damage', amount: 2 },
    },
  ],
  'rapunzel - gifted with healing': [
    {
      // Real also draws 1 per damage removed; conditional draw is not automated.
      id: 'rapunzel-heal',
      trigger: 'on_play',
      label: 'Curar até 3 de dano',
      action: { type: 'heal_damage', amount: 3 },
    },
  ],
  'maleficent - sorceress': [
    {
      id: 'maleficent-draw',
      trigger: 'on_play',
      label: 'Comprar 1 carta',
      action: { type: 'draw', count: 1 },
    },
  ],
  'friends on the other side': [
    {
      id: 'friends-draw',
      trigger: 'on_play',
      label: 'Comprar 2 cartas',
      action: { type: 'draw', count: 2 },
    },
  ],
  'be our guest': [
    {
      // Printed: look at top 4, may reveal a CHARACTER card into hand,
      // rest to the bottom of the deck. No "keep on top" option.
      id: 'be-our-guest-look',
      trigger: 'on_play',
      label: 'Olhar topo 4 (personagem pra mão)',
      action: { type: 'look_top', count: 4, keepTo: 'hand', keepType: 'Character' },
    },
  ],
  'the queen - commanding presence': [
    {
      id: 'queen-quest-boost',
      trigger: 'on_quest',
      label: '+4 Força a um Character',
      action: { type: 'power_boost', amount: 4 },
    },
  ],

  // ---------- Starter Deck 2: Ruby / Emerald ----------
  'aladdin - street rat': [
    {
      id: 'aladdin-lose-lore',
      trigger: 'on_play',
      label: 'Oponente perde 1 Lore',
      action: { type: 'lose_lore', amount: 1 },
    },
  ],
  'dragon fire': [
    {
      id: 'dragon-fire-banish',
      trigger: 'on_play',
      label: 'Banir Character alvo',
      action: { type: 'banish_character' },
    },
  ],
  'genie - on the job': [
    {
      id: 'genie-bounce',
      trigger: 'on_play',
      label: 'Devolver à mão',
      action: { type: 'return_to_hand' },
    },
  ],
  'mother knows best': [
    {
      id: 'mother-bounce',
      trigger: 'on_play',
      label: 'Devolver à mão',
      action: { type: 'return_to_hand' },
    },
  ],

  // ---------- Common Lorcana Staples ----------
  'one jump ahead': [
    {
      id: 'one-jump-ahead-ramp',
      trigger: 'on_play',
      label: 'Colocar topo no Inkwell',
      action: { type: 'ramp_ink' },
    },
  ],
  'let it go': [
    {
      id: 'let-it-go-banish',
      trigger: 'on_play',
      label: 'Banir Character alvo',
      action: { type: 'banish_character' },
    },
  ],
  'fire the cannons!': [
    {
      id: 'cannons-damage',
      trigger: 'on_play',
      label: 'Causar 2 de dano',
      action: { type: 'deal_damage', amount: 2, target: 'any_character' },
    },
  ],
  smash: [
    {
      id: 'smash-damage',
      trigger: 'on_play',
      label: 'Causar 3 de dano',
      action: { type: 'deal_damage', amount: 3, target: 'any_character' },
    },
  ],
  'develop your brain': [
    {
      id: 'develop-brain-look',
      trigger: 'on_play',
      label: 'Olhar topo 2',
      action: { type: 'look_top', count: 2, keepTo: 'hand' },
    },
  ],

  // ---------- Starter Deck 3: Sapphire / Steel ----------
  'mickey mouse - detective': [
    {
      id: 'mickey-detective-ramp',
      trigger: 'on_play',
      label: 'Topo no Inkwell',
      action: { type: 'ramp_ink' },
    },
  ],
};


/**
 * Structured effects for the 5 meta decks (Core Constructed, dez/2026),
 * audited card by card against the Lorcast printed text. Passives that
 * modify rules continuously (Stone by Day, Dale's willpower damage,
 * Flash removing Rush, Judy Lead Detective's Alert/Resist, discounts,
 * Paradise Falls, Don Karnage's -1 lore, Max Goof's +3 lore, Angel's
 * Resist, Nick Wilde's Support, Merlin's Shop move trigger, Lenny's
 * ready trigger, end-of-turn triggers of Elinor/Aurora/Nick/Milo) live
 * in rules.ts/engine.ts by full name, like Pascal/Aurora before them.
 */
export const LORCANA_META_EFFECTS: Record<string, LorcanaStructuredEffect[]> = {
  // ---------- Emerald/Steel Evasive ----------
  'aladdin - doing his part': [
    {
      id: 'aladdin-banish-item',
      trigger: 'on_play',
      label: 'Pagar 1: banir Item alvo',
      optional: true,
      action: { type: 'banish_item', payInk: 1 },
    },
  ],
  'angel - experiment 624': [
    {
      id: 'angel-good-aim',
      trigger: 'activate',
      label: 'Descartar: 2 de dano em Character',
      discardCost: true,
      oncePerTurn: true,
      action: { type: 'deal_damage', amount: 2, target: 'any_character' },
    },
  ],
  'angela - night warrior': [
    {
      id: 'angela-shadow-power',
      trigger: 'on_play',
      label: 'Challenger +2 e Resist +2 a um Character',
      optional: true,
      action: { type: 'grant_challenger_resist', amount: 2 },
    },
  ],
  'bobby zimuruski - spray cheese kid': [
    {
      id: 'bobby-draw-discard',
      trigger: 'on_play',
      label: 'Comprar 1 e descartar 1',
      action: { type: 'draw_then_discard', draw: 1, discard: 1 },
    },
  ],
  'gaetan moliere - clever burrower': [
    {
      id: 'gaetan-unearth',
      trigger: 'on_quest',
      label: 'Comprar 2 e descartar 2',
      action: { type: 'draw_then_discard', draw: 2, discard: 2 },
    },
  ],
  'mushu - stealthy dragon': [
    {
      id: 'mushu-tip-scales',
      trigger: 'on_quest',
      label: 'Comprar 1 (oponente com mais cartas)',
      condition: 'opponent_hand_larger',
      action: { type: 'draw', count: 1 },
    },
  ],
  'strength of a raging fire': [
    {
      id: 'strength-fire',
      trigger: 'on_play',
      label: 'Dano = seus Characters em jogo',
      action: {
        type: 'deal_damage',
        amount: 0,
        target: 'any_character',
        dynamicAmount: 'characters_in_play',
      },
    },
  ],
  'touch the sky': [
    {
      id: 'touch-the-sky',
      trigger: 'on_play',
      label: 'Mover Character seu p/ Location e comprar',
      optional: true,
      action: { type: 'touch_the_sky' },
    },
  ],
  'ursula - deceiver': [
    {
      id: 'ursula-deceiver-discard',
      trigger: 'on_play',
      label: 'Oponente descarta uma Song (sua escolha)',
      action: { type: 'opponent_discard', filter: 'song', chooser: 'self' },
    },
  ],

  // ---------- Amber/Emerald Circle of Life ----------
  'akood et emuti': [
    {
      id: 'akood-discount',
      trigger: 'on_play',
      label: 'Próximo Character custa 2 a menos',
      action: { type: 'cost_reduction_next_character', amount: 2 },
    },
    {
      id: 'akood-draw',
      trigger: 'on_play',
      label: 'Comprar 1 carta',
      action: { type: 'draw', count: 1 },
    },
  ],
  'aurora - delightful musician': [
    {
      id: 'aurora-melodic-refrain',
      trigger: 'on_play',
      label: 'Voltar Song custo ≤3 jogada neste turno à mão',
      action: { type: 'return_from_discard', filter: 'song', maxCost: 3 },
    },
  ],
  'circle of life': [
    {
      id: 'circle-of-life',
      trigger: 'on_play',
      label: 'Jogar Character do descarte de graça',
      action: { type: 'return_from_discard', filter: 'character', playFree: true },
    },
  ],
  'don karnage - debonair pirate': [
    {
      id: 'don-karnage-ping',
      trigger: 'on_play',
      label: '1 de dano em cada Character oponente',
      action: { type: 'damage_each_opposing', amount: 1, putCounter: true },
    },
  ],
  'malicious, mean, and scary': [
    {
      id: 'malicious-counter',
      trigger: 'on_play',
      label: '1 contador de dano em cada Character oponente',
      action: { type: 'damage_each_opposing', amount: 1, putCounter: true },
    },
  ],
  'max goof - chart topper': [
    {
      id: 'max-chart-topper',
      trigger: 'on_quest',
      label: 'Jogar Song custo ≤4 do descarte de graça',
      action: {
        type: 'return_from_discard',
        filter: 'song',
        maxCost: 4,
        playFree: true,
        bottomAfter: true,
      },
    },
  ],
  'max goof - karaoke star': [
    {
      id: 'max-karaoke',
      trigger: 'on_play',
      label: 'Descartar uma Song: comprar 2',
      action: { type: 'discard_song_draw', count: 2 },
    },
  ],
  'max goof - rebellious teen': [
    {
      id: 'max-rebellious',
      trigger: 'on_play',
      label: 'Pagar 1: voltar Song custo ≤3 do descarte à mão',
      action: { type: 'return_from_discard', filter: 'song', maxCost: 3, payInk: 1 },
    },
  ],
  'meilin lee - losing control': [
    {
      id: 'meilin-look',
      trigger: 'on_play',
      label: 'Olhar topo 4 (Red Panda ou Song pra mão)',
      action: {
        type: 'look_top',
        count: 4,
        keepTo: 'hand',
        keepTypes: ['Song'],
        keepClassifications: ['Red Panda'],
      },
    },
  ],
  'milo thatch - getting his hands dirty': [
    {
      id: 'milo-bounce',
      trigger: 'on_play',
      label: 'Descartar: devolver Character alvo à mão',
      action: { type: 'discard_then_bounce' },
    },
  ],
  'prince phillip - vanquisher of foes': [
    {
      id: 'prince-phillip-wipe',
      trigger: 'on_play',
      label: 'Banir todos os Characters oponentes com dano',
      action: { type: 'banish_all_opposing_damaged' },
    },
  ],
  'strike a good match': [
    {
      id: 'strike-match',
      trigger: 'on_play',
      label: 'Comprar 2 e descartar 1',
      action: { type: 'draw_then_discard', draw: 2, discard: 1 },
    },
  ],
  'to wither a flower': [
    {
      id: 'to-wither',
      trigger: 'on_play',
      label: '2 de dano em cada Character oponente com dano',
      action: { type: 'damage_each_opposing', amount: 2, damagedOnly: true },
    },
  ],
  'tod - clever fox': [
    {
      id: 'tod-draw-discard',
      trigger: 'on_play',
      label: 'Comprar 2 e descartar 1',
      action: { type: 'draw_then_discard', draw: 2, discard: 1 },
    },
  ],

  // ---------- Amber/Sapphire Detectives ----------
  'besties, assemble!': [
    {
      id: 'besties-look',
      trigger: 'on_play',
      label: 'Olhar topo 4 (personagem pra mão)',
      action: { type: 'look_top', count: 4, keepTo: 'hand', keepType: 'Character' },
    },
  ],
  'elisa maza - hardworking detective': [
    {
      id: 'elisa-follow-trail',
      trigger: 'on_play',
      label: 'Oponente descarta não-Character (sua escolha)',
      condition: 'another_detective',
      action: { type: 'opponent_discard', filter: 'non_character', chooser: 'self' },
    },
  ],
  'fangmeyer - icy officer': [
    {
      id: 'fangmeyer-reinforcements',
      trigger: 'on_play',
      label: 'Voltar Detective do descarte à mão',
      action: { type: 'return_from_discard', filter: 'detective' },
    },
  ],
  'gaston - superior archer': [
    {
      id: 'gaston-watch-this',
      trigger: 'on_play',
      label: 'Banir Character alvo com 5+ de Força',
      optional: true,
      action: { type: 'banish_character', target: 'any_character', minStrength: 5 },
    },
  ],
  'judy hopps - always vigilant': [
    {
      id: 'judy-vigilant-banish',
      trigger: 'on_play',
      label: 'Banir Character alvo com 5+ de Força',
      optional: true,
      condition: 'played_another_character',
      action: { type: 'banish_character', target: 'any_character', minStrength: 5 },
    },
  ],
  'judy hopps - day camp instructor': [
    {
      id: 'judy-day-camp-ramp',
      trigger: 'on_play',
      label: 'Topo do deck no Inkwell (exerted)',
      condition: 'played_another_character',
      action: { type: 'ramp_ink' },
    },
  ],
  'judy hopps - helpful officer': [
    {
      id: 'judy-helpful-heal',
      trigger: 'on_play',
      label: 'Remover até 2 de dano de um Character',
      optional: true,
      action: { type: 'heal_damage', amount: 2, target: 'any_character' },
    },
  ],
  'judy hopps - on the case': [
    {
      id: 'judy-on-case-inkwell',
      trigger: 'on_play',
      label: 'Item alvo vai pro Inkwell do dono (exerted)',
      optional: true,
      condition: 'another_detective',
      action: { type: 'item_to_inkwell' },
    },
  ],
  'judy hopps - uncovering clues': [
    {
      id: 'judy-clues-play',
      trigger: 'on_play',
      label: 'Olhar topo 3 (Detective pra mão)',
      action: {
        type: 'look_top',
        count: 3,
        keepTo: 'hand',
        keepClassifications: ['Detective'],
      },
    },
    {
      id: 'judy-clues-quest',
      trigger: 'on_quest',
      label: 'Olhar topo 3 (Detective pra mão)',
      action: {
        type: 'look_top',
        count: 3,
        keepTo: 'hand',
        keepClassifications: ['Detective'],
      },
    },
  ],
  'mowgli - man cub': [
    {
      id: 'mowgli-look',
      trigger: 'on_play',
      label: 'Oponente descarta não-Character (escolha dele)',
      action: { type: 'opponent_discard', filter: 'non_character', chooser: 'opponent' },
    },
  ],

  // ---------- Amber/Amethyst Midrange (Demona) ----------
  'demona - imperious spellcaster': [
    {
      id: 'demona-imperious-grant',
      trigger: 'activate',
      label: 'Descartar: Gargoyle ganha Rush e Evasive',
      discardCost: true,
      action: { type: 'grant_rush_evasive', classification: 'Gargoyle' },
    },
  ],
  'demona - scourge of the wyvern clan': [
    {
      id: 'demona-exert-all',
      trigger: 'on_play',
      label: 'Exert em todos os Characters oponentes',
      action: { type: 'exert_all_opposing' },
    },
    {
      id: 'demona-draw-to-3',
      trigger: 'on_play',
      label: 'Quem tem menos de 3 cartas compra até 3',
      action: { type: 'draw_until_hand_size', handSize: 3 },
    },
  ],
  'goliath - transformed warrior': [
    {
      id: 'goliath-move-damage',
      trigger: 'activate',
      label: 'Descartar: mover até 2 de dano dele p/ oponente',
      discardCost: true,
      oncePerTurn: true,
      action: { type: 'move_damage_from_self', amount: 2 },
    },
  ],
  'hades - looking for a deal': [
    {
      id: 'hades-deal',
      trigger: 'on_play',
      label: 'Comprar 2 ou oponente põe o Character no fundo',
      optional: true,
      action: { type: 'hades_choice' },
    },
  ],
  'hamm - piggy bank': [
    {
      id: 'hamm-loose-change',
      trigger: 'activate_exert',
      label: 'Próximo Character custa 1 a menos',
      action: { type: 'cost_reduction_next_character', amount: 1 },
    },
  ],
  'isis vanderchill - ice queen of st. canard': [
    {
      id: 'isis-chill-out',
      trigger: 'on_play',
      label: 'Exert em Character oponente alvo',
      action: { type: 'exert_character' },
    },
  ],
  'lionheart - incumbent mayor': [
    {
      id: 'lionheart-approval',
      trigger: 'on_play',
      label: 'Até 2 Characters ganham +1 Lore neste turno',
      action: { type: 'lore_boost_choice', amount: 1, maxTargets: 2 },
    },
  ],
  'the horseman strikes!': [
    {
      id: 'horseman-draw',
      trigger: 'on_play',
      label: 'Comprar 1 carta',
      action: { type: 'draw', count: 1 },
    },
    {
      id: 'horseman-banish',
      trigger: 'on_play',
      label: 'Banir Character alvo com Evasive',
      optional: true,
      action: { type: 'banish_character', target: 'any_character', evasiveOnly: true },
    },
  ],

  // ---------- Amethyst/Emerald Retro ----------
  'aladdin & genie - mischievous pals': [
    {
      id: 'aladdin-genie-sleight',
      trigger: 'on_play',
      label: 'Mão pro fundo do deck e comprar esse nº +1',
      action: { type: 'hand_to_bottom_draw' },
    },
  ],
  'cheshire cat - inexplicable': [
    {
      id: 'cheshire-boost',
      trigger: 'activate',
      label: 'Boost 2: topo do deck virado embaixo dele',
      inkCost: 2,
      oncePerTurn: true,
      action: { type: 'boost' },
    },
  ],
  'elsa - exploring the unknown': [
    {
      id: 'elsa-closer-look',
      trigger: 'on_play',
      label: 'Comprar 1 carta',
      action: { type: 'draw', count: 1 },
    },
  ],
  'everyone knows juanita': [
    {
      id: 'juanita-draw',
      trigger: 'on_play',
      label: 'Comprar 2 (3 com 10+ no descarte)',
      action: { type: 'draw', count: 2 },
    },
  ],
  'junior woodchuck guidebook': [
    {
      id: 'guidebook-draw',
      trigger: 'activate_exert',
      label: 'Banir este Item: comprar 2',
      inkCost: 1,
      banishSelf: true,
      action: { type: 'draw', count: 2 },
    },
  ],
  'lenny - toy binoculars': [
    {
      id: 'lenny-look',
      trigger: 'on_play',
      label: 'Oponente descarta uma Action (sua escolha)',
      action: { type: 'opponent_discard', filter: 'action', chooser: 'self' },
    },
  ],
  'retro evolution device': [
    {
      id: 'retro-evolution',
      trigger: 'activate_exert',
      label: 'Banir Character seu: jogar outro custo +2 de graça',
      inkCost: 1,
      action: { type: 'retro_evolution' },
    },
  ],
  'taran - magically armed': [
    {
      id: 'taran-weaken',
      trigger: 'on_play',
      label: 'Até 2 cartas do descarte oponente pro fundo',
      action: { type: 'discard_to_bottom', count: 2 },
    },
  ],
};

/**
 * Efeitos dos decks do meta sem estrutura segura (ou parciais com alvo
 * automático): ficam inertes/documentados aqui, no padrão
 * GUNDAM_INERT_EFFECTS/OP_INERT_EFFECTS. Nunca inventar comportamento.
 */
export const LORCANA_INERT_EFFECTS: { name: string; reason: string }[] = [
  {
    name: 'Cheshire Cat - Inexplicable',
    reason:
      'Parcial: Boost 2 implementado; mover até 2 de dano usa alvo automático (aliado mais danificado → oponente que morre/maior lore, respeitando Ward), sem escolha manual dos dois alvos.',
  },
  {
    name: 'Elinor - Renowned Diplomat',
    reason:
      'Parcial: fim de turno com 3+ exerted implementado (1 de dano + 1 lore + compra); o alvo do dano é automático (oponente que morre/maior lore, respeitando Ward), sem escolha manual no fim do turno.',
  },
  {
    name: 'Hades - Looking for a Deal',
    reason:
      'Parcial: a escolha do oponente (comprar 2 ou pôr o Character no fundo) é automática por heurística (custo 4+ ou lore 2+ vai pro fundo); sem janela de decisão do oponente.',
  },
  {
    name: 'Mowgli - Man Cub',
    reason:
      'Parcial: o oponente descarta o não-Character de menor custo automaticamente (a escolha é dele no papel); sem janela de decisão do oponente.',
  },
  {
    name: 'Mickey Mouse - Expedition Leader',
    reason:
      'Parcial: entrar exerted implementado; SECRET PATH (-2 de Força ao questar de outro Character) usa alvo automático (oponente de maior Força) e expira no fim do turno.',
  },
  {
    name: 'Touch the Sky',
    reason:
      'Parcial: o Character é escolhido, mas a Location destino é automática (Merlin’s Shop sem uso no turno, senão a de maior lore); compra igual ao lore dela implementada.',
  },
  {
    name: 'Taran - Magically Armed',
    reason:
      'Parcial: remove automaticamente até 2 cartas de maior custo do descarte do oponente pro fundo do deck dele; sem escolha manual de jogador/cartas.',
  },
  {
    name: 'Elsa - Exploring the Unknown',
    reason: 'Parcial: o "may draw" é automático (compra sempre, salvo deck quase vazio).',
  },
  {
    name: 'Judy Hopps - Day Camp Instructor',
    reason: 'Parcial: o "may" do ramp é automático quando jogou outro Character no turno.',
  },
  {
    name: 'Aurora - Delightful Musician',
    reason:
      'Parcial: volta qualquer Song custo ≤3 do descarte (o motor não rastreia se ela foi jogada neste turno).',
  },
  {
    name: 'Angela - Night Warrior / Demona - Imperious Spellcaster',
    reason:
      'Parcial: bônus temporários expiram no início do próximo turno do dono do Character alvo (aproximação do "start of your next turn" em 1×1).',
  },
];

const LOOSE_EFFECTS_INDEX: Record<string, LorcanaStructuredEffect[]> = (() => {
  const index: Record<string, LorcanaStructuredEffect[]> = {};
  for (const [key, effects] of Object.entries({
    ...LORCANA_CARD_EFFECTS,
    ...LORCANA_META_EFFECTS,
  })) {
    index[normalizeLorcanaLooseKey(key)] = effects;
  }
  return index;
})();

function convertLegacyOnPlay(def: LorcanaCardDefinition): LorcanaStructuredEffect[] {
  const legacy = def.onPlayEffect;
  if (!legacy) return [];
  if (legacy.type === 'draw') {
    return [{ trigger: 'on_play', action: { type: 'draw', count: legacy.count } }];
  }
  if (legacy.type === 'heal') {
    return [{ trigger: 'on_play', action: { type: 'heal_damage', amount: legacy.amount } }];
  }
  if (legacy.type === 'damage') {
    return [
      {
        trigger: 'on_play',
        action: {
          type: 'deal_damage',
          amount: legacy.amount,
          target: 'opponent_character_or_location',
        },
      },
    ];
  }
  return [{ trigger: 'on_play', action: { type: 'gain_lore', amount: legacy.amount } }];
}

/**
 * Returns explicitly mapped structured effects for a card definition.
 * Priority: `def.effects` > `LORCANA_CARD_EFFECTS` registry > legacy `def.onPlayEffect` > `[]`.
 */
export function getCardStructuredEffects(
  def: LorcanaCardDefinition,
  trigger?: LorcanaEffectTrigger,
): LorcanaStructuredEffect[] {
  let all: LorcanaStructuredEffect[] = [];

  if (def.effects && def.effects.length > 0) {
    all = def.effects;
  } else {
    const exact =
      LORCANA_META_EFFECTS[normalizeLorcanaLookupKey(def.fullName)] ??
      LORCANA_CARD_EFFECTS[normalizeLorcanaLookupKey(def.fullName)];
    if (exact) {
      all = exact;
    } else {
      const loose = LOOSE_EFFECTS_INDEX[normalizeLorcanaLooseKey(def.fullName)];
      if (loose) {
        all = loose;
      } else {
        all = convertLegacyOnPlay(def);
      }
    }
  }

  return trigger ? all.filter((e) => e.trigger === trigger) : all;
}

/** Abilities the player may activate from play (exert or not). */
export function getActivatableEffects(
  def: LorcanaCardDefinition,
): LorcanaStructuredEffect[] {
  return getCardStructuredEffects(def).filter(
    (e) => e.trigger === 'activate_exert' || e.trigger === 'activate',
  );
}

export function getEffectTargetKind(action: LorcanaEffectAction): LorcanaEffectTargetKind {
  switch (action.type) {
    case 'deal_damage':
      return action.target ?? 'opponent_character_or_location';
    case 'banish_character':
      return action.target ?? 'opponent_character';
    case 'return_to_hand':
      return 'character_or_item';
    case 'heal_damage':
      return action.target ?? 'wounded_ally_character';
    case 'power_boost':
    case 'grant_challenger_resist':
    case 'grant_rush_evasive':
    case 'retro_evolution':
    case 'touch_the_sky':
      return 'ally_character';
    case 'exert_character':
    case 'move_damage_from_self':
    case 'hades_choice':
      return 'opponent_character';
    case 'banish_item':
    case 'item_to_inkwell':
      return 'any_item';
    case 'draw':
    case 'gain_lore':
    case 'lose_lore':
    case 'ramp_ink':
    case 'look_top':
    case 'damage_each_opposing':
    case 'banish_all_opposing_damaged':
    case 'exert_all_opposing':
    case 'draw_until_hand_size':
    case 'cost_reduction_next_character':
    case 'draw_then_discard':
    case 'return_from_discard':
    case 'opponent_discard':
    case 'lore_boost_choice':
    case 'hand_to_bottom_draw':
    case 'discard_song_draw':
    case 'discard_then_bounce':
    case 'boost':
    case 'discard_to_bottom':
      return 'none';
  }
}

export function describeStructuredEffect(effect: LorcanaStructuredEffect): string {
  if (effect.label) return effect.label;
  const a = effect.action;
  switch (a.type) {
    case 'draw':
      return `Comprar ${a.count}`;
    case 'deal_damage':
      return `Causar ${a.amount} de dano`;
    case 'heal_damage':
      return `Curar ${a.amount} de dano`;
    case 'banish_character':
      return 'Banir Character';
    case 'gain_lore':
      return `+${a.amount} Lore`;
    case 'lose_lore':
      return `-${a.amount} Lore (op.)`;
    case 'ramp_ink':
      return 'Topo no Inkwell';
    case 'return_to_hand':
      return 'Devolver à mão';
    case 'power_boost':
      return `+${a.amount} Força`;
    case 'look_top':
      return `Olhar topo ${a.count}`;
    case 'damage_each_opposing':
      return `${a.amount} de dano em cada oponente`;
    case 'banish_all_opposing_damaged':
      return 'Banir oponentes com dano';
    case 'exert_all_opposing':
      return 'Exert em todos os oponentes';
    case 'draw_until_hand_size':
      return `Comprar até ${a.handSize} cartas`;
    case 'exert_character':
      return 'Exert em Character oponente';
    case 'cost_reduction_next_character':
      return `Próximo Character -${a.amount} Ink`;
    case 'draw_then_discard':
      return `Comprar ${a.draw} e descartar ${a.discard}`;
    case 'return_from_discard':
      return a.playFree ? 'Jogar do descarte de graça' : 'Voltar do descarte à mão';
    case 'opponent_discard':
      return 'Oponente descarta';
    case 'grant_challenger_resist':
      return `Challenger +${a.amount} e Resist +${a.amount}`;
    case 'grant_rush_evasive':
      return 'Ganhar Rush e Evasive';
    case 'lore_boost_choice':
      return `+${a.amount} Lore até ${a.maxTargets} Characters`;
    case 'hand_to_bottom_draw':
      return 'Mão pro fundo e comprar +1';
    case 'discard_song_draw':
      return `Descartar Song: comprar ${a.count}`;
    case 'discard_then_bounce':
      return 'Descartar: devolver Character à mão';
    case 'move_damage_from_self':
      return `Mover até ${a.amount} de dano`;
    case 'banish_item':
      return 'Banir Item';
    case 'item_to_inkwell':
      return 'Item pro Inkwell do dono';
    case 'boost':
      return 'Boost';
    case 'retro_evolution':
      return 'Evoluir Character';
    case 'touch_the_sky':
      return 'Mover p/ Location e comprar';
    case 'hades_choice':
      return 'Comprar 2 ou fundo do deck';
    case 'discard_to_bottom':
      return 'Descarte pro fundo do deck';
  }
}
