import { describe, expect, it } from 'vitest';
import {
  createInitialEdhState,
  sanitizeStateForPlayer,
} from '../../../../shared/games/edh/engine.ts';
import { mergeScryfallCardData } from '../../../../shared/games/edh/scryfall.ts';
import { STARTER_DECKS } from '../../../../shared/games/edh/starterDecks.ts';
import type { CardDefinition, EdhGameState } from '../../../../shared/games/edh/types.ts';
import { formatAbilityCost, getAbilityUiState } from '../abilityUi.ts';

function makeState(): EdhGameState {
  return createInitialEdhState({
    seats: [
      { playerId: 'p1', name: 'P1', isBot: false, isHost: true, ready: true, connected: true },
      { playerId: 'p2', name: 'P2', isBot: true, isHost: false, ready: true, connected: true },
    ],
    decksByPlayerId: { p1: STARTER_DECKS[0], p2: STARTER_DECKS[1] },
    mode: 'bots',
    rng: () => 0.5,
    now: 1000,
  });
}

let seq = 0;
function putOnBattlefield(
  state: EdhGameState,
  ownerId: string,
  def: CardDefinition,
  opts: { summoningSick?: boolean; tapped?: boolean } = {},
): string {
  seq += 1;
  const id = `ui-test-${seq}`;
  state.definitions[def.id] = def;
  state.cards[id] = {
    instanceId: id,
    definitionId: def.id,
    ownerId,
    controllerId: ownerId,
    zone: 'battlefield',
    tapped: opts.tapped ?? false,
    activeFace: 0,
    summoningSick: opts.summoningSick ?? false,
    isCommander: false,
    isToken: false,
    counters: {},
    tempPowerMod: 0,
    tempToughnessMod: 0,
    tempKeywords: [],
    attachedToId: null,
    revealedTo: ['*'],
    damageMarked: 0,
  };
  state.players[ownerId].zones.battlefield.push(id);
  return id;
}

function krenkoDef(state: EdhGameState): CardDefinition {
  const def = Object.values(state.definitions).find((d) => d.name === 'Krenko, Mob Boss');
  if (!def) throw new Error('Krenko definition not found');
  return def;
}

function pingerDef(): CardDefinition {
  const name = 'Test Pinger';
  return {
    id: 'ui-test-pinger',
    name,
    manaCost: '{2}',
    cmc: 2,
    typeLine: 'Creature — Goblin',
    oracleText: '',
    power: '2',
    toughness: '2',
    colors: ['R'],
    colorIdentity: ['R'],
    keywords: [],
    isLegendary: false,
    isBasicLand: false,
    isLand: false,
    isCreature: true,
    isInstantOrSorcery: false,
    canBeCommander: false,
    layout: 'normal',
    faces: [
      { name, manaCost: '{2}', typeLine: 'Creature — Goblin', oracleText: '', power: '2', toughness: '2', colors: ['R'] },
    ],
    activatedAbilities: [
      {
        id: 'ping',
        cost: [{ type: 'mana', manaCost: '{1}{R}' }, { type: 'tap' }],
        target: 'opponent_creature',
        effects: [{ type: 'damage', amount: 2, target: 'any_creature' }],
        description: '2 de dano em criatura alvo',
      },
    ],
  };
}

describe('ability button UI state', () => {
  it('formats activation costs for the button label', () => {
    expect(formatAbilityCost({ id: 'a', cost: [{ type: 'tap' }], effects: [] })).toBe('{T}');
    expect(
      formatAbilityCost({
        id: 'b',
        cost: [{ type: 'mana', manaCost: '{1}{R}' }, { type: 'tap' }],
        effects: [],
      }),
    ).toBe('{1}{R}, {T}');
    expect(formatAbilityCost({ id: 'c', cost: [], effects: [] })).toBe('sem custo');
  });

  it('Krenko button is enabled with priority, disabled with reason when tapped/sick', () => {
    const state = makeState();
    const krenkoId = putOnBattlefield(state, 'p1', krenkoDef(state));

    let ui = getAbilityUiState(sanitizeStateForPlayer(state, 'p1'), 'p1', krenkoId, 0);
    expect(ui.blocker).toBeNull();
    expect(ui.legalTargets).toHaveLength(0);

    state.cards[krenkoId].tapped = true;
    ui = getAbilityUiState(sanitizeStateForPlayer(state, 'p1'), 'p1', krenkoId, 0);
    expect(ui.blocker).toContain('já está virada');

    state.cards[krenkoId].tapped = false;
    state.cards[krenkoId].summoningSick = true;
    ui = getAbilityUiState(sanitizeStateForPlayer(state, 'p1'), 'p1', krenkoId, 0);
    expect(ui.blocker).toContain('enjoo de invocação');

    state.cards[krenkoId].summoningSick = false;
    state.priorityPlayerId = 'p2';
    ui = getAbilityUiState(sanitizeStateForPlayer(state, 'p1'), 'p1', krenkoId, 0);
    expect(ui.blocker).toContain('prioridade');
  });

  it('targeted ability: button stays enabled and lists legal targets for the picker', () => {
    const state = makeState();
    const def = pingerDef();
    const id = putOnBattlefield(state, 'p1', def);
    const oppId = putOnBattlefield(state, 'p2', { ...def, id: 'ui-test-bear', name: 'Opp Bear', activatedAbilities: undefined });
    state.players.p1.manaPool.R = 2;

    const ui = getAbilityUiState(sanitizeStateForPlayer(state, 'p1'), 'p1', id, 0);
    expect(ui.blocker).toBeNull();
    expect(ui.legalTargets.map((t) => t.id)).toEqual([oppId]);
  });

  it('targeted ability without legal targets or mana reports the right blocker', () => {
    const state = makeState();
    const id = putOnBattlefield(state, 'p1', pingerDef());
    state.players.p1.manaPool.R = 2;

    // No opponent creature on the battlefield.
    let ui = getAbilityUiState(sanitizeStateForPlayer(state, 'p1'), 'p1', id, 0);
    expect(ui.blocker).toContain('Nenhum alvo legal');
    expect(ui.legalTargets).toHaveLength(0);

    // Legal target exists but mana is gone.
    putOnBattlefield(state, 'p2', { ...pingerDef(), id: 'ui-test-bear-2', name: 'Opp Bear', activatedAbilities: undefined });
    state.players.p1.manaPool.R = 0;
    ui = getAbilityUiState(sanitizeStateForPlayer(state, 'p1'), 'p1', id, 0);
    expect(ui.blocker).toContain('Mana insuficiente');
  });

  it('Scryfall art hydration keeps activated abilities and ETB triggers (button stays visible)', () => {
    // Regression: mergeScryfallCardData spread the fetched definition and
    // preserved effects/triggers but dropped activatedAbilities, so after
    // art hydration Krenko lost his ability and the button never rendered.
    const state = makeState();
    const krenko = Object.values(state.definitions).find((d) => d.name === 'Krenko, Mob Boss')!;
    const fetched: CardDefinition = {
      ...krenko,
      effects: undefined,
      triggers: undefined,
      activatedAbilities: undefined,
      faces: krenko.faces.map((f) => ({
        ...f,
        imageUris: { display: 'https://cards.scryfall.io/display/front/a/b/krenko.webp' },
      })),
    };
    const merged = mergeScryfallCardData(fetched, krenko);
    expect(merged.activatedAbilities).toHaveLength(1);
    expect(merged.activatedAbilities?.[0].id).toBe('krenko-make-goblins');

    const id = putOnBattlefield(state, 'p1', merged);
    const ui = getAbilityUiState(sanitizeStateForPlayer(state, 'p1'), 'p1', id, 0);
    expect(ui.blocker).toBeNull();

    // Same preservation for explicit ETB triggers (Goblin Chainwhirler).
    const chainwhirler = Object.values(STARTER_DECKS[0].definitions).find(
      (d) => d.name === 'Goblin Chainwhirler',
    )!;
    const mergedCw = mergeScryfallCardData(
      { ...chainwhirler, effects: undefined, triggers: undefined, activatedAbilities: undefined },
      chainwhirler,
    );
    expect(mergedCw.triggers?.[0].timing).toBe('etb');
  });
});
