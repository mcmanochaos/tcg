import type { GameType, LobbySeat } from './types.ts';

export interface GameActionResult<TState> {
  ok: boolean;
  state: TState;
  error?: string;
  notice?: string;
}

export interface BotStepCheck {
  shouldAct: boolean;
  botId?: string;
}

/**
 * Generic game adapter contract so future TCGs (One Piece, Lorcana, Pokémon)
 * can plug into the exact same Durable Object room and WebSocket protocol.
 */
export interface GameAdapter<TState, TSanitizedState, TAction, TDeck> {
  readonly gameType: GameType;
  readonly minPlayers: number;
  readonly maxPlayers: number;

  createInitialState(params: {
    seats: LobbySeat[];
    decksByPlayerId: Record<string, TDeck>;
    now?: number;
    rng?: () => number;
  }): TState;

  applyAction(
    state: TState,
    actorId: string,
    action: TAction,
    now?: number,
    rng?: () => number,
  ): GameActionResult<TState>;

  sanitizeForPlayer(state: TState, viewerId: string): TSanitizedState;

  needsBotStep(state: TState): BotStepCheck;

  decideBotAction(state: TState, botId: string): TAction | null;
}
