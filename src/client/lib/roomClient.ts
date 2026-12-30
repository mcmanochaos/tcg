import { executeSafeBotStep } from '../../shared/games/edh/botAI.ts';
import { createInitialEdhState, edhGameAdapter } from '../../shared/games/edh/engine.ts';
import { getFormatConfig, type MagicFormatId } from '../../shared/games/edh/formats.ts';
import { getStarterDeckById, STARTER_DECKS } from '../../shared/games/edh/starterDecks.ts';
import type { EdhAction, EdhGameState, SanitizedEdhState, SavedDeck } from '../../shared/games/edh/types.ts';
import { executeSafeOpBotStep } from '../../shared/games/onepiece/botAI.ts';
import { createInitialOpState, onePieceGameAdapter } from '../../shared/games/onepiece/engine.ts';
import { OP_STARTER_DECKS } from '../../shared/games/onepiece/starterDecks.ts';
import type {
  OpAction,
  OpGameState,
  OpSavedDeck,
  SanitizedOpState,
} from '../../shared/games/onepiece/types.ts';
import { executeSafeLorcanaBotStep } from '../../shared/games/lorcana/botAI.ts';
import { createInitialLorcanaState, lorcanaGameAdapter } from '../../shared/games/lorcana/engine.ts';
import { LORCANA_STARTER_DECKS } from '../../shared/games/lorcana/starterDecks.ts';
import type {
  LorcanaAction,
  LorcanaCardDefinition,
  LorcanaGameState,
  LorcanaSavedDeck,
  SanitizedLorcanaState,
} from '../../shared/games/lorcana/types.ts';
import type {
  ChatMessage,
  ClientMessage,
  LobbySeat,
  ReactionEvent,
  RoomSnapshot,
  ServerMessage,
} from '../../shared/platform/types.ts';

export type AnySanitizedGameState = SanitizedEdhState | SanitizedOpState | SanitizedLorcanaState;
export type AnyGameAction = EdhAction | OpAction | LorcanaAction;

export type RoomEventHandler = (event: {
  snapshot?: RoomSnapshot<AnySanitizedGameState>;
  chatMessage?: ChatMessage;
  reaction?: ReactionEvent;
  error?: string;
  notice?: string;
  connected?: boolean;
  playerId?: string;
}) => void;

const SESSION_KEY_PREFIX = 'mesatcg:session:';

export function getSavedSessionToken(roomId: string): string | undefined {
  try {
    return window.localStorage.getItem(`${SESSION_KEY_PREFIX}${roomId.toUpperCase()}`) ?? undefined;
  } catch {
    return undefined;
  }
}

export function saveSessionToken(roomId: string, token: string): void {
  try {
    window.localStorage.setItem(`${SESSION_KEY_PREFIX}${roomId.toUpperCase()}`, token);
  } catch {
    // Ignore storage issues
  }
}

export class OnlineRoomClient {
  private ws: WebSocket | null = null;
  private closedByUser = false;
  private reconnectAttempt = 0;
  private reconnectTimer: number | null = null;
  private readonly roomId: string;
  private readonly playerName: string;
  private readonly onEvent: RoomEventHandler;

  constructor(roomId: string, playerName: string, onEvent: RoomEventHandler) {
    this.roomId = roomId.toUpperCase();
    this.playerName = playerName;
    this.onEvent = onEvent;
  }

  connect(): void {
    this.closedByUser = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws/rooms/${encodeURIComponent(this.roomId)}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.addEventListener('open', () => {
      this.reconnectAttempt = 0;
      this.onEvent({ connected: true });
      this.send({
        type: 'join_room',
        playerName: this.playerName,
        sessionToken: getSavedSessionToken(this.roomId),
      });
    });

    ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerMessage<AnySanitizedGameState>;
        switch (msg.type) {
          case 'welcome':
            saveSessionToken(this.roomId, msg.sessionToken);
            this.onEvent({ playerId: msg.playerId, connected: true });
            break;
          case 'room_state':
            this.onEvent({ snapshot: msg.snapshot });
            break;
          case 'chat_message':
            this.onEvent({ chatMessage: msg.message });
            break;
          case 'reaction':
            this.onEvent({ reaction: msg.reaction });
            break;
          case 'error':
            this.onEvent({ error: msg.message });
            break;
          case 'pong':
            break;
        }
      } catch {
        // Ignore malformed payloads
      }
    });

    ws.addEventListener('close', () => {
      this.onEvent({ connected: false });
      if (!this.closedByUser) {
        const delay = Math.min(8000, 600 * Math.pow(1.6, this.reconnectAttempt));
        this.reconnectAttempt += 1;
        this.reconnectTimer = window.setTimeout(() => this.connect(), delay);
      }
    });

    ws.addEventListener('error', () => {
      this.onEvent({ error: 'Falha na conexão WebSocket com a sala.' });
    });
  }

  send(msg: ClientMessage<AnyGameAction>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  disconnect(): void {
    this.closedByUser = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}

/**
 * Local in-browser session running the exact same EDH engine, sanitization,
 * and bot AI for instant Goldfish (solo) and offline vs-Bots matches.
 */
export class LocalRoomSession {
  private readonly mode: 'goldfish' | 'bots';
  private readonly localPlayerId = 'local-player';
  private readonly onEvent: RoomEventHandler;
  private state: EdhGameState;
  private seats: LobbySeat[];
  private chat: ChatMessage[] = [];
  private botDelayMs = 1100;
  private botsPaused = false;
  private botTimer: number | null = null;

  constructor(params: {
    mode: 'goldfish' | 'bots';
    formatId?: MagicFormatId;
    playerName: string;
    playerDeck: SavedDeck;
    botCount?: number;
    botDelayMs?: number;
    onEvent: RoomEventHandler;
  }) {
    this.mode = params.mode;
    this.onEvent = params.onEvent;
    this.botDelayMs = params.botDelayMs ?? 1100;
    const format = getFormatConfig(params.formatId ?? params.playerDeck.formatId);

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

    const decksByPlayerId: Record<string, SavedDeck> = {
      [this.localPlayerId]: params.playerDeck,
    };

    if (params.mode === 'bots') {
      const defaultBots = Math.max(1, format.defaultPlayers - 1);
      const count = Math.max(1, Math.min(3, params.botCount ?? defaultBots));
      const useMirrorDeck = !format.usesCommander;
      const availableStarters = STARTER_DECKS.filter((d) => d.id !== params.playerDeck.id);
      const pool = availableStarters.length >= count ? availableStarters : STARTER_DECKS;
      const botNames = ['Bot Krenko', 'Bot Goreclaw', 'Bot Teysa', 'Bot Talrand'];

      for (let i = 0; i < count; i++) {
        const deck = useMirrorDeck ? params.playerDeck : pool[i % pool.length];
        const botId = `bot-${i + 1}`;
        seats.push({
          playerId: botId,
          name: useMirrorDeck
            ? `Bot ${format.shortLabel}${count > 1 ? ` ${i + 1}` : ''}`
            : getStarterDeckById(deck.id)?.name.split(' ').slice(-1)[0]
              ? `Bot ${deck.name.split(' ').slice(-1)[0]}`
              : botNames[i],
          isBot: true,
          isHost: false,
          ready: true,
          connected: true,
          deckId: deck.id,
          deckName: deck.name,
          botArchetype: deck.archetype,
        });
        decksByPlayerId[botId] = deck;
      }
    }

    this.seats = seats;
    this.state = createInitialEdhState({
      seats,
      decksByPlayerId,
      formatId: format.id,
      mode: params.mode,
      now: Date.now(),
    });
  }

  start(): void {
    this.onEvent({ playerId: this.localPlayerId, connected: true });
    this.emitSnapshot();
    this.scheduleBotIfNeeded();
  }

  /** Updates card definitions (e.g., after async Scryfall WebP enrichment). */
  mergeDefinitions(defs: Record<string, SavedDeck['definitions'][string]>): void {
    for (const [id, def] of Object.entries(defs)) {
      if (this.state.definitions[id]) {
        this.state.definitions[id] = {
          ...def,
          effects: this.state.definitions[id].effects ?? def.effects,
          triggers: this.state.definitions[id].triggers ?? def.triggers,
          activatedAbilities: this.state.definitions[id].activatedAbilities ?? def.activatedAbilities,
        };
      } else {
        this.state.definitions[id] = def;
      }
    }
    this.emitSnapshot();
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

  dispatchAction(action: EdhAction): void {
    const res = edhGameAdapter.applyAction(this.state, this.localPlayerId, action, Date.now());
    if (!res.ok) {
      this.onEvent({ error: res.error ?? 'Ação inválida.' });
      return;
    }
    this.state = res.state;
    if (res.notice) {
      this.onEvent({ notice: res.notice });
    }
    this.emitSnapshot();
    this.scheduleBotIfNeeded();
  }

  sendChat(text: string): void {
    const clean = text.trim().slice(0, 280);
    if (!clean) return;
    const msg: ChatMessage = {
      id: `local-msg-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      senderId: this.localPlayerId,
      senderName: this.seats[0].name,
      text: clean,
      timestamp: Date.now(),
    };
    this.chat.push(msg);
    this.onEvent({ chatMessage: msg });
  }

  sendReaction(emoji: string): void {
    const reaction: ReactionEvent = {
      id: `local-rx-${Date.now()}`,
      senderId: this.localPlayerId,
      senderName: this.seats[0].name,
      emoji,
      timestamp: Date.now(),
    };
    this.onEvent({ reaction });
  }

  private emitSnapshot(): void {
    this.onEvent({
      snapshot: {
        roomId: this.mode === 'goldfish' ? 'GOLDFISH' : 'BOTS',
        gameType: 'edh',
        status: this.state.winnerId ? 'finished' : 'playing',
        hostId: this.localPlayerId,
        seats: this.seats,
        maxPlayers: this.seats.length,
        botDelayMs: this.botDelayMs,
        botsPaused: this.botsPaused,
        chat: this.chat,
        gameState: edhGameAdapter.sanitizeForPlayer(this.state, this.localPlayerId),
      },
    });
  }

  private scheduleBotIfNeeded(): void {
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.botsPaused) return;
    const check = edhGameAdapter.needsBotStep(this.state);
    if (!check.shouldAct || !check.botId) return;

    this.botTimer = window.setTimeout(() => {
      this.botTimer = null;
      if (this.botsPaused) return;
      const stepCheck = edhGameAdapter.needsBotStep(this.state);
      if (!stepCheck.shouldAct || !stepCheck.botId) return;

      const step = executeSafeBotStep(this.state, stepCheck.botId, Date.now());
      this.state = step.state;
      this.emitSnapshot();
      this.scheduleBotIfNeeded();
    }, this.botDelayMs);
  }

  destroy(): void {
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }
}

/**
 * Local in-browser session running the exact same One Piece engine,
 * sanitization, and 1x1 bot AI for instant Goldfish and vs-Bot matches.
 */
export class LocalOpRoomSession {
  private readonly mode: 'goldfish' | 'bots';
  private readonly localPlayerId = 'local-player';
  private readonly onEvent: RoomEventHandler;
  private state: OpGameState;
  private seats: LobbySeat[];
  private chat: ChatMessage[] = [];
  private botDelayMs = 950;
  private botsPaused = false;
  private botTimer: number | null = null;

  constructor(params: {
    mode: 'goldfish' | 'bots';
    playerName: string;
    playerDeck: OpSavedDeck;
    botDelayMs?: number;
    onEvent: RoomEventHandler;
  }) {
    this.mode = params.mode;
    this.onEvent = params.onEvent;
    this.botDelayMs = params.botDelayMs ?? 950;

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

    const decksByPlayerId: Record<string, OpSavedDeck> = {
      [this.localPlayerId]: params.playerDeck,
    };

    if (params.mode === 'bots') {
      const oppDeck =
        OP_STARTER_DECKS.find((d) => d.id !== params.playerDeck.id) ?? OP_STARTER_DECKS[0];
      const botId = 'op-bot-1';
      seats.push({
        playerId: botId,
        name: `Bot ${oppDeck.name.split(' ')[1] ?? 'OP'}`,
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
    this.state = createInitialOpState({
      seats,
      decksByPlayerId,
      mode: params.mode,
      now: Date.now(),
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

  dispatchAction(action: OpAction): void {
    const res = onePieceGameAdapter.applyAction(this.state, this.localPlayerId, action, Date.now());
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
      id: `op-local-msg-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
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
        id: `op-local-rx-${Date.now()}`,
        senderId: this.localPlayerId,
        senderName: this.seats[0].name,
        emoji,
        timestamp: Date.now(),
      },
    });
  }

  private emitSnapshot(): void {
    this.onEvent({
      snapshot: {
        roomId: this.mode === 'goldfish' ? 'OP-SOLO' : 'OP-BOT',
        gameType: 'onepiece',
        formatId: 'onepiece-1v1',
        status: this.state.winnerId ? 'finished' : 'playing',
        hostId: this.localPlayerId,
        seats: this.seats,
        maxPlayers: this.seats.length,
        botDelayMs: this.botDelayMs,
        botsPaused: this.botsPaused,
        chat: this.chat,
        gameState: onePieceGameAdapter.sanitizeForPlayer(this.state, this.localPlayerId),
      },
    });
  }

  private scheduleBotIfNeeded(): void {
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.botsPaused) return;
    const check = onePieceGameAdapter.needsBotStep(this.state);
    if (!check.shouldAct || !check.botId) return;

    this.botTimer = window.setTimeout(() => {
      this.botTimer = null;
      if (this.botsPaused) return;
      const stepCheck = onePieceGameAdapter.needsBotStep(this.state);
      if (!stepCheck.shouldAct || !stepCheck.botId) return;
      const step = executeSafeOpBotStep(this.state, stepCheck.botId, Date.now());
      this.state = step.state;
      this.emitSnapshot();
      this.scheduleBotIfNeeded();
    }, this.botDelayMs);
  }

  destroy(): void {
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }
}

const LOCAL_LORCANA_SAVE_KEY = 'mesatcg:lorcana-local-game:v1';

export interface SavedLocalLorcanaGame {
  mode: 'goldfish' | 'bots';
  playerName: string;
  playerDeckId: string;
  seats: LobbySeat[];
  chat: ChatMessage[];
  state: LorcanaGameState;
  savedAt: number;
}

export function loadSavedLocalLorcanaGame(): SavedLocalLorcanaGame | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_LORCANA_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedLocalLorcanaGame;
    if (
      !parsed ||
      (parsed.mode !== 'goldfish' && parsed.mode !== 'bots') ||
      !parsed.state ||
      parsed.state.winnerId ||
      !parsed.state.players ||
      !Array.isArray(parsed.seats)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSavedLocalLorcanaGame(): void {
  try {
    window.localStorage.removeItem(LOCAL_LORCANA_SAVE_KEY);
  } catch {
    // Ignore storage issues
  }
}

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

  private readonly playerName: string;
  private readonly playerDeckId: string;

  constructor(params: {
    mode: 'goldfish' | 'bots';
    playerName: string;
    playerDeck: LorcanaSavedDeck;
    botDelayMs?: number;
    onEvent: RoomEventHandler;
    restore?: SavedLocalLorcanaGame;
  }) {
    this.mode = params.mode;
    this.onEvent = params.onEvent;
    this.botDelayMs = params.botDelayMs ?? 1000;
    this.playerName = params.playerName;
    this.playerDeckId = params.playerDeck.id;

    if (params.restore && params.restore.mode === params.mode) {
      this.seats = params.restore.seats;
      this.chat = params.restore.chat ?? [];
      this.state = { ...params.restore.state, undoStack: [] };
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
        LORCANA_STARTER_DECKS.find((d) => d.id !== params.playerDeck.id) ??
        LORCANA_STARTER_DECKS[0];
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
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }

  mergeDefinitions(definitions: Record<string, LorcanaCardDefinition>): void {
    if (Object.keys(definitions).length === 0) return;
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
