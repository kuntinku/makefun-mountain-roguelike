// world.js — the mountain itself: nine seeded regions, their terrain, stairs,
// gear, clue, shrine and enemies, plus the grid helpers (passability, BFS
// paths) the rules files use. No drawing and no browser in here: this file only
// builds and answers questions about state.
import {
  CHASM_REGION, COLS, COLD_FROM, DARK_FROM, ENEMIES, GEAR_DEFS, GEAR_REGIONS,
  ICE_FROM, PLAYER_MAX_HP, QUEST_TYPES, REGION_NAMES, ROWS, TONIC_START,
} from './config.js';
import { createRandom, pick, rollInt } from './random.js';

export const TILE_WALL = '#';
export const TILE_FLOOR = '.';
export const TILE_SNOW = ',';
export const TILE_ICE = '~';
export const TILE_CHASM = '^';
export const TILE_RUBBLE = '%';
export const TILE_UP = '<';
export const TILE_DOWN = '>';
export const TILE_TRAILHEAD = 'T';
export const TILE_SHRINE = '§';

/** Tiles the player can never step on, whatever they carry. */
const SOLID = new Set([TILE_WALL, TILE_RUBBLE]);

function blankGrid() {
  const grid = [];
  for (let y = 0; y < ROWS; y += 1) {
    const row = [];
    for (let x = 0; x < COLS; x += 1) {
      row.push(x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1 ? TILE_WALL : TILE_FLOOR);
    }
    grid.push(row);
  }
  return grid;
}

/** Carve a straight-ish corridor between two points, through rock only: stairs,
 *  shrines and the trailhead are never paved over. */
function carve(grid, from, to) {
  let x = from.x;
  let y = from.y;
  const set = (cx, cy) => {
    if (cx > 0 && cy > 0 && cx < COLS - 1 && cy < ROWS - 1 && grid[cy][cx] === TILE_WALL) grid[cy][cx] = TILE_FLOOR;
  };
  while (x !== to.x) {
    set(x, y);
    x += Math.sign(to.x - x);
  }
  while (y !== to.y) {
    set(x, y);
    y += Math.sign(to.y - y);
  }
  set(x, y);
}

function randomFloor(random, grid, margin = 2) {
  for (let tries = 0; tries < 400; tries += 1) {
    const x = rollInt(random, margin, COLS - 1 - margin);
    const y = rollInt(random, margin, ROWS - 1 - margin);
    if (grid[y][x] === TILE_FLOOR) return { x, y };
  }
  return { x: 2, y: 2 };
}

function neighbours(x, y) {
  return [
    { x: x + 1, y },
    { x: x - 1, y },
    { x, y: y + 1 },
    { x, y: y - 1 },
  ];
}

/** BFS distances from `from` over passable tiles; -1 where unreachable. */
export function distanceMap(region, from, canStep) {
  const dist = [];
  for (let y = 0; y < ROWS; y += 1) dist.push(new Array(COLS).fill(-1));
  const queue = [from];
  dist[from.y][from.x] = 0;
  while (queue.length > 0) {
    const cell = queue.shift();
    for (const next of neighbours(cell.x, cell.y)) {
      if (next.x < 0 || next.y < 0 || next.x >= COLS || next.y >= ROWS) continue;
      if (dist[next.y][next.x] !== -1) continue;
      if (!canStep(region, next.x, next.y)) continue;
      dist[next.y][next.x] = dist[cell.y][cell.x] + 1;
      queue.push(next);
    }
  }
  return dist;
}

/** Shortest path (list of steps, not including `from`) or null when none exists. */
export function findPath(region, from, to, canStep) {
  if (from.x === to.x && from.y === to.y) return [];
  const dist = distanceMap(region, from, canStep);
  if (dist[to.y][to.x] === -1) return null;
  const path = [];
  let cell = { x: to.x, y: to.y };
  while (!(cell.x === from.x && cell.y === from.y)) {
    path.unshift(cell);
    const d = dist[cell.y][cell.x];
    const prev = neighbours(cell.x, cell.y).find((n) => dist[n.y]?.[n.x] === d - 1);
    if (!prev) return null;
    cell = prev;
  }
  return path;
}

export function tileAt(region, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return TILE_WALL;
  return region.grid[y][x];
}

export function setTile(region, x, y, tile) {
  if (x > 0 && y > 0 && x < COLS - 1 && y < ROWS - 1) region.grid[y][x] = tile;
}

/** Can the player stand on this tile? Chasm needs rope; rubble and walls never. */
export function playerCanStep(state, region, x, y) {
  const tile = tileAt(region, x, y);
  if (SOLID.has(tile)) return false;
  if (tile === TILE_CHASM) return state.gear.rope;
  return true;
}

/** Can an enemy stand here? Enemies never cross the chasm. */
export function enemyCanStep(region, x, y) {
  const tile = tileAt(region, x, y);
  return !SOLID.has(tile) && tile !== TILE_CHASM;
}

function enemyAt(region, x, y) {
  return region.enemies.find((e) => e.x === x && e.y === y && e.hp > 0) ?? null;
}

function itemAt(region, x, y) {
  return region.items.find((item) => item.x === x && item.y === y) ?? null;
}

function buildRegion(random, index, quest) {
  const grid = blankGrid();
  const region = {
    index,
    name: REGION_NAMES[index - 1],
    grid,
    up: null,
    down: null,
    trailhead: null,
    items: [],
    enemies: [],
    questSpot: null,
    hazard: {
      ice: index >= ICE_FROM,
      cold: index >= COLD_FROM,
      dark: index >= DARK_FROM,
      chasm: index === CHASM_REGION,
    },
    visited: false,
    changed: false,
  };

  // Rock blobs: scattered pillars the corridors have to wind around.
  const blobs = rollInt(random, 12, 17);
  for (let i = 0; i < blobs; i += 1) {
    const bx = rollInt(random, 3, COLS - 5);
    const by = rollInt(random, 3, ROWS - 4);
    const bw = rollInt(random, 2, 5);
    const bh = rollInt(random, 1, 3);
    for (let y = by; y < by + bh && y < ROWS - 1; y += 1) {
      for (let x = bx; x < bx + bw && x < COLS - 1; x += 1) grid[y][x] = TILE_WALL;
    }
  }

  // Ice patches on the high pass.
  if (region.hazard.ice) {
    for (let i = 0; i < 9; i += 1) {
      const p = randomFloor(random, grid);
      for (let dy = 0; dy < 2; dy += 1) {
        for (let dx = 0; dx < 3; dx += 1) {
          if (grid[p.y + dy]?.[p.x + dx] === TILE_FLOOR) grid[p.y + dy][p.x + dx] = TILE_ICE;
        }
      }
    }
  }

  // The chasm: a full-height crack nothing crosses without a rope.
  if (region.hazard.chasm) {
    const cx = rollInt(random, 24, 30);
    for (let y = 1; y < ROWS - 1; y += 1) grid[y][cx] = TILE_CHASM;
    region.chasmX = cx;
  }

  // Stairs: up on the left, down on the right. Region 1 starts at the trailhead.
  const upPos = { x: rollInt(random, 2, 6), y: rollInt(random, 2, ROWS - 3) };
  const downPos = { x: rollInt(random, COLS - 7, COLS - 3), y: rollInt(random, 2, ROWS - 3) };
  if (index === 1) {
    region.trailhead = upPos;
    setTile(region, upPos.x, upPos.y, TILE_TRAILHEAD);
  } else {
    region.up = upPos;
    setTile(region, upPos.x, upPos.y, TILE_UP);
  }
  if (index < 9) {
    region.down = downPos;
    setTile(region, downPos.x, downPos.y, TILE_DOWN);
  }

  // A corridor ties the two stairs together, so the region is always crossable.
  carve(grid, upPos, downPos);

  // Points of interest, each joined to the corridor by its own carve.
  const pois = [];
  if (index === 2) {
    const clue = randomFloor(random, grid);
    region.items.push({ x: clue.x, y: clue.y, kind: 'clue', label: 'carved stone' });
    pois.push(clue);
  }
  const gearKey = Object.keys(GEAR_REGIONS).find((key) => GEAR_REGIONS[key] === index);
  if (gearKey) {
    const gear = gearKey === 'quest' ? quest.def.gear : gearKey;
    const spot = randomFloor(random, grid);
    region.items.push({ x: spot.x, y: spot.y, kind: 'gear', gear, label: GEAR_DEFS[gear].label });
    pois.push(spot);
  }
  if (index === quest.targetRegion && quest.type !== 'beast') {
    const spot = randomFloor(random, grid);
    region.questSpot = spot;
    setTile(region, spot.x, spot.y, TILE_SHRINE);
    pois.push(spot);
  }
  for (const poi of pois) carve(grid, downPos, poi);

  // Tonics, on the floor where the player can reach them.
  for (let i = 0; i < 2; i += 1) {
    const spot = randomFloor(random, grid);
    region.items.push({ x: spot.x, y: spot.y, kind: 'tonic', label: 'tonic' });
  }

  // Enemies, kept clear of the entry stair so the player is never ambushed on arrival.
  // Wolves are the common foe; archers and stalkers are the rarer, nastier ones.
  const start = index === 1 ? region.trailhead : region.up;
  const count = Math.min(2 + Math.floor(index / 2), 6);
  const kindRoll = () => {
    const roll = random();
    if (index >= 4 && roll > 0.85) return 'stalker';
    if (index >= 3 && roll > 0.6) return 'archer';
    return 'wolf';
  };
  for (let i = 0; i < count; i += 1) {
    const spot = randomFloor(random, grid);
    if (Math.abs(spot.x - start.x) + Math.abs(spot.y - start.y) < 5) continue;
    if (enemyAt(region, spot.x, spot.y) || itemAt(region, spot.x, spot.y)) continue;
    const kind = kindRoll();
    region.enemies.push({ x: spot.x, y: spot.y, kind, hp: ENEMIES[kind].hp, maxHp: ENEMIES[kind].hp, active: kind !== 'stalker', cooldown: 0 });
  }
  if (index === quest.targetRegion && quest.type === 'beast') {
    const spot = randomFloor(random, grid);
    region.enemies.push({ x: spot.x, y: spot.y, kind: 'beast', hp: ENEMIES.beast.hp, maxHp: ENEMIES.beast.hp, active: true });
    region.questSpot = spot;
  }

  // Everything placed must be reachable from the entry; carve a lane where it is not.
  const entry = index === 1 ? region.trailhead : region.up;
  const dist = distanceMap(region, entry, (r, x, y) => enemyCanStep(r, x, y));
  const ensure = (spot) => {
    if (dist[spot.y]?.[spot.x] === -1) carve(grid, entry, spot);
  };
  for (const item of region.items) ensure(item);
  for (const enemy of region.enemies) ensure(enemy);
  if (region.questSpot) ensure(region.questSpot);
  if (region.down) ensure(region.down);
  return region;
}

/** The clue is true: it names the real target region and the gear the quest needs. */
function clueTextFor(quest) {
  const regionName = REGION_NAMES[quest.targetRegion - 1];
  if (quest.type === 'relic') {
    return `The Sun Relic rests in ${regionName} (region ${quest.targetRegion}). The shrine opens only to the Sun Key.`;
  }
  if (quest.type === 'curse') {
    return `The curse is bound at the altar in ${regionName} (region ${quest.targetRegion}). Carry the Ward Charm or it will burn you.`;
  }
  return `The Beast dens in ${regionName} (region ${quest.targetRegion}). Only the Beast-bane Spear wounds it true.`;
}

/** Build a whole seeded game: quest, nine regions, player at the trailhead. */
export function createGame(seed) {
  const random = createRandom(seed);
  const type = pick(random, ['relic', 'curse', 'beast']);
  const targetRegion = 7 + Math.floor(random() * 3);
  const def = QUEST_TYPES[type];
  const quest = {
    type,
    def,
    targetRegion,
    status: 'seek',
    clueFound: false,
    clueText: clueTextFor({ type, targetRegion }),
  };
  const regions = [];
  for (let index = 1; index <= 9; index += 1) regions.push(buildRegion(random, index, quest));

  const start = regions[0].trailhead;
  const state = {    seed,
    random,
    quest,
    gear: { lantern: false, crampons: false, cloak: false, rope: false, key: false, charm: false, spear: false },
    player: { x: start.x, y: start.y, region: 1, hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP, tonics: TONIC_START },
    regions,
    turns: 0,
    kills: 0,
    visited: new Set([1]),
    log: [],
    phase: 'title',
    outcome: null,
    changed: false,
  };
  regions[0].visited = true;
  return state;
}

export function currentRegion(state) {
  return state.regions[state.player.region - 1];
}

export function logLine(state, message) {
  state.log.unshift(message);
  if (state.log.length > 6) state.log.length = 6;
}

export function gearList(state) {
  return Object.keys(GEAR_DEFS).filter((key) => state.gear[key]);
}

/** The run ends in death. Records the outcome the end screen reports. */
export function die(state, cause) {
  state.player.hp = 0;
  state.phase = 'over';
  state.outcome = {
    result: 'died',
    cause,
    questDone: state.quest.status === 'quest-done' || state.quest.status === 'returned',
    regionsVisited: state.visited.size,
    kills: state.kills,
    turns: state.turns,
  };
}

/** Damage the player; a lethal hit ends the run with the given cause. */
export function hurtPlayer(state, amount, cause) {
  state.player.hp -= amount;
  if (state.player.hp <= 0) die(state, cause);
}
