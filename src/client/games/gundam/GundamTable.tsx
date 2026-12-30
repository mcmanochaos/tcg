import { useMemo, useState } from 'react';
import { ArrowLeft, MessageSquare, Pause, Play, RotateCcw, Shield, Swords, X } from 'lucide-react';
import { ChatDrawer } from '../edh/ChatDrawer.tsx';
import { GameTutorialButton } from '../../components/GameTutorial.tsx';
import {
  canUnitAttack,
  defOf,
  getKeywords,
  getUnitAp,
  getUnitHp,
  isLinked,
  legalAttackTargets,
} from '../../../shared/games/gundam/engine.ts';
import {
  GUNDAM_COLOR_LABELS,
  GUNDAM_KEYWORD_LABELS,
  GUNDAM_PHASE_LABELS,
  type GundamAction,
  type GundamCardDefinition,
  type GundamCardInstance,
  type GundamGameState,
  type SanitizedGundamPlayerState,
  type SanitizedGundamState,
} from '../../../shared/games/gundam/types.ts';
import type { ChatMessage, ReactionEvent } from '../../../shared/platform/types.ts';

interface GundamTableProps {
  roomId: string;
  state: SanitizedGundamState;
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
  onAction: (action: GundamAction) => void;
  onSendChat: (text: string) => void;
  onSendReaction: (emoji: string) => void;
  onLeave: () => void;
  onRematch?: () => void;
}

const COLOR_BADGE: Record<string, string> = {
  Blue: 'bg-sky-500/25 text-sky-200 ring-sky-400/50',
  Green: 'bg-emerald-500/25 text-emerald-200 ring-emerald-400/50',
  Red: 'bg-rose-500/25 text-rose-200 ring-rose-400/50',
  White: 'bg-slate-100/20 text-slate-100 ring-slate-300/50',
  Purple: 'bg-purple-500/25 text-purple-200 ring-purple-400/50',
};

/** Rebuild a pseudo full state so engine helpers (AP/HP/keywords) work. */
function asFullState(state: SanitizedGundamState): GundamGameState {
  const players: GundamGameState['players'] = {};
  for (const p of Object.values(state.players)) {
    players[p.playerId] = {
      ...p,
      zones: {
        deck: Array.from({ length: p.deckCount }, (_, i) => `hidden-deck-${p.playerId}-${i}`),
        hand: p.zones.hand.length > 0
          ? p.zones.hand
          : Array.from({ length: p.handCount }, (_, i) => `hidden-hand-${p.playerId}-${i}`),
        battle: p.zones.battle,
        shields: Array.from({ length: p.shieldCount }, (_, i) => `hidden-shield-${p.playerId}-${i}`),
        base: p.zones.base,
        trash: p.zones.trash,
        removal: p.zones.removal,
      },
    };
  }
  return {
    ...state,
    players,
    pendingChoice: state.pendingChoice as GundamGameState['pendingChoice'],
    triggerQueue: [],
    endActionPasses: [],
    undoStack: [],
    firstTurnStarted: true,
    pendingTurnStartPlayerId: null,
    nextInstanceSeq: 0,
    specialMoveActivatedTurn: {},
    ownEffectDestroyedTurn: {},
  } as GundamGameState;
}

function CardTile({
  def,
  inst,
  full,
  size = 'sm',
  selected = false,
  targetable = false,
  onClick,
  onHover,
}: {
  def: GundamCardDefinition;
  inst?: GundamCardInstance;
  full: GundamGameState;
  size?: 'xs' | 'sm' | 'md';
  selected?: boolean;
  targetable?: boolean;
  onClick?: () => void;
  onHover?: (def: GundamCardDefinition | null) => void;
}) {
  const width = size === 'md' ? 'w-24 sm:w-28' : size === 'xs' ? 'w-14 sm:w-16' : 'w-[4.5rem] sm:w-20';
  const isUnit = def.type === 'unit' || def.type === 'unit_token';
  const ap = inst && isUnit ? getUnitAp(full, inst) : def.ap;
  const hp = inst && (isUnit || def.type === 'base' || def.type === 'ex_base')
    ? getUnitHp(full, inst) - (inst.damage ?? 0)
    : def.hp;
  const keywords = inst && isUnit ? getKeywords(full, inst) : def.keywords;
  const linked = inst ? isLinked(full, inst) : false;
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => onHover?.(def)}
      onMouseLeave={() => onHover?.(null)}
      className={`group relative shrink-0 overflow-hidden rounded-lg border text-left shadow transition ${width} ${
        selected
          ? 'border-amber-300 ring-2 ring-amber-300/70'
          : targetable
            ? 'border-rose-400 ring-2 ring-rose-400/70'
            : 'border-slate-600/80 hover:border-slate-300'
      } ${inst?.rested ? 'rotate-3 opacity-80 saturate-50' : ''}`}
      title={`${def.name} — ${def.effectText}`}
    >
      {def.imageUrl ? (
        <img src={def.imageUrl} alt={def.name} className="aspect-[63/88] w-full object-cover" loading="lazy" />
      ) : (
        <div className="flex aspect-[63/88] w-full flex-col justify-between bg-gradient-to-b from-slate-700 to-slate-900 p-1.5">
          <span className="text-[10px] font-bold leading-tight text-slate-100">{def.name}</span>
          <span className="text-[9px] leading-tight text-slate-300">{def.effectText.slice(0, 90)}</span>
        </div>
      )}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-slate-950/85 px-1 py-0.5">
        <span className="block truncate text-[9px] font-bold text-slate-100">{def.name}</span>
        <span className="flex flex-wrap items-center gap-1 text-[9px] text-slate-300">
          {def.level !== null && <span>Lv.{def.level}</span>}
          {def.cost !== null && <span>· custo {def.cost}</span>}
          {ap !== null && ap !== undefined && <span className="font-bold text-amber-300">{ap} AP</span>}
          {hp !== null && hp !== undefined && <span className="font-bold text-emerald-300">{hp} HP</span>}
          {def.apBonus !== undefined && <span>+{def.apBonus}/+{def.hpBonus}</span>}
          {linked && <span className="font-bold text-sky-300">LINK</span>}
        </span>
        {keywords.length > 0 && (
          <span className="block truncate text-[8px] text-sky-200">
            {keywords.map((k) => `${GUNDAM_KEYWORD_LABELS[k.keyword]}${k.value ? ` ${k.value}` : ''}`).join(' · ')}
          </span>
        )}
      </span>
      {inst && inst.damage > 0 && (
        <span className="absolute right-1 top-1 rounded bg-rose-600 px-1 text-[10px] font-black text-white">
          -{inst.damage}
        </span>
      )}
      {inst?.pilotId && full.cards[inst.pilotId] && (
        <span className="absolute left-1 top-1 max-w-[85%] truncate rounded bg-sky-700/90 px-1 text-[8px] font-bold text-white">
          {defOf(full, full.cards[inst.pilotId]).name}
        </span>
      )}
    </button>
  );
}

function PlayerBar({
  player,
  isActive,
  label,
}: {
  player: SanitizedGundamPlayerState;
  isActive: boolean;
  label: string;
}) {
  const activeRes = player.resources.filter((r) => !r.rested).length;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
      <span className={`font-bold ${isActive ? 'text-amber-300' : 'text-slate-100'}`}>
        {label}: {player.name}
      </span>
      <span title="Shields restantes">🛡️ {player.shieldCount} Shields</span>
      <span title="Resources ativos / total (Level)">⚡ {activeRes}/{player.resources.length} Resources</span>
      <span>🃏 mão {player.handCount}</span>
      <span>deck {player.deckCount}</span>
      <span>trash {player.zones.trash.length}</span>
      <span className="hidden sm:inline">{player.deckName}</span>
      {player.colors.map((c) => (
        <span key={c} className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${COLOR_BADGE[c] ?? ''}`}>
          {GUNDAM_COLOR_LABELS[c]}
        </span>
      ))}
    </div>
  );
}

function ResourcePips({ player }: { player: SanitizedGundamPlayerState }) {
  return (
    <div className="flex flex-wrap items-center gap-1" title="Resources (EX em dourado)">
      {player.resources.map((r) => (
        <span
          key={r.id}
          className={`flex h-6 w-4 items-center justify-center rounded-sm border text-[8px] font-black ${
            r.ex
              ? 'border-amber-300 bg-amber-500/40 text-amber-100'
              : 'border-sky-400/60 bg-sky-600/30 text-sky-100'
          } ${r.rested ? 'rotate-90 opacity-50' : ''}`}
        >
          {r.ex ? 'EX' : 'R'}
        </span>
      ))}
      {player.resources.length === 0 && <span className="text-[10px] text-slate-500">sem Resources</span>}
    </div>
  );
}

export function GundamTable(props: GundamTableProps) {
  const { state, playerId, onAction, onLeave } = props;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [attackMode, setAttackMode] = useState(false);
  const [pairMode, setPairMode] = useState(false);
  const [hoverDef, setHoverDef] = useState<GundamCardDefinition | null>(null);
  const [inspectDef, setInspectDef] = useState<GundamCardDefinition | null>(null);
  const [choicePicks, setChoicePicks] = useState<string[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const full = useMemo(() => asFullState(state), [state]);
  const me = state.players[playerId];
  const oppId = state.turnOrder.find((id) => id !== playerId) ?? '';
  const opp = state.players[oppId];
  if (!me || !opp) return null;

  const isMyTurn = state.activePlayerId === playerId;
  const battle = state.pendingBattle;
  const choice = state.pendingChoice;
  const myChoice = choice && choice.playerId === playerId ? choice : null;
  const inActionWindow =
    (battle?.step === 'action' && battle.actionPriorityId === playerId) ||
    state.endActionPriorityId === playerId;
  const waitingBlock = battle?.step === 'block' && battle.defenderPlayerId === playerId;

  const selected = selectedId ? state.cards[selectedId] : null;
  const selectedDef = selected ? state.definitions[selected.code] : null;
  const attackTargets = selected && attackMode ? legalAttackTargets(full, selected) : [];

  const clearSelection = () => {
    setSelectedId(null);
    setAttackMode(false);
    setPairMode(false);
  };

  const handleCardClick = (inst: GundamCardInstance) => {
    if (attackMode && selected && attackTargets.includes(inst.instanceId)) {
      onAction({ type: 'declare_attack', attackerInstanceId: selected.instanceId, targetInstanceId: inst.instanceId });
      clearSelection();
      return;
    }
    if (pairMode && selected && inst.ownerId === playerId && inst.zone === 'battle') {
      onAction({ type: 'pair_pilot', cardInstanceId: selected.instanceId, targetInstanceId: inst.instanceId });
      clearSelection();
      return;
    }
    setSelectedId(inst.instanceId === selectedId ? null : inst.instanceId);
    setAttackMode(false);
    setPairMode(false);
  };

  const renderZone = (player: SanitizedGundamPlayerState, zone: 'battle' | 'base') => (
    <div className="flex min-h-[5.5rem] flex-wrap items-start gap-2">
      {player.zones[zone].map((id) => {
        const inst = state.cards[id];
        if (!inst) return null;
        const def = state.definitions[inst.code];
        if (!def) return null;
        return (
          <CardTile
            key={id}
            def={def}
            inst={inst}
            full={full}
            selected={selectedId === id}
            targetable={attackMode && attackTargets.includes(id)}
            onClick={() => handleCardClick(inst)}
            onHover={setHoverDef}
          />
        );
      })}
      {player.zones[zone].length === 0 && (
        <span className="text-xs text-slate-500">{zone === 'battle' ? 'Nenhuma Unit em jogo.' : 'Sem Base.'}</span>
      )}
    </div>
  );

  const statusLine = state.winnerId
    ? state.winnerId === playerId
      ? '🏆 Você venceu!'
      : 'Derrota — o oponente venceu.'
    : !me.mulliganResolved
      ? 'Decida o mulligan: manter a mão ou trocar a mão inteira (1 vez).'
      : waitingBlock
        ? 'Ataque declarado! Escolha um Blocker ou deixe passar.'
        : battle?.step === 'block'
          ? 'Aguardando o defensor decidir o Blocker...'
          : inActionWindow
            ? 'Janela de Action: ative Commands 【Action】 ou passe.'
            : battle || state.endActionPriorityId
              ? 'Janela de Action do oponente...'
              : isMyTurn
                ? `Seu turno ${state.turnNumber} · ${GUNDAM_PHASE_LABELS[state.phase]}`
                : `Turno do oponente · ${GUNDAM_PHASE_LABELS[state.phase]}`;

  return (
    <div className="mesa-felt flex h-dvh flex-col overflow-hidden text-slate-100">
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-800 bg-slate-950/70 px-3 py-2">
        <button type="button" onClick={onLeave} className="flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-700">
          <ArrowLeft size={14} /> Sair
        </button>
        <span className="text-sm font-black tracking-wide">GUNDAM <span className="text-amber-300">CARD GAME</span></span>
        <span className="text-xs text-slate-400">Sala {props.roomId}</span>
        <span className="ml-auto flex items-center gap-2">
          <GameTutorialButton game="gundam" />
          {props.hasBots && (
            <button type="button" onClick={() => props.onToggleBotsPause?.()} className="rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-700">
              {props.botsPaused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          )}
          <button type="button" onClick={() => setDrawerOpen(true)} className="flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-700">
            <MessageSquare size={14} /> Log/Chat
          </button>
        </span>
      </header>

      {props.toastText && (
        <div className="pointer-events-none fixed left-1/2 top-14 z-[60] -translate-x-1/2 rounded-xl bg-slate-900/95 px-4 py-2 text-sm font-semibold shadow-lg ring-1 ring-amber-400/50">
          {props.toastText}
        </div>
      )}
      {props.lastReaction && (
        <div className="pointer-events-none fixed right-4 top-16 z-[60] text-3xl">{props.lastReaction.emoji}</div>
      )}
      {hoverDef?.imageUrl && (
        <img
          src={hoverDef.imageUrl}
          alt={hoverDef.name}
          className="pointer-events-none fixed left-3 top-16 z-40 hidden w-52 rounded-xl shadow-2xl ring-1 ring-slate-500 md:block"
        />
      )}

      <main className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        {/* Opponent */}
        <section className="rounded-xl bg-slate-950/50 p-2 ring-1 ring-slate-800">
          <PlayerBar player={opp} isActive={state.activePlayerId === oppId} label="Oponente" />
          <div className="mt-1 flex flex-wrap items-start justify-between gap-2">
            <ResourcePips player={opp} />
            <div className="flex items-center gap-1" title="Shields (virados para baixo)">
              {Array.from({ length: opp.shieldCount }).map((_, i) => (
                <span key={i} className="flex h-9 w-6 items-center justify-center rounded border border-slate-500 bg-gradient-to-b from-slate-600 to-slate-800 text-[9px] font-black text-slate-200">
                  <Shield size={12} />
                </span>
              ))}
              {opp.shieldCount === 0 && <span className="text-[10px] font-bold text-rose-300">SEM SHIELDS</span>}
            </div>
          </div>
          <div className="mt-2 grid gap-2 lg:grid-cols-[1fr_auto]">
            {renderZone(opp, 'battle')}
            <div className="min-w-24">{renderZone(opp, 'base')}</div>
          </div>
        </section>

        {/* Status / banners */}
        <section className="my-2 flex flex-wrap items-center gap-2 rounded-xl bg-slate-900/80 px-3 py-2 ring-1 ring-slate-700">
          <span className="text-sm font-bold">{statusLine}</span>
          {battle && (
            <span className="text-xs text-rose-200">
              <Swords size={12} className="mr-1 inline" />
              {state.definitions[state.cards[battle.attackerInstanceId]?.code]?.name ?? 'Unit'} atacando{' '}
              {battle.targetInstanceId === 'player'
                ? state.players[battle.defenderPlayerId]?.name
                : state.definitions[state.cards[battle.blockerInstanceId ?? battle.targetInstanceId]?.code]?.name}
            </span>
          )}
          <span className="ml-auto flex flex-wrap gap-2">
            {!me.mulliganResolved && (
              <>
                <button type="button" onClick={() => onAction({ type: 'keep_hand' })} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold hover:bg-emerald-500">Manter mão</button>
                <button type="button" onClick={() => onAction({ type: 'mulligan' })} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold hover:bg-amber-500">Mulligan (mão inteira)</button>
              </>
            )}
            {waitingBlock && (
              <>
                {me.zones.battle
                  .map((id) => state.cards[id])
                  .filter((c) => c && !c.rested && getKeywords(full, c).some((k) => k.keyword === 'blocker'))
                  .map((c) => (
                    <button key={c.instanceId} type="button" onClick={() => onAction({ type: 'declare_blocker', blockerInstanceId: c.instanceId })} className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold hover:bg-sky-500">
                      Bloquear com {state.definitions[c.code]?.name}
                    </button>
                  ))}
                <button type="button" onClick={() => onAction({ type: 'declare_blocker', blockerInstanceId: null })} className="rounded-lg bg-slate-600 px-3 py-1.5 text-xs font-bold hover:bg-slate-500">Não bloquear</button>
              </>
            )}
            {inActionWindow && (
              <button type="button" onClick={() => onAction({ type: 'pass_action' })} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold hover:bg-emerald-500">Passar Action</button>
            )}
            {isMyTurn && !battle && !state.endActionPriorityId && me.mulliganResolved && !state.winnerId && (
              <button type="button" onClick={() => onAction({ type: 'pass_turn' })} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold hover:bg-amber-500">Passar turno</button>
            )}
            {attackMode && attackTargets.includes('player') && selected && (
              <button
                type="button"
                onClick={() => {
                  onAction({ type: 'declare_attack', attackerInstanceId: selected.instanceId, targetInstanceId: 'player' });
                  clearSelection();
                }}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold hover:bg-rose-500"
              >
                Atacar o jogador
              </button>
            )}
            {state.canUndo && !state.winnerId && (
              <button type="button" onClick={() => onAction({ type: 'undo' })} className="flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700">
                <RotateCcw size={12} /> Desfazer
              </button>
            )}
          </span>
        </section>

        {/* Me */}
        <section className="rounded-xl bg-slate-950/50 p-2 ring-1 ring-slate-800">
          <PlayerBar player={me} isActive={isMyTurn} label="Você" />
          <div className="mt-1 flex flex-wrap items-start justify-between gap-2">
            <ResourcePips player={me} />
            <div className="flex items-center gap-1" title="Seus Shields">
              {Array.from({ length: me.shieldCount }).map((_, i) => (
                <span key={i} className="flex h-9 w-6 items-center justify-center rounded border border-sky-500/70 bg-gradient-to-b from-sky-700 to-slate-800 text-[9px] font-black text-sky-100">
                  <Shield size={12} />
                </span>
              ))}
              {me.shieldCount === 0 && <span className="text-[10px] font-bold text-rose-300">SEM SHIELDS</span>}
            </div>
          </div>
          <div className="mt-2 grid gap-2 lg:grid-cols-[1fr_auto]">
            {renderZone(me, 'battle')}
            <div className="min-w-24">{renderZone(me, 'base')}</div>
          </div>
        </section>

        {/* Recent log */}
        <section className="mt-2 rounded-xl bg-slate-950/40 px-3 py-2 text-xs text-slate-300 ring-1 ring-slate-800">
          {state.log.slice(-4).map((entry) => (
            <p key={entry.id} className="truncate">{entry.text}</p>
          ))}
        </section>
      </main>

      {/* Selected card action bar */}
      {selected && selectedDef && (
        <div className="max-h-[26dvh] shrink-0 overflow-y-auto border-t border-slate-700 bg-slate-900/95 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold">{selectedDef.name}</span>
            <span className="text-xs text-slate-400">
              {selectedDef.type} · Lv.{selectedDef.level ?? '—'} · custo {selectedDef.cost ?? '—'}
              {selectedDef.traits.length > 0 && ` · ${selectedDef.traits.join(' / ')}`}
              {selectedDef.linkRefs.length > 0 && ` · Link: ${selectedDef.linkRefs.join(', ')}`}
            </span>
            <span className="ml-auto flex flex-wrap gap-2">
              {selected.zone === 'hand' && selected.ownerId === playerId && selectedDef.type !== 'pilot' && (
                <button type="button" onClick={() => { onAction({ type: 'play_card', cardInstanceId: selected.instanceId }); clearSelection(); }} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold hover:bg-emerald-500">
                  {selectedDef.type === 'command' ? 'Ativar Command' : 'Jogar'}
                </button>
              )}
              {selected.zone === 'hand' && selected.ownerId === playerId && (selectedDef.type === 'pilot' || selectedDef.type === 'command') && (
                <button type="button" onClick={() => setPairMode(true)} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${pairMode ? 'bg-sky-400 text-slate-900' : 'bg-sky-600 hover:bg-sky-500'}`}>
                  {pairMode ? 'Clique na Unit...' : 'Parear em Unit'}
                </button>
              )}
              {selected.zone === 'battle' && selected.ownerId === playerId && canUnitAttack(full, selected) && isMyTurn && !battle && (
                <button type="button" onClick={() => setAttackMode(true)} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${attackMode ? 'bg-rose-400 text-slate-900' : 'bg-rose-600 hover:bg-rose-500'}`}>
                  {attackMode ? 'Escolha o alvo...' : 'Atacar'}
                </button>
              )}
              {(selectedDef.abilities ?? [])
                .filter((a) => a.timing === 'activate_main' || a.timing === 'activate_action')
                .map((ability) => (
                  <button
                    key={ability.id}
                    type="button"
                    onClick={() => { onAction({ type: 'activate_effect', cardInstanceId: selected.instanceId, abilityId: ability.id }); clearSelection(); }}
                    className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold hover:bg-violet-500"
                  >
                    {ability.label ?? ability.id}
                  </button>
                ))}
              <button type="button" onClick={() => setInspectDef(selectedDef)} className="rounded-lg border border-slate-500 bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700">Ver carta</button>
              <button type="button" onClick={clearSelection} className="rounded-lg border border-slate-600 bg-slate-800 px-2 py-1.5 text-xs hover:bg-slate-700"><X size={12} /></button>
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">{selectedDef.effectText}</p>
        </div>
      )}

      {/* Hand footer */}
      <footer className="shrink-0 border-t border-slate-800 bg-slate-950/80 px-3 py-2">
        <div className="flex items-end gap-2 overflow-x-auto pb-1">
          {me.zones.hand.map((id) => {
            const inst = state.cards[id];
            if (!inst) return null;
            const def = state.definitions[inst.code];
            if (!def) return null;
            return (
              <CardTile
                key={id}
                def={def}
                inst={inst}
                full={full}
                size="md"
                selected={selectedId === id}
                onClick={() => handleCardClick(inst)}
                onHover={setHoverDef}
              />
            );
          })}
          {me.zones.hand.length === 0 && <span className="text-xs text-slate-500">Mão vazia.</span>}
          <span className="ml-auto flex shrink-0 flex-col gap-1">
            <button type="button" onClick={() => onAction({ type: 'concede' })} className="rounded-lg border border-rose-700 bg-rose-950/60 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/60">
              Desistir
            </button>
          </span>
        </div>
      </footer>

      {/* End banner */}
      {state.winnerId && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/70 p-4">
          <div className="mesa-panel w-full max-w-sm rounded-2xl p-6 text-center">
            <p className="text-2xl font-black">{state.winnerId === playerId ? '🏆 Vitória!' : 'Derrota'}</p>
            <p className="mt-1 text-sm text-slate-300">{state.log[state.log.length - 1]?.text}</p>
            <div className="mt-4 flex justify-center gap-2">
              {props.onRematch && (
                <button type="button" onClick={props.onRematch} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold hover:bg-emerald-500">Jogar de novo</button>
              )}
              <button type="button" onClick={onLeave} className="rounded-lg border border-slate-500 bg-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-700">Voltar ao início</button>
            </div>
          </div>
        </div>
      )}

      {/* Pending choice / Burst / mode modal */}
      {myChoice && (
        <div className="fixed inset-0 z-[66] flex items-end justify-center bg-slate-950/80 p-0 sm:items-center sm:p-4">
          <div className="mesa-panel max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl p-5 sm:rounded-2xl">
            <h3 className="text-base font-bold">{myChoice.prompt}</h3>
            {myChoice.kind === 'burst' ? (
              <div className="mt-3">
                <div className="flex flex-wrap gap-2">
                  {myChoice.candidateIds.map((id) => {
                    const inst = state.cards[id];
                    const def = inst ? state.definitions[inst.code] : null;
                    return def ? <CardTile key={id} def={def} inst={inst} full={full} size="md" onHover={setHoverDef} /> : null;
                  })}
                </div>
                <p className="mt-2 text-xs text-slate-300">
                  {myChoice.candidateIds.map((id) => state.definitions[state.cards[id]?.code]?.effectText).join(' ')}
                </p>
                <div className="mt-4 flex gap-2">
                  <button type="button" onClick={() => onAction({ type: 'resolve_burst', activate: true })} className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-bold hover:bg-amber-500">Ativar Burst</button>
                  <button type="button" onClick={() => onAction({ type: 'resolve_burst', activate: false })} className="rounded-lg border border-slate-500 bg-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-700">Não ativar</button>
                </div>
              </div>
            ) : myChoice.kind === 'mode' ? (
              <div className="mt-4 flex flex-col gap-2">
                {(myChoice.modes ?? []).map((label, index) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => onAction({ type: 'resolve_choice', chosenIds: [String(index)] })}
                    className="rounded-lg bg-sky-700 px-4 py-2 text-left text-sm font-semibold hover:bg-sky-600"
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="mt-3">
                <div className="flex flex-wrap gap-2">
                  {myChoice.candidateIds.map((id) => {
                    const inst = state.cards[id];
                    const def = inst ? state.definitions[inst.code] : null;
                    if (!inst || !def) return null;
                    const picked = choicePicks.includes(id);
                    return (
                      <CardTile
                        key={id}
                        def={def}
                        inst={inst}
                        full={full}
                        size="md"
                        selected={picked}
                        onHover={setHoverDef}
                        onClick={() =>
                          setChoicePicks((prev) =>
                            picked ? prev.filter((x) => x !== id) : [...prev, id].slice(-Math.max(myChoice.max, 1)),
                          )
                        }
                      />
                    );
                  })}
                </div>
                <div className="mt-4 flex items-center gap-2">
                  <span className="text-xs text-slate-400">
                    Escolha {myChoice.min === myChoice.max ? myChoice.min : `${myChoice.min}–${myChoice.max}`} · {choicePicks.length} selecionada(s)
                  </span>
                  <button
                    type="button"
                    disabled={choicePicks.length < myChoice.min || choicePicks.length > myChoice.max}
                    onClick={() => {
                      onAction({ type: 'resolve_choice', chosenIds: choicePicks });
                      setChoicePicks([]);
                    }}
                    className="ml-auto rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Confirmar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Inspect modal */}
      {inspectDef && (
        <div className="fixed inset-0 z-[67] flex items-center justify-center bg-slate-950/85 p-4" onClick={() => setInspectDef(null)}>
          <div className="mesa-panel flex max-h-[92dvh] w-full max-w-lg gap-4 overflow-y-auto rounded-2xl p-4" onClick={(e) => e.stopPropagation()}>
            {inspectDef.imageUrl && <img src={inspectDef.imageUrl} alt={inspectDef.name} className="w-44 shrink-0 rounded-lg" />}
            <div className="min-w-0">
              <h3 className="font-bold">{inspectDef.name}</h3>
              <p className="text-xs text-slate-400">
                {inspectDef.code} · {inspectDef.type} · {inspectDef.color ?? ''} · Lv.{inspectDef.level ?? '—'} custo {inspectDef.cost ?? '—'}
              </p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-200">{inspectDef.effectText}</p>
              <button type="button" onClick={() => setInspectDef(null)} className="mt-3 rounded-lg border border-slate-500 bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700">Fechar</button>
            </div>
          </div>
        </div>
      )}

      <ChatDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        chat={props.chat}
        log={state.log.map((entry) => ({ ...entry }))}
        onSendChat={props.onSendChat}
        onSendReaction={props.onSendReaction}
      />
    </div>
  );
}
