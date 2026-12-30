import type { LorcanaSavedDeck } from './types.ts';

export interface ParsedLorcanaDeckEntry {
  quantity: number;
  name: string;
  version?: string;
  fullName: string;
  setCode?: string;
  collectorNumber?: string;
}

export interface ParsedLorcanaDecklist {
  entries: ParsedLorcanaDeckEntry[];
  warnings: string[];
}

const SECTION_HEADERS = new Set([
  'deck',
  'main',
  'maindeck',
  'characters',
  'character',
  'actions',
  'action',
  'songs',
  'song',
  'items',
  'item',
  'locations',
  'location',
  'sideboard',
]);

function normalizeKey(fullName: string): string {
  return fullName
    .trim()
    .toLowerCase()
    .replace(/\s+[–—-]\s+/g, ' - ')
    .replace(/\s+/g, ' ');
}

function stripInlineComment(line: string): string {
  const hashIdx = line.indexOf(' #');
  const slashIdx = line.indexOf(' //');
  let end = line.length;
  if (hashIdx >= 0 && hashIdx < end) end = hashIdx;
  if (slashIdx >= 0 && slashIdx < end) end = slashIdx;
  return line.slice(0, end).trim();
}

function isSectionHeader(line: string): boolean {
  const cleaned = line
    .replace(/\s*\(\d+\)\s*$/, '')
    .replace(/:+$/, '')
    .trim()
    .toLowerCase();
  return SECTION_HEADERS.has(cleaned);
}

/**
 * Parses Disney Lorcana decklists exported from Dreamborn.ink, Lorcania, or plain text.
 * Supports:
 *   4 Mickey Mouse - Brave Little Tailor
 *   4x Elsa - Spirit of Winter
 *   4 Aladdin - Heroic Outlaw (1-104)
 *   4 Aladdin - Heroic Outlaw [1-104]
 *   4 Aladdin - Heroic Outlaw (TFC) 104
 */
export function parseLorcanaDecklist(rawText: string): ParsedLorcanaDecklist {
  const lines = rawText.split(/\r?\n/);
  const warnings: string[] = [];
  const merged = new Map<string, ParsedLorcanaDeckEntry>();

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) {
      continue;
    }

    const line = stripInlineComment(trimmed);
    if (!line) continue;

    if (isSectionHeader(line)) {
      continue;
    }

    const qtyMatch = line.match(/^(\d+)\s*[xX×]?\s+(.+)$/);
    if (!qtyMatch) {
      warnings.push(`Linha ignorada (formato não reconhecido): "${line}"`);
      continue;
    }

    const quantity = Number.parseInt(qtyMatch[1], 10);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      warnings.push(`Quantidade inválida na linha: "${line}"`);
      continue;
    }

    let remainder = qtyMatch[2].trim();
    let setCode: string | undefined;
    let collectorNumber: string | undefined;

    const dashCodeMatch = remainder.match(/\s*[\(\[]([A-Za-z0-9]+)-([A-Za-z0-9]+)[\)\]]\s*$/);
    if (dashCodeMatch) {
      setCode = dashCodeMatch[1];
      collectorNumber = dashCodeMatch[2];
      remainder = remainder.slice(0, dashCodeMatch.index).trim();
    } else {
      const parenSetMatch = remainder.match(/\s*\(([A-Za-z0-9]+)\)\s+([A-Za-z0-9]+)\s*$/);
      if (parenSetMatch) {
        setCode = parenSetMatch[1];
        collectorNumber = parenSetMatch[2];
        remainder = remainder.slice(0, parenSetMatch.index).trim();
      }
    }

    const normalizedTitle = remainder.replace(/\s+[–—-]\s+/g, ' - ').replace(/\s+/g, ' ').trim();
    if (!normalizedTitle) {
      warnings.push(`Nome de carta vazio na linha: "${line}"`);
      continue;
    }

    const parts = normalizedTitle.split(' - ');
    let name: string;
    let version: string | undefined;
    let fullName: string;

    if (parts.length >= 2 && parts.slice(1).join(' - ').trim()) {
      name = parts[0].trim();
      version = parts.slice(1).join(' - ').trim();
      fullName = `${name} - ${version}`;
    } else {
      name = normalizedTitle;
      version = undefined;
      fullName = name;
    }

    const key = normalizeKey(fullName);
    const existing = merged.get(key);
    if (existing) {
      existing.quantity += quantity;
      if (!existing.setCode && setCode) existing.setCode = setCode;
      if (!existing.collectorNumber && collectorNumber) existing.collectorNumber = collectorNumber;
    } else {
      merged.set(key, {
        quantity,
        name,
        version,
        fullName,
        setCode,
        collectorNumber,
      });
    }
  }

  return {
    entries: Array.from(merged.values()),
    warnings,
  };
}

/**
 * Formats a saved Lorcana deck into plain text (`4 Nome - Versão`).
 */
export function formatLorcanaDecklistText(deck: LorcanaSavedDeck): string {
  const lines: string[] = [];
  for (const entry of deck.entries) {
    const def = deck.definitions[entry.definitionId];
    const label = def
      ? def.version
        ? `${def.name} - ${def.version}`
        : def.fullName
      : entry.definitionId;
    lines.push(`${entry.quantity} ${label}`);
  }
  return lines.join('\n');
}
