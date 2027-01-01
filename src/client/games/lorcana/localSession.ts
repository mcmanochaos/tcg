import { executeSafeLorcanaBotStep } from '../../../shared/games/lorcana/botAI.ts';
import { createInitialLorcanaState, lorcanaGameAdapter } from '../../../shared/games/lorcana/engine.ts';
import { LORCANA_META_DECKS } from '../../../shared/games/lorcana/metaDecks.ts';
import type {
  LorcanaAction,
  LorcanaCardDefinition,
  LorcanaGameState,
  LorcanaSavedDeck,
} from '../../../shared/games/lorcana/types.ts';
import type { ChatMessage, LobbySeat } from '../../../shared/platform/types.ts';
import {
  LOCAL_LORCANA_SAVE_KEY,
  clearSavedLocalLorcanaGame,
  type RoomEventHandler,
  type SavedLocalLorcanaGame,
} from '../../lib/roomClient.ts';

/**
 * Local in-browser session running the exact same Lorcana engine,
 * sanitization, and bot AI for instant Goldfish and 1x1 vs-Bot matches.
 * The in-progress game is persisted to localStorage on every snapshot so
 * a reload (or a table crash) does not lose the match; the save is
 * cleared when the game finishes and overwritten when a new one starts.
 */
export class LocalLorcanaRoomSession {
  private readonly mode: 'goldfish' | 'bots';
  private readonly localPlayerId = 'local-player';
  private readonly onEvent: RoomEventHandler;
  private state: LorcanaGameState;
  private seats: LobbySeat[];
  private chat: ChatMessage[] = [];
  private botDelayMs = 1000;
  private botsPaused = false;
  private botTimer: number | null = null;
  private destroyed = false;
  private readonly disablePersist: boolean;

  private readonly playerName: string;
  private readonly playerDeckId: string;

  constructor(params: {
    mode: 'goldfish' | 'bots';
    playerName: string;
    playerDeck: LorcanaSavedDeck;
    botDelayMs?: number;
    onEvent: RoomEventHandler;
    restore?: SavedLocalLorcanaGame;
    /** Tutorial: fixed bot deck, deterministic shuffle, no save overwrite. */
    botDeck?: LorcanaSavedDeck;
    rng?: () => number;
    disablePersist?: boolean;
  }) {
    this.mode = params.mode;
    this.onEvent = params.onEvent;
    this.botDelayMs = params.botDelayMs ?? 1000;
    this.playerName = params.playerName;
    this.playerDeckId = params.playerDeck.id;
    this.disablePersist = params.disablePersist ?? false;

    if (params.restore && params.restore.mode === params.mode) {
      this.seats = params.restore.seats;
      this.chat = params.restore.chat ?? [];
      this.state = { ...params.restore.state, undoStack: [], pendingChoice: params.restore.state.pendingChoice ?? null };
      return;
    }

    const seats: LobbySeat[] = [
      {
        playerId: this.localPlayerId,
        name: params.playerName || 'Você',
        isBot: false,
        isHost: true,
        ready: true,
        connected: true,
        deckId: params.playerDeck.id,
        deckName: params.playerDeck.name,
      },
    ];

    const decksByPlayerId: Record<string, LorcanaSavedDeck> = {
      [this.localPlayerId]: params.playerDeck,
    };

    if (params.mode === 'bots') {
      const oppDeck =
        params.botDeck ??
        LORCANA_META_DECKS.find((d) => d.id !== params.playerDeck.id) ??
        LORCANA_META_DECKS[0];
      const botId = 'lor-bot-1';
      seats.push({
        playerId: botId,
        name: `Bot ${oppDeck.name.split(' ')[0]}`,
        isBot: true,
        isHost: false,
        ready: true,
        connected: true,
        deckId: oppDeck.id,
        deckName: oppDeck.name,
        botArchetype: oppDeck.archetype,
      });
      decksByPlayerId[botId] = oppDeck;
    }

    this.seats = seats;
    this.state = createInitialLorcanaState({
      seats,
      decksByPlayerId,
      mode: params.mode,
      now: Date.now(),
      rng: params.rng,
    });
  }

  start(): void {
    this.onEvent({ playerId: this.localPlayerId, connected: true });
    this.emitSnapshot();
    this.scheduleBotIfNeeded();
  }

  setBotDelay(ms: number): void {
    this.botDelayMs = Math.max(400, Math.min(4000, ms));
    this.emitSnapshot();
  }

  toggleBotsPause(paused?: boolean): void {
    this.botsPaused = paused ?? !this.botsPaused;
    if (this.botsPaused && this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    this.emitSnapshot();
    if (!this.botsPaused) {
      this.scheduleBotIfNeeded();
    }
  }

  dispatchAction(action: LorcanaAction): void {
    const res = lorcanaGameAdapter.applyAction(
      this.state,
      this.localPlayerId,
      action,
      Date.now(),
    );
    if (!res.ok) {
      this.onEvent({ error: res.error ?? 'Ação inválida.' });
      return;
    }
    this.state = res.state;
    if (res.notice) this.onEvent({ notice: res.notice });
    this.emitSnapshot();
    this.scheduleBotIfNeeded();
  }

  sendChat(text: string): void {
    const clean = text.trim().slice(0, 280);
    if (!clean) return;
    const msg: ChatMessage = {
      id: `lor-local-msg-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      senderId: this.localPlayerId,
      senderName: this.seats[0].name,
      text: clean,
      timestamp: Date.now(),
    };
    this.chat.push(msg);
    this.onEvent({ chatMessage: msg });
  }

  sendReaction(emoji: string): void {
    this.onEvent({
      reaction: {
        id: `lor-local-rx-${Date.now()}`,
        senderId: this.localPlayerId,
        senderName: this.seats[0].name,
        emoji,
        timestamp: Date.now(),
      },
    });
  }

  private persist(): void {
    if (this.disablePersist) return;
    try {
      if (this.state.winnerId) {
        clearSavedLocalLorcanaGame();
        return;
      }
      const saved: SavedLocalLorcanaGame = {
        mode: this.mode,
        playerName: this.playerName,
        playerDeckId: this.playerDeckId,
        seats: this.seats,
        chat: this.chat.slice(-50),
        // Undo snapshots are bulky and not needed across reloads.
        state: { ...this.state, undoStack: [] },
        savedAt: Date.now(),
      };
      window.localStorage.setItem(LOCAL_LORCANA_SAVE_KEY, JSON.stringify(saved));
    } catch {
      // Quota exceeded — the live game keeps working without persistence.
    }
  }

  private emitSnapshot(): void {
    this.persist();
    this.onEvent({
      snapshot: {
        roomId: this.mode === 'goldfish' ? 'LOR-SOLO' : 'LOR-BOT',
        gameType: 'lorcana',
        formatId: 'lorcana-1v1',
        status: this.state.winnerId ? 'finished' : 'playing',
        hostId: this.localPlayerId,
        seats: this.seats,
        maxPlayers: this.seats.length,
        botDelayMs: this.botDelayMs,
        botsPaused: this.botsPaused,
        chat: this.chat,
        gameState: lorcanaGameAdapter.sanitizeForPlayer(this.state, this.localPlayerId),
      },
    });
  }

  private scheduleBotIfNeeded(): void {
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.botsPaused) return;
    const check = lorcanaGameAdapter.needsBotStep(this.state);
    if (!check.shouldAct || !check.botId) return;

    this.botTimer = window.setTimeout(() => {
      this.botTimer = null;
      if (this.botsPaused) return;
      const stepCheck = lorcanaGameAdapter.needsBotStep(this.state);
      if (!stepCheck.shouldAct || !stepCheck.botId) return;
      const step = executeSafeLorcanaBotStep(this.state, stepCheck.botId, Date.now());
      this.state = step.state;
      this.emitSnapshot();
      this.scheduleBotIfNeeded();
    }, this.botDelayMs);
  }

  destroy(): void {
    this.destroyed = true;
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }

  mergeDefinitions(definitions: Record<string, LorcanaCardDefinition>): void {
    if (this.destroyed || Object.keys(definitions).length === 0) return;
    this.state = {
      ...this.state,
      definitions: {
        ...this.state.definitions,
        ...definitions,
      },
    };
    this.emitSnapshot();
  }
}
