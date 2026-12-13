// Keyboard and mouse/touch input. Pointer coordinates are converted from
// device pixels to the 1280x720 logical stage using the letterbox transform
// the renderer computed, so clicks land where the player sees them.
import { mazeGeom } from './render.js';

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
};

export function attachInput(game, canvas, actions) {
  const toLogical = (event) => {
    const rect = canvas.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (canvas.width / rect.width);
    const py = (event.clientY - rect.top) * (canvas.height / rect.height);
    return {
      x: (px - game.view.ox) / game.view.scale,
      y: (py - game.view.oy) / game.view.scale,
    };
  };

  const buttonAt = (x, y) => {
    // Later buttons are drawn on top, so search in reverse.
    for (let i = game.buttons.length - 1; i >= 0; i--) {
      const b = game.buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
    }
    return null;
  };

  canvas.addEventListener('pointerdown', (event) => {
    game.audio.unlock();
    const { x, y } = toLogical(event);
    const button = buttonAt(x, y);
    if (button) {
      actions.onButton(button.id);
      return;
    }
    if (game.screen === 'playing' && !game.helpOpen && game.maze) {
      const geom = mazeGeom(game);
      const tx = Math.floor((x - geom.ox) / geom.tile);
      const ty = Math.floor((y - geom.oy) / geom.tile);
      if (tx >= 0 && ty >= 0 && tx < game.maze.cols && ty < game.maze.rows) {
        actions.orderMoveTo(tx, ty);
      }
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const { x, y } = toLogical(event);
    const button = buttonAt(x, y);
    game.hoverId = button ? button.id : null;
    canvas.style.cursor = button ? 'pointer' : 'default';
  });

  window.addEventListener('keydown', (event) => {
    game.audio.unlock();
    const dir = KEYMAP[event.code];
    if (dir) {
      game.keys.add(dir);
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case 'KeyP':
      case 'Escape':
        if (game.helpOpen) game.helpOpen = false;
        else actions.onButton('pause');
        break;
      case 'KeyM':
        actions.onButton('mute');
        break;
      case 'KeyH':
      case 'Slash':
        actions.onButton('help');
        break;
      case 'KeyR':
        if (game.screen === 'playing' || game.screen === 'paused') {
          actions.onButton('restart');
        }
        break;
      case 'Enter':
      case 'Space':
        event.preventDefault();
        if (game.helpOpen) game.helpOpen = false;
        else if (game.screen === 'title') actions.onButton('start');
        else if (game.screen === 'levelDone') actions.onButton('next');
        else if (game.screen === 'finalDone') actions.onButton('again');
        else if (game.screen === 'paused') actions.onButton('resume');
        break;
      case 'Digit1':
      case 'Digit2':
      case 'Digit3':
        if (game.screen === 'title') {
          actions.onButton(`level:${Number(event.code.slice(5)) - 1}`);
        }
        break;
      default:
        break;
    }
  });

  window.addEventListener('keyup', (event) => {
    const dir = KEYMAP[event.code];
    if (dir) game.keys.delete(dir);
  });

  window.addEventListener('blur', () => {
    game.keys.clear();
    if (game.screen === 'playing' && !game.shotMode) game.screen = 'paused';
  });
}
