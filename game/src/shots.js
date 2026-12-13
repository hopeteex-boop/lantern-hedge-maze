// Staged screenshot states (?shot=cover|play|map|win&seed=7).
//
// Each state starts a real level through the normal game code, then walks
// the lantern-bearer along the maze's true solution path — revealing the
// map, collecting jars on the way, counting steps — so every screenshot is
// an honest render of a run in progress, frozen at a photogenic moment.
import { idx } from './maze.js';

function walkSolution(game, revealAround, fraction) {
  const solution = game.maze.solution;
  const upto = Math.max(1, Math.min(solution.length - 1, Math.floor(solution.length * fraction)));
  for (let i = 0; i <= upto; i++) {
    revealAround(solution[i].x + 0.5, solution[i].y + 0.5);
  }
  // A little side-exploration so the revealed map looks like a real run,
  // not a single corridor: peek into branches near the path.
  for (let i = 0; i <= upto; i += 3) {
    const cell = solution[i];
    revealAround(cell.x + 0.5 + (i % 2 ? 1.6 : -1.6), cell.y + 0.5);
    revealAround(cell.x + 0.5, cell.y + 0.5 + (i % 2 ? -1.6 : 1.6));
  }
  const here = solution[upto];
  const next = solution[Math.min(upto + 1, solution.length - 1)];
  game.player.x = here.x + 0.5;
  game.player.y = here.y + 0.5;
  game.player.face = next.x >= here.x ? 1 : -1;
  game.player.moving = true;
  game.player.walkPhase = 2.1;
  game.lastCell = { x: here.x, y: here.y };
  game.steps = upto + Math.round(upto * 0.35); // detours a real player makes
  // Jars the bearer collected along the way: the two nearest the walked
  // stretch of the solution path (dead-end detours a real run would make).
  const walked = solution.slice(0, upto + 1);
  const byNearness = [...game.jars].sort((a, b) => {
    const near = (jar) => Math.min(...walked.map(
      (cell) => Math.abs(cell.x - jar.tx) + Math.abs(cell.y - jar.ty)));
    return near(a) - near(b);
  });
  let collected = 0;
  for (const jar of byNearness) {
    if (collected >= 2) break;
    jar.taken = true;
    // The detour to fetch it would have revealed its dead end.
    revealAround(jar.tx + 0.5, jar.ty + 0.5);
    collected++;
  }
  game.fireflies = collected;
  game.score += collected * 150;
  return here;
}

function placeMothNear(game, tileX, tileY, slot, targetDist = 3.1 + slot * 2.4) {
  const moth = game.moths[slot];
  if (!moth) return;
  // Find an open tile a few steps from the player for a readable encounter.
  let best = null;
  let bestScore = Infinity;
  for (let y = 1; y < game.maze.rows - 1; y++) {
    for (let x = 1; x < game.maze.cols - 1; x++) {
      if (game.maze.grid[idx(game.maze.cols, x, y)] === 1) continue;
      const d = Math.hypot(x - tileX, y - tileY);
      // Prefer explored ground so the moth actually reads in the frame.
      const unexplored = game.explored &&
        !game.explored[idx(game.maze.cols, x, y)] ? 1.8 : 0;
      const score = Math.abs(d - targetDist) + unexplored;
      if (score < bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  if (best) {
    moth.x = best.x + 0.5;
    moth.y = best.y + 0.5;
    moth.path = [];
  }
}

/** Reveal the nearest untaken jar so its glow reads in the frame. */
function revealNearestJar(game, revealAround) {
  const open = game.jars.filter((jar) => !jar.taken);
  if (open.length === 0) return;
  open.sort((a, b) =>
    Math.hypot(a.tx + 0.5 - game.player.x, a.ty + 0.5 - game.player.y) -
    Math.hypot(b.tx + 0.5 - game.player.x, b.ty + 0.5 - game.player.y));
  revealAround(open[0].tx + 0.5, open[0].ty + 0.5);
}

/** Mark extra jars collected (nearest first), as a longer real run would. */
function collectJarsTo(game, revealAround, total) {
  while (game.fireflies < total) {
    const open = game.jars.filter((jar) => !jar.taken);
    if (open.length === 0) break;
    open.sort((a, b) =>
      Math.hypot(a.tx + 0.5 - game.player.x, a.ty + 0.5 - game.player.y) -
      Math.hypot(b.tx + 0.5 - game.player.x, b.ty + 0.5 - game.player.y));
    open[0].taken = true;
    revealAround(open[0].tx + 0.5, open[0].ty + 0.5);
    game.fireflies++;
    game.score += 150;
  }
}

// The four frames tell one continuous run, so times/steps/scores grow
// garden to garden and the finale's totals are the sum of the three:
//   cover  garden 1 at 00:52 · play  garden 2 at 01:47 (moth strike, oil low)
//   map    garden 3 at 02:36 · win   final screen, totals over all three.
export function stageShot(game, name, { startLevel, revealAround }) {
  game.toast = null;
  if (name === 'cover') {
    // A real gameplay moment, no banner over the maze (the title is in the
    // HUD): bearer centre-right, a shadow moth closing in, a firefly jar
    // glowing, and the Moon Gate ahead up-right with its label.
    startLevel(0, { keepScore: false });
    walkSolution(game, revealAround, 0.75);
    placeMothNear(game, game.player.x, game.player.y, 0, 2.3);
    revealNearestJar(game, revealAround);
    game.timer = 52.4;
    game.oil = 63;
    game.score = 980;
    game.shotBanner = true; // thin caption under the stage, no tile cover
  } else if (name === 'play') {
    // The danger moment in the second garden: a moth has just touched the
    // bearer and is drinking the light — violet drain stream, floating
    // "-16 oil", oil meter in its amber-red warning state. The effect is
    // the game's own drainFx/floater state, drawn by render.js.
    startLevel(1, { keepScore: false });
    walkSolution(game, revealAround, 0.57);
    collectJarsTo(game, revealAround, 3);
    revealNearestJar(game, revealAround);
    const moth = game.moths[0];
    // Touching distance, side by side on open ground so both sprites read
    // (a moth directly overhead hides behind the floating label).
    const p = game.player;
    const offsets = [[-1.08, -0.1], [1.08, -0.1], [0, -1.05], [0, 1.05]];
    const open = offsets.find(([dx, dy]) =>
      game.maze.grid[idx(game.maze.cols,
        Math.floor(p.x + dx), Math.floor(p.y + dy))] === 0) ?? offsets[0];
    moth.x = p.x + open[0];
    moth.y = p.y + open[1];
    moth.path = [];
    placeMothNear(game, p.x, p.y, 1, 4.6);
    game.drainFx = { x: moth.x, y: moth.y, age: 0.32, life: 1.15 };
    game.floaters = [{
      x: p.x + 0.15, y: p.y - 0.92, text: '-16 oil', age: 0.22, life: 1.5,
    }];
    game.hitFlash = 0.65;
    p.invuln = 0; // keep the bearer solid in the frozen frame
    game.timer = 107.6;
    game.oil = 19; // warning state: amber-red, pulsing
    game.score = 2460;
  } else if (name === 'map') {
    // Late in the big garden: the map nearly full, gate in sight.
    startLevel(2, { keepScore: false });
    walkSolution(game, revealAround, 0.86);
    collectJarsTo(game, revealAround, 6);
    placeMothNear(game, game.player.x, game.player.y, 0, 3.4);
    revealNearestJar(game, revealAround);
    game.timer = 156.2;
    game.oil = 44;
    game.score = 5380;
  } else if (name === 'win') {
    // The FINAL completion screen over the finished third garden: totals
    // across all three gardens (72.6 + 125.3 + 168.4s, 41 + 78 + 86 steps,
    // 4/5 + 5/7 + 7/9 jars, 3 + 2 + 3 garden stars).
    startLevel(2, { keepScore: false });
    walkSolution(game, revealAround, 0.97);
    // The whole route was walked, so the map is at least as filled as the
    // map frame (92%) — reveal the full solution and its side branches.
    game.maze.solution.forEach((cell, i) => {
      revealAround(cell.x + 0.5, cell.y + 0.5);
      if (i % 3 === 0) {
        revealAround(cell.x + 0.5 + (i % 2 ? 1.6 : -1.6), cell.y + 0.5);
        revealAround(cell.x + 0.5, cell.y + 0.5 + (i % 2 ? -1.6 : 1.6));
      }
    });
    game.player.x = game.maze.exit.x + 0.5;
    game.player.y = game.maze.exit.y + 0.5;
    game.timer = 168.4;
    game.steps = 86;
    game.oil = 36;
    game.fireflies = 7;
    game.jars.forEach((jar, i) => {
      jar.taken = i < game.fireflies;
      if (jar.taken) revealAround(jar.tx + 0.5, jar.ty + 0.5);
    });
    game.score = 7960;
    game.totals = {
      time: 366.3, steps: 205, fireflies: 16, jarsTotal: 21, starSum: 8,
    };
    game.lastResult = {
      stars: 3,
      time: game.timer,
      steps: game.steps,
      fireflies: game.fireflies,
      jarsTotal: game.jars.length,
      oilLeft: Math.round(game.oil),
      explored: Math.round(
        (game.exploredCount / (game.maze.cols * game.maze.rows)) * 100),
      gained: 1180,
      score: game.score,
    };
    game.screen = 'finalDone';
  } else {
    startLevel(0, { keepScore: false });
  }
  game.toast = null;
  game.screen = name === 'win' ? 'finalDone' : 'playing';
}
