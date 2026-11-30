// 28 x 31 tile maze.  # wall   . crumb   o tomato (power)   - house door   space = empty
export const MAZE = [
  '############################',
  '#............##............#',
  '#.####.#####.##.#####.####.#',
  '#o####.#####.##.#####.####o#',
  '#.####.#####.##.#####.####.#',
  '#..........................#',
  '#.####.##.########.##.####.#',
  '#.####.##.########.##.####.#',
  '#......##....##....##......#',
  '######.##### ## #####.######',
  '     #.##### ## #####.#     ',
  '     #.##          ##.#     ',
  '     #.## ###--### ##.#     ',
  '######.## #      # ##.######',
  '      .   #      #   .      ',
  '######.## #      # ##.######',
  '     #.## ######## ##.#     ',
  '     #.##          ##.#     ',
  '     #.## ######## ##.#     ',
  '######.## ######## ##.######',
  '#............##............#',
  '#.####.#####.##.#####.####.#',
  '#.####.#####.##.#####.####.#',
  '#o..##.......  .......##..o#',
  '###.##.##.########.##.##.###',
  '###.##.##.########.##.##.###',
  '#......##....##....##......#',
  '#.##########.##.##########.#',
  '#.##########.##.##########.#',
  '#..........................#',
  '############################',
];

export const COLS = 28;
export const ROWS = 31;
export const TILE = 8;
export const TUNNEL_ROW = 14;

MAZE.forEach((row, i) => {
  if (row.length !== COLS) throw new Error(`Maze row ${i} has length ${row.length}`);
});

export function baseTile(c, r) {
  if (r < 0 || r >= ROWS) return '#';
  if (c < 0 || c >= COLS) return r === TUNNEL_ROW ? ' ' : '#';
  return MAZE[r][c];
}

// Pre-render the maze walls as rounded "neon tube" outlines at native resolution.
export function renderMaze(wallColor, doorColor) {
  const W = COLS * TILE;
  const H = ROWS * TILE;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  const isWallPx = (x, y) => {
    const c = Math.floor(x / TILE);
    const r = Math.floor(y / TILE);
    if (y < 0 || y >= H) return true;
    if (x < 0 || x >= W) return r !== TUNNEL_ROW;
    return MAZE[r][c] === '#';
  };
  const img = ctx.createImageData(W, H);
  const [wr, wg, wb] = hexToRgb(wallColor);
  const R = 5;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!isWallPx(x, y)) continue;
      let best = 99;
      for (let dy = -R; dy <= R; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          if (!isWallPx(x + dx, y + dy)) {
            const d = Math.hypot(dx, dy);
            if (d < best) best = d;
          }
        }
      }
      if (best >= 2.9 && best < 4.1) {
        const i = (y * W + x) * 4;
        img.data[i] = wr;
        img.data[i + 1] = wg;
        img.data[i + 2] = wb;
        img.data[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  // house door
  ctx.fillStyle = doorColor;
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if (MAZE[r][c] === '-') ctx.fillRect(c * TILE, r * TILE + 3, TILE, 2);
  return cv;
}

function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
