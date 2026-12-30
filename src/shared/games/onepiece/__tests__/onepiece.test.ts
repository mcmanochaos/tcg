import { describe, expect, it } from 'vitest';
import { executeSafeOpBotStep, needsOpBotStep } from '../botAI.ts';
import { applyOpAction, createInitialOpState, sanitizeOpStateForPlayer } from '../engine.ts';
import { canCardAttack, getEffectivePower, validateOpDeck } from '../rules.ts';
import { OP_STARTER_DECKS } from '../starterDecks.ts';
import type { OpCardDefinition, OpGameState } from '../types.ts';

function setupOpMatch(options?: { p2Bot?: boolean; mode?: 'multiplayer' | 'bots' | 'goldfish' }): OpGameState {
  const isGoldfish = options?.mode === 'goldfish';
  const seats = isGoldfish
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
      ];
  let state = createInitialOpState({
    seats,
    decksByPlayerId: isGoldfish
      ? { p1: OP_STARTER_DECKS[0] }
      : { p1: OP_STARTER_DECKS[0], p2: OP_STARTER_DECKS[1] },
    mode: options?.mode,
    now: 1000,
    rng: () => 0.42,
  });
  // Setup oficial: decidir mulligan (manter) coloca a Vida e inicia o turno 1.
  state = applyOpAction(state, 'p1', { type: 'keep_hand' }).state;
  if (!isGoldfish && !options?.p2Bot) {
    state = applyOpAction(state, 'p2', { type: 'keep_hand' }).state;
  }
  return state;
}

function injectOpCard(
  state: OpGameState,
  ownerId: string,
  instanceId: string,
  def: OpCardDefinition,
  zone: 'hand' | 'characters' | 'life' | 'deck',
  playedOnTurn = 0,
): void {
  state.definitions[def.code] = def;
  state.cards[instanceId] = {
    instanceId,
    code: def.code,
    ownerId,
    zone,
    rested: false,
    attachedDon: 0,
    playedOnTurn,
    tempPowerMod: 0,
    battlePowerMod: 0,
  };
  state.players[ownerId].zones[zone].push(instanceId);
}

describe('One Piece Card Game (OPTCG) — Fase 1 MVP 1x1', () => {
  it('validates all 6 starter decks (Red, Green, Blue, Purple, Black, Yellow — 1 Leader + 50 exact cards, <=4 copies, matching color)', () => {
    expect(OP_STARTER_DECKS).toHaveLength(6);
    const colors = OP_STARTER_DECKS.map((d) => d.definitions[d.leaderCode].colors[0]);
    expect(new Set(colors)).toEqual(new Set(['Red', 'Green', 'Blue', 'Purple', 'Black', 'Yellow']));

    for (const deck of OP_STARTER_DECKS) {
      const leader = deck.definitions[deck.leaderCode];
      const entries = deck.entries.map((e) => ({
        definition: deck.definitions[e.code],
        quantity: e.quantity,
      }));
      const res = validateOpDeck(leader, entries);
      expect(res.totalCards, deck.name).toBe(50);
      expect(res.valid, `${deck.name}: ${JSON.stringify(res.issues)}`).toBe(true);
    }

    // Rejects wrong deck size
    const luffy = OP_STARTER_DECKS[0].definitions['ST01-001'];
    const zoro = OP_STARTER_DECKS[0].definitions['ST01-011'];
    expect(validateOpDeck(luffy, [{ definition: zoro, quantity: 4 }]).issues.some((i) => i.code === 'deck_size')).toBe(true);

    // Rejects >4 copies of same code
    expect(validateOpDeck(luffy, [{ definition: zoro, quantity: 5 }]).issues.some((i) => i.code === 'too_many_copies')).toBe(true);

    // Rejects card outside Leader color identity
    const greenCard = OP_STARTER_DECKS[1].definitions['ST02-004'];
    expect(validateOpDeck(luffy, [{ definition: greenCard, quantity: 1 }]).issues.some((i) => i.code === 'color_identity')).toBe(true);
  });

  it('enforces Turn 1 rule (+1 DON!!, no draw, cannot attack) and 5-phase progression', () => {
    let state = setupOpMatch();
    expect(state.turnNumber).toBe(1);
    expect(state.activePlayerId).toBe('p1');
    expect(state.players.p1.zones.hand).toHaveLength(5);
    expect(state.players.p1.zones.life).toHaveLength(5);
    expect(state.players.p1.activeDon).toBe(1);
    expect(state.players.p1.donDeckCount).toBe(9);

    const p1Leader = state.cards[state.players.p1.zones.leader[0]];
    expect(canCardAttack(state, 'p1', p1Leader).ok).toBe(false);
    expect(canCardAttack(state, 'p1', p1Leader).reason).toContain('Turno 1');

    // main -> end -> next turn (p2 gets draw 1 + 2 DON!!)
    const p2HandBefore = state.players.p2.zones.hand.length;
    state = applyOpAction(state, 'p1', { type: 'advance_phase' }).state;
    expect(state.phase).toBe('end');
    state = applyOpAction(state, 'p1', { type: 'advance_phase' }).state;
    expect(state.turnNumber).toBe(2);
    expect(state.activePlayerId).toBe('p2');
    expect(state.phase).toBe('main');
    expect(state.players.p2.zones.hand.length).toBe(p2HandBefore + 1);
    expect(state.players.p2.activeDon).toBe(2);
    expect(state.players.p2.donDeckCount).toBe(8);

    const p2Leader = state.cards[state.players.p2.zones.leader[0]];
    expect(canCardAttack(state, 'p2', p2Leader).ok).toBe(true);
  });

  it('enforces 5-Character limit and returns attached DON!! on replacement', () => {
    let state = setupOpMatch();
    state.players.p1.activeDon = 10;
    const karoo = OP_STARTER_DECKS[0].definitions['ST01-003'];

    for (let i = 1; i <= 5; i++) {
      injectOpCard(state, 'p1', `ch-${i}`, karoo, 'hand');
      const res = applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: `ch-${i}` });
      expect(res.ok).toBe(true);
      state = res.state;
    }
    expect(state.players.p1.zones.characters).toHaveLength(5);

    // Attach 1 DON!! to ch-1
    state = applyOpAction(state, 'p1', { type: 'attach_don', targetInstanceId: 'ch-1', count: 1 }).state;
    const restedBefore = state.players.p1.restedDon;

    // 6th character without replaceInstanceId fails
    injectOpCard(state, 'p1', 'ch-6', karoo, 'hand');
    const blocked = applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: 'ch-6' });
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain('Limite de 5');

    // 6th character replacing ch-1 succeeds and returns attached DON!! to restedDon
    const replaced = applyOpAction(state, 'p1', {
      type: 'play_card',
      cardInstanceId: 'ch-6',
      replaceInstanceId: 'ch-1',
    });
    expect(replaced.ok).toBe(true);
    state = replaced.state;
    expect(state.players.p1.zones.characters).toHaveLength(5);
    expect(state.cards['ch-1'].zone).toBe('trash');
    expect(state.cards['ch-1'].attachedDon).toBe(0);
    // +1 returned DON!! + 1 cost paid
    expect(state.players.p1.restedDon).toBe(restedBefore + 2);
  });

  it('adds +1000 power per attached DON!! only during owner turn and refreshes DON!!', () => {
    let state = setupOpMatch();
    const p1LeaderId = state.players.p1.zones.leader[0];
    const p1LeaderDef = state.definitions[state.cards[p1LeaderId].code];

    state.players.p1.activeDon = 3;
    state = applyOpAction(state, 'p1', { type: 'attach_don', targetInstanceId: p1LeaderId, count: 2 }).state;
    expect(getEffectivePower(state, state.cards[p1LeaderId], p1LeaderDef)).toBe(7000);

    // During opponent turn, attached DON!! does NOT add +1000
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    expect(getEffectivePower(state, state.cards[p1LeaderId], p1LeaderDef)).toBe(5000);

    // Back to p1 turn -> Refresh returns attached + rested DON!! as active
    state = applyOpAction(state, 'p2', { type: 'pass_turn' }).state;
    expect(state.cards[p1LeaderId].attachedDon).toBe(0);
    expect(state.players.p1.activeDon).toBe(5);
    expect(state.players.p1.restedDon).toBe(0);
  });

  it('resolves Blocker, Counter, Trigger, Life damage, and 0-Life defeat accurately', () => {
    let state = setupOpMatch();
    state = applyOpAction(state, 'p1', { type: 'pass_turn' }).state;
    state = applyOpAction(state, 'p2', { type: 'pass_turn' }).state;
    // Now Turn 3, p1 active, can attack!
    const p1LeaderId = state.players.p1.zones.leader[0];
    const p2LeaderId = state.players.p2.zones.leader[0];

    // Give p2 a Blocker (Bege 1000) and a +2000 Counter (Otama)
    const bege = OP_STARTER_DECKS[1].definitions['ST02-004'];
    const bonney = OP_STARTER_DECKS[0].definitions['OP01-006'];
    injectOpCard(state, 'p2', 'p2-blocker', bege, 'characters', 2);
    injectOpCard(state, 'p2', 'p2-counter-2k', bonney, 'hand');

    // Attack p2 Leader -> pauses at blocker window
    state = applyOpAction(state, 'p1', {
      type: 'declare_attack',
      attackerInstanceId: p1LeaderId,
      targetInstanceId: p2LeaderId,
    }).state;
    expect(state.pendingBattle?.step).toBe('blocker');

    // p2 declares Blocker -> redirects target to p2-blocker, moves to counter step
    state = applyOpAction(state, 'p2', {
      type: 'declare_blocker',
      blockerInstanceId: 'p2-blocker',
    }).state;
    expect(state.pendingBattle?.step).toBe('counter');
    expect(state.pendingBattle?.targetInstanceId).toBe('p2-blocker');

    // p2 passes counter -> p2-blocker K.O.'d
    state = applyOpAction(state, 'p2', { type: 'pass_counter' }).state;
    expect(state.pendingBattle).toBeNull();
    expect(state.cards['p2-blocker'].zone).toBe('trash');

    // Next attack: p1 Luffy Rush (6000) attacks p2 Leader (5000), p2 uses +2000 counter to survive!
    const luffyRush = OP_STARTER_DECKS[0].definitions['ST01-012'];
    state.players.p1.activeDon = 5;
    injectOpCard(state, 'p1', 'luffy-rush', luffyRush, 'hand');
    state = applyOpAction(state, 'p1', { type: 'play_card', cardInstanceId: 'luffy-rush' }).state;
    state = applyOpAction(state, 'p1', {
      type: 'declare_attack',
      attackerInstanceId: 'luffy-rush',
      targetInstanceId: p2LeaderId,
    }).state;
    expect(state.pendingBattle?.step).toBe('counter');
    const p2LifeBefore = state.players.p2.zones.life.length;
    state = applyOpAction(state, 'p2', { type: 'use_counter', cardInstanceId: 'p2-counter-2k' }).state;
    state = applyOpAction(state, 'p2', { type: 'pass_counter' }).state;
    expect(state.players.p2.zones.life.length).toBe(p2LifeBefore);

    // Put a Trigger card on top of p2's Life & attack with Franky (6000)
    const scalpel = OP_STARTER_DECKS[1].definitions['ST02-015'];
    injectOpCard(state, 'p2', 'life-trigger', scalpel, 'life');
    const franky = OP_STARTER_DECKS[0].definitions['ST01-010'];
    injectOpCard(state, 'p1', 'franky-att', franky, 'characters', 1);
    state = applyOpAction(state, 'p1', {
      type: 'declare_attack',
      attackerInstanceId: 'franky-att',
      targetInstanceId: p2LeaderId,
    }).state;
    state = applyOpAction(state, 'p2', { type: 'pass_counter' }).state;
    expect(state.pendingBattle?.step).toBe('trigger');

    // Privacy check: only defender sees triggerCardInstanceId
    const attView = sanitizeOpStateForPlayer(state, 'p1');
    const defView = sanitizeOpStateForPlayer(state, 'p2');
    expect(attView.pendingBattle?.triggerCardInstanceId).toBeNull();
    expect(defView.pendingBattle?.triggerCardInstanceId).toBe('life-trigger');
    expect('deck' in defView.players.p2.zones).toBe(false);
    expect('life' in defView.players.p2.zones).toBe(false);
    expect(attView.players.p2.zones.hand).toHaveLength(0);

    // Defender activates trigger (draws 1, sends Scalpel to trash)
    const p2HandBeforeTrigger = state.players.p2.zones.hand.length;
    state = applyOpAction(state, 'p2', { type: 'resolve_trigger', activate: true }).state;
    expect(state.cards['life-trigger'].zone).toBe('trash');
    expect(state.players.p2.zones.hand.length).toBe(p2HandBeforeTrigger + 1);
    expect(state.pendingBattle).toBeNull();

    // Reduce p2 Life to 0 and hit Leader -> immediate defeat
    state.players.p2.zones.life = [];
    injectOpCard(state, 'p1', 'luffy-lethal', luffyRush, 'characters', 1);
    state = applyOpAction(state, 'p1', {
      type: 'declare_attack',
      attackerInstanceId: 'luffy-lethal',
      targetInstanceId: p2LeaderId,
    }).state;
    state = applyOpAction(state, 'p2', { type: 'pass_counter' }).state;
    expect(state.winnerId).toBe('p1');
    expect(state.players.p2.eliminated).toBe(true);
  });

  it('runs safe 1x1 bot AI turns without loops or stalls', () => {
    let state = createInitialOpState({
      seats: [
        { playerId: 'b1', name: 'Bot Luffy', isBot: true, isHost: true, ready: true, connected: true },
        { playerId: 'b2', name: 'Bot Kid', isBot: true, isHost: false, ready: true, connected: true },
      ],
      decksByPlayerId: { b1: OP_STARTER_DECKS[0], b2: OP_STARTER_DECKS[1] },
      mode: 'bots',
      now: 1000,
      rng: (() => {
        let seed = 4242;
        return () => {
          seed = (seed * 16807) % 2147483647;
          return (seed - 1) / 2147483646;
        };
      })(),
    });

    let steps = 0;
    while (steps < 160 && state.turnNumber <= 10 && !state.winnerId) {
      const check = needsOpBotStep(state);
      if (!check.shouldAct || !check.botId) break;
      const res = executeSafeOpBotStep(state, check.botId, 1000 + steps * 500);
      state = res.state;
      steps += 1;
    }

    expect(state.turnNumber).toBeGreaterThanOrEqual(6);
    const totalChars =
      state.players.b1.zones.characters.length + state.players.b2.zones.characters.length;
    expect(totalChars + state.players.b1.zones.trash.length + state.players.b2.zones.trash.length).toBeGreaterThan(2);
  });
});
