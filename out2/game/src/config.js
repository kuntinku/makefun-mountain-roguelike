// config.js — every tuning number, name and colour for When the Mountain Calls.
// One place holds the numbers so the rules files never hard-code them.
export const COLS = 56;
export const ROWS = 30;
export const CELL_W = 16;
export const CELL_H = 20;
export const MAP_X = 16;
export const MAP_Y = 64;
export const HUD_X = 928;
export const HUD_W = 336;
export const FIELD_W = 1280;
export const FIELD_H = 720;

export const PLAYER_MAX_HP = 30;
export const PLAYER_DAMAGE = 4;
export const TONIC_HEAL = 10;
export const TONIC_START = 2;

export const REGION_NAMES = [
  'Trailhead',
  'Pinewood',
  'Stone Steps',
  'The Switchbacks',
  'Icefield',
  'Wind Shelf',
  'The Dark Gallery',
  'Chasm Crossing',
  'The Summit',
];

// Hazards switch on by region index (1-based): ice from 5, cold from 6, dark from 7, chasm in 8.
export const ICE_FROM = 5;
export const COLD_FROM = 6;
export const DARK_FROM = 7;
export const CHASM_REGION = 8;
export const COLD_TICK_TURNS = 8;
export const DARK_RADIUS = 6;

export const QUEST_TYPES = {
  relic: {
    name: 'Recover the Sun Relic',
    verb: 'relic',
    targetGlyph: '§',
    targetLabel: 'the Sun Shrine',
    gear: 'key',
    gearLabel: 'Sun Key',
  },
  curse: {
    name: 'Break the Mountain Curse',
    verb: 'curse',
    targetGlyph: '§',
    targetLabel: 'the Cursed Altar',
    gear: 'charm',
    gearLabel: 'Ward Charm',
  },
  beast: {
    name: 'Drive Out the Beast',
    verb: 'beast',
    targetGlyph: 'B',
    targetLabel: 'the Beast of the Summit',
    gear: 'spear',
    gearLabel: 'Beast-bane Spear',
  },
};

export const GEAR_DEFS = {
  lantern: { glyph: 'L', label: 'Lantern', note: 'lights the dark gallery' },
  crampons: { glyph: 'C', label: 'Crampons', note: 'grip on ice' },
  cloak: { glyph: 'K', label: 'Warm Cloak', note: 'holds off the cold' },
  rope: { glyph: 'R', label: 'Rope', note: 'crosses the chasm' },
  key: { glyph: 'Y', label: 'Sun Key', note: 'opens the Sun Shrine' },
  charm: { glyph: 'H', label: 'Ward Charm', note: 'shields the curse' },
  spear: { glyph: 'S', label: 'Beast-bane Spear', note: 'wounds the Beast' },
};

// Where each piece of gear waits, by region (1-based).
export const GEAR_REGIONS = { lantern: 2, crampons: 3, cloak: 4, rope: 5, quest: 6 };

export const ENEMIES = {
  wolf: { glyph: 'w', name: 'wolf', hp: 6, damage: 2, behaviour: 'chaser' },
  archer: { glyph: 'a', name: 'cave archer', hp: 5, damage: 1, behaviour: 'shooter', range: 5 },
  stalker: { glyph: 's', name: 'stalker', hp: 8, damage: 3, behaviour: 'ambusher' },
  beast: { glyph: 'B', name: 'the Beast', hp: 30, damage: 5, behaviour: 'chaser' },
};

export const PALETTE = {
  backdrop: '#0d0f14',
  panel: '#171b24',
  panelEdge: '#2c3444',
  text: '#e8e4d8',
  muted: '#9aa3b2',
  dim: '#4a5261',
  gold: '#e8b93e',
  green: '#7dc383',
  red: '#e5534b',
  cyan: '#6fc3d8',
  orange: '#e08a3c',
  purple: '#b48ce0',
  floor: '#8a8f98',
  snow: '#c9d4e2',
  ice: '#7fc4d8',
  wall: '#5a6270',
  rubble: '#8a6f4d',
  chasm: '#1a2233',
  player: '#ffd75e',
  enemy: '#e5534b',
  item: '#7dc383',
  clue: '#b48ce0',
};

export const FONT = '"DejaVu Sans Mono", "Liberation Mono", Menlo, Consolas, monospace';
export const CREDITS = 'Art: original ASCII by kuntinku — every glyph drawn in code, no external assets.';
