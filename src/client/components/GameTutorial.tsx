import { useEffect, useState } from 'react';
import type { GameType } from '../../shared/platform/types.ts';
import type { GameTutorialContent } from './gameTutorials.ts';

/** Games that already have tutorial content (kept in sync with gameTutorials.ts). */
const GAMES_WITH_TUTORIAL: GameType[] = ['gundam'];

/**
 * Reusable "Como jogar" rules tutorial. Content is data per game
 * (gameTutorials.ts); games without content yet simply don't render the
 * button, so One Piece/Lorcana only need their content added later.
 */
export function GameTutorialButton({
  game,
  className = '',
  label = 'Como jogar',
}: {
  game: GameType;
  className?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState<GameTutorialContent | null>(null);
  useEffect(() => {
    if (!open || content) return;
    let cancelled = false;
    // Content loads on demand so tutorial text stays out of the home bundle.
    void import('./gameTutorials.ts').then((m) => {
      if (!cancelled) setContent(m.GAME_TUTORIALS[game] ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [open, content, game]);
  if (!GAMES_WITH_TUTORIAL.includes(game)) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          className ||
          'rounded-lg border border-slate-600 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700'
        }
      >
        {label}
      </button>
      {open && content && <GameTutorialModal content={content} onClose={() => setOpen(false)} />}
    </>
  );
}

export function GameTutorialModal({
  content,
  onClose,
}: {
  content: GameTutorialContent;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={content.title}
      onClick={onClose}
    >
      <div
        className="mesa-panel max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl p-5 text-slate-100 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-1 flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold">{content.title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs font-semibold hover:bg-slate-700"
          >
            Fechar
          </button>
        </div>
        <p className="mb-4 text-sm text-slate-300">{content.intro}</p>
        <div className="space-y-4">
          {content.sections.map((section) => (
            <section key={section.heading}>
              <h3 className="mb-1 text-sm font-bold uppercase tracking-wide text-amber-300">
                {section.heading}
              </h3>
              {section.body && <p className="text-sm leading-relaxed text-slate-200">{section.body}</p>}
              {section.bullets && (
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-relaxed text-slate-200">
                  {section.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
        {content.footer && <p className="mt-5 text-xs text-slate-400">{content.footer}</p>}
      </div>
    </div>
  );
}
