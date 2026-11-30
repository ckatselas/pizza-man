// 8-bit pixel sprites, defined as character grids and rendered to cached canvases.

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function gridSprite(rows, palette, flip = false) {
  const h = rows.length;
  const w = rows[0].length;
  const cv = makeCanvas(w, h);
  const ctx = cv.getContext('2d');
  rows.forEach((row, y) => {
    if (row.length !== w) throw new Error(`Sprite row ${y} length ${row.length} != ${w}: ${row}`);
    for (let x = 0; x < w; x++) {
      const col = palette[row[x]];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(flip ? w - 1 - x : x, y, 1, 1);
    }
  });
  return cv;
}

/* ---------------- Pizza-Man ---------------- */

const PIZZA = {
  crustDark: '#9a4f12',
  crust: '#e08a2c',
  cheese: '#ffd23c',
  cheeseShade: '#f0a81c',
  pep: '#d42a1e',
  pepDark: '#8e140e',
};
// pepperoni positions in the pizza's local frame (facing right = +x)
const PEPS = [
  [-2.2, -2.6],
  [-3.0, 2.0],
  [1.2, 3.3],
  [1.0, -3.6],
];

// Draws a 13x13 pizza facing angle `face` with a wedge (the "missing slice") of half-angle `mouth`.
export function pizzaSprite(face, mouth) {
  const S = 13;
  const cv = makeCanvas(S, S);
  const ctx = cv.getContext('2d');
  const cos = Math.cos(-face);
  const sin = Math.sin(-face);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = x - 6;
      const dy = y - 6;
      const r = Math.hypot(dx, dy);
      if (r > 6.6) continue;
      // rotate into local frame
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      const a = Math.atan2(ly, lx);
      if (mouth > 0 && Math.abs(a) < mouth && r > 0.6) continue;
      let col;
      if (r > 5.9) col = PIZZA.crustDark;
      else if (r > 4.7) col = PIZZA.crust;
      else {
        col = PIZZA.cheese;
        if ((x + y) % 5 === 0 && r > 2) col = PIZZA.cheeseShade;
        for (const [px, py] of PEPS) {
          const d = Math.hypot(lx - px, ly - py);
          if (d < 1.0) col = PIZZA.pep;
          else if (d < 1.6) col = col === PIZZA.pep ? col : PIZZA.pepDark;
        }
      }
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return cv;
}

export const DIR_ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
export const MOUTH_FRAMES = [0.13 * Math.PI, 0.22 * Math.PI, 0.3 * Math.PI, 0.22 * Math.PI];

export function buildPizzaFrames() {
  const frames = {};
  for (const [dir, ang] of Object.entries(DIR_ANGLE)) {
    frames[dir] = MOUTH_FRAMES.map((m) => pizzaSprite(ang, m));
  }
  const death = [];
  for (let i = 0; i <= 11; i++) {
    const m = 0.3 * Math.PI + (i / 11) * 0.7 * Math.PI;
    death.push(pizzaSprite(-Math.PI / 2, Math.min(m, Math.PI - 0.0001)));
  }
  return { frames, death };
}

/* ---------------- Life icon: a pizza slice ---------------- */

export const SLICE = gridSpriteDef(
  [
    '.DDDDDDDDDDD.',
    'DCCCCCCCCCCCD',
    'DCCCCCCCCCCCD',
    '.DYYYYYYYYYD.',
    '.DYRRYYYYOYD.',
    '..DRRYYYYYD..',
    '..DYYYYRRYD..',
    '...DYYYRRD...',
    '...DYOYYYD...',
    '....DYYYD....',
    '.....DYD.....',
    '......D......',
  ],
  { D: '#9a4f12', C: '#e08a2c', Y: '#ffd23c', O: '#f0a81c', R: '#d42a1e' }
);

/* ---------------- Tomato power pellet ---------------- */

export const TOMATO = gridSpriteDef(
  ['...GG...', '.RGGGR..', 'RRRGRRRR', 'RHRRRRRR', 'RHRRRRRR', 'RRRRRRRR', '.RRRRRR.', '..RRRR..'],
  { G: '#3cb43c', R: '#e8321e', H: '#ff9a7a' }
);

/* ---------------- Bonus items ---------------- */

const CHEESE = gridSpriteDef(
  [
    '............',
    '......KKK...',
    '....KKYYYK..',
    '..KKYYYYYYK.',
    'KKYYYYYYYYYK',
    'KYYOYYYYOYYK',
    'KYOOYYYYYYYK',
    'KYYYYYOYYYYK',
    'KYYYYYYYYOYK',
    'KKKKKKKKKKKK',
  ],
  { K: '#8a6a10', Y: '#ffd84a', O: '#d89a18' }
);
const CHILI = gridSpriteDef(
  [
    '..........G.',
    '.........GG.',
    '........GGG.',
    '.......RRG..',
    '......RRRR..',
    '.....RHRRR..',
    '....RHRRR...',
    '...RRRRR....',
    '..RRRRR.....',
    '.RRRR.......',
    'RRR.........',
    'R...........',
  ],
  { R: '#e02a1a', H: '#ff8a6a', G: '#3cb43c' }
);
const GARLIC = gridSpriteDef(
  [
    '.....KK.....',
    '.....WK.....',
    '....KWWK....',
    '...KWWWWK...',
    '..KWWSWWWK..',
    '.KWWSWWSWWK.',
    'KWWSWWWSWWWK',
    'KWWSWWWSWWWK',
    'KWPSWWWSWPWK',
    '.KWSWWWSWWK.',
    '..KKKKKKKK..',
    '..K.K..K.K..',
  ],
  { K: '#7a7060', W: '#f6f2e8', S: '#c8c0b0', P: '#c08ad0' }
);
const SODA = gridSpriteDef(
  [
    '.......SS...',
    '......S.....',
    '.....S......',
    '..KKKSKKKK..',
    '..KWWWWWWK..',
    '..KRRRRRRK..',
    '...KRWWRK...',
    '...KRWWRK...',
    '...KRRRRK...',
    '...KRRRRK...',
    '...KWWWWK...',
    '...KKKKKK...',
  ],
  { K: '#5a1010', W: '#ffffff', R: '#e0302a', S: '#ffffff' }
);
export const BONUSES = [
  { def: CHEESE, points: 100 },
  { def: CHILI, points: 300 },
  { def: GARLIC, points: 500 },
  { def: SODA, points: 700 },
  { def: CHEESE, points: 1000 },
  { def: CHILI, points: 2000 },
  { def: GARLIC, points: 3000 },
  { def: SODA, points: 5000 },
];

function gridSpriteDef(rows, palette) {
  return { rows, palette };
}

/* ---------------- The toppings (enemies) ---------------- */

export const TOPPINGS = [
  {
    name: 'PEPPERONI',
    nick: '"SPICY"',
    color: '#ff4a3a',
    rows: [
      '....KKKKKK....',
      '..KKRRRRRRKK..',
      '.KRHHRRRRDDRK.',
      '.KRHRRRRRDDRK.',
      'KRRRRRRRRRRRRK',
      'KRRRRRRRRRRRRK',
      'KRRRRRRRRRRRRK',
      'KRDDRRRRRRRRRK',
      '.KDDRRRRRRDDK.',
      '.KRRRRDDRRDDK.',
      '..KKRRDDRRKK..',
      '....KKKKKK....',
    ],
    palette: { K: '#5a0808', R: '#d8282a', D: '#9a1418', H: '#ff7a6a' },
    eyes: [[2, 4], [8, 4]],
    legs: '#5a0808',
  },
  {
    name: 'OLIVE',
    nick: '"PITTY"',
    color: '#8ad04a',
    rows: [
      '.....KPPK.....',
      '....KPPPPK....',
      '...KKKKKKKK...',
      '..KGGGGGGGGK..',
      '.KGLLGGGGGGGK.',
      '.KGLGGGGGGGGK.',
      'KGGGGGGGGGGGGK',
      'KGGGGGGGGGGGGK',
      'KGGGGGGGGGGGGK',
      '.KGGGGGGGGGGK.',
      '..KGGGGGGGGK..',
      '...KKKKKKKK...',
    ],
    palette: { K: '#1e3a08', G: '#6a9e2a', L: '#a8d85a', P: '#e8382a' },
    eyes: [[2, 5], [8, 5]],
    legs: '#1e3a08',
  },
  {
    name: 'MUSHROOM',
    nick: '"FUNGI"',
    color: '#f2e2c4',
    rows: [
      '....DDDDDD....',
      '..DDBBBBBBDD..',
      '.DBBBBBBBBBBD.',
      'DBBCCCCCCCCBBD',
      'DBCCCCCCCCCCBD',
      'DCCCCCCCCCCCCD',
      'DCCCCCCCCCCCCD',
      '.DDDDCCCCDDDD.',
      '....DCCCCD....',
      '....DCCCCD....',
      '....DCCCCD....',
      '....DDDDDD....',
    ],
    palette: { D: '#5a3a1a', B: '#a8744a', C: '#f4e6c8' },
    eyes: [[2, 3], [8, 3]],
    legs: '#5a3a1a',
  },
  {
    name: 'ANCHOVY',
    nick: '"SALTY"',
    color: '#9ab8d0',
    rows: [
      '..............',
      '..............',
      '...KKKKKKKK...',
      'K.KTTTTTTTTKK.',
      'KKTAAAAAAAAAAK',
      'KTAAAAAAAAAAAK',
      'KTAAAAAAAAAAAK',
      'KKWWWWWWWWWWWK',
      'K.KWWWWWWWWKK.',
      '...KKKKKKKK...',
      '..............',
      '..............',
    ],
    palette: { K: '#2a3a4a', T: '#6a8498', A: '#9ab4c8', W: '#e0eaf2' },
    eyes: [[6, 3], [9, 3]],
    legs: '#2a3a4a',
    fish: true,
  },
  {
    name: 'PINEAPPLE',
    nick: '"SNEAKY"',
    color: '#ffd23a',
    rows: [
      '....L.LL.L....',
      '.....LLLL.....',
      '...KKKKKKKK...',
      '..KYYYYYYYYK..',
      '..KYOYYYYOYK..',
      '.KYYYYYYYYYYK.',
      '.KYYYYYYYYYYK.',
      '.KYOYYYYYYOYK.',
      'KYYYYYOOYYYYYK',
      'KYYYYYYYYYYYYK',
      'KOOOOOOOOOOOOK',
      'KKKKKKKKKKKKKK',
    ],
    palette: { L: '#3cb43c', K: '#8a5a10', Y: '#ffd23a', O: '#e09a20' },
    eyes: [[2, 5], [8, 5]],
    legs: '#8a5a10',
  },
];

const PUPIL = '#2121de';
const FRIGHT_BODY = '#2121ff';
const FRIGHT_FACE = '#ffb8a0';
const FLASH_BODY = '#f0f0ff';
const FLASH_FACE = '#ff2020';

function drawLegs(ctx, frame, color) {
  ctx.fillStyle = color;
  if (frame === 0) {
    ctx.fillRect(4, 12, 1, 2);
    ctx.fillRect(3, 13, 1, 1);
    ctx.fillRect(9, 12, 1, 2);
    ctx.fillRect(10, 13, 1, 1);
  } else {
    ctx.fillRect(4, 12, 1, 1);
    ctx.fillRect(5, 13, 1, 1);
    ctx.fillRect(9, 12, 1, 1);
    ctx.fillRect(8, 13, 1, 1);
  }
}

function drawEyes(ctx, eyes, dir) {
  const ox = dir === 'left' ? 0 : dir === 'right' ? 2 : 1;
  const oy = dir === 'up' ? 0 : dir === 'down' ? 2 : 1;
  for (const [ex, ey] of eyes) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ex + 1, ey, 2, 4);
    ctx.fillRect(ex, ey + 1, 4, 2);
    ctx.fillStyle = PUPIL;
    ctx.fillRect(ex + ox, ey + oy, 2, 2);
  }
}

// Build all frames for each topping: normal[dir][frame], fright[frame], flash[frame]
export function buildToppingFrames() {
  return TOPPINGS.map((t) => {
    const normal = {};
    for (const dir of ['up', 'down', 'left', 'right']) {
      normal[dir] = [0, 1].map((f) => {
        const cv = makeCanvas(14, 14);
        const ctx = cv.getContext('2d');
        const flip = t.fish && dir === 'left';
        ctx.drawImage(gridSprite(t.rows, t.palette, flip), 0, 0);
        drawLegs(ctx, f, t.legs);
        let eyes = t.eyes;
        if (flip) eyes = eyes.map(([x, y]) => [14 - 4 - x, y]);
        drawEyes(ctx, eyes, dir);
        return cv;
      });
    }
    const scared = (body, face) =>
      [0, 1].map((f) => {
        const cv = makeCanvas(14, 14);
        const ctx = cv.getContext('2d');
        const mask = {};
        for (const k of Object.keys(t.palette)) mask[k] = body;
        ctx.drawImage(gridSprite(t.rows, mask), 0, 0);
        drawLegs(ctx, f, body);
        const [[lx, ly], [rx]] = t.eyes;
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = face;
        ctx.fillRect(lx + 1, ly + 1, 2, 2);
        ctx.fillRect(rx + 1, ly + 1, 2, 2);
        // wobbly mouth
        const my = ly + 5;
        for (let x = 2; x <= 11; x++) ctx.fillRect(x, my + ((x + f) % 2), 1, 1);
        ctx.globalCompositeOperation = 'source-over';
        return cv;
      });
    const eyesOnly = {};
    for (const dir of ['up', 'down', 'left', 'right']) {
      const cv = makeCanvas(14, 14);
      drawEyes(cv.getContext('2d'), [[2, 4], [8, 4]], dir);
      eyesOnly[dir] = cv;
    }
    return { normal, fright: scared(FRIGHT_BODY, FRIGHT_FACE), flash: scared(FLASH_BODY, FLASH_FACE), eyes: eyesOnly };
  });
}

export function buildStatic() {
  return {
    slice: gridSprite(SLICE.rows, SLICE.palette),
    tomato: gridSprite(TOMATO.rows, TOMATO.palette),
    bonuses: [CHEESE, CHILI, GARLIC, SODA].map((d) => gridSprite(d.rows, d.palette)),
  };
}
