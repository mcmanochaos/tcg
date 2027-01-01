import { STARTER_DECKS } from '../../../shared/games/edh/starterDecks.ts';
import type { SavedDeck, SanitizedEdhState } from '../../../shared/games/edh/types.ts';
import {
  identityRng,
  stackEntries,
  type GuidedTutorialScript,
} from '../../tutorial/guided.ts';

/**
 * Commander guided match, 1x1: Krenko (player) vs Goreclaw (bot), both
 * stacked. Teaches land drop, casting with auto-pay, haste, combat,
 * the stack/priority (Lightning Bolt in hand stops priority), and
 * points at casting the commander next turn. Card names stay in
 * English, as printed on the cards.
 */

function stacked(deck: SavedDeck, drawNames: string[]): SavedDeck {
  const idByName = new Map(
    Object.values(deck.definitions).map((def) => [def.name, def.id]),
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

export function edhTutorialDecks(): { playerDeck: SavedDeck; botDeck: SavedDeck } {
  const krenko = STARTER_DECKS.find((d) => d.id === 'starter-krenko')!;
  const goreclaw = STARTER_DECKS.find((d) => d.id === 'starter-goreclaw')!;
  return {
    // Mão 7 + compra do 2º turno
    playerDeck: stacked(krenko, [
      'Mountain', 'Mountain', 'Mountain',
      'Raging Goblin', 'Goblin Guide', 'Lightning Bolt', 'Siege-Gang Commander',
      'Goblin Piledriver',
    ]),
    // Mão pesada do bot: Forest + Llanowar Elves e ramp caro; compra Forest
    botDeck: stacked(goreclaw, [
      'Forest', 'Llanowar Elves', 'Cultivate', 'Harmonize',
      'Explosive Vegetation', 'Migration Path', 'Skyshroud Claim',
      'Forest',
    ]),
  };
}

export const edhTutorialRng = identityRng;

type S = SanitizedEdhState;
const nameOf = (s: S, instanceId?: string) => {
  if (!instanceId) return undefined;
  const inst = s.cards[instanceId];
  return inst ? s.definitions[inst.definitionId]?.name : undefined;
};
const isCard = (s: S, instanceId: string | undefined, name: string) =>
  nameOf(s, instanceId) === name;
const attackersAre = (s: S, action: { attackers?: Array<{ attackerId: string }> }, names: string[]) => {
  const got = (action.attackers ?? []).map((a) => nameOf(s, a.attackerId)).sort();
  return JSON.stringify(got) === JSON.stringify([...names].sort());
};

export const EDH_TUTORIAL_SCRIPT: GuidedTutorialScript = {
  game: 'edh',
  title: 'Aprender Commander',
  steps: [
    {
      id: 'edh-intro',
      instruction:
        'Você começa com 40 de vida e 7 cartas. Seu comandante, Krenko, espera na Zona de Comando.',
      detail: 'Essa mão está boa, vamos manter. Objetivo: zerar a vida do bot (ou 21 de dano do comandante).',
      target: { card: 'Krenko, Mob Boss' },
    },
    {
      id: 'edh-land-1',
      instruction: 'Baixe um terreno: toque em Mountain na sua mão e depois em "Baixar Terreno".',
      detail: 'Só 1 terreno por turno. Terreno virado gera mana pra pagar suas mágicas.',
      target: { card: 'Mountain', button: 'Baixar Terreno' },
      matchAction: (a, s) => a.type === 'play_card' && isCard(s, a.cardInstanceId, 'Mountain'),
    },
    {
      id: 'edh-cast-raging',
      instruction: 'Conjure o Raging Goblin: toque nele e em "Conjurar (1)".',
      detail: 'A Mountain vira sozinha pra pagar o custo {R}.',
      target: { card: 'Raging Goblin', button: 'Conjurar (1)' },
      matchAction: (a, s) =>
        a.type === 'play_card' && isCard(s, a.cardInstanceId, 'Raging Goblin'),
    },
    {
      id: 'edh-to-combat-1',
      instruction: 'Ele tem Ímpeto: pode atacar já neste turno. Toque em "Passar fase" pra ir ao combate.',
      detail: 'Sem Ímpeto, criatura recém-chegada espera um turno (enjoo de invocação).',
      target: { button: 'Passar fase' },
      matchAction: (a) => a.type === 'advance_phase',
    },
    {
      id: 'edh-attack-1',
      instruction: 'Toque no Raging Goblin no campo e depois em "Confirmar ataques (1)".',
      target: { card: 'Raging Goblin', button: 'Confirmar ataques (1)' },
      matchAction: (a, s) =>
        a.type === 'declare_attackers' && attackersAre(s, a, ['Raging Goblin']),
    },
    {
      id: 'edh-damage-1',
      instruction: 'O bot não tem bloqueador. Toque em "Resolver Dano de Combate".',
      target: { button: 'Resolver Dano de Combate' },
      matchAction: (a) => a.type === 'resolve_combat_damage',
      advanceWhen: (s) => s.phase === 'main2',
    },
    {
      id: 'edh-pass-1',
      instruction: 'Primeiro dano feito: bot a 39. Toque em "Passar turno" e observe o bot.',
      target: { button: 'Passar turno' },
      matchAction: (a) => a.type === 'pass_turn',
      advanceWhen: (s, pid) => s.activePlayerId === pid && s.turnNumber >= 3,
    },
    {
      id: 'edh-land-2',
      instruction:
        'O bot baixou uma Forest e um Llanowar Elves (gera mana). Seu turno: você já comprou e desviraram suas permanentes. Baixe outra Mountain.',
      target: { card: 'Mountain', button: 'Baixar Terreno' },
      matchAction: (a, s) => a.type === 'play_card' && isCard(s, a.cardInstanceId, 'Mountain'),
    },
    {
      id: 'edh-cast-guide',
      instruction: 'Conjure o Goblin Guide (2/2 com Ímpeto): toque nele e em "Conjurar (1)".',
      target: { card: 'Goblin Guide', button: 'Conjurar (1)' },
      matchAction: (a, s) =>
        a.type === 'play_card' && isCard(s, a.cardInstanceId, 'Goblin Guide'),
    },
    {
      id: 'edh-stack',
      instruction:
        'Sua mágica está na pilha. Como você poderia responder com o Lightning Bolt, o jogo espera você: toque em "Passar / Resolver".',
      detail: 'É assim que instantâneos funcionam: antes de resolver, todos podem responder.',
      target: { button: 'Passar / Resolver' },
      matchAction: (a) => a.type === 'pass_priority',
      advanceWhen: (s) => s.stack.length === 0,
    },
    {
      id: 'edh-to-combat-2',
      instruction: 'Toque em "Passar fase" pra ir ao combate.',
      target: { button: 'Passar fase' },
      matchAction: (a) => a.type === 'advance_phase',
    },
    {
      id: 'edh-attack-2',
      instruction:
        'Ataque com os dois: toque em Raging Goblin e Goblin Guide, depois em "Confirmar ataques (2)".',
      detail: 'O bot não vai sacrificar o elfo pra bloquear dano comum.',
      target: { button: 'Confirmar ataques (2)' },
      matchAction: (a, s) =>
        a.type === 'declare_attackers' &&
        attackersAre(s, a, ['Raging Goblin', 'Goblin Guide']),
    },
    {
      id: 'edh-damage-2',
      instruction: 'Toque em "Resolver Dano de Combate": 1 + 2 = 3 de dano. Bot a 36.',
      target: { button: 'Resolver Dano de Combate' },
      matchAction: (a) => a.type === 'resolve_combat_damage',
      advanceWhen: (s) => s.phase === 'main2',
    },
    {
      id: 'edh-finish',
      instruction:
        'Você já sabe o ciclo: terreno, conjurar, pilha, combate. No próximo turno, com 4 manas, conjure o Krenko pelo botão no painel do comandante.',
      detail: 'Se ele morrer, volta pra Zona de Comando custando +2 cada vez (taxa do comandante). Continue a partida livre!',
      target: { card: 'Krenko, Mob Boss' },
    },
  ],
};
