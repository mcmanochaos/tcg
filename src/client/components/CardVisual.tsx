import { useState } from 'react';
import { Crown, Link2, RotateCw, Search } from 'lucide-react';
import { getCardFaceData, getCardImageUrl } from '../../shared/games/edh/scryfall.ts';
import type { CardDefinition, CardInstance, ManaColor, ScryfallWebpImages } from '../../shared/games/edh/types.ts';
import { ManaCostBadges } from './ManaCostBadges.tsx';

interface CardVisualProps {
  definition: CardDefinition;
  instance?: CardInstance;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  preferredImages?: Array<keyof ScryfallWebpImages>;
  selected?: boolean;
  isAttacker?: boolean;
  isBlocker?: boolean;
  combatBadge?: string;
  hasAttachments?: boolean;
  effectivePower?: number;
  effectiveToughness?: number;
  onClick?: () => void;
  onDoubleClick?: () => void;
  onInspect?: () => void;
  onMouseEnter?: (e: React.MouseEvent<HTMLDivElement>) => void;
  onMouseLeave?: () => void;
}

const FRAME_GRADIENT: Record<ManaColor | 'MULTI' | 'COLORLESS' | 'LAND', string> = {
  W: 'from-amber-100/20 via-slate-900 to-amber-900/25 border-amber-200/40',
  U: 'from-sky-500/25 via-slate-900 to-indigo-950/80 border-sky-400/40',
  B: 'from-purple-900/40 via-slate-950 to-slate-900 border-purple-400/35',
  R: 'from-rose-600/25 via-slate-900 to-orange-950/70 border-rose-400/40',
  G: 'from-emerald-600/25 via-slate-900 to-teal-950/80 border-emerald-400/40',
  MULTI: 'from-amber-500/25 via-slate-900 to-amber-800/30 border-amber-400/50',
  COLORLESS: 'from-slate-500/25 via-slate-900 to-slate-800 border-slate-400/40',
  LAND: 'from-stone-500/25 via-slate-900 to-amber-950/40 border-stone-400/35',
};

const SIZE_CLASSES: Record<NonNullable<CardVisualProps['size']>, string> = {
  xs: 'w-[58px] text-[8px]',
  sm: 'w-[82px] text-[9px]',
  md: 'w-[116px] text-[10px]',
  lg: 'w-[264px] text-xs',
};

const DEFAULT_IMAGE_PREFERENCE: Record<
  NonNullable<CardVisualProps['size']>,
  Array<keyof ScryfallWebpImages>
> = {
  xs: ['thumb', 'grid', 'display'],
  sm: ['grid', 'thumb', 'display'],
  md: ['grid', 'display', 'thumb'],
  lg: ['display', 'grid', 'thumb'],
};

function getFrameClass(def: CardDefinition): string {
  if (def.isLand) return FRAME_GRADIENT.LAND;
  if (def.colors.length > 1) return FRAME_GRADIENT.MULTI;
  if (def.colors.length === 1) return FRAME_GRADIENT[def.colors[0]];
  return FRAME_GRADIENT.COLORLESS;
}

export function CardVisual({
  definition,
  instance,
  size = 'sm',
  preferredImages,
  selected = false,
  isAttacker = false,
  isBlocker = false,
  combatBadge,
  hasAttachments = false,
  effectivePower,
  effectiveToughness,
  onClick,
  onDoubleClick,
  onInspect,
  onMouseEnter,
  onMouseLeave,
}: CardVisualProps) {
  const activeFace: 0 | 1 = instance?.activeFace ?? 0;
  const face = getCardFaceData(definition, activeFace);
  const imageUrl = getCardImageUrl(
    definition,
    activeFace,
    preferredImages ?? DEFAULT_IMAGE_PREFERENCE[size],
  );
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const showImage = Boolean(imageUrl) && failedUrl !== imageUrl;
  const tapped = Boolean(instance?.tapped);
  const isDfc = definition.faces.length > 1;
  const counters = instance ? Object.entries(instance.counters).filter(([, v]) => v !== 0) : [];
  const ptText =
    effectivePower !== undefined && effectiveToughness !== undefined
      ? `${effectivePower}/${effectiveToughness}`
      : face.power !== undefined && face.toughness !== undefined
        ? `${face.power}/${face.toughness}`
        : null;

  const glowClass = selected
    ? 'card-selected-glow z-20'
    : isAttacker
      ? 'card-attacker-glow'
      : isBlocker
        ? 'card-blocker-glow'
        : '';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={`card-gloss group relative aspect-[63/88] shrink-0 select-none overflow-hidden rounded-[4.75%/3.5%] border origin-center will-change-transform shadow-[0_4px_12px_rgba(0,0,0,0.48),0_1px_2px_rgba(0,0,0,0.65)] transition-[transform,margin,box-shadow,opacity] duration-300 ease-out hover:shadow-[0_8px_18px_rgba(0,0,0,0.62)] ${SIZE_CLASSES[size]} ${
        showImage
          ? 'border-black/75 bg-slate-950 ring-1 ring-white/10'
          : `bg-gradient-to-b ${getFrameClass(definition)}`
      } ${glowClass} ${
        tapped
          ? size === 'xs'
            ? 'mx-2 rotate-90 opacity-90'
            : 'mx-3 rotate-90 opacity-90'
          : 'rotate-0'
      } cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400`}
      title={face.name}
    >
      {showImage ? (
        <img
          src={imageUrl}
          alt={face.name}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailedUrl(imageUrl ?? null)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col justify-between p-1.5 text-left">
          <div className="space-y-0.5">
            <div className="flex items-start justify-between gap-1">
              <span className="line-clamp-2 font-bold leading-tight text-slate-100">{face.name}</span>
              {size !== 'xs' && <ManaCostBadges manaCost={face.manaCost} size="xs" />}
            </div>
            <p className="line-clamp-1 border-b border-slate-700/70 pb-0.5 text-[0.82em] text-slate-300/90">
              {face.typeLine}
            </p>
          </div>

          {size !== 'xs' && (
            <p className="my-auto line-clamp-4 whitespace-pre-line text-[0.82em] leading-snug text-slate-200/85">
              {face.oracleText || (instance?.isToken ? 'Ficha' : '—')}
            </p>
          )}

          <div className="flex items-center justify-between gap-1">
            {instance?.isToken ? (
              <span className="rounded bg-amber-500/20 px-1 text-[0.75em] font-semibold text-amber-300">
                Ficha
              </span>
            ) : (
              <span />
            )}
            {ptText && (
              <span className="rounded border border-slate-500/60 bg-slate-950/90 px-1 font-bold text-slate-100">
                {ptText}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Subtle badges */}
      {instance?.isCommander && (
        <span
          className="absolute top-0.5 left-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500/95 text-slate-950 shadow"
          title="Comandante"
        >
          <Crown className="h-2.5 w-2.5" />
        </span>
      )}

      {isDfc && (
        <span
          className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-slate-900/90 text-amber-300 ring-1 ring-amber-400/50"
          title="Carta dupla-face"
        >
          <RotateCw className="h-2.5 w-2.5" />
        </span>
      )}

      {hasAttachments && (
        <span
          className="absolute bottom-0.5 left-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-sky-500/90 text-white shadow"
          title="Possui cartas anexadas"
        >
          <Link2 className="h-2.5 w-2.5" />
        </span>
      )}

      {counters.length > 0 && (
        <div className="absolute right-0.5 bottom-0.5 flex flex-col items-end gap-0.5">
          {counters.slice(0, 2).map(([key, val]) => (
            <span
              key={key}
              className="rounded bg-amber-500 px-1 py-0.5 text-[8px] font-bold leading-none text-slate-950 shadow"
            >
              {key === '+1/+1' ? `+${val}/+${val}` : key === '-1/-1' ? `-${val}/-${val}` : `${key}:${val}`}
            </span>
          ))}
        </div>
      )}

      {ptText && showImage && (effectivePower !== undefined || instance?.isToken) && (
        <span className="absolute bottom-0.5 left-0.5 rounded border border-slate-400/50 bg-slate-950/90 px-1 py-0.5 text-[8px] font-bold leading-none text-amber-200">
          {ptText}
        </span>
      )}

      {combatBadge && (
        <span
          className={`absolute top-0.5 left-1/2 z-20 max-w-[94%] -translate-x-1/2 truncate rounded px-1.5 py-0.5 text-[8px] font-bold leading-none shadow ring-1 ${
            isAttacker
              ? 'bg-rose-950/95 text-rose-100 ring-rose-400/90'
              : isBlocker
                ? 'bg-sky-950/95 text-sky-100 ring-sky-400/90'
                : 'bg-slate-950/95 text-white ring-amber-400/70'
          }`}
          title={combatBadge}
        >
          {combatBadge}
        </span>
      )}

      {onInspect && size !== 'lg' && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onInspect();
          }}
          className="absolute right-0.5 top-0.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-slate-950/80 text-slate-200 opacity-0 ring-1 ring-slate-600/70 transition hover:bg-amber-500 hover:text-slate-950 group-hover:opacity-100 focus:opacity-100 sm:flex"
          title="Inspecionar carta"
          aria-label={`Inspecionar ${face.name}`}
        >
          <Search className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}
