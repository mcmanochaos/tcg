import { executeSafeGundamBotStep } from '../../../shared/games/gundam/botAI.ts';
import { createInitialGundamState, gundamGameAdapter } from '../../../shared/games/gundam/engine.ts';
import { GUNDAM_META_DECKS } from '../../../shared/games/gundam/metaDecks.ts';
import type { GundamAction, GundamGameState, GundamSavedDeck } from '../../../shared/games/gundam/types.ts';
import type { ChatMessage, LobbySeat } from '../../../shared/platform/types.ts';
import type { RoomEventHandler } from '../../lib/roomClient.ts';

/**
 * Local in-browser session running the exact same Gundam engine,
 * sanitization, and 1x1 bot AI for instant Goldfish and vs-Bot matches.
 */
export class LocalGundamRoomSession {
  private readonly mode: 'goldfish' | 'bots';
  private readonly localPlayerId = 'local-player';
  private readonly onEvent: RoomEventHandler;
  private state: GundamGameState;
  private seats: LobbySeat[];
  private chat: ChatMessage[] = [];
  private botDelayMs = 950;
  private botsPaused = false;
  private botTimer: number | null = null;
  private readonly rng?: () => number;

  constructor(params: {
    mode: 'goldfish' | 'bots';
    playerName: string;
    playerDeck: GundamSavedDeck;
    botDelayMs?: number;
    onEvent: RoomEventHandler;
    /** Tutorial: fixed bot deck + deterministic shuffle. */
    botDeck?: GundamSavedDeck;
    rng?: () => number;
  }) {
    this.mode = params.mode;
    this.onEvent = params.onEvent;
    this.botDelayMs = params.botDelayMs ?? 950;
    this.rng = params.rng;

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

    const decksByPlayerId: Record<string, GundamSavedDeck> = {
      [this.localPlayerId]: params.playerDeck,
    };

    if (params.mode === 'bots') {
      const oppDeck =
        params.botDeck ??
        GUNDAM_META_DECKS.find((d) => d.id !== params.playerDeck.id) ??
        GUNDAM_META_DECKS[0];
      const botId = 'gundam-bot-1';
      seats.push({
        playerId: botId,
        name: `Bot ${oppDeck.archetype ?? 'Gundam'}`,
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
    this.state = createInitialGundamState({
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

  dispatchAction(action: GundamAction): void {
    const res = gundamGameAdapter.applyAction(this.state, this.localPlayerId, action, Date.now(), this.rng);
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
      id: `gundam-local-msg-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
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
        id: `gundam-local-rx-${Date.now()}`,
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
        roomId: this.mode === 'goldfish' ? 'GUNDAM-SOLO' : 'GUNDAM-BOT',
        gameType: 'gundam',
        formatId: 'gundam-1v1',
        status: this.state.winnerId ? 'finished' : 'playing',
        hostId: this.localPlayerId,
        seats: this.seats,
        maxPlayers: this.seats.length,
        botDelayMs: this.botDelayMs,
        botsPaused: this.botsPaused,
        chat: this.chat,
        gameState: gundamGameAdapter.sanitizeForPlayer(this.state, this.localPlayerId),
      },
    });
  }

  private scheduleBotIfNeeded(): void {
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.botsPaused) return;
    const check = gundamGameAdapter.needsBotStep(this.state);
    if (!check.shouldAct || !check.botId) return;

    this.botTimer = window.setTimeout(() => {
      this.botTimer = null;
      if (this.botsPaused) return;
      const stepCheck = gundamGameAdapter.needsBotStep(this.state);
      if (!stepCheck.shouldAct || !stepCheck.botId) return;
      const step = executeSafeGundamBotStep(this.state, stepCheck.botId, Date.now());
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

