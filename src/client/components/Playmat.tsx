import { useEffect, useState } from 'react';
import { Palette, X } from 'lucide-react';
import type { GameType } from '../../shared/platform/types.ts';
import {
  GAME_VISUAL_THEMES,
  loadVisualPrefs,
  resolvePlaymat,
  resolveSleeve,
  saveVisualPrefs,
  type VisualPrefs,
} from '../lib/visualThemes.ts';

/** Playmat/sleeve choice for a game, persisted in localStorage. */
export function useVisualPrefs(game: GameType) {
  const [prefs, setPrefs] = useState<VisualPrefs>(() => loadVisualPrefs(game));
  useEffect(() => {
    setPrefs(loadVisualPrefs(game));
    const onChange = () => setPrefs(loadVisualPrefs(game));
    window.addEventListener('mesatcg:visual-change', onChange);
    return () => window.removeEventListener('mesatcg:visual-change', onChange);
  }, [game]);
  const update = (next: VisualPrefs) => {
    setPrefs(next);
    saveVisualPrefs(game, next);
    window.dispatchEvent(new Event('mesatcg:visual-change'));
  };
  return {
    prefs,
    playmat: resolvePlaymat(game, prefs),
    sleeve: resolveSleeve(game, prefs),
    setPlaymat: (playmatId: string) => update({ ...prefs, playmatId }),
    setSleeve: (sleeveId: string) => update({ ...prefs, sleeveId }),
  };
}

/**
 * Illustrated playmat backdrop: the chosen art in a band at the top of the
 * table fading into a blurred, darkened version of the same art filling the
 * rest. Two layers avoid the giant-zoom crop a single `cover` background
 * produces on tall phone screens.
 */
export function PlaymatBackdrop({ game }: { game: GameType }) {
  const { playmat } = useVisualPrefs(game);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-[#090d16]">
      <img
        src={playmat.imageUrl}
        alt=""
        className="absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl"
        draggable={false}
      />
      <div className="absolute inset-x-0 top-0 h-[46%] overflow-hidden [mask-image:linear-gradient(to_bottom,black_55%,transparent)]">
        <img
          src={playmat.imageUrl}
          alt=""
          className="h-full w-full object-cover opacity-70"
          style={{ objectPosition: `50% ${playmat.focusY ?? 25}%` }}
          draggable={false}
        />
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/35 via-slate-950/55 to-[#090d16]/92" />
      <div className="absolute inset-0 shadow-[inset_0_0_140px_rgba(0,0,0,0.75)]" />
    </div>
  );
}

/** Face-down pile wearing the chosen character sleeve. */
export function SleevePile({
  game,
  count,
  label,
  className = '',
}: {
  game: GameType;
  count?: number;
  label?: string;
  className?: string;
}) {
  const { sleeve } = useVisualPrefs(game);
  return (
    <div className={`relative shrink-0 ${className}`} title={label ?? `Sleeve: ${sleeve.name}`}>
      <span className="absolute inset-0 translate-x-[3px] -translate-y-[3px] rounded-[7%] border border-white/25 bg-slate-800" aria-hidden="true" />
      <span className="absolute inset-0 translate-x-[1.5px] -translate-y-[1.5px] rounded-[7%] border border-white/25 bg-slate-700" aria-hidden="true" />
      <span className="card-gloss relative block h-full w-full overflow-hidden rounded-[7%] border-2 border-white/70 shadow-[0_6px_16px_rgba(0,0,0,0.6)]">
        <img
          src={sleeve.imageUrl}
          alt=""
          className="h-full w-full scale-[1.65] object-cover object-[50%_18%]"
          loading="lazy"
          draggable={false}
        />
      </span>
      {count !== undefined && (
        <span className="absolute -right-1.5 -bottom-1.5 z-10 rounded-full bg-slate-950/95 px-1.5 py-0.5 font-mono text-[10px] font-black text-white ring-1 ring-white/40">
          {count}
        </span>
      )}
    </div>
  );
}

/** Floating picker: tabuleiro (playmat) + sleeve, per game. */
export function VisualPicker({ game }: { game: GameType }) {
  const [open, setOpen] = useState(false);
  const { prefs, setPlaymat, setSleeve } = useVisualPrefs(game);
  const theme = GAME_VISUAL_THEMES[game];

  return (
    <div className="fixed right-3 bottom-3 z-40 flex flex-col items-end gap-2">
      {open && (
        <div className="mesa-panel w-[min(92vw,340px)] rounded-2xl p-3 backdrop-blur">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold tracking-wide text-slate-100">
              Tabuleiro &amp; sleeve — {theme.label}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1 text-slate-300 transition hover:bg-slate-800 hover:text-white"
              aria-label="Fechar seletor visual"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mb-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">Tabuleiro</p>
          <div className="mb-3 grid grid-cols-4 gap-1.5">
            {theme.playmats.map((mat) => (
              <button
                key={mat.id}
                type="button"
                onClick={() => setPlaymat(mat.id)}
                title={mat.name}
                className={`group overflow-hidden rounded-lg ring-2 transition ${
                  prefs.playmatId === mat.id ? theme.ringClass : 'ring-transparent hover:ring-slate-500'
                }`}
              >
                <img
                  src={mat.imageUrl}
                  alt={mat.name}
                  loading="lazy"
                  className="aspect-[4/3] w-full scale-[1.5] object-cover object-[50%_18%] transition group-hover:scale-[1.6]"
                  draggable={false}
                />
                <span className="block truncate bg-slate-950/90 px-1 py-0.5 text-[9px] font-semibold text-slate-200">
                  {mat.name}
                </span>
              </button>
            ))}
          </div>
          <p className="mb-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">Sleeve</p>
          <div className="grid grid-cols-4 gap-1.5">
            {theme.sleeves.map((sleeve) => (
              <button
                key={sleeve.id}
                type="button"
                onClick={() => setSleeve(sleeve.id)}
                title={sleeve.name}
                className={`group overflow-hidden rounded-lg ring-2 transition ${
                  prefs.sleeveId === sleeve.id ? theme.ringClass : 'ring-transparent hover:ring-slate-500'
                }`}
              >
                <img
                  src={sleeve.imageUrl}
                  alt={sleeve.name}
                  loading="lazy"
                  className="aspect-[63/88] w-full scale-[1.65] object-cover object-[50%_18%]"
                  draggable={false}
                />
                <span className="block truncate bg-slate-950/90 px-1 py-0.5 text-[9px] font-semibold text-slate-200">
                  {sleeve.name}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-600 bg-slate-950/90 px-3 py-2 text-xs font-bold text-slate-100 shadow-lg backdrop-blur transition hover:border-amber-400/60 hover:text-amber-200"
        aria-expanded={open}
      >
        <Palette className="h-4 w-4 text-amber-300" />
        Tabuleiro
      </button>
    </div>
  );
}
