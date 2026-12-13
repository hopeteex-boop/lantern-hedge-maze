// Hedge-maze generation and pathfinding.
//
// The maze is a tile grid (cols x rows, both odd). Odd/odd tiles are garden
// rooms; the tiles between them are hedge walls that generation may carve
// away. grid[i] is 1 for hedge, 0 for open path. Start is the bottom-left
// room; the Moon Gate stands in whichever room is farthest from it by path.
import { shuffle } from './rng.js';
import { TUNING } from './config.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function idx(cols, x, y) {
  return y * cols + x;
}

export function inBounds(cols, rows, x, y) {
  return x >= 0 && y >= 0 && x < cols && y < rows;
}

export function isWall(maze, x, y) {
  if (!inBounds(maze.cols, maze.rows, x, y)) return true;
  return maze.grid[idx(maze.cols, x, y)] === 1;
}

/** Breadth-first distances from (sx, sy) over open tiles. -1 = unreachable. */
export function bfsDistances(maze, sx, sy) {
  const { cols, rows, grid } = maze;
  const dist = new Int32Array(cols * rows).fill(-1);
  const queue = [idx(cols, sx, sy)];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % cols;
    const cy = (cur / cols) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!inBounds(cols, rows, nx, ny)) continue;
      const ni = idx(cols, nx, ny);
      if (grid[ni] === 1 || dist[ni] !== -1) continue;
      dist[ni] = dist[cur] + 1;
      queue.push(ni);
    }
  }
  return dist;
}

/** Shortest open-tile path from (sx, sy) to (tx, ty) as [{x, y}, ...], or null. */
export function bfsPath(maze, sx, sy, tx, ty) {
  const { cols, rows, grid } = maze;
  if (isWall(maze, tx, ty)) return null;
  const prev = new Int32Array(cols * rows).fill(-2);
  const start = idx(cols, sx, sy);
  const goal = idx(cols, tx, ty);
  prev[start] = -1;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur === goal) break;
    const cx = cur % cols;
    const cy = (cur / cols) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!inBounds(cols, rows, nx, ny)) continue;
      const ni = idx(cols, nx, ny);
      if (grid[ni] === 1 || prev[ni] !== -2) continue;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  if (prev[goal] === -2) return null;
  const path = [];
  for (let cur = goal; cur !== -1; cur = prev[cur]) {
    path.push({ x: cur % cols, y: (cur / cols) | 0 });
  }
  return path.reverse();
}

/**
 * Generate a maze with a recursive-backtracker over the room lattice, then
 * braid a few extra loops so the garden has shortcuts worth remembering.
 */
export function generateMaze(cols, rows, rng) {
  const grid = new Uint8Array(cols * rows).fill(1);
  const roomCols = (cols - 1) / 2;
  const roomRows = (rows - 1) / 2;
  const seen = new Uint8Array(roomCols * roomRows);
  const stack = [[0, roomRows - 1]]; // start room: bottom-left
  seen[(roomRows - 1) * roomCols] = 1;
  grid[idx(cols, 1, rows - 2)] = 0;

  while (stack.length > 0) {
    const [rx, ry] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of DIRS) {
      const nx = rx + dx;
      const ny = ry + dy;
      if (nx < 0 || ny < 0 || nx >= roomCols || ny >= roomRows) continue;
      if (seen[ny * roomCols + nx]) continue;
      options.push([nx, ny, dx, dy]);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const [nx, ny, dx, dy] = options[Math.floor(rng() * options.length)];
    // Carve the hedge tile between the two rooms, then the room itself.
    grid[idx(cols, rx * 2 + 1 + dx, ry * 2 + 1 + dy)] = 0;
    grid[idx(cols, nx * 2 + 1, ny * 2 + 1)] = 0;
    seen[ny * roomCols + nx] = 1;
    stack.push([nx, ny]);
  }

  // Braiding: knock through a few hedges that separate two open tiles,
  // turning dead ends into loops.
  const candidates = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[idx(cols, x, y)] !== 1) continue;
      const horiz = grid[idx(cols, x - 1, y)] === 0 && grid[idx(cols, x + 1, y)] === 0;
      const vert = grid[idx(cols, x, y - 1)] === 0 && grid[idx(cols, x, y + 1)] === 0;
      if (horiz !== vert) candidates.push([x, y]);
    }
  }
  shuffle(rng, candidates);
  const braidCount = Math.floor(candidates.length * TUNING.braidChance);
  for (let i = 0; i < braidCount; i++) {
    const [x, y] = candidates[i];
    grid[idx(cols, x, y)] = 0;
  }

  const maze = { cols, rows, grid, start: { x: 1, y: rows - 2 }, exit: null, deadEnds: [], rooms: [] };
  const dist = bfsDistances(maze, maze.start.x, maze.start.y);

  // Exit: the room farthest from the start along the paths.
  let best = -1;
  for (let ry = 0; ry < roomRows; ry++) {
    for (let rx = 0; rx < roomCols; rx++) {
      const tx = rx * 2 + 1;
      const ty = ry * 2 + 1;
      maze.rooms.push({ x: tx, y: ty });
      const d = dist[idx(cols, tx, ty)];
      if (d > best) {
        best = d;
        maze.exit = { x: tx, y: ty };
      }
    }
  }
  maze.solutionLength = best;
  maze.solution = bfsPath(maze, maze.start.x, maze.start.y, maze.exit.x, maze.exit.y);

  // Dead ends (rooms with a single open neighbour) — where firefly jars hide.
  for (const room of maze.rooms) {
    if ((room.x === maze.start.x && room.y === maze.start.y) ||
        (room.x === maze.exit.x && room.y === maze.exit.y)) continue;
    let open = 0;
    for (const [dx, dy] of DIRS) {
      if (!isWall(maze, room.x + dx, room.y + dy)) open++;
    }
    if (open === 1) maze.deadEnds.push({ ...room, dist: dist[idx(cols, room.x, room.y)] });
  }
  maze.deadEnds.sort((a, b) => b.dist - a.dist);
  return maze;
}

/** Choose jar tiles: farthest dead ends first, then far rooms as a fallback. */
export function placeJars(maze, count, rng) {
  const chosen = [];
  const used = new Set();
  const take = (x, y) => {
    const key = idx(maze.cols, x, y);
    if (used.has(key)) return;
    used.add(key);
    chosen.push({ tx: x, ty: y, taken: false, phase: rng() * Math.PI * 2 });
  };
  // Spread jars out: take dead ends in distance order but skip near-duplicates.
  for (const spot of maze.deadEnds) {
    if (chosen.length >= count) break;
    if (chosen.some((c) => Math.abs(c.tx - spot.x) + Math.abs(c.ty - spot.y) < 5)) continue;
    take(spot.x, spot.y);
  }
  for (const spot of maze.deadEnds) {
    if (chosen.length >= count) break;
    take(spot.x, spot.y);
  }
  if (chosen.length < count) {
    const dist = bfsDistances(maze, maze.start.x, maze.start.y);
    const rooms = maze.rooms
      .filter((r) => !(r.x === maze.start.x && r.y === maze.start.y) &&
                     !(r.x === maze.exit.x && r.y === maze.exit.y))
      .sort((a, b) => dist[idx(maze.cols, b.x, b.y)] - dist[idx(maze.cols, a.x, a.y)]);
    for (const room of rooms) {
      if (chosen.length >= count) break;
      take(room.x, room.y);
    }
  }
  return chosen;
}
