// Maze generation and route-finding.
// The maze is carved on a cell lattice, then expanded to a tile grid
// (2*cells+1 square) so movement, collision, and rendering share one map.
// Keys and relics are placed in measured dead ends, far from the start,
// so finding the way out means choosing which wrong turns to pay for.

export const DIRS = [
  { dx: 0, dy: -1, name: "north" },
  { dx: 1, dy: 0, name: "east" },
  { dx: 0, dy: 1, name: "south" },
  { dx: -1, dy: 0, name: "west" },
];

export function carveMaze(cellsX, cellsY, rng, braid) {
  const visited = new Uint8Array(cellsX * cellsY);
  const open = new Set(); // "x,y>nx,ny" passages between cells
  const key = (x, y) => y * cellsX + x;
  const passage = (x, y, nx, ny) => `${x},${y}>${nx},${ny}`;
  const stack = [[0, cellsY - 1]];
  visited[key(0, cellsY - 1)] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = DIRS
      .map((d) => [x + d.dx, y + d.dy])
      .filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < cellsX && ny < cellsY && !visited[key(nx, ny)]);
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny] = rng.pick(options);
    open.add(passage(x, y, nx, ny));
    open.add(passage(nx, ny, x, y));
    visited[key(nx, ny)] = 1;
    stack.push([nx, ny]);
  }
  // Braiding: knock through some dead-end walls so the maze has loops.
  // A loop means a wisp can cut you off — and you can circle back.
  const degree = (x, y) => DIRS.filter((d) => open.has(passage(x, y, x + d.dx, y + d.dy))).length;
  for (let y = 0; y < cellsY; y++) {
    for (let x = 0; x < cellsX; x++) {
      if (degree(x, y) !== 1 || !rng.chance(braid)) continue;
      const closed = DIRS
        .map((d) => [x + d.dx, y + d.dy])
        .filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < cellsX && ny < cellsY && !open.has(passage(x, y, nx, ny)));
      if (!closed.length) continue;
      const [nx, ny] = rng.pick(closed);
      open.add(passage(x, y, nx, ny));
      open.add(passage(nx, ny, x, y));
    }
  }
  return { cellsX, cellsY, open, degree };
}

export function expandToTiles(maze) {
  const tilesX = maze.cellsX * 2 + 1;
  const tilesY = maze.cellsY * 2 + 1;
  const solid = new Uint8Array(tilesX * tilesY).fill(1);
  const at = (x, y) => y * tilesX + x;
  for (let y = 0; y < maze.cellsY; y++) {
    for (let x = 0; x < maze.cellsX; x++) {
      solid[at(x * 2 + 1, y * 2 + 1)] = 0;
      for (const d of DIRS) {
        if (maze.open.has(`${x},${y}>${x + d.dx},${y + d.dy}`)) {
          solid[at(x * 2 + 1 + d.dx, y * 2 + 1 + d.dy)] = 0;
        }
      }
    }
  }
  return { tilesX, tilesY, solid };
}

// Breadth-first distances over floor tiles from one tile. Used for key
// placement, click-to-walk routes, wisp hunting, and the par route.
export function tileDistances(grid, fromX, fromY) {
  const { tilesX, tilesY, solid } = grid;
  const dist = new Int32Array(tilesX * tilesY).fill(-1);
  const queue = [[fromX, fromY]];
  dist[fromY * tilesX + fromX] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const d of DIRS) {
      const nx = x + d.dx, ny = y + d.dy;
      if (nx < 0 || ny < 0 || nx >= tilesX || ny >= tilesY) continue;
      const i = ny * tilesX + nx;
      if (solid[i] || dist[i] >= 0) continue;
      dist[i] = dist[y * tilesX + x] + 1;
      queue.push([nx, ny]);
    }
  }
  return dist;
}

export function routeBetween(grid, fromX, fromY, toX, toY) {
  const dist = tileDistances(grid, toX, toY);
  if (dist[fromY * grid.tilesX + fromX] < 0) return [];
  const route = [[fromX, fromY]];
  let [x, y] = [fromX, fromY];
  while (x !== toX || y !== toY) {
    const here = dist[y * grid.tilesX + x];
    const step = DIRS
      .map((d) => [x + d.dx, y + d.dy])
      .find(([nx, ny]) => nx >= 0 && ny >= 0 && nx < grid.tilesX && ny < grid.tilesY
        && dist[ny * grid.tilesX + nx] === here - 1);
    if (!step) break;
    [x, y] = step;
    route.push([x, y]);
  }
  return route;
}

// Choose treasure cells: dead ends first (the classic maze bargain —
// the good stuff hides where the corridor ends), spread far apart.
export function chooseTreasureCells(maze, grid, startCell, count, rng, taken) {
  const startTile = [startCell[0] * 2 + 1, startCell[1] * 2 + 1];
  const dist = tileDistances(grid, startTile[0], startTile[1]);
  const candidates = [];
  for (let y = 0; y < maze.cellsY; y++) {
    for (let x = 0; x < maze.cellsX; x++) {
      if (taken.has(`${x},${y}`)) continue;
      const d = dist[(y * 2 + 1) * grid.tilesX + (x * 2 + 1)];
      if (d < 8) continue;
      candidates.push({ x, y, d, dead: maze.degree(x, y) === 1 });
    }
  }
  candidates.sort((a, b) => (b.dead - a.dead) || (b.d - a.d));
  const chosen = [];
  for (const c of candidates) {
    if (chosen.length >= count) break;
    const spread = chosen.every((o) => Math.abs(o.x - c.x) + Math.abs(o.y - c.y) >= 4);
    if (spread || chosen.length + (candidates.length - candidates.indexOf(c)) <= count) {
      chosen.push(c);
      taken.add(`${c.x},${c.y}`);
    }
  }
  // Top up from anywhere if the spread rule starved the list.
  for (const c of rng.shuffle(candidates)) {
    if (chosen.length >= count) break;
    if (!taken.has(`${c.x},${c.y}`)) { chosen.push(c); taken.add(`${c.x},${c.y}`); }
  }
  return chosen;
}

export function farthestCell(maze, grid, startCell) {
  const dist = tileDistances(grid, startCell[0] * 2 + 1, startCell[1] * 2 + 1);
  let best = startCell, bestD = -1;
  for (let y = 0; y < maze.cellsY; y++) {
    for (let x = 0; x < maze.cellsX; x++) {
      const d = dist[(y * 2 + 1) * grid.tilesX + (x * 2 + 1)];
      if (d > bestD) { bestD = d; best = [x, y]; }
    }
  }
  return { cell: best, tiles: bestD };
}
