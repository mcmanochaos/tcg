import { describe, expect, it } from 'vitest';
import { GAME_TUTORIALS, buildTutorialSteps } from '../gameTutorials.ts';
import type { GameType } from '../../../shared/platform/types.ts';

const ALL_GAMES: GameType[] = ['edh', 'onepiece', 'lorcana', 'gundam'];

describe('game tutorials (passo a passo)', () => {
  it('covers all 4 games', () => {
    for (const game of ALL_GAMES) {
      expect(GAME_TUTORIALS[game], game).toBeDefined();
    }
  });

  it('builds welcome + one step per section + closing, headings unique', () => {
    for (const game of ALL_GAMES) {
      const content = GAME_TUTORIALS[game]!;
      const steps = buildTutorialSteps(content);
      expect(steps.length, game).toBe(content.sections.length + 2);
      expect(steps[0].heading).toBe('Bem-vindo');
      expect(steps[0].body).toBe(content.intro);
      expect(steps[steps.length - 1].heading).toBe('Pronto pra jogar');
      const headings = steps.map((s) => s.heading);
      expect(new Set(headings).size, game).toBe(headings.length);
      for (const step of steps) {
        expect(step.body || (step.bullets && step.bullets.length > 0), `${game}:${step.heading}`).toBeTruthy();
      }
    }
  });

  it('every tutorial teaches objective, setup and how to use the app', () => {
    for (const game of ALL_GAMES) {
      const headings = GAME_TUTORIALS[game]!.sections.map((s) => s.heading);
      expect(headings, game).toContain('Objetivo');
      expect(headings, game).toContain('Setup');
      expect(headings, game).toContain('Na MesaTCG');
    }
  });
});
