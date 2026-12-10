// combat.js — one turn of the roguelike: the player's move or attack, then every
// enemy's answer, then the mountain's hazards. Nothing here draws anything.
import {
  COLD_TICK_TURNS, ENEMIES, PLAYER_DAMAGE, PLAYER_MAX_HP, TONIC_HEAL,
} from './config.js';
import {
  currentRegion, die, distanceMap, enemyCanStep, hurtPlayer, logLine, playerCanStep,
  tileAt, TILE_CHASM, TILE_DOWN, TILE_ICE, TILE_SHRINE, TILE_TRAILHEAD, TILE_UP,
} from './world.js';
import { completeObjective } from './quest.js';

function enemyAt(state, x, y) {
  return currentRegion(state).enemies.find((e) => e.x === x && e.y === y && e.hp > 0) ?? null;
}

function itemAt(state, x, y) {
  return currentRegion(state).items.find((item) => item.x === x && item.y === y) ?? null;
}

/** Straight-line sight between two cells, blocked by walls and rubble. */
function hasLineOfSight(region, from, to) {
  let x0 = from.x;
  let y0 = from.y;
  const dx = Math.abs(to.x - x0);
  const dy = Math.abs(to.y - y0);
  const sx = Math.sign(to.x - x0);
  const sy = Math.sign(to.y - y0);
  let err = dx - dy;
  while (x0 !== to.x || y0 !== to.y) {
    const tile = tileAt(region, x0, y0);
    if (tile === '#' || tile === '%') return false;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
  return true;
}

function enemyAttack(state, enemy) {
  const def = ENEMIES[enemy.kind];
  hurtPlayer(state, def.damage, `slain by ${enemy.kind === 'beast' ? 'the Beast' : `a ${def.name}`}`);
  if (state.phase !== 'over') logLine(state, `The ${def.name} hits you for ${def.damage}.`);
}

function playerAttack(state, enemy) {
  const def = ENEMIES[enemy.kind];
  let damage = PLAYER_DAMAGE;
  if (enemy.kind === 'beast' && !state.gear.spear) {
    damage = 1;
    logLine(state, 'Your blade barely scratches the Beast — you need the Beast-bane Spear.');
  } else if (enemy.kind === 'beast') {
    damage = PLAYER_DAMAGE + 2;
  }
  enemy.hp -= damage;
  logLine(state, `You hit the ${def.name} for ${damage}.`);
  if (enemy.hp <= 0) {
    state.kills += 1;
    logLine(state, `You kill the ${def.name}.`);
    if (enemy.kind === 'beast') completeObjective(state, 'The Beast is driven out. The mountain exhales.');
  }
}

function stepEnemyToward(state, enemy, steps) {
  const region = currentRegion(state);
  const player = state.player;
  for (let s = 0; s < steps; s += 1) {
    const dist = distanceMap(region, { x: player.x, y: player.y }, enemyCanStep);
    const here = dist[enemy.y]?.[enemy.x];
    if (here === undefined || here <= 1) return;
    const next = [
      { x: enemy.x + 1, y: enemy.y },
      { x: enemy.x - 1, y: enemy.y },
      { x: enemy.x, y: enemy.y + 1 },
      { x: enemy.x, y: enemy.y - 1 },
    ].find((n) => dist[n.y]?.[n.x] === here - 1 && !enemyAt(state, n.x, n.y));
    if (!next) return;
    enemy.x = next.x;
    enemy.y = next.y;
  }
}

function enemyTurn(state, enemy) {
  const region = currentRegion(state);
  const player = state.player;
  const def = ENEMIES[enemy.kind];
  const dist = Math.abs(enemy.x - player.x) + Math.abs(enemy.y - player.y);

  if (enemy.kind === 'stalker' && !enemy.active) {
    if (dist <= 4) {
      enemy.active = true;
      logLine(state, 'A stalker uncoils from the shadows!');
    } else return;
  }

  if (def.behaviour === 'shooter') {
    if (enemy.cooldown > 0) {
      enemy.cooldown -= 1;
      return;
    }
    if (dist <= def.range && hasLineOfSight(region, enemy, player)) {
      enemy.cooldown = 1;
      if (state.random() < 0.6) {
        hurtPlayer(state, def.damage, 'shot down by a cave archer');
        if (state.phase !== 'over') logLine(state, `The cave archer's bolt hits you for ${def.damage}.`);
      } else logLine(state, "The cave archer's bolt whistles past.");
      return;
    }
    if (dist < 3) {
      // Back away: step to the neighbour farthest from the player.
      const options = [
        { x: enemy.x + 1, y: enemy.y },
        { x: enemy.x - 1, y: enemy.y },
        { x: enemy.x, y: enemy.y + 1 },
        { x: enemy.x, y: enemy.y - 1 },
      ].filter((n) => enemyCanStep(region, n.x, n.y) && !enemyAt(state, n.x, n.y)
        && !(n.x === player.x && n.y === player.y));
      let best = null;
      let bestDist = dist;
      for (const option of options) {
        const d = Math.abs(option.x - player.x) + Math.abs(option.y - player.y);
        if (d > bestDist) {
          bestDist = d;
          best = option;
        }
      }
      if (best) {
        enemy.x = best.x;
        enemy.y = best.y;
      }
      return;
    }
    stepEnemyToward(state, enemy, 1);
    return;
  }

  if (dist === 1) {
    enemyAttack(state, enemy);
    return;
  }
  stepEnemyToward(state, enemy, enemy.kind === 'stalker' ? 2 : 1);
  if (Math.abs(enemy.x - player.x) + Math.abs(enemy.y - player.y) === 1) enemyAttack(state, enemy);
}

function enemiesAct(state) {
  const region = currentRegion(state);
  for (const enemy of region.enemies) {
    if (state.phase === 'over') return;
    if (enemy.hp <= 0) continue;
    enemyTurn(state, enemy);
  }
}

function applyHazards(state) {
  if (state.phase === 'over') return;
  const region = currentRegion(state);
  const player = state.player;
  if (region.hazard.cold && !state.gear.cloak && state.turns > 0 && state.turns % COLD_TICK_TURNS === 0) {
    hurtPlayer(state, 1, 'frozen on the high pass');
    if (state.phase !== 'over') logLine(state, 'The bitter cold bites you (-1 HP). You need a Warm Cloak.');
  }
  if (region.hazard.dark && !state.gear.lantern && state.turns % 12 === 0) {
    logLine(state, 'It is dark here. A Lantern would help you see.');
  }
}

function arriveAtRegion(state, regionIndex, entry) {
  const region = state.regions[regionIndex - 1];
  state.player.region = regionIndex;
  state.player.x = entry.x;
  state.player.y = entry.y;
  if (!region.visited) {
    region.visited = true;
    state.visited.add(regionIndex);
  }
  let message = `Region ${regionIndex} of 9 — ${region.name}.`;
  if (region.hazard.ice && !state.gear.crampons) message += ' Ice underfoot: Crampons would steady you.';
  if (region.hazard.cold && !state.gear.cloak) message += ' Bitter cold here.';
  if (region.hazard.dark && !state.gear.lantern) message += ' Darkness swallows the far walls.';
  if (region.hazard.chasm && !state.gear.rope) message += ' A chasm cuts the pass — a Rope would cross it.';
  if (region.changed) message += ' The pass has CHANGED here: rubble, new foes.';
  logLine(state, message);
}

function stepOnTile(state, x, y) {
  const region = currentRegion(state);
  const tile = tileAt(region, x, y);
  if (tile === TILE_DOWN && region.down) {
    const next = state.regions[state.player.region];
    arriveAtRegion(state, state.player.region + 1, next.up ?? next.trailhead);
    return;
  }
  if (tile === TILE_UP && region.up) {
    const prev = state.regions[state.player.region - 2];
    arriveAtRegion(state, state.player.region - 1, prev.down);
    return;
  }
  if (tile === TILE_TRAILHEAD) {
    if (state.quest.status === 'quest-done') {
      state.quest.status = 'returned';
      state.phase = 'over';
      state.outcome = {
        result: 'won',
        cause: 'Returned to the trailhead, quest complete.',
        questDone: true,
        regionsVisited: state.visited.size,
        kills: state.kills,
        turns: state.turns,
      };
      logLine(state, 'You reach the trailhead. The mountain lets you go.');
    } else {
      logLine(state, 'The trailhead. The mountain still calls — finish the quest first.');
    }
    return;
  }
  if (tile === TILE_SHRINE) completeObjective(state, null);
  const item = itemAt(state, x, y);
  if (item) {
    if (item.kind === 'gear') {
      state.gear[item.gear] = true;
      logLine(state, `You take the ${item.label}.`);
      region.items.splice(region.items.indexOf(item), 1);
    } else if (item.kind === 'tonic') {
      state.player.tonics += 1;
      logLine(state, 'You pocket a tonic (press Q to drink).');
      region.items.splice(region.items.indexOf(item), 1);
    } else if (item.kind === 'clue') {
      state.quest.clueFound = true;
      logLine(state, `Carved stone: ${state.quest.clueText}`);
      region.items.splice(region.items.indexOf(item), 1);
    }
  }
}

/**
 * One player turn: move (dx, dy), wait (0, 0), or attack by walking into a foe.
 * Returns false when the move was impossible (no turn spent).
 */
export function playerTurn(state, dx, dy) {
  if (state.phase !== 'play') return false;
  const player = state.player;
  const region = currentRegion(state);
  if (dx === 0 && dy === 0) {
    state.turns += 1;
    enemiesAct(state);
    applyHazards(state);
    return true;
  }
  const nx = player.x + dx;
  const ny = player.y + dy;
  const foe = enemyAt(state, nx, ny);
  if (foe) {
    playerAttack(state, foe);
    state.turns += 1;
    enemiesAct(state);
    applyHazards(state);
    return true;
  }
  if (!playerCanStep(state, region, nx, ny)) {
    const tile = tileAt(region, nx, ny);
    if (tile === TILE_CHASM) logLine(state, 'A chasm blocks the way. You need a Rope to cross.');
    else if (tile === '%') logLine(state, 'Rubble from the avalanche blocks the way.');
    return false;
  }
  player.x = nx;
  player.y = ny;
  // Ice without crampons: sometimes you slide on.
  if (tileAt(region, nx, ny) === TILE_ICE && !state.gear.crampons && state.random() < 0.5) {
    const sx = nx + dx;
    const sy = ny + dy;
    if (playerCanStep(state, region, sx, sy) && !enemyAt(state, sx, sy)) {
      player.x = sx;
      player.y = sy;
      logLine(state, 'You slip on the ice!');
    }
  }
  state.turns += 1;
  stepOnTile(state, player.x, player.y);
  if (state.phase !== 'over') {
    enemiesAct(state);
    applyHazards(state);
  }
  return true;
}

/** Drink a tonic: a turn, and 8 HP back. */
export function drinkTonic(state) {
  if (state.phase !== 'play') return false;
  const player = state.player;
  if (player.tonics <= 0) {
    logLine(state, 'No tonics left.');
    return false;
  }
  if (player.hp >= PLAYER_MAX_HP) {
    logLine(state, 'Already at full health.');
    return false;
  }
  player.tonics -= 1;
  player.hp = Math.min(PLAYER_MAX_HP, player.hp + TONIC_HEAL);
  logLine(state, `You drink a tonic (+${TONIC_HEAL} HP).`);
  state.turns += 1;
  enemiesAct(state);
  applyHazards(state);
  return true;
}

export { die, hurtPlayer } from './world.js';
