import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ChevronRight,
  Crown,
  Flame,
  HelpCircle,
  Layers,
  MessageSquare,
  MoreVertical,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Shield,
  SkipForward,
  Sparkles,
  Swords,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { ChatDrawer } from '../edh/ChatDrawer.tsx';
import { GameTutorialButton } from '../../components/GameTutorial.tsx';
import { soundEngine } from '../../lib/sound.ts';
import { getOpCounterEventPower } from '../../../shared/games/onepiece/cardCatalog.ts';
import {
  canActivateMainAbility,
  getActivateMainAbilities,
  getCardAbilitiesForTiming,
  getTargetRequirementForEffects,
  hasOpTriggerEffect,
  isOpCounterOnlyEvent,
} from '../../../shared/games/onepiece/effects.ts';
import {
  OP_MAX_CHARACTERS,
  canCardAttack,
  getEffectivePower,
  getOpDonOnField,
  getOpHandCounterValue,
  getLegalAttackTargets,
  getLegalBlockers,
  getTotalAttachedDon,
} from '../../../shared/games/onepiece/rules.ts';
import {
  OP_KEYWORD_LABELS,
  OP_PHASE_LABELS,
  OP_PHASE_ORDER,
  type OpAction,
  type OpCardDefinition,
  type OpCardInstance,
  type OpColor,
  type SanitizedOpPlayerState,
  type SanitizedOpState,
} from '../../../shared/games/onepiece/types.ts';
import type { ChatMessage, ReactionEvent } from '../../../shared/platform/types.ts';
import { PlaymatBackdrop, SleevePile, VisualPicker } from '../../components/Playmat.tsx';
import { LandscapeHint } from '../../components/LandscapeHint.tsx';

interface OnePieceTableProps {
  roomId: string;
  state: SanitizedOpState;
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
  onAction: (action: OpAction) => void;
  onSendChat: (text: string) => void;
  onSendReaction: (emoji: string) => void;
  onLeave: () => void;
  /** Local vs-bot rematch with the same decks; absent in online rooms. */
  onRematch?: () => void;
}

const COLOR_STYLES: Record<OpColor, string> = {
  Red: 'from-rose-700/45 via-slate-900 to-red-950/80 border-rose-400/50',
  Green: 'from-emerald-700/45 via-slate-900 to-teal-950/80 border-emerald-400/50',
  Blue: 'from-sky-700/45 via-slate-900 to-indigo-950/80 border-sky-400/50',
  Purple: 'from-purple-700/45 via-slate-900 to-fuchsia-950/80 border-purple-400/50',
  Black: 'from-slate-700/60 via-slate-950 to-slate-900 border-slate-400/45',
  Yellow: 'from-amber-600/45 via-slate-900 to-yellow-950/80 border-amber-400/50',
};

const COLOR_BADGE: Record<OpColor, string> = {
  Red: 'bg-rose-500/25 text-rose-200 ring-rose-400/40',
  Green: 'bg-emerald-500/25 text-emerald-200 ring-emerald-400/40',
  Blue: 'bg-sky-500/25 text-sky-200 ring-sky-400/40',
  Purple: 'bg-purple-500/25 text-purple-200 ring-purple-400/40',
  Black: 'bg-slate-600/35 text-slate-200 ring-slate-400/40',
  Yellow: 'bg-amber-500/25 text-amber-200 ring-amber-400/40',
};

function OpCardFace({
  def,
  inst,
  effectivePower,
  size = 'sm',
  selected = false,
  targetable = false,
  attackerHighlight = false,
  hasActivatable = false,
  onClick,
  onDoubleClick,
  onInspect,
  onMouseEnter,
  onMouseLeave,
}: {
  def: OpCardDefinition;
  inst?: OpCardInstance;
  effectivePower?: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  targetable?: boolean;
  attackerHighlight?: boolean;
  hasActivatable?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
  onInspect?: () => void;
  onMouseEnter?: (e: React.MouseEvent<HTMLDivElement>) => void;
  onMouseLeave?: () => void;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const color = def.colors[0] ?? 'Black';
  const showImg = Boolean(def.imageUrl) && failedUrl !== def.imageUrl;
  const rested = Boolean(inst?.rested);
  const power = effectivePower ?? def.power;

  const sizeClass =
    size === 'xs'
      ? 'w-[66px] text-[7px] sm:w-[78px] sm:text-[8px]'
      : size === 'sm'
        ? 'w-[80px] text-[8px] sm:w-[98px] sm:text-[9px]'
        : size === 'md'
          ? 'w-[96px] text-[9px] sm:w-[122px] sm:text-[10px]'
          : 'w-[220px] text-xs sm:w-[280px]';

  const isCombatUnit = def.category === 'leader' || def.category === 'character';
  const powerDelta = power - def.power;
  const powerBadgeClass =
    powerDelta > 0
      ? 'bg-amber-400 text-slate-950 ring-amber-200/80'
      : powerDelta < 0
        ? 'bg-rose-500 text-white ring-rose-200/80'
        : 'bg-slate-950/92 text-amber-200 ring-white/20';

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
      className={`card-gloss group relative flex aspect-[63/88] shrink-0 cursor-pointer select-none flex-col justify-between overflow-hidden rounded-[6%/4.5%] border bg-gradient-to-b shadow-lg transition-transform duration-150 ${sizeClass} ${COLOR_STYLES[color]} ${
        rested ? 'mx-2 rotate-90 opacity-85' : ''
      } ${
        selected
          ? 'z-20 ring-2 ring-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.55)]'
          : targetable
            ? 'z-20 ring-2 ring-rose-400 shadow-[0_0_18px_rgba(244,63,94,0.55)]'
            : attackerHighlight
              ? 'ring-2 ring-sky-400 shadow-[0_0_16px_rgba(56,189,248,0.45)]'
              : 'hover:-translate-y-0.5'
      }`}
      title={`${def.name} (${def.code})`}
    >
      {showImg ? (
        <img
          src={def.imageUrl}
          alt={def.name}
          draggable={false}
          onError={() => setFailedUrl(def.imageUrl ?? null)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col justify-between p-1.5 text-left">
          <div className="flex items-start justify-between gap-1">
            {def.category === 'leader' ? (
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                <Crown className="h-2.5 w-2.5" />
              </span>
            ) : (
              <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-slate-950/90 px-1 font-mono text-[9px] font-bold text-amber-300 ring-1 ring-amber-400/50">
                {def.cost}
              </span>
            )}
            <span className="font-mono text-[0.72em] text-slate-300/80">{def.code}</span>
          </div>

          <div className="my-auto space-y-0.5">
            <p className="line-clamp-2 font-extrabold leading-tight text-white">{def.name}</p>
            <p className="text-[0.76em] uppercase tracking-wide text-slate-300/80">
              {def.category}
            </p>
            {def.keywords.length > 0 && (
              <div className="flex flex-wrap gap-0.5 pt-0.5">
                {def.keywords.map((kw) => (
                  <span
                    key={kw}
                    className="rounded bg-slate-950/80 px-1 py-0.5 text-[0.68em] font-bold text-amber-300 ring-1 ring-amber-400/35"
                  >
                    {OP_KEYWORD_LABELS[kw]}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-1">
            {def.counter && def.counter > 0 ? (
              <span className="rounded bg-sky-500/30 px-1 font-mono text-[0.74em] font-bold text-sky-200">
                +{def.counter}
              </span>
            ) : def.category === 'leader' ? (
              <span className="rounded bg-rose-500/30 px-1 font-mono text-[0.74em] font-bold text-rose-200">
                ♥{def.life ?? 5}
              </span>
            ) : (
              <span />
            )}
            {def.category !== 'event' && def.category !== 'stage' ? (
              <span className="rounded bg-slate-950/90 px-1.5 py-0.5 font-mono text-[0.82em] font-extrabold text-amber-200 ring-1 ring-white/15">
                {power}
              </span>
            ) : null}
          </div>
        </div>
      )}

      {hasActivatable && (
        <span
          className="absolute top-0.5 left-0.5 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow ring-1 ring-amber-200/70"
          title="[Activate: Main] disponível"
        >
          <Zap className="h-2.5 w-2.5" />
        </span>
      )}

      {inst && inst.attachedDon > 0 && (
        <span
          className="absolute bottom-5 left-0.5 z-10 rounded bg-slate-950/92 px-1 py-0.5 font-mono text-[7px] font-extrabold text-amber-300 shadow ring-1 ring-amber-400/70 sm:bottom-6 sm:text-[8px]"
          title={`${inst.attachedDon} DON!! anexado(s) (+${inst.attachedDon * 1000} poder no seu turno)`}
        >
          DON!! ×{inst.attachedDon} · +{inst.attachedDon * 1000}
        </span>
      )}

      {isCombatUnit && size !== 'lg' && showImg && (
        <span
          className={`absolute right-0.5 bottom-0.5 z-10 rounded px-1 py-0.5 font-mono text-[8px] font-extrabold shadow ring-1 sm:px-1.5 sm:text-[9px] ${powerBadgeClass}`}
          title={`Poder efetivo: ${power} (base ${def.power})`}
        >
          {power}
        </span>
      )}

      {isCombatUnit && size !== 'lg' && !showImg && powerDelta !== 0 && (
        <span
          className={`absolute right-0.5 bottom-0.5 z-10 rounded px-1 py-0.5 font-mono text-[8px] font-extrabold shadow ring-1 sm:px-1.5 sm:text-[9px] ${powerBadgeClass}`}
          title={`Poder efetivo: ${power} (base ${def.power})`}
        >
          {power}
        </span>
      )}

      {onInspect && size !== 'lg' && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onInspect();
          }}
          className="absolute top-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-950/85 text-slate-200 opacity-0 ring-1 ring-slate-600/70 transition hover:bg-amber-500 hover:text-slate-950 group-hover:opacity-100 focus:opacity-100"
          aria-label={`Inspecionar ${def.name}`}
        >
          <Search className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

function OpHoverPreview({
  def,
  inst,
  effectivePower,
  side,
}: {
  def: OpCardDefinition;
  inst?: OpCardInstance;
  effectivePower?: number;
  side: 'left' | 'right';
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (typeof document === 'undefined') return null;
  const color = def.colors[0] ?? 'Black';
  const power = effectivePower ?? def.power;
  const showImg = Boolean(def.imageUrl) && failedUrl !== def.imageUrl;

  return createPortal(
    <div
      className={`hover-preview-desktop-only hover-preview-enter pointer-events-none fixed top-1/2 z-20 -translate-y-1/2 ${
        side === 'left' ? 'left-5' : 'right-5'
      }`}
    >
      <div
        className={`relative flex aspect-[63/88] max-h-[75vh] flex-col justify-between gap-2 overflow-hidden rounded-[5%/3.6%] border bg-gradient-to-b shadow-[0_24px_60px_rgba(0,0,0,0.82)] ${
          showImg ? 'border-amber-400/40 bg-slate-950' : `${COLOR_STYLES[color]} p-4`
        }`}
        style={{ width: 'min(260px, calc(58vh * 63 / 88))' }}
      >
        {showImg ? (
          <>
            <img
              src={def.imageUrl}
              alt={def.name}
              decoding="async"
              draggable={false}
              onError={() => setFailedUrl(def.imageUrl ?? null)}
              className="h-full w-full object-contain"
            />
            <div className="absolute right-2 bottom-2 flex items-center gap-1.5">
              {inst && inst.attachedDon > 0 && (
                <span className="rounded border border-amber-400/70 bg-slate-950/90 px-2 py-0.5 text-[10px] font-extrabold text-amber-300 shadow">
                  DON!! ×{inst.attachedDon} · +{inst.attachedDon * 1000}
                </span>
              )}
              {(def.category === 'leader' || def.category === 'character') && (
                <span className="rounded border border-amber-400/60 bg-slate-950/90 px-2 py-0.5 font-mono text-xs font-extrabold text-amber-200 shadow">
                  {power}
                </span>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="space-y-1">
              <div className="flex items-start justify-between gap-2">
                <p className="text-base font-extrabold leading-tight text-white">{def.name}</p>
                <span className="shrink-0 rounded bg-slate-950/85 px-2 py-0.5 font-mono text-xs font-bold text-amber-300">
                  {def.category === 'leader' ? `♥${def.life ?? 5}` : `Custo ${def.cost}`}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                <span className="font-mono text-slate-300">{def.code}</span>
                <span className={`rounded px-1.5 py-0.5 font-semibold ring-1 ${COLOR_BADGE[color]}`}>
                  {def.colors.join('/')}
                </span>
                <span className="uppercase text-amber-300">{def.category}</span>
              </div>
              <p className="text-[10px] text-slate-300">{def.traits.join(' / ')}</p>
            </div>

            <div className="flex-1 space-y-2 overflow-hidden rounded-xl border border-white/10 bg-slate-950/75 p-2.5 text-xs leading-relaxed text-slate-100">
              {def.keywords.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {def.keywords.map((kw) => (
                    <span
                      key={kw}
                      className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 ring-1 ring-amber-400/40"
                    >
                      {OP_KEYWORD_LABELS[kw]}
                    </span>
                  ))}
                </div>
              )}
              <p className="whitespace-pre-line">{def.effectText || 'Sem efeito.'}</p>
              {def.triggerText && (
                <p className="rounded-lg bg-amber-500/15 px-2 py-1 text-[11px] text-amber-200">
                  {def.triggerText}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between text-xs font-bold">
              <div className="flex items-center gap-1.5">
                {def.counter ? (
                  <span className="rounded bg-sky-500/25 px-2 py-0.5 text-sky-200">
                    Counter +{def.counter}
                  </span>
                ) : null}
                {inst && inst.attachedDon > 0 && (
                  <span className="rounded bg-amber-500 px-2 py-0.5 text-slate-950">
                    +{inst.attachedDon} DON!!
                  </span>
                )}
              </div>
              {(def.category === 'leader' || def.category === 'character') && (
                <span className="rounded-lg border border-amber-400/50 bg-slate-950 px-2.5 py-0.5 font-mono text-sm font-extrabold text-amber-200">
                  {power}
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function OnePieceTable({
  roomId,
  state,
  playerId,
  chat,
  lastReaction,
  toastText,
  botDelayMs = 950,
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
}: OnePieceTableProps) {
  const [selectedHandId, setSelectedHandId] = useState<string | null>(null);
  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(null);
  const [attackingFromId, setAttackingFromId] = useState<string | null>(null);
  const [pendingReplacePlayId, setPendingReplacePlayId] = useState<string | null>(null);
  const [pendingTargetPick, setPendingTargetPick] = useState<{
    kind: 'play' | 'activate';
    cardInstanceId: string;
    effectId?: string;
    replaceInstanceId?: string;
    sourceName: string;
    label: string;
    targets: OpCardInstance[];
  } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [selectedCounterIds, setSelectedCounterIds] = useState<string[]>([]);
  const [trashOpenFor, setTrashOpenFor] = useState<string | null>(null);
  const [inspectCard, setInspectCard] = useState<{ def: OpCardDefinition; inst?: OpCardInstance } | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    def: OpCardDefinition;
    inst?: OpCardInstance;
    side: 'left' | 'right';
  } | null>(null);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [ephemeralToast, setEphemeralToast] = useState<string | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const hoverInfoRef = useRef(hoverInfo);
  hoverInfoRef.current = hoverInfo;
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
    return () => {
      if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
    };
  }, []);

  const localPlayer = state.players[playerId];
  const oppId = state.turnOrder.find((pid) => pid !== playerId) ?? null;
  const opponent = oppId ? state.players[oppId] : null;
  const isMyTurn = state.activePlayerId === playerId || state.mode === 'goldfish';
  const battle = state.pendingBattle;
  const isDefendingBattle = Boolean(battle && battle.defenderPlayerId === playerId);

  // Clear staged Counter cards whenever the active battle or counter step changes
  useEffect(() => {
    setSelectedCounterIds([]);
  }, [battle?.attackerInstanceId, battle?.targetInstanceId, battle?.step, battle?.counterPowerAdded]);

  // Close non-mandatory overlays and menus with Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setInspectCard(null);
      setTrashOpenFor(null);
      setPendingTargetPick(null);
      setMenuOpen(false);
      setRulesOpen(false);
      setDrawerOpen(false);
      setAttackingFromId(null);
      setPendingReplacePlayId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const legalAttackTargetIds = useMemo(() => {
    if (!attackingFromId) return new Set<string>();
    return new Set(getLegalAttackTargets(state, playerId).map((t) => t.instanceId));
  }, [attackingFromId, state, playerId]);

  const legalBlockers = useMemo(() => {
    if (!battle || battle.step !== 'blocker' || !isDefendingBattle) return [];
    return getLegalBlockers(state, playerId, battle);
  }, [battle, isDefendingBattle, state, playerId]);

  const dispatch = (action: OpAction) => {
    if (action.type === 'play_card') soundEngine.play('play');
    else if (action.type === 'declare_attack') soundEngine.play('combat');
    else if (action.type === 'attach_don') soundEngine.play('tap');
    else if (action.type === 'pass_turn') soundEngine.play('turn');
    onAction(action);
  };

  const handleHover = (
    info: { def: OpCardDefinition; inst?: OpCardInstance; anchorX: number } | null,
  ) => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (!info) {
      setHoverInfo(null);
      return;
    }
    if (
      typeof window === 'undefined' ||
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return;
    }
    const side: 'left' | 'right' = info.anchorX < window.innerWidth / 2 ? 'right' : 'left';
    if (hoverInfoRef.current) {
      setHoverInfo({ def: info.def, inst: info.inst, side });
    } else {
      hoverTimerRef.current = window.setTimeout(() => {
        hoverTimerRef.current = null;
        setHoverInfo({ def: info.def, inst: info.inst, side });
      }, 120);
    }
  };

  const handlePlayFromHand = (cardInstanceId: string, replaceInstanceId?: string) => {
    if (!localPlayer) return;
    const card = state.cards[cardInstanceId];
    const def = card ? state.definitions[card.code] : undefined;
    if (!card || !def) return;
    if (
      def.category === 'character' &&
      localPlayer.zones.characters.length >= OP_MAX_CHARACTERS &&
      !replaceInstanceId
    ) {
      setPendingReplacePlayId(cardInstanceId);
      return;
    }
    const onPlayEffects = getCardAbilitiesForTiming(def, 'on_play').flatMap((a) => a.effects);
    const targetReq = getTargetRequirementForEffects(state, playerId, onPlayEffects, cardInstanceId);
    if (targetReq && targetReq.targets.length > 0) {
      setPendingTargetPick({
        kind: 'play',
        cardInstanceId,
        replaceInstanceId,
        sourceName: def.name,
        label: targetReq.label,
        targets: targetReq.targets,
      });
      return;
    }
    dispatch({ type: 'play_card', cardInstanceId, replaceInstanceId });
    setSelectedHandId(null);
  };

  const handleActivateAbility = (cardInstanceId: string, effectId?: string) => {
    const card = state.cards[cardInstanceId];
    const def = card ? state.definitions[card.code] : undefined;
    if (!card || !def) return;
    const abilities = getActivateMainAbilities(def);
    const ability = effectId ? abilities.find((a) => a.id === effectId) : abilities[0];
    if (!ability) return;
    const targetReq = getTargetRequirementForEffects(state, playerId, ability.effects, cardInstanceId);
    if (targetReq && targetReq.targets.length > 0) {
      setPendingTargetPick({
        kind: 'activate',
        cardInstanceId,
        effectId: ability.id,
        sourceName: `${def.name}${ability.label ? ` — ${ability.label}` : ''}`,
        label: targetReq.label,
        targets: targetReq.targets,
      });
      return;
    }
    dispatch({ type: 'activate_effect', cardInstanceId, effectId: ability.id });
  };

  const handleBoardCardClick = (cid: string, ownerPlayerId: string) => {
    if (pendingReplacePlayId && ownerPlayerId === playerId) {
      const card = state.cards[cid];
      if (card?.zone === 'characters') {
        const playId = pendingReplacePlayId;
        setPendingReplacePlayId(null);
        setSelectedHandId(null);
        handlePlayFromHand(playId, cid);
      }
      return;
    }

    if (attackingFromId && ownerPlayerId !== playerId) {
      if (legalAttackTargetIds.has(cid)) {
        dispatch({ type: 'declare_attack', attackerInstanceId: attackingFromId, targetInstanceId: cid });
        setAttackingFromId(null);
        setSelectedBoardId(null);
      } else {
        // Illegal target (upright Character / Stage): explain instead of opening inspector
        setEphemeralToast('Alvo inválido: só pode atacar o Líder ou Character virado do oponente.');
      }
      return;
    }

    if (ownerPlayerId === playerId) {
      setSelectedBoardId((prev) => (prev === cid ? null : cid));
      setSelectedHandId(null);
      setAttackingFromId(null);
    } else {
      const inst = state.cards[cid];
      const def = inst ? state.definitions[inst.code] : undefined;
      if (inst && def) setInspectCard({ def, inst });
    }
  };

  if (!localPlayer) {
    return (
      <div className="mesa-felt flex min-h-screen items-center justify-center p-6 text-slate-300">
        Carregando mesa de One Piece...
      </div>
    );
  }

  const renderPlayerArea = (p: SanitizedOpPlayerState, isLocal: boolean) => {
    const leaderId = p.zones.leader[0];
    const leaderInst = leaderId ? state.cards[leaderId] : undefined;
    const leaderDef = leaderInst ? state.definitions[leaderInst.code] : undefined;
    const stageId = p.zones.stage[0];
    const stageInst = stageId ? state.cards[stageId] : undefined;
    const stageDef = stageInst ? state.definitions[stageInst.code] : undefined;
    const attachedDon = getTotalAttachedDon(state, p.playerId);

    const charSlots = Array.from({ length: OP_MAX_CHARACTERS }, (_, i) => {
      const cid = p.zones.characters[i];
      const inst = cid ? state.cards[cid] : undefined;
      const def = inst ? state.definitions[inst.code] : undefined;
      return { slot: i, cid, inst, def };
    });

    return (
      <section
        className={`mesa-panel flex flex-col gap-2.5 rounded-2xl p-2.5 sm:p-3 ${
          isLocal ? 'border-rose-500/35' : 'border-slate-800/90'
        } ${state.activePlayerId === p.playerId ? 'ring-2 ring-amber-400/75' : ''}`}
      >
        {/* Header / Counters */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/20 text-rose-300">
              <Crown className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-bold text-slate-100 sm:text-sm">
                {p.name} {isLocal && <span className="text-[10px] font-normal text-amber-300">(Você)</span>}
                {state.activePlayerId === p.playerId && (
                  <span className="ml-1.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                    Turno
                  </span>
                )}
              </p>
              <p className="text-[10px] text-slate-400">{p.deckName}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
            <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 font-bold text-rose-200">
              <Flame className="h-3 w-3" /> Vida: <strong className="font-mono text-white">{p.lifeCount}</strong>
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-bold text-amber-200">
              DON!! <strong className="font-mono text-white">{p.activeDon}</strong> ativos
              <span className="text-amber-300/75">({p.restedDon} vir · {attachedDon} anex · {p.donDeckCount} deck)</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950/70 px-1.5 py-0.5 text-slate-300">
              <Layers className="h-3 w-3 text-sky-400" /> {p.deckCount}
            </span>
            <span className="rounded-md border border-slate-700 bg-slate-950/70 px-1.5 py-0.5 text-slate-300">
              Mão: <strong className="text-white">{p.handCount}</strong>
            </span>
            <button
              type="button"
              onClick={() => setTrashOpenFor(p.playerId)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950/70 px-1.5 py-0.5 text-slate-300 hover:border-amber-400/50"
            >
              <Trash2 className="h-3 w-3" /> Trash: <strong className="text-white">{p.zones.trash.length}</strong>
            </button>
          </div>
        </div>

        {/* Field layout: Life | Leader & Stage | 5 Character Slots */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Life face-down stack */}
          <div className="flex shrink-0 flex-col items-center gap-1" title="Pilha de Vida (virada para baixo)">
            <SleevePile game="onepiece" count={p.lifeCount} label="Vida" className="h-[118px] w-[84px]" />
            <span className="text-[9px] font-bold uppercase tracking-wide text-rose-300">Vida · privada</span>
          </div>

          {/* Leader + Stage */}
          <div className="flex items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-950/45 p-2">
            <div className="flex flex-col items-center gap-1">
              <span className="text-[9px] font-bold uppercase text-amber-300">Líder</span>
              {leaderInst && leaderDef ? (
                <OpCardFace
                  def={leaderDef}
                  inst={leaderInst}
                  effectivePower={getEffectivePower(state, leaderInst, leaderDef)}
                  size="sm"
                  selected={selectedBoardId === leaderId}
                  targetable={!isLocal && legalAttackTargetIds.has(leaderId)}
                  attackerHighlight={battle?.attackerInstanceId === leaderId || attackingFromId === leaderId}
                  hasActivatable={
                    isLocal &&
                    getActivateMainAbilities(leaderDef).some((ab) =>
                      canActivateMainAbility(state, playerId, leaderInst, ab).ok,
                    )
                  }
                  onClick={() => handleBoardCardClick(leaderId, p.playerId)}
                  onDoubleClick={() => {
                    if (isLocal && canCardAttack(state, playerId, leaderInst).ok) {
                      if (state.mode === 'goldfish') {
                        dispatch({ type: 'declare_attack', attackerInstanceId: leaderId, targetInstanceId: leaderId });
                      } else {
                        setAttackingFromId(leaderId);
                      }
                    }
                  }}
                  onInspect={() => setInspectCard({ def: leaderDef, inst: leaderInst })}
                  onMouseEnter={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    handleHover({ def: leaderDef, inst: leaderInst, anchorX: rect.left + rect.width / 2 });
                  }}
                  onMouseLeave={() => handleHover(null)}
                />
              ) : (
                <div className="aspect-[63/88] w-[98px] rounded-lg border border-dashed border-slate-700" />
              )}
            </div>

            <div className="flex flex-col items-center gap-1">
              <span className="text-[9px] font-semibold uppercase text-slate-400">Stage</span>
              {stageInst && stageDef ? (
                <OpCardFace
                  def={stageDef}
                  inst={stageInst}
                  size="xs"
                  selected={selectedBoardId === stageId}
                  hasActivatable={
                    isLocal &&
                    getActivateMainAbilities(stageDef).some((ab) =>
                      canActivateMainAbility(state, playerId, stageInst, ab).ok,
                    )
                  }
                  onClick={() => handleBoardCardClick(stageId, p.playerId)}
                  onInspect={() => setInspectCard({ def: stageDef, inst: stageInst })}
                  onMouseEnter={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    handleHover({ def: stageDef, inst: stageInst, anchorX: rect.left + rect.width / 2 });
                  }}
                  onMouseLeave={() => handleHover(null)}
                />
              ) : (
                <div className="flex aspect-[63/88] w-[78px] items-center justify-center rounded-lg border border-dashed border-slate-700/80 text-[9px] text-slate-600">
                  Vazio
                </div>
              )}
            </div>
          </div>

          {/* 5 Character Slots */}
          <div className="flex flex-1 flex-wrap items-center gap-1.5 rounded-xl border border-slate-800/80 bg-slate-950/35 p-1.5 sm:gap-2 sm:p-2">
            {charSlots.map(({ slot, cid, inst, def }) => (
              <div key={slot} className="flex flex-col items-center gap-0.5">
                {inst && def && cid ? (
                  <OpCardFace
                    def={def}
                    inst={inst}
                    effectivePower={getEffectivePower(state, inst, def)}
                    size="sm"
                    selected={selectedBoardId === cid || (Boolean(pendingReplacePlayId) && isLocal)}
                    targetable={!isLocal && legalAttackTargetIds.has(cid)}
                    attackerHighlight={battle?.attackerInstanceId === cid || attackingFromId === cid}
                    hasActivatable={
                      isLocal &&
                      getActivateMainAbilities(def).some((ab) =>
                        canActivateMainAbility(state, playerId, inst, ab).ok,
                      )
                    }
                    onClick={() => handleBoardCardClick(cid, p.playerId)}
                    onInspect={() => setInspectCard({ def, inst })}
                    onMouseEnter={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      handleHover({ def, inst, anchorX: rect.left + rect.width / 2 });
                    }}
                    onMouseLeave={() => handleHover(null)}
                  />
                ) : (
                  <div className="flex aspect-[63/88] w-[80px] items-center justify-center rounded-lg border border-dashed border-slate-800 text-[9px] text-slate-600 sm:w-[98px]">
                    Slot {slot + 1}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Compact Visual DON!! Stack */}
          {(() => {
            const selectedLocalUnit =
              isLocal &&
              selectedBoardId &&
              state.cards[selectedBoardId] &&
              state.cards[selectedBoardId].ownerId === playerId &&
              (state.cards[selectedBoardId].zone === 'leader' ||
                state.cards[selectedBoardId].zone === 'characters')
                ? state.cards[selectedBoardId]
                : leaderInst;
            const targetDef = selectedLocalUnit ? state.definitions[selectedLocalUnit.code] : undefined;
            const canQuickAttach =
              isLocal &&
              isMyTurn &&
              state.phase === 'main' &&
              !battle &&
              !state.pendingSearch &&
              !state.winnerId &&
              Boolean(selectedLocalUnit);

            return (
              <div className="flex w-full flex-col gap-1.5 rounded-xl border border-amber-500/30 bg-slate-950/65 p-2 sm:w-auto sm:min-w-[152px]">
                <div className="flex items-center justify-between gap-2 text-[9px] font-bold uppercase tracking-wide text-amber-300">
                  <span>DON!! Stack</span>
                  <span className="font-mono text-amber-200/80">{p.activeDon + p.restedDon + attachedDon}/{p.activeDon + p.restedDon + attachedDon + p.donDeckCount}</span>
                </div>
                <div className="grid grid-cols-3 gap-1 text-center font-mono text-[10px] sm:grid-cols-3">
                  <div className="rounded-lg border border-amber-400/50 bg-amber-500/20 px-1.5 py-1">
                    <div className="text-xs font-black text-amber-200">{p.activeDon}</div>
                    <div className="font-sans text-[8px] font-semibold text-amber-300/90">Ativos</div>
                  </div>
                  <div className="rounded-lg border border-slate-700 bg-slate-900/90 px-1.5 py-1">
                    <div className="text-xs font-black text-slate-300">{p.restedDon}</div>
                    <div className="font-sans text-[8px] font-semibold text-slate-400">Virados</div>
                  </div>
                  <div className="rounded-lg border border-slate-700/80 bg-slate-950 px-1.5 py-1">
                    <div className="text-xs font-black text-sky-300">{p.donDeckCount}</div>
                    <div className="font-sans text-[8px] font-semibold text-slate-400">Deck</div>
                  </div>
                </div>
                {attachedDon > 0 && (
                  <p className="text-center font-mono text-[9px] font-semibold text-amber-300/90">
                    {attachedDon} anexado(s) em campo
                  </p>
                )}
                {isLocal && (
                  <div className="space-y-1 border-t border-slate-800/80 pt-1.5">
                    <p className="truncate text-[9px] text-slate-400" title={targetDef?.name}>
                      Alvo: <strong className="text-amber-200">{targetDef?.name ?? 'Líder'}</strong>
                    </p>
                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        disabled={!canQuickAttach || p.activeDon < 1}
                        onClick={() =>
                          selectedLocalUnit &&
                          dispatch({ type: 'attach_don', targetInstanceId: selectedLocalUnit.instanceId, count: 1 })
                        }
                        className="rounded-md bg-amber-500/90 px-1.5 py-1 font-mono text-[10px] font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-35"
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        disabled={!canQuickAttach || p.activeDon < 2}
                        onClick={() =>
                          selectedLocalUnit &&
                          dispatch({ type: 'attach_don', targetInstanceId: selectedLocalUnit.instanceId, count: 2 })
                        }
                        className="rounded-md bg-amber-500/90 px-1.5 py-1 font-mono text-[10px] font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-35"
                      >
                        +2
                      </button>
                      <button
                        type="button"
                        disabled={!canQuickAttach || p.activeDon < 1}
                        onClick={() =>
                          selectedLocalUnit &&
                          dispatch({
                            type: 'attach_don',
                            targetInstanceId: selectedLocalUnit.instanceId,
                            count: p.activeDon,
                          })
                        }
                        className="rounded-md border border-amber-400/60 bg-amber-500/20 px-1.5 py-1 text-[10px] font-bold text-amber-100 hover:bg-amber-500/35 disabled:opacity-35"
                      >
                        Todos
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </section>
    );
  };

  const selectedBoardInst = selectedBoardId ? state.cards[selectedBoardId] : undefined;
  const selectedBoardDef = selectedBoardInst ? state.definitions[selectedBoardInst.code] : undefined;
  const selectedBoardAttackCheck =
    selectedBoardInst && selectedBoardInst.ownerId === playerId
      ? canCardAttack(state, playerId, selectedBoardInst)
      : { ok: false, reason: '' };

  const selectedHandInst = selectedHandId ? state.cards[selectedHandId] : undefined;
  const selectedHandDef = selectedHandInst ? state.definitions[selectedHandInst.code] : undefined;

  const trashOwner = trashOpenFor ? state.players[trashOpenFor] : null;

  return (
    <div className="mesa-root relative isolate flex h-dvh flex-col overflow-hidden">
      <PlaymatBackdrop game="onepiece" />
      <VisualPicker game="onepiece" />
      <LandscapeHint />
      {/* Slim 1-line Header (non-sticky on desktop) */}
      <header className="mesa-header sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/92 backdrop-blur lg:static">
        <div className="flex items-center justify-between gap-2 px-3 py-1.5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onLeave}
              aria-label="Sair da mesa"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-rose-400/50"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-xs font-bold text-slate-100">
              <span className="truncate">OPTCG · {roomId}</span>
              <span className="shrink-0 rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] text-rose-200">
                T{state.turnNumber}
              </span>
              <span className="hidden truncate text-[10px] font-normal text-slate-400 sm:inline">
                Ativo: <strong className="text-slate-200">{state.players[state.activePlayerId]?.name}</strong>
              </span>
            </div>
          </div>

          {/* Inline 5-phase stepper on desktop */}
          <div className="hidden items-center gap-1 lg:flex">
            {OP_PHASE_ORDER.map((ph) => (
              <span
                key={ph}
                className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                  state.phase === ph
                    ? 'bg-rose-500 text-white shadow'
                    : 'bg-slate-900/80 text-slate-500'
                }`}
              >
                {OP_PHASE_LABELS[ph]}
              </span>
            ))}
          </div>

          <div className="relative flex shrink-0 items-center gap-1.5">
            <GameTutorialButton game="onepiece" />
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Abrir chat e histórico"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:border-rose-400/50"
            >
              <MessageSquare className="h-4 w-4 text-rose-300" />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Mais opções"
              aria-expanded={menuOpen}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400/50"
            >
              <MoreVertical className="h-4 w-4" />
            </button>

            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setMenuOpen(false)}
                  aria-hidden="true"
                />
                <div
                  role="menu"
                  className="absolute top-10 right-0 z-50 w-56 rounded-xl border border-slate-700 bg-slate-950 p-1.5 shadow-2xl"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMuted(soundEngine.toggleMute());
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs text-slate-200 hover:bg-slate-900"
                  >
                    <span className="inline-flex items-center gap-2">
                      {muted ? <VolumeX className="h-4 w-4 text-slate-500" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
                      {muted ? 'Som silenciado' : 'Som ligado'}
                    </span>
                    <span className="text-[10px] text-slate-400">{muted ? 'OFF' : 'ON'}</span>
                  </button>

                  {hasBots && isHost && onSetBotDelay && onToggleBotsPause && (
                    <div className="my-1 border-t border-slate-800 pt-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => onToggleBotsPause()}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-slate-200 hover:bg-slate-900"
                      >
                        {botsPaused ? <Play className="h-4 w-4 text-amber-300" /> : <Pause className="h-4 w-4 text-sky-300" />}
                        {botsPaused ? 'Retomar Bots' : 'Pausar Bots'}
                      </button>
                      <div className="flex items-center justify-between gap-1 px-2.5 py-1.5">
                        <span className="text-[10px] text-slate-400">Velocidade:</span>
                        <div className="flex gap-1">
                          {[700, 1200, 2000].map((ms) => (
                            <button
                              key={ms}
                              type="button"
                              onClick={() => onSetBotDelay(ms)}
                              className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                                botDelayMs === ms ? 'bg-sky-500/30 text-sky-200' : 'bg-slate-900 text-slate-400 hover:text-white'
                              }`}
                            >
                              {(ms / 1000).toFixed(1)}s
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setRulesOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg border-t border-slate-800 px-2.5 py-2 text-xs text-slate-200 hover:bg-slate-900"
                  >
                    <HelpCircle className="h-4 w-4 text-emerald-300" />
                    Regras rápidas OPTCG
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Compact mobile phase stepper (< lg) */}
        <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-800/60 px-3 py-1 lg:hidden">
          {OP_PHASE_ORDER.map((ph) => (
            <span
              key={ph}
              className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                state.phase === ph
                  ? 'bg-rose-500 text-white shadow'
                  : 'bg-slate-900/80 text-slate-500'
              }`}
            >
              {OP_PHASE_LABELS[ph]}
            </span>
          ))}
        </div>
      </header>

      {/* Winner Banner */}
      {state.winnerId && (
        <div className="flex flex-wrap items-center justify-center gap-3 border-b border-amber-500/40 bg-amber-500/20 px-4 py-2 text-center text-sm font-bold text-amber-200">
          <span>🏆 Fim de partida! Vencedor: {state.players[state.winnerId]?.name}</span>
          {onRematch && (
            <button type="button" onClick={onRematch} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500">
              <RotateCcw className="h-3.5 w-3.5" /> Jogar de novo
            </button>
          )}
          <button type="button" onClick={onLeave} className="rounded-lg border border-amber-400/50 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/20">
            Voltar ao início
          </button>
        </div>
      )}

      {/* Optional Opening Mulligan Banner */}
      {!localPlayer.mulliganResolved && !state.winnerId && (
        <div className="flex flex-wrap items-center justify-center gap-3 border-b border-sky-500/35 bg-sky-950/50 px-3 py-2 text-xs text-sky-100">
          <span>Mão inicial (5 cartas). Mulligan opcional 1× — a Vida entra depois da decisão.</span>
          <button
            type="button"
            onClick={() => dispatch({ type: 'mulligan' })}
            className="rounded-lg bg-sky-500 px-3 py-1 font-bold text-slate-950 hover:bg-sky-400"
          >
            Mulligan (1×)
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: 'keep_hand' })}
            className="rounded-lg border border-sky-400/50 bg-slate-900 px-3 py-1 font-semibold text-sky-100"
          >
            Manter mão
          </button>
        </div>
      )}

      {/* Toast */}
      {(toastText || ephemeralToast || lastReaction) && (
        <div className="pointer-events-none fixed top-24 left-1/2 z-40 max-w-[92vw] -translate-x-1/2">
          <div className="truncate rounded-full border border-rose-400/40 bg-slate-950/95 px-4 py-1.5 text-xs font-medium text-slate-100 shadow-2xl">
            {lastReaction ? `${lastReaction.senderName} reagiu ${lastReaction.emoji}` : toastText ?? ephemeralToast}
          </div>
        </div>
      )}

      {/* Main 1x1 Arena */}
      <main className="mesa-main mx-auto flex w-full max-w-[1440px] min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-2.5 sm:p-3">
        {opponent && renderPlayerArea(opponent, false)}

        {/* Active Attack Target Picker Banner */}
        {attackingFromId && (
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-rose-400/60 bg-rose-950/45 px-3 py-2 text-xs text-rose-100">
            <Swords className="h-4 w-4 text-rose-300" />
            <span>Escolha o alvo do ataque (Líder ou Character virado do oponente):</span>
            <button
              type="button"
              onClick={() => setAttackingFromId(null)}
              className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200"
            >
              Cancelar
            </button>
          </div>
        )}

        {/* Replace Character Banner when 5 slots are full */}
        {pendingReplacePlayId && (
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-amber-400/60 bg-amber-950/45 px-3 py-2 text-xs text-amber-100">
            <span>Limite de 5 Characters atingido! Clique em um Character seu para enviar ao Trash.</span>
            <button
              type="button"
              onClick={() => setPendingReplacePlayId(null)}
              className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200"
            >
              Cancelar
            </button>
          </div>
        )}

        {/* Battle Window Panel (Blocker / Counter / Trigger) */}
        {battle && (() => {
          const att = state.cards[battle.attackerInstanceId];
          const attDef = att ? state.definitions[att.code] : undefined;
          const tgt = state.cards[battle.targetInstanceId];
          const tgtDef = tgt ? state.definitions[tgt.code] : undefined;
          const attPwr = att && attDef ? getEffectivePower(state, att, attDef) : 0;
          const defPwr = tgt && tgtDef ? getEffectivePower(state, tgt, tgtDef) : 0;

          const counterCandidates = localPlayer.zones.hand
            .map((cid) => ({ cid, inst: state.cards[cid], def: state.cards[cid] ? state.definitions[state.cards[cid].code] : undefined }))
            .filter((x): x is { cid: string; inst: OpCardInstance; def: OpCardDefinition } => {
              if (!x.inst || !x.def) return false;
              const def = x.def;
              if (def.category === 'event') {
                if (getOpCounterEventPower(def) <= 0 || localPlayer.activeDon < def.cost) return false;
                if (def.counterEventTargetName && tgtDef?.name !== def.counterEventTargetName) return false;
                if (
                  def.counterEventTargetTraitIncludes &&
                  !tgtDef?.traits.some((t) => t.toLowerCase().includes(def.counterEventTargetTraitIncludes!.toLowerCase()))
                ) return false;
                if (
                  def.counterEventDonMinus &&
                  getOpDonOnField(state, playerId) - def.cost < def.counterEventDonMinus
                ) return false;
                return true;
              }
              return getOpHandCounterValue(state, playerId, def) > 0;
            });

          const triggerInst = battle.triggerCardInstanceId ? state.cards[battle.triggerCardInstanceId] : undefined;
          const triggerDef = triggerInst ? state.definitions[triggerInst.code] : undefined;

          return (
            <div className="mesa-panel rounded-2xl border-amber-400/60 bg-slate-950/95 p-3.5 shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                  <Swords className="h-4 w-4 text-rose-400" />
                  <span>
                    Batalha: {attDef?.name ?? '?'} ({attPwr}) vs {tgtDef?.name ?? '?'} ({defPwr})
                  </span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] uppercase text-sky-300">
                    {battle.step}
                  </span>
                </div>
                {battle.counterPowerAdded > 0 && (
                  <span className="text-[11px] font-bold text-emerald-300">
                    Counter acumulado: +{battle.counterPowerAdded}
                  </span>
                )}
              </div>

              {!isDefendingBattle ? (
                <p className="mt-2 text-xs text-slate-400">
                  Aguardando resposta de defesa ({state.players[battle.defenderPlayerId]?.name})...
                </p>
              ) : battle.step === 'blocker' ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-200">Declarar Blocker:</span>
                  {legalBlockers.map((b) => {
                    const bd = state.definitions[b.code];
                    return (
                      <button
                        key={b.instanceId}
                        type="button"
                        onClick={() => dispatch({ type: 'declare_blocker', blockerInstanceId: b.instanceId })}
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-500/25 px-3 py-1.5 text-xs font-bold text-sky-100 ring-1 ring-sky-400/60 hover:bg-sky-500/40"
                      >
                        <Shield className="h-3.5 w-3.5" /> {bd?.name} ({bd?.power})
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'declare_blocker', blockerInstanceId: null })}
                    className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    Não bloquear
                  </button>
                </div>
              ) : battle.step === 'counter' ? (() => {
                const selectedSet = new Set(selectedCounterIds);
                let stagedDonCost = 0;
                let stagedCounterPower = 0;
                for (const cid of selectedCounterIds) {
                  const found = counterCandidates.find((c) => c.cid === cid);
                  if (!found) continue;
                  if (found.def.category === 'event') {
                    stagedDonCost += found.def.cost;
                    stagedCounterPower += getOpCounterEventPower(found.def);
                  } else {
                    stagedCounterPower += getOpHandCounterValue(state, playerId, found.def);
                  }
                }
                const baseDef = defPwr - battle.counterPowerAdded;
                const totalAdded = battle.counterPowerAdded + stagedCounterPower;
                const projectedDef = baseDef + totalAdded;
                const isDefended = projectedDef > attPwr;
                const gapNeeded = Math.max(0, attPwr + 1000 - projectedDef);
                const remainingDon = Math.max(0, localPlayer.activeDon - stagedDonCost);

                const toggleCounterCard = (cid: string) => {
                  setSelectedCounterIds((prev) =>
                    prev.includes(cid) ? prev.filter((id) => id !== cid) : [...prev, cid],
                  );
                };

                const confirmStagedCounters = () => {
                  for (const cid of selectedCounterIds) {
                    dispatch({ type: 'use_counter', cardInstanceId: cid });
                  }
                  setSelectedCounterIds([]);
                  dispatch({ type: 'pass_counter' });
                };

                return (
                  <div className="mt-2.5 space-y-2.5">
                    <div
                      className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                        isDefended
                          ? 'border-emerald-400/60 bg-emerald-950/40 text-emerald-200'
                          : 'border-rose-400/50 bg-rose-950/35 text-rose-100'
                      }`}
                    >
                      Sua defesa:{' '}
                      <span className="font-mono">
                        {baseDef} + {totalAdded} = {projectedDef}
                      </span>{' '}
                      vs Ataque <span className="font-mono">{attPwr}</span> —{' '}
                      {isDefended ? (
                        <span className="text-emerald-300">Defendido!</span>
                      ) : (
                        <span className="text-rose-300">Faltam +{gapNeeded} para defender</span>
                      )}
                      {stagedDonCost > 0 && (
                        <span className="ml-2 text-[10px] font-normal text-amber-200">
                          (DON!! usados: {stagedDonCost}/{localPlayer.activeDon})
                        </span>
                      )}
                    </div>

                    {counterCandidates.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {counterCandidates.map(({ cid, def }) => {
                          const isSelected = selectedSet.has(cid);
                          const isEvent = def.category === 'event';
                          const bonus = isEvent ? getOpCounterEventPower(def) : getOpHandCounterValue(state, playerId, def);
                          const unaffordable = !isSelected && isEvent && def.cost > remainingDon;
                          return (
                            <button
                              key={cid}
                              type="button"
                              aria-pressed={isSelected}
                              disabled={unaffordable}
                              onClick={() => toggleCounterCard(cid)}
                              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-35 ${
                                isSelected
                                  ? 'bg-emerald-500 text-slate-950 ring-2 ring-emerald-200 shadow'
                                  : 'bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/50 hover:bg-sky-500/35'
                              }`}
                            >
                              {isSelected ? '✓ ' : ''}
                              {def.name} (+{bonus}
                              {isEvent ? ` · ${def.cost} DON` : ''})
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400">
                        Nenhuma carta com Counter disponível na mão.
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedCounterIds.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={confirmStagedCounters}
                            className="rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                          >
                            Confirmar Counter (+{stagedCounterPower}) e Resolver
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedCounterIds([])}
                            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                          >
                            Limpar seleção
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCounterIds([]);
                          dispatch({ type: 'pass_counter' });
                        }}
                        className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                      >
                        {defPwr > attPwr
                          ? 'Defender com Sucesso (Fechar Batalha)'
                          : tgtDef?.category === 'leader'
                            ? 'Não usar Counter / Sofrer Dano'
                            : `Não usar Counter / ${tgtDef?.name ?? 'Character'} é K.O.`}
                      </button>
                    </div>
                  </div>
                );
              })() : (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  <span className="text-xs text-amber-100">
                    Trigger revelado: <strong>{triggerDef?.name}</strong> — {triggerDef?.triggerText}
                    {triggerDef && !hasOpTriggerEffect(triggerDef)
                      ? ' (sem efeito mapeado — a carta vai pra sua mão)'
                      : ''}
                  </span>
                  {triggerDef && hasOpTriggerEffect(triggerDef) && (
                    <button
                      type="button"
                      onClick={() => dispatch({ type: 'resolve_trigger', activate: true })}
                      className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                    >
                      Ativar Trigger
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'resolve_trigger', activate: false })}
                    className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    Adicionar à mão
                  </button>
                </div>
              )}
            </div>
          );
        })()}

        {renderPlayerArea(localPlayer, true)}
      </main>

      {/* Hand + Context Actions + Bottom Turn Controls */}
      <footer className="mesa-hand shrink-0 border-t border-slate-800/90 bg-slate-950/94 px-3 pt-2 pb-3 backdrop-blur">
        {/* Selected Board Card Context Actions */}
        {selectedBoardInst && selectedBoardDef && (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-slate-900 px-3 py-1.5 text-xs">
            <span className="font-bold text-amber-300">
              {selectedBoardDef.name}
              {selectedBoardDef.category !== 'stage' &&
                ` (${getEffectivePower(state, selectedBoardInst, selectedBoardDef)} poder · +${selectedBoardInst.attachedDon} DON!!)`}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedBoardDef.category !== 'stage' && (
              <button
                type="button"
                disabled={!isMyTurn || state.phase !== 'main' || localPlayer.activeDon < 1 || Boolean(battle)}
                onClick={() => dispatch({ type: 'attach_don', targetInstanceId: selectedBoardInst.instanceId, count: 1 })}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 disabled:opacity-40"
              >
                <Plus className="h-3 w-3" /> Anexar DON!! (+1000)
              </button>
              )}
              {getActivateMainAbilities(selectedBoardDef).map((ab) => {
                const check = canActivateMainAbility(state, playerId, selectedBoardInst, ab);
                return (
                  <button
                    key={ab.id}
                    type="button"
                    disabled={!check.ok}
                    onClick={() => handleActivateAbility(selectedBoardInst.instanceId, ab.id)}
                    title={check.reason ?? ab.label ?? 'Activate: Main'}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-500/25 px-2.5 py-1 text-[11px] font-bold text-sky-100 ring-1 ring-sky-400/50 hover:bg-sky-500/40 disabled:opacity-40"
                  >
                    <Zap className="h-3 w-3 text-amber-300" />
                    {ab.label ?? 'Activate: Main'}
                  </button>
                );
              })}
              {selectedBoardDef.category !== 'stage' && (
              <button
                type="button"
                disabled={!selectedBoardAttackCheck.ok}
                onClick={() => {
                  if (state.mode === 'goldfish') {
                    dispatch({
                      type: 'declare_attack',
                      attackerInstanceId: selectedBoardInst.instanceId,
                      targetInstanceId: selectedBoardInst.instanceId,
                    });
                    setSelectedBoardId(null);
                  } else {
                    setAttackingFromId(selectedBoardInst.instanceId);
                  }
                }}
                title={selectedBoardAttackCheck.reason ?? 'Declarar ataque'}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-40"
              >
                <Swords className="h-3 w-3" /> Atacar
              </button>
              )}
              {!selectedBoardAttackCheck.ok && selectedBoardAttackCheck.reason && (
                <span className="text-[10px] text-slate-400">{selectedBoardAttackCheck.reason}</span>
              )}
            </div>
          </div>
        )}

        {/* Selected Hand Card Context Actions */}
        {selectedHandInst && selectedHandDef && (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/40 bg-slate-900 px-3 py-1.5 text-xs">
            <span className="font-bold text-sky-200">
              {selectedHandDef.name} (Custo {selectedHandDef.cost})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setInspectCard({ def: selectedHandDef, inst: selectedHandInst })}
                className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200"
              >
                Zoom
              </button>
              <button
                type="button"
                disabled={
                  !isMyTurn ||
                  state.phase !== 'main' ||
                  Boolean(battle) ||
                  localPlayer.activeDon < selectedHandDef.cost ||
                  isOpCounterOnlyEvent(selectedHandDef)
                }
                onClick={() => handlePlayFromHand(selectedHandInst.instanceId)}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1 text-[11px] font-bold text-slate-950 disabled:opacity-40"
              >
                <Play className="h-3 w-3" /> Jogar ({selectedHandDef.cost} DON!!)
              </button>
            </div>
          </div>
        )}

        {/* Hand Cards */}
        <div className="flex items-end gap-1.5 overflow-x-auto overflow-y-hidden px-1 pt-1 pb-2">
          {localPlayer.zones.hand.length === 0 ? (
            <p className="w-full py-4 text-center text-xs text-slate-500">Mão vazia.</p>
          ) : (
            localPlayer.zones.hand.map((cid) => {
              const inst = state.cards[cid];
              const def = inst ? state.definitions[inst.code] : undefined;
              if (!inst || !def) return null;
              return (
                <OpCardFace
                  key={cid}
                  def={def}
                  inst={inst}
                  size="sm"
                  selected={selectedHandId === cid}
                  onClick={() => {
                    setSelectedHandId((prev) => (prev === cid ? null : cid));
                    setSelectedBoardId(null);
                  }}
                  onDoubleClick={() => handlePlayFromHand(cid)}
                  onInspect={() => setInspectCard({ def, inst })}
                  onMouseEnter={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    handleHover({ def, inst, anchorX: rect.left + rect.width / 2 });
                  }}
                  onMouseLeave={() => handleHover(null)}
                />
              );
            })
          )}
        </div>

        {/* Centered Scrollable Bottom Action Bar */}
        <div className="mt-1 flex items-center justify-center gap-2 overflow-x-auto border-t border-slate-800/80 pt-2">
          <button
            type="button"
            disabled={!state.canUndo}
            onClick={() => dispatch({ type: 'undo' })}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400/50 disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Desfazer
          </button>
          <button
            type="button"
            disabled={!isMyTurn || Boolean(battle) || Boolean(state.winnerId) || !localPlayer.mulliganResolved}
            onClick={() => dispatch({ type: 'advance_phase' })}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/20 px-4 py-2 text-xs font-bold text-rose-100 hover:bg-rose-500/35 disabled:opacity-40"
          >
            Passar fase <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!isMyTurn || Boolean(battle) || Boolean(state.winnerId) || !localPlayer.mulliganResolved}
            onClick={() => dispatch({ type: 'pass_turn' })}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
          >
            <SkipForward className="h-4 w-4" /> Passar turno
          </button>
        </div>
      </footer>

      {/* Desktop fixed hover preview */}
      {hoverInfo && !inspectCard && (
        <OpHoverPreview
          def={hoverInfo.def}
          inst={hoverInfo.inst}
          effectivePower={hoverInfo.inst ? getEffectivePower(state, hoverInfo.inst, hoverInfo.def) : undefined}
          side={hoverInfo.side}
        />
      )}

      {/* Private Search Top Modal (only visible to searching player) */}
      {state.pendingSearch && state.pendingSearch.playerId === playerId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Busca privada no topo do deck"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
        >
          <div className="mesa-panel flex max-h-[86vh] w-full max-w-3xl flex-col gap-3 rounded-2xl border-amber-400/50 p-5">
            <div>
              <h2 className="text-base font-extrabold text-amber-300">
                Busca Privada no Topo ({state.pendingSearch.sourceCardName})
              </h2>
              <p className="text-xs text-slate-300">
                Somente você vê estas cartas. Escolha até {state.pendingSearch.picksRemaining ?? 1}{' '}
                carta(s) elegível(is) (
                <strong className="text-amber-200">{state.pendingSearch.filterLabel}</strong>) para
                a mão; o restante irá para o fundo do deck.
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-3 overflow-y-auto py-2">
              {state.pendingSearch.cardIds.map((cid) => {
                const inst = state.cards[cid];
                const def = inst ? state.definitions[inst.code] : undefined;
                if (!inst || !def) return null;
                const eligible = state.pendingSearch!.eligibleCardIds.includes(cid);
                return (
                  <div
                    key={cid}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 ${
                      eligible
                        ? 'border-emerald-400/60 bg-emerald-950/25'
                        : 'border-slate-800 bg-slate-950/50 opacity-50'
                    }`}
                  >
                    <OpCardFace
                      def={def}
                      inst={{ ...inst, rested: false }}
                      size="md"
                      onClick={() => {
                        if (eligible) dispatch({ type: 'resolve_search', chosenCardInstanceId: cid });
                      }}
                      onInspect={() => setInspectCard({ def, inst })}
                    />
                    {eligible ? (
                      <button
                        type="button"
                        onClick={() => dispatch({ type: 'resolve_search', chosenCardInstanceId: cid })}
                        className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[10px] font-bold text-slate-950 hover:bg-emerald-400"
                      >
                        Pegar
                      </button>
                    ) : (
                      <span className="text-[10px] text-slate-500">Não elegível</span>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => dispatch({ type: 'resolve_search', chosenCardInstanceId: null })}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 py-2 text-xs font-bold text-slate-200 hover:border-amber-400/50"
            >
              Nenhuma (enviar todas ao fundo do deck)
            </button>
          </div>
        </div>
      )}

      {/* Clean Effect Target Picker Modal */}
      {pendingTargetPick && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Escolher alvo para ${pendingTargetPick.sourceName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
          onClick={() => setPendingTargetPick(null)}
        >
          <div
            className="mesa-panel flex max-h-[80vh] w-full max-w-lg flex-col gap-3 rounded-2xl border-amber-400/50 p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-amber-300">{pendingTargetPick.sourceName}</h2>
                <p className="text-xs text-slate-300">{pendingTargetPick.label}</p>
              </div>
              <button
                type="button"
                onClick={() => setPendingTargetPick(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-1.5 overflow-y-auto">
              {pendingTargetPick.targets.map((t) => {
                const td = state.definitions[t.code];
                if (!td) return null;
                const owner = state.players[t.ownerId]?.name ?? t.ownerId;
                return (
                  <button
                    key={t.instanceId}
                    type="button"
                    onClick={() => {
                      if (pendingTargetPick.kind === 'play') {
                        dispatch({
                          type: 'play_card',
                          cardInstanceId: pendingTargetPick.cardInstanceId,
                          replaceInstanceId: pendingTargetPick.replaceInstanceId,
                          targetInstanceId: t.instanceId,
                        });
                        setSelectedHandId(null);
                      } else {
                        dispatch({
                          type: 'activate_effect',
                          cardInstanceId: pendingTargetPick.cardInstanceId,
                          effectId: pendingTargetPick.effectId,
                          targetInstanceId: t.instanceId,
                        });
                      }
                      setPendingTargetPick(null);
                    }}
                    className="flex items-center justify-between rounded-xl border border-slate-700 bg-slate-950/75 px-3 py-2 text-left text-xs transition hover:border-amber-400 hover:bg-slate-900"
                  >
                    <div>
                      <p className="font-bold text-white">{td.name}</p>
                      <p className="text-[10px] text-slate-400">
                        {owner} • {t.rested ? 'Virado (Rested)' : 'Ativo'} • Custo {td.cost}
                      </p>
                    </div>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs font-bold text-amber-200">
                      {getEffectivePower(state, t, td)}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setPendingTargetPick(null)}
              className="rounded-xl border border-slate-700 bg-slate-900 py-2 text-xs font-semibold text-slate-300"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Touch / Click Inspect Modal */}
      {inspectCard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Inspecionar ${inspectCard.def.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onClick={() => setInspectCard(null)}
        >
          <div
            className="mesa-panel relative flex max-h-[90vh] w-full max-w-xl flex-col gap-4 overflow-y-auto rounded-2xl p-5 sm:flex-row"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setInspectCard(null)}
              className="absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300"
            >
              <X className="h-4 w-4" />
            </button>
            <OpCardFace
              def={inspectCard.def}
              inst={inspectCard.inst ? { ...inspectCard.inst, rested: false } : undefined}
              effectivePower={inspectCard.inst ? getEffectivePower(state, inspectCard.inst, inspectCard.def) : undefined}
              size="lg"
            />
            <div className="flex flex-1 flex-col gap-2 pr-6 text-sm">
              <h2 className="text-xl font-extrabold text-white">{inspectCard.def.name}</h2>
              <p className="text-xs text-amber-300">
                {inspectCard.def.code} · {inspectCard.def.category.toUpperCase()} · {inspectCard.def.colors.join('/')}
              </p>
              <p className="text-xs text-slate-400">{inspectCard.def.traits.join(' / ')}</p>
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3 text-xs leading-relaxed text-slate-200">
                {inspectCard.def.effectText || 'Sem efeito.'}
              </div>
              {inspectCard.def.triggerText && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                  {inspectCard.def.triggerText}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Trash Modal */}
      {trashOwner && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Trash de ${trashOwner.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onClick={() => setTrashOpenFor(null)}
        >
          <div
            className="mesa-panel flex max-h-[82vh] w-full max-w-2xl flex-col rounded-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-100">
                Trash — {trashOwner.name} ({trashOwner.zones.trash.length})
              </h2>
              <button type="button" onClick={() => setTrashOpenFor(null)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            {trashOwner.zones.trash.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">Nenhuma carta no Trash.</p>
            ) : (
              <div className="flex flex-wrap gap-2 overflow-y-auto">
                {trashOwner.zones.trash.map((cid) => {
                  const inst = state.cards[cid];
                  const def = inst ? state.definitions[inst.code] : undefined;
                  if (!inst || !def) return null;
                  return (
                    <OpCardFace
                      key={cid}
                      def={def}
                      inst={inst}
                      size="sm"
                      onClick={() => setInspectCard({ def, inst })}
                      onInspect={() => setInspectCard({ def, inst })}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Rules / Legend Modal */}
      {rulesOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Regras rápidas de One Piece Card Game"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onClick={() => setRulesOpen(false)}
        >
          <div
            className="mesa-panel flex max-h-[82vh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-2xl p-5 text-xs text-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-amber-300">Regras rápidas OPTCG</h2>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                aria-label="Fechar regras"
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="list-disc space-y-1.5 pl-4 text-slate-300">
              <li><strong>Turno 1:</strong> O 1º jogador ganha apenas +1 DON!!, não compra carta e não pode atacar.</li>
              <li><strong>Fases:</strong> Refresh → Draw → DON!! (+2/turno, máx. 10) → Main → End.</li>
              <li><strong>DON!! anexados:</strong> Cada DON!! anexado dá <strong>+1000 poder</strong> apenas no seu turno.</li>
              <li><strong>Limite de campo:</strong> Até 5 Characters e 1 Stage.</li>
              <li><strong>Combate:</strong> Blocker → Counter (múltiplas cartas ou Events) → Dano (poder ataque ≥ poder defesa).</li>
              <li><strong>Atalhos:</strong> Use <kbd className="rounded bg-slate-800 px-1">Esc</kbd> para fechar modais ou menus.</li>
            </ul>
          </div>
        </div>
      )}

      <ChatDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        chat={chat}
        log={state.log}
        onSendChat={onSendChat}
        onSendReaction={onSendReaction}
      />
    </div>
  );
}
