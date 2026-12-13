// The Lantern Hedge — game state and rules.
//
// You are a small lantern-bearer crossing a dusk hedge garden. Reach the
// Moon Gate in each of three gardens before your oil runs low: firefly jars
// hidden in dead ends refill the lantern, and shadow moths that touch you
// drink its light. The map fills in as you explore; every run is timed and
// its steps are counted.
import { LEVELS, TUNING, VIEW_W, VIEW_H } from './config.js';
import { mulberry32 } from './rng.js';
import { generateMaze, placeJars, bfsPath, bfsDistances, idx, isWall } from './maze.js';
import { AudioEngine } from './audio.js';
import { render } from './render.js';
import { attachInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const baseSeed = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isFinite(baseSeed) ? baseSeed : (Math.random() * 1e9) | 0;
const shotName = params.get('shot');

export const game = {
  seed,
  shotMode: Boolean(shotName),
  screen: 'title', // title | playing | paused | levelDone | finalDone
  helpOpen: false,
  levelIndex: 0,
  unlocked: 1, // levels selectable on the title screen
  maze: null,
  jars: [],
  moths: [],
  explored: null,
  exploredCount: 0,
  player: null,
  keys: new Set(),
  clickPath: [], // remaining waypoints from a click-to-move
  particles: [],
  ambientFlies: [],
  timer: 0,
  steps: 0,
  lastCell: null,
  oil: TUNING.startOil,
  fireflies: 0,
  score: 0,
  levelScoreStart: 0,
  totals: { time: 0, steps: 0, fireflies: 0, jarsTotal: 0, starSum: 0 },
  lastResult: null,
  clock: 0, // animation clock (frozen in shot mode)
  hitFlash: 0,
  drainFx: null, // { x, y, age, life } — moth drinking the lantern light
  floaters: [], // { x, y, text, age, life } — floating "-16 oil" labels
  toast: null, // { text, until }
  buttons: [],
  view: { scale: 1, ox: 0, oy: 0 },
  audio: new AudioEngine(),
  stepSoundAt: 0,
};

function makePlayer(maze) {
  return {
    x: maze.start.x + 0.5,
    y: maze.start.y + 0.5,
    vx: 0,
    vy: 0,
    face: 1, // 1 right, -1 left
    walkPhase: 0,
    moving: false,
    invuln: 0,
  };
}

function spawnMoths(level, maze, rng) {
  const dist = bfsDistances(maze, maze.start.x, maze.start.y);
  const farRooms = maze.rooms.filter(
    (r) => dist[idx(maze.cols, r.x, r.y)] > maze.solutionLength * 0.45 &&
           !(r.x === maze.exit.x && r.y === maze.exit.y));
  const moths = [];
  for (let i = 0; i < level.moths && farRooms.length > 0; i++) {
    const room = farRooms[Math.floor(rng() * farRooms.length)];
    moths.push({
      x: room.x + 0.5,
      y: room.y + 0.5,
      path: [],
      phase: rng() * Math.PI * 2,
      speed: TUNING.mothSpeed * (0.9 + rng() * 0.25),
    });
  }
  return moths;
}

export function startLevel(levelIndex, { keepScore = true } = {}) {
  const level = LEVELS[levelIndex];
  const rng = mulberry32(game.seed + levelIndex * 7919);
  game.levelIndex = levelIndex;
  game.maze = generateMaze(level.cols, level.rows, rng);
  game.jars = placeJars(game.maze, level.jars, rng);
  game.moths = spawnMoths(level, game.maze, rng);
  game.explored = new Uint8Array(level.cols * level.rows);
  game.exploredCount = 0;
  game.player = makePlayer(game.maze);
  game.clickPath = [];
  game.particles = [];
  game.timer = 0;
  game.steps = 0;
  game.lastCell = { x: game.maze.start.x, y: game.maze.start.y };
  game.oil = TUNING.startOil;
  game.fireflies = 0;
  if (!keepScore) {
    game.score = 0;
    game.totals = { time: 0, steps: 0, fireflies: 0, jarsTotal: 0, starSum: 0 };
  }
  game.drainFx = null;
  game.floaters = [];
  game.levelScoreStart = game.score;
  game.lastResult = null;
  game.helpOpen = false;
  game.screen = 'playing';
  revealAround(game.player.x, game.player.y);
  game.audio.levelStart();
  showToast(`${level.name} — find the Moon Gate`);
}

export function showToast(text, seconds = 2.6) {
  game.toast = { text, until: game.clock + seconds };
}

/** Mark tiles within lantern range as explored (the map fills as you go). */
export function revealAround(px, py) {
  const { cols, rows } = game.maze;
  const r = TUNING.exploreRadius;
  const x0 = Math.max(0, Math.floor(px - r));
  const x1 = Math.min(cols - 1, Math.ceil(px + r));
  const y0 = Math.max(0, Math.floor(py - r));
  const y1 = Math.min(rows - 1, Math.ceil(py + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - px;
      const dy = y + 0.5 - py;
      if (dx * dx + dy * dy > r * r) continue;
      const i = idx(cols, x, y);
      if (!game.explored[i]) {
        game.explored[i] = 1;
        game.exploredCount++;
      }
    }
  }
}

export function exploredFraction() {
  if (!game.maze) return 0;
  return game.exploredCount / (game.maze.cols * game.maze.rows);
}

/** Circle-vs-hedge collision, resolved one axis at a time so walls slide. */
function tryMove(entity, dx, dy, radius) {
  const maze = game.maze;
  const collides = (x, y) => {
    const x0 = Math.floor(x - radius);
    const x1 = Math.floor(x + radius);
    const y0 = Math.floor(y - radius);
    const y1 = Math.floor(y + radius);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!isWall(maze, tx, ty)) continue;
        const nearX = Math.max(tx, Math.min(x, tx + 1));
        const nearY = Math.max(ty, Math.min(y, ty + 1));
        const ddx = x - nearX;
        const ddy = y - nearY;
        if (ddx * ddx + ddy * ddy < radius * radius) return true;
      }
    }
    return false;
  };
  if (!collides(entity.x + dx, entity.y)) entity.x += dx;
  else entity.vx = 0;
  if (!collides(entity.x, entity.y + dy)) entity.y += dy;
  else entity.vy = 0;
}

function burst(x, y, count, color, speed = 1.6) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * speed;
    game.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 0.5,
      life: 0.7 + Math.random() * 0.7,
      age: 0,
      color,
      size: 0.03 + Math.random() * 0.05,
    });
  }
}

function finishLevel() {
  const level = LEVELS[game.levelIndex];
  const jarFraction = game.jars.length ? game.fireflies / game.jars.length : 0;
  let stars = 1;
  if (game.timer <= level.parTime) stars++;
  if (jarFraction >= 0.6) stars++;
  const timeBonus = Math.max(0, Math.round((level.parTime * 1.6 - game.timer) * 4));
  const oilBonus = Math.round(game.oil * 3);
  const gained = 500 + timeBonus + oilBonus;
  game.score += gained;
  game.totals.time += game.timer;
  game.totals.steps += game.steps;
  game.totals.fireflies += game.fireflies;
  game.totals.jarsTotal += game.jars.length;
  game.totals.starSum = (game.totals.starSum ?? 0) + stars;
  game.unlocked = Math.max(game.unlocked, Math.min(LEVELS.length, game.levelIndex + 2));
  game.lastResult = {
    stars,
    time: game.timer,
    steps: game.steps,
    fireflies: game.fireflies,
    jarsTotal: game.jars.length,
    oilLeft: Math.round(game.oil),
    explored: Math.round(exploredFraction() * 100),
    gained,
    score: game.score,
  };
  game.screen = game.levelIndex === LEVELS.length - 1 ? 'finalDone' : 'levelDone';
  game.clickPath = [];
  burst(game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, 46, '#ffe3a3', 2.4);
  game.audio.win();
}

function updatePlayer(dt) {
  const p = game.player;
  const level = LEVELS[game.levelIndex];
  let ax = 0;
  let ay = 0;
  if (game.keys.has('left')) ax -= 1;
  if (game.keys.has('right')) ax += 1;
  if (game.keys.has('up')) ay -= 1;
  if (game.keys.has('down')) ay += 1;

  if (ax !== 0 || ay !== 0) {
    game.clickPath = []; // keyboard takes over from click-to-move
    const len = Math.hypot(ax, ay);
    ax /= len;
    ay /= len;
  } else if (game.clickPath.length > 0) {
    const target = game.clickPath[0];
    const dx = target.x + 0.5 - p.x;
    const dy = target.y + 0.5 - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.12) {
      game.clickPath.shift();
    } else {
      ax = dx / dist;
      ay = dy / dist;
    }
  }

  const oilFactor = game.oil <= 0 ? 0.58 : 1; // a dry lantern slows you down
  const maxSpeed = TUNING.playerSpeed * oilFactor;
  p.vx += ax * TUNING.playerAccel * dt;
  p.vy += ay * TUNING.playerAccel * dt;
  // Friction when no input on an axis.
  if (ax === 0) p.vx -= p.vx * Math.min(1, dt * 10);
  if (ay === 0) p.vy -= p.vy * Math.min(1, dt * 10);
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > maxSpeed) {
    p.vx = (p.vx / speed) * maxSpeed;
    p.vy = (p.vy / speed) * maxSpeed;
  }
  tryMove(p, p.vx * dt, p.vy * dt, TUNING.playerRadius);
  p.moving = speed > 0.35;
  if (p.moving) {
    p.walkPhase += dt * speed * 3.4;
    if (Math.abs(p.vx) > 0.25) p.face = p.vx > 0 ? 1 : -1;
    if (game.clock >= game.stepSoundAt) {
      game.audio.step();
      game.stepSoundAt = game.clock + 0.34;
    }
  }
  if (p.invuln > 0) p.invuln -= dt;

  // Steps counted per new tile entered; the run is counted as well as timed.
  const cell = { x: Math.floor(p.x), y: Math.floor(p.y) };
  if (cell.x !== game.lastCell.x || cell.y !== game.lastCell.y) {
    game.steps++;
    game.lastCell = cell;
  }
  revealAround(p.x, p.y);

  // Oil burns down; jars in the dead ends refill it.
  game.oil = Math.max(0, game.oil - level.oilDrain * dt);
  for (const jar of game.jars) {
    if (jar.taken) continue;
    const dx = jar.tx + 0.5 - p.x;
    const dy = jar.ty + 0.5 - p.y;
    if (dx * dx + dy * dy < 0.42) {
      jar.taken = true;
      game.fireflies++;
      game.oil = Math.min(100, game.oil + TUNING.jarOilGain);
      game.score += 150;
      burst(jar.tx + 0.5, jar.ty + 0.5, 22, '#ffca6a', 1.8);
      showToast(`Firefly jar! Lantern refilled · ${game.fireflies}/${game.jars.length}`);
      game.audio.pickup();
    }
  }

  if (cell.x === game.maze.exit.x && cell.y === game.maze.exit.y) {
    finishLevel();
  }
}

function updateMoths(dt) {
  const p = game.player;
  const rng = Math.random;
  for (const moth of game.moths) {
    if (moth.path.length === 0) {
      // Wander: pick a random room and drift there along the paths.
      const room = game.maze.rooms[Math.floor(rng() * game.maze.rooms.length)];
      const path = bfsPath(game.maze, Math.floor(moth.x), Math.floor(moth.y), room.x, room.y);
      if (path && path.length > 1) moth.path = path.slice(1);
    }
    if (moth.path.length > 0) {
      const target = moth.path[0];
      const dx = target.x + 0.5 - moth.x;
      const dy = target.y + 0.5 - moth.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.1) moth.path.shift();
      else {
        moth.x += (dx / dist) * moth.speed * dt;
        moth.y += (dy / dist) * moth.speed * dt;
      }
    }
    // A touch drinks lantern oil and knocks you back.
    const dx = p.x - moth.x;
    const dy = p.y - moth.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.58 && p.invuln <= 0 && game.screen === 'playing') {
      game.oil = Math.max(0, game.oil - TUNING.mothOilLoss);
      p.invuln = 1.6;
      game.hitFlash = 1;
      const push = 4.4 / Math.max(dist, 0.05);
      p.vx += dx * push;
      p.vy += dy * push;
      game.clickPath = [];
      burst(p.x, p.y, 16, '#8f7fd6', 1.5);
      // Visible drain: violet stream bearer → moth + floating "-16 oil".
      game.drainFx = { x: moth.x, y: moth.y, age: 0, life: 1.15 };
      game.floaters.push({
        x: p.x, y: p.y - 0.75,
        text: `-${TUNING.mothOilLoss} oil`, age: 0, life: 1.5,
      });
      for (let i = 0; i < 10; i++) {
        game.particles.push({
          x: p.x + (Math.random() - 0.5) * 0.2,
          y: p.y - 0.1 + (Math.random() - 0.5) * 0.2,
          vx: -dx * (1.6 + Math.random()),
          vy: -dy * (1.6 + Math.random()) - 0.3,
          life: 0.45 + Math.random() * 0.3,
          age: 0,
          color: i % 3 === 0 ? '#ffe3a3' : '#b7a6f2',
          size: 0.035 + Math.random() * 0.04,
        });
      }
      showToast('A shadow moth drank your light!');
      game.audio.mothHit();
    }
  }
}

function updateParticles(dt) {
  for (const particle of game.particles) {
    particle.age += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy -= dt * 0.7; // sparks drift upward
    particle.vx *= 1 - dt * 1.6;
  }
  game.particles = game.particles.filter((particle) => particle.age < particle.life);
}

function update(dt) {
  game.clock += dt;
  if (game.hitFlash > 0) game.hitFlash = Math.max(0, game.hitFlash - dt * 2.2);
  if (game.drainFx) {
    game.drainFx.age += dt;
    if (game.drainFx.age >= game.drainFx.life) game.drainFx = null;
  }
  for (const floater of game.floaters) floater.age += dt;
  game.floaters = game.floaters.filter((floater) => floater.age < floater.life);
  updateParticles(dt);
  if (game.screen !== 'playing' || game.helpOpen) return;
  game.timer += dt;
  updatePlayer(dt);
  if (game.screen === 'playing') updateMoths(dt); // finishLevel may have fired
}

/** Click-to-move: pathfind to the clicked tile (or the nearest open one). */
export function orderMoveTo(tx, ty) {
  if (game.screen !== 'playing') return;
  let target = { x: tx, y: ty };
  if (isWall(game.maze, tx, ty)) {
    // Snap a hedge click to the closest open tile nearby.
    let best = null;
    let bestDist = Infinity;
    for (let y = ty - 2; y <= ty + 2; y++) {
      for (let x = tx - 2; x <= tx + 2; x++) {
        if (isWall(game.maze, x, y)) continue;
        const d = (x - tx) ** 2 + (y - ty) ** 2;
        if (d < bestDist) {
          bestDist = d;
          best = { x, y };
        }
      }
    }
    if (!best) return;
    target = best;
  }
  const path = bfsPath(
    game.maze,
    Math.floor(game.player.x), Math.floor(game.player.y),
    target.x, target.y);
  if (path && path.length > 1) game.clickPath = path.slice(1);
}

export function onButton(id) {
  game.audio.unlock();
  game.audio.click();
  if (id === 'pause') {
    if (game.screen === 'playing') game.screen = 'paused';
    else if (game.screen === 'paused') game.screen = 'playing';
  } else if (id === 'mute') {
    game.audio.setMuted(!game.audio.muted);
  } else if (id === 'help') {
    game.helpOpen = !game.helpOpen;
  } else if (id === 'closeHelp') {
    game.helpOpen = false;
  } else if (id === 'start') {
    startLevel(game.levelIndex, { keepScore: false });
  } else if (id.startsWith('level:')) {
    const n = Number(id.slice(6));
    if (n < game.unlocked) game.levelIndex = n;
  } else if (id === 'resume') {
    game.screen = 'playing';
  } else if (id === 'restart') {
    game.score = game.levelScoreStart;
    startLevel(game.levelIndex);
  } else if (id === 'next') {
    startLevel(Math.min(LEVELS.length - 1, game.levelIndex + 1));
  } else if (id === 'again') {
    startLevel(0, { keepScore: false });
  } else if (id === 'title') {
    game.screen = 'title';
    setupTitleGarden();
  }
}

/** The title screen shows the first garden, dim and waiting. */
function setupTitleGarden() {
  const level = LEVELS[0];
  const rng = mulberry32(game.seed);
  game.maze = generateMaze(level.cols, level.rows, rng);
  game.jars = placeJars(game.maze, level.jars, rng);
  game.moths = spawnMoths(level, game.maze, rng);
  game.explored = new Uint8Array(level.cols * level.rows).fill(1);
  game.exploredCount = level.cols * level.rows;
  game.player = makePlayer(game.maze);
  game.clickPath = [];
  game.timer = 0;
  game.steps = 0;
  game.oil = TUNING.startOil;
  game.fireflies = 0;
}

// Ambient drifting fireflies over the whole stage (pure decoration).
for (let i = 0; i < 42; i++) {
  game.ambientFlies.push({
    x: Math.random() * VIEW_W,
    y: 70 + Math.random() * (VIEW_H - 90),
    phase: Math.random() * Math.PI * 2,
    drift: 0.4 + Math.random() * 0.9,
  });
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  const scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
  game.view = {
    scale,
    ox: (canvas.width - VIEW_W * scale) / 2,
    oy: (canvas.height - VIEW_H * scale) / 2,
    dpr,
  };
  if (game.shotMode) draw();
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#070a1c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(game.view.scale, 0, 0, game.view.scale, game.view.ox, game.view.oy);
  render(ctx, game);
}

attachInput(game, canvas, { orderMoveTo, onButton, startLevel });
window.addEventListener('resize', resize);

if (shotName) {
  // Staged, deterministic states for screenshots: frozen clock, fixed seed.
  game.clock = 12.35;
  stageShot(game, shotName, { startLevel, revealAround });
  resize();
  draw();
  document.title = `The Lantern Hedge — shot ${shotName}`;
} else {
  setupTitleGarden();
  resize();
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
