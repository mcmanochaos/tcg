import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ChevronRight,
  Droplets,
  Layers,
  MapPin,
  MessageSquare,
  MoreVertical,
  Music,
  Pause,
  Play,
  RotateCcw,
  Search,
  Shield,
  SkipForward,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { ChatDrawer } from '../edh/ChatDrawer.tsx';
import { soundEngine } from '../../lib/sound.ts';
import { getLorcanaCardImageUrl } from '../../../shared/games/lorcana/cardCatalog.ts';
import {
  describeStructuredEffect,
  getActivatableEffects,
  getCardStructuredEffects,
  getEffectTargetKind,
} from '../../../shared/games/lorcana/effects.ts';
import { GameTutorialButton } from '../../components/GameTutorial.tsx';
import {
  LORCANA_WIN_LORE,
  canActivateAbility,
  canCharacterChallenge,
  canCharacterQuest,
  canSingTogether,
  getEligibleSingTogetherSingers,
  getEligibleSingers,
  getLegalChallengeTargets,
  getLegalEffectTargets,
  getLorcanaPlayCost,
  getQuestLore,
  getRecklessMandatoryChallengers,
  getShiftCost,
  getSingTogetherValue,
  getSingerValue,
  getSupportTargets,
  getValidLocationsForCharacter,
  getValidShiftTargets,
  hasEffectiveSupport,
  isLookTopKeepable,
  lorcanaEffectConditionMet,
} from '../../../shared/games/lorcana/rules.ts';
import {
  LORCANA_INK_LABELS,
  LORCANA_KEYWORD_LABELS,
  LORCANA_PHASE_LABELS,
  LORCANA_PHASE_ORDER,
  type LorcanaAction,
  type LorcanaCardDefinition,
  type LorcanaCardInstance,
  type LorcanaEffectAction,
  type LorcanaEffectTargetKind,
  type LorcanaGameState,
  type LorcanaInk,
  type SanitizedLorcanaPlayerState,
  type SanitizedLorcanaState,
} from '../../../shared/games/lorcana/types.ts';
import type { ChatMessage, ReactionEvent } from '../../../shared/platform/types.ts';

interface LorcanaTableProps {
  roomId: string;
  state: SanitizedLorcanaState;
  playerId: string;
  chat: ChatMessage[];
  lastReaction: ReactionEvent | null;
  toastText: string | null;
  botDelayMs?: number;
  botsPaused?: boolean;
  hasBots?: boolean;
  isHost?: boolean;
  onSetBotDelay?: (ms: number) => void;
  onToggleBotsPause?: (paused?: boolean) => void;
  onAction: (action: LorcanaAction) => void;
  onSendChat: (text: string) => void;
  onSendReaction: (emoji: string) => void;
  onLeave: () => void;
  /** Local vs-bot rematch with the same decks; absent in online rooms. */
  onRematch?: () => void;
}

const INK_FRAME: Record<LorcanaInk, string> = {
  Amber: 'from-amber-600/40 via-slate-900 to-yellow-950/80 border-amber-400/50',
  Amethyst: 'from-purple-600/40 via-slate-900 to-indigo-950/80 border-purple-400/50',
  Emerald: 'from-emerald-600/40 via-slate-900 to-teal-950/80 border-emerald-400/50',
  Ruby: 'from-rose-600/40 via-slate-900 to-red-950/80 border-rose-400/50',
  Sapphire: 'from-sky-600/40 via-slate-900 to-blue-950/80 border-sky-400/50',
  Steel: 'from-slate-500/40 via-slate-900 to-slate-950 border-slate-400/50',
};

const INK_BADGE: Record<LorcanaInk, string> = {
  Amber: 'bg-amber-500/20 text-amber-200 ring-amber-400/40',
  Amethyst: 'bg-purple-500/20 text-purple-200 ring-purple-400/40',
  Emerald: 'bg-emerald-500/20 text-emerald-200 ring-emerald-400/40',
  Ruby: 'bg-rose-500/20 text-rose-200 ring-rose-400/40',
  Sapphire: 'bg-sky-500/20 text-sky-200 ring-sky-400/40',
  Steel: 'bg-slate-500/25 text-slate-200 ring-slate-400/40',
};

function LorcanaCardTile({
  def,
  inst,
  locationName,
  size = 'sm',
  selected = false,
  targetable = false,
  mulliganMarked = false,
  onClick,
  onInspect,
  onMouseEnter,
  onMouseLeave,
}: {
  def: LorcanaCardDefinition;
  inst?: LorcanaCardInstance;
  locationName?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  targetable?: boolean;
  mulliganMarked?: boolean;
  onClick?: () => void;
  onInspect?: () => void;
  onMouseEnter?: (e: React.MouseEvent<HTMLDivElement>) => void;
  onMouseLeave?: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const preferredSize = size === 'lg' ? 'large' : size === 'md' ? 'normal' : 'small';
  const imgSrc = getLorcanaCardImageUrl(def, preferredSize);
  useEffect(() => {
    setImgFailed(false);
  }, [imgSrc]);
  const showImg = Boolean(imgSrc) && !imgFailed;
  const exerted = Boolean(inst?.exerted);
  const drying = Boolean(inst?.drying);
  const dmg = inst?.damageMarked ?? 0;
  const tempBonus = inst?.tempStrengthBonus ?? 0;
  const stackedCount = inst?.stackedUnderIds?.length ?? 0;

  const sizeClass =
    size === 'xs'
      ? 'w-[70px] h-[98px] text-[8px]'
      : size === 'sm'
        ? 'w-[92px] h-[128px] text-[9px]'
        : size === 'md'
          ? 'w-[116px] h-[162px] text-[10px]'
          : 'w-[250px] h-[348px] text-xs';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={`group relative flex shrink-0 cursor-pointer select-none flex-col justify-between overflow-hidden rounded-xl border bg-gradient-to-b p-1.5 shadow-lg transition-transform duration-150 ${sizeClass} ${INK_FRAME[def.ink]} ${
        exerted ? 'mx-3 rotate-90 opacity-85' : ''
      } ${
        selected
          ? 'z-20 ring-2 ring-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.55)]'
          : targetable
            ? 'z-20 ring-2 ring-rose-400 shadow-[0_0_18px_rgba(244,63,94,0.6)]'
            : mulliganMarked
              ? 'ring-2 ring-sky-400 opacity-75'
              : 'hover:-translate-y-0.5'
      }`}
      title={def.fullName}
    >
      {showImg ? (
        <img
          src={imgSrc}
          alt={def.fullName}
          draggable={false}
          onError={() => setImgFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <>
          <div className="flex items-start justify-between gap-1">
            <span
              className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-extrabold shadow ${
                def.inkable
                  ? 'bg-slate-950 text-amber-300 ring-2 ring-amber-400/80'
                  : 'bg-slate-950/90 text-slate-200 ring-1 ring-slate-600'
              }`}
              title={def.inkable ? 'Inkable' : 'Não-inkable'}
            >
              {def.cost}
            </span>
            <span className={`rounded px-1 py-0.5 text-[7px] font-bold ring-1 ${INK_BADGE[def.ink]}`}>
              {LORCANA_INK_LABELS[def.ink].slice(0, 3)}
            </span>
          </div>

          <div className="my-auto text-left">
            <p className="line-clamp-2 font-extrabold leading-tight text-white">{def.name}</p>
            {def.version && (
              <p className="line-clamp-1 text-[0.78em] text-slate-300/85">{def.version}</p>
            )}
            <p className="mt-0.5 text-[0.7em] uppercase tracking-wide text-amber-200/80">
              {def.type}
            </p>
            {size !== 'xs' && def.keywords.length > 0 && (
              <p className="mt-0.5 line-clamp-1 text-[0.72em] font-semibold text-sky-200">
                {def.keywords
                  .map((k) => {
                    const v =
                      k === 'challenger' || k === 'resist' || k === 'singer' || k === 'shift'
                        ? def.keywordValues?.[k]
                        : undefined;
                    if (v === undefined) return LORCANA_KEYWORD_LABELS[k];
                    return k === 'singer' || k === 'shift'
                      ? `${LORCANA_KEYWORD_LABELS[k]} ${v}`
                      : `${LORCANA_KEYWORD_LABELS[k]} +${v}`;
                  })
                  .join(', ')}
              </p>
            )}
            {size === 'lg' && (
              <p className="mt-2 rounded-lg bg-slate-950/60 p-2 text-[11px] leading-snug text-slate-200">
                {def.text}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-1">
            {def.type === 'Character' ? (
              <span className="rounded bg-slate-950/90 px-1 py-0.5 font-mono text-[9px] font-bold text-slate-100 ring-1 ring-white/15">
                {(def.strength ?? 0) + tempBonus}/{def.willpower ?? 0}
              </span>
            ) : def.type === 'Location' ? (
              <span className="rounded bg-slate-950/90 px-1 py-0.5 font-mono text-[9px] font-bold text-sky-200 ring-1 ring-sky-400/30">
                🛡 {def.willpower ?? 0}
              </span>
            ) : (
              <span />
            )}

            {(def.lore ?? 0) > 0 && (
              <span
                className="rounded bg-amber-500/20 px-1 py-0.5 font-mono text-[9px] font-bold text-amber-300 ring-1 ring-amber-400/40"
                title={`${def.lore} Lore`}
              >
                {'◆'.repeat(Math.min(3, def.lore ?? 0))}
                {(def.lore ?? 0) > 3 ? `×${def.lore}` : ''}
              </span>
            )}
          </div>
        </>
      )}

      {/* Drying badge */}
      {drying && (
        <span className="absolute top-1 right-1 rounded bg-sky-500/90 px-1 py-0.5 text-[7px] font-bold uppercase text-white shadow">
          Secando
        </span>
      )}

      {/* Temporary Strength Boost badge */}
      {tempBonus > 0 && (
        <span className="absolute top-1 left-1 rounded bg-emerald-600/95 px-1 py-0.5 font-mono text-[8px] font-extrabold text-white shadow ring-1 ring-emerald-300">
          +{tempBonus}
        </span>
      )}

      {/* Shifted stack indicator */}
      {stackedCount > 0 && (
        <span
          className="absolute top-5 left-1 rounded bg-purple-600/90 px-1 py-0.5 font-mono text-[7px] font-bold text-white shadow"
          title={`${stackedCount} carta(s) embaixo (Shift)`}
        >
          ⬆+{stackedCount}
        </span>
      )}

      {/* Location indicator */}
      {locationName && size !== 'xs' && (
        <span
          className="absolute right-1 bottom-5 max-w-[90%] truncate rounded bg-sky-900/90 px-1 py-0.5 text-[7px] font-semibold text-sky-200 ring-1 ring-sky-400/40"
          title={`Em ${locationName}`}
        >
          📍 {locationName}
        </span>
      )}

      {/* Damage marked badge */}
      {dmg > 0 && (
        <span className="absolute bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-rose-600 px-1.5 py-0.5 font-mono text-[8px] font-extrabold text-white shadow ring-1 ring-rose-300">
          -{dmg} ({dmg}/{def.willpower ?? '?'})
        </span>
      )}

      {onInspect && size !== 'lg' && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onInspect();
          }}
          className="absolute right-0.5 bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-950/85 text-slate-200 opacity-0 ring-1 ring-slate-600 transition hover:bg-amber-500 hover:text-slate-950 group-hover:opacity-100"
          aria-label={`Inspecionar ${def.fullName}`}
        >
          <Search className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

export function LorcanaTable({
  roomId,
  state,
  playerId,
  chat,
  lastReaction,
  toastText,
  botDelayMs = 1000,
  botsPaused = false,
  hasBots = false,
  isHost = false,
  onSetBotDelay,
  onToggleBotsPause,
  onAction,
  onSendChat,
  onSendReaction,
  onLeave,
  onRematch,
}: LorcanaTableProps) {
  type PendingMode =
    | null
    | { kind: 'challenge'; attackerId: string }
    | { kind: 'sing'; songCardId: string }
    | { kind: 'sing_together'; songCardId: string; singerIds: string[] }
    | { kind: 'discard_cost'; cardId: string; effectIndex: number }
    | { kind: 'shift'; shiftCardId: string }
    | { kind: 'move'; charCardId: string }
    | { kind: 'support'; questerId: string }
    | {
        kind: 'effect_target';
        targetKind: LorcanaEffectTargetKind;
        action?: LorcanaEffectAction;
        label: string;
        onConfirm: (targetId?: string) => void;
      };

  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [pendingMode, setPendingMode] = useState<PendingMode>(null);
  const [lookTopChosenId, setLookTopChosenId] = useState<string | null>(null);
  const [choiceSelected, setChoiceSelected] = useState<Set<string>>(new Set());
  const [mulliganSelected, setMulliganSelected] = useState<Set<string>>(new Set());
  const [zoomCard, setZoomCard] = useState<{ def: LorcanaCardDefinition; inst?: LorcanaCardInstance } | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ def: LorcanaCardDefinition; inst?: LorcanaCardInstance } | null>(null);
  const [discardOwnerId, setDiscardOwnerId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [activeMobileOppId, setActiveMobileOppId] = useState<string | null>(null);
  const [loreDeltas, setLoreDeltas] = useState<Record<string, number>>({});
  const menuRef = useRef<HTMLDivElement | null>(null);
  const prevLoreRef = useRef<Record<string, number>>({});
  const loreTimerRef = useRef<Record<string, number>>({});

  // Track Lore increases to show brief +X Lore feedback badges
  useEffect(() => {
    const prev = prevLoreRef.current;
    const additions: Record<string, number> = {};
    for (const [pid, p] of Object.entries(state.players)) {
      const before = prev[pid];
      if (typeof before === 'number' && p.lore > before) {
        additions[pid] = p.lore - before;
      }
      prev[pid] = p.lore;
    }
    const ids = Object.keys(additions);
    if (ids.length === 0) return;

    setLoreDeltas((cur) => ({ ...cur, ...additions }));
    for (const pid of ids) {
      const existingTimer = loreTimerRef.current[pid];
      if (existingTimer !== undefined) window.clearTimeout(existingTimer);
      loreTimerRef.current[pid] = window.setTimeout(() => {
        setLoreDeltas((cur) => {
          const next = { ...cur };
          delete next[pid];
          return next;
        });
        delete loreTimerRef.current[pid];
      }, 1800);
    }
  }, [state.players]);

  useEffect(() => {
    return () => {
      for (const timer of Object.values(loreTimerRef.current)) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  // Close options menu on outside click, and close menu/modals/targeting on Escape
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (menuOpen && menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (menuOpen) setMenuOpen(false);
      else if (zoomCard) setZoomCard(null);
      else if (discardOwnerId) setDiscardOwnerId(null);
      else if (pendingMode) setPendingMode(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen, zoomCard, discardOwnerId, pendingMode]);

  const [ephemeralToast, setEphemeralToast] = useState<string | null>(null);
  const lastToastIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (state.lastToast && state.lastToast.id !== lastToastIdRef.current) {
      lastToastIdRef.current = state.lastToast.id;
      setEphemeralToast(state.lastToast.text);
      const t = window.setTimeout(() => setEphemeralToast(null), 2800);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [state.lastToast]);

  useEffect(() => {
    if (state.pendingLookTop && state.pendingLookTop.playerId === playerId) {
      const { cardIds } = state.pendingLookTop;
      const firstEligible = cardIds.find((cid) => {
        const inst = state.cards[cid];
        const def = inst ? state.definitions[inst.definitionId] : undefined;
        return def && isLookTopKeepable(def, state.pendingLookTop!);
      });
      setLookTopChosenId(firstEligible ?? null);
    } else {
      setLookTopChosenId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.pendingLookTop, playerId]);

  const localPlayer = state.players[playerId];
  const isMyTurn = state.activePlayerId === playerId;
  const mulliganPending = Boolean(localPlayer && !localPlayer.mulliganDone);
  const canActMain =
    isMyTurn &&
    state.phase === 'main' &&
    !state.winnerId &&
    !state.pendingLookTop &&
    !state.pendingChoice &&
    !mulliganPending;

  useEffect(() => {
    if (selectedCardId && !state.cards[selectedCardId]) setSelectedCardId(null);
  }, [selectedCardId, state.cards]);

  useEffect(() => {
    if (!canActMain) setPendingMode(null);
  }, [canActMain]);

  useEffect(() => {
    setChoiceSelected(new Set());
  }, [state.pendingChoice]);

  const engineView = state as unknown as LorcanaGameState;

  const activeTargets = useMemo(() => {
    if (!pendingMode) return new Set<string>();
    if (pendingMode.kind === 'challenge') {
      const att = state.cards[pendingMode.attackerId];
      return att ? new Set(getLegalChallengeTargets(engineView, playerId, att)) : new Set<string>();
    }
    if (pendingMode.kind === 'sing') {
      const song = state.cards[pendingMode.songCardId];
      const sDef = song ? state.definitions[song.definitionId] : undefined;
      return sDef ? new Set(getEligibleSingers(engineView, playerId, sDef)) : new Set<string>();
    }
    if (pendingMode.kind === 'shift') {
      const shift = state.cards[pendingMode.shiftCardId];
      const sDef = shift ? state.definitions[shift.definitionId] : undefined;
      return sDef ? new Set(getValidShiftTargets(engineView, playerId, sDef)) : new Set<string>();
    }
    if (pendingMode.kind === 'move') {
      const ch = state.cards[pendingMode.charCardId];
      return ch ? new Set(getValidLocationsForCharacter(engineView, playerId, ch)) : new Set<string>();
    }
    if (pendingMode.kind === 'support') {
      const q = state.cards[pendingMode.questerId];
      return q ? new Set(getSupportTargets(engineView, playerId, q)) : new Set<string>();
    }
    if (pendingMode.kind === 'effect_target') {
      return new Set(
        getLegalEffectTargets(engineView, playerId, pendingMode.targetKind, pendingMode.action),
      );
    }
    if (pendingMode.kind === 'sing_together') {
      const song = state.cards[pendingMode.songCardId];
      const sDef = song ? state.definitions[song.definitionId] : undefined;
      return sDef
        ? new Set(getEligibleSingTogetherSingers(engineView, playerId, sDef))
        : new Set<string>();
    }
    if (pendingMode.kind === 'discard_cost') {
      return new Set(state.players[playerId]?.zones.hand ?? []);
    }
    return new Set<string>();
  }, [pendingMode, state.cards, state.definitions, engineView, playerId]);

  const recklessMandatory = useMemo(() => {
    if (!canActMain || state.mode === 'goldfish') return [];
    return getRecklessMandatoryChallengers(engineView, playerId);
  }, [canActMain, state.mode, engineView, playerId]);

  const orderedPlayers = useMemo(() => {
    const opponents = state.turnOrder.filter((pid) => pid !== playerId);
    return [...opponents, playerId];
  }, [state.turnOrder, playerId]);

  const selectedInst = selectedCardId ? state.cards[selectedCardId] : undefined;
  const selectedDef = selectedInst ? state.definitions[selectedInst.definitionId] : undefined;

  const dispatch = (action: LorcanaAction) => {
    if (action.type === 'quest') soundEngine.play('play');
    else if (action.type === 'challenge') soundEngine.play('combat');
    else if (action.type === 'ink_card') soundEngine.play('tap');
    else if (action.type === 'play_card' || action.type === 'shift_card') soundEngine.play('play');
    else if (action.type === 'pass_turn') soundEngine.play('turn');
    onAction(action);
  };

  const runWithOptionalEffectTarget = (
    def: LorcanaCardDefinition,
    trigger: 'on_play' | 'on_quest' | 'activate_exert' | 'activate',
    execute: (targetId?: string) => void,
    effectIndex?: number,
    sourceCardId?: string,
  ) => {
    const effects =
      trigger === 'activate' || trigger === 'activate_exert'
        ? getActivatableEffects(def)
        : getCardStructuredEffects(def, trigger);
    const list = effectIndex !== undefined ? (effects[effectIndex] ? [effects[effectIndex]] : []) : effects;
    const targeted = list.find(
      (e) =>
        getEffectTargetKind(e.action) !== 'none' &&
        (!sourceCardId || lorcanaEffectConditionMet(engineView, playerId, sourceCardId, e)),
    );
    if (targeted) {
      const targetKind = getEffectTargetKind(targeted.action);
      const legal = getLegalEffectTargets(engineView, playerId, targetKind, targeted.action);
      if (legal.length > 0) {
        setPendingMode({
          kind: 'effect_target',
          targetKind,
          action: targeted.action,
          label: `${def.fullName}: escolha o alvo (${describeStructuredEffect(targeted)})`,
          onConfirm: (targetId) => {
            execute(targetId);
            setPendingMode(null);
            setSelectedCardId(null);
          },
        });
        return;
      }
    }
    execute(undefined);
    setPendingMode(null);
    setSelectedCardId(null);
  };

  const handleCardClick = (cardId: string) => {
    const card = state.cards[cardId];
    const def = card ? state.definitions[card.definitionId] : undefined;
    if (!card || !def) return;

    // Optional Turn-1 selective mulligan selection in hand
    if (!localPlayer?.mulliganDone && state.turnNumber <= 2 && card.ownerId === playerId && card.zone === 'hand' && !pendingMode) {
      setSelectedCardId(cardId);
      return;
    }

    if (pendingMode) {
      if (activeTargets.has(cardId)) {
        if (pendingMode.kind === 'challenge') {
          dispatch({ type: 'challenge', attackerId: pendingMode.attackerId, targetId: cardId });
          setPendingMode(null);
          setSelectedCardId(null);
          return;
        }
        if (pendingMode.kind === 'sing') {
          const songCard = state.cards[pendingMode.songCardId];
          const songDef = songCard ? state.definitions[songCard.definitionId] : undefined;
          if (songCard && songDef) {
            runWithOptionalEffectTarget(
              songDef,
              'on_play',
              (targetId) => {
                dispatch({
                  type: 'play_card',
                  cardInstanceId: songCard.instanceId,
                  singerInstanceId: cardId,
                  targetInstanceId: targetId,
                });
              },
              undefined,
              songCard.instanceId,
            );
          } else {
            setPendingMode(null);
          }
          return;
        }
        if (pendingMode.kind === 'shift') {
          const shiftCard = state.cards[pendingMode.shiftCardId];
          const shiftDef = shiftCard ? state.definitions[shiftCard.definitionId] : undefined;
          if (shiftCard && shiftDef) {
            runWithOptionalEffectTarget(
              shiftDef,
              'on_play',
              (targetId) => {
                dispatch({
                  type: 'shift_card',
                  cardInstanceId: shiftCard.instanceId,
                  shiftTargetId: cardId,
                  targetInstanceId: targetId,
                });
              },
              undefined,
              shiftCard.instanceId,
            );
          } else {
            setPendingMode(null);
          }
          return;
        }
        if (pendingMode.kind === 'move') {
          dispatch({
            type: 'move_to_location',
            characterId: pendingMode.charCardId,
            locationId: cardId,
          });
          setPendingMode(null);
          setSelectedCardId(null);
          return;
        }
        if (pendingMode.kind === 'support') {
          dispatch({
            type: 'quest',
            cardInstanceId: pendingMode.questerId,
            supportTargetId: cardId,
          });
          setPendingMode(null);
          setSelectedCardId(null);
          return;
        }
        if (pendingMode.kind === 'effect_target') {
          pendingMode.onConfirm(cardId);
          return;
        }
        if (pendingMode.kind === 'sing_together') {
          const singerIds = pendingMode.singerIds.includes(cardId)
            ? pendingMode.singerIds.filter((id) => id !== cardId)
            : [...pendingMode.singerIds, cardId];
          setPendingMode({ ...pendingMode, singerIds });
          return;
        }
        if (pendingMode.kind === 'discard_cost') {
          const source = state.cards[pendingMode.cardId];
          const sourceDef = source ? state.definitions[source.definitionId] : undefined;
          if (source && sourceDef) {
            runWithOptionalEffectTarget(
              sourceDef,
              'activate',
              (targetId) => {
                dispatch({
                  type: 'activate_ability',
                  cardInstanceId: source.instanceId,
                  effectIndex: pendingMode.effectIndex,
                  targetInstanceId: targetId,
                  discardCardId: cardId,
                });
              },
              pendingMode.effectIndex,
              source.instanceId,
            );
          } else {
            setPendingMode(null);
          }
          return;
        }
      }
      setPendingMode(null);
      return;
    }

    setSelectedCardId((prev) => (prev === cardId ? null : cardId));
  };

  const toggleMulliganCard = (cid: string) => {
    setMulliganSelected((prev) => {
      const next = new Set(prev);
      if (next.has(cid)) next.delete(cid);
      else next.add(cid);
      return next;
    });
  };

  if (!localPlayer) {
    return (
      <div className="mesa-felt flex min-h-screen items-center justify-center text-slate-300">
        Carregando mesa Lorcana...
      </div>
    );
  }

  const renderPlayerBoard = (p: SanitizedLorcanaPlayerState, isLocal: boolean) => {
    const active = state.activePlayerId === p.playerId;
    const lorePct = Math.min(100, Math.round((p.lore / LORCANA_WIN_LORE) * 100));
    const nearVictory = p.lore >= 16 && !state.winnerId;
    const loreDelta = loreDeltas[p.playerId];

    // Group Locations together with Characters stationed at each Location
    const playCards = p.zones.play
      .map((cid) => {
        const inst = state.cards[cid];
        const def = inst ? state.definitions[inst.definitionId] : undefined;
        return inst && def ? { cid, inst, def } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const locations = playCards.filter((x) => x.def.type === 'Location');
    const locationIds = new Set(locations.map((x) => x.cid));
    const stationedByLoc = new Map<string, typeof playCards>();
    const looseCards: typeof playCards = [];

    for (const item of playCards) {
      if (item.def.type === 'Location') continue;
      if (item.inst.locationId && locationIds.has(item.inst.locationId)) {
        const list = stationedByLoc.get(item.inst.locationId) ?? [];
        list.push(item);
        stationedByLoc.set(item.inst.locationId, list);
      } else {
        looseCards.push(item);
      }
    }

    const renderBoardCard = (
      cid: string,
      inst: LorcanaCardInstance,
      def: LorcanaCardDefinition,
      locName?: string,
    ) => {
      const isSelectedSource =
        selectedCardId === cid ||
        (pendingMode?.kind === 'challenge' && pendingMode.attackerId === cid) ||
        (pendingMode?.kind === 'move' && pendingMode.charCardId === cid) ||
        (pendingMode?.kind === 'support' && pendingMode.questerId === cid);
      return (
        <LorcanaCardTile
          key={cid}
          def={def}
          inst={inst}
          locationName={locName}
          size="sm"
          selected={isSelectedSource}
          targetable={activeTargets.has(cid)}
          onClick={() => handleCardClick(cid)}
          onInspect={() => setZoomCard({ def, inst })}
          onMouseEnter={() => setHoverInfo({ def, inst })}
          onMouseLeave={() => setHoverInfo(null)}
        />
      );
    };

    return (
      <div
        key={p.playerId}
        className={`mesa-panel flex flex-col gap-2.5 rounded-2xl p-3 transition ${
          active ? 'ring-2 ring-purple-400/80' : ''
        } ${isLocal ? 'border-purple-500/35 bg-slate-900/90' : ''} ${
          p.eliminated ? 'opacity-50 grayscale' : ''
        }`}
      >
        {/* Board Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-bold text-slate-100">
                {p.name}{' '}
                {isLocal && <span className="text-[10px] font-normal text-purple-300">(Você)</span>}
              </span>
              {active && (
                <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-purple-200">
                  Vez
                </span>
              )}
              {nearVictory && (
                <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-amber-200 ring-1 ring-amber-400/50 motion-safe:animate-pulse">
                  Quase lá!
                </span>
              )}
            </div>
            <p className="truncate text-[10px] text-slate-400">
              {p.eliminated ? p.eliminationReason ?? 'Eliminado' : p.deckName}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {/* Lore progress with near-victory highlight & +X delta badge */}
            <div
              className={`relative flex min-w-[126px] flex-col gap-0.5 rounded-xl border px-2.5 py-1 transition ${
                nearVictory
                  ? 'border-amber-400 bg-amber-500/15 shadow-[0_0_16px_rgba(245,158,11,0.35)]'
                  : 'border-amber-500/40 bg-slate-950/90'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-mono text-xs font-extrabold text-amber-300">
                <span>◆ Lore</span>
                <span>
                  {p.lore} / {LORCANA_WIN_LORE}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all ${
                    nearVictory
                      ? 'bg-gradient-to-r from-amber-400 to-yellow-200'
                      : 'bg-gradient-to-r from-amber-500 to-purple-400'
                  }`}
                  style={{ width: `${lorePct}%` }}
                />
              </div>
              {loreDelta !== undefined && loreDelta > 0 && (
                <span className="pointer-events-none absolute -top-2.5 -right-1.5 rounded-full bg-emerald-500 px-1.5 py-0.5 font-mono text-[9px] font-extrabold text-slate-950 shadow">
                  +{loreDelta} Lore
                </span>
              )}
            </div>

            {/* Compact stacked Inkwell pile */}
            <div
              className="relative flex items-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-950/40 px-2 py-1"
              title={`Inkwell: ${p.inkwellReady} pronta(s) de ${p.inkwellTotal} total`}
            >
              <div className="relative h-6 w-5 shrink-0" aria-hidden="true">
                {p.inkwellTotal > 1 && (
                  <span className="absolute inset-0 translate-x-0.5 -translate-y-0.5 rounded-[3px] border border-sky-400/30 bg-indigo-950" />
                )}
                <span className="absolute inset-0 flex items-center justify-center rounded-[3px] border border-sky-400/60 bg-gradient-to-br from-sky-900 to-indigo-950 shadow">
                  <Droplets className="h-3 w-3 text-sky-300" />
                </span>
              </div>
              <div className="flex flex-col leading-none">
                <span className="font-mono text-[11px] font-extrabold text-sky-200">
                  {p.inkwellReady}/{p.inkwellTotal}
                </span>
                <span className="text-[8px] font-semibold uppercase tracking-wide text-sky-400/80">
                  Inkwell
                </span>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/80 px-2 py-1 text-[10px] text-slate-300">
              <Layers className="h-3 w-3 text-slate-400" />
              {p.deckCount}
            </span>

            <span className="rounded-lg border border-slate-800 bg-slate-950/80 px-2 py-1 text-[10px] text-slate-300">
              Mão: <strong className="text-white">{p.handCount}</strong>
            </span>

            <button
              type="button"
              onClick={() => setDiscardOwnerId(p.playerId)}
              className="rounded-lg border border-slate-800 bg-slate-950/80 px-2 py-1 text-[10px] text-slate-300 hover:border-purple-400/50"
            >
              Discard: <strong className="text-white">{p.zones.discard.length}</strong>
            </button>
          </div>
        </div>

        {/* Play Zone: Locations grouped with stationed Characters + main play row */}
        <div className="min-h-[116px] space-y-2 rounded-xl border border-slate-800/70 bg-slate-950/45 p-2">
          {playCards.length === 0 ? (
            <p className="py-8 text-center text-[11px] text-slate-600">Nenhuma carta em jogo</p>
          ) : (
            <>
              {locations.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {locations.map(({ cid, inst, def }) => {
                    const stationed = stationedByLoc.get(cid) ?? [];
                    return (
                      <div
                        key={`loc-group-${cid}`}
                        className="flex flex-col gap-1.5 rounded-xl border border-sky-500/35 bg-sky-950/25 p-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 px-0.5 text-[9px] font-bold text-sky-200">
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin className="h-2.5 w-2.5 shrink-0 text-sky-300" />
                            {def.name}
                          </span>
                          <span className="shrink-0 font-mono text-amber-300">
                            +{def.lore ?? 0}/Set{stationed.length > 0 ? ` · ${stationed.length} aqui` : ''}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {renderBoardCard(cid, inst, def)}
                          {stationed.map((s) =>
                            renderBoardCard(s.cid, s.inst, s.def, def.name),
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {looseCards.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {looseCards.map(({ cid, inst, def }) => renderBoardCard(cid, inst, def))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  const canInkSelected = Boolean(
    canActMain &&
      selectedInst &&
      selectedDef &&
      selectedInst.ownerId === playerId &&
      selectedInst.zone === 'hand' &&
      !localPlayer.inkedThisTurn &&
      selectedDef.inkable,
  );
  const selectedPlayCost =
    selectedDef && selectedInst
      ? getLorcanaPlayCost(engineView, playerId, selectedDef).cost
      : (selectedDef?.cost ?? 0);
  const canPlaySelected = Boolean(
    canActMain &&
      selectedInst &&
      selectedDef &&
      selectedInst.ownerId === playerId &&
      selectedInst.zone === 'hand' &&
      localPlayer.inkwellReady >= selectedPlayCost,
  );
  const canQuestSelected = Boolean(
    canActMain &&
      selectedInst &&
      canCharacterQuest(state, playerId, selectedInst).ok,
  );
  const canChallengeSelected = Boolean(
    canActMain &&
      selectedInst &&
      canCharacterChallenge(state, playerId, selectedInst).ok,
  );
  const eligibleSingersForSelected = useMemo(() => {
    if (
      !canActMain ||
      !selectedInst ||
      !selectedDef ||
      selectedInst.ownerId !== playerId ||
      selectedInst.zone !== 'hand' ||
      selectedDef.type !== 'Song'
    ) {
      return [];
    }
    return getEligibleSingers(engineView, playerId, selectedDef);
  }, [canActMain, selectedInst, selectedDef, playerId, engineView]);
  const canSingTogetherSelected = Boolean(
    canActMain &&
      selectedInst &&
      selectedDef &&
      selectedInst.ownerId === playerId &&
      selectedInst.zone === 'hand' &&
      selectedDef.type === 'Song' &&
      getSingTogetherValue(selectedDef) !== null &&
      getEligibleSingTogetherSingers(engineView, playerId, selectedDef).reduce(
        (sum, cid) =>
          sum + getSingerValue(state.definitions[state.cards[cid]!.definitionId]!),
        0,
      ) >= (getSingTogetherValue(selectedDef) ?? selectedDef.cost),
  );
  const selectedShiftCost = selectedDef ? getShiftCost(selectedDef) : null;
  const validShiftTargets = useMemo(() => {
    if (
      !canActMain ||
      !selectedInst ||
      !selectedDef ||
      selectedInst.ownerId !== playerId ||
      selectedInst.zone !== 'hand' ||
      selectedShiftCost === null ||
      localPlayer.inkwellReady <
        getLorcanaPlayCost(engineView, playerId, selectedDef, selectedShiftCost, true).cost
    ) {
      return [];
    }
    return getValidShiftTargets(engineView, playerId, selectedDef);
  }, [canActMain, selectedInst, selectedDef, playerId, selectedShiftCost, localPlayer.inkwellReady, engineView]);
  const validLocationsForSelected = useMemo(() => {
    if (
      !canActMain ||
      !selectedInst ||
      !selectedDef ||
      selectedInst.ownerId !== playerId ||
      selectedInst.zone !== 'play' ||
      selectedDef.type !== 'Character'
    ) {
      return [];
    }
    return getValidLocationsForCharacter(engineView, playerId, selectedInst);
  }, [canActMain, selectedInst, selectedDef, playerId, engineView]);
  const supportTargetsForSelected = useMemo(() => {
    if (
      !canQuestSelected ||
      !selectedInst ||
      !selectedDef ||
      !hasEffectiveSupport(engineView, selectedInst)
    ) {
      return [];
    }
    return getSupportTargets(engineView, playerId, selectedInst);
  }, [canQuestSelected, selectedInst, selectedDef, playerId, engineView]);
  const selectedActivatableEffects = useMemo(() => {
    if (
      !canActMain ||
      !selectedInst ||
      !selectedDef ||
      selectedInst.ownerId !== playerId ||
      selectedInst.zone !== 'play'
    ) {
      return [];
    }
    return getActivatableEffects(selectedDef).map((effect, index) => ({
      effect,
      index,
      check: canActivateAbility(engineView, playerId, selectedInst, effect),
    }));
  }, [canActMain, selectedInst, selectedDef, playerId, engineView]);

  const discardPlayer = discardOwnerId ? state.players[discardOwnerId] : null;
  const opponents = orderedPlayers.filter((pid) => pid !== playerId);
  const hasMultipleOpponents = opponents.length >= 2;
  const selectedMobileOppId =
    activeMobileOppId && opponents.includes(activeMobileOppId)
      ? activeMobileOppId
      : opponents[0] ?? null;

  return (
    <div className="mesa-felt flex h-dvh flex-col overflow-hidden">
      {/* Slim 1-line header (non-sticky on desktop) */}
      <header className="relative z-30 flex shrink-0 items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-950/90 px-3 py-1.5 backdrop-blur">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onLeave}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-purple-400/50"
            title="Sair"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-purple-400/40 bg-purple-500/15 px-2 py-0.5 text-[11px] font-bold text-purple-200">
            <Sparkles className="h-3 w-3" /> Lorcana · T{state.turnNumber}
          </span>
          <span className="hidden truncate text-[11px] text-slate-400 sm:inline">
            {LORCANA_PHASE_LABELS[state.phase]} ·{' '}
            <strong className="text-slate-200">{state.players[state.activePlayerId]?.name}</strong>
          </span>
        </div>

        {/* Phase pills (desktop) */}
        <div className="hidden items-center gap-1 md:flex">
          {LORCANA_PHASE_ORDER.map((ph) => (
            <span
              key={ph}
              className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                state.phase === ph
                  ? 'bg-purple-500 text-white'
                  : 'bg-slate-900 text-slate-500'
              }`}
            >
              {LORCANA_PHASE_LABELS[ph]}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-1" ref={menuRef}>
          <GameTutorialButton game="lorcana" />
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:border-purple-400/50"
            title="Chat e Log"
          >
            <MessageSquare className="h-3.5 w-3.5 text-purple-300" />
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:border-purple-400/50"
            title="Opções"
            aria-expanded={menuOpen}
          >
            <MoreVertical className="h-3.5 w-3.5" />
          </button>

          {/* Options menu popover */}
          {menuOpen && (
            <div className="mesa-panel absolute top-11 right-3 z-40 w-56 space-y-2 rounded-xl p-3 text-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Sala {roomId}
              </p>
              <button
                type="button"
                onClick={() => {
                  setMuted(soundEngine.toggleMute());
                }}
                className="flex w-full items-center gap-2 rounded-lg bg-slate-900 px-2.5 py-1.5 text-slate-200 hover:bg-slate-800"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5 text-slate-500" /> : <Volume2 className="h-3.5 w-3.5 text-amber-300" />}
                {muted ? 'Ativar som' : 'Silenciar som'}
              </button>

              {hasBots && isHost && onToggleBotsPause && onSetBotDelay && (
                <div className="space-y-1.5 border-t border-slate-800 pt-2">
                  <button
                    type="button"
                    onClick={() => onToggleBotsPause()}
                    className="flex w-full items-center gap-2 rounded-lg bg-slate-900 px-2.5 py-1.5 text-slate-200 hover:bg-slate-800"
                  >
                    {botsPaused ? <Play className="h-3.5 w-3.5 text-emerald-400" /> : <Pause className="h-3.5 w-3.5 text-amber-400" />}
                    {botsPaused ? 'Retomar Bots' : 'Pausar Bots'}
                  </button>
                  <div className="flex gap-1">
                    {[800, 1500, 2500].map((ms) => (
                      <button
                        key={ms}
                        type="button"
                        onClick={() => onSetBotDelay(ms)}
                        className={`flex-1 rounded py-1 font-mono text-[10px] ${
                          botDelayMs === ms ? 'bg-purple-500 text-white' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {(ms / 1000).toFixed(1)}s
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  dispatch({ type: 'concede' });
                }}
                className="w-full rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-rose-200 hover:bg-rose-500/20"
              >
                Desistir da partida
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Winner Banner */}
      {state.winnerId && (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-b border-amber-500/40 bg-amber-500/15 px-4 py-2 text-center text-sm font-bold text-amber-200">
          <span>🏆 Fim de partida! Vencedor: {state.players[state.winnerId]?.name}</span>
          {onRematch && (
            <button
              type="button"
              onClick={onRematch}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Jogar de novo
            </button>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-slate-950/60 px-3.5 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Voltar ao início
          </button>
        </div>
      )}

      {/* Optional Turn-1 Mulligan Bar */}
      {!localPlayer.mulliganDone && state.turnNumber <= 2 && !state.winnerId && (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-b border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs text-sky-100">
          <span>
            Mulligan seletivo opcional ({mulliganSelected.size} selecionada(s) para trocar):
          </span>
          <button
            type="button"
            onClick={() => {
              dispatch({ type: 'mulligan', returnCardIds: Array.from(mulliganSelected) });
              setMulliganSelected(new Set());
            }}
            className="rounded-lg bg-sky-500 px-3 py-1 text-[11px] font-bold text-white hover:bg-sky-400"
          >
            {mulliganSelected.size > 0 ? `Trocar ${mulliganSelected.size}` : 'Manter mão'}
          </button>
        </div>
      )}

      {/* Pending targeting banner */}
      {pendingMode && (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-b border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-100">
          {pendingMode.kind === 'challenge' && <Swords className="h-3.5 w-3.5" />}
          {pendingMode.kind === 'sing' && <Music className="h-3.5 w-3.5" />}
          {pendingMode.kind === 'move' && <MapPin className="h-3.5 w-3.5" />}
          {pendingMode.kind === 'effect_target' && <Zap className="h-3.5 w-3.5" />}
          <span>
            {pendingMode.kind === 'challenge' &&
              (activeTargets.size > 0
                ? 'Clique em um Character (exerted) ou Location destacado para desafiar.'
                : 'Nenhum alvo legal para Challenge no momento.')}
            {pendingMode.kind === 'sing' &&
              'Clique em um Character aliado destacado para cantar (Sing) sem gastar Ink.'}
            {pendingMode.kind === 'shift' &&
              'Clique no Character aliado com mesmo nome para fazer Shift.'}
            {pendingMode.kind === 'move' &&
              'Clique em uma Location aliada destacada para mover este Character.'}
            {pendingMode.kind === 'support' &&
              'Support: clique em um Character aliado destacado para somar Força até o fim do turno.'}
            {pendingMode.kind === 'effect_target' && pendingMode.label}
            {pendingMode.kind === 'discard_cost' &&
              'Escolha 1 carta da sua mão para descartar como custo da habilidade.'}
            {pendingMode.kind === 'sing_together' &&
              (() => {
                const song = state.cards[pendingMode.songCardId];
                const sDef = song ? state.definitions[song.definitionId] : undefined;
                const needed = sDef ? (getSingTogetherValue(sDef) ?? sDef.cost) : 0;
                const total = pendingMode.singerIds.reduce((sum, cid) => {
                  const d = state.definitions[state.cards[cid]?.definitionId];
                  return sum + (d ? getSingerValue(d) : 0);
                }, 0);
                return `Sing Together: clique nos Characters que vão cantar juntos (${total}/${needed}).`;
              })()}
          </span>
          {pendingMode.kind === 'sing_together' && (
            <button
              type="button"
              disabled={
                !(() => {
                  const song = state.cards[pendingMode.songCardId];
                  const sDef = song ? state.definitions[song.definitionId] : undefined;
                  return (
                    sDef &&
                    canSingTogether(engineView, playerId, pendingMode.singerIds, sDef).ok
                  );
                })()
              }
              onClick={() => {
                const song = state.cards[pendingMode.songCardId];
                const sDef = song ? state.definitions[song.definitionId] : undefined;
                if (!song || !sDef) return;
                const singerIds = pendingMode.singerIds;
                runWithOptionalEffectTarget(
                  sDef,
                  'on_play',
                  (targetId) => {
                    dispatch({
                      type: 'play_card',
                      cardInstanceId: song.instanceId,
                      singerInstanceIds: singerIds,
                      targetInstanceId: targetId,
                    });
                  },
                  undefined,
                  song.instanceId,
                );
              }}
              className="rounded bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-slate-950 disabled:opacity-40"
            >
              Cantar juntos
            </button>
          )}
          {pendingMode.kind === 'effect_target' && (
            <button
              type="button"
              onClick={() => pendingMode.onConfirm(undefined)}
              className="rounded bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-slate-950"
            >
              Sem alvo
            </button>
          )}
          <button
            type="button"
            onClick={() => setPendingMode(null)}
            className="rounded bg-slate-900 px-2 py-0.5 text-[10px] text-slate-200"
          >
            Cancelar
          </button>
        </div>
      )}

      {/* Floating ephemeral toast */}
      {(ephemeralToast || toastText || lastReaction) && (
        <div className="pointer-events-none fixed bottom-28 left-1/2 z-40 max-w-[92vw] -translate-x-1/2">
          <div className="truncate rounded-full border border-purple-500/40 bg-slate-950/95 px-4 py-1 text-xs font-medium text-purple-100 shadow-2xl">
            {lastReaction ? (
              <span>
                <strong className="text-amber-300">{lastReaction.senderName}</strong> {lastReaction.emoji}
              </span>
            ) : (
              toastText ?? ephemeralToast
            )}
          </div>
        </div>
      )}

      {/* Main Boards (2x2 on desktop, opponent tabs on < lg for 3-4 players) */}
      <main className="mx-auto min-h-0 w-full max-w-[1400px] flex-1 overflow-y-auto p-2.5 sm:p-3">
        {hasMultipleOpponents ? (
          <>
            {/* Mobile / tablet (< lg) opponent switcher + local board always visible */}
            <div className="flex flex-col gap-3 lg:hidden">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {opponents.map((pid) => {
                  const opp = state.players[pid];
                  if (!opp) return null;
                  const isActiveTab = pid === selectedMobileOppId;
                  const isOppTurn = state.activePlayerId === pid;
                  const near = opp.lore >= 16 && !state.winnerId;
                  return (
                    <button
                      key={`mob-tab-${pid}`}
                      type="button"
                      onClick={() => setActiveMobileOppId(pid)}
                      className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        isActiveTab
                          ? 'border-purple-400 bg-purple-500/20 text-white'
                          : 'border-slate-800 bg-slate-950/80 text-slate-300'
                      }`}
                    >
                      {isOppTurn && <span className="h-2 w-2 rounded-full bg-purple-400" />}
                      <span className="max-w-[100px] truncate">{opp.name}</span>
                      <span className={`font-mono text-[10px] ${near ? 'text-amber-300' : 'text-amber-400/90'}`}>
                        ◆{opp.lore}
                      </span>
                      <span className="font-mono text-[10px] text-sky-300">
                        💧{opp.inkwellReady}/{opp.inkwellTotal}
                      </span>
                    </button>
                  );
                })}
              </div>
              {selectedMobileOppId && state.players[selectedMobileOppId] &&
                renderPlayerBoard(state.players[selectedMobileOppId], false)}
              {renderPlayerBoard(localPlayer, true)}
            </div>

            {/* Desktop (>= lg) 2x2 grid */}
            <div className="hidden gap-3 lg:grid lg:grid-cols-2">
              {orderedPlayers.map((pid) => {
                const p = state.players[pid];
                return p ? renderPlayerBoard(p, pid === playerId) : null;
              })}
            </div>
          </>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {orderedPlayers.map((pid) => {
              const p = state.players[pid];
              return p ? renderPlayerBoard(p, pid === playerId) : null;
            })}
          </div>
        )}
      </main>

      {/* Hand + Contextual Quick Actions */}
      <footer className="shrink-0 border-t border-slate-800/90 bg-slate-950/92 px-3 pt-2 pb-2 backdrop-blur">
        {selectedInst && selectedDef && !state.winnerId && (
          <div className="mb-2 flex max-h-[26dvh] overflow-y-auto flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-500/40 bg-slate-900/95 px-3 py-1.5 text-xs">
            <div className="flex items-center gap-2">
              <strong className="text-purple-200">{selectedDef.fullName}</strong>
              <span className="text-[10px] text-slate-400">
                Custo {selectedDef.cost} {selectedDef.inkable ? '• Inkable' : '• Não-inkable'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoomCard({ def: selectedDef, inst: selectedInst })}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
              >
                <Search className="h-3 w-3" /> Ver
              </button>

              {!localPlayer.mulliganDone && state.turnNumber <= 2 && selectedInst.zone === 'hand' && (
                <button
                  type="button"
                  onClick={() => toggleMulliganCard(selectedInst.instanceId)}
                  className="rounded-lg border border-sky-400/50 bg-sky-500/15 px-2 py-1 text-[11px] font-semibold text-sky-200"
                >
                  {mulliganSelected.has(selectedInst.instanceId) ? 'Manter' : 'Marcar Mulligan'}
                </button>
              )}

              {canInkSelected && (
                <button
                  type="button"
                  onClick={() => {
                    dispatch({ type: 'ink_card', cardInstanceId: selectedInst.instanceId });
                    setSelectedCardId(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-400"
                >
                  <Droplets className="h-3 w-3" /> Colocar no Inkwell
                </button>
              )}

              {canPlaySelected && (
                <button
                  type="button"
                  onClick={() =>
                    runWithOptionalEffectTarget(
                      selectedDef,
                      'on_play',
                      (targetId) => {
                        dispatch({
                          type: 'play_card',
                          cardInstanceId: selectedInst.instanceId,
                          targetInstanceId: targetId,
                        });
                      },
                      undefined,
                      selectedInst.instanceId,
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
                >
                  <Play className="h-3 w-3" /> Jogar ({selectedPlayCost})
                </button>
              )}

              {canPlaySelected &&
                (selectedDef.keywords.includes('bodyguard') ||
                  selectedDef.fullName === 'Mickey Mouse - Expedition Leader') && (
                <button
                  type="button"
                  title="Bodyguard: pode entrar em jogo exerted para proteger seus Characters"
                  onClick={() =>
                    runWithOptionalEffectTarget(
                      selectedDef,
                      'on_play',
                      (targetId) => {
                        dispatch({
                          type: 'play_card',
                          cardInstanceId: selectedInst.instanceId,
                          targetInstanceId: targetId,
                          enterExerted: true,
                        });
                      },
                      undefined,
                      selectedInst.instanceId,
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/60 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
                >
                  <Shield className="h-3 w-3" /> Jogar exerted
                </button>
              )}

              {eligibleSingersForSelected.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setPendingMode({ kind: 'sing', songCardId: selectedInst.instanceId })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-400"
                >
                  <Music className="h-3 w-3" /> Cantar (Sing)
                </button>
              )}

              {canSingTogetherSelected && (
                <button
                  type="button"
                  onClick={() =>
                    setPendingMode({
                      kind: 'sing_together',
                      songCardId: selectedInst.instanceId,
                      singerIds: [],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-violet-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-violet-400"
                >
                  <Music className="h-3 w-3" /> Sing Together
                </button>
              )}

              {validShiftTargets.length > 0 && selectedShiftCost !== null && (
                <button
                  type="button"
                  onClick={() =>
                    setPendingMode({ kind: 'shift', shiftCardId: selectedInst.instanceId })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-fuchsia-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-fuchsia-400"
                >
                  <Sparkles className="h-3 w-3" /> Shift (
                  {getLorcanaPlayCost(engineView, playerId, selectedDef, selectedShiftCost, true).cost})
                </button>
              )}

              {validLocationsForSelected.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setPendingMode({ kind: 'move', charCardId: selectedInst.instanceId })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-teal-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-teal-400"
                >
                  <MapPin className="h-3 w-3" /> Mover
                </button>
              )}

              {canQuestSelected && (
                <button
                  type="button"
                  onClick={() =>
                    runWithOptionalEffectTarget(
                      selectedDef,
                      'on_quest',
                      (targetId) => {
                        dispatch({
                          type: 'quest',
                          cardInstanceId: selectedInst.instanceId,
                          targetInstanceId: targetId,
                        });
                      },
                      undefined,
                      selectedInst.instanceId,
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-purple-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-purple-400"
                >
                  <Sparkles className="h-3 w-3" /> Quest (+{getQuestLore(engineView, selectedInst)})
                </button>
              )}

              {supportTargetsForSelected.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setPendingMode({ kind: 'support', questerId: selectedInst.instanceId })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"
                >
                  <Sparkles className="h-3 w-3" /> Quest + Support
                </button>
              )}

              {selectedActivatableEffects.map(({ effect, index, check }) => (
                <button
                  key={effect.id ?? index}
                  type="button"
                  disabled={!check.ok}
                  title={check.reason ?? describeStructuredEffect(effect)}
                  onClick={() => {
                    if (effect.discardCost) {
                      setPendingMode({
                        kind: 'discard_cost',
                        cardId: selectedInst.instanceId,
                        effectIndex: index,
                      });
                      return;
                    }
                    runWithOptionalEffectTarget(
                      selectedDef,
                      'activate',
                      (targetId) => {
                        dispatch({
                          type: 'activate_ability',
                          cardInstanceId: selectedInst.instanceId,
                          effectIndex: index,
                          targetInstanceId: targetId,
                        });
                      },
                      index,
                      selectedInst.instanceId,
                    );
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-cyan-500 disabled:opacity-45"
                >
                  <Zap className="h-3 w-3" /> Ativar: {describeStructuredEffect(effect)}
                  {(effect.inkCost ?? 0) > 0 ? ` (${effect.inkCost})` : ''}
                </button>
              ))}

              {canChallengeSelected && (
                <button
                  type="button"
                  onClick={() =>
                    setPendingMode({ kind: 'challenge', attackerId: selectedInst.instanceId })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-400"
                >
                  <Swords className="h-3 w-3" /> Challenge
                </button>
              )}
            </div>
          </div>
        )}

        {/* Hand fan */}
        <div className="overflow-x-auto px-1 pt-1 pb-1.5">
          {localPlayer.zones.hand.length === 0 ? (
            <p className="w-full py-6 text-center text-xs text-slate-500">Sua mão está vazia.</p>
          ) : (
            <div className="mx-auto flex w-max min-w-full items-end justify-center gap-1.5">
              {localPlayer.zones.hand.map((cid) => {
                const inst = state.cards[cid];
                const def = inst ? state.definitions[inst.definitionId] : undefined;
                if (!inst || !def) return null;
                return (
                  <LorcanaCardTile
                    key={cid}
                    def={def}
                    inst={inst}
                    size="sm"
                    selected={selectedCardId === cid}
                    mulliganMarked={mulliganSelected.has(cid)}
                    onClick={() => handleCardClick(cid)}
                    onInspect={() => setZoomCard({ def, inst })}
                    onMouseEnter={() => setHoverInfo({ def, inst })}
                    onMouseLeave={() => setHoverInfo(null)}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom centered action bar (scrollable on mobile); hidden once the
            game ends so phase/turn buttons don't just answer "já terminou" */}
        {!state.winnerId && (
        <div className="mt-1 flex items-center justify-center gap-2 overflow-x-auto border-t border-slate-800/70 pt-2">
          {recklessMandatory.length > 0 && (
            <span className="shrink-0 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200">
              ⚠ Reckless deve desafiar
            </span>
          )}
          <button
            type="button"
            disabled={!state.canUndo}
            onClick={() => dispatch({ type: 'undo' })}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-purple-400/50 disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Desfazer
          </button>

          {(isMyTurn || state.mode === 'goldfish') && (
            <>
              <button
                type="button"
                disabled={mulliganPending}
                title={mulliganPending ? 'Confirme o mulligan antes de jogar' : undefined}
                onClick={() => dispatch({ type: 'advance_phase' })}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-purple-500/40 bg-purple-500/15 px-3 py-1.5 text-xs font-semibold text-purple-200 hover:bg-purple-500/25 disabled:opacity-40"
              >
                Passar fase <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={mulliganPending}
                title={mulliganPending ? 'Confirme o mulligan antes de jogar' : undefined}
                onClick={() => dispatch({ type: 'pass_turn' })}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
              >
                <SkipForward className="h-3.5 w-3.5" /> Passar turno
              </button>
            </>
          )}
        </div>
        )}
      </footer>

      {/* Desktop Hover Preview (position: fixed via portal) */}
      {hoverInfo &&
        !zoomCard &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="pointer-events-none fixed top-14 left-4 z-40 hidden origin-top-left xl:block [@media(max-height:780px)]:scale-[0.72]">
            <div className="mesa-panel rounded-2xl p-2 shadow-2xl">
              <LorcanaCardTile def={hoverInfo.def} inst={hoverInfo.inst ? { ...hoverInfo.inst, exerted: false } : undefined} size="lg" />
            </div>
          </div>,
          document.body,
        )}

      {/* Zoom Modal */}
      {zoomCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onClick={() => setZoomCard(null)}
        >
          <div
            className="mesa-panel relative flex max-h-[90vh] w-full max-w-xl flex-col items-center gap-4 overflow-y-auto rounded-2xl p-5 sm:flex-row sm:items-start"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomCard(null)}
              className="absolute top-3 right-3 rounded-lg border border-slate-700 p-1 text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <LorcanaCardTile
              def={zoomCard.def}
              inst={zoomCard.inst ? { ...zoomCard.inst, exerted: false } : undefined}
              size="lg"
            />
            <div className="flex-1 space-y-2 pr-4 text-left">
              <h2 className="text-lg font-bold text-white">{zoomCard.def.fullName}</h2>
              <p className="text-xs text-purple-300">
                {LORCANA_INK_LABELS[zoomCard.def.ink]} • {zoomCard.def.type} • Custo{' '}
                {zoomCard.def.cost} {zoomCard.def.inkable ? '(Inkable)' : '(Não-inkable)'}
              </p>
              {zoomCard.def.classifications.length > 0 && (
                <p className="text-[11px] text-slate-400">
                  {zoomCard.def.classifications.join(' · ')}
                </p>
              )}
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs leading-relaxed text-slate-200">
                {zoomCard.def.text}
              </div>
              {zoomCard.def.type === 'Character' && (
                <p className="inline-flex items-center gap-3 text-xs font-bold text-amber-300">
                  <span>
                    <Shield className="mr-1 inline h-3.5 w-3.5" />
                    Força {zoomCard.def.strength ?? 0} / Vontade {zoomCard.def.willpower ?? 0}
                  </span>
                  <span>◆ {zoomCard.def.lore ?? 0} Lore</span>
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Private look_top Modal */}
      {state.pendingLookTop && state.pendingLookTop.playerId === playerId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
          <div className="mesa-panel flex max-h-[90vh] w-full max-w-2xl flex-col gap-4 rounded-2xl p-5">
            <div>
              <h2 className="text-base font-bold text-white">
                {state.pendingLookTop.sourceCardName} — Olhe o topo ({state.pendingLookTop.cardIds.length})
              </h2>
              <p className="text-xs text-slate-400">
                {state.pendingLookTop.keepClassifications?.length
                  ? `Visão privada: você pode revelar 1 carta ${state.pendingLookTop.keepClassifications.join('/')} e colocá-la na mão; as demais vão para o fundo do deck.`
                  : state.pendingLookTop.keepTypes?.length || state.pendingLookTop.keepType
                    ? `Visão privada: você pode colocar 1 carta do tipo ${(state.pendingLookTop.keepTypes ?? [state.pendingLookTop.keepType]).join('/')} na mão; as demais vão para o fundo do deck.`
                    : 'Visão privada: escolha 1 carta para colocar na mão; as demais irão para o fundo do deck.'}
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-2.5 overflow-y-auto py-1">
              {state.pendingLookTop.cardIds.map((cid) => {
                const inst = state.cards[cid];
                const def = inst ? state.definitions[inst.definitionId] : undefined;
                if (!inst || !def) return null;
                const eligible = isLookTopKeepable(def, state.pendingLookTop!);
                return (
                  <div
                    key={cid}
                    className={eligible ? undefined : 'opacity-40 saturate-50'}
                    title={
                      eligible
                        ? def.fullName
                        : `${def.fullName} — não pode ser revelada, vai para o fundo`
                    }
                  >
                    <LorcanaCardTile
                      def={def}
                      inst={inst}
                      size="md"
                      selected={eligible && lookTopChosenId === cid}
                      onClick={() => {
                        if (!eligible) return;
                        setLookTopChosenId((prev) => (prev === cid ? null : cid));
                      }}
                      onInspect={() => setZoomCard({ def, inst })}
                    />
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 pt-3">
              <button
                type="button"
                onClick={() =>
                  dispatch({
                    type: 'resolve_look_top',
                    chosenCardId: null,
                    destination: 'top',
                  })
                }
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                Tudo para o fundo
              </button>
              {state.pendingLookTop.allowHand && (
                <button
                  type="button"
                  disabled={!lookTopChosenId}
                  onClick={() =>
                    dispatch({
                      type: 'resolve_look_top',
                      chosenCardId: lookTopChosenId,
                      destination: 'hand',
                    })
                  }
                  className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
                >
                  Colocar na mão
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pending choice modal (discard picks, Circle of Life, revealed hand...) */}
      {state.pendingChoice && state.pendingChoice.playerId === playerId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
          <div className="mesa-panel flex max-h-[90vh] w-full max-w-2xl flex-col gap-4 rounded-2xl p-5">
            <div>
              <h2 className="text-base font-bold text-white">
                {state.pendingChoice.sourceCardName}
              </h2>
              <p className="text-xs text-slate-400">{state.pendingChoice.prompt}</p>
              <p className="text-[11px] text-slate-500">
                Selecionadas: {choiceSelected.size}
                {state.pendingChoice.min === state.pendingChoice.max
                  ? ` de ${state.pendingChoice.min}`
                  : ` (mínimo ${state.pendingChoice.min}, máximo ${state.pendingChoice.max})`}
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-2.5 overflow-y-auto py-1">
              {state.pendingChoice.cardIds.map((cid) => {
                const inst = state.cards[cid];
                const def = inst ? state.definitions[inst.definitionId] : undefined;
                if (!inst || !def) return null;
                const isSelected = choiceSelected.has(cid);
                return (
                  <LorcanaCardTile
                    key={cid}
                    def={def}
                    inst={inst}
                    size="md"
                    selected={isSelected}
                    onClick={() => {
                      setChoiceSelected((prev) => {
                        const next = new Set(prev);
                        if (next.has(cid)) {
                          next.delete(cid);
                        } else if (next.size < state.pendingChoice!.max) {
                          next.add(cid);
                        } else if (state.pendingChoice!.max === 1) {
                          next.clear();
                          next.add(cid);
                        }
                        return next;
                      });
                    }}
                    onInspect={() => setZoomCard({ def, inst })}
                  />
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 pt-3">
              {state.pendingChoice.min === 0 && (
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'resolve_choice', cardIds: [] })}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                >
                  Não usar / nenhum
                </button>
              )}
              <button
                type="button"
                disabled={
                  choiceSelected.size < state.pendingChoice.min ||
                  choiceSelected.size > state.pendingChoice.max
                }
                onClick={() =>
                  dispatch({ type: 'resolve_choice', cardIds: [...choiceSelected] })
                }
                className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Discard Viewer Modal */}
      {discardPlayer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onClick={() => setDiscardOwnerId(null)}
        >
          <div
            className="mesa-panel flex max-h-[85vh] w-full max-w-2xl flex-col gap-3 rounded-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">
                Discard — {discardPlayer.name} ({discardPlayer.zones.discard.length})
              </h2>
              <button
                type="button"
                onClick={() => setDiscardOwnerId(null)}
                className="rounded-lg border border-slate-700 p-1 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {discardPlayer.zones.discard.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">Discard vazio.</p>
            ) : (
              <div className="flex flex-wrap gap-2 overflow-y-auto">
                {discardPlayer.zones.discard.map((cid) => {
                  const inst = state.cards[cid];
                  const def = inst ? state.definitions[inst.definitionId] : undefined;
                  if (!inst || !def) return null;
                  return (
                    <LorcanaCardTile
                      key={cid}
                      def={def}
                      inst={inst}
                      size="sm"
                      onClick={() => setZoomCard({ def, inst })}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <ChatDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        chat={chat}
        log={state.log.map((entry) => ({
          ...entry,
          kind: entry.kind === 'lore' ? 'commander' : entry.kind,
        }))}
        onSendChat={onSendChat}
        onSendReaction={onSendReaction}
      />
    </div>
  );
}
