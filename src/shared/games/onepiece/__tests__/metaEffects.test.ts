import { describe, expect, it } from 'vitest';
import { executeSafeOpBotStep, needsOpBotStep } from '../botAI.ts';
import { applyOpAction, createInitialOpState } from '../engine.ts';
import { OP_META_DECKS } from '../metaDecks.ts';
import { getEffectivePower, getOpHandCounterValue } from '../rules.ts';
import type { OpGameState, OpSavedDeck } from '../types.ts';

function setup(deckA: OpSavedDeck, deckB: OpSavedDeck): OpGameState {
  let state = createInitialOpState({
    seats: [
      { playerId: 'p1', name: 'P1', isBot: false, isHost: true, ready: true, connected: true },
      { playerId: 'p2', name: 'P2', isBot: false, isHost: false, ready: true, connected: true },
    ],
    decksByPlayerId: { p1: deckA, p2: deckB },
    mode: 'multiplayer',
    now: 1000,
    rng: () => 0.35,
  });
  state = applyOpAction(state, 'p1', { type: 'keep_hand' }).state;
  state = applyOpAction(state, 'p2', { type: 'keep_hand' }).state;
  return state;
}

function inject(
  state: OpGameState,
  ownerId: string,
  instanceId: string,
  deck: OpSavedDeck,
  code: string,
  zone: 'hand' | 'characters' | 'stage',
  playedOnTurn = 0,
): void {
  state.definitions[code] = deck.definitions[code];
  state.cards[instanceId] = {
    instanceId,
    code,
    ownerId,
    zone,
    rested: false,
    attachedDon: 0,
    playedOnTurn,
    tempPowerMod: 0,
    battlePowerMod: 0,
    activatedThisTurn: [],
  };
  state.players[ownerId].zones[zone].push(instanceId);
}

const [buggy, rocks, luffy, franky, enel] = OP_META_DECKS;

describe('One Piece meta mechanics', () => {
  it('Enel plays with a 6-card DON!! deck and refills from the second turn', () => {
    let state = setup(enel, buggy);
    expect(state.players.p1.donDeckSize).toBe(6);
    expect(state.players.p1.donDeckCount).toBe(5); // turno 1: +1 DON!!
    expect(state.players.p2.donDeckSize).toBe(10);

    // Primeiro turno: efeito do Líder ainda não pode (só do 2º em diante).
    const leaderId = state.players.p1.zones.leader[0];
    const early = applyOpAction(state, 'p1', {
      type: 'activate_effect',
      cardInstanceId: leaderId,
    });
    expect(early.ok).toBe(false);

    // Avança até o segundo turno do Enel (turno 3 da partida).
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    state = applyOpAction(state, 'p2', { type: 'pass_turn' }).state;
    expect(state.activePlayerId).toBe('p1');
    expect(state.players.p1.turnsTaken).toBe(2);
    inject(state, 'p1', 'enel-char', enel, 'OP15-061', 'characters');
    const donBefore = state.players.p1.activeDon + state.players.p1.restedDon;
    const res = applyOpAction(state, 'p1', {
      type: 'activate_effect',
      cardInstanceId: leaderId,
    });
    expect(res.ok).toBe(true);
    state = res.state;
    // +1 ativo e até 4 virados anexados no Character.
    expect(state.cards['enel-char'].attachedDon).toBeGreaterThan(0);
    expect(state.players.p1.activeDon).toBeGreaterThanOrEqual(1);
    expect(
      state.players.p1.activeDon +
        state.players.p1.restedDon +
        state.cards['enel-char'].attachedDon,
    ).toBeGreaterThan(donBefore);
  });

  it('Franky: Stages in hand have +3000 Counter and leader plays a Stage with DON!! -1', () => {
    let state = setup(franky, buggy);
    const stageDef = franky.definitions['OP18-075'];
    expect(getOpHandCounterValue(state, 'p1', stageDef)).toBe(3000);
    expect(getOpHandCounterValue(state, 'p2', stageDef)).toBe(0);

    inject(state, 'p1', 'franky-stage', franky, 'OP18-075', 'hand');
    state.players.p1.activeDon = 3;
    const leaderId = state.players.p1.zones.leader[0];
    const res = applyOpAction(state, 'p1', {
      type: 'activate_effect',
      cardInstanceId: leaderId,
      targetInstanceId: 'franky-stage',
    });
    expect(res.ok).toBe(true);
    state = res.state;
    expect(state.players.p1.zones.stage).toContain('franky-stage');
    // DON!! -1 devolveu 1 ao DON!! deck; Stage comprou 1 e adicionou DON!! virado.
    expect(state.players.p1.restedDon).toBeGreaterThanOrEqual(1);
  });

  it('Buggy leader rests 5 DON!! and trashes 1 to play a Cross Guild Character', () => {
    let state = setup(buggy, rocks);
    inject(state, 'p1', 'buggy-big', buggy, 'OP09-051', 'hand');
    state.players.p1.activeDon = 5;
    const leaderId = state.players.p1.zones.leader[0];
    const handBefore = state.players.p1.zones.hand.length;
    const res = applyOpAction(state, 'p1', {
      type: 'activate_effect',
      cardInstanceId: leaderId,
      targetInstanceId: 'buggy-big',
    });
    expect(res.ok).toBe(true);
    state = res.state;
    expect(state.players.p1.activeDon).toBe(0);
    expect(state.players.p1.restedDon).toBe(5);
    // Jogou o Buggy custo 10 de graça; sem 5 Characters custo 5+, ele
    // mesmo vai ao fundo do deck (efeito dele).
    expect(state.players.p1.zones.characters).not.toContain('buggy-big');
    expect(state.players.p1.zones.deck).toContain('buggy-big');
    expect(state.players.p1.zones.hand.length).toBe(handBefore - 2);
  });

  it('OP05-119 Luffy takes an extra turn after DON!! -10', () => {
    let state = setup(luffy, buggy);
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    state = applyOpAction(state, 'p2', { type: 'pass_turn' }).state;
    inject(state, 'p1', 'luffy-10', luffy, 'OP05-119', 'hand');
    inject(state, 'p1', 'luffy-other', luffy, 'EB04-002', 'characters');
    state.players.p1.activeDon = 10;
    state.players.p1.restedDon = 0;
    state.players.p1.donDeckCount = 0;
    const turnBefore = state.turnNumber;
    const res = applyOpAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'luffy-10',
    });
    expect(res.ok).toBe(true);
    state = res.state;
    expect(state.players.p1.donDeckCount).toBe(10);
    expect(state.players.p1.zones.characters).toContain('luffy-10');
    expect(state.players.p1.zones.deck).toContain('luffy-other');

    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    // Turno extra: continua sendo o p1, com Refresh/DON!! novos.
    expect(state.activePlayerId).toBe('p1');
    expect(state.turnNumber).toBe(turnBefore + 1);
    expect(state.players.p1.activeDon).toBeGreaterThanOrEqual(2);
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    expect(state.activePlayerId).toBe('p2');
  });

  it('Counter Events respect target restrictions and DON!! -2 cost', () => {
    let state = setup(buggy, enel);
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    // p2 (Enel) ataca o Líder do p1 com o Líder dele.
    const enelLeader = state.players.p2.zones.leader[0];
    const buggyLeader = state.players.p1.zones.leader[0];
    state = applyOpAction(state, 'p2', {
      type: 'declare_attack',
      attackerInstanceId: enelLeader,
      targetInstanceId: buggyLeader,
    }).state;
    if (state.pendingBattle?.step === 'blocker') {
      state = applyOpAction(state, 'p1', { type: 'declare_blocker', blockerInstanceId: null }).state;
    }
    expect(state.pendingBattle?.step).toBe('counter');
    // El Thor só dá Counter para [Enel]: alvo é o Buggy -> recusado.
    inject(state, 'p1', 'el-thor', enel, 'OP15-075', 'hand');
    state.players.p1.activeDon = 5;
    const refused = applyOpAction(state, 'p1', { type: 'use_counter', cardInstanceId: 'el-thor' });
    expect(refused.ok).toBe(false);
    // Gum-Gum Giant: custo 1 + DON!! -2, +4000 e compra 2.
    inject(state, 'p1', 'gum-gum', luffy, 'OP09-078', 'hand');
    const handBefore = state.players.p1.zones.hand.length;
    const ok = applyOpAction(state, 'p1', { type: 'use_counter', cardInstanceId: 'gum-gum' });
    expect(ok.ok).toBe(true);
    state = ok.state;
    expect(state.pendingBattle?.counterPowerAdded).toBe(4000);
    expect(state.players.p1.zones.hand.length).toBe(handBefore - 1 - 1 + 2);
  });

  it('Iceburg searches up to 2 cards (Stage or Water Seven)', () => {
    let state = setup(franky, buggy);
    // Topo do deck: Stage + Water Seven + lixo.
    const deck = state.players.p1.zones.deck;
    const mk = (id: string, code: string) => {
      state.definitions[code] = franky.definitions[code];
      state.cards[id] = {
        instanceId: id, code, ownerId: 'p1', zone: 'deck', rested: false,
        attachedDon: 0, playedOnTurn: 0, tempPowerMod: 0, battlePowerMod: 0,
      };
      deck.push(id);
    };
    mk('top-stage', 'OP18-075');
    mk('top-w7', 'OP18-072');
    inject(state, 'p1', 'iceburg', franky, 'OP18-061', 'hand');
    state.players.p1.activeDon = 2;
    state = applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: 'iceburg' }).state;
    expect(state.pendingSearch?.picksRemaining).toBe(2);
    state = applyOpAction(state, 'p1', {
      type: 'resolve_search',
      chosenCardInstanceId: 'top-w7',
    }).state;
    expect(state.pendingSearch?.picksRemaining).toBe(1);
    state = applyOpAction(state, 'p1', {
      type: 'resolve_search',
      chosenCardInstanceId: 'top-stage',
    }).state;
    expect(state.pendingSearch).toBeNull();
    expect(state.players.p1.zones.hand).toContain('top-stage');
    expect(state.players.p1.zones.hand).toContain('top-w7');
  });

  it('Enel OP15-118 gains +2000 and cannot be removed by opponent effects at 6 DON!!', () => {
    let state = setup(enel, buggy);
    inject(state, 'p1', 'enel-118', enel, 'OP15-118', 'characters');
    const def = enel.definitions['OP15-118'];
    expect(getEffectivePower(state, state.cards['enel-118'], def)).toBe(10000);
    // Gloriosa do oponente (fundo do deck custo <= 5) nem alcança custo 6;
    // Buggy OP09-051 (sem teto) não pode mirar o Enel protegido.
    inject(state, 'p2', 'buggy-051', buggy, 'OP09-051', 'hand');
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    state.players.p2.activeDon = 10;
    state = applyOpAction(state, 'p2', {
      type: 'play_card',
      cardInstanceId: 'buggy-051',
      targetInstanceId: 'enel-118',
    }).state;
    expect(state.players.p1.zones.characters).toContain('enel-118');
  });
});

describe('One Piece meta bot simulation', () => {
  it('plays complete games between all meta decks', () => {
    for (let i = 0; i < OP_META_DECKS.length; i++) {
      const deckA = OP_META_DECKS[i];
      const deckB = OP_META_DECKS[(i + 1) % OP_META_DECKS.length];
      let seed = 2000 + i * 977;
      const rng = () => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
      };
      let state = createInitialOpState({
        seats: [
          { playerId: 'bot-a', name: 'Bot A', isBot: true, isHost: true, ready: true, connected: true },
          { playerId: 'bot-b', name: 'Bot B', isBot: true, isHost: false, ready: true, connected: true },
        ],
        decksByPlayerId: { 'bot-a': deckA, 'bot-b': deckB },
        mode: 'bots',
        now: 1000,
        rng,
      });
      let steps = 0;
      while (!state.winnerId && steps < 4000) {
        const check = needsOpBotStep(state);
        if (!check.shouldAct || !check.botId) break;
        state = executeSafeOpBotStep(state, check.botId, 2000 + steps, rng).state;
        steps++;
      }
      expect(state.winnerId, `${deckA.name} vs ${deckB.name} after ${steps} steps`).toBeTruthy();
    }
  });
});
