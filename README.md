# MesaTCG (`mesatcg-edh`)

Mesa virtual gratuita em português para **Magic: The Gathering EDH (Commander)** direto no navegador, com partidas online entre amigos, modo solo (*Goldfish*) e bots.

## Funcionalidades

- **Multiplayer online:** criação e entrada em salas por código (`/room/:roomId`) com sincronização em tempo real via WebSockets e Cloudflare Durable Objects (`GameRoom`).
- **Modos locais:** *Goldfish* (solo, `/local/goldfish`) e partida contra 3 bots (`/local/bots`) com controle de pausa e delay ajustável.
- **Gerenciador de decks (`/decks`):** importação/gerenciamento de decks salvos no navegador e decks iniciais (*starter decks*) prontos para jogar.
- **Integração com Scryfall:** proxy no Worker com cache de 24 horas (`caches.default`) e cache local no cliente para carregamento de imagens e metadados das cartas.
- **Mesa interativa:** zoom de cartas, barra de mão, tabuleiro por jogador, modais de ação, chat e reações com emoji.
- **Base extensível:** o contrato `GameAdapter` em `src/shared/platform/adapter.ts` permite plugar outros TCGs no futuro usando a mesma estrutura de salas e WebSocket.

## Lazy-load por jogo

A home carrega só metadados leves dos decks (`src/client/lib/deckMeta.ts`). Motor, bot, dados de decks builtin e sessão local de cada jogo ficam atrás de import dinâmico no registro `src/client/games/registry.ts` e só baixam quando o jogador escolhe aquele jogo (aba na home, partida local, lobby da sala ou mesa). Para adicionar um jogo novo (Gundam, Yu-Gi-Oh!, Pokémon...): crie `src/client/games/<jogo>/module.ts` exportando `startLocalGame` (e `preload` opcional), declare os metadados dos decks em `deckMeta.ts` e registre uma entrada em `GAME_MODULES` — home e App não mudam. O teste `deckMeta.test.ts` trava os metadados contra os decks builtin reais.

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
