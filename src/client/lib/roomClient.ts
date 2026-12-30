import type { EdhAction, SanitizedEdhState } from '../../shared/games/edh/types.ts';
import type { OpAction, SanitizedOpState } from '../../shared/games/onepiece/types.ts';
import type { GundamAction, SanitizedGundamState } from '../../shared/games/gundam/types.ts';
import type {
  LorcanaAction,
  LorcanaGameState,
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

export type AnySanitizedGameState = SanitizedEdhState | SanitizedOpState | SanitizedLorcanaState | SanitizedGundamState;
export type AnyGameAction = EdhAction | OpAction | LorcanaAction | GundamAction;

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

export const LOCAL_LORCANA_SAVE_KEY = 'mesatcg:lorcana-local-game:v1';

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
 * Common handle the App keeps for whichever local (goldfish/bots) session
 * is running. Each game's session class lives in its lazy module
 * (src/client/games/<game>/localSession.ts) and satisfies this shape, so
 * the App never imports a game engine statically.
 */
export interface LocalSessionHandle {
  start(): void;
  destroy(): void;
  dispatchAction(action: AnyGameAction): void;
  sendChat(text: string): void;
  sendReaction(emoji: string): void;
  setBotDelay(ms: number): void;
  toggleBotsPause(paused?: boolean): void;
}
