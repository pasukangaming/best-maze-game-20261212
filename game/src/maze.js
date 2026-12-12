// Maze carving and pathfinding. A maze is a grid of cells; each cell knows
// its four walls. Carving uses an iterative recursive-backtracker, then a
// "braid" pass knocks through a share of dead-end walls so the maze has
// loops to escape through — a warden chase is only fair with a second way out.

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function carveMaze(cols, rows, rng) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);

  // Recursive backtracker, iterative so big depths cannot blow the stack.
  const stack = [at(0, rows - 1)];
  stack[0].seen = true;
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = DIRS
      .map((dir) => ({ dir, next: at(cell.x + dir.dx, cell.y + dir.dy) }))
      .filter(({ next }) => next && !next.seen);
    if (!options.length) { stack.pop(); continue; }
    const { dir, next } = rng.pick(options);
    cell.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.seen = true;
    stack.push(next);
  }

  // Braid: open roughly half the dead ends into loops.
  for (const cell of cells) {
    const open = DIRS.filter((dir) => !cell.walls[dir.wall]);
    if (open.length !== 1 || !rng.chance(0.55)) continue;
    const closed = DIRS
      .map((dir) => ({ dir, next: at(cell.x + dir.dx, cell.y + dir.dy) }))
      .filter(({ dir, next }) => next && cell.walls[dir.wall]);
    if (!closed.length) continue;
    const { dir, next } = rng.pick(closed);
    cell.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
  }

  return { cols, rows, cells, at };
}

export function openNeighbours(maze, cell) {
  const out = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    const next = maze.at(cell.x + dir.dx, cell.y + dir.dy);
    if (next) out.push(next);
  }
  return out;
}

// Breadth-first distances (and optionally parents) from one cell.
export function bfsField(maze, start) {
  const dist = new Map([[start, 0]]);
  const parent = new Map();
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    for (const next of openNeighbours(maze, cell)) {
      if (dist.has(next)) continue;
      dist.set(next, dist.get(cell) + 1);
      parent.set(next, cell);
      queue.push(next);
    }
  }
  return { dist, parent };
}

export function pathBetween(maze, from, to) {
  if (from === to) return [from];
  const { dist, parent } = bfsField(maze, from);
  if (!dist.has(to)) return null;
  const path = [to];
  let cursor = to;
  while (cursor !== from) {
    cursor = parent.get(cursor);
    path.push(cursor);
  }
  return path.reverse();
}

export function farthestCell(maze, from, candidates = maze.cells) {
  const { dist } = bfsField(maze, from);
  let best = from;
  let bestDist = -1;
  for (const cell of candidates) {
    const d = dist.get(cell) ?? -1;
    if (d > bestDist) { bestDist = d; best = cell; }
  }
  return { cell: best, distance: bestDist };
}

export function deadEnds(maze) {
  return maze.cells.filter(
    (cell) => DIRS.filter((dir) => !cell.walls[dir.wall]).length === 1,
  );
}

// Interior walls that could be marked cracked (blastable shortcuts).
export function interiorWalls(maze) {
  const walls = [];
  for (const cell of maze.cells) {
    if (cell.walls.e && cell.x + 1 < maze.cols) {
      walls.push({ a: cell, b: maze.at(cell.x + 1, cell.y), wall: 'e', opposite: 'w' });
    }
    if (cell.walls.s && cell.y + 1 < maze.rows) {
      walls.push({ a: cell, b: maze.at(cell.x, cell.y + 1), wall: 's', opposite: 'n' });
    }
  }
  return walls;
}

export function wallKey(a, b) {
  const first = `${a.x},${a.y}`;
  const second = `${b.x},${b.y}`;
  return first < second ? `${first}|${second}` : `${second}|${first}`;
}
