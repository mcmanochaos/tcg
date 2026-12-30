import { describe, expect, it } from 'vitest';
import { executeSafeOpBotStep } from '../botAI.ts';
import { applyOpAction, createInitialOpState, sanitizeOpStateForPlayer } from '../engine.ts';
import { OP_STARTER_DECKS } from '../starterDecks.ts';
import type { OpCardDefinition, OpGameState } from '../types.ts';

function createMatch(options?: { p2Bot?: boolean; mode?: 'multiplayer' | 'bots' | 'goldfish' }): OpGameState {
  const isGoldfish = options?.mode === 'goldfish';
  return createInitialOpState({
    seats: isGoldfish
      ? [{ playerId: 'p1', name: 'Luffy', isBot: false, isHost: true, ready: true, connected: true }]
      : [
          { playerId: 'p1', name: 'Luffy', isBot: false, isHost: true, ready: true, connected: true },
          {
            playerId: 'p2',
            name: 'Kid',
            isBot: Boolean(options?.p2Bot),
            isHost: false,
            ready: true,
            connected: true,
          },
        ],
    decksByPlayerId: isGoldfish
      ? { p1: OP_STARTER_DECKS[0] }
      : { p1: OP_STARTER_DECKS[0], p2: OP_STARTER_DECKS[1] },
    mode: options?.mode,
    now: 1000,
    rng: () => 0.42,
  });
}

function keepBoth(state: OpGameState): OpGameState {
  state = applyOpAction(state, 'p1', { type: 'keep_hand' }).state;
  if (state.players.p2 && !state.players.p2.mulliganResolved) {
    state = applyOpAction(state, 'p2', { type: 'keep_hand' }).state;
  }
  return state;
}

function injectHandCard(state: OpGameState, ownerId: string, instanceId: string, def: OpCardDefinition): void {
  state.definitions[def.code] = def;
  state.cards[instanceId] = {
    instanceId,
    code: def.code,
    ownerId,
    zone: 'hand',
    rested: false,
    attachedDon: 0,
    playedOnTurn: 0,
    tempPowerMod: 0,
    battlePowerMod: 0,
  };
  state.players[ownerId].zones.hand.push(instanceId);
}

/** Deixa só `keep` cartas no deck; o resto vai pro Trash. */
function shrinkDeck(state: OpGameState, playerId: string, keep: number): void {
  const player = state.players[playerId];
  const kept = player.zones.deck.slice(-keep);
  for (const cid of player.zones.deck) {
    if (kept.includes(cid)) continue;
    state.cards[cid].zone = 'trash';
    player.zones.trash.push(cid);
  }
  player.zones.deck = kept;
}

const drawOneChar: OpCardDefinition = {
  code: 'TEST-DRAW1',
  name: 'Test Drawer',
  category: 'character',
  colors: ['Red'],
  cost: 0,
  power: 1000,
  traits: ['Test'],
  keywords: [],
  effectText: '[On Play] Draw 1 card.',
  abilities: [{ id: 'test-draw', timing: 'on_play', effects: [{ type: 'draw', count: 1 }] }],
};

const searchChar: OpCardDefinition = {
  code: 'TEST-SEARCH',
  name: 'Test Searcher',
  category: 'character',
  colors: ['Red'],
  cost: 0,
  power: 1000,
  traits: ['Test'],
  keywords: [],
  effectText: '[On Play] Look at 5 cards from the top of your deck; add 1 to your hand.',
  abilities: [{ id: 'test-search', timing: 'on_play', effects: [{ type: 'search_top', count: 5 }] }],
};

describe('One Piece — mulligan oficial, deck-out ao zerar e undo com dono', () => {
  it('setup: compra 5, mulligan antes da Vida e do DON!! do turno 1', () => {
    let state = createMatch();
    expect(state.players.p1.zones.hand).toHaveLength(5);
    expect(state.players.p1.zones.life).toHaveLength(0);
    expect(state.players.p1.zones.deck).toHaveLength(45);
    expect(state.players.p1.activeDon).toBe(0);
    expect(state.players.p2.zones.life).toHaveLength(0);

    // Ações de jogo travadas até decidir o mulligan.
    expect(applyOpAction(state, 'p1', { type: 'pass_turn' }).ok).toBe(false);
    const handCard = state.players.p1.zones.hand[0];
    expect(applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: handCard }).ok).toBe(false);

    const res = applyOpAction(state, 'p1', { type: 'mulligan' });
    expect(res.ok).toBe(true);
    state = res.state;
    expect(state.players.p1.zones.hand).toHaveLength(5);
    expect(state.players.p1.zones.life).toHaveLength(5);
    expect(state.players.p1.zones.deck).toHaveLength(40);
    expect(state.players.p1.activeDon).toBe(1);
    expect(state.players.p1.donDeckCount).toBe(9);

    // Só 1 mulligan.
    expect(applyOpAction(state, 'p1', { type: 'mulligan' }).ok).toBe(false);
    expect(applyOpAction(state, 'p1', { type: 'keep_hand' }).ok).toBe(false);
  });

  it('segundo jogador tem janela própria mesmo se o primeiro já jogou e passou', () => {
    let state = createMatch();
    state = applyOpAction(state, 'p1', { type: 'keep_hand' }).state;
    expect(state.players.p2.zones.life).toHaveLength(0);

    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    expect(state.turnNumber).toBe(2);
    expect(state.activePlayerId).toBe('p2');
    // Início do turno do p2 aguardando: sem compra e sem DON!! ainda.
    expect(state.players.p2.zones.hand).toHaveLength(5);
    expect(state.players.p2.activeDon).toBe(0);
    expect(applyOpAction(state, 'p2', { type: 'pass_turn' }).ok).toBe(false);

    const res = applyOpAction(state, 'p2', { type: 'mulligan' });
    expect(res.ok).toBe(true);
    state = res.state;
    expect(state.players.p2.zones.life).toHaveLength(5);
    // Mão nova (5) + compra do turno (1); DON!! do turno dele (2).
    expect(state.players.p2.zones.hand).toHaveLength(6);
    expect(state.players.p2.activeDon).toBe(2);
    expect(state.players.p2.zones.deck).toHaveLength(39);
  });

  it('segundo jogador pode decidir antes do primeiro', () => {
    let state = createMatch();
    state = applyOpAction(state, 'p2', { type: 'keep_hand' }).state;
    expect(state.players.p2.zones.life).toHaveLength(5);
    expect(state.players.p1.zones.life).toHaveLength(0);
    expect(state.players.p1.activeDon).toBe(0);

    state = applyOpAction(state, 'p1', { type: 'keep_hand' }).state;
    expect(state.players.p1.zones.life).toHaveLength(5);
    expect(state.players.p1.activeDon).toBe(1);
  });

  it('bot mantém a mão e já entra com a Vida colocada', () => {
    const state = createMatch({ p2Bot: true, mode: 'bots' });
    expect(state.players.p2.mulliganResolved).toBe(true);
    expect(state.players.p2.zones.life).toHaveLength(5);
    expect(state.players.p1.zones.life).toHaveLength(0);
  });

  it('deck-out: efeito que compra a última carta perde na hora', () => {
    let state = keepBoth(createMatch());
    shrinkDeck(state, 'p1', 1);
    injectHandCard(state, 'p1', 'p1-drawer', drawOneChar);
    const res = applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: 'p1-drawer' });
    expect(res.ok).toBe(true);
    expect(res.state.players.p1.zones.deck).toHaveLength(0);
    expect(res.state.winnerId).toBe('p2');
    expect(res.state.players.p1.eliminated).toBe(true);
  });

  it('deck-out: busca que escolhe a última carta do deck perde ao resolver', () => {
    let state = keepBoth(createMatch());
    shrinkDeck(state, 'p1', 1);
    const lastCardId = state.players.p1.zones.deck[0];
    injectHandCard(state, 'p1', 'p1-searcher', searchChar);
    state = applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: 'p1-searcher' }).state;
    expect(state.pendingSearch?.cardIds).toEqual([lastCardId]);
    expect(state.winnerId).toBeNull();

    const res = applyOpAction(state, 'p1', { type: 'resolve_search', chosenCardInstanceId: lastCardId });
    expect(res.ok).toBe(true);
    expect(res.state.players.p1.zones.deck).toHaveLength(0);
    expect(res.state.winnerId).toBe('p2');
  });

  it('deck-out não dispara durante o setup (antes da Vida)', () => {
    let state = createMatch();
    shrinkDeck(state, 'p1', 0);
    // Sem Vida colocada, deck zerado em setup não declara derrota;
    // a decisão de mulligan segue possível.
    const res = applyOpAction(state, 'p1', { type: 'keep_hand' });
    expect(res.ok).toBe(true);
    state = res.state;
    expect(state.winnerId).toBeNull();
  });

  it('undo multiplayer: só a própria última ação; oponente não desfaz', () => {
    let state = keepBoth(createMatch());
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    expect(state.activePlayerId).toBe('p2');

    expect(sanitizeOpStateForPlayer(state, 'p1').canUndo).toBe(true);
    expect(sanitizeOpStateForPlayer(state, 'p2').canUndo).toBe(false);

    const oppUndo = applyOpAction(state, 'p2', { type: 'undo' });
    expect(oppUndo.ok).toBe(false);
    expect(oppUndo.state.activePlayerId).toBe('p2');

    const ownUndo = applyOpAction(state, 'p1', { type: 'undo' });
    expect(ownUndo.ok).toBe(true);
    expect(ownUndo.state.activePlayerId).toBe('p1');
    expect(ownUndo.state.turnNumber).toBe(1);
  });

  it('undo multiplayer: não desfaz o fim da partida', () => {
    let state = keepBoth(createMatch());
    state = applyOpAction(state, 'p1', { type: 'concede' }).state;
    expect(state.winnerId).toBe('p2');
    expect(applyOpAction(state, 'p1', { type: 'undo' }).ok).toBe(false);
    expect(applyOpAction(state, 'p2', { type: 'undo' }).ok).toBe(false);
    expect(sanitizeOpStateForPlayer(state, 'p1').canUndo).toBe(false);
  });

  it('undo local contra bot segue livre (sandbox)', () => {
    let state = createMatch({ p2Bot: true, mode: 'bots' });
    state = applyOpAction(state, 'p1', { type: 'keep_hand' }).state;
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    const botStep = executeSafeOpBotStep(state, 'p2');
    state = botStep.state;
    // Mesmo a última ação sendo do bot, o humano desfaz no modo local.
    const res = applyOpAction(state, 'p1', { type: 'undo' });
    expect(res.ok).toBe(true);
  });
});
