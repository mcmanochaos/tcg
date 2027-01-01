import { describe, expect, it } from 'vitest';
import {
  DECK_SHOWCASE_ART,
  GAME_VISUAL_THEMES,
  deckShowcaseArt,
  defaultVisualPrefs,
  resolvePlaymat,
  resolveSleeve,
} from '../visualThemes.ts';
import {
  EDH_BUILTIN_DECK_META,
  GUNDAM_BUILTIN_DECK_META,
  LORCANA_BUILTIN_DECK_META,
  OP_BUILTIN_DECK_META,
} from '../deckMeta.ts';
import type { GameType } from '../../../shared/platform/types.ts';

const GAMES: GameType[] = ['edh', 'onepiece', 'gundam', 'lorcana'];

describe('visualThemes', () => {
  it('every game has playmats and sleeves with unique ids and art', () => {
    for (const game of GAMES) {
      const theme = GAME_VISUAL_THEMES[game];
      expect(theme.playmats.length).toBeGreaterThanOrEqual(5);
      expect(theme.sleeves.length).toBeGreaterThanOrEqual(4);
      for (const list of [theme.playmats, theme.sleeves]) {
        expect(new Set(list.map((a) => a.id)).size).toBe(list.length);
        for (const art of list) {
          expect(art.name.length).toBeGreaterThan(0);
          expect(art.imageUrl.length).toBeGreaterThan(0);
        }
      }
      expect(theme.heroArt.length).toBeGreaterThan(0);
      expect(theme.heroCard.length).toBeGreaterThan(0);
    }
  });

  it('every showcase deck has its own art, never a repeated fallback', () => {
    // Same selection the home showcase renders: first 5 per game
    // (EDH: first 5 non-starter community decks).
    const showcaseIds = [
      ...EDH_BUILTIN_DECK_META.filter((d) => !d.isStarter).slice(0, 5),
      ...OP_BUILTIN_DECK_META.slice(0, 5),
      ...GUNDAM_BUILTIN_DECK_META.slice(0, 5),
      ...LORCANA_BUILTIN_DECK_META.slice(0, 5),
    ].map((d) => d.id);
    expect(showcaseIds).toHaveLength(20);
    const arts = showcaseIds.map((id) => deckShowcaseArt(id));
    for (const art of arts) expect(art).toBeTruthy();
    expect(new Set(arts).size).toBe(arts.length);
    expect(Object.keys(DECK_SHOWCASE_ART)).toHaveLength(20);
    expect(deckShowcaseArt('deck-sem-arte')).toBeNull();
  });

  it('defaults resolve and unknown ids fall back to the first option', () => {
    for (const game of GAMES) {
      const prefs = defaultVisualPrefs(game);
      expect(resolvePlaymat(game, prefs).id).toBe(prefs.playmatId);
      expect(resolveSleeve(game, prefs).id).toBe(prefs.sleeveId);
      const bogus = { playmatId: 'nope', sleeveId: 'nope' };
      expect(resolvePlaymat(game, bogus).id).toBe(GAME_VISUAL_THEMES[game].playmats[0].id);
      expect(resolveSleeve(game, bogus).id).toBe(GAME_VISUAL_THEMES[game].sleeves[0].id);
    }
  });
});
