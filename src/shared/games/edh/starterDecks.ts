import {
  hasWebpImages,
  mergeScryfallCardData,
  normalizeCardId,
  type ScryfallIdentifier,
} from './scryfall.ts';
import type {
  ActivatedAbility,
  CardDefinition,
  CardEffect,
  KeywordAbility,
  ManaColor,
  SavedDeck,
  TriggeredEffect,
} from './types.ts';

interface SeedCard {
  name: string;
  manaCost: string;
  cmc: number;
  typeLine: string;
  oracleText: string;
  power?: string;
  toughness?: string;
  colorIdentity: ManaColor[];
  colors?: ManaColor[];
  keywords?: KeywordAbility[];
  effects?: CardEffect[];
  triggers?: TriggeredEffect[];
  activatedAbilities?: ActivatedAbility[];
}

function makeDef(seed: SeedCard): CardDefinition {
  const lower = seed.typeLine.toLowerCase();
  const isLegendary = lower.includes('legendary');
  const isBasicLand = lower.includes('basic') && lower.includes('land');
  const isLand = lower.includes('land');
  const isCreature = lower.includes('creature');
  const isInstantOrSorcery = lower.includes('instant') || lower.includes('sorcery');
  const colors = seed.colors ?? seed.colorIdentity.filter(() => !isLand);

  return {
    id: normalizeCardId(seed.name),
    name: seed.name,
    manaCost: seed.manaCost,
    cmc: seed.cmc,
    typeLine: seed.typeLine,
    oracleText: seed.oracleText,
    power: seed.power,
    toughness: seed.toughness,
    colors: isLand ? [] : colors,
    colorIdentity: seed.colorIdentity,
    keywords: seed.keywords ?? [],
    isLegendary,
    isBasicLand,
    isLand,
    isCreature,
    isInstantOrSorcery,
    canBeCommander: isLegendary && isCreature,
    layout: 'normal',
    faces: [
      {
        name: seed.name,
        manaCost: seed.manaCost,
        typeLine: seed.typeLine,
        oracleText: seed.oracleText,
        power: seed.power,
        toughness: seed.toughness,
        colors: isLand ? [] : colors,
      },
    ],
    effects: seed.effects,
    triggers: seed.triggers,
    activatedAbilities: seed.activatedAbilities,
  };
}

function c(
  name: string,
  manaCost: string,
  cmc: number,
  typeLine: string,
  oracleText: string,
  colorIdentity: ManaColor[],
  extra?: {
    power?: string;
    toughness?: string;
    keywords?: KeywordAbility[];
    effects?: CardEffect[];
    triggers?: TriggeredEffect[];
    activatedAbilities?: ActivatedAbility[];
  },
): CardDefinition {
  return makeDef({ name, manaCost, cmc, typeLine, oracleText, colorIdentity, ...extra });
}

// ---------- Basic Lands ----------
const BASICS = {
  plains: c('Plains', '', 0, 'Basic Land — Plains', '({T}: Adicione {W}.)', ['W']),
  island: c('Island', '', 0, 'Basic Land — Island', '({T}: Adicione {U}.)', ['U']),
  swamp: c('Swamp', '', 0, 'Basic Land — Swamp', '({T}: Adicione {B}.)', ['B']),
  mountain: c('Mountain', '', 0, 'Basic Land — Mountain', '({T}: Adicione {R}.)', ['R']),
  forest: c('Forest', '', 0, 'Basic Land — Forest', '({T}: Adicione {G}.)', ['G']),
};

// ---------- Shared Colorless Staples ----------
const SHARED_COLORLESS: CardDefinition[] = [
  c('Sol Ring', '{1}', 1, 'Artifact', '{T}: Adicione {C}{C}.', [], {
    effects: [{ type: 'mana_rock', manaAmount: 2 }],
  }),
  c('Arcane Signet', '{2}', 2, 'Artifact', '{T}: Adicione uma mana de qualquer cor da identidade do seu comandante.', [], {
    effects: [{ type: 'mana_rock', manaAmount: 1, isAnyColor: true }],
  }),
  c('Mind Stone', '{2}', 2, 'Artifact', '{T}: Adicione {C}. {1}, {T}, sacrifique: compre uma carta.', [], {
    effects: [{ type: 'mana_rock', manaAmount: 1 }],
  }),
  c('Thought Vessel', '{2}', 2, 'Artifact', 'Você não tem tamanho máximo de mão. {T}: Adicione {C}.', [], {
    effects: [{ type: 'mana_rock', manaAmount: 1 }],
  }),
  c('Liquimetal Torque', '{2}', 2, 'Artifact', '{T}: Adicione {C}.', [], {
    effects: [{ type: 'mana_rock', manaAmount: 1 }],
  }),
  c('Fellwar Stone', '{2}', 2, 'Artifact', '{T}: Adicione mana de uma cor que um terreno de oponente poderia produzir.', [], {
    effects: [{ type: 'mana_rock', manaAmount: 1, isAnyColor: true }],
  }),
  c("Commander's Sphere", '{3}', 3, 'Artifact', '{T}: Adicione mana de qualquer cor da identidade do seu comandante.', [], {
    effects: [{ type: 'mana_rock', manaAmount: 1, isAnyColor: true }],
  }),
  c('Hedron Archive', '{4}', 4, 'Artifact', '{T}: Adicione {C}{C}.', [], {
    effects: [{ type: 'mana_rock', manaAmount: 2 }],
  }),
  c('Worn Powerstone', '{3}', 3, 'Artifact', 'Entra virada. {T}: Adicione {C}{C}.', [], {
    effects: [{ type: 'mana_rock', manaAmount: 2 }],
  }),
  c("Wayfarer's Bauble", '{1}', 1, 'Artifact', '{2}, {T}, sacrifique: busque um terreno básico e coloque no campo virado.', [], {
    effects: [{ type: 'ramp_land', count: 1, tapped: true }],
  }),
  c('Solemn Simulacrum', '{4}', 4, 'Artifact Creature — Golem', 'Quando entra, busque um terreno básico virado. Quando morre, compre uma carta.', [], {
    power: '2',
    toughness: '2',
    triggers: [
      { timing: 'etb', effects: [{ type: 'ramp_land', count: 1, tapped: true }] },
      { timing: 'dies', effects: [{ type: 'draw', count: 1 }] },
    ],
  }),
  c('Swiftfoot Boots', '{2}', 2, 'Artifact — Equipment', 'A criatura equipada tem resistência a magia e ímpeto.', [], {
    effects: [{ type: 'buff_until_eot', power: 0, toughness: 0, target: 'own_creature', grantKeywords: ['haste', 'hexproof'] }],
  }),
  c('Lightning Greaves', '{2}', 2, 'Artifact — Equipment', 'A criatura equipada tem ímpeto e manto.', [], {
    effects: [{ type: 'buff_until_eot', power: 0, toughness: 0, target: 'own_creature', grantKeywords: ['haste', 'hexproof'] }],
  }),
  c('Skullclamp', '{1}', 1, 'Artifact — Equipment', 'A criatura equipada recebe +1/-1. Quando morre, compre 2 cartas.', [], {
    triggers: [{ timing: 'dies', effects: [{ type: 'draw', count: 2 }] }],
  }),
  c('Burnished Hart', '{3}', 3, 'Artifact Creature — Elk', '{3}, sacrifique: busque até 2 terrenos básicos virados.', [], {
    power: '2',
    toughness: '2',
    effects: [{ type: 'ramp_land', count: 1, tapped: true }],
  }),
  c('Command Tower', '', 0, 'Land', '{T}: Adicione uma mana de qualquer cor da identidade do seu comandante.', []),
  c('Reliquary Tower', '', 0, 'Land', 'Você não tem tamanho máximo de mão. {T}: Adicione {C}.', []),
  c('Evolving Wilds', '', 0, 'Land', '{T}, sacrifique: busque um terreno básico e coloque virado.', []),
  c('Terramorphic Expanse', '', 0, 'Land', '{T}, sacrifique: busque um terreno básico e coloque virado.', []),
  c('Myriad Landscape', '', 0, 'Land', 'Entra virada. {T}: Adicione {C}.', []),
  c("Nevinyrral's Disk", '{4}', 4, 'Artifact', 'Entra virado. Limpa artefatos, criaturas e encantamentos.', [], {
    effects: [{ type: 'board_wipe' }],
  }),
  c('Meteor Golem', '{7}', 7, 'Artifact Creature — Golem', 'Quando entra, destrua uma permanente de oponente.', [], {
    power: '3',
    toughness: '3',
    triggers: [{ timing: 'etb', effects: [{ type: 'destroy_creature', target: 'opponent_creature' }] }],
  }),
  c('Pristine Talisman', '{3}', 3, 'Artifact', '{T}: Adicione {C} e ganhe vida.', [], {
    effects: [
      { type: 'mana_rock', manaAmount: 1 },
      { type: 'lifegain', amount: 2 },
    ],
  }),
  c('Heraldic Banner', '{3}', 3, 'Artifact', '{T}: Adicione mana. Criaturas da cor escolhida ganham +1/+0.', [], {
    effects: [
      { type: 'mana_rock', manaAmount: 1, isAnyColor: true },
      { type: 'buff_until_eot', power: 1, toughness: 0, target: 'own_team' },
    ],
  }),
];

// ---------- 1. KRENKO (Mono-R Aggro / Tokens) ----------
const KRENKO_COMMANDER = c(
  'Krenko, Mob Boss',
  '{2}{R}{R}',
  4,
  'Legendary Creature — Goblin Warrior',
  '{T}: Crie X fichas de criatura Goblin vermelha 1/1, onde X é o número de Goblins que você controla.',
  ['R'],
  {
    power: '3',
    toughness: '3',
    activatedAbilities: [
      {
        id: 'krenko-make-goblins',
        cost: [{ type: 'tap' }],
        effects: [
          {
            type: 'create_token',
            count: 0,
            countPerControlledSubtype: 'Goblin',
            name: 'Goblin',
            power: 1,
            toughness: 1,
            colors: ['R'],
          },
        ],
        description: 'Criar fichas Goblin 1/1 igual ao número de Goblins que você controla',
      },
    ],
  },
);

const KRENKO_RED_CARDS: CardDefinition[] = [
  c('Goblin Guide', '{R}', 1, 'Creature — Goblin Scout', 'Ímpeto.', ['R'], { power: '2', toughness: '2', keywords: ['haste'] }),
  c('Raging Goblin', '{R}', 1, 'Creature — Goblin Berserker', 'Ímpeto.', ['R'], { power: '1', toughness: '1', keywords: ['haste'] }),
  c('Skirk Prospector', '{R}', 1, 'Creature — Goblin', 'Sacrifique um Goblin: Adicione {R}.', ['R'], {
    power: '1',
    toughness: '1',
  }),
  c('Foundry Street Denizen', '{R}', 1, 'Creature — Goblin Warrior', 'Recebe +1/+0 quando outra criatura vermelha entra.', ['R'], {
    power: '1',
    toughness: '1',
    effects: [{ type: 'buff_until_eot', power: 1, toughness: 0, target: 'own_creature' }],
  }),
  c('Goblin Bushwhacker', '{R}', 1, 'Creature — Goblin Warrior', 'Suas criaturas ganham +1/+0 e ímpeto.', ['R'], {
    power: '1',
    toughness: '1',
    triggers: [{ timing: 'etb', effects: [{ type: 'buff_until_eot', power: 1, toughness: 0, target: 'own_team', grantKeywords: ['haste'] }] }],
  }),
  c('Goblin Piledriver', '{1}{R}', 2, 'Creature — Goblin Warrior', 'Ataca mais forte com outros Goblins.', ['R'], {
    power: '1',
    toughness: '2',
    effects: [{ type: 'buff_until_eot', power: 2, toughness: 0, target: 'own_creature' }],
  }),
  c('Goblin Instigator', '{1}{R}', 2, 'Creature — Goblin Rogue', 'Quando entra, crie uma ficha Goblin 1/1.', ['R'], {
    power: '1',
    toughness: '1',
    triggers: [{ timing: 'etb', effects: [{ type: 'create_token', count: 1, name: 'Goblin', power: 1, toughness: 1, colors: ['R'] }] }],
  }),
  c('Mogg War Marshal', '{1}{R}', 2, 'Creature — Goblin Warrior', 'Quando entra, crie uma ficha Goblin 1/1.', ['R'], {
    power: '1',
    toughness: '1',
    triggers: [{ timing: 'etb', effects: [{ type: 'create_token', count: 1, name: 'Goblin', power: 1, toughness: 1, colors: ['R'] }] }],
  }),
  c('Dragon Fodder', '{1}{R}', 2, 'Sorcery', 'Crie duas fichas de criatura Goblin vermelha 1/1.', ['R'], {
    effects: [{ type: 'create_token', count: 2, name: 'Goblin', power: 1, toughness: 1, colors: ['R'] }],
  }),
  c("Krenko's Command", '{1}{R}', 2, 'Sorcery', 'Crie duas fichas de criatura Goblin vermelha 1/1.', ['R'], {
    effects: [{ type: 'create_token', count: 2, name: 'Goblin', power: 1, toughness: 1, colors: ['R'] }],
  }),
  c('Goblin Chieftain', '{1}{R}{R}', 3, 'Creature — Goblin', 'Ímpeto. Outros Goblins recebem +1/+1 e ímpeto.', ['R'], {
    power: '2',
    toughness: '2',
    keywords: ['haste'],
    effects: [{ type: 'buff_until_eot', power: 1, toughness: 1, target: 'own_team', grantKeywords: ['haste'] }],
  }),
  c('Goblin King', '{1}{R}{R}', 3, 'Creature — Goblin', 'Outros Goblins recebem +1/+1.', ['R'], {
    power: '2',
    toughness: '2',
    effects: [{ type: 'add_counters', counter: '+1/+1', count: 1, target: 'own_team' }],
  }),
  c('Goblin Warchief', '{1}{R}{R}', 3, 'Creature — Goblin Warrior', 'Seus Goblins têm ímpeto.', ['R'], {
    power: '2',
    toughness: '2',
    keywords: ['haste'],
    effects: [{ type: 'buff_until_eot', power: 0, toughness: 0, target: 'own_team', grantKeywords: ['haste'] }],
  }),
  c('Goblin Matron', '{2}{R}', 3, 'Creature — Goblin', 'Quando entra, compre uma carta.', ['R'], {
    power: '1',
    toughness: '1',
    triggers: [{ timing: 'etb', effects: [{ type: 'draw', count: 1 }] }],
  }),
  c('Goblin Rabblemaster', '{2}{R}', 3, 'Creature — Goblin Warrior', 'Cria fichas Goblin 1/1.', ['R'], {
    power: '2',
    toughness: '2',
  }),
  c('Hordeling Outburst', '{1}{R}{R}', 3, 'Sorcery', 'Crie três fichas de criatura Goblin vermelha 1/1.', ['R'], {
    effects: [{ type: 'create_token', count: 3, name: 'Goblin', power: 1, toughness: 1, colors: ['R'] }],
  }),
  c('Beetleback Chief', '{2}{R}{R}', 4, 'Creature — Goblin Warrior', 'Quando entra, crie duas fichas Goblin 1/1.', ['R'], {
    power: '2',
    toughness: '2',
    triggers: [{ timing: 'etb', effects: [{ type: 'create_token', count: 2, name: 'Goblin', power: 1, toughness: 1, colors: ['R'] }] }],
  }),
  c('Siege-Gang Commander', '{3}{R}{R}', 5, 'Creature — Goblin', 'Quando entra, crie três fichas Goblin 1/1.', ['R'], {
    power: '2',
    toughness: '2',
    triggers: [{ timing: 'etb', effects: [{ type: 'create_token', count: 3, name: 'Goblin', power: 1, toughness: 1, colors: ['R'] }] }],
  }),
  c('Krenko, Tin Street Kingpin', '{2}{R}', 3, 'Legendary Creature — Goblin', 'Ganha +1/+1 e cria Goblins.', ['R'], {
    power: '1',
    toughness: '2',
  }),
  c('Lightning Bolt', '{R}', 1, 'Instant', 'Causa 3 de dano a qualquer alvo.', ['R'], {
    effects: [{ type: 'damage', amount: 3, target: 'any_creature' }],
  }),
  c('Abrade', '{1}{R}', 2, 'Instant', 'Causa 3 de dano a uma criatura ou destrói artefato.', ['R'], {
    effects: [{ type: 'destroy_artifact_enchantment', target: 'opponent_permanent' }],
  }),
  c('Chaos Warp', '{2}{R}', 3, 'Instant', 'Destrói uma permanente alvo de oponente.', ['R'], {
    effects: [{ type: 'destroy_creature', target: 'opponent_creature' }],
  }),
  c('Vandalblast', '{R}', 1, 'Sorcery', 'Destrói artefato alvo de oponente.', ['R'], {
    effects: [{ type: 'destroy_artifact_enchantment', target: 'opponent_permanent' }],
  }),
  c('Blasphemous Act', '{8}{R}', 9, 'Sorcery', 'Causa 13 de dano a cada criatura.', ['R'], {
    effects: [{ type: 'board_wipe' }],
  }),
  c('Chain Reaction', '{2}{R}{R}', 4, 'Sorcery', 'Causa dano a todas as criaturas.', ['R'], {
    effects: [{ type: 'board_wipe' }],
  }),
  c('Faithless Looting', '{R}', 1, 'Sorcery', 'Compre 2 cartas.', ['R'], { effects: [{ type: 'draw', count: 2 }] }),
  c('Thrill of Possibility', '{1}{R}', 2, 'Instant', 'Compre 2 cartas.', ['R'], { effects: [{ type: 'draw', count: 2 }] }),
  c('Big Score', '{3}{R}', 4, 'Instant', 'Compre 2 cartas e crie 2 fichas de Tesouro.', ['R'], {
    effects: [
      { type: 'draw', count: 2 },
      { type: 'create_token', count: 2, name: 'Treasure', power: 0, toughness: 0, colors: [], isTreasure: true },
    ],
  }),
  c('Shock', '{R}', 1, 'Instant', 'Causa 2 de dano a qualquer alvo.', ['R'], {
    effects: [{ type: 'damage', amount: 2, target: 'opponent' }],
  }),
  c('Lava Spike', '{R}', 1, 'Sorcery', 'Causa 3 de dano ao oponente alvo.', ['R'], {
    effects: [{ type: 'damage', amount: 3, target: 'opponent' }],
  }),
  c('Price of Progress', '{1}{R}', 2, 'Instant', 'Causa 4 de dano a cada oponente.', ['R'], {
    effects: [{ type: 'damage', amount: 4, target: 'each_opponent' }],
  }),
  c('Flame Rift', '{1}{R}', 2, 'Sorcery', 'Causa 4 de dano a cada jogador.', ['R'], {
    effects: [{ type: 'damage', amount: 4, target: 'each_opponent' }],
  }),
  c('Impact Tremors', '{1}{R}', 2, 'Enchantment', 'Causa dano a cada oponente quando criaturas entram.', ['R'], {
    effects: [{ type: 'damage', amount: 2, target: 'each_opponent' }],
  }),
  c('Purphoros, God of the Forge', '{3}{R}', 4, 'Legendary Enchantment Creature — God', 'Indestrutível. Causa dano aos oponentes.', ['R'], {
    power: '6',
    toughness: '5',
    keywords: ['indestructible'],
    effects: [{ type: 'damage', amount: 4, target: 'each_opponent' }],
  }),
  c('Torbran, Thane of Red Fell', '{1}{R}{R}{R}', 4, 'Legendary Creature — Dwarf Noble', 'Fontes vermelhas causam +2 de dano.', ['R'], {
    power: '2',
    toughness: '4',
    effects: [{ type: 'damage', amount: 2, target: 'each_opponent' }],
  }),
  c('Goblin Trashmaster', '{2}{R}{R}', 4, 'Creature — Goblin Warrior', 'Outros Goblins recebem +1/+1.', ['R'], {
    power: '3',
    toughness: '3',
    effects: [{ type: 'add_counters', counter: '+1/+1', count: 1, target: 'own_team' }],
  }),
  c('Pashalik Mons', '{2}{R}', 3, 'Legendary Creature — Goblin Warrior', 'Cria fichas Goblin 1/1.', ['R'], {
    power: '2',
    toughness: '2',
  }),
  c('Muxus, Goblin Grandee', '{4}{R}{R}', 6, 'Legendary Creature — Goblin Noble', 'Convoca reforços Goblin.', ['R'], {
    power: '4',
    toughness: '4',
  }),
  c('Goblin Ringleader', '{3}{R}', 4, 'Creature — Goblin', 'Ímpeto. Compre 2 cartas.', ['R'], {
    power: '2',
    toughness: '2',
    keywords: ['haste'],
    triggers: [{ timing: 'etb', effects: [{ type: 'draw', count: 2 }] }],
  }),
  c('Shared Animosity', '{2}{R}', 3, 'Enchantment', 'Suas criaturas ganham +2/+0 até o fim do turno.', ['R'], {
    effects: [{ type: 'buff_until_eot', power: 2, toughness: 0, target: 'own_team' }],
  }),
  c('Ruby Medallion', '{2}', 2, 'Artifact', 'Suas mágicas vermelhas custam menos.', [], {
    effects: [{ type: 'mana_rock', manaAmount: 1, produces: ['R'] }],
  }),
  c('Boggart Brute', '{2}{R}', 3, 'Creature — Goblin Warrior', 'Ameaçar.', ['R'], {
    power: '3',
    toughness: '2',
    keywords: ['menace'],
  }),
  c('Goblin Chainwhirler', '{R}{R}{R}', 3, 'Creature — Goblin Warrior', 'Iniciativa. Causa 1 de dano a cada oponente.', ['R'], {
    power: '3',
    toughness: '3',
    keywords: ['first_strike'],
    triggers: [{ timing: 'etb', effects: [{ type: 'damage', amount: 1, target: 'each_opponent' }] }],
  }),
  c('Reckless Impulse', '{1}{R}', 2, 'Sorcery', 'Compre 2 cartas.', ['R'], { effects: [{ type: 'draw', count: 2 }] }),
  c('Strike It Rich', '{R}', 1, 'Sorcery', 'Crie uma ficha de Tesouro.', ['R'], {
    effects: [{ type: 'create_token', count: 1, name: 'Treasure', power: 0, toughness: 0, colors: [], isTreasure: true }],
  }),
];

// ---------- 2. GORECLAW (Mono-G Ramp / Stompy) ----------
const GORECLAW_COMMANDER = c(
  'Goreclaw, Terror of Qal Sisma',
  '{3}{G}',
  4,
  'Legendary Creature — Bear',
  'Suas criaturas ganham +1/+1 e atropelar até o fim do turno.',
  ['G'],
  {
    power: '4',
    toughness: '3',
    keywords: ['trample'],
    effects: [{ type: 'buff_until_eot', power: 1, toughness: 1, target: 'own_team', grantKeywords: ['trample'] }],
  },
);

const GORECLAW_GREEN_CARDS: CardDefinition[] = [
  c('Llanowar Elves', '{G}', 1, 'Creature — Elf Druid', '{T}: Adicione {G}.', ['G'], {
    power: '1',
    toughness: '1',
    effects: [{ type: 'mana_rock', manaAmount: 1, produces: ['G'] }],
  }),
  c('Elvish Mystic', '{G}', 1, 'Creature — Elf Druid', '{T}: Adicione {G}.', ['G'], {
    power: '1',
    toughness: '1',
    effects: [{ type: 'mana_rock', manaAmount: 1, produces: ['G'] }],
  }),
  c('Fyndhorn Elves', '{G}', 1, 'Creature — Elf Druid', '{T}: Adicione {G}.', ['G'], {
    power: '1',
    toughness: '1',
    effects: [{ type: 'mana_rock', manaAmount: 1, produces: ['G'] }],
  }),
  c('Rampant Growth', '{1}{G}', 2, 'Sorcery', 'Busque um terreno básico e coloque no campo virado.', ['G'], {
    effects: [{ type: 'ramp_land', count: 1, tapped: true }],
  }),
  c('Cultivate', '{2}{G}', 3, 'Sorcery', 'Busque até 2 terrenos básicos.', ['G'], {
    effects: [{ type: 'ramp_land', count: 2, tapped: true }],
  }),
  c("Kodama's Reach", '{2}{G}', 3, 'Sorcery', 'Busque até 2 terrenos básicos.', ['G'], {
    effects: [{ type: 'ramp_land', count: 2, tapped: true }],
  }),
  c("Nature's Lore", '{1}{G}', 2, 'Sorcery', 'Busque uma Floresta e coloque desvirada.', ['G'], {
    effects: [{ type: 'ramp_land', count: 1, tapped: false }],
  }),
  c('Three Visits', '{1}{G}', 2, 'Sorcery', 'Busque uma Floresta e coloque desvirada.', ['G'], {
    effects: [{ type: 'ramp_land', count: 1, tapped: false }],
  }),
  c('Explosive Vegetation', '{3}{G}', 4, 'Sorcery', 'Busque 2 terrenos básicos virados.', ['G'], {
    effects: [{ type: 'ramp_land', count: 2, tapped: true }],
  }),
  c('Skyshroud Claim', '{3}{G}', 4, 'Sorcery', 'Busque 2 Florestas desviradas.', ['G'], {
    effects: [{ type: 'ramp_land', count: 2, tapped: false }],
  }),
  c('Migration Path', '{3}{G}', 4, 'Sorcery', 'Busque 2 terrenos básicos virados.', ['G'], {
    effects: [{ type: 'ramp_land', count: 2, tapped: true }],
  }),
  c('Harmonize', '{2}{G}{G}', 4, 'Sorcery', 'Compre 3 cartas.', ['G'], { effects: [{ type: 'draw', count: 3 }] }),
  c("Rishkar's Expertise", '{4}{G}{G}', 6, 'Sorcery', 'Compre 3 cartas.', ['G'], { effects: [{ type: 'draw', count: 3 }] }),
  c('Shamanic Revelation', '{3}{G}{G}', 5, 'Sorcery', 'Compre cartas e ganhe vida.', ['G'], {
    effects: [{ type: 'draw', count: 2 }, { type: 'lifegain', amount: 4 }],
  }),
  c('Beast Within', '{2}{G}', 3, 'Instant', 'Destrua a permanente alvo.', ['G'], {
    effects: [{ type: 'destroy_creature', target: 'opponent_creature' }],
  }),
  c('Krosan Grip', '{2}{G}', 3, 'Instant', 'Destrua artefato ou encantamento alvo.', ['G'], {
    effects: [{ type: 'destroy_artifact_enchantment', target: 'opponent_permanent' }],
  }),
  c('Overwhelming Stampede', '{3}{G}{G}', 5, 'Sorcery', 'Suas criaturas ganham +4/+4 e atropelar até o fim do turno.', ['G'], {
    effects: [{ type: 'buff_until_eot', power: 4, toughness: 4, target: 'own_team', grantKeywords: ['trample'] }],
  }),
  c('Overrun', '{2}{G}{G}{G}', 5, 'Sorcery', 'Suas criaturas ganham +3/+3 e atropelar até o fim do turno.', ['G'], {
    effects: [{ type: 'buff_until_eot', power: 3, toughness: 3, target: 'own_team', grantKeywords: ['trample'] }],
  }),
  c("Garruk's Uprising", '{2}{G}', 3, 'Enchantment', 'Suas criaturas têm atropelar. Compre uma carta.', ['G'], {
    triggers: [{ timing: 'etb', effects: [{ type: 'draw', count: 1 }] }],
  }),
  c('Elemental Bond', '{2}{G}', 3, 'Enchantment', 'Compre uma carta.', ['G'], { effects: [{ type: 'draw', count: 1 }] }),
  c('Colossal Dreadmaw', '{4}{G}{G}', 6, 'Creature — Dinosaur', 'Atropelar.', ['G'], { power: '6', toughness: '6', keywords: ['trample'] }),
  c('Ghalta, Primal Hunger', '{10}{G}{G}', 12, 'Legendary Creature — Elder Dinosaur', 'Atropelar.', ['G'], { power: '12', toughness: '12', keywords: ['trample'] }),
  c('Carnage Tyrant', '{4}{G}{G}', 6, 'Creature — Dinosaur', 'Resistência a magia, atropelar.', ['G'], { power: '7', toughness: '6', keywords: ['hexproof', 'trample'] }),
  c('Gigantosaurus', '{G}{G}{G}{G}{G}', 5, 'Creature — Dinosaur', 'Gigante puro.', ['G'], { power: '10', toughness: '10' }),
  c('Steel Leaf Champion', '{G}{G}{G}', 3, 'Creature — Elf Knight', 'Não pode ser bloqueada por criaturas pequenas.', ['G'], { power: '5', toughness: '4' }),
  c('Questing Beast', '{2}{G}{G}', 4, 'Legendary Creature — Beast', 'Vigilância, toque mortífero, ímpeto.', ['G'], { power: '4', toughness: '4', keywords: ['vigilance', 'deathtouch', 'haste'] }),
  c('Rhonas the Indomitable', '{2}{G}', 3, 'Legendary Creature — God', 'Toque mortífero, indestrutível.', ['G'], { power: '5', toughness: '5', keywords: ['deathtouch', 'indestructible'] }),
  c('Terastodon', '{6}{G}{G}', 8, 'Creature — Elephant', 'Quando entra, destrói ameaça.', ['G'], {
    power: '9',
    toughness: '9',
    triggers: [{ timing: 'etb', effects: [{ type: 'destroy_creature', target: 'opponent_creature' }] }],
  }),
  c('Woodfall Primus', '{5}{G}{G}{G}', 8, 'Creature — Treefolk Shaman', 'Atropelar. Destrói permanente.', ['G'], {
    power: '6',
    toughness: '6',
    keywords: ['trample'],
    triggers: [{ timing: 'etb', effects: [{ type: 'destroy_artifact_enchantment', target: 'opponent_permanent' }] }],
  }),
  c('Acidic Slime', '{3}{G}{G}', 5, 'Creature — Ooze', 'Toque mortífero. Destrói artefato ou encantamento.', ['G'], {
    power: '2',
    toughness: '2',
    keywords: ['deathtouch'],
    triggers: [{ timing: 'etb', effects: [{ type: 'destroy_artifact_enchantment', target: 'opponent_permanent' }] }],
  }),
  c('Reclamation Sage', '{2}{G}', 3, 'Creature — Elf Shaman', 'Destrói artefato ou encantamento alvo.', ['G'], {
    power: '2',
    toughness: '1',
    triggers: [{ timing: 'etb', effects: [{ type: 'destroy_artifact_enchantment', target: 'opponent_permanent' }] }],
  }),
  c('Elder Gargaroth', '{3}{G}{G}', 5, 'Creature — Beast', 'Vigilância, alcance, atropelar.', ['G'], {
    power: '6',
    toughness: '6',
    keywords: ['vigilance', 'reach', 'trample'],
  }),
  c('Leatherback Baloth', '{G}{G}{G}', 3, 'Creature — Beast', 'Besta resistente.', ['G'], { power: '4', toughness: '5' }),
  c('Rampaging Baloths', '{4}{G}{G}', 6, 'Creature — Beast', 'Atropelar. Cria Fera 4/4.', ['G'], {
    power: '6',
    toughness: '6',
    keywords: ['trample'],
  }),
  c('Avenger of Zendikar', '{5}{G}{G}', 7, 'Creature — Elemental', 'Cria fichas Planta.', ['G'], {
    power: '5',
    toughness: '5',
    triggers: [{ timing: 'etb', effects: [{ type: 'create_token', count: 3, name: 'Plant', power: 0, toughness: 1, colors: ['G'] }] }],
  }),
  c('Thragtusk', '{4}{G}', 5, 'Creature — Beast', 'Quando entra, ganhe 5 de vida.', ['G'], {
    power: '5',
    toughness: '3',
    triggers: [{ timing: 'etb', effects: [{ type: 'lifegain', amount: 5 }] }],
  }),
  c('Pelakka Wurm', '{4}{G}{G}{G}', 7, 'Creature — Wurm', 'Atropelar. Ganhe 7 de vida.', ['G'], {
    power: '7',
    toughness: '7',
    keywords: ['trample'],
    triggers: [{ timing: 'etb', effects: [{ type: 'lifegain', amount: 7 }] }],
  }),
  c('Silklash Spider', '{3}{G}{G}', 5, 'Creature — Spider', 'Alcance.', ['G'], { power: '2', toughness: '7', keywords: ['reach'] }),
  c('Giant Spider', '{3}{G}', 4, 'Creature — Spider', 'Alcance.', ['G'], { power: '2', toughness: '4', keywords: ['reach'] }),
  c('Courser of Kruphix', '{1}{G}{G}', 3, 'Enchantment Creature — Centaur', 'Ganhe 2 de vida.', ['G'], {
    power: '2',
    toughness: '4',
    effects: [{ type: 'lifegain', amount: 2 }],
  }),
  c('Ranging Raptors', '{2}{G}', 3, 'Creature — Dinosaur', 'Busque um terreno básico.', ['G'], {
    power: '2',
    toughness: '3',
    effects: [{ type: 'ramp_land', count: 1, tapped: true }],
  }),
  c('Aggressive Mammoth', '{3}{G}{G}{G}', 6, 'Creature — Elephant', 'Atropelar.', ['G'], { power: '8', toughness: '8', keywords: ['trample'] }),
  c('Surrak, the Hunt Caller', '{2}{G}{G}', 4, 'Legendary Creature — Human Warrior', 'Concede ímpeto.', ['G'], {
    power: '5',
    toughness: '4',
    keywords: ['haste'],
    effects: [{ type: 'buff_until_eot', power: 0, toughness: 0, target: 'own_creature', grantKeywords: ['haste'] }],
  }),
  c('Llanowar Tribe', '{G}{G}{G}', 3, 'Creature — Elf Druid', '{T}: Adicione {G}{G}{G}.', ['G'], {
    power: '3',
    toughness: '3',
    effects: [{ type: 'mana_rock', manaAmount: 3, produces: ['G'] }],
  }),
  c('Beast Whisperer', '{2}{G}{G}', 4, 'Creature — Elf Druid', 'Compre uma carta.', ['G'], {
    power: '2',
    toughness: '3',
    effects: [{ type: 'draw', count: 1 }],
  }),
];

// ---------- 3. TEYSA KARLOV (W/B Aristocrats / Tokens) ----------
const TEYSA_COMMANDER = c(
  'Teysa Karlov',
  '{2}{W}{B}',
  4,
  'Legendary Creature — Human Advisor',
  'Suas fichas de criatura têm vigilância e vínculo com a vida.',
  ['W', 'B'],
  {
    power: '2',
    toughness: '4',
  },
);

const TEYSA_WB_CARDS: CardDefinition[] = [
  c('Swords to Plowshares', '{W}', 1, 'Instant', 'Exile/destrua criatura alvo.', ['W'], {
    effects: [{ type: 'destroy_creature', target: 'opponent_creature' }],
  }),
  c('Path to Exile', '{W}', 1, 'Instant', 'Exile/destrua criatura alvo.', ['W'], {
    effects: [{ type: 'destroy_creature', target: 'opponent_creature' }],
  }),
  c('Mortify', '{1}{W}{B}', 3, 'Instant', 'Destrua criatura ou encantamento alvo.', ['W', 'B'], {
    effects: [{ type: 'destroy_creature', target: 'opponent_creature' }],
  }),
  c('Despark', '{W}{B}', 2, 'Instant', 'Exile artefato ou encantamento de oponente.', ['W', 'B'], {
    effects: [{ type: 'destroy_artifact_enchantment', target: 'opponent_permanent' }],
  }),
  c('Vindicate', '{1}{W}{B}', 3, 'Sorcery', 'Destrua a permanente alvo.', ['W', 'B'], {
    effects: [{ type: 'destroy_creature', target: 'opponent_creature' }],
  }),
  c('Utter End', '{2}{W}{B}', 4, 'Instant', 'Exile permanente não-terreno alvo.', ['W', 'B'], {
    effects: [{ type: 'destroy_artifact_enchantment', target: 'opponent_permanent' }],
  }),
  c('Go for the Throat', '{1}{B}', 2, 'Instant', 'Destrua criatura alvo não-artefato.', ['B'], {
    effects: [{ type: 'destroy_creature', target: 'opponent_creature' }],
  }),
  c('Infernal Grasp', '{1}{B}', 2, 'Instant', 'Destrua criatura alvo.', ['B'], {
    effects: [{ type: 'destroy_creature', target: 'opponent_creature' }],
  }),
  c('Wrath of God', '{2}{W}{W}', 4, 'Sorcery', 'Destrua todas as criaturas.', ['W'], { effects: [{ type: 'board_wipe' }] }),
  c('Damnation', '{2}{B}{B}', 4, 'Sorcery', 'Destrua todas as criaturas.', ['B'], { effects: [{ type: 'board_wipe' }] }),
  c('Fumigate', '{3}{W}{W}', 5, 'Sorcery', 'Destrua todas as criaturas e ganhe vida.', ['W'], {
    effects: [{ type: 'board_wipe' }, { type: 'lifegain', amount: 4 }],
  }),
  c('Lingering Souls', '{2}{W}', 3, 'Sorcery', 'Crie duas fichas Espírito 1/1 com voar.', ['W'], {
    effects: [{ type: 'create_token', count: 2, name: 'Spirit', power: 1, toughness: 1, colors: ['W'], keywords: ['flying'] }],
  }),
  c('Spectral Procession', '{2}{W}{W}', 4, 'Sorcery', 'Crie três fichas Espírito 1/1 com voar.', ['W'], {
    effects: [{ type: 'create_token', count: 3, name: 'Spirit', power: 1, toughness: 1, colors: ['W'], keywords: ['flying'] }],
  }),
  c('Midnight Haunting', '{2}{W}', 3, 'Instant', 'Crie duas fichas Espírito 1/1 com voar.', ['W'], {
    effects: [{ type: 'create_token', count: 2, name: 'Spirit', power: 1, toughness: 1, colors: ['W'], keywords: ['flying'] }],
  }),
  c('Raise the Alarm', '{1}{W}', 2, 'Instant', 'Crie duas fichas Soldado 1/1.', ['W'], {
    effects: [{ type: 'create_token', count: 2, name: 'Soldier', power: 1, toughness: 1, colors: ['W'] }],
  }),
  c('Secure the Wastes', '{3}{W}', 4, 'Instant', 'Crie 3 fichas Guerreiro 1/1.', ['W'], {
    effects: [{ type: 'create_token', count: 3, name: 'Warrior', power: 1, toughness: 1, colors: ['W'] }],
  }),
  c('Blood Artist', '{1}{B}', 2, 'Creature — Vampire', 'Drena cada oponente.', ['B'], {
    power: '0',
    toughness: '1',
    triggers: [{ timing: 'dies', effects: [{ type: 'drain', amount: 2, target: 'each_opponent' }] }],
  }),
  c('Zulaport Cutthroat', '{1}{B}', 2, 'Creature — Human Rogue Ally', 'Drena cada oponente.', ['B'], {
    power: '1',
    toughness: '1',
    triggers: [{ timing: 'dies', effects: [{ type: 'drain', amount: 2, target: 'each_opponent' }] }],
  }),
  c('Cruel Celebrant', '{W}{B}', 2, 'Creature — Vampire', 'Drena cada oponente.', ['W', 'B'], {
    power: '1',
    toughness: '2',
    triggers: [{ timing: 'dies', effects: [{ type: 'drain', amount: 2, target: 'each_opponent' }] }],
  }),
  c('Bastion of Remembrance', '{2}{B}', 3, 'Enchantment', 'Crie ficha 1/1. Drena oponentes.', ['B'], {
    triggers: [
      { timing: 'etb', effects: [{ type: 'create_token', count: 1, name: 'Human', power: 1, toughness: 1, colors: ['W'] }] },
      { timing: 'dies', effects: [{ type: 'drain', amount: 1, target: 'each_opponent' }] },
    ],
  }),
  c('Doomed Traveler', '{W}', 1, 'Creature — Human Soldier', 'Quando morre, cria Espírito 1/1 com voar.', ['W'], {
    power: '1',
    toughness: '1',
  }),
  c('Ministrant of Obligation', '{2}{W}', 3, 'Creature — Human Cleric', 'Vida pós-morte 2.', ['W'], {
    power: '2',
    toughness: '1',
  }),
  c('Orzhov Enforcer', '{1}{B}', 2, 'Creature — Human Rogue', 'Toque mortífero.', ['B'], { power: '1', toughness: '2', keywords: ['deathtouch'] }),
  c('Tithe Taker', '{1}{W}', 2, 'Creature — Human Soldier', 'Cria pressão e ficha Espírito.', ['W'], {
    power: '2',
    toughness: '1',
  }),
  c('Imperious Oligarch', '{W}{B}', 2, 'Creature — Human Cleric', 'Vigilância.', ['W', 'B'], { power: '2', toughness: '1', keywords: ['vigilance'] }),
  c('Hunted Witness', '{W}', 1, 'Creature — Human', 'Cria Soldado 1/1.', ['W'], {
    power: '1',
    toughness: '1',
  }),
  c('Vampire Nighthawk', '{1}{B}{B}', 3, 'Creature — Vampire Shaman', 'Voar, toque mortífero, vínculo com a vida.', ['B'], {
    power: '2',
    toughness: '3',
    keywords: ['flying', 'deathtouch', 'lifelink'],
  }),
  c('Serra Angel', '{3}{W}{W}', 5, 'Creature — Angel', 'Voar, vigilância.', ['W'], {
    power: '4',
    toughness: '4',
    keywords: ['flying', 'vigilance'],
  }),
  c('Sun Titan', '{4}{W}{W}', 6, 'Creature — Giant', 'Vigilância.', ['W'], { power: '6', toughness: '6', keywords: ['vigilance'] }),
  c('Grave Titan', '{4}{B}{B}', 6, 'Creature — Giant', 'Toque mortífero. Cria dois Zumbis 2/2.', ['B'], {
    power: '6',
    toughness: '6',
    keywords: ['deathtouch'],
    triggers: [{ timing: 'etb', effects: [{ type: 'create_token', count: 2, name: 'Zombie', power: 2, toughness: 2, colors: ['B'] }] }],
  }),
  c('Elenda, the Dusk Rose', '{2}{W}{B}', 4, 'Legendary Creature — Vampire Knight', 'Vínculo com a vida.', ['W', 'B'], {
    power: '1',
    toughness: '1',
    keywords: ['lifelink'],
  }),
  c('Kambal, Consul of Allocation', '{1}{W}{B}', 3, 'Legendary Creature — Human Advisor', 'Drena oponentes.', ['W', 'B'], {
    power: '2',
    toughness: '3',
    effects: [{ type: 'drain', amount: 2, target: 'each_opponent' }],
  }),
  c("Drana's Emissary", '{1}{W}{B}', 3, 'Creature — Vampire Cleric', 'Voar. Drena oponentes.', ['W', 'B'], {
    power: '2',
    toughness: '2',
    keywords: ['flying'],
    effects: [{ type: 'drain', amount: 1, target: 'each_opponent' }],
  }),
  c('Read the Bones', '{2}{B}', 3, 'Sorcery', 'Compre 2 cartas.', ['B'], { effects: [{ type: 'draw', count: 2 }] }),
  c('Sign in Blood', '{B}{B}', 2, 'Sorcery', 'Compre 2 cartas.', ['B'], { effects: [{ type: 'draw', count: 2 }] }),
  c("Night's Whisper", '{1}{B}', 2, 'Sorcery', 'Compre 2 cartas.', ['B'], { effects: [{ type: 'draw', count: 2 }] }),
  c('Orzhov Signet', '{2}', 2, 'Artifact', '{1}, {T}: Adicione {W}{B}.', ['W', 'B'], {
    effects: [{ type: 'mana_rock', manaAmount: 1, produces: ['W', 'B'] }],
  }),
  c('Talisman of Hierarchy', '{2}', 2, 'Artifact', '{T}: Adicione {C}, {W} ou {B}.', ['W', 'B'], {
    effects: [{ type: 'mana_rock', manaAmount: 1, produces: ['W', 'B'] }],
  }),
  c('Blighted Steppe', '', 0, 'Land', 'Terreno utilitário.', []),
  c('Orzhov Basilica', '', 0, 'Land', 'Entra virada. Produz {W}{B}.', ['W', 'B']),
  c('Scoured Barrens', '', 0, 'Land', 'Entra virada. Ganhe 1 de vida.', ['W', 'B']),
  c('Caves of Koilos', '', 0, 'Land', 'Produz {C}, {W} ou {B}.', ['W', 'B']),
  c('Shineshadow Snarl', '', 0, 'Land', 'Produz {W} ou {B}.', ['W', 'B']),
  c('Temple of Silence', '', 0, 'Land', 'Entra virada. Vidência 1.', ['W', 'B']),
  c('Intangible Virtue', '{1}{W}', 2, 'Enchantment', 'Suas fichas recebem +1/+1 e vigilância.', ['W'], {
    effects: [{ type: 'add_counters', counter: '+1/+1', count: 1, target: 'own_team' }],
  }),
];

// ---------- 4. TALRAND (Mono-U Controle / Spellslinger) ----------
const TALRAND_COMMANDER = c(
  'Talrand, Sky Summoner',
  '{2}{U}{U}',
  4,
  'Legendary Creature — Merfolk Wizard',
  'Crie fichas de Draconete azul 2/2 com voar.',
  ['U'],
  {
    power: '2',
    toughness: '2',
  },
);

const TALRAND_BLUE_CARDS: CardDefinition[] = [
  c('Opt', '{U}', 1, 'Instant', 'Vidência 1. Compre 1 carta.', ['U'], {
    effects: [{ type: 'draw', count: 1 }],
  }),
  c('Consider', '{U}', 1, 'Instant', 'Compre 1 carta.', ['U'], { effects: [{ type: 'draw', count: 1 }] }),
  c('Ponder', '{U}', 1, 'Sorcery', 'Compre 1 carta.', ['U'], { effects: [{ type: 'draw', count: 1 }] }),
  c('Preordain', '{U}', 1, 'Sorcery', 'Compre 1 carta.', ['U'], { effects: [{ type: 'draw', count: 1 }] }),
  c('Brainstorm', '{U}', 1, 'Instant', 'Compre 2 cartas.', ['U'], { effects: [{ type: 'draw', count: 2 }] }),
  c('Serum Visions', '{U}', 1, 'Sorcery', 'Compre 1 carta.', ['U'], { effects: [{ type: 'draw', count: 1 }] }),
  c('Chart a Course', '{1}{U}', 2, 'Sorcery', 'Compre 2 cartas.', ['U'], { effects: [{ type: 'draw', count: 2 }] }),
  c('Divination', '{2}{U}', 3, 'Sorcery', 'Compre 2 cartas.', ['U'], { effects: [{ type: 'draw', count: 2 }] }),
  c('Quick Study', '{2}{U}', 3, 'Instant', 'Compre 2 cartas.', ['U'], { effects: [{ type: 'draw', count: 2 }] }),
  c('Fact or Fiction', '{3}{U}', 4, 'Instant', 'Compre 3 cartas.', ['U'], { effects: [{ type: 'draw', count: 3 }] }),
  c('Concentrate', '{2}{U}{U}', 4, 'Sorcery', 'Compre 3 cartas.', ['U'], { effects: [{ type: 'draw', count: 3 }] }),
  c('Opportunity', '{4}{U}{U}', 6, 'Instant', 'Compre 4 cartas.', ['U'], { effects: [{ type: 'draw', count: 4 }] }),
  c('Counterspell', '{U}{U}', 2, 'Instant', 'Anula a mágica alvo. (Assistido na mesa.)', ['U']),
  c('Negate', '{1}{U}', 2, 'Instant', 'Anula mágica não-criatura.', ['U']),
  c('Arcane Denial', '{1}{U}', 2, 'Instant', 'Compre 1 carta.', ['U'], { effects: [{ type: 'draw', count: 1 }] }),
  c('Cancel', '{1}{U}{U}', 3, 'Instant', 'Anula mágica alvo. (Assistido na mesa.)', ['U'], {
    effects: [{ type: 'bounce', target: 'opponent_creature' }],
  }),
  c('Mana Leak', '{1}{U}', 2, 'Instant', 'Anula mágica alvo. (Assistido na mesa.)', ['U'], {
    effects: [{ type: 'bounce', target: 'opponent_creature' }],
  }),
  c('Essence Scatter', '{1}{U}', 2, 'Instant', 'Anula mágica de criatura.', ['U'], {
    effects: [{ type: 'bounce', target: 'opponent_creature' }],
  }),
  c('Unsummon', '{U}', 1, 'Instant', 'Devolve criatura alvo para a mão do dono.', ['U'], {
    effects: [{ type: 'bounce', target: 'opponent_creature' }],
  }),
  c('Pongify', '{U}', 1, 'Instant', 'Destrua criatura alvo.', ['U'], {
    effects: [{ type: 'destroy_creature', target: 'opponent_creature' }],
  }),
  c('Rapid Hybridization', '{U}', 1, 'Instant', 'Destrua criatura alvo.', ['U'], {
    effects: [{ type: 'destroy_creature', target: 'opponent_creature' }],
  }),
  c('Reality Shift', '{1}{U}', 2, 'Instant', 'Exile/destrua criatura alvo.', ['U'], {
    effects: [{ type: 'destroy_creature', target: 'opponent_creature' }],
  }),
  c('Aetherize', '{3}{U}', 4, 'Instant', 'Devolve criaturas dos oponentes para a mão.', ['U'], {
    effects: [{ type: 'bounce', target: 'all_opponent_creatures' }],
  }),
  c('Cyclonic Rift', '{1}{U}', 2, 'Instant', 'Devolve criaturas dos oponentes para a mão.', ['U'], {
    effects: [{ type: 'bounce', target: 'all_opponent_creatures' }],
  }),
  c('Murmuring Mystic', '{3}{U}', 4, 'Creature — Human Wizard', 'Cria fichas Ave 1/1 com voar.', ['U'], {
    power: '1',
    toughness: '5',
  }),
  c('Docent of Perfection', '{3}{U}{U}', 5, 'Creature — Insect Horror', 'Voar. Cria Magos 1/1.', ['U'], {
    power: '5',
    toughness: '4',
    keywords: ['flying'],
  }),
  c('Baral, Chief of Compliance', '{1}{U}', 2, 'Legendary Creature — Human Wizard', 'Gera vantagem de mana azul.', ['U'], {
    power: '1',
    toughness: '3',
    effects: [{ type: 'mana_rock', manaAmount: 1, produces: ['U'] }],
  }),
  c('Haughty Djinn', '{1}{U}{U}', 3, 'Creature — Djinn', 'Voar. Suas instantâneas e feitiços custam menos.', ['U'], {
    power: '0',
    toughness: '4',
    keywords: ['flying'],
    effects: [{ type: 'mana_rock', manaAmount: 1, produces: ['U'] }],
  }),
  c('Delver of Secrets', '{U}', 1, 'Creature — Human Wizard', 'Mago de tempo.', ['U'], { power: '1', toughness: '1' }),
  c('Archmage Emeritus', '{2}{U}{U}', 4, 'Creature — Human Wizard', 'Compre cartas ao conjurar.', ['U'], {
    power: '2',
    toughness: '2',
    effects: [{ type: 'draw', count: 2 }],
  }),
  c('Stormwing Entity', '{3}{U}{U}', 5, 'Creature — Elemental', 'Voar.', ['U'], { power: '3', toughness: '3', keywords: ['flying'] }),
  c('Sphinx of Foresight', '{2}{U}{U}', 4, 'Creature — Sphinx', 'Voar.', ['U'], { power: '4', toughness: '4', keywords: ['flying'] }),
  c('Mulldrifter', '{4}{U}', 5, 'Creature — Elemental', 'Voar. Compre 2 cartas.', ['U'], {
    power: '2',
    toughness: '2',
    keywords: ['flying'],
    triggers: [{ timing: 'etb', effects: [{ type: 'draw', count: 2 }] }],
  }),
  c('Cloudkin Seer', '{2}{U}', 3, 'Creature — Elemental Wizard', 'Voar. Compre 1 carta.', ['U'], {
    power: '2',
    toughness: '1',
    keywords: ['flying'],
    triggers: [{ timing: 'etb', effects: [{ type: 'draw', count: 1 }] }],
  }),
  c('Aethersnipe', '{5}{U}', 6, 'Creature — Elemental', 'Devolve criatura alvo para a mão.', ['U'], {
    power: '4',
    toughness: '4',
    triggers: [{ timing: 'etb', effects: [{ type: 'bounce', target: 'opponent_creature' }] }],
  }),
  c('Winged Words', '{2}{U}', 3, 'Sorcery', 'Compre 2 cartas.', ['U'], { effects: [{ type: 'draw', count: 2 }] }),
  c('Think Twice', '{1}{U}', 2, 'Instant', 'Compre 1 carta.', ['U'], { effects: [{ type: 'draw', count: 1 }] }),
  c('Impulse', '{1}{U}', 2, 'Instant', 'Compre 1 carta.', ['U'], { effects: [{ type: 'draw', count: 1 }] }),
  c('Snap', '{1}{U}', 2, 'Instant', 'Devolve criatura alvo para a mão.', ['U'], {
    effects: [{ type: 'bounce', target: 'opponent_creature' }],
  }),
  c('Sapphire Medallion', '{2}', 2, 'Artifact', 'Suas mágicas azuis custam menos.', [], {
    effects: [{ type: 'mana_rock', manaAmount: 1, produces: ['U'] }],
  }),
  c('High Tide', '{U}', 1, 'Instant', 'Até o fim do turno, Ilhas viradas geram {U} adicional.', ['U']),
  c('Wind Drake', '{2}{U}', 3, 'Creature — Drake', 'Voar.', ['U'], { power: '2', toughness: '2', keywords: ['flying'] }),
  c('Snapping Drake', '{3}{U}', 4, 'Creature — Drake', 'Voar.', ['U'], { power: '3', toughness: '2', keywords: ['flying'] }),
  c('Drake Haven', '{2}{U}', 3, 'Enchantment', 'Cria ficha Draconete 2/2 com voar.', ['U']),
  c('Favorable Winds', '{1}{U}', 2, 'Enchantment', 'Criaturas com voar recebem +1/+1.', ['U'], {
    effects: [{ type: 'add_counters', counter: '+1/+1', count: 1, target: 'own_team' }],
  }),
];

function buildStarterDeck(params: {
  id: string;
  name: string;
  archetype: string;
  description: string;
  commander: CardDefinition;
  specificCards: CardDefinition[];
  sharedSlice: number;
  basics: Array<{ def: CardDefinition; count: number }>;
}): SavedDeck {
  const definitions: Record<string, CardDefinition> = {};
  definitions[params.commander.id] = params.commander;

  const entries: Array<{ definitionId: string; quantity: number }> = [];
  const seenNames = new Set<string>([params.commander.name.toLowerCase()]);

  const pushCard = (def: CardDefinition, qty: number) => {
    definitions[def.id] = def;
    entries.push({ definitionId: def.id, quantity: qty });
  };

  for (const b of params.basics) {
    pushCard(b.def, b.count);
  }

  for (const card of params.specificCards) {
    const key = card.name.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    pushCard(card, 1);
  }

  const currentCount = () => entries.reduce((sum, e) => sum + e.quantity, 0);
  const sharedPool = SHARED_COLORLESS.slice(0, Math.max(params.sharedSlice, SHARED_COLORLESS.length));
  for (const card of sharedPool) {
    if (currentCount() >= 99) break;
    const key = card.name.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    pushCard(card, 1);
  }

  return {
    id: params.id,
    name: params.name,
    archetype: params.archetype,
    description: params.description,
    isStarter: true,
    commanderId: params.commander.id,
    entries,
    definitions,
    updatedAt: 0,
  };
}

export const STARTER_DECKS: SavedDeck[] = [
  buildStarterDeck({
    id: 'starter-krenko',
    name: 'Fúria de Krenko',
    archetype: 'Aggro / Tokens',
    description: 'Deck Mono-Vermelho agressivo focado em hordas de Goblins, Tesouros e pressão rápida.',
    commander: KRENKO_COMMANDER,
    specificCards: KRENKO_RED_CARDS,
    sharedSlice: 18,
    basics: [{ def: BASICS.mountain, count: 36 }],
  }),
  buildStarterDeck({
    id: 'starter-goreclaw',
    name: 'Titãs de Goreclaw',
    archetype: 'Ramp / Stompy',
    description: 'Deck Mono-Verde de aceleração de mana e criaturas gigantes com Atropelar e Indestrutível.',
    commander: GORECLAW_COMMANDER,
    specificCards: GORECLAW_GREEN_CARDS,
    sharedSlice: 18,
    basics: [{ def: BASICS.forest, count: 36 }],
  }),
  buildStarterDeck({
    id: 'starter-teysa',
    name: 'Legião de Teysa',
    archetype: 'Aristocrats / Tokens',
    description: 'Deck Orzhov (W/B) com fichas voadoras, remoções eficientes e dreno de vida.',
    commander: TEYSA_COMMANDER,
    specificCards: TEYSA_WB_CARDS,
    sharedSlice: 18,
    basics: [
      { def: BASICS.plains, count: 18 },
      { def: BASICS.swamp, count: 18 },
    ],
  }),
  buildStarterDeck({
    id: 'starter-talrand',
    name: 'Tempestade de Talrand',
    archetype: 'Controle / Spellslinger',
    description: 'Deck Mono-Azul focado em compra de cartas, bounce e exército de Draconetes com Voar.',
    commander: TALRAND_COMMANDER,
    specificCards: TALRAND_BLUE_CARDS,
    sharedSlice: 18,
    basics: [{ def: BASICS.island, count: 36 }],
  }),
];

export const STARTER_CARD_CATALOG: Record<string, CardDefinition> = (() => {
  const catalog: Record<string, CardDefinition> = {};
  for (const deck of STARTER_DECKS) {
    for (const [id, def] of Object.entries(deck.definitions)) {
      catalog[id] = def;
    }
  }
  return catalog;
})();

export function getStarterDeckById(id: string): SavedDeck | undefined {
  return STARTER_DECKS.find((d) => d.id === id);
}

/**
 * Collects deduplicated Scryfall identifiers for starter deck cards that do not yet have WebP images.
 */
export function getStarterDeckIdentifiers(deckIds?: string[]): ScryfallIdentifier[] {
  const filterSet = deckIds ? new Set(deckIds) : null;
  const seen = new Set<string>();
  const identifiers: ScryfallIdentifier[] = [];

  for (const deck of STARTER_DECKS) {
    if (filterSet && !filterSet.has(deck.id)) continue;
    for (const def of Object.values(deck.definitions)) {
      if (hasWebpImages(def)) continue;
      const key = normalizeCardId(def.name);
      if (seen.has(key)) continue;
      seen.add(key);
      identifiers.push({ name: def.name });
    }
  }

  return identifiers;
}

/**
 * Applies resolved Scryfall WebP card definitions onto starter decks and the shared starter catalog,
 * preserving each card's original `id` and structured bot `effects`.
 */
export function applyResolvedCardsToStarterDecks(
  cardsByKey: Map<string, CardDefinition>,
  deckIds?: string[],
): number {
  const filterSet = deckIds ? new Set(deckIds) : null;
  let updated = 0;

  for (const deck of STARTER_DECKS) {
    if (filterSet && !filterSet.has(deck.id)) continue;
    for (const [id, def] of Object.entries(deck.definitions)) {
      const fetched = cardsByKey.get(normalizeCardId(def.name)) ?? cardsByKey.get(id);
      if (!fetched || fetched.isFallback || !hasWebpImages(fetched)) continue;
      const merged = mergeScryfallCardData(fetched, def);
      deck.definitions[id] = merged;
      STARTER_CARD_CATALOG[id] = merged;
      updated += 1;
    }
  }

  return updated;
}
