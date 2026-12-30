import { isValidOpCardCode, normalizeOpCardCode } from './cardCatalog.ts';
import type { OpCardDefinition, OpDeckEntry, OpSavedDeck } from './types.ts';

export interface ParsedOpDeckEntry {
  code: string;
  quantity: number;
  nameHint?: string;
  rawLine: string;
}

export interface ParsedOpDecklist {
  leaderCode: string | null;
  entries: ParsedOpDeckEntry[];
  warnings: string[];
}

type OpSection = 'leader' | 'deck' | 'ignore';

const SECTION_MAP: Record<string, OpSection> = {
  leader: 'leader',
  líder: 'leader',
  lider: 'leader',
  deck: 'deck',
  main: 'deck',
  mainboard: 'deck',
  characters: 'deck',
  character: 'deck',
  events: 'deck',
  event: 'deck',
  stages: 'deck',
  stage: 'deck',
  don: 'ignore',
  'don!!': 'ignore',
  'don deck': 'ignore',
  sideboard: 'ignore',
};

const CODE_PATTERN = /([A-Za-z]{1,4}\d{0,2}-\d{2,3}[A-Za-z]?)/;

/**
 * Parses OPTCGSim (`1xST01-001`, `4xOP01-016`) and Limitless TCG (`4 OP01-016 Nami`)
 * decklists, ignoring comments (`#`, `//`) and blank lines.
 */
export function parseOpDecklist(
  rawText: string,
  catalog?: Record<string, OpCardDefinition>,
): ParsedOpDecklist {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const warnings: string[] = [];
  let explicitLeaderCode: string | null = null;
  const rawItems: Array<ParsedOpDeckEntry & { section: OpSection }> = [];

  let currentSection: OpSection = 'deck';

  for (const originalLine of lines) {
    const line = originalLine.trim();
    if (!line) continue;
    if (line.startsWith('#') || line.startsWith('//')) continue;

    const normalizedHeader = line
      .replace(/:\s*$/, '')
      .replace(/\s*\(\d+\)\s*$/, '')
      .trim()
      .toLowerCase();

    if (Object.prototype.hasOwnProperty.call(SECTION_MAP, normalizedHeader)) {
      currentSection = SECTION_MAP[normalizedHeader];
      continue;
    }

    if (currentSection === 'ignore') continue;

    // Match quantity + code formats:
    // - "4xOP01-016"
    // - "4x OP01-016 Nami"
    // - "4 OP01-016 Nami"
    // - "4 Nami OP01-016"
    // - "1xST01-001"
    const qtyCodeCompact = line.match(/^(\d+)\s*[xX]?\s*([A-Za-z]{1,4}\d{0,2}-\d{2,3}[A-Za-z]?)(?:\s+(.+))?$/);
    let quantity = 0;
    let code = '';
    let nameHint: string | undefined;

    if (qtyCodeCompact) {
      quantity = Number.parseInt(qtyCodeCompact[1], 10);
      code = normalizeOpCardCode(qtyCodeCompact[2]);
      nameHint = qtyCodeCompact[3]?.trim() || undefined;
    } else {
      const qtyFirst = line.match(/^(\d+)\s*[xX]?\s+(.+)$/);
      if (qtyFirst) {
        const rest = qtyFirst[2].trim();
        const codeMatch = rest.match(CODE_PATTERN);
        if (codeMatch) {
          quantity = Number.parseInt(qtyFirst[1], 10);
          code = normalizeOpCardCode(codeMatch[1]);
          const strippedName = rest.replace(codeMatch[0], '').replace(/[()[\]]/g, '').trim();
          nameHint = strippedName || undefined;
        }
      }
    }

    if (!code || !isValidOpCardCode(code) || !Number.isFinite(quantity) || quantity <= 0) {
      warnings.push(`Linha ignorada (formato não reconhecido): "${line}"`);
      continue;
    }

    // Strip trailing set annotations or copy markers from nameHint
    if (nameHint) {
      nameHint = nameHint.replace(/\s+/g, ' ').trim();
    }

    if (currentSection === 'leader') {
      if (!explicitLeaderCode) explicitLeaderCode = code;
      continue;
    }

    rawItems.push({ code, quantity, nameHint, rawLine: line, section: currentSection });
  }

  // Resolve leaderCode:
  // 1. Explicit `Leader` section header
  // 2. First entry whose definition in catalog has `category === 'leader'`
  // 3. First entry with quantity === 1
  let leaderCode = explicitLeaderCode;
  if (!leaderCode && catalog) {
    const byCategory = rawItems.find((it) => catalog[it.code]?.category === 'leader');
    if (byCategory) leaderCode = byCategory.code;
  }
  if (!leaderCode) {
    const firstSingle = rawItems.find((it) => it.quantity === 1);
    if (firstSingle) leaderCode = firstSingle.code;
  }

  // Merge duplicate codes in main deck entries and remove 1 copy of the chosen Leader
  const merged = new Map<string, ParsedOpDeckEntry>();
  let removedLeaderCopy = false;

  for (const item of rawItems) {
    let qty = item.quantity;
    if (leaderCode && item.code === leaderCode && !removedLeaderCopy) {
      qty -= 1;
      removedLeaderCopy = true;
    }
    if (qty <= 0) continue;

    const existing = merged.get(item.code);
    if (existing) {
      existing.quantity += qty;
      if (!existing.nameHint && item.nameHint) existing.nameHint = item.nameHint;
    } else {
      merged.set(item.code, {
        code: item.code,
        quantity: qty,
        nameHint: item.nameHint,
        rawLine: item.rawLine,
      });
    }
  }

  if (!leaderCode) {
    warnings.push('Nenhum Líder identificado automaticamente. Selecione o Líder antes de salvar.');
  }

  return {
    leaderCode,
    entries: Array.from(merged.values()),
    warnings,
  };
}

/**
 * Exports a One Piece deck in OPTCGSim format (`1xST01-001` / `4xOP01-016`).
 */
export function formatOpDecklistText(deck: OpSavedDeck): string {
  const lines: string[] = [];
  if (deck.leaderCode) {
    lines.push(`1x${normalizeOpCardCode(deck.leaderCode)}`);
  }
  for (const entry of deck.entries) {
    lines.push(`${entry.quantity}x${normalizeOpCardCode(entry.code)}`);
  }
  return lines.join('\n');
}

export function normalizeOpDeckEntries(entries: OpDeckEntry[]): OpDeckEntry[] {
  const map = new Map<string, number>();
  for (const e of entries) {
    const code = normalizeOpCardCode(e.code);
    if (!code || e.quantity <= 0) continue;
    map.set(code, (map.get(code) ?? 0) + Math.floor(e.quantity));
  }
  return Array.from(map.entries()).map(([code, quantity]) => ({ code, quantity }));
}
