// Emberdeep — boot, the frame loop, and wiring input to the run.
// The game is five procedurally carved depths: find the ember keys,
// open the sealed gate, and do not let the wardens snuff your lantern.

import { VIEW } from './config.js';
import { createRun, startDepth, updateRun, blastCrackedWall, compassPulse } from './world.js';
import { drawGame, cellAtPoint, panelButtonAt, OVERLAY_BUTTON } from './render.js';
import { createInput } from './input.js';
import { ensureAudio, setMuted, isMuted, startDrone, playEvent } from './audio.js';
import { applyShotPreset } from './shots.js';
import { seedFromText } from './random.js';
import { setPlayerPath } from './world.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = params.has('seed')
  ? seedFromText(params.get('seed'))
  : (Date.now() % 2147483647);
const run = createRun(seed);
startDepth(run, 0);

const shot = params.get('shot');
const frozen = shot ? applyShotPreset(run, shot) : false;
if (frozen) document.body.classList.add('shot');

function announce(text) {
  if (status) status.textContent = text;
}

function beginRun() {
  ensureAudio();
  startDrone();
  run.score = 0;
  run.totalTime = 0;
  run.totalSteps = 0;
  run.coinsBanked = 0;
  startDepth(run, 0);
  run.mode = 'playing';
  run.message = 'Find the ember keys. The gate is sealed until you hold them all.';
  run.messageUntil = run.clock + 4;
  announce('Emberdeep started. Depth 1, The Sunken Steps.');
}

function nextDepth() {
  ensureAudio();
  startDrone();
  startDepth(run, run.depthIndex + 1);
  run.mode = 'playing';
  run.message = `${run.level.cfg.name} — ${run.level.cfg.keys} ember keys hide here.`;
  run.messageUntil = run.clock + 4;
  announce(`Depth ${run.depthIndex + 1}: ${run.level.cfg.name}.`);
}

function confirm() {
  if (run.mode === 'title') beginRun();
  else if (run.mode === 'cleared' || run.mode === 'victory') nextDepth();
  else if (run.mode === 'dead') beginRun();
  else if (run.mode === 'paused') run.mode = 'playing';
}

function togglePause() {
  if (run.mode === 'playing') run.mode = 'paused';
  else if (run.mode === 'paused') run.mode = 'playing';
}

function doBlast() {
  if (run.mode !== 'playing') return;
  ensureAudio();
  if (blastCrackedWall(run) === 'blasted') playEvent('blast');
}

function doCompass() {
  if (run.mode !== 'playing') return;
  ensureAudio();
  if (compassPulse(run)) playEvent('compass');
}

const input = createInput(canvas, {
  onAnyKey() {
    ensureAudio();
    if (run.mode === 'title') beginRun();
  },
  onBlast: doBlast,
  onCompass: doCompass,
  onPause: togglePause,
  onMute() {
    ensureAudio();
    const muted = setMuted(!isMuted());
    run.message = muted ? 'Sound off.' : 'Sound on.';
    run.messageUntil = run.clock + 1.6;
  },
  onRestart() {
    if (run.mode === 'dead' || run.mode === 'victory' || run.mode === 'playing' || run.mode === 'paused') beginRun();
  },
  onConfirm: confirm,
  onPointerDown() {
    ensureAudio();
  },
  onTap(point) {
    ensureAudio();
    startDrone();
    if (run.mode !== 'playing') {
      const b = OVERLAY_BUTTON;
      if (point.x >= b.x && point.x <= b.x + b.width && point.y >= b.y && point.y <= b.y + b.height) {
        confirm();
      } else if (run.mode === 'paused') {
        run.mode = 'playing';
      }
      return;
    }
    const button = panelButtonAt(point);
    if (button === 'compass') return doCompass();
    if (button === 'blast') return doBlast();
    if (button === 'pause') return togglePause();
    if (button === 'sound') {
      const muted = setMuted(!isMuted());
      run.message = muted ? 'Sound off.' : 'Sound on.';
      run.messageUntil = run.clock + 1.6;
      return;
    }
    const cell = cellAtPoint(run.level, point);
    if (cell) {
      // Click-to-walk: path through the corridors to the tapped cell.
      setPlayerPath(run, cell);
    }
  },
});

let last = performance.now();
let stepAccumulator = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!frozen) {
    run.clock += dt;
    const event = updateRun(run, input, dt);
    if (event) {
      playEvent(event);
      if (event === 'clear') announce('Depth cleared.');
      if (event === 'dead') announce('The light goes out. Press R to retry.');
    }
    if (run.mode === 'playing' && run.level.player.moving) {
      stepAccumulator += dt;
      if (stepAccumulator > 0.34) {
        stepAccumulator = 0;
        playEvent('step');
      }
    }
  }
  drawGame(ctx, run);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for play-testing in the console; harmless in production.
window.emberdeep = { run, beginRun, nextDepth };
