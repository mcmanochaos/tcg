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

/**
 * Banlist vigente do Standard (efetiva 27/11/2026, inglês/LATAM).
 * Fonte: pesquisa de meta de 30/12/2026 (shonentcg/ripschart/optcg.one).
 */
export const OP_BANNED_CARDS: Record<string, string> = {
  'OP06-116': 'Reject',
  'ST10-001': 'Trafalgar Law (Líder)',
  'OP06-086': 'Gecko Moria',
  'OP03-040': 'Nami (Líder)',
  'OP06-047': 'Charlotte Pudding',
  'OP14-020': 'Dracule Mihawk (Líder)',
};

/** Pares banidos: as duas cartas não podem estar no mesmo deck. */
export const OP_BANNED_PAIRS: Array<[string, string]> = [
  ['OP07-115', 'EB04-058'],
  ['OP11-040', 'OP11-067'],
  ['OP11-040', 'OP08-069'],
  ['EB05-001', 'OP13-001'],
  ['EB05-001', 'OP01-002'],
];

export function getOpDonDeckSize(leaderCode: string): number {
  // Enel OP15-058: "your DON!! deck consists of 6 cards".
  return leaderCode === 'OP15-058' ? 6 : OP_MAX_DON;
}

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
  } else if (OP_BANNED_CARDS[leader.code]) {
    issues.push({
      level: 'error',
      code: 'banned_card',
      message: `Líder "${leader.name}" (${leader.code}) está banido no Standard vigente.`,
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

    if (OP_BANNED_CARDS[def.code]) {
      issues.push({
        level: 'error',
        code: 'banned_card',
        message: `"${def.name}" (${def.code}) está banida no Standard vigente.`,
        cardCode: def.code,
      });
    }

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

  const presentCodes = new Set(counts.keys());
  if (leader) presentCodes.add(leader.code);
  for (const [a, b] of OP_BANNED_PAIRS) {
    if (presentCodes.has(a) && presentCodes.has(b)) {
      issues.push({
        level: 'error',
        code: 'banned_pair',
        message: `Par banido: ${a} e ${b} não podem estar no mesmo deck.`,
        cardCode: a,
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

interface OpPowerPlayer {
  activeDon: number;
  restedDon: number;
  leaderCode: string;
  zones: { leader: string[]; characters: string[] };
}

export interface OpPowerState {
  activePlayerId: string;
  players?: Record<string, OpPowerPlayer>;
  cards?: Record<string, OpCardInstance>;
  definitions?: Record<string, OpCardDefinition>;
  turnNumber?: number;
  turnOrder?: string[];
}

/** Total de DON!! no campo do jogador (ativos + virados + anexados). */
export function getOpDonOnField(
  state: Pick<OpPowerState, 'players' | 'cards'>,
  playerId: string,
): number {
  const player = state.players?.[playerId];
  if (!player) return 0;
  let attached = 0;
  for (const cid of [...player.zones.leader, ...player.zones.characters]) {
    attached += state.cards?.[cid]?.attachedDon ?? 0;
  }
  return player.activeDon + player.restedDon + attached;
}

function ownCharacters(
  state: OpPowerState,
  ownerId: string,
): Array<{ card: OpCardInstance; def: OpCardDefinition }> {
  const player = state.players?.[ownerId];
  if (!player || !state.cards || !state.definitions) return [];
  const out: Array<{ card: OpCardInstance; def: OpCardDefinition }> = [];
  for (const cid of player.zones.characters) {
    const card = state.cards[cid];
    const def = card ? state.definitions[card.code] : undefined;
    if (card && def) out.push({ card, def });
  }
  return out;
}

/** Cabaji/Mohji: [Blocker] e +1 custo com 2+ Characters de custo base 5+. */
export function hasConditionalBlocker(
  state: OpPowerState,
  card: OpCardInstance,
  def: OpCardDefinition,
): boolean {
  if (def.code !== 'ST25-002' && def.code !== 'ST25-005') return false;
  return ownCharacters(state, card.ownerId).filter((x) => x.def.cost >= 5).length >= 2;
}

export function getEffectiveCost(
  state: OpPowerState,
  card: OpCardInstance,
  def: OpCardDefinition,
): number {
  let cost = def.cost;
  if (hasConditionalBlocker(state, card, def)) cost += 1;
  if (
    card.costMod &&
    (card.costModExpiryTurn === undefined ||
      (state.turnNumber ?? 0) < card.costModExpiryTurn)
  ) {
    cost += card.costMod;
  }
  return Math.max(0, cost);
}

/** Custo para jogar da mão (Sanji OP07-064: -3 se DON!! 2+ atrás do oponente). */
export function getOpPlayCost(
  state: OpPowerState,
  playerId: string,
  def: OpCardDefinition,
): number {
  if (def.code === 'OP07-064' && state.players && state.turnOrder) {
    const oppId = state.turnOrder.find((pid) => pid !== playerId);
    if (
      oppId &&
      getOpDonOnField(state, oppId) - getOpDonOnField(state, playerId) >= 2
    ) {
      return Math.max(0, def.cost - 3);
    }
  }
  return def.cost;
}

/**
 * Counter ao descartar da mão, incluindo regras do Líder/carta:
 * Franky OP18-021 (Stage na mão = +3000) e Rocks OP17-118 (+2000 se só
 * houver Characters sem Counter em jogo).
 */
export function getOpHandCounterValue(
  state: OpPowerState,
  playerId: string,
  def: OpCardDefinition,
): number {
  if (def.category === 'event') return 0;
  const player = state.players?.[playerId];
  if (def.category === 'stage' && player?.leaderCode === 'OP18-021') return 3000;
  if (def.code === 'OP17-118') {
    const chars = ownCharacters(state, playerId);
    if (chars.every((x) => !x.def.counter)) return 2000;
  }
  return def.counter ?? 0;
}

/** Enel OP15-118 com 6 ou menos DON!!: não sai de campo por efeito do oponente. */
export function isProtectedFromOpponentEffects(
  state: OpPowerState,
  card: OpCardInstance,
  def: OpCardDefinition,
): boolean {
  return def.code === 'OP15-118' && getOpDonOnField(state, card.ownerId) <= 6;
}

export function getEffectivePower(
  state: OpPowerState,
  card: OpCardInstance,
  def: OpCardDefinition,
): number {
  const donBonus =
    state.activePlayerId === card.ownerId ? card.attachedDon * OP_DON_POWER_BONUS : 0;
  let power = def.power + donBonus + card.tempPowerMod + card.battlePowerMod;
  if (
    card.longPowerMod &&
    (card.longPowerModExpiryTurn === undefined ||
      (state.turnNumber ?? 0) < card.longPowerModExpiryTurn)
  ) {
    power += card.longPowerMod;
  }
  // Passivas dos decks do meta (só com estado completo disponível).
  if (state.players) {
    if (def.code === 'ST25-002' && state.activePlayerId !== card.ownerId) {
      power += 5000; // Cabaji: [Opponent's Turn] +5000
    }
    if (def.code === 'OP18-051' && card.attachedDon >= 1) {
      power += 1000; // Mr.4 & Miss.MerryChristmas: [DON!! x1] +1000
    }
    if (def.code === 'OP15-118' && getOpDonOnField(state, card.ownerId) <= 6) {
      power += 2000; // Enel: +2000 com 6 ou menos DON!!
    }
  }
  return Math.max(0, power);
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
  if (card.cannotAttackOnTurn !== undefined && card.cannotAttackOnTurn === state.turnNumber) {
    return { ok: false, reason: `${def.name} não pode atacar neste turno (efeito).` };
  }
  if (card.zone === 'characters' && card.playedOnTurn >= state.turnNumber) {
    const oppId = getOpponentId(state, playerId);
    const leaderDef = state.definitions[state.players[playerId]?.leaderCode ?? ''];
    const hasRush =
      def.keywords.includes('rush') ||
      def.keywords.includes('rush_character') ||
      (card.rushCharacterUntilTurn !== undefined &&
        card.rushCharacterUntilTurn >= state.turnNumber) ||
      // Shura OP15-067: [Rush] com 6 ou menos DON!! no campo.
      (def.code === 'OP15-067' && getOpDonOnField(state, playerId) <= 6) ||
      // Luffy EB02-061: [Rush] com Líder multicolor e oponente com 5+ DON!!.
      (def.code === 'EB02-061' &&
        (leaderDef?.colors.length ?? 0) >= 2 &&
        oppId !== null &&
        getOpDonOnField(state, oppId) >= 5);
    if (!hasRush) {
      return { ok: false, reason: `${def.name} acabou de entrar em jogo (precisa de Rush).` };
    }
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
  const attacker = state.cards[battle.attackerInstanceId];
  if (
    attacker?.unblockableUntilTurn !== undefined &&
    attacker.unblockableUntilTurn >= state.turnNumber
  ) {
    return [];
  }
  const blockers: OpCardInstance[] = [];
  for (const cid of defender.zones.characters) {
    if (cid === battle.targetInstanceId) continue;
    const card = state.cards[cid];
    const def = card ? state.definitions[card.code] : undefined;
    if (!card || !def) continue;
    if (
      !card.rested &&
      (def.keywords.includes('blocker') || hasConditionalBlocker(state, card, def))
    ) {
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
