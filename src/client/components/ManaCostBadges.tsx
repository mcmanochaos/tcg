import type { ManaColor } from '../../shared/games/edh/types.ts';

const SYMBOL_STYLES: Record<string, string> = {
  W: 'bg-amber-50 text-slate-900 border-amber-200',
  U: 'bg-sky-600 text-white border-sky-300/70',
  B: 'bg-slate-900 text-purple-200 border-purple-400/50',
  R: 'bg-rose-600 text-white border-rose-300/70',
  G: 'bg-emerald-600 text-white border-emerald-300/70',
  C: 'bg-slate-600 text-slate-100 border-slate-400/60',
  X: 'bg-slate-700 text-amber-200 border-amber-300/50',
};

export function ManaCostBadges({ manaCost, size = 'sm' }: { manaCost: string; size?: 'xs' | 'sm' | 'md' }) {
  if (!manaCost) return null;
  const tokens = Array.from(manaCost.matchAll(/\{([^}]+)\}/g)).map((m) => m[1].toUpperCase());
  if (tokens.length === 0) return null;

  const sizeClass =
    size === 'xs'
      ? 'h-3.5 min-w-3.5 px-0.5 text-[8px]'
      : size === 'md'
        ? 'h-5 min-w-5 px-1 text-[11px]'
        : 'h-4 min-w-4 px-1 text-[9px]';

  return (
    <span className="inline-flex flex-wrap items-center gap-0.5">
      {tokens.map((sym, idx) => {
        const cls = SYMBOL_STYLES[sym] ?? 'bg-slate-700 text-slate-100 border-slate-500/60';
        return (
          <span
            key={`${sym}-${idx}`}
            className={`inline-flex items-center justify-center rounded-full border font-bold leading-none shadow-sm ${sizeClass} ${cls}`}
          >
            {sym}
          </span>
        );
      })}
    </span>
  );
}

export function ColorIdentityPips({ colors }: { colors: ManaColor[] }) {
  if (colors.length === 0) {
    return (
      <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-slate-500 bg-slate-700 text-[9px] font-bold text-slate-200">
        C
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1">
      {colors.map((c) => (
        <span
          key={c}
          className={`inline-flex h-4 w-4 items-center justify-center rounded-full border text-[9px] font-bold ${SYMBOL_STYLES[c]}`}
        >
          {c}
        </span>
      ))}
    </span>
  );
}
