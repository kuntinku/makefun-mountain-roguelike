// render.js — drawing only: the game state and the current screen in, pixels out.
// The 1280x720 field is scaled to the window; the map is a monospace text grid on
// the left and the HUD panel — seed, region, quest, clue, gear, log — on the right.
// Title and end screens are panels drawn over the live map, so the HUD stays visible.
import {
  CELL_H, CELL_W, CREDITS, DARK_RADIUS, FIELD_H, FIELD_W, FONT, HUD_W, HUD_X,
  MAP_X, MAP_Y, PALETTE, PLAYER_MAX_HP, REGION_NAMES,
} from './config.js';
import { ENEMIES, GEAR_DEFS } from './config.js';
import { currentRegion, tileAt } from './world.js';
import { clueLine, gearLine, questStatusText } from './quest.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const TILE_COLORS = {
  '#': PALETTE.wall,
  '.': PALETTE.floor,
  ',': PALETTE.snow,
  '~': PALETTE.ice,
  '^': PALETTE.chasm,
  '%': PALETTE.rubble,
  '>': PALETTE.gold,
  '<': PALETTE.gold,
  T: PALETTE.gold,
  '§': PALETTE.purple,
};

function wrap(text, width) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if (line.length + word.length + 1 > width && line.length > 0) {
      lines.push(line);
      line = word;
    } else line = line.length ? `${line} ${word}` : word;
  }
  if (line.length) lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD_W, height / FIELD_H);
    view.x = (width - FIELD_W * view.scale) / 2;
    view.y = (height - FIELD_H * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align = 'left', bold = false) {
    const key = `${size}${bold ? 'b' : ''}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? 'bold ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function cellGlyph(region, x, y, state) {
    return tileAt(region, x, y);
  }

  function drawMap(state) {
    const region = currentRegion(state);
    const player = state.player;
    const dark = region.hazard.dark && !state.gear.lantern;
    context.font = `16px ${FONT}`;
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    for (let y = 0; y < region.grid.length; y += 1) {
      for (let x = 0; x < region.grid[y].length; x += 1) {
        const px = MAP_X + x * CELL_W;
        const py = MAP_Y + y * CELL_H;
        const dist = Math.abs(x - player.x) + Math.abs(y - player.y);
        if (dark && dist > DARK_RADIUS) {
          context.fillStyle = '#10131a';
          context.fillRect(px, py, CELL_W, CELL_H);
          continue;
        }
        const glyph = cellGlyph(region, x, y, state);
        const color = TILE_COLORS[glyph] ?? PALETTE.text;
        context.fillStyle = dark && dist > DARK_RADIUS - 2 ? PALETTE.dim : color;
        context.fillText(glyph, px + 2, py + CELL_H / 2 + 1);
      }
    }
    // Items.
    for (const item of region.items) {
      const px = MAP_X + item.x * CELL_W;
      const py = MAP_Y + item.y * CELL_H;
      let glyph = '?';
      let color = PALETTE.item;
      if (item.kind === 'gear') {
        glyph = GEAR_DEFS[item.gear].glyph;
        color = PALETTE.cyan;
      } else if (item.kind === 'tonic') {
        glyph = '!';
        color = PALETTE.green;
      } else if (item.kind === 'clue') {
        glyph = 'i';
        color = PALETTE.purple;
      }
      context.fillStyle = color;
      context.fillText(glyph, px + 2, py + CELL_H / 2 + 1);
    }
    // Enemies: a dormant stalker is only a whisper.
    for (const enemy of region.enemies) {
      if (enemy.hp <= 0) continue;
      const px = MAP_X + enemy.x * CELL_W;
      const py = MAP_Y + enemy.y * CELL_H;
      if (dark && Math.abs(enemy.x - player.x) + Math.abs(enemy.y - player.y) > DARK_RADIUS) continue;
      if (enemy.kind === 'stalker' && !enemy.active) {
        context.fillStyle = PALETTE.dim;
        context.fillText('?', px + 2, py + CELL_H / 2 + 1);
      } else {
        context.fillStyle = enemy.kind === 'beast' ? PALETTE.orange : PALETTE.enemy;
        context.fillText(ENEMIES[enemy.kind].glyph, px + 2, py + CELL_H / 2 + 1);
      }
    }
    // The adventurer.
    const px = MAP_X + player.x * CELL_W;
    const py = MAP_Y + player.y * CELL_H;
    context.fillStyle = PALETTE.player;
    context.fillText('@', px + 2, py + CELL_H / 2 + 1);
  }

  function drawTopBar(state) {
    const region = currentRegion(state);
    const player = state.player;
    text('WHEN THE MOUNTAIN CALLS', 16, 30, 20, PALETTE.text, 'left', true);
    text(`Seed ${state.seed}`, 16, 52, 14, PALETTE.muted);
    text(`Region ${player.region} of 9 — ${region.name}`, 340, 52, 14, PALETTE.muted);
    const hpBar = '█'.repeat(Math.ceil((player.hp / PLAYER_MAX_HP) * 12)) + '░'.repeat(12 - Math.ceil((player.hp / PLAYER_MAX_HP) * 12));
    text(`HP ${player.hp}/${PLAYER_MAX_HP} ${hpBar}`, 700, 30, 16, player.hp <= 6 ? PALETTE.red : PALETTE.green);
    text(`Turns ${state.turns}   Kills ${state.kills}   Tonics ${player.tonics} (Q)`, 700, 52, 14, PALETTE.muted);
    if (region.changed) text('THE PASS HAS CHANGED', 1080, 30, 14, PALETTE.orange, 'left', true);
  }

  function drawHud(state) {
    const x = HUD_X;
    let y = MAP_Y + 4;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, MAP_Y, HUD_W, FIELD_H - MAP_Y - 16);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x + 0.5, MAP_Y + 0.5, HUD_W, FIELD_H - MAP_Y - 16);
    const inner = x + 14;
    const widthChars = 36;

    const section = (title, lines, color = PALETTE.text) => {
      text(title, inner, y + 16, 14, PALETTE.gold, 'left', true);
      y += 22;
      for (const line of lines) {
        for (const part of wrap(line, widthChars)) {
          text(part, inner, y + 13, 14, color);
          y += 17;
        }
      }
      y += 8;
    };

    section('QUEST', [questStatusText(state)]);
    section('CLUE', [clueLine(state)], state.quest.clueFound ? PALETTE.purple : PALETTE.muted);
    section('GEAR', [gearLine(state)], PALETTE.cyan);
    const region = currentRegion(state);
    const hazards = [];
    if (region.hazard.ice) hazards.push(`Ice${state.gear.crampons ? ' (crampons: safe)' : ' — slippery without Crampons'}`);
    if (region.hazard.cold) hazards.push(`Cold${state.gear.cloak ? ' (cloak: warm)' : ' — drains HP without a Warm Cloak'}`);
    if (region.hazard.dark) hazards.push(`Dark${state.gear.lantern ? ' (lantern: lit)' : ' — you can barely see'}`);
    if (region.hazard.chasm) hazards.push(`Chasm${state.gear.rope ? ' (rope: crossable)' : ' — needs a Rope'}`);
    section('THIS REGION', hazards.length ? hazards : ['Open trail.']);
    section('LEGEND', ['@ you  w wolf  a archer', 's stalker  B the Beast', '§ shrine  i clue  ! tonic', '> down  < up  T trailhead']);
    // The log keeps one short line per entry so the panel never overflows.
    const shortLog = (state.log.length ? state.log.slice(0, 3) : ['The mountain waits.'])
      .map((line) => (line.length > widthChars ? `${line.slice(0, widthChars - 1)}…` : line));
    section('LOG', shortLog, PALETTE.muted);
    text('Move: arrows / WASD / HJKL', inner, FIELD_H - 58, 12, PALETTE.dim);
    text('Wait: .    Drink tonic: Q', inner, FIELD_H - 40, 12, PALETTE.dim);
  }

  function drawPanel(title, lines, prompt, accent = PALETTE.gold) {
    const width = 560;
    const wrapped = [];
    for (const line of lines) {
      if (line === '') wrapped.push('');
      else wrapped.push(...wrap(line, 56));
    }
    const height = 150 + wrapped.length * 26;
    const x = (FIELD_W - width) / 2 - 40;
    const y = (FIELD_H - height) / 2;
    // Dim the map only: the HUD panel on the right stays bright and readable.
    context.fillStyle = 'rgba(13, 15, 20, 0.88)';
    context.fillRect(0, 0, HUD_X, FIELD_H);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x + 0.5, y + 0.5, width, height);
    text(title, x + width / 2, y + 52, 32, accent, 'center', true);
    wrapped.forEach((line, index) => {
      text(line, x + width / 2, y + 96 + index * 26, 16, PALETTE.text, 'center');
    });
    text(prompt, x + width / 2, y + height - 30, 16, PALETTE.gold, 'center');
  }

  const MOUNTAIN = [
    '        /\\        ',
    '       /  \\       ',
    '      / /\\ \\      ',
    '     / /  \\ \\     ',
    '    /_/    \\_\\    ',
  ];

  function drawTitle(state) {
    drawMap(state);
    drawHud(state);
    const lines = [
      ...MOUNTAIN,
      '',
      `Seed ${state.seed}  ·  Region 1 of 9 — Trailhead`,
      `Quest: ${state.quest.def.name}`,
      state.quest.clueFound ? state.quest.clueText : 'Find the carved stone in region 2 for the true clue.',
      '',
      'One adventurer (@) crosses nine seeded regions, one keyboard turn at a time.',
      'Gear opens the way; the pass changes behind you; death ends the run.',
      '',
      'Move: arrows / WASD / HJKL    Wait: .    Drink tonic: Q',
    ];
    drawPanel('WHEN THE MOUNTAIN CALLS', lines, 'Press Space or Enter to climb');
  }

  function drawOver(state) {
    drawMap(state);
    drawHud(state);
    const outcome = state.outcome;
    const won = outcome && outcome.result === 'won';
    const lines = [
      won ? 'You made it home. The mountain lets you go.' : `You died — ${outcome ? outcome.cause : 'the mountain kept you'}.`,
      '',
      `Quest: ${state.quest.def.name} — ${outcome && outcome.questDone ? 'COMPLETE' : 'unfinished'}`,
      `Regions visited: ${outcome ? outcome.regionsVisited : 0} of 9    Kills: ${outcome ? outcome.kills : 0}    Turns: ${outcome ? outcome.turns : 0}`,
      '',
      CREDITS,
    ];
    drawPanel(won ? 'THE MOUNTAIN LETS YOU GO' : 'THE RUN ENDS', lines, 'Press Space or Enter to climb again', won ? PALETTE.green : PALETTE.red);
  }

  function draw(state, screen) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawTopBar(state);
    if (screen === SCREEN_TITLE) {
      drawTitle(state);
      return;
    }
    drawMap(state);
    drawHud(state);
    if (screen === SCREEN_OVER) drawOver(state);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
