import type { GameType } from '../../shared/platform/types.ts';

/**
 * Guided "Aprender a jogar" match: a real match against the bot where a
 * coach overlay highlights the element to touch, blocks actions that are
 * not the current step, and only advances when the player does the right
 * action (or when the scripted state predicate becomes true, e.g. the
 * bot finished its turn).
 *
 * Scripts live inside each lazy game module (they know that game's
 * sanitized state and action shapes); this file is only the shared,
 * game-agnostic contract + progress storage, so the home bundle stays
 * light.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyState = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyAction = any;

export interface GuidedTarget {
  /** Card name to highlight (matched against img alt / title / text). */
  card?: string;
  /** Button label to highlight; preferred over the card when visible,
   *  because most tables select the card first and confirm with a button. */
  button?: string;
  /** Plain visible text to highlight (zones, counters). */
  text?: string;
}

export interface GuidedStep {
  id: string;
  /** Short instruction shown in the coach bar, e.g. "Toque nesta carta pra jogar". */
  instruction: string;
  /** Optional one-line why, shown smaller under the instruction. */
  detail?: string;
  target?: GuidedTarget;
  /**
   * The player action that completes this step. When present, every
   * other dispatched action is blocked (with a toast) unless `allow`
   * also accepts it.
   */
  matchAction?: (action: AnyAction, state: AnyState, playerId: string) => boolean;
  /** Extra actions allowed during this step without advancing. */
  allow?: (action: AnyAction, state: AnyState, playerId: string) => boolean;
  /**
   * Auto-advance when this becomes true (bot turn, phase change...).
   * Steps with neither matchAction nor advanceWhen are info steps with
   * an "Entendi" button.
   */
  advanceWhen?: (state: AnyState, playerId: string) => boolean;
}

export interface GuidedTutorialScript {
  game: GameType;
  title: string;
  steps: GuidedStep[];
}

const doneKey = (game: GameType) => `mesatcg:guided-tutorial-done:${game}`;

export function isGuidedTutorialDone(game: GameType): boolean {
  try {
    return window.localStorage.getItem(doneKey(game)) === '1';
  } catch {
    return false;
  }
}

export function markGuidedTutorialDone(game: GameType): void {
  try {
    window.localStorage.setItem(doneKey(game), '1');
  } catch {
    // Storage is best-effort; the tutorial still works without the check.
  }
}

/** Deterministic RNG (mulberry32) so tutorial opening hands are fixed. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Identity shuffle: every engine's Fisher-Yates picks
 * j = floor(rng() * (i + 1)), so rng() close to 1 swaps each card with
 * itself. Combined with stacked entries this makes opening hands and
 * the first draws fully deterministic without touching engine rules.
 */
export const identityRng = (): number => 0.999999;

/**
 * Reorder deck entries so `drawSequence` (card codes, in the order they
 * should be drawn from the top) comes first. Engines expand entries in
 * order and draw by popping the end of the deck array, so the sequence
 * goes at the end, reversed. Remaining copies keep their relative order.
 */
export function stackEntries<T extends { quantity: number }>(
  entries: T[],
  drawSequence: string[],
  keyOf: (entry: T) => string = (e) => (e as unknown as { code: string }).code,
  drawFrom: 'pop' | 'shift' = 'pop',
): T[] {
  const remaining = new Map<string, number>();
  for (const e of entries) remaining.set(keyOf(e), (remaining.get(keyOf(e)) ?? 0) + e.quantity);
  for (const code of drawSequence) {
    const left = remaining.get(code) ?? 0;
    if (left <= 0) throw new Error(`Carta ${code} não está no deck do tutorial.`);
    remaining.set(code, left - 1);
  }
  const rest: T[] = [];
  for (const e of entries) {
    const qty = remaining.get(keyOf(e)) ?? 0;
    if (qty > 0) {
      rest.push({ ...e, quantity: qty });
      remaining.set(keyOf(e), 0);
    }
  }
  const ordered = drawFrom === 'pop' ? [...drawSequence].reverse() : drawSequence;
  const stacked = ordered.map((code) => {
    const base = entries.find((e) => keyOf(e) === code)!;
    return { ...base, quantity: 1 };
  });
  return drawFrom === 'pop' ? [...rest, ...stacked] : [...stacked, ...rest];
}
