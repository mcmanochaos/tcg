import { LORCANA_STARTER_DECKS } from '../../../shared/games/lorcana/starterDecks.ts';
import type {
  LorcanaSavedDeck,
  SanitizedLorcanaState,
} from '../../../shared/games/lorcana/types.ts';
import {
  identityRng,
  stackEntries,
  type GuidedTutorialScript,
} from '../../tutorial/guided.ts';

/**
 * Lorcana guided match: Amber/Amethyst starter mirror, both stacked.
 * Teaches ink (1/turn), non-inkable, drying, quest, Bodyguard and
 * challenge across the player's first three turns. The bot inks and
 * plays its Lilo, then quests with it — leaving it exerted to challenge.
 */

const LILO = 'Lilo - Making a Wish';
const ELSA = 'Elsa - Snow Queen';
const PASCAL = "Pascal - Rapunzel's Companion";
const SIMBA = 'Simba - Protective Cub';
const MICKEY = 'Mickey Mouse - True Friend';
const BROOM = 'Magic Broom - Bucket Brigade';
const FRIENDS = 'Friends on the Other Side';
const BE_OUR_GUEST = 'Be Our Guest';
const LANTERN = 'Lantern';
const GOOFY = 'Goofy - Musketeer';
const CINDERELLA = 'Cinderella - Gentle and Kind';
const RAPUNZEL = 'Rapunzel - Gifted with Healing';
const QUEEN = 'The Queen - Commanding Presence';

function stacked(deck: LorcanaSavedDeck, drawNames: string[]): LorcanaSavedDeck {
  const idByName = new Map(
    Object.values(deck.definitions).map((def) => [def.fullName, def.id]),
  );
  const drawIds = drawNames.map((name) => {
    const id = idByName.get(name);
    if (!id) throw new Error(`Carta ${name} não está no deck do tutorial.`);
    return id;
  });
  return {
    ...deck,
    entries: stackEntries(deck.entries, drawIds, (e) => e.definitionId),
  };
}

export function lorcanaTutorialDecks(): {
  playerDeck: LorcanaSavedDeck;
  botDeck: LorcanaSavedDeck;
} {
  const starter = LORCANA_STARTER_DECKS.find(
    (d) => d.id === 'lorcana-starter-amber-amethyst',
  )!;
  return {
    // Mão 7 + compras dos turnos 3 e 5 do jogador
    playerDeck: stacked(starter, [
      LILO, ELSA, PASCAL, SIMBA, MICKEY, BROOM, FRIENDS,
      BE_OUR_GUEST, LANTERN,
    ]),
    // Mão 7 + compras dos turnos 2 e 4 do bot
    botDeck: stacked(starter, [
      LILO, BROOM, GOOFY, CINDERELLA, RAPUNZEL, QUEEN, LANTERN,
      ELSA, MICKEY,
    ]),
  };
}

export const lorcanaTutorialRng = identityRng;

type S = SanitizedLorcanaState;
const me = (s: S, pid: string) => s.players[pid];
const nameOf = (s: S, instanceId?: string) => {
  if (!instanceId) return undefined;
  const inst = s.cards[instanceId];
  return inst ? s.definitions[inst.definitionId]?.fullName : undefined;
};
const isCard = (s: S, instanceId: string | undefined, fullName: string) =>
  nameOf(s, instanceId) === fullName;

export const LORCANA_TUTORIAL_SCRIPT: GuidedTutorialScript = {
  game: 'lorcana',
  title: 'Aprender Lorcana',
  steps: [
    {
      id: 'lor-keep',
      instruction:
        'Você começa com 7 cartas. Objetivo: chegar a 20 de Lore. Essa mão está boa — toque em "Manter mão".',
      target: { button: 'Manter mão' },
      matchAction: (a) => a.type === 'mulligan' && (a.returnCardIds?.length ?? 0) === 0,
    },
    {
      id: 'lor-ink-elsa',
      instruction:
        'Tinta paga os custos. 1 vez por turno, uma carta inkable vira tinta: toque na Elsa (custo 3, cara demais agora) e em "Colocar no Inkwell".',
      target: { card: ELSA, button: 'Colocar no Inkwell' },
      matchAction: (a, s) => a.type === 'ink_card' && isCard(s, a.cardInstanceId, ELSA),
    },
    {
      id: 'lor-play-lilo',
      instruction:
        'A Lilo custa 1 e é não-inkable: ela não vira tinta, ela entra em jogo. Toque nela e em "Jogar (1)".',
      detail: 'Ela entra "secando" — só age no seu próximo turno.',
      target: { card: LILO, button: 'Jogar (1)' },
      matchAction: (a, s) => a.type === 'play_card' && isCard(s, a.cardInstanceId, LILO),
    },
    {
      id: 'lor-pass-1',
      instruction:
        'Sem tinta pronta, acabou. Toque em "Passar turno" e observe o bot inkar e jogar a Lilo dele.',
      target: { button: 'Passar turno' },
      matchAction: (a) => a.type === 'pass_turn',
      advanceWhen: (s, pid) => s.activePlayerId === pid && s.turnNumber >= 3,
    },
    {
      id: 'lor-quest-lilo',
      instruction:
        'Seu turno: você comprou 1 carta e tudo desvirou. A Lilo secou — toque nela e em "Quest (+2)".',
      detail: 'Quest vira o personagem e ganha o Lore dele. Virada, ela pode ser desafiada.',
      target: { card: LILO, button: 'Quest (+2)' },
      matchAction: (a, s) => a.type === 'quest' && isCard(s, a.cardInstanceId, LILO),
    },
    {
      id: 'lor-ink-broom',
      instruction: 'Inke de novo: Magic Broom → "Colocar no Inkwell". Agora são 2 tintas.',
      target: { card: BROOM, button: 'Colocar no Inkwell' },
      matchAction: (a, s) => a.type === 'ink_card' && isCard(s, a.cardInstanceId, BROOM),
    },
    {
      id: 'lor-play-simba',
      instruction: 'Jogue o Simba por 2 ("Jogar (2)").',
      detail: 'Ele tem Bodyguard: virado, protege seus outros personagens de desafios.',
      target: { card: SIMBA, button: 'Jogar (2)' },
      matchAction: (a, s) => a.type === 'play_card' && isCard(s, a.cardInstanceId, SIMBA),
    },
    {
      id: 'lor-pass-2',
      instruction:
        '"Passar turno". Repare: o bot vai fazer quest com a Lilo dele — e ela vai ficar virada.',
      target: { button: 'Passar turno' },
      matchAction: (a) => a.type === 'pass_turn',
      advanceWhen: (s, pid) => s.activePlayerId === pid && s.turnNumber >= 5,
    },
    {
      id: 'lor-ink-friends',
      instruction: 'Terceira tinta: Friends on the Other Side → "Colocar no Inkwell".',
      target: { card: FRIENDS, button: 'Colocar no Inkwell' },
      matchAction: (a, s) => a.type === 'ink_card' && isCard(s, a.cardInstanceId, FRIENDS),
    },
    {
      id: 'lor-play-mickey',
      instruction: 'Com 3 tintas, jogue o Mickey Mouse ("Jogar (3)", 3/3, lore 2).',
      target: { card: MICKEY, button: 'Jogar (3)' },
      matchAction: (a, s) => a.type === 'play_card' && isCard(s, a.cardInstanceId, MICKEY),
    },
    {
      id: 'lor-challenge',
      instruction:
        'Hora de brigar: só dá pra desafiar personagem virado. Toque no Simba, em "Challenge", e depois na Lilo do bot.',
      detail: 'Simba causa 2 (a Lilo tem 1 de vida e cai) e recebe 1 de dano de volta.',
      target: { card: SIMBA, button: 'Challenge' },
      matchAction: (a, s, pid) =>
        a.type === 'challenge' &&
        isCard(s, a.attackerId, SIMBA) &&
        s.cards[a.targetId]?.ownerId !== pid &&
        isCard(s, a.targetId, LILO),
    },
    {
      id: 'lor-quest-again',
      instruction: 'Sua Lilo desvirou no início do turno: "Quest (+2)" de novo. Você vai a 4/20.',
      target: { card: LILO, button: 'Quest (+2)' },
      matchAction: (a, s) => a.type === 'quest' && isCard(s, a.cardInstanceId, LILO),
    },
    {
      id: 'lor-finish',
      instruction:
        'Você já sabe o ciclo: inkar, jogar na curva, questar e desafiar quem estiver virado — até alguém chegar a 20 de Lore.',
      detail: 'Você está com 4 de Lore. Continue a partida livre!',
    },
  ],
};

export const LORCANA_TUTORIAL_NAMES = { LILO, SIMBA, me };
