import type { GameType } from '../../shared/platform/types.ts';

/**
 * Rules tutorial content as data, one entry per game (Gundam, One
 * Piece and Lorcana) — the component (GameTutorial.tsx) does not
 * change when content is added here.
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

const ONEPIECE_TUTORIAL: GameTutorialContent = {
  title: 'Como jogar One Piece Card Game',
  intro:
    'Você é o capitão: seu Líder tem cartas de Vida viradas para baixo. Tire toda a Vida do Líder adversário e acerte mais um golpe para vencer — ou faça o deck dele acabar.',
  sections: [
    {
      heading: 'Objetivo',
      bullets: [
        'Cada Líder começa com cartas de Vida (o número no Líder, geralmente 5). Um ataque que acerta o Líder tira 1 carta de Vida, que vai para a mão do defensor.',
        'Com 0 de Vida, o próximo ataque que acerta o Líder vence a partida — é o golpe final.',
        'Se o deck de um jogador acaba, ele perde na hora.',
      ],
    },
    {
      heading: 'Setup',
      bullets: [
        'Deck de exatamente 50 cartas + 1 Líder. As cartas precisam ser das cores do Líder, no máximo 4 cópias por código.',
        'Mão inicial de 5 cartas. Mulligan: pode trocar a mão inteira 1 vez (embaralha de volta e compra 5).',
        'Depois do mulligan, as cartas de Vida saem do topo do deck, viradas para baixo, na quantidade do Líder.',
        'DON!! deck separado com 10 cartas (o Enel roxo joga com só 6, pela regra do Líder dele).',
      ],
    },
    {
      heading: 'Seu turno (5 fases)',
      bullets: [
        'Refresh: desvire suas cartas e seus DON!!; os DON!! anexados voltam para a área de custo.',
        'Draw: compre 1 carta. O primeiro jogador NÃO compra no turno 1.',
        'DON!!: coloque 2 DON!! do DON!! deck na área de custo (no turno 1, o primeiro jogador coloca só 1).',
        'Main: jogue Characters, Events e Stages pagando o custo em DON!! (virando DON!! ativos), anexe DON!!, ative efeitos [Activate: Main] e ataque, em qualquer ordem.',
        'End: efeitos de fim de turno e passa a vez. O primeiro jogador não ataca no turno 1.',
      ],
    },
    {
      heading: 'DON!!: custo e poder',
      body: 'DON!! é o recurso do jogo. Para jogar uma carta, vire DON!! ativos igual ao custo dela. Na Main, você também pode anexar DON!! ativos ao Líder ou a um Character: cada DON!! anexado dá +1000 de poder — mas só no seu turno. No turno do oponente, o bônus some (os DON!! continuam anexados até o seu próximo Refresh). Exemplo: um Character de 5000 com 2 DON!! anexados ataca com 7000 no seu turno e defende com 5000 no turno dele.',
      bullets: [
        'Efeitos DON!! -X devolvem DON!! do campo para o DON!! deck — é o preço de cartas roxas fortes.',
        'Máximo de 5 Characters em jogo e 1 Stage.',
      ],
    },
    {
      heading: 'Atacar e defender',
      bullets: [
        'Ataque com o Líder ou um Character desvirado: vire o atacante e escolha o Líder adversário ou um Character virado dele. Character que acabou de entrar não ataca, salvo com [Rush].',
        'Primeiro o defensor pode declarar [Blocker]: vira um Character com [Blocker] e o ataque passa a mirar nele.',
        'Depois vem o Counter: o defensor descarta cartas da mão com Counter (+1000/+2000) ou usa Events [Counter] pagando o custo, somando poder ao alvo só nesta batalha.',
        'Empate acerta: se o poder do atacante for maior ou igual ao do alvo, o ataque vence. Character que perde é K.O. (vai ao Trash); Líder que perde tira 1 carta de Vida.',
        'A carta de Vida revelada pode ter [Trigger]: o defensor pode ativar o efeito de graça; se não ativar (ou não tiver), ela vai para a mão dele.',
      ],
    },
    {
      heading: 'Keywords',
      bullets: [
        '[Rush]: pode atacar no turno em que entra. [Rush: Character]: idem, mas só contra Characters.',
        '[Blocker]: vire para virar o alvo do ataque. Ex.: Mihawk custo 6 bloqueia o golpe no seu Líder.',
        '[Banish]: a carta de Vida atingida vai direto ao Trash, sem ir para a mão nem ativar Trigger.',
        '[Double Attack]: o ataque tira 2 cartas de Vida de uma vez.',
        '[Unblockable]: o ataque não pode ser bloqueado.',
        '[On Play], [When Attacking], [Activate: Main], [On K.O.] e [Trigger] são os momentos em que os efeitos acontecem — o texto da carta manda.',
      ],
    },
    {
      heading: 'Na MesaTCG',
      bullets: [
        'Clique numa carta da mão para jogar; clique no Líder ou num Character seu para atacar ou ativar efeitos; as janelas de Blocker, Counter e Trigger aparecem na ordem certa.',
        'Os 5 decks prontos são listas reais do meta OP-18 (torneios de dezembro de 2026): Buggy, Rocks.D.Xebec, Luffy ST10, Franky e Enel — não são decks iniciais.',
        'Efeitos complexos sem automação segura ficam inertes e o log avisa; o resto resolve sozinho.',
      ],
    },
  ],
  footer:
    'Resumo simplificado das regras oficiais. Em caso de dúvida, vale o texto da carta e as regras oficiais da Bandai.',
};

const LORCANA_TUTORIAL: GameTutorialContent = {
  title: 'Como jogar Disney Lorcana',
  intro:
    'Você é um Illumineer: baixe personagens Disney, coloque tinta no inkwell e faça quest para juntar lore. Quem chegar a 20 de lore primeiro vence.',
  sections: [
    {
      heading: 'Objetivo',
      bullets: [
        'Chegar a 20 de lore. Você ganha lore fazendo quest com personagens e com locations no início do seu turno.',
        'Se o seu deck acabar quando você for comprar, você perde.',
        'Não existe ataque direto ao jogador: você desacelera o oponente desafiando os personagens dele.',
      ],
    },
    {
      heading: 'Setup',
      bullets: [
        'Deck de no mínimo 60 cartas, no máximo 2 tintas (cores) e no máximo 4 cópias por nome completo — versões diferentes do mesmo personagem contam separado.',
        'Mão inicial de 7 cartas. Mulligan seletivo: escolha quantas cartas trocar, elas voltam pro deck, embaralha e você compra o mesmo número.',
        'Quem joga primeiro não compra carta no turno 1.',
      ],
    },
    {
      heading: 'Inkwell: a sua tinta',
      body: 'Não há cartas de recurso separadas: 1 vez por turno, na fase principal, você pode colocar uma carta da mão virada para baixo no inkwell — só se ela for inkable (o símbolo ao redor do custo). Para jogar uma carta, vire (exert) cartas do inkwell igual ao custo dela. Exemplo: no turno 3, com 3 tintas, você joga um personagem de custo 3 ou dois de custo 1 e 2. Cartas não-inkable são fortes, mas nunca viram tinta: não exagere nelas no deck.',
      bullets: [
        'No início do seu turno, tudo desvira (ready): personagens, itens e o inkwell inteiro.',
        'A tinta que você coloca neste turno já pode ser usada neste turno.',
      ],
    },
    {
      heading: 'Seu turno',
      bullets: [
        'Ready: desvire suas cartas. Set: suas locations geram o lore delas. Draw: compre 1 carta (menos o primeiro jogador no turno 1).',
        'Main: coloque 1 tinta no inkwell, jogue personagens/itens/locations/actions/songs, ative habilidades, faça quest e challenge, em qualquer ordem.',
        'Personagem que acabou de entrar está com a tinta secando (drying): não faz quest, não canta e não desafia até o seu próximo turno — salvo Rush, que só libera o challenge.',
      ],
    },
    {
      heading: 'Quest e challenge',
      bullets: [
        'Quest: vire um personagem pronto e ganhe o lore dele (o número em forma de losango). Ele fica exerted — e personagem exerted pode ser desafiado.',
        'Challenge: vire um personagem seu e escolha um personagem exerted do oponente (ou uma location). Os dois causam dano igual à força um no outro ao mesmo tempo; dano acumula e quem tiver dano maior ou igual à vontade (willpower) é banido pro descarte. Location não devolve dano.',
        'Exemplo: seu Mushu 3/2 desafia uma Judy 4/4 exerted: ela toma 3 (sobrevive com 3 de dano) e o Mushu toma 4 e é banido.',
      ],
    },
    {
      heading: 'Keywords que aparecem nos decks',
      bullets: [
        'Evasive: só pode ser desafiado por outro Evasive — ou por Alert, que desafia como se tivesse Evasive. Ex.: Mushu, Vixey e White Rabbit questam tranquilos.',
        'Ward: o oponente não pode escolher esse personagem com actions ou habilidades (challenge ainda pode). Ex.: Milo Thatch e Darkwing Duck.',
        'Bodyguard: pode entrar exerted; se o oponente for desafiar um personagem seu, tem que desafiar o Bodyguard primeiro. Ex.: Lionheart.',
        'Resist +X: todo dano que ele recebe é reduzido em X. Ex.: Flash tem Resist +1; Judy Hopps - Lead Detective dá Resist +2 e Alert aos seus Detectives no seu turno.',
        'Support: ao questar, some a força dele à de outro personagem seu até o fim do turno. Ex.: Daisy Duck e Eilonwy.',
        'Shift X: pague X em vez do custo cheio para jogar por cima de um personagem seu com o mesmo nome, mantendo dano e estado. Ex.: Prince Phillip Shift 6 sobre outro Prince Phillip.',
        'Singer X / songs: uma song pode ser cantada de graça virando um personagem com custo (ou Singer) maior ou igual ao custo dela. Sing Together soma vários personagens: Circle of Life (custo 8) pode ser cantada por Ursula - Vanessa (Singer 4) + Angel - Siren Singer (Singer 3) + qualquer personagem de custo 1.',
        'Boost X: 1 vez por turno, pague X e coloque o topo do deck virado embaixo do personagem. Ex.: Cheshire Cat.',
        'Rush desafia no turno em que entra; Reckless não faz quest e é obrigado a desafiar se puder; Challenger +X ganha força só desafiando.',
      ],
    },
    {
      heading: 'Locations, itens e songs',
      bullets: [
        'Location: fica em jogo gerando lore todo turno; pague o custo de movimento para mandar um personagem seu pra lá (algumas premiam quem está nelas). Locations podem ser desafiadas como personagens exerted.',
        'Item: fica em jogo e geralmente tem habilidade ativável virando o item e/ou pagando tinta. Ex.: Retro Evolution Device e Junior Woodchuck Guidebook.',
        'Song: é uma action que pode ser cantada de graça (veja Singer/Sing Together) em vez de pagar o custo.',
      ],
    },
    {
      heading: 'Na MesaTCG',
      bullets: [
        'Clique numa carta da mão para jogar, cantar, fazer Shift ou colocar no inkwell; clique num personagem seu para quest, challenge, mover pra location ou ativar habilidade. Alvos e escolhas (descartar, reviver do descarte, mão revelada do oponente) aparecem destacados ou em janela própria.',
        'Os 5 decks prontos são listas reais do meta Core Constructed (torneios de novembro/dezembro de 2026): Emerald/Steel Evasive, Circle of Life, Detectives, Midrange Demona e Retro — não são decks iniciais.',
        'Efeitos complexos sem automação segura ficam inertes e documentados; o resto resolve sozinho, inclusive o bot.',
      ],
    },
  ],
  footer:
    'Resumo simplificado das regras oficiais. Em caso de dúvida, vale o texto da carta e as regras oficiais da Ravensburger.',
};


const EDH_TUTORIAL: GameTutorialContent = {
  title: 'Como jogar Magic — Commander (EDH)',
  intro:
    'Você comanda um exército liderado pelo seu comandante. Zere a vida dos oponentes (40 cada) — ou cause 21 de dano de combate com o mesmo comandante num jogador.',
  sections: [
    {
      heading: 'Objetivo',
      bullets: [
        'Cada jogador começa com 40 de vida. Quem chega a 0 (ou compra carta com o deck vazio) sai do jogo; vence o último de pé.',
        'Dano de comandante: 21 de dano de combate do mesmo comandante num jogador elimina esse jogador, mesmo com vida sobrando.',
        'Na MesaTCG dá pra jogar contra bots, em goldfish (sozinho, testando o deck) ou em sala com outras pessoas.',
      ],
    },
    {
      heading: 'Setup',
      bullets: [
        'Deck de exatamente 100 cartas contando o comandante, sem repetições (singleton) — só terrenos básicos podem repetir.',
        'O comandante é uma criatura lendária e começa fora do deck, na zona de comando, visível pra todo mundo.',
        'Mão inicial de 7 cartas, com mulligan se a mão vier ruim.',
      ],
    },
    {
      heading: 'Mana: o recurso do jogo',
      body: 'Quase tudo custa mana. Terrenos geram mana ao serem virados (tap) e você pode baixar 1 terreno por turno. Exemplo: com 3 terrenos em jogo, você paga uma mágica de custo 3, ou duas de custo 1 e 2. As cores importam: uma mágica que pede mana verde precisa de fonte verde. No início do seu turno, tudo que você virou desvira (untap).',
      bullets: [
        'Artefatos, criaturas e encantamentos também podem gerar mana — leia o texto da carta.',
        'Mana não gasta some no fim de cada fase: não adianta acumular.',
      ],
    },
    {
      heading: 'Seu turno (as fases)',
      bullets: [
        'Untap: desvire suas permanentes. Upkeep: efeitos de início de turno. Draw: compre 1 carta.',
        'Main phase 1: baixe terreno, conjure criaturas, artefatos, encantamentos e feitiços.',
        'Combate: declare atacantes, o defensor declara bloqueadores, e o dano acontece (veja o próximo passo).',
        'Main phase 2: mais mágicas e terreno, se ainda não baixou. End: efeitos de fim de turno e descarte até ficar com 7 cartas na mão.',
      ],
    },
    {
      heading: 'Combate',
      bullets: [
        'Ataque com criaturas desviradas: vire cada atacante e diga quem ele está atacando. Criatura que acabou de entrar tem enjoo de invocação e não ataca — salvo com ímpeto (haste).',
        'O defensor pode bloquear com criaturas desviradas dele; criatura bloqueada não acerta o jogador (salvo atropelar/trample, que passa o excesso).',
        'Atacante e bloqueador causam dano igual ao poder um no outro ao mesmo tempo; dano maior ou igual à resistência destrói a criatura.',
        'Exemplo: seu 4/4 ataca, ele bloqueia com um 2/3 — o bloqueador morre (tomou 4), o seu sobrevive com 2 de dano marcado até o fim do turno.',
      ],
    },
    {
      heading: 'O comandante',
      bullets: [
        'Você conjura o comandante da zona de comando pagando o custo dele. Se ele morrer ou for exilado, você pode mandá-lo de volta pra zona de comando em vez do cemitério/exílio.',
        'Cada vez que conjura o comandante da zona de comando de novo, ele custa +2 de mana genérico (imposto do comandante).',
        'As cores do deck são limitadas pela identidade de cor do comandante.',
      ],
    },
    {
      heading: 'Tipos de carta e velocidade',
      bullets: [
        'Criatura, artefato, encantamento, planeswalker e terreno ficam em jogo (permanentes). Mágica instantânea e feitiço resolvem e vão pro cemitério.',
        'Instantânea pode ser conjurada a qualquer momento, inclusive no turno do oponente e em resposta a outra mágica. Feitiço, só na sua main phase com a pilha vazia.',
        'A pilha (stack): a última mágica conjurada resolve primeiro. É assim que respostas e counters funcionam.',
      ],
    },
    {
      heading: 'Na MesaTCG',
      bullets: [
        'Clique numa carta da mão pra selecionar e jogar; clique numa permanente sua pra ativar habilidades ou atacar. Os botões de fase avançam o turno na ordem certa.',
        'Efeitos complexos sem automação segura ficam inertes e documentados; o resto resolve sozinho, inclusive o bot.',
        'Importe sua decklist ou use um dos decks prontos da vitrine pra começar.',
      ],
    },
  ],
  footer:
    'Resumo simplificado das regras oficiais de Commander. Em caso de dúvida, vale o texto da carta e as regras oficiais da Wizards of the Coast.',
};

export interface GameTutorialStep {
  heading: string;
  body?: string;
  bullets?: string[];
}

/**
 * Step-by-step view of a tutorial: an opening step (intro), one step
 * per section, and a closing step. Pure data transform so the modal
 * stays a thin stepper and tests can lock coverage per game.
 */
export function buildTutorialSteps(content: GameTutorialContent): GameTutorialStep[] {
  return [
    { heading: 'Bem-vindo', body: content.intro },
    ...content.sections.map((section) => ({
      heading: section.heading,
      body: section.body,
      bullets: section.bullets,
    })),
    {
      heading: 'Pronto pra jogar',
      body: 'Você já sabe o essencial. Comece uma partida contra o bot ou em goldfish pra praticar sem pressão — e volte aqui quando bater a dúvida.',
    },
  ];
}

export const GAME_TUTORIALS: Partial<Record<GameType, GameTutorialContent>> = {
  edh: EDH_TUTORIAL,
  gundam: GUNDAM_TUTORIAL,
  onepiece: ONEPIECE_TUTORIAL,
  lorcana: LORCANA_TUTORIAL,
};
