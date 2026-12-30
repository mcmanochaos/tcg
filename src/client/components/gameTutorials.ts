import type { GameType } from '../../shared/platform/types.ts';

/**
 * Rules tutorial content as data, one entry per game. Gundam ships with
 * its tutorial; One Piece and Lorcana get theirs later by adding content
 * here — the component (GameTutorial.tsx) does not change.
 */
export interface GameTutorialSection {
  heading: string;
  body?: string;
  bullets?: string[];
}

export interface GameTutorialContent {
  title: string;
  intro: string;
  sections: GameTutorialSection[];
  footer?: string;
}

const GUNDAM_TUTORIAL: GameTutorialContent = {
  title: 'Como jogar Gundam Card Game',
  intro:
    'Você comanda mobile suits e pilotos. Derrube a Base e os 6 Shields do oponente e acerte mais um golpe direto para vencer — ou faça o deck dele acabar.',
  sections: [
    {
      heading: 'Objetivo',
      bullets: [
        'Atacar o jogador quebra a defesa dele em camadas: primeiro a Base (a EX Base inicial tem 3 HP), depois os 6 Shields, um por ataque.',
        'Com a shield area vazia (sem Base e sem Shields), um ataque de Unit que acerta o jogador vence a partida.',
        'Se o deck de um jogador chega a 0 cartas, ele perde na hora — inclusive ao comprar a última carta.',
        'Dano de efeito (Command, habilidade) quebra Base/Shield, mas nunca dá o golpe final.',
      ],
    },
    {
      heading: 'Setup',
      bullets: [
        'Deck de exatamente 50 cartas, 1 ou 2 cores, no máximo 4 cópias por código. Resource deck separado, com 10 cartas.',
        'Mão inicial de 5 cartas. Mulligan: pode trocar a mão inteira 1 vez (volta pro fundo, compra 5, embaralha).',
        'Depois do mulligan, 6 Shields virados para baixo saem do topo do deck e a EX Base (0 AP / 3 HP) entra em jogo.',
        'Quem joga em segundo começa com 1 EX Resource extra.',
      ],
    },
    {
      heading: 'Level × custo (o coração do jogo)',
      body: 'Toda carta tem Lv. (level) e custo. Para jogar, você precisa ter Resources em jogo (ativos + rested + EX) em quantidade maior ou igual ao Lv. — e paga o custo descansando Resources ativos. Exemplo: uma Unit Lv.4 custo 3 exige 4 Resources em jogo e descansa 3 deles. Como você ganha +1 Resource por turno, o Lv. funciona como a curva do jogo: no turno 1, só cartas Lv.1.',
      bullets: [
        'EX Resource conta para o Level enquanto está em jogo; se você pagar um custo com ele, ele sai do jogo.',
        'Teto de 15 Resources em jogo, no máximo 5 deles EX.',
      ],
    },
    {
      heading: 'Seu turno (5 fases)',
      bullets: [
        'Start: desvire (set active) suas Units, Base e Resources.',
        'Draw: compre 1 carta — inclusive o primeiro jogador no turno 1.',
        'Resource: coloque +1 Resource do resource deck.',
        'Main: jogue Units, Pilots, Commands e Bases, ative habilidades e ataque, em qualquer ordem.',
        'End: janela de Action para os dois jogadores, efeitos de fim de turno (Repair) e descarte até ficar com no máximo 10 cartas na mão.',
      ],
    },
    {
      heading: 'Tipos de carta',
      bullets: [
        'Unit: a única que ataca. Não ataca no turno em que entra — salvo se for Link (veja Pilot). Máximo de 6 Units na battle area.',
        'Pilot: pareia embaixo de uma Unit (máx. 1 por Unit) e soma +AP/+HP e efeitos. Se o Pilot satisfaz a condição de link da Unit, ela vira Link Unit e pode atacar no turno em que entra. Se a Unit sai de jogo, o Pilot vai junto.',
        'Command: efeito 【Main】 (na sua Main Phase) e/ou 【Action】 (na janela de Action). Alguns também pareiam como Pilot.',
        'Base: fica na shield area (máx. 1) e absorve o dano antes dos Shields. O excesso de dano não passa para os Shields.',
      ],
    },
    {
      heading: 'Atacar e defender',
      bullets: [
        'Ataque o jogador ou uma Unit inimiga rested. Unit ativa não pode ser alvo, e Shield/Base nunca são alvo direto.',
        'Depois do ataque, o defensor pode descansar uma Unit com <Blocker> para virar o alvo (1 por ataque).',
        'Em seguida abre a janela de Action: os dois alternam Commands 【Action】 até passarem.',
        'Unit × Unit: dano simultâneo igual ao AP de cada uma. O dano acumula; dano maior ou igual ao HP destrói.',
        'Ataque no jogador: a Base absorve; sem Base, quebra o Shield do topo (1 HP), que é revelado e pode ativar 【Burst】 de graça; sem Shields, é o golpe final.',
      ],
    },
    {
      heading: 'Keywords',
      bullets: [
        '<Blocker>: descanse para mudar o alvo do ataque para esta Unit.',
        '<Repair X>: no fim do seu turno, esta Unit recupera X de HP.',
        '<Breach X>: ao destruir uma Unit inimiga em batalha no seu turno, causa X de dano na shield area.',
        '<Support X>: descanse para dar +X AP a outra Unit aliada.',
        '<First Strike>: atacando, causa o dano antes da Unit inimiga.',
        '<High-Maneuver>: não pode ser bloqueada.',
        '<Suppression>: o ataque atinge 2 Shields de uma vez.',
        '<Development X>: exile X cartas do seu trash para ativar o efeito.',
      ],
    },
    {
      heading: 'Na MesaTCG',
      bullets: [
        'Clique numa carta da mão para jogar ou parear; clique numa Unit sua para atacar ou ativar habilidades.',
        'Os botões da mesa seguem as janelas oficiais: Blocker, Action, Burst e escolhas de alvo aparecem quando é a sua vez.',
        'Os 5 decks prontos são listas reais do meta (torneios de dezembro de 2026), não decks iniciais.',
      ],
    },
  ],
  footer:
    'Resumo simplificado a partir das Comprehensive Rules oficiais (Ver. 1.10.0). Em caso de dúvida, vale o texto da carta e as regras oficiais da Bandai.',
};

export const GAME_TUTORIALS: Partial<Record<GameType, GameTutorialContent>> = {
  gundam: GUNDAM_TUTORIAL,
  // onepiece / lorcana: conteúdo entra depois, só dados aqui.
};
