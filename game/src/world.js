// The run itself: one explorer, a lantern, ember keys, wardens, and a gate
// that only opens when every key on the depth is in hand. This module owns
// state and rules; render.js only draws what is here.

import { depthConfig, RULES } from './config.js';
import { carveMaze, bfsField, pathBetween, farthestCell, deadEnds, interiorWalls, wallKey, DIRS } from './maze.js';
import { makeRandom } from './random.js';

export function createRun(seed) {
  return {
    seed,
    mode: 'title',           // title | playing | paused | cleared | dead | victory
    depthIndex: 0,
    score: 0,
    totalTime: 0,
    totalSteps: 0,
    coinsBanked: 0,
    message: '',
    messageUntil: 0,
    clock: 0,
    level: null,
  };
}

export function startDepth(run, depthIndex) {
  const cfg = depthConfig(depthIndex);
  const rng = makeRandom(run.seed + depthIndex * 7919);
  const maze = carveMaze(cfg.cols, cfg.rows, rng);
  const start = maze.at(0, cfg.rows - 1);
  const gate = farthestCell(maze, start).cell;

  const level = {
    cfg, maze, rng, start, gate,
    time: 0, steps: 0, keysHeld: 0, coinsHeld: 0,
    hearts: RULES.hearts, oil: 1, charges: 1,
    explored: new Set(), pickups: [], wardens: [], particles: [],
    cracked: new Map(), blasted: new Set(),
    compassAt: -99, compassPingUntil: 0,
    hurtUntil: 0, gateOpenAnnounced: false, clearBonus: 0,
    player: {
      x: start.x + 0.5, y: start.y + 0.5, cell: start,
      facing: 1, moving: false, walkPhase: 0, path: [],
    },
  };

  placePickups(level);
  placeCrackedWalls(level);
  placeWardens(level);
  revealAround(level, start, 1);
  run.level = level;
  run.depthIndex = depthIndex;
  return level;
}

function placePickups(level) {
  const { maze, rng, cfg, start, gate } = level;
  const fromStart = bfsField(maze, start).dist;
  const taken = new Set([start, gate]);
  const dead = rng.shuffle(deadEnds(maze).filter((c) => !taken.has(c)));
  const far = rng.shuffle(maze.cells.filter((c) => !taken.has(c) && (fromStart.get(c) ?? 0) > 6));
  const anywhere = rng.shuffle(maze.cells.filter((c) => !taken.has(c)));

  const claim = (pool, spreadFrom = []) => {
    let best = null;
    let bestScore = -1;
    for (const cell of pool) {
      if (taken.has(cell)) continue;
      // Prefer cells far from the start and far from other special pickups.
      let score = (fromStart.get(cell) ?? 0) + rng.range(0, 6);
      for (const other of spreadFrom) {
        score += Math.min(14, Math.abs(cell.x - other.x) + Math.abs(cell.y - other.y));
      }
      if (score > bestScore) { bestScore = score; best = cell; }
    }
    if (best) taken.add(best);
    return best;
  };

  const keyCells = [];
  for (let i = 0; i < cfg.keys; i++) {
    const cell = claim(dead.length ? dead : far, keyCells) || claim(far, keyCells);
    if (cell) {
      keyCells.push(cell);
      level.pickups.push({ kind: 'key', cell, taken: false, bob: rng.range(0, 6) });
    }
  }
  const specials = [
    { kind: 'oil', count: 2 }, { kind: 'heart', count: 1 }, { kind: 'charge', count: 2 },
  ];
  for (const { kind, count } of specials) {
    for (let i = 0; i < count; i++) {
      const cell = claim(dead.length ? dead : anywhere, keyCells) || claim(anywhere);
      if (cell) level.pickups.push({ kind, cell, taken: false, bob: rng.range(0, 6) });
    }
  }
  let coinsLeft = cfg.coins;
  for (const cell of anywhere) {
    if (coinsLeft <= 0) break;
    if (taken.has(cell)) continue;
    taken.add(cell);
    level.pickups.push({ kind: 'coin', cell, taken: false, bob: rng.range(0, 6) });
    coinsLeft--;
  }
}

function placeCrackedWalls(level) {
  const { maze, rng, cfg } = level;
  const walls = rng.shuffle(interiorWalls(maze));
  let placed = 0;
  for (const wall of walls) {
    if (placed >= cfg.cracked) break;
    // A cracked wall should join cells that are otherwise a long walk apart,
    // so blasting it is a real shortcut, not decoration.
    const path = pathBetween(maze, wall.a, wall.b);
    if (!path || path.length < 7) continue;
    level.cracked.set(wallKey(wall.a, wall.b), wall);
    placed++;
  }
}

function placeWardens(level) {
  const { maze, rng, cfg, start } = level;
  const fromStart = bfsField(maze, start).dist;
  const dens = rng.shuffle(maze.cells.filter((c) => (fromStart.get(c) ?? 0) >= 10));
  for (let i = 0; i < cfg.wardens && i < dens.length; i++) {
    const cell = dens[i * 3] || dens[i];
    level.wardens.push({
      x: cell.x + 0.5, y: cell.y + 0.5, cell, path: [], repathAt: 0,
      phase: rng.range(0, 6), hunting: false, speed: RULES.wardenSpeed * rng.range(0.92, 1.08),
    });
  }
}

export function revealAround(level, centre, radius) {
  for (let y = centre.y - radius; y <= centre.y + radius; y++) {
    for (let x = centre.x - radius; x <= centre.x + radius; x++) {
      const cell = level.maze.at(x, y);
      if (cell) level.explored.add(cell);
    }
  }
}

export function lanternRadius(level) {
  return RULES.lanternLow + (RULES.lanternFull - RULES.lanternLow) * level.oil;
}

function say(run, text, seconds = 2.6) {
  run.message = text;
  run.messageUntil = run.clock + seconds;
}

// Axis-separated circle movement against cell walls: slide along a wall
// instead of sticking to it, so corners feel forgiving.
function movePlayer(level, dx, dy) {
  const p = level.player;
  const r = RULES.playerRadius;
  const maze = level.maze;

  let nx = p.x + dx;
  let cell = maze.at(Math.floor(p.x), Math.floor(p.y));
  if (dx > 0 && cell.walls.e && nx + r > cell.x + 1) nx = cell.x + 1 - r;
  if (dx < 0 && cell.walls.w && nx - r < cell.x) nx = cell.x + r;
  // The rows above and below can still block a sideways slide near a corner.
  const rowAbove = maze.at(Math.floor(p.x), Math.floor(p.y - r));
  const rowBelow = maze.at(Math.floor(p.x), Math.floor(p.y + r));
  if (dx > 0) {
    if (rowAbove && rowAbove.walls.e && nx + r > rowAbove.x + 1 && p.y - r < rowAbove.y + 1) nx = Math.min(nx, rowAbove.x + 1 - r);
    if (rowBelow && rowBelow.walls.e && nx + r > rowBelow.x + 1 && p.y + r > rowBelow.y) nx = Math.min(nx, rowBelow.x + 1 - r);
  }
  if (dx < 0) {
    if (rowAbove && rowAbove.walls.w && nx - r < rowAbove.x && p.y - r < rowAbove.y + 1) nx = Math.max(nx, rowAbove.x + r);
    if (rowBelow && rowBelow.walls.w && nx - r < rowBelow.x && p.y + r > rowBelow.y) nx = Math.max(nx, rowBelow.x + r);
  }
  p.x = Math.max(r, Math.min(maze.cols - r, nx));

  let ny = p.y + dy;
  cell = maze.at(Math.floor(p.x), Math.floor(p.y));
  if (dy > 0 && cell.walls.s && ny + r > cell.y + 1) ny = cell.y + 1 - r;
  if (dy < 0 && cell.walls.n && ny - r < cell.y) ny = cell.y + r;
  const colLeft = maze.at(Math.floor(p.x - r), Math.floor(p.y));
  const colRight = maze.at(Math.floor(p.x + r), Math.floor(p.y));
  if (dy > 0) {
    if (colLeft && colLeft.walls.s && ny + r > colLeft.y + 1 && p.x - r < colLeft.x + 1) ny = Math.min(ny, colLeft.y + 1 - r);
    if (colRight && colRight.walls.s && ny + r > colRight.y + 1 && p.x + r > colRight.x) ny = Math.min(ny, colRight.y + 1 - r);
  }
  if (dy < 0) {
    if (colLeft && colLeft.walls.n && ny - r < colLeft.y && p.x - r < colLeft.x + 1) ny = Math.max(ny, colLeft.y + r);
    if (colRight && colRight.walls.n && ny - r < colRight.y && p.x + r > colRight.x) ny = Math.max(ny, colRight.y + r);
  }
  p.y = Math.max(r, Math.min(maze.rows - r, ny));
}

export function setPlayerPath(run, targetCell) {
  const level = run.level;
  const path = pathBetween(level.maze, level.player.cell, targetCell);
  if (path && path.length > 1) level.player.path = path.slice(1);
}

function followPath(level, dt) {
  const p = level.player;
  if (!p.path.length) return false;
  const target = p.path[0];
  const tx = target.x + 0.5;
  const ty = target.y + 0.5;
  const dx = tx - p.x;
  const dy = ty - p.y;
  const dist = Math.hypot(dx, dy);
  const step = RULES.playerSpeed * dt;
  if (dist <= step) {
    p.x = tx; p.y = ty;
    p.path.shift();
  } else {
    movePlayer(level, (dx / dist) * step, (dy / dist) * step);
  }
  if (Math.abs(dx) > 0.05) p.facing = dx > 0 ? 1 : -1;
  return true;
}

export function blastCrackedWall(run) {
  const level = run.level;
  const cell = level.player.cell;
  if (level.charges <= 0) { say(run, 'No ember charges left — find another way round.'); return 'none'; }
  for (const dir of DIRS) {
    if (!cell.walls[dir.wall]) continue;
    const next = level.maze.at(cell.x + dir.dx, cell.y + dir.dy);
    if (!next) continue;
    const key = wallKey(cell, next);
    if (!level.cracked.has(key)) continue;
    cell.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    level.cracked.delete(key);
    level.blasted.add(key);
    level.charges--;
    burst(level, (cell.x + next.x) / 2 + 0.5, (cell.y + next.y) / 2 + 0.5, '#ffb454', 26);
    say(run, 'The cracked wall bursts open — a shortcut!');
    return 'blasted';
  }
  say(run, 'No cracked wall within reach. Stand beside one and press E.');
  return 'none';
}

export function compassPulse(run) {
  const level = run.level;
  if (run.clock - level.compassAt < RULES.compassCooldown) {
    say(run, 'The compass needle is still spinning…');
    return false;
  }
  level.compassAt = run.clock;
  level.compassPingUntil = run.clock + 2.6;
  run.score = Math.max(0, run.score - RULES.compassCost);
  say(run, `Compass pulse (−${RULES.compassCost}): follow the gold thread.`);
  return true;
}

export function burst(level, x, y, colour, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.6 + Math.random() * 2.2;
    level.particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: 0.45 + Math.random() * 0.5, age: 0, colour,
      size: 0.03 + Math.random() * 0.05,
    });
  }
}

function collectPickups(run) {
  const level = run.level;
  const p = level.player;
  for (const pickup of level.pickups) {
    if (pickup.taken || pickup.cell !== p.cell) continue;
    if (Math.hypot(p.x - (pickup.cell.x + 0.5), p.y - (pickup.cell.y + 0.5)) > 0.55) continue;
    pickup.taken = true;
    const cx = pickup.cell.x + 0.5;
    const cy = pickup.cell.y + 0.5;
    if (pickup.kind === 'key') {
      level.keysHeld++;
      run.score += RULES.score.key;
      burst(level, cx, cy, '#ffd166', 22);
      const left = level.cfg.keys - level.keysHeld;
      say(run, left > 0
        ? `Ember key ${level.keysHeld} of ${level.cfg.keys} — ${left} still hidden in the dark.`
        : 'Every ember key is yours. The gate stands open!');
      if (left === 0) level.gateOpenAnnounced = true;
      return 'key';
    }
    if (pickup.kind === 'coin') {
      level.coinsHeld++;
      run.coinsBanked++;
      run.score += RULES.score.coin;
      burst(level, cx, cy, '#ffe9a8', 8);
      return 'coin';
    }
    if (pickup.kind === 'oil') {
      level.oil = 1;
      run.score += RULES.score.oil;
      burst(level, cx, cy, '#ffb454', 14);
      say(run, 'Lantern refilled — the light pushes the dark back.');
      return 'oil';
    }
    if (pickup.kind === 'heart') {
      level.hearts = Math.min(RULES.hearts, level.hearts + 1);
      run.score += RULES.score.heart;
      burst(level, cx, cy, '#ff8fa3', 14);
      say(run, 'A warm ember-heart. One wound mended.');
      return 'heart';
    }
    if (pickup.kind === 'charge') {
      level.charges++;
      run.score += RULES.score.charge;
      burst(level, cx, cy, '#ff9a3d', 14);
      say(run, 'Ember charge pocketed. Press E beside a cracked wall.');
      return 'charge';
    }
  }
  return null;
}

function updateWardens(run, dt) {
  const level = run.level;
  const p = level.player;
  for (const warden of level.wardens) {
    if (run.clock >= warden.repathAt) {
      warden.repathAt = run.clock + 0.55;
      const field = bfsField(level.maze, warden.cell);
      const toPlayer = field.dist.get(p.cell) ?? Infinity;
      warden.hunting = toPlayer <= RULES.wardenSight;
      let target = null;
      if (warden.hunting) {
        target = p.cell;
      } else {
        const near = level.maze.cells.filter((c) => {
          const d = field.dist.get(c) ?? Infinity;
          return d >= 3 && d <= 7;
        });
        target = near.length ? level.rng.pick(near) : null;
      }
      if (target) {
        const path = pathBetween(level.maze, warden.cell, target);
        warden.path = path ? path.slice(1) : [];
      }
    }
    if (warden.path.length) {
      const target = warden.path[0];
      const tx = target.x + 0.5;
      const ty = target.y + 0.5;
      const dx = tx - warden.x;
      const dy = ty - warden.y;
      const dist = Math.hypot(dx, dy);
      const step = warden.speed * (warden.hunting ? 1.12 : 0.72) * dt;
      if (dist <= step) {
        warden.x = tx; warden.y = ty;
        warden.path.shift();
      } else {
        warden.x += (dx / dist) * step;
        warden.y += (dy / dist) * step;
      }
      warden.cell = level.maze.at(Math.floor(warden.x), Math.floor(warden.y)) || warden.cell;
    }
    // A warden's touch snuffs a heart and throws you back down the corridor.
    if (Math.hypot(warden.x - p.x, warden.y - p.y) < 0.52 && run.clock >= level.hurtUntil) {
      level.hearts--;
      level.hurtUntil = run.clock + RULES.hurtInvulnerable;
      burst(level, p.x, p.y, '#b8c7ff', 20);
      const awayX = p.x - warden.x;
      const awayY = p.y - warden.y;
      const len = Math.hypot(awayX, awayY) || 1;
      movePlayer(level, (awayX / len) * 0.7, (awayY / len) * 0.7);
      p.path = [];
      say(run, level.hearts > 0
        ? `A warden's cold hand! ${level.hearts} heart${level.hearts === 1 ? '' : 's'} left.`
        : 'The lantern gutters out…');
      if (level.hearts <= 0) {
        run.mode = 'dead';
        return 'dead';
      }
      return 'hurt';
    }
  }
  return null;
}

// One simulation step. `input` is {x, y} in -1..1 from keys or touch.
// Returns an event name for sound: key, coin, oil, heart, charge, hurt, clear…
export function updateRun(run, input, dt) {
  const level = run.level;
  if (!level || run.mode !== 'playing') return null;
  level.time += dt;
  run.totalTime += dt;
  level.oil = Math.max(0, level.oil - dt / RULES.oilSeconds);

  const p = level.player;
  const before = p.cell;
  let moved = false;
  if (input.x !== 0 || input.y !== 0) {
    p.path = [];
    const len = Math.hypot(input.x, input.y) || 1;
    movePlayer(level, (input.x / len) * RULES.playerSpeed * dt, (input.y / len) * RULES.playerSpeed * dt);
    if (input.x !== 0) p.facing = input.x > 0 ? 1 : -1;
    moved = true;
  } else {
    moved = followPath(level, dt);
  }
  p.moving = moved;
  if (moved) p.walkPhase += dt * 9;

  p.cell = level.maze.at(Math.floor(p.x), Math.floor(p.y)) || p.cell;
  if (p.cell !== before) {
    level.steps++;
    run.totalSteps++;
    revealAround(level, p.cell, 1);
  }

  for (const particle of level.particles) {
    particle.age += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.92;
    particle.vy *= 0.92;
  }
  level.particles = level.particles.filter((particle) => particle.age < particle.life);

  const collected = collectPickups(run);
  const wardenEvent = updateWardens(run, dt);
  if (wardenEvent) return wardenEvent;

  if (p.cell === level.gate) {
    if (level.keysHeld >= level.cfg.keys) {
      const timeBonus = Math.max(0, Math.round(level.cfg.par - level.time)) * 5;
      level.clearBonus = RULES.score.clear + timeBonus;
      run.score += level.clearBonus;
      burst(level, level.gate.x + 0.5, level.gate.y + 0.5, level.cfg.palette.accent, 40);
      run.mode = run.depthIndex >= 4 && !level.cfg.endless ? 'victory' : 'cleared';
      return 'clear';
    }
    if (run.clock - (level.gateWarnedAt || -9) > 3) {
      level.gateWarnedAt = run.clock;
      say(run, `The gate is sealed — ${level.cfg.keys - level.keysHeld} ember key(s) still missing.`);
    }
  }
  return collected;
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}
