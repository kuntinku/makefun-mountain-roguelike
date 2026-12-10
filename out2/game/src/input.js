// input.js — keyboard turns. One keypress is one turn: arrows, WASD or vi keys
// to move, '.' or Space to wait, Q to drink a tonic, Enter/Space to confirm on
// the title and end screens. Handlers are registered by main.js; this file only
// translates keys into calls, so a press is never counted twice.
const MOVES = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyK: [0, -1],
  KeyJ: [0, 1],
  KeyH: [-1, 0],
  KeyL: [1, 0],
};

export function createInput(handlers) {
  window.addEventListener('keydown', (event) => {
    const move = MOVES[event.code];
    if (move) {
      event.preventDefault();
      handlers.onMove(move[0], move[1]);
      return;
    }
    if (event.code === 'Period' || event.code === 'Space') {
      event.preventDefault();
      if (handlers.onWait) handlers.onWait();
      else handlers.onConfirm();
      return;
    }
    if (event.code === 'KeyQ') {
      handlers.onTonic();
      return;
    }
    if (event.code === 'Enter') {
      handlers.onConfirm();
    }
  });
  window.addEventListener('blur', () => {
    // Nothing held: every key is one discrete turn, so losing focus loses nothing.
  });
}
