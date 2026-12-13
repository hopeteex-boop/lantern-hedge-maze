// Canvas rendering for The Lantern Hedge: a painted dusk garden, lantern
// fog, a filling minimap, and all HUD / overlay screens. Everything is drawn
// with shapes — no images, no emoji, no external assets.
import { VIEW_W, VIEW_H, STAGE, PANEL, LEVELS, PALETTE, FONT } from './config.js';
import { hash2 } from './rng.js';
import { idx, isWall } from './maze.js';

function exploredFraction(game) {
  return game.maze ? game.exploredCount / (game.maze.cols * game.maze.rows) : 0;
}

/** Per-garden palette (teal-green → emerald/violet → indigo moonlit). */
function levelPalette(game) {
  return LEVELS[game.levelIndex].palette;
}

/** Pixel geometry of the maze stage for the current level. */
export function mazeGeom(game) {
  const { cols, rows } = game.maze;
  const tile = Math.floor(Math.min(STAGE.w / cols, STAGE.h / rows));
  const w = tile * cols;
  const h = tile * rows;
  return {
    tile,
    w,
    h,
    ox: STAGE.x + (STAGE.w - w) / 2,
    oy: STAGE.y + (STAGE.h - h) / 2,
  };
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

function text(ctx, str, x, y, { size = 16, color = PALETTE.parchment, font = FONT.ui,
  weight = 400, align = 'left', spacing = 0 } = {}) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(str, x, y);
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

function drawButton(ctx, game, button, { primary = false, small = false } = {}) {
  game.buttons.push(button);
  const hover = game.hoverId === button.id;
  const { x, y, w, h } = button;
  roundRect(ctx, x, y, w, h, 10);
  if (primary) {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, hover ? '#ffd98c' : '#ffca6a');
    grad.addColorStop(1, hover ? '#f2b04e' : '#e39a35');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 227, 163, 0.9)';
  } else {
    ctx.fillStyle = hover ? 'rgba(70, 84, 150, 0.85)' : 'rgba(30, 38, 78, 0.85)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
  }
  ctx.lineWidth = 1.2;
  ctx.stroke();
  if (button.icon) drawIcon(ctx, button.icon, x + w / 2, y + h / 2, button.dim);
  else {
    text(ctx, button.label, x + w / 2, y + h / 2 + 1, {
      size: small ? 14 : 17,
      weight: 650,
      color: primary ? '#3a2703' : PALETTE.parchment,
      align: 'center',
    });
  }
}

function drawIcon(ctx, icon, cx, cy, dim) {
  ctx.save();
  ctx.globalAlpha = dim ? 0.35 : 0.95;
  ctx.fillStyle = PALETTE.parchment;
  ctx.strokeStyle = PALETTE.parchment;
  if (icon === 'pause') {
    ctx.fillRect(cx - 7, cy - 9, 5, 18);
    ctx.fillRect(cx + 2, cy - 9, 5, 18);
  } else if (icon === 'play') {
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy - 10);
    ctx.lineTo(cx + 9, cy);
    ctx.lineTo(cx - 6, cy + 10);
    ctx.closePath();
    ctx.fill();
  } else if (icon === 'sound' || icon === 'mute') {
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy - 4);
    ctx.lineTo(cx - 4, cy - 4);
    ctx.lineTo(cx + 3, cy - 10);
    ctx.lineTo(cx + 3, cy + 10);
    ctx.lineTo(cx - 4, cy + 4);
    ctx.lineTo(cx - 10, cy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    if (icon === 'sound') {
      ctx.beginPath();
      ctx.arc(cx + 5, cy, 6, -0.9, 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 5, cy, 10, -0.9, 0.9);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(cx + 6, cy - 6);
      ctx.lineTo(cx + 13, cy + 6);
      ctx.moveTo(cx + 13, cy - 6);
      ctx.lineTo(cx + 6, cy + 6);
      ctx.stroke();
    }
  } else if (icon === 'help') {
    text(ctx, '?', cx, cy + 1, { size: 22, weight: 700, align: 'center' });
  }
  ctx.restore();
}

function drawBackground(ctx, game) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#0d1332');
  grad.addColorStop(0.55, '#14204a');
  grad.addColorStop(1, '#0a2e33');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Stars, deterministic so the sky never twinkles into noise.
  for (let i = 0; i < 130; i++) {
    const x = hash2(i, 7, 31) * VIEW_W;
    const y = hash2(i, 13, 31) * VIEW_H * 0.85;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(game.clock * 0.7 + i * 1.7));
    ctx.globalAlpha = (0.25 + hash2(i, 3, 31) * 0.6) * tw;
    ctx.fillStyle = '#dfe8ff';
    const r = hash2(i, 5, 31) > 0.92 ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Crescent moon tucked beside the title.
  ctx.save();
  ctx.shadowColor = 'rgba(255, 227, 163, 0.8)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#f7ead0';
  ctx.beginPath();
  ctx.arc(326, 32, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#101736';
  ctx.beginPath();
  ctx.arc(333, 27, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTopBar(ctx, game) {
  const level = LEVELS[game.levelIndex];
  roundRect(ctx, 12, 8, VIEW_W - 24, 56, 14);
  ctx.fillStyle = PALETTE.panel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();

  text(ctx, 'THE LANTERN HEDGE', 28, 27, {
    size: 19, font: FONT.display, weight: 700, color: PALETTE.goldBright, spacing: 1.5,
  });
  text(ctx, `Garden ${game.levelIndex + 1} of 3 · ${level.name}`, 28, 49, {
    size: 13, color: PALETTE.parchmentDim,
  });

  const stats = [
    ['TIME', formatTime(game.timer), 368],
    ['STEPS', String(game.steps), 492],
    ['FIREFLIES', `${game.fireflies} / ${game.jars.length}`, 596],
    ['SCORE', String(game.score), 742],
  ];
  for (const [label, value, x] of stats) {
    text(ctx, label, x, 22, { size: 10.5, weight: 700, color: PALETTE.parchmentDim, spacing: 1.6 });
    text(ctx, value, x, 45, { size: 21, weight: 700, color: PALETTE.parchment });
  }

  // Lantern oil meter. Under 25% it turns amber-red, its frame pulses,
  // and the label itself warns — readable even in a small screenshot.
  const oilX = 862;
  const oilW = 196;
  const low = game.oil < 25 && game.screen === 'playing';
  const pulse = low ? 0.6 + 0.4 * Math.abs(Math.sin(game.clock * 5)) : 1;
  text(ctx, low ? 'LANTERN OIL — LOW' : 'LANTERN OIL', oilX, 22, {
    size: 10.5, weight: 700,
    color: low ? PALETTE.danger : PALETTE.parchmentDim, spacing: 1.6,
  });
  roundRect(ctx, oilX, 34, oilW, 14, 7);
  ctx.fillStyle = low ? 'rgba(26, 9, 16, 0.95)' : 'rgba(10, 14, 36, 0.9)';
  ctx.fill();
  ctx.strokeStyle = low
    ? `rgba(255, 110, 92, ${0.45 + 0.55 * pulse})` : PALETTE.panelEdge;
  ctx.lineWidth = low ? 1.8 : 1;
  ctx.stroke();
  ctx.lineWidth = 1;
  if (game.oil > 0.5) {
    const fillW = Math.max(12, (oilW - 4) * (game.oil / 100));
    const grad = ctx.createLinearGradient(oilX, 0, oilX + oilW, 0);
    grad.addColorStop(0, low ? '#e83e2e' : '#e39a35');
    grad.addColorStop(1, low ? '#ffb37a' : '#ffe3a3');
    ctx.save();
    ctx.globalAlpha = pulse;
    if (low) {
      ctx.shadowColor = 'rgba(255, 110, 92, 0.9)';
      ctx.shadowBlur = 10 * pulse;
    }
    roundRect(ctx, oilX + 2, 36, fillW, 10, 5);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }
  text(ctx, `${Math.round(game.oil)}%`, oilX + oilW + 8, 41, {
    size: low ? 16 : 14, weight: 700,
    color: low ? PALETTE.danger : PALETTE.goldBright,
  });

  const by = 16;
  drawButton(ctx, game, {
    id: 'pause', x: 1104, y: by, w: 42, h: 40,
    icon: game.screen === 'paused' ? 'play' : 'pause',
    dim: game.screen !== 'playing' && game.screen !== 'paused',
  });
  drawButton(ctx, game, {
    id: 'mute', x: 1154, y: by, w: 42, h: 40,
    icon: game.audio.muted ? 'mute' : 'sound',
  });
  drawButton(ctx, game, { id: 'help', x: 1204, y: by, w: 42, h: 40, icon: 'help' });
}

function drawFloorTile(ctx, game, geom, tx, ty) {
  const { tile, ox, oy } = geom;
  const x = ox + tx * tile;
  const y = oy + ty * tile;
  const v = hash2(tx, ty, game.seed);
  // ~25% brighter than the first pass so walkable stone reads at a glance
  // (and at 640px wide) against the hedges, without losing the night.
  const base = 67 + v * 18;
  const tint = levelPalette(game).floorTint;
  ctx.fillStyle = `rgb(${base * tint[0] | 0}, ${base * tint[1] | 0}, ${base * tint[2] | 0})`;
  ctx.fillRect(x, y, tile + 1, tile + 1);
  // Stone slab inset.
  const inset = tile * 0.07;
  roundRect(ctx, x + inset, y + inset, tile - inset * 2, tile - inset * 2, tile * 0.14);
  ctx.fillStyle = `rgba(158, 176, 228, ${0.16 + v * 0.14})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(10, 14, 36, 0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Moss creeping in from a corner, and the odd crack.
  if (hash2(tx, ty, game.seed + 9) > 0.55) {
    ctx.fillStyle = 'rgba(64, 140, 92, 0.2)';
    ctx.beginPath();
    ctx.ellipse(x + tile * (0.2 + v * 0.6), y + tile * 0.88, tile * 0.3, tile * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (hash2(tx, ty, game.seed + 17) > 0.8) {
    ctx.strokeStyle = 'rgba(12, 16, 40, 0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + tile * 0.25, y + tile * 0.3);
    ctx.lineTo(x + tile * 0.45, y + tile * 0.55);
    ctx.lineTo(x + tile * 0.4, y + tile * 0.78);
    ctx.stroke();
  }
}

function drawHedgeTile(ctx, game, geom, tx, ty) {
  const { tile, ox, oy } = geom;
  const pal = levelPalette(game);
  const x = ox + tx * tile;
  const y = oy + ty * tile;
  const grad = ctx.createLinearGradient(x, y, x, y + tile);
  grad.addColorStop(0, pal.hedge);
  grad.addColorStop(1, pal.hedgeDark);
  ctx.fillStyle = grad;
  ctx.fillRect(x - 0.5, y - 0.5, tile + 1, tile + 1);

  // Leafy blobs, deterministic per tile, spilling slightly over the edges
  // so neighbouring hedges read as one clipped bush. Bright top leaves
  // against the dark base give the silhouette its contrast.
  const blobs = 6;
  for (let i = 0; i < blobs; i++) {
    const bx = x + tile * (0.14 + hash2(tx * 7 + i, ty * 3, game.seed + 41) * 0.72);
    const by = y + tile * (0.16 + hash2(tx * 3, ty * 7 + i, game.seed + 43) * 0.6);
    const br = tile * (0.17 + hash2(tx + i, ty - i, game.seed + 47) * 0.16);
    const shade = hash2(tx - i, ty + i, game.seed + 53);
    ctx.fillStyle = shade > 0.68 ? pal.hedgeTop : shade > 0.34 ? pal.hedgeLight : pal.hedge;
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    // A pale leaf highlight on the upper-left of the brightest blobs.
    if (shade > 0.68) {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = '#eafff0';
      ctx.beginPath();
      ctx.arc(bx - br * 0.35, by - br * 0.4, br * 0.32, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // Moonlit top edge, and a deep shadow pooling at the base.
  ctx.fillStyle = pal.hedgeRim;
  ctx.fillRect(x, y, tile, Math.max(2, tile * 0.08));
  ctx.fillStyle = 'rgba(2, 10, 8, 0.45)';
  ctx.fillRect(x, y + tile - Math.max(2, tile * 0.09), tile, Math.max(2, tile * 0.09));
  // Silhouette edge wherever the hedge meets a path: a dark outline on the
  // boundary with a light rim just inside, so walls vs walkway never blur.
  const maze = game.maze;
  const edge = Math.max(2, tile * 0.07);
  ctx.fillStyle = 'rgba(3, 14, 10, 0.9)';
  if (!isWall(maze, tx, ty - 1)) ctx.fillRect(x, y, tile, edge);
  if (!isWall(maze, tx, ty + 1)) ctx.fillRect(x, y + tile - edge, tile, edge);
  if (!isWall(maze, tx - 1, ty)) ctx.fillRect(x, y, edge, tile);
  if (!isWall(maze, tx + 1, ty)) ctx.fillRect(x + tile - edge, y, edge, tile);
  ctx.fillStyle = pal.hedgeRim;
  if (!isWall(maze, tx, ty - 1)) ctx.fillRect(x, y + edge, tile, Math.max(1.4, tile * 0.04));
  if (!isWall(maze, tx - 1, ty)) ctx.fillRect(x + edge, y, Math.max(1.4, tile * 0.04), tile);
  // The odd night flower or berry, in the garden's accent colour.
  const flower = hash2(tx, ty, game.seed + 61);
  if (flower > 0.92) {
    ctx.fillStyle = flower > 0.97 ? pal.flower : '#e8ecff';
    ctx.beginPath();
    ctx.arc(x + tile * (0.25 + flower * 0.5), y + tile * 0.35, Math.max(1.8, tile * 0.055), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawJar(ctx, game, geom, jar) {
  const { tile, ox, oy } = geom;
  const cx = ox + (jar.tx + 0.5) * tile;
  const cy = oy + (jar.ty + 0.5) * tile;
  const pulse = 0.75 + 0.25 * Math.sin(game.clock * 3 + jar.phase);
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, tile * 0.85);
  glow.addColorStop(0, `rgba(255, 202, 106, ${0.5 * pulse})`);
  glow.addColorStop(1, 'rgba(255, 202, 106, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, tile * 0.85, 0, Math.PI * 2);
  ctx.fill();

  const w = tile * 0.46;
  const h = tile * 0.56;
  roundRect(ctx, cx - w / 2, cy - h / 2 + tile * 0.04, w, h, tile * 0.13);
  ctx.fillStyle = 'rgba(190, 224, 255, 0.2)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(220, 240, 255, 0.75)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Cork lid.
  roundRect(ctx, cx - w * 0.36, cy - h / 2 - tile * 0.05, w * 0.72, tile * 0.13, 3);
  ctx.fillStyle = '#a9743f';
  ctx.fill();
  // Fireflies inside, drifting.
  for (let i = 0; i < 3; i++) {
    const a = game.clock * (1.4 + i * 0.5) + jar.phase + i * 2.1;
    const fx = cx + Math.cos(a) * w * 0.26;
    const fy = cy + tile * 0.06 + Math.sin(a * 1.3) * h * 0.24;
    ctx.save();
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = 8;
    ctx.fillStyle = PALETTE.goldBright;
    ctx.beginPath();
    ctx.arc(fx, fy, Math.max(1.8, tile * 0.055), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawMoonGate(ctx, game, geom) {
  const { tile, ox, oy } = geom;
  const exit = game.maze.exit;
  const cx = ox + (exit.x + 0.5) * tile;
  const baseY = oy + (exit.y + 1) * tile;
  const w = tile * 1.06;
  const h = tile * 1.5;
  const topY = baseY - h;

  // Inner light spilling through the arch.
  const inner = ctx.createRadialGradient(cx, baseY - h * 0.42, 2, cx, baseY - h * 0.42, tile * 1.15);
  inner.addColorStop(0, 'rgba(255, 240, 200, 0.95)');
  inner.addColorStop(0.55, 'rgba(255, 202, 106, 0.55)');
  inner.addColorStop(1, 'rgba(255, 202, 106, 0)');
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.arc(cx, baseY - h * 0.42, tile * 1.15, 0, Math.PI * 2);
  ctx.fill();

  // Stone pillars and arch.
  const pillarW = tile * 0.2;
  for (const side of [-1, 1]) {
    const px = cx + side * (w / 2) - pillarW / 2;
    roundRect(ctx, px, topY + h * 0.3, pillarW, h * 0.7, 4);
    const grad = ctx.createLinearGradient(px, 0, px + pillarW, 0);
    grad.addColorStop(0, '#5a6694');
    grad.addColorStop(0.5, '#8b98c4');
    grad.addColorStop(1, '#454f7c');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(10, 14, 36, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Capital stone.
    roundRect(ctx, px - 2, topY + h * 0.26, pillarW + 4, tile * 0.14, 3);
    ctx.fillStyle = '#9aa7cf';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, topY + h * 0.34, w / 2, Math.PI, 0);
  ctx.lineWidth = tile * 0.17;
  ctx.strokeStyle = '#7c89b8';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, topY + h * 0.34, w / 2, Math.PI, 0);
  ctx.lineWidth = tile * 0.07;
  ctx.strokeStyle = '#aebadd';
  ctx.stroke();

  // The moon disc the gate is named for.
  ctx.save();
  ctx.shadowColor = 'rgba(255, 227, 163, 0.95)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.arc(cx, topY + h * 0.3, tile * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Steps and sparkles.
  ctx.fillStyle = 'rgba(139, 152, 196, 0.85)';
  roundRect(ctx, cx - w * 0.42, baseY - tile * 0.09, w * 0.84, tile * 0.09, 3);
  ctx.fill();
  for (let i = 0; i < 7; i++) {
    const a = game.clock * 0.9 + i * 0.9;
    const sx = cx + Math.cos(a) * tile * 0.42;
    const sy = baseY - h * (0.25 + 0.55 * ((game.clock * 0.14 + i / 7) % 1));
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(game.clock * 4 + i * 2);
    ctx.fillStyle = PALETTE.goldBright;
    ctx.beginPath();
    ctx.arc(sx, sy, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGateBeamAndLabel(ctx, game, geom) {
  // Drawn after fog: the gate's light is visible from anywhere in the garden,
  // so the way out is always marked and worth finding.
  const { tile, ox, oy } = geom;
  const exit = game.maze.exit;
  const cx = ox + (exit.x + 0.5) * tile;
  const gateY = oy + (exit.y + 0.35) * tile;
  // The gate's own glow and arch shine through the fog, so the way out is
  // marked from anywhere — a light worth walking toward.
  const gateGlow = ctx.createRadialGradient(cx, gateY, 2, cx, gateY, tile * 1.5);
  gateGlow.addColorStop(0, 'rgba(255, 240, 200, 0.55)');
  gateGlow.addColorStop(0.5, 'rgba(255, 202, 106, 0.22)');
  gateGlow.addColorStop(1, 'rgba(255, 202, 106, 0)');
  ctx.fillStyle = gateGlow;
  ctx.beginPath();
  ctx.arc(cx, gateY, tile * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.shadowColor = 'rgba(255, 227, 163, 0.9)';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = 'rgba(255, 227, 163, 0.85)';
  ctx.lineWidth = Math.max(2, tile * 0.06);
  ctx.beginPath();
  ctx.arc(cx, oy + (exit.y + 0.86) * tile, tile * 0.42, Math.PI, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - tile * 0.42, oy + (exit.y + 0.86) * tile);
  ctx.lineTo(cx - tile * 0.42, oy + (exit.y + 1) * tile);
  ctx.moveTo(cx + tile * 0.42, oy + (exit.y + 0.86) * tile);
  ctx.lineTo(cx + tile * 0.42, oy + (exit.y + 1) * tile);
  ctx.stroke();
  ctx.restore();

  const beamTop = Math.max(STAGE.y + 6, gateY - tile * 4.2);
  const beam = ctx.createLinearGradient(0, beamTop, 0, gateY);
  beam.addColorStop(0, 'rgba(255, 227, 163, 0)');
  beam.addColorStop(1, 'rgba(255, 227, 163, 0.22)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(cx - tile * 0.16, beamTop);
  ctx.lineTo(cx + tile * 0.16, beamTop);
  ctx.lineTo(cx + tile * 0.55, gateY);
  ctx.lineTo(cx - tile * 0.55, gateY);
  ctx.closePath();
  ctx.fill();

  const labelY = Math.max(STAGE.y + 18, gateY - tile * 1.55);
  const label = 'MOON GATE';
  ctx.font = `700 12px ${FONT.ui}`;
  const labelW = ctx.measureText(label).width + 34;
  roundRect(ctx, cx - labelW / 2, labelY - 12, labelW, 24, 12);
  ctx.fillStyle = 'rgba(20, 26, 58, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 202, 106, 0.75)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Small moon glyph in the pill.
  ctx.fillStyle = PALETTE.goldBright;
  ctx.beginPath();
  ctx.arc(cx - labelW / 2 + 14, labelY, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(20, 26, 58, 1)';
  ctx.beginPath();
  ctx.arc(cx - labelW / 2 + 17, labelY - 2, 4.6, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, label, cx + 8, labelY + 0.5, {
    size: 12, weight: 700, color: PALETTE.goldBright, align: 'center', spacing: 1.4,
  });
}

function drawStartLantern(ctx, game, geom) {
  const { tile, ox, oy } = geom;
  const start = game.maze.start;
  const cx = ox + (start.x + 0.5) * tile;
  const cy = oy + (start.y + 0.5) * tile;
  ctx.strokeStyle = 'rgba(255, 227, 163, 0.4)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.arc(cx, cy, tile * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  text(ctx, 'START', cx, cy + tile * 0.62, {
    size: 10, weight: 700, color: 'rgba(243, 233, 210, 0.75)', align: 'center', spacing: 1.6,
  });
}

function drawMoth(ctx, game, geom, moth) {
  const { tile, ox, oy } = geom;
  const cx = ox + moth.x * tile;
  const cy = oy + moth.y * tile + Math.sin(game.clock * 3.2 + moth.phase) * tile * 0.06;
  const flap = Math.sin(game.clock * 15 + moth.phase) * 0.65;
  ctx.save();
  ctx.translate(cx, cy);
  // Shadow.
  ctx.fillStyle = 'rgba(5, 8, 24, 0.4)';
  ctx.beginPath();
  ctx.ellipse(0, tile * 0.3, tile * 0.3, tile * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.rotate(side * (0.5 + flap * 0.45));
    const wing = ctx.createRadialGradient(0, 0, 2, side * tile * 0.34, 0, tile * 0.42);
    wing.addColorStop(0, 'rgba(158, 136, 228, 0.97)');
    wing.addColorStop(1, 'rgba(76, 58, 134, 0.95)');
    ctx.fillStyle = wing;
    ctx.strokeStyle = 'rgba(214, 202, 255, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(side * tile * 0.3, -tile * 0.08, tile * 0.34, tile * 0.17, side * -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * tile * 0.24, tile * 0.13, tile * 0.24, tile * 0.12, side * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Pale eye-spot on each wing.
    ctx.fillStyle = 'rgba(232, 236, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(side * tile * 0.42, -tile * 0.13, Math.max(1.6, tile * 0.045), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Fuzzy body and head.
  ctx.fillStyle = PALETTE.mothBody;
  ctx.beginPath();
  ctx.ellipse(0, 0, tile * 0.13, tile * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -tile * 0.24, tile * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.mothWing;
  ctx.lineWidth = 1.4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * tile * 0.05, -tile * 0.32);
    ctx.quadraticCurveTo(side * tile * 0.18, -tile * 0.48, side * tile * 0.26, -tile * 0.42);
    ctx.stroke();
  }
  // Glowing eyes — visible in the dark before the moth is.
  ctx.save();
  ctx.shadowColor = '#c9b8ff';
  ctx.shadowBlur = 7;
  ctx.fillStyle = '#e6deff';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * tile * 0.055, -tile * 0.25, Math.max(1.5, tile * 0.04), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

function drawPlayer(ctx, game, geom) {
  const { tile, ox, oy } = geom;
  const p = game.player;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * tile * 0.05 : Math.sin(game.clock * 2) * tile * 0.015;
  const cx = ox + p.x * tile;
  const cy = oy + p.y * tile - bob;
  // Drawn ~25% larger than a tile so the bearer reads at small sizes;
  // collision still uses TUNING.playerRadius, untouched.
  const s = tile * 1.25;
  ctx.save();
  if (p.invuln > 0 && Math.sin(game.clock * 26) > 0.2) ctx.globalAlpha = 0.45;
  ctx.translate(cx, cy);
  ctx.scale(p.face, 1);

  // Ground shadow.
  ctx.fillStyle = 'rgba(5, 8, 24, 0.45)';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.42 + bob, s * 0.3, s * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cloak: a bell of deep teal with a moonlit rim.
  const cloak = ctx.createLinearGradient(0, -s * 0.5, 0, s * 0.45);
  cloak.addColorStop(0, '#2b6f8e');
  cloak.addColorStop(1, '#173d5c');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.52);
  ctx.quadraticCurveTo(s * 0.34, -s * 0.3, s * 0.36, s * 0.18);
  ctx.quadraticCurveTo(s * 0.37, s * 0.4, s * 0.24, s * 0.44);
  ctx.lineTo(-s * 0.24, s * 0.44);
  ctx.quadraticCurveTo(-s * 0.37, s * 0.4, -s * 0.36, s * 0.18);
  ctx.quadraticCurveTo(-s * 0.34, -s * 0.3, 0, -s * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(168, 220, 255, 0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Hem trim.
  ctx.strokeStyle = 'rgba(255, 202, 106, 0.75)';
  ctx.lineWidth = Math.max(1.6, s * 0.045);
  ctx.beginPath();
  ctx.moveTo(-s * 0.27, s * 0.36);
  ctx.quadraticCurveTo(0, s * 0.46, s * 0.27, s * 0.36);
  ctx.stroke();

  // Hood and shadowed face with two bright eyes.
  ctx.fillStyle = '#245d7c';
  ctx.beginPath();
  ctx.arc(0, -s * 0.34, s * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#12283f';
  ctx.beginPath();
  ctx.arc(s * 0.04, -s * 0.32, s * 0.165, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.shadowColor = PALETTE.goldBright;
  ctx.shadowBlur = 6;
  ctx.fillStyle = '#ffe9bb';
  for (const ex of [-0.02, 0.1]) {
    ctx.beginPath();
    ctx.arc(s * ex, -s * 0.33, Math.max(1.4, s * 0.032), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Mustard scarf, fluttering behind.
  const flutter = Math.sin(game.clock * 5 + p.walkPhase) * s * 0.03;
  ctx.fillStyle = '#e0a83c';
  roundRect(ctx, -s * 0.17, -s * 0.16, s * 0.34, s * 0.11, s * 0.05);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-s * 0.14, -s * 0.08);
  ctx.quadraticCurveTo(-s * 0.34, s * 0.02 + flutter, -s * 0.3, s * 0.2 + flutter);
  ctx.quadraticCurveTo(-s * 0.16, s * 0.14, -s * 0.05, s * 0.02);
  ctx.closePath();
  ctx.fill();

  // Arm reaching to the lantern.
  const lx = s * 0.42;
  const ly = s * 0.06 + Math.sin(game.clock * 3.4) * s * 0.02;
  ctx.strokeStyle = '#1d4c68';
  ctx.lineWidth = Math.max(2.4, s * 0.09);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s * 0.16, -s * 0.02);
  ctx.quadraticCurveTo(s * 0.32, s * 0.06, lx - s * 0.04, ly - s * 0.16);
  ctx.stroke();

  // The lantern itself: brass frame, warm heart.
  const flicker = 0.9 + 0.1 * Math.sin(game.clock * 11) + 0.05 * Math.sin(game.clock * 23);
  ctx.save();
  ctx.shadowColor = 'rgba(255, 202, 106, 0.95)';
  ctx.shadowBlur = 22 * flicker;
  const core = ctx.createRadialGradient(lx, ly, 1, lx, ly, s * 0.17);
  core.addColorStop(0, '#fff6da');
  core.addColorStop(0.55, '#ffca6a');
  core.addColorStop(1, 'rgba(227, 154, 53, 0.15)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(lx, ly, s * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#8a5a24';
  ctx.lineWidth = Math.max(1.6, s * 0.045);
  roundRect(ctx, lx - s * 0.11, ly - s * 0.17, s * 0.22, s * 0.34, s * 0.05);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(lx, ly - s * 0.17);
  ctx.lineTo(lx, ly - s * 0.24);
  ctx.stroke();
  ctx.fillStyle = '#8a5a24';
  roundRect(ctx, lx - s * 0.13, ly - s * 0.2, s * 0.26, s * 0.06, 2);
  ctx.fill();
  roundRect(ctx, lx - s * 0.13, ly + s * 0.14, s * 0.26, s * 0.06, 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Shadow-moth drain: a violet ring bursts from the lantern and a stream of
 * light is pulled from the bearer into the moth. Drawn over the fog so the
 * hit is unmistakable; driven by game.drainFx (set on touch in main.js).
 */
function drawDrainFx(ctx, game, geom) {
  const fx = game.drainFx;
  if (!fx) return;
  const { tile, ox, oy } = geom;
  const p = game.player;
  const t = Math.min(1, fx.age / fx.life); // 0 fresh → 1 spent
  const fade = 1 - t;
  const px = ox + p.x * tile;
  const py = oy + p.y * tile - tile * 0.1;
  const mx = ox + fx.x * tile;
  const my = oy + fx.y * tile;

  ctx.save();
  // Expanding violet ring around the bearer.
  ctx.globalAlpha = 0.85 * fade;
  ctx.strokeStyle = '#b7a6f2';
  ctx.lineWidth = Math.max(2.4, tile * 0.07) * (1 - t * 0.5);
  ctx.shadowColor = 'rgba(143, 127, 214, 0.95)';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(px, py, tile * (0.42 + t * 0.85), 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.5 * fade;
  ctx.beginPath();
  ctx.arc(px, py, tile * (0.3 + t * 0.55), 0, Math.PI * 2);
  ctx.stroke();

  // The stream: light motes travelling bearer → moth along a bowed path,
  // plus a soft violet tether underneath them.
  const bowX = (px + mx) / 2;
  const bowY = (py + my) / 2 - tile * 0.34;
  ctx.globalAlpha = 0.4 * fade + 0.18;
  ctx.strokeStyle = '#8f7fd6';
  ctx.lineWidth = Math.max(2, tile * 0.055);
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.quadraticCurveTo(bowX, bowY, mx, my);
  ctx.stroke();
  for (let i = 0; i < 11; i++) {
    const u = (i / 11 + fx.age * 1.5) % 1;
    const a = (1 - u) * (1 - u);
    const b = 2 * (1 - u) * u;
    const c = u * u;
    const sx = a * px + b * bowX + c * mx;
    const sy = a * py + b * bowY + c * my;
    ctx.globalAlpha = (0.35 + 0.65 * u) * (0.35 + 0.65 * fade);
    ctx.fillStyle = i % 3 === 0 ? '#ffe3a3' : '#c9b8ff';
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(1.8, tile * (0.045 + 0.05 * u)), 0, Math.PI * 2);
    ctx.fill();
  }

  // The moth drinks: a violet halo swelling around it.
  const halo = ctx.createRadialGradient(mx, my, 2, mx, my, tile * 0.95);
  halo.addColorStop(0, `rgba(167, 139, 250, ${0.36 * fade + 0.1})`);
  halo.addColorStop(1, 'rgba(167, 139, 250, 0)');
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(mx, my, tile * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Floating combat text ("-16 oil") rising from the bearer. */
function drawFloaters(ctx, game, geom) {
  if (!game.floaters || game.floaters.length === 0) return;
  const { tile, ox, oy } = geom;
  for (const floater of game.floaters) {
    const t = Math.min(1, floater.age / floater.life);
    const x = ox + floater.x * tile;
    const y = oy + (floater.y - t * 0.85) * tile;
    ctx.save();
    ctx.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
    ctx.font = `700 17px ${FONT.ui}`;
    const w = ctx.measureText(floater.text).width + 22;
    roundRect(ctx, x - w / 2, y - 14, w, 28, 14);
    ctx.fillStyle = 'rgba(38, 24, 72, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(183, 166, 242, 0.9)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    text(ctx, floater.text, x, y + 0.5, {
      size: 17, weight: 700, color: '#e6deff', align: 'center',
    });
    ctx.restore();
  }
}

function drawStage(ctx, game) {
  const geom = mazeGeom(game);
  const { tile, ox, oy, w, h } = geom;
  const maze = game.maze;

  // Stage frame.
  roundRect(ctx, STAGE.x - 6, STAGE.y - 6, STAGE.w + 12, STAGE.h + 12, 18);
  ctx.fillStyle = 'rgba(12, 17, 42, 0.92)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.save();
  roundRect(ctx, ox, oy, w, h, 10);
  ctx.clip();

  for (let ty = 0; ty < maze.rows; ty++) {
    for (let tx = 0; tx < maze.cols; tx++) {
      if (!isWall(maze, tx, ty)) drawFloorTile(ctx, game, geom, tx, ty);
    }
  }
  drawStartLantern(ctx, game, geom);

  // Click-to-move path dots.
  if (game.clickPath.length > 0) {
    ctx.fillStyle = 'rgba(255, 227, 163, 0.75)';
    game.clickPath.forEach((wp, i) => {
      if (i % 2 === 1 && i !== game.clickPath.length - 1) return;
      ctx.beginPath();
      ctx.arc(ox + (wp.x + 0.5) * tile, oy + (wp.y + 0.5) * tile, Math.max(2.2, tile * 0.07), 0, Math.PI * 2);
      ctx.fill();
    });
    const dest = game.clickPath[game.clickPath.length - 1];
    ctx.strokeStyle = 'rgba(255, 227, 163, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ox + (dest.x + 0.5) * tile, oy + (dest.y + 0.5) * tile, tile * 0.3, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (let ty = 0; ty < maze.rows; ty++) {
    for (let tx = 0; tx < maze.cols; tx++) {
      if (isWall(maze, tx, ty)) drawHedgeTile(ctx, game, geom, tx, ty);
    }
  }

  for (const jar of game.jars) {
    if (!jar.taken) drawJar(ctx, game, geom, jar);
  }
  drawMoonGate(ctx, game, geom);
  for (const moth of game.moths) drawMoth(ctx, game, geom, moth);
  drawPlayer(ctx, game, geom);

  // Particles (pickup bursts, gate sparkles).
  for (const particle of game.particles) {
    const alpha = 1 - particle.age / particle.life;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(ox + particle.x * tile, oy + particle.y * tile, Math.max(1.6, particle.size * tile), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Lantern fog, three clearly different states:
  //  - lit (near the bearer): barely veiled, full colour;
  //  - explored but unlit: a muted blue-grey veil — path and hedge still
  //    read, desaturated, so the garden visibly "fills in" as you walk;
  //  - unexplored: deep indigo night with faint star specks, a different
  //    hue altogether and opaque enough not to leak the maze shape.
  const p = game.player;
  const lightR = 1.7 + 2.9 * (game.oil / 100);
  for (let ty = 0; ty < maze.rows; ty++) {
    for (let tx = 0; tx < maze.cols; tx++) {
      const dx = tx + 0.5 - p.x;
      const dy = ty + 0.5 - p.y;
      const dist = Math.hypot(dx, dy);
      const explored = game.explored[idx(maze.cols, tx, ty)];
      if (dist < lightR) {
        const alpha = 0.3 * Math.pow(dist / lightR, 1.7);
        if (alpha > 0.015) {
          ctx.fillStyle = `rgba(10, 14, 38, ${alpha})`;
          ctx.fillRect(ox + tx * tile - 0.5, oy + ty * tile - 0.5, tile + 1, tile + 1);
        }
      } else if (explored) {
        ctx.fillStyle = 'rgba(34, 44, 82, 0.36)';
        ctx.fillRect(ox + tx * tile - 0.5, oy + ty * tile - 0.5, tile + 1, tile + 1);
      } else {
        const v = hash2(tx, ty, game.seed + 97);
        ctx.fillStyle = `rgba(${17 + v * 7 | 0}, ${19 + v * 6 | 0}, ${58 + v * 16 | 0}, 0.94)`;
        ctx.fillRect(ox + tx * tile - 0.5, oy + ty * tile - 0.5, tile + 1, tile + 1);
        // Faint star specks so unexplored ground reads as night sky, not
        // as a dimmer copy of the explored garden.
        if (v > 0.42) {
          ctx.fillStyle = `rgba(205, 218, 255, ${0.16 + v * 0.3})`;
          ctx.beginPath();
          ctx.arc(ox + (tx + 0.22 + v * 0.56) * tile,
            oy + (ty + 0.28 + hash2(ty, tx, game.seed + 101) * 0.44) * tile,
            v > 0.9 ? 1.7 : 1.15, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // Warm lantern light over the fog.
  const px = ox + p.x * tile;
  const py = oy + p.y * tile;
  const flicker = 0.94 + 0.06 * Math.sin(game.clock * 9.3);
  const glowR = lightR * tile * flicker;
  const glow = ctx.createRadialGradient(px, py, tile * 0.2, px, py, glowR);
  glow.addColorStop(0, 'rgba(255, 214, 140, 0.30)');
  glow.addColorStop(0.6, 'rgba(255, 190, 110, 0.13)');
  glow.addColorStop(1, 'rgba(255, 190, 110, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(px, py, glowR, 0, Math.PI * 2);
  ctx.fill();

  // Firefly jars on explored ground glow through the dimming.
  for (const jar of game.jars) {
    if (jar.taken || !game.explored[idx(maze.cols, jar.tx, jar.ty)]) continue;
    const jx = ox + (jar.tx + 0.5) * tile;
    const jy = oy + (jar.ty + 0.5) * tile;
    const pulse = 0.75 + 0.25 * Math.sin(game.clock * 3 + jar.phase);
    const jarGlow = ctx.createRadialGradient(jx, jy, 1, jx, jy, tile * 0.62);
    jarGlow.addColorStop(0, `rgba(255, 214, 140, ${0.42 * pulse})`);
    jarGlow.addColorStop(1, 'rgba(255, 214, 140, 0)');
    ctx.fillStyle = jarGlow;
    ctx.beginPath();
    ctx.arc(jx, jy, tile * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = 8;
    ctx.fillStyle = PALETTE.goldBright;
    ctx.beginPath();
    ctx.arc(jx, jy, Math.max(2.2, tile * 0.07), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Moth drain + floating "-oil" over the fog, under the gate label.
  drawDrainFx(ctx, game, geom);
  drawFloaters(ctx, game, geom);

  drawGateBeamAndLabel(ctx, game, geom);

  // Moth eyes shine through the fog near explored ground.
  for (const moth of game.moths) {
    const mtx = Math.floor(moth.x);
    const mty = Math.floor(moth.y);
    if (!game.explored[idx(maze.cols, mtx, mty)]) continue;
    const dx = moth.x - p.x;
    const dy = moth.y - p.y;
    if (Math.hypot(dx, dy) < lightR) continue; // already fully visible
    ctx.save();
    ctx.shadowColor = '#c9b8ff';
    ctx.shadowBlur = 8;
    ctx.fillStyle = 'rgba(230, 222, 255, 0.9)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(ox + moth.x * tile + side * tile * 0.06,
        oy + moth.y * tile - tile * 0.25, Math.max(1.6, tile * 0.04), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore(); // un-clip

  // Ambient fireflies drifting over the garden.
  for (const fly of game.ambientFlies) {
    const fx = fly.x + Math.sin(game.clock * fly.drift + fly.phase) * 26;
    const fy = fly.y + Math.cos(game.clock * fly.drift * 0.8 + fly.phase * 1.7) * 16;
    const alpha = 0.25 + 0.55 * Math.abs(Math.sin(game.clock * 1.6 + fly.phase * 3));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = 9;
    ctx.fillStyle = PALETTE.goldBright;
    ctx.beginPath();
    ctx.arc(fx, fy, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPanel(ctx, game) {
  const { x, y, w, h } = PANEL;
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = PALETTE.panel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  text(ctx, 'GARDEN MAP', x + w / 2, y + 28, {
    size: 15, weight: 700, color: PALETTE.goldBright, align: 'center', spacing: 3,
  });
  text(ctx, 'fills in as you explore', x + w / 2, y + 50, {
    size: 12.5, color: PALETTE.parchmentDim, align: 'center',
  });

  // Minimap.
  const maze = game.maze;
  const mapMaxW = w - 36;
  const mapMaxH = 218;
  const cell = Math.floor(Math.min(mapMaxW / maze.cols, mapMaxH / maze.rows));
  const mapW = cell * maze.cols;
  const mapH = cell * maze.rows;
  const mx = x + (w - mapW) / 2;
  const my = y + 66;
  roundRect(ctx, mx - 6, my - 6, mapW + 12, mapH + 12, 10);
  ctx.fillStyle = 'rgba(8, 11, 30, 0.95)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 170, 255, 0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();

  for (let ty = 0; ty < maze.rows; ty++) {
    for (let tx = 0; tx < maze.cols; tx++) {
      const explored = game.explored[idx(maze.cols, tx, ty)];
      const pal = levelPalette(game);
      if (!explored) ctx.fillStyle = '#171e4a';
      else if (isWall(maze, tx, ty)) ctx.fillStyle = pal.mapHedge;
      else ctx.fillStyle = pal.mapFloor;
      ctx.fillRect(mx + tx * cell, my + ty * cell, cell - 0.6, cell - 0.6);
    }
  }

  const dot = (tx, ty, r, color, glowColor) => {
    ctx.save();
    if (glowColor) {
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 8;
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(mx + (tx + 0.5) * cell, my + (ty + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  // Firefly jars on explored ground.
  for (const jar of game.jars) {
    if (!jar.taken && game.explored[idx(maze.cols, jar.tx, jar.ty)]) {
      dot(jar.tx, jar.ty, Math.max(2.4, cell * 0.24), PALETTE.gold, PALETTE.gold);
    }
  }
  for (const moth of game.moths) {
    const mtx = Math.floor(moth.x);
    const mty = Math.floor(moth.y);
    if (game.explored[idx(maze.cols, mtx, mty)]) {
      dot(mtx, mty, Math.max(2.6, cell * 0.26), '#b7a6f2', '#8f7fd6');
    }
  }
  // The Moon Gate: a faint moon always, bright once you have seen it.
  const exitSeen = game.explored[idx(maze.cols, maze.exit.x, maze.exit.y)];
  const pulse = 0.7 + 0.3 * Math.sin(game.clock * 3);
  ctx.save();
  ctx.globalAlpha = exitSeen ? 1 : 0.55 * pulse + 0.25;
  ctx.shadowColor = PALETTE.goldBright;
  ctx.shadowBlur = exitSeen ? 12 : 6;
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.arc(mx + (maze.exit.x + 0.5) * cell, my + (maze.exit.y + 0.5) * cell,
    Math.max(3.4, cell * 0.36), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255, 202, 106, 0.85)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(mx + (maze.exit.x + 0.5) * cell, my + (maze.exit.y + 0.5) * cell,
    Math.max(5.4, cell * 0.52), 0, Math.PI * 2);
  ctx.stroke();

  // Player marker with a soft ring.
  const p = game.player;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(mx + p.x * cell, my + p.y * cell, Math.max(5, cell * 0.5), 0, Math.PI * 2);
  ctx.stroke();
  ctx.save();
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(mx + p.x * cell, my + p.y * cell, Math.max(3, cell * 0.3), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  let cy = my + mapH + 30;
  const pct = Math.round(exploredFraction(game) * 100);
  text(ctx, `Explored ${pct}%`, x + w / 2, cy, {
    size: 16, weight: 700, color: PALETTE.parchment, align: 'center',
  });
  // Explored progress bar.
  const barW = w - 56;
  roundRect(ctx, x + 28, cy + 14, barW, 8, 4);
  ctx.fillStyle = 'rgba(10, 14, 36, 0.9)';
  ctx.fill();
  if (pct > 0) {
    roundRect(ctx, x + 28, cy + 14, Math.max(8, barW * pct / 100), 8, 4);
    ctx.fillStyle = PALETTE.teal;
    ctx.fill();
  }
  cy += 48;

  // Legend.
  const legend = [
    ['#ffffff', 'You, the lantern-bearer'],
    ['#fff3d6', 'Moon Gate — the way out'],
    [PALETTE.gold, 'Firefly jar — refills oil'],
    ['#b7a6f2', 'Shadow moth — drinks light'],
  ];
  for (const [color, label] of legend) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + 34, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    text(ctx, label, x + 50, cy + 0.5, { size: 13.5, color: PALETTE.parchment });
    cy += 24;
  }
  cy += 8;

  // Objective.
  roundRect(ctx, x + 18, cy, w - 36, 64, 10);
  ctx.fillStyle = 'rgba(255, 202, 106, 0.09)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 202, 106, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, 'Reach the Moon Gate before', x + w / 2, cy + 20, {
    size: 13.5, color: PALETTE.parchment, align: 'center',
  });
  text(ctx, 'your lantern oil runs low.', x + w / 2, cy + 40, {
    size: 13.5, color: PALETTE.parchment, align: 'center',
  });
  cy += 82;

  text(ctx, 'WASD / arrows — walk', x + w / 2, cy, {
    size: 12.5, color: PALETTE.parchmentDim, align: 'center',
  });
  text(ctx, 'Click a path — walk there', x + w / 2, cy + 20, {
    size: 12.5, color: PALETTE.parchmentDim, align: 'center',
  });
  text(ctx, 'P pause · M mute · H help', x + w / 2, cy + 40, {
    size: 12.5, color: PALETTE.parchmentDim, align: 'center',
  });
}

function drawToast(ctx, game) {
  if (!game.toast || game.clock > game.toast.until) return;
  const remain = game.toast.until - game.clock;
  const alpha = Math.min(1, remain / 0.5);
  ctx.font = `600 15px ${FONT.ui}`;
  const w = ctx.measureText(game.toast.text).width + 44;
  const x = STAGE.x + (STAGE.w - w) / 2;
  const y = STAGE.y + STAGE.h - 46;
  ctx.save();
  ctx.globalAlpha = alpha;
  roundRect(ctx, x, y, w, 34, 17);
  ctx.fillStyle = 'rgba(16, 22, 48, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 202, 106, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  text(ctx, game.toast.text, x + w / 2, y + 18, {
    size: 15, weight: 600, color: PALETTE.parchment, align: 'center',
  });
  ctx.restore();
}

function drawCoverBanner(ctx, game) {
  if (!game.shotBanner) return;
  // The title already lives in the HUD, so the cover gets no banner over
  // the maze — just a thin caption in the margin under the stage frame,
  // covering no tiles.
  const cx = STAGE.x + STAGE.w / 2;
  const y = VIEW_H - 9;
  text(ctx, 'Find the Moon Gate before your lantern fades', cx, y, {
    size: 12.5, font: FONT.display, weight: 600,
    color: 'rgba(243, 233, 210, 0.85)', align: 'center', spacing: 1.2,
  });
  ctx.fillStyle = 'rgba(255, 202, 106, 0.8)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * 212, y, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStar(ctx, cx, cy, r, filled) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = cx + Math.cos(angle) * rad;
    const py = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (filled) {
    ctx.save();
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = 14;
    ctx.fillStyle = PALETTE.gold;
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = 'rgba(120, 132, 180, 0.35)';
    ctx.fill();
  }
  ctx.strokeStyle = filled ? '#ffe3a3' : 'rgba(160, 172, 220, 0.5)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function overlayPanel(ctx, w, h) {
  ctx.fillStyle = 'rgba(5, 8, 24, 0.58)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  roundRect(ctx, x, y, w, h, 22);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, 'rgba(26, 34, 76, 0.97)');
  grad.addColorStop(1, 'rgba(13, 20, 52, 0.97)');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 202, 106, 0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  return { x, y };
}

function statRows(ctx, rows, cx, startY, rowH = 34, width = 380) {
  rows.forEach(([label, value], i) => {
    const y = startY + i * rowH;
    if (i % 2 === 0) {
      roundRect(ctx, cx - width / 2, y - rowH / 2 + 2, width, rowH - 4, 8);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.fill();
    }
    text(ctx, label, cx - width / 2 + 18, y, { size: 15, color: PALETTE.parchmentDim });
    text(ctx, value, cx + width / 2 - 18, y, {
      size: 16.5, weight: 700, color: PALETTE.parchment, align: 'right',
    });
  });
}

function drawTitle(ctx, game) {
  const { x, y } = overlayPanel(ctx, 700, 540);
  const cx = VIEW_W / 2;
  // Little lantern mark above the title.
  ctx.save();
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = 26;
  const core = ctx.createRadialGradient(cx, y + 52, 2, cx, y + 52, 20);
  core.addColorStop(0, '#fff6da');
  core.addColorStop(1, 'rgba(227, 154, 53, 0.2)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, y + 52, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#a9743f';
  ctx.lineWidth = 2.4;
  roundRect(ctx, cx - 13, y + 32, 26, 40, 6);
  ctx.stroke();
  ctx.fillStyle = '#a9743f';
  roundRect(ctx, cx - 16, y + 28, 32, 7, 3);
  ctx.fill();
  roundRect(ctx, cx - 16, y + 69, 32, 7, 3);
  ctx.fill();

  text(ctx, 'THE LANTERN HEDGE', cx, y + 116, {
    size: 44, font: FONT.display, weight: 700, color: PALETTE.goldBright,
    align: 'center', spacing: 2,
  });
  text(ctx, 'Three hedge gardens at dusk. One small lantern. Find the Moon Gate', cx, y + 152, {
    size: 15.5, color: PALETTE.parchment, align: 'center',
  });
  text(ctx, 'before your oil runs low — firefly jars refill it, shadow moths drink it.', cx, y + 174, {
    size: 15.5, color: PALETTE.parchment, align: 'center',
  });

  // Level select cards.
  const cardW = 196;
  const cardH = 104;
  const gap = 18;
  const startX = cx - (cardW * 3 + gap * 2) / 2;
  LEVELS.forEach((level, i) => {
    const cardX = startX + i * (cardW + gap);
    const cardY = y + 204;
    const locked = i >= game.unlocked;
    const selected = i === game.levelIndex;
    game.buttons.push({ id: `level:${i}`, x: cardX, y: cardY, w: cardW, h: cardH });
    roundRect(ctx, cardX, cardY, cardW, cardH, 14);
    ctx.fillStyle = selected ? 'rgba(255, 202, 106, 0.16)' : 'rgba(255, 255, 255, 0.05)';
    ctx.fill();
    ctx.strokeStyle = selected ? PALETTE.gold : PALETTE.panelEdge;
    ctx.lineWidth = selected ? 2 : 1.2;
    ctx.stroke();
    ctx.save();
    ctx.globalAlpha = locked ? 0.45 : 1;
    text(ctx, `GARDEN ${i + 1}`, cardX + cardW / 2, cardY + 24, {
      size: 11, weight: 700, color: PALETTE.parchmentDim, align: 'center', spacing: 2,
    });
    text(ctx, level.name, cardX + cardW / 2, cardY + 48, {
      size: 18, font: FONT.display, weight: 700, color: PALETTE.parchment, align: 'center',
    });
    text(ctx, locked ? 'Locked for now' :
      `${level.cols}×${level.rows} hedges · ${level.moths} moth${level.moths > 1 ? 's' : ''}`,
      cardX + cardW / 2, cardY + 74, {
        size: 12.5, color: PALETTE.parchmentDim, align: 'center',
      });
    ctx.restore();
  });

  drawButton(ctx, game, {
    id: 'start', x: cx - 150, y: y + 336, w: 300, h: 56,
    label: `Enter ${LEVELS[game.levelIndex].name}`,
  }, { primary: true });

  text(ctx, 'WASD / arrow keys to walk · click a path to walk there', cx, y + 432, {
    size: 14, color: PALETTE.parchmentDim, align: 'center',
  });
  text(ctx, 'Your run is timed and every step counted. The map fills as you explore.', cx, y + 456, {
    size: 14, color: PALETTE.parchmentDim, align: 'center',
  });
  text(ctx, 'P pause · M mute · H help', cx, y + 492, {
    size: 13, color: 'rgba(201, 191, 164, 0.75)', align: 'center',
  });
  void x;
}

function drawPaused(ctx, game) {
  const { y } = overlayPanel(ctx, 420, 360);
  const cx = VIEW_W / 2;
  text(ctx, 'Paused', cx, y + 58, {
    size: 36, font: FONT.display, weight: 700, color: PALETTE.goldBright, align: 'center',
  });
  text(ctx, `${LEVELS[game.levelIndex].name} · ${formatTime(game.timer)} · ${game.steps} steps`, cx, y + 96, {
    size: 14.5, color: PALETTE.parchmentDim, align: 'center',
  });
  drawButton(ctx, game, { id: 'resume', x: cx - 130, y: y + 128, w: 260, h: 50, label: 'Keep walking' }, { primary: true });
  drawButton(ctx, game, { id: 'restart', x: cx - 130, y: y + 192, w: 260, h: 50, label: 'Restart this garden' });
  drawButton(ctx, game, { id: 'title', x: cx - 130, y: y + 256, w: 260, h: 50, label: 'Back to title' });
}

function drawLevelDone(ctx, game) {
  const result = game.lastResult;
  const level = LEVELS[game.levelIndex];
  const { y } = overlayPanel(ctx, 560, 520);
  const cx = VIEW_W / 2;
  text(ctx, 'The Moon Gate opens', cx, y + 52, {
    size: 34, font: FONT.display, weight: 700, color: PALETTE.goldBright, align: 'center',
  });
  text(ctx, `${level.name} crossed`, cx, y + 86, {
    size: 15, color: PALETTE.parchmentDim, align: 'center',
  });
  for (let i = 0; i < 3; i++) {
    drawStar(ctx, cx + (i - 1) * 64, y + 132, i === 1 ? 30 : 24, i < result.stars);
  }
  statRows(ctx, [
    ['Time', formatTime(result.time)],
    ['Steps', String(result.steps)],
    ['Firefly jars', `${result.fireflies} / ${result.jarsTotal}`],
    ['Lantern oil left', `${result.oilLeft}%`],
    ['Garden explored', `${result.explored}%`],
    ['Score', `${result.score}  (+${result.gained})`],
  ], cx, y + 196, 36, 420);
  drawButton(ctx, game, {
    id: 'next', x: cx - 150, y: y + 432, w: 300, h: 54,
    label: `Next: ${LEVELS[game.levelIndex + 1].name}`,
  }, { primary: true });
}

function drawFinalDone(ctx, game) {
  const result = game.lastResult;
  const totals = game.totals;
  const { y } = overlayPanel(ctx, 620, 560);
  const cx = VIEW_W / 2;
  text(ctx, 'Keeper of the Moon Gate', cx, y + 52, {
    size: 37, font: FONT.display, weight: 700, color: PALETTE.goldBright, align: 'center',
  });
  text(ctx, 'All three gardens crossed, lantern still burning.', cx, y + 88, {
    size: 15, color: PALETTE.parchmentDim, align: 'center',
  });
  // Overall stars across all three gardens (per-garden stars summed in
  // totals.starSum, shown as x/9 under the big stars).
  const starSum = totals.starSum ?? result.stars * 3;
  const overall = Math.max(1, Math.min(3, Math.round(starSum / 3)));
  for (let i = 0; i < 3; i++) {
    drawStar(ctx, cx + (i - 1) * 68, y + 134, i === 1 ? 32 : 25, i < overall);
  }
  text(ctx, `Overall · ${starSum} of 9 garden stars`, cx, y + 176, {
    size: 13, weight: 700, color: PALETTE.parchmentDim, align: 'center', spacing: 1.6,
  });
  statRows(ctx, [
    ['Total time', formatTime(totals.time)],
    ['Total steps', String(totals.steps)],
    ['Total firefly jars', `${totals.fireflies} / ${totals.jarsTotal}`],
    ['Gardens crossed', '3 / 3'],
    ['Total score', String(game.score)],
  ], cx, y + 222, 40, 460);
  drawButton(ctx, game, { id: 'again', x: cx - 262, y: y + 458, w: 252, h: 54, label: 'Walk the gardens again' }, { primary: true });
  drawButton(ctx, game, { id: 'title', x: cx + 10, y: y + 458, w: 252, h: 54, label: 'Back to title' });
}

function drawHelp(ctx, game) {
  const { y } = overlayPanel(ctx, 620, 520);
  const cx = VIEW_W / 2;
  text(ctx, 'How to walk the hedge', cx, y + 50, {
    size: 30, font: FONT.display, weight: 700, color: PALETTE.goldBright, align: 'center',
  });
  const lines = [
    ['Goal', 'Reach the glowing Moon Gate in each of the three gardens.'],
    ['Walk', 'WASD or arrow keys. Or click any path and you will walk there.'],
    ['Lantern oil', 'Burns down as you walk. At empty your light shrinks and you slow.'],
    ['Firefly jars', 'Hidden in dead ends. Each refills oil and scores 150.'],
    ['Shadow moths', 'They patrol the paths. A touch drinks 16 oil and knocks you back.'],
    ['The map', 'Fills in as you explore. The moon marks the way out.'],
    ['Score', 'Gate bonus, plus time and oil left over. Stars for speed and jars.'],
    ['Keys', 'P / Esc pause · R restart garden · M mute · H help'],
  ];
  lines.forEach(([label, body], i) => {
    const ly = y + 102 + i * 40;
    text(ctx, label, cx - 262, ly, { size: 15, weight: 700, color: PALETTE.goldBright });
    text(ctx, body, cx - 118, ly, { size: 14.5, color: PALETTE.parchment });
  });
  drawButton(ctx, game, { id: 'closeHelp', x: cx - 110, y: y + 442, w: 220, h: 50, label: 'Back to the garden' }, { primary: true });
}

export function render(ctx, game) {
  game.buttons = [];
  drawBackground(ctx, game);
  drawStage(ctx, game);
  drawPanel(ctx, game);
  drawTopBar(ctx, game);
  drawCoverBanner(ctx, game);
  if (game.screen === 'playing') drawToast(ctx, game);

  // Moth-hit flash around the edges.
  if (game.hitFlash > 0) {
    const grad = ctx.createRadialGradient(
      VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.32, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.78);
    grad.addColorStop(0, 'rgba(143, 127, 214, 0)');
    grad.addColorStop(1, `rgba(120, 90, 220, ${0.34 * game.hitFlash})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  if (game.screen === 'title') drawTitle(ctx, game);
  else if (game.screen === 'paused') drawPaused(ctx, game);
  else if (game.screen === 'levelDone') drawLevelDone(ctx, game);
  else if (game.screen === 'finalDone') drawFinalDone(ctx, game);
  if (game.helpOpen) drawHelp(ctx, game);

  // Gentle vignette to seat the scene.
  const vignette = ctx.createRadialGradient(
    VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.55, VIEW_W / 2, VIEW_H / 2, VIEW_H * 1.05);
  vignette.addColorStop(0, 'rgba(4, 6, 18, 0)');
  vignette.addColorStop(1, 'rgba(4, 6, 18, 0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}
