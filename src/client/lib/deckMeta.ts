import type { MagicFormatId } from '../../shared/games/edh/formats.ts';
import type { SavedDeck } from '../../shared/games/edh/types.ts';
import type { GundamSavedDeck } from '../../shared/games/gundam/types.ts';
import type { LorcanaSavedDeck } from '../../shared/games/lorcana/types.ts';
import type { OpSavedDeck } from '../../shared/games/onepiece/types.ts';
import {
  chooseEdhDeckCover,
  chooseGundamDeckCover,
  chooseLorcanaDeckCover,
  chooseOpDeckCover,
} from './deckCover.ts';

/**
 * Light deck metadata for the home screen.
 *
 * The home only needs id/name/description (plus format or leader info) to
 * render the deck pickers, so builtin decks are declared here as metadata
 * instead of importing the full starter/community deck data (card
 * definitions) into the initial bundle. The full data loads lazily with
 * each game's module (see src/client/games/registry.ts).
 *
 * When a builtin deck is added/renamed, update the matching entry here;
 * src/client/lib/__tests__/deckMeta.test.ts fails if this drifts from the
 * real starter/community decks.
 */
export interface EdhDeckMeta {
  id: string;
  name: string;
  description?: string;
  formatId?: MagicFormatId;
  isStarter?: boolean;
  /** True for decks saved by the user (not builtin). */
  isCustom?: boolean;
  /** Automatic cover art (saved reference, or resolved for older decks). */
  coverArtUrl?: string;
}

export interface OpDeckMeta {
  id: string;
  name: string;
  description?: string;
  leaderColors?: string[];
  leaderLife?: number;
  isStarter?: boolean;
  /** True for decks saved by the user (not builtin). */
  isCustom?: boolean;
  /** Automatic cover art (saved reference, or resolved for older decks). */
  coverArtUrl?: string;
}

export interface GundamDeckMeta {
  id: string;
  name: string;
  description?: string;
  colors?: string[];
  isStarter?: boolean;
  /** True for decks saved by the user (not builtin). */
  isCustom?: boolean;
  /** Automatic cover art (saved reference, or resolved for older decks). */
  coverArtUrl?: string;
}

export interface LorcanaDeckMeta {
  id: string;
  name: string;
  description?: string;
  isStarter?: boolean;
  /** True for decks saved by the user (not builtin). */
  isCustom?: boolean;
  /** Automatic cover art (saved reference, or resolved for older decks). */
  coverArtUrl?: string;
}

export const EDH_BUILTIN_DECK_META: EdhDeckMeta[] = [
  {"id": "starter-krenko", "name": "Fúria de Krenko", "description": "Deck Mono-Vermelho agressivo focado em hordas de Goblins, Tesouros e pressão rápida.", "formatId": "commander", "isStarter": true},
  {"id": "starter-goreclaw", "name": "Titãs de Goreclaw", "description": "Deck Mono-Verde de aceleração de mana e criaturas gigantes com Atropelar e Indestrutível.", "formatId": "commander", "isStarter": true},
  {"id": "starter-teysa", "name": "Legião de Teysa", "description": "Deck Orzhov (W/B) com fichas voadoras, remoções eficientes e dreno de vida.", "formatId": "commander", "isStarter": true},
  {"id": "starter-talrand", "name": "Tempestade de Talrand", "description": "Deck Mono-Azul focado em compra de cartas, bounce e exército de Draconetes com Voar.", "formatId": "commander", "isStarter": true},
  {"id": "comunidade-edh-y-shtola", "name": "Y'shtola, Night's Blessed", "description": "Comandante nº 1 do EDHREC: Esper que compra cartas e drena a mesa.", "formatId": "commander", "isStarter": false},
  {"id": "comunidade-edh-edgar-markov", "name": "Edgar Markov", "description": "Vampiros Mardu agressivos com eminência — nº 2 do EDHREC.", "formatId": "commander", "isStarter": false},
  {"id": "comunidade-edh-the-ur-dragon", "name": "The Ur-Dragon", "description": "Dragões de cinco cores com desconto de eminência — nº 3 do EDHREC.", "formatId": "commander", "isStarter": false},
  {"id": "comunidade-edh-atraxa", "name": "Atraxa, Praetors' Voice", "description": "Proliferar contadores com Atraxa — nº 4 do EDHREC.", "formatId": "commander", "isStarter": false},
  {"id": "comunidade-edh-vivi-ornitier", "name": "Vivi Ornitier", "description": "Mágicas que viram mana e dano com Vivi — nº 5 do EDHREC.", "formatId": "commander", "isStarter": false},
  {"id": "comunidade-edh-teval", "name": "Teval, the Balanced Scale", "description": "Cemitério Sultai com fichas Zumbi Druida — top 10 do EDHREC.", "formatId": "commander", "isStarter": false},
  {"id": "comunidade-edh-sauron", "name": "Sauron, the Dark Lord", "description": "Exército Orc e o Anel com Sauron — top 10 do EDHREC.", "formatId": "commander", "isStarter": false},
  {"id": "comunidade-edh-kaalia-of-the-vast", "name": "Kaalia of the Vast", "description": "Anjos, Demônios e Dragões de graça atacando — top 10 do EDHREC.", "formatId": "commander", "isStarter": false},
  {"id": "comunidade-edh-fire-lord-azula", "name": "Fire Lord Azula", "description": "Firebending e cópia de mágicas com Azula — top 10 do EDHREC.", "formatId": "commander", "isStarter": false},
  {"id": "comunidade-edh-giada", "name": "Giada, Font of Hope", "description": "Anjos mono-branco com Giada — top 10 do EDHREC.", "formatId": "commander", "isStarter": false},
  {"id": "comunidade-std-mono-green-landfall", "name": "Mono-Green Landfall (Standard)", "description": "Terrenos que viram ameaça: o arquétipo nº 1 do Standard em dez/2026.", "formatId": "standard", "isStarter": false},
  {"id": "comunidade-std-jund-biotech", "name": "Jund Biotech (Standard)", "description": "Sacrifício Jund com Biotech Specialist — topo do meta Standard.", "formatId": "standard", "isStarter": false},
  {"id": "comunidade-std-dimir-midrange", "name": "Dimir Midrange (Standard)", "description": "Midrange Dimir de valor e remoção — topo do meta Standard.", "formatId": "standard", "isStarter": false},
  {"id": "comunidade-std-4c-control", "name": "4c Control (Standard)", "description": "Controle de quatro cores — topo do meta Standard.", "formatId": "standard", "isStarter": false},
  {"id": "comunidade-std-azorius-momo", "name": "Azorius Momo (Standard)", "description": "Aggro Azorius com Momo e criaturas voadoras — topo do meta Standard.", "formatId": "standard", "isStarter": false},
  {"id": "comunidade-std-izzet-spellementals", "name": "Izzet Spellementals (Standard)", "description": "Elementais e mágicas Izzet — topo do meta Standard.", "formatId": "standard", "isStarter": false},
  {"id": "comunidade-std-azorius-control", "name": "Azorius Control (Standard)", "description": "Controle Azorius clássico — campeão de Challenge em dez/2026.", "formatId": "standard", "isStarter": false},
  {"id": "comunidade-std-selesnya-gearhulk", "name": "Selesnya Gearhulk (Standard)", "description": "Aggro Selesnya com Gearhulk — topo do meta Standard.", "formatId": "standard", "isStarter": false},
  {"id": "comunidade-std-mono-red-aggro", "name": "Mono-Red Aggro (Standard)", "description": "Vermelho agressivo direto ao ponto — topo do meta Standard.", "formatId": "standard", "isStarter": false},
  {"id": "comunidade-std-dimir-uldaros", "name": "Dimir Uldaros (Standard)", "description": "Reanimator Dimir com Uldaros — topo do meta Standard.", "formatId": "standard", "isStarter": false},
];

export const OP_BUILTIN_DECK_META: OpDeckMeta[] = [
  {"id": "op-meta-buggy", "name": "Buggy — Cross Guild (Azul)", "description": "Meta OP-18: Líder Buggy trapaceia Characters {Cross Guild} caros virando 5 DON!! e descartando 1. Lista vencedora 6-0 da ChinoizeCup #150 (16/12/2026, prootipie).", "leaderColors": ["Blue"], "leaderLife": 5, "isStarter": false},
  {"id": "op-meta-rocks", "name": "Rocks.D.Xebec — Rocks Pirates (Azul)", "description": "Meta OP-18: mão enorme ao atacar com o Líder e finisher Xebec custo 10 jogando dois Rocks Pirates. Lista vencedora do Utrecht Regional (05–06/12/2026, Buri_Burinsson).", "leaderColors": ["Blue"], "leaderLife": 5, "isStarter": false},
  {"id": "op-meta-luffy-st10", "name": "Monkey.D.Luffy ST10 — Turno Extra (Vermelho/Roxo)", "description": "Meta OP-18: rampa DON!! até 10, joga o Luffy custo 10, devolve os 10 DON!! e joga um turno extra. Lista 3º lugar da ChinoizeCup #153 (23/12/2026, RubenTR).", "leaderColors": ["Purple", "Red"], "leaderLife": 3, "isStarter": false},
  {"id": "op-meta-franky", "name": "Franky — Stages (Verde/Roxo)", "description": "Meta OP-18: Stages na mão têm +3000 de Counter e o Líder joga Stage custo ≤ 5 com DON!! -1. Lista vencedora do Utrecht Treasure Cup (06/12/2026, Olli-Baba).", "leaderColors": ["Green", "Purple"], "leaderLife": 4, "isStarter": false},
  {"id": "op-meta-enel", "name": "Enel — Controle de 6 DON!! (Roxo)", "description": "Meta OP-18: DON!! deck de só 6 cartas, repõe DON!! do 2º turno em diante e controla com 23 Events. Lista vencedora 7-0 da ChinoizeCup #154 (28/12/2026, izidab).", "leaderColors": ["Purple"], "leaderLife": 5, "isStarter": false},
];

export const LORCANA_BUILTIN_DECK_META: LorcanaDeckMeta[] = [
  {"id": "lorcana-meta-emerald-steel-evasive", "name": "Emerald/Steel Evasive (Esmeralda / Aço)", "description": "Meta Core Constructed: enxame de personagens baratos com Evasive questando todo turno, com Elinor premiando o time largo. Lista 7º lugar do DLC Tampa (18–20/12/2026, Donald Ye).", "isStarter": false},
  {"id": "lorcana-meta-amber-emerald-circle", "name": "Amber/Emerald Circle of Life (Âmbar / Esmeralda)", "description": "Meta Core Constructed: songs limpam a mesa e Circle of Life (Sing Together) revive um personagem do descarte de graça. Lista 4º lugar do DLC Tampa (18–20/12/2026, Matthew Peddle).", "isStarter": false},
  {"id": "lorcana-meta-amber-sapphire-detectives", "name": "Amber/Sapphire Detectives (Âmbar / Safira)", "description": "Meta Core Constructed: sinergia Detective — jogar 2 personagens por turno gera ramp e compra, e Judy Hopps - Lead Detective dá Alert e Resist +2 ao time. Lista 3º lugar do DLC Tampa (18–20/12/2026, Scott Page).", "isStarter": false},
  {"id": "lorcana-meta-amber-amethyst-demona", "name": "Amber/Amethyst Midrange Demona (Âmbar / Ametista)", "description": "Meta Core Constructed: curve-out com o personagem mais forte a cada turno; Demona exerce o time oponente ao entrar e a location Merlin’s Shop converte controle em lore. Lista campeã do DLC Tampa (18–20/12/2026, Jared Shorter).", "isStarter": false},
  {"id": "lorcana-meta-amethyst-emerald-retro", "name": "Amethyst/Emerald Retro (Ametista / Esmeralda)", "description": "Meta Core Constructed: Retro Evolution Device banisha um personagem seu para jogar de graça outro de custo até 2 maior; songs danificam a mesa para Prince Phillip limpar. Lista campeã do Comic Con Chattanooga CCQ (07/11/2026, Fungus).", "isStarter": false},
];

export const GUNDAM_BUILTIN_DECK_META: GundamDeckMeta[] = [
  {"id": "gundam-meta-mobile-fighter", "name": "Mobile Fighter / G Fighters", "description": "Meta GD06: motor de Commands (Special Move) com Master Gundam causando 5 de dano no Shield ao atacar. Lista vencedora 6-0 do Monday Showdown Assault GD06-1 (21/12/2026, HR_Z).", "colors": ["Red", "White"], "isStarter": false},
  {"id": "gundam-meta-strike-freedom-blockers", "name": "Strike Freedom Blockers", "description": "Meta GD06: parede de Blockers até Strike Freedom + Kira. Lista vencedora 9-0 do Ohio Regional (06/12/2026, ABurningFalcon).", "colors": ["Blue", "White"], "isStarter": false},
  {"id": "gundam-meta-qubeley-sazabi", "name": "Qubeley-Sazabi", "description": "Meta GD06: sacrifica as próprias Units por valor com Qubeley, Sazabi e Zeong. Lista vencedora 12-1 do Bandai BCFest Singapura (05/12/2026, Flarrow).", "colors": ["Green", "Purple"], "isStarter": false},
  {"id": "gundam-meta-nu-gundam", "name": "Nu Gundam / Londo Bell", "description": "Meta GD06: aggro de Units baratas com Nu Gundam Breach 5. Lista 2º lugar do Ohio Regional (06/12/2026, Taidana).", "colors": ["Blue", "Green"], "isStarter": false},
  {"id": "gundam-meta-alphacide", "name": "Strike Freedom & Alphacide", "description": "Meta GD06 em ascensão: GQuuuuuuX + Strike Freedom com remoção vermelha. Lista vencedora 8-0 do Wakefield Regional (20/12/2026, JthT).", "colors": ["Blue", "Red"], "isStarter": false},
];

function readCustomMeta<T>(key: string, pick: (raw: Record<string, unknown>) => T | null): T[] {
  try {
    const rawText = window.localStorage.getItem(key);
    if (!rawText) return [];
    const parsed = JSON.parse(rawText) as unknown;
    if (!Array.isArray(parsed)) return [];
    const metas: T[] = [];
    for (const item of parsed) {
      if (item && typeof item === 'object') {
        const meta = pick(item as Record<string, unknown>);
        if (meta) metas.push(meta);
      }
    }
    return metas;
  } catch {
    return [];
  }
}

function baseMeta(
  raw: Record<string, unknown>,
): { id: string; name: string; description?: string; isCustom: boolean; coverArtUrl?: string } | null {
  if (typeof raw.id !== 'string' || typeof raw.name !== 'string') return null;
  return {
    id: raw.id,
    name: raw.name,
    description: typeof raw.description === 'string' ? raw.description : undefined,
    isCustom: true,
    coverArtUrl: typeof raw.coverArtUrl === 'string' ? raw.coverArtUrl : undefined,
  };
}

export function listEdhDeckMeta(): EdhDeckMeta[] {
  const custom = readCustomMeta<EdhDeckMeta>('mesatcg:decks:v1', (raw) => {
    const base = baseMeta(raw);
    if (!base) return null;
    return {
      ...base,
      coverArtUrl: base.coverArtUrl ?? chooseEdhDeckCover(raw as unknown as SavedDeck),
      formatId: raw.formatId as MagicFormatId | undefined,
    };
  });
  return [...EDH_BUILTIN_DECK_META, ...custom];
}

export function listOpDeckMeta(): OpDeckMeta[] {
  const custom = readCustomMeta<OpDeckMeta>('mesatcg:op-decks:v1', (raw) => {
    const base = baseMeta(raw);
    if (!base) return null;
    const definitions = raw.definitions as Record<string, { colors?: string[]; life?: number }> | undefined;
    const leader = typeof raw.leaderCode === 'string' ? definitions?.[raw.leaderCode] : undefined;
    return {
      ...base,
      coverArtUrl: base.coverArtUrl ?? chooseOpDeckCover(raw as unknown as OpSavedDeck),
      leaderColors: leader?.colors,
      leaderLife: leader?.life,
    };
  });
  return [...OP_BUILTIN_DECK_META, ...custom];
}

export function listLorcanaDeckMeta(): LorcanaDeckMeta[] {
  const custom = readCustomMeta<LorcanaDeckMeta>('mesatcg:lorcana-decks:v1', (raw) => {
    const base = baseMeta(raw);
    if (!base) return null;
    return {
      ...base,
      coverArtUrl: base.coverArtUrl ?? chooseLorcanaDeckCover(raw as unknown as LorcanaSavedDeck),
    };
  });
  return [...LORCANA_BUILTIN_DECK_META, ...custom];
}

export function listGundamDeckMeta(): GundamDeckMeta[] {
  const custom = readCustomMeta<GundamDeckMeta>('mesatcg:gundam-decks:v1', (raw) => {
    const base = baseMeta(raw);
    if (!base) return null;
    return {
      ...base,
      coverArtUrl: base.coverArtUrl ?? chooseGundamDeckCover(raw as unknown as GundamSavedDeck),
      colors: Array.isArray(raw.colors) ? (raw.colors as string[]) : undefined,
    };
  });
  return [...GUNDAM_BUILTIN_DECK_META, ...custom];
}
