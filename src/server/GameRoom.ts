import { DurableObject } from 'cloudflare:workers';
import { executeSafeBotStep } from '../shared/games/edh/botAI.ts';
import { createInitialEdhState, edhGameAdapter } from '../shared/games/edh/engine.ts';
import { getFormatConfig, isValidFormatId, type MagicFormatId } from '../shared/games/edh/formats.ts';
import { getStarterDeckById, STARTER_DECKS } from '../shared/games/edh/starterDecks.ts';
import type { EdhAction, EdhGameState, SanitizedEdhState, SavedDeck } from '../shared/games/edh/types.ts';
import { executeSafeOpBotStep } from '../shared/games/onepiece/botAI.ts';
import { createInitialOpState, onePieceGameAdapter } from '../shared/games/onepiece/engine.ts';
import { getOpMetaDeckById, OP_META_DECKS } from '../shared/games/onepiece/metaDecks.ts';
import { getOpStarterDeckById } from '../shared/games/onepiece/starterDecks.ts';
import type {
  OpAction,
  OpGameState,
  OpSavedDeck,
  SanitizedOpState,
} from '../shared/games/onepiece/types.ts';
import { executeSafeLorcanaBotStep } from '../shared/games/lorcana/botAI.ts';
import { createInitialLorcanaState, lorcanaGameAdapter } from '../shared/games/lorcana/engine.ts';
import { getLorcanaMetaDeckById, LORCANA_META_DECKS } from '../shared/games/lorcana/metaDecks.ts';
import { validateLorcanaSavedDeck } from '../shared/games/lorcana/rules.ts';
import { getLorcanaStarterDeckById } from '../shared/games/lorcana/starterDecks.ts';
import { executeSafeGundamBotStep } from '../shared/games/gundam/botAI.ts';
import { createInitialGundamState, gundamGameAdapter } from '../shared/games/gundam/engine.ts';
import { getGundamMetaDeckById, GUNDAM_META_DECKS } from '../shared/games/gundam/metaDecks.ts';
import { validateGundamSavedDeck } from '../shared/games/gundam/rules.ts';
import type {
  GundamAction,
  GundamGameState,
  GundamSavedDeck,
  SanitizedGundamState,
} from '../shared/games/gundam/types.ts';
import type {
  LorcanaAction,
  LorcanaGameState,
  LorcanaSavedDeck,
  SanitizedLorcanaState,
} from '../shared/games/lorcana/types.ts';
import type {
  ChatMessage,
  ClientMessage,
  GameType,
  LobbySeat,
  ReactionEvent,
  RoomSnapshot,
  RoomStatus,
  ServerMessage,
} from '../shared/platform/types.ts';

type AnyGameState = EdhGameState | OpGameState | LorcanaGameState | GundamGameState;
type AnySanitizedState = SanitizedEdhState | SanitizedOpState | SanitizedLorcanaState | SanitizedGundamState;
type AnyGameAction = EdhAction | OpAction | LorcanaAction | GundamAction;
type AnySavedDeck = SavedDeck | OpSavedDeck | LorcanaSavedDeck | GundamSavedDeck;

interface PersistedRoomMeta {
  roomId: string;
  gameType: GameType;
  formatId?: MagicFormatId;
  status: RoomStatus;
  hostId: string;
  maxPlayers: number;
  botDelayMs: number;
  botsPaused: boolean;
  seats: LobbySeat[];
  chat: ChatMessage[];
  sessions: Record<string, string>; // sessionToken -> playerId
  lastActivityAt?: number;
}

interface WsAttachment {
  playerId: string;
  sessionToken: string;
}

const MAX_CHAT_HISTORY = 80;
const MIN_BOT_DELAY_MS = 400;
const MAX_BOT_DELAY_MS = 5000;
const DEFAULT_BOT_DELAY_MS = 1200;
const INACTIVE_ROOM_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours

function randomId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${hex}`;
}

export class GameRoom extends DurableObject<Env> {
  private meta: PersistedRoomMeta | null = null;
  private gameState: AnyGameState | null = null;
  private decks: Record<string, AnySavedDeck> = {};

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_kv (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        )
      `);
      this.loadFromStorage();
    });
  }

  private readKv<T>(key: string): T | null {
    const rows = this.ctx.storage.sql
      .exec<{ value: string }>('SELECT value FROM room_kv WHERE key = ?', key)
      .toArray();
    if (rows.length === 0) return null;
    try {
      return JSON.parse(rows[0].value) as T;
    } catch {
      return null;
    }
  }

  private writeKv(key: string, value: unknown): void {
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO room_kv (key, value) VALUES (?, ?)',
      key,
      JSON.stringify(value),
    );
  }

  private loadFromStorage(): void {
    this.meta = this.readKv<PersistedRoomMeta>('meta');
    this.gameState = this.readKv<AnyGameState>('game_state');
    this.decks = this.readKv<Record<string, AnySavedDeck>>('decks') ?? {};
  }

  private saveMeta(): void {
    if (this.meta) {
      this.meta.lastActivityAt = Date.now();
      this.writeKv('meta', this.meta);
    }
  }

  private saveGameState(): void {
    if (this.gameState) {
      this.writeKv('game_state', this.gameState);
    }
  }

  private saveDecks(): void {
    this.writeKv('decks', this.decks);
  }

  private ensureMeta(roomId?: string): PersistedRoomMeta {
    if (!this.meta) {
      this.meta = {
        roomId: roomId ?? 'SALA',
        gameType: 'edh',
        formatId: 'commander',
        status: 'lobby',
        hostId: '',
        maxPlayers: 4,
        botDelayMs: DEFAULT_BOT_DELAY_MS,
        botsPaused: false,
        seats: [],
        chat: [],
        sessions: {},
        lastActivityAt: Date.now(),
      };
      this.saveMeta();
    }
    return this.meta;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'POST' && url.pathname === '/init') {
      if (this.meta) {
        return Response.json({ error: 'Sala já existe.' }, { status: 409 });
      }
      const body = (await request.json().catch(() => ({}))) as {
        roomId?: string;
        gameType?: GameType;
        formatId?: string;
        maxPlayers?: number;
      };
      const gameType: GameType =
        body.gameType === 'onepiece'
          ? 'onepiece'
          : body.gameType === 'lorcana'
            ? 'lorcana'
            : body.gameType === 'gundam'
              ? 'gundam'
              : 'edh';
      const meta = this.ensureMeta(body.roomId);
      if (body.roomId) meta.roomId = body.roomId;
      meta.gameType = gameType;
      if (gameType === 'onepiece') {
        meta.formatId = undefined;
        meta.maxPlayers = 2;
      } else if (gameType === 'lorcana') {
        meta.formatId = undefined;
        meta.maxPlayers = Math.max(2, Math.min(4, body.maxPlayers ?? 2));
      } else if (gameType === 'gundam') {
        meta.formatId = undefined;
        meta.maxPlayers = 2;
      } else {
        const format = getFormatConfig(isValidFormatId(body.formatId) ? body.formatId : 'commander');
        meta.formatId = format.id;
        meta.maxPlayers = Math.max(
          format.minPlayers,
          Math.min(format.maxPlayers, body.maxPlayers ?? format.defaultPlayers),
        );
      }
      this.saveMeta();
      await this.ctx.storage.setAlarm(Date.now() + INACTIVE_ROOM_TTL_MS);
      return Response.json({
        roomId: meta.roomId,
        gameType: meta.gameType,
        formatId:
          meta.gameType === 'onepiece'
            ? 'onepiece-1v1'
            : meta.gameType === 'lorcana'
              ? 'lorcana-1v1'
              : meta.gameType === 'gundam'
                ? 'gundam-1v1'
                : meta.formatId,
        status: meta.status,
        seatsCount: meta.seats.length,
        maxPlayers: meta.maxPlayers,
      });
    }

    if (request.method === 'GET' && url.pathname === '/summary') {
      if (!this.meta) {
        return Response.json({ error: 'Sala não encontrada.' }, { status: 404 });
      }
      return Response.json({
        roomId: this.meta.roomId,
        gameType: this.meta.gameType,
        formatId:
          this.meta.gameType === 'onepiece'
            ? 'onepiece-1v1'
            : this.meta.gameType === 'lorcana'
              ? 'lorcana-1v1'
              : this.meta.gameType === 'gundam'
                ? 'gundam-1v1'
                : (this.meta.formatId ?? 'commander'),
        status: this.meta.status,
        seatsCount: this.meta.seats.length,
        maxPlayers: this.meta.maxPlayers,
      });
    }

    if (request.headers.get('Upgrade') === 'websocket') {
      const roomId = url.searchParams.get('roomId') ?? this.meta?.roomId ?? 'SALA';
      this.ensureMeta(roomId);

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    return Response.json({ error: 'Rota inválida na sala.' }, { status: 404 });
  }

  private getAttachment(ws: WebSocket): WsAttachment | null {
    try {
      const raw = ws.deserializeAttachment() as Partial<WsAttachment> | null;
      if (raw && typeof raw.playerId === 'string' && typeof raw.sessionToken === 'string') {
        return { playerId: raw.playerId, sessionToken: raw.sessionToken };
      }
    } catch {
      return null;
    }
    return null;
  }

  private buildSnapshotForViewer(viewerId: string): RoomSnapshot<AnySanitizedState> {
    const meta = this.ensureMeta();
    const sanitizedGame: AnySanitizedState | null = this.gameState
      ? meta.gameType === 'onepiece'
        ? onePieceGameAdapter.sanitizeForPlayer(this.gameState as OpGameState, viewerId)
        : meta.gameType === 'lorcana'
          ? lorcanaGameAdapter.sanitizeForPlayer(this.gameState as LorcanaGameState, viewerId)
          : meta.gameType === 'gundam'
            ? gundamGameAdapter.sanitizeForPlayer(this.gameState as GundamGameState, viewerId)
            : edhGameAdapter.sanitizeForPlayer(this.gameState as EdhGameState, viewerId)
      : null;

    if (this.gameState?.winnerId && meta.status === 'playing') {
      meta.status = 'finished';
      this.saveMeta();
    }

    return {
      roomId: meta.roomId,
      gameType: meta.gameType,
      formatId:
        meta.gameType === 'onepiece'
          ? 'onepiece-1v1'
          : meta.gameType === 'lorcana'
            ? 'lorcana-1v1'
            : meta.gameType === 'gundam'
              ? 'gundam-1v1'
              : (meta.formatId ?? 'commander'),
      status: meta.status,
      hostId: meta.hostId,
      seats: meta.seats,
      maxPlayers: meta.maxPlayers,
      botDelayMs: meta.botDelayMs,
      botsPaused: Boolean(meta.botsPaused),
      chat: meta.chat.slice(-MAX_CHAT_HISTORY),
      gameState: sanitizedGame,
    };
  }

  private sendJson(ws: WebSocket, msg: ServerMessage<AnySanitizedState>): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Socket may already be closing
    }
  }

  private broadcastRoomState(): void {
    for (const ws of this.ctx.getWebSockets()) {
      const att = this.getAttachment(ws);
      if (!att) continue;
      this.sendJson(ws, {
        type: 'room_state',
        snapshot: this.buildSnapshotForViewer(att.playerId),
      });
    }
  }

  private broadcastEvent(msg: ServerMessage<AnySanitizedState>): void {
    const encoded = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(encoded);
      } catch {
        // Ignore closed sockets
      }
    }
  }

  private hasConnectedHumans(): boolean {
    if (!this.meta) return this.ctx.getWebSockets().length > 0;
    for (const ws of this.ctx.getWebSockets()) {
      const att = this.getAttachment(ws);
      if (!att) continue;
      const seat = this.meta.seats.find((s) => s.playerId === att.playerId);
      if (!seat || !seat.isBot) return true;
    }
    return false;
  }

  private async scheduleBotAlarmIfNeeded(): Promise<void> {
    if (!this.meta) return;
    if (!this.hasConnectedHumans()) {
      // Pause bot steps when no human WebSocket is connected; schedule 48h inactive cleanup
      const last = this.meta.lastActivityAt ?? Date.now();
      await this.ctx.storage.setAlarm(last + INACTIVE_ROOM_TTL_MS);
      return;
    }
    if (!this.gameState || this.meta.status !== 'playing' || this.meta.botsPaused) {
      return;
    }
    const check =
      this.meta.gameType === 'onepiece'
        ? onePieceGameAdapter.needsBotStep(this.gameState as OpGameState)
        : this.meta.gameType === 'lorcana'
          ? lorcanaGameAdapter.needsBotStep(this.gameState as LorcanaGameState)
          : this.meta.gameType === 'gundam'
            ? gundamGameAdapter.needsBotStep(this.gameState as GundamGameState)
            : edhGameAdapter.needsBotStep(this.gameState as EdhGameState);
    if (check.shouldAct) {
      await this.ctx.storage.setAlarm(Date.now() + this.meta.botDelayMs);
    }
  }

  async alarm(): Promise<void> {
    if (!this.meta) return;

    // Economy & hygiene: pause bots when no human is connected and clean up after 48h inactivity
    if (!this.hasConnectedHumans()) {
      const last = this.meta.lastActivityAt ?? Date.now();
      const elapsed = Date.now() - last;
      if (elapsed >= INACTIVE_ROOM_TTL_MS) {
        console.log(JSON.stringify({ message: 'inactive room cleaned up', roomId: this.meta.roomId }));
        this.meta = null;
        this.gameState = null;
        this.decks = {};
        await this.ctx.storage.deleteAll();
        return;
      }
      await this.ctx.storage.setAlarm(last + INACTIVE_ROOM_TTL_MS);
      return;
    }

    if (!this.gameState || this.meta.status !== 'playing' || this.meta.botsPaused) {
      return;
    }

    if (this.meta.gameType === 'onepiece') {
      const opState = this.gameState as OpGameState;
      const check = onePieceGameAdapter.needsBotStep(opState);
      if (!check.shouldAct || !check.botId) return;
      const step = executeSafeOpBotStep(opState, check.botId, Date.now());
      this.gameState = step.state;
      if (this.gameState.winnerId) {
        this.meta.status = 'finished';
        this.saveMeta();
      }
      this.saveGameState();
      this.broadcastRoomState();
      await this.scheduleBotAlarmIfNeeded();
      return;
    }

    if (this.meta.gameType === 'lorcana') {
      const lorState = this.gameState as LorcanaGameState;
      const check = lorcanaGameAdapter.needsBotStep(lorState);
      if (!check.shouldAct || !check.botId) return;
      const step = executeSafeLorcanaBotStep(lorState, check.botId, Date.now());
      this.gameState = step.state;
      if (this.gameState.winnerId) {
        this.meta.status = 'finished';
        this.saveMeta();
      }
      this.saveGameState();
      this.broadcastRoomState();
      await this.scheduleBotAlarmIfNeeded();
      return;
    }

    if (this.meta.gameType === 'gundam') {
      const gundamState = this.gameState as GundamGameState;
      const check = gundamGameAdapter.needsBotStep(gundamState);
      if (!check.shouldAct || !check.botId) return;
      const step = executeSafeGundamBotStep(gundamState, check.botId, Date.now());
      this.gameState = step.state;
      if (this.gameState.winnerId) {
        this.meta.status = 'finished';
        this.saveMeta();
      }
      this.saveGameState();
      this.broadcastRoomState();
      await this.scheduleBotAlarmIfNeeded();
      return;
    }

    const edhState = this.gameState as EdhGameState;
    const check = edhGameAdapter.needsBotStep(edhState);
    if (!check.shouldAct || !check.botId) {
      return;
    }

    const prevStackLen = edhState.stack.length;
    const prevPriorityId = edhState.priorityPlayerId;
    const prevPassesLen = edhState.priorityPasses.length;

    const step = executeSafeBotStep(edhState, check.botId, Date.now());
    let nextState = step.state;

    // Extra anti-loop safeguard for stack priority inside Durable Object alarm()
    if (
      prevStackLen > 0 &&
      nextState.stack.length === prevStackLen &&
      nextState.priorityPlayerId === prevPriorityId &&
      nextState.priorityPasses.length === prevPassesLen
    ) {
      const forced = edhGameAdapter.applyAction(
        nextState,
        check.botId,
        { type: 'resolve_stack_top' },
        Date.now(),
      );
      if (forced.ok) {
        nextState = forced.state;
      }
      console.log(
        JSON.stringify({
          message: 'bot stack anti-loop forced resolve',
          roomId: this.meta.roomId,
          botId: check.botId,
        }),
      );
    }

    if (step.forcedAdvance || step.error) {
      console.log(
        JSON.stringify({
          message: 'bot safe step fallback',
          roomId: this.meta.roomId,
          botId: check.botId,
          forcedAdvance: step.forcedAdvance,
          error: step.error,
        }),
      );
    }
    this.gameState = nextState;
    if (this.gameState.winnerId) {
      this.meta.status = 'finished';
      this.saveMeta();
    }
    this.saveGameState();
    this.broadcastRoomState();
    await this.scheduleBotAlarmIfNeeded();
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const raw = typeof message === 'string' ? message : new TextDecoder().decode(message);
    let parsed: ClientMessage<AnyGameAction>;
    try {
      parsed = JSON.parse(raw) as ClientMessage<AnyGameAction>;
    } catch {
      this.sendJson(ws, { type: 'error', code: 'bad_json', message: 'Mensagem inválida.' });
      return;
    }

    if (parsed.type === 'ping') {
      this.sendJson(ws, { type: 'pong', timestamp: Date.now() });
      return;
    }

    const meta = this.ensureMeta();

    if (parsed.type === 'join_room') {
      const playerName = (parsed.playerName ?? '').trim().slice(0, 24) || 'Jogador';
      const existingPlayerId = parsed.sessionToken ? meta.sessions[parsed.sessionToken] : undefined;

      let playerId: string;
      let sessionToken: string;

      if (existingPlayerId && meta.seats.some((s) => s.playerId === existingPlayerId)) {
        playerId = existingPlayerId;
        sessionToken = parsed.sessionToken!;
        const seat = meta.seats.find((s) => s.playerId === playerId)!;
        seat.connected = true;
        if (playerName) seat.name = playerName;
      } else {
        if (meta.status !== 'lobby') {
          this.sendJson(ws, {
            type: 'error',
            code: 'game_started',
            message: 'Esta partida já começou.',
          });
          return;
        }
        if (meta.seats.length >= meta.maxPlayers) {
          this.sendJson(ws, {
            type: 'error',
            code: 'room_full',
            message: 'A sala já está cheia.',
          });
          return;
        }
        playerId = randomId('p');
        sessionToken = randomId('tok');
        meta.sessions[sessionToken] = playerId;

        const isHost = meta.seats.length === 0 || !meta.hostId;
        if (isHost) meta.hostId = playerId;

        const defaultDeck =
          meta.gameType === 'onepiece'
            ? OP_META_DECKS[meta.seats.length % OP_META_DECKS.length]
            : meta.gameType === 'lorcana'
              ? LORCANA_META_DECKS[meta.seats.length % LORCANA_META_DECKS.length]
              : meta.gameType === 'gundam'
                ? GUNDAM_META_DECKS[meta.seats.length % GUNDAM_META_DECKS.length]
                : STARTER_DECKS[meta.seats.length % STARTER_DECKS.length];
        meta.seats.push({
          playerId,
          name: playerName,
          isBot: false,
          isHost,
          ready: isHost,
          connected: true,
          deckId: defaultDeck.id,
          deckName: defaultDeck.name,
        });
        this.decks[playerId] = defaultDeck;
        this.saveDecks();
      }

      ws.serializeAttachment({ playerId, sessionToken } satisfies WsAttachment);
      this.saveMeta();

      console.log(
        JSON.stringify({
          message: 'player joined room',
          roomId: meta.roomId,
          playerId,
          seats: meta.seats.length,
        }),
      );

      this.sendJson(ws, {
        type: 'welcome',
        playerId,
        sessionToken,
        roomId: meta.roomId,
      });
      this.broadcastRoomState();
      await this.scheduleBotAlarmIfNeeded();
      return;
    }

    const attachment = this.getAttachment(ws);
    if (!attachment) {
      this.sendJson(ws, {
        type: 'error',
        code: 'not_joined',
        message: 'Conecte-se à sala primeiro.',
      });
      return;
    }

    const actorId = attachment.playerId;
    const seat = meta.seats.find((s) => s.playerId === actorId);
    if (!seat) {
      this.sendJson(ws, { type: 'error', code: 'unknown_player', message: 'Assento não encontrado.' });
      return;
    }

    switch (parsed.type) {
      case 'select_deck': {
        if (meta.status !== 'lobby') return;
        if (meta.gameType === 'onepiece') {
          const deck = parsed.deck.serialized as OpSavedDeck | undefined;
          if (!deck || !deck.leaderCode || !Array.isArray(deck.entries)) {
            this.sendJson(ws, { type: 'error', code: 'invalid_deck', message: 'Deck de One Piece inválido.' });
            return;
          }
          this.decks[actorId] = deck;
          seat.deckId = deck.id;
          seat.deckName = deck.name;
          this.saveDecks();
          this.saveMeta();
          this.broadcastRoomState();
          return;
        }
        if (meta.gameType === 'lorcana') {
          const deck = parsed.deck.serialized as LorcanaSavedDeck | undefined;
          if (!deck || !Array.isArray(deck.entries) || !deck.definitions) {
            this.sendJson(ws, { type: 'error', code: 'invalid_deck', message: 'Deck de Lorcana inválido.' });
            return;
          }
          const validation = validateLorcanaSavedDeck(deck);
          if (!validation.valid) {
            this.sendJson(ws, {
              type: 'error',
              code: 'invalid_deck',
              message: validation.issues.filter((i) => i.level === 'error').map((i) => i.message).join(' '),
            });
            return;
          }
          this.decks[actorId] = deck;
          seat.deckId = deck.id;
          seat.deckName = deck.name;
          this.saveDecks();
          this.saveMeta();
          this.broadcastRoomState();
          return;
        }
        if (meta.gameType === 'gundam') {
          const deck = parsed.deck.serialized as GundamSavedDeck | undefined;
          if (!deck || !Array.isArray(deck.entries) || !deck.definitions) {
            this.sendJson(ws, { type: 'error', code: 'invalid_deck', message: 'Deck de Gundam inválido.' });
            return;
          }
          const validation = validateGundamSavedDeck(deck);
          if (!validation.valid) {
            this.sendJson(ws, {
              type: 'error',
              code: 'invalid_deck',
              message: validation.issues.filter((i) => i.level === 'error').map((i) => i.message).join(' '),
            });
            return;
          }
          this.decks[actorId] = deck;
          seat.deckId = deck.id;
          seat.deckName = deck.name;
          this.saveDecks();
          this.saveMeta();
          this.broadcastRoomState();
          return;
        }
        const deck = parsed.deck.serialized as SavedDeck | undefined;
        if (!deck || !deck.commanderId || !Array.isArray(deck.entries)) {
          this.sendJson(ws, { type: 'error', code: 'invalid_deck', message: 'Deck inválido.' });
          return;
        }
        this.decks[actorId] = deck;
        seat.deckId = deck.id;
        seat.deckName = deck.name;
        this.saveDecks();
        this.saveMeta();
        this.broadcastRoomState();
        return;
      }

      case 'add_bot': {
        if (meta.status !== 'lobby' || !seat.isHost) return;
        if (meta.seats.length >= meta.maxPlayers) {
          this.sendJson(ws, { type: 'error', code: 'room_full', message: 'Sala cheia.' });
          return;
        }
        const deck =
          meta.gameType === 'onepiece'
            ? (parsed.deckId
                ? getOpMetaDeckById(parsed.deckId) ?? getOpStarterDeckById(parsed.deckId)
                : undefined) ??
              OP_META_DECKS[meta.seats.length % OP_META_DECKS.length]
            : meta.gameType === 'lorcana'
              ? (parsed.deckId
                  ? getLorcanaMetaDeckById(parsed.deckId) ??
                    getLorcanaStarterDeckById(parsed.deckId)
                  : undefined) ??
                LORCANA_META_DECKS[meta.seats.length % LORCANA_META_DECKS.length]
              : meta.gameType === 'gundam'
                ? (parsed.deckId ? getGundamMetaDeckById(parsed.deckId) : undefined) ??
                  GUNDAM_META_DECKS[meta.seats.length % GUNDAM_META_DECKS.length]
                : (parsed.deckId ? getStarterDeckById(parsed.deckId) : undefined) ??
                STARTER_DECKS[meta.seats.length % STARTER_DECKS.length];
        const botId = randomId('bot');
        meta.seats.push({
          playerId: botId,
          name: parsed.name?.trim().slice(0, 20) || `Bot (${deck.name.split(' ')[0]})`,
          isBot: true,
          isHost: false,
          ready: true,
          connected: true,
          deckId: deck.id,
          deckName: deck.name,
          botArchetype: parsed.botArchetype ?? deck.archetype ?? 'Equilibrado',
        });
        this.decks[botId] = deck;
        this.saveDecks();
        this.saveMeta();
        this.broadcastRoomState();
        return;
      }

      case 'remove_bot': {
        if (meta.status !== 'lobby' || !seat.isHost) return;
        meta.seats = meta.seats.filter((s) => !(s.playerId === parsed.botPlayerId && s.isBot));
        delete this.decks[parsed.botPlayerId];
        this.saveDecks();
        this.saveMeta();
        this.broadcastRoomState();
        return;
      }

      case 'set_bot_delay': {
        if (!seat.isHost) return;
        meta.botDelayMs = Math.max(MIN_BOT_DELAY_MS, Math.min(MAX_BOT_DELAY_MS, parsed.botDelayMs));
        this.saveMeta();
        this.broadcastRoomState();
        return;
      }

      case 'toggle_bots_pause': {
        if (!seat.isHost) return;
        meta.botsPaused = parsed.paused ?? !meta.botsPaused;
        this.saveMeta();
        this.broadcastRoomState();
        if (!meta.botsPaused) {
          await this.scheduleBotAlarmIfNeeded();
        } else {
          await this.ctx.storage.deleteAlarm();
        }
        return;
      }

      case 'set_format': {
        if (meta.status !== 'lobby' || !seat.isHost || meta.gameType !== 'edh') return;
        if (!isValidFormatId(parsed.formatId)) {
          this.sendJson(ws, { type: 'error', code: 'invalid_format', message: 'Formato inválido.' });
          return;
        }
        const nextFormat = getFormatConfig(parsed.formatId);
        meta.formatId = nextFormat.id;
        meta.maxPlayers = Math.max(meta.seats.length, nextFormat.defaultPlayers);
        this.saveMeta();
        this.broadcastRoomState();
        return;
      }

      case 'toggle_ready': {
        if (meta.status !== 'lobby') return;
        seat.ready = parsed.ready ?? !seat.ready;
        this.saveMeta();
        this.broadcastRoomState();
        return;
      }

      case 'start_game': {
        if (meta.status !== 'lobby' || !seat.isHost) return;
        if (meta.gameType === 'onepiece') {
          for (let i = 0; i < meta.seats.length; i++) {
            const s = meta.seats[i];
            if (!this.decks[s.playerId]) {
              this.decks[s.playerId] = OP_META_DECKS[i % OP_META_DECKS.length];
              s.deckId = this.decks[s.playerId].id;
              s.deckName = this.decks[s.playerId].name;
            }
          }
          this.saveDecks();
          try {
            this.gameState = createInitialOpState({
              seats: meta.seats,
              decksByPlayerId: this.decks as Record<string, OpSavedDeck>,
              now: Date.now(),
            });
          } catch (err) {
            this.sendJson(ws, {
              type: 'error',
              code: 'invalid_deck',
              message: err instanceof Error ? err.message : 'Deck One Piece inválido.',
            });
            return;
          }
          meta.status = 'playing';
          this.saveGameState();
          this.saveMeta();
          this.broadcastRoomState();
          await this.scheduleBotAlarmIfNeeded();
          return;
        }
        if (meta.gameType === 'lorcana') {
          for (let i = 0; i < meta.seats.length; i++) {
            const s = meta.seats[i];
            if (!this.decks[s.playerId]) {
              this.decks[s.playerId] = LORCANA_META_DECKS[i % LORCANA_META_DECKS.length];
              s.deckId = this.decks[s.playerId].id;
              s.deckName = this.decks[s.playerId].name;
            }
          }
          this.saveDecks();
          this.gameState = createInitialLorcanaState({
            seats: meta.seats,
            decksByPlayerId: this.decks as Record<string, LorcanaSavedDeck>,
            now: Date.now(),
          });
          meta.status = 'playing';
          this.saveGameState();
          this.saveMeta();
          this.broadcastRoomState();
          await this.scheduleBotAlarmIfNeeded();
          return;
        }
        if (meta.gameType === 'gundam') {
          if (meta.seats.length !== 2) {
            this.sendJson(ws, { type: 'error', code: 'invalid_deck', message: 'Gundam é 1×1: são necessários 2 jogadores (adicione um bot ou convide alguém).' });
            return;
          }
          for (let i = 0; i < meta.seats.length; i++) {
            const s = meta.seats[i];
            if (!this.decks[s.playerId]) {
              this.decks[s.playerId] = GUNDAM_META_DECKS[i % GUNDAM_META_DECKS.length];
              s.deckId = this.decks[s.playerId].id;
              s.deckName = this.decks[s.playerId].name;
            }
          }
          this.saveDecks();
          try {
            this.gameState = createInitialGundamState({
              seats: meta.seats,
              decksByPlayerId: this.decks as Record<string, GundamSavedDeck>,
              now: Date.now(),
            });
          } catch (err) {
            this.sendJson(ws, {
              type: 'error',
              code: 'invalid_deck',
              message: err instanceof Error ? err.message : 'Deck Gundam inválido.',
            });
            return;
          }
          meta.status = 'playing';
          this.saveGameState();
          this.saveMeta();
          this.broadcastRoomState();
          await this.scheduleBotAlarmIfNeeded();
          return;
        }
        // Ensure every seat has a deck
        for (let i = 0; i < meta.seats.length; i++) {
          const s = meta.seats[i];
          if (!this.decks[s.playerId]) {
            this.decks[s.playerId] = STARTER_DECKS[i % STARTER_DECKS.length];
            s.deckId = this.decks[s.playerId].id;
            s.deckName = this.decks[s.playerId].name;
          }
        }
        this.saveDecks();

        const formatId = isValidFormatId(meta.formatId) ? meta.formatId : 'commander';
        this.gameState = createInitialEdhState({
          seats: meta.seats,
          decksByPlayerId: this.decks as Record<string, SavedDeck>,
          formatId,
          now: Date.now(),
        });
        meta.status = 'playing';
        this.saveGameState();
        this.saveMeta();
        this.broadcastRoomState();
        await this.scheduleBotAlarmIfNeeded();
        return;
      }

      case 'game_action': {
        if (!this.gameState || meta.status !== 'playing') {
          this.sendJson(ws, { type: 'error', code: 'no_game', message: 'Nenhuma partida em andamento.' });
          return;
        }
        const res =
          meta.gameType === 'onepiece'
            ? onePieceGameAdapter.applyAction(
                this.gameState as OpGameState,
                actorId,
                parsed.action as OpAction,
                Date.now(),
              )
            : meta.gameType === 'lorcana'
              ? lorcanaGameAdapter.applyAction(
                  this.gameState as LorcanaGameState,
                  actorId,
                  parsed.action as LorcanaAction,
                  Date.now(),
                )
              : meta.gameType === 'gundam'
                ? gundamGameAdapter.applyAction(
                    this.gameState as GundamGameState,
                    actorId,
                    parsed.action as GundamAction,
                    Date.now(),
                  )
                : edhGameAdapter.applyAction(
                  this.gameState as EdhGameState,
                  actorId,
                  parsed.action as EdhAction,
                  Date.now(),
                );
        if (!res.ok) {
          this.sendJson(ws, {
            type: 'error',
            code: 'invalid_action',
            message: res.error ?? 'Ação inválida.',
          });
          return;
        }
        this.gameState = res.state;
        if (this.gameState.winnerId) {
          meta.status = 'finished';
          this.saveMeta();
        }
        this.saveGameState();
        this.broadcastRoomState();
        await this.scheduleBotAlarmIfNeeded();
        return;
      }

      case 'chat_send': {
        const text = (parsed.text ?? '').trim().slice(0, 280);
        if (!text) return;
        const msg: ChatMessage = {
          id: randomId('msg'),
          senderId: actorId,
          senderName: seat.name,
          text,
          timestamp: Date.now(),
        };
        meta.chat.push(msg);
        if (meta.chat.length > MAX_CHAT_HISTORY) {
          meta.chat.splice(0, meta.chat.length - MAX_CHAT_HISTORY);
        }
        this.saveMeta();
        this.broadcastEvent({ type: 'chat_message', message: msg });
        return;
      }

      case 'reaction_send': {
        const emoji = (parsed.emoji ?? '').trim().slice(0, 8);
        if (!emoji) return;
        const reaction: ReactionEvent = {
          id: randomId('rx'),
          senderId: actorId,
          senderName: seat.name,
          emoji,
          timestamp: Date.now(),
        };
        this.broadcastEvent({ type: 'reaction', reaction });
        return;
      }
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const att = this.getAttachment(ws);
    if (!att || !this.meta) return;
    const seat = this.meta.seats.find((s) => s.playerId === att.playerId);
    if (seat) {
      seat.connected = false;
      this.saveMeta();
      this.broadcastRoomState();
      await this.scheduleBotAlarmIfNeeded();
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }
}
