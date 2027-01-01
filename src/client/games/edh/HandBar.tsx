import { useEffect, useRef, useState } from 'react';
import {
  Eye,
  Link2,
  Minus,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { CardVisual } from '../../components/CardVisual.tsx';
import { ManaCostBadges } from '../../components/ManaCostBadges.tsx';
import { getSpellTargetRequirement } from '../../../shared/games/edh/effects.ts';
import {
  computeAutoTapPlan,
  getManaPoolTotal,
  getManaSourceProfile,
  getTotalAvailableMana,
} from '../../../shared/games/edh/mana.ts';
import { getCommanderTaxExtraCost } from '../../../shared/games/edh/rules.ts';
import type {
  CardDefinition,
  CardInstance,
  EdhAction,
  EdhGameState,
  ManaSymbol,
  PlayerState,
  SanitizedEdhState,
  SanitizedPlayerState,
} from '../../../shared/games/edh/types.ts';
import { formatAbilityCost, getAbilityUiState } from './abilityUi.ts';

interface HandBarProps {
  localPlayer: SanitizedPlayerState;
  state: SanitizedEdhState;
  selectedCardId: string | null;
  attachingSourceId: string | null;
  draggingCardId: string | null;
  onSelectCard: (cardId: string | null) => void;
  onStartAttach: (cardId: string | null) => void;
  onInspectCard: (def: CardDefinition, inst: CardInstance) => void;
  onHoverCard: (info: { def: CardDefinition; inst: CardInstance; anchorX: number } | null) => void;
  onRequestPlayCard: (
    cardInstanceId: string,
    options?: { autoPay?: boolean; manualOverride?: boolean },
  ) => void;
  onRequestActivateAbility: (cardInstanceId: string, abilityIndex: number) => void;
  onHandDragStart: (info: {
    cardInstanceId: string;
    def: CardDefinition;
    inst: CardInstance;
    x: number;
    y: number;
  }) => void;
  onHandDragMove: (x: number, y: number) => void;
  onHandDragEnd: (x: number, y: number, cancelled: boolean) => void;
  onAction: (action: EdhAction) => void;
  onOpenTokenModal: () => void;
}

export function HandBar({
  localPlayer,
  state,
  selectedCardId,
  attachingSourceId,
  draggingCardId,
  onSelectCard,
  onStartAttach,
  onInspectCard,
  onHoverCard,
  onRequestPlayCard,
  onRequestActivateAbility,
  onHandDragStart,
  onHandDragMove,
  onHandDragEnd,
  onAction,
  onOpenTokenModal,
}: HandBarProps) {
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const suppressClickUntilRef = useRef<number>(0);
  const callbacksRef = useRef({ onHoverCard, onHandDragStart, onHandDragMove, onHandDragEnd });
  callbacksRef.current = { onHoverCard, onHandDragStart, onHandDragMove, onHandDragEnd };
  const [scryOpen, setScryOpen] = useState(false);
  const [scryCount, setScryCount] = useState(1);

  const clampScry = (value: number) =>
    Math.max(1, Math.min(Math.max(1, localPlayer.libraryCount), Math.floor(value) || 1));

  const triggerScry = (count: number) => {
    if (localPlayer.libraryCount <= 0) return;
    const safe = clampScry(count);
    onAction({ type: 'start_scry', count: safe });
    setScryCount(safe);
    setScryOpen(false);
  };

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, []);

  const handleCardPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    cid: string,
    def: CardDefinition,
    inst: CardInstance,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest('button')) return;

    dragCleanupRef.current?.();
    dragCleanupRef.current = null;

    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    let started = false;
    let finished = false;

    const cleanup = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('keydown', onKeyDown);
      if (dragCleanupRef.current === cleanup) {
        dragCleanupRef.current = null;
      }
    };

    const finish = (x: number, y: number, cancelled: boolean) => {
      if (finished) return;
      finished = true;
      cleanup();
      if (started) {
        suppressClickUntilRef.current = Date.now() + 300;
        callbacksRef.current.onHandDragEnd(x, y, cancelled);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId || finished) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      if (!started) {
        if (Math.abs(dx) > 10 && Math.abs(dx) >= Math.abs(dy)) {
          // Horizontal gesture: yield immediately to native touch scroll
          finished = true;
          cleanup();
          return;
        }
        if (dy < -14 && Math.abs(dy) > Math.abs(dx)) {
          started = true;
          suppressClickUntilRef.current = Date.now() + 300;
          callbacksRef.current.onHoverCard(null);
          callbacksRef.current.onHandDragStart({
            cardInstanceId: cid,
            def,
            inst,
            x: ev.clientX,
            y: ev.clientY,
          });
          if (ev.cancelable) ev.preventDefault();
        }
        return;
      }

      if (ev.cancelable) ev.preventDefault();
      callbacksRef.current.onHandDragMove(ev.clientX, ev.clientY);
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      finish(ev.clientX, ev.clientY, false);
    };

    const onPointerCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      finish(ev.clientX, ev.clientY, true);
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && started) {
        ev.preventDefault();
        finish(startX, startY, true);
      }
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('keydown', onKeyDown);
  };
  const selectedInst = selectedCardId ? state.cards[selectedCardId] : undefined;
  const selectedDef = selectedInst ? state.definitions[selectedInst.definitionId] : undefined;
  const isMySelectedCard = Boolean(selectedInst && selectedInst.ownerId === localPlayer.playerId);

  const engineView = state as unknown as EdhGameState;
  const totalAvailableMana = getTotalAvailableMana(engineView, localPlayer.playerId);
  const poolTotal = getManaPoolTotal(localPlayer.manaPool);
  const poolEntries = (Object.entries(localPlayer.manaPool) as Array<[ManaSymbol, number]>).filter(
    ([, count]) => count > 0,
  );

  const selectedCastTax =
    selectedInst && selectedInst.zone === 'commandZone'
      ? getCommanderTaxExtraCost(localPlayer as unknown as PlayerState, selectedInst.instanceId)
      : 0;
  const selectedAutoTapPlan =
    selectedInst &&
    selectedDef &&
    isMySelectedCard &&
    !selectedDef.isLand &&
    (selectedInst.zone === 'hand' || selectedInst.zone === 'commandZone')
      ? computeAutoTapPlan(engineView, localPlayer.playerId, selectedDef.manaCost, selectedCastTax)
      : null;

  const selectedManaSource =
    selectedInst && selectedDef && isMySelectedCard && selectedInst.zone === 'battlefield'
      ? getManaSourceProfile(selectedInst, selectedDef)
      : null;

  const selectedHasTarget = Boolean(selectedDef && getSpellTargetRequirement(selectedDef));

  return (
    <div className="border-t border-slate-800/90 bg-slate-950/92 px-3 pt-2 pb-3 backdrop-blur">
      {/* Contextual action bar when a card is selected */}
      {selectedInst && selectedDef && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-slate-900/95 px-3 py-1.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-amber-300">{selectedDef.name}</span>
            <ManaCostBadges manaCost={selectedDef.manaCost} size="xs" />
            <span className="text-[10px] text-slate-400">({selectedInst.zone})</span>
            {selectedCastTax > 0 && (
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                Taxa +{selectedCastTax}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onInspectCard(selectedDef, selectedInst)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
            >
              <Search className="h-3 w-3" /> Zoom
            </button>

            {isMySelectedCard && (selectedInst.zone === 'hand' || selectedInst.zone === 'commandZone') && (
              <>
                {selectedDef.isLand ? (
                  <button
                    type="button"
                    onClick={() => onRequestPlayCard(selectedInst.instanceId, { autoPay: true })}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    <Play className="h-3 w-3" /> Baixar Terreno
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onRequestPlayCard(selectedInst.instanceId, { autoPay: true })}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        selectedAutoTapPlan?.canPay
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                          : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                      }`}
                    >
                      <Play className="h-3 w-3" />{' '}
                      {selectedHasTarget ? 'Conjurar • Alvo' : 'Conjurar'} ({selectedAutoTapPlan?.totalCost ?? 0})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onRequestPlayCard(selectedInst.instanceId, {
                          autoPay: false,
                          manualOverride: true,
                        })
                      }
                      className="rounded-lg border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                      title="Conjura sem bloquear por mana (modo manual)"
                    >
                      Resolver manualmente
                    </button>
                  </>
                )}
              </>
            )}

            {selectedInst.zone === 'battlefield' &&
              selectedInst.controllerId === localPlayer.playerId &&
              (selectedDef.activatedAbilities ?? []).map((ability, abilityIndex) => {
                const { blocker } = getAbilityUiState(
                  state,
                  localPlayer.playerId,
                  selectedInst.instanceId,
                  abilityIndex,
                );
                const costLabel = formatAbilityCost(ability);
                const description = ability.description ?? 'Habilidade ativada';
                return (
                  <span
                    key={ability.id}
                    className="inline-flex flex-wrap items-center gap-1.5"
                  >
                    <button
                      type="button"
                      disabled={blocker !== null}
                      onClick={() =>
                        onRequestActivateAbility(selectedInst.instanceId, abilityIndex)
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-violet-500 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                      title={
                        blocker ?? `${costLabel}: ${description}`
                      }
                    >
                      <Zap className="h-3 w-3" /> Ativar habilidade ({costLabel})
                      {ability.target ? ' • Alvo' : ''}
                    </button>
                    <span className="max-w-56 text-[10px] leading-snug text-slate-300">
                      {description}
                      {blocker && (
                        <span className="block font-semibold text-rose-300">{blocker}</span>
                      )}
                    </span>
                  </span>
                );
              })}

            {isMySelectedCard && selectedInst.zone === 'battlefield' && (
              <>
                {selectedManaSource && (
                  <button
                    type="button"
                    onClick={() =>
                      onAction({
                        type: 'tap_for_mana',
                        cardInstanceId: selectedInst.instanceId,
                        color: selectedManaSource.produces[0],
                      })
                    }
                    className="rounded-lg bg-amber-500/25 px-2 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/35"
                  >
                    + Mana ({selectedManaSource.amount})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onAction({ type: 'tap_card', cardInstanceId: selectedInst.instanceId })}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-500/20 px-2 py-1 text-[11px] text-sky-200 hover:bg-sky-500/30"
                >
                  <RotateCw className="h-3 w-3" /> {selectedInst.tapped ? 'Desvirar' : 'Virar'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAction({
                      type: 'modify_counter',
                      cardInstanceId: selectedInst.instanceId,
                      counter: '+1/+1',
                      delta: 1,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/30"
                >
                  <Plus className="h-3 w-3" /> +1/+1
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAction({
                      type: 'modify_counter',
                      cardInstanceId: selectedInst.instanceId,
                      counter: '+1/+1',
                      delta: -1,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
                >
                  <Minus className="h-3 w-3" /> +1/+1
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onStartAttach(attachingSourceId === selectedInst.instanceId ? null : selectedInst.instanceId)
                  }
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] ${
                    attachingSourceId === selectedInst.instanceId
                      ? 'bg-sky-500 text-white'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <Link2 className="h-3 w-3" /> {attachingSourceId === selectedInst.instanceId ? 'Clique no alvo' : 'Anexar'}
                </button>
              </>
            )}

            {isMySelectedCard && selectedDef.faces.length > 1 && (
              <button
                type="button"
                onClick={() => onAction({ type: 'flip_card', cardInstanceId: selectedInst.instanceId })}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2 py-1 text-[11px] text-amber-200 hover:bg-amber-500/30"
              >
                <RotateCw className="h-3 w-3" /> Face
              </button>
            )}

            {isMySelectedCard && selectedInst.zone === 'hand' && (
              <button
                type="button"
                onClick={() => onAction({ type: 'reveal_card', cardInstanceId: selectedInst.instanceId })}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
              >
                <Eye className="h-3 w-3" /> Revelar
              </button>
            )}

            {isMySelectedCard && selectedInst.zone !== 'graveyard' && (
              <button
                type="button"
                onClick={() => {
                  onAction({ type: 'move_card', cardInstanceId: selectedInst.instanceId, toZone: 'graveyard' });
                  onSelectCard(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2 py-1 text-[11px] text-rose-200 hover:bg-rose-500/30"
              >
                <Trash2 className="h-3 w-3" /> Cemitério
              </button>
            )}

            {isMySelectedCard && selectedInst.zone !== 'exile' && (
              <button
                type="button"
                onClick={() => {
                  onAction({ type: 'move_card', cardInstanceId: selectedInst.instanceId, toZone: 'exile' });
                  onSelectCard(null);
                }}
                className="rounded-lg bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
              >
                Exilar
              </button>
            )}

            {isMySelectedCard && selectedInst.isCommander && selectedInst.zone !== 'commandZone' && (
              <button
                type="button"
                onClick={() => {
                  onAction({ type: 'move_card', cardInstanceId: selectedInst.instanceId, toZone: 'commandZone' });
                  onSelectCard(null);
                }}
                className="rounded-lg bg-amber-500/20 px-2 py-1 text-[11px] text-amber-200 hover:bg-amber-500/30"
              >
                Zona Cmd
              </button>
            )}

            {isMySelectedCard && selectedInst.zone !== 'library' && (
              <button
                type="button"
                onClick={() => {
                  onAction({
                    type: 'move_card',
                    cardInstanceId: selectedInst.instanceId,
                    toZone: 'library',
                    position: 'top',
                  });
                  onSelectCard(null);
                }}
                className="rounded-lg bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
              >
                Topo
              </button>
            )}
          </div>
        </div>
      )}

      {/* Player Quick Controls + Mana Pool */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onAction({ type: 'draw_card', count: 1 })}
            className="rounded-lg bg-sky-500/20 px-2.5 py-1 font-semibold text-sky-200 ring-1 ring-sky-400/30 hover:bg-sky-500/30"
          >
            + Comprar
          </button>
        <button
          type="button"
          onClick={() => onAction({ type: 'untap_all' })}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-slate-200 hover:bg-slate-700"
        >
          <RotateCcw className="h-3 w-3" /> Desvirar Tudo
        </button>
        <button
          type="button"
          onClick={() => onAction({ type: 'shuffle_library' })}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-slate-200 hover:bg-slate-700"
        >
          <Shuffle className="h-3 w-3" /> Embaralhar
        </button>
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            disabled={localPlayer.libraryCount <= 0}
            onClick={() => setScryOpen((v) => !v)}
            className={`rounded-lg px-2.5 py-1 transition disabled:opacity-40 ${
              scryOpen
                ? 'bg-amber-500 font-bold text-slate-950'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
            title="Escolher quantidade de cartas do topo para Vidência"
          >
            Vidência
          </button>
          {scryOpen && localPlayer.libraryCount > 0 && (
            <div className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-slate-950 px-1.5 py-0.5">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={n > localPlayer.libraryCount}
                  onClick={() => triggerScry(n)}
                  className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200 hover:bg-amber-500 hover:text-slate-950 disabled:opacity-35"
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setScryCount((c) => clampScry(c - 1))}
                className="inline-flex h-5 w-5 items-center justify-center rounded bg-slate-800 text-slate-200 hover:bg-slate-700"
                aria-label="Diminuir vidência"
              >
                <Minus className="h-2.5 w-2.5" />
              </button>
              <input
                type="number"
                min={1}
                max={localPlayer.libraryCount}
                value={clampScry(scryCount)}
                onChange={(e) => setScryCount(clampScry(Number(e.target.value)))}
                className="h-5 w-10 rounded border border-slate-700 bg-slate-900 text-center font-mono text-[10px] text-white focus:border-amber-400 focus:outline-none"
                aria-label="Quantidade de cartas para vidência"
              />
              <button
                type="button"
                onClick={() => setScryCount((c) => clampScry(c + 1))}
                className="inline-flex h-5 w-5 items-center justify-center rounded bg-slate-800 text-slate-200 hover:bg-slate-700"
                aria-label="Aumentar vidência"
              >
                <Plus className="h-2.5 w-2.5" />
              </button>
              <button
                type="button"
                onClick={() => triggerScry(scryCount)}
                className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-slate-950 hover:bg-amber-400"
              >
                Ver {clampScry(scryCount)}
              </button>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => onAction({ type: 'start_tutor' })}
          className="rounded-lg bg-slate-800 px-2.5 py-1 text-slate-200 hover:bg-slate-700"
        >
          Tutor
        </button>
        <button
          type="button"
          onClick={onOpenTokenModal}
          className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-200 ring-1 ring-amber-400/30 hover:bg-amber-500/25"
        >
          <Sparkles className="h-3 w-3" /> Token
        </button>
        <button
          type="button"
          onClick={() => onAction({ type: 'mulligan' })}
          className="rounded-lg bg-slate-800 px-2.5 py-1 text-slate-300 hover:bg-slate-700"
        >
          Mulligan
        </button>
        <button
          type="button"
          onClick={() => onAction({ type: 'reveal_hand' })}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-slate-300 hover:bg-slate-700"
        >
          <Eye className="h-3 w-3" /> Revelar Mão
        </button>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1 text-[10px]">
          <span className="text-slate-400">
            Mana disp.: <strong className="font-mono text-amber-300">{totalAvailableMana}</strong>
          </span>
          {poolTotal > 0 && (
            <span className="inline-flex items-center gap-1 border-l border-slate-700 pl-2">
              {poolEntries.map(([sym, count]) => (
                <span key={sym} className="font-mono font-bold text-white">
                  {count}
                  {sym}
                </span>
              ))}
            </span>
          )}
          <span className="border-l border-slate-700 pl-2 text-slate-400">
            Terrenos:{' '}
            <strong className="font-mono text-slate-200">
              {localPlayer.landPlaysThisTurn}/{1 + localPlayer.extraLandPlaysThisTurn}
            </strong>
          </span>
        </div>
      </div>

      {/* Hand Fan (adaptive overlap without clipping selection glow) */}
      <div
        className="mesa-hand flex items-end overflow-x-auto px-2 pt-3 pb-2"
        style={{ touchAction: 'pan-x' }}
      >
        {localPlayer.zones.hand.length === 0 ? (
          <p className="w-full py-6 text-center text-xs text-slate-500">Sua mão está vazia.</p>
        ) : (
          <div className="flex items-end">
            {localPlayer.zones.hand.map((cid, idx) => {
              const inst = state.cards[cid];
              const def = inst ? state.definitions[inst.definitionId] : undefined;
              if (!inst || !def) return null;
              const overlap = localPlayer.zones.hand.length > 7 ? '-ml-7 sm:-ml-5' : '-ml-3 sm:ml-1.5';
              const isSelected = selectedCardId === cid;
              const isDraggingThis = draggingCardId === cid;

              return (
                <div
                  key={cid}
                  onPointerDown={(e) => handleCardPointerDown(e, cid, def, inst)}
                  style={
                    {
                      '--fan-rot': `${(idx - (localPlayer.zones.hand.length - 1) / 2) * 2.2}deg`,
                      '--fan-y': `${Math.abs(idx - (localPlayer.zones.hand.length - 1) / 2) * 2.5}px`,
                    } as React.CSSProperties
                  }
                  className={`fan-card ${idx === 0 ? '' : overlap} ${
                    isDraggingThis
                      ? 'opacity-35'
                      : isSelected
                        ? '-translate-y-2.5 z-30'
                        : 'hover:-translate-y-1.5 hover:z-20'
                  }`}
                >
                  <CardVisual
                    definition={def}
                    instance={inst}
                    size="md"
                    selected={isSelected}
                    onClick={() => {
                      if (Date.now() < suppressClickUntilRef.current) return;
                      onSelectCard(isSelected ? null : cid);
                    }}
                    onDoubleClick={() => {
                      if (Date.now() < suppressClickUntilRef.current) return;
                      suppressClickUntilRef.current = Date.now() + 300;
                      onRequestPlayCard(cid, { autoPay: true });
                    }}
                    onInspect={() => onInspectCard(def, inst)}
                    onMouseEnter={(e) => {
                      if (draggingCardId) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      onHoverCard({ def, inst, anchorX: rect.left + rect.width / 2 });
                    }}
                    onMouseLeave={() => onHoverCard(null)}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
