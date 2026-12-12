// Every sound is synthesised with WebAudio — no audio files, nothing to load.
// A soft cave drone under the run, and short chimes that tell you what you
// just picked up without looking away from the maze.

let context = null;
let master = null;
let muted = false;
let droneNodes = null;

export function ensureAudio() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return context;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  context = new AudioCtor();
  master = context.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(context.destination);
  return context;
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() { return muted; }

function tone({ freq, end, at = 0, length = 0.18, type = 'sine', gain = 0.16 }) {
  if (!ensureAudio()) return;
  const start = context.currentTime + at;
  const osc = context.createOscillator();
  const amp = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(30, end), start + length);
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(amp).connect(master);
  osc.start(start);
  osc.stop(start + length + 0.05);
}

function noiseBurst({ at = 0, length = 0.35, gain = 0.22, cutoff = 900 }) {
  if (!ensureAudio()) return;
  const start = context.currentTime + at;
  const frames = Math.floor(context.sampleRate * length);
  const buffer = context.createBuffer(1, frames, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoff, start);
  filter.frequency.exponentialRampToValueAtTime(90, start + length);
  const amp = context.createGain();
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  source.connect(filter).connect(amp).connect(master);
  source.start(start);
}

export function startDrone() {
  if (!ensureAudio() || droneNodes) return;
  const gain = context.createGain();
  gain.gain.value = 0.0;
  gain.gain.linearRampToValueAtTime(0.045, context.currentTime + 2.5);
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320;
  const low = context.createOscillator();
  low.type = 'sine';
  low.frequency.value = 55;
  const fifth = context.createOscillator();
  fifth.type = 'triangle';
  fifth.frequency.value = 82.4;
  const lfo = context.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = context.createGain();
  lfoGain.gain.value = 90;
  lfo.connect(lfoGain).connect(filter.frequency);
  low.connect(filter);
  fifth.connect(filter);
  filter.connect(gain).connect(master);
  low.start(); fifth.start(); lfo.start();
  droneNodes = { gain, low, fifth, lfo };
}

export function playEvent(event) {
  switch (event) {
    case 'coin':
      tone({ freq: 1320, length: 0.09, type: 'triangle', gain: 0.1 });
      tone({ freq: 1760, at: 0.05, length: 0.12, type: 'triangle', gain: 0.09 });
      break;
    case 'key':
      [880, 1174.7, 1568].forEach((freq, i) =>
        tone({ freq, at: i * 0.09, length: 0.32, type: 'sine', gain: 0.15 }));
      break;
    case 'oil':
      tone({ freq: 520, end: 780, length: 0.28, type: 'sine', gain: 0.12 });
      break;
    case 'heart':
      tone({ freq: 659.3, length: 0.2, type: 'sine', gain: 0.13 });
      tone({ freq: 987.8, at: 0.11, length: 0.3, type: 'sine', gain: 0.13 });
      break;
    case 'charge':
      tone({ freq: 392, length: 0.12, type: 'square', gain: 0.05 });
      tone({ freq: 587.3, at: 0.08, length: 0.18, type: 'square', gain: 0.05 });
      break;
    case 'blast':
      noiseBurst({ length: 0.5, gain: 0.3, cutoff: 1400 });
      tone({ freq: 110, end: 42, length: 0.5, type: 'sine', gain: 0.24 });
      break;
    case 'compass':
      tone({ freq: 2093, length: 0.5, type: 'sine', gain: 0.07 });
      tone({ freq: 1046.5, at: 0.06, length: 0.5, type: 'sine', gain: 0.06 });
      break;
    case 'hurt':
      tone({ freq: 220, end: 98, length: 0.34, type: 'sawtooth', gain: 0.11 });
      noiseBurst({ length: 0.2, gain: 0.1, cutoff: 700 });
      break;
    case 'clear':
      [523.3, 659.3, 784, 1046.5, 1318.5].forEach((freq, i) =>
        tone({ freq, at: i * 0.12, length: 0.55, type: 'triangle', gain: 0.14 }));
      break;
    case 'dead':
      [392, 329.6, 261.6, 196].forEach((freq, i) =>
        tone({ freq, at: i * 0.22, length: 0.6, type: 'sine', gain: 0.13 }));
      break;
    case 'step':
      noiseBurst({ length: 0.05, gain: 0.025, cutoff: 500 });
      break;
    default:
      break;
  }
}
