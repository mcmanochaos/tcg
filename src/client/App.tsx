import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { loadGameModule } from './games/registry.ts';
import {
  OnlineRoomClient,
  loadSavedLocalLorcanaGame,
  type AnyGameAction,
  type AnySanitizedGameState,
  type LocalSessionHandle,
  type RoomEventHandler,
  type SavedLocalLorcanaGame,
} from './lib/roomClient.ts';
import { HomePage } from './pages/HomePage.tsx';
import { GuidedCoach } from './tutorial/GuidedCoach.tsx';
import {
  markGuidedTutorialDone,
  type GuidedTutorialScript,
} from './tutorial/guided.ts';
import type { MagicFormatId } from '../shared/games/edh/formats.ts';
import type { SanitizedEdhState } from '../shared/games/edh/types.ts';
import type { SanitizedOpState } from '../shared/games/onepiece/types.ts';
import type { SanitizedLorcanaState } from '../shared/games/lorcana/types.ts';
import type { SanitizedGundamState } from '../shared/games/gundam/types.ts';
import type { ChatMessage, GameType, ReactionEvent, RoomSnapshot } from '../shared/platform/types.ts';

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
const GundamTable = lazy(() =>
  import('./games/gundam/GundamTable.tsx').then((m) => ({ default: m.GundamTable })),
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
  // Guided "Aprender a jogar" match: script + current step. While active,
  // dispatchAction only lets the step's action through.
  const [tutorial, setTutorial] = useState<{
    script: GuidedTutorialScript;
    stepIndex: number;
    finished: boolean;
  } | null>(null);

  const onlineRef = useRef<OnlineRoomClient | null>(null);
  const localRef = useRef<LocalSessionHandle | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const startingMatchRef = useRef(false);
  // Last local Lorcana setup, so the table's "Jogar de novo" restarts the
  // same mode/deck (the bot deck is derived from the player's, as at start).
  const lastLocalLorcanaRef = useRef<{ mode: 'goldfish' | 'bots'; deckId: string } | null>(null);
  const lastLocalGundamRef = useRef<{ mode: 'goldfish' | 'bots'; deckId: string } | null>(null);
  const lastLocalOpRef = useRef<{ mode: 'goldfish' | 'bots'; deckId: string } | null>(null);

  // Starter-deck art preloads happen per game, when the player picks the
  // game on the home screen (see games/registry.ts preloadGame), so the
  // initial bundle carries no game engine or deck data.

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
    setSnapshot(null);
    setPlayerId(null);
    setChat([]);
    setError(null);
    setConnected(false);
    setTutorial(null);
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
            : snapshot?.gameType === 'gundam'
              ? 'Gundam CG'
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
    } else if (pathname.startsWith('/local/gundam')) {
      document.title = 'Gundam Card Game 1×1 · MesaTCG';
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

  const handleLocalEvent: RoomEventHandler = (ev) => {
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
  };

  /**
   * Starts a local game through the lazy per-game module: the engine, bot
   * and deck data for that game load on demand, never with the home.
   */
  const startLocal = async (
    game: GameType,
    mode: 'goldfish' | 'bots',
    deckId: string,
    options?: {
      formatId?: MagicFormatId;
      restore?: SavedLocalLorcanaGame;
      tutorial?: boolean;
    },
  ) => {
    if (startingMatchRef.current) return;
    startingMatchRef.current = true;
    if (game === 'edh') setStartingMatch(true);
    try {
      cleanupSessions();
      const mod = await loadGameModule(game);
      const session = await mod.startLocalGame({
        mode,
        deckId,
        formatId: options?.formatId,
        playerName: playerName || 'Você',
        onEvent: handleLocalEvent,
        restore: options?.restore,
        tutorial: options?.tutorial,
      });
      localRef.current = session;
      if (options?.tutorial && session.tutorialScript) {
        setTutorial({ script: session.tutorialScript, stepIndex: 0, finished: false });
      }
      navigate(
        game === 'edh' ? `/local/${mode}` : `/local/${game}-${mode}`,
      );
    } catch (err) {
      // Ex.: deck One Piece inválido salvo antes da validação imposta.
      showToast(
        err instanceof Error ? err.message : 'Não foi possível iniciar a partida.',
      );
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
    void startLocal('edh', mode, deckId, { formatId });
  };

  const startLocalOpGame = (mode: 'goldfish' | 'bots', deckId: string) => {
    lastLocalOpRef.current = { mode, deckId };
    void startLocal('onepiece', mode, deckId);
  };

  const rematchLocalOp = () => {
    const cfg = lastLocalOpRef.current;
    if (cfg) startLocalOpGame(cfg.mode, cfg.deckId);
  };

  const startLocalLorcanaGame = (
    mode: 'goldfish' | 'bots',
    deckId: string,
    restore?: SavedLocalLorcanaGame,
  ) => {
    lastLocalLorcanaRef.current = { mode, deckId };
    void startLocal('lorcana', mode, deckId, { restore });
  };

  const startLocalGundamGame = (mode: 'goldfish' | 'bots', deckId: string) => {
    lastLocalGundamRef.current = { mode, deckId };
    void startLocal('gundam', mode, deckId);
  };

  const rematchLocalGundam = () => {
    const cfg = lastLocalGundamRef.current;
    if (cfg) startLocalGundamGame(cfg.mode, cfg.deckId);
  };

  const rematchLocalLorcana = () => {
    const cfg = lastLocalLorcanaRef.current;
    if (cfg) startLocalLorcanaGame(cfg.mode, cfg.deckId);
  };

  const startTutorial = (game: GameType) => {
    void startLocal(game, 'bots', 'tutorial', { tutorial: true });
  };

  const advanceTutorial = () => {
    setTutorial((prev) => {
      if (!prev || prev.finished) return prev;
      const nextIndex = prev.stepIndex + 1;
      if (nextIndex >= prev.script.steps.length) {
        markGuidedTutorialDone(prev.script.game);
        return { ...prev, stepIndex: nextIndex, finished: true };
      }
      return { ...prev, stepIndex: nextIndex };
    });
  };

  // Auto-advance steps that wait on game state (bot turn, phase change).
  useEffect(() => {
    if (!tutorial || tutorial.finished || !snapshot?.gameState || !playerId) return;
    const step = tutorial.script.steps[tutorial.stepIndex];
    if (step?.advanceWhen?.(snapshot.gameState, playerId)) {
      advanceTutorial();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tutorial, snapshot, playerId]);

  // Reload/crash recovery: landing on a local Lorcana route with no live
  // session restores the persisted in-progress game, if one exists.
  useEffect(() => {
    const match = pathname.match(/^\/local\/lorcana-(goldfish|bots)$/);
    if (!match || localRef.current) return;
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
    if (tutorial && !tutorial.finished && snapshot?.gameState && playerId) {
      const step = tutorial.script.steps[tutorial.stepIndex];
      if (step) {
        if (step.matchAction?.(action, snapshot.gameState, playerId)) {
          localRef.current?.dispatchAction(action);
          // Steps with both matchAction and advanceWhen advance by state
          // (e.g. pass the Action window, then wait for the bot's turn).
          if (!step.advanceWhen) advanceTutorial();
          return;
        }
        if (step.allow?.(action, snapshot.gameState, playerId)) {
          localRef.current?.dispatchAction(action);
          return;
        }
        // Info/wait steps block everything not explicitly allowed, so
        // stray clicks (undo, manual draw, concede) can't derail the script.
        showToast(`🎓 ${step.instruction}`);
        return;
      }
    }
    if (localRef.current) {
      localRef.current.dispatchAction(action);
    } else if (onlineRef.current) {
      onlineRef.current.send({ type: 'game_action', action });
    }
  };

  const sendChat = (text: string) => {
    if (localRef.current) {
      localRef.current.sendChat(text);
    } else if (onlineRef.current) {
      onlineRef.current.send({ type: 'chat_send', text });
    }
  };

  const sendReaction = (emoji: string) => {
    if (localRef.current) {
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
            onTestGundamGame={startLocalGundamGame}
          />
        ) : (pathname.startsWith('/room/') || pathname.startsWith('/local/')) &&
          snapshot?.gameState &&
          playerId ? (
          snapshot.gameType === 'gundam' ? (
            <GundamTable
              roomId={snapshot.roomId}
              state={snapshot.gameState as SanitizedGundamState}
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
              onRematch={
                pathname.startsWith('/local/gundam') ? rematchLocalGundam : undefined
              }
            />
          ) : snapshot.gameType === 'lorcana' ? (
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
              onRematch={
                pathname.startsWith('/local/lorcana') ? rematchLocalLorcana : undefined
              }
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
              onRematch={
                pathname.startsWith('/local/onepiece') ? rematchLocalOp : undefined
              }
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
            onStartLocalGundam={startLocalGundamGame}
            onStartTutorial={startTutorial}
          />
        )}
      </Suspense>
      {tutorial && snapshot?.gameState && playerId && (
        <GuidedCoach
          title={tutorial.script.title}
          step={tutorial.script.steps[tutorial.stepIndex] ?? null}
          stepIndex={tutorial.stepIndex}
          totalSteps={tutorial.script.steps.length}
          finished={tutorial.finished}
          onInfoNext={advanceTutorial}
          onSkipStep={advanceTutorial}
          onExit={() => setTutorial(null)}
          onLeaveHome={handleLeaveToHome}
        />
      )}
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
