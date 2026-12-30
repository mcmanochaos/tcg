import { normalizeGundamCode } from './cardCatalog.ts';
import type { GundamDeckEntry, GundamSavedDeck } from './types.ts';

/**
 * Parses a Gundam decklist in the common text formats:
 *   4 GD05-002 Strike Freedom Gundam
 *   GD05-002 x4
 *   4x GD05-002
 * Lines without a card code are ignored (headers, blanks).
 */
export function parseGundamDeckText(text: string): { entries: GundamDeckEntry[]; total: number } {
  const byCode = new Map<string, number>();
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const codeMatch = line.match(/\b([A-Za-z]{2}\d{2}-\d{3})\b/);
    if (!codeMatch) continue;
    const code = normalizeGundamCode(codeMatch[1]);
    const before = line.slice(0, codeMatch.index).trim();
    const after = line.slice((codeMatch.index ?? 0) + codeMatch[1].length).trim();
    let quantity = 1;
    const qtyBefore = before.match(/(\d+)\s*x?$/i);
    const qtyAfter = after.match(/^x?\s*(\d+)\b/i);
    if (qtyBefore) quantity = Number(qtyBefore[1]);
    else if (qtyAfter && !/^\d{3}\b/.test(after)) quantity = Number(qtyAfter[1]);
    if (!Number.isFinite(quantity) || quantity < 1) quantity = 1;
    byCode.set(code, (byCode.get(code) ?? 0) + quantity);
  }
  const entries = [...byCode.entries()].map(([code, quantity]) => ({ code, quantity }));
  return { entries, total: entries.reduce((sum, e) => sum + e.quantity, 0) };
}

export function exportGundamDeckText(deck: GundamSavedDeck): string {
  const lines = deck.entries.map((entry) => {
    const name = deck.definitions[entry.code]?.name ?? '';
    return `${entry.quantity} ${entry.code}${name ? ` ${name}` : ''}`;
  });
  return lines.join('\n');
}
