import { useEffect, useState } from 'react';
import type { GameType } from '../../shared/platform/types.ts';
import type { GameTutorialContent } from './gameTutorials.ts';

/** Games that already have tutorial content (kept in sync with gameTutorials.ts). */
const GAMES_WITH_TUTORIAL: GameType[] = ['edh', 'onepiece', 'lorcana', 'gundam'];

const doneKey = (game: GameType) => `mesatcg:tutorial-done:${game}`;

/**
 * Reusable "Como jogar" tutorial, step by step: one section per step
 * with Anterior/Próximo and progress, plus a "Ver tudo" full-text mode.
 * Content is data per game (gameTutorials.ts), loaded on demand so the
 * text stays out of the home bundle.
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
  const [done, setDone] = useState(() => localStorage.getItem(doneKey(game)) === '1');
  const [content, setContent] = useState<GameTutorialContent | null>(null);
  useEffect(() => {
    if (!open || content) return;
    let cancelled = false;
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
        {done ? ' ✓' : ''}
      </button>
      {open && content && (
        <GameTutorialModal
          content={content}
          onClose={() => setOpen(false)}
          onFinish={() => {
            localStorage.setItem(doneKey(game), '1');
            setDone(true);
          }}
        />
      )}
    </>
  );
}

export function GameTutorialModal({
  content,
  onClose,
  onFinish,
}: {
  content: GameTutorialContent;
  onClose: () => void;
  onFinish?: () => void;
}) {
  const [steps, setSteps] = useState<
    { heading: string; body?: string; bullets?: string[] }[] | null
  >(null);
  const [step, setStep] = useState(0);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void import('./gameTutorials.ts').then((m) => {
      if (!cancelled) setSteps(m.buildTutorialSteps(content));
    });
    return () => {
      cancelled = true;
    };
  }, [content]);

  const total = steps?.length ?? 0;
  const isLast = total > 0 && step === total - 1;
  const current = steps?.[step];

  const next = () => {
    if (isLast) {
      onFinish?.();
      onClose();
    } else {
      setStep((s) => Math.min(s + 1, total - 1));
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (showAll) return;
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') setStep((s) => Math.max(s - 1, 0));
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={content.title}
      onClick={onClose}
    >
      <div
        className="tutorial-modal mesa-panel flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-2xl p-5 text-slate-100 sm:rounded-2xl"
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

        {!showAll && total > 0 && (
          <div className="mb-3">
            <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-400">
              <span>
                Passo {step + 1} de {total}
              </span>
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="text-amber-300 hover:text-amber-200"
              >
                Ver tudo de uma vez
              </button>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-amber-400 transition-all"
                style={{ width: `${((step + 1) / total) * 100}%` }}
              />
            </div>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto">
          {showAll ? (
            <>
              <p className="mb-4 text-sm text-slate-300">{content.intro}</p>
              <div className="space-y-4">
                {content.sections.map((section) => (
                  <section key={section.heading}>
                    <h3 className="mb-1 text-sm font-bold tracking-wide text-amber-300 uppercase">
                      {section.heading}
                    </h3>
                    {section.body && (
                      <p className="text-sm leading-relaxed text-slate-200">{section.body}</p>
                    )}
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
            </>
          ) : current ? (
            <section>
              <h3 className="mb-2 text-base font-bold tracking-wide text-amber-300 uppercase">
                {current.heading}
              </h3>
              {current.body && (
                <p className="text-sm leading-relaxed text-slate-200">{current.body}</p>
              )}
              {current.bullets && (
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-200">
                  {current.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              )}
              {isLast && content.footer && (
                <p className="mt-4 text-xs text-slate-400">{content.footer}</p>
              )}
            </section>
          ) : (
            <p className="text-sm text-slate-400">Carregando…</p>
          )}
        </div>

        {!showAll && total > 0 && (
          <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-800 pt-3">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(s - 1, 0))}
              className="rounded-lg border border-slate-600 bg-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-700 disabled:opacity-40"
            >
              ← Anterior
            </button>
            <div className="flex gap-1" aria-hidden="true">
              {steps!.map((s, i) => (
                <span
                  key={s.heading}
                  className={`h-1.5 w-1.5 rounded-full ${i === step ? 'bg-amber-400' : 'bg-slate-700'}`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={next}
              className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              {isLast ? 'Concluir ✓' : 'Próximo →'}
            </button>
          </div>
        )}
        {showAll && (
          <div className="mt-4 border-t border-slate-800 pt-3 text-right">
            <button
              type="button"
              onClick={() => setShowAll(false)}
              className="rounded-lg border border-slate-600 bg-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-700"
            >
              Voltar aos passos
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
