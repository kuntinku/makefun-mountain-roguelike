// shots.js — the screenshot scenes behind ?shot=start|play|return|end. Each one
// plays the real rules forward from a fresh world, steered by an autopilot that
// walks the actual corridors with breadth-first search, fights what blocks it
// and drinks a tonic when hurt, so every frame is what a short game really
// looks like and the same seed always gives the same frame.
import { findPath, playerCanStep, currentRegion, tileAt } from './world.js';
import { drinkTonic, playerTurn } from './combat.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const MAX_STEPS = 4000;

function enemyAt(state, x, y) {
  return currentRegion(state).enemies.find((e) => e.x === x && e.y === y && e.hp > 0) ?? null;
}

function nearestEnemy(state) {
  const region = currentRegion(state);
  const player = state.player;
  let best = null;
  let bestDist = Infinity;
  for (const enemy of region.enemies) {
    if (enemy.hp <= 0) continue;
    const d = Math.abs(enemy.x - player.x) + Math.abs(enemy.y - player.y);
    if (d < bestDist) {
      bestDist = d;
      best = enemy;
    }
  }
  return best;
}

/** One autopilot turn toward `goal` (a tile in the current region), or null
 *  when the goal cannot be reached. Fights what stands in the way. */
function stepToward(state, goal, hunting = false) {
  const player = state.player;
  const region = currentRegion(state);
  if (player.hp <= 18 && player.tonics > 0) return drinkTonic(state);
  if (player.x === goal.x && player.y === goal.y) return true;
  // A foe next to you gets hit first — never walk away from a fight you are in.
  const adjacent = [
    { x: player.x + 1, y: player.y },
    { x: player.x - 1, y: player.y },
    { x: player.x, y: player.y + 1 },
    { x: player.x, y: player.y - 1 },
  ].map((cell) => enemyAt(state, cell.x, cell.y)).find(Boolean);
  if (adjacent) return playerTurn(state, adjacent.x - player.x, adjacent.y - player.y);
  // Low on tonics and one is close: detour to pocket it.
  if (!hunting && player.tonics < 5) {
    const tonic = region.items.find((item) => item.kind === 'tonic'
      && Math.abs(item.x - player.x) + Math.abs(item.y - player.y) <= 8
      && !(goal.x === item.x && goal.y === item.y));
    if (tonic) return stepToward(state, tonic, true);
  }
  // Stairs are never a shortcut: stepping on one changes region, so the route
  // may only use the stair it is actually heading for.
  const isStair = (x, y) => {
    const tile = tileAt(region, x, y);
    return tile === '<' || tile === '>' || tile === 'T';
  };
  const canStep = (r, x, y) => playerCanStep(state, r, x, y) && !enemyAt(state, x, y)
    && (!isStair(x, y) || (goal.x === x && goal.y === y));
  let path = findPath(region, { x: player.x, y: player.y }, goal, canStep);
  if (!path || path.length === 0) {
    // Blocked by a foe: close with the nearest one and hit it.
    const foe = nearestEnemy(state);
    if (!foe) return false;
    if (Math.abs(foe.x - player.x) + Math.abs(foe.y - player.y) === 1) {
      return playerTurn(state, foe.x - player.x, foe.y - player.y);
    }
    const approach = findPath(region, { x: player.x, y: player.y }, foe, (r, x, y) => {
      if (x === foe.x && y === foe.y) return true;
      return canStep(r, x, y);
    });
    if (!approach || approach.length === 0) return false;
    const next = approach[0];
    return playerTurn(state, next.x - player.x, next.y - player.y);
  }
  const next = path[0];
  return playerTurn(state, next.x - player.x, next.y - player.y);
}

/** Walk to a stair and through it, then keep going until `done` says stop. */
function walkToRegion(state, targetRegion) {
  for (let steps = 0; steps < MAX_STEPS && state.phase === 'play'; steps += 1) {
    if (state.player.region === targetRegion) return true;
    const region = currentRegion(state);
    const stair = targetRegion > state.player.region ? region.down : region.up;
    if (!stair) return false;
    if (!stepToward(state, stair)) return false;
  }
  return state.player.region === targetRegion;
}

function goToTile(state, regionIndex, spot) {
  if (!walkToRegion(state, regionIndex)) return false;
  for (let steps = 0; steps < MAX_STEPS && state.phase === 'play'; steps += 1) {
    const player = state.player;
    if (player.x === spot.x && player.y === spot.y) return true;
    if (!stepToward(state, spot)) return false;
  }
  return false;
}

function findItem(state, regionIndex, kind, gear) {
  const region = state.regions[regionIndex - 1];
  return region.items.find((item) => item.kind === kind && (!gear || item.gear === gear)) ?? null;
}

/** Play the quest through: clue, every piece of gear, the objective, then the
 *  long walk home. `stopRegion` says where the walk home ends (1: the
 *  trailhead; higher: stop part-way, inside the changed pass).
 *  Returns 'won', 'died' or 'stuck'. */
function playFullRun(state, stopRegion = 1) {
  const quest = state.quest;
  const clue = findItem(state, 2, 'clue');
  if (clue && !goToTile(state, 2, clue)) return 'stuck';
  const gearOrder = ['lantern', 'crampons', 'cloak', 'rope', quest.def.gear];
  const gearRegions = { lantern: 2, crampons: 3, cloak: 4, rope: 5, [quest.def.gear]: 6 };
  for (const key of gearOrder) {
    const item = findItem(state, gearRegions[key], 'gear', key);
    if (item && !goToTile(state, gearRegions[key], item)) return 'stuck';
    if (state.phase !== 'play') return state.phase === 'over' ? 'died' : 'stuck';
  }
  const target = state.regions[quest.targetRegion - 1];
  if (quest.type === 'beast') {
    if (!walkToRegion(state, quest.targetRegion)) return 'stuck';
    for (let steps = 0; steps < 400 && state.phase === 'play'; steps += 1) {
      if (quest.status === 'quest-done') break;
      if (state.player.region !== quest.targetRegion) {
        if (!walkToRegion(state, quest.targetRegion)) return 'stuck';
        continue;
      }
      if (state.player.hp <= 18 && state.player.tonics > 0) {
        drinkTonic(state);
        continue;
      }
      const foe = target.enemies.find((e) => e.kind === 'beast' && e.hp > 0);
      if (!foe) break;
      if (Math.abs(foe.x - state.player.x) + Math.abs(foe.y - state.player.y) === 1) {
        playerTurn(state, foe.x - state.player.x, foe.y - state.player.y);
      } else if (!stepToward(state, foe)) return 'stuck';
    }
  } else if (!goToTile(state, quest.targetRegion, target.questSpot)) return 'stuck';
  if (state.phase !== 'play') return state.phase === 'over' ? 'died' : 'stuck';
  if (quest.status !== 'quest-done') return 'stuck';
  // Walk home. Stop inside the changed pass when stopRegion says so.
  while (state.phase === 'play' && state.player.region > stopRegion) {
    if (!walkToRegion(state, state.player.region - 1)) return 'stuck';
  }
  if (stopRegion === 1) {
    for (let steps = 0; steps < MAX_STEPS && state.phase === 'play'; steps += 1) {
      const region = currentRegion(state);
      if (state.player.x === region.trailhead.x && state.player.y === region.trailhead.y) return 'won';
      if (!stepToward(state, region.trailhead)) return 'stuck';
    }
    return state.phase === 'over' ? 'won' : 'stuck';
  }
  // A dozen steps into the changed region, toward the way down.
  const region = currentRegion(state);
  for (let steps = 0; steps < 12 && state.phase === 'play'; steps += 1) {
    if (!stepToward(state, region.down)) break;
  }
  return 'homeward';
}

/**
 * Set `state` to the named scene and return the screen to draw over it.
 * start: the title over region 1. play: mid-fight in region 3. return: the
 * changed pass on the way home. end: the run's end, won or lost.
 */
export function stageShot(name, state) {
  state.phase = 'play';
  if (name === 'start') {
    state.phase = 'title';
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    // Climb to region 3, then close with the nearest foe and trade one blow,
    // ending adjacent to a living enemy in a narrow spot: a real choice.
    if (!walkToRegion(state, 3)) return { screen: SCREEN_PLAY };
    for (let steps = 0; steps < 600 && state.phase === 'play'; steps += 1) {
      const foe = nearestEnemy(state);
      if (!foe) break;
      const dist = Math.abs(foe.x - state.player.x) + Math.abs(foe.y - state.player.y);
      if (dist === 1) {
        if (foe.hp > 4) playerTurn(state, foe.x - state.player.x, foe.y - state.player.y);
        break;
      }
      if (!stepToward(state, foe)) break;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'return') {
    const result = playFullRun(state, 5);
    if (result === 'won' || result === 'died') return { screen: SCREEN_OVER };
    // Mid-way home through the changed pass: rubble, drifts, new foes.
    return { screen: SCREEN_PLAY };
  }
  // end: play the whole run; the outcome screen is the shot.
  playFullRun(state, 1);
  return { screen: SCREEN_OVER };
}
