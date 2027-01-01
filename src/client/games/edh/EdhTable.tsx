import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronRight,
  Info,
  Layers,
  MessageSquare,
  MoreVertical,
  Pause,
  Play,
  RotateCcw,
  Shield,
  SkipForward,
  Swords,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FanContentFooter } from '../../components/FanContentFooter.tsx';
import { CardVisual } from '../../components/CardVisual.tsx';
import {
  fetchCardsByIdentifiers,
  getCachedCardDefinition,
} from '../../lib/scryfallClient.ts';
import { soundEngine } from '../../lib/sound.ts';
import { canCreatureAttack, previewCombatOutcome } from '../../../shared/games/edh/combat.ts';
import {
  getLegalSpellTargets,
  getSpellTargetRequirement,
  getTargetDisplayName,
  type LegalTargetOption,
  type SpellTargetRequirement,
} from '../../../shared/games/edh/effects.ts';
import { getFormatConfig } from '../../../shared/games/edh/formats.ts';
import { computeAutoTapPlan } from '../../../shared/games/edh/mana.ts';
import { getCommanderTaxExtraCost, getEffectiveCardStats } from '../../../shared/games/edh/rules.ts';
import {
  hasWebpImages,
  mergeScryfallCardData,
  normalizeCardId,
  type ScryfallIdentifier,
} from '../../../shared/games/edh/scryfall.ts';
import {
  TURN_PHASE_LABELS,
  TURN_PHASE_ORDER,
  ZONE_LABELS,
  type CardDefinition,
  type CardInstance,
  type EdhAction,
  type EdhGameState,
  type PlayerState,
  type SanitizedEdhState,
  type ZoneName,
} from '../../../shared/games/edh/types.ts';
import type { ChatMessage, ReactionEvent } from '../../../shared/platform/types.ts';
import { abilityTargetRequirement, getAbilityUiState } from './abilityUi.ts';
import { CardHoverPreview, CardZoomModal } from './CardZoomModal.tsx';
import { ChatDrawer } from './ChatDrawer.tsx';
import { PlaymatBackdrop, VisualPicker } from '../../components/Playmat.tsx';
import { LandscapeHint } from '../../components/LandscapeHint.tsx';
import { GameTutorialButton } from '../../components/GameTutorial.tsx';
import { HandBar } from './HandBar.tsx';
import { ScryModal, TargetSelectionModal, TokenModal, TutorModal, ZoneModal } from './Modals.tsx';
import { PlayerBoard } from './PlayerBoard.tsx';

interface EdhTableProps {
  roomId: string;
  state: SanitizedEdhState;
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
  onAction: (action: EdhAction) => void;
  onSendChat: (text: string) => void;
  onSendReaction: (emoji: string) => void;
  onLeave: () => void;
}

export function EdhTable({
  roomId,
  state,
  playerId,
  chat,
  lastReaction,
  toastText,
  botDelayMs = 1200,
  botsPaused = false,
  hasBots = false,
  isHost = false,
  onSetBotDelay,
  onToggleBotsPause,
  onAction,
  onSendChat,
  onSendReaction,
  onLeave,
}: EdhTableProps) {
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [attachingSourceId, setAttachingSourceId] = useState<string | null>(null);
  const [zoomCard, setZoomCard] = useState<{ def: CardDefinition; inst: CardInstance } | null>(null);
  const [hoverCard, setHoverCard] = useState<{
    def: CardDefinition;
    inst: CardInstance;
    side: 'left' | 'right';
  } | null>(null);
  const hoverCardRef = useRef(hoverCard);
  hoverCardRef.current = hoverCard;
  const hoverDelayTimerRef = useRef<number | null>(null);
  const inFlightPlayRef = useRef<Map<string, number>>(new Map());
  const [openZone, setOpenZone] = useState<{ ownerId: string; zone: ZoneName } | null>(null);
  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showFooterInfo, setShowFooterInfo] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const headerMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!headerMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target as Node)) {
        setHeaderMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHeaderMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [headerMenuOpen]);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [hydratedDefs, setHydratedDefs] = useState<Record<string, CardDefinition>>({});
  const attemptedDefIdsRef = useRef<Set<string>>(new Set());

  const effectiveDefinitions = useMemo<Record<string, CardDefinition>>(() => {
    const merged: Record<string, CardDefinition> = { ...state.definitions };
    for (const [id, def] of Object.entries(merged)) {
      if (hasWebpImages(def)) continue;
      const localHydrated = hydratedDefs[id];
      if (localHydrated && hasWebpImages(localHydrated)) {
        merged[id] = mergeScryfallCardData(localHydrated, def);
        continue;
      }
      const cached = getCachedCardDefinition(def.name) ?? getCachedCardDefinition(id);
      if (cached) {
        merged[id] = mergeScryfallCardData(cached, def);
      }
    }
    return merged;
  }, [state.definitions, hydratedDefs]);

  const effectiveState = useMemo<SanitizedEdhState>(
    () => ({ ...state, definitions: effectiveDefinitions }),
    [state, effectiveDefinitions],
  );

  // Hydrate any non-token definitions still missing WebP art (e.g., online rooms / bot decks)
  useEffect(() => {
    const missing: Array<{ id: string; def: CardDefinition }> = [];
    for (const [id, def] of Object.entries(effectiveDefinitions)) {
      if (hasWebpImages(def)) continue;
      if (id.startsWith('token-') || def.typeLine.startsWith('Token')) continue;
      if (attemptedDefIdsRef.current.has(id)) continue;
      attemptedDefIdsRef.current.add(id);
      missing.push({ id, def });
    }
    if (missing.length === 0) return;

    let cancelled = false;
    const seenNames = new Set<string>();
    const identifiers: ScryfallIdentifier[] = [];
    for (const { def } of missing) {
      const key = normalizeCardId(def.name);
      if (seenNames.has(key)) continue;
      seenNames.add(key);
      identifiers.push({ name: def.name });
    }

    void fetchCardsByIdentifiers(identifiers).then(({ cards }) => {
      if (cancelled) return;
      const updates: Record<string, CardDefinition> = {};
      for (const { id, def } of missing) {
        const fetched = cards.get(normalizeCardId(def.name)) ?? cards.get(id);
        if (fetched && !fetched.isFallback && hasWebpImages(fetched)) {
          updates[id] = mergeScryfallCardData(fetched, def);
        }
      }
      if (Object.keys(updates).length > 0) {
        setHydratedDefs((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [effectiveDefinitions]);

  // Ephemeral floating mobile/desktop toast (auto-dismiss 2.8s)
  const [ephemeralToast, setEphemeralToast] = useState<string | null>(null);
  const [localNoticeToast, setLocalNoticeToast] = useState<string | null>(null);
  const localToastTimerRef = useRef<number | null>(null);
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
      if (localToastTimerRef.current !== null) {
        window.clearTimeout(localToastTimerRef.current);
      }
      if (hoverDelayTimerRef.current !== null) {
        window.clearTimeout(hoverDelayTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    inFlightPlayRef.current.clear();
  }, [state]);

  const handleHoverCard = (
    info: { def: CardDefinition; inst: CardInstance; anchorX: number } | null,
  ) => {
    if (hoverDelayTimerRef.current !== null) {
      window.clearTimeout(hoverDelayTimerRef.current);
      hoverDelayTimerRef.current = null;
    }
    if (!info) {
      setHoverCard(null);
      return;
    }
    if (
      typeof window === 'undefined' ||
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return;
    }
    const side: 'left' | 'right' = info.anchorX < window.innerWidth / 2 ? 'right' : 'left';
    const next = { def: info.def, inst: info.inst, side };
    if (hoverCardRef.current) {
      setHoverCard(next);
    } else {
      hoverDelayTimerRef.current = window.setTimeout(() => {
        hoverDelayTimerRef.current = null;
        setHoverCard(next);
      }, 120);
    }
  };

  const showLocalNotice = (text: string) => {
    setLocalNoticeToast(text);
    if (localToastTimerRef.current !== null) {
      window.clearTimeout(localToastTimerRef.current);
    }
    localToastTimerRef.current = window.setTimeout(() => setLocalNoticeToast(null), 3200);
  };

  // Pending spell target selection modal state
  const [pendingSpellTarget, setPendingSpellTarget] = useState<{
    cardInstanceId: string;
    def: CardDefinition;
    requirement: SpellTargetRequirement;
    legalTargets: LegalTargetOption[];
    autoPay: boolean;
    manualOverride: boolean;
  } | null>(null);

  // Pending activated-ability target selection (same modal as spells)
  const [pendingAbilityTarget, setPendingAbilityTarget] = useState<{
    cardInstanceId: string;
    abilityIndex: number;
    def: CardDefinition;
    requirement: SpellTargetRequirement;
    legalTargets: LegalTargetOption[];
  } | null>(null);

  // Hand drag-and-drop state (Pointer Events)
  const [dragState, setDragState] = useState<{
    cardInstanceId: string;
    def: CardDefinition;
    inst: CardInstance;
    x: number;
    y: number;
  } | null>(null);
  const dragStateRef = useRef<typeof dragState>(null);
  const [hoveredDropZone, setHoveredDropZone] = useState<'battlefield' | 'graveyard' | null>(null);

  // Combat selection state (attackerId -> defenderPlayerId)
  const [pendingAttackers, setPendingAttackers] = useState<Map<string, string>>(new Map());
  const [pickingAttackerId, setPickingAttackerId] = useState<string | null>(null);
  const [attackDefenderId, setAttackDefenderId] = useState<string>('');
  const [pendingBlockers, setPendingBlockers] = useState<Map<string, string>>(new Map());
  const [activeBlockTargetAttackerId, setActiveBlockTargetAttackerId] = useState<string | null>(null);

  const localPlayer = state.players[playerId];
  const isMyTurn = state.activePlayerId === playerId;
  const incomingAttackers = useMemo(
    () => (state.combat?.attackers ?? []).filter((a) => a.defenderPlayerId === playerId),
    [state.combat, playerId],
  );
  const isAttackedByCombat = Boolean(
    state.phase === 'combat_blockers' &&
      incomingAttackers.length > 0 &&
      state.combat &&
      !state.combat.defendersReady.includes(playerId),
  );

  const livingOpponents = useMemo(
    () =>
      state.turnOrder
        .filter((pid) => pid !== playerId)
        .map((pid) => state.players[pid])
        .filter((p) => Boolean(p) && !p.eliminated),
    [state.turnOrder, state.players, playerId],
  );

  useEffect(() => {
    if (livingOpponents.length === 0) {
      setAttackDefenderId('');
      return;
    }
    const stillValid = livingOpponents.some((o) => o.playerId === attackDefenderId);
    if (!attackDefenderId || !stillValid) {
      setAttackDefenderId(livingOpponents[0].playerId);
    }
  }, [attackDefenderId, livingOpponents]);

  useEffect(() => {
    if (state.phase !== 'combat_attackers') {
      setPendingAttackers(new Map());
      setPickingAttackerId(null);
    } else {
      const livingIds = new Set(livingOpponents.map((o) => o.playerId));
      setPendingAttackers((prev) => {
        let changed = false;
        const next = new Map<string, string>();
        for (const [attId, defId] of prev.entries()) {
          const card = state.cards[attId];
          if (card && card.zone === 'battlefield' && card.controllerId === playerId && !card.tapped && livingIds.has(defId)) {
            next.set(attId, defId);
          } else {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      if (pickingAttackerId) {
        const card = state.cards[pickingAttackerId];
        if (!card || card.zone !== 'battlefield' || card.controllerId !== playerId || card.tapped) {
          setPickingAttackerId(null);
        }
      }
    }
    if (state.phase !== 'combat_blockers') {
      setPendingBlockers(new Map());
      setActiveBlockTargetAttackerId(null);
    } else if (incomingAttackers.length > 0 && !activeBlockTargetAttackerId) {
      setActiveBlockTargetAttackerId(incomingAttackers[0].attackerId);
    }
  }, [state.phase, state.cards, playerId, livingOpponents, pickingAttackerId, incomingAttackers, activeBlockTargetAttackerId]);

  useEffect(() => {
    if (selectedCardId && !state.cards[selectedCardId]) {
      setSelectedCardId(null);
    }
  }, [selectedCardId, state.cards]);

  useEffect(() => {
    if (pendingSpellTarget && !state.cards[pendingSpellTarget.cardInstanceId]) {
      setPendingSpellTarget(null);
    }
  }, [pendingSpellTarget, state.cards]);

  useEffect(() => {
    if (pendingAbilityTarget && !state.cards[pendingAbilityTarget.cardInstanceId]) {
      setPendingAbilityTarget(null);
    }
  }, [pendingAbilityTarget, state.cards]);

  useEffect(() => {
    if (hoverCard && !state.cards[hoverCard.inst.instanceId]) {
      handleHoverCard(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoverCard, state.cards]);

  useEffect(() => {
    if (zoomCard || dragState) {
      handleHoverCard(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomCard, dragState]);

  const orderedSeats = useMemo(() => {
    const opponents = state.turnOrder.filter((pid) => pid !== playerId);
    return [...opponents, playerId];
  }, [state.turnOrder, playerId]);

  // Live combat damage & lethality preview (supports split targets across opponents)
  const combatPreviews = useMemo(() => {
    if (state.phase === 'combat_attackers' && pendingAttackers.size > 0) {
      const preview = previewCombatOutcome(
        state,
        Array.from(pendingAttackers.entries()).map(([attackerId, defenderPlayerId]) => ({
          attackerId,
          defenderPlayerId,
        })),
        [],
      );
      return Object.values(preview).filter((p) => p.totalDamage > 0);
    }
    if (state.combat && (state.phase === 'combat_blockers' || state.phase === 'combat_damage')) {
      const activeBlockers =
        state.phase === 'combat_blockers' && isAttackedByCombat
          ? [
              ...state.combat.blockers.filter((b) => state.cards[b.blockerId]?.controllerId !== playerId),
              ...Array.from(pendingBlockers.entries()).map(([blockerId, attackerId]) => ({
                blockerId,
                attackerId,
              })),
            ]
          : state.combat.blockers;
      const preview = previewCombatOutcome(state, state.combat.attackers, activeBlockers);
      return Object.values(preview).filter((p) => p.totalDamage > 0);
    }
    return [];
  }, [state, pendingAttackers, pendingBlockers, isAttackedByCombat, playerId]);

  const attackedPlayerIds = useMemo(() => {
    const ids = new Set<string>();
    if (state.phase === 'combat_attackers') {
      for (const defId of pendingAttackers.values()) {
        ids.add(defId);
      }
    }
    if (state.combat) {
      for (const att of state.combat.attackers) {
        ids.add(att.defenderPlayerId);
      }
    }
    return ids;
  }, [state.phase, state.combat, pendingAttackers]);

  const dispatchWithSound = (action: EdhAction) => {
    if (action.type === 'draw_card') soundEngine.play('draw');
    else if (
      action.type === 'tap_card' ||
      action.type === 'tap_for_mana' ||
      action.type === 'activate_ability'
    )
      soundEngine.play('tap');
    else if (action.type === 'play_card') soundEngine.play('play');
    else if (action.type === 'resolve_combat_damage') soundEngine.play('combat');
    else if (action.type === 'pass_turn') soundEngine.play('turn');
    onAction(action);
  };

  const handleRequestPlayCard = (
    cardInstanceId: string,
    options?: { autoPay?: boolean; manualOverride?: boolean },
  ) => {
    const card = state.cards[cardInstanceId];
    const def = card ? effectiveDefinitions[card.definitionId] : undefined;
    if (!card || !def || !localPlayer) return;

    const autoPay = options?.autoPay ?? true;
    const manualOverride = options?.manualOverride ?? false;

    if (
      (card.zone !== 'hand' && card.zone !== 'commandZone') ||
      (card.zone === 'hand'
        ? !localPlayer.zones.hand.includes(cardInstanceId)
        : !localPlayer.zones.commandZone.includes(cardInstanceId))
    ) {
      showLocalNotice(`Apenas cartas na mão ou zona de comando podem ser conjuradas.`);
      return;
    }

    const lastPlayAt = inFlightPlayRef.current.get(cardInstanceId);
    if (lastPlayAt !== undefined && Date.now() - lastPlayAt < 500) {
      return;
    }

    if (def.isLand) {
      const landLimit = 1 + localPlayer.extraLandPlaysThisTurn;
      if (
        state.rulesMode === 'guided' &&
        !manualOverride &&
        localPlayer.landPlaysThisTurn >= landLimit
      ) {
        showLocalNotice(`Limite de terrenos atingido (${localPlayer.landPlaysThisTurn}/${landLimit} neste turno).`);
        return;
      }
      inFlightPlayRef.current.set(cardInstanceId, Date.now());
      dispatchWithSound({ type: 'play_card', cardInstanceId, autoPay, manualOverride });
      setSelectedCardId(null);
      return;
    }

    const engineView = effectiveState as unknown as EdhGameState;
    const tax =
      card.zone === 'commandZone'
        ? getCommanderTaxExtraCost(localPlayer as unknown as PlayerState, card.instanceId)
        : 0;

    if (card.zone === 'commandZone' && !manualOverride && state.rulesMode === 'guided') {
      if (!isMyTurn && state.mode !== 'goldfish') {
        showLocalNotice('Aguarde o seu turno para conjurar o comandante.');
        return;
      }
      if (state.phase !== 'main1' && state.phase !== 'main2') {
        showLocalNotice('Comandante disponível na sua Fase Principal (Principal 1 ou 2).');
        return;
      }
    }

    if (!manualOverride && state.rulesMode === 'guided' && autoPay) {
      const plan = computeAutoTapPlan(engineView, playerId, def.manaCost, tax);
      if (!plan.canPay) {
        showLocalNotice(
          `Mana insuficiente para ${def.name} (custo: ${plan.totalCost}, disponível: ${plan.availableTotal}).`,
        );
        return;
      }
    }

    const requirement = getSpellTargetRequirement(def);
    if (requirement) {
      const legalTargets = getLegalSpellTargets(engineView, playerId, requirement);
      if (legalTargets.length === 0) {
        if (requirement.isOptionalPermanentEtb) {
          inFlightPlayRef.current.set(cardInstanceId, Date.now());
          dispatchWithSound({ type: 'play_card', cardInstanceId, autoPay, manualOverride });
          setSelectedCardId(null);
          return;
        }
        showLocalNotice(`Nenhum alvo legal no campo para ${def.name} (${requirement.label}).`);
        return;
      }

      setPendingSpellTarget({
        cardInstanceId,
        def,
        requirement,
        legalTargets,
        autoPay,
        manualOverride,
      });
      return;
    }

    inFlightPlayRef.current.set(cardInstanceId, Date.now());
    dispatchWithSound({ type: 'play_card', cardInstanceId, autoPay, manualOverride });
    setSelectedCardId(null);
  };

  const handleRequestActivateAbility = (cardInstanceId: string, abilityIndex: number) => {
    const card = state.cards[cardInstanceId];
    const def = card ? effectiveDefinitions[card.definitionId] : undefined;
    const ability = def?.activatedAbilities?.[abilityIndex];
    if (!card || !def || !ability) return;

    const { blocker, legalTargets } = getAbilityUiState(
      effectiveState,
      playerId,
      cardInstanceId,
      abilityIndex,
    );
    if (blocker) {
      showLocalNotice(blocker);
      return;
    }

    const requirement = abilityTargetRequirement(ability);
    if (requirement) {
      setPendingAbilityTarget({
        cardInstanceId,
        abilityIndex,
        def,
        requirement,
        legalTargets,
      });
      return;
    }

    dispatchWithSound({ type: 'activate_ability', cardInstanceId, abilityIndex });
  };

  const detectDropZone = (x: number, y: number): 'battlefield' | 'graveyard' | null => {
    const el = document.elementFromPoint(x, y);
    const zoneEl = el?.closest('[data-drop-zone]') as HTMLElement | null;
    const value = zoneEl?.dataset.dropZone;
    if (value === 'battlefield' || value === 'graveyard') return value;
    return null;
  };

  const handleHandDragStart = (info: {
    cardInstanceId: string;
    def: CardDefinition;
    inst: CardInstance;
    x: number;
    y: number;
  }) => {
    dragStateRef.current = info;
    setDragState(info);
    setHoveredDropZone(detectDropZone(info.x, info.y));
  };

  const handleHandDragMove = (x: number, y: number) => {
    setDragState((prev) => {
      const next = prev ? { ...prev, x, y } : null;
      dragStateRef.current = next;
      return next;
    });
    setHoveredDropZone(detectDropZone(x, y));
  };

  const handleHandDragEnd = (x: number, y: number, cancelled: boolean) => {
    const current = dragStateRef.current;
    dragStateRef.current = null;
    setDragState(null);
    setHoveredDropZone(null);
    if (!current || cancelled) return;

    const dropZone = detectDropZone(x, y);
    if (dropZone === 'battlefield') {
      handleRequestPlayCard(current.cardInstanceId, { autoPay: true });
    } else if (dropZone === 'graveyard') {
      dispatchWithSound({
        type: 'move_card',
        cardInstanceId: current.cardInstanceId,
        toZone: 'graveyard',
      });
      setSelectedCardId(null);
    }
  };

  const assignAttackerTarget = (attackerId: string, defenderPlayerId: string) => {
    setPendingAttackers((prev) => {
      const next = new Map(prev);
      next.set(attackerId, defenderPlayerId);
      return next;
    });
    setAttackDefenderId(defenderPlayerId);
    setPickingAttackerId(null);
  };

  const handleAssignAllAttackers = (defenderPlayerId: string) => {
    if (!localPlayer || !defenderPlayerId) return;
    const engineView = effectiveState as unknown as EdhGameState;
    const next = new Map<string, string>();
    for (const cid of localPlayer.zones.battlefield) {
      const card = state.cards[cid];
      if (!card) continue;
      if (canCreatureAttack(engineView, playerId, card).ok) {
        next.set(cid, defenderPlayerId);
      }
    }
    if (next.size === 0) {
      showLocalNotice('Nenhuma criatura disponível para atacar neste turno.');
      return;
    }
    setPendingAttackers(next);
    setAttackDefenderId(defenderPlayerId);
    setPickingAttackerId(null);
  };

  const handleClearAttackers = () => {
    setPendingAttackers(new Map());
    setPickingAttackerId(null);
  };

  const handleCardClickOnBoard = (cardId: string) => {
    const card = state.cards[cardId];
    const def = card ? effectiveDefinitions[card.definitionId] : undefined;
    if (!card || !def) return;

    if (attachingSourceId) {
      dispatchWithSound({
        type: 'attach_card',
        cardInstanceId: attachingSourceId,
        targetInstanceId: cardId === attachingSourceId ? null : cardId,
      });
      setAttachingSourceId(null);
      return;
    }

    if (
      state.phase === 'combat_attackers' &&
      isMyTurn &&
      card.controllerId === playerId &&
      def.isCreature
    ) {
      const engineView = effectiveState as unknown as EdhGameState;
      const check = canCreatureAttack(engineView, playerId, card);
      if (!check.ok) {
        showLocalNotice(check.reason ?? `${def.name} não pode atacar agora.`);
        return;
      }
      if (livingOpponents.length === 0) {
        showLocalNotice('Nenhum oponente vivo para atacar.');
        return;
      }
      if (livingOpponents.length === 1) {
        setPendingAttackers((prev) => {
          const next = new Map(prev);
          if (next.has(cardId)) next.delete(cardId);
          else next.set(cardId, livingOpponents[0].playerId);
          return next;
        });
        return;
      }
      // 2+ opponents: open per-creature target picker (clicking same creature again unassigns)
      if (pickingAttackerId === cardId) {
        setPendingAttackers((prev) => {
          const next = new Map(prev);
          next.delete(cardId);
          return next;
        });
        setPickingAttackerId(null);
      } else {
        setPickingAttackerId(cardId);
      }
      return;
    }

    // While defending, clicking an incoming attacker picks it as the block target
    if (isAttackedByCombat && incomingAttackers.some((a) => a.attackerId === cardId)) {
      setActiveBlockTargetAttackerId(cardId);
      return;
    }

    // While defending, clicking own untapped creature assigns/unassigns it as blocker
    if (isAttackedByCombat && card.controllerId === playerId && def.isCreature && !card.tapped) {
      const targetAttackerId = activeBlockTargetAttackerId ?? incomingAttackers[0]?.attackerId;
      if (targetAttackerId) {
        setPendingBlockers((prev) => {
          const next = new Map(prev);
          if (next.get(cardId) === targetAttackerId) next.delete(cardId);
          else next.set(cardId, targetAttackerId);
          return next;
        });
        return;
      }
    }

    setSelectedCardId((prev) => (prev === cardId ? null : cardId));
  };

  const handleConfirmAttackers = () => {
    dispatchWithSound({
      type: 'declare_attackers',
      attackers: Array.from(pendingAttackers.entries()).map(([attackerId, defenderPlayerId]) => ({
        attackerId,
        defenderPlayerId,
      })),
    });
    setPendingAttackers(new Map());
    setPickingAttackerId(null);
  };

  const handleConfirmBlockers = (noBlocks = false) => {
    dispatchWithSound({
      type: 'declare_blockers',
      blockers: noBlocks
        ? []
        : Array.from(pendingBlockers.entries()).map(([blockerId, attackerId]) => ({
            blockerId,
            attackerId,
          })),
    });
    setPendingBlockers(new Map());
  };

  if (!localPlayer) {
    return (
      <div className="mesa-felt flex min-h-screen items-center justify-center p-6 text-slate-300">
        Carregando mesa...
      </div>
    );
  }

  const isMultiplayerGrid = orderedSeats.length >= 3;
  const openZoneOwner = openZone ? state.players[openZone.ownerId] : null;
  const openZoneIds =
    openZone && openZoneOwner
      ? openZone.zone === 'graveyard'
        ? openZoneOwner.zones.graveyard
        : openZone.zone === 'exile'
          ? openZoneOwner.zones.exile
          : openZone.zone === 'commandZone'
            ? openZoneOwner.zones.commandZone
            : []
      : [];

  return (
    <div className="mesa-root relative isolate flex min-h-screen flex-col">
      <PlaymatBackdrop game="edh" />
      <VisualPicker game="edh" />
      <LandscapeHint />
      {/* Top Bar — slim single row, non-sticky on desktop */}
      <header className="mesa-header relative z-30 border-b border-slate-800/80 bg-slate-950/95">
        <div className="flex min-h-10 items-center justify-between gap-2 px-2.5 py-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onLeave}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-400/50"
              title="Sair da mesa"
              aria-label="Sair da mesa"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200 ring-1 ring-amber-400/30">
              {getFormatConfig(state.formatId).shortLabel} · T{state.turnNumber}
            </span>
            <span className="hidden truncate text-[11px] text-slate-400 sm:inline">
              Ativo: <strong className="text-slate-100">{state.players[state.activePlayerId]?.name}</strong>
            </span>
          </div>

          {/* Right Controls — chat + secondary menu (turn actions live in bottom bar) */}
          <div className="flex shrink-0 items-center gap-1 overflow-x-auto whitespace-nowrap">
            <GameTutorialButton game="edh" />
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-amber-300 hover:border-amber-400/50"
              title="Abrir chat e log"
              aria-label="Abrir chat e log"
            >
              <MessageSquare className="h-3.5 w-3.5" />
            </button>

            <div ref={headerMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setHeaderMenuOpen((v) => !v)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400/50"
                title="Mais opções"
                aria-label="Mais opções"
                aria-expanded={headerMenuOpen}
              >
                <MoreVertical className="h-3.5 w-3.5" />
              </button>

              {headerMenuOpen && (
                <div className="fixed right-2.5 top-11 z-50 w-56 space-y-1.5 rounded-xl border border-slate-700 bg-slate-950/98 p-2 text-xs shadow-2xl backdrop-blur">
                  <div className="border-b border-slate-800 px-2 pb-1.5 text-[10px] text-slate-400">
                    Sala <strong className="font-mono text-amber-300">{roomId}</strong> •{' '}
                    {getFormatConfig(state.formatId).label} ({state.startingLife} vida)
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      dispatchWithSound({
                        type: 'set_rules_mode',
                        rulesMode: state.rulesMode === 'guided' ? 'assisted' : 'guided',
                      });
                      setHeaderMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-slate-200 hover:bg-slate-800"
                  >
                    <span>Modo de regras</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                        state.rulesMode === 'guided'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-sky-500/20 text-sky-300'
                      }`}
                    >
                      {state.rulesMode === 'guided' ? 'Guiado' : 'Assistido'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMuted(soundEngine.toggleMute());
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-slate-200 hover:bg-slate-800"
                  >
                    <span>Som</span>
                    {muted ? (
                      <VolumeX className="h-3.5 w-3.5 text-slate-500" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5 text-amber-300" />
                    )}
                  </button>

                  {hasBots && isHost && onSetBotDelay && onToggleBotsPause && (
                    <div className="space-y-1.5 border-t border-slate-800 px-2 pt-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleBotsPause()}
                        className={`flex w-full items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-semibold ${
                          botsPaused
                            ? 'bg-amber-500 text-slate-950'
                            : 'border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {botsPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                        {botsPaused ? 'Retomar bots' : 'Pausar bots'}
                      </button>
                      <div className="flex gap-1">
                        {[800, 1500, 2500].map((ms) => (
                          <button
                            key={ms}
                            type="button"
                            onClick={() => onSetBotDelay(ms)}
                            className={`flex-1 rounded py-0.5 font-mono text-[10px] ${
                              botDelayMs === ms
                                ? 'bg-sky-500/30 text-sky-200'
                                : 'bg-slate-900 text-slate-400 hover:text-white'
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
                      setShowFooterInfo((v) => !v);
                      setHeaderMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between border-t border-slate-800 px-2 pt-1.5 pb-1 text-left text-slate-400 hover:text-slate-100"
                  >
                    <span>Avisos legais</span>
                    <Info className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Visual 8-Phase Stepper Bar */}
        <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-800/50 px-2.5 py-1">
          {TURN_PHASE_ORDER.map((ph) => {
            const active = state.phase === ph;
            return (
              <span
                key={ph}
                className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold transition ${
                  active
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'bg-slate-900/70 text-slate-500'
                }`}
              >
                {TURN_PHASE_LABELS[ph]}
              </span>
            );
          })}
        </div>
      </header>

      {/* Winner Banner */}
      {state.winnerId && (
        <div className="border-b border-amber-500/40 bg-amber-500/15 px-4 py-2 text-center text-sm font-bold text-amber-200">
          🏆 Fim de partida! Vencedor: {state.players[state.winnerId]?.name}
        </div>
      )}

      {/* Commander return alternative option */}
      {state.lastCommanderReturn && state.lastCommanderReturn.playerId === playerId && (
        <div className="flex flex-wrap items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-100">
          <span>
            <strong>{state.lastCommanderReturn.cardName}</strong> retornou para a Zona de Comando.
          </span>
          <button
            type="button"
            onClick={() =>
              dispatchWithSound({
                type: 'choose_commander_zone',
                cardInstanceId: state.lastCommanderReturn!.cardInstanceId,
                destination: state.lastCommanderReturn!.alternativeZone,
              })
            }
            className="rounded-lg border border-amber-400/50 bg-slate-950/70 px-2 py-0.5 text-[11px] font-semibold text-amber-300 hover:bg-slate-900"
          >
            Deixar no {state.lastCommanderReturn.alternativeZone === 'exile' ? 'Exílio' : 'Cemitério'}
          </button>
        </div>
      )}

      {/* Contextual Action Callout (Combat) */}
      {(isAttackedByCombat ||
        (isMyTurn && state.phase === 'combat_attackers') ||
        (isMyTurn && state.phase === 'combat_damage')) && (
        <div className="flex flex-wrap items-center justify-center gap-2 border-b border-slate-800 bg-slate-900/95 px-3 py-2 text-xs">
          {isAttackedByCombat && (
            <>
              <span className="font-bold text-sky-300">
                🛡️ Sua vez de bloquear! Clique em um atacante e depois em suas criaturas desviradas.
              </span>
              <button
                type="button"
                onClick={() => handleConfirmBlockers(true)}
                className="rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
              >
                Sem bloqueios
              </button>
              <button
                type="button"
                onClick={() => handleConfirmBlockers(false)}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1 text-[11px] font-bold text-white hover:bg-sky-400"
              >
                <Shield className="h-3.5 w-3.5" /> Confirmar ({pendingBlockers.size})
              </button>
            </>
          )}

          {isMyTurn && state.phase === 'combat_attackers' && (() => {
            const pickingCard = pickingAttackerId ? state.cards[pickingAttackerId] : undefined;
            const pickingDef = pickingCard ? effectiveDefinitions[pickingCard.definitionId] : undefined;
            const selectedQuickOpp =
              livingOpponents.find((o) => o.playerId === attackDefenderId) ?? livingOpponents[0];

            return (
              <>
                {pickingAttackerId && pickingDef ? (
                  <>
                    <span className="font-bold text-rose-300">
                      🎯 Escolha o alvo de {pickingDef.name}:
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {livingOpponents.map((o) => {
                        const isAssigned = pendingAttackers.get(pickingAttackerId) === o.playerId;
                        return (
                          <button
                            key={o.playerId}
                            type="button"
                            onClick={() => assignAttackerTarget(pickingAttackerId, o.playerId)}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                              isAssigned
                                ? 'bg-rose-500 text-white ring-1 ring-rose-300'
                                : 'border border-rose-400/50 bg-rose-500/15 text-rose-100 hover:bg-rose-500/35'
                            }`}
                          >
                            {o.name} • ❤️ {o.life}
                          </button>
                        );
                      })}
                      {pendingAttackers.has(pickingAttackerId) && (
                        <button
                          type="button"
                          onClick={() => {
                            setPendingAttackers((prev) => {
                              const next = new Map(prev);
                              next.delete(pickingAttackerId);
                              return next;
                            });
                            setPickingAttackerId(null);
                          }}
                          className="rounded-lg border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                        >
                          Remover ataque
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPickingAttackerId(null)}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 hover:text-white"
                      >
                        Cancelar
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="font-semibold text-rose-300">
                      ⚔️ Clique nas criaturas legais para atacar
                      {livingOpponents.length > 1 ? ' (ou no oponente)' : ''}.
                    </span>
                    {livingOpponents.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1">
                        {livingOpponents.map((o) => {
                          const isSelected = selectedQuickOpp?.playerId === o.playerId;
                          return (
                            <button
                              key={o.playerId}
                              type="button"
                              onClick={() => setAttackDefenderId(o.playerId)}
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
                                isSelected
                                  ? 'bg-rose-500/30 text-rose-100 ring-1 ring-rose-400'
                                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                              }`}
                            >
                              {o.name} ({o.life})
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {selectedQuickOpp && (
                      <button
                        type="button"
                        onClick={() => handleAssignAllAttackers(selectedQuickOpp.playerId)}
                        className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25"
                      >
                        Todos em {selectedQuickOpp.name}
                      </button>
                    )}
                    {pendingAttackers.size > 0 && (
                      <button
                        type="button"
                        onClick={handleClearAttackers}
                        className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                      >
                        Limpar ataques
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleConfirmAttackers}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-500 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-400"
                    >
                      <Swords className="h-3.5 w-3.5" /> Confirmar ataques ({pendingAttackers.size})
                    </button>
                  </>
                )}
              </>
            );
          })()}

          {isMyTurn && state.phase === 'combat_damage' && (
            <button
              type="button"
              onClick={() => dispatchWithSound({ type: 'resolve_combat_damage' })}
              className="rounded-lg bg-rose-500 px-4 py-1 text-[11px] font-bold text-white hover:bg-rose-400"
            >
              Resolver Dano de Combate
            </button>
          )}

          {combatPreviews.map((entry) => {
            const defName = state.players[entry.defenderPlayerId]?.name ?? '?';
            return (
              <span
                key={entry.defenderPlayerId}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  entry.isLethal
                    ? 'bg-rose-500/25 text-rose-200 ring-1 ring-rose-400'
                    : 'bg-slate-800 text-amber-300'
                }`}
              >
                {entry.isLethal && <AlertTriangle className="h-3.5 w-3.5" />}
                {defName}: {entry.totalDamage}
                {entry.commanderDamage > 0 ? ` (${entry.commanderDamage} cmd)` : ''}
                {entry.isLethal ? ' — LETAL!' : ''}
              </span>
            );
          })}
        </div>
      )}

      {/* Floating Ephemeral Toast (Mobile-friendly) */}
      {(localNoticeToast || ephemeralToast || toastText || lastReaction) && (
        <div className="pointer-events-none fixed top-24 left-1/2 z-40 max-w-[92vw] -translate-x-1/2">
          <div className="truncate rounded-full border border-amber-500/40 bg-slate-950/95 px-4 py-1.5 text-xs font-medium text-amber-100 shadow-2xl">
            {lastReaction ? (
              <span>
                <strong className="text-amber-300">{lastReaction.senderName}</strong> reagiu{' '}
                {lastReaction.emoji}
              </span>
            ) : (
              toastText ?? localNoticeToast ?? ephemeralToast
            )}
          </div>
        </div>
      )}

      {/* Floating Compact Stack Panel (LIFO) */}
      {state.stack.length > 0 && (() => {
        const myPriority = state.priorityPlayerId === playerId || state.mode === 'goldfish';
        const autoPassOn = state.autoPassPlayers.includes(playerId);
        const topItem = state.stack[state.stack.length - 1];
        const stackReversed = [...state.stack].reverse();
        const priorityName = state.players[state.priorityPlayerId]?.name ?? 'Jogador';

        return (
          <aside
            aria-label="Pilha de mágicas e gatilhos"
            className={`fixed top-28 right-3 z-40 flex max-h-[60vh] w-[min(92vw,320px)] flex-col gap-2 rounded-2xl border p-3 shadow-2xl backdrop-blur-md transition ${
              myPriority
                ? 'border-sky-400/80 bg-slate-950/95 ring-2 ring-sky-400/35'
                : 'border-slate-700/80 bg-slate-950/90'
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <Layers className={`h-4 w-4 shrink-0 ${myPriority ? 'text-sky-300' : 'text-slate-400'}`} />
                <span className="truncate text-xs font-bold text-slate-100">
                  Pilha ({state.stack.length})
                </span>
                {myPriority && (
                  <span className="shrink-0 rounded-full bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-sky-300 ring-1 ring-sky-400/40">
                    Sua vez
                  </span>
                )}
              </div>
              <span className="truncate text-[10px] text-slate-400">
                Prioridade: <strong className="text-slate-200">{priorityName}</strong>
              </span>
            </div>

            <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
              {stackReversed.map((item, idx) => {
                const isTop = idx === 0;
                const ctrlName = state.players[item.controllerId]?.name ?? 'Jogador';
                const targetId = item.targetIds[0] ?? item.targetPlayerId;
                const targetName = targetId ? getTargetDisplayName(effectiveState, targetId) : null;
                const srcDef = effectiveDefinitions[item.sourceDefinitionId];
                const srcInst = state.cards[item.sourceCardId];
                const kindLabel =
                  item.kind === 'spell'
                    ? 'Mágica'
                    : item.kind === 'trigger'
                      ? item.triggerTiming === 'etb'
                        ? 'ETB'
                        : item.triggerTiming === 'dies'
                          ? 'Morrer'
                          : 'Ataque'
                      : 'Habilidade';

                return (
                  <div
                    key={item.id}
                    onMouseEnter={(e) => {
                      if (srcDef && srcInst) {
                        handleHoverCard({
                          def: srcDef,
                          inst: srcInst,
                          anchorX: e.currentTarget.getBoundingClientRect().left,
                        });
                      }
                    }}
                    onMouseLeave={() => handleHoverCard(null)}
                    onClick={() => {
                      if (srcDef && srcInst) {
                        setZoomCard({ def: srcDef, inst: srcInst });
                      }
                    }}
                    className={`cursor-pointer rounded-xl border p-2 text-xs transition ${
                      isTop
                        ? 'border-amber-400/70 bg-amber-500/10'
                        : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1">
                          {isTop && (
                            <span className="rounded bg-amber-500/25 px-1 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                              Resolve próximo
                            </span>
                          )}
                          <span className="rounded bg-slate-800 px-1 py-0.5 text-[9px] font-semibold uppercase text-slate-300">
                            {kindLabel}
                          </span>
                        </div>
                        <p className="mt-1 truncate font-bold text-slate-100">{item.sourceName}</p>
                        <p className="text-[10px] text-slate-400">
                          {ctrlName}
                          {targetName ? ` → ${targetName}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          dispatchWithSound({ type: 'remove_stack_item', stackItemId: item.id });
                        }}
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-slate-950/80 text-slate-400 hover:border-rose-400/60 hover:text-rose-300"
                        title="Remover da pilha"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-slate-300">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="space-y-1.5 border-t border-slate-800 pt-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!myPriority}
                  onClick={() =>
                    dispatchWithSound(
                      state.mode === 'goldfish' || topItem?.effect === 'manual'
                        ? { type: 'resolve_stack_top', manualConfirm: true }
                        : { type: 'pass_priority' },
                    )
                  }
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Check className="h-3.5 w-3.5" />
                  {state.mode === 'goldfish'
                    ? 'Resolver topo'
                    : topItem?.effect === 'manual'
                      ? 'Resolver (manual)'
                      : 'Passar / Resolver'}
                </button>
              </div>
              {state.mode !== 'goldfish' && (
                <label className="flex cursor-pointer items-center gap-2 text-[10px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={autoPassOn}
                    onChange={(e) =>
                      dispatchWithSound({ type: 'set_auto_pass', enabled: e.target.checked })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 accent-sky-500"
                  />
                  <span>Auto-passar sem respostas</span>
                </label>
              )}
            </div>
          </aside>
        );
      })()}

      {/* Main Tabletop Grid (2x2 for 3-4 players, 1x1 stacked for 1-2) */}
      <main className="mesa-main mx-auto w-full max-w-[1600px] flex-1 p-2.5 sm:p-3">
        <div
          className={`grid gap-2.5 sm:gap-3 ${
            isMultiplayerGrid ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {orderedSeats.map((pid) => {
            const p = state.players[pid];
            if (!p) return null;
            return (
              <PlayerBoard
                key={pid}
                player={p}
                state={effectiveState}
                isLocal={pid === playerId}
                isActive={state.activePlayerId === pid}
                selectedCardId={selectedCardId}
                pendingAttackers={pendingAttackers}
                pendingBlockers={pendingBlockers}
                pickingAttackerId={pickingAttackerId}
                isAttackTarget={attackedPlayerIds.has(pid)}
                isSelectableAttackTarget={
                  state.phase === 'combat_attackers' && isMyTurn && pid !== playerId && !p.eliminated
                }
                dragActive={Boolean(dragState)}
                hoveredDropZone={hoveredDropZone}
                activeBlockTargetAttackerId={activeBlockTargetAttackerId}
                onSelectCard={handleCardClickOnBoard}
                onCardDoubleClick={(cid) => {
                  const c = state.cards[cid];
                  const d = c ? effectiveDefinitions[c.definitionId] : undefined;
                  if (
                    state.phase === 'combat_attackers' &&
                    isMyTurn &&
                    c &&
                    c.controllerId === playerId &&
                    c.zone === 'battlefield' &&
                    d?.isCreature
                  ) {
                    handleCardClickOnBoard(cid);
                    return;
                  }
                  if (c && c.controllerId === playerId && c.zone === 'battlefield') {
                    dispatchWithSound({ type: 'tap_card', cardInstanceId: cid });
                  }
                }}
                onInspectCard={(def, inst) =>
                  setZoomCard({ def: effectiveDefinitions[inst.definitionId] ?? def, inst })
                }
                onHoverCard={handleHoverCard}
                onAdjustLife={(targetPlayerId, delta) =>
                  dispatchWithSound({ type: 'adjust_life', targetPlayerId, delta })
                }
                onAdjustCommanderDamage={(targetPlayerId, commanderInstanceId, delta) =>
                  dispatchWithSound({
                    type: 'adjust_commander_damage',
                    targetPlayerId,
                    commanderInstanceId,
                    delta,
                  })
                }
                onAdjustCounterStat={(targetPlayerId, stat, delta) =>
                  dispatchWithSound({
                    type: 'adjust_counter_stat',
                    targetPlayerId,
                    stat,
                    delta,
                  })
                }
                onSetMonarch={(targetPlayerId) =>
                  dispatchWithSound({
                    type: 'set_monarch',
                    targetPlayerId,
                  })
                }
                onOpenZone={(ownerId, zone) => setOpenZone({ ownerId, zone })}
                onCastCommander={
                  pid === playerId
                    ? (cmdId) => handleRequestPlayCard(cmdId, { autoPay: true })
                    : undefined
                }
                onReturnCommanderToZone={
                  pid === playerId
                    ? (cmdId) =>
                        dispatchWithSound({
                          type: 'choose_commander_zone',
                          cardInstanceId: cmdId,
                          destination: 'commandZone',
                        })
                    : undefined
                }
                onTargetPlayerClick={
                  state.phase === 'combat_attackers' && isMyTurn && pid !== playerId && !p.eliminated
                    ? (targetId) => {
                        if (pickingAttackerId) {
                          assignAttackerTarget(pickingAttackerId, targetId);
                        } else {
                          setAttackDefenderId(targetId);
                        }
                      }
                    : undefined
                }
                combat={state.combat}
                isCompact={isMultiplayerGrid && pid !== playerId}
              />
            );
          })}
        </div>
      </main>

      {/* Bottom Turn Action Bar (centralized next to hand for desktop & mobile thumb) */}
      <div className="border-t border-slate-800/80 bg-slate-950/95 px-2.5 py-1.5">
        <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap">
          <button
            type="button"
            disabled={!state.canUndo}
            onClick={() => dispatchWithSound({ type: 'undo' })}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-[11px] font-semibold text-slate-200 hover:border-amber-400/50 disabled:opacity-40"
            title="Desfazer (Undo)"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Desfazer
          </button>

          {isMyTurn && state.phase === 'combat_attackers' && (
            <button
              type="button"
              onClick={handleConfirmAttackers}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-rose-500 px-3 text-[11px] font-bold text-white shadow hover:bg-rose-400"
            >
              <Swords className="h-3.5 w-3.5" />
              Confirmar ataque{pendingAttackers.size > 0 ? ` (${pendingAttackers.size})` : ''}
            </button>
          )}

          {isAttackedByCombat && state.phase === 'combat_blockers' && (
            <>
              <button
                type="button"
                onClick={() => handleConfirmBlockers(false)}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-sky-500 px-3 text-[11px] font-bold text-slate-950 shadow hover:bg-sky-400"
              >
                <Shield className="h-3.5 w-3.5" />
                Confirmar defesa{pendingBlockers.size > 0 ? ` (${pendingBlockers.size})` : ''}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmBlockers(true)}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
              >
                Sem bloqueios
              </button>
            </>
          )}

          {(isMyTurn || state.mode === 'goldfish') && (
            <>
              <button
                type="button"
                onClick={() => dispatchWithSound({ type: 'advance_phase' })}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                Passar fase <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => dispatchWithSound({ type: 'pass_turn' })}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
              >
                <SkipForward className="h-3.5 w-3.5" /> Passar turno
              </button>
            </>
          )}
        </div>
      </div>

      {/* Hand Bar */}
      <HandBar
        localPlayer={localPlayer}
        state={effectiveState}
        selectedCardId={selectedCardId}
        attachingSourceId={attachingSourceId}
        draggingCardId={dragState?.cardInstanceId ?? null}
        onSelectCard={setSelectedCardId}
        onStartAttach={setAttachingSourceId}
        onInspectCard={(def, inst) =>
          setZoomCard({ def: effectiveDefinitions[inst.definitionId] ?? def, inst })
        }
        onHoverCard={handleHoverCard}
        onRequestPlayCard={handleRequestPlayCard}
        onRequestActivateAbility={handleRequestActivateAbility}
        onHandDragStart={handleHandDragStart}
        onHandDragMove={handleHandDragMove}
        onHandDragEnd={handleHandDragEnd}
        onAction={dispatchWithSound}
        onOpenTokenModal={() => setTokenModalOpen(true)}
      />

      {/* Pointer Events Drag Ghost */}
      {dragState && (
        <div
          className="pointer-events-none fixed z-50 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1"
          style={{ left: dragState.x, top: dragState.y }}
        >
          <div className="scale-105 opacity-95 drop-shadow-2xl">
            <CardVisual
              definition={effectiveDefinitions[dragState.inst.definitionId] ?? dragState.def}
              instance={dragState.inst}
              size="sm"
              selected
            />
          </div>
          <span
            className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-bold shadow-xl ${
              hoveredDropZone === 'battlefield'
                ? 'bg-emerald-500 text-slate-950'
                : hoveredDropZone === 'graveyard'
                  ? 'bg-rose-500 text-white'
                  : 'bg-slate-950/90 text-amber-200 ring-1 ring-amber-400/50'
            }`}
          >
            {hoveredDropZone === 'battlefield'
              ? 'Soltar para conjurar'
              : hoveredDropZone === 'graveyard'
                ? 'Descartar no cemitério'
                : 'Arraste para a mesa ou cemitério'}
          </span>
        </div>
      )}

      {showFooterInfo && <FanContentFooter compact />}

      {hoverCard && !zoomCard && !dragState && (() => {
        const hoverInst = state.cards[hoverCard.inst.instanceId] ?? hoverCard.inst;
        const hoverDef = effectiveDefinitions[hoverInst.definitionId] ?? hoverCard.def;
        const hoverStats =
          hoverDef.isCreature && hoverInst.zone === 'battlefield'
            ? getEffectiveCardStats(hoverInst, hoverDef, {
                cards: state.cards,
                definitions: effectiveDefinitions,
              })
            : null;
        return (
          <CardHoverPreview
            definition={hoverDef}
            instance={hoverInst}
            side={hoverCard.side}
            effectivePower={hoverStats?.power}
            effectiveToughness={hoverStats?.toughness}
          />
        );
      })()}

      {zoomCard && (() => {
        const zoomInst = state.cards[zoomCard.inst.instanceId] ?? zoomCard.inst;
        const zoomDef = effectiveDefinitions[zoomInst.definitionId] ?? zoomCard.def;
        return (
          <CardZoomModal
            definition={zoomDef}
            instance={zoomInst}
            effectivePower={
              zoomDef.isCreature
                ? getEffectiveCardStats(zoomInst, zoomDef, {
                    cards: state.cards,
                    definitions: effectiveDefinitions,
                  }).power
                : undefined
            }
            effectiveToughness={
              zoomDef.isCreature
                ? getEffectiveCardStats(zoomInst, zoomDef, {
                    cards: state.cards,
                    definitions: effectiveDefinitions,
                  }).toughness
                : undefined
            }
            canFlip={zoomInst.ownerId === playerId || zoomInst.controllerId === playerId}
            onFlip={() =>
              dispatchWithSound({ type: 'flip_card', cardInstanceId: zoomInst.instanceId })
            }
            onClose={() => setZoomCard(null)}
          />
        );
      })()}

      {openZone && openZoneOwner && (
        <ZoneModal
          title={`${ZONE_LABELS[openZone.zone]} — ${openZoneOwner.name}`}
          cardIds={openZoneIds}
          cards={state.cards}
          definitions={effectiveDefinitions}
          isOwner={openZone.ownerId === playerId}
          onMoveCard={(cardInstanceId, toZone) =>
            dispatchWithSound({ type: 'move_card', cardInstanceId, toZone })
          }
          onPlayCard={(cardInstanceId) => {
            setOpenZone(null);
            handleRequestPlayCard(cardInstanceId, { autoPay: true });
          }}
          onInspect={(def, inst) =>
            setZoomCard({ def: effectiveDefinitions[inst.definitionId] ?? def, inst })
          }
          onClose={() => setOpenZone(null)}
        />
      )}

      {state.pendingView?.kind === 'scry' && state.pendingView.playerId === playerId && (
        <ScryModal
          cardIds={state.pendingView.cardIds}
          cards={state.cards}
          definitions={effectiveDefinitions}
          onResolve={(topIds, bottomIds) =>
            dispatchWithSound({ type: 'resolve_scry', topIds, bottomIds })
          }
        />
      )}

      {state.pendingView?.kind === 'tutor' && state.pendingView.playerId === playerId && (
        <TutorModal
          cardIds={state.pendingView.cardIds}
          cards={state.cards}
          definitions={effectiveDefinitions}
          filterType={state.pendingView.filterType}
          defaultDestination={state.pendingView.destination ?? 'hand'}
          onResolve={(cardInstanceId, destination) =>
            dispatchWithSound({ type: 'resolve_tutor', cardInstanceId, destination })
          }
        />
      )}

      {pendingSpellTarget && (
        <TargetSelectionModal
          spellDef={pendingSpellTarget.def}
          requirement={pendingSpellTarget.requirement}
          legalTargets={pendingSpellTarget.legalTargets}
          initialTargetId={
            pendingSpellTarget.legalTargets.length === 1
              ? pendingSpellTarget.legalTargets[0].id
              : null
          }
          isUnmapped={
            !pendingSpellTarget.def.effects || pendingSpellTarget.def.effects.length === 0
          }
          onConfirm={(targetId) => {
            dispatchWithSound({
              type: 'play_card',
              cardInstanceId: pendingSpellTarget.cardInstanceId,
              targetId,
              autoPay: pendingSpellTarget.autoPay,
              manualOverride: pendingSpellTarget.manualOverride,
            });
            setPendingSpellTarget(null);
            setSelectedCardId(null);
          }}
          onCancel={() => setPendingSpellTarget(null)}
        />
      )}

      {pendingAbilityTarget && (
        <TargetSelectionModal
          spellDef={pendingAbilityTarget.def}
          requirement={pendingAbilityTarget.requirement}
          legalTargets={pendingAbilityTarget.legalTargets}
          initialTargetId={
            pendingAbilityTarget.legalTargets.length === 1
              ? pendingAbilityTarget.legalTargets[0].id
              : null
          }
          isUnmapped={false}
          onConfirm={(targetId) => {
            dispatchWithSound({
              type: 'activate_ability',
              cardInstanceId: pendingAbilityTarget.cardInstanceId,
              abilityIndex: pendingAbilityTarget.abilityIndex,
              targetId,
            });
            setPendingAbilityTarget(null);
          }}
          onCancel={() => setPendingAbilityTarget(null)}
        />
      )}

      {tokenModalOpen && (
        <TokenModal
          onCreate={(spec) => dispatchWithSound({ type: 'create_token', spec })}
          onClose={() => setTokenModalOpen(false)}
        />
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
