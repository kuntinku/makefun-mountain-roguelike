// quest.js — the one quest per seed, and the pass that changes behind you.
// The quest is set by the seed (relic, curse or beast); the clue in region 2
// names the true target region and the gear it needs. Finishing the objective
// triggers the avalanche: the pass changes, and the player must walk back.
import { GEAR_DEFS, REGION_NAMES } from './config.js';
import {
  currentRegion, distanceMap, enemyCanStep, hurtPlayer, logLine, tileAt,
} from './world.js';

function questGearKey(state) {
  return state.quest.def.gear;
}

/**
 * Try to settle the quest at the shrine (relic/curse) or on the Beast's death.
 * `message` is the success line for a beast kill; shrine attempts carry their own.
 * Returns true when the objective is now complete.
 */
export function completeObjective(state, message) {
  const quest = state.quest;
  if (quest.status !== 'seek') return false;
  const region = currentRegion(state);

  if (quest.type === 'beast') {
    if (message) logLine(state, message);
    quest.status = 'quest-done';
    changePass(state);
    return true;
  }

  // Shrine quests: the player must be standing on the shrine tile.
  const player = state.player;
  if (tileAt(region, player.x, player.y) !== '§') return false;
  const gearKey = questGearKey(state);
  if (!state.gear[gearKey]) {
    if (quest.type === 'relic') {
      logLine(state, 'The Sun Shrine is sealed. It opens only to the Sun Key.');
    } else {
      hurtPlayer(state, 6, 'burned by the mountain curse');
      if (state.phase !== 'over') logLine(state, 'The curse burns you (-6 HP). You need the Ward Charm.');
    }
    return false;
  }
  if (quest.type === 'relic') logLine(state, 'The Sun Key turns. You lift the Sun Relic from the shrine.');
  else logLine(state, 'The Ward Charm flares. The curse breaks like ice.');
  quest.status = 'quest-done';
  changePass(state);
  return true;
}

/**
 * The avalanche: every region's trail is scarred — rubble blocks side paths,
 * snow drifts in, and new foes move in. The main route between the stairs is
 * never blocked, so the way home stays open, only changed.
 */
export function changePass(state) {
  state.changed = true;
  logLine(state, 'The mountain answers — an avalanche tears through the pass! The way back has CHANGED.');
  for (const region of state.regions) {
    region.changed = true;
    const entry = region.index === 1 ? region.trailhead : region.up;
    const exit = region.index === 9 ? region.questSpot : region.down;
    const dist = distanceMap(region, entry, enemyCanStep);
    const onRoute = new Set();
    if (exit && dist[exit.y]?.[exit.x] !== -1) {
      let cell = { x: exit.x, y: exit.y };
      while (!(cell.x === entry.x && cell.y === entry.y)) {
        onRoute.add(`${cell.x},${cell.y}`);
        const d = dist[cell.y][cell.x];
        const prev = [
          { x: cell.x + 1, y: cell.y },
          { x: cell.x - 1, y: cell.y },
          { x: cell.x, y: cell.y + 1 },
          { x: cell.x, y: cell.y - 1 },
        ].find((n) => dist[n.y]?.[n.x] === d - 1);
        if (!prev) break;
        cell = prev;
      }
    }
    const occupied = new Set();
    for (const item of region.items) occupied.add(`${item.x},${item.y}`);
    for (const enemy of region.enemies) occupied.add(`${enemy.x},${enemy.y}`);
    if (region.questSpot) occupied.add(`${region.questSpot.x},${region.questSpot.y}`);
    occupied.add(`${entry.x},${entry.y}`);
    if (exit) occupied.add(`${exit.x},${exit.y}`);
    // Rubble: floor tiles off the main route.
    let placed = 0;
    for (let tries = 0; tries < 300 && placed < 9; tries += 1) {
      const x = 2 + Math.floor(state.random() * 52);
      const y = 2 + Math.floor(state.random() * 26);
      const key = `${x},${y}`;
      if (onRoute.has(key) || occupied.has(key)) continue;
      if (tileAt(region, x, y) !== '.') continue;
      region.grid[y][x] = '%';
      placed += 1;
    }
    // Snow drifts over open floor.
    let drifted = 0;
    for (let tries = 0; tries < 200 && drifted < 14; tries += 1) {
      const x = 2 + Math.floor(state.random() * 52);
      const y = 2 + Math.floor(state.random() * 26);
      if (onRoute.has(`${x},${y}`) || occupied.has(`${x},${y}`)) continue;
      if (tileAt(region, x, y) !== '.') continue;
      region.grid[y][x] = ',';
      drifted += 1;
    }
    // New foes move into the changed pass.
    const kinds = region.index >= 4 ? ['wolf', 'stalker'] : ['wolf'];
    for (let i = 0; i < 1; i += 1) {
      for (let tries = 0; tries < 60; tries += 1) {
        const x = 2 + Math.floor(state.random() * 52);
        const y = 2 + Math.floor(state.random() * 26);
        if (tileAt(region, x, y) !== '.' || occupied.has(`${x},${y}`)) continue;
        const kind = kinds[Math.floor(state.random() * kinds.length)];
        const hp = kind === 'stalker' ? 8 : 6;
        region.enemies.push({ x, y, kind, hp, maxHp: hp, active: kind !== 'stalker' });
        occupied.add(`${x},${y}`);
        break;
      }
    }
  }
}

/** One line for the HUD: what the quest is, and whether it is done. */
export function questStatusText(state) {
  const quest = state.quest;
  const target = REGION_NAMES[quest.targetRegion - 1];
  if (quest.status === 'returned') return `${quest.def.name} — DONE, home safe.`;
  if (quest.status === 'quest-done') return `${quest.def.name} — DONE! Return to the Trailhead (region 1).`;
  if (quest.clueFound) return `${quest.def.name} — target: ${target} (region ${quest.targetRegion}).`;
  return `${quest.def.name} — find the carved stone for the true clue.`;
}

/** The clue line for the HUD, or what to do instead. */
export function clueLine(state) {
  if (state.quest.clueFound) return state.quest.clueText;
  return 'Not yet found — seek the carved stone in region 2.';
}

/** The gear line for the HUD: what is carried, and what the quest still needs. */
export function gearLine(state) {
  const carried = Object.keys(GEAR_DEFS).filter((key) => state.gear[key]).map((key) => GEAR_DEFS[key].label);
  const need = GEAR_DEFS[questGearKey(state)].label;
  const have = state.gear[questGearKey(state)] ? ' (carried)' : ' (still needed)';
  return `Carried: ${carried.length ? carried.join(', ') : 'none'}. Quest needs ${need}${have}.`;
}
