import { useState } from 'react';
import { Bot, Crown, Droplets, Eye, Flame, Heart, Layers, Minus, Play, Plus, RotateCcw, Skull, Sparkles, Star, Zap } from 'lucide-react';
import { buildLandGroups, buildNonLandGroups } from './boardStacking.ts';
import { CardVisual } from '../../components/CardVisual.tsx';
import { ManaCostBadges } from '../../components/ManaCostBadges.tsx';
import { getFormatConfig } from '../../../shared/games/edh/formats.ts';
import { getCommanderCastStatus } from '../../../shared/games/edh/mana.ts';
import { getCommanderTaxExtraCost, getEffectiveCardStats } from '../../../shared/games/edh/rules.ts';
import { getCardImageUrl } from '../../../shared/games/edh/scryfall.ts';
import {
  ZONE_LABELS,
  type CardDefinition,
  type CardInstance,
  type CombatState,
  type PlayerState,
  type SanitizedEdhState,
  type SanitizedPlayerState,
  type ZoneName,
} from '../../../shared/games/edh/types.ts';

interface PlayerBoardProps {
  player: SanitizedPlayerState;
  state: SanitizedEdhState;
  isLocal: boolean;
  isActive: boolean;
  selectedCardId: string | null;
  pendingAttackers: Map<string, string>;
  pendingBlockers: Map<string, string>;
  pickingAttackerId?: string | null;
  isAttackTarget?: boolean;
  isSelectableAttackTarget?: boolean;
  dragActive?: boolean;
  hoveredDropZone?: 'battlefield' | 'graveyard' | null;
  activeBlockTargetAttackerId?: string | null;
  onSelectCard: (cardId: string) => void;
  onCardDoubleClick: (cardId: string) => void;
  onInspectCard: (def: CardDefinition, inst: CardInstance) => void;
  onHoverCard: (info: { def: CardDefinition; inst: CardInstance; anchorX: number } | null) => void;
  onAdjustLife: (targetPlayerId: string, delta: number) => void;
  onAdjustCommanderDamage: (targetPlayerId: string, commanderInstanceId: string, delta: number) => void;
  onAdjustCounterStat?: (targetPlayerId: string, stat: 'poison' | 'energy' | 'experience', delta: number) => void;
  onSetMonarch?: (targetPlayerId: string | null) => void;
  onOpenZone: (ownerId: string, zone: ZoneName) => void;
  onCastCommander?: (cardInstanceId: string) => void;
  onReturnCommanderToZone?: (cardInstanceId: string) => void;
  onTargetPlayerClick?: (targetPlayerId: string) => void;
  combat: CombatState | null;
  isCompact?: boolean;
}

export function PlayerBoard({
  player,
  state,
  isLocal,
  isActive,
  selectedCardId,
  pendingAttackers,
  pendingBlockers,
  pickingAttackerId,
  isAttackTarget = false,
  isSelectableAttackTarget = false,
  dragActive = false,
  hoveredDropZone = null,
  activeBlockTargetAttackerId,
  onSelectCard,
  onCardDoubleClick,
  onInspectCard,
  onHoverCard,
  onAdjustLife,
  onAdjustCommanderDamage,
  onAdjustCounterStat,
  onSetMonarch,
  onOpenZone,
  onCastCommander,
  onReturnCommanderToZone,
  onTargetPlayerClick,
  combat,
  isCompact = false,
}: PlayerBoardProps) {
  const nonLandIds = player.zones.battlefield.filter((cid) => {
    const inst = state.cards[cid];
    const def = inst ? state.definitions[inst.definitionId] : undefined;
    return Boolean(inst && def && !def.isLand);
  });

  const landIds = player.zones.battlefield.filter((cid) => {
    const inst = state.cards[cid];
    const def = inst ? state.definitions[inst.definitionId] : undefined;
    return Boolean(inst && def && def.isLand);
  });

  const attachmentsByTarget = new Map<string, CardInstance[]>();
  for (const c of Object.values(state.cards)) {
    if (c.zone === 'battlefield' && c.attachedToId) {
      const list = attachmentsByTarget.get(c.attachedToId) ?? [];
      list.push(c);
      attachmentsByTarget.set(c.attachedToId, list);
    }
  }
  const isMonarch = state.monarchPlayerId === player.playerId;
  const format = getFormatConfig(state.formatId);
  const showCommanderUi = format.usesCommander || player.commanderIds.length > 0;

  // Opponent commanders for Commander Damage tracker
  const allCommanders = showCommanderUi
    ? state.turnOrder.flatMap((pid) => {
        const p = state.players[pid];
        if (!p) return [];
        return p.commanderIds.map((cmdId) => ({
          cmdId,
          ownerName: p.name,
          cmdName: state.cards[cmdId]
            ? state.definitions[state.cards[cmdId].definitionId]?.name ?? 'Comandante'
            : 'Comandante',
        }));
      })
    : [];

  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set());
  const toggleGroupExpanded = (groupKey: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  };

  const activeCommanderDamageEntries = allCommanders
    .filter(({ cmdId }) => !player.commanderIds.includes(cmdId))
    .map(({ cmdId, cmdName }) => ({
      cmdId,
      cmdName,
      dmg: player.commanderDamageReceived[cmdId] ?? 0,
    }))
    .filter((entry) => entry.dmg > 0);

  const landGroups = buildLandGroups(landIds, state, attachmentsByTarget, selectedCardId);
  const nonLandGroups = buildNonLandGroups({
    nonLandIds,
    state,
    attachmentsByTarget,
    combat,
    pendingAttackers,
    pendingBlockers,
    pickingAttackerId,
    activeBlockTargetAttackerId,
    selectedCardId,
  });

  const isCombatSelectionPhase =
    isLocal && (state.phase === 'combat_attackers' || state.phase === 'combat_blockers');

  const statsMap = { cards: state.cards, definitions: state.definitions };
  const cardSize = isCompact ? 'xs' : 'sm';

  const isBattlefieldHighlighted = isLocal && dragActive;
  const isBattlefieldHovered = isBattlefieldHighlighted && hoveredDropZone === 'battlefield';
  const isGraveyardHighlighted = isLocal && dragActive;
  const isGraveyardHovered = isGraveyardHighlighted && hoveredDropZone === 'graveyard';

  return (
    <div
      className={`mesa-panel flex flex-col gap-2 rounded-2xl p-2.5 transition sm:p-3 ${
        isAttackTarget
          ? 'ring-2 ring-rose-500/80'
          : isSelectableAttackTarget && pickingAttackerId
            ? 'ring-1 ring-rose-400/50 hover:ring-2 hover:ring-rose-400'
            : isActive
              ? 'ring-2 ring-amber-400/80'
              : ''
      } ${isLocal ? 'border-amber-500/35 bg-slate-900/90' : ''} ${
        player.eliminated ? 'opacity-50 grayscale' : ''
      }`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
        <div
          className={`flex min-w-0 items-center gap-2 ${
            onTargetPlayerClick
              ? 'cursor-pointer rounded-lg px-1 -mx-1 py-0.5 transition hover:bg-rose-500/15 hover:text-rose-200'
              : ''
          }`}
          onClick={() => onTargetPlayerClick?.(player.playerId)}
          role={onTargetPlayerClick ? 'button' : undefined}
          tabIndex={onTargetPlayerClick ? 0 : undefined}
          onKeyDown={(e) => {
            if (onTargetPlayerClick && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onTargetPlayerClick(player.playerId);
            }
          }}
        >
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
              player.isBot
                ? 'bg-sky-500/20 text-sky-300'
                : isLocal
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-slate-800 text-slate-300'
            }`}
          >
            {player.eliminated ? (
              <Skull className="h-4 w-4 text-rose-400" />
            ) : player.isBot ? (
              <Bot className="h-4 w-4" />
            ) : (
              <Crown className="h-3.5 w-3.5" />
            )}
          </span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-1 truncate text-xs font-bold text-slate-100 sm:text-sm">
              <span className="truncate">
                {player.name} {isLocal && <span className="text-[10px] font-normal text-amber-300">(Você)</span>}
              </span>
              {isActive && (
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-amber-300">
                  Turno
                </span>
              )}
              {isAttackTarget && (
                <span className="rounded bg-rose-500/25 px-1.5 py-0.5 text-[9px] font-bold uppercase text-rose-200 ring-1 ring-rose-400/60">
                  ⚔ Alvo de ataque
                </span>
              )}
              {isSelectableAttackTarget && pickingAttackerId && (
                <span className="rounded bg-rose-500 px-1.5 py-0.5 text-[9px] font-bold text-white shadow">
                  Atacar aqui
                </span>
              )}
            </p>
            <p className="truncate text-[10px] text-slate-400">
              {player.eliminated ? player.eliminationReason ?? 'Eliminado' : player.deckName}
            </p>
          </div>
        </div>

        {/* Life Counter */}
        <div className="flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-950/85 px-1.5 py-1">
          <button
            type="button"
            onClick={() => onAdjustLife(player.playerId, -5)}
            className="rounded px-1 text-[10px] font-bold text-rose-400 hover:bg-rose-500/20"
            title="-5 vida"
          >
            -5
          </button>
          <button
            type="button"
            onClick={() => onAdjustLife(player.playerId, -1)}
            className="rounded p-0.5 text-rose-300 hover:bg-rose-500/20"
            title="-1 vida"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="inline-flex min-w-[2.4rem] items-center justify-center gap-1 font-mono text-sm font-extrabold text-white">
            <Heart className="h-3.5 w-3.5 fill-rose-500/70 text-rose-400" />
            {player.life}
          </span>
          <button
            type="button"
            onClick={() => onAdjustLife(player.playerId, 1)}
            className="rounded p-0.5 text-emerald-300 hover:bg-emerald-500/20"
            title="+1 vida"
          >
            <Plus className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => onAdjustLife(player.playerId, 5)}
            className="rounded px-1 text-[10px] font-bold text-emerald-400 hover:bg-emerald-500/20"
            title="+5 vida"
          >
            +5
          </button>
        </div>
      </div>

      {/* Zones strip */}
      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
        <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950/70 px-1.5 py-0.5 text-slate-300">
          <Layers className="h-3 w-3 text-sky-400" />
          Grimório: <strong className="text-white">{player.libraryCount}</strong>
        </span>
        <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950/70 px-1.5 py-0.5 text-slate-300">
          Mão: <strong className="text-white">{player.handCount}</strong>
        </span>
        <button
          type="button"
          data-drop-zone={isLocal ? 'graveyard' : undefined}
          onClick={() => onOpenZone(player.playerId, 'graveyard')}
          className={`rounded-md border px-1.5 py-0.5 transition ${
            isGraveyardHovered
              ? 'border-rose-400 bg-rose-500/30 text-rose-100 ring-2 ring-rose-400/80 shadow-[0_0_16px_rgba(244,63,94,0.45)]'
              : isGraveyardHighlighted
                ? 'border-rose-400/70 bg-rose-500/15 text-rose-200 ring-1 ring-rose-400/40'
                : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-amber-400/50'
          }`}
        >
          Cemitério: <strong className="text-white">{player.zones.graveyard.length}</strong>
        </button>
        <button
          type="button"
          onClick={() => onOpenZone(player.playerId, 'exile')}
          className="rounded-md border border-slate-800 bg-slate-950/70 px-1.5 py-0.5 text-slate-300 hover:border-amber-400/50"
        >
          Exílio: <strong className="text-white">{player.zones.exile.length}</strong>
        </button>
        {showCommanderUi && (
          <button
            type="button"
            onClick={() => onOpenZone(player.playerId, 'commandZone')}
            className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-amber-200 hover:bg-amber-500/20"
          >
            <Sparkles className="h-3 w-3" />
            Cmd: {player.zones.commandZone.length}
            {player.commanderIds.map((cmdId, idx) => (
              <span key={cmdId} className="ml-0.5 font-mono text-[9px] text-amber-300">
                {idx > 0 ? '/' : ''}+{getCommanderTaxExtraCost(player as unknown as PlayerState, cmdId)}
              </span>
            ))}
          </button>
        )}

        {/* EDH Status HUD: Monarch, Poison, Energy, Experience */}
        <button
          type="button"
          onClick={() => onSetMonarch?.(isMonarch ? null : player.playerId)}
          title={isMonarch ? 'Remover Monarca' : 'Tornar Monarca'}
          className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 transition ${
            isMonarch
              ? 'border-amber-400 bg-amber-500/25 font-bold text-amber-200 ring-1 ring-amber-400/50'
              : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-amber-400/40 hover:text-amber-200'
          }`}
        >
          <Crown className={`h-3 w-3 ${isMonarch ? 'fill-amber-400 text-amber-300' : ''}`} />
          {isMonarch ? 'Monarca' : 'Mon.'}
        </button>

        <span
          className={`inline-flex items-center gap-0.5 rounded-md border px-1 py-0.5 ${
            player.poisonCounters >= 10
              ? 'border-rose-500 bg-rose-500/25 text-rose-200'
              : player.poisonCounters > 0
                ? 'border-lime-500/60 bg-lime-500/15 text-lime-200'
                : 'border-slate-800 bg-slate-950/70 text-slate-400'
          }`}
          title="Marcadores de Veneno (10 = derrota)"
        >
          <Droplets className="h-2.5 w-2.5 text-lime-400" />
          <button
            type="button"
            onClick={() => onAdjustCounterStat?.(player.playerId, 'poison', -1)}
            className="rounded px-0.5 text-[9px] hover:bg-slate-800"
            title="-1 veneno"
          >
            -
          </button>
          <strong className="font-mono text-white">{player.poisonCounters}/10</strong>
          <button
            type="button"
            onClick={() => onAdjustCounterStat?.(player.playerId, 'poison', 1)}
            className="rounded px-0.5 text-[9px] hover:bg-slate-800"
            title="+1 veneno"
          >
            +
          </button>
        </span>

        <span
          className={`inline-flex items-center gap-0.5 rounded-md border px-1 py-0.5 ${
            player.energyCounters > 0
              ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
              : 'border-slate-800 bg-slate-950/70 text-slate-400'
          }`}
          title="Marcadores de Energia"
        >
          <Zap className="h-2.5 w-2.5 text-cyan-400" />
          <button
            type="button"
            onClick={() => onAdjustCounterStat?.(player.playerId, 'energy', -1)}
            className="rounded px-0.5 text-[9px] hover:bg-slate-800"
            title="-1 energia"
          >
            -
          </button>
          <strong className="font-mono text-white">{player.energyCounters}</strong>
          <button
            type="button"
            onClick={() => onAdjustCounterStat?.(player.playerId, 'energy', 1)}
            className="rounded px-0.5 text-[9px] hover:bg-slate-800"
            title="+1 energia"
          >
            +
          </button>
        </span>

        <span
          className={`inline-flex items-center gap-0.5 rounded-md border px-1 py-0.5 ${
            player.experienceCounters > 0
              ? 'border-violet-500/60 bg-violet-500/15 text-violet-200'
              : 'border-slate-800 bg-slate-950/70 text-slate-400'
          }`}
          title="Marcadores de Experiência"
        >
          <Star className="h-2.5 w-2.5 text-violet-400" />
          <button
            type="button"
            onClick={() => onAdjustCounterStat?.(player.playerId, 'experience', -1)}
            className="rounded px-0.5 text-[9px] hover:bg-slate-800"
            title="-1 experiência"
          >
            -
          </button>
          <strong className="font-mono text-white">{player.experienceCounters}</strong>
          <button
            type="button"
            onClick={() => onAdjustCounterStat?.(player.playerId, 'experience', 1)}
            className="rounded px-0.5 text-[9px] hover:bg-slate-800"
            title="+1 experiência"
          >
            +
          </button>
        </span>
      </div>

      {/* Revealed opponent hand cards */}
      {!isLocal && player.zones.hand.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[10px] text-sky-200">
          <Eye className="h-3 w-3" />
          <span>Reveladas:</span>
          {player.zones.hand.map((cid) => {
            const inst = state.cards[cid];
            const def = inst ? state.definitions[inst.definitionId] : undefined;
            if (!inst || !def) return null;
            return (
              <button
                key={cid}
                type="button"
                onClick={() => onInspectCard(def, inst)}
                className="rounded bg-slate-900 px-1.5 py-0.5 font-semibold text-white hover:bg-slate-800"
              >
                {def.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Commander Damage Received */}
      {activeCommanderDamageEntries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-[9px]">
          {activeCommanderDamageEntries.map(({ cmdId, cmdName, dmg }) => (
            <div
              key={cmdId}
              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 ${
                dmg >= 21
                  ? 'border-rose-500 bg-rose-500/25 text-rose-200'
                  : dmg >= 15
                    ? 'border-amber-500/70 bg-amber-500/20 text-amber-200'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400'
              }`}
            >
              <Flame className="h-2.5 w-2.5 text-amber-400" />
              <span className="max-w-[70px] truncate">{cmdName}:</span>
              <strong className="font-mono text-white">{dmg}/21</strong>
              <button
                type="button"
                onClick={() => onAdjustCommanderDamage(player.playerId, cmdId, 1)}
                className="rounded px-0.5 font-bold text-amber-300 hover:bg-amber-500/20"
                title="+1 dano de comandante"
              >
                +
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Commander Zone (compact horizontal strip; auto-collapses when all commanders are on battlefield) */}
      {showCommanderUi && (isLocal ? (() => {
        const allOnBattlefield =
          player.commanderIds.length > 0 &&
          player.commanderIds.every((cmdId) => state.cards[cmdId]?.zone === 'battlefield');

        if (allOnBattlefield) {
          return (
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-2 py-1 text-[10px]">
              <Crown className="h-3 w-3 shrink-0 text-amber-300" />
              <span className="font-semibold text-emerald-300">Cmd em jogo:</span>
              {player.commanderIds.map((cmdId) => {
                const cmdInst = state.cards[cmdId];
                const cmdDef = cmdInst ? state.definitions[cmdInst.definitionId] : undefined;
                if (!cmdInst || !cmdDef) return null;
                const tax = getCommanderTaxExtraCost(player as unknown as PlayerState, cmdId);
                return (
                  <button
                    key={cmdId}
                    type="button"
                    onClick={() => onInspectCard(cmdDef, cmdInst)}
                    onMouseEnter={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      onHoverCard({ def: cmdDef, inst: cmdInst, anchorX: rect.left + rect.width / 2 });
                    }}
                    onMouseLeave={() => onHoverCard(null)}
                    className="inline-flex items-center gap-1 rounded bg-slate-900/90 px-1.5 py-0.5 font-semibold text-slate-100 ring-1 ring-emerald-500/30 hover:bg-slate-800"
                  >
                    <span className="max-w-[140px] truncate">{cmdDef.name}</span>
                    <span className="font-mono text-[9px] text-amber-300">+{tax}</span>
                  </button>
                );
              })}
            </div>
          );
        }

        return (
          <div className="rounded-xl border border-amber-500/35 bg-amber-950/15 p-1.5">
            {player.commanderIds.length === 0 ? (
              <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-[10px] text-rose-200">
                Nenhum comandante definido neste deck.
              </p>
            ) : (
              <div
                className={`grid gap-1.5 ${
                  player.commanderIds.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {player.commanderIds.map((cmdId) => {
                  const cmdInst = state.cards[cmdId];
                  const cmdDef = cmdInst ? state.definitions[cmdInst.definitionId] : undefined;
                  if (!cmdInst || !cmdDef) return null;

                  const status = getCommanderCastStatus(state, player.playerId, cmdId);
                  const thumbUrl = getCardImageUrl(cmdDef, cmdInst.activeFace, ['thumb', 'grid']);
                  const dealtEntries = state.turnOrder
                    .filter((pid) => pid !== player.playerId)
                    .map((pid) => ({
                      pid,
                      name: state.players[pid]?.name ?? pid,
                      dmg: state.players[pid]?.commanderDamageReceived[cmdId] ?? 0,
                    }))
                    .filter((entry) => entry.dmg > 0);
                  const canReturnToCmd =
                    !status.inCommandZone &&
                    (cmdInst.zone === 'graveyard' || cmdInst.zone === 'exile') &&
                    Boolean(onReturnCommanderToZone);

                  return (
                    <div
                      key={cmdId}
                      className="flex items-center gap-2 rounded-lg border border-amber-500/25 bg-slate-950/70 px-2 py-1"
                    >
                      <button
                        type="button"
                        onClick={() => onInspectCard(cmdDef, cmdInst)}
                        onMouseEnter={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          onHoverCard({ def: cmdDef, inst: cmdInst, anchorX: rect.left + rect.width / 2 });
                        }}
                        onMouseLeave={() => onHoverCard(null)}
                        className={`relative h-10 w-7 shrink-0 overflow-hidden rounded border border-amber-400/40 bg-slate-900 ${
                          status.inCommandZone ? '' : 'opacity-65'
                        }`}
                        title={cmdDef.name}
                      >
                        {thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt={cmdDef.name}
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <Crown className="mx-auto mt-2.5 h-3.5 w-3.5 text-amber-300" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[11px] font-bold text-slate-100">
                            {cmdDef.name}
                          </span>
                          <ManaCostBadges manaCost={cmdDef.manaCost} size="xs" />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 text-[9px] text-slate-300">
                          <span className="inline-flex items-center gap-0.5 text-amber-300">
                            Taxa <strong className="font-mono">+{status.tax}</strong>
                          </span>
                          <span>
                            Custo <strong className="font-mono text-white">{status.totalCost}</strong>
                          </span>
                          {!status.inCommandZone && (
                            <span className="text-slate-400">{ZONE_LABELS[cmdInst.zone]}</span>
                          )}
                          {dealtEntries.map((entry) => (
                            <span
                              key={entry.pid}
                              className={`rounded px-1 font-mono ${
                                entry.dmg >= 21
                                  ? 'bg-rose-500/25 text-rose-200'
                                  : 'bg-amber-500/15 text-amber-200'
                              }`}
                              title={`Dano de comandante causado em ${entry.name}`}
                            >
                              {entry.name}: {entry.dmg}/21
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="shrink-0">
                        {status.inCommandZone ? (
                          <button
                            type="button"
                            disabled={!status.canCast}
                            onClick={() => onCastCommander?.(cmdId)}
                            title={
                              status.canCast
                                ? `Conjurar ${cmdDef.name} (${status.totalCost})`
                                : status.reason ?? 'Não pode conjurar agora'
                            }
                            className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-2 py-1 text-[10px] font-bold text-slate-950 shadow transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-400 disabled:shadow-none"
                          >
                            <Play className="h-2.5 w-2.5" />
                            Conjurar ({status.totalCost})
                          </button>
                        ) : canReturnToCmd ? (
                          <button
                            type="button"
                            onClick={() => onReturnCommanderToZone?.(cmdId)}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-400/60 bg-amber-500/20 px-2 py-1 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/30"
                            title="Retornar à Zona de Comando"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            Cmd
                          </button>
                        ) : (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
                            Em jogo
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })() : (
        player.zones.commandZone.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-100">
            <Crown className="h-3 w-3 shrink-0 text-amber-300" />
            <span className="font-semibold text-amber-300">Zona Cmd:</span>
            {player.zones.commandZone.map((cmdId) => {
              const cmdInst = state.cards[cmdId];
              const cmdDef = cmdInst ? state.definitions[cmdInst.definitionId] : undefined;
              if (!cmdInst || !cmdDef) return null;
              const tax = getCommanderTaxExtraCost(player as unknown as PlayerState, cmdId);
              return (
                <button
                  key={cmdId}
                  type="button"
                  onClick={() => onInspectCard(cmdDef, cmdInst)}
                  onMouseEnter={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    onHoverCard({ def: cmdDef, inst: cmdInst, anchorX: rect.left + rect.width / 2 });
                  }}
                  onMouseLeave={() => onHoverCard(null)}
                  className="inline-flex items-center gap-1 rounded bg-slate-900/90 px-1.5 py-0.5 font-semibold text-white ring-1 ring-amber-400/30 hover:bg-slate-800"
                >
                  <span className="max-w-[140px] truncate">{cmdDef.name}</span>
                  <span className="font-mono text-[9px] text-amber-300">(+{tax})</span>
                </button>
              );
            })}
          </div>
        )
      ))}

      {/* Battlefield drop zone wrapper (local player only) */}
      <div
        data-drop-zone={isLocal ? 'battlefield' : undefined}
        className={`relative flex flex-col gap-2 rounded-xl transition ${
          isBattlefieldHovered
            ? 'bg-emerald-500/10 ring-2 ring-emerald-400/90 shadow-[0_0_24px_rgba(16,185,129,0.28)]'
            : isBattlefieldHighlighted
              ? 'bg-amber-500/5 ring-1 ring-amber-400/60 ring-offset-0'
              : ''
        }`}
      >
        {isBattlefieldHighlighted && (
          <div className="pointer-events-none flex justify-center pt-1">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold shadow ${
                isBattlefieldHovered
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/50'
              }`}
            >
              Solte aqui para conjurar
            </span>
          </div>
        )}

        {/* Battlefield — Creatures / Non-lands (identical tokens stacked) */}
        <div className="min-h-[76px] rounded-xl border border-slate-800/70 bg-slate-950/45 p-2">
          {nonLandGroups.length === 0 ? (
            <p className="py-5 text-center text-[10px] text-slate-600">Sem permanentes</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {nonLandGroups.flatMap((group) => {
                const isExpanded = expandedGroups.has(group.key);
                const idsToRender =
                  group.instanceIds.length > 1 && !isExpanded
                    ? [group.primaryId]
                    : group.instanceIds;

                return idsToRender.map((cid, idx) => {
                  const inst = state.cards[cid];
                  const def = inst ? state.definitions[inst.definitionId] : undefined;
                  if (!inst || !def) return null;

                  const isStacked = group.instanceIds.length > 1 && !isExpanded;
                  const stackCount = isStacked ? group.instanceIds.length : 1;

                  // Compact pill rendering for stacked Treasure tokens
                  if (group.isTreasure && isStacked) {
                    return (
                      <div key={group.key} className="flex items-center gap-0.5 self-center">
                        <button
                          type="button"
                          onClick={() => onSelectCard(cid)}
                          onDoubleClick={() => onCardDoubleClick(cid)}
                          onMouseEnter={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            onHoverCard({ def, inst, anchorX: rect.left + rect.width / 2 });
                          }}
                          onMouseLeave={() => onHoverCard(null)}
                          className={`inline-flex items-center gap-1 rounded-lg border border-amber-400/60 bg-amber-950/75 px-2 py-1 text-[10px] font-bold text-amber-200 shadow hover:bg-amber-900/80 ${
                            inst.tapped ? 'opacity-60' : ''
                          }`}
                          title={`${def.name} ×${stackCount}${inst.tapped ? ' (virados)' : ''}`}
                        >
                          <Sparkles className="h-3 w-3 text-amber-300" />
                          <span>{def.name}</span>
                          <span className="rounded bg-amber-500 px-1 py-0 font-mono text-[9px] font-black text-slate-950">
                            ×{stackCount}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleGroupExpanded(group.key)}
                          className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-[9px] font-bold text-slate-300 hover:border-amber-400/60"
                          title="Expandir cópias"
                          aria-label={`Expandir ${def.name}`}
                        >
                          +
                        </button>
                      </div>
                    );
                  }

                  const stats = def.isCreature ? getEffectiveCardStats(inst, def, statsMap) : undefined;
                  const activeAttack = combat?.attackers.find((a) => a.attackerId === cid);
                  const pendingDefenderId = pendingAttackers.get(cid);
                  const assignedDefenderId = activeAttack?.defenderPlayerId ?? pendingDefenderId;
                  const isPickingThis = pickingAttackerId === cid;
                  const isAttacking = Boolean(assignedDefenderId) || isPickingThis;
                  const isBlocking =
                    pendingBlockers.has(cid) ||
                    Boolean(combat?.blockers.some((b) => b.blockerId === cid));
                  const isBlockTarget = activeBlockTargetAttackerId === cid;
                  const defenderName = assignedDefenderId
                    ? state.players[assignedDefenderId]?.name ?? '?'
                    : undefined;
                  const combatBadge = assignedDefenderId
                    ? `Atacando: ${defenderName}`
                    : isPickingThis
                      ? 'Escolher alvo…'
                      : isBlocking
                        ? '🛡'
                        : undefined;

                  const attachedCards = attachmentsByTarget.get(cid) ?? [];
                  const tempProt = inst.tempKeywords.filter(
                    (kw) => kw === 'hexproof' || kw === 'indestructible',
                  );

                  return (
                    <div
                      key={isStacked ? group.key : cid}
                      className="flex flex-col items-center gap-0.5"
                    >
                      <div
                        className={`relative ${
                          isStacked ? 'mr-1.5 mb-1.5' : ''
                        }`}
                      >
                        {isStacked && (
                          <>
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 translate-x-[5px] translate-y-[5px] rounded-lg border border-slate-600/70 bg-slate-900/90"
                            />
                            {stackCount >= 3 && (
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 translate-x-[2.5px] translate-y-[2.5px] rounded-lg border border-slate-500/80 bg-slate-800/95"
                              />
                            )}
                          </>
                        )}
                        <div className="relative">
                          <CardVisual
                            definition={def}
                            instance={inst}
                            size={cardSize}
                            selected={selectedCardId === cid || isBlockTarget || isPickingThis}
                            isAttacker={isAttacking}
                            isBlocker={isBlocking}
                            combatBadge={combatBadge}
                            hasAttachments={attachedCards.length > 0}
                            effectivePower={stats?.power}
                            effectiveToughness={stats?.toughness}
                            onClick={() => onSelectCard(cid)}
                            onDoubleClick={() => onCardDoubleClick(cid)}
                            onInspect={() => onInspectCard(def, inst)}
                            onMouseEnter={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              onHoverCard({ def, inst, anchorX: rect.left + rect.width / 2 });
                            }}
                            onMouseLeave={() => onHoverCard(null)}
                          />
                          {isStacked && (
                            <span className="pointer-events-none absolute -right-1.5 -top-1.5 z-10 rounded-full border border-amber-300 bg-amber-500 px-1.5 py-0 font-mono text-[10px] font-black text-slate-950 shadow">
                              ×{stackCount}
                            </span>
                          )}
                          {isStacked && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleGroupExpanded(group.key);
                              }}
                              className="absolute -bottom-1 -right-1 z-10 flex h-4 w-4 items-center justify-center rounded-full border border-slate-600 bg-slate-950 text-[10px] font-bold text-slate-200 hover:border-amber-400 hover:text-amber-300"
                              title="Expandir cópias"
                              aria-label={`Expandir ${def.name}`}
                            >
                              +
                            </button>
                          )}
                          {isExpanded && group.instanceIds.length > 1 && idx === 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleGroupExpanded(group.key);
                              }}
                              className="absolute -bottom-1 -right-1 z-10 flex h-4 w-4 items-center justify-center rounded-full border border-amber-400 bg-slate-950 text-[10px] font-bold text-amber-300 hover:bg-amber-950"
                              title="Agrupar novamente"
                              aria-label={`Agrupar ${def.name}`}
                            >
                              −
                            </button>
                          )}
                        </div>
                      </div>

                      {isStacked && isCombatSelectionPhase && def.isCreature && (
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => onSelectCard(group.primaryId)}
                            className="rounded border border-amber-500/50 bg-amber-500/15 px-1 py-0 text-[8px] font-bold text-amber-200 hover:bg-amber-500/30"
                            title="Enviar 1 token para combate"
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              for (const tid of group.instanceIds) {
                                onSelectCard(tid);
                              }
                            }}
                            className="rounded border border-rose-500/50 bg-rose-500/15 px-1 py-0 text-[8px] font-bold text-rose-200 hover:bg-rose-500/30"
                            title={`Enviar todos (${stackCount}) para combate`}
                          >
                            Todos
                          </button>
                        </div>
                      )}

                      {tempProt.length > 0 && (
                        <div className="flex max-w-[96px] flex-wrap justify-center gap-0.5">
                          {tempProt.map((kw) => (
                            <span
                              key={kw}
                              title={
                                kw === 'indestructible'
                                  ? 'Indestrutível até o fim do turno'
                                  : 'Resistência a magia (Hexproof) até o fim do turno'
                              }
                              className="rounded border border-sky-400/50 bg-sky-950/90 px-1 py-0.5 text-[8px] font-bold text-sky-200"
                            >
                              🛡 {kw === 'indestructible' ? 'Indestr. EOT' : 'Hexproof EOT'}
                            </span>
                          ))}
                        </div>
                      )}
                      {attachedCards.length > 0 && (
                        <div className="flex max-w-[92px] flex-wrap justify-center gap-0.5">
                          {attachedCards.map((att) => {
                            const attDef = state.definitions[att.definitionId];
                            if (!attDef) return null;
                            return (
                              <button
                                key={att.instanceId}
                                type="button"
                                onClick={() => onInspectCard(attDef, att)}
                                onMouseEnter={(e) => {
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  onHoverCard({ def: attDef, inst: att, anchorX: rect.left + rect.width / 2 });
                                }}
                                onMouseLeave={() => onHoverCard(null)}
                                className="max-w-[88px] truncate rounded border border-amber-400/50 bg-amber-950/80 px-1 py-0.5 text-[8px] font-semibold text-amber-200 hover:bg-amber-900"
                                title={`Acoplada: ${attDef.name}`}
                              >
                                {attDef.name}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                });
              })}
            </div>
          )}
        </div>

        {/* Battlefield — Lands (identical lands stacked by name + tapped state) */}
        {landGroups.length > 0 && (
          <div className="flex flex-wrap gap-2 rounded-xl border border-slate-800/50 bg-slate-950/30 p-1.5">
            {landGroups.flatMap((group) => {
              const isExpanded = expandedGroups.has(group.key);
              const idsToRender =
                group.instanceIds.length > 1 && !isExpanded
                  ? [group.primaryId]
                  : group.instanceIds;

              return idsToRender.map((cid, idx) => {
                const inst = state.cards[cid];
                const def = inst ? state.definitions[inst.definitionId] : undefined;
                if (!inst || !def) return null;

                const isStacked = group.instanceIds.length > 1 && !isExpanded;
                const stackCount = isStacked ? group.instanceIds.length : 1;

                return (
                  <div
                    key={isStacked ? group.key : cid}
                    className={`relative ${isStacked ? 'mr-1 mb-1' : ''}`}
                  >
                    {isStacked && (
                      <>
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 translate-x-[4px] translate-y-[4px] rounded-md border border-slate-600/70 bg-slate-900/90"
                        />
                        {stackCount >= 3 && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 translate-x-[2px] translate-y-[2px] rounded-md border border-slate-500/80 bg-slate-800/95"
                          />
                        )}
                      </>
                    )}
                    <div className="relative">
                      <CardVisual
                        definition={def}
                        instance={inst}
                        size="xs"
                        selected={selectedCardId === cid}
                        onClick={() => onSelectCard(cid)}
                        onDoubleClick={() => onCardDoubleClick(cid)}
                        onInspect={() => onInspectCard(def, inst)}
                        onMouseEnter={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          onHoverCard({ def, inst, anchorX: rect.left + rect.width / 2 });
                        }}
                        onMouseLeave={() => onHoverCard(null)}
                      />
                      {isStacked && (
                        <>
                          <span className="pointer-events-none absolute -right-1.5 -top-1.5 z-10 rounded-full border border-amber-300 bg-amber-500 px-1 py-0 font-mono text-[9px] font-black text-slate-950 shadow">
                            ×{stackCount}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleGroupExpanded(group.key);
                            }}
                            className="absolute -bottom-1 -right-1 z-10 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-slate-600 bg-slate-950 text-[9px] font-bold text-slate-200 hover:border-amber-400 hover:text-amber-300"
                            title="Expandir terrenos"
                            aria-label={`Expandir ${def.name}`}
                          >
                            +
                          </button>
                        </>
                      )}
                      {isExpanded && group.instanceIds.length > 1 && idx === 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleGroupExpanded(group.key);
                          }}
                          className="absolute -bottom-1 -right-1 z-10 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-amber-400 bg-slate-950 text-[9px] font-bold text-amber-300 hover:bg-amber-950"
                          title="Agrupar terrenos novamente"
                          aria-label={`Agrupar ${def.name}`}
                        >
                          −
                        </button>
                      )}
                    </div>
                  </div>
                );
              });
            })}
          </div>
        )}
      </div>
    </div>
  );
}
