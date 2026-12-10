// main.js — boot and the one loop. The game is turn-based, so there is no
// simulation tick: a keypress is a turn, the enemies answer, and the renderer
// repaints. The game moves between three screens: title, play and run over.
//
// ?seed=N fixes the mountain. ?shot=start|play|return|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { createGame } from './world.js';
import { drinkTonic, playerTurn } from './combat.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createGame(seed);
// A debug handle for local play-testing (read-only from the console).
window.__game = state;
const renderer = createRenderer(canvas);

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  announce('When the Mountain Calls. Press Space or Enter to climb.');

  function startRun() {
    const fresh = createGame(seed);
    Object.assign(state, fresh);
    state.phase = 'play';
    screen = SCREEN_PLAY;
    announce(`Playing. Quest: ${state.quest.def.name}. Region 1 of 9, Trailhead.`);
  }

  function endRun() {
    screen = SCREEN_OVER;
    const outcome = state.outcome;
    announce(outcome && outcome.result === 'won'
      ? `You made it home. Quest complete in ${outcome.turns} turns.`
      : `The run ends. ${outcome ? outcome.cause : ''}`);
  }

  createInput({
    onMove(dx, dy) {
      if (screen !== SCREEN_PLAY) return;
      playerTurn(state, dx, dy);
      if (state.phase === 'over') endRun();
      renderer.draw(state, screen);
    },
    onWait() {
      if (screen !== SCREEN_PLAY) {
        startRun();
        renderer.draw(state, screen);
        return;
      }
      playerTurn(state, 0, 0);
      if (state.phase === 'over') endRun();
      renderer.draw(state, screen);
    },
    onTonic() {
      if (screen !== SCREEN_PLAY) return;
      drinkTonic(state);
      if (state.phase === 'over') endRun();
      renderer.draw(state, screen);
    },
    onConfirm() {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
        startRun();
        renderer.draw(state, screen);
      }
    },
  });

  function frame() {
    requestAnimationFrame(frame);
    renderer.draw(state, screen);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
