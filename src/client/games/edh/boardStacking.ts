import type {
  CardInstance,
  CombatState,
  SanitizedEdhState,
} from '../../../shared/games/edh/types.ts';

export interface StackedCardGroup {
  key: string;
  primaryId: string;
  instanceIds: string[];
  isTreasure: boolean;
  isToken: boolean;
}

function serializeCounters(counters: Record<string, number>): string {
  const entries = Object.entries(counters)
    .filter(([, count]) => count !== 0)
    .sort(([a], [b]) => a.localeCompare(b));
  return entries.map(([k, v]) => `${k}:${v}`).join(',');
}

/**
 * Groups identical lands by `name | tapped | isToken`.
 * Lands with attachments, counters, damage, animated creatures, or active selection stay individual.
 */
export function buildLandGroups(
  landIds: string[],
  state: SanitizedEdhState,
  attachmentsByTarget: Map<string, CardInstance[]>,
  selectedCardId: string | null,
): StackedCardGroup[] {
  const groups: StackedCardGroup[] = [];
  const byKey = new Map<string, StackedCardGroup>();

  for (const cid of landIds) {
    const inst = state.cards[cid];
    const def = inst ? state.definitions[inst.definitionId] : undefined;
    if (!inst || !def) continue;

    const hasAttachments =
      Boolean(inst.attachedToId) || (attachmentsByTarget.get(cid)?.length ?? 0) > 0;
    const hasCounters = Object.values(inst.counters).some((v) => v !== 0);
    const isSpecial =
      hasAttachments ||
      hasCounters ||
      inst.damageMarked > 0 ||
      def.isCreature ||
      cid === selectedCardId;

    if (isSpecial) {
      groups.push({
        key: `single:${cid}`,
        primaryId: cid,
        instanceIds: [cid],
        isTreasure: Boolean(inst.isTreasure),
        isToken: inst.isToken,
      });
      continue;
    }

    const key = `land:${def.name}|${inst.tapped ? 'T' : 'U'}|${inst.isToken ? 'TK' : 'C'}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.instanceIds.push(cid);
    } else {
      const group: StackedCardGroup = {
        key,
        primaryId: cid,
        instanceIds: [cid],
        isTreasure: Boolean(inst.isTreasure),
        isToken: inst.isToken,
      };
      byKey.set(key, group);
      groups.push(group);
    }
  }

  return groups;
}

/**
 * Groups identical tokens sharing definitionId/name, tapped, summoningSick,
 * counters, temp modifiers, zero damage, no attachments, and not in combat.
 * Non-token permanents always remain individual.
 */
export function buildNonLandGroups(params: {
  nonLandIds: string[];
  state: SanitizedEdhState;
  attachmentsByTarget: Map<string, CardInstance[]>;
  combat: CombatState | null;
  pendingAttackers: Map<string, string>;
  pendingBlockers: Map<string, string>;
  pickingAttackerId?: string | null;
  activeBlockTargetAttackerId?: string | null;
  selectedCardId: string | null;
}): StackedCardGroup[] {
  const {
    nonLandIds,
    state,
    attachmentsByTarget,
    combat,
    pendingAttackers,
    pendingBlockers,
    pickingAttackerId,
    activeBlockTargetAttackerId,
    selectedCardId,
  } = params;

  const groups: StackedCardGroup[] = [];
  const byKey = new Map<string, StackedCardGroup>();

  for (const cid of nonLandIds) {
    const inst = state.cards[cid];
    const def = inst ? state.definitions[inst.definitionId] : undefined;
    if (!inst || !def) continue;

    const hasAttachments =
      Boolean(inst.attachedToId) || (attachmentsByTarget.get(cid)?.length ?? 0) > 0;
    const inCombat =
      pendingAttackers.has(cid) ||
      pendingBlockers.has(cid) ||
      pickingAttackerId === cid ||
      activeBlockTargetAttackerId === cid ||
      Boolean(combat?.attackers.some((a) => a.attackerId === cid)) ||
      Boolean(combat?.blockers.some((b) => b.blockerId === cid));

    const canStack =
      inst.isToken &&
      !hasAttachments &&
      !inCombat &&
      inst.damageMarked === 0 &&
      cid !== selectedCardId;

    if (!canStack) {
      groups.push({
        key: `single:${cid}`,
        primaryId: cid,
        instanceIds: [cid],
        isTreasure: Boolean(inst.isTreasure),
        isToken: inst.isToken,
      });
      continue;
    }

    const countersKey = serializeCounters(inst.counters);
    const tempKwKey = [...(inst.tempKeywords ?? [])].sort().join(',');
    const key = [
      'tok',
      inst.definitionId,
      def.name,
      inst.tapped ? 'T' : 'U',
      inst.summoningSick ? 'S' : 'R',
      countersKey,
      inst.tempPowerMod,
      inst.tempToughnessMod,
      tempKwKey,
      inst.isTreasure ? 'TR' : 'NT',
    ].join('|');

    const existing = byKey.get(key);
    if (existing) {
      existing.instanceIds.push(cid);
    } else {
      const group: StackedCardGroup = {
        key,
        primaryId: cid,
        instanceIds: [cid],
        isTreasure: Boolean(inst.isTreasure),
        isToken: true,
      };
      byKey.set(key, group);
      groups.push(group);
    }
  }

  return groups;
}
