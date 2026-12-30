/**
 * Barrel for screens that genuinely need every game's decks (DecksPage,
 * itself a lazy chunk). Game modules and the lobby import the per-game
 * storage files directly so one game's deck data never pulls the others
 * into its chunk.
 */
export * from './edhDeckStorage.ts';
export * from './opDeckStorage.ts';
export * from './lorcanaDeckStorage.ts';
export * from './gundamDeckStorage.ts';
