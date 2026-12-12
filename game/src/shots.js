// Deterministic screenshot presets (?shot=start|play|deep|win&seed=N).
// Each preset walks the explorer along the true solution path first, so the
// explored map, the keys in hand and the clock all tell a real story.

import { startDepth, revealAround } from './world.js';
import { pathBetween } from './maze.js';

function walkSolution(run, fraction) {
  const level = run.level;
  const path = pathBetween(level.maze, level.start, level.gate) || [level.start];
  const upto = Math.max(1, Math.floor(path.length * fraction));
  for (let i = 0; i <= upto && i < path.length; i++) {
    revealAround(level, path[i], 1);
  }
  const cell = path[Math.min(upto, path.length - 1)];
  level.player.cell = cell;
  level.player.x = cell.x + 0.5;
  level.player.y = cell.y + 0.5;
  level.player.moving = true;
  level.player.walkPhase = 2.4;
  level.steps = upto + Math.floor(upto * 0.35);
  return path;
}

function collectSome(run, kinds) {
  const level = run.level;
  let coins = 0;
  for (const pickup of level.pickups) {
    if (!kinds.includes(pickup.kind) || pickup.taken) continue;
    if (pickup.kind === 'coin' && ++coins > 6) continue;
    if (pickup.kind === 'key' && level.keysHeld >= level.cfg.keys - 1) continue;
    pickup.taken = true;
    revealAround(level, pickup.cell, 1);
    if (pickup.kind === 'key') level.keysHeld++;
    if (pickup.kind === 'coin') { level.coinsHeld++; run.coinsBanked++; }
  }
}

export function applyShotPreset(run, shot) {
  if (shot === 'start') {
    startDepth(run, 0);
    walkSolution(run, 0.18);
    run.level.steps = 0;
    run.level.time = 0;
    run.mode = 'title';
    run.clock = 4.2;
    return true;
  }
  if (shot === 'play') {
    startDepth(run, 1);
    walkSolution(run, 0.46);
    collectSome(run, ['key', 'coin']);
    const level = run.level;
    level.time = 107;
    level.oil = 0.72;
    level.charges = 2;
    run.score = 845;
    run.totalTime = 214;
    run.mode = 'playing';
    run.clock = 30;
    level.compassAt = 29.4;
    level.compassPingUntil = 32.6;
    run.message = 'Compass pulse (−25): follow the gold thread.';
    run.messageUntil = 33;
    // Bring a warden into the lantern light, hunting.
    const warden = level.wardens[0];
    if (warden) {
      const near = pathBetween(level.maze, level.player.cell, level.gate) || [];
      const den = near[Math.min(near.length - 1, 4)] || level.player.cell;
      warden.cell = den;
      warden.x = den.x + 0.5;
      warden.y = den.y + 0.5;
      warden.hunting = true;
      revealAround(level, den, 1);
    }
    return true;
  }
  if (shot === 'deep') {
    startDepth(run, 3);
    walkSolution(run, 0.62);
    collectSome(run, ['key', 'coin']);
    const level = run.level;
    level.time = 168;
    level.oil = 0.34;
    level.hearts = 2;
    level.charges = 3;
    run.score = 2130;
    run.totalTime = 612;
    run.mode = 'playing';
    run.clock = 44;
    run.message = 'Ember key 2 of 3 — 1 still hidden in the dark.';
    run.messageUntil = 47;
    for (const warden of level.wardens.slice(0, 2)) {
      warden.hunting = true;
      revealAround(level, warden.cell, 1);
    }
    return true;
  }
  if (shot === 'win') {
    startDepth(run, 2);
    const path = walkSolution(run, 1);
    collectSome(run, ['coin']);
    const level = run.level;
    level.keysHeld = level.cfg.keys;
    for (const pickup of level.pickups) if (pickup.kind === 'key') pickup.taken = true;
    level.player.cell = level.gate;
    level.player.x = level.gate.x + 0.5;
    level.player.y = level.gate.y + 0.5;
    level.time = 118;
    level.steps = path.length + 21;
    level.clearBonus = 500 + Math.max(0, level.cfg.par - 118) * 5;
    run.score = 1745;
    run.totalTime = 402;
    run.mode = 'cleared';
    run.clock = 58;
    return true;
  }
  return false;
}
