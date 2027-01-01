import { executeSafeOpBotStep } from '../../../shared/games/onepiece/botAI.ts';
import { createInitialOpState, onePieceGameAdapter } from '../../../shared/games/onepiece/engine.ts';
import { OP_META_DECKS } from '../../../shared/games/onepiece/metaDecks.ts';
import type { OpAction, OpGameState, OpSavedDeck } from '../../../shared/games/onepiece/types.ts';
import type { ChatMessage, LobbySeat } from '../../../shared/platform/types.ts';
import type { RoomEventHandler } from '../../lib/roomClient.ts';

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
    /** Tutorial: fixed bot deck + deterministic shuffle. */
    botDeck?: OpSavedDeck;
    rng?: () => number;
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
        params.botDeck ??
        OP_META_DECKS.find((d) => d.id !== params.playerDeck.id) ??
        OP_META_DECKS[0];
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

