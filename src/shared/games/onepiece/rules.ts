import type {
  OpCardDefinition,
  OpCardInstance,
  OpColor,
  OpDeckValidationIssue,
  OpDeckValidationResult,
  OpGameState,
  OpPendingBattle,
  OpSavedDeck,
  SanitizedOpState,
} from './types.ts';

export const OP_DECK_SIZE = 50;
export const OP_MAX_COPIES_PER_CODE = 4;
export const OP_MAX_CHARACTERS = 5;
export const OP_MAX_DON = 10;
export const OP_STARTING_HAND = 5;
export const OP_DON_POWER_BONUS = 1000;

export function isOpColorSubset(cardColors: OpColor[], leaderColors: OpColor[]): boolean {
  const allowed = new Set<OpColor>(leaderColors);
  return cardColors.every((color) => allowed.has(color));
}

/** Definição em modo texto/offline (código não encontrado na API) — inclusive decks salvos antigos sem a flag. */
export function isOpFallbackDefinition(def: OpCardDefinition): boolean {
  return Boolean(
    def.isFallback
      || (def.traits.includes('Offline')
        && def.effectText.startsWith('Carta em modo texto')),
  );
}

export function validateOpDeck(
  leader: OpCardDefinition | null,
  entries: Array<{
    definition: OpCardDefinition | null | undefined;
    quantity: number;
    code?: string;
  }>,
): OpDeckValidationResult {
  const issues: OpDeckValidationIssue[] = [];

  if (!leader) {
    issues.push({
      level: 'error',
      code: 'missing_leader',
      message: 'Selecione um Líder para validar o deck de One Piece.',
    });
  } else if (isOpFallbackDefinition(leader)) {
    issues.push({
      level: 'error',
      code: 'unknown_card',
      message: `Líder "${leader.name}" (${leader.code}) não foi encontrado na base de cartas (modo texto/offline). Reimporte com conexão para validar.`,
      cardCode: leader.code,
    });
  } else if (leader.category !== 'leader') {
    issues.push({
      level: 'error',
      code: 'invalid_leader',
      message: `"${leader.name}" (${leader.code}) não é uma carta de Líder.`,
      cardCode: leader.code,
    });
  }

  const leaderColors: OpColor[] = leader ? [...leader.colors] : [];
  const counts = new Map<string, { name: string; count: number; def: OpCardDefinition }>();
  let totalCards = 0;

  for (const entry of entries) {
    if (!entry.definition) {
      issues.push({
        level: 'error',
        code: 'missing_definition',
        message: entry.code
          ? `Carta ${entry.code} sem definição no deck (código desconhecido).`
          : 'Há carta sem definição no deck.',
        cardCode: entry.code,
      });
      continue;
    }
    const def = entry.definition;
    if (!Number.isFinite(entry.quantity) || entry.quantity <= 0 || !Number.isInteger(entry.quantity)) {
      issues.push({
        level: 'error',
        code: 'invalid_quantity',
        message: `"${def.name}" (${def.code}) tem quantidade inválida (${entry.quantity}).`,
        cardCode: def.code,
      });
      continue;
    }
    if (isOpFallbackDefinition(def)) {
      issues.push({
        level: 'error',
        code: 'unknown_card',
        message: `"${def.name}" (${def.code}) não foi encontrada na base de cartas (modo texto/offline). Reimporte com conexão para validar.`,
        cardCode: def.code,
      });
    }
    const qty = entry.quantity;
    totalCards += qty;

    if (def.category === 'leader') {
      issues.push({
        level: 'error',
        code: 'leader_in_deck',
        message: `Carta de Líder "${def.name}" (${def.code}) não pode estar no deck principal.`,
        cardCode: def.code,
      });
    }

    const prev = counts.get(def.code);
    counts.set(def.code, {
      name: def.name,
      count: (prev?.count ?? 0) + qty,
      def,
    });

    if (leader && !isOpColorSubset(def.colors, leaderColors)) {
      issues.push({
        level: 'error',
        code: 'color_identity',
        message: `"${def.name}" (${def.colors.join('/')}) está fora da cor do Líder (${leaderColors.join('/')}).`,
        cardCode: def.code,
      });
    }
  }

  for (const [code, item] of counts.entries()) {
    if (item.count > OP_MAX_COPIES_PER_CODE) {
      issues.push({
        level: 'error',
        code: 'too_many_copies',
        message: `"${item.name}" (${code}) possui ${item.count} cópias (máximo ${OP_MAX_COPIES_PER_CODE}).`,
        cardCode: code,
      });
    }
  }

  if (totalCards !== OP_DECK_SIZE) {
    issues.push({
      level: 'error',
      code: 'deck_size',
      message: `O deck principal deve ter exatamente ${OP_DECK_SIZE} cartas (atual: ${totalCards}).`,
    });
  }

  return {
    valid: issues.every((i) => i.level !== 'error'),
    totalCards,
    leaderName: leader?.name ?? null,
    colors: leaderColors,
    issues,
  };
}

/** Valida um deck salvo inteiro (Líder + entries + definições), sem ignorar carta desconhecida. */
export function validateOpSavedDeck(deck: OpSavedDeck): OpDeckValidationResult {
  const leader = deck.leaderCode ? deck.definitions[deck.leaderCode] ?? null : null;
  const result = validateOpDeck(
    leader,
    deck.entries.map((e) => ({
      definition: deck.definitions[e.code] ?? null,
      quantity: e.quantity,
      code: e.code,
    })),
  );
  if (deck.leaderCode && !leader) {
    result.issues.unshift({
      level: 'error',
      code: 'missing_definition',
      message: `Líder ${deck.leaderCode} sem definição no deck (código desconhecido).`,
      cardCode: deck.leaderCode,
    });
    result.valid = false;
  }
  return result;
}

export function getEffectivePower(
  state: Pick<OpGameState | SanitizedOpState, 'activePlayerId'>,
  card: OpCardInstance,
  def: OpCardDefinition,
): number {
  const donBonus =
    state.activePlayerId === card.ownerId ? card.attachedDon * OP_DON_POWER_BONUS : 0;
  return Math.max(0, def.power + donBonus + card.tempPowerMod + card.battlePowerMod);
}

export function canCardAttack(
  state: OpGameState | SanitizedOpState,
  playerId: string,
  card: OpCardInstance,
): { ok: boolean; reason?: string } {
  const def = state.definitions[card.code];
  if (!def) return { ok: false, reason: 'Definição da carta ausente.' };
  if (state.winnerId) return { ok: false, reason: 'A partida já terminou.' };
  if (state.pendingBattle) return { ok: false, reason: 'Resolva a batalha atual primeiro.' };
  if (state.activePlayerId !== playerId && state.mode !== 'goldfish') {
    return { ok: false, reason: 'Não é o seu turno.' };
  }
  if (state.phase !== 'main') {
    return { ok: false, reason: 'Ataques só podem ser declarados na fase Main.' };
  }
  if (state.turnNumber === 1) {
    return { ok: false, reason: 'Regra de Turno 1: o primeiro jogador não pode atacar.' };
  }
  if (card.ownerId !== playerId) {
    return { ok: false, reason: 'Esta carta não pertence a você.' };
  }
  if (card.zone !== 'leader' && card.zone !== 'characters') {
    return { ok: false, reason: 'Apenas Líder ou Characters em jogo podem atacar.' };
  }
  if (card.rested) {
    return { ok: false, reason: `${def.name} já está virado (rested).` };
  }
  if (
    card.zone === 'characters' &&
    card.playedOnTurn >= state.turnNumber &&
    !def.keywords.includes('rush')
  ) {
    return { ok: false, reason: `${def.name} acabou de entrar em jogo (precisa de Rush).` };
  }
  return { ok: true };
}

export function getLegalAttackTargets(
  state: OpGameState | SanitizedOpState,
  attackerPlayerId: string,
): OpCardInstance[] {
  const oppId = state.turnOrder.find((pid) => pid !== attackerPlayerId);
  if (!oppId) return [];
  const opp = state.players[oppId];
  if (!opp || opp.eliminated) return [];

  const targets: OpCardInstance[] = [];
  for (const cid of opp.zones.leader) {
    const c = state.cards[cid];
    if (c) targets.push(c);
  }
  for (const cid of opp.zones.characters) {
    const c = state.cards[cid];
    if (c && c.rested) targets.push(c);
  }
  return targets;
}

export function getLegalBlockers(
  state: OpGameState | SanitizedOpState,
  defenderPlayerId: string,
  battle: OpPendingBattle,
): OpCardInstance[] {
  const defender = state.players[defenderPlayerId];
  if (!defender) return [];
  if ((state.blockerLockedPlayerIds ?? []).includes(defenderPlayerId)) {
    const eligible = state.blockerLockAttackerIds ?? [];
    if (eligible.length === 0 || eligible.includes(battle.attackerInstanceId)) return [];
  }
  const blockers: OpCardInstance[] = [];
  for (const cid of defender.zones.characters) {
    if (cid === battle.targetInstanceId) continue;
    const card = state.cards[cid];
    const def = card ? state.definitions[card.code] : undefined;
    if (!card || !def) continue;
    if (!card.rested && def.keywords.includes('blocker')) {
      blockers.push(card);
    }
  }
  return blockers;
}

export function getTotalAttachedDon(
  state: Pick<OpGameState | SanitizedOpState, 'players' | 'cards'>,
  playerId: string,
): number {
  const player = state.players[playerId];
  if (!player) return 0;
  let total = 0;
  for (const id of [...player.zones.leader, ...player.zones.characters]) {
    total += state.cards[id]?.attachedDon ?? 0;
  }
  return total;
}

export function getOpponentId(state: Pick<OpGameState | SanitizedOpState, 'turnOrder'>, playerId: string): string | null {
  return state.turnOrder.find((pid) => pid !== playerId) ?? null;
}
