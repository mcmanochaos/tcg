import type {
  GundamCardDefinition,
  GundamColor,
  GundamDeckEntry,
  GundamDeckValidationIssue,
  GundamDeckValidationResult,
  GundamSavedDeck,
} from './types.ts';
import { GUNDAM_COLOR_LABELS } from './types.ts';

/**
 * Banlist vigente de 25/09/2026 (verificada na pesquisa de dez/2026):
 * Anksha banida, Corsica Base restrita a 2 cópias e a regra da
 * "vanilla Lv.2" (só um tipo de Unit Lv.2 sem efeito por deck).
 * Os pares banidos da lista não são impostos aqui porque os pares exatos
 * não foram confirmados na pesquisa — documentado como pendência.
 */
export const GUNDAM_BANNED_CODES: Record<string, string> = {
  'GD01-020': 'Anksha',
};
export const GUNDAM_RESTRICTED_CODES: Record<string, { name: string; max: number }> = {
  'ST02-016': { name: 'Corsica Base', max: 2 },
};

export function validateGundamDeck(
  entries: GundamDeckEntry[],
  definitions: Record<string, GundamCardDefinition>,
): GundamDeckValidationResult {
  const issues: GundamDeckValidationIssue[] = [];
  let total = 0;
  const colors = new Set<GundamColor>();
  const vanillaLv2 = new Set<string>();

  for (const entry of entries) {
    if (!Number.isInteger(entry.quantity) || entry.quantity <= 0) {
      issues.push({
        level: 'error', code: 'invalid_quantity', cardCode: entry.code,
        message: `Quantidade inválida para ${entry.code}.`,
      });
      continue;
    }
    total += entry.quantity;
    if (entry.quantity > 4) {
      issues.push({
        level: 'error', code: 'too_many_copies', cardCode: entry.code,
        message: `${entry.code} tem ${entry.quantity} cópias (máximo 4 por número de carta).`,
      });
    }
    const def = definitions[entry.code];
    if (!def) {
      issues.push({
        level: 'error', code: 'missing_definition', cardCode: entry.code,
        message: `Carta ${entry.code} sem dados — importe de novo para buscar na base.`,
      });
      continue;
    }
    if (def.isFallback) {
      issues.push({
        level: 'error', code: 'unknown_card', cardCode: entry.code,
        message: `Carta ${entry.code} não foi encontrada na base de dados (modo offline).`,
      });
      continue;
    }
    if (def.color) colors.add(def.color);
    if (GUNDAM_BANNED_CODES[entry.code]) {
      issues.push({
        level: 'error', code: 'banned_card', cardCode: entry.code,
        message: `${def.name} (${entry.code}) está banida.`,
      });
    }
    const restricted = GUNDAM_RESTRICTED_CODES[entry.code];
    if (restricted && entry.quantity > restricted.max) {
      issues.push({
        level: 'error', code: 'restricted_card', cardCode: entry.code,
        message: `${restricted.name} é restrita a ${restricted.max} cópias.`,
      });
    }
    if (def.type === 'unit' && def.level === 2 && !def.effectText.trim()) {
      vanillaLv2.add(entry.code);
    }
    if (def.type === 'resource' || def.type === 'ex_resource' || def.type === 'ex_base' || def.type === 'unit_token') {
      issues.push({
        level: 'error', code: 'unknown_card', cardCode: entry.code,
        message: `${def.name} (${entry.code}) não entra no deck principal.`,
      });
    }
  }

  if (total !== 50) {
    issues.push({
      level: 'error', code: 'deck_size',
      message: `O deck precisa de exatamente 50 cartas (tem ${total}).`,
    });
  }
  if (colors.size > 2) {
    issues.push({
      level: 'error', code: 'too_many_colors',
      message: `O deck usa ${colors.size} cores (${[...colors].map((c) => GUNDAM_COLOR_LABELS[c]).join(', ')}); o máximo é 2.`,
    });
  }
  if (vanillaLv2.size > 1) {
    issues.push({
      level: 'error', code: 'vanilla_lv2',
      message: `Regra vanilla Lv.2: só um tipo de Unit Lv.2 sem efeito por deck (encontrados: ${[...vanillaLv2].join(', ')}).`,
    });
  }

  return {
    valid: !issues.some((i) => i.level === 'error'),
    totalCards: total,
    colors: [...colors],
    issues,
  };
}

export function validateGundamSavedDeck(deck: GundamSavedDeck): GundamDeckValidationResult {
  return validateGundamDeck(deck.entries, deck.definitions);
}

export function assertValidGundamDeck(deck: GundamSavedDeck): void {
  const result = validateGundamSavedDeck(deck);
  if (!result.valid) {
    const reasons = result.issues.filter((i) => i.level === 'error').map((i) => i.message);
    throw new Error(`Deck Gundam inválido: ${reasons.join(' ')}`);
  }
}
