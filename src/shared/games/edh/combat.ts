import { sendPermanentToGraveyardOrCommandZone, type EffectContext } from './effects.ts';
import { COMMANDER_LETHAL_DAMAGE, checkPlayerEliminations, getEffectiveCardStats } from './rules.ts';
import type {
  CardDefinition,
  CardInstance,
  DeclaredAttacker,
  DeclaredBlocker,
  EdhGameState,
} from './types.ts';

export function canCreatureAttack(
  state: EdhGameState,
  attackerPlayerId: string,
  card: CardInstance,
): { ok: boolean; reason?: string } {
  const def = state.definitions[card.definitionId];
  if (!def || !def.isCreature) {
    return { ok: false, reason: 'Apenas criaturas podem atacar.' };
  }
  if (card.zone !== 'battlefield' || card.controllerId !== attackerPlayerId) {
    return { ok: false, reason: 'Criatura não está no seu campo de batalha.' };
  }
  if (card.tapped) {
    return { ok: false, reason: `${def.name} está virada.` };
  }
  const stats = getEffectiveCardStats(card, def, state);
  if (stats.keywords.has('defender')) {
    return { ok: false, reason: `${def.name} tem Defensor e não pode atacar.` };
  }
  if (card.summoningSick && !stats.keywords.has('haste')) {
    return { ok: false, reason: `${def.name} tem enjoo de invocação.` };
  }
  return { ok: true };
}

export function canCreatureBlock(
  state: EdhGameState,
  blockerPlayerId: string,
  blocker: CardInstance,
  attacker: CardInstance,
): { ok: boolean; reason?: string } {
  const bDef = state.definitions[blocker.definitionId];
  const aDef = state.definitions[attacker.definitionId];
  if (!bDef || !bDef.isCreature || !aDef) {
    return { ok: false, reason: 'Bloqueador inválido.' };
  }
  if (blocker.zone !== 'battlefield' || blocker.controllerId !== blockerPlayerId) {
    return { ok: false, reason: 'Criatura não pertence ao defensor.' };
  }
  if (blocker.tapped) {
    return { ok: false, reason: `${bDef.name} está virada.` };
  }
  const bStats = getEffectiveCardStats(blocker, bDef, state);
  const aStats = getEffectiveCardStats(attacker, aDef, state);

  if (aStats.keywords.has('flying') && !bStats.keywords.has('flying') && !bStats.keywords.has('reach')) {
    return { ok: false, reason: `${bDef.name} não tem Voar nem Alcance para bloquear ${aDef.name}.` };
  }
  return { ok: true };
}

export function declareAttackers(
  state: EdhGameState,
  actorId: string,
  attackers: DeclaredAttacker[],
  addLog: EffectContext['addLog'],
  onAttackDeclared?: (
    state: EdhGameState,
    card: CardInstance,
    def: CardDefinition,
    defenderPlayerId: string,
  ) => void,
): { ok: boolean; error?: string } {
  if (state.activePlayerId !== actorId) {
    return { ok: false, error: 'Apenas o jogador ativo pode declarar atacantes.' };
  }
  if (state.phase !== 'combat_attackers') {
    return { ok: false, error: 'Não está na fase de declarar atacantes.' };
  }

  const seen = new Set<string>();
  const validated: DeclaredAttacker[] = [];

  for (const decl of attackers) {
    if (seen.has(decl.attackerId)) continue;
    const card = state.cards[decl.attackerId];
    if (!card) {
      return { ok: false, error: 'Atacante não encontrado.' };
    }
    const check = canCreatureAttack(state, actorId, card);
    if (!check.ok) {
      return { ok: false, error: check.reason };
    }
    const defender = state.players[decl.defenderPlayerId];
    if (!defender || defender.eliminated || defender.playerId === actorId) {
      return { ok: false, error: 'Defensor inválido.' };
    }
    seen.add(decl.attackerId);
    validated.push(decl);
  }

  if (validated.length === 0) {
    state.combat = null;
    state.phase = 'main2';
    addLog(`${state.players[actorId].name} não declarou atacantes.`, 'combat', actorId);
    return { ok: true };
  }

  // Tap attackers without vigilance
  for (const decl of validated) {
    const card = state.cards[decl.attackerId];
    const def = state.definitions[card.definitionId];
    const stats = getEffectiveCardStats(card, def, state);
    if (!stats.keywords.has('vigilance')) {
      card.tapped = true;
    }
  }

  const attackedDefenders = Array.from(new Set(validated.map((d) => d.defenderPlayerId)));
  state.combat = {
    attackerPlayerId: actorId,
    attackers: validated,
    blockers: [],
    defendersReady: [],
  };
  state.phase = 'combat_blockers';

  const summary = validated
    .map((d) => `${state.definitions[state.cards[d.attackerId].definitionId]?.name ?? 'Criatura'} → ${state.players[d.defenderPlayerId].name}`)
    .join(', ');
  addLog(`${state.players[actorId].name} atacou: ${summary}.`, 'combat', actorId);

  if (onAttackDeclared) {
    for (const decl of validated) {
      const card = state.cards[decl.attackerId];
      const def = card ? state.definitions[card.definitionId] : undefined;
      if (card && def) {
        onAttackDeclared(state, card, def, decl.defenderPlayerId);
      }
    }
  }

  // Auto-mark defenders that have no legal blockers (respecting menace >= 2 blockers)
  for (const defId of attackedDefenders) {
    const defPlayer = state.players[defId];
    const hasLegalBlocker = validated.some((att) => {
      if (att.defenderPlayerId !== defId) return false;
      const attCard = state.cards[att.attackerId];
      const attDef = state.definitions[attCard.definitionId];
      const legalCount = defPlayer.zones.battlefield.filter((cid) => {
        const b = state.cards[cid];
        return Boolean(b && canCreatureBlock(state, defId, b, attCard).ok);
      }).length;
      if (attDef && getEffectiveCardStats(attCard, attDef, state).keywords.has('menace')) {
        return legalCount >= 2;
      }
      return legalCount >= 1;
    });
    if (!hasLegalBlocker) {
      state.combat.defendersReady.push(defId);
    }
  }

  if (attackedDefenders.every((id) => state.combat!.defendersReady.includes(id))) {
    state.phase = 'combat_damage';
  }

  return { ok: true };
}

export function declareBlockers(
  state: EdhGameState,
  actorId: string,
  blockers: DeclaredBlocker[],
  addLog: EffectContext['addLog'],
): { ok: boolean; error?: string } {
  if (!state.combat || state.phase !== 'combat_blockers') {
    return { ok: false, error: 'Não está na fase de declarar bloqueadores.' };
  }

  const isAttackedDefender = state.combat.attackers.some((a) => a.defenderPlayerId === actorId);
  if (!isAttackedDefender) {
    return { ok: false, error: 'Você não está sendo atacado neste combate.' };
  }

  const usedBlockers = new Set<string>();
  const validForPlayer: DeclaredBlocker[] = [];
  const blockersPerAttacker = new Map<string, number>();

  for (const decl of blockers) {
    if (usedBlockers.has(decl.blockerId)) continue;
    const blocker = state.cards[decl.blockerId];
    const attackerDecl = state.combat.attackers.find(
      (a) => a.attackerId === decl.attackerId && a.defenderPlayerId === actorId,
    );
    if (!blocker || !attackerDecl) {
      return { ok: false, error: 'Atribuição de bloqueio inválida.' };
    }
    const attacker = state.cards[attackerDecl.attackerId];
    const check = canCreatureBlock(state, actorId, blocker, attacker);
    if (!check.ok) {
      return { ok: false, error: check.reason };
    }
    usedBlockers.add(decl.blockerId);
    validForPlayer.push(decl);
    blockersPerAttacker.set(decl.attackerId, (blockersPerAttacker.get(decl.attackerId) ?? 0) + 1);
  }

  // Validate menace (if blocked, must be blocked by >= 2 creatures)
  for (const [attId, count] of blockersPerAttacker.entries()) {
    const attCard = state.cards[attId];
    const attDef = attCard ? state.definitions[attCard.definitionId] : undefined;
    if (attDef && attCard && getEffectiveCardStats(attCard, attDef, state).keywords.has('menace') && count === 1) {
      return { ok: false, error: `${attDef.name} tem Ameaçar e precisa ser bloqueada por 2 ou mais criaturas.` };
    }
  }

  // Replace any previous blockers from this defender
  state.combat.blockers = state.combat.blockers.filter((b) => {
    const c = state.cards[b.blockerId];
    return c && c.controllerId !== actorId;
  });
  state.combat.blockers.push(...validForPlayer);

  if (!state.combat.defendersReady.includes(actorId)) {
    state.combat.defendersReady.push(actorId);
  }

  if (validForPlayer.length === 0) {
    addLog(`${state.players[actorId].name} não declarou bloqueadores.`, 'combat', actorId);
  } else {
    const summary = validForPlayer
      .map(
        (b) =>
          `${state.definitions[state.cards[b.blockerId].definitionId]?.name ?? 'Criatura'} bloqueou ${state.definitions[state.cards[b.attackerId].definitionId]?.name ?? 'Atacante'}`,
      )
      .join(', ');
    addLog(`${state.players[actorId].name}: ${summary}.`, 'combat', actorId);
  }

  const allDefenders = Array.from(new Set(state.combat.attackers.map((a) => a.defenderPlayerId)));
  if (allDefenders.every((id) => state.combat!.defendersReady.includes(id))) {
    state.phase = 'combat_damage';
  }

  return { ok: true };
}

export function resolveCombatDamage(
  state: EdhGameState,
  addLog: EffectContext['addLog'],
  onPermanentDied?: EffectContext['onPermanentDied'],
): { ok: boolean; error?: string } {
  if (!state.combat) {
    state.phase = 'main2';
    return { ok: true };
  }

  const combat = state.combat;
  const attackerPlayer = state.players[combat.attackerPlayerId];

  const applyDamageStep = (firstStrikeOnly: boolean) => {
    const pendingDeaths = new Set<string>();

    for (const attDecl of combat.attackers) {
      const attCard = state.cards[attDecl.attackerId];
      if (!attCard || attCard.zone !== 'battlefield') continue;
      const attDef = state.definitions[attCard.definitionId];
      if (!attDef) continue;
      const attStats = getEffectiveCardStats(attCard, attDef, state);

      const attHasFS = attStats.keywords.has('first_strike');
      const attDealsInStep = firstStrikeOnly ? attHasFS : !attHasFS;

      const assignedBlockers = combat.blockers
        .filter((b) => b.attackerId === attCard.instanceId)
        .map((b) => state.cards[b.blockerId])
        .filter((c): c is CardInstance => Boolean(c) && c.zone === 'battlefield');

      const defender = state.players[attDecl.defenderPlayerId];
      if (!defender || defender.eliminated) continue;

      if (assignedBlockers.length === 0) {
        if (attDealsInStep && attStats.power > 0) {
          dealPlayerCombatDamage(
            state,
            attackerPlayer.playerId,
            defender.playerId,
            attCard,
            attStats.power,
            attStats.keywords.has('lifelink'),
            addLog,
          );
        }
        continue;
      }

      // Blocked attacker: distribute attacker damage across blockers
      let remainingPower = attDealsInStep ? Math.max(0, attStats.power) : 0;
      const attHasDeathtouch = attStats.keywords.has('deathtouch');
      const attHasTrample = attStats.keywords.has('trample');
      let totalLifelinkGain = 0;

      if (attDealsInStep && remainingPower > 0) {
        for (const blocker of assignedBlockers) {
          if (remainingPower <= 0) break;
          const bDef = state.definitions[blocker.definitionId];
          if (!bDef) continue;
          const bStats = getEffectiveCardStats(blocker, bDef, state);
          const lethalNeeded = attHasDeathtouch
            ? 1
            : Math.max(0, bStats.toughness - blocker.damageMarked);
          const dmgToBlocker = Math.min(remainingPower, Math.max(1, lethalNeeded));
          blocker.damageMarked += dmgToBlocker;
          remainingPower -= dmgToBlocker;
          totalLifelinkGain += dmgToBlocker;

          const bIndestructible = bStats.keywords.has('indestructible');
          if (!bIndestructible && (attHasDeathtouch || blocker.damageMarked >= bStats.toughness)) {
            pendingDeaths.add(blocker.instanceId);
          }
        }

        if (remainingPower > 0 && attHasTrample) {
          dealPlayerCombatDamage(
            state,
            attackerPlayer.playerId,
            defender.playerId,
            attCard,
            remainingPower,
            false,
            addLog,
          );
          totalLifelinkGain += remainingPower;
        }

        if (attStats.keywords.has('lifelink') && totalLifelinkGain > 0) {
          attackerPlayer.life += totalLifelinkGain;
          addLog(`${attackerPlayer.name} ganhou ${totalLifelinkGain} de vida (Vínculo com a Vida).`, 'combat');
        }
      }

      // Blockers deal damage back to attacker (if still alive in this step)
      for (const blocker of assignedBlockers) {
        const bDef = state.definitions[blocker.definitionId];
        if (!bDef) continue;
        const bStats = getEffectiveCardStats(blocker, bDef, state);
        const bHasFS = bStats.keywords.has('first_strike');
        const bDealsInStep = firstStrikeOnly ? bHasFS : !bHasFS;
        if (!bDealsInStep || bStats.power <= 0) continue;

        attCard.damageMarked += bStats.power;
        if (bStats.keywords.has('lifelink')) {
          defender.life += bStats.power;
        }
        const attIndestructible = attStats.keywords.has('indestructible');
        if (!attIndestructible && (bStats.keywords.has('deathtouch') || attCard.damageMarked >= attStats.toughness)) {
          pendingDeaths.add(attCard.instanceId);
        }
      }
    }

    for (const deadId of pendingDeaths) {
      const dead = state.cards[deadId];
      if (dead && dead.zone === 'battlefield') {
        sendPermanentToGraveyardOrCommandZone(state, dead, addLog, 'graveyard', onPermanentDied);
      }
    }
  };

  // First strike step, then regular damage step (dead creatures from FS don't strike back)
  applyDamageStep(true);
  applyDamageStep(false);

  // Clear combat state and damage markers
  for (const card of Object.values(state.cards)) {
    if (card.zone === 'battlefield') {
      card.damageMarked = 0;
    }
  }
  state.combat = null;
  state.phase = 'main2';

  checkPlayerEliminations(state, (text, kind) => addLog(text, kind));
  return { ok: true };
}

export function dealPlayerCombatDamage(
  state: EdhGameState,
  attackerPlayerId: string,
  defenderPlayerId: string,
  attCard: CardInstance,
  amount: number,
  applyLifelink: boolean,
  addLog: EffectContext['addLog'],
): void {
  const defender = state.players[defenderPlayerId];
  const attacker = state.players[attackerPlayerId];
  if (!defender || !attacker) return;

  defender.life -= amount;
  defender.recentDamageTakenFrom[attackerPlayerId] =
    (defender.recentDamageTakenFrom[attackerPlayerId] ?? 0) + amount;

  const attName = state.definitions[attCard.definitionId]?.name ?? 'Criatura';
  if (attCard.isCommander) {
    const prev = defender.commanderDamageReceived[attCard.instanceId] ?? 0;
    const next = prev + amount;
    defender.commanderDamageReceived[attCard.instanceId] = next;
    addLog(
      `${attName} (Comandante) causou ${amount} de dano em ${defender.name} (Vida: ${defender.life} | Dano de cmd: ${next}/${COMMANDER_LETHAL_DAMAGE}).`,
      'commander',
      attackerPlayerId,
    );
  } else {
    addLog(
      `${attName} causou ${amount} de dano de combate em ${defender.name} (Vida: ${defender.life}).`,
      'combat',
      attackerPlayerId,
    );
  }

  if (applyLifelink && amount > 0) {
    attacker.life += amount;
    addLog(`${attacker.name} ganhou ${amount} de vida (Vínculo com a Vida).`, 'combat', attackerPlayerId);
  }

  // Monarch transfers to the attacking player when combat damage is dealt to the current Monarch
  if (
    amount > 0 &&
    state.monarchPlayerId === defenderPlayerId &&
    defenderPlayerId !== attackerPlayerId
  ) {
    state.monarchPlayerId = attackerPlayerId;
    addLog(
      `👑 ${attacker.name} tomou a coroa de Monarca de ${defender.name}!`,
      'commander',
      attackerPlayerId,
    );
  }
}

export interface CombatPreviewEntry {
  defenderPlayerId: string;
  totalDamage: number;
  commanderDamage: number;
  isLethal: boolean;
}

/**
 * Pure helper to preview incoming combat damage and lethality before resolving damage.
 */
export function previewCombatOutcome(
  viewState: {
    players: Record<string, { life: number; commanderDamageReceived: Record<string, number> }>;
    cards: Record<string, CardInstance>;
    definitions: Record<string, CardDefinition>;
  },
  attackers: DeclaredAttacker[],
  blockers: DeclaredBlocker[],
): Record<string, CombatPreviewEntry> {
  const out: Record<string, CombatPreviewEntry> = {};

  for (const attDecl of attackers) {
    const attCard = viewState.cards[attDecl.attackerId];
    const attDef = attCard ? viewState.definitions[attCard.definitionId] : undefined;
    const defender = viewState.players[attDecl.defenderPlayerId];
    if (!attCard || !attDef || !defender) continue;

    if (!out[attDecl.defenderPlayerId]) {
      out[attDecl.defenderPlayerId] = {
        defenderPlayerId: attDecl.defenderPlayerId,
        totalDamage: 0,
        commanderDamage: 0,
        isLethal: false,
      };
    }

    const attStats = getEffectiveCardStats(attCard, attDef, viewState);
    const assigned = blockers
      .filter((b) => b.attackerId === attCard.instanceId)
      .map((b) => viewState.cards[b.blockerId])
      .filter((c): c is CardInstance => Boolean(c));

    let dmgToPlayer = 0;
    if (assigned.length === 0) {
      dmgToPlayer = Math.max(0, attStats.power);
    } else if (attStats.keywords.has('trample')) {
      const attDeathtouch = attStats.keywords.has('deathtouch');
      const absorbed = assigned.reduce((sum, b) => {
        const bDef = viewState.definitions[b.definitionId];
        if (!bDef) return sum;
        const bStats = getEffectiveCardStats(b, bDef, viewState);
        return sum + (attDeathtouch ? 1 : Math.max(0, bStats.toughness));
      }, 0);
      dmgToPlayer = Math.max(0, attStats.power - absorbed);
    }

    out[attDecl.defenderPlayerId].totalDamage += dmgToPlayer;
    if (attCard.isCommander && dmgToPlayer > 0) {
      const nextCmd = (defender.commanderDamageReceived[attCard.instanceId] ?? 0) + dmgToPlayer;
      out[attDecl.defenderPlayerId].commanderDamage = Math.max(
        out[attDecl.defenderPlayerId].commanderDamage,
        dmgToPlayer,
      );
      if (nextCmd >= COMMANDER_LETHAL_DAMAGE) {
        out[attDecl.defenderPlayerId].isLethal = true;
      }
    }
    if (defender.life - out[attDecl.defenderPlayerId].totalDamage <= 0) {
      out[attDecl.defenderPlayerId].isLethal = true;
    }
  }

  return out;
}
