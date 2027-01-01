import type {
  LocalSessionHandle,
  RoomEventHandler,
  SavedLocalLorcanaGame,
} from '../lib/roomClient.ts';
import type { MagicFormatId } from '../../shared/games/edh/formats.ts';
import type { GameType } from '../../shared/platform/types.ts';
import type { GuidedTutorialScript } from '../tutorial/guided.ts';

/**
 * Lazy per-game module registry.
 *
 * Each game's engine, bot AI, starter/community deck data and local
 * session live behind a dynamic import, so the home screen only ships
 * light metadata (src/client/lib/deckMeta.ts) and a game loads when the
 * player picks it. Adding a new game (Gundam, Yu-Gi-Oh!, Pokémon, ...)
 * means: create src/client/games/<game>/module.ts exporting
 * `startLocalGame` (and optionally `preload`), add its deck metadata to
 * deckMeta.ts, and declare one entry here — the home and the App do not
 * change.
 */
export interface GameModule {
  startLocalGame: (params: {
    mode: 'goldfish' | 'bots';
    deckId: string;
    formatId?: MagicFormatId;
    playerName: string;
    onEvent: RoomEventHandler;
    restore?: SavedLocalLorcanaGame;
    /** Guided "Aprender a jogar" match: fixed deck/hand, scripted coach. */
    tutorial?: boolean;
  }) => Promise<LocalSessionHandle & { tutorialScript?: GuidedTutorialScript }>;
  preload?: () => void;
}

export const GAME_MODULES: Record<GameType, { load: () => Promise<GameModule> }> = {
  edh: { load: () => import('./edh/module.ts') },
  onepiece: { load: () => import('./onepiece/module.ts') },
  lorcana: { load: () => import('./lorcana/module.ts') },
  gundam: { load: () => import('./gundam/module.ts') },
};

export async function loadGameModule(game: GameType): Promise<GameModule> {
  return GAME_MODULES[game].load();
}

/** Fire-and-forget warm-up when the player selects a game on the home. */
export function preloadGame(game: GameType): void {
  void loadGameModule(game)
    .then((mod) => mod.preload?.())
    .catch(() => {
      // Preload is best-effort; starting the game surfaces real errors.
    });
}
