/**
 * Shared platform contracts designed to support multiple TCGs on the same
 * room/lobby/WebSocket infrastructure.
 * Future game types: 'pokemon'.
 */
export type GameType = 'edh' | 'onepiece' | 'lorcana' | 'gundam';

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface LobbySeat {
  playerId: string;
  name: string;
  isBot: boolean;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  deckId?: string;
  deckName?: string;
  botArchetype?: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

export interface ReactionEvent {
  id: string;
  senderId: string;
  senderName: string;
  emoji: string;
  timestamp: number;
}

export interface RoomSnapshot<TGameState> {
  roomId: string;
  gameType: GameType;
  formatId?: string;
  status: RoomStatus;
  hostId: string;
  seats: LobbySeat[];
  maxPlayers: number;
  botDelayMs: number;
  botsPaused: boolean;
  chat: ChatMessage[];
  gameState: TGameState | null;
}

export interface DeckPayload {
  id: string;
  name: string;
  commanderName: string;
  colors: string[];
  /** Serialized deck definition used when initializing a match. */
  serialized: unknown;
}

export type ClientMessage<TAction = unknown> =
  | {
      type: 'join_room';
      playerName: string;
      sessionToken?: string;
    }
  | {
      type: 'select_deck';
      deck: DeckPayload;
    }
  | {
      type: 'add_bot';
      botArchetype?: string;
      deckId?: string;
      name?: string;
    }
  | {
      type: 'remove_bot';
      botPlayerId: string;
    }
  | {
      type: 'set_bot_delay';
      botDelayMs: number;
    }
  | {
      type: 'toggle_bots_pause';
      paused?: boolean;
    }
  | {
      type: 'set_format';
      formatId: string;
    }
  | {
      type: 'toggle_ready';
      ready?: boolean;
    }
  | {
      type: 'start_game';
    }
  | {
      type: 'game_action';
      action: TAction;
    }
  | {
      type: 'chat_send';
      text: string;
    }
  | {
      type: 'reaction_send';
      emoji: string;
    }
  | {
      type: 'ping';
    };

export type ServerMessage<TGameState = unknown> =
  | {
      type: 'welcome';
      playerId: string;
      sessionToken: string;
      roomId: string;
    }
  | {
      type: 'room_state';
      snapshot: RoomSnapshot<TGameState>;
    }
  | {
      type: 'chat_message';
      message: ChatMessage;
    }
  | {
      type: 'reaction';
      reaction: ReactionEvent;
    }
  | {
      type: 'error';
      code: string;
      message: string;
    }
  | {
      type: 'pong';
      timestamp: number;
    };
