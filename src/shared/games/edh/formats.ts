export type MagicFormatId =
  | 'commander'
  | 'standard'
  | 'pioneer'
  | 'modern'
  | 'pauper'
  | 'legacy'
  | 'casual';

export interface FormatConfig {
  id: MagicFormatId;
  label: string;
  shortLabel: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  defaultPlayers: number;
  startingLife: number;
  configurableStartingLife?: number[];
  exactDeckSize?: number;
  minDeckSize: number;
  maxCopies: number | null; // null = sem limite de cópias
  singleton: boolean;
  maxSideboardSize: number;
  usesCommander: boolean;
  allowOptionalCommander?: boolean;
  checkColorIdentity: boolean;
  scryfallLegalityKey: string | null; // null = não verifica legalidade na Scryfall
  respectRestricted: boolean;
}

export const DEFAULT_FORMAT_ID: MagicFormatId = 'commander';

export const MAGIC_FORMATS: Record<MagicFormatId, FormatConfig> = {
  commander: {
    id: 'commander',
    label: 'Commander (EDH)',
    shortLabel: 'EDH',
    description: '100 cartas exatas, singleton, 1–2 comandantes, identidade de cor e 40 de vida.',
    minPlayers: 2,
    maxPlayers: 4,
    defaultPlayers: 4,
    startingLife: 40,
    exactDeckSize: 100,
    minDeckSize: 100,
    maxCopies: 1,
    singleton: true,
    maxSideboardSize: 0,
    usesCommander: true,
    checkColorIdentity: true,
    scryfallLegalityKey: 'commander',
    respectRestricted: false,
  },
  standard: {
    id: 'standard',
    label: 'Standard',
    shortLabel: 'STD',
    description: 'Mínimo 60 cartas, até 4 cópias, sideboard até 15 e 20 de vida.',
    minPlayers: 2,
    maxPlayers: 4,
    defaultPlayers: 2,
    startingLife: 20,
    minDeckSize: 60,
    maxCopies: 4,
    singleton: false,
    maxSideboardSize: 15,
    usesCommander: false,
    checkColorIdentity: false,
    scryfallLegalityKey: 'standard',
    respectRestricted: false,
  },
  pioneer: {
    id: 'pioneer',
    label: 'Pioneer',
    shortLabel: 'PIO',
    description: 'Mínimo 60 cartas, até 4 cópias, sideboard até 15 e 20 de vida.',
    minPlayers: 2,
    maxPlayers: 4,
    defaultPlayers: 2,
    startingLife: 20,
    minDeckSize: 60,
    maxCopies: 4,
    singleton: false,
    maxSideboardSize: 15,
    usesCommander: false,
    checkColorIdentity: false,
    scryfallLegalityKey: 'pioneer',
    respectRestricted: false,
  },
  modern: {
    id: 'modern',
    label: 'Modern',
    shortLabel: 'MOD',
    description: 'Mínimo 60 cartas, até 4 cópias, sideboard até 15 e 20 de vida.',
    minPlayers: 2,
    maxPlayers: 4,
    defaultPlayers: 2,
    startingLife: 20,
    minDeckSize: 60,
    maxCopies: 4,
    singleton: false,
    maxSideboardSize: 15,
    usesCommander: false,
    checkColorIdentity: false,
    scryfallLegalityKey: 'modern',
    respectRestricted: false,
  },
  pauper: {
    id: 'pauper',
    label: 'Pauper',
    shortLabel: 'PAU',
    description: 'Apenas comuns. Mínimo 60 cartas, até 4 cópias, sideboard até 15 e 20 de vida.',
    minPlayers: 2,
    maxPlayers: 4,
    defaultPlayers: 2,
    startingLife: 20,
    minDeckSize: 60,
    maxCopies: 4,
    singleton: false,
    maxSideboardSize: 15,
    usesCommander: false,
    checkColorIdentity: false,
    scryfallLegalityKey: 'pauper',
    respectRestricted: false,
  },
  legacy: {
    id: 'legacy',
    label: 'Legacy',
    shortLabel: 'LEG',
    description: 'Mínimo 60 cartas, até 4 cópias (ou 1 se restrita), sideboard até 15 e 20 de vida.',
    minPlayers: 2,
    maxPlayers: 4,
    defaultPlayers: 2,
    startingLife: 20,
    minDeckSize: 60,
    maxCopies: 4,
    singleton: false,
    maxSideboardSize: 15,
    usesCommander: false,
    checkColorIdentity: false,
    scryfallLegalityKey: 'legacy',
    respectRestricted: true,
  },
  casual: {
    id: 'casual',
    label: 'Casual (40+)',
    shortLabel: 'CAS',
    description: 'Mínimo 40 cartas, vida configurável (20 ou 40), sem banlist ou limite de cópias.',
    minPlayers: 2,
    maxPlayers: 4,
    defaultPlayers: 2,
    startingLife: 20,
    configurableStartingLife: [20, 40],
    minDeckSize: 40,
    maxCopies: null,
    singleton: false,
    maxSideboardSize: 15,
    usesCommander: false,
    allowOptionalCommander: true,
    checkColorIdentity: false,
    scryfallLegalityKey: null,
    respectRestricted: false,
  },
};

export const MAGIC_FORMAT_LIST: FormatConfig[] = Object.values(MAGIC_FORMATS);

export function isValidFormatId(value: unknown): value is MagicFormatId {
  return typeof value === 'string' && value in MAGIC_FORMATS;
}

export function getFormatConfig(formatId?: MagicFormatId | string | null): FormatConfig {
  if (isValidFormatId(formatId)) {
    return MAGIC_FORMATS[formatId];
  }
  return MAGIC_FORMATS[DEFAULT_FORMAT_ID];
}
