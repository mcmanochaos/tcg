import type {
  LorcanaCardDefinition,
  LorcanaCardType,
  LorcanaInk,
  LorcanaKeyword,
  LorcanaOnPlayEffect,
  LorcanaSavedDeck,
} from './types.ts';

/**
 * LEGADO: os 3 starter decks saíram da vitrine em dez/2026 — os decks
 * principais do Lorcana são os 5 do meta Core Constructed
 * (metaDecks.ts), como no Gundam/One Piece. Estes ficam só para
 * compatibilidade (ids antigos em salas/links, catálogo de importação)
 * e como fixture dos testes do motor; não são listados na home nem na
 * página de decks. Decks salvos de usuários são independentes.
 */

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function makeCard(params: {
  name: string;
  version?: string;
  ink: LorcanaInk;
  inkable: boolean;
  cost: number;
  type: LorcanaCardType;
  classifications: string[];
  strength?: number;
  willpower?: number;
  lore?: number;
  moveCost?: number;
  keywords?: LorcanaKeyword[];
  keywordValues?: Partial<Record<'challenger' | 'resist' | 'singer' | 'shift', number>>;
  text: string;
  onPlayEffect?: LorcanaOnPlayEffect;
}): LorcanaCardDefinition {
  const fullName = params.version ? `${params.name} - ${params.version}` : params.name;
  return {
    id: `lor-${slug(fullName)}`,
    name: params.name,
    version: params.version,
    fullName,
    ink: params.ink,
    inkable: params.inkable,
    cost: params.cost,
    type: params.type,
    classifications: params.classifications,
    strength: params.strength,
    willpower: params.willpower,
    lore: params.lore,
    moveCost: params.moveCost,
    keywords: params.keywords ?? [],
    keywordValues: params.keywordValues,
    text: params.text,
    onPlayEffect: params.onPlayEffect,
  };
}

// ---------- Deck 1: Amber / Amethyst — Reino Encantado ----------
const AMBER_AMETHYST_CARDS: Array<{ card: LorcanaCardDefinition; qty: number }> = [
  {
    qty: 4,
    card: makeCard({
      name: 'Mickey Mouse',
      version: 'True Friend',
      ink: 'Amber',
      inkable: true,
      cost: 3,
      type: 'Character',
      classifications: ['Storyborn', 'Hero'],
      strength: 3,
      willpower: 3,
      lore: 2,
      text: 'Sem habilidades (vanilla).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Cinderella',
      version: 'Gentle and Kind',
      ink: 'Amber',
      inkable: true,
      cost: 4,
      type: 'Character',
      classifications: ['Storyborn', 'Hero', 'Princess'],
      strength: 2,
      willpower: 5,
      lore: 2,
      keywords: ['singer'],
      keywordValues: { singer: 5 },
      text: 'Singer 5. Ativar (virar): remove até 3 de dano de uma Princesa aliada.',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Simba',
      version: 'Protective Cub',
      ink: 'Amber',
      inkable: true,
      cost: 2,
      type: 'Character',
      classifications: ['Storyborn', 'Hero', 'Prince'],
      strength: 2,
      willpower: 3,
      lore: 1,
      keywords: ['bodyguard'],
      text: 'Bodyguard (Pode entrar virado; oponentes devem desafiá-lo antes de outros Characters).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Goofy',
      version: 'Musketeer',
      ink: 'Amber',
      inkable: true,
      cost: 5,
      type: 'Character',
      classifications: ['Dreamborn', 'Hero', 'Musketeer'],
      strength: 3,
      willpower: 6,
      lore: 1,
      keywords: ['bodyguard'],
      text: 'Bodyguard. Ao entrar, remove até 2 de dano de cada Musketeer aliado.',
      onPlayEffect: { type: 'heal', amount: 2 },
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Lilo',
      version: 'Making a Wish',
      ink: 'Amber',
      inkable: false,
      cost: 1,
      type: 'Character',
      classifications: ['Storyborn', 'Hero'],
      strength: 1,
      willpower: 1,
      lore: 2,
      text: 'Aceleração agressiva de Lore desde o turno 2.',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Rapunzel',
      version: 'Gifted with Healing',
      ink: 'Amber',
      inkable: true,
      cost: 4,
      type: 'Character',
      classifications: ['Storyborn', 'Hero', 'Princess'],
      strength: 1,
      willpower: 5,
      lore: 2,
      text: 'Ao entrar, remove até 3 de dano de um Character aliado e compra 1 carta para cada dano removido (compra não automatizada).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Maleficent',
      version: 'Sorceress',
      ink: 'Amethyst',
      inkable: true,
      cost: 3,
      type: 'Character',
      classifications: ['Storyborn', 'Villain', 'Sorcerer'],
      strength: 2,
      willpower: 2,
      lore: 1,
      text: 'Cast My Spell! Ao entrar em jogo, compre 1 carta.',
      onPlayEffect: { type: 'draw', count: 1 },
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Elsa',
      version: 'Snow Queen',
      ink: 'Amethyst',
      inkable: true,
      cost: 3,
      type: 'Character',
      classifications: ['Dreamborn', 'Hero', 'Queen', 'Sorcerer'],
      strength: 2,
      willpower: 3,
      lore: 1,
      text: 'Ativar (virar): vira (exert) um Character oponente alvo (não automatizado).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Pascal',
      version: "Rapunzel's Companion",
      ink: 'Amethyst',
      inkable: true,
      cost: 1,
      type: 'Character',
      classifications: ['Storyborn', 'Ally'],
      strength: 1,
      willpower: 1,
      lore: 1,
      text: 'Camouflage: enquanto você tiver outro Character em jogo, ganha Evasive.',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Friends on the Other Side',
      ink: 'Amethyst',
      inkable: true,
      cost: 3,
      type: 'Song',
      classifications: ['Song'],
      text: 'Compre 2 cartas.',
      onPlayEffect: { type: 'draw', count: 2 },
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Be Our Guest',
      ink: 'Amber',
      inkable: true,
      cost: 2,
      type: 'Song',
      classifications: ['Song'],
      text: 'Olhe as 4 cartas do topo do deck; coloque 1 na mão e o restante no fundo.',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'The Queen',
      version: 'Commanding Presence',
      ink: 'Amber',
      inkable: true,
      cost: 5,
      type: 'Character',
      classifications: ['Floodborn', 'Villain', 'Queen'],
      strength: 4,
      willpower: 3,
      lore: 2,
      keywords: ['shift'],
      keywordValues: { shift: 2 },
      text: 'Shift 2. Ao fazer Quest, um Character oponente ganha -4 de Força e um Character ganha +4 de Força até o fim do turno (só o +4 é automatizado).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Magic Broom',
      version: 'Bucket Brigade',
      ink: 'Amethyst',
      inkable: true,
      cost: 2,
      type: 'Character',
      classifications: ['Dreamborn', 'Broom'],
      strength: 2,
      willpower: 2,
      lore: 1,
      text: 'Ao entrar, você pode embaralhar uma carta de um Discard no deck do dono (não automatizado).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Lantern',
      ink: 'Amber',
      inkable: false,
      cost: 2,
      type: 'Item',
      classifications: ['Item'],
      text: 'Ativar (virar): você paga 1 Ink a menos pelo próximo Character que jogar neste turno (não automatizado).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: "The Queen's Castle",
      version: 'Mirror Chamber',
      ink: 'Amethyst',
      inkable: true,
      cost: 4,
      type: 'Location',
      classifications: ['Location'],
      willpower: 7,
      lore: 2,
      moveCost: 1,
      text: 'Location: +2 Lore na fase Set. No início do seu turno, para cada Character aqui, você pode comprar 1 carta (compra não automatizada).',
    }),
  },
];

// ---------- Deck 2: Ruby / Emerald — Chama & Astúcia ----------
const RUBY_EMERALD_CARDS: Array<{ card: LorcanaCardDefinition; qty: number }> = [
  {
    qty: 4,
    card: makeCard({
      name: 'Maui',
      version: 'Hero to All',
      ink: 'Ruby',
      inkable: true,
      cost: 5,
      type: 'Character',
      classifications: ['Storyborn', 'Hero', 'Deity'],
      strength: 6,
      willpower: 5,
      lore: 0,
      keywords: ['rush', 'reckless'],
      text: 'Rush (Pode desafiar no turno em que entra). Reckless (Não pode fazer Quest).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Aladdin',
      version: 'Street Rat',
      ink: 'Ruby',
      inkable: true,
      cost: 3,
      type: 'Character',
      classifications: ['Storyborn', 'Hero'],
      strength: 2,
      willpower: 2,
      lore: 1,
      text: 'Ao entrar, cada oponente perde 1 Lore.',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Mulan',
      version: 'Imperial Soldier',
      ink: 'Ruby',
      inkable: true,
      cost: 5,
      type: 'Character',
      classifications: ['Storyborn', 'Hero', 'Princess'],
      strength: 4,
      willpower: 5,
      lore: 1,
      text: 'Lead by Example: no seu turno, ao banir outro Character em Challenge, seus outros Characters ganham +1 Lore neste turno (não automatizado).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Minnie Mouse',
      version: 'Always Classy',
      ink: 'Ruby',
      inkable: true,
      cost: 1,
      type: 'Character',
      classifications: ['Storyborn', 'Hero'],
      strength: 1,
      willpower: 3,
      lore: 1,
      text: 'Abertura sólida de turno 1.',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Pongo',
      version: 'Ol Rascal',
      ink: 'Ruby',
      inkable: true,
      cost: 4,
      type: 'Character',
      classifications: ['Storyborn', 'Hero'],
      strength: 2,
      willpower: 3,
      lore: 2,
      keywords: ['evasive'],
      text: 'Evasive. Excelente para buscar Lore com segurança.',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Dragon Fire',
      ink: 'Ruby',
      inkable: false,
      cost: 5,
      type: 'Action',
      classifications: ['Action'],
      text: 'Bane um Character alvo (respeitando Ward).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Flynn Rider',
      version: 'Charming Rogue',
      ink: 'Emerald',
      inkable: true,
      cost: 2,
      type: 'Character',
      classifications: ['Storyborn', 'Hero', 'Prince'],
      strength: 1,
      willpower: 2,
      lore: 2,
      text: 'Gera 2 Lore rapidamente por apenas 2 Ink.',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Kuzco',
      version: 'Temperamental Emperor',
      ink: 'Emerald',
      inkable: false,
      cost: 5,
      type: 'Character',
      classifications: ['Storyborn', 'King'],
      strength: 2,
      willpower: 4,
      lore: 3,
      keywords: ['ward'],
      text: 'Ward. Ao ser desafiado e banido, você pode banir o Character desafiante (não automatizado).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Tinker Bell',
      version: 'Most Helpful',
      ink: 'Emerald',
      inkable: true,
      cost: 4,
      type: 'Character',
      classifications: ['Storyborn', 'Ally', 'Fairy'],
      strength: 2,
      willpower: 3,
      lore: 2,
      keywords: ['evasive'],
      text: 'Evasive. Dificulta bloqueios do oponente.',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Genie',
      version: 'On the Job',
      ink: 'Emerald',
      inkable: false,
      cost: 6,
      type: 'Character',
      classifications: ['Floodborn', 'Ally'],
      strength: 3,
      willpower: 4,
      lore: 2,
      keywords: ['evasive'],
      text: 'Evasive. Ao entrar, você pode devolver um Character alvo à mão do dono.',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Beast',
      version: 'Wolfsbane',
      ink: 'Emerald',
      inkable: false,
      cost: 5,
      type: 'Character',
      classifications: ['Floodborn', 'Hero', 'Prince'],
      strength: 4,
      willpower: 4,
      lore: 2,
      keywords: ['rush'],
      text: 'Rush. Ao entrar, vira (exert) todos os Characters oponentes com dano (não automatizado).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Gaston',
      version: 'Arrogant Hunter',
      ink: 'Ruby',
      inkable: true,
      cost: 2,
      type: 'Character',
      classifications: ['Storyborn', 'Villain'],
      strength: 4,
      willpower: 2,
      lore: 0,
      keywords: ['reckless'],
      text: 'Reckless (Não pode fazer Quest; focado em Challenge).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Shield of Virtue',
      ink: 'Ruby',
      inkable: true,
      cost: 1,
      type: 'Item',
      classifications: ['Item'],
      text: 'Ativar (virar, 3 Ink): desvira um Character alvo; ele não pode fazer Quest neste turno (não automatizado).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Mother Knows Best',
      ink: 'Emerald',
      inkable: false,
      cost: 3,
      type: 'Song',
      classifications: ['Song'],
      text: 'Devolve um Character alvo à mão do dono (respeitando Ward).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'RLS Legacy',
      version: 'Solar Galleon',
      ink: 'Ruby',
      inkable: false,
      cost: 4,
      type: 'Location',
      classifications: ['Location'],
      willpower: 8,
      lore: 2,
      moveCost: 3,
      text: 'Location: +2 Lore na fase Set. Characters aqui ganham Evasive; com um Character aqui, mover outro para cá custa 2 Ink a menos (não automatizado).',
    }),
  },
];

// ---------- Deck 3: Sapphire / Steel — Fortaleza de Aço ----------
const SAPPHIRE_STEEL_CARDS: Array<{ card: LorcanaCardDefinition; qty: number }> = [
  {
    qty: 4,
    card: makeCard({
      name: 'Develop Your Brain',
      ink: 'Sapphire',
      inkable: true,
      cost: 1,
      type: 'Action',
      classifications: ['Action'],
      text: 'Olhe as 2 cartas do topo do deck; coloque 1 na mão e a outra no fundo.',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Gramma Tala',
      version: 'Storyteller',
      ink: 'Sapphire',
      inkable: true,
      cost: 2,
      type: 'Character',
      classifications: ['Storyborn', 'Mentor'],
      strength: 1,
      willpower: 1,
      lore: 1,
      text: 'Ao ser banida, você pode colocar esta carta no seu Inkwell virada para baixo e exerted (não automatizado).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'One Jump Ahead',
      ink: 'Sapphire',
      inkable: false,
      cost: 2,
      type: 'Song',
      classifications: ['Song'],
      text: 'Coloque a carta do topo do deck no Inkwell (virada para baixo e exerted).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Mickey Mouse',
      version: 'Detective',
      ink: 'Sapphire',
      inkable: false,
      cost: 3,
      type: 'Character',
      classifications: ['Dreamborn', 'Hero', 'Detective'],
      strength: 1,
      willpower: 3,
      lore: 1,
      text: 'Ao entrar em jogo, coloque o topo do deck no Inkwell (exerted).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Fishbone Quill',
      ink: 'Sapphire',
      inkable: true,
      cost: 3,
      type: 'Item',
      classifications: ['Item'],
      text: 'Ativar (virar): coloque uma carta da sua mão no Inkwell virada para baixo (não automatizado).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Aurora',
      version: 'Briar Rose',
      ink: 'Sapphire',
      inkable: true,
      cost: 4,
      type: 'Character',
      classifications: ['Storyborn', 'Hero', 'Princess'],
      strength: 2,
      willpower: 5,
      lore: 1,
      text: 'Presença resistente para servir de base ao Shift.',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Aurora',
      version: 'Dreaming Guardian',
      ink: 'Sapphire',
      inkable: true,
      cost: 5,
      type: 'Character',
      classifications: ['Floodborn', 'Hero', 'Princess'],
      strength: 3,
      willpower: 5,
      lore: 2,
      keywords: ['shift'],
      keywordValues: { shift: 3 },
      text: 'Shift 3. Seus outros Characters ganham Ward.',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'McDuck Manor',
      version: "Scrooge's Mansion",
      ink: 'Sapphire',
      inkable: true,
      cost: 4,
      type: 'Location',
      classifications: ['Location'],
      willpower: 9,
      lore: 2,
      moveCost: 1,
      text: 'Location: gera +2 Lore passivamente durante sua fase Set.',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Fire the Cannons!',
      ink: 'Steel',
      inkable: false,
      cost: 1,
      type: 'Action',
      classifications: ['Action'],
      text: 'Causa 2 de dano a um Character alvo.',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Captain Hook',
      version: 'Forceful Duelist',
      ink: 'Steel',
      inkable: true,
      cost: 1,
      type: 'Character',
      classifications: ['Dreamborn', 'Villain', 'Pirate', 'Captain'],
      strength: 1,
      willpower: 2,
      lore: 1,
      keywords: ['challenger'],
      keywordValues: { challenger: 2 },
      text: 'Challenger +2 (Ao desafiar, recebe +2 de Força).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Smash',
      ink: 'Steel',
      inkable: true,
      cost: 3,
      type: 'Action',
      classifications: ['Action'],
      text: 'Causa 3 de dano a um Character alvo.',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Hercules',
      version: 'True Hero',
      ink: 'Steel',
      inkable: true,
      cost: 3,
      type: 'Character',
      classifications: ['Dreamborn', 'Hero', 'Prince'],
      strength: 3,
      willpower: 3,
      lore: 1,
      keywords: ['bodyguard'],
      text: 'Bodyguard (Oponentes devem desafiá-lo antes de outros Characters).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Tinker Bell',
      version: 'Tiny Tactician',
      ink: 'Steel',
      inkable: true,
      cost: 3,
      type: 'Character',
      classifications: ['Dreamborn', 'Ally', 'Fairy'],
      strength: 2,
      willpower: 4,
      lore: 1,
      text: 'Ativar (virar): compre 1 carta e depois descarte 1 carta (não automatizado).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Tinker Bell',
      version: 'Giant Fairy',
      ink: 'Steel',
      inkable: true,
      cost: 6,
      type: 'Character',
      classifications: ['Floodborn', 'Ally', 'Fairy'],
      strength: 4,
      willpower: 5,
      lore: 2,
      keywords: ['shift'],
      keywordValues: { shift: 4 },
      text: 'Shift 4. Ao entrar, causa 1 de dano a cada Character oponente (não automatizado).',
    }),
  },
  {
    qty: 4,
    card: makeCard({
      name: 'Cinderella',
      version: 'Stouthearted',
      ink: 'Steel',
      inkable: true,
      cost: 7,
      type: 'Character',
      classifications: ['Floodborn', 'Hero', 'Princess'],
      strength: 5,
      willpower: 5,
      lore: 3,
      keywords: ['shift', 'resist'],
      keywordValues: { shift: 5, resist: 2 },
      text: 'Shift 5. Resist +2 (Todo dano recebido é reduzido em 2).',
    }),
  },
];

function buildDeck(
  id: string,
  name: string,
  archetype: string,
  description: string,
  list: Array<{ card: LorcanaCardDefinition; qty: number }>,
): LorcanaSavedDeck {
  const definitions: Record<string, LorcanaCardDefinition> = {};
  const entries: Array<{ definitionId: string; quantity: number }> = [];
  for (const item of list) {
    definitions[item.card.id] = item.card;
    entries.push({ definitionId: item.card.id, quantity: item.qty });
  }
  return {
    id,
    name,
    archetype,
    description,
    isStarter: true,
    entries,
    definitions,
    updatedAt: 0,
  };
}

export const LORCANA_STARTER_DECKS: LorcanaSavedDeck[] = [
  buildDeck(
    'lorcana-starter-amber-amethyst',
    'Reino Encantado (Âmbar / Ametista)',
    'Lore & Bodyguard',
    'Deck equilibrado de 60 cartas focado em Lore rápido, protetores Bodyguard, compra de cartas e cura.',
    AMBER_AMETHYST_CARDS,
  ),
  buildDeck(
    'lorcana-starter-ruby-emerald',
    'Chama & Astúcia (Rubi / Esmeralda)',
    'Rush & Evasive',
    'Deck agressivo de 60 cartas com Rush, Challenger +2, Evasive, Resist +1 e dano direto.',
    RUBY_EMERALD_CARDS,
  ),
  buildDeck(
    'lorcana-starter-sapphire-steel',
    'Fortaleza de Aço (Safira / Aço)',
    'Ramp & Controle',
    'Deck de 60 cartas focado em Ramp de Inkwell, dano direto, Resist +2, Bodyguard e Shift.',
    SAPPHIRE_STEEL_CARDS,
  ),
];

export const LORCANA_CARD_CATALOG: Record<string, LorcanaCardDefinition> = (() => {
  const out: Record<string, LorcanaCardDefinition> = {};
  for (const deck of LORCANA_STARTER_DECKS) {
    Object.assign(out, deck.definitions);
  }
  return out;
})();

export function getLorcanaStarterDeckById(id: string): LorcanaSavedDeck | undefined {
  return LORCANA_STARTER_DECKS.find((d) => d.id === id);
}
