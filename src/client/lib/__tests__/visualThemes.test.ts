import { describe, expect, it } from 'vitest';
import {
  GAME_VISUAL_THEMES,
  defaultVisualPrefs,
  resolvePlaymat,
  resolveSleeve,
} from '../visualThemes.ts';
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
