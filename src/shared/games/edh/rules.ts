import { getFormatConfig, type MagicFormatId } from './formats.ts';
import type {
  CardDefinition,
  CardInstance,
  DeckValidationIssue,
  DeckValidationResult,
  EdhGameState,
  KeywordAbility,
  ManaColor,
  PlayerState,
} from './types.ts';

export const COMMANDER_STARTING_LIFE = 40;
export const COMMANDER_LETHAL_DAMAGE = 21;
export const POISON_LETHAL_COUNTERS = 10;
export const COMMANDER_DECK_SIZE = 100;
export const COMMANDER_TAX_PER_CAST = 2;

export const BASIC_LAND_NAMES = new Set([
  'plains',
  'island',
  'swamp',
  'mountain',
  'forest',
  'wastes',
  'snow-covered plains',
  'snow-covered island',
  'snow-covered swamp',
  'snow-covered mountain',
  'snow-covered forest',
  'snow-covered wastes',
]);

export const UNLIMITED_COPIES_CARDS = new Set([
  'relentless rats',
  'shadowborn apostle',
  'persistent petitioners',
  'rat colony',
  "dragon's approach",
  'slime against humanity',
  'hare apparent',
]);

export function allowsMultipleCopies(name: string, def?: CardDefinition): boolean {
  const lower = name.trim().toLowerCase();
  if (def?.isBasicLand) return true;
  if (BASIC_LAND_NAMES.has(lower)) return true;
  if (UNLIMITED_COPIES_CARDS.has(lower)) return true;
  return false;
}

export function isSubsetColorIdentity(cardColors: ManaColor[], commanderColors: ManaColor[]): boolean {
  const allowed = new Set<ManaColor>(commanderColors);
  return cardColors.every((color) => allowed.has(color));
}

export function combineColorIdentities(commanders: CardDefinition[]): ManaColor[] {
  const set = new Set<ManaColor>();
  for (const cmd of commanders) {
    for (const color of cmd.colorIdentity) {
      set.add(color);
    }
  }
  const order: ManaColor[] = ['W', 'U', 'B', 'R', 'G'];
  return order.filter((c) => set.has(c));
}

export function validateDeck(
  commanderInput: CardDefinition | CardDefinition[] | null,
  mainEntries: Array<{ definition: CardDefinition; quantity: number }>,
  formatId: MagicFormatId = 'commander',
  sideboardEntries: Array<{ definition: CardDefinition; quantity: number }> = [],
): DeckValidationResult {
  const format = getFormatConfig(formatId);
  const issues: DeckValidationIssue[] = [];
  const commanders: CardDefinition[] = !commanderInput
    ? []
    : Array.isArray(commanderInput)
      ? commanderInput.filter(Boolean).slice(0, 2)
      : [commanderInput];

  if (format.usesCommander) {
    if (commanders.length === 0) {
      issues.push({
        level: 'error',
        code: 'missing_commander',
        message: 'Selecione um comandante para validar o deck.',
      });
    } else {
      for (const cmd of commanders) {
        if (!cmd.canBeCommander) {
          issues.push({
            level: 'error',
            code: 'invalid_commander',
            message: `"${cmd.name}" não é uma criatura lendária nem possui regra para ser comandante.`,
            cardName: cmd.name,
          });
        }
      }
    }
  }

  const commanderIdentity: ManaColor[] = format.usesCommander || format.allowOptionalCommander
    ? combineColorIdentities(commanders)
    : [];
  const counts = new Map<string, { name: string; count: number; def: CardDefinition }>();
  let mainCount = 0;
  let sideboardCount = 0;

  if (format.usesCommander || format.allowOptionalCommander) {
    for (const cmd of commanders) {
      const key = cmd.name.toLowerCase();
      const prev = counts.get(key);
      counts.set(key, {
        name: cmd.name,
        count: (prev?.count ?? 0) + 1,
        def: cmd,
      });
    }
  }

  const allCheckedDefs = new Map<string, CardDefinition>();
  for (const cmd of commanders) {
    if (format.usesCommander) allCheckedDefs.set(cmd.name.toLowerCase(), cmd);
  }

  for (const entry of mainEntries) {
    mainCount += entry.quantity;
    const key = entry.definition.name.toLowerCase();
    const prev = counts.get(key);
    counts.set(key, {
      name: entry.definition.name,
      count: (prev?.count ?? 0) + entry.quantity,
      def: entry.definition,
    });
    allCheckedDefs.set(key, entry.definition);

    if (
      format.checkColorIdentity &&
      commanders.length > 0 &&
      !isSubsetColorIdentity(entry.definition.colorIdentity, commanderIdentity)
    ) {
      issues.push({
        level: 'error',
        code: 'color_identity',
        message: `"${entry.definition.name}" (${entry.definition.colorIdentity.join('')}) está fora da identidade de cor do(s) comandante(s) (${commanderIdentity.join('') || 'C'}).`,
        cardName: entry.definition.name,
      });
    }
  }

  for (const entry of sideboardEntries) {
    sideboardCount += entry.quantity;
    const key = entry.definition.name.toLowerCase();
    const prev = counts.get(key);
    counts.set(key, {
      name: entry.definition.name,
      count: (prev?.count ?? 0) + entry.quantity,
      def: entry.definition,
    });
    allCheckedDefs.set(key, entry.definition);
  }

  const legalityKey = format.scryfallLegalityKey;
  if (legalityKey) {
    let missingLegalityCount = 0;
    for (const def of allCheckedDefs.values()) {
      const status = def.legalities?.[legalityKey];
      if (!status) {
        if (!def.isBasicLand) missingLegalityCount += 1;
        continue;
      }
      if (status === 'banned') {
        issues.push({
          level: 'error',
          code: 'legality_banned',
          message: `"${def.name}" está banida em ${format.label}.`,
          cardName: def.name,
        });
      } else if (status === 'not_legal') {
        issues.push({
          level: 'error',
          code: 'legality_not_legal',
          message: `"${def.name}" não é legal em ${format.label}.`,
          cardName: def.name,
        });
      } else if (status === 'restricted' && format.respectRestricted) {
        const totalCopies = counts.get(def.name.toLowerCase())?.count ?? 0;
        if (totalCopies > 1) {
          issues.push({
            level: 'error',
            code: 'legality_restricted',
            message: `"${def.name}" é restrita em ${format.label} (máximo 1 cópia). Atual: ${totalCopies}.`,
            cardName: def.name,
          });
        }
      }
    }
    if (missingLegalityCount > 0) {
      issues.push({
        level: 'warning',
        code: 'legality_unknown',
        message: `Legalidade não verificada para ${missingLegalityCount} carta(s) (cache antigo ou sem dados da Scryfall).`,
      });
    }
  }

  if (format.maxCopies !== null) {
    for (const item of counts.values()) {
      if (item.count > format.maxCopies && !allowsMultipleCopies(item.name, item.def)) {
        const msg = format.singleton
          ? `Singleton violado: "${item.name}" aparece ${item.count} vezes (máximo 1 em ${format.label}).`
          : `Limite de cópias violado: "${item.name}" aparece ${item.count} vezes (máximo ${format.maxCopies} em ${format.label}).`;
        issues.push({
          level: 'error',
          code: 'duplicate_card',
          message: msg,
          cardName: item.name,
        });
      }
    }
  }

  const commanderCountForSize = format.usesCommander ? commanders.length : 0;
  const totalCards = commanderCountForSize + mainCount;
  if (typeof format.exactDeckSize === 'number') {
    if (totalCards !== format.exactDeckSize) {
      const expectedLabel = format.usesCommander
        ? commanders.length === 2
          ? '2 comandantes + 98 no grimório'
          : '1 comandante + 99 no grimório'
        : `${format.exactDeckSize} cartas exatas`;
      issues.push({
        level: 'error',
        code: 'deck_size',
        message: `O deck deve ter exatamente ${format.exactDeckSize} cartas (${expectedLabel}). Atual: ${totalCards}.`,
      });
    }
  } else if (totalCards < format.minDeckSize) {
    issues.push({
      level: 'error',
      code: 'deck_size',
      message: `O deck deve ter no mínimo ${format.minDeckSize} cartas em ${format.label}. Atual: ${totalCards}.`,
    });
  }

  if (format.maxSideboardSize > 0 && sideboardCount > format.maxSideboardSize) {
    issues.push({
      level: 'error',
      code: 'sideboard_size',
      message: `O sideboard deve ter no máximo ${format.maxSideboardSize} cartas em ${format.label}. Atual: ${sideboardCount}.`,
    });
  }

  return {
    valid: issues.every((i) => i.level !== 'error'),
    formatId: format.id,
    totalCards,
    sideboardCards: sideboardCount,
    commanderName:
      format.usesCommander && commanders.length > 0
        ? commanders.map((c) => c.name).join(' // ')
        : null,
    commanderNames: format.usesCommander ? commanders.map((c) => c.name) : [],
    colorIdentity: commanderIdentity,
    issues,
  };
}

export function validateCommanderDeck(
  commanderInput: CardDefinition | CardDefinition[] | null,
  mainEntries: Array<{ definition: CardDefinition; quantity: number }>,
): DeckValidationResult {
  return validateDeck(commanderInput, mainEntries, 'commander');
}

export interface ParsedManaCost {
  generic: number;
  W: number;
  U: number;
  B: number;
  R: number;
  G: number;
  total: number;
}

export function parseManaCost(manaCost: string): ParsedManaCost {
  const result: ParsedManaCost = { generic: 0, W: 0, U: 0, B: 0, R: 0, G: 0, total: 0 };
  if (!manaCost) return result;
  const regex = /\{([^}]+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(manaCost)) !== null) {
    const sym = match[1].toUpperCase();
    if (/^\d+$/.test(sym)) {
      const n = Number.parseInt(sym, 10);
      result.generic += n;
      result.total += n;
    } else if (sym === 'W' || sym === 'U' || sym === 'B' || sym === 'R' || sym === 'G') {
      result[sym] += 1;
      result.total += 1;
    } else if (sym.includes('/')) {
      result.generic += 1;
      result.total += 1;
    } else if (sym === 'C') {
      result.generic += 1;
      result.total += 1;
    }
  }
  return result;
}

export function getCommanderTaxExtraCost(player: PlayerState, commanderInstanceId: string): number {
  const casts = player.commanderTax[commanderInstanceId] ?? 0;
  return casts * COMMANDER_TAX_PER_CAST;
}

export function isArtifactOrEnchantment(def: CardDefinition): boolean {
  if (def.isLand) return false;
  const lower = def.typeLine.toLowerCase();
  return lower.includes('artifact') || lower.includes('enchantment');
}

export function getEffectiveCardStats(
  card: CardInstance,
  def: CardDefinition,
  state: Pick<EdhGameState, 'cards' | 'definitions'>,
): { power: number; toughness: number; keywords: Set<KeywordAbility> } {
  const face = def.faces[card.activeFace] ?? def.faces[0];
  const basePower = Number.parseInt(face?.power ?? def.power ?? '0', 10);
  const baseToughness = Number.parseInt(face?.toughness ?? def.toughness ?? '0', 10);

  let power = (Number.isFinite(basePower) ? basePower : 0) + card.tempPowerMod;
  let toughness = (Number.isFinite(baseToughness) ? baseToughness : 0) + card.tempToughnessMod;
  const keywords = new Set<KeywordAbility>([...def.keywords, ...(card.tempKeywords ?? [])]);

  const plusCounters = card.counters['+1/+1'] ?? 0;
  const minusCounters = card.counters['-1/-1'] ?? 0;
  power += plusCounters - minusCounters;
  toughness += plusCounters - minusCounters;

  // Apply structured buffs from attached Auras/Equipment
  for (const other of Object.values(state.cards)) {
    if (other.zone !== 'battlefield' || other.attachedToId !== card.instanceId) continue;
    const otherDef = state.definitions[other.definitionId];
    if (!otherDef) continue;
    if (otherDef.attachmentBonus) {
      power += otherDef.attachmentBonus.power ?? 0;
      toughness += otherDef.attachmentBonus.toughness ?? 0;
      for (const kw of otherDef.attachmentBonus.keywords ?? []) {
        keywords.add(kw);
      }
    }
    if (!otherDef.effects) continue;
    for (const eff of otherDef.effects) {
      if (eff.type === 'buff_until_eot' && eff.target === 'own_creature') {
        power += eff.power;
        toughness += eff.toughness;
        for (const kw of eff.grantKeywords ?? []) {
          keywords.add(kw);
        }
      }
    }
  }

  return { power, toughness, keywords };
}

export function checkPlayerEliminations(
  state: EdhGameState,
  onLog?: (text: string, kind: 'commander' | 'combat' | 'system') => void,
): void {
  for (const player of Object.values(state.players)) {
    if (player.eliminated) continue;

    if (player.life <= 0) {
      player.eliminated = true;
      player.eliminationReason = 'Vida chegou a 0';
      onLog?.(`${player.name} foi eliminado(a) (vida <= 0).`, 'system');
      continue;
    }

    if ((player.poisonCounters ?? 0) >= POISON_LETHAL_COUNTERS) {
      player.eliminated = true;
      player.eliminationReason = `Atingiu ${player.poisonCounters} marcadores de veneno`;
      onLog?.(
        `${player.name} foi eliminado(a) por veneno (${player.poisonCounters}/${POISON_LETHAL_COUNTERS}).`,
        'combat',
      );
      continue;
    }

    for (const [cmdId, dmg] of Object.entries(player.commanderDamageReceived)) {
      if (dmg >= COMMANDER_LETHAL_DAMAGE) {
        const cmdCard = state.cards[cmdId];
        const cmdName = cmdCard ? (state.definitions[cmdCard.definitionId]?.name ?? 'Comandante') : 'Comandante';
        player.eliminated = true;
        player.eliminationReason = `Recebeu ${dmg} de dano de comandante (${cmdName})`;
        onLog?.(
          `${player.name} foi eliminado(a) por dano de comandante (${dmg} de ${cmdName}).`,
          'commander',
        );
        break;
      }
    }
  }

  // Never auto-finish Goldfish solo testing mode
  if (state.mode === 'goldfish') {
    state.winnerId = null;
    return;
  }

  const alive = state.turnOrder.filter((pid) => state.players[pid] && !state.players[pid].eliminated);
  if (alive.length === 1 && state.turnOrder.length > 1) {
    state.winnerId = alive[0];
    onLog?.(`${state.players[alive[0]].name} venceu a partida!`, 'system');
  }
}

export function getLivingOpponents(state: EdhGameState, playerId: string): PlayerState[] {
  return state.turnOrder
    .filter((pid) => pid !== playerId)
    .map((pid) => state.players[pid])
    .filter((p): p is PlayerState => Boolean(p) && !p.eliminated);
}

export function isCommanderDamageLethal(damage: number): boolean {
  return damage >= COMMANDER_LETHAL_DAMAGE;
}
