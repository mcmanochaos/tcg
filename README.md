# MesaTCG (`mesatcg-edh`)

Mesa virtual gratuita em português para **Magic: The Gathering EDH (Commander)**, **One Piece Card Game**, **Gundam Card Game** e **Disney Lorcana** direto no navegador, com partidas online entre amigos, modo solo (*Goldfish*) e bots.

## Funcionalidades

- **Multiplayer online:** criação e entrada em salas por código (`/room/:roomId`) com sincronização em tempo real via WebSockets e Cloudflare Durable Objects (`GameRoom`).
- **Modos locais:** *Goldfish* (solo, `/local/goldfish`) e partida contra 3 bots (`/local/bots`) com controle de pausa e delay ajustável.
- **Gerenciador de decks (`/decks`):** importação/gerenciamento de decks salvos no navegador e decks iniciais (*starter decks*) prontos para jogar.
- **Integração com Scryfall:** proxy no Worker com cache de 24 horas (`caches.default`) e cache local no cliente para carregamento de imagens e metadados das cartas.
- **Mesa interativa:** zoom de cartas, barra de mão, tabuleiro por jogador, modais de ação, chat e reações com emoji.
- **Visual por jogo:** home em colagem dos 4 universos com painéis de arte e vitrine de decks; mesa como playmat ilustrado (arte em faixa + fundo borrado da mesma arte, sem zoom gigante) com tabuleiro escolhível por jogo (ex.: Nami/Robin no One Piece, vários Gundams, personagens do Lorcana, comandantes no EDH), sleeves de personagem nas pilhas viradas, mão em leque e brilho de plástico nas cartas. Escolhas persistem em `localStorage` (`mesatcg:visual:<jogo>:v1`); dados em `src/client/lib/visualThemes.ts`, componentes em `src/client/components/Playmat.tsx`, artes das mesmas fontes das cartas (Scryfall, proxies do Worker, Lorcast). Deck importado/salvo ganha capa automática na vitrine e na lista (`src/client/lib/deckCover.ts`, referência salva em `coverArtUrl` junto do deck): comandante no Magic (ou primeira lendária que pode ser comandante), líder no One Piece, personagem de maior custo no Lorcana e unidade de maior nível no Gundam; deck antigo sem capa salva resolve na exibição.
- **Jogar lateralmente + tutorial passo a passo:** em celular deitado (landscape com altura ≤520px) as 4 mesas compactam header, cartas do tabuleiro e mão em leque, e os tabuleiros ficam lado a lado onde cabe — portrait e desktop não mudam (camada CSS em `src/client/index.css`, classes `mesa-root/mesa-header/mesa-main/mesa-hand`; aviso dispensável pra girar o aparelho em portrait). O "Como jogar" dos 4 jogos (incl. Commander) virou tutorial em passos (Anterior/Próximo, progresso, "Ver tudo", ✓ ao concluir), conteúdo como dados em `src/client/components/gameTutorials.ts`.
- **Base extensível:** o contrato `GameAdapter` em `src/shared/platform/adapter.ts` permite plugar outros TCGs no futuro usando a mesma estrutura de salas e WebSocket.
- **One Piece Card Game (1×1):** motor completo (5 fases, DON!! anexado só no seu turno, Blocker → Counter → Trigger, keywords), bot, sala online, importação de deck com validação imposta (50 cartas, cores do Líder, 4 cópias, banlist e pares banidos vigentes) e tutorial "Como jogar" na home e na mesa. Os 5 decks prontos são listas reais do meta OP-18 (tier list de dez/2026: Buggy, Rocks.D.Xebec, Luffy ST10, Franky e Enel — fonte registrada em cada deck), com dados auditados contra a optcgapi.com e efeitos estruturados (inertes documentados em `OP_INERT_EFFECTS`). Inclui DON!! deck de 6 do Enel, Stages com Counter do Franky e turno extra do Luffy custo 10. Os antigos starter decks saíram da vitrine e ficam só como legado/testes.
- **Gundam Card Game (1×1):** motor completo (Level × custo, EX Resource, Shields/Burst, Blocker, janela de Action, keywords), bot, sala online, importação de deck com validação (50 cartas, 1–2 cores, 4 cópias, banlist) e tutorial "Como jogar" na home e na mesa. Os 5 decks prontos são listas reais do meta GD06 (torneios de dez/2026, fonte registrada em cada deck), com dados auditados contra a gcg-api (lista oficial da Bandai) e imagens via proxy do Worker.
- **Disney Lorcana (1×1):** motor completo (Inkwell 1/turno só inkável, drying/Rush, quest e challenge com dano dos dois lados, keywords Evasive/Alert/Ward/Bodyguard/Resist/Support/Shift/Singer/Sing Together/Boost, locations e itens ativáveis), bot, sala online, importação de deck com validação imposta (60+ cartas, até 2 tintas, 4 cópias por nome completo, banlist vigente — My Adventure Book banida) e tutorial "Como jogar" na home e na mesa. Os 5 decks prontos são listas reais do meta Core Constructed (DLC Tampa e Comic Con Chattanooga CCQ, nov/dez de 2026: Emerald/Steel Evasive, Amber/Emerald Circle of Life, Amber/Sapphire Detectives, Amber/Amethyst Midrange Demona e Amethyst/Emerald Retro — fonte registrada em cada deck), com dados auditados contra a API do Lorcast (fixture de regressão no repo) e efeitos estruturados (parciais documentados em `LORCANA_INERT_EFFECTS`). Os antigos starter decks saíram da vitrine e ficam só como legado/testes; ids antigos continuam resolvendo.

## Lazy-load por jogo

A home carrega só metadados leves dos decks (`src/client/lib/deckMeta.ts`). Motor, bot, dados de decks builtin e sessão local de cada jogo ficam atrás de import dinâmico no registro `src/client/games/registry.ts` e só baixam quando o jogador escolhe aquele jogo (aba na home, partida local, lobby da sala ou mesa). Para adicionar um jogo novo (Yu-Gi-Oh!, Pokémon...): crie `src/client/games/<jogo>/module.ts` exportando `startLocalGame` (e `preload` opcional), declare os metadados dos decks em `deckMeta.ts` e registre uma entrada em `GAME_MODULES` — home e App não mudam. O teste `deckMeta.test.ts` trava os metadados contra os decks builtin reais.

## Stack

- **Frontend:** React 19, TypeScript 5.9, Vite 7, Tailwind CSS 4 (`@tailwindcss/vite`) e `lucide-react`.
- **Backend / Deploy:** Cloudflare Workers (Wrangler 4) com Durable Objects (`new_sqlite_classes`) e assets estáticos em `./dist/client` com fallback de SPA.
- **Testes:** Vitest 3.

## Estrutura do projeto

```text
src/
├── client/                  # SPA React (lazy loading das rotas)
│   ├── components/          # CardVisual, ManaCostBadges, ErrorBoundary, FanContentFooter
│   ├── games/edh/           # Interface da mesa (EdhTable, PlayerBoard, HandBar, Modals, ChatDrawer, CardZoomModal)
│   ├── lib/                 # roomClient (online/local), scryfallClient, deckStorage, sound
│   └── pages/               # HomePage, DecksPage, LobbyPage
├── server/                  # Cloudflare Worker
│   ├── index.ts             # Rotas HTTP (/api/*) e upgrade WebSocket (/ws/rooms/:id)
│   ├── GameRoom.ts          # Durable Object que gerencia cada sala e estado do jogo
│   └── scryfallProxy.ts     # Proxy com cache de 24h para a API do Scryfall
└── shared/
    ├── platform/            # Contrato genérico GameAdapter e tipos de sala/chat
    └── games/edh/           # Motor EDH compartilhado entre cliente e servidor
        └── __tests__/       # 9 suítes Vitest (combate, comandante, efeitos, mana, bots, parser, sanitização, scryfall, regras)
```

## Rotas e endpoints

### Rotas da SPA
- `/` — página inicial
- `/decks` — gerenciamento e teste de decks
- `/room/:roomId` — lobby e mesa multiplayer
- `/local/goldfish` — modo solo
- `/local/bots` — modo local contra 3 bots

### Endpoints do Worker
- `GET /api/health` — verificação de saúde do serviço
- `POST /api/rooms` — cria uma nova sala e retorna o código gerado
- `GET /api/rooms/:id` — retorna o resumo da sala
- `WS /ws/rooms/:id` — conexão WebSocket da sala
- `POST /api/scryfall/collection` — busca cartas em lote (até 250 identificadores por requisição, com cache de 24h)
- `GET /api/scryfall/named` — busca carta por nome
- `GET /api/gundam/cards?codes=GD05-002,...` — cartas Gundam via gcg-api (cache 24h)
- `GET /api/gundam/image/:code` — arte oficial da Bandai via proxy (cache 7 dias)

## Desenvolvimento local

1. Instale as dependências:
   ```bash
   npm install
   ```

2. Em um terminal, suba o Worker local (porta `8787`):
   ```bash
   npm run dev:worker
   ```

3. Em outro terminal, suba o cliente Vite (porta `5173`):
   ```bash
   npm run dev:client
   ```
   O Vite já faz proxy de `/api` e `/ws` para `http://127.0.0.1:8787`.

## Scripts disponíveis

| Script | Descrição |
| --- | --- |
| `npm run dev:client` | Inicia o servidor de desenvolvimento Vite (frontend) |
| `npm run dev:worker` | Inicia o Cloudflare Worker localmente via Wrangler |
| `npm run build` | Gera o build de produção em `dist/client` |
| `npm run typecheck` | Executa checagem TypeScript do cliente e do Worker |
| `npm run cf-typegen` | Atualiza `worker-configuration.d.ts` com os tipos do Wrangler |
| `npm test` | Executa todas as suítes de teste com Vitest |
| `npm run test:watch` | Executa o Vitest em modo watch |
| `npm run deploy` | Faz build do cliente e publica com `wrangler deploy` |

## Testes

As suítes em `src/shared/games/edh/__tests__/` validam:
- `botSimulation.test.ts` — simulação de partidas com bots
- `combat.test.ts` — regras de combate
- `commander.test.ts` — regras específicas de Commander/EDH
- `deckParser.test.ts` — leitura/parse de listas de deck
- `effects.test.ts` — resolução de efeitos
- `phasesAndMana.test.ts` — fases do turno e pagamento/uso de mana
- `rules.test.ts` — regras gerais
- `sanitization.test.ts` — ocultação de informações privadas por jogador
- `scryfall.test.ts` — parsing e utilitários do Scryfall
