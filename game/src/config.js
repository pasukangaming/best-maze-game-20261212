// Emberdeep — the five depths, their palettes, and the shape of a run.
// A depth is one procedurally carved maze: find every ember key, then reach
// the sealed gate before the wardens and the dark wear you down.

export const VIEW = { width: 1280, height: 800 };
export const MAZE_BOX = { x: 28, y: 92, width: 852, height: 636 };
export const PANEL = { x: 904, y: 92, width: 348, height: 636 };

export const DEPTHS = [
  {
    name: 'The Sunken Steps',
    cols: 17, rows: 13, keys: 2, wardens: 1, coins: 14, cracked: 3, par: 95,
    palette: {
      floorA: '#2b3040', floorB: '#252a38', wall: '#4a5878', wallTop: '#6d80a8',
      wallEdge: '#171c28', accent: '#ffb454', glow: '#ffd28a', fog: '#0a0d16',
    },
  },
  {
    name: 'Mossdark Halls',
    cols: 19, rows: 15, keys: 2, wardens: 2, coins: 16, cracked: 4, par: 120,
    palette: {
      floorA: '#26332b', floorB: '#202b24', wall: '#3f5c48', wallTop: '#5f8568',
      wallEdge: '#121a14', accent: '#ffd166', glow: '#ffe3a3', fog: '#081009',
    },
  },
  {
    name: 'The Ember Vaults',
    cols: 21, rows: 15, keys: 3, wardens: 2, coins: 18, cracked: 5, par: 145,
    palette: {
      floorA: '#38291f', floorB: '#302219', wall: '#6b4630', wallTop: '#96684a',
      wallEdge: '#1d120b', accent: '#ff9a3d', glow: '#ffc98a', fog: '#120a06',
    },
  },
  {
    name: 'The Flooded Galleries',
    cols: 23, rows: 17, keys: 3, wardens: 3, coins: 20, cracked: 6, par: 175,
    palette: {
      floorA: '#1f3038', floorB: '#1a2931', wall: '#35606e', wallTop: '#528a99',
      wallEdge: '#0d1a20', accent: '#7fe3d0', glow: '#c8fff2', fog: '#060f13',
    },
  },
  {
    name: 'Heart of Emberdeep',
    cols: 25, rows: 19, keys: 4, wardens: 4, coins: 24, cracked: 7, par: 215,
    palette: {
      floorA: '#332636', floorB: '#2b202e', wall: '#5c4066', wallTop: '#82619a',
      wallEdge: '#180f1c', accent: '#ff7a59', glow: '#ffb59a', fog: '#0e0712',
    },
  },
];

// Depths past the fifth keep growing: the endless descent.
export function depthConfig(index) {
  if (index < DEPTHS.length) return { ...DEPTHS[index], endless: false };
  const base = DEPTHS[DEPTHS.length - 1];
  const extra = index - DEPTHS.length + 1;
  return {
    ...base,
    name: `Emberdeep — Descent ${extra}`,
    cols: Math.min(33, base.cols + extra * 2),
    rows: Math.min(25, base.rows + extra),
    keys: Math.min(6, base.keys + Math.floor(extra / 2)),
    wardens: Math.min(7, base.wardens + Math.floor(extra / 2)),
    coins: base.coins + extra * 2,
    cracked: base.cracked + extra,
    par: base.par + extra * 30,
    endless: true,
  };
}

export const RULES = {
  playerSpeed: 4.6,        // cells per second
  playerRadius: 0.31,      // in cells
  wardenSpeed: 2.55,
  wardenSight: 7,          // BFS cells; closer than this and it hunts
  hearts: 3,
  lanternFull: 4.3,        // light radius in cells, fresh oil
  lanternLow: 2.15,        // light radius when the oil is spent
  oilSeconds: 170,         // a full lantern burns down over this long
  compassCooldown: 8,
  compassCost: 25,
  hurtInvulnerable: 1.6,
  score: { coin: 25, key: 150, oil: 40, heart: 60, charge: 40, clear: 500 },
};
