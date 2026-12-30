import {
  getLegalSpellTargets,
  type LegalTargetOption,
  type SpellTargetRequirement,
} from '../../../shared/games/edh/effects.ts';
import { getActivatedAbilityBlocker } from '../../../shared/games/edh/engine.ts';
import type {
  ActivatedAbility,
  ActivatedAbilityTarget,
  EdhGameState,
  SanitizedEdhState,
} from '../../../shared/games/edh/types.ts';

/** Human-readable activation cost, e.g. "{T}" or "{1}{R}, {T}". */
export function formatAbilityCost(ability: ActivatedAbility): string {
  if (ability.cost.length === 0) return 'sem custo';
  return ability.cost
    .map((cost) => (cost.type === 'tap' ? '{T}' : cost.manaCost))
    .join(', ');
}

const TARGET_LABELS: Record<ActivatedAbilityTarget, string> = {
  any_creature: 'criatura alvo',
  own_creature: 'criatura sua alvo',
  opponent_creature: 'criatura de oponente alvo',
  any_player: 'jogador alvo',
  opponent_player: 'oponente alvo',
};

/**
 * Ability target kinds are a subset of spell target kinds, so the existing
 * spell target picker (legal-target computation + modal) is reused as-is.
 */
export function abilityTargetRequirement(
  ability: ActivatedAbility,
): SpellTargetRequirement | null {
  if (!ability.target) return null;
  return {
    kind: ability.target,
    label: TARGET_LABELS[ability.target],
    source: 'structured',
    isOptionalPermanentEtb: false,
  };
}

export interface AbilityUiState {
  /** Why the button is disabled, or null when it can be clicked. */
  blocker: string | null;
  /** Legal targets when the ability needs one; empty otherwise. */
  legalTargets: LegalTargetOption[];
}

/**
 * Button state for one activated ability, derived from the engine's single
 * validation source (getActivatedAbilityBlocker). For targeted abilities the
 * blocker is probed with a legal target so "choose a target" never disables
 * the button — clicking opens the target picker instead.
 */
export function getAbilityUiState(
  state: SanitizedEdhState,
  playerId: string,
  cardInstanceId: string,
  abilityIndex: number,
): AbilityUiState {
  const card = state.cards[cardInstanceId];
  const def = card ? state.definitions[card.definitionId] : undefined;
  const ability = def?.activatedAbilities?.[abilityIndex];
  if (!card || !def || !ability) {
    return { blocker: 'Habilidade não encontrada.', legalTargets: [] };
  }

  const engineView = state as unknown as EdhGameState;
  const requirement = abilityTargetRequirement(ability);
  if (!requirement) {
    return {
      blocker: getActivatedAbilityBlocker(engineView, playerId, cardInstanceId, abilityIndex),
      legalTargets: [],
    };
  }

  const legalTargets = getLegalSpellTargets(engineView, playerId, requirement);
  if (legalTargets.length === 0) {
    // Still surface higher-priority blockers (tapped, sickness, priority…)
    // when they apply; the probe target only satisfies target validation.
    const probe = getActivatedAbilityBlocker(
      engineView,
      playerId,
      cardInstanceId,
      abilityIndex,
      playerId,
    );
    const targetOnly =
      probe !== null && (probe.includes('alvo') || probe.includes('Alvo'));
    return {
      blocker: targetOnly || probe === null
        ? `Nenhum alvo legal para esta habilidade (${requirement.label}).`
        : probe,
      legalTargets,
    };
  }

  return {
    blocker: getActivatedAbilityBlocker(
      engineView,
      playerId,
      cardInstanceId,
      abilityIndex,
      legalTargets[0].id,
    ),
    legalTargets,
  };
}
