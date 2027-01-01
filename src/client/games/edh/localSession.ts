import { executeSafeBotStep } from '../../../shared/games/edh/botAI.ts';
import { createInitialEdhState, edhGameAdapter } from '../../../shared/games/edh/engine.ts';
import { getFormatConfig, type MagicFormatId } from '../../../shared/games/edh/formats.ts';
import { getStarterDeckById, STARTER_DECKS } from '../../../shared/games/edh/starterDecks.ts';
import type { EdhAction, EdhGameState, SavedDeck } from '../../../shared/games/edh/types.ts';
import type { ChatMessage, LobbySeat, ReactionEvent } from '../../../shared/platform/types.ts';
import type { RoomEventHandler } from '../../lib/roomClient.ts';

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
  private destroyed = false;

  constructor(params: {
    mode: 'goldfish' | 'bots';
    formatId?: MagicFormatId;
    playerName: string;
    playerDeck: SavedDeck;
    botCount?: number;
    botDelayMs?: number;
    onEvent: RoomEventHandler;
    /** Tutorial: fixed bot deck + deterministic shuffle. */
    botDeck?: SavedDeck;
    rng?: () => number;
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
        const deck =
          params.botDeck ?? (useMirrorDeck ? params.playerDeck : pool[i % pool.length]);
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
      rng: params.rng,
    });
  }

  start(): void {
    this.onEvent({ playerId: this.localPlayerId, connected: true });
    this.emitSnapshot();
    this.scheduleBotIfNeeded();
  }

  /** Updates card definitions (e.g., after async Scryfall WebP enrichment). */
  mergeDefinitions(defs: Record<string, SavedDeck['definitions'][string]>): void {
    if (this.destroyed) return;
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
    this.destroyed = true;
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }
}

