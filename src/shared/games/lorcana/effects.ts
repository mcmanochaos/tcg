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

const LOOSE_EFFECTS_INDEX: Record<string, LorcanaStructuredEffect[]> = (() => {
  const index: Record<string, LorcanaStructuredEffect[]> = {};
  for (const [key, effects] of Object.entries(LORCANA_CARD_EFFECTS)) {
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
    const exact = LORCANA_CARD_EFFECTS[normalizeLorcanaLookupKey(def.fullName)];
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

export function getEffectTargetKind(action: LorcanaEffectAction): LorcanaEffectTargetKind {
  switch (action.type) {
    case 'deal_damage':
      return action.target ?? 'opponent_character_or_location';
    case 'banish_character':
      return 'opponent_character';
    case 'return_to_hand':
      return 'character_or_item';
    case 'heal_damage':
      return 'wounded_ally_character';
    case 'power_boost':
      return 'ally_character';
    case 'draw':
    case 'gain_lore':
    case 'lose_lore':
    case 'ramp_ink':
    case 'look_top':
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
  }
}
