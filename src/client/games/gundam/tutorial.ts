import { GUNDAM_META_DECKS } from '../../../shared/games/gundam/metaDecks.ts';
import type {
  GundamSavedDeck,
  SanitizedGundamState,
} from '../../../shared/games/gundam/types.ts';
import {
  identityRng,
  stackEntries,
  type GuidedTutorialScript,
} from '../../tutorial/guided.ts';

/**
 * Gundam guided match: Nu Gundam / Londo Bell mirror, both stacked.
 * Player learns Level x cost (T1 pass, T2 Jegan), Link (T3 Re-GZ +
 * Kayra attacks at once), Base absorbing the first hit, breaking a
 * Shield, and why attacking leaves Units rested as targets (bot's T3).
 * Gundam draws from the front of the deck array (shift), hence
 * drawFrom: 'shift'.
 */

const JEGAN = 'GD05-027'; // Lv2 custo 1, 2/2
const REGZ = 'GD05-029'; // Kayra's Re-GZ, Lv3 custo 2, Link: Kayra Su
const KAYRA = 'GD05-086'; // Pilot Lv3 custo 1, +1/+1
const RICK_DOM = 'GD01-030'; // Lv3 custo 2, 3/3 Breach 2
const GUNDAM = 'ST01-001'; // Lv4 custo 3, Link: Amuro Ray
const AMURO = 'ST01-010'; // Pilot Lv4 custo 1, +2/+1
const ZAKU = 'ST03-008';
const GUNTANK = 'GD01-008';
const NU = 'GD05-017';

function stacked(deck: GundamSavedDeck, drawSequence: string[]): GundamSavedDeck {
  return {
    ...deck,
    entries: stackEntries(deck.entries, drawSequence, (e) => e.code, 'shift'),
  };
}

export function gundamTutorialDecks(): { playerDeck: GundamSavedDeck; botDeck: GundamSavedDeck } {
  const nu = GUNDAM_META_DECKS.find((d) => d.id === 'gundam-meta-nu-gundam')!;
  return {
    // Mão: Jegan, Re-GZ, Kayra, Rick Dom, Gundam · Shields sem Burst · compras
    playerDeck: stacked(nu, [
      JEGAN, REGZ, KAYRA, RICK_DOM, GUNDAM,
      JEGAN, JEGAN, ZAKU, ZAKU, GUNTANK, GUNTANK,
      AMURO, JEGAN, RICK_DOM, 'GD06-025',
    ]),
    // Mão pesada do bot: passa no T1, Rick Dom no T2, Gundam+Amuro Link no T3
    botDeck: stacked(nu, [
      RICK_DOM, GUNDAM, AMURO, REGZ, NU,
      JEGAN, JEGAN, ZAKU, ZAKU, GUNTANK, GUNTANK,
      'GD05-019', 'GD05-085', NU, NU,
    ]),
  };
}

export const gundamTutorialRng = identityRng;

type S = SanitizedGundamState;
const me = (s: S, pid: string) => s.players[pid];
const bot = (s: S, pid: string) =>
  Object.values(s.players).find((p) => p.playerId !== pid)!;
const codeOf = (s: S, instanceId?: string) =>
  instanceId ? s.cards[instanceId]?.code : undefined;
const battleHas = (s: S, pid: string, code: string) =>
  me(s, pid).zones.battle.some((id) => codeOf(s, id) === code);

export const GUNDAM_TUTORIAL_SCRIPT: GuidedTutorialScript = {
  game: 'gundam',
  title: 'Aprender Gundam',
  steps: [
    {
      id: 'gd-objective',
      instruction:
        'Você começa. Objetivo: destruir os 6 Shields do bot e dar o golpe final no jogador.',
      detail: 'A EX Base (3 HP) protege os Shields no começo. A sua aparece depois do mulligan.',
    },
    {
      id: 'gd-keep',
      instruction: 'Mantenha esta mão: toque em "Manter mão".',
      detail:
        'Mulligan trocaria a mão inteira, 1 vez. Ao manter, você coloca 6 Shields + EX Base, compra 1 e ganha 1 Resource.',
      target: { button: 'Manter mão' },
      matchAction: (a) => a.type === 'keep_hand',
    },
    {
      id: 'gd-t1-pass',
      instruction:
        'Turno 1: 1 Resource = Level 1. O Jegan é Lv.2, ainda não dá. Toque em "Passar turno".',
      detail: 'Level é o total de Resources; custo é quantos você vira ao jogar a carta.',
      target: { button: 'Passar turno' },
      matchAction: (a) => a.type === 'pass_turn',
    },
    {
      id: 'gd-t1-action',
      instruction:
        'Janela de Action do fim do turno: toque em "Passar Action" e veja o turno do bot.',
      detail: 'Ele é o segundo jogador e começa com 1 EX Resource, mas a mão dele é pesada: ele também passa.',
      target: { button: 'Passar Action' },
      matchAction: (a) => a.type === 'pass_action',
      advanceWhen: (s, pid) =>
        s.turnNumber === 2 && s.activePlayerId === pid && me(s, pid).resources.length === 2,
    },
    {
      id: 'gd-play-jegan',
      instruction: 'Turno 2, Level 2! Toque no Jegan (Lv.2, custo 1) e depois em "Jogar".',
      detail: 'Ele entra ativo, mas Unit que acabou de entrar não ataca — só com Link de um Pilot.',
      target: { card: 'Jegan', button: 'Jogar' },
      matchAction: (a, s) => a.type === 'play_card' && codeOf(s, a.cardInstanceId) === JEGAN,
    },
    {
      id: 'gd-t2-pass',
      instruction: 'Toque em "Passar turno".',
      target: { button: 'Passar turno' },
      matchAction: (a) => a.type === 'pass_turn',
    },
    {
      id: 'gd-t2-action',
      instruction: 'Passe a Action e observe: o bot baixa um Rick Dom (Lv.3, custo 2).',
      detail: 'Ele pagou com Resources normais e guardou o EX pra depois.',
      target: { button: 'Passar Action' },
      matchAction: (a) => a.type === 'pass_action',
      advanceWhen: (s, pid) => s.turnNumber === 3 && s.activePlayerId === pid,
    },
    {
      id: 'gd-play-regz',
      instruction: 'Turno 3, Level 3. Toque na Kayra\'s Re-GZ (Lv.3, custo 2) e em "Jogar".',
      target: { card: "Kayra's Re-GZ", button: 'Jogar' },
      matchAction: (a, s) => a.type === 'play_card' && codeOf(s, a.cardInstanceId) === REGZ,
    },
    {
      id: 'gd-pair-kayra',
      instruction:
        'Agora o Pilot: toque na Kayra Su, em "Parear em Unit" e depois na Kayra\'s Re-GZ.',
      detail: 'Pilot certo na Unit certa = Link: +1/+1 e ela pode atacar no turno em que entrou!',
      target: { card: 'Kayra Su', button: 'Parear em Unit' },
      matchAction: (a, s) =>
        a.type === 'pair_pilot' &&
        codeOf(s, a.cardInstanceId) === KAYRA &&
        codeOf(s, a.targetInstanceId) === REGZ,
    },
    {
      id: 'gd-attack-regz',
      instruction: 'Ataque! Toque na Kayra\'s Re-GZ, em "Atacar" e em "Atacar o jogador".',
      detail: 'Atacar o jogador mira a shield area: a EX Base absorve o golpe primeiro.',
      target: { card: "Kayra's Re-GZ", button: 'Atacar' },
      matchAction: (a, s) =>
        a.type === 'declare_attack' &&
        codeOf(s, a.attackerInstanceId) === REGZ &&
        a.targetInstanceId === 'player',
    },
    {
      id: 'gd-resolve-1',
      instruction: 'Passe a Action pra resolver o dano.',
      detail: '4 AP contra 3 HP: EX Base destruída — e o excesso não passa pros Shields.',
      target: { button: 'Passar Action' },
      matchAction: (a) => a.type === 'pass_action',
      advanceWhen: (s, pid) => !s.pendingBattle && bot(s, pid).zones.base.length === 0,
    },
    {
      id: 'gd-attack-jegan',
      instruction: 'O Jegan já estava em jogo desde o turno passado: ataque o jogador com ele também.',
      target: { card: 'Jegan', button: 'Atacar' },
      matchAction: (a, s) =>
        a.type === 'declare_attack' &&
        codeOf(s, a.attackerInstanceId) === JEGAN &&
        a.targetInstanceId === 'player',
    },
    {
      id: 'gd-resolve-2',
      instruction: 'Passe a Action: sem Base, o golpe destrói 1 Shield. Faltam 5!',
      target: { button: 'Passar Action' },
      matchAction: (a) => a.type === 'pass_action',
      advanceWhen: (s, pid) => !s.pendingBattle && bot(s, pid).shieldCount === 5,
    },
    {
      id: 'gd-defend',
      instruction:
        'Passe o turno e se defenda: o bot baixa Gundam + Amuro (Link!) e ataca suas Units viradas. Toque em "Não bloquear" e "Passar Action" quando pedirem.',
      detail:
        'Unit virada é alvo fácil: ele destrói a Re-GZ e o Jegan. Atacar tem custo — suas Units ficam expostas.',
      target: { button: 'Passar turno' },
      matchAction: (a) => a.type === 'pass_turn',
      allow: (a) => a.type === 'declare_blocker' || a.type === 'pass_action',
      advanceWhen: (s, pid) => s.turnNumber === 4 && s.activePlayerId === pid,
    },
    {
      id: 'gd-finish',
      instruction:
        'Você já sabe o caminho: Level libera, custo vira Resource, Link ataca ao entrar, Base absorve e Shield quebra um por vez.',
      detail:
        'E olha sua mão: Gundam + Amuro é o próximo Link, com 4 Resources exatos. Continue a partida livre!',
    },
  ],
};

export const GUNDAM_TUTORIAL_CODES = { JEGAN, REGZ, battleHas };
