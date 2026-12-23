import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, Crosshair, Plus, Search, ShieldAlert, User, X } from 'lucide-react';
import { CardVisual } from '../../components/CardVisual.tsx';
import { ManaCostBadges } from '../../components/ManaCostBadges.tsx';
import type {
  LegalTargetOption,
  SpellTargetRequirement,
} from '../../../shared/games/edh/effects.ts';
import {
  ZONE_LABELS,
  type CardDefinition,
  type CardInstance,
  type ManaColor,
  type TokenSpec,
  type ZoneName,
} from '../../../shared/games/edh/types.ts';

export function ZoneModal({
  title,
  cardIds,
  cards,
  definitions,
  isOwner,
  onMoveCard,
  onPlayCard,
  onInspect,
  onClose,
}: {
  title: string;
  cardIds: string[];
  cards: Record<string, CardInstance>;
  definitions: Record<string, CardDefinition>;
  isOwner: boolean;
  onMoveCard?: (cardInstanceId: string, toZone: ZoneName) => void;
  onPlayCard?: (cardInstanceId: string) => void;
  onInspect: (def: CardDefinition, inst: CardInstance) => void;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="mesa-panel flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-100">
            {title} <span className="text-xs font-normal text-slate-400">({cardIds.length})</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:border-amber-400/50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {cardIds.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">Nenhuma carta nesta zona.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
            {cardIds.map((cid) => {
              const inst = cards[cid];
              const def = inst ? definitions[inst.definitionId] : undefined;
              if (!inst || !def) return null;
              return (
                <div
                  key={cid}
                  className="flex flex-col items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-2"
                >
                  <CardVisual
                    definition={def}
                    instance={inst}
                    size="md"
                    onClick={() => onInspect(def, inst)}
                    onInspect={() => onInspect(def, inst)}
                  />
                  {isOwner && (
                    <div className="flex flex-wrap justify-center gap-1">
                      {inst.zone === 'commandZone' && onPlayCard && (
                        <button
                          type="button"
                          onClick={() => onPlayCard(cid)}
                          className="rounded bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-slate-950"
                        >
                          Conjurar
                        </button>
                      )}
                      {onMoveCard && inst.zone !== 'hand' && (
                        <button
                          type="button"
                          onClick={() => onMoveCard(cid, 'hand')}
                          className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-slate-700"
                        >
                          Mão
                        </button>
                      )}
                      {onMoveCard && inst.zone !== 'battlefield' && (
                        <button
                          type="button"
                          onClick={() => onMoveCard(cid, 'battlefield')}
                          className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] text-sky-200 hover:bg-sky-500/30"
                        >
                          Campo
                        </button>
                      )}
                      {onMoveCard && inst.isCommander && inst.zone !== 'commandZone' && (
                        <button
                          type="button"
                          onClick={() => onMoveCard(cid, 'commandZone')}
                          className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/30"
                        >
                          Zona Cmd
                        </button>
                      )}
                      {onMoveCard && inst.zone !== 'exile' && (
                        <button
                          type="button"
                          onClick={() => onMoveCard(cid, 'exile')}
                          className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
                        >
                          {ZONE_LABELS.exile}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function ScryModal({
  cardIds,
  cards,
  definitions,
  onResolve,
}: {
  cardIds: string[];
  cards: Record<string, CardInstance>;
  definitions: Record<string, CardDefinition>;
  onResolve: (topIds: string[], bottomIds: string[]) => void;
}) {
  const [placement, setPlacement] = useState<Record<string, 'top' | 'bottom'>>(() => {
    const map: Record<string, 'top' | 'bottom'> = {};
    for (const id of cardIds) map[id] = 'top';
    return map;
  });

  const handleConfirm = () => {
    const topIds = cardIds.filter((id) => placement[id] !== 'bottom');
    const bottomIds = cardIds.filter((id) => placement[id] === 'bottom');
    onResolve(topIds, bottomIds);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
      <div className="mesa-panel flex max-h-[85vh] w-full max-w-2xl flex-col gap-4 rounded-2xl p-5">
        <div>
          <h2 className="text-base font-bold text-amber-300">Vidência / Ver Topo do Grimório</h2>
          <p className="text-xs text-slate-400">
            Somente você vê estas cartas. Escolha quais ficam no topo ou vão para o fundo.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
          {cardIds.map((cid) => {
            const inst = cards[cid];
            const def = inst ? definitions[inst.definitionId] : undefined;
            if (!inst || !def) return null;
            const pos = placement[cid] ?? 'top';
            return (
              <div
                key={cid}
                className="flex flex-col items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-2"
              >
                <CardVisual definition={def} instance={inst} size="md" />
                <div className="flex w-full gap-1">
                  <button
                    type="button"
                    onClick={() => setPlacement((p) => ({ ...p, [cid]: 'top' }))}
                    className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg py-1 text-[10px] font-semibold ${
                      pos === 'top'
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    <ArrowUp className="h-3 w-3" /> Topo
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlacement((p) => ({ ...p, [cid]: 'bottom' }))}
                    className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg py-1 text-[10px] font-semibold ${
                      pos === 'bottom'
                        ? 'bg-sky-500 text-white'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    <ArrowDown className="h-3 w-3" /> Fundo
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleConfirm}
          className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
        >
          Confirmar Vidência
        </button>
      </div>
    </div>
  );
}

export function TutorModal({
  cardIds,
  cards,
  definitions,
  filterType,
  defaultDestination = 'hand',
  onResolve,
}: {
  cardIds: string[];
  cards: Record<string, CardInstance>;
  definitions: Record<string, CardDefinition>;
  filterType?: 'land' | 'creature' | 'artifact' | 'enchantment' | 'instant_or_sorcery' | 'any';
  defaultDestination?: 'hand' | 'battlefield' | 'top';
  onResolve: (cardInstanceId: string | null, destination: 'hand' | 'battlefield' | 'top') => void;
}) {
  const [query, setQuery] = useState('');
  const [destination, setDestination] = useState<'hand' | 'battlefield' | 'top'>(defaultDestination);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const filterLabel: Record<string, string> = {
    land: 'Terreno',
    creature: 'Criatura',
    artifact: 'Artefato',
    enchantment: 'Encantamento',
    instant_or_sorcery: 'Mágica Instantânea ou Feitiço',
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cardIds
      .map((id) => {
        const inst = cards[id];
        const def = inst ? definitions[inst.definitionId] : undefined;
        return inst && def ? { id, inst, def } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .filter(({ def }) => !q || def.name.toLowerCase().includes(q) || def.typeLine.toLowerCase().includes(q));
  }, [cardIds, cards, definitions, query]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
      <div className="mesa-panel flex max-h-[85vh] w-full max-w-3xl flex-col gap-3 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-amber-300">Buscar no Grimório (Tutor)</h2>
              {filterType && filterType !== 'any' && filterLabel[filterType] && (
                <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                  Filtro: {filterLabel[filterType]}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Visão privada — apenas você vê estas cartas. O grimório será embaralhado ao finalizar.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onResolve(null, destination)}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:border-amber-400/50"
          >
            Cancelar e Embaralhar
          </button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nome ou tipo..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pr-3 pl-9 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
            />
          </div>
          <select
            value={destination}
            onChange={(e) => setDestination(e.target.value as 'hand' | 'battlefield' | 'top')}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
          >
            <option value="hand">Destino: Mão</option>
            <option value="battlefield">Destino: Campo</option>
            <option value="top">Destino: Topo</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">Nenhuma carta elegível encontrada.</p>
        ) : (
          <div className="grid grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {filtered.map(({ id, inst, def }) => {
              const isSelected = selectedId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedId(id)}
                  onDoubleClick={() => onResolve(id, destination)}
                  className={`flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left text-xs transition ${
                    isSelected
                      ? 'border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/60'
                      : 'border-slate-800 bg-slate-950/70 hover:border-amber-400/60 hover:bg-slate-900'
                  }`}
                >
                  <div className="shrink-0">
                    <CardVisual definition={def} instance={inst} size="xs" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-100">{def.name}</p>
                    <p className="truncate text-[10px] text-slate-400">{def.typeLine}</p>
                    <div className="mt-0.5">
                      <ManaCostBadges manaCost={def.manaCost} size="xs" />
                    </div>
                  </div>
                  <span className="shrink-0 text-[10px] font-bold text-amber-400">
                    {isSelected ? 'Selecionada' : 'Escolher'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-2">
          <button
            type="button"
            onClick={() => onResolve(null, destination)}
            className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:border-slate-500"
          >
            Cancelar e Embaralhar
          </button>
          <button
            type="button"
            disabled={!selectedId}
            onClick={() => selectedId && onResolve(selectedId, destination)}
            className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
          >
            Confirmar e Embaralhar
          </button>
        </div>
      </div>
    </div>
  );
}

const TOKEN_PRESETS: TokenSpec[] = [
  { name: 'Goblin', power: 1, toughness: 1, colors: ['R'] },
  { name: 'Treasure', power: 0, toughness: 0, colors: [], typeLine: 'Token Artifact — Treasure' },
  { name: 'Spirit', power: 1, toughness: 1, colors: ['W'], keywords: ['flying'] },
  { name: 'Drake', power: 2, toughness: 2, colors: ['U'], keywords: ['flying'] },
  { name: 'Zombie', power: 2, toughness: 2, colors: ['B'] },
  { name: 'Beast', power: 4, toughness: 4, colors: ['G'] },
  { name: 'Soldier', power: 1, toughness: 1, colors: ['W'] },
];

export function TokenModal({
  onCreate,
  onClose,
}: {
  onCreate: (spec: TokenSpec) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('Goblin');
  const [power, setPower] = useState(1);
  const [toughness, setToughness] = useState(1);
  const [count, setCount] = useState(1);
  const [color, setColor] = useState<ManaColor | 'C'>('R');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreate({
      name: name.trim() || 'Token',
      power,
      toughness,
      count,
      colors: color === 'C' ? [] : [color],
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div className="mesa-panel w-full max-w-md space-y-4 rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-100">Criar Ficha (Token)</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TOKEN_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => {
                setName(preset.name);
                setPower(preset.power);
                setToughness(preset.toughness);
                setColor(preset.colors[0] ?? 'C');
              }}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-amber-400/50"
            >
              {preset.name} ({preset.power}/{preset.toughness})
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block text-slate-400">Nome</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-slate-400">Poder</label>
              <input
                type="number"
                value={power}
                onChange={(e) => setPower(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-400">Resistência</label>
              <input
                type="number"
                value={toughness}
                onChange={(e) => setToughness(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-400">Quantidade</label>
              <input
                type="number"
                min={1}
                max={20}
                value={count}
                onChange={(e) => setCount(Math.max(1, Math.min(20, Number(e.target.value))))}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-slate-400">Cor</label>
            <select
              value={color}
              onChange={(e) => setColor(e.target.value as ManaColor | 'C')}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
            >
              <option value="W">Branco (W)</option>
              <option value="U">Azul (U)</option>
              <option value="B">Preto (B)</option>
              <option value="R">Vermelho (R)</option>
              <option value="G">Verde (G)</option>
              <option value="C">Incolor (C)</option>
            </select>
          </div>

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" />
            Criar Ficha
          </button>
        </form>
      </div>
    </div>
  );
}

export function TargetSelectionModal({
  spellDef,
  requirement,
  legalTargets,
  initialTargetId,
  isUnmapped,
  onConfirm,
  onCancel,
}: {
  spellDef: CardDefinition;
  requirement: SpellTargetRequirement;
  legalTargets: LegalTargetOption[];
  initialTargetId: string | null;
  isUnmapped: boolean;
  onConfirm: (targetId: string) => void;
  onCancel: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(initialTargetId);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  const stackTargets = legalTargets.filter((t) => t.entityType === 'stack');
  const playerTargets = legalTargets.filter((t) => t.entityType === 'player');
  const cardTargets = legalTargets.filter((t) => t.entityType === 'card');

  const cardsByOwner = useMemo(() => {
    const map = new Map<string, LegalTargetOption[]>();
    for (const item of cardTargets) {
      const list = map.get(item.ownerName) ?? [];
      list.push(item);
      map.set(item.ownerName, list);
    }
    return Array.from(map.entries());
  }, [cardTargets]);

  const showsPermanentFilterNote =
    requirement.kind !== 'opponent_player' &&
    requirement.kind !== 'any_player' &&
    requirement.kind !== 'own_creature' &&
    requirement.kind !== 'stack_spell' &&
    requirement.kind !== 'stack_item';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Escolher alvo para ${spellDef.name}`}
        className="mesa-panel flex max-h-[86vh] w-full max-w-xl flex-col gap-3 rounded-2xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Crosshair className="h-4 w-4 shrink-0 text-amber-400" />
              <h2 className="truncate text-base font-bold text-amber-300">{spellDef.name}</h2>
              <ManaCostBadges manaCost={spellDef.manaCost} size="xs" />
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {spellDef.typeLine} • Alvo legal:{' '}
              <span className="font-semibold text-slate-200">{requirement.label}</span>
            </p>
            {spellDef.oracleText && (
              <p className="mt-1.5 line-clamp-3 rounded-lg bg-slate-950/70 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-300">
                {spellDef.oracleText}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:border-amber-400/50"
            aria-label="Cancelar seleção de alvo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isUnmapped && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>
              Carta sem efeito automático — após confirmar, o alvo será registrado no log e você deve resolver o efeito manualmente.
            </span>
          </div>
        )}

        {/* Legal targets list */}
        <div className="flex-1 space-y-3 overflow-y-auto pr-1">
          {stackTargets.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wide text-sky-400">
                Na Pilha (do topo para a base)
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {stackTargets.map((target, idx) => {
                  const active = selectedId === target.id;
                  return (
                    <button
                      key={target.id}
                      type="button"
                      onClick={() => setSelectedId(target.id)}
                      className={`flex flex-col gap-0.5 rounded-xl border px-3 py-2 text-left text-xs transition ${
                        active
                          ? 'border-sky-400 bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/70'
                          : 'border-slate-800 bg-slate-950/70 text-slate-200 hover:border-sky-400/50 hover:bg-slate-900'
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold">{target.label}</span>
                        <span className="shrink-0 text-[10px] text-slate-400">
                          {idx === 0 ? 'Topo • ' : ''}
                          {target.ownerName}
                        </span>
                      </span>
                      <span className="truncate text-[10px] text-slate-400">{target.subtitle}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {playerTargets.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Jogadores
              </p>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {playerTargets.map((target) => {
                  const active = selectedId === target.id;
                  return (
                    <button
                      key={target.id}
                      type="button"
                      onClick={() => setSelectedId(target.id)}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                        active
                          ? 'border-amber-400 bg-amber-500/20 text-amber-100 ring-1 ring-amber-400/70'
                          : 'border-slate-800 bg-slate-950/70 text-slate-200 hover:border-amber-400/50 hover:bg-slate-900'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <User className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-amber-300' : 'text-slate-400'}`} />
                        <span className="truncate font-semibold">{target.label}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-400">
                        {target.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {cardsByOwner.map(([ownerName, items]) => (
            <div key={ownerName} className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Permanentes — {ownerName}
              </p>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {items.map((target) => {
                  const active = selectedId === target.id;
                  return (
                    <button
                      key={target.id}
                      type="button"
                      onClick={() => setSelectedId(target.id)}
                      className={`flex flex-col gap-0.5 rounded-xl border px-3 py-2 text-left text-xs transition ${
                        active
                          ? 'border-amber-400 bg-amber-500/20 text-amber-100 ring-1 ring-amber-400/70'
                          : 'border-slate-800 bg-slate-950/70 text-slate-200 hover:border-amber-400/50 hover:bg-slate-900'
                      }`}
                    >
                      <span className="truncate font-semibold">{target.label}</span>
                      <span className="truncate text-[10px] text-slate-400">{target.subtitle}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {showsPermanentFilterNote && (
          <p className="flex items-center gap-1.5 text-[10px] text-slate-500">
            <ShieldAlert className="h-3 w-3 shrink-0" />
            Permanentes de oponentes com Resistência a Magia são ocultadas automaticamente.
          </p>
        )}

        {/* Footer actions */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!selectedId}
            onClick={() => {
              if (selectedId) onConfirm(selectedId);
            }}
            className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
}
