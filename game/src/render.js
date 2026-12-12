// Drawing Emberdeep: a lantern-lit maze under a header, with the explored
// map, the run's numbers and the controls in a panel beside it. Everything
// is vector shapes on one canvas — no images, no fonts to load.

import { VIEW, MAZE_BOX, PANEL, RULES } from './config.js';
import { lanternRadius, formatTime } from './world.js';
import { pathBetween, DIRS } from './maze.js';

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = 'system-ui, "Segoe UI", Roboto, sans-serif';

export const PANEL_BUTTONS = [
  { id: 'compass', label: 'Compass pulse', hint: 'SPACE · −25', y: 596 },
  { id: 'blast', label: 'Blast cracked wall', hint: 'E', y: 640 },
  { id: 'pause', label: 'Pause', hint: 'P', y: 684 },
  { id: 'sound', label: 'Sound on/off', hint: 'M', y: 684, half: 'right' },
];

export function mazeGeometry(level) {
  const tile = Math.min(MAZE_BOX.width / level.maze.cols, MAZE_BOX.height / level.maze.rows);
  const width = tile * level.maze.cols;
  const height = tile * level.maze.rows;
  return {
    tile,
    ox: MAZE_BOX.x + (MAZE_BOX.width - width) / 2,
    oy: MAZE_BOX.y + (MAZE_BOX.height - height) / 2,
    width, height,
  };
}

export function cellAtPoint(level, point) {
  const geo = mazeGeometry(level);
  const x = Math.floor((point.x - geo.ox) / geo.tile);
  const y = Math.floor((point.y - geo.oy) / geo.tile);
  return level.maze.at(x, y);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, value, x, y, { font = `16px ${SANS}`, colour = '#e8e2d4', align = 'left', alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = font;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
  ctx.restore();
}

export function drawGame(ctx, run) {
  const level = run.level;
  const palette = level.cfg.palette;
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  bg.addColorStop(0, '#141824');
  bg.addColorStop(1, '#0a0d14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  drawHeader(ctx, run);
  drawMaze(ctx, run);
  drawPanel(ctx, run);

  if (run.message && run.clock < run.messageUntil && run.mode === 'playing') {
    drawToast(ctx, run.message);
  }
  if (run.mode === 'title') drawTitle(ctx, run);
  else if (run.mode === 'paused') drawOverlay(ctx, run, 'Paused', 'The dark waits with you.', 'Press P or click to keep walking');
  else if (run.mode === 'cleared') drawCleared(ctx, run);
  else if (run.mode === 'dead') drawDead(ctx, run);
  else if (run.mode === 'victory') drawVictory(ctx, run);
}

function drawHeader(ctx, run) {
  const level = run.level;
  text(ctx, 'EMBERDEEP', 28, 34, { font: `700 34px ${SERIF}`, colour: '#f4e8cf' });
  text(ctx, 'the lantern maze', 266, 40, { font: `italic 17px ${SERIF}`, colour: '#b7a888' });
  const depthLabel = level.cfg.endless
    ? level.cfg.name
    : `Depth ${run.depthIndex + 1} of 5 — ${level.cfg.name}`;
  text(ctx, depthLabel, 28, 66, { font: `600 16px ${SANS}`, colour: level.cfg.palette.accent });
  text(ctx, `TIME  ${formatTime(level.time)}`, 700, 34, { font: `700 24px ${SANS}`, colour: '#f4e8cf', align: 'right' });
  text(ctx, `par ${formatTime(level.cfg.par)} · steps ${level.steps}`, 700, 62, { font: `14px ${SANS}`, colour: '#9aa3b8', align: 'right' });
  text(ctx, `SCORE  ${run.score.toLocaleString('en-US')}`, 1252, 34, { font: `700 24px ${SANS}`, colour: '#ffd166', align: 'right' });
  text(ctx, `coins banked ${run.coinsBanked} · total ${formatTime(run.totalTime)}`, 1252, 62, { font: `14px ${SANS}`, colour: '#9aa3b8', align: 'right' });
}

function drawMaze(ctx, run) {
  const level = run.level;
  const palette = level.cfg.palette;
  const geo = mazeGeometry(level);
  const { tile, ox, oy } = geo;
  const p = level.player;
  const light = lanternRadius(level);

  ctx.save();
  roundRect(ctx, MAZE_BOX.x - 6, MAZE_BOX.y - 6, MAZE_BOX.width + 12, MAZE_BOX.height + 12, 14);
  ctx.fillStyle = palette.fog;
  ctx.fill();
  ctx.strokeStyle = 'rgba(244,232,207,0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(ox, oy, geo.width, geo.height);
  ctx.clip();

  // Floor tiles, checkerboard stone with a speckle of grit per cell.
  for (const cell of level.maze.cells) {
    ctx.fillStyle = (cell.x + cell.y) % 2 === 0 ? palette.floorA : palette.floorB;
    ctx.fillRect(ox + cell.x * tile, oy + cell.y * tile, tile + 0.5, tile + 0.5);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (const cell of level.maze.cells) {
    const seed = (cell.x * 73 + cell.y * 149) % 17;
    ctx.fillRect(ox + cell.x * tile + (seed % 5) * tile / 6, oy + cell.y * tile + (seed % 7) * tile / 8, 2, 2);
  }

  // The gate first, so its glow sits under the fog like everything else.
  drawGate(ctx, run, geo);
  for (const pickup of level.pickups) {
    if (!pickup.taken) drawPickup(ctx, run, pickup, geo);
  }

  drawWalls(ctx, run, geo);
  drawCompassThread(ctx, run, geo);

  for (const warden of level.wardens) drawWarden(ctx, run, warden, geo);
  drawPlayer(ctx, run, geo);
  drawParticles(ctx, run, geo);

  // Fog of war: bright inside the lantern, dim where you have walked,
  // near-black where you have not. The maze shape stays faintly readable.
  for (const cell of level.maze.cells) {
    const dist = Math.hypot(cell.x + 0.5 - p.x, cell.y + 0.5 - p.y);
    let alpha;
    if (dist <= light) alpha = Math.max(0, (dist / light) ** 2) * 0.3;
    else alpha = level.explored.has(cell) ? 0.4 : 0.7;
    if (alpha <= 0.01) continue;
    ctx.fillStyle = hexWithAlpha(palette.fog, alpha);
    ctx.fillRect(ox + cell.x * tile - 0.5, oy + cell.y * tile - 0.5, tile + 1, tile + 1);
  }

  // Lantern glow over the fog, breathing a little as you walk.
  const flicker = 1 + Math.sin(run.clock * 7.3) * 0.02 + Math.sin(run.clock * 13.7) * 0.012;
  const px = ox + p.x * tile;
  const py = oy + p.y * tile;
  const glow = ctx.createRadialGradient(px, py, tile * 0.2, px, py, tile * light * 1.25 * flicker);
  glow.addColorStop(0, hexWithAlpha(palette.glow, 0.30));
  glow.addColorStop(0.55, hexWithAlpha(palette.accent, 0.12));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(ox, oy, geo.width, geo.height);

  // Re-draw the explorer crisp above the fog; a hurt flash rings them.
  drawPlayer(ctx, run, geo);
  if (run.clock < level.hurtUntil) {
    ctx.strokeStyle = 'rgba(255,110,110,0.8)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(px, py, tile * (0.55 + Math.sin(run.clock * 18) * 0.06), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function hexWithAlpha(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function drawWalls(ctx, run, geo) {
  const level = run.level;
  const palette = level.cfg.palette;
  const { tile, ox, oy } = geo;
  const thick = Math.max(4, tile * 0.24);

  const segments = [];
  for (const cell of level.maze.cells) {
    const x = ox + cell.x * tile;
    const y = oy + cell.y * tile;
    if (cell.walls.n) segments.push([x, y, x + tile, y]);
    if (cell.walls.w) segments.push([x, y, x, y + tile]);
    if (cell.y === level.maze.rows - 1 && cell.walls.s) segments.push([x, y + tile, x + tile, y + tile]);
    if (cell.x === level.maze.cols - 1 && cell.walls.e) segments.push([x + tile, y, x + tile, y + tile]);
  }
  const strokeAll = (colour, width, dy = 0) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = 'square';
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) {
      ctx.moveTo(x1, y1 + dy);
      ctx.lineTo(x2, y2 + dy);
    }
    ctx.stroke();
  };
  strokeAll(palette.wallEdge, thick + 3, thick * 0.22);
  strokeAll(palette.wall, thick);
  strokeAll(palette.wallTop, Math.max(1.6, thick * 0.34), -thick * 0.26);

  // Cracked walls: pale fractures a charge can burst.
  ctx.strokeStyle = 'rgba(255,214,150,0.95)';
  ctx.lineWidth = Math.max(1.4, tile * 0.05);
  for (const wall of level.cracked.values()) {
    const mx = ox + ((wall.a.x + wall.b.x) / 2 + 0.5) * tile;
    const my = oy + ((wall.a.y + wall.b.y) / 2 + 0.5) * tile;
    const vertical = wall.a.x !== wall.b.x;
    ctx.beginPath();
    if (vertical) {
      ctx.moveTo(mx, my - tile * 0.42);
      ctx.lineTo(mx + tile * 0.14, my - tile * 0.14);
      ctx.lineTo(mx - tile * 0.12, my + tile * 0.1);
      ctx.lineTo(mx + tile * 0.08, my + tile * 0.42);
    } else {
      ctx.moveTo(mx - tile * 0.42, my);
      ctx.lineTo(mx - tile * 0.14, my + tile * 0.14);
      ctx.lineTo(mx + tile * 0.1, my - tile * 0.12);
      ctx.lineTo(mx + tile * 0.42, my + tile * 0.08);
    }
    ctx.stroke();
    // A faint ember seam so the eye catches it across the dark.
    ctx.fillStyle = 'rgba(255,154,61,0.85)';
    ctx.beginPath();
    ctx.arc(mx, my, Math.max(1.8, tile * 0.06), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGate(ctx, run, geo) {
  const level = run.level;
  const palette = level.cfg.palette;
  const { tile, ox, oy } = geo;
  const gx = ox + (level.gate.x + 0.5) * tile;
  const gy = oy + (level.gate.y + 0.5) * tile;
  const open = level.keysHeld >= level.cfg.keys;
  const pulse = 0.75 + Math.sin(run.clock * 2.6) * 0.25;

  const halo = ctx.createRadialGradient(gx, gy, 2, gx, gy, tile * 1.5);
  halo.addColorStop(0, hexWithAlpha(open ? palette.accent : '#8fa3c7', 0.5 * pulse));
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(gx - tile * 1.5, gy - tile * 1.5, tile * 3, tile * 3);

  // Stone arch with a swirling doorway.
  ctx.fillStyle = palette.wallTop;
  roundRect(ctx, gx - tile * 0.42, gy - tile * 0.48, tile * 0.84, tile * 0.96, tile * 0.3);
  ctx.fill();
  ctx.fillStyle = open ? '#fff3d6' : '#232c42';
  roundRect(ctx, gx - tile * 0.3, gy - tile * 0.36, tile * 0.6, tile * 0.84, tile * 0.24);
  ctx.fill();
  ctx.save();
  roundRect(ctx, gx - tile * 0.3, gy - tile * 0.36, tile * 0.6, tile * 0.84, tile * 0.24);
  ctx.clip();
  ctx.strokeStyle = hexWithAlpha(open ? palette.accent : '#5f74a3', 0.85);
  ctx.lineWidth = Math.max(1.6, tile * 0.06);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(gx, gy + tile * 0.06, tile * (0.1 + i * 0.09),
      run.clock * (open ? 2.2 : 0.7) + i * 2.1, run.clock * (open ? 2.2 : 0.7) + i * 2.1 + 4.2);
    ctx.stroke();
  }
  ctx.restore();

  if (!open) {
    // Sealed: crossed chains and a lock.
    ctx.strokeStyle = '#c9d4ea';
    ctx.lineWidth = Math.max(1.8, tile * 0.07);
    ctx.beginPath();
    ctx.moveTo(gx - tile * 0.34, gy - tile * 0.3);
    ctx.lineTo(gx + tile * 0.34, gy + tile * 0.34);
    ctx.moveTo(gx + tile * 0.34, gy - tile * 0.3);
    ctx.lineTo(gx - tile * 0.34, gy + tile * 0.34);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    roundRect(ctx, gx - tile * 0.13, gy - tile * 0.02, tile * 0.26, tile * 0.24, 3);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(gx, gy - tile * 0.02, tile * 0.11, Math.PI, 0);
    ctx.stroke();
  }
  text(ctx, open ? 'GATE OPEN' : 'SEALED GATE', gx, gy - tile * 0.72,
    { font: `700 ${Math.max(10, tile * 0.34)}px ${SANS}`, colour: open ? '#ffd166' : '#aebbd6', align: 'center' });
}

function drawPickup(ctx, run, pickup, geo) {
  const { tile, ox, oy } = geo;
  const cx = ox + (pickup.cell.x + 0.5) * tile;
  const cy = oy + (pickup.cell.y + 0.5) * tile + Math.sin(run.clock * 2.8 + pickup.bob) * tile * 0.05;
  const s = tile;
  ctx.save();
  if (pickup.kind === 'coin') {
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.ellipse(cx, cy, s * 0.17 * Math.abs(Math.cos(run.clock * 3 + pickup.bob)) + s * 0.04, s * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b97e1e';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else if (pickup.kind === 'key') {
    const halo = ctx.createRadialGradient(cx, cy, 1, cx, cy, s * 0.75);
    halo.addColorStop(0, 'rgba(255,209,102,0.55)');
    halo.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(cx - s * 0.75, cy - s * 0.75, s * 1.5, s * 1.5);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = Math.max(2.4, s * 0.1);
    ctx.beginPath();
    ctx.arc(cx - s * 0.14, cy - s * 0.1, s * 0.17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.02, cy + s * 0.02);
    ctx.lineTo(cx + s * 0.3, cy + s * 0.34);
    ctx.moveTo(cx + s * 0.18, cy + s * 0.22);
    ctx.lineTo(cx + s * 0.3, cy + s * 0.12);
    ctx.moveTo(cx + s * 0.26, cy + s * 0.3);
    ctx.lineTo(cx + s * 0.38, cy + s * 0.2);
    ctx.stroke();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(cx - s * 0.14, cy - s * 0.1, s * 0.06, 0, Math.PI * 2);
    ctx.fill();
  } else if (pickup.kind === 'oil') {
    ctx.fillStyle = '#7a4a21';
    roundRect(ctx, cx - s * 0.14, cy - s * 0.08, s * 0.28, s * 0.34, s * 0.08);
    ctx.fill();
    ctx.fillStyle = '#ffb454';
    roundRect(ctx, cx - s * 0.1, cy + s * 0.02, s * 0.2, s * 0.2, s * 0.05);
    ctx.fill();
    ctx.fillStyle = '#4a2c12';
    ctx.fillRect(cx - s * 0.06, cy - s * 0.24, s * 0.12, s * 0.16);
  } else if (pickup.kind === 'heart') {
    ctx.fillStyle = '#ff6b81';
    ctx.beginPath();
    ctx.moveTo(cx, cy + s * 0.3);
    ctx.bezierCurveTo(cx - s * 0.42, cy - s * 0.02, cx - s * 0.2, cy - s * 0.36, cx, cy - s * 0.12);
    ctx.bezierCurveTo(cx + s * 0.2, cy - s * 0.36, cx + s * 0.42, cy - s * 0.02, cx, cy + s * 0.3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(cx - s * 0.13, cy - s * 0.13, s * 0.06, 0, Math.PI * 2);
    ctx.fill();
  } else if (pickup.kind === 'charge') {
    ctx.fillStyle = '#2e3444';
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.06, s * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff9a3d';
    ctx.lineWidth = Math.max(1.6, s * 0.06);
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.16);
    ctx.quadraticCurveTo(cx + s * 0.16, cy - s * 0.34, cx + s * 0.3, cy - s * 0.3);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(cx + s * 0.31, cy - s * 0.3, s * 0.07 + Math.sin(run.clock * 12 + pickup.bob) * s * 0.02, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlayer(ctx, run, geo) {
  const level = run.level;
  const p = level.player;
  const { tile, ox, oy } = geo;
  const x = ox + p.x * tile;
  const y = oy + p.y * tile;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * tile * 0.05 : Math.sin(run.clock * 2.2) * tile * 0.015;
  const s = tile;

  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.4, s * 0.3, s * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cloak.
  const cloak = ctx.createLinearGradient(x, y - s * 0.45, x, y + s * 0.42);
  cloak.addColorStop(0, '#c95f38');
  cloak.addColorStop(1, '#8a3a22');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.46 - bob);
  ctx.quadraticCurveTo(x + s * 0.36, y - s * 0.2 - bob, x + s * 0.3, y + s * 0.4);
  ctx.quadraticCurveTo(x, y + s * 0.3, x - s * 0.3, y + s * 0.4);
  ctx.quadraticCurveTo(x - s * 0.36, y - s * 0.2 - bob, x, y - s * 0.46 - bob);
  ctx.fill();
  // Hood and face in lantern light.
  ctx.fillStyle = '#a34a2c';
  ctx.beginPath();
  ctx.arc(x, y - s * 0.3 - bob, s * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath();
  ctx.arc(x + p.facing * s * 0.04, y - s * 0.27 - bob, s * 0.155, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#33231a';
  ctx.beginPath();
  ctx.arc(x + p.facing * s * 0.1, y - s * 0.29 - bob, s * 0.032, 0, Math.PI * 2);
  ctx.fill();
  // Scarf.
  ctx.fillStyle = '#ffd166';
  roundRect(ctx, x - s * 0.17, y - s * 0.13 - bob, s * 0.34, s * 0.11, s * 0.05);
  ctx.fill();

  // The lantern, swinging ahead of the walk.
  const swing = Math.sin(p.walkPhase * 0.9) * s * 0.08;
  const lx = x + p.facing * s * 0.42;
  const ly = y + s * 0.08 + swing * 0.4 - bob;
  ctx.strokeStyle = '#5a3a1e';
  ctx.lineWidth = Math.max(1.6, s * 0.05);
  ctx.beginPath();
  ctx.moveTo(x + p.facing * s * 0.2, y - s * 0.02 - bob);
  ctx.lineTo(lx, ly - s * 0.2);
  ctx.stroke();
  const flame = ctx.createRadialGradient(lx, ly, 1, lx, ly, s * 0.5);
  flame.addColorStop(0, 'rgba(255,236,190,0.95)');
  flame.addColorStop(0.4, 'rgba(255,180,84,0.55)');
  flame.addColorStop(1, 'rgba(255,154,61,0)');
  ctx.fillStyle = flame;
  ctx.fillRect(lx - s * 0.5, ly - s * 0.5, s, s);
  ctx.fillStyle = '#3a2a18';
  roundRect(ctx, lx - s * 0.11, ly - s * 0.2, s * 0.22, s * 0.36, s * 0.04);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  roundRect(ctx, lx - s * 0.07, ly - s * 0.13, s * 0.14, s * 0.22, s * 0.03);
  ctx.fill();
  ctx.restore();
}

function drawWarden(ctx, run, warden, geo) {
  const { tile, ox, oy } = geo;
  const x = ox + warden.x * tile;
  const y = oy + warden.y * tile + Math.sin(run.clock * 2.4 + warden.phase) * tile * 0.04;
  const s = tile;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.44, s * 0.3, s * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  const robe = ctx.createLinearGradient(x, y - s * 0.55, x, y + s * 0.46);
  robe.addColorStop(0, warden.hunting ? '#3d2b52' : '#2c3550');
  robe.addColorStop(1, 'rgba(18,22,38,0.92)');
  ctx.fillStyle = robe;
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.56);
  ctx.quadraticCurveTo(x + s * 0.34, y - s * 0.3, x + s * 0.3, y + s * 0.3);
  for (let i = 0; i < 4; i++) {
    const fx = x + s * 0.3 - (i + 0.5) * s * 0.15;
    ctx.lineTo(fx, y + s * (0.46 + Math.sin(run.clock * 5 + warden.phase + i) * 0.04));
    ctx.lineTo(fx - s * 0.075, y + s * 0.32);
  }
  ctx.quadraticCurveTo(x - s * 0.34, y - s * 0.3, x, y - s * 0.56);
  ctx.fill();
  // Pale mask, eyes that redden when it has your scent.
  ctx.fillStyle = '#dfe6f5';
  ctx.beginPath();
  ctx.ellipse(x, y - s * 0.34, s * 0.16, s * 0.21, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = warden.hunting ? '#ff4757' : '#7fd4ff';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + side * s * 0.07, y - s * 0.37, s * 0.035, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(60,70,100,0.8)';
  ctx.lineWidth = Math.max(1.2, s * 0.04);
  ctx.beginPath();
  ctx.arc(x, y - s * 0.22, s * 0.06, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  if (warden.hunting) {
    text(ctx, '!', x, y - s * 0.78, { font: `700 ${Math.max(13, s * 0.5)}px ${SANS}`, colour: '#ff6b81', align: 'center' });
  }
  ctx.restore();
}

function drawParticles(ctx, run, geo) {
  const { tile, ox, oy } = geo;
  for (const particle of run.level.particles) {
    ctx.save();
    ctx.globalAlpha = 1 - particle.age / particle.life;
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(ox + particle.x * tile, oy + particle.y * tile, particle.size * tile, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// The compass thread: a gold dotted path to the nearest key, or to the gate
// once every key is held. Only while the pulse lasts.
function drawCompassThread(ctx, run, geo) {
  const level = run.level;
  if (run.clock > level.compassPingUntil) return;
  const targets = level.pickups.filter((p) => p.kind === 'key' && !p.taken).map((p) => p.cell);
  const goal = targets.length ? targets[0] : level.gate;
  const path = pathBetween(level.maze, level.player.cell, goal);
  if (!path) return;
  const { tile, ox, oy } = geo;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,209,102,0.9)';
  ctx.lineWidth = Math.max(2, tile * 0.09);
  ctx.setLineDash([tile * 0.22, tile * 0.18]);
  ctx.lineDashOffset = -run.clock * tile * 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  path.forEach((cell, i) => {
    const x = ox + (cell.x + 0.5) * tile;
    const y = oy + (cell.y + 0.5) * tile;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.restore();
}

function drawPanel(ctx, run) {
  const level = run.level;
  ctx.save();
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.width, PANEL.height, 14);
  ctx.fillStyle = 'rgba(20,24,36,0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(244,232,207,0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  text(ctx, 'EXPLORED MAP', PANEL.x + 20, PANEL.y + 26, { font: `700 14px ${SANS}`, colour: '#b7a888' });
  const exploredPct = Math.round((level.explored.size / level.maze.cells.length) * 100);
  text(ctx, `${exploredPct}% charted`, PANEL.x + PANEL.width - 20, PANEL.y + 26,
    { font: `14px ${SANS}`, colour: '#9aa3b8', align: 'right' });
  drawMinimap(ctx, run);

  let y = PANEL.y + 264;
  const row = (label, value, colour = '#f4e8cf') => {
    text(ctx, label, PANEL.x + 20, y, { font: `15px ${SANS}`, colour: '#9aa3b8' });
    text(ctx, value, PANEL.x + PANEL.width - 20, y, { font: `700 17px ${SANS}`, colour, align: 'right' });
    y += 30;
  };
  // Hearts as pips, keys as pips — readable at a glance, even shrunk.
  text(ctx, 'Hearts', PANEL.x + 20, y, { font: `15px ${SANS}`, colour: '#9aa3b8' });
  for (let i = 0; i < RULES.hearts; i++) {
    drawHeartPip(ctx, PANEL.x + PANEL.width - 34 - i * 30, y, i < level.hearts);
  }
  y += 30;
  text(ctx, 'Ember keys', PANEL.x + 20, y, { font: `15px ${SANS}`, colour: '#9aa3b8' });
  for (let i = 0; i < level.cfg.keys; i++) {
    drawKeyPip(ctx, PANEL.x + PANEL.width - 34 - i * 30, y, i < level.keysHeld);
  }
  y += 30;
  row('Coins this depth', `${level.coinsHeld}`, '#ffd166');
  row('Ember charges (E)', `${level.charges}`, '#ff9a3d');
  row('Wardens', `${level.wardens.length}${level.wardens.some((w) => w.hunting) ? ' — HUNTING' : ''}`,
    level.wardens.some((w) => w.hunting) ? '#ff6b81' : '#f4e8cf');

  // Lantern oil bar.
  text(ctx, 'Lantern oil', PANEL.x + 20, y, { font: `15px ${SANS}`, colour: '#9aa3b8' });
  const barX = PANEL.x + 128;
  const barW = PANEL.width - 148;
  roundRect(ctx, barX, y - 7, barW, 14, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fill();
  if (level.oil > 0.01) {
    roundRect(ctx, barX, y - 7, barW * level.oil, 14, 7);
    ctx.fillStyle = level.oil < 0.25 ? '#ff6b81' : '#ffb454';
    ctx.fill();
  }
  y += 34;

  const objective = level.keysHeld >= level.cfg.keys
    ? 'The gate stands open — reach it!'
    : `Find ${level.cfg.keys - level.keysHeld} more ember key(s), then the gate.`;
  text(ctx, objective, PANEL.x + 20, y, { font: `600 15px ${SANS}`, colour: level.cfg.palette.accent });
  y += 26;
  text(ctx, 'WASD / arrows walk · click a corridor to path there', PANEL.x + 20, y, { font: `13px ${SANS}`, colour: '#9aa3b8' });
  y += 20;
  text(ctx, 'Drag to steer on touch · E blast · SPACE compass', PANEL.x + 20, y, { font: `13px ${SANS}`, colour: '#9aa3b8' });

  for (const button of PANEL_BUTTONS) drawPanelButton(ctx, run, button);
  ctx.restore();
}

function drawPanelButton(ctx, run, button) {
  const level = run.level;
  let x = PANEL.x + 16;
  let w = PANEL.width - 32;
  if (button.half === 'right') { x = PANEL.x + PANEL.width / 2 + 4; w = PANEL.width / 2 - 20; }
  else if (button.id === 'pause') { w = PANEL.width / 2 - 20; }
  const ready = button.id !== 'compass' || run.clock - level.compassAt >= RULES.compassCooldown;
  roundRect(ctx, x, button.y, w, 38, 9);
  ctx.fillStyle = ready ? 'rgba(255,180,84,0.16)' : 'rgba(255,255,255,0.05)';
  ctx.fill();
  ctx.strokeStyle = ready ? 'rgba(255,180,84,0.55)' : 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  text(ctx, button.label, x + 12, button.y + 19, { font: `600 14px ${SANS}`, colour: ready ? '#f4e8cf' : '#8a93a8' });
  text(ctx, button.hint, x + w - 12, button.y + 19, { font: `12px ${SANS}`, colour: '#9aa3b8', align: 'right' });
}

export function panelButtonAt(point) {
  for (const button of PANEL_BUTTONS) {
    let x = PANEL.x + 16;
    let w = PANEL.width - 32;
    if (button.half === 'right') { x = PANEL.x + PANEL.width / 2 + 4; w = PANEL.width / 2 - 20; }
    else if (button.id === 'pause') { w = PANEL.width / 2 - 20; }
    if (point.x >= x && point.x <= x + w && point.y >= button.y && point.y <= button.y + 38) return button.id;
  }
  return null;
}

function drawHeartPip(ctx, x, y, filled) {
  ctx.save();
  ctx.fillStyle = filled ? '#ff6b81' : 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.moveTo(x, y + 9);
  ctx.bezierCurveTo(x - 13, y - 1, x - 6, y - 12, x, y - 4);
  ctx.bezierCurveTo(x + 6, y - 12, x + 13, y - 1, x, y + 9);
  ctx.fill();
  ctx.restore();
}

function drawKeyPip(ctx, x, y, filled) {
  ctx.save();
  ctx.strokeStyle = filled ? '#ffd166' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x - 4, y - 3, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 1, y + 2);
  ctx.lineTo(x + 10, y + 11);
  ctx.moveTo(x + 6, y + 7);
  ctx.lineTo(x + 11, y + 3);
  ctx.stroke();
  ctx.restore();
}

function drawMinimap(ctx, run) {
  const level = run.level;
  const palette = level.cfg.palette;
  const box = { x: PANEL.x + 20, y: PANEL.y + 44, width: PANEL.width - 40, height: 202 };
  roundRect(ctx, box.x, box.y, box.width, box.height, 10);
  ctx.fillStyle = '#0b0e16';
  ctx.fill();
  ctx.strokeStyle = 'rgba(244,232,207,0.14)';
  ctx.stroke();
  const tile = Math.min(box.width / level.maze.cols, box.height / level.maze.rows);
  const ox = box.x + (box.width - tile * level.maze.cols) / 2;
  const oy = box.y + (box.height - tile * level.maze.rows) / 2;

  for (const cell of level.explored) {
    ctx.fillStyle = 'rgba(140,160,200,0.20)';
    ctx.fillRect(ox + cell.x * tile, oy + cell.y * tile, tile, tile);
  }
  ctx.strokeStyle = 'rgba(200,214,240,0.75)';
  ctx.lineWidth = Math.max(1, tile * 0.16);
  ctx.beginPath();
  for (const cell of level.explored) {
    const x = ox + cell.x * tile;
    const y = oy + cell.y * tile;
    if (cell.walls.n) { ctx.moveTo(x, y); ctx.lineTo(x + tile, y); }
    if (cell.walls.w) { ctx.moveTo(x, y); ctx.lineTo(x, y + tile); }
    if (cell.walls.s) { ctx.moveTo(x, y + tile); ctx.lineTo(x + tile, y + tile); }
    if (cell.walls.e) { ctx.moveTo(x + tile, y); ctx.lineTo(x + tile, y + tile); }
  }
  ctx.stroke();

  const pinging = run.clock <= level.compassPingUntil;
  const dot = (cell, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (cell.x + 0.5) * tile, oy + (cell.y + 0.5) * tile, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const pickup of level.pickups) {
    if (pickup.kind === 'key' && !pickup.taken && (level.explored.has(pickup.cell) || pinging)) {
      dot(pickup.cell, '#ffd166', Math.max(2.6, tile * 0.3));
    }
  }
  if (level.explored.has(level.gate) || pinging) {
    dot(level.gate, level.keysHeld >= level.cfg.keys ? '#7fe3a8' : palette.accent, Math.max(3.4, tile * 0.38));
    text(ctx, 'GATE', ox + (level.gate.x + 0.5) * tile, oy + level.gate.y * tile - 8,
      { font: `700 10px ${SANS}`, colour: palette.accent, align: 'center' });
  }
  for (const warden of level.wardens) {
    if (level.explored.has(warden.cell)) dot(warden.cell, '#ff6b81', Math.max(2.4, tile * 0.26));
  }
  const p = level.player;
  ctx.fillStyle = '#fff3d6';
  ctx.strokeStyle = '#c95f38';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ox + p.x * tile, oy + p.y * tile, Math.max(3.6, tile * 0.36), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawToast(ctx, message) {
  ctx.save();
  ctx.font = `600 17px ${SANS}`;
  const width = Math.min(820, ctx.measureText(message).width + 44);
  const x = MAZE_BOX.x + (MAZE_BOX.width - width) / 2;
  const y = MAZE_BOX.y + MAZE_BOX.height - 52;
  roundRect(ctx, x, y, width, 40, 12);
  ctx.fillStyle = 'rgba(10,13,20,0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.5)';
  ctx.stroke();
  text(ctx, message, x + width / 2, y + 20, { font: `600 17px ${SANS}`, colour: '#f4e8cf', align: 'center' });
  ctx.restore();
}

function dimScene(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(6,8,13,${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function centreCard(ctx, width, height) {
  const x = (VIEW.width - width) / 2;
  const y = (VIEW.height - height) / 2;
  roundRect(ctx, x, y, width, height, 18);
  ctx.fillStyle = 'rgba(18,22,34,0.96)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  return { x, y, width, height, cx: VIEW.width / 2 };
}

export const OVERLAY_BUTTON = { x: VIEW.width / 2 - 150, y: 0, width: 300, height: 52 };

function drawBigButton(ctx, y, label) {
  OVERLAY_BUTTON.y = y;
  roundRect(ctx, OVERLAY_BUTTON.x, y, OVERLAY_BUTTON.width, OVERLAY_BUTTON.height, 13);
  const grad = ctx.createLinearGradient(0, y, 0, y + OVERLAY_BUTTON.height);
  grad.addColorStop(0, '#ffb454');
  grad.addColorStop(1, '#e07b2e');
  ctx.fillStyle = grad;
  ctx.fill();
  text(ctx, label, VIEW.width / 2, y + 27, { font: `700 20px ${SANS}`, colour: '#2a1a08', align: 'center' });
}

function drawTitle(ctx, run) {
  dimScene(ctx, 0.58);
  const card = centreCard(ctx, 700, 560);
  text(ctx, 'EMBERDEEP', card.cx, card.y + 66, { font: `700 58px ${SERIF}`, colour: '#f4e8cf', align: 'center' });
  text(ctx, 'the lantern maze', card.cx, card.y + 108, { font: `italic 22px ${SERIF}`, colour: '#ffb454', align: 'center' });
  const lines = [
    'Five depths of carved dark. On each, find every ember key,',
    'then reach the sealed gate — while wardens hunt your light',
    'and your lantern oil burns down.',
    '',
    'WASD / arrows walk · click a corridor to path there · drag to steer',
    'E blasts a cracked wall · SPACE pulses the compass (−25)',
    'Coins +25 · keys +150 · beat par for a time bonus',
    'A warden\'s touch costs a heart. Three hearts, then the dark.',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, card.cx, card.y + 158 + i * 30,
      { font: i < 3 ? `18px ${SANS}` : `15px ${SANS}`, colour: i < 3 ? '#e8e2d4' : '#aeb6c9', align: 'center' });
  });
  drawBigButton(ctx, card.y + 448, 'Light the lantern  →');
  text(ctx, 'or press Enter', card.cx, card.y + 524, { font: `14px ${SANS}`, colour: '#8a93a8', align: 'center' });
}

function drawOverlay(ctx, run, title, body, hint) {
  dimScene(ctx);
  const card = centreCard(ctx, 520, 300);
  text(ctx, title, card.cx, card.y + 82, { font: `700 44px ${SERIF}`, colour: '#f4e8cf', align: 'center' });
  text(ctx, body, card.cx, card.y + 140, { font: `18px ${SANS}`, colour: '#c9cfdd', align: 'center' });
  drawBigButton(ctx, card.y + 182, 'Keep walking');
  text(ctx, hint, card.cx, card.y + 262, { font: `14px ${SANS}`, colour: '#8a93a8', align: 'center' });
}

function statLines(run) {
  const level = run.level;
  return [
    [`Depth time`, `${formatTime(level.time)}  (par ${formatTime(level.cfg.par)})`],
    [`Steps`, `${level.steps}`],
    [`Coins`, `${level.coinsHeld}`],
    [`Map charted`, `${Math.round((level.explored.size / level.maze.cells.length) * 100)}%`],
    [`Clear bonus`, `+${level.clearBonus}`],
    [`Score`, `${run.score.toLocaleString('en-US')}`],
  ];
}

function drawCleared(ctx, run) {
  dimScene(ctx, 0.5);
  const card = centreCard(ctx, 560, 500);
  text(ctx, 'DEPTH CLEARED', card.cx, card.y + 60, { font: `700 40px ${SERIF}`, colour: '#ffd166', align: 'center' });
  text(ctx, `${run.level.cfg.name} — the gate sighs shut behind you.`, card.cx, card.y + 102,
    { font: `italic 17px ${SERIF}`, colour: '#c9cfdd', align: 'center' });
  statLines(run).forEach(([label, value], i) => {
    text(ctx, label, card.x + 90, card.y + 152 + i * 34, { font: `17px ${SANS}`, colour: '#9aa3b8' });
    text(ctx, value, card.x + card.width - 90, card.y + 152 + i * 34,
      { font: `700 18px ${SANS}`, colour: '#f4e8cf', align: 'right' });
  });
  drawBigButton(ctx, card.y + 382, `Descend to depth ${run.depthIndex + 2}  →`);
  text(ctx, 'or press Enter', card.cx, card.y + 462, { font: `14px ${SANS}`, colour: '#8a93a8', align: 'center' });
}

function drawDead(ctx, run) {
  dimScene(ctx, 0.66);
  const card = centreCard(ctx, 560, 470);
  text(ctx, 'THE LIGHT GOES OUT', card.cx, card.y + 64, { font: `700 38px ${SERIF}`, colour: '#ff8fa3', align: 'center' });
  text(ctx, `The wardens keep ${run.level.cfg.name}. This time.`, card.cx, card.y + 106,
    { font: `italic 17px ${SERIF}`, colour: '#c9cfdd', align: 'center' });
  const rows = [
    ['Depth reached', `${run.depthIndex + 1} — ${run.level.cfg.name}`],
    ['Survived', formatTime(run.totalTime)],
    ['Steps', `${run.totalSteps}`],
    ['Coins banked', `${run.coinsBanked}`],
    ['Score', `${run.score.toLocaleString('en-US')}`],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, card.x + 90, card.y + 156 + i * 34, { font: `17px ${SANS}`, colour: '#9aa3b8' });
    text(ctx, value, card.x + card.width - 90, card.y + 156 + i * 34,
      { font: `700 18px ${SANS}`, colour: '#f4e8cf', align: 'right' });
  });
  drawBigButton(ctx, card.y + 352, 'Relight and retry  (R)');
}

function drawVictory(ctx, run) {
  dimScene(ctx, 0.5);
  const card = centreCard(ctx, 600, 520);
  text(ctx, 'EMBERDEEP CONQUERED', card.cx, card.y + 62, { font: `700 38px ${SERIF}`, colour: '#ffd166', align: 'center' });
  text(ctx, 'All five depths charted. The lantern is yours to keep.', card.cx, card.y + 104,
    { font: `italic 17px ${SERIF}`, colour: '#c9cfdd', align: 'center' });
  const rows = [
    ['Total time', formatTime(run.totalTime)],
    ['Total steps', `${run.totalSteps}`],
    ['Coins banked', `${run.coinsBanked}`],
    ['Final depth bonus', `+${run.level.clearBonus}`],
    ['Final score', `${run.score.toLocaleString('en-US')}`],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, card.x + 100, card.y + 154 + i * 36, { font: `17px ${SANS}`, colour: '#9aa3b8' });
    text(ctx, value, card.x + card.width - 100, card.y + 154 + i * 36,
      { font: `700 19px ${SANS}`, colour: '#f4e8cf', align: 'right' });
  });
  drawBigButton(ctx, card.y + 364, 'Descend further — endless  →');
  text(ctx, 'Enter: endless depths · R: a fresh run', card.cx, card.y + 452,
    { font: `14px ${SANS}`, colour: '#8a93a8', align: 'center' });
}
