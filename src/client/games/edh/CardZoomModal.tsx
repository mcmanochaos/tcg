import { useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCw, X } from 'lucide-react';
import { CardVisual } from '../../components/CardVisual.tsx';
import { ManaCostBadges } from '../../components/ManaCostBadges.tsx';
import { getCardFaceData, getCardImageUrl } from '../../../shared/games/edh/scryfall.ts';
import { KEYWORD_LABELS, type CardDefinition, type CardInstance } from '../../../shared/games/edh/types.ts';

interface CardZoomModalProps {
  definition: CardDefinition;
  instance?: CardInstance;
  effectivePower?: number;
  effectiveToughness?: number;
  canFlip?: boolean;
  onFlip?: () => void;
  onClose: () => void;
}

export function CardZoomModal({
  definition,
  instance,
  effectivePower,
  effectiveToughness,
  canFlip = false,
  onFlip,
  onClose,
}: CardZoomModalProps) {
  const activeFace: 0 | 1 = instance?.activeFace ?? 0;
  const face = getCardFaceData(definition, activeFace);
  const isDfc = definition.faces.length > 1;
  const counters = instance ? Object.entries(instance.counters).filter(([, v]) => v !== 0) : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="mesa-panel relative flex max-h-[92vh] w-full max-w-2xl flex-col gap-5 overflow-y-auto rounded-2xl p-5 sm:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-400/50 hover:text-white"
          aria-label="Fechar"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-center gap-3">
          <CardVisual
            definition={definition}
            instance={instance ? { ...instance, tapped: false } : undefined}
            size="lg"
            preferredImages={['display', 'grid', 'thumb']}
            effectivePower={effectivePower}
            effectiveToughness={effectiveToughness}
          />
          {isDfc && onFlip && canFlip && (
            <button
              type="button"
              onClick={onFlip}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-500/50 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Virar face (DFC)
            </button>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-3 pr-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-white">{face.name}</h2>
              <ManaCostBadges manaCost={face.manaCost} size="md" />
            </div>
            <p className="mt-1 text-xs font-medium text-amber-300/90">{face.typeLine}</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 text-sm leading-relaxed whitespace-pre-line text-slate-200">
            {face.oracleText || 'Sem texto de regras.'}
          </div>

          {definition.keywords.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {definition.keywords.map((kw) => (
                <span
                  key={kw}
                  className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-[11px] font-medium text-slate-300"
                >
                  {KEYWORD_LABELS[kw]}
                </span>
              ))}
            </div>
          )}

          {(effectivePower !== undefined && effectiveToughness !== undefined) ? (
            <p className="text-sm font-bold text-amber-300">
              Poder / Resistência: {effectivePower}/{effectiveToughness}
            </p>
          ) : face.power !== undefined && face.toughness !== undefined ? (
            <p className="text-sm font-bold text-slate-200">
              Poder / Resistência: {face.power}/{face.toughness}
            </p>
          ) : null}

          {counters.length > 0 && (
            <div className="text-xs text-slate-300">
              <span className="font-semibold text-amber-300">Marcadores: </span>
              {counters.map(([k, v]) => `${k} (${v})`).join(', ')}
            </div>
          )}

          {!definition.effects?.length && !definition.isLand && !definition.isCreature && (
            <p className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-200">
              Modo assistido: resolva manualmente na mesa se houver efeito extra.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function CardHoverPreview({
  definition,
  instance,
  side,
  effectivePower,
  effectiveToughness,
}: {
  definition: CardDefinition;
  instance?: CardInstance;
  side: 'left' | 'right';
  effectivePower?: number;
  effectiveToughness?: number;
}) {
  const activeFace: 0 | 1 = instance?.activeFace ?? 0;
  const face = getCardFaceData(definition, activeFace);
  const imageUrl = getCardImageUrl(definition, activeFace, ['display', 'grid', 'thumb']);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(imageUrl) && failedUrl !== imageUrl;
  const counters = instance ? Object.entries(instance.counters).filter(([, v]) => v !== 0) : [];
  const ptText =
    effectivePower !== undefined && effectiveToughness !== undefined
      ? `${effectivePower}/${effectiveToughness}`
      : face.power !== undefined && face.toughness !== undefined
        ? `${face.power}/${face.toughness}`
        : null;
  const hasModifiedStats =
    effectivePower !== undefined &&
    effectiveToughness !== undefined &&
    (String(effectivePower) !== face.power || String(effectiveToughness) !== face.toughness);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={`hover-preview-desktop-only hover-preview-enter pointer-events-none fixed top-1/2 z-50 -translate-y-1/2 ${
        side === 'left' ? 'left-5' : 'right-5'
      }`}
    >
      <div
        className="relative aspect-[63/88] max-h-[75vh] overflow-hidden rounded-[4.75%/3.5%] border border-amber-400/35 bg-slate-950/95 shadow-[0_24px_60px_rgba(0,0,0,0.78),0_0_0_1px_rgba(255,255,255,0.08)]"
        style={{ width: 'min(330px, calc(75vh * 63 / 88))' }}
      >
        {showImage ? (
          <img
            src={imageUrl}
            alt={face.name}
            decoding="async"
            draggable={false}
            onError={() => setFailedUrl(imageUrl ?? null)}
            className="h-full w-full object-contain"
          />
        ) : (
          <div className="flex h-full w-full flex-col justify-between gap-3 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 p-4 text-left">
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-base font-bold leading-tight text-white">{face.name}</p>
                <ManaCostBadges manaCost={face.manaCost} size="sm" />
              </div>
              <p className="border-b border-slate-700/80 pb-1.5 text-xs font-medium text-amber-300/95">
                {face.typeLine}
              </p>
            </div>

            <div className="flex-1 overflow-hidden">
              <p className="whitespace-pre-line text-xs leading-relaxed text-slate-200">
                {face.oracleText || (instance?.isToken ? 'Ficha' : 'Sem texto de regras.')}
              </p>
              {definition.keywords.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {definition.keywords.map((kw) => (
                    <span
                      key={kw}
                      className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-300"
                    >
                      {KEYWORD_LABELS[kw]}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5">
                {instance?.isCommander && (
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 ring-1 ring-amber-400/40">
                    Comandante
                  </span>
                )}
                {instance?.isToken && (
                  <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300 ring-1 ring-sky-400/40">
                    Ficha
                  </span>
                )}
              </div>
              {ptText && (
                <span className="rounded-lg border border-slate-500/70 bg-slate-950 px-2.5 py-0.5 text-sm font-bold text-amber-200">
                  {ptText}
                </span>
              )}
            </div>
          </div>
        )}

        {showImage && (hasModifiedStats || counters.length > 0) && (
          <div className="absolute right-2 bottom-2 flex flex-col items-end gap-1">
            {hasModifiedStats && (
              <span className="rounded-md border border-amber-400/60 bg-slate-950/90 px-2 py-0.5 text-xs font-bold text-amber-200 shadow-lg">
                {effectivePower}/{effectiveToughness}
              </span>
            )}
            {counters.length > 0 && (
              <span className="rounded-md bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-slate-950 shadow-lg">
                {counters
                  .map(([k, v]) =>
                    k === '+1/+1' ? `+${v}/+${v}` : k === '-1/-1' ? `-${v}/-${v}` : `${k}:${v}`,
                  )
                  .join(' ')}
              </span>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
