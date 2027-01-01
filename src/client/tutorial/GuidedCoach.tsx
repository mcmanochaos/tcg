import { useEffect, useRef, useState } from 'react';
import type { GuidedStep, GuidedTarget } from './guided.ts';

/**
 * Coach overlay for the guided tutorial match: a compact bar with the
 * current instruction + progress, and a pulsing ring around the element
 * the player should touch. The ring is found by searching the rendered
 * table (button label, card image alt/title, visible text), so tables
 * need no tutorial-specific markup. Pointer events pass through the
 * ring; only the bar itself is interactive.
 */

function isVisible(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width < 8 || rect.height < 8) return false;
  const style = window.getComputedStyle(el);
  return style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0.05;
}

function findByButton(label: string): Element | null {
  const needle = label.toLowerCase();
  const buttons = Array.from(document.querySelectorAll('button'));
  // Exact-ish first, then contains; skip the coach bar's own buttons.
  const candidates = buttons.filter(
    (b) => !b.closest('[data-guided-coach]') && isVisible(b),
  );
  return (
    candidates.find((b) => (b.textContent ?? '').trim().toLowerCase() === needle) ??
    candidates.find((b) => (b.textContent ?? '').trim().toLowerCase().includes(needle)) ??
    null
  );
}

function findByCard(name: string): Element | null {
  const needle = name.toLowerCase();
  const imgs = Array.from(document.querySelectorAll('img'));
  const img =
    imgs.find((i) => (i.alt ?? '').toLowerCase() === needle && isVisible(i)) ??
    imgs.find((i) => (i.alt ?? '').toLowerCase().includes(needle) && isVisible(i));
  if (img) return img.closest('button') ?? img;
  const titled = Array.from(document.querySelectorAll('[title]')).find(
    (el) => (el.getAttribute('title') ?? '').toLowerCase().includes(needle) && isVisible(el),
  );
  if (titled) return titled;
  return findByText(name);
}

function findByText(text: string): Element | null {
  const needle = text.toLowerCase();
  const all = Array.from(document.querySelectorAll('button, [role="button"], span, div, p'));
  const matches = all.filter(
    (el) =>
      !el.closest('[data-guided-coach]') &&
      isVisible(el) &&
      (el.textContent ?? '').trim().toLowerCase().includes(needle),
  );
  if (matches.length === 0) return null;
  // Smallest element that still contains the text = most specific.
  matches.sort((a, b) => {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    return ra.width * ra.height - rb.width * rb.height;
  });
  return matches[0];
}

function findTarget(target?: GuidedTarget): Element | null {
  if (!target) return null;
  if (target.button) {
    const btn = findByButton(target.button);
    if (btn) return btn;
  }
  if (target.card) {
    const card = findByCard(target.card);
    if (card) return card;
  }
  if (target.text) return findByText(target.text);
  return null;
}

export function GuidedCoach({
  title,
  step,
  stepIndex,
  totalSteps,
  finished,
  onInfoNext,
  onSkipStep,
  onExit,
  onLeaveHome,
}: {
  title: string;
  step: GuidedStep | null;
  stepIndex: number;
  totalSteps: number;
  finished: boolean;
  onInfoNext: () => void;
  onSkipStep: () => void;
  onExit: () => void;
  onLeaveHome: () => void;
}) {
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const targetRef = useRef<GuidedTarget | undefined>(step?.target);
  targetRef.current = finished ? undefined : step?.target;

  useEffect(() => {
    let raf = 0;
    let last = '';
    const tick = () => {
      const el = findTarget(targetRef.current);
      if (!el) {
        if (last !== 'none') {
          last = 'none';
          setRect(null);
        }
      } else {
        const r = el.getBoundingClientRect();
        const key = `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`;
        if (key !== last) {
          last = key;
          setRect({ x: r.x, y: r.y, w: r.width, h: r.height });
        }
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [stepIndex, finished]);

  const isInfoStep = !finished && step && !step.matchAction && !step.advanceWhen;
  const isWaitingStep = !finished && step && !step.matchAction && Boolean(step.advanceWhen);

  return (
    <>
      {rect && !finished && (
        <div
          aria-hidden="true"
          className="guided-ring pointer-events-none fixed z-[65] rounded-xl"
          style={{
            left: rect.x - 5,
            top: rect.y - 5,
            width: rect.w + 10,
            height: rect.h + 10,
          }}
        />
      )}
      <div
        data-guided-coach
        className="guided-coach fixed inset-x-0 top-0 z-[66] flex justify-center px-2 pt-2 sm:px-4 sm:pt-3"
      >
        <div className="mesa-panel w-full max-w-2xl rounded-2xl px-4 py-3 text-slate-100 shadow-2xl">
          <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-400">
            <span>
              🎓 {title} · Passo {Math.min(stepIndex + 1, totalSteps)} de {totalSteps}
            </span>
            {!finished && (
              <span className="flex gap-2">
                <button
                  type="button"
                  onClick={onSkipStep}
                  className="text-slate-300 underline-offset-2 hover:text-white hover:underline"
                >
                  Pular passo
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="text-slate-300 underline-offset-2 hover:text-white hover:underline"
                >
                  Sair do guia
                </button>
              </span>
            )}
          </div>
          <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-amber-400 transition-all"
              style={{ width: `${((finished ? totalSteps : stepIndex) / totalSteps) * 100}%` }}
            />
          </div>
          {finished ? (
            <>
              <p className="text-sm font-bold sm:text-base">
                Você já sabe o caminho da partida ✓
              </p>
              <p className="mt-0.5 text-xs text-slate-300 sm:text-sm">
                Continue esta partida livre contra o bot ou volte pra home e jogue com um deck de
                verdade.
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={onExit}
                  className="flex-1 rounded-lg bg-amber-500 px-3 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
                >
                  Continuar jogando
                </button>
                <button
                  type="button"
                  onClick={onLeaveHome}
                  className="flex-1 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm font-semibold hover:bg-slate-700"
                >
                  Voltar pra home
                </button>
              </div>
            </>
          ) : step ? (
            <>
              <p className="text-sm leading-snug font-bold sm:text-base">
                {isWaitingStep ? '⏳ ' : '👉 '}
                {step.instruction}
              </p>
              {step.detail && (
                <p className="mt-0.5 text-xs leading-snug text-slate-300 sm:text-sm">
                  {step.detail}
                </p>
              )}
              {isInfoStep && (
                <button
                  type="button"
                  onClick={onInfoNext}
                  className="mt-2.5 w-full rounded-lg bg-amber-500 px-3 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
                >
                  Entendi, bora →
                </button>
              )}
            </>
          ) : null}
        </div>
      </div>
    </>
  );
}
