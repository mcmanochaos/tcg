import type {
  ActivatedAbility,
  ActivatedAbilityTarget,
  CardDefinition,
  CardEffect,
  KeywordAbility,
  ManaColor,
  TriggeredEffect,
  TriggerTiming,
} from './types.ts';

/**
 * Oracle-text pattern reader.
 *
 * Imported decks arrive from Scryfall with English oracle text and no
 * structured registration, so their ETB / dies / activated abilities never
 * fired (the card played mute). This module reads the most frequent oracle
 * patterns and produces the SAME structured data the manual registration
 * uses (`triggers`, `activatedAbilities`, `effects`). It never executes
 * text: the engine only ever runs structured data.
 *
 * Conservative by design: a clause that does not fully match a known
 * pattern makes the whole paragraph infer nothing — a mute card is better
 * than a wrong card. Manual registration always wins: a definition with
 * any structured field is left completely untouched.
 */

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

const COLOR_WORDS: Record<string, ManaColor> = {
  white: 'W',
  blue: 'U',
  black: 'B',
  red: 'R',
  green: 'G',
};

const KEYWORD_WORDS: Record<string, KeywordAbility> = {
  flying: 'flying',
  trample: 'trample',
  deathtouch: 'deathtouch',
  lifelink: 'lifelink',
  vigilance: 'vigilance',
  haste: 'haste',
  'first strike': 'first_strike',
  reach: 'reach',
  menace: 'menace',
  defender: 'defender',
  hexproof: 'hexproof',
  indestructible: 'indestructible',
};

function parseNumber(raw: string): number | null {
  const lower = raw.trim().toLowerCase();
  if (/^\d+$/.test(lower)) return Number(lower);
  return NUMBER_WORDS[lower] ?? null;
}

/** Removes reminder text in parentheses (possibly nested). */
export function stripReminderText(text: string): string {
  let out = text;
  let prev = '';
  while (out !== prev) {
    prev = out;
    out = out.replace(/\([^()]*\)/g, ' ');
  }
  return out.replace(/[ \t]+/g, ' ').trim();
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Normalizes oracle text for pattern matching: strips reminder text and
 * replaces the card's own name (full name, and the short name before the
 * comma for legendaries) with `~`, mirroring how Scryfall templates text.
 */
export function normalizeOracleText(name: string, oracleText: string): string {
  let text = stripReminderText(oracleText);
  const variants = new Set<string>();
  const full = name.split(' // ')[0].trim();
  if (full) variants.add(full);
  const short = full.split(',')[0].trim();
  if (short && short !== full) variants.add(short);
  for (const variant of [...variants].sort((a, b) => b.length - a.length)) {
    text = text.replace(new RegExp(escapeRegExp(variant), 'g'), '~');
  }
  return text;
}

/** Splits an effect body into clauses; every clause must parse. */
function splitClauses(body: string): string[] {
  return body
    .split(/\.\s+/)
    .flatMap((sentence) => sentence.split(/,\s+and\s+|\s+and\s+/i))
    .map((c) => c.trim().replace(/\.$/, '').trim())
    .filter((c) => c.length > 0);
}

const NUM = String.raw`(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten)`;

function parseTokenClause(clause: string): CardEffect | null {
  const treasure = new RegExp(
    String.raw`^create ${NUM} treasure tokens?$`,
    'i',
  ).exec(clause);
  if (treasure) {
    const count = parseNumber(treasure[1]);
    if (!count) return null;
    return {
      type: 'create_token',
      count,
      name: 'Treasure',
      power: 0,
      toughness: 0,
      colors: [],
      isTreasure: true,
      typeLine: 'Artifact — Treasure',
    };
  }

  const m = new RegExp(
    String.raw`^create ${NUM} (\d+)\/(\d+) ((?:white|blue|black|red|green|colorless)(?: and (?:white|blue|black|red|green))? )?([a-z][a-z ]*?) creature tokens?(?: with ([a-z, ]+))?$`,
    'i',
  ).exec(clause);
  if (!m) return null;
  const count = parseNumber(m[1]);
  if (!count) return null;
  const colors: ManaColor[] = [];
  if (m[4]) {
    for (const word of m[4].toLowerCase().split(/\s+and\s+|\s+/)) {
      const color = COLOR_WORDS[word];
      if (color && !colors.includes(color)) colors.push(color);
    }
  }
  const subtype = m[5].trim().replace(/\b\w/g, (c) => c.toUpperCase());
  if (!subtype || /^(token|creature)$/i.test(subtype)) return null;
  const keywords: KeywordAbility[] = [];
  if (m[6]) {
    for (const part of m[6].toLowerCase().split(/,\s*|\s+and\s+/)) {
      const kw = KEYWORD_WORDS[part.trim()];
      if (!kw) return null; // unknown rider (e.g. "tapped and attacking") — stay mute
      keywords.push(kw);
    }
  }
  return {
    type: 'create_token',
    count,
    name: subtype,
    power: Number(m[2]),
    toughness: Number(m[3]),
    colors,
    keywords: keywords.length > 0 ? keywords : undefined,
    typeLine: `Creature — ${subtype}`,
  };
}

/**
 * Parses one effect clause into structured data, or null when the clause is
 * not a known simple pattern. Subjects accepted: the card itself (`~`),
 * `it`, `you`, or an imperative verb (instant/sorcery style).
 */
export function parseEffectClause(rawClause: string): CardEffect | null {
  const clause = rawClause.trim().replace(/\.$/, '').trim();
  const lower = clause.toLowerCase();
  let m: RegExpExecArray | null;

  // Draw
  m = new RegExp(String.raw`^(?:you )?draw ${NUM} cards?$`, 'i').exec(lower);
  if (m) {
    const count = parseNumber(m[1]);
    return count ? { type: 'draw', count } : null;
  }

  // Lifegain
  m = new RegExp(String.raw`^(?:you )?gain ${NUM} life$`, 'i').exec(lower);
  if (m) {
    const amount = parseNumber(m[1]);
    return amount ? { type: 'lifegain', amount } : null;
  }

  // Drain: each opponent loses N life and you gain N life
  m = new RegExp(
    String.raw`^each opponent loses ${NUM} life$`,
    'i',
  ).exec(lower);
  if (m) {
    const amount = parseNumber(m[1]);
    // No pure life-loss effect exists; damage to each opponent is the
    // closest engine primitive (same life total change).
    return amount ? { type: 'damage', amount, target: 'each_opponent' } : null;
  }

  // Tokens
  const token = parseTokenClause(clause);
  if (token) return token;

  // Damage
  m = new RegExp(
    String.raw`^(?:~|it)? ?deals? ${NUM} damage to (each opponent|any target|target creature|target opponent|target player|target player or planeswalker)$`,
    'i',
  ).exec(lower);
  if (m) {
    const amount = parseNumber(m[1]);
    if (!amount) return null;
    const target =
      m[2] === 'each opponent'
        ? 'each_opponent'
        : m[2] === 'target opponent' || m[2] === 'target player'
          ? 'opponent'
          : 'any_creature';
    return { type: 'damage', amount, target };
  }

  // Destroy
  if (/^destroy target artifact or enchantment$/i.test(lower) ||
      /^destroy target artifact$/i.test(lower) ||
      /^destroy target enchantment$/i.test(lower)) {
    return { type: 'destroy_artifact_enchantment', target: 'opponent_permanent' };
  }
  if (/^destroy target creature$/i.test(lower)) {
    return { type: 'destroy_creature', target: 'any_creature' };
  }
  if (/^destroy target creature an opponent controls$/i.test(lower)) {
    return { type: 'destroy_creature', target: 'opponent_creature' };
  }
  if (/^destroy all creatures$/i.test(lower)) {
    return { type: 'board_wipe' };
  }

  // Exile
  if (/^exile target creature$/i.test(lower)) {
    return { type: 'exile_permanent', target: 'opponent_creature' };
  }
  if (/^exile target (?:nonland )?permanent$/i.test(lower)) {
    return { type: 'exile_permanent', target: 'opponent_permanent' };
  }

  // Bounce
  if (/^return target creature to its owner's hand$/i.test(lower)) {
    return { type: 'bounce', target: 'opponent_creature' };
  }

  // Counter
  if (/^counter target spell$/i.test(lower)) {
    return { type: 'counter_spell', target: 'spell' };
  }

  // Ramp: basic land onto the battlefield
  m = new RegExp(
    String.raw`^search your library for (?:up to )?${NUM} basic land cards?, (?:reveal (?:it|them|those cards), )?put (?:it|them) onto the battlefield( tapped)?(?:, then shuffle)?$`,
    'i',
  ).exec(lower);
  if (m) {
    const count = parseNumber(m[1]);
    return count ? { type: 'ramp_land', count, tapped: Boolean(m[2]) } : null;
  }
  // Tutor a basic land to hand
  if (
    /^search your library for a basic land card, reveal it, put it into your hand(?:, then shuffle)?$/i.test(
      lower,
    )
  ) {
    return { type: 'tutor_card', filterType: 'land', destination: 'hand', reveal: true };
  }

  // Search for a basic land type (Forest, Island, ...) onto the battlefield
  if (
    /^search your library for an? (?:plains|island|swamp|mountain|forest) card, put (?:it|that card) onto the battlefield( tapped)?, then shuffle$/i.test(
      lower,
    )
  ) {
    return { type: 'ramp_land', count: 1, tapped: /tapped/.test(lower) };
  }

  // Each opponent sacrifices a creature
  if (/^each opponent sacrifices a creature$/i.test(lower)) {
    return {
      type: 'sacrifice',
      target: 'each_opponent',
      permanentType: 'creature',
      count: 1,
    };
  }

  // Reanimate own graveyard
  if (
    /^return target creature card from your graveyard to the battlefield$/i.test(lower)
  ) {
    return { type: 'reanimate', from: 'own_graveyard' };
  }

  return null;
}

/**
 * Parses a whole effect body. Returns null unless EVERY clause parses —
 * partial inference would make the card wrong instead of mute.
 * The combined "each opponent loses N life and you gain N life" drain is
 * recognized before clause splitting so it maps to the real drain effect.
 */
export function parseEffectBody(body: string): CardEffect[] | null {
  const trimmed = body.trim().replace(/\.$/, '').trim();
  if (!trimmed) return null;

  const drain = new RegExp(
    String.raw`^each opponent loses ${NUM} life and you gain ${NUM} life$`,
    'i',
  ).exec(trimmed);
  if (drain) {
    const lose = parseNumber(drain[1]);
    const gain = parseNumber(drain[2]);
    if (lose && gain && lose === gain) {
      return [{ type: 'drain', amount: lose, target: 'each_opponent' }];
    }
    return null;
  }

  const looting = new RegExp(
    String.raw`^draw ${NUM} cards?, then discard ${NUM} cards?$`,
    'i',
  ).exec(trimmed);
  if (looting) {
    const drawCount = parseNumber(looting[1]);
    const discardCount = parseNumber(looting[2]);
    if (drawCount && discardCount) {
      return [{ type: 'draw_discard', mode: 'looting', drawCount, discardCount }];
    }
    return null;
  }

  const clauses = splitClauses(trimmed);
  if (clauses.length === 0) return null;
  const effects: CardEffect[] = [];
  for (const clause of clauses) {
    const effect = parseEffectClause(clause);
    if (!effect) return null;
    effects.push(effect);
  }
  return effects;
}

const SELF = String.raw`(?:~|this (?:creature|permanent|artifact|enchantment|land))`;

function parseTriggerParagraph(paragraph: string): TriggeredEffect[] | null {
  const m = new RegExp(
    String.raw`^(?:when|whenever) ${SELF} (enters(?: the battlefield)? or attacks|enters(?: the battlefield)?|dies|attacks), (.+)$`,
    'i',
  ).exec(paragraph.trim());
  if (!m) return null;
  const timings: TriggerTiming[] = m[1].toLowerCase().includes('or attacks')
    ? ['etb', 'attack']
    : m[1].toLowerCase().startsWith('enters')
      ? ['etb']
      : m[1].toLowerCase() === 'dies'
        ? ['dies']
        : ['attack'];
  let body = m[2].trim();
  // "you may ..." optional triggers: the engine has no may-choice; inferring
  // as mandatory would be wrong, so stay mute.
  if (/^you may\b/i.test(body)) return null;
  const effects = parseEffectBody(body);
  if (!effects) return null;
  return timings.map((timing) => ({ timing, effects, description: paragraph.trim() }));
}

interface ParsedActivated {
  ability?: ActivatedAbility;
  /** Mana abilities register as a mana_rock effect (the mana planner reads
   *  def.effects), not as an activated ability whose effect would be a no-op. */
  manaRock?: CardEffect;
}

function parseActivatedParagraph(paragraph: string, index: number): ParsedActivated | null {
  const m = /^((?:\{[^}]+\}(?:,\s*)?)+):\s*(.+)$/.exec(paragraph.trim());
  if (!m) return null;
  const costSymbols = [...m[1].matchAll(/\{([^}]+)\}/g)].map((s) => s[1].toUpperCase());
  if (costSymbols.length === 0) return null;
  // Only tap and plain mana costs are supported; {Q}, {S}, {X}, hybrid,
  // Phyrexian etc. stay mute.
  const isManaSymbol = (s: string) => /^(\d+|[WUBRGC])$/.test(s);
  if (!costSymbols.every((s) => s === 'T' || isManaSymbol(s))) return null;
  if (costSymbols.filter((s) => s === 'T').length > 1) return null;

  let body = m[2].trim();
  let timing: 'instant' | 'sorcery' = 'instant';
  const sorcery = /\bactivate only as a sorcery\.?$/i.exec(body);
  if (sorcery) {
    timing = 'sorcery';
    body = body.slice(0, sorcery.index).trim().replace(/\.$/, '').trim();
  }
  // Restrictions the engine cannot enforce: stay mute rather than wrong.
  if (/activate only/i.test(body)) return null;

  // Mana ability: {T}: Add {R} / Add one mana of any color / Add {C}{C}
  const addMana = /^add (.+)$/i.exec(body.replace(/\.$/, '').trim());
  if (addMana) {
    if (!(costSymbols.length === 1 && costSymbols[0] === 'T')) return null;
    const produced = addMana[1].trim();
    if (
      /^one mana of any color( in your commander's color identity| that a land an opponent controls could produce)?$/i.test(
        produced,
      )
    ) {
      return { manaRock: { type: 'mana_rock', manaAmount: 1, isAnyColor: true } };
    }
    const symbols = [...produced.matchAll(/\{([^}]+)\}/g)].map((s) =>
      s[1].toUpperCase(),
    );
    const rest = produced.replace(/\{[^}]+\}/g, '').trim();
    if (symbols.length === 0 || rest.length > 0) return null;
    if (!symbols.every((s) => /^[WUBRGC]$/.test(s))) return null;
    const colors = symbols.filter((s): s is ManaColor => s !== 'C');
    return {
      manaRock: {
        type: 'mana_rock',
        manaAmount: symbols.length,
        produces: colors.length > 0 ? [...new Set(colors)] : undefined,
      },
    };
  }

  const effects = parseEffectBody(body);
  if (!effects) return null;

  const cost: ActivatedAbility['cost'] = [];
  const manaPart = costSymbols.filter((s) => s !== 'T');
  if (manaPart.length > 0) {
    cost.push({ type: 'mana', manaCost: manaPart.map((s) => `{${s}}`).join('') });
  }
  if (costSymbols.includes('T')) cost.push({ type: 'tap' });

  let target: ActivatedAbilityTarget | undefined;
  for (const effect of effects) {
    if (effect.type === 'damage' && effect.target === 'any_creature') target = 'any_creature';
    if (effect.type === 'damage' && effect.target === 'opponent') target = 'opponent_player';
    if (effect.type === 'destroy_creature') target = 'opponent_creature';
    if (effect.type === 'bounce') target = 'opponent_creature';
  }

  return {
    ability: {
      id: `oracle-ability-${index}`,
      cost,
      effects,
      target,
      timing,
      description: paragraph.trim(),
    },
  };
}

export interface OracleInference {
  triggers?: TriggeredEffect[];
  activatedAbilities?: ActivatedAbility[];
  effects?: CardEffect[];
}

/**
 * Infers structured data from a card's English oracle text. Pure function
 * of (name, typeLine, oracleText); returns only what it recognized.
 */
export function inferFromOracleText(
  name: string,
  typeLine: string,
  oracleText: string,
): OracleInference {
  const inference: OracleInference = {};
  if (!oracleText || !oracleText.trim()) return inference;
  const normalized = normalizeOracleText(name, oracleText);
  const paragraphs = normalized
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  const isInstantOrSorcery = /\b(instant|sorcery)\b/i.test(typeLine);

  const triggers: TriggeredEffect[] = [];
  const abilities: ActivatedAbility[] = [];
  const manaRocks: CardEffect[] = [];

  for (const paragraph of paragraphs) {
    const trigger = parseTriggerParagraph(paragraph);
    if (trigger) {
      triggers.push(...trigger);
      continue;
    }
    const activated = parseActivatedParagraph(paragraph, abilities.length);
    if (activated?.ability) abilities.push(activated.ability);
    else if (activated?.manaRock) manaRocks.push(activated.manaRock);
  }

  if (triggers.length > 0) inference.triggers = triggers;
  if (abilities.length > 0) inference.activatedAbilities = abilities;

  if (isInstantOrSorcery) {
    // Alternative-cost / keyword paragraphs (Flashback, Cycling, Overload,
    // Split second, "can't be regenerated") do not change the main effect.
    const body = paragraphs
      .filter(
        (p) =>
          !/^(flashback|cycling|overload|kicker|split second|this spell can'?t be countered)\b/i.test(p),
      )
      .join(' ')
      .replace(/\bthey can'?t be regenerated\.?/i, '')
      .trim();
    const effects = parseEffectBody(body);
    if (effects) inference.effects = effects;
  } else if (manaRocks.length > 0) {
    // One mana_rock entry: the planner reads the first it finds.
    inference.effects = [manaRocks[0]];
  }

  return inference;
}

/**
 * Fills structured fields of a definition from its oracle text.
 * Manual registration always wins: a definition that already has any of
 * triggers/activatedAbilities/effects is returned untouched.
 * Returns the original object when nothing was inferred.
 */
export function applyOraclePatterns(def: CardDefinition): CardDefinition {
  if (def.isFallback) return def;
  const needTriggers = !def.triggers || def.triggers.length === 0;
  const needAbilities = !def.activatedAbilities || def.activatedAbilities.length === 0;
  const needEffects = !def.effects || def.effects.length === 0;
  // Any manual registration at all means a human curated this card:
  // inference neither overwrites nor mixes with it.
  if (!needTriggers || !needAbilities || !needEffects) return def;

  const inference = inferFromOracleText(def.name, def.typeLine, def.oracleText);
  const next: CardDefinition = { ...def };
  let changed = false;
  if (needTriggers && inference.triggers) {
    next.triggers = inference.triggers;
    changed = true;
  }
  if (needAbilities && inference.activatedAbilities) {
    next.activatedAbilities = inference.activatedAbilities;
    changed = true;
  }
  if (needEffects && inference.effects) {
    next.effects = inference.effects;
    changed = true;
  }
  return changed ? next : def;
}
