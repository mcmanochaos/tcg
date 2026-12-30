import type {
  LorcanaCardDefinition,
  LorcanaCardInstance,
  LorcanaDeckValidationIssue,
  LorcanaDeckValidationResult,
  LorcanaEffectTargetKind,
  LorcanaGameState,
  LorcanaInk,
  LorcanaStructuredEffect,
} from './types.ts';

export const LORCANA_WIN_LORE = 20;
export const LORCANA_MIN_DECK_SIZE = 60;
export const LORCANA_MAX_INKS = 2;
export const LORCANA_MAX_COPIES = 4;
export const LORCANA_OPENING_HAND = 7;

export function normalizeFullName(fullName: string): string {
  return fullName.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function validateLorcanaDeck(
  entries: Array<{ definition: LorcanaCardDefinition; quantity: number }>,
): LorcanaDeckValidationResult {
  const issues: LorcanaDeckValidationIssue[] = [];
  const inksSet = new Set<LorcanaInk>();
  const copyCounts = new Map<string, { label: string; count: number }>();
  const reportedIllegal = new Set<string>();
  let totalCards = 0;
  let inkableCount = 0;
  let uninkableCount = 0;
  let unverifiedCount = 0;

  for (const entry of entries) {
    if (!entry.definition) {
      issues.push({
        level: 'error',
        code: 'missing_definition',
        message: 'Definição de carta ausente no deck.',
      });
      continue;
    }
    const qty = Math.max(0, Math.floor(entry.quantity));
    totalCards += qty;
    if (entry.definition.inkable) inkableCount += qty;
    else uninkableCount += qty;
    inksSet.add(entry.definition.ink);

    const key = normalizeFullName(entry.definition.fullName);
    const prev = copyCounts.get(key);
    copyCounts.set(key, {
      label: entry.definition.fullName,
      count: (prev?.count ?? 0) + qty,
    });

    const coreLegality = entry.definition.legalities?.core?.trim().toLowerCase();
    if (!coreLegality) {
      unverifiedCount += 1;
    } else if (
      (coreLegality === 'banned' || coreLegality === 'not_legal') &&
      !reportedIllegal.has(key)
    ) {
      reportedIllegal.add(key);
      issues.push({
        level: 'error',
        code: 'illegal_card',
        cardName: entry.definition.fullName,
        message:
          coreLegality === 'banned'
            ? `"${entry.definition.fullName}" está banida no formato Core.`
            : `"${entry.definition.fullName}" não é legal no formato Core.`,
      });
    }
  }

  if (totalCards < LORCANA_MIN_DECK_SIZE) {
    issues.push({
      level: 'error',
      code: 'deck_size',
      message: `O deck de Lorcana deve ter no mínimo ${LORCANA_MIN_DECK_SIZE} cartas. Atual: ${totalCards}.`,
    });
  }

  const inks = Array.from(inksSet);
  if (inks.length > LORCANA_MAX_INKS) {
    issues.push({
      level: 'error',
      code: 'too_many_inks',
      message: `O deck pode ter no máximo ${LORCANA_MAX_INKS} cores de Tinta (Ink). Atual: ${inks.join(', ')}.`,
    });
  }

  for (const item of copyCounts.values()) {
    if (item.count > LORCANA_MAX_COPIES) {
      issues.push({
        level: 'error',
        code: 'too_many_copies',
        message: `"${item.label}" aparece ${item.count} vezes (máximo ${LORCANA_MAX_COPIES} cópias por nome completo).`,
        cardName: item.label,
      });
    }
  }

  if (unverifiedCount > 0) {
    issues.push({
      level: 'warning',
      code: 'unverified_legality',
      message: `Legalidade não verificada para ${unverifiedCount} carta(s).`,
    });
  }

  return {
    valid: issues.every((i) => i.level !== 'error'),
    totalCards,
    inks,
    inkableCount,
    uninkableCount,
    issues,
  };
}

/**
 * Ink counts must also work on the SANITIZED state the client renders:
 * sanitization strips zones.inkwell/deck (face-down cards are never sent)
 * and exposes inkwellReady/inkwellTotal instead. The table casts the
 * sanitized state to LorcanaGameState for these helpers, so iterating
 * zones.inkwell unconditionally crashed the table ("zones.inkwell is not
 * iterable") whenever a helper needing ink ran client-side — e.g.
 * getValidLocationsForCharacter after clicking a character with a
 * Location in play. Fall back to the sanitized counters.
 */
export function getReadyInkCount(
  state: Pick<LorcanaGameState, 'players' | 'cards'>,
  playerId: string,
): number {
  const player = state.players[playerId];
  if (!player) return 0;
  const inkwell = player.zones.inkwell;
  if (!Array.isArray(inkwell)) {
    const sanitized = player as { inkwellReady?: number };
    return typeof sanitized.inkwellReady === 'number' ? sanitized.inkwellReady : 0;
  }
  let count = 0;
  for (const cid of inkwell) {
    const card = state.cards[cid];
    if (card && !card.exerted) count += 1;
  }
  return count;
}

export function getTotalInkCount(
  state: Pick<LorcanaGameState, 'players'>,
  playerId: string,
): number {
  const player = state.players[playerId];
  if (!player) return 0;
  if (Array.isArray(player.zones.inkwell)) return player.zones.inkwell.length;
  const sanitized = player as { inkwellTotal?: number };
  return typeof sanitized.inkwellTotal === 'number' ? sanitized.inkwellTotal : 0;
}

export function getEffectiveStrength(
  def: LorcanaCardDefinition,
  isChallenging: boolean,
  tempBonus = 0,
): number {
  const base = def.strength ?? 0;
  const challengerBonus =
    isChallenging && def.keywords.includes('challenger')
      ? (def.keywordValues?.challenger ?? 0)
      : 0;
  return base + challengerBonus + tempBonus;
}

export function applyResist(rawDamage: number, def: LorcanaCardDefinition): number {
  if (rawDamage <= 0) return 0;
  if (def.keywords.includes('resist')) {
    const resist = def.keywordValues?.resist ?? 0;
    return Math.max(0, rawDamage - resist);
  }
  return rawDamage;
}

export function getLivingLorcanaOpponents(
  state: Pick<LorcanaGameState, 'turnOrder' | 'players'>,
  playerId: string,
) {
  return state.turnOrder
    .filter((pid) => pid !== playerId)
    .map((pid) => state.players[pid])
    .filter((p): p is NonNullable<typeof p> => Boolean(p) && !p.eliminated);
}

export function canCharacterQuest(
  state: Pick<LorcanaGameState, 'definitions'>,
  playerId: string,
  card: LorcanaCardInstance,
): { ok: boolean; reason?: string } {
  const def = state.definitions[card.definitionId];
  if (!def || def.type !== 'Character') {
    return { ok: false, reason: 'Apenas Characters podem fazer Quest.' };
  }
  if (card.ownerId !== playerId || card.zone !== 'play') {
    return { ok: false, reason: 'Este Character não está em jogo sob seu controle.' };
  }
  if (card.exerted) {
    return { ok: false, reason: `${def.fullName} já está virado (exerted).` };
  }
  if (card.drying) {
    return { ok: false, reason: `${def.fullName} ainda está com a tinta secando (drying).` };
  }
  if (def.keywords.includes('reckless')) {
    return { ok: false, reason: `${def.fullName} tem Reckless e não pode fazer Quest.` };
  }
  if ((def.lore ?? 0) <= 0) {
    return { ok: false, reason: `${def.fullName} não gera Lore.` };
  }
  return { ok: true };
}

/**
 * Conditional keywords printed as abilities (audited vs LorcanaJSON):
 * - Pascal - Rapunzel's Companion gains Evasive while its controller has
 *   another character in play.
 * - Aurora - Dreaming Guardian gives Ward to its controller's OTHER characters.
 */
export function hasEffectiveEvasive(
  state: Pick<LorcanaGameState, 'players' | 'cards' | 'definitions'>,
  card: LorcanaCardInstance,
): boolean {
  const def = state.definitions[card.definitionId];
  if (!def) return false;
  if (def.keywords.includes('evasive')) return true;
  if (def.fullName === "Pascal - Rapunzel's Companion") {
    const owner = state.players[card.ownerId];
    if (!owner) return false;
    return owner.zones.play.some((cid) => {
      if (cid === card.instanceId) return false;
      const other = state.cards[cid];
      const otherDef = other ? state.definitions[other.definitionId] : undefined;
      return Boolean(other && otherDef && otherDef.type === 'Character');
    });
  }
  return false;
}

export function hasEffectiveWard(
  state: Pick<LorcanaGameState, 'players' | 'cards' | 'definitions'>,
  card: LorcanaCardInstance,
): boolean {
  const def = state.definitions[card.definitionId];
  if (!def) return false;
  if (def.keywords.includes('ward')) return true;
  if (def.type !== 'Character') return false;
  const owner = state.players[card.ownerId];
  if (!owner) return false;
  return owner.zones.play.some((cid) => {
    if (cid === card.instanceId) return false;
    const other = state.cards[cid];
    const otherDef = other ? state.definitions[other.definitionId] : undefined;
    return otherDef?.fullName === 'Aurora - Dreaming Guardian';
  });
}

export function canCharacterChallenge(
  state: Pick<LorcanaGameState, 'definitions'>,
  playerId: string,
  card: LorcanaCardInstance,
): { ok: boolean; reason?: string } {
  const def = state.definitions[card.definitionId];
  if (!def || def.type !== 'Character') {
    return { ok: false, reason: 'Apenas Characters podem iniciar Challenge.' };
  }
  if (card.ownerId !== playerId || card.zone !== 'play') {
    return { ok: false, reason: 'Este Character não está em jogo sob seu controle.' };
  }
  if (card.exerted) {
    return { ok: false, reason: `${def.fullName} já está virado (exerted).` };
  }
  if (card.drying && !def.keywords.includes('rush')) {
    return { ok: false, reason: `${def.fullName} ainda está com a tinta secando (drying).` };
  }
  return { ok: true };
}

export function getLegalChallengeTargets(
  state: Pick<LorcanaGameState, 'turnOrder' | 'players' | 'cards' | 'definitions'>,
  attackerPlayerId: string,
  attackerCard: LorcanaCardInstance,
): string[] {
  const attackerDef = state.definitions[attackerCard.definitionId];
  if (!attackerDef || attackerDef.type !== 'Character') return [];
  const attackerHasEvasive = hasEffectiveEvasive(state, attackerCard);

  const legalIds: string[] = [];

  for (const opp of getLivingLorcanaOpponents(state, attackerPlayerId)) {
    const exertedChars: LorcanaCardInstance[] = [];
    const locations: LorcanaCardInstance[] = [];

    for (const cid of opp.zones.play) {
      const target = state.cards[cid];
      const tDef = target ? state.definitions[target.definitionId] : undefined;
      if (!target || !tDef) continue;

      if (tDef.type === 'Location') {
        locations.push(target);
        continue;
      }

      if (tDef.type === 'Character' && target.exerted) {
        if (hasEffectiveEvasive(state, target) && !attackerHasEvasive) {
          continue;
        }
        exertedChars.push(target);
      }
    }

    // Bodyguard rule: if defender has an exerted Bodyguard reachable, must challenge a Bodyguard
    const bodyguards = exertedChars.filter((c) =>
      state.definitions[c.definitionId]?.keywords.includes('bodyguard'),
    );
    const allowedChars = bodyguards.length > 0 ? bodyguards : exertedChars;

    for (const c of allowedChars) legalIds.push(c.instanceId);
    // Bodyguard only restricts challenging characters; locations stay legal.
    for (const loc of locations) legalIds.push(loc.instanceId);
  }

  return legalIds;
}

export function canChallengeTarget(
  state: Pick<LorcanaGameState, 'turnOrder' | 'players' | 'cards' | 'definitions'>,
  attackerPlayerId: string,
  attackerCard: LorcanaCardInstance,
  targetCard: LorcanaCardInstance,
): { ok: boolean; reason?: string } {
  const attCheck = canCharacterChallenge(state, attackerPlayerId, attackerCard);
  if (!attCheck.ok) return attCheck;

  if (targetCard.ownerId === attackerPlayerId || targetCard.zone !== 'play') {
    return { ok: false, reason: 'O alvo deve estar em jogo sob controle de um oponente.' };
  }

  const targetDef = state.definitions[targetCard.definitionId];
  const attackerDef = state.definitions[attackerCard.definitionId];
  if (!targetDef || !attackerDef) {
    return { ok: false, reason: 'Definição de carta ausente.' };
  }

  if (targetDef.type !== 'Character' && targetDef.type !== 'Location') {
    return { ok: false, reason: 'Só é possível desafiar Characters (exerted) ou Locations.' };
  }

  if (targetDef.type === 'Character') {
    if (!targetCard.exerted) {
      return {
        ok: false,
        reason: `${targetDef.fullName} precisa estar virado (exerted) para ser desafiado.`,
      };
    }
    if (hasEffectiveEvasive(state, targetCard) && !hasEffectiveEvasive(state, attackerCard)) {
      return {
        ok: false,
        reason: `${targetDef.fullName} tem Evasive e só pode ser desafiado por outro Evasive.`,
      };
    }
  }

  const defender = state.players[targetCard.ownerId];
  if (defender) {
    const hasReachableBodyguard = defender.zones.play.some((cid) => {
      const c = state.cards[cid];
      const d = c ? state.definitions[c.definitionId] : undefined;
      if (!c || !d || d.type !== 'Character' || !c.exerted) return false;
      if (!d.keywords.includes('bodyguard')) return false;
      if (hasEffectiveEvasive(state, c) && !hasEffectiveEvasive(state, attackerCard)) return false;
      return true;
    });

    if (
      hasReachableBodyguard &&
      targetDef.type === 'Character' &&
      !targetDef.keywords.includes('bodyguard')
    ) {
      return {
        ok: false,
        reason: `O oponente tem um Character Bodyguard virado — desafie o Bodyguard primeiro.`,
      };
    }
  }

  return { ok: true };
}

// ============================================================
// Phase 3 Native Mechanics: Sing, Shift, Locations, Ward, Support, Reckless
// ============================================================

export function getSingerValue(def: LorcanaCardDefinition): number {
  const bonus = def.keywords.includes('singer') ? (def.keywordValues?.singer ?? 0) : 0;
  return Math.max(def.cost, bonus);
}

export function canCharacterSingSong(
  state: Pick<LorcanaGameState, 'definitions'>,
  playerId: string,
  singerCard: LorcanaCardInstance,
  songDef: LorcanaCardDefinition,
): { ok: boolean; reason?: string } {
  if (songDef.type !== 'Song') {
    return { ok: false, reason: 'Apenas cartas do tipo Song podem ser cantadas (Sing).' };
  }
  const singerDef = state.definitions[singerCard.definitionId];
  if (!singerDef || singerDef.type !== 'Character') {
    return { ok: false, reason: 'Apenas Characters podem cantar uma Song.' };
  }
  if (singerCard.ownerId !== playerId || singerCard.zone !== 'play') {
    return { ok: false, reason: 'O Character precisa estar em jogo sob seu controle.' };
  }
  if (singerCard.exerted) {
    return { ok: false, reason: `${singerDef.fullName} já está virado (exerted).` };
  }
  if (singerCard.drying) {
    return { ok: false, reason: `${singerDef.fullName} ainda está com a tinta secando (drying).` };
  }
  const singerVal = getSingerValue(singerDef);
  if (singerVal < songDef.cost) {
    return {
      ok: false,
      reason: `${singerDef.fullName} (valor Sing ${singerVal}) não alcança o custo ${songDef.cost} de ${songDef.fullName}.`,
    };
  }
  return { ok: true };
}

export function getEligibleSingers(
  state: Pick<LorcanaGameState, 'players' | 'cards' | 'definitions'>,
  playerId: string,
  songDef: LorcanaCardDefinition,
): string[] {
  if (songDef.type !== 'Song') return [];
  const player = state.players[playerId];
  if (!player) return [];
  return player.zones.play.filter((cid) => {
    const card = state.cards[cid];
    return Boolean(card && canCharacterSingSong(state, playerId, card, songDef).ok);
  });
}

export function getShiftCost(def: LorcanaCardDefinition): number | null {
  if (!def.keywords.includes('shift')) return null;
  const val = def.keywordValues?.shift;
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

export function canShiftOnto(
  state: Pick<LorcanaGameState, 'definitions'>,
  playerId: string,
  shiftCardDef: LorcanaCardDefinition,
  targetCard: LorcanaCardInstance,
): { ok: boolean; reason?: string } {
  const shiftCost = getShiftCost(shiftCardDef);
  if (shiftCost === null) {
    return { ok: false, reason: `${shiftCardDef.fullName} não possui a habilidade Shift.` };
  }
  const targetDef = state.definitions[targetCard.definitionId];
  if (!targetDef || targetDef.type !== 'Character') {
    return { ok: false, reason: 'Só é possível fazer Shift sobre outro Character.' };
  }
  if (targetCard.ownerId !== playerId || targetCard.zone !== 'play') {
    return { ok: false, reason: 'O Character base precisa estar em jogo sob seu controle.' };
  }
  if (targetDef.name.trim().toLowerCase() !== shiftCardDef.name.trim().toLowerCase()) {
    return {
      ok: false,
      reason: `Shift exige um Character com o mesmo nome "${shiftCardDef.name}".`,
    };
  }
  return { ok: true };
}

export function getValidShiftTargets(
  state: Pick<LorcanaGameState, 'players' | 'cards' | 'definitions'>,
  playerId: string,
  shiftCardDef: LorcanaCardDefinition,
): string[] {
  if (getShiftCost(shiftCardDef) === null) return [];
  const player = state.players[playerId];
  if (!player) return [];
  return player.zones.play.filter((cid) => {
    const card = state.cards[cid];
    return Boolean(card && canShiftOnto(state, playerId, shiftCardDef, card).ok);
  });
}

export function canMoveToLocation(
  state: Pick<LorcanaGameState, 'players' | 'cards' | 'definitions'>,
  playerId: string,
  charCard: LorcanaCardInstance,
  locCard: LorcanaCardInstance,
): { ok: boolean; reason?: string } {
  const charDef = state.definitions[charCard.definitionId];
  const locDef = state.definitions[locCard.definitionId];
  if (!charDef || charDef.type !== 'Character') {
    return { ok: false, reason: 'Apenas Characters podem se mover para Locations.' };
  }
  if (!locDef || locDef.type !== 'Location') {
    return { ok: false, reason: 'O destino precisa ser uma Location.' };
  }
  if (charCard.ownerId !== playerId || charCard.zone !== 'play') {
    return { ok: false, reason: 'O Character precisa estar em jogo sob seu controle.' };
  }
  if (locCard.ownerId !== playerId || locCard.zone !== 'play') {
    return { ok: false, reason: 'A Location precisa estar em jogo sob seu controle.' };
  }
  if (charCard.locationId === locCard.instanceId) {
    return { ok: false, reason: `${charDef.fullName} já está em ${locDef.fullName}.` };
  }
  const moveCost = locDef.moveCost ?? 0;
  const readyInk = getReadyInkCount(state, playerId);
  if (readyInk < moveCost) {
    return {
      ok: false,
      reason: `Ink insuficiente para mover (custo: ${moveCost}, pronto: ${readyInk}).`,
    };
  }
  return { ok: true };
}

export function getValidLocationsForCharacter(
  state: Pick<LorcanaGameState, 'players' | 'cards' | 'definitions'>,
  playerId: string,
  charCard: LorcanaCardInstance,
): string[] {
  const player = state.players[playerId];
  if (!player) return [];
  return player.zones.play.filter((cid) => {
    const loc = state.cards[cid];
    return Boolean(loc && canMoveToLocation(state, playerId, charCard, loc).ok);
  });
}

export function canTargetWithEffect(
  state: Pick<LorcanaGameState, 'players' | 'cards' | 'definitions'>,
  actorId: string,
  targetCard: LorcanaCardInstance,
  targetKind: LorcanaEffectTargetKind,
): { ok: boolean; reason?: string } {
  if (targetKind === 'none') return { ok: true };
  if (targetCard.zone !== 'play') {
    return { ok: false, reason: 'O alvo precisa estar em jogo.' };
  }
  const def = state.definitions[targetCard.definitionId];
  if (!def) {
    return { ok: false, reason: 'Definição do alvo ausente.' };
  }

  // Ward: opponents cannot choose this card with Actions or abilities
  if (targetCard.ownerId !== actorId && hasEffectiveWard(state, targetCard)) {
    return {
      ok: false,
      reason: `${def.fullName} tem Ward e não pode ser escolhido como alvo por oponentes.`,
    };
  }

  switch (targetKind) {
    case 'opponent_character':
      return targetCard.ownerId !== actorId && def.type === 'Character'
        ? { ok: true }
        : { ok: false, reason: 'Escolha um Character oponente.' };
    case 'opponent_character_or_location':
      return targetCard.ownerId !== actorId && (def.type === 'Character' || def.type === 'Location')
        ? { ok: true }
        : { ok: false, reason: 'Escolha um Character ou Location oponente.' };
    case 'any_character':
      return def.type === 'Character'
        ? { ok: true }
        : { ok: false, reason: 'Escolha um Character em jogo.' };
    case 'ally_character':
      return targetCard.ownerId === actorId && def.type === 'Character'
        ? { ok: true }
        : { ok: false, reason: 'Escolha um Character aliado.' };
    case 'wounded_ally_character':
      return targetCard.ownerId === actorId && def.type === 'Character' && targetCard.damageMarked > 0
        ? { ok: true }
        : { ok: false, reason: 'Escolha um Character aliado com dano marcado.' };
    case 'character_or_item':
      return def.type === 'Character' || def.type === 'Item'
        ? { ok: true }
        : { ok: false, reason: 'Escolha um Character ou Item em jogo.' };
  }
}

export function getLegalEffectTargets(
  state: Pick<LorcanaGameState, 'turnOrder' | 'players' | 'cards' | 'definitions'>,
  actorId: string,
  targetKind: LorcanaEffectTargetKind,
): string[] {
  if (targetKind === 'none') return [];
  const targets: string[] = [];
  for (const pid of state.turnOrder) {
    const p = state.players[pid];
    if (!p || p.eliminated) continue;
    for (const cid of p.zones.play) {
      const card = state.cards[cid];
      if (card && canTargetWithEffect(state, actorId, card, targetKind).ok) {
        targets.push(cid);
      }
    }
  }
  return targets;
}

export function getSupportTargets(
  state: Pick<LorcanaGameState, 'players' | 'cards' | 'definitions'>,
  playerId: string,
  questerCard: LorcanaCardInstance,
): string[] {
  const player = state.players[playerId];
  if (!player) return [];
  return player.zones.play.filter((cid) => {
    if (cid === questerCard.instanceId) return false;
    const c = state.cards[cid];
    const d = c ? state.definitions[c.definitionId] : undefined;
    return Boolean(c && d && d.type === 'Character');
  });
}

export function getRecklessMandatoryChallengers(
  state: Pick<LorcanaGameState, 'turnOrder' | 'players' | 'cards' | 'definitions'>,
  playerId: string,
): string[] {
  const player = state.players[playerId];
  if (!player) return [];
  return player.zones.play.filter((cid) => {
    const card = state.cards[cid];
    const def = card ? state.definitions[card.definitionId] : undefined;
    if (!card || !def || !def.keywords.includes('reckless')) return false;
    if (!canCharacterChallenge(state, playerId, card).ok) return false;
    return getLegalChallengeTargets(state, playerId, card).length > 0;
  });
}

export function canActivateAbility(
  state: Pick<LorcanaGameState, 'players' | 'cards' | 'definitions'>,
  playerId: string,
  card: LorcanaCardInstance,
  effect: LorcanaStructuredEffect,
): { ok: boolean; reason?: string } {
  if (effect.trigger !== 'activate_exert') {
    return { ok: false, reason: 'Esta habilidade não é ativável.' };
  }
  const def = state.definitions[card.definitionId];
  if (!def) return { ok: false, reason: 'Definição ausente.' };
  if (card.ownerId !== playerId || card.zone !== 'play') {
    return { ok: false, reason: 'A carta precisa estar em jogo sob seu controle.' };
  }
  if (card.exerted) {
    return { ok: false, reason: `${def.fullName} já está virada (exerted).` };
  }
  if (def.type === 'Character' && card.drying) {
    return { ok: false, reason: `${def.fullName} ainda está com a tinta secando (drying).` };
  }
  const cost = effect.inkCost ?? 0;
  const readyInk = getReadyInkCount(state, playerId);
  if (readyInk < cost) {
    return {
      ok: false,
      reason: `Ink insuficiente para ativar ${def.fullName} (custo: ${cost}, pronto: ${readyInk}).`,
    };
  }
  return { ok: true };
}
