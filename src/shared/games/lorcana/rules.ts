import type {
  LorcanaCardDefinition,
  LorcanaCardInstance,
  LorcanaCardType,
  LorcanaDeckValidationIssue,
  LorcanaDeckValidationResult,
  LorcanaEffectAction,
  LorcanaEffectTargetKind,
  LorcanaGameState,
  LorcanaInk,
  LorcanaKeyword,
  LorcanaSavedDeck,
  LorcanaStructuredEffect,
} from './types.ts';

export const LORCANA_WIN_LORE = 20;
export const LORCANA_MIN_DECK_SIZE = 60;
export const LORCANA_MAX_INKS = 2;
export const LORCANA_MAX_COPIES = 4;
export const LORCANA_OPENING_HAND = 7;

export function normalizeFullName(fullName: string): string {
  return fullName
    .trim()
    .toLowerCase()
    .replace(/[\u2019']/g, "'")
    .replace(/\s+[\u2013\u2014-]\s+/g, ' - ')
    .replace(/\s+/g, ' ');
}

/**
 * Banlist vigente do Core Constructed: My Adventure Book (Attack of the
 * Vine! 106/207), banida desde 03/11/2026 pela Ravensburger. A Lorcast
 * ainda a marca como "legal", por isso a lista é explícita aqui.
 * Fonte: https://disneylorcana.com/en/news/2026/11/update-to-core-constructed-format-and-format-coconut/
 */
export const LORCANA_BANNED_CARDS: Record<string, string> = {
  'my adventure book': 'My Adventure Book',
};

/** Definição em modo texto/offline (carta não encontrada na Lorcast). */
export function isLorcanaFallbackDefinition(def: LorcanaCardDefinition): boolean {
  return def.id.startsWith('lor-fallback-');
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
    if (
      !Number.isFinite(entry.quantity) ||
      entry.quantity <= 0 ||
      !Number.isInteger(entry.quantity)
    ) {
      issues.push({
        level: 'error',
        code: 'invalid_quantity',
        cardName: entry.definition.fullName,
        message: `"${entry.definition.fullName}" tem quantidade inválida (${entry.quantity}).`,
      });
      continue;
    }
    const qty = entry.quantity;
    totalCards += qty;
    if (isLorcanaFallbackDefinition(entry.definition)) {
      issues.push({
        level: 'error',
        code: 'unknown_card',
        cardName: entry.definition.fullName,
        message: `"${entry.definition.fullName}" não foi encontrada na base de cartas (modo texto/offline). Reimporte com conexão para validar.`,
      });
    }
    if (LORCANA_BANNED_CARDS[normalizeFullName(entry.definition.fullName)]) {
      issues.push({
        level: 'error',
        code: 'banned_card',
        cardName: entry.definition.fullName,
        message: `"${entry.definition.fullName}" está banida no Core Constructed desde 03/11/2026.`,
      });
    }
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

export function validateLorcanaSavedDeck(
  deck: LorcanaSavedDeck,
): LorcanaDeckValidationResult {
  const entries = deck.entries.map((e) => ({
    definition: deck.definitions[e.definitionId] as LorcanaCardDefinition,
    quantity: e.quantity,
  }));
  const result = validateLorcanaDeck(entries);
  for (const e of deck.entries) {
    if (!deck.definitions[e.definitionId]) {
      result.issues.unshift({
        level: 'error',
        code: 'missing_definition',
        message: `Carta ${e.definitionId} sem definição no deck.`,
      });
      result.valid = false;
    }
  }
  return result;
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

type LorcanaBoardView = Pick<LorcanaGameState, 'players' | 'cards' | 'definitions'> & {
  activePlayerId?: string;
};

export function hasPrintedOrGrantedKeyword(
  def: LorcanaCardDefinition,
  card: LorcanaCardInstance,
  keyword: LorcanaKeyword,
): boolean {
  return def.keywords.includes(keyword) || Boolean(card.tempKeywords?.includes(keyword));
}

function controllerHasInPlay(
  state: LorcanaBoardView,
  ownerId: string,
  predicate: (def: LorcanaCardDefinition, card: LorcanaCardInstance) => boolean,
): boolean {
  const owner = state.players[ownerId];
  if (!owner) return false;
  return owner.zones.play.some((cid) => {
    const c = state.cards[cid];
    const d = c ? state.definitions[c.definitionId] : undefined;
    return Boolean(c && d && predicate(d, c));
  });
}

/** Judy Hopps - Lead Detective: during your turn, Detectives gain Alert + Resist +2. */
export function hasJudyLeadDetectiveBonus(
  state: LorcanaBoardView,
  card: LorcanaCardInstance,
): boolean {
  const def = state.definitions[card.definitionId];
  if (!def || def.type !== 'Character' || !def.classifications.includes('Detective')) {
    return false;
  }
  if (state.activePlayerId !== undefined && state.activePlayerId !== card.ownerId) {
    return false;
  }
  return controllerHasInPlay(
    state,
    card.ownerId,
    (d) => d.fullName === 'Judy Hopps - Lead Detective',
  );
}

export function getEffectiveResist(
  state: LorcanaBoardView,
  card: LorcanaCardInstance,
): number {
  const def = state.definitions[card.definitionId];
  if (!def) return 0;
  let resist = def.keywords.includes('resist') ? (def.keywordValues?.resist ?? 0) : 0;
  resist += card.tempResistBonus ?? 0;
  if (hasJudyLeadDetectiveBonus(state, card)) resist += 2;
  // Angel - Experiment 624: Resist +2 while you have no cards in hand.
  if (def.fullName === 'Angel - Experiment 624') {
    const owner = state.players[card.ownerId];
    const handCount =
      owner && Array.isArray(owner.zones.hand)
        ? owner.zones.hand.length
        : ((owner as { handCount?: number } | undefined)?.handCount ?? 1);
    if (handCount === 0) resist += 2;
  }
  return resist;
}

export function applyResistToCard(
  state: LorcanaBoardView,
  card: LorcanaCardInstance,
  rawDamage: number,
): number {
  if (rawDamage <= 0) return 0;
  return Math.max(0, rawDamage - getEffectiveResist(state, card));
}

/**
 * Damage a character deals in a challenge. Dale - Ready for His Shot:
 * your characters deal damage with willpower instead of strength
 * (temporary strength bonuses still add on top).
 */
export function getChallengeDamage(
  state: LorcanaBoardView,
  card: LorcanaCardInstance,
  isChallenging: boolean,
): number {
  const def = state.definitions[card.definitionId];
  if (!def) return 0;
  const daleInPlay = controllerHasInPlay(
    state,
    card.ownerId,
    (d) => d.fullName === 'Dale - Ready for His Shot',
  );
  if (daleInPlay) {
    return (def.willpower ?? 0) + (card.tempStrengthBonus ?? 0);
  }
  const challengerBonus =
    isChallenging && def.keywords.includes('challenger')
      ? (def.keywordValues?.challenger ?? 0) + (card.tempChallengerBonus ?? 0)
      : isChallenging
        ? (card.tempChallengerBonus ?? 0)
        : 0;
  return (def.strength ?? 0) + challengerBonus + (card.tempStrengthBonus ?? 0);
}

/** Lore gained when this character quests (printed + temporary + passives). */
export function getQuestLore(
  state: LorcanaBoardView,
  card: LorcanaCardInstance,
): number {
  const def = state.definitions[card.definitionId];
  if (!def) return 0;
  let lore = (def.lore ?? 0) + (card.tempLoreBonus ?? 0);
  // Max Goof - Karaoke Star: +3 lore with 5+ song cards in your discard.
  if (def.fullName === 'Max Goof - Karaoke Star') {
    const owner = state.players[card.ownerId];
    const songs = (owner?.zones.discard ?? []).filter((cid) => {
      const c = state.cards[cid];
      return c && state.definitions[c.definitionId]?.type === 'Song';
    }).length;
    if (songs >= 5) lore += 3;
  }
  // Don Karnage - Debonair Pirate: while exerted, opposing damaged
  // characters get -1 lore.
  if (card.damageMarked > 0) {
    const donExerted = Object.values(state.players).some(
      (p) =>
        p.playerId !== card.ownerId &&
        p.zones.play.some((cid) => {
          const c = state.cards[cid];
          return Boolean(
            c &&
              c.exerted &&
              state.definitions[c.definitionId]?.fullName ===
                'Don Karnage - Debonair Pirate',
          );
        }),
    );
    if (donExerted) lore -= 1;
  }
  return Math.max(0, lore);
}

/** Lore a location generates in the Set step (Paradise Falls bonus). */
export function getLocationLore(
  state: LorcanaBoardView,
  card: LorcanaCardInstance,
): number {
  const def = state.definitions[card.definitionId];
  if (!def) return 0;
  let lore = def.lore ?? 0;
  if (def.fullName === 'Paradise Falls - Exotic Destination') {
    const owner = state.players[card.ownerId];
    const hasCharacterHere = (owner?.zones.play ?? []).some((cid) => {
      const c = state.cards[cid];
      return Boolean(
        c &&
          c.locationId === card.instanceId &&
          state.definitions[c.definitionId]?.type === 'Character',
      );
    });
    if (hasCharacterHere) lore += 3;
  }
  return lore;
}

export function hasEffectiveSupport(
  state: LorcanaBoardView,
  card: LorcanaCardInstance,
): boolean {
  const def = state.definitions[card.definitionId];
  if (!def) return false;
  if (hasPrintedOrGrantedKeyword(def, card, 'support')) return true;
  // Nick Wilde - Providing Backup: Support while another Detective is in play.
  if (def.fullName === 'Nick Wilde - Providing Backup') {
    const owner = state.players[card.ownerId];
    return (owner?.zones.play ?? []).some((cid) => {
      if (cid === card.instanceId) return false;
      const c = state.cards[cid];
      const d = c ? state.definitions[c.definitionId] : undefined;
      return Boolean(d && d.type === 'Character' && d.classifications.includes('Detective'));
    });
  }
  return false;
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
  if (hasPrintedOrGrantedKeyword(def, card, 'evasive')) return true;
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

/**
 * Alert: can challenge characters with Evasive as if this character had
 * Evasive. Printed Alert, granted Alert, or Judy Hopps - Lead Detective
 * giving it to Detectives during their controller's turn.
 */
export function hasEffectiveAlert(
  state: Pick<LorcanaGameState, 'players' | 'cards' | 'definitions'> & {
    activePlayerId?: string;
  },
  card: LorcanaCardInstance,
): boolean {
  const def = state.definitions[card.definitionId];
  if (!def) return false;
  if (hasPrintedOrGrantedKeyword(def, card, 'alert')) return true;
  return hasJudyLeadDetectiveBonus(state, card);
}

/** Whether this attacker may challenge an Evasive character. */
export function canChallengeEvasive(
  state: Pick<LorcanaGameState, 'players' | 'cards' | 'definitions'> & {
    activePlayerId?: string;
  },
  attacker: LorcanaCardInstance,
): boolean {
  return hasEffectiveEvasive(state, attacker) || hasEffectiveAlert(state, attacker);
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
  state: Pick<LorcanaGameState, 'definitions'> & {
    players?: Record<string, { zones: { play: string[] } }>;
    cards?: Record<string, LorcanaCardInstance>;
  },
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
  if (card.drying) {
    // Flash - Efficient Clerk: all characters lose Rush and can't gain it.
    const flashInPlay = Object.values(state.players ?? {}).some((p) =>
      p.zones.play.some((cid) => {
        const c = state.cards?.[cid];
        return c && state.definitions[c.definitionId]?.fullName === 'Flash - Efficient Clerk';
      }),
    );
    if (flashInPlay || !hasPrintedOrGrantedKeyword(def, card, 'rush')) {
      return { ok: false, reason: `${def.fullName} ainda está com a tinta secando (drying).` };
    }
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
  const attackerHasEvasive = canChallengeEvasive(state, attackerCard);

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
    if (hasEffectiveEvasive(state, targetCard) && !canChallengeEvasive(state, attackerCard)) {
      return {
        ok: false,
        reason: `${targetDef.fullName} tem Evasive e só pode ser desafiado por outro Evasive ou Alert.`,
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
      if (hasEffectiveEvasive(state, c) && !canChallengeEvasive(state, attackerCard)) return false;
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

export function getSingTogetherValue(def: LorcanaCardDefinition): number | null {
  if (!def.keywords.includes('sing_together')) return null;
  const val = def.keywordValues?.sing_together;
  return typeof val === 'number' && Number.isFinite(val) ? val : def.cost;
}

/** Characters that may join a Sing Together (ready, not drying, yours). */
export function getEligibleSingTogetherSingers(
  state: Pick<LorcanaGameState, 'players' | 'cards' | 'definitions'>,
  playerId: string,
  songDef: LorcanaCardDefinition,
): string[] {
  if (getSingTogetherValue(songDef) === null) return [];
  const player = state.players[playerId];
  if (!player) return [];
  return player.zones.play.filter((cid) => {
    const card = state.cards[cid];
    if (!card || card.exerted || card.drying) return false;
    return state.definitions[card.definitionId]?.type === 'Character';
  });
}

export function canSingTogether(
  state: Pick<LorcanaGameState, 'players' | 'cards' | 'definitions'>,
  playerId: string,
  singerIds: string[],
  songDef: LorcanaCardDefinition,
): { ok: boolean; reason?: string } {
  const needed = getSingTogetherValue(songDef);
  if (needed === null) {
    return { ok: false, reason: `${songDef.fullName} não tem Sing Together.` };
  }
  const unique = Array.from(new Set(singerIds));
  if (unique.length === 0) {
    return { ok: false, reason: 'Escolha personagens para cantar juntos (Sing Together).' };
  }
  const eligible = new Set(getEligibleSingTogetherSingers(state, playerId, songDef));
  let total = 0;
  for (const cid of unique) {
    if (!eligible.has(cid)) {
      return {
        ok: false,
        reason: 'Todos os cantores precisam ser seus Characters prontos (sem drying).',
      };
    }
    const def = state.definitions[state.cards[cid].definitionId];
    total += def ? getSingerValue(def) : 0;
  }
  if (total < needed) {
    return {
      ok: false,
      reason: `Sing Together ${needed}: os cantores somam ${total}, falta ${needed - total}.`,
    };
  }
  return { ok: true };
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
  const baseNames = (shiftCardDef.shiftBaseNames ?? [shiftCardDef.name]).map((n) =>
    n.trim().toLowerCase(),
  );
  if (!baseNames.includes(targetDef.name.trim().toLowerCase())) {
    return {
      ok: false,
      reason: `Shift exige um Character chamado ${baseNames.join(' ou ')}.`,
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
  action?: LorcanaEffectAction,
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

  // Structured filters printed on the effect (Gaston 5+ strength,
  // The Horseman Strikes! Evasive only, Demona's Gargoyle, ...).
  if (action?.type === 'banish_character') {
    if (action.minStrength !== undefined && (def.strength ?? 0) < action.minStrength) {
      return {
        ok: false,
        reason: `${def.fullName} tem menos de ${action.minStrength} de Força.`,
      };
    }
    if (action.evasiveOnly && !hasEffectiveEvasive(state, targetCard)) {
      return { ok: false, reason: `${def.fullName} não tem Evasive.` };
    }
  }
  if (
    action?.type === 'grant_rush_evasive' &&
    action.classification &&
    !def.classifications.includes(action.classification)
  ) {
    return {
      ok: false,
      reason: `Escolha um Character ${action.classification}.`,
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
    case 'any_item':
      return def.type === 'Item'
        ? { ok: true }
        : { ok: false, reason: 'Escolha um Item em jogo.' };
  }
}

export function getLegalEffectTargets(
  state: Pick<LorcanaGameState, 'turnOrder' | 'players' | 'cards' | 'definitions'>,
  actorId: string,
  targetKind: LorcanaEffectTargetKind,
  action?: LorcanaEffectAction,
): string[] {
  if (targetKind === 'none') return [];
  const targets: string[] = [];
  for (const pid of state.turnOrder) {
    const p = state.players[pid];
    if (!p || p.eliminated) continue;
    for (const cid of p.zones.play) {
      const card = state.cards[cid];
      if (card && canTargetWithEffect(state, actorId, card, targetKind, action).ok) {
        targets.push(cid);
      }
    }
  }
  return targets;
}

/** Printed conditions on structured effects (Detectives, Mushu, Judy). */
export function lorcanaEffectConditionMet(
  state: LorcanaBoardView & { turnOrder?: string[] },
  actorId: string,
  sourceCardId: string | undefined,
  effect: LorcanaStructuredEffect,
): boolean {
  if (!effect.condition) return true;
  const actor = state.players[actorId];
  if (!actor) return false;
  switch (effect.condition) {
    case 'another_detective':
      return actor.zones.play.some((cid) => {
        if (cid === sourceCardId) return false;
        const c = state.cards[cid];
        const d = c ? state.definitions[c.definitionId] : undefined;
        return Boolean(
          d && d.type === 'Character' && d.classifications.includes('Detective'),
        );
      });
    case 'played_another_character':
      return (actor.charactersPlayedThisTurn ?? 0) >= 1;
    case 'opponent_hand_larger': {
      const myHand = Array.isArray(actor.zones.hand)
        ? actor.zones.hand.length
        : ((actor as { handCount?: number }).handCount ?? 0);
      return Object.values(state.players).some((p) => {
        if (p.playerId === actorId || p.eliminated) return false;
        const oppHand = Array.isArray(p.zones.hand)
          ? p.zones.hand.length
          : ((p as { handCount?: number }).handCount ?? 0);
        return oppHand > myHand;
      });
    }
  }
}

/** Whether a looked-at card may be kept (type/classification filters). */
export function isLookTopKeepable(
  def: LorcanaCardDefinition,
  keep: {
    keepType?: LorcanaCardType;
    keepTypes?: LorcanaCardType[];
    keepClassifications?: string[];
  },
): boolean {
  if (!keep.keepType && !keep.keepTypes && !keep.keepClassifications) return true;
  if (keep.keepType && def.type === keep.keepType) return true;
  if (keep.keepTypes?.includes(def.type)) return true;
  if (
    keep.keepClassifications?.some((c) => def.classifications.includes(c))
  ) {
    return true;
  }
  return false;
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
  if (effect.trigger !== 'activate_exert' && effect.trigger !== 'activate') {
    return { ok: false, reason: 'Esta habilidade não é ativável.' };
  }
  const def = state.definitions[card.definitionId];
  if (!def) return { ok: false, reason: 'Definição ausente.' };
  if (card.ownerId !== playerId || card.zone !== 'play') {
    return { ok: false, reason: 'A carta precisa estar em jogo sob seu controle.' };
  }
  if (effect.trigger === 'activate_exert' && card.exerted) {
    return { ok: false, reason: `${def.fullName} já está virada (exerted).` };
  }
  if (def.type === 'Character' && card.drying) {
    return { ok: false, reason: `${def.fullName} ainda está com a tinta secando (drying).` };
  }
  if (
    effect.oncePerTurn &&
    effect.id &&
    card.usedOncePerTurn?.includes(effect.id)
  ) {
    return { ok: false, reason: `${def.fullName} já usou esta habilidade neste turno.` };
  }
  if (effect.discardCost) {
    const owner = state.players[playerId];
    const handCount =
      owner && Array.isArray(owner.zones.hand)
        ? owner.zones.hand.length
        : ((owner as { handCount?: number } | undefined)?.handCount ?? 0);
    if (handCount === 0) {
      return { ok: false, reason: 'Você precisa descartar uma carta para ativar.' };
    }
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

/**
 * Effective ink cost to play a character: stored reductions (Akood et
 * Emuti, Hamm), Grandmother Willow's once-per-turn -1, Vixey's Tod
 * discount and Underdog (Angel - Siren Singer / White Rabbit) on your
 * first turn when you are not the first player.
 */
export function getLorcanaPlayCost(
  state: LorcanaBoardView & { turnNumber?: number; turnOrder?: string[] },
  playerId: string,
  def: LorcanaCardDefinition,
  baseCost: number = def.cost,
  isShift = false,
): { cost: number; usedStoredReduction: boolean; usedWillow: boolean } {
  if (def.type !== 'Character') {
    return { cost: baseCost, usedStoredReduction: false, usedWillow: false };
  }
  const player = state.players[playerId];
  let reduction = 0;
  let usedStoredReduction = false;
  let usedWillow = false;
  const stored = player?.costReductionNextCharacter ?? 0;
  if (stored > 0) {
    reduction += stored;
    usedStoredReduction = true;
  }
  if (
    player &&
    !player.willowDiscountUsedThisTurn &&
    controllerHasInPlay(
      state,
      playerId,
      (d) => d.fullName === 'Grandmother Willow - Ancient Advisor',
    )
  ) {
    reduction += 1;
    usedWillow = true;
  }
  if (!isShift) {
    if (
      def.fullName === 'Vixey - Forest Friend' &&
      controllerHasInPlay(state, playerId, (d) => d.name === 'Tod')
    ) {
      reduction += 1;
    }
    if (
      (def.fullName === 'Angel - Siren Singer' ||
        def.fullName === 'White Rabbit - Late Again') &&
      state.turnOrder &&
      state.turnOrder[0] !== playerId &&
      (state.turnNumber ?? 99) <= state.turnOrder.length
    ) {
      reduction += 1;
    }
  }
  return {
    cost: Math.max(0, baseCost - reduction),
    usedStoredReduction,
    usedWillow,
  };
}
