import { OP_STARTER_DECKS } from '../../../shared/games/onepiece/starterDecks.ts';
import type { OpSavedDeck, SanitizedOpState } from '../../../shared/games/onepiece/types.ts';
import {
  identityRng,
  stackEntries,
  type GuidedTutorialScript,
} from '../../tutorial/guided.ts';

/**
 * One Piece guided match: Red Luffy starter vs Green Kid starter, both
 * stacked so the first turns teach DON!!, Blocker, attach, attack and
 * Counter in order. The bot's scripted line: T2 plays Scratchmen Apoo
 * and attacks the leader with its leader; T4 plays a cost-3, attaches
 * the spare DON!! to its leader (6000) and attacks again.
 */

const CHOPPER = 'ST01-006'; // custo 1, 1000, [Blocker]
const VIVI = 'ST01-009'; // custo 2, 4000
const KAROO = 'ST01-003'; // custo 1, Counter +1000
const ZORO = 'ST01-013'; // custo 3, 5000
const SANJI = 'ST01-004'; // custo 2, 4000 (compra do T3)

const APOO = 'ST02-008'; // custo 2, 3000 (jogada do bot no T2)
const BEGE = 'ST02-004'; // custo 1, [Blocker]
const BONNEY = 'ST02-007'; // custo 1
const KILLER = 'ST02-005'; // custo 3, 3000
const VITO = 'ST02-002'; // custo 3, 5000

function stacked(deck: OpSavedDeck, drawSequence: string[]): OpSavedDeck {
  return { ...deck, entries: stackEntries(deck.entries, drawSequence) };
}

export function opTutorialDecks(): { playerDeck: OpSavedDeck; botDeck: OpSavedDeck } {
  const luffy = OP_STARTER_DECKS.find((d) => d.id === 'op-starter-luffy')!;
  const kid = OP_STARTER_DECKS.find((d) => d.id === 'op-starter-kid')!;
  return {
    // Mão: Chopper, Vivi, Karoo, Karoo, Zoro · Vida: 5 seguintes · T3: Sanji
    playerDeck: stacked(luffy, [
      CHOPPER, VIVI, KAROO, KAROO, ZORO,
      KAROO, KAROO, CHOPPER, CHOPPER, VIVI,
      SANJI,
    ]),
    // Mão do bot: Apoo, Bege, Bonney, Killer, Vito · Vida: 5 · T2 compra Bonney
    botDeck: stacked(kid, [
      APOO, BEGE, BONNEY, KILLER, VITO,
      BONNEY, BONNEY, BEGE, BEGE, APOO,
      BONNEY,
    ]),
  };
}

export const opTutorialRng = identityRng;

type S = SanitizedOpState;
const me = (s: S, pid: string) => s.players[pid];
const bot = (s: S, pid: string) =>
  Object.values(s.players).find((p) => p.playerId !== pid)!;
const codeOf = (s: S, instanceId?: string) =>
  instanceId ? s.cards[instanceId]?.code : undefined;
const inZone = (s: S, pid: string, zone: 'hand' | 'characters' | 'trash', code: string) =>
  me(s, pid).zones[zone].some((id) => codeOf(s, id) === code);

export const OP_TUTORIAL_SCRIPT: GuidedTutorialScript = {
  game: 'onepiece',
  title: 'Aprender One Piece',
  steps: [
    {
      id: 'op-keep',
      instruction: 'Sua mão tem 5 cartas. Por agora, toque em "Manter mão".',
      detail: 'Mulligan troca a mão inteira 1 vez. Depois da decisão, suas 5 cartas de Vida entram em campo.',
      target: { button: 'Manter mão' },
      matchAction: (a) => a.type === 'keep_hand',
    },
    {
      id: 'op-don-intro',
      instruction: 'Turno 1: você ganhou 1 DON!!, não compra carta e ainda não pode atacar.',
      detail: 'DON!! é seu recurso: paga o custo das cartas e pode fortalecer quem ataca.',
      target: { text: 'DON!! Stack' },
    },
    {
      id: 'op-play-chopper',
      instruction: 'Jogue o Tony Tony.Chopper: toque nele na mão e em "Jogar (1 DON!!)".',
      detail: 'Ele custa 1 e tem [Blocker] — já já você usa isso pra se defender.',
      target: { card: 'Tony Tony.Chopper', button: 'Jogar (1 DON!!)' },
      matchAction: (a, s) => a.type === 'play_card' && codeOf(s, a.cardInstanceId) === CHOPPER,
    },
    {
      id: 'op-pass-1',
      instruction: 'Sem DON!! sobrando, passe o turno.',
      target: { button: 'Passar turno' },
      matchAction: (a) => a.type === 'pass_turn',
    },
    {
      id: 'op-bot-turn-1',
      instruction: 'Observe o bot: ele ganhou 2 DON!!, jogou um personagem e vai atacar seu líder.',
      advanceWhen: (s, pid) =>
        Boolean(s.pendingBattle && s.pendingBattle.defenderPlayerId === pid) ||
        s.activePlayerId === pid,
    },
    {
      id: 'op-block',
      instruction: 'O bot atacou seu líder! Bloqueie com o Chopper.',
      detail: '[Blocker] entra na frente do ataque e vira o novo alvo.',
      target: { button: 'Tony Tony.Chopper' },
      matchAction: (a, s) =>
        a.type === 'declare_blocker' && codeOf(s, a.blockerInstanceId ?? undefined) === CHOPPER,
      // Se o bot não atacar (não deveria), não trava o tutorial.
      advanceWhen: (s, pid) => s.activePlayerId === pid && !s.pendingBattle,
    },
    {
      id: 'op-close-battle-1',
      instruction: '5000 contra 1000: o Chopper cai, mas sua Vida fica intacta. Feche a batalha.',
      detail: 'Empate de poder não defende — o defensor precisa passar do poder do atacante.',
      target: { button: 'Não usar Counter' },
      matchAction: (a) => a.type === 'pass_counter',
      advanceWhen: (s, pid) => !s.pendingBattle && s.activePlayerId === pid,
    },
    {
      id: 'op-wait-turn-3',
      instruction: 'Aguarde o bot terminar o turno dele.',
      advanceWhen: (s, pid) => s.activePlayerId === pid && s.turnNumber >= 3,
    },
    {
      id: 'op-play-vivi',
      instruction: 'Seu turno: tudo desvirou, você comprou 1 e ganhou +2 DON!!. Jogue a Nefeltari Vivi (custo 2).',
      detail: 'Personagem recém-jogado não ataca no mesmo turno (sem Rush). Quem ataca hoje é seu líder.',
      target: { card: 'Nefeltari Vivi', button: 'Jogar (2 DON!!)' },
      matchAction: (a, s) => a.type === 'play_card' && codeOf(s, a.cardInstanceId) === VIVI,
    },
    {
      id: 'op-attach',
      instruction: 'Anexe o DON!! restante no seu líder: toque no líder e em "Anexar DON!! (+1000)".',
      detail: 'DON!! anexado dá +1000 de poder, mas só no seu turno.',
      target: { card: 'Monkey.D.Luffy', button: 'Anexar DON!! (+1000)' },
      matchAction: (a, s, pid) =>
        a.type === 'attach_don' && a.targetInstanceId === me(s, pid).zones.leader[0],
    },
    {
      id: 'op-attack',
      instruction: 'Líder com 6000! Toque nele, em "Atacar", e depois no líder do bot.',
      target: { card: 'Monkey.D.Luffy', button: 'Atacar' },
      matchAction: (a, s, pid) =>
        a.type === 'declare_attack' &&
        a.attackerInstanceId === me(s, pid).zones.leader[0] &&
        a.targetInstanceId === bot(s, pid).zones.leader[0],
    },
    {
      id: 'op-attack-result',
      instruction: 'O bot se defende sozinho: Counter pra passar de 6000, ou perde 1 de Vida.',
      advanceWhen: (s) => !s.pendingBattle,
    },
    {
      id: 'op-pass-2',
      instruction: 'Ataque feito. Passe o turno e veja o bot tentar o troco.',
      target: { button: 'Passar turno' },
      matchAction: (a) => a.type === 'pass_turn',
    },
    {
      id: 'op-counter',
      instruction:
        'O bot veio com 6000 no seu líder. Descarte os dois Karoo (Counter +1000 cada) e confirme pra defender.',
      detail: 'Counter só funciona defendendo, descartando da mão. 5000 + 2000 = 7000, passa dos 6000 dele.',
      target: { button: 'Karoo' },
      matchAction: (a) => a.type === 'pass_counter',
      allow: (a) => a.type === 'use_counter',
      advanceWhen: (s, pid) => s.activePlayerId === pid && !s.pendingBattle,
    },
    {
      id: 'op-finish',
      instruction:
        'Você já sabe o essencial: DON!! paga e fortalece, personagem espera 1 turno, Blocker e Counter defendem, Vida é sua saúde.',
      detail: 'Quem sofre um hit no líder sem Vida restante perde. Continue a partida livre!',
    },
  ],
};

// Referências p/ testes de simulação do roteiro.
export const OP_TUTORIAL_CODES = { CHOPPER, VIVI, KAROO, inZone };
