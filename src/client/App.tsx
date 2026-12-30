import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { getDeckById, getLorcanaDeckById, getOpDeckById } from './lib/deckStorage.ts';
import {
  enrichLorcanaDeckWithImages,
  hydrateLorcanaDeckFromCache,
  hydrateLorcanaStarterDecksFromCache,
  preloadLorcanaStarterDecks,
} from './lib/lorcanaClient.ts';
import { hydrateOpDeckFromCache } from './lib/onePieceClient.ts';
import {
  LocalLorcanaRoomSession,
  LocalOpRoomSession,
  LocalRoomSession,
  OnlineRoomClient,
  loadSavedLocalLorcanaGame,
  type AnyGameAction,
  type AnySanitizedGameState,
  type SavedLocalLorcanaGame,
} from './lib/roomClient.ts';
import {
  enrichDecksWithScryfallImages,
  hydrateDeckFromCache,
  hydrateStarterDecksFromCache,
  preloadStarterDecks,
} from './lib/scryfallClient.ts';
import { HomePage } from './pages/HomePage.tsx';
import { getFormatConfig, type MagicFormatId } from '../shared/games/edh/formats.ts';
import { hasWebpImages } from '../shared/games/edh/scryfall.ts';
import { STARTER_DECKS } from '../shared/games/edh/starterDecks.ts';
import type { CardDefinition, EdhAction, SanitizedEdhState } from '../shared/games/edh/types.ts';
import { OP_STARTER_DECKS } from '../shared/games/onepiece/starterDecks.ts';
import type { OpAction, SanitizedOpState } from '../shared/games/onepiece/types.ts';
import { LORCANA_STARTER_DECKS } from '../shared/games/lorcana/starterDecks.ts';
import type {
  LorcanaAction,
  LorcanaCardDefinition,
  SanitizedLorcanaState,
} from '../shared/games/lorcana/types.ts';
import type { ChatMessage, ReactionEvent, RoomSnapshot } from '../shared/platform/types.ts';

const DecksPage = lazy(() =>
  import('./pages/DecksPage.tsx').then((m) => ({ default: m.DecksPage })),
);
const LobbyPage = lazy(() =>
  import('./pages/LobbyPage.tsx').then((m) => ({ default: m.LobbyPage })),
);
const EdhTable = lazy(() =>
  import('./games/edh/EdhTable.tsx').then((m) => ({ default: m.EdhTable })),
);
const OnePieceTable = lazy(() =>
  import('./games/onepiece/OnePieceTable.tsx').then((m) => ({ default: m.OnePieceTable })),
);
const LorcanaTable = lazy(() =>
  import('./games/lorcana/LorcanaTable.tsx').then((m) => ({ default: m.LorcanaTable })),
);

const PLAYER_NAME_KEY = 'mesatcg:player-name:v1';

function readStoredName(): string {
  try {
    return window.localStorage.getItem(PLAYER_NAME_KEY) ?? 'Jogador';
  } catch {
    return 'Jogador';
  }
}

function LoadingFallback() {
  return (
    <div className="mesa-felt flex min-h-screen items-center justify-center text-sm text-slate-300">
      Carregando mesa...
    </div>
  );
}

export function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [playerName, setPlayerName] = useState<string>(readStoredName);
  const [snapshot, setSnapshot] = useState<RoomSnapshot<AnySanitizedGameState> | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [lastReaction, setLastReaction] = useState<ReactionEvent | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startingMatch, setStartingMatch] = useState(false);

  const onlineRef = useRef<OnlineRoomClient | null>(null);
  const localRef = useRef<LocalRoomSession | null>(null);
  const localOpRef = useRef<LocalOpRoomSession | null>(null);
  const localLorcanaRef = useRef<LocalLorcanaRoomSession | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const startingMatchRef = useRef(false);

  // Immediately hydrate starter decks from localStorage/memory cache and preload missing art
  useEffect(() => {
    hydrateStarterDecksFromCache();
    void preloadStarterDecks();
    hydrateLorcanaStarterDecksFromCache();
    void preloadLorcanaStarterDecks();
  }, []);

  const showToast = (text: string) => {
    setToastText(text);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastText(null), 3500);
  };

  const navigate = (nextPath: string) => {
    if (nextPath !== window.location.pathname) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
  };

  const handlePlayerNameChange = (name: string) => {
    setPlayerName(name);
    try {
      window.localStorage.setItem(PLAYER_NAME_KEY, name);
    } catch {
      // Ignore storage error
    }
  };

  const cleanupSessions = () => {
    onlineRef.current?.disconnect();
    onlineRef.current = null;
    localRef.current?.destroy();
    localRef.current = null;
    localOpRef.current?.destroy();
    localOpRef.current = null;
    localLorcanaRef.current?.destroy();
    localLorcanaRef.current = null;
    setSnapshot(null);
    setPlayerId(null);
    setChat([]);
    setError(null);
    setConnected(false);
  };

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Dynamic document.title per route (room title follows the room's game once known)
  useEffect(() => {
    const roomMatch = pathname.match(/^\/room\/([A-Za-z0-9]+)$/);
    if (roomMatch) {
      const gameLabel =
        snapshot?.gameType === 'onepiece'
          ? 'One Piece CG'
          : snapshot?.gameType === 'lorcana'
            ? 'Disney Lorcana'
            : snapshot
              ? 'EDH Table'
              : 'MesaTCG';
      document.title = `Sala ${roomMatch[1].toUpperCase()} · ${gameLabel}`;
    } else if (pathname.startsWith('/decks')) {
      document.title = 'Decks · MesaTCG';
    } else if (pathname.startsWith('/local/onepiece')) {
      document.title = 'One Piece CG 1×1 · MesaTCG';
    } else if (pathname.startsWith('/local/lorcana')) {
      document.title = 'Disney Lorcana · MesaTCG';
    } else if (pathname.startsWith('/local/goldfish')) {
      document.title = 'Solo (Goldfish) · EDH Table';
    } else if (pathname.startsWith('/local/bots')) {
      document.title = 'Partida vs Bots · EDH Table';
    } else {
      document.title = 'MesaTCG — Magic: The Gathering EDH (Commander)';
    }
  }, [pathname, snapshot?.gameType]);

  // Handle online room route (/room/:roomId)
  useEffect(() => {
    const match = pathname.match(/^\/room\/([A-Za-z0-9]+)$/);
    if (!match) {
      if (onlineRef.current) cleanupSessions();
      return;
    }

    const roomId = match[1].toUpperCase();
    cleanupSessions();

    const client = new OnlineRoomClient(roomId, playerName || 'Jogador', (ev) => {
      if (ev.connected !== undefined) setConnected(ev.connected);
      if (ev.playerId) setPlayerId(ev.playerId);
      if (ev.snapshot) {
        setSnapshot(ev.snapshot);
        setChat(ev.snapshot.chat);
      }
      if (ev.chatMessage) setChat((prev) => [...prev, ev.chatMessage!]);
      if (ev.reaction) {
        setLastReaction(ev.reaction);
        window.setTimeout(() => setLastReaction(null), 2500);
      }
      if (ev.error) {
        setError(ev.error);
        showToast(ev.error);
      }
      if (ev.notice) showToast(ev.notice);
    });
    onlineRef.current = client;
    client.connect();

    return () => {
      client.disconnect();
      if (onlineRef.current === client) onlineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const startLocalGameAsync = async (
    mode: 'goldfish' | 'bots',
    deckId: string,
    formatId?: MagicFormatId,
  ) => {
    if (startingMatchRef.current) return;
    startingMatchRef.current = true;
    setStartingMatch(true);

    try {
      cleanupSessions();
      const baseDeck = getDeckById(deckId) ?? STARTER_DECKS[0];
      const format = getFormatConfig(formatId ?? baseDeck.formatId);
      const botCount = mode === 'bots' ? Math.max(1, format.defaultPlayers - 1) : 0;
      const matchDecks = (() => {
        if (mode !== 'bots') return [baseDeck];
        if (!format.usesCommander) return [baseDeck];
        const availableStarters = STARTER_DECKS.filter((d) => d.id !== baseDeck.id);
        const pool = availableStarters.length >= 3 ? availableStarters : STARTER_DECKS;
        return [baseDeck, pool[0 % pool.length], pool[1 % pool.length], pool[2 % pool.length]];
      })();

      let readyDecks = matchDecks.map((d) => hydrateDeckFromCache(d));
      const needsFetch = readyDecks.some((deck) =>
        Object.values(deck.definitions).some((def) => !hasWebpImages(def)),
      );

      let pendingEnrich: Promise<typeof readyDecks> | null = null;
      if (needsFetch) {
        pendingEnrich = enrichDecksWithScryfallImages(readyDecks);
        const raceResult = await Promise.race([
          pendingEnrich,
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 7000)),
        ]);
        if (raceResult) {
          readyDecks = raceResult;
          pendingEnrich = null;
        }
      }

      const session = new LocalRoomSession({
        mode,
        formatId: format.id,
        playerName: playerName || 'Você',
        playerDeck: readyDecks[0],
        botCount,
        botDelayMs: 1100,
        onEvent: (ev) => {
          if (ev.connected !== undefined) setConnected(ev.connected);
          if (ev.playerId) setPlayerId(ev.playerId);
          if (ev.snapshot) {
            setSnapshot(ev.snapshot);
            setChat(ev.snapshot.chat);
          }
          if (ev.chatMessage) setChat((prev) => [...prev, ev.chatMessage!]);
          if (ev.reaction) {
            setLastReaction(ev.reaction);
            window.setTimeout(() => setLastReaction(null), 2500);
          }
          if (ev.error) showToast(ev.error);
          if (ev.notice) showToast(ev.notice);
        },
      });
      localRef.current = session;
      session.start();
      navigate(`/local/${mode}`);

      // If loading hit the 7s timeout, merge the remaining WebP art once batches finish
      if (pendingEnrich) {
        void pendingEnrich.then((lateDecks) => {
          if (localRef.current !== session) return;
          const merged: Record<string, CardDefinition> = {};
          for (const d of lateDecks) {
            Object.assign(merged, d.definitions);
          }
          session.mergeDefinitions(merged);
        });
      }
    } finally {
      startingMatchRef.current = false;
      setStartingMatch(false);
    }
  };

  const startLocalGame = (
    mode: 'goldfish' | 'bots',
    deckId: string,
    formatId?: MagicFormatId,
  ) => {
    void startLocalGameAsync(mode, deckId, formatId);
  };

  const startLocalOpGame = (mode: 'goldfish' | 'bots', deckId: string) => {
    cleanupSessions();
    const rawDeck = getOpDeckById(deckId) ?? OP_STARTER_DECKS[0];
    const deck = hydrateOpDeckFromCache(rawDeck);
    let session: LocalOpRoomSession;
    try {
      session = new LocalOpRoomSession({
      mode,
      playerName: playerName || 'Você',
      playerDeck: deck,
      botDelayMs: 950,
      onEvent: (ev) => {
        if (ev.connected !== undefined) setConnected(ev.connected);
        if (ev.playerId) setPlayerId(ev.playerId);
        if (ev.snapshot) {
          setSnapshot(ev.snapshot);
          setChat(ev.snapshot.chat);
        }
        if (ev.chatMessage) setChat((prev) => [...prev, ev.chatMessage!]);
        if (ev.reaction) {
          setLastReaction(ev.reaction);
          window.setTimeout(() => setLastReaction(null), 2500);
        }
        if (ev.error) showToast(ev.error);
        if (ev.notice) showToast(ev.notice);
      },
      });
    } catch (err) {
      // Deck inválido (ex.: salvo antes da validação imposta): bloqueia com o motivo.
      showToast(err instanceof Error ? err.message : 'Não foi possível iniciar a partida One Piece.');
      return;
    }
    localOpRef.current = session;
    session.start();
    navigate(`/local/onepiece-${mode}`);
  };

  const startLocalLorcanaGame = (
    mode: 'goldfish' | 'bots',
    deckId: string,
    restore?: SavedLocalLorcanaGame,
  ) => {
    cleanupSessions();
    const rawDeck = getLorcanaDeckById(deckId) ?? LORCANA_STARTER_DECKS[0];
    const deck = hydrateLorcanaDeckFromCache(rawDeck);
    const session = new LocalLorcanaRoomSession({
      mode,
      playerName: restore?.playerName || playerName || 'Você',
      playerDeck: deck,
      botDelayMs: 950,
      restore,
      onEvent: (ev) => {
        if (ev.connected !== undefined) setConnected(ev.connected);
        if (ev.playerId) setPlayerId(ev.playerId);
        if (ev.snapshot) {
          setSnapshot(ev.snapshot);
          setChat(ev.snapshot.chat);
        }
        if (ev.chatMessage) setChat((prev) => [...prev, ev.chatMessage!]);
        if (ev.reaction) {
          setLastReaction(ev.reaction);
          window.setTimeout(() => setLastReaction(null), 2500);
        }
        if (ev.error) showToast(ev.error);
        if (ev.notice) showToast(ev.notice);
      },
    });
    localLorcanaRef.current = session;
    session.start();
    navigate(`/local/lorcana-${mode}`);

    // Hydrate AVIF images asynchronously in background without delaying launch
    const decksToEnrich =
      mode === 'bots'
        ? [
            deck,
            LORCANA_STARTER_DECKS.find((d) => d.id !== deck.id) ?? LORCANA_STARTER_DECKS[0],
          ]
        : [deck];
    void Promise.all(decksToEnrich.map((d) => enrichLorcanaDeckWithImages(d))).then((enriched) => {
      if (localLorcanaRef.current !== session) return;
      const merged: Record<string, LorcanaCardDefinition> = {};
      for (const d of enriched) {
        Object.assign(merged, d.definitions);
      }
      session.mergeDefinitions(merged);
    });
  };

  // Reload/crash recovery: landing on a local Lorcana route with no live
  // session restores the persisted in-progress game, if one exists.
  useEffect(() => {
    const match = pathname.match(/^\/local\/lorcana-(goldfish|bots)$/);
    if (!match || localLorcanaRef.current) return;
    const saved = loadSavedLocalLorcanaGame();
    if (!saved || saved.mode !== match[1]) return;
    startLocalLorcanaGame(saved.mode, saved.playerDeckId, saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const handleLeaveToHome = () => {
    cleanupSessions();
    navigate('/');
  };

  const dispatchAction = (action: AnyGameAction) => {
    if (localLorcanaRef.current) {
      localLorcanaRef.current.dispatchAction(action as LorcanaAction);
    } else if (localOpRef.current) {
      localOpRef.current.dispatchAction(action as OpAction);
    } else if (localRef.current) {
      localRef.current.dispatchAction(action as EdhAction);
    } else if (onlineRef.current) {
      onlineRef.current.send({ type: 'game_action', action });
    }
  };

  const sendChat = (text: string) => {
    if (localLorcanaRef.current) {
      localLorcanaRef.current.sendChat(text);
    } else if (localOpRef.current) {
      localOpRef.current.sendChat(text);
    } else if (localRef.current) {
      localRef.current.sendChat(text);
    } else if (onlineRef.current) {
      onlineRef.current.send({ type: 'chat_send', text });
    }
  };

  const sendReaction = (emoji: string) => {
    if (localLorcanaRef.current) {
      localLorcanaRef.current.sendReaction(emoji);
    } else if (localOpRef.current) {
      localOpRef.current.sendReaction(emoji);
    } else if (localRef.current) {
      localRef.current.sendReaction(emoji);
    } else if (onlineRef.current) {
      onlineRef.current.send({ type: 'reaction_send', emoji });
    }
  };

  return (
    <ErrorBoundary>
      <Suspense fallback={<LoadingFallback />}>
        {pathname === '/decks' ? (
          <DecksPage
            onNavigate={navigate}
            onTestGoldfish={(deckId) => startLocalGame('goldfish', deckId)}
            onTestOpGame={startLocalOpGame}
            onTestLorcanaGame={startLocalLorcanaGame}
          />
        ) : (pathname.startsWith('/room/') || pathname.startsWith('/local/')) &&
          snapshot?.gameState &&
          playerId ? (
          snapshot.gameType === 'lorcana' ? (
            <LorcanaTable
              roomId={snapshot.roomId}
              state={snapshot.gameState as SanitizedLorcanaState}
              playerId={playerId}
              chat={chat}
              lastReaction={lastReaction}
              toastText={toastText}
              botDelayMs={snapshot.botDelayMs}
              botsPaused={snapshot.botsPaused}
              hasBots={snapshot.seats.some((s) => s.isBot)}
              isHost={Boolean(snapshot.seats.find((s) => s.playerId === playerId)?.isHost)}
              onSetBotDelay={(ms) => {
                if (localLorcanaRef.current) localLorcanaRef.current.setBotDelay(ms);
                else onlineRef.current?.send({ type: 'set_bot_delay', botDelayMs: ms });
              }}
              onToggleBotsPause={(paused) => {
                if (localLorcanaRef.current) localLorcanaRef.current.toggleBotsPause(paused);
                else onlineRef.current?.send({ type: 'toggle_bots_pause', paused });
              }}
              onAction={(action) => dispatchAction(action)}
              onSendChat={sendChat}
              onSendReaction={sendReaction}
              onLeave={handleLeaveToHome}
            />
          ) : snapshot.gameType === 'onepiece' ? (
            <OnePieceTable
              roomId={snapshot.roomId}
              state={snapshot.gameState as SanitizedOpState}
              playerId={playerId}
              chat={chat}
              lastReaction={lastReaction}
              toastText={toastText}
              botDelayMs={snapshot.botDelayMs}
              botsPaused={snapshot.botsPaused}
              hasBots={snapshot.seats.some((s) => s.isBot)}
              isHost={Boolean(snapshot.seats.find((s) => s.playerId === playerId)?.isHost)}
              onSetBotDelay={(ms) => {
                if (localOpRef.current) localOpRef.current.setBotDelay(ms);
                else onlineRef.current?.send({ type: 'set_bot_delay', botDelayMs: ms });
              }}
              onToggleBotsPause={(paused) => {
                if (localOpRef.current) localOpRef.current.toggleBotsPause(paused);
                else onlineRef.current?.send({ type: 'toggle_bots_pause', paused });
              }}
              onAction={(action) => dispatchAction(action)}
              onSendChat={sendChat}
              onSendReaction={sendReaction}
              onLeave={handleLeaveToHome}
            />
          ) : (
            <EdhTable
              roomId={snapshot.roomId}
              state={snapshot.gameState as SanitizedEdhState}
              playerId={playerId}
              chat={chat}
              lastReaction={lastReaction}
              toastText={toastText}
              botDelayMs={snapshot.botDelayMs}
              botsPaused={snapshot.botsPaused}
              hasBots={snapshot.seats.some((s) => s.isBot)}
              isHost={Boolean(snapshot.seats.find((s) => s.playerId === playerId)?.isHost)}
              onSetBotDelay={(ms) => {
                if (localRef.current) localRef.current.setBotDelay(ms);
                else onlineRef.current?.send({ type: 'set_bot_delay', botDelayMs: ms });
              }}
              onToggleBotsPause={(paused) => {
                if (localRef.current) localRef.current.toggleBotsPause(paused);
                else onlineRef.current?.send({ type: 'toggle_bots_pause', paused });
              }}
              onAction={(action) => dispatchAction(action)}
              onSendChat={sendChat}
              onSendReaction={sendReaction}
              onLeave={handleLeaveToHome}
            />
          )
        ) : pathname.startsWith('/room/') && !snapshot ? (
          // Room state not known yet: never flash the EDH lobby for another game's room
          <LoadingFallback />
        ) : pathname.startsWith('/room/') ? (
          <LobbyPage
            snapshot={snapshot}
            playerId={playerId}
            connected={connected}
            error={error}
            chat={chat}
            onSend={(msg) => onlineRef.current?.send(msg)}
            onLeave={handleLeaveToHome}
          />
        ) : (
          <HomePage
            playerName={playerName}
            onPlayerNameChange={handlePlayerNameChange}
            onNavigate={navigate}
            onStartLocal={startLocalGame}
            onStartLocalOp={startLocalOpGame}
            onStartLocalLorcana={startLocalLorcanaGame}
          />
        )}
      </Suspense>
      {startingMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="mesa-panel flex items-center gap-3 rounded-2xl px-5 py-4 text-sm text-slate-100">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
            <span>Carregando imagens WebP da Scryfall...</span>
          </div>
        </div>
      )}
    </ErrorBoundary>
  );
}
export default App;
