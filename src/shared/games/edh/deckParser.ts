import { getFormatConfig, type MagicFormatId } from './formats.ts';
import type { DeckEntry, ParsedDecklist } from './types.ts';

type SectionKind = 'commander' | 'mainboard' | 'sideboard' | 'ignore';

const SECTION_HEADER_MAP: Record<string, SectionKind> = {
  commander: 'commander',
  comandante: 'commander',
  'command zone': 'commander',
  deck: 'mainboard',
  mainboard: 'mainboard',
  main: 'mainboard',
  library: 'mainboard',
  sideboard: 'sideboard',
  maybeboard: 'ignore',
  considering: 'ignore',
  companion: 'ignore',
  tokens: 'ignore',
};

/**
 * Parses Moxfield, Archidekt, MTGA, and plain text decklists.
 */
export function parseDecklist(rawText: string, formatId?: MagicFormatId): ParsedDecklist {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const commanderEntries: DeckEntry[] = [];
  const mainboardEntries: DeckEntry[] = [];
  const sideboardEntries: DeckEntry[] = [];
  const warnings: string[] = [];

  let currentSection: SectionKind = 'mainboard';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Ignore pure comment lines (except Archidekt #!Commander tag inside a card line)
    if (line.startsWith('//') || (line.startsWith('#') && !line.includes('#!Commander'))) {
      continue;
    }

    // Check section header (e.g., "Commander", "SIDEBOARD:", "Deck (99)", "About")
    const normalizedHeader = line
      .replace(/:\s*$/, '')
      .replace(/\s*\(\d+\)\s*$/, '')
      .trim()
      .toLowerCase();

    if (normalizedHeader === 'about' || normalizedHeader === 'name') {
      continue;
    }

    if (Object.prototype.hasOwnProperty.call(SECTION_HEADER_MAP, normalizedHeader)) {
      currentSection = SECTION_HEADER_MAP[normalizedHeader];
      continue;
    }

    // Check for inline commander markers before stripping tags
    const isCommanderFlag =
      /\*CMDR\*/i.test(line) ||
      /#!Commander/i.test(line) ||
      /\[Commander(?:\{top\})?\]/i.test(line);

    // Strip "SB:" prefix (MTGO / some exports)
    let working = line;
    let lineSection: SectionKind = currentSection;
    if (/^SB:\s*/i.test(working)) {
      lineSection = 'sideboard';
      working = working.replace(/^SB:\s*/i, '');
    }

    // Match quantity prefix: "1 ", "1x ", "36X "
    const qtyMatch = working.match(/^(\d+)[xX]?\s+(.+)$/);
    let quantity = 1;
    let rest = working;
    if (qtyMatch) {
      quantity = Number.parseInt(qtyMatch[1], 10);
      rest = qtyMatch[2].trim();
    }

    if (!Number.isFinite(quantity) || quantity <= 0) {
      warnings.push(`Quantidade inválida ignorada: "${line}"`);
      continue;
    }

    // Strip foil/etched/commander markers and Archidekt tags
    rest = rest
      .replace(/\*CMDR\*/gi, '')
      .replace(/#!Commander/gi, '')
      .replace(/\*[A-Za-z0-9]+\*/g, '')
      .replace(/\^[A-Za-z0-9,#\s-]+\^/g, '')
      .replace(/\[Commander(?:\{top\})?\]/gi, '')
      .trim();

    // Extract Moxfield / MTGA set + collector number: "Sol Ring (CMM) 410"
    let setCode: string | undefined;
    let collectorNumber: string | undefined;
    const parenSetMatch = rest.match(/^(.+?)\s+\(([A-Za-z0-9]{2,6})\)(?:\s+([A-Za-z0-9★-]+))?\s*$/);
    if (parenSetMatch) {
      rest = parenSetMatch[1].trim();
      setCode = parenSetMatch[2].toLowerCase();
      collectorNumber = parenSetMatch[3]?.trim();
    } else {
      // Archidekt set in brackets + optional collector number + optional [Category]
      // Example: "Cultivate [M21] 177 [Ramp]" or "Cultivate (M21) 177 [Ramp]"
      const trailingBracketStripped = rest.replace(/(\s+\[[^[\]]+\])+\s*$/, '').trim();
      const archSetMatch = trailingBracketStripped.match(
        /^(.+?)\s+\(([A-Za-z0-9]{2,6})\)(?:\s+([A-Za-z0-9★-]+))?\s*$/,
      );
      if (archSetMatch) {
        rest = archSetMatch[1].trim();
        setCode = archSetMatch[2].toLowerCase();
        collectorNumber = archSetMatch[3]?.trim();
      } else {
        // Check "[SET] 123"
        const bracketSetMatch = rest.match(
          /^(.+?)\s+\[([A-Za-z0-9]{2,6})\](?:\s+([A-Za-z0-9★-]+))?(?:\s+\[.*\])?\s*$/,
        );
        if (bracketSetMatch) {
          rest = bracketSetMatch[1].trim();
          setCode = bracketSetMatch[2].toLowerCase();
          collectorNumber = bracketSetMatch[3]?.trim();
        } else {
          // Strip remaining category tags like "[Ramp]"
          rest = rest.replace(/\s+\[[^[\]]+\]/g, '').trim();
        }
      }
    }

    // Normalize DFC separator spacing
    rest = rest.replace(/\s+/g, ' ').trim();
    if (!rest) {
      warnings.push(`Linha sem nome de carta ignorada: "${line}"`);
      continue;
    }

    const entry: DeckEntry = {
      quantity,
      name: rest,
      setCode,
      collectorNumber,
      isCommanderFlag,
      rawLine: rawLine.trim(),
    };

    if (isCommanderFlag || lineSection === 'commander') {
      commanderEntries.push(entry);
    } else if (lineSection === 'sideboard') {
      sideboardEntries.push(entry);
    } else if (lineSection === 'mainboard') {
      mainboardEntries.push(entry);
    }
  }

  const format = getFormatConfig(formatId);

  // If no explicit commander section/flag, warn gracefully only for commander formats
  if (format.usesCommander && commanderEntries.length === 0 && mainboardEntries.length > 0) {
    warnings.push(
      'Nenhum comandante marcado automaticamente. Selecione o comandante no editor ou adicione a seção "Commander".',
    );
  }

  if (sideboardEntries.length > 0) {
    const sbCount = sideboardEntries.reduce((acc, e) => acc + e.quantity, 0);
    if (format.maxSideboardSize === 0) {
      warnings.push(`${sbCount} carta(s) no Sideboard ignoradas na contagem de ${format.exactDeckSize ?? format.minDeckSize} cartas.`);
    } else if (sbCount > format.maxSideboardSize) {
      warnings.push(`Sideboard com ${sbCount} cartas excede o limite de ${format.maxSideboardSize} em ${format.label}.`);
    }
  }

  return {
    commanderEntries,
    mainboardEntries,
    sideboardEntries,
    warnings,
  };
}
