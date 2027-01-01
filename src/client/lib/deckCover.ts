import type { CardDefinition, SavedDeck } from '../../shared/games/edh/types.ts';
import type { GundamSavedDeck } from '../../shared/games/gundam/types.ts';
import type { LorcanaSavedDeck } from '../../shared/games/lorcana/types.ts';
import type { OpSavedDeck } from '../../shared/games/onepiece/types.ts';

/**
 * Automatic cover art for imported/saved decks.
 *
 * The chosen image reference is persisted with the deck (`coverArtUrl`) at
 * save time. Decks saved before this feature have no reference; the same
 * pure choosers resolve one at display time from the stored definitions,
 * so old decks gain a cover without any migration.
 *
 * Rules per game:
 * - Magic: designated commander; otherwise the first legendary card that
 *   can be a commander, then the first legendary, then the highest-CMC
 *   nonland. Art is the Scryfall art_crop (exact printing when known).
 * - One Piece: the leader, via the Worker image proxy.
 * - Lorcana: highest-cost Character (ties: more copies, then more lore,
 *   then list order); if there is no Character, highest-cost card.
 * - Gundam: highest-Level Unit (ties: higher cost, then higher AP, then
 *   list order); if there is no Unit, the first card with art.
 */

function scryfallArtCrop(def: CardDefinition): string {
  if (def.setCode && def.collectorNumber) {
    return `https://api.scryfall.com/cards/${encodeURIComponent(def.setCode.toLowerCase())}/${encodeURIComponent(def.collectorNumber)}?format=image&version=art_crop`;
  }
  return `https://api.scryfall.com/cards/named?exact=${encodeURIComponent(def.name)}&format=image&version=art_crop`;
}

export function chooseEdhDeckCover(deck: SavedDeck): string | undefined {
  const definitions = deck.definitions ?? {};
  const commander = deck.commanderId ? definitions[deck.commanderId] : undefined;
  if (commander && !commander.isFallback) return scryfallArtCrop(commander);

  const entries = (deck.entries ?? [])
    .map((entry) => definitions[entry.definitionId])
    .filter((def): def is CardDefinition => Boolean(def) && !def.isFallback);

  const firstCommanderCapable = entries.find((def) => def.isLegendary && def.canBeCommander);
  if (firstCommanderCapable) return scryfallArtCrop(firstCommanderCapable);

  const firstLegendary = entries.find((def) => def.isLegendary);
  if (firstLegendary) return scryfallArtCrop(firstLegendary);

  const nonlands = entries.filter((def) => !def.isLand);
  const pool = nonlands.length > 0 ? nonlands : entries;
  const highestCmc = pool.reduce<CardDefinition | undefined>(
    (best, def) => (!best || def.cmc > best.cmc ? def : best),
    undefined,
  );
  return highestCmc ? scryfallArtCrop(highestCmc) : undefined;
}

export function chooseOpDeckCover(deck: OpSavedDeck): string | undefined {
  if (!deck.leaderCode) return undefined;
  return `/api/onepiece/image/${encodeURIComponent(deck.leaderCode)}`;
}

export function chooseLorcanaDeckCover(deck: LorcanaSavedDeck): string | undefined {
  const candidates = (deck.entries ?? [])
    .map((entry, index) => ({ def: deck.definitions?.[entry.definitionId], quantity: entry.quantity, index }))
    .filter((candidate) => Boolean(candidate.def));
  if (candidates.length === 0) return undefined;

  const characters = candidates.filter((candidate) => candidate.def?.type === 'Character');
  const pool = characters.length > 0 ? characters : candidates;
  const chosen = [...pool].sort((a, b) => {
    const byCost = (b.def?.cost ?? 0) - (a.def?.cost ?? 0);
    if (byCost !== 0) return byCost;
    if (b.quantity !== a.quantity) return b.quantity - a.quantity;
    const byLore = (b.def?.lore ?? 0) - (a.def?.lore ?? 0);
    if (byLore !== 0) return byLore;
    return a.index - b.index;
  })[0];
  const def = chosen.def;
  return def?.imageUris?.large ?? def?.imageUris?.normal ?? def?.imageUrl ?? def?.imageUris?.small;
}

export function chooseGundamDeckCover(deck: GundamSavedDeck): string | undefined {
  const candidates = (deck.entries ?? [])
    .map((entry, index) => ({ def: deck.definitions?.[entry.code], code: entry.code, index }))
    .filter((candidate) => Boolean(candidate.def) && !candidate.def?.isFallback);
  if (candidates.length === 0) return undefined;

  const units = candidates.filter((candidate) => candidate.def?.type === 'unit');
  const pool = units.length > 0 ? units : candidates;
  const chosen = [...pool].sort((a, b) => {
    const byLevel = (b.def?.level ?? -1) - (a.def?.level ?? -1);
    if (byLevel !== 0) return byLevel;
    const byCost = (b.def?.cost ?? -1) - (a.def?.cost ?? -1);
    if (byCost !== 0) return byCost;
    const byAp = (b.def?.ap ?? -1) - (a.def?.ap ?? -1);
    if (byAp !== 0) return byAp;
    return a.index - b.index;
  })[0];
  return chosen.def?.imageUrl ?? `/api/gundam/image/${encodeURIComponent(chosen.code)}`;
}

/** Saved cover when present; otherwise resolve from the deck contents. */
export function resolveEdhDeckCover(deck: SavedDeck): string | undefined {
  return deck.coverArtUrl ?? chooseEdhDeckCover(deck);
}

export function resolveOpDeckCover(deck: OpSavedDeck): string | undefined {
  return deck.coverArtUrl ?? chooseOpDeckCover(deck);
}

export function resolveLorcanaDeckCover(deck: LorcanaSavedDeck): string | undefined {
  return deck.coverArtUrl ?? chooseLorcanaDeckCover(deck);
}

export function resolveGundamDeckCover(deck: GundamSavedDeck): string | undefined {
  return deck.coverArtUrl ?? chooseGundamDeckCover(deck);
}
