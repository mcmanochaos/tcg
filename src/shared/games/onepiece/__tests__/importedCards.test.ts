import { describe, expect, it } from 'vitest';
import {
  createFallbackOpCardDefinition,
  parseOpKeywords,
  parseRawOpCard,
} from '../cardCatalog.ts';
import { applyOpAction, createInitialOpState } from '../engine.ts';
import { validateOpSavedDeck } from '../rules.ts';
import { OP_STARTER_DECKS } from '../starterDecks.ts';
import type { OpCardDefinition, OpGameState, OpSavedDeck } from '../types.ts';

function setupMatch(): OpGameState {
  const state = createInitialOpState({
    seats: [
      { playerId: 'p1', name: 'Luffy', isBot: false, isHost: true, ready: true, connected: true },
      { playerId: 'p2', name: 'Kid', isBot: false, isHost: false, ready: true, connected: true },
    ],
    decksByPlayerId: { p1: OP_STARTER_DECKS[0], p2: OP_STARTER_DECKS[1] },
    mode: 'multiplayer',
    now: 1000,
    rng: () => 0.42,
  });
  state.turnNumber = 3;
  state.activePlayerId = 'p1';
  state.phase = 'main';
  state.players.p1.mulliganResolved = true;
  state.players.p2.mulliganResolved = true;
  state.players.p1.lifePlaced = true;
  state.players.p2.lifePlaced = true;
  return state;
}

function inject(
  state: OpGameState,
  ownerId: string,
  instanceId: string,
  def: OpCardDefinition,
  zone: 'hand' | 'life',
): void {
  state.definitions[def.code] = def;
  state.cards[instanceId] = {
    instanceId,
    code: def.code,
    ownerId,
    zone,
    rested: false,
    attachedDon: 0,
    playedOnTurn: 0,
    tempPowerMod: 0,
    battlePowerMod: 0,
  };
  state.players[ownerId].zones[zone].push(instanceId);
}

/** p1 Líder ataca p2 Líder; devolve o estado já na janela de Counter. */
function attackLeader(state: OpGameState): OpGameState {
  const attackerId = state.players.p1.zones.leader[0];
  const targetId = state.players.p2.zones.leader[0];
  const res = applyOpAction(
    state,
    'p1',
    { type: 'declare_attack', attackerInstanceId: attackerId, targetInstanceId: targetId },
    2000,
  );
  expect(res.ok, res.error).toBe(true);
  expect(res.state.pendingBattle?.step).toBe('counter');
  return res.state;
}

const RADICAL_BEAM_TEXT =
  '[Counter] Up to 1 of your Leader or Character cards gains +2000 power during this battle. '
  + 'Then, if you have 2 or less Life cards, that card gains an additional +2000 power.';

describe('One Piece — cartas importadas (itens graves 1 e 2)', () => {
  it('deriva counterEventPower do texto real da API e nunca usa counter_amount em Event', () => {
    const def = parseRawOpCard({
      card_set_id: 'OP01-029',
      card_name: 'Radical Beam!!',
      card_type: 'Event',
      card_color: 'Red',
      card_cost: '1',
      card_power: null,
      counter_amount: 2000,
      card_text: RADICAL_BEAM_TEXT,
    });
    expect(def.counterEventPower).toBe(2000);
    expect(def.counter).toBeUndefined();
  });

  it('Event [Counter] importado funciona na janela pagando o custo em DON!! ativo', () => {
    let state = setupMatch();
    const def = parseRawOpCard({
      card_set_id: 'OP01-029',
      card_name: 'Radical Beam!!',
      card_type: 'Event',
      card_color: 'Red',
      card_cost: '1',
      counter_amount: null,
      card_text: RADICAL_BEAM_TEXT,
    });
    inject(state, 'p2', 'counter-ev', def, 'hand');
    state.players.p2.activeDon = 1;
    state.players.p2.restedDon = 0;
    state = attackLeader(state);

    const res = applyOpAction(state, 'p2', { type: 'use_counter', cardInstanceId: 'counter-ev' }, 3000);
    expect(res.ok, res.error).toBe(true);
    expect(res.state.players.p2.activeDon).toBe(0);
    expect(res.state.players.p2.restedDon).toBe(1);
    expect(res.state.pendingBattle?.counterPowerAdded).toBe(2000);
    expect(res.state.players.p2.zones.trash).toContain('counter-ev');
    expect(res.state.players.p2.zones.hand).not.toContain('counter-ev');
  });

  it('Event [Counter] sem DON!! ativo é recusado e fica na mão (nada de descarte gratuito)', () => {
    let state = setupMatch();
    const def = parseRawOpCard({
      card_set_id: 'OP01-029',
      card_name: 'Radical Beam!!',
      card_type: 'Event',
      card_color: 'Red',
      card_cost: '1',
      counter_amount: 2000,
      card_text: RADICAL_BEAM_TEXT,
    });
    inject(state, 'p2', 'counter-ev', def, 'hand');
    state.players.p2.activeDon = 0;
    state = attackLeader(state);

    const res = applyOpAction(state, 'p2', { type: 'use_counter', cardInstanceId: 'counter-ev' }, 3000);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('DON!! insuficiente');
    expect(state.players.p2.zones.hand).toContain('counter-ev');
  });

  it('Event [Main] importado sem efeito mapeado pode ser jogado pagando o custo (inerte, legal)', () => {
    const state = setupMatch();
    const def = parseRawOpCard({
      card_set_id: 'OP99-001',
      card_name: 'Evento Importado',
      card_type: 'Event',
      card_color: 'Red',
      card_cost: '2',
      counter_amount: null,
      card_text: '[Main] Draw 1 card. Then, trash 1 card from your hand.',
    });
    inject(state, 'p1', 'main-ev', def, 'hand');
    state.players.p1.activeDon = 3;
    state.players.p1.restedDon = 0;

    const res = applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: 'main-ev' }, 3000);
    expect(res.ok, res.error).toBe(true);
    expect(res.state.players.p1.activeDon).toBe(1);
    expect(res.state.players.p1.restedDon).toBe(2);
    expect(res.state.players.p1.zones.trash).toContain('main-ev');
  });

  it('Event só de [Counter] continua recusado na Main', () => {
    const state = setupMatch();
    const def = parseRawOpCard({
      card_set_id: 'OP01-029',
      card_name: 'Radical Beam!!',
      card_type: 'Event',
      card_color: 'Red',
      card_cost: '1',
      counter_amount: null,
      card_text: RADICAL_BEAM_TEXT,
    });
    inject(state, 'p1', 'counter-ev', def, 'hand');
    state.players.p1.activeDon = 3;

    const res = applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: 'counter-ev' }, 3000);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('[Counter]');
  });

  it('Trigger sem efeito mapeado não abre janela: a carta vai pra mão, nunca pro Trash', () => {
    let state = setupMatch();
    const def = parseRawOpCard({
      card_set_id: 'OP03-108',
      card_name: 'Charlotte Cracker',
      card_type: 'Character',
      card_color: 'Yellow',
      card_cost: '4',
      card_power: '5000',
      counter_amount: 1000,
      card_text:
        '[DON!! x1] If you have less Life cards than your opponent, this Character gains [Double Attack] and +1000 power. '
        + '[Trigger] You may trash 1 card from your hand: Play this card.',
    });
    expect(def.triggerEffects).toBeUndefined();
    inject(state, 'p2', 'life-trig', def, 'life');
    state.players.p2.zones.life = ['life-trig'];
    state = attackLeader(state);

    const res = applyOpAction(state, 'p2', { type: 'pass_counter' }, 3000);
    expect(res.ok, res.error).toBe(true);
    expect(res.state.pendingBattle).toBeNull();
    expect(res.state.players.p2.zones.hand).toContain('life-trig');
    expect(res.state.players.p2.zones.trash).not.toContain('life-trig');
  });

  it('resolve_trigger activate=true sem efeito também manda pra mão (defesa em profundidade)', () => {
    const state = setupMatch();
    const def = parseRawOpCard({
      card_set_id: 'OP03-108',
      card_name: 'Charlotte Cracker',
      card_type: 'Character',
      card_color: 'Yellow',
      card_cost: '4',
      card_power: '5000',
      counter_amount: 1000,
      card_text: '[Trigger] You may trash 1 card from your hand: Play this card.',
    });
    inject(state, 'p2', 'life-trig', def, 'life');
    state.pendingBattle = {
      attackerPlayerId: 'p1',
      defenderPlayerId: 'p2',
      attackerInstanceId: state.players.p1.zones.leader[0],
      targetInstanceId: state.players.p2.zones.leader[0],
      step: 'trigger',
      blockerDeclaredId: null,
      counterPowerAdded: 0,
      counterCardsUsed: [],
      triggerCardInstanceId: 'life-trig',
      remainingDamageHits: 0,
      banish: false,
    };

    const res = applyOpAction(state, 'p2', { type: 'resolve_trigger', activate: true }, 3000);
    expect(res.ok, res.error).toBe(true);
    expect(res.state.players.p2.zones.hand).toContain('life-trig');
    expect(res.state.players.p2.zones.trash).not.toContain('life-trig');
  });

  it('[Trigger] Play this card. derivado entra em jogo ao ativar', () => {
    let state = setupMatch();
    const def = parseRawOpCard({
      card_set_id: 'ST07-007',
      card_name: 'Charlotte Brulee',
      card_type: 'Character',
      card_color: 'Yellow',
      card_cost: '3',
      card_power: '1000',
      counter_amount: 1000,
      card_text:
        '[Blocker] (After your opponent declares an attack, you may rest this card to make it the new target of the attack.) '
        + '[Trigger] Play this card.',
    });
    expect(def.keywords).toEqual(['blocker']);
    expect(def.triggerEffects).toEqual([{ type: 'play_self' }]);
    inject(state, 'p2', 'life-trig', def, 'life');
    state.players.p2.zones.life = ['life-trig'];
    state = attackLeader(state);

    const hit = applyOpAction(state, 'p2', { type: 'pass_counter' }, 3000);
    expect(hit.ok, hit.error).toBe(true);
    expect(hit.state.pendingBattle?.step).toBe('trigger');

    const res = applyOpAction(hit.state, 'p2', { type: 'resolve_trigger', activate: true }, 4000);
    expect(res.ok, res.error).toBe(true);
    expect(res.state.players.p2.zones.characters).toContain('life-trig');
    expect(res.state.players.p2.zones.trash).not.toContain('life-trig');
    expect(res.state.players.p2.zones.hand).not.toContain('life-trig');
  });

  it('[Trigger] Draw 1 card. derivado de Event [Counter] também funciona', () => {
    const def = parseRawOpCard({
      card_set_id: 'OP99-002',
      card_name: 'Counter com Trigger',
      card_type: 'Event',
      card_color: 'Red',
      card_cost: '1',
      counter_amount: null,
      card_text:
        '[Counter] Up to 1 of your Leader or Character cards gains +2000 power during this battle. '
        + '[Trigger] Draw 1 card.',
    });
    expect(def.counterEventPower).toBe(2000);
    expect(def.triggerEffects).toEqual([{ type: 'draw', count: 1 }]);
  });

  it('keyword por menção não é aplicada; keyword própria no início é', () => {
    expect(parseOpKeywords('[DON!! x2] This Character gains [Rush].')).toEqual([]);
    expect(parseOpKeywords('[When Attacking] Your opponent cannot activate [Blocker].')).toEqual([]);
    expect(parseOpKeywords("[Trigger] K.O. up to 1 of your opponent's [Blocker] Characters with a cost of 3 or less.")).toEqual([]);
    expect(parseOpKeywords('[On Play] Give up to 1 of your Characters [Rush] during this turn.')).toEqual([]);
    expect(parseOpKeywords('[Blocker] (After your opponent declares an attack, you may rest this card.)')).toEqual(['blocker']);
    expect(parseOpKeywords('[Rush] (This card can attack on the turn in which it is played.)')).toEqual(['rush']);
    expect(parseOpKeywords('[Rush] [Banish] (When this card deals damage, the target card is trashed.)')).toEqual(['rush', 'banish']);
    expect(parseOpKeywords('[Double Attack] (This card deals 2 damage.)')).toEqual(['double_attack']);
  });

  it('deck inválido é recusado na validação e ao iniciar partida; válido continua ok', () => {
    const starter = OP_STARTER_DECKS[0];
    expect(validateOpSavedDeck(starter).valid).toBe(true);

    const validCustom: OpSavedDeck = {
      ...starter,
      id: 'custom-valid',
      name: 'Custom válido',
      isStarter: false,
    };
    expect(validateOpSavedDeck(validCustom).valid).toBe(true);
    expect(() =>
      createInitialOpState({
        seats: [{ playerId: 'p1', name: 'Luffy', isBot: false, isHost: true, ready: true, connected: true }],
        decksByPlayerId: { p1: validCustom },
        mode: 'goldfish',
        now: 1000,
        rng: () => 0.42,
      }),
    ).not.toThrow();

    // Tamanho errado + cópias demais
    const wrongSize: OpSavedDeck = {
      ...starter,
      id: 'custom-bad-size',
      entries: starter.entries.map((e, i) => (i === 0 ? { ...e, quantity: 6 } : e)),
    };
    const sizeVal = validateOpSavedDeck(wrongSize);
    expect(sizeVal.valid).toBe(false);
    expect(sizeVal.issues.some((i) => i.code === 'too_many_copies')).toBe(true);
    expect(sizeVal.issues.some((i) => i.code === 'deck_size')).toBe(true);
    expect(() =>
      createInitialOpState({
        seats: [{ playerId: 'p1', name: 'Luffy', isBot: false, isHost: true, ready: true, connected: true }],
        decksByPlayerId: { p1: wrongSize },
        mode: 'goldfish',
        now: 1000,
      }),
    ).toThrow(/inválido/);

    // Carta desconhecida (sem definição) não é ignorada em silêncio
    const unknown: OpSavedDeck = {
      ...starter,
      id: 'custom-unknown',
      entries: [
        ...starter.entries.slice(0, -1),
        { code: 'OP99-999', quantity: starter.entries[starter.entries.length - 1].quantity },
      ],
    };
    const unknownVal = validateOpSavedDeck(unknown);
    expect(unknownVal.valid).toBe(false);
    expect(unknownVal.issues.some((i) => i.code === 'missing_definition' && i.cardCode === 'OP99-999')).toBe(true);

    // Carta em modo texto/offline (fallback) é erro visível
    const fallbackDef = createFallbackOpCardDefinition('OP99-998', 'Carta Misteriosa');
    const fallbackDeck: OpSavedDeck = {
      ...starter,
      id: 'custom-fallback',
      entries: [
        ...starter.entries.slice(0, -1),
        { code: 'OP99-998', quantity: starter.entries[starter.entries.length - 1].quantity },
      ],
      definitions: { ...starter.definitions, 'OP99-998': fallbackDef },
    };
    const fallbackVal = validateOpSavedDeck(fallbackDeck);
    expect(fallbackVal.valid).toBe(false);
    expect(fallbackVal.issues.some((i) => i.code === 'unknown_card' && i.cardCode === 'OP99-998')).toBe(true);

    // Líder no deck principal
    const leaderInDeck: OpSavedDeck = {
      ...starter,
      id: 'custom-leader-in-deck',
      entries: [
        { code: starter.leaderCode, quantity: 1 },
        ...starter.entries.slice(0, -1),
        {
          code: starter.entries[starter.entries.length - 1].code,
          quantity: starter.entries[starter.entries.length - 1].quantity - 1,
        },
      ],
    };
    const leaderVal = validateOpSavedDeck(leaderInDeck);
    expect(leaderVal.valid).toBe(false);
    expect(leaderVal.issues.some((i) => i.code === 'leader_in_deck')).toBe(true);
  });
});
