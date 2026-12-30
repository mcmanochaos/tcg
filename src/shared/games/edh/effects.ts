import {
  checkPlayerEliminations,
  getEffectiveCardStats,
  getLivingOpponents,
  isArtifactOrEnchantment,
} from './rules.ts';
import type {
  CardDefinition,
  CardEffect,
  CardInstance,
  EdhGameState,
  StackItem,
  TokenSpec,
  TriggeredEffect,
  TriggerTiming,
  ZoneName,
} from './types.ts';

const ALL_ZONES: readonly ZoneName[] = [
  'library',
  'hand',
  'battlefield',
  'graveyard',
  'exile',
  'commandZone',
];

function removeCardFromAllZones(state: EdhGameState, instanceId: string): void {
  for (const p of Object.values(state.players)) {
    for (const z of ALL_ZONES) {
      if (p.zones[z].includes(instanceId)) {
        p.zones[z] = p.zones[z].filter((id) => id !== instanceId);
      }
    }
  }
}

export type SpellTargetKind =
  | 'opponent_creature'
  | 'any_creature'
  | 'own_creature'
  | 'own_permanent'
  | 'opponent_artifact_enchantment'
  | 'artifact_or_enchantment'
  | 'artifact'
  | 'enchantment'
  | 'permanent'
  | 'nonland_permanent'
  | 'opponent_permanent'
  | 'opponent_player'
  | 'any_player'
  | 'any_target'
  | 'stack_spell'
  | 'stack_item'
  | 'own_graveyard_creature'
  | 'any_graveyard_creature';

export interface SpellTargetRequirement {
  kind: SpellTargetKind;
  label: string;
  source: 'structured' | 'oracle';
  isOptionalPermanentEtb: boolean;
}

export interface LegalTargetOption {
  id: string;
  entityType: 'card' | 'player' | 'stack';
  label: string;
  subtitle: string;
  ownerPlayerId: string;
  ownerName: string;
}

type TargetableState = {
  turnOrder: string[];
  players: Record<
    string,
    {
      playerId: string;
      name: string;
      life: number;
      eliminated: boolean;
      zones: { battlefield: string[]; graveyard?: string[] };
    }
  >;
  cards: Record<string, CardInstance>;
  definitions: Record<string, CardDefinition>;
  stack?: StackItem[];
};

const TARGET_KIND_LABELS: Record<SpellTargetKind, string> = {
  opponent_creature: 'Criatura de oponente',
  any_creature: 'Qualquer criatura',
  own_creature: 'Sua criatura',
  own_permanent: 'Sua permanente',
  opponent_artifact_enchantment: 'Artefato ou encantamento de oponente',
  artifact_or_enchantment: 'Artefato ou encantamento',
  artifact: 'Artefato',
  enchantment: 'Encantamento',
  permanent: 'Permanente',
  nonland_permanent: 'Permanente não-terreno',
  opponent_permanent: 'Permanente de oponente',
  opponent_player: 'Oponente',
  any_player: 'Qualquer jogador',
  any_target: 'Qualquer alvo (criatura ou jogador)',
  stack_spell: 'Mágica na pilha',
  stack_item: 'Mágica ou habilidade na pilha',
  own_graveyard_creature: 'Criatura no seu cemitério',
  any_graveyard_creature: 'Criatura em qualquer cemitério',
};

export function isCardInstantSpeed(def: CardDefinition): boolean {
  const typeLower = (def.typeLine ?? '').toLowerCase();
  if (typeLower.includes('instant')) return true;
  const oracleLower = [def.oracleText ?? '', def.faces[0]?.oracleText ?? ''].join('\n').toLowerCase();
  return /\b(flash|lampejo)\b/.test(oracleLower);
}

/**
 * Returns only explicitly mapped structured triggers on the card definition.
 * Intentionally never parses oracle text via regex.
 */
export function getExplicitTriggers(def: CardDefinition, timing: TriggerTiming): TriggeredEffect[] {
  if (!def.triggers || def.triggers.length === 0) return [];
  return def.triggers.filter((t) => t.timing === timing && t.effects.length > 0);
}

function isArtifact(def: CardDefinition): boolean {
  return def.typeLine.toLowerCase().includes('artifact');
}

function isEnchantment(def: CardDefinition): boolean {
  return def.typeLine.toLowerCase().includes('enchantment');
}

function makeRequirement(
  kind: SpellTargetKind,
  source: 'structured' | 'oracle',
  isOptionalPermanentEtb: boolean,
): SpellTargetRequirement {
  return {
    kind,
    label: TARGET_KIND_LABELS[kind],
    source,
    isOptionalPermanentEtb,
  };
}

export function isAuraCard(def?: CardDefinition): boolean {
  if (!def) return false;
  return Boolean(def.isAura || def.typeLine.toLowerCase().includes('aura'));
}

export function isEquipmentCard(def?: CardDefinition): boolean {
  if (!def) return false;
  return Boolean(def.isEquipment || def.typeLine.toLowerCase().includes('equipment'));
}

export function getSpellTargetRequirement(def: CardDefinition): SpellTargetRequirement | null {
  if (def.isLand) return null;

  const combinedOracle = [def.oracleText ?? '', def.faces[0]?.oracleText ?? ''].join('\n');

  if (isAuraCard(def)) {
    const ownOnly = /\b(enchant creature you control|encantar criatura que você controla)\b/i.test(
      combinedOracle,
    );
    return makeRequirement(ownOnly ? 'own_creature' : 'any_creature', 'structured', false);
  }

  if ((def.effects && def.effects.length > 0) || (def.triggers && def.triggers.length > 0)) {
    if (def.isInstantOrSorcery) {
      for (const eff of def.effects ?? []) {
        switch (eff.type) {
          case 'destroy_creature':
            return makeRequirement(
              eff.target === 'any_creature' ? 'any_creature' : 'opponent_creature',
              'structured',
              false,
            );
          case 'destroy_artifact_enchantment':
            return makeRequirement('opponent_artifact_enchantment', 'structured', false);
          case 'damage':
            if (eff.target === 'each_opponent') break;
            if (/\b(any target|qualquer alvo)\b/i.test(combinedOracle)) {
              return makeRequirement('any_target', 'structured', false);
            }
            return makeRequirement(
              eff.target === 'opponent' ? 'opponent_player' : 'any_creature',
              'structured',
              false,
            );
          case 'bounce':
            if (eff.target === 'opponent_creature') {
              return makeRequirement('opponent_creature', 'structured', false);
            }
            break;
          case 'add_counters':
            if (eff.target === 'own_creature') {
              return makeRequirement('own_creature', 'structured', false);
            }
            if (eff.target === 'opponent_creature') {
              return makeRequirement('opponent_creature', 'structured', false);
            }
            break;
          case 'buff_until_eot':
            if (eff.target === 'own_creature') {
              return makeRequirement('own_creature', 'structured', false);
            }
            break;
          case 'drain':
            if (eff.target === 'opponent') {
              return makeRequirement('opponent_player', 'structured', false);
            }
            break;
          case 'counter_spell':
            return makeRequirement(
              eff.target === 'any_stack_item' ? 'stack_item' : 'stack_spell',
              'structured',
              false,
            );
          case 'reanimate':
            return makeRequirement(
              eff.from === 'any_graveyard' ? 'any_graveyard_creature' : 'own_graveyard_creature',
              'structured',
              false,
            );
          case 'exile_permanent':
            return makeRequirement(
              eff.target === 'opponent_creature'
                ? 'opponent_creature'
                : eff.target === 'any_permanent'
                  ? 'permanent'
                  : 'opponent_permanent',
              'structured',
              false,
            );
          case 'sacrifice':
            if (eff.target === 'opponent') {
              return makeRequirement('opponent_player', 'structured', false);
            }
            break;
          case 'protection_eot':
            if (eff.target === 'own_creature') {
              return makeRequirement('own_creature', 'structured', false);
            }
            if (eff.target === 'own_permanent') {
              return makeRequirement('own_permanent', 'structured', false);
            }
            break;
          default:
            break;
        }
      }
      return null;
    }

    // Non-instant/sorcery permanents: only opponent-targeted ETB removal is treated as optional target.
    // ETB effects live in explicit triggers; loose def.effects on a permanent
    // are static/activated data and never require a cast target.
    const etbEffects = (def.triggers ?? [])
      .filter((t) => t.timing === 'etb')
      .flatMap((t) => t.effects);
    for (const eff of etbEffects) {
      if (eff.type === 'destroy_creature') {
        return makeRequirement(
          eff.target === 'any_creature' ? 'any_creature' : 'opponent_creature',
          'structured',
          true,
        );
      }
      if (eff.type === 'destroy_artifact_enchantment') {
        return makeRequirement('opponent_artifact_enchantment', 'structured', true);
      }
      if (eff.type === 'bounce' && eff.target === 'opponent_creature') {
        return makeRequirement('opponent_creature', 'structured', true);
      }
      if (eff.type === 'add_counters' && eff.target === 'opponent_creature') {
        return makeRequirement('opponent_creature', 'structured', true);
      }
    }
    return null;
  }

  // Oracle text fallback for unmapped instants/sorceries
  if (!def.isInstantOrSorcery) return null;

  const patterns: Array<{ regex: RegExp; kind: SpellTargetKind }> = [
    { regex: /\b(target spell|mágica alvo)\b/i, kind: 'stack_spell' },
    { regex: /\b(any target|qualquer alvo)\b/i, kind: 'any_target' },
    {
      regex: /\b(target artifact or enchantment|target enchantment or artifact|artefato ou encantamento alvo)\b/i,
      kind: 'artifact_or_enchantment',
    },
    {
      regex: /\b(target creature you control|criatura alvo que você controla)\b/i,
      kind: 'own_creature',
    },
    {
      regex: /\b(target creature an opponent controls|criatura alvo que um oponente controla)\b/i,
      kind: 'opponent_creature',
    },
    { regex: /\b(target creature|criatura alvo)\b/i, kind: 'any_creature' },
    { regex: /\b(target artifact|artefato alvo)\b/i, kind: 'artifact' },
    { regex: /\b(target enchantment|encantamento alvo)\b/i, kind: 'enchantment' },
    {
      regex: /\b(target nonland permanent|permanente não-terreno alvo)\b/i,
      kind: 'nonland_permanent',
    },
    { regex: /\b(target permanent|permanente alvo)\b/i, kind: 'permanent' },
    { regex: /\b(target opponent|oponente alvo)\b/i, kind: 'opponent_player' },
    { regex: /\b(target player|jogador alvo)\b/i, kind: 'any_player' },
  ];

  for (const { regex, kind } of patterns) {
    if (regex.test(combinedOracle)) {
      return makeRequirement(kind, 'oracle', false);
    }
  }

  return null;
}

function cardHasKeyword(
  state: Pick<TargetableState, 'cards' | 'definitions'>,
  card: CardInstance,
  keyword: 'hexproof' | 'indestructible',
): boolean {
  const def = state.definitions[card.definitionId];
  if (!def) return false;
  return getEffectiveCardStats(card, def, state).keywords.has(keyword);
}

export function validateSpellTarget(
  state: TargetableState,
  casterId: string,
  requirement: SpellTargetRequirement,
  targetId: string,
): { ok: boolean; reason?: string } {
  const { kind } = requirement;

  if (kind === 'stack_spell' || kind === 'stack_item') {
    const stackItem = state.stack?.find((s) => s.id === targetId);
    if (!stackItem) {
      return { ok: false, reason: 'Alvo inválido ou já saiu da pilha.' };
    }
    if (kind === 'stack_spell' && stackItem.kind !== 'spell') {
      return { ok: false, reason: 'Escolha uma mágica na pilha (não um gatilho ou habilidade).' };
    }
    return { ok: true };
  }

  const targetPlayer = state.players[targetId];
  const targetCard = state.cards[targetId];

  const isPlayerKind =
    kind === 'opponent_player' || kind === 'any_player' || kind === 'any_target';

  if (targetPlayer) {
    if (!isPlayerKind) {
      return { ok: false, reason: `Alvo inválido: esperado ${requirement.label}.` };
    }
    if (targetPlayer.eliminated) {
      return { ok: false, reason: `${targetPlayer.name} já foi eliminado(a).` };
    }
    if (kind === 'opponent_player' && targetPlayer.playerId === casterId) {
      return { ok: false, reason: 'Você precisa escolher um oponente.' };
    }
    return { ok: true };
  }

  if (kind === 'own_graveyard_creature' || kind === 'any_graveyard_creature') {
    if (!targetCard || targetCard.zone !== 'graveyard') {
      return { ok: false, reason: 'Escolha uma criatura no cemitério.' };
    }
    if (kind === 'own_graveyard_creature' && targetCard.ownerId !== casterId) {
      return { ok: false, reason: 'Escolha uma criatura no seu próprio cemitério.' };
    }
    const gDef = state.definitions[targetCard.definitionId];
    if (!gDef?.isCreature) {
      return { ok: false, reason: `${gDef?.name ?? 'Carta'} não é uma criatura.` };
    }
    return { ok: true };
  }

  if (kind === 'opponent_player' || kind === 'any_player') {
    return { ok: false, reason: `Alvo inválido: esperado ${requirement.label}.` };
  }

  if (!targetCard || targetCard.zone !== 'battlefield') {
    return { ok: false, reason: 'Alvo inválido ou fora do campo de batalha.' };
  }

  const def = state.definitions[targetCard.definitionId];
  if (!def) {
    return { ok: false, reason: 'Definição do alvo não encontrada.' };
  }

  if (targetCard.controllerId !== casterId && cardHasKeyword(state, targetCard, 'hexproof')) {
    return {
      ok: false,
      reason: `${def.name} possui Resistência a Magia (Hexproof) e não pode ser alvo.`,
    };
  }

  switch (kind) {
    case 'opponent_creature':
      if (!def.isCreature) {
        return { ok: false, reason: `${def.name} não é uma criatura.` };
      }
      if (targetCard.controllerId === casterId) {
        return { ok: false, reason: 'Escolha uma criatura de um oponente.' };
      }
      return { ok: true };
    case 'any_creature':
    case 'any_target':
      if (!def.isCreature) {
        return {
          ok: false,
          reason:
            kind === 'any_target'
              ? `${def.name} não é criatura nem jogador.`
              : `${def.name} não é uma criatura.`,
        };
      }
      return { ok: true };
    case 'own_creature':
      if (!def.isCreature || targetCard.controllerId !== casterId) {
        return { ok: false, reason: 'Escolha uma criatura que você controla.' };
      }
      return { ok: true };
    case 'own_permanent':
      if (targetCard.controllerId !== casterId) {
        return { ok: false, reason: 'Escolha uma permanente que você controla.' };
      }
      return { ok: true };
    case 'opponent_permanent':
      if (targetCard.controllerId === casterId) {
        return { ok: false, reason: 'Escolha uma permanente de um oponente.' };
      }
      return { ok: true };
    case 'opponent_artifact_enchantment':
      if (targetCard.controllerId === casterId) {
        return { ok: false, reason: 'Escolha um artefato ou encantamento de um oponente.' };
      }
      if (!isArtifactOrEnchantment(def)) {
        return { ok: false, reason: `${def.name} não é artefato nem encantamento.` };
      }
      return { ok: true };
    case 'artifact_or_enchantment':
      if (!isArtifactOrEnchantment(def)) {
        return { ok: false, reason: `${def.name} não é artefato nem encantamento.` };
      }
      return { ok: true };
    case 'artifact':
      if (!isArtifact(def)) {
        return { ok: false, reason: `${def.name} não é um artefato.` };
      }
      return { ok: true };
    case 'enchantment':
      if (!isEnchantment(def)) {
        return { ok: false, reason: `${def.name} não é um encantamento.` };
      }
      return { ok: true };
    case 'nonland_permanent':
      if (def.isLand) {
        return { ok: false, reason: 'Escolha uma permanente não-terreno.' };
      }
      return { ok: true };
    case 'permanent':
      return { ok: true };
  }
}

export function getLegalSpellTargets(
  state: TargetableState,
  casterId: string,
  requirement: SpellTargetRequirement,
): LegalTargetOption[] {
  const options: LegalTargetOption[] = [];

  if (requirement.kind === 'stack_spell' || requirement.kind === 'stack_item') {
    const stack = state.stack ?? [];
    for (let i = stack.length - 1; i >= 0; i--) {
      const item = stack[i];
      if (!validateSpellTarget(state, casterId, requirement, item.id).ok) continue;
      const controller = state.players[item.controllerId];
      const kindLabel =
        item.kind === 'spell' ? 'Mágica' : item.kind === 'trigger' ? 'Gatilho' : 'Habilidade';
      options.push({
        id: item.id,
        entityType: 'stack',
        label: item.sourceName,
        subtitle: `${kindLabel} • ${item.description}`,
        ownerPlayerId: item.controllerId,
        ownerName:
          item.controllerId === casterId
            ? `${controller?.name ?? 'Você'} (Você)`
            : controller?.name ?? 'Jogador',
      });
    }
    return options;
  }

  if (
    requirement.kind === 'own_graveyard_creature' ||
    requirement.kind === 'any_graveyard_creature'
  ) {
    for (const pid of state.turnOrder) {
      const p = state.players[pid];
      if (!p) continue;
      if (requirement.kind === 'own_graveyard_creature' && pid !== casterId) continue;
      for (const cid of p.zones.graveyard ?? []) {
        const card = state.cards[cid];
        const def = card ? state.definitions[card.definitionId] : undefined;
        if (!card || !def || !def.isCreature) continue;
        if (!validateSpellTarget(state, casterId, requirement, cid).ok) continue;
        options.push({
          id: cid,
          entityType: 'card',
          label: def.name,
          subtitle: `${def.power ?? '?'}/${def.toughness ?? '?'} • Cemitério de ${p.name}`,
          ownerPlayerId: pid,
          ownerName: pid === casterId ? `${p.name} (Você)` : p.name,
        });
      }
    }
    return options;
  }

  for (const pid of state.turnOrder) {
    const p = state.players[pid];
    if (!p || p.eliminated) continue;
    if (validateSpellTarget(state, casterId, requirement, pid).ok) {
      options.push({
        id: pid,
        entityType: 'player',
        label: pid === casterId ? `${p.name} (Você)` : p.name,
        subtitle: `Vida: ${p.life}`,
        ownerPlayerId: pid,
        ownerName: p.name,
      });
    }
  }

  for (const pid of state.turnOrder) {
    const p = state.players[pid];
    if (!p || p.eliminated) continue;
    for (const cid of p.zones.battlefield) {
      const card = state.cards[cid];
      const def = card ? state.definitions[card.definitionId] : undefined;
      if (!card || !def) continue;
      if (!validateSpellTarget(state, casterId, requirement, cid).ok) continue;
      const stats = def.isCreature ? getEffectiveCardStats(card, def, state) : null;
      const subtitleParts: string[] = [];
      if (stats) subtitleParts.push(`${stats.power}/${stats.toughness}`);
      else subtitleParts.push(def.typeLine);
      if (card.isCommander) subtitleParts.push('Comandante');
      if (stats && stats.keywords.size > 0) {
        subtitleParts.push(Array.from(stats.keywords).join(', '));
      }
      options.push({
        id: cid,
        entityType: 'card',
        label: def.name,
        subtitle: subtitleParts.join(' • '),
        ownerPlayerId: pid,
        ownerName: pid === casterId ? `${p.name} (Você)` : p.name,
      });
    }
  }

  return options;
}

export function getTargetDisplayName(state: TargetableState, targetId: string): string | null {
  const stackItem = state.stack?.find((s) => s.id === targetId);
  if (stackItem) {
    const controllerName = state.players[stackItem.controllerId]?.name ?? 'Jogador';
    return `${stackItem.sourceName} na pilha (${controllerName})`;
  }
  const player = state.players[targetId];
  if (player) return player.name;
  const card = state.cards[targetId];
  if (!card) return null;
  const def = state.definitions[card.definitionId];
  const ownerName = state.players[card.controllerId]?.name ?? state.players[card.ownerId]?.name ?? 'Jogador';
  return `${def?.name ?? 'Permanente'} (${ownerName})`;
}

function pruneCardFromCombat(state: EdhGameState, cardInstanceId: string): void {
  if (!state.combat) return;
  const before = state.combat.attackers.length;
  state.combat.attackers = state.combat.attackers.filter((a) => a.attackerId !== cardInstanceId);
  state.combat.blockers = state.combat.blockers.filter(
    (b) => b.attackerId !== cardInstanceId && b.blockerId !== cardInstanceId,
  );
  if (
    before > 0 &&
    state.combat.attackers.length === 0 &&
    (state.phase === 'combat_blockers' || state.phase === 'combat_damage')
  ) {
    state.combat = null;
    state.phase = 'main2';
  }
}

export function matchesTutorFilter(
  def: CardDefinition,
  filterType?: 'land' | 'creature' | 'artifact' | 'enchantment' | 'instant_or_sorcery' | 'any',
): boolean {
  if (!filterType || filterType === 'any') return true;
  switch (filterType) {
    case 'land':
      return def.isLand;
    case 'creature':
      return def.isCreature;
    case 'artifact':
      return def.typeLine.toLowerCase().includes('artifact');
    case 'enchantment':
      return def.typeLine.toLowerCase().includes('enchantment');
    case 'instant_or_sorcery':
      return def.isInstantOrSorcery;
  }
}

export interface EffectContext {
  addLog: (
    text: string,
    kind: 'info' | 'action' | 'combat' | 'commander' | 'warning' | 'system',
    actorId?: string,
  ) => void;
  drawCards: (state: EdhGameState, playerId: string, count: number) => number;
  spawnToken: (state: EdhGameState, ownerId: string, spec: TokenSpec) => CardInstance[];
  onPermanentDied?: (
    state: EdhGameState,
    card: CardInstance,
    def: CardDefinition,
    prevControllerId: string,
  ) => void;
  rng?: () => number;
}

export function sendPermanentToGraveyardOrCommandZone(
  state: EdhGameState,
  card: CardInstance,
  addLog: EffectContext['addLog'],
  alternativeZone: 'graveyard' | 'exile' = 'graveyard',
  onPermanentDied?: EffectContext['onPermanentDied'],
): void {
  const owner = state.players[card.ownerId];
  const controller = state.players[card.controllerId];
  if (!owner || !controller) return;

  const wasOnBattlefield = card.zone === 'battlefield';
  const prevControllerId = card.controllerId;
  const def = state.definitions[card.definitionId];
  const cardName = def?.name ?? 'Permanente';

  // Remove from all zones and active combat
  removeCardFromAllZones(state, card.instanceId);
  pruneCardFromCombat(state, card.instanceId);

  // Detach any attachments on this card: Auras go to owner's graveyard; Equipment stays detached on battlefield
  const aurasToSack: CardInstance[] = [];
  for (const other of Object.values(state.cards)) {
    if (other.attachedToId === card.instanceId) {
      other.attachedToId = null;
      const otherDef = state.definitions[other.definitionId];
      if (other.zone === 'battlefield' && isAuraCard(otherDef)) {
        aurasToSack.push(other);
      }
    }
  }
  for (const aura of aurasToSack) {
    const auraDef = state.definitions[aura.definitionId];
    addLog(
      `Aura ${auraDef?.name ?? 'Aura'} caiu porque ${cardName} deixou o campo.`,
      'action',
      aura.ownerId,
    );
    sendPermanentToGraveyardOrCommandZone(state, aura, addLog, 'graveyard', onPermanentDied);
  }

  // Tokens cease to exist outside the battlefield
  if (card.isToken) {
    delete state.cards[card.instanceId];
    addLog(`Ficha ${cardName} deixou o campo e deixou de existir.`, 'combat');
    if (wasOnBattlefield && alternativeZone === 'graveyard' && def && onPermanentDied) {
      onPermanentDied(state, card, def, prevControllerId);
    }
    return;
  }

  // Reset transient state
  card.tapped = false;
  card.summoningSick = false;
  card.damageMarked = 0;
  card.tempPowerMod = 0;
  card.tempToughnessMod = 0;
  card.tempKeywords = [];
  card.counters = {};
  card.attachedToId = null;
  card.controllerId = card.ownerId;

  // Commander replacement effect: return to Command Zone automatically with optional alternative
  if (card.isCommander) {
    card.zone = 'commandZone';
    if (!owner.zones.commandZone.includes(card.instanceId)) {
      owner.zones.commandZone.push(card.instanceId);
    }
    state.lastCommanderReturn = {
      playerId: owner.playerId,
      cardInstanceId: card.instanceId,
      cardName,
      alternativeZone,
    };
    addLog(
      `${cardName} (Comandante) retornou para a Zona de Comando de ${owner.name}.`,
      'commander',
    );
    if (wasOnBattlefield && alternativeZone === 'graveyard' && def && onPermanentDied) {
      onPermanentDied(state, card, def, prevControllerId);
    }
    return;
  }

  card.zone = alternativeZone;
  if (!owner.zones[alternativeZone].includes(card.instanceId)) {
    owner.zones[alternativeZone].push(card.instanceId);
  }
  addLog(
    `${cardName} foi para ${alternativeZone === 'exile' ? 'o exílio' : 'o cemitério'} de ${owner.name}.`,
    'combat',
  );
  if (wasOnBattlefield && alternativeZone === 'graveyard' && def && onPermanentDied) {
    onPermanentDied(state, card, def, prevControllerId);
  }
}

export const sendCreatureToDeathZone = sendPermanentToGraveyardOrCommandZone;

function hasKeyword(state: EdhGameState, card: CardInstance, keyword: 'hexproof' | 'indestructible'): boolean {
  const def = state.definitions[card.definitionId];
  if (!def) return false;
  return getEffectiveCardStats(card, def, state).keywords.has(keyword);
}

function bouncePermanentToHand(
  state: EdhGameState,
  card: CardInstance,
  addLog: EffectContext['addLog'],
): void {
  const owner = state.players[card.ownerId];
  const controller = state.players[card.controllerId];
  if (!owner || !controller) return;
  const def = state.definitions[card.definitionId];
  const name = def?.name ?? 'Criatura';

  removeCardFromAllZones(state, card.instanceId);
  pruneCardFromCombat(state, card.instanceId);
  for (const other of Object.values(state.cards)) {
    if (other.attachedToId === card.instanceId) {
      other.attachedToId = null;
    }
  }
  if (card.isToken) {
    delete state.cards[card.instanceId];
    addLog(`Ficha ${name} foi devolvida e deixou de existir.`, 'action');
    return;
  }
  card.zone = 'hand';
  card.tapped = false;
  card.summoningSick = false;
  card.damageMarked = 0;
  card.tempPowerMod = 0;
  card.tempToughnessMod = 0;
  card.tempKeywords = [];
  card.counters = {};
  card.attachedToId = null;
  card.controllerId = card.ownerId;
  card.revealedTo = [];
  if (!owner.zones.hand.includes(card.instanceId)) {
    owner.zones.hand.push(card.instanceId);
  }
  addLog(`${name} voltou para a mão de ${owner.name}.`, 'action');
}

function findBestOpponentCreature(
  state: EdhGameState,
  controllerId: string,
  preferredTargetId: string | undefined,
  options?: { allowIndestructible?: boolean },
): CardInstance | null {
  const allowIndestructible = options?.allowIndestructible ?? true;

  if (preferredTargetId) {
    const chosen = state.cards[preferredTargetId];
    const chosenDef = chosen ? state.definitions[chosen.definitionId] : undefined;
    if (
      chosen &&
      chosen.zone === 'battlefield' &&
      chosenDef?.isCreature &&
      (chosen.controllerId === controllerId || !hasKeyword(state, chosen, 'hexproof'))
    ) {
      return chosen;
    }
    return null;
  }

  let best: CardInstance | null = null;
  let bestScore = -1;
  for (const opp of getLivingOpponents(state, controllerId)) {
    for (const id of opp.zones.battlefield) {
      const inst = state.cards[id];
      const def = inst ? state.definitions[inst.definitionId] : undefined;
      if (!inst || !def || !def.isCreature) continue;
      if (hasKeyword(state, inst, 'hexproof')) continue;
      if (!allowIndestructible && hasKeyword(state, inst, 'indestructible')) continue;
      const stats = getEffectiveCardStats(inst, def, state);
      const score = stats.power * 2 + stats.toughness + (inst.isCommander ? 4 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = inst;
      }
    }
  }
  return best;
}

function findBestOpponentArtifactOrEnchantment(
  state: EdhGameState,
  controllerId: string,
  preferredTargetId?: string,
): CardInstance | null {
  if (preferredTargetId) {
    const chosen = state.cards[preferredTargetId];
    const def = chosen ? state.definitions[chosen.definitionId] : undefined;
    if (
      chosen &&
      chosen.zone === 'battlefield' &&
      chosen.controllerId !== controllerId &&
      def &&
      isArtifactOrEnchantment(def) &&
      !hasKeyword(state, chosen, 'hexproof')
    ) {
      return chosen;
    }
    return null;
  }

  let best: CardInstance | null = null;
  let bestScore = -1;
  for (const opp of getLivingOpponents(state, controllerId)) {
    for (const id of opp.zones.battlefield) {
      const inst = state.cards[id];
      const def = inst ? state.definitions[inst.definitionId] : undefined;
      if (!inst || !def || !isArtifactOrEnchantment(def)) continue;
      if (hasKeyword(state, inst, 'hexproof')) continue;
      if (hasKeyword(state, inst, 'indestructible')) continue;
      const score = def.cmc + (def.effects?.some((e) => e.type === 'mana_rock') ? 3 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = inst;
      }
    }
  }
  return best;
}

/** Count creatures a player controls whose type line contains the subtype. */
export function countControlledSubtype(
  state: EdhGameState,
  controllerId: string,
  subtype: string,
): number {
  const player = state.players[controllerId];
  if (!player) return 0;
  const needle = subtype.toLowerCase();
  let count = 0;
  for (const cid of player.zones.battlefield) {
    const card = state.cards[cid];
    const def = card ? state.definitions[card.definitionId] : undefined;
    if (card && def?.isCreature && def.typeLine.toLowerCase().includes(needle)) count += 1;
  }
  return count;
}

export function executeEffectList(
  state: EdhGameState,
  controllerId: string,
  sourceName: string,
  effects: CardEffect[],
  ctx: EffectContext,
  targetId?: string,
): void {
  const player = state.players[controllerId];
  if (!player || effects.length === 0) return;

  for (const effect of effects) {
    applySingleEffect(state, controllerId, sourceName, effect, ctx, targetId);
  }

  checkPlayerEliminations(state, (text, kind) => ctx.addLog(text, kind));
}

export function executeCardEffects(
  state: EdhGameState,
  controllerId: string,
  sourceDef: CardDefinition,
  ctx: EffectContext,
  targetId?: string,
): void {
  if (sourceDef.isLand || sourceDef.isFallback || !sourceDef.effects || sourceDef.effects.length === 0) return;
  executeEffectList(state, controllerId, sourceDef.name, sourceDef.effects, ctx, targetId);
}

function applySingleEffect(
  state: EdhGameState,
  controllerId: string,
  sourceName: string,
  effect: CardEffect,
  ctx: EffectContext,
  targetId?: string,
): void {
  const player = state.players[controllerId];
  if (!player) return;

  switch (effect.type) {
    case 'mana_rock':
      return;

    case 'counter_spell': {
      const idx = targetId
        ? state.stack.findIndex((item) => item.id === targetId)
        : (() => {
            for (let i = state.stack.length - 1; i >= 0; i--) {
              const cand = state.stack[i];
              if (effect.target === 'any_stack_item' || cand.kind === 'spell') return i;
            }
            return -1;
          })();
      if (idx === -1) {
        ctx.addLog(`${sourceName}: nenhum alvo válido na pilha para anular.`, 'info', controllerId);
        return;
      }
      const targetItem = state.stack[idx];
      if (effect.target === 'spell' && targetItem.kind !== 'spell') {
        ctx.addLog(`${sourceName}: ${targetItem.sourceName} não é uma mágica anulável.`, 'info', controllerId);
        return;
      }
      state.stack.splice(idx, 1);
      if (targetItem.kind === 'spell') {
        const counteredCard = state.cards[targetItem.sourceCardId];
        if (counteredCard) {
          sendPermanentToGraveyardOrCommandZone(state, counteredCard, ctx.addLog, 'graveyard');
        }
      }
      ctx.addLog(`${player.name} anulou ${targetItem.sourceName}!`, 'warning', controllerId);
      return;
    }

    case 'extra_land_play': {
      player.extraLandPlaysThisTurn += Math.max(1, effect.count);
      ctx.addLog(
        `${player.name} pode baixar +${effect.count} terreno(s) extra neste turno (${sourceName}).`,
        'action',
        controllerId,
      );
      return;
    }

    case 'ramp_land': {
      let moved = 0;
      for (let i = 0; i < effect.count; i++) {
        const landIdx = player.zones.library.findIndex((cid) => {
          const c = state.cards[cid];
          const d = c ? state.definitions[c.definitionId] : undefined;
          return Boolean(d?.isBasicLand);
        });
        if (landIdx === -1) break;
        const [landId] = player.zones.library.splice(landIdx, 1);
        const land = state.cards[landId];
        if (!land) continue;
        removeCardFromAllZones(state, landId);
        land.zone = 'battlefield';
        land.tapped = effect.tapped;
        land.summoningSick = false;
        land.revealedTo = ['*'];
        if (!player.zones.battlefield.includes(landId)) {
          player.zones.battlefield.push(landId);
        }
        moved += 1;
      }
      if (moved > 0) {
        ctx.addLog(
          `${player.name} buscou ${moved} terreno(s) básico(s) com ${sourceName}${effect.tapped ? ' (virado)' : ''}.`,
          'action',
          controllerId,
        );
      }
      return;
    }

    case 'draw': {
      const drawn = ctx.drawCards(state, controllerId, effect.count);
      ctx.addLog(`${player.name} comprou ${drawn} carta(s) com ${sourceName}.`, 'action', controllerId);
      return;
    }

    case 'lifegain': {
      player.life += effect.amount;
      ctx.addLog(`${player.name} ganhou ${effect.amount} de vida (${player.life}).`, 'action', controllerId);
      return;
    }

    case 'drain': {
      if (effect.target === 'each_opponent') {
        const opponents = getLivingOpponents(state, controllerId);
        let totalDrained = 0;
        for (const opp of opponents) {
          opp.life -= effect.amount;
          opp.recentDamageTakenFrom[controllerId] =
            (opp.recentDamageTakenFrom[controllerId] ?? 0) + effect.amount;
          totalDrained += effect.amount;
        }
        if (totalDrained > 0) {
          player.life += totalDrained;
          ctx.addLog(
            `${sourceName} drenou ${effect.amount} de cada oponente (+${totalDrained} de vida para ${player.name}).`,
            'combat',
            controllerId,
          );
        }
        return;
      }
      const targetPlayer =
        (targetId && state.players[targetId] && !state.players[targetId].eliminated
          ? state.players[targetId]
          : getLivingOpponents(state, controllerId)[0]) ?? null;
      if (targetPlayer) {
        targetPlayer.life -= effect.amount;
        targetPlayer.recentDamageTakenFrom[controllerId] =
          (targetPlayer.recentDamageTakenFrom[controllerId] ?? 0) + effect.amount;
        player.life += effect.amount;
        ctx.addLog(
          `${sourceName} drenou ${effect.amount} de vida de ${targetPlayer.name}.`,
          'combat',
          controllerId,
        );
      }
      return;
    }

    case 'create_token': {
      const tokenCount = effect.countPerControlledSubtype
        ? countControlledSubtype(state, controllerId, effect.countPerControlledSubtype)
        : effect.count;
      if (!Number.isFinite(tokenCount) || tokenCount <= 0 || !effect.name.trim()) {
        return;
      }
      ctx.spawnToken(state, controllerId, {
        name: effect.name,
        power: effect.power,
        toughness: effect.toughness,
        colors: effect.colors,
        keywords: effect.keywords,
        typeLine: effect.typeLine,
        isTreasure: effect.isTreasure,
        count: tokenCount,
      });
      ctx.addLog(
        effect.isTreasure
          ? `${player.name} criou ${tokenCount} ficha(s) de Tesouro (${sourceName}).`
          : `${player.name} criou ${tokenCount} ficha(s) ${effect.name} ${effect.power}/${effect.toughness} (${sourceName}).`,
        'action',
        controllerId,
      );
      return;
    }

    case 'destroy_creature': {
      const target = findBestOpponentCreature(state, controllerId, targetId, {
        allowIndestructible: false,
      });
      if (!target) {
        ctx.addLog(`${sourceName}: nenhuma criatura alvo válida (ou protegida por Resistência a Magia / Indestrutível).`, 'info', controllerId);
        return;
      }
      const targetName = state.definitions[target.definitionId]?.name ?? 'Criatura';
      if (hasKeyword(state, target, 'indestructible')) {
        ctx.addLog(`${targetName} é Indestrutível e resistiu a ${sourceName}!`, 'info', controllerId);
        return;
      }
      ctx.addLog(`${sourceName} destruiu ${targetName}.`, 'action', controllerId);
      sendPermanentToGraveyardOrCommandZone(state, target, ctx.addLog, 'graveyard', ctx.onPermanentDied);
      return;
    }

    case 'destroy_artifact_enchantment': {
      const target = findBestOpponentArtifactOrEnchantment(state, controllerId, targetId);
      if (!target) {
        ctx.addLog(`${sourceName}: nenhum artefato/encantamento alvo válido.`, 'info', controllerId);
        return;
      }
      const targetName = state.definitions[target.definitionId]?.name ?? 'Permanente';
      if (hasKeyword(state, target, 'indestructible')) {
        ctx.addLog(`${targetName} é Indestrutível e resistiu a ${sourceName}!`, 'info', controllerId);
        return;
      }
      ctx.addLog(`${sourceName} destruiu ${targetName}.`, 'action', controllerId);
      sendPermanentToGraveyardOrCommandZone(state, target, ctx.addLog, 'graveyard', ctx.onPermanentDied);
      return;
    }

    case 'board_wipe': {
      const toDestroy: CardInstance[] = [];
      let spared = 0;
      for (const p of Object.values(state.players)) {
        for (const id of [...p.zones.battlefield]) {
          const inst = state.cards[id];
          const def = inst ? state.definitions[inst.definitionId] : undefined;
          if (inst && def?.isCreature) {
            if (hasKeyword(state, inst, 'indestructible')) {
              spared += 1;
            } else {
              toDestroy.push(inst);
            }
          }
        }
      }
      ctx.addLog(
        `${sourceName}: ${toDestroy.length} criatura(s) destruída(s)${spared > 0 ? ` (${spared} indestrutível sobrevivendo)` : ''}!`,
        'combat',
        controllerId,
      );
      for (const c of toDestroy) {
        sendPermanentToGraveyardOrCommandZone(state, c, ctx.addLog, 'graveyard', ctx.onPermanentDied);
      }
      return;
    }

    case 'bounce': {
      if (effect.target === 'all_opponent_creatures') {
        const targets: CardInstance[] = [];
        for (const opp of getLivingOpponents(state, controllerId)) {
          for (const id of [...opp.zones.battlefield]) {
            const inst = state.cards[id];
            const def = inst ? state.definitions[inst.definitionId] : undefined;
            if (inst && def?.isCreature) {
              targets.push(inst);
            }
          }
        }
        ctx.addLog(`${sourceName}: ${targets.length} criatura(s) dos oponentes devolvida(s) para a mão!`, 'action', controllerId);
        for (const t of targets) {
          bouncePermanentToHand(state, t, ctx.addLog);
        }
        return;
      }

      const target = findBestOpponentCreature(state, controllerId, targetId, {
        allowIndestructible: true,
      });
      if (!target) {
        ctx.addLog(`${sourceName}: nenhuma criatura alvo válida para devolver.`, 'info', controllerId);
        return;
      }
      bouncePermanentToHand(state, target, ctx.addLog);
      return;
    }

    case 'damage': {
      if (effect.target === 'each_opponent') {
        for (const opp of getLivingOpponents(state, controllerId)) {
          opp.life -= effect.amount;
          opp.recentDamageTakenFrom[controllerId] =
            (opp.recentDamageTakenFrom[controllerId] ?? 0) + effect.amount;
        }
        ctx.addLog(`${sourceName} causou ${effect.amount} de dano a cada oponente.`, 'combat', controllerId);
        return;
      }

      if (targetId) {
        const chosenPlayer = state.players[targetId];
        if (chosenPlayer && !chosenPlayer.eliminated) {
          chosenPlayer.life -= effect.amount;
          chosenPlayer.recentDamageTakenFrom[controllerId] =
            (chosenPlayer.recentDamageTakenFrom[controllerId] ?? 0) + effect.amount;
          ctx.addLog(
            `${sourceName} causou ${effect.amount} de dano em ${chosenPlayer.name} (${chosenPlayer.life}).`,
            'combat',
            controllerId,
          );
          return;
        }

        const chosenCard = state.cards[targetId];
        const chosenDef = chosenCard ? state.definitions[chosenCard.definitionId] : undefined;
        if (
          chosenCard &&
          chosenCard.zone === 'battlefield' &&
          chosenDef?.isCreature &&
          (chosenCard.controllerId === controllerId || !hasKeyword(state, chosenCard, 'hexproof'))
        ) {
          const stats = getEffectiveCardStats(chosenCard, chosenDef, state);
          chosenCard.damageMarked += effect.amount;
          ctx.addLog(`${sourceName} causou ${effect.amount} de dano em ${chosenDef.name}.`, 'combat', controllerId);
          if (!stats.keywords.has('indestructible') && chosenCard.damageMarked >= stats.toughness) {
            sendPermanentToGraveyardOrCommandZone(state, chosenCard, ctx.addLog, 'graveyard', ctx.onPermanentDied);
          }
          return;
        }

        ctx.addLog(`${sourceName}: alvo inválido para dano.`, 'info', controllerId);
        return;
      }

      if (effect.target === 'any_creature') {
        const target = findBestOpponentCreature(state, controllerId, undefined, {
          allowIndestructible: false,
        });
        if (target) {
          const def = state.definitions[target.definitionId];
          if (def) {
            const stats = getEffectiveCardStats(target, def, state);
            target.damageMarked += effect.amount;
            ctx.addLog(`${sourceName} causou ${effect.amount} de dano em ${def.name}.`, 'combat', controllerId);
            if (!stats.keywords.has('indestructible') && target.damageMarked >= stats.toughness) {
              sendPermanentToGraveyardOrCommandZone(state, target, ctx.addLog, 'graveyard', ctx.onPermanentDied);
            }
          }
          return;
        }
      }

      const targetPlayer = getLivingOpponents(state, controllerId)[0] ?? null;
      if (targetPlayer) {
        targetPlayer.life -= effect.amount;
        targetPlayer.recentDamageTakenFrom[controllerId] =
          (targetPlayer.recentDamageTakenFrom[controllerId] ?? 0) + effect.amount;
        ctx.addLog(
          `${sourceName} causou ${effect.amount} de dano em ${targetPlayer.name} (${targetPlayer.life}).`,
          'combat',
          controllerId,
        );
      }
      return;
    }

    case 'add_counters': {
      if (effect.target === 'opponent_creature') {
        const target = findBestOpponentCreature(state, controllerId, targetId, {
          allowIndestructible: true,
        });
        if (!target) {
          ctx.addLog(`${sourceName}: nenhuma criatura alvo válida para marcadores.`, 'info', controllerId);
          return;
        }
        target.counters[effect.counter] = (target.counters[effect.counter] ?? 0) + effect.count;
        const def = state.definitions[target.definitionId];
        ctx.addLog(
          `${sourceName} colocou ${effect.count} marcador(es) ${effect.counter} em ${def?.name ?? 'criatura'}.`,
          'action',
          controllerId,
        );
        // Toughness <= 0 sends even INDESTRUCTIBLE creatures to graveyard/commandZone!
        if (def && getEffectiveCardStats(target, def, state).toughness <= 0) {
          sendPermanentToGraveyardOrCommandZone(state, target, ctx.addLog, 'graveyard', ctx.onPermanentDied);
        }
        return;
      }

      if (effect.target === 'own_team') {
        let count = 0;
        for (const id of [...player.zones.battlefield]) {
          const inst = state.cards[id];
          const def = inst ? state.definitions[inst.definitionId] : undefined;
          if (!inst || !def?.isCreature) continue;
          inst.counters[effect.counter] = (inst.counters[effect.counter] ?? 0) + effect.count;
          count += 1;
          if (getEffectiveCardStats(inst, def, state).toughness <= 0) {
            sendPermanentToGraveyardOrCommandZone(state, inst, ctx.addLog, 'graveyard', ctx.onPermanentDied);
          }
        }
        ctx.addLog(
          `${sourceName} colocou ${effect.count} marcador(es) ${effect.counter} em ${count} criatura(s).`,
          'action',
          controllerId,
        );
        return;
      }

      const chosen =
        (targetId && state.cards[targetId] && state.cards[targetId].controllerId === controllerId
          ? state.cards[targetId]
          : null) ??
        player.zones.battlefield
          .map((id) => state.cards[id])
          .find((c) => c && state.definitions[c.definitionId]?.isCreature);
      if (chosen) {
        chosen.counters[effect.counter] = (chosen.counters[effect.counter] ?? 0) + effect.count;
        const def = state.definitions[chosen.definitionId];
        ctx.addLog(
          `${sourceName} colocou ${effect.count} marcador(es) ${effect.counter} em ${def?.name ?? 'criatura'}.`,
          'action',
          controllerId,
        );
        if (def && getEffectiveCardStats(chosen, def, state).toughness <= 0) {
          sendPermanentToGraveyardOrCommandZone(state, chosen, ctx.addLog, 'graveyard', ctx.onPermanentDied);
        }
      }
      return;
    }

    case 'buff_until_eot': {
      if (effect.target === 'own_team') {
        let count = 0;
        for (const id of player.zones.battlefield) {
          const inst = state.cards[id];
          const def = inst ? state.definitions[inst.definitionId] : undefined;
          if (!inst || !def?.isCreature) continue;
          inst.tempPowerMod += effect.power;
          inst.tempToughnessMod += effect.toughness;
          for (const kw of effect.grantKeywords ?? []) {
            if (!inst.tempKeywords.includes(kw)) {
              inst.tempKeywords.push(kw);
            }
          }
          count += 1;
        }
        ctx.addLog(
          `${sourceName} deu +${effect.power}/+${effect.toughness} para ${count} criatura(s) até o fim do turno.`,
          'action',
          controllerId,
        );
        return;
      }

      const chosen =
        (targetId && state.cards[targetId] && state.cards[targetId].controllerId === controllerId
          ? state.cards[targetId]
          : null) ??
        player.zones.battlefield
          .map((id) => state.cards[id])
          .find((c) => c && state.definitions[c.definitionId]?.isCreature);
      if (chosen) {
        chosen.tempPowerMod += effect.power;
        chosen.tempToughnessMod += effect.toughness;
        for (const kw of effect.grantKeywords ?? []) {
          if (!chosen.tempKeywords.includes(kw)) {
            chosen.tempKeywords.push(kw);
          }
        }
        ctx.addLog(
          `${sourceName} deu +${effect.power}/+${effect.toughness} em ${state.definitions[chosen.definitionId]?.name ?? 'criatura'} até o fim do turno.`,
          'action',
          controllerId,
        );
      }
      return;
    }

    case 'reanimate': {
      let targetCard: CardInstance | undefined = targetId ? state.cards[targetId] : undefined;
      if (
        targetCard &&
        (targetCard.zone !== 'graveyard' ||
          (effect.from === 'own_graveyard' && targetCard.ownerId !== controllerId) ||
          !state.definitions[targetCard.definitionId]?.isCreature)
      ) {
        targetCard = undefined;
      }

      if (!targetCard) {
        const pools =
          effect.from === 'any_graveyard'
            ? Object.values(state.players)
            : [player];
        let bestScore = -1;
        for (const p of pools) {
          for (const cid of p.zones.graveyard) {
            const c = state.cards[cid];
            const d = c ? state.definitions[c.definitionId] : undefined;
            if (!c || !d?.isCreature) continue;
            const score = d.cmc * 2 + (Number(d.power) || 0) + (Number(d.toughness) || 0);
            if (score > bestScore) {
              bestScore = score;
              targetCard = c;
            }
          }
        }
      }

      if (!targetCard) {
        ctx.addLog(`${sourceName}: nenhuma criatura elegível no cemitério para reanimar.`, 'info', controllerId);
        return;
      }
      const def = state.definitions[targetCard.definitionId];
      removeCardFromAllZones(state, targetCard.instanceId);
      targetCard.zone = 'battlefield';
      targetCard.controllerId = controllerId;
      targetCard.tapped = false;
      targetCard.summoningSick = Boolean(def?.isCreature && !def.keywords.includes('haste'));
      targetCard.damageMarked = 0;
      targetCard.revealedTo = ['*'];
      if (!player.zones.battlefield.includes(targetCard.instanceId)) {
        player.zones.battlefield.push(targetCard.instanceId);
      }
      ctx.addLog(
        `${player.name} reanimou ${def?.name ?? 'criatura'} para o campo de batalha (${sourceName}).`,
        'action',
        controllerId,
      );
      return;
    }

    case 'exile_permanent': {
      let targetCard: CardInstance | undefined = targetId ? state.cards[targetId] : undefined;
      if (targetCard) {
        const tDef = state.definitions[targetCard.definitionId];
        const invalid =
          targetCard.zone !== 'battlefield' ||
          !tDef ||
          (targetCard.controllerId !== controllerId && hasKeyword(state, targetCard, 'hexproof')) ||
          (effect.target === 'opponent_creature' && (!tDef.isCreature || targetCard.controllerId === controllerId)) ||
          (effect.target === 'opponent_permanent' && targetCard.controllerId === controllerId);
        if (invalid) targetCard = undefined;
      }

      if (!targetCard && !targetId) {
        let bestScore = -1;
        for (const opp of getLivingOpponents(state, controllerId)) {
          for (const cid of opp.zones.battlefield) {
            const c = state.cards[cid];
            const d = c ? state.definitions[c.definitionId] : undefined;
            if (!c || !d) continue;
            if (hasKeyword(state, c, 'hexproof')) continue;
            if (effect.target === 'opponent_creature' && !d.isCreature) continue;
            if (d.isLand) continue;
            const stats = d.isCreature ? getEffectiveCardStats(c, d, state) : null;
            const score =
              (stats ? stats.power * 2 + stats.toughness : d.cmc * 1.5) +
              (c.isCommander ? 6 : 0) +
              (hasKeyword(state, c, 'indestructible') ? 4 : 0);
            if (score > bestScore) {
              bestScore = score;
              targetCard = c;
            }
          }
        }
      }

      if (!targetCard) {
        ctx.addLog(`${sourceName}: nenhum alvo válido para exilar.`, 'info', controllerId);
        return;
      }
      const targetName = state.definitions[targetCard.definitionId]?.name ?? 'Permanente';
      ctx.addLog(`${sourceName} exilou ${targetName}.`, 'action', controllerId);
      sendPermanentToGraveyardOrCommandZone(state, targetCard, ctx.addLog, 'exile', ctx.onPermanentDied);
      return;
    }

    case 'sacrifice': {
      const targetPlayers =
        effect.target === 'self'
          ? [player]
          : effect.target === 'each_opponent'
            ? getLivingOpponents(state, controllerId)
            : (() => {
                const chosen = targetId ? state.players[targetId] : undefined;
                if (chosen && !chosen.eliminated && chosen.playerId !== controllerId) return [chosen];
                const firstOpp = getLivingOpponents(state, controllerId)[0];
                return firstOpp ? [firstOpp] : [];
              })();

      for (const tp of targetPlayers) {
        const candidates = tp.zones.battlefield
          .map((id) => state.cards[id])
          .filter((c): c is CardInstance => {
            if (!c) return false;
            const d = state.definitions[c.definitionId];
            if (!d) return false;
            if (effect.permanentType === 'creature') return d.isCreature;
            if (effect.permanentType === 'artifact_or_enchantment') return isArtifactOrEnchantment(d);
            return !d.isLand;
          });

        // Sacrifice lowest-value permanents first (tokens, non-commanders, lower stats/CMC)
        candidates.sort((a, b) => {
          const da = state.definitions[a.definitionId];
          const db = state.definitions[b.definitionId];
          const score = (c: CardInstance, d?: CardDefinition) => {
            if (!d) return 0;
            const st = d.isCreature ? getEffectiveCardStats(c, d, state) : null;
            return (
              (c.isToken ? -5 : 0) +
              (c.isCommander ? 10 : 0) +
              (st ? st.power + st.toughness : d.cmc)
            );
          };
          return score(a, da) - score(b, db);
        });

        const toSac = candidates.slice(0, Math.max(1, effect.count));
        if (toSac.length === 0) {
          ctx.addLog(`${tp.name} não possui permanentes elegíveis para sacrificar (${sourceName}).`, 'info', tp.playerId);
          continue;
        }
        for (const sac of toSac) {
          const sacName = state.definitions[sac.definitionId]?.name ?? 'Permanente';
          ctx.addLog(`${tp.name} sacrificou ${sacName} (${sourceName}).`, 'combat', tp.playerId);
          sendPermanentToGraveyardOrCommandZone(state, sac, ctx.addLog, 'graveyard', ctx.onPermanentDied);
        }
      }
      return;
    }

    case 'tutor_card': {
      const rng = ctx.rng ?? Math.random;
      const shuffleLib = (arr: string[]) => {
        const copy = [...arr];
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
      };

      const eligibleIds = player.zones.library.filter((cid) => {
        const c = state.cards[cid];
        const d = c ? state.definitions[c.definitionId] : undefined;
        return Boolean(c && d && matchesTutorFilter(d, effect.filterType));
      });

      if (player.isBot) {
        // Bots resolve tutor privately without populating pendingView (zero info leak)
        if (eligibleIds.length > 0) {
          eligibleIds.sort((a, b) => {
            const da = state.definitions[state.cards[a]?.definitionId];
            const db = state.definitions[state.cards[b]?.definitionId];
            const score = (d?: CardDefinition) => {
              if (!d) return 0;
              const early = state.turnNumber <= 4;
              if (early && (d.isLand || d.effects?.some((e) => e.type === 'mana_rock' || e.type === 'ramp_land'))) {
                return 20;
              }
              if (d.effects?.some((e) => e.type === 'destroy_creature' || e.type === 'exile_permanent' || e.type === 'board_wipe')) {
                return 14;
              }
              return d.cmc + (d.isCreature ? 5 : 2);
            };
            return score(db) - score(da);
          });
          const chosenId = eligibleIds[0];
          const chosenCard = state.cards[chosenId];
          player.zones.library = shuffleLib(player.zones.library.filter((id) => id !== chosenId));
          if (chosenCard) {
            if (effect.destination === 'top') {
              chosenCard.zone = 'library';
              player.zones.library.push(chosenId);
            } else if (effect.destination === 'battlefield') {
              removeCardFromAllZones(state, chosenId);
              chosenCard.zone = 'battlefield';
              chosenCard.tapped = Boolean(effect.tapped);
              chosenCard.revealedTo = ['*'];
              player.zones.battlefield.push(chosenId);
            } else {
              removeCardFromAllZones(state, chosenId);
              chosenCard.zone = 'hand';
              chosenCard.revealedTo = effect.reveal ? ['*'] : [];
              player.zones.hand.push(chosenId);
            }
          }
        } else {
          player.zones.library = shuffleLib(player.zones.library);
        }
        ctx.addLog(
          `${player.name} buscou uma carta na biblioteca e embaralhou (${sourceName}).`,
          'action',
          controllerId,
        );
        return;
      }

      // Human player: open private tutor modal (sanitized strictly to controllerId)
      state.pendingView = {
        kind: 'tutor',
        playerId: controllerId,
        cardIds: eligibleIds,
        filterType: effect.filterType,
        destination: effect.destination,
        tapped: effect.tapped,
        reveal: effect.reveal,
      };
      ctx.addLog(
        `${player.name} está buscando no grimório (${sourceName}).`,
        'action',
        controllerId,
      );
      return;
    }

    case 'protection_eot': {
      if (effect.target === 'own_team') {
        let count = 0;
        for (const id of player.zones.battlefield) {
          const inst = state.cards[id];
          const def = inst ? state.definitions[inst.definitionId] : undefined;
          if (!inst || !def?.isCreature) continue;
          if (!inst.tempKeywords.includes(effect.keyword)) {
            inst.tempKeywords.push(effect.keyword);
          }
          count += 1;
        }
        ctx.addLog(
          `${sourceName} concedeu ${effect.keyword} para ${count} criatura(s) até o fim do turno.`,
          'action',
          controllerId,
        );
        return;
      }

      const chosen =
        (targetId && state.cards[targetId] && state.cards[targetId].controllerId === controllerId
          ? state.cards[targetId]
          : null) ??
        player.zones.battlefield
          .map((id) => state.cards[id])
          .find((c) => {
            const d = c ? state.definitions[c.definitionId] : undefined;
            return Boolean(c && d && (effect.target === 'own_permanent' || d.isCreature));
          });
      if (chosen) {
        if (!chosen.tempKeywords.includes(effect.keyword)) {
          chosen.tempKeywords.push(effect.keyword);
        }
        ctx.addLog(
          `${sourceName} concedeu ${effect.keyword} para ${state.definitions[chosen.definitionId]?.name ?? 'permanente'} até o fim do turno.`,
          'action',
          controllerId,
        );
      }
      return;
    }

    case 'draw_discard': {
      if (effect.mode === 'wheel') {
        const drawCount = effect.drawCount ?? 7;
        for (const p of Object.values(state.players)) {
          if (p.eliminated) continue;
          const handCopy = [...p.zones.hand];
          for (const cid of handCopy) {
            const c = state.cards[cid];
            if (c) sendPermanentToGraveyardOrCommandZone(state, c, ctx.addLog, 'graveyard', ctx.onPermanentDied);
          }
          ctx.drawCards(state, p.playerId, drawCount);
        }
        ctx.addLog(`${sourceName}: todos os jogadores descartaram a mão e compraram ${drawCount} carta(s)!`, 'action', controllerId);
        return;
      }

      const drawCount = effect.drawCount ?? 2;
      const discardCount = effect.discardCount ?? 1;
      const drawn = ctx.drawCards(state, controllerId, drawCount);
      let discarded = 0;
      for (let i = 0; i < discardCount && player.zones.hand.length > 0; i++) {
        // Discard last card or lowest-CMC non-land when automated
        const discardId = player.zones.hand[player.zones.hand.length - 1];
        const card = state.cards[discardId];
        if (card) {
          sendPermanentToGraveyardOrCommandZone(state, card, ctx.addLog, 'graveyard', ctx.onPermanentDied);
          discarded += 1;
        }
      }
      ctx.addLog(
        `${player.name} comprou ${drawn} e descartou ${discarded} carta(s) (${sourceName}).`,
        'action',
        controllerId,
      );
      return;
    }
  }
}
